/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Minus, Plus, Search, X } from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './lib/firebase';
import { DEFAULT_CATEGORIES, SEED_ITEMS } from './data/seedItems';
import {
  BLUEPRINT_LIMITS,
  type AspectRatioOption,
  type BoardWorkspace,
  type CanvasBoard,
  type CanvasNodeLayout,
  type CanvasState,
  type ChatMessage,
  type ChatSource,
  type MediaType,
  type MoodCategory,
  type MoodItem,
  type PendingCaptureDraft,
  type SectionTab,
} from './types/mood';
import {
  canStoreUrlInFirestore,
  clampZoom,
  detectMediaFromUrl,
  filterMoodItems,
  sanitizeSlugId,
  truncateForFirestore,
} from './utils/moodLogic';
import {
  buildBlankBoard,
  buildDefaultBoard,
  buildDefaultCanvasState,
  createHistory,
  DEFAULT_CARD_WIDTH,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryStack,
} from './utils/canvasLogic';
import { playAmbientSynth, stopAmbientSynth } from './utils/ambientAudio';
import { StitchTopChrome } from './components/StitchTopChrome';
import { StitchCanvas, type CanvasSnapshot } from './components/StitchCanvas';
import { MoodCard } from './components/MoodCard';
import { MediaLightbox } from './components/MediaLightbox';
import { SaveReflectionModal } from './components/SaveReflectionModal';
import { AndroidFloatingCapture } from './components/AndroidFloatingCapture';
import { CategoriesView } from './components/CategoriesView';
import { AudioStudioSection } from './components/AudioStudioSection';
import { CuratorDrawer } from './components/CuratorDrawer';

const LS_ITEMS_KEY = 'stillhouse_items_v1';
const LS_CATEGORIES_KEY = 'stillhouse_categories_v1';
const LS_THEME_KEY = 'stillhouse_theme_v1';
const LS_ZOOM_KEY = 'stillhouse_zoom_v1';
const LS_LEGACY_CANVAS_KEY = 'stillhouse_canvas_v3';
const LS_BOARDS_KEY = 'stillhouse_boards_v4';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadInitialWorkspace(initialItems: MoodItem[]): BoardWorkspace {
  const saved = loadLocal<BoardWorkspace | null>(LS_BOARDS_KEY, null);
  if (saved && Array.isArray(saved.boards) && saved.boards.length > 0) {
    const validBoards = saved.boards.map((b) => ({
      id: b.id || `board-${Date.now()}`,
      title: b.title || 'Untitled Board',
      createdAt: b.createdAt || Date.now(),
      layouts: b.layouts || {},
      groups: Array.isArray(b.groups) ? b.groups : [],
      notes: Array.isArray(b.notes) ? b.notes : [],
    }));
    const activeExists = validBoards.some((b) => b.id === saved.activeBoardId);
    return {
      activeBoardId: activeExists ? saved.activeBoardId : validBoards[0].id,
      boards: validBoards,
    };
  }

  // Migrate legacy single-board layout if present
  const legacy = loadLocal<CanvasState | null>(LS_LEGACY_CANVAS_KEY, null);
  if (legacy && legacy.layouts && Array.isArray(legacy.groups)) {
    const migrated: CanvasBoard = {
      id: 'board-main',
      title: legacy.boardTitle || 'Stillhouse Mood Board',
      createdAt: Date.now(),
      layouts: legacy.layouts,
      groups: legacy.groups,
      notes: Array.isArray(legacy.notes) ? legacy.notes : [],
    };
    return { activeBoardId: migrated.id, boards: [migrated] };
  }

  const def = buildDefaultBoard(initialItems);
  return { activeBoardId: def.id, boards: [def] };
}

function snapshotOf(board: CanvasBoard): CanvasSnapshot {
  return {
    layouts: board.layouts,
    groups: board.groups,
    notes: board.notes,
  };
}

