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
import { Check, Minus, Plus, Search, X } from 'lucide-react';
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
  type CanvasConnector,
  type CanvasFilterState,
  type CanvasGroup,
  type CanvasNodeLayout,
  type CanvasNote,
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
  EMPTY_CANVAS_FILTERS,
  matchesCanvasFilters,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryStack,
} from './utils/canvasLogic';
import { exportBoardToPng } from './utils/exportCanvasPng';
import { playAmbientSynth, stopAmbientSynth } from './utils/ambientAudio';
import {
  applyThemeCssVars,
  parseStoredThemePreference,
  resolveThemeTokens,
  toggleLightDarkTheme,
  type AccentColorId,
  type ThemePreference,
  type ThemePresetId,
} from './utils/themeLogic';
import {
  installGlobalTactileFeedback,
  parseFeelSettings,
  setTactileFeelSettings,
  triggerTactileFeedback,
  type FeelSettings,
} from './utils/tactileFeedback';
import { extractLocalVideoMetadata, isVideoFile } from './utils/localVideoUpload';
import { StitchTopChrome } from './components/StitchTopChrome';
import { StitchCanvas, type CanvasSnapshot } from './components/StitchCanvas';
import { MoodCard } from './components/MoodCard';
import { MediaLightbox } from './components/MediaLightbox';
import { SaveReflectionModal } from './components/SaveReflectionModal';
import { AndroidFloatingCapture } from './components/AndroidFloatingCapture';
import { CategoriesView } from './components/CategoriesView';
import { AudioStudioSection } from './components/AudioStudioSection';
import { CuratorDrawer } from './components/CuratorDrawer';
import { CommandPalette } from './components/CommandPalette';
import { ArchivePickerDrawer } from './components/ArchivePickerDrawer';
import { PresentationModal } from './components/PresentationModal';
import { OntologyView } from './components/ontology/OntologyView';
import { VideoFeedView } from './components/VideoFeedView';
import type {
  CertificationStatus,
  OntologyState,
  OntologyTerm,
} from './types/ontology';
import {
  compileMoodOntology,
  materializeTermOntoBoard,
} from './utils/ontologyLogic';
import {
  addFeelingComment,
  arrangeFeedVideos,
  buildLocalFolderEntry,
  buildWorkspaceVideoEntry,
  deleteFeelingComment,
  markVideoDeleted,
  mergeFeedEntries,
  parseFeedEngagementState,
  restoreDeletedVideo,
  toggleFeedLike,
  type FeedEngagementState,
  type FeedFilterMode,
  type FeedSortMode,
  type FeedVideoEntry,
  type WorkspaceVideoMeta,
} from './utils/videoFeedLogic';

import {
  isDirectDownloadableMediaUrl,
  parseGalleryPreferences,
  saveVideoToDeviceGallery,
  type GalleryPreferences,
} from './utils/deviceGalleryDownload';

const LS_ITEMS_KEY = 'stillhouse_items_v1';
const LS_CATEGORIES_KEY = 'stillhouse_categories_v1';
const LS_THEME_KEY = 'stillhouse_theme_v1';
const LS_THEME_PREF_KEY = 'stillhouse_theme_v2';
const LS_FEEL_KEY = 'stillhouse_feel_v1';
const LS_ZOOM_KEY = 'stillhouse_zoom_v1';
const LS_LEGACY_CANVAS_KEY = 'stillhouse_canvas_v3';
const LS_BOARDS_KEY = 'stillhouse_boards_v4';
const LS_ONTOLOGY_KEY = 'stillhouse_ontology_v1';
const LS_VIDEO_FEED_KEY = 'stillhouse_video_feed_v1';
const LS_GALLERY_PREFS_KEY = 'stillhouse_gallery_prefs_v1';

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
      connectors: Array.isArray(b.connectors) ? b.connectors : [],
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
      connectors: Array.isArray(legacy.connectors) ? legacy.connectors : [],
    };
    return { activeBoardId: migrated.id, boards: [migrated] };
  }

  const def = buildDefaultBoard(initialItems);
  return { activeBoardId: def.id, boards: [{ ...def, connectors: [] }] };
}

function snapshotOf(board: CanvasBoard): CanvasSnapshot {
  return {
    layouts: board.layouts,
    groups: board.groups,
    notes: board.notes,
    connectors: Array.isArray(board.connectors) ? board.connectors : [],
  };
}

function serializeBoardPayload(board: CanvasBoard): string {
  return JSON.stringify({
    layouts: board.layouts || {},
    groups: Array.isArray(board.groups) ? board.groups : [],
    notes: Array.isArray(board.notes) ? board.notes : [],
    connectors: Array.isArray(board.connectors) ? board.connectors : [],
  });
}

function parseBoardPayload(raw: unknown): {
  layouts: Record<string, CanvasNodeLayout>;
  groups: CanvasGroup[];
  notes: CanvasNote[];
  connectors: CanvasConnector[];
} | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<{
      layouts: Record<string, CanvasNodeLayout>;
      groups: CanvasGroup[];
      notes: CanvasNote[];
      connectors: CanvasConnector[];
    }>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      layouts: parsed.layouts && typeof parsed.layouts === 'object' ? parsed.layouts : {},
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      connectors: Array.isArray(parsed.connectors) ? parsed.connectors : [],
    };
  } catch {
    return null;
  }
}