interface ClipboardEntry {
  item: MoodItem;
  layout: CanvasNodeLayout;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeSection, setActiveSection] = useState<SectionTab>('board');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [boardZoom, setBoardZoom] = useState<number>(() => {
    const saved = Number(localStorage.getItem(LS_ZOOM_KEY));
    return Number.isFinite(saved) && saved >= 0.5 && saved <= 2 ? saved : 1;
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    return localStorage.getItem(LS_THEME_KEY) === 'dark';
  });

  const [categories, setCategories] = useState<MoodCategory[]>(() =>
    loadLocal(LS_CATEGORIES_KEY, DEFAULT_CATEGORIES)
  );
  const [items, setItems] = useState<MoodItem[]>(() => {
    const loaded = loadLocal(LS_ITEMS_KEY, SEED_ITEMS);
    // Upgrade legacy seed video image stub to real looping MP4
    return loaded.map((it) =>
      it.id === 'seed-rain-window' && it.mediaUrl.endsWith('.jpg')
        ? { ...it, mediaUrl: '/media/rain_window_loop.mp4', posterUrl: it.mediaUrl }
        : it
    );
  });

  const [workspace, setWorkspace] = useState<BoardWorkspace>(() =>
    loadInitialWorkspace(loadLocal(LS_ITEMS_KEY, SEED_ITEMS))
  );

  // Per-board undo/redo history stacks
  const [histories, setHistories] = useState<Record<string, HistoryStack<CanvasSnapshot>>>(() => {
    const map: Record<string, HistoryStack<CanvasSnapshot>> = {};
    for (const b of workspace.boards) {
      map[b.id] = createHistory(snapshotOf(b));
    }
    return map;
  });
  const batchStartRef = useRef<CanvasSnapshot | null>(null);

  // Cross-board internal clipboard
  const clipboardRef = useRef<ClipboardEntry[]>([]);
  const [hasClipboard, setHasClipboard] = useState(false);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [lightboxItemId, setLightboxItemId] = useState<string | null>(null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<PendingCaptureDraft | null>(null);
  const [companionOpen, setCompanionOpen] = useState(false);
  const [curatorOpen, setCuratorOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // Audio playback state
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const activeBoard = useMemo(
    () =>
      workspace.boards.find((b) => b.id === workspace.activeBoardId) || workspace.boards[0],
    [workspace]
  );

  const activeHistory = histories[activeBoard.id] || createHistory(snapshotOf(activeBoard));

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  // Sync dark mode class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem(LS_THEME_KEY, isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    localStorage.setItem(LS_ZOOM_KEY, String(boardZoom));
  }, [boardZoom]);

  // Persist local guest library when not signed in
  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LS_ITEMS_KEY, JSON.stringify(items));
      } catch {
        // ignore quota issues from huge local uploads
      }
    }
  }, [items, user]);

  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LS_CATEGORIES_KEY, JSON.stringify(categories));
      } catch {
        // ignore
      }
    }
  }, [categories, user]);

  // Persist multi-board workspace
  useEffect(() => {
    try {
      localStorage.setItem(LS_BOARDS_KEY, JSON.stringify(workspace));
    } catch {
      // ignore
    }
  }, [workspace]);

  // Test Firestore connection once at startup
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Auth readiness gate & Firestore hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setCategories(loadLocal(LS_CATEGORIES_KEY, DEFAULT_CATEGORIES));
        setItems(loadLocal(LS_ITEMS_KEY, SEED_ITEMS));
        setChatMessages([]);
        return;
      }

      const uid = nextUser.uid;
      try {
        const catPath = `users/${uid}/categories`;
        const itemsPath = `users/${uid}/items`;
        const chatPath = `users/${uid}/chatMessages`;

        const [catSnap, itemSnap, chatSnap] = await Promise.all([
          getDocs(query(collection(db, catPath), where('ownerId', '==', uid), limit(40))),
          getDocs(query(collection(db, itemsPath), where('ownerId', '==', uid), limit(100))),
          getDocs(query(collection(db, chatPath), where('ownerId', '==', uid), limit(50))),
        ]);

        if (catSnap.empty) {
          const batch = writeBatch(db);
          batch.set(doc(db, 'users', uid), {
            ownerId: uid,
            displayName: truncateForFirestore(nextUser.displayName || 'Collector', 120),
            themePreference: isDark ? 'dark' : 'light',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          DEFAULT_CATEGORIES.forEach((cat) => {
            batch.set(doc(db, catPath, cat.id), {
              ownerId: uid,
              name: truncateForFirestore(cat.name, BLUEPRINT_LIMITS.categoryNameMax),
              description: truncateForFirestore(cat.description, BLUEPRINT_LIMITS.categoryDescMax),
              feelingKeywords: truncateForFirestore(cat.feelingKeywords, BLUEPRINT_LIMITS.categoryKeywordsMax),
              accentHex: cat.accentHex,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          SEED_ITEMS.forEach((item) => {
            batch.set(doc(db, itemsPath, item.id), {
              ownerId: uid,
              title: truncateForFirestore(item.title, BLUEPRINT_LIMITS.titleMax),
              mediaType: item.mediaType,
              mediaUrl: truncateForFirestore(item.mediaUrl, BLUEPRINT_LIMITS.mediaUrlMax),
              posterUrl: truncateForFirestore(item.posterUrl, BLUEPRINT_LIMITS.posterUrlMax),
              sourceLabel: truncateForFirestore(item.sourceLabel, BLUEPRINT_LIMITS.sourceLabelMax),
              whySaved: truncateForFirestore(item.whySaved || 'Pending reflection', BLUEPRINT_LIMITS.whySavedMax),
              feeling: truncateForFirestore(item.feeling || 'Unsorted', BLUEPRINT_LIMITS.feelingMax),
              categoryId: item.categoryId,
              aspectRatio: item.aspectRatio,
              duration: truncateForFirestore(item.duration, BLUEPRINT_LIMITS.durationMax),
              aiAnalysis: truncateForFirestore(item.aiAnalysis, BLUEPRINT_LIMITS.aiAnalysisMax),
              transcript: truncateForFirestore(item.transcript, BLUEPRINT_LIMITS.transcriptMax),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
          setCategories(DEFAULT_CATEGORIES.map((c) => ({ ...c, ownerId: uid })));
          setItems(SEED_ITEMS.map((i) => ({ ...i, ownerId: uid })));
        } else {
          setCategories(
            catSnap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId || uid),
                name: String(data.name || ''),
                description: String(data.description || ''),
                feelingKeywords: String(data.feelingKeywords || ''),
                accentHex: String(data.accentHex || '#2563EB'),
              };
            })
          );
          setItems(
            itemSnap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId || uid),
                title: String(data.title || 'Untitled'),
                mediaType: (data.mediaType || 'image') as MediaType,
                mediaUrl:
                  d.id === 'seed-rain-window' && String(data.mediaUrl || '').endsWith('.jpg')
                    ? '/media/rain_window_loop.mp4'
                    : String(data.mediaUrl || ''),
                posterUrl: String(data.posterUrl || ''),
                sourceLabel: String(data.sourceLabel || ''),
                whySaved: String(data.whySaved || ''),
                feeling: String(data.feeling || ''),
                categoryId: String(data.categoryId || DEFAULT_CATEGORIES[0].id),
                aspectRatio: (data.aspectRatio || '4:3') as AspectRatioOption,
                duration: String(data.duration || ''),
                aiAnalysis: String(data.aiAnalysis || ''),
                transcript: String(data.transcript || ''),
              };
            })
          );
          setChatMessages(
            chatSnap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId || uid),
                role: data.role === 'assistant' ? 'assistant' : 'user',
                text: String(data.text || ''),
                modelLabel: String(data.modelLabel || ''),
              };
            })
          );
        }
      } catch (err) {
        console.error(err);
        showNotice('Could not sync cloud library; showing local board.');
      }
    });
    return () => unsub();
  }, []);

  // Android Web Share Target URL support
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedUrl = params.get('share_url') || params.get('share_text') || '';
    const sharedTitle = params.get('share_title') || '';
    if (sharedUrl) {
      const detected = detectMediaFromUrl(sharedUrl);
      setPendingDraft({
        mediaUrl: sharedUrl,
        mediaType: detected.mediaType,
        sourceLabel: detected.sourceLabel,
        title: sharedTitle || detected.suggestedTitle,
        aspectRatio: detected.aspectRatio,
      });
      setSaveModalOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      stopAmbientSynth();
      audioElRef.current?.pause();
    };
  }, []);

  // Apply snapshot to active board with optional history push
  const applyActiveSnapshot = (next: CanvasSnapshot, pushToHistory: boolean) => {
    const bId = activeBoard.id;
    setWorkspace((prev) => ({
      ...prev,
      boards: prev.boards.map((b) =>
        b.id === bId
          ? { ...b, layouts: next.layouts, groups: next.groups, notes: next.notes }
          : b
      ),
    }));
    if (pushToHistory) {
      setHistories((prev) => {
        const cur = prev[bId] || createHistory(snapshotOf(activeBoard));
        return { ...prev, [bId]: pushHistory(cur, next) };
      });
    }
  };

  const handleBeginBatch = () => {
    batchStartRef.current = snapshotOf(activeBoard);
  };

  const handleCommitBatch = (changed: boolean) => {
    const startSnap = batchStartRef.current;
    batchStartRef.current = null;
    if (!changed || !startSnap) return;
    const bId = activeBoard.id;
    const endSnap = snapshotOf(activeBoard);
    setHistories((prev) => {
      const cur = prev[bId] || createHistory(startSnap);
      return {
        ...prev,
        [bId]: pushHistory({ ...cur, present: startSnap }, endSnap),
      };
    });
  };

  const handleUndo = () => {
    const bId = activeBoard.id;
    const cur = histories[bId];
    if (!cur || cur.past.length === 0) return;
    const nextHist = undoHistory(cur);
    setHistories((prev) => ({ ...prev, [bId]: nextHist }));
    setWorkspace((prev) => ({
      ...prev,
      boards: prev.boards.map((b) =>
        b.id === bId
          ? {
              ...b,
              layouts: nextHist.present.layouts,
              groups: nextHist.present.groups,
              notes: nextHist.present.notes,
            }
          : b
      ),
    }));
    showNotice('Undid last change.');
  };

  const handleRedo = () => {
    const bId = activeBoard.id;
    const cur = histories[bId];
    if (!cur || cur.future.length === 0) return;
    const nextHist = redoHistory(cur);
    setHistories((prev) => ({ ...prev, [bId]: nextHist }));
    setWorkspace((prev) => ({
      ...prev,
      boards: prev.boards.map((b) =>
        b.id === bId
          ? {
              ...b,
              layouts: nextHist.present.layouts,
              groups: nextHist.present.groups,
              notes: nextHist.present.notes,
            }
          : b
      ),
    }));
    showNotice('Redid change.');
  };

  // Board CRUD
  const handleSelectBoard = (boardId: string) => {
    if (boardId === workspace.activeBoardId) return;
    setWorkspace((prev) => ({ ...prev, activeBoardId: boardId }));
    setSelectedCategoryId(null);
    setActiveSection('board');
  };

  const handleCreateBoard = (title: string) => {
    const newBoard = buildBlankBoard(title);
    setWorkspace((prev) => ({
      activeBoardId: newBoard.id,
      boards: [...prev.boards, newBoard],
    }));
    setHistories((prev) => ({
      ...prev,
      [newBoard.id]: createHistory(snapshotOf(newBoard)),
    }));
    setSelectedCategoryId(null);
    setActiveSection('board');
    showNotice(`Created board "${newBoard.title}".`);
  };

  const handleDuplicateBoard = (boardId: string) => {
    const source = workspace.boards.find((b) => b.id === boardId);
    if (!source) return;
    const dup: CanvasBoard = {
      id: `board-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: `${source.title} (Copy)`,
      createdAt: Date.now(),
      layouts: { ...source.layouts },
      groups: source.groups.map((g) => ({ ...g })),
      notes: source.notes.map((n) => ({ ...n })),
    };
    setWorkspace((prev) => ({
      activeBoardId: dup.id,
      boards: [...prev.boards, dup],
    }));
    setHistories((prev) => ({
      ...prev,
      [dup.id]: createHistory(snapshotOf(dup)),
    }));
    showNotice(`Duplicated "${source.title}".`);
  };

  const handleDeleteBoard = (boardId: string) => {
    if (workspace.boards.length <= 1) return;
    const target = workspace.boards.find((b) => b.id === boardId);
    setWorkspace((prev) => {
      const remaining = prev.boards.filter((b) => b.id !== boardId);
      return {
        activeBoardId: prev.activeBoardId === boardId ? remaining[0].id : prev.activeBoardId,
        boards: remaining,
      };
    });
    if (target) showNotice(`Deleted board "${target.title}".`);
  };

  const handleChangeBoardTitle = (title: string) => {
    setWorkspace((prev) => ({
      ...prev,
      boards: prev.boards.map((b) => (b.id === activeBoard.id ? { ...b, title } : b)),
    }));
  };

  // Duplicate & Copy/Paste items across boards
  const cloneItemsOntoActiveBoard = (
    entries: ClipboardEntry[],
    offsetOrCenter?: { x: number; y: number },
    isPasteAtCenter = false
  ): string[] => {
    if (entries.length === 0) return [];
    const createdItems: MoodItem[] = [];
    const nextLayouts = { ...activeBoard.layouts };
    let maxZ = Object.values(nextLayouts).reduce((m, l) => Math.max(m, l.zIndex || 0), 1);

    // Compute centroid if pasting at viewport center
    let shiftX = 28;
    let shiftY = 28;
    if (isPasteAtCenter && offsetOrCenter) {
      const avgX = entries.reduce((s, e) => s + e.layout.x, 0) / entries.length;
      const avgY = entries.reduce((s, e) => s + e.layout.y, 0) / entries.length;
      shiftX = Math.round(offsetOrCenter.x - avgX - DEFAULT_CARD_WIDTH / 2);
      shiftY = Math.round(offsetOrCenter.y - avgY - 90);
    }

    const newIds: string[] = [];
    entries.forEach((entry, idx) => {
      const newId = sanitizeSlugId(`${entry.item.mediaType}-copy-${Date.now()}-${idx}`);
      newIds.push(newId);
      maxZ += 1;
      createdItems.push({
        ...entry.item,
        id: newId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      nextLayouts[newId] = {
        ...entry.layout,
        x: Math.round(entry.layout.x + shiftX),
        y: Math.round(entry.layout.y + shiftY),
        zIndex: maxZ,
        groupId: isPasteAtCenter ? null : entry.layout.groupId ?? null,
      };
    });

    setItems((prev) => [...createdItems, ...prev]);
    applyActiveSnapshot(
      { layouts: nextLayouts, groups: activeBoard.groups, notes: activeBoard.notes },
      true
    );
    return newIds;
  };

  const handleDuplicateItems = (ids: string[]): string[] => {
    const entries: ClipboardEntry[] = [];
    for (const id of ids) {
      const item = items.find((i) => i.id === id);
      const layout = activeBoard.layouts[id];
      if (item && layout) entries.push({ item, layout });
    }
    const created = cloneItemsOntoActiveBoard(entries);
    if (created.length > 0) {
      showNotice(`Duplicated ${created.length} ${created.length === 1 ? 'item' : 'items'}.`);
    }
    return created;
  };

  const handleCopyItems = (ids: string[]) => {
    const entries: ClipboardEntry[] = [];
    for (const id of ids) {
      const item = items.find((i) => i.id === id);
      const layout = activeBoard.layouts[id];
      if (item && layout) entries.push({ item, layout });
    }
    if (entries.length > 0) {
      clipboardRef.current = entries;
      setHasClipboard(true);
      showNotice(`Copied ${entries.length} ${entries.length === 1 ? 'item' : 'items'} — press Ctrl+V on any board.`);
    }
  };

  const handlePasteItems = (center?: { x: number; y: number }): string[] => {
    if (clipboardRef.current.length === 0) return [];
    const created = cloneItemsOntoActiveBoard(clipboardRef.current, center, true);
    if (created.length > 0) {
      showNotice(`Pasted ${created.length} ${created.length === 1 ? 'item' : 'items'}.`);
    }
    return created;
  };

  const persistItemToFirestore = async (item: MoodItem) => {
    if (!user || !canStoreUrlInFirestore(item.mediaUrl)) return;
    const path = `users/${user.uid}/items`;
    try {
      await setDoc(doc(db, path, item.id), {
        ownerId: user.uid,
        title: truncateForFirestore(item.title, BLUEPRINT_LIMITS.titleMax),
        mediaType: item.mediaType,
        mediaUrl: truncateForFirestore(item.mediaUrl, BLUEPRINT_LIMITS.mediaUrlMax),
        posterUrl: truncateForFirestore(item.posterUrl, BLUEPRINT_LIMITS.posterUrlMax),
        sourceLabel: truncateForFirestore(item.sourceLabel, BLUEPRINT_LIMITS.sourceLabelMax),
        whySaved: truncateForFirestore(
          item.whySaved.trim() || 'Pending reflection',
          BLUEPRINT_LIMITS.whySavedMax
        ),
        feeling: truncateForFirestore(item.feeling.trim() || 'Unsorted', BLUEPRINT_LIMITS.feelingMax),
        categoryId: item.categoryId,
        aspectRatio: item.aspectRatio,
        duration: truncateForFirestore(item.duration, BLUEPRINT_LIMITS.durationMax),
        aiAnalysis: truncateForFirestore(item.aiAnalysis, BLUEPRINT_LIMITS.aiAnalysisMax),
        transcript: truncateForFirestore(item.transcript, BLUEPRINT_LIMITS.transcriptMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${path}/${item.id}`);
    }
  };

  // Direct file drop onto canvas (quick-save with reflection prompt later)
  const handleDropFiles = (files: File[], worldCenter: { x: number; y: number }) => {
    files.forEach((file, idx) => {
      const mediaType: MediaType = file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
        ? 'audio'
        : 'image';
      const aspectRatio: AspectRatioOption = mediaType === 'video' ? '16:9' : '4:3';
      const title = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') || 'Dropped item';

      const placeItem = (url: string) => {
        const newId = sanitizeSlugId(`${mediaType}-drop-${Date.now()}-${idx}`);
        const newItem: MoodItem = {
          id: newId,
          ownerId: user?.uid || 'local',
          title,
          mediaType,
          mediaUrl: url,
          posterUrl: '',
          sourceLabel: 'Dropped File',
          whySaved: '',
          feeling: '',
          categoryId: categories[0]?.id || 'quiet-wonder',
          aspectRatio,
          duration: '',
          aiAnalysis: '',
          transcript: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setItems((prev) => [newItem, ...prev]);

        const maxZ = Object.values(activeBoard.layouts).reduce(
          (m, l) => Math.max(m, l.zIndex || 0),
          1
        );
        const step = idx * 32;
        applyActiveSnapshot(
          {
            layouts: {
              ...activeBoard.layouts,
              [newId]: {
                x: Math.round(worldCenter.x - DEFAULT_CARD_WIDTH / 2 + step),
                y: Math.round(worldCenter.y - 100 + step),
                width: DEFAULT_CARD_WIDTH,
                zIndex: maxZ + 1 + idx,
                groupId: null,
              },
            },
            groups: activeBoard.groups,
            notes: activeBoard.notes,
          },
          true
        );
        showNotice(`Quick-saved "${title}" — click "Add reflection" anytime.`);
      };

      // Use Object URL for large video/audio so playback is smooth; dataURL for compact images
      if (mediaType === 'video' || mediaType === 'audio' || file.size > 1_200_000) {
        placeItem(URL.createObjectURL(file));
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') placeItem(reader.result);
        };
        reader.readAsDataURL(file);
      }
    });
  };

  // Direct URL paste onto canvas (quick-save)
  const handleQuickSaveUrl = (url: string, worldCenter: { x: number; y: number }) => {
    const detected = detectMediaFromUrl(url);
    const newId = sanitizeSlugId(`${detected.mediaType}-${Date.now()}`);
    const newItem: MoodItem = {
      id: newId,
      ownerId: user?.uid || 'local',
      title: detected.suggestedTitle || 'Pasted Reference',
      mediaType: detected.mediaType,
      mediaUrl: url,
      posterUrl: '',
      sourceLabel: detected.sourceLabel,
      whySaved: '',
      feeling: '',
      categoryId: categories[0]?.id || 'quiet-wonder',
      aspectRatio: detected.aspectRatio,
      duration: '',
      aiAnalysis: '',
      transcript: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setItems((prev) => [newItem, ...prev]);

    const maxZ = Object.values(activeBoard.layouts).reduce((m, l) => Math.max(m, l.zIndex || 0), 1);
    applyActiveSnapshot(
      {
        layouts: {
          ...activeBoard.layouts,
          [newId]: {
            x: Math.round(worldCenter.x - DEFAULT_CARD_WIDTH / 2),
            y: Math.round(worldCenter.y - 100),
            width: DEFAULT_CARD_WIDTH,
            zIndex: maxZ + 1,
            groupId: null,
          },
        },
        groups: activeBoard.groups,
        notes: activeBoard.notes,
      },
      true
    );
    void persistItemToFirestore(newItem);
    showNotice(`Quick-saved from ${detected.sourceLabel}.`);
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showNotice('Signed in and synced.');
    } catch {
      showNotice('Sign-in was cancelled.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showNotice('Signed out. Viewing local board.');
  };

  const handleToggleAudio = (item: MoodItem) => {
    if (playingAudioId === item.id) {
      stopAmbientSynth();
      audioElRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }
    stopAmbientSynth();
    audioElRef.current?.pause();

    if (item.mediaUrl.startsWith('synth:')) {
      setPlayingAudioId(item.id);
      playAmbientSynth(item.mediaUrl, () => setPlayingAudioId(null));
      return;
    }

    const el = new Audio(item.mediaUrl);
    audioElRef.current = el;
    el.onended = () => setPlayingAudioId(null);
    el.onerror = () => {
      setPlayingAudioId(null);
      showNotice('This audio link cannot play directly in-browser.');
    };
    el.play()
      .then(() => setPlayingAudioId(item.id))
      .catch(() => {
        setPlayingAudioId(null);
        showNotice('Could not start audio playback.');
      });
  };

  const handleSaveNewItem = async (draft: {
    title: string;
    mediaType: MediaType;
    mediaUrl: string;
    posterUrl: string;
    sourceLabel: string;
    whySaved: string;
    feeling: string;
    categoryId: string;
    aspectRatio: AspectRatioOption;
    duration: string;
    aiAnalysis: string;
    transcript: string;
  }) => {
    const newId = sanitizeSlugId(`${draft.mediaType}-${Date.now()}`);
    const ownerId = user?.uid || 'local';
    const newItem: MoodItem = {
      id: newId,
      ownerId,
      ...draft,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setItems((prev) => [newItem, ...prev]);

    // Place onto the active board immediately
    const maxZ = Object.values(activeBoard.layouts).reduce((m, l) => Math.max(m, l.zIndex || 0), 1);
    applyActiveSnapshot(
      {
        layouts: {
          ...activeBoard.layouts,
          [newId]: {
            x: Math.round(-DEFAULT_CARD_WIDTH / 2 + (Math.random() - 0.5) * 60),
            y: Math.round(-100 + (Math.random() - 0.5) * 60),
            width: DEFAULT_CARD_WIDTH,
            zIndex: maxZ + 1,
            groupId: null,
          },
        },
        groups: activeBoard.groups,
        notes: activeBoard.notes,
      },
      true
    );

    if (user && canStoreUrlInFirestore(draft.mediaUrl)) {
      await persistItemToFirestore(newItem);
    } else if (user) {
      showNotice('Saved locally (large media files stay in this browser).');
    }

    const catName = categories.find((c) => c.id === draft.categoryId)?.name || 'your board';
    showNotice(
      draft.whySaved.trim()
        ? `Saved to ${draft.mediaType} · ${catName}`
        : `Quick-saved to ${activeBoard.title}`
    );
    setPendingDraft(null);
  };

  const handleUpdateItem = async (id: string, patch: Partial<MoodItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    if (user) {
      const path = `users/${user.uid}/items`;
      try {
        const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.title !== undefined) cleanPatch.title = truncateForFirestore(patch.title, BLUEPRINT_LIMITS.titleMax);
        if (patch.whySaved !== undefined)
          cleanPatch.whySaved = truncateForFirestore(
            patch.whySaved.trim() || 'Pending reflection',
            BLUEPRINT_LIMITS.whySavedMax
          );
        if (patch.feeling !== undefined)
          cleanPatch.feeling = truncateForFirestore(
            patch.feeling.trim() || 'Unsorted',
            BLUEPRINT_LIMITS.feelingMax
          );
        if (patch.categoryId !== undefined) cleanPatch.categoryId = patch.categoryId;
        if (patch.aiAnalysis !== undefined) cleanPatch.aiAnalysis = truncateForFirestore(patch.aiAnalysis, BLUEPRINT_LIMITS.aiAnalysisMax);
        if (patch.transcript !== undefined) cleanPatch.transcript = truncateForFirestore(patch.transcript, BLUEPRINT_LIMITS.transcriptMax);
        await updateDoc(doc(db, path, id), cleanPatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `${path}/${id}`);
      }
    }
  };

  const handleDeleteItems = async (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);

    // Remove from active board immediately (undoable!)
    const nextLayouts = { ...activeBoard.layouts };
    for (const id of ids) delete nextLayouts[id];
    applyActiveSnapshot(
      { layouts: nextLayouts, groups: activeBoard.groups, notes: activeBoard.notes },
      true
    );

    // Check if any deleted item is no longer on any other board
    const stillUsedElsewhere = new Set<string>();
    for (const b of workspace.boards) {
      if (b.id === activeBoard.id) continue;
      for (const k of Object.keys(b.layouts)) stillUsedElsewhere.add(k);
    }

    const toPurge = ids.filter((id) => !stillUsedElsewhere.has(id));
    if (toPurge.length > 0) {
      const purgeSet = new Set(toPurge);
      setItems((prev) => prev.filter((it) => !purgeSet.has(it.id)));
      if (playingAudioId && purgeSet.has(playingAudioId)) {
        stopAmbientSynth();
        audioElRef.current?.pause();
        setPlayingAudioId(null);
      }
      if (user) {
        const path = `users/${user.uid}/items`;
        for (const id of toPurge) {
          try {
            await deleteDoc(doc(db, path, id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `${path}/${id}`);
          }
        }
      }
    }

    showNotice(
      idSet.size === 1 ? 'Item removed from board.' : `Removed ${idSet.size} items from board.`
    );
  };

  const handleAddCategory = async (draft: {
    name: string;
    description: string;
    feelingKeywords: string;
    accentHex: string;
  }) => {
    const id = sanitizeSlugId(draft.name);
    if (categories.some((c) => c.id === id)) {
      showNotice('A category with that name already exists.');
      return;
    }
    const newCat: MoodCategory = { id, ownerId: user?.uid || 'local', ...draft };
    setCategories((prev) => [...prev, newCat]);
    if (user) {
      const path = `users/${user.uid}/categories`;
      try {
        await setDoc(doc(db, path, id), {
          ownerId: user.uid,
          name: truncateForFirestore(draft.name, BLUEPRINT_LIMITS.categoryNameMax),
          description: truncateForFirestore(draft.description, BLUEPRINT_LIMITS.categoryDescMax),
          feelingKeywords: truncateForFirestore(draft.feelingKeywords, BLUEPRINT_LIMITS.categoryKeywordsMax),
          accentHex: draft.accentHex,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
      }
    }
    showNotice(`Created category "${draft.name}".`);
  };

  const handleDeleteCategory = async (categoryId: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== categoryId));
    if (selectedCategoryId === categoryId) setSelectedCategoryId(null);
    if (user) {
      const path = `users/${user.uid}/categories`;
      try {
        await deleteDoc(doc(db, path, categoryId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${path}/${categoryId}`);
      }
    }
  };

  const handleAppendChat = async (msg: {
    role: 'user' | 'assistant';
    text: string;
    modelLabel: string;
    sources?: ChatSource[];
  }) => {
    const id = sanitizeSlugId(`msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    const nextMsg: ChatMessage = {
      id,
      ownerId: user?.uid || 'local',
      role: msg.role,
      text: msg.text,
      modelLabel: msg.modelLabel,
      sources: msg.sources,
    };
    setChatMessages((prev) => [...prev, nextMsg]);
    if (user) {
      const path = `users/${user.uid}/chatMessages`;
      try {
        await setDoc(doc(db, path, id), {
          ownerId: user.uid,
          role: msg.role,
          text: truncateForFirestore(msg.text, 6000),
          modelLabel: truncateForFirestore(msg.modelLabel, 80),
          createdAt: serverTimestamp(),
        });
      } catch {
        // ignore transient chat log failures
      }
    }
  };

  const filteredItems = useMemo(
    () => filterMoodItems(items, activeSection, selectedCategoryId, searchQuery),
    [items, activeSection, selectedCategoryId, searchQuery]
  );

  const lightboxItem = useMemo(
    () => items.find((i) => i.id === lightboxItemId) || null,
    [items, lightboxItemId]
  );

  const activeCategory = categories.find((c) => c.id === selectedCategoryId) || null;
  const minCardWidthPx = Math.round(clampZoom(boardZoom, 0.5, 2) * 280);

  const sectionTitle =
    activeSection === 'image'
      ? 'Images'
      : activeSection === 'video'
      ? 'Video Archive'
      : activeSection === 'audio'
      ? 'Audio & Voice'
      : activeCategory
      ? activeCategory.name
      : 'Mood Board';

  const sectionSubtitle =
    activeSection === 'image'
      ? 'Photographs, screenshots, and still studies. Click any frame to zoom deep and inspect.'
      : activeSection === 'video'
      ? 'Saved reels, films, shorts, and clips — hover to play or open fullscreen.'
      : activeSection === 'audio'
      ? 'Ambient sketches, transcripts, and spoken reflections grouped with your visuals.'
      : activeCategory
      ? activeCategory.description
      : 'A calm archive of images, videos, and sounds — organized by why you kept them and how they feel.';

  const handleExportBoard = () => {
    const payload = JSON.stringify(
      { activeBoard: activeBoard.title, categories, items, workspace },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeSlugId(activeBoard.title)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Exported mood board JSON.');
  };

  const handleShareBoard = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showNotice('Board link copied to clipboard.');
    } catch {
      showNotice('Copy the URL from your address bar to share.');
    }
  };

  const handleResetCanvasLayout = () => {
    const def = buildDefaultCanvasState(items);
    applyActiveSnapshot({ layouts: def.layouts, groups: def.groups, notes: def.notes }, true);
    showNotice('Board layout reset.');
  };

  const isCanvasView = activeSection === 'board';

  return (
    <div
      id="top"
      className="min-h-screen flex flex-col bg-[#F5F5F8] dark:bg-[#0B0B0F] text-[#141413] dark:text-[#F4F4F5] transition-colors duration-200"
    >
      <StitchTopChrome
        boards={workspace.boards}
        activeBoardId={activeBoard.id}
        boardTitle={activeBoard.title}
        onSelectBoard={handleSelectBoard}
        onCreateBoard={handleCreateBoard}
        onDuplicateBoard={handleDuplicateBoard}
        onDeleteBoard={handleDeleteBoard}
        onChangeBoardTitle={handleChangeBoardTitle}
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          if (sec !== 'board') setSelectedCategoryId(null);
        }}
        onOpenSave={() => {
          setPendingDraft(null);
          setSaveModalOpen(true);
        }}
        onExportBoard={handleExportBoard}
        onShareBoard={handleShareBoard}
        onOpenCurator={() => {
          setCompanionOpen(false);
          setCuratorOpen(true);
        }}
        onOpenCompanion={() => {
          setCuratorOpen(false);
          setCompanionOpen(true);
        }}
        onResetCanvasLayout={handleResetCanvasLayout}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        user={user}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        totalCount={items.length}
        floating={isCanvasView}
      />

      {isCanvasView ? (
        <main className="w-full h-screen">
          <StitchCanvas
            boardId={activeBoard.id}
            items={items}
            categories={categories}
            layouts={activeBoard.layouts}
            groups={activeBoard.groups}
            notes={activeBoard.notes}
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={setSelectedCategoryId}
            onApplySnapshot={applyActiveSnapshot}
            onBeginBatch={handleBeginBatch}
            onCommitBatch={handleCommitBatch}
            canUndo={activeHistory.past.length > 0}
            canRedo={activeHistory.future.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onDuplicateItems={handleDuplicateItems}
            onCopyItems={handleCopyItems}
            onPasteItems={handlePasteItems}
            hasClipboard={hasClipboard}
            onDropFiles={handleDropFiles}
            onQuickSaveUrl={handleQuickSaveUrl}
            onOpenLightbox={(it) => setLightboxItemId(it.id)}
            onEditReflection={(it) => setLightboxItemId(it.id)}
            onDeleteItems={handleDeleteItems}
            isPlayingAudioId={playingAudioId}
            onToggleAudio={handleToggleAudio}
            onOpenCurator={() => {
              setCompanionOpen(false);
              setCuratorOpen(true);
            }}
            onOpenCompanion={() => {
              setCuratorOpen(false);
              setCompanionOpen(true);
            }}
            onOpenSave={() => {
              setPendingDraft(null);
              setSaveModalOpen(true);
            }}
            onNotify={showNotice}
          />
        </main>
      ) : (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-8 sm:py-10 space-y-8">
          {activeSection === 'categories' ? (
            <CategoriesView
              categories={categories}
              items={items}
              onSelectCategory={(catId) => {
                setSelectedCategoryId(catId);
                setActiveSection('board');
              }}
              onAddCategory={handleAddCategory}
              onDeleteCategory={handleDeleteCategory}
            />
          ) : (
            <>
              <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="max-w-2xl">
                  <h1 className="font-display text-3xl sm:text-5xl font-normal tracking-tight text-[#141413] dark:text-[#F4F4F5] [text-wrap:balance]">
                    {sectionTitle}
                  </h1>
                  <p className="mt-2.5 text-sm sm:text-base text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                    {sectionSubtitle}
                  </p>
                </div>

                {/* Search + card zoom controls for section archives */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search aria-hidden="true" className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter items..."
                      aria-label="Search saved items"
                      className="stitch-glass w-48 pl-8 pr-3 py-1.5 text-xs rounded-full text-[#141413] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#5E5CE6]/40"
                    />
                  </div>
                  <div className="stitch-glass flex items-center gap-1 rounded-full px-1.5 py-1">
                    <button
                      type="button"
                      onClick={() => setBoardZoom((z) => clampZoom(z - 0.2, 0.5, 2))}
                      aria-label="Smaller cards"
                      className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-[11px] font-mono tabular-nums px-1 text-[#57534E] dark:text-[#A1A1AA]">
                      {Math.round(boardZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setBoardZoom((z) => clampZoom(z + 0.2, 0.5, 2))}
                      aria-label="Larger cards"
                      className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </section>

              {filteredItems.length === 0 ? (
                <div className="py-20 px-6 text-center border border-dashed border-[#D6D3CD] dark:border-[#27272A] rounded-2xl">
                  <p className="font-display text-2xl text-[#141413] dark:text-[#F4F4F5] mb-2">
                    Nothing saved in this view yet
                  </p>
                  <p className="text-sm text-[#57534E] dark:text-[#A1A1AA] mb-6 max-w-md mx-auto">
                    Paste a link, upload a photo or clip, or use Quick Save to capture inspiration.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDraft(null);
                      setSaveModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-full bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Save first item</span>
                  </button>
                </div>
              ) : (
                <section
                  data-testid="mood-board-grid"
                  data-zoom={boardZoom}
                  style={{
                    columnWidth: `${minCardWidthPx}px`,
                    columnGap: '24px',
                  }}
                  className="transition-all duration-200"
                >
                  {filteredItems.map((item) => (
                    <div key={item.id} className="break-inside-avoid mb-8">
                      <MoodCard
                        item={item}
                        category={categories.find((c) => c.id === item.categoryId)}
                        isPlayingAudio={playingAudioId === item.id}
                        onToggleAudio={handleToggleAudio}
                        onOpenLightbox={(it) => setLightboxItemId(it.id)}
                      />
                    </div>
                  ))}
                </section>
              )}

              {activeSection === 'audio' && (
                <AudioStudioSection
                  onCreateAudioNote={(note) => {
                    setPendingDraft({
                      mediaUrl: note.audioUrl,
                      mediaType: 'audio',
                      sourceLabel: 'Voice Note',
                      title: note.title,
                      duration: note.duration,
                    });
                    setSaveModalOpen(true);
                  }}
                />
              )}
            </>
          )}
        </main>
      )}

      {/* Floating Android Capture Bar (edge tab mobile-only; desktop opens via dock/header) */}
      <AndroidFloatingCapture
        open={companionOpen}
        onToggleOpen={(next) => {
          if (next) setCuratorOpen(false);
          setCompanionOpen(next);
        }}
        onCaptureDraft={(draft) => {
          setPendingDraft(draft);
          setSaveModalOpen(true);
        }}
      />

      {/* Curator AI Slide-over Drawer */}
      <CuratorDrawer
        open={curatorOpen}
        onClose={() => setCuratorOpen(false)}
        items={items}
        categories={categories}
        messages={chatMessages}
        onAppendMessage={handleAppendChat}
      />

      {/* Fullscreen Zoomable Lightbox */}
      <MediaLightbox
        item={lightboxItem}
        categories={categories}
        isPlayingAudio={Boolean(lightboxItem && playingAudioId === lightboxItem.id)}
        onToggleAudio={handleToggleAudio}
        onClose={() => setLightboxItemId(null)}
        onUpdateItem={handleUpdateItem}
        onDeleteItem={(id) => handleDeleteItems([id])}
      />

      {/* Save with Quick-Save or Reflection Prompt Modal */}
      <SaveReflectionModal
        open={saveModalOpen}
        initialDraft={pendingDraft}
        categories={categories}
        onClose={() => setSaveModalOpen(false)}
        onSave={handleSaveNewItem}
      />

      {/* Quiet Toast Feedback */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] text-xs font-medium shadow-lg"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            aria-label="Dismiss message"
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