interface ClipboardEntry {
  item: MoodItem;
  layout: CanvasNodeLayout;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeSection, setActiveSection] = useState<SectionTab>('board');
  const [canvasFilters, setCanvasFilters] = useState<CanvasFilterState>(EMPTY_CANVAS_FILTERS);
  const selectedCategoryId = canvasFilters.categoryId;
  const setSelectedCategoryId = (categoryId: string | null) =>
    setCanvasFilters((prev) => ({ ...prev, categoryId }));
  const [searchQuery, setSearchQuery] = useState('');
  const [boardZoom, setBoardZoom] = useState<number>(() => {
    const saved = Number(localStorage.getItem(LS_ZOOM_KEY));
    return Number.isFinite(saved) && saved >= 0.5 && saved <= 2 ? saved : 1;
  });

  const [themePref, setThemePref] = useState<ThemePreference>(() =>
    parseStoredThemePreference(
      localStorage.getItem(LS_THEME_PREF_KEY),
      localStorage.getItem(LS_THEME_KEY)
    )
  );
  const resolvedTheme = useMemo(() => resolveThemeTokens(themePref), [themePref]);
  const isDark = resolvedTheme.isDark;

  const [feelSettings, setFeelSettings] = useState<FeelSettings>(() =>
    parseFeelSettings(localStorage.getItem(LS_FEEL_KEY))
  );

  const handleToggleSound = () => {
    setFeelSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const handleToggleHaptics = () => {
    setFeelSettings((prev) => ({ ...prev, hapticsEnabled: !prev.hapticsEnabled }));
  };

  const handleSelectThemePreset = (themeId: ThemePresetId) => {
    setThemePref((prev) => ({ ...prev, themeId }));
  };

  const handleSelectAccentColor = (accentId: AccentColorId) => {
    setThemePref((prev) => ({ ...prev, accentId, customAccentHex: null }));
  };

  const handleSelectCustomAccent = (hex: string) => {
    setThemePref((prev) => ({ ...prev, customAccentHex: hex }));
  };

  const handleToggleTheme = () => {
    setThemePref((prev) => ({ ...prev, themeId: toggleLightDarkTheme(prev.themeId) }));
  };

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

  // Cloud sync bookkeeping to skip no-op Firestore writes
  const lastSyncedBoardsRef = useRef<Record<string, string>>({});
  const boardsHydratedUidRef = useRef<string | null>(null);
  const workspaceRef = useRef<BoardWorkspace>(workspace);
  workspaceRef.current = workspace;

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
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [archivePickerOpen, setArchivePickerOpen] = useState(false);
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isCompilingOntology, setIsCompilingOntology] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const [ontology, setOntology] = useState<OntologyState>(() => {
    const stored = loadLocal<OntologyState | null>(LS_ONTOLOGY_KEY, null);
    if (stored && Array.isArray(stored.terms) && stored.terms.length > 0) {
      return stored;
    }
    return compileMoodOntology(
      loadLocal(LS_ITEMS_KEY, SEED_ITEMS),
      loadLocal(LS_CATEGORIES_KEY, DEFAULT_CATEGORIES),
      loadInitialWorkspace(loadLocal(LS_ITEMS_KEY, SEED_ITEMS)).boards
    );
  });

  // Social Video Feed state (local folder videos + workspace folder + archive videos)
  const [feedEngagement, setFeedEngagement] = useState<FeedEngagementState>(() =>
    parseFeedEngagementState(localStorage.getItem(LS_VIDEO_FEED_KEY))
  );
  const [localFolderVideos, setLocalFolderVideos] = useState<FeedVideoEntry[]>([]);
  const [workspaceFolderVideos, setWorkspaceFolderVideos] = useState<FeedVideoEntry[]>([]);
  const [feedFolderFilter, setFeedFolderFilter] = useState<string | null>(null);
  const [feedShuffleSeed, setFeedShuffleSeed] = useState<number>(1);
  const [selectedLocalFolderName, setSelectedLocalFolderName] = useState<string | null>(null);
  const [galleryPrefs, setGalleryPrefs] = useState<GalleryPreferences>(() =>
    parseGalleryPreferences(localStorage.getItem(LS_GALLERY_PREFS_KEY))
  );
  const localObjectUrlsRef = useRef<string[]>([]);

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

  // Sync theme CSS variables, dark class, and local preference
  useEffect(() => {
    applyThemeCssVars(document.documentElement, resolvedTheme);
    localStorage.setItem(LS_THEME_PREF_KEY, JSON.stringify(themePref));
    localStorage.setItem(LS_THEME_KEY, resolvedTheme.isDark ? 'dark' : 'light');
  }, [resolvedTheme, themePref]);

  // Sync tactile sound & haptics preference and install global click/glow listener
  useEffect(() => {
    setTactileFeelSettings(feelSettings);
    localStorage.setItem(LS_FEEL_KEY, JSON.stringify(feelSettings));
  }, [feelSettings]);

  useEffect(() => installGlobalTactileFeedback(), []);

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

  // Persist compiled Auto Ontology
  useEffect(() => {
    try {
      localStorage.setItem(LS_ONTOLOGY_KEY, JSON.stringify(ontology));
    } catch {
      // ignore
    }
  }, [ontology]);

  // Persist Video Feed likes, feeling comments, arrangement & deletions
  useEffect(() => {
    try {
      localStorage.setItem(LS_VIDEO_FEED_KEY, JSON.stringify(feedEngagement));
    } catch {
      // ignore
    }
  }, [feedEngagement]);

  // Persist Device Gallery Auto-Save preferences
  useEffect(() => {
    try {
      localStorage.setItem(LS_GALLERY_PREFS_KEY, JSON.stringify(galleryPrefs));
    } catch {
      // ignore
    }
  }, [galleryPrefs]);

  // Load arranged videos from local workspace media folder
  useEffect(() => {
    let active = true;
    fetch('/api/local-videos')
      .then((r) => (r.ok ? r.json() : { videos: [] }))
      .then((data: { videos?: WorkspaceVideoMeta[] }) => {
        if (!active || !Array.isArray(data.videos)) return;
        setWorkspaceFolderVideos(data.videos.map(buildWorkspaceVideoEntry));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Revoke local Object URLs when replaced/unmounted
  useEffect(() => {
    return () => {
      for (const u of localObjectUrlsRef.current) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
    };
  }, []);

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
        boardsHydratedUidRef.current = null;
        lastSyncedBoardsRef.current = {};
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
        const boardsPath = `users/${uid}/boards`;

        const [catSnap, itemSnap, chatSnap, boardSnap] = await Promise.all([
          getDocs(query(collection(db, catPath), where('ownerId', '==', uid), limit(40))),
          getDocs(query(collection(db, itemsPath), where('ownerId', '==', uid), limit(100))),
          getDocs(query(collection(db, chatPath), where('ownerId', '==', uid), limit(50))),
          getDocs(query(collection(db, boardsPath), where('ownerId', '==', uid), limit(40))),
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

        // Hydrate or migrate multi-board layouts, groups, notes & connectors
        if (boardSnap.empty) {
          const localBoards = workspaceRef.current.boards;
          const batch = writeBatch(db);
          const nextHashes: Record<string, string> = {};
          for (const b of localBoards) {
            const payloadJson = serializeBoardPayload(b);
            if (payloadJson.length <= BLUEPRINT_LIMITS.boardPayloadMax) {
              const title = truncateForFirestore(b.title || 'Untitled Board', BLUEPRINT_LIMITS.boardTitleMax);
              batch.set(doc(db, boardsPath, b.id), {
                ownerId: uid,
                title,
                payloadJson,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              nextHashes[b.id] = `${title}::${payloadJson}`;
            }
          }
          if (Object.keys(nextHashes).length > 0) {
            await batch.commit();
          }
          lastSyncedBoardsRef.current = nextHashes;
        } else {
          const cloudBoards: CanvasBoard[] = [];
          const nextHashes: Record<string, string> = {};
          for (const d of boardSnap.docs) {
            const data = d.data();
            const parsed = parseBoardPayload(data.payloadJson);
            if (!parsed) continue;
            const title = String(data.title || 'Untitled Board');
            const createdAtMs =
              typeof data.createdAt?.toMillis === 'function'
                ? data.createdAt.toMillis()
                : Date.now();
            const b: CanvasBoard = {
              id: d.id,
              title,
              createdAt: createdAtMs,
              layouts: parsed.layouts,
              groups: parsed.groups,
              notes: parsed.notes,
              connectors: parsed.connectors,
            };
            cloudBoards.push(b);
            nextHashes[b.id] = `${title}::${String(data.payloadJson || '')}`;
          }
          if (cloudBoards.length > 0) {
            cloudBoards.sort((a, b) => a.createdAt - b.createdAt);
            const activeId = cloudBoards.some((b) => b.id === workspaceRef.current.activeBoardId)
              ? workspaceRef.current.activeBoardId
              : cloudBoards[0].id;
            setWorkspace({ activeBoardId: activeId, boards: cloudBoards });
            setHistories(() => {
              const map: Record<string, HistoryStack<CanvasSnapshot>> = {};
              for (const b of cloudBoards) {
                map[b.id] = createHistory(snapshotOf(b));
              }
              return map;
            });
            lastSyncedBoardsRef.current = nextHashes;
          }
        }
        boardsHydratedUidRef.current = uid;
      } catch (err) {
        console.error(err);
        showNotice('Could not sync cloud library; showing local board.');
      }
    });
    return () => unsub();
  }, []);

  // Debounced (1.5s) Firestore cloud sync for boards, groups, notes & connectors
  useEffect(() => {
    if (!user || boardsHydratedUidRef.current !== user.uid) return;
    const uid = user.uid;
    const timer = window.setTimeout(async () => {
      const boardsPath = `users/${uid}/boards`;
      for (const b of workspace.boards) {
        const title = truncateForFirestore(
          b.title.trim() || 'Untitled Board',
          BLUEPRINT_LIMITS.boardTitleMax
        );
        const payloadJson = serializeBoardPayload(b);
        if (payloadJson.length > BLUEPRINT_LIMITS.boardPayloadMax) continue;
        const hash = `${title}::${payloadJson}`;
        if (lastSyncedBoardsRef.current[b.id] === hash) continue;
        const isExisting = Boolean(lastSyncedBoardsRef.current[b.id]);
        try {
          await setDoc(
            doc(db, boardsPath, b.id),
            isExisting
              ? {
                  ownerId: uid,
                  title,
                  payloadJson,
                  updatedAt: serverTimestamp(),
                }
              : {
                  ownerId: uid,
                  title,
                  payloadJson,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                },
            { merge: true }
          );
          lastSyncedBoardsRef.current[b.id] = hash;
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `${boardsPath}/${b.id}`);
        }
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [user, workspace.boards]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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
          ? {
              ...b,
              layouts: next.layouts,
              groups: next.groups,
              notes: next.notes,
              connectors: next.connectors,
            }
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
              connectors: nextHist.present.connectors,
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
              connectors: nextHist.present.connectors,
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
    const newBoard: CanvasBoard = { ...buildBlankBoard(title), connectors: [] };
    setWorkspace((prev) => ({
      activeBoardId: newBoard.id,
      boards: [...prev.boards, newBoard],
    }));
    setHistories((prev) => ({
      ...prev,
      [newBoard.id]: createHistory(snapshotOf(newBoard)),
    }));
    setCanvasFilters(EMPTY_CANVAS_FILTERS);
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
      connectors: (source.connectors || []).map((c) => ({ ...c })),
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

  const handleDeleteBoard = async (boardId: string) => {
    if (workspace.boards.length <= 1) return;
    const target = workspace.boards.find((b) => b.id === boardId);
    setWorkspace((prev) => {
      const remaining = prev.boards.filter((b) => b.id !== boardId);
      return {
        activeBoardId: prev.activeBoardId === boardId ? remaining[0].id : prev.activeBoardId,
        boards: remaining,
      };
    });
    delete lastSyncedBoardsRef.current[boardId];
    if (user) {
      const boardsPath = `users/${user.uid}/boards`;
      try {
        await deleteDoc(doc(db, boardsPath, boardId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${boardsPath}/${boardId}`);
      }
    }
    if (target) showNotice(`Deleted board "${target.title}".`);
  };

  const handleChangeBoardTitle = (title: string) => {
    setWorkspace((prev) => ({
      ...prev,
      boards: prev.boards.map((b) => (b.id === activeBoard.id ? { ...b, title } : b)),
    }));
  };

  const handlePlaceArchiveItems = (itemIds: string[]) => {
    if (itemIds.length === 0) return;
    const nextLayouts = { ...activeBoard.layouts };
    let maxZ = Object.values(nextLayouts).reduce((m, l) => Math.max(m, l.zIndex || 0), 1);
    let placed = 0;
    const cols = 3;
    itemIds.forEach((id) => {
      if (nextLayouts[id]) return;
      const col = placed % cols;
      const row = Math.floor(placed / cols);
      maxZ += 1;
      nextLayouts[id] = {
        x: Math.round(-440 + col * 320 + (placed % 2) * 16),
        y: Math.round(-180 + row * 260),
        width: DEFAULT_CARD_WIDTH,
        zIndex: maxZ,
        groupId: null,
      };
      placed += 1;
    });
    if (placed === 0) return;
    applyActiveSnapshot(
      {
        layouts: nextLayouts,
        groups: activeBoard.groups,
        notes: activeBoard.notes,
        connectors: activeBoard.connectors || [],
      },
      true
    );
    showNotice(
      placed === 1
        ? `Added item to "${activeBoard.title}".`
        : `Added ${placed} items to "${activeBoard.title}".`
    );
  };

  const handleFocusItem = (itemId: string) => {
    const boardWithItem =
      (activeBoard.layouts[itemId] ? activeBoard : null) ||
      workspace.boards.find((b) => Boolean(b.layouts[itemId]));
    if (boardWithItem) {
      if (boardWithItem.id !== activeBoard.id) {
        setWorkspace((prev) => ({ ...prev, activeBoardId: boardWithItem.id }));
      }
      setActiveSection('board');
      setCanvasFilters(EMPTY_CANVAS_FILTERS);
      setLightboxItemId(itemId);
    } else {
      setLightboxItemId(itemId);
    }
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
      {
        layouts: nextLayouts,
        groups: activeBoard.groups,
        notes: activeBoard.notes,
        connectors: activeBoard.connectors || [],
      },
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
      triggerTactileFeedback('success');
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
      triggerTactileFeedback('pop');
      showNotice(`Copied ${entries.length} ${entries.length === 1 ? 'item' : 'items'} — press Ctrl+V on any board.`);
    }
  };

  const handlePasteItems = (center?: { x: number; y: number }): string[] => {
    if (clipboardRef.current.length === 0) return [];
    const created = cloneItemsOntoActiveBoard(clipboardRef.current, center, true);
    if (created.length > 0) {
      triggerTactileFeedback('success');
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
      const isVid = isVideoFile(file);
      const mediaType: MediaType = isVid
        ? 'video'
        : file.type.startsWith('audio/')
        ? 'audio'
        : 'image';

      const placeItem = (
        url: string,
        opts?: {
          title?: string;
          aspectRatio?: AspectRatioOption;
          posterUrl?: string;
          duration?: string;
          sourceLabel?: string;
        }
      ) => {
        const title =
          opts?.title ||
          file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') ||
          'Dropped item';
        const aspectRatio: AspectRatioOption =
          opts?.aspectRatio || (mediaType === 'video' ? '16:9' : '4:3');

        const newId = sanitizeSlugId(`${mediaType}-drop-${Date.now()}-${idx}`);
        const newItem: MoodItem = {
          id: newId,
          ownerId: user?.uid || 'local',
          title,
          mediaType,
          mediaUrl: url,
          posterUrl: opts?.posterUrl || '',
          sourceLabel: opts?.sourceLabel || (isVid ? 'Local Video' : 'Dropped File'),
          whySaved: '',
          feeling: '',
          categoryId: categories[0]?.id || 'quiet-wonder',
          aspectRatio,
          duration: opts?.duration || '',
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
            connectors: activeBoard.connectors || [],
          },
          true
        );
        triggerTactileFeedback('success');
        showNotice(`Quick-saved "${title}" — click "Add reflection" anytime.`);
      };

      if (isVid) {
        void extractLocalVideoMetadata(file).then((meta) => {
          placeItem(meta.objectUrl, {
            title: meta.title,
            aspectRatio: meta.aspectRatio,
            posterUrl: meta.posterUrl,
            duration: meta.duration,
            sourceLabel: 'Local Video',
          });
          if (galleryPrefs.autoSaveToDevice) {
            void saveVideoToDeviceGallery({
              src: meta.objectUrl,
              title: meta.title,
              preferShareSheet: galleryPrefs.preferMobileShareSheet,
            });
          }
        });
      } else if (mediaType === 'audio' || file.size > 1_200_000) {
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
        connectors: activeBoard.connectors || [],
      },
      true
    );
    void persistItemToFirestore(newItem);
    if (
      galleryPrefs.autoSaveToDevice &&
      detected.mediaType === 'video' &&
      isDirectDownloadableMediaUrl(url)
    ) {
      void saveVideoToDeviceGallery({
        src: url,
        title: detected.suggestedTitle || 'Saved Video',
        preferShareSheet: galleryPrefs.preferMobileShareSheet,
      });
    }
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
        connectors: activeBoard.connectors || [],
      },
      true
    );

    if (user && canStoreUrlInFirestore(draft.mediaUrl)) {
      await persistItemToFirestore(newItem);
    } else if (user) {
      showNotice('Saved locally (large media files stay in this browser).');
    }

    const catName = categories.find((c) => c.id === draft.categoryId)?.name || 'your board';
    if (
      galleryPrefs.autoSaveToDevice &&
      draft.mediaType === 'video' &&
      isDirectDownloadableMediaUrl(draft.mediaUrl)
    ) {
      void saveVideoToDeviceGallery({
        src: draft.mediaUrl,
        title: draft.title,
        preferShareSheet: galleryPrefs.preferMobileShareSheet,
      });
    }
    triggerTactileFeedback('success');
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

    // Remove from active board immediately and prune orphaned connectors (undoable!)
    const nextLayouts = { ...activeBoard.layouts };
    for (const id of ids) delete nextLayouts[id];
    const nextConnectors = (activeBoard.connectors || []).filter(
      (c) => !idSet.has(c.fromId) && !idSet.has(c.toId)
    );
    applyActiveSnapshot(
      {
        layouts: nextLayouts,
        groups: activeBoard.groups,
        notes: activeBoard.notes,
        connectors: nextConnectors,
      },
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

    triggerTactileFeedback('delete');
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

  const activeBoardPlacedIds = useMemo(
    () => new Set(Object.keys(activeBoard.layouts)),
    [activeBoard.layouts]
  );

  const presentationItems = useMemo(() => {
    const onBoard = items.filter((it) => Boolean(activeBoard.layouts[it.id]));
    const filtered = onBoard.filter((it) => matchesCanvasFilters(it, canvasFilters));
    return filtered.length > 0 ? filtered : onBoard;
  }, [activeBoard.layouts, canvasFilters, items]);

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

  const handleExportPng = async (scale: 2 | 3) => {
    if (isExportingPng) return;
    setIsExportingPng(true);
    try {
      const result = await exportBoardToPng({
        board: activeBoard,
        items,
        categories,
        isDark,
        theme: {
          bgHex: resolvedTheme.preset.bgHex,
          surfaceHex: resolvedTheme.preset.surfaceHex,
          textHex: resolvedTheme.preset.textHex,
          mutedTextHex: resolvedTheme.preset.mutedTextHex,
          dotColorCss: resolvedTheme.preset.dotColorCss,
          glowCss: resolvedTheme.glowCss,
          placeholderBgHex: resolvedTheme.preset.cardPlaceholderBg,
          isDark: resolvedTheme.isDark,
        },
        scale,
      });
      const note =
        result.skippedRemote > 0
          ? ` (${result.skippedRemote} remote ${result.skippedRemote === 1 ? 'image' : 'images'} skipped due to site permissions)`
          : '';
      showNotice(`Exported ${result.width}×${result.height}px PNG${note}.`);
    } catch {
      showNotice('Could not export PNG. Try again or use JSON backup.');
    } finally {
      setIsExportingPng(false);
    }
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
    applyActiveSnapshot(
      { layouts: def.layouts, groups: def.groups, notes: def.notes, connectors: [] },
      true
    );
    showNotice('Board layout reset.');
  };

  // Auto Ontology handlers
  const handleCompileOntology = async () => {
    if (isCompilingOntology) return;
    setIsCompilingOntology(true);
    const localCompiled = compileMoodOntology(items, categories, workspace.boards, ontology);

    try {
      const catById = new Map(categories.map((c) => [c.id, c]));
      const res = await fetch('/api/ai/ontology-compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.slice(0, 40).map((it) => ({
            id: it.id,
            title: it.title,
            mediaType: it.mediaType,
            feeling: it.feeling || 'Unsorted',
            whySaved: it.whySaved || '',
            categoryName: catById.get(it.categoryId)?.name || 'General',
          })),
        }),
      });
      if (res.ok) {
        const aiData = (await res.json()) as {
          terms?: Array<{
            name: string;
            description: string;
            synonyms: string[];
            zoneName: string;
            itemIds: string[];
          }>;
          relations?: Array<{
            fromName: string;
            toName: string;
            relationType: string;
            evidence: string;
          }>;
        };
        const mergedTerms = [...localCompiled.terms];
        const validItemIds = new Set(items.map((i) => i.id));
        for (const aiTerm of aiData.terms || []) {
          const exists = mergedTerms.some(
            (t) => t.name.toLowerCase() === aiTerm.name.trim().toLowerCase()
          );
          if (exists) continue;
          const grounded = (aiTerm.itemIds || []).filter((id) => validItemIds.has(id));
          if (grounded.length === 0) continue;
          const zone =
            categories.find((c) => c.name.toLowerCase() === aiTerm.zoneName.toLowerCase()) ||
            categories[0];
          mergedTerms.push({
            id: sanitizeSlugId(`term-ai-${aiTerm.name}`),
            name: aiTerm.name.trim(),
            description: aiTerm.description.trim(),
            synonyms: Array.isArray(aiTerm.synonyms) ? aiTerm.synonyms.slice(0, 5) : [],
            zoneId: zone?.id || 'general',
            zoneName: zone?.name || aiTerm.zoneName || 'General',
            zoneColor: zone?.accentHex || '#5E5CE6',
            certification: 'draft',
            itemIds: grounded,
            boardIds: [],
            confidence: 0.88,
            updatedAt: new Date().toISOString(),
          });
        }
        setOntology({
          terms: mergedTerms,
          relations: localCompiled.relations,
          meta: {
            ...localCompiled.meta,
            engine: 'gemini',
            termCount: mergedTerms.length,
          },
        });
        triggerTactileFeedback('success');
        showNotice(`Compiled ${mergedTerms.length} ontology concepts.`);
        setIsCompilingOntology(false);
        return;
      }
    } catch {
      // Seamless fallback to deterministic local ontology compiler
    }

    setOntology(localCompiled);
    triggerTactileFeedback('success');
    showNotice(`Compiled ${localCompiled.terms.length} ontology concepts.`);
    setIsCompilingOntology(false);
  };

  const handleUpdateOntologyTerm = (termId: string, patch: Partial<OntologyTerm>) => {
    setOntology((prev) => ({
      ...prev,
      terms: prev.terms.map((t) => (t.id === termId ? { ...t, ...patch } : t)),
    }));
  };

  const handleAddOntologyTerm = (term: OntologyTerm) => {
    setOntology((prev) => ({
      ...prev,
      terms: [term, ...prev.terms],
      meta: { ...prev.meta, termCount: prev.terms.length + 1 },
    }));
    triggerTactileFeedback('success');
    showNotice(`Added concept "${term.name}".`);
  };

  const handleToggleOntologyCertification = (termId: string, next: CertificationStatus) => {
    handleUpdateOntologyTerm(termId, {
      certification: next,
      updatedAt: new Date().toISOString(),
    });
    showNotice(next === 'certified' ? 'Concept certified.' : 'Concept returned to draft.');
  };

  const handleMaterializeOntologyTerm = (term: OntologyTerm) => {
    const result = materializeTermOntoBoard(term, activeBoard, ontology);
    const groupId =
      result.groups.find((g) => g.name.toLowerCase() === term.name.toLowerCase())?.id ||
      `ont-${term.id}`;
    const nextLayouts = { ...activeBoard.layouts };
    for (const itemId of result.assignedItemIds) {
      if (nextLayouts[itemId]) {
        nextLayouts[itemId] = { ...nextLayouts[itemId], groupId };
      }
    }
    applyActiveSnapshot(
      {
        layouts: nextLayouts,
        groups: result.groups,
        notes: activeBoard.notes,
        connectors: result.connectors,
      },
      true
    );
    setActiveSection('board');
    triggerTactileFeedback('success');
    showNotice(`Added "${term.name}" cluster & links to ${activeBoard.title}.`);
  };

  // Social Video Feed computations & handlers
  const allFeedEntries = useMemo(
    () => mergeFeedEntries(localFolderVideos, workspaceFolderVideos, items),
    [localFolderVideos, workspaceFolderVideos, items]
  );

  const arrangedFeedEntries = useMemo(
    () =>
      arrangeFeedVideos(
        allFeedEntries,
        feedEngagement,
        feedFolderFilter,
        feedShuffleSeed
      ),
    [allFeedEntries, feedEngagement, feedFolderFilter, feedShuffleSeed]
  );

  const handleLoadLocalFeedFiles = (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList).filter((f) => isVideoFile(f));
    if (rawFiles.length === 0) {
      showNotice('No video files found in that folder selection.');
      return;
    }

    const firstRel = (rawFiles[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const rootFolder = firstRel.includes('/') ? firstRel.split('/')[0] : 'Local Clips';
    setSelectedLocalFolderName(rootFolder);

    const freshEntries: FeedVideoEntry[] = rawFiles.map((f) => {
      const objUrl = URL.createObjectURL(f);
      localObjectUrlsRef.current.push(objUrl);
      return buildLocalFolderEntry(
        f as File & { webkitRelativePath?: string },
        objUrl,
        undefined,
        rootFolder
      );
    });

    setLocalFolderVideos((prev) => {
      const seen = new Set(prev.map((e) => e.key));
      const added = freshEntries.filter((e) => !seen.has(e.key));
      return [...added, ...prev];
    });
    setFeedFolderFilter(null);
    triggerTactileFeedback('success');
    showNotice(`Arranged ${rawFiles.length} ${rawFiles.length === 1 ? 'video' : 'videos'} from "${rootFolder}".`);

    // Enrich duration, aspect ratio & poster thumbnail asynchronously in small batches
    const toEnrich = rawFiles.slice(0, 30);
    toEnrich.forEach((file, idx) => {
      const targetKey = freshEntries[idx].key;
      window.setTimeout(() => {
        void extractLocalVideoMetadata(file).then((meta) => {
          // Revoke temporary duplicate URL created by extractLocalVideoMetadata since we already keep objUrl
          try {
            URL.revokeObjectURL(meta.objectUrl);
          } catch {
            // ignore
          }
          setLocalFolderVideos((prev) =>
            prev.map((item) =>
              item.key === targetKey
                ? {
                    ...item,
                    duration: meta.duration || item.duration,
                    aspectRatio: meta.aspectRatio || item.aspectRatio,
                    posterUrl: meta.posterUrl || item.posterUrl,
                  }
                : item
            )
          );
        });
      }, idx * 80);
    });
  };

  const handleToggleFeedLike = (key: string) => {
    setFeedEngagement((prev) => toggleFeedLike(prev, key));
  };

  const handleAddFeedComment = (
    key: string,
    input: { feelingTag: string; intensity: 1 | 2 | 3 | 4 | 5; text: string }
  ) => {
    setFeedEngagement((prev) => addFeelingComment(prev, key, input));
    const entry = allFeedEntries.find((e) => e.key === key);
    if (entry?.archiveItemId) {
      void handleUpdateItem(entry.archiveItemId, {
        feeling: input.feelingTag,
        whySaved: input.text,
      });
    }
    triggerTactileFeedback('success');
    showNotice('Saved feeling note.');
  };

  const handleDeleteFeedComment = (key: string, commentId: string) => {
    setFeedEngagement((prev) => deleteFeelingComment(prev, key, commentId));
    showNotice('Removed feeling note.');
  };

  const handleDeleteFeedVideo = async (entry: FeedVideoEntry) => {
    setFeedEngagement((prev) => markVideoDeleted(prev, entry.key));
    if (entry.archiveItemId) {
      await handleDeleteItems([entry.archiveItemId]);
    } else {
      triggerTactileFeedback('delete');
      showNotice(`Removed "${entry.title}" from feed.`);
    }
  };

  const handleRestoreLastDeletedFeedVideo = () => {
    const lastKey = feedEngagement.deletedKeys[feedEngagement.deletedKeys.length - 1];
    if (!lastKey) return;
    setFeedEngagement((prev) => restoreDeletedVideo(prev, lastKey));
    triggerTactileFeedback('pop');
    showNotice('Restored video to feed.');
  };

  const handleSaveFeedVideoToBoard = async (entry: FeedVideoEntry) => {
    if (entry.archiveItemId) {
      showNotice('Already saved on your Mood Board.');
      return;
    }
    const comments = feedEngagement.commentsByKey[entry.key] || [];
    const latestComment = comments[0];
    await handleSaveNewItem({
      title: entry.title,
      mediaType: 'video',
      mediaUrl: entry.src,
      posterUrl: entry.posterUrl || '',
      sourceLabel: entry.folderPath,
      whySaved: latestComment?.text || `Saved from ${entry.folderPath}`,
      feeling: latestComment?.feelingTag || categories[0]?.name || 'Calm & Grounded',
      categoryId: categories[0]?.id || 'quiet-wonder',
      aspectRatio: entry.aspectRatio || '9:16',
      duration: entry.duration || '',
      aiAnalysis: '',
      transcript: '',
    });
  };

  const handleToggleAutoSaveToDevice = () => {
    setGalleryPrefs((prev) => {
      const next = { ...prev, autoSaveToDevice: !prev.autoSaveToDevice };
      showNotice(
        next.autoSaveToDevice
          ? 'Auto-Save to Gallery enabled for new videos.'
          : 'Auto-Save to Gallery disabled.'
      );
      return next;
    });
  };

  const handleDownloadFeedVideo = async (entry: FeedVideoEntry) => {
    const res = await saveVideoToDeviceGallery({
      src: entry.src,
      title: entry.title,
      preferShareSheet: galleryPrefs.preferMobileShareSheet,
    });
    if (res.status === 'saved-download' || res.status === 'shared-gallery') {
      triggerTactileFeedback('success');
    }
    showNotice(res.message);
  };

  const handleDownloadDirectVideoUrl = async (
    rawUrl: string,
    alsoAddToFeed: boolean
  ): Promise<{ ok: boolean; message: string }> => {
    const trimmed = rawUrl.trim();
    const detected = detectMediaFromUrl(trimmed);
    const title = detected.suggestedTitle || 'Downloaded Video';
    const res = await saveVideoToDeviceGallery({
      src: trimmed,
      title,
      preferShareSheet: galleryPrefs.preferMobileShareSheet,
    });
    const ok = res.status === 'saved-download' || res.status === 'shared-gallery';
    if (ok) {
      if (alsoAddToFeed) {
        const entry: FeedVideoEntry = {
          key: `url:${trimmed}`,
          id: `url-${Date.now()}`,
          title,
          src: trimmed,
          posterUrl: '',
          folderPath: 'Downloaded Clips',
          relativePath: `Downloaded Clips/${res.filename}`,
          fileName: res.filename,
          duration: '',
          aspectRatio: '9:16',
          sizeBytes: 0,
          lastModified: Date.now(),
          source: 'local-folder',
        };
        setLocalFolderVideos((prev) =>
          prev.some((v) => v.key === entry.key || v.src === entry.src) ? prev : [entry, ...prev]
        );
      }
      triggerTactileFeedback('success');
      showNotice(res.message);
    }
    return { ok, message: res.message };
  };

  const isCanvasView = activeSection === 'board';

  return (
    <div
      id="top"
      className="min-h-screen flex flex-col bg-[var(--sh-bg)] text-[var(--sh-text)] transition-colors duration-300"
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
        onExportPng={handleExportPng}
        isExportingPng={isExportingPng}
        onShareBoard={handleShareBoard}
        onOpenCurator={() => {
          setCompanionOpen(false);
          setCuratorOpen(true);
        }}
        onOpenCompanion={() => {
          setCuratorOpen(false);
          setCompanionOpen(true);
        }}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenPresentation={() => setPresentationOpen(true)}
        onResetCanvasLayout={handleResetCanvasLayout}
        isDark={isDark}
        themePref={themePref}
        resolvedTheme={resolvedTheme}
        onSelectThemePreset={handleSelectThemePreset}
        onSelectAccentColor={handleSelectAccentColor}
        onSelectCustomAccent={handleSelectCustomAccent}
        onToggleTheme={handleToggleTheme}
        feelSettings={feelSettings}
        onToggleSound={handleToggleSound}
        onToggleHaptics={handleToggleHaptics}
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
            isDark={isDark}
            items={items}
            categories={categories}
            layouts={activeBoard.layouts}
            groups={activeBoard.groups}
            notes={activeBoard.notes}
            connectors={activeBoard.connectors || []}
            filters={canvasFilters}
            onChangeFilters={setCanvasFilters}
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
            onOpenOntology={() => setActiveSection('ontology')}
            onOpenFeed={() => setActiveSection('feed')}
            onOpenCompanion={() => {
              setCuratorOpen(false);
              setCompanionOpen(true);
            }}
            onOpenArchivePicker={() => setArchivePickerOpen(true)}
            onOpenSave={() => {
              setPendingDraft(null);
              setSaveModalOpen(true);
            }}
            onNotify={showNotice}
          />
        </main>
      ) : activeSection === 'feed' ? (
        <main key="feed" className="flex-1 w-full overflow-hidden">
          <VideoFeedView
            entries={arrangedFeedEntries}
            allEntries={allFeedEntries}
            allEntriesCount={allFeedEntries.length}
            engagement={feedEngagement}
            folderFilter={feedFolderFilter}
            selectedFolderName={selectedLocalFolderName}
            onChangeFolderFilter={setFeedFolderFilter}
            onChangeSortMode={(sortMode: FeedSortMode) =>
              setFeedEngagement((prev) => ({ ...prev, sortMode }))
            }
            onChangeFilterMode={(filterMode: FeedFilterMode) =>
              setFeedEngagement((prev) => ({ ...prev, filterMode }))
            }
            onReshuffle={() => setFeedShuffleSeed((s) => s + 1)}
            onLoadLocalFiles={handleLoadLocalFeedFiles}
            onToggleLike={handleToggleFeedLike}
            onAddComment={handleAddFeedComment}
            onDeleteComment={handleDeleteFeedComment}
            onDeleteVideo={handleDeleteFeedVideo}
            onRestoreLastDeleted={handleRestoreLastDeletedFeedVideo}
            onSaveVideoToBoard={handleSaveFeedVideoToBoard}
            autoSaveToDevice={galleryPrefs.autoSaveToDevice}
            onToggleAutoSave={handleToggleAutoSaveToDevice}
            onDownloadVideo={handleDownloadFeedVideo}
            onDownloadFromUrl={handleDownloadDirectVideoUrl}
          />
        </main>
      ) : (
        <main
          key={activeSection}
          className="sh-animate-fade-up flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-5 sm:py-6 space-y-5"
        >
          {activeSection === 'ontology' ? (
            <OntologyView
              ontology={ontology}
              items={items}
              categories={categories}
              boards={workspace.boards}
              isDark={isDark}
              isCompiling={isCompilingOntology}
              onCompileOntology={handleCompileOntology}
              onUpdateTerm={handleUpdateOntologyTerm}
              onAddTerm={handleAddOntologyTerm}
              onToggleCertification={handleToggleOntologyCertification}
              onMaterializeTerm={handleMaterializeOntologyTerm}
              onOpenItemLightbox={(it) => setLightboxItemId(it.id)}
              onFocusItemOnBoard={handleFocusItem}
            />
          ) : activeSection === 'categories' ? (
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
                  <h1 className="font-display text-3xl sm:text-5xl font-normal tracking-tight text-[var(--sh-text)] [text-wrap:balance]">
                    {sectionTitle}
                  </h1>
                  <p className="mt-2.5 text-sm sm:text-base text-[var(--sh-muted)] leading-relaxed">
                    {sectionSubtitle}
                  </p>
                </div>

                {/* Search + card zoom controls for section archives */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[var(--sh-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter items..."
                      aria-label="Search saved items"
                      className="stitch-glass w-48 pl-8 pr-3 py-1.5 text-xs rounded-full text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35 transition-all"
                    />
                  </div>
                  <div className="stitch-glass flex items-center gap-1 rounded-full px-1.5 py-1">
                    <button
                      type="button"
                      onClick={() => setBoardZoom((z) => clampZoom(z - 0.2, 0.5, 2))}
                      aria-label="Smaller cards"
                      className="sh-press p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-[11px] font-mono tabular-nums px-1 text-[var(--sh-muted)]">
                      {Math.round(boardZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setBoardZoom((z) => clampZoom(z + 0.2, 0.5, 2))}
                      aria-label="Larger cards"
                      className="sh-press p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </section>

              {/* Visual Mood Strip (smooth horizontal visual selector inspired by reference theme) */}
              <section aria-label="Filter by feeling category" className="flex items-center gap-3 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId(null)}
                  className={`sh-press sh-edge-glow shrink-0 inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-2xl border text-xs font-medium transition-all ${
                    selectedCategoryId === null
                      ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] border-transparent shadow-sm'
                      : 'bg-[var(--sh-surface)] text-[var(--sh-text)] border-[var(--sh-border)] hover:bg-[var(--sh-surface-muted)]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center text-[11px] font-mono tabular-nums ${
                      selectedCategoryId === null
                        ? 'bg-white/15'
                        : 'bg-[var(--sh-surface-muted)] text-[var(--sh-muted)]'
                    }`}
                  >
                    {items.filter((i) => i.mediaType === activeSection).length}
                  </span>
                  <span>All</span>
                </button>

                {categories.map((cat) => {
                  const thumbItem = items.find(
                    (i) =>
                      i.categoryId === cat.id &&
                      (i.mediaType === 'image' ? Boolean(i.mediaUrl) : Boolean(i.posterUrl))
                  );
                  const thumbSrc =
                    thumbItem?.mediaType === 'image'
                      ? thumbItem.mediaUrl
                      : thumbItem?.posterUrl || '';
                  const isActive = selectedCategoryId === cat.id;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(isActive ? null : cat.id)}
                      className={`sh-press sh-edge-glow shrink-0 inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-2xl border text-xs font-medium transition-all ${
                        isActive
                          ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] border-transparent shadow-sm'
                          : 'bg-[var(--sh-surface)] text-[var(--sh-text)] border-[var(--sh-border)] hover:bg-[var(--sh-surface-muted)]'
                      }`}
                    >
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-xl object-cover shrink-0 bg-[var(--sh-surface-muted)]"
                        />
                      ) : (
                        <span
                          className="w-9 h-9 rounded-xl shrink-0"
                          style={{ backgroundColor: cat.accentHex }}
                        />
                      )}
                      <span className="whitespace-nowrap">{cat.name}</span>
                    </button>
                  );
                })}
              </section>

              {filteredItems.length === 0 ? (
                <div className="py-20 px-6 text-center border border-dashed border-[var(--sh-border)] rounded-2xl bg-[var(--sh-surface)]/50">
                  <p className="font-display text-2xl text-[var(--sh-text)] mb-2">
                    Nothing saved in this view yet
                  </p>
                  <p className="text-sm text-[var(--sh-muted)] mb-6 max-w-md mx-auto">
                    Paste a link, upload a photo or clip, or use Quick Save to capture inspiration.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDraft(null);
                      setSaveModalOpen(true);
                    }}
                    className="sh-press inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-full bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] shadow-sm"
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
      {activeSection !== 'feed' && (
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
      )}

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

      {/* Ctrl+K Command Palette */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        items={items}
        categories={categories}
        boards={workspace.boards}
        activeBoardId={activeBoard.id}
        isDark={isDark}
        activeThemeId={themePref.themeId}
        onSelectThemePreset={handleSelectThemePreset}
        onSelectBoard={handleSelectBoard}
        onCreateBoard={handleCreateBoard}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          if (sec !== 'board') setSelectedCategoryId(null);
        }}
        onFocusItem={handleFocusItem}
        onOpenArchivePicker={() => setArchivePickerOpen(true)}
        onOpenPresentation={() => setPresentationOpen(true)}
        onOpenSave={() => {
          setPendingDraft(null);
          setSaveModalOpen(true);
        }}
        onToggleTheme={handleToggleTheme}
        onExportPng={handleExportPng}
        onFilterMissingReflection={() => {
          setActiveSection('board');
          setCanvasFilters({ ...EMPTY_CANVAS_FILTERS, reflectionStatus: 'missing' });
          showNotice('Filtered to items awaiting reflection.');
        }}
      />

      {/* Add from Archive Picker Drawer */}
      <ArchivePickerDrawer
        open={archivePickerOpen}
        onClose={() => setArchivePickerOpen(false)}
        boardTitle={activeBoard.title}
        items={items}
        categories={categories}
        placedIds={activeBoardPlacedIds}
        onPlaceItems={handlePlaceArchiveItems}
      />

      {/* Full-Screen Board Presentation / Slideshow Mode */}
      <PresentationModal
        open={presentationOpen}
        boardTitle={activeBoard.title}
        items={presentationItems}
        categories={categories}
        isPlayingAudioId={playingAudioId}
        onToggleAudio={handleToggleAudio}
        onClose={() => setPresentationOpen(false)}
      />

      {/* Crisp Floating Toast Feedback */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="sh-animate-pop fixed bottom-5 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2.5 pl-2.5 pr-3.5 py-2 rounded-full bg-[var(--sh-text)] text-[var(--sh-surface)] text-xs font-medium shadow-xl border border-white/10"
        >
          <span className="w-5 h-5 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0">
            <Check className="w-3 h-3" strokeWidth={2.75} />
          </span>
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            aria-label="Dismiss message"
            className="sh-press opacity-65 hover:opacity-100 ml-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
