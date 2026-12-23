import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  FolderMinus,
  FolderPlus,
  GripVertical,
  Hand,
  Image as ImageIcon,
  Layers,
  Magnet,
  Maximize2,
  MessageSquare,
  Minus,
  MoreVertical,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Redo2,
  Scan,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AlignmentGuide,
  CanvasGroup,
  CanvasNodeLayout,
  CanvasNote,
  CanvasTool,
  MoodCategory,
  MoodItem,
} from '../types/mood';
import {
  clampCardHeight,
  clampCardWidth,
  computeCardHeight,
  computeContentBounds,
  computeGroupBounds,
  computeSnapAndGuides,
  findDropTargetGroup,
  fitViewportToBounds,
  getEffectiveCardHeight,
  getItemsInMarquee,
  GROUP_COLORS,
  GROUP_HEADER_HEIGHT,
  resolveCanvasSizePreset,
  scaleGroupMembers,
  translateNodes,
  type BoundingBox,
} from '../utils/canvasLogic';
import { HoverVideoMedia } from './HoverVideoMedia';
import { HoverMetadataPopover } from './HoverMetadataPopover';
import { needsReflectionNote } from '../utils/moodLogic';

export interface CanvasSnapshot {
  layouts: Record<string, CanvasNodeLayout>;
  groups: CanvasGroup[];
  notes: CanvasNote[];
}

interface StitchCanvasProps {
  boardId: string;
  items: MoodItem[];
  categories: MoodCategory[];
  layouts: Record<string, CanvasNodeLayout>;
  groups: CanvasGroup[];
  notes: CanvasNote[];
  selectedCategoryId: string | null;
  onSelectCategory: (catId: string | null) => void;
  onApplySnapshot: (next: CanvasSnapshot, pushToHistory: boolean) => void;
  onBeginBatch: () => void;
  onCommitBatch: (changed: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicateItems: (ids: string[]) => string[];
  onCopyItems: (ids: string[]) => void;
  onPasteItems: (center?: { x: number; y: number }) => string[];
  hasClipboard: boolean;
  onDropFiles: (files: File[], worldCenter: { x: number; y: number }) => void;
  onQuickSaveUrl: (url: string, worldCenter: { x: number; y: number }) => void;
  onOpenLightbox: (item: MoodItem) => void;
  onEditReflection: (item: MoodItem) => void;
  onDeleteItems: (ids: string[]) => void;
  isPlayingAudioId: string | null;
  onToggleAudio: (item: MoodItem) => void;
  onOpenCurator: () => void;
  onOpenCompanion: () => void;
  onOpenSave: () => void;
  onNotify: (msg: string) => void;
}

type Corner = 'nw' | 'ne' | 'sw' | 'se';

type DragGesture =
  | {
      kind: 'pan';
      startClientX: number;
      startClientY: number;
      origPanX: number;
      origPanY: number;
    }
  | {
      kind: 'move-items';
      startClientX: number;
      startClientY: number;
      itemIds: string[];
      noteIds: string[];
      isGroupDrag: boolean;
      origLayouts: Record<string, CanvasNodeLayout>;
      origNotes: CanvasNote[];
      lastLayouts: Record<string, CanvasNodeLayout>;
      moved: boolean;
    }
  | {
      kind: 'resize-item';
      itemId: string;
      corner: Corner;
      startClientX: number;
      startClientY: number;
      origLayout: CanvasNodeLayout;
      origHeight: number;
      ratio: number;
      origLayouts: Record<string, CanvasNodeLayout>;
      changed: boolean;
    }
  | {
      kind: 'resize-group';
      groupId: string;
      corner: Corner;
      startClientX: number;
      startClientY: number;
      origBounds: BoundingBox;
      anchor: { x: number; y: number };
      origLayouts: Record<string, CanvasNodeLayout>;
      changed: boolean;
    }
  | {
      kind: 'marquee';
      startWorldX: number;
      startWorldY: number;
      currentWorldX: number;
      currentWorldY: number;
    };

const needsReflection = needsReflectionNote;

export function StitchCanvas({
  boardId,
  items,
  categories,
  layouts,
  groups,
  notes,
  selectedCategoryId,
  onSelectCategory,
  onApplySnapshot,
  onBeginBatch,
  onCommitBatch,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onDuplicateItems,
  onCopyItems,
  onPasteItems,
  hasClipboard,
  onDropFiles,
  onQuickSaveUrl,
  onOpenLightbox,
  onEditReflection,
  onDeleteItems,
  isPlayingAudioId,
  onToggleAudio,
  onOpenCurator,
  onOpenCompanion,
  onOpenSave,
  onNotify,
}: StitchCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<DragGesture | null>(null);
  const spaceDownRef = useRef(false);
  const dropTargetRef = useRef<string | null | undefined>(undefined);

  const [tool, setTool] = useState<CanvasTool>('select');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [popoverItemId, setPopoverItemId] = useState<string | null>(null);
  const popoverEnterTimerRef = useRef<number | null>(null);
  const popoverLeaveTimerRef = useRef<number | null>(null);
  const [dropTargetGroupId, setDropTargetGroupId] = useState<string | null>(null);
  const [guides, setGuides] = useState<AlignmentGuide[]>([]);
  const [marquee, setMarquee] = useState<BoundingBox | null>(null);
  const [moreMenuId, setMoreMenuId] = useState<string | null>(null);
  const [groupMenuId, setGroupMenuId] = useState<string | null>(null);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [isDragOverFiles, setIsDragOverFiles] = useState(false);

  const clearPopoverTimers = () => {
    if (popoverEnterTimerRef.current) {
      window.clearTimeout(popoverEnterTimerRef.current);
      popoverEnterTimerRef.current = null;
    }
    if (popoverLeaveTimerRef.current) {
      window.clearTimeout(popoverLeaveTimerRef.current);
      popoverLeaveTimerRef.current = null;
    }
  };

  useEffect(() => () => clearPopoverTimers(), []);

  const handleCardMouseEnter = (itemId: string) => {
    clearPopoverTimers();
    setHoveredItemId(itemId);
    if (!gestureRef.current) {
      popoverEnterTimerRef.current = window.setTimeout(() => {
        if (!gestureRef.current) setPopoverItemId(itemId);
      }, 200);
    }
  };

  const handleCardMouseLeave = (itemId: string) => {
    clearPopoverTimers();
    setHoveredItemId((prev) => (prev === itemId ? null : prev));
    popoverLeaveTimerRef.current = window.setTimeout(() => {
      setPopoverItemId((prev) => (prev === itemId ? null : prev));
    }, 150);
  };

  // Only show items that actually belong to this board (so newly created boards start blank!)
  const boardItems = useMemo(
    () => items.filter((it) => Boolean(layouts[it.id])),
    [items, layouts]
  );

  const visibleItems = useMemo(() => {
    if (!selectedCategoryId) return boardItems;
    return boardItems.filter((it) => it.categoryId === selectedCategoryId);
  }, [boardItems, selectedCategoryId]);

  const missingReflectionCount = useMemo(
    () => boardItems.filter(needsReflection).length,
    [boardItems]
  );

  // Fit board nicely whenever switching to a different board
  const fittedBoardIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (fittedBoardIdRef.current === boardId) return;
    const el = containerRef.current;
    if (!el) return;
    fittedBoardIdRef.current = boardId;
    setSelectedIds([]);
    setSelectedGroupId(null);
    setMoreMenuId(null);
    setGroupMenuId(null);
    setGuides([]);
    setDropTargetGroupId(null);

    const bounds = computeContentBounds(boardItems, layouts, notes);
    if (!bounds) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const fitted = fitViewportToBounds(
      bounds,
      el.clientWidth || 1440,
      el.clientHeight || 900,
      140
    );
    setZoom(fitted.zoom);
    setPan(fitted.pan);
  }, [boardId, boardItems, layouts, notes]);

  // Center coordinates for paste / quick-save
  const getViewportWorldCenter = () => {
    return {
      x: Math.round(-pan.x / zoom),
      y: Math.round(-pan.y / zoom),
    };
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.code === 'Space' && !typing) {
        spaceDownRef.current = true;
      }

      if (typing) return;

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        onRedo();
        return;
      }
      if (mod && key === 'd') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          const created = onDuplicateItems(selectedIds);
          if (created.length > 0) setSelectedIds(created);
        }
        return;
      }
      if (mod && key === 'c') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          onCopyItems(selectedIds);
        }
        return;
      }
      if (mod && key === 'v' && hasClipboard) {
        e.preventDefault();
        const pasted = onPasteItems(getViewportWorldCenter());
        if (pasted.length > 0) setSelectedIds(pasted);
        return;
      }
      if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey && selectedGroupId) {
          handleUngroup(selectedGroupId);
        } else if (selectedIds.length >= 1) {
          handleCreateGroupFromSelection();
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        onDeleteItems(selectedIds);
        setSelectedIds([]);
        return;
      }

      if (e.key === 'Escape') {
        setSelectedIds([]);
        setSelectedGroupId(null);
        setMoreMenuId(null);
        setGroupMenuId(null);
        setGuides([]);
        setDropTargetGroupId(null);
        setTool('select');
      } else if (key === 'v') {
        setTool('select');
      } else if (key === 'h') {
        setTool('hand');
      } else if (key === 't') {
        setTool('note');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  // External clipboard paste of image files or URLs when internal clipboard is empty
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (!e.clipboardData) return;

      const files = Array.from(e.clipboardData.files || []).filter(
        (f) => f.type.startsWith('image/') || f.type.startsWith('video/') || f.type.startsWith('audio/')
      );
      if (files.length > 0) {
        e.preventDefault();
        onDropFiles(files, getViewportWorldCenter());
        return;
      }

      const text = e.clipboardData.getData('text/plain')?.trim();
      if (text && /^https?:\/\//i.test(text) && !hasClipboard) {
        e.preventDefault();
        onQuickSaveUrl(text, getViewportWorldCenter());
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const clientToWorld = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    const rect = el ? el.getBoundingClientRect() : { left: 0, top: 0, width: 1440, height: 900 };
    const cx = clientX - rect.left - rect.width / 2;
    const cy = clientY - rect.top - rect.height / 2;
    return {
      x: (cx - pan.x) / zoom,
      y: (cy - pan.y) / zoom,
    };
  };

  const handleFitView = () => {
    const el = containerRef.current;
    const bounds = computeContentBounds(visibleItems, layouts, notes);
    if (!el || !bounds) return;
    const fitted = fitViewportToBounds(bounds, el.clientWidth, el.clientHeight, 140);
    setZoom(fitted.zoom);
    setPan(fitted.pan);
  };

  const bringToFront = (ids: string[]) => {
    const maxZ = Object.values(layouts).reduce((m, l) => Math.max(m, l.zIndex || 0), 1);
    const nextLayouts = { ...layouts };
    let z = maxZ;
    for (const id of ids) {
      if (nextLayouts[id]) {
        z += 1;
        nextLayouts[id] = { ...nextLayouts[id], zIndex: z };
      }
    }
    onApplySnapshot({ layouts: nextLayouts, groups, notes }, true);
  };

  const handleCreateGroupFromSelection = () => {
    if (selectedIds.length === 0) {
      onNotify('Select 1 or more items first (Shift+click or drag a box).');
      return;
    }
    const groupId = `group-${Date.now()}`;
    const colorHex = GROUP_COLORS[groups.length % GROUP_COLORS.length];
    const nextGroup: CanvasGroup = {
      id: groupId,
      name: `Group ${groups.length + 1}`,
      colorHex,
      createdAt: Date.now(),
    };
    const nextLayouts = { ...layouts };
    for (const id of selectedIds) {
      if (nextLayouts[id]) {
        nextLayouts[id] = { ...nextLayouts[id], groupId };
      }
    }
    onApplySnapshot({ layouts: nextLayouts, groups: [...groups, nextGroup], notes }, true);
    setSelectedIds([]);
    setSelectedGroupId(groupId);
    setEditingGroupId(groupId);
    setGroupNameDraft(nextGroup.name);
    onNotify(`Grouped ${selectedIds.length} ${selectedIds.length === 1 ? 'item' : 'items'}.`);
  };

  const handleUngroup = (groupId: string) => {
    const nextLayouts = { ...layouts };
    for (const id of Object.keys(nextLayouts)) {
      if (nextLayouts[id].groupId === groupId) {
        nextLayouts[id] = { ...nextLayouts[id], groupId: null };
      }
    }
    const nextNotes = notes.map((n) => (n.groupId === groupId ? { ...n, groupId: null } : n));
    onApplySnapshot(
      {
        layouts: nextLayouts,
        groups: groups.filter((g) => g.id !== groupId),
        notes: nextNotes,
      },
      true
    );
    if (selectedGroupId === groupId) setSelectedGroupId(null);
    onNotify('Group ungrouped.');
  };

  const handleAssignItemToGroup = (itemId: string, groupId: string | null) => {
    if (!layouts[itemId]) return;
    onApplySnapshot(
      {
        layouts: { ...layouts, [itemId]: { ...layouts[itemId], groupId } },
        groups,
        notes,
      },
      true
    );
    setGroupMenuId(null);
    setMoreMenuId(null);
    onNotify(groupId ? 'Added to group.' : 'Removed from group.');
  };

  const handleResizeSelectionPreset = (preset: 'small' | 'medium' | 'large') => {
    const targetWidth = resolveCanvasSizePreset(preset);
    if (selectedGroupId) {
      const bounds = computeGroupBounds(selectedGroupId, visibleItems, layouts, notes, 0);
      if (!bounds) return;
      const memberIds = visibleItems
        .filter((i) => layouts[i.id]?.groupId === selectedGroupId)
        .map((i) => i.id);
      if (memberIds.length === 0) return;
      const avgWidth =
        memberIds.reduce((s, id) => s + (layouts[id]?.width || 290), 0) / memberIds.length;
      const factor = targetWidth / Math.max(100, avgWidth);
      const anchor = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
      onApplySnapshot(
        {
          layouts: scaleGroupMembers(selectedGroupId, visibleItems, layouts, anchor, factor),
          groups,
          notes,
        },
        true
      );
      return;
    }
    if (selectedIds.length === 0) return;
    const nextLayouts = { ...layouts };
    for (const id of selectedIds) {
      if (nextLayouts[id]) {
        nextLayouts[id] = {
          ...nextLayouts[id],
          width: clampCardWidth(targetWidth),
          height: undefined,
        };
      }
    }
    onApplySnapshot({ layouts: nextLayouts, groups, notes }, true);
  };

  const handleStepItemWidth = (itemId: string, delta: number) => {
    const cur = layouts[itemId];
    if (!cur) return;
    const nextWidth = clampCardWidth(cur.width + delta);
    const scale = nextWidth / Math.max(1, cur.width);
    const nextHeight = typeof cur.height === 'number' ? clampCardHeight(cur.height * scale) : undefined;
    onApplySnapshot(
      {
        layouts: { ...layouts, [itemId]: { ...cur, width: nextWidth, height: nextHeight } },
        groups,
        notes,
      },
      true
    );
  };

  const handleResetAspectRatio = (itemId: string) => {
    const cur = layouts[itemId];
    if (!cur) return;
    onApplySnapshot(
      {
        layouts: { ...layouts, [itemId]: { ...cur, height: undefined } },
        groups,
        notes,
      },
      true
    );
    setMoreMenuId(null);
    onNotify('Aspect ratio restored.');
  };

  const commitGroupName = (groupId: string) => {
    const clean = groupNameDraft.trim() || 'Untitled Group';
    onApplySnapshot(
      {
        layouts,
        groups: groups.map((g) => (g.id === groupId ? { ...g, name: clean } : g)),
        notes,
      },
      true
    );
    setEditingGroupId(null);
  };

  // Drag & drop files directly onto canvas
  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragOverFiles) setIsDragOverFiles(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragOverFiles(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverFiles(false);
    const files = Array.from(e.dataTransfer.files || []).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/') || f.type.startsWith('audio/')
    );
    if (files.length === 0) return;
    const world = clientToWorld(e.clientX, e.clientY);
    onDropFiles(files, world);
  };

  // Pointer handlers on canvas stage
  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || tool === 'hand' || spaceDownRef.current) {
      e.preventDefault();
      gestureRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'note' && e.button === 0) {
      const world = clientToWorld(e.clientX, e.clientY);
      const maxZ = Object.values(layouts).reduce((m, l) => Math.max(m, l.zIndex || 0), 1);
      const noteId = `note-${Date.now()}`;
      const newNote: CanvasNote = {
        id: noteId,
        x: Math.round(world.x - 110),
        y: Math.round(world.y - 40),
        width: 220,
        text: '',
        groupId: null,
        zIndex: maxZ + 1,
      };
      onApplySnapshot({ layouts, groups, notes: [...notes, newNote] }, true);
      setEditingNoteId(noteId);
      setTool('select');
      return;
    }

    if (e.button === 0) {
      const world = clientToWorld(e.clientX, e.clientY);
      setSelectedIds([]);
      setSelectedGroupId(null);
      setMoreMenuId(null);
      setGroupMenuId(null);
      gestureRef.current = {
        kind: 'marquee',
        startWorldX: world.x,
        startWorldY: world.y,
        currentWorldX: world.x,
        currentWorldY: world.y,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g) return;

    if (g.kind === 'pan') {
      setPan({
        x: g.origPanX + (e.clientX - g.startClientX),
        y: g.origPanY + (e.clientY - g.startClientY),
      });
      return;
    }

    if (g.kind === 'move-items') {
      let dx = (e.clientX - g.startClientX) / zoom;
      let dy = (e.clientY - g.startClientY) / zoom;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) g.moved = true;

      const useSnap = snapEnabled && !e.altKey;
      let nextGuides: AlignmentGuide[] = [];

      if (useSnap && g.itemIds.length === 1 && !g.isGroupDrag) {
        const primaryId = g.itemIds[0];
        const origL = g.origLayouts[primaryId];
        const item = visibleItems.find((it) => it.id === primaryId);
        if (origL && item) {
          const movingBox: BoundingBox = {
            x: origL.x + dx,
            y: origL.y + dy,
            width: origL.width,
            height: getEffectiveCardHeight(origL, item.aspectRatio, item.mediaType),
          };
          const otherBoxes: BoundingBox[] = visibleItems
            .filter((it) => !g.itemIds.includes(it.id) && g.origLayouts[it.id])
            .map((it) => {
              const l = g.origLayouts[it.id];
              return {
                x: l.x,
                y: l.y,
                width: l.width,
                height: getEffectiveCardHeight(l, it.aspectRatio, it.mediaType),
              };
            });
          const snapped = computeSnapAndGuides(movingBox, otherBoxes, 8, 12);
          dx += snapped.dx;
          dy += snapped.dy;
          nextGuides = snapped.guides;
        }
      } else if (useSnap) {
        dx = Math.round(dx / 12) * 12;
        dy = Math.round(dy / 12) * 12;
      }

      setGuides(nextGuides);
      const nextLayouts = translateNodes(g.origLayouts, g.itemIds, dx, dy);
      g.lastLayouts = nextLayouts;
      const nextNotes =
        g.noteIds.length > 0
          ? g.origNotes.map((n) =>
              g.noteIds.includes(n.id)
                ? { ...n, x: Math.round(n.x + dx), y: Math.round(n.y + dy) }
                : n
            )
          : notes;

      // Live drop-target group detection when dragging a single item or ungrouped items
      if (!g.isGroupDrag && g.itemIds.length >= 1 && groups.length > 0) {
        const primaryId = g.itemIds[0];
        const movedL = nextLayouts[primaryId];
        const movedItem = visibleItems.find((it) => it.id === primaryId);
        if (movedL && movedItem) {
          const h = getEffectiveCardHeight(movedL, movedItem.aspectRatio, movedItem.mediaType);
          const center = { x: movedL.x + movedL.width / 2, y: movedL.y + h / 2 };
          const groupBoundsList = groups
            .map((grp) => ({
              id: grp.id,
              bounds: computeGroupBounds(grp.id, visibleItems, g.origLayouts, g.origNotes),
            }))
            .filter((x): x is { id: string; bounds: BoundingBox } => Boolean(x.bounds));
          const target = findDropTargetGroup(center, movedL.groupId, groupBoundsList, 18);
          dropTargetRef.current = target;
          setDropTargetGroupId(typeof target === 'string' ? target : null);
        }
      } else {
        dropTargetRef.current = undefined;
        setDropTargetGroupId(null);
      }

      onApplySnapshot({ layouts: nextLayouts, groups, notes: nextNotes }, false);
      return;
    }

    if (g.kind === 'resize-item') {
      const dx = (e.clientX - g.startClientX) / zoom;
      const dy = (e.clientY - g.startClientY) / zoom;
      const isLeft = g.corner === 'nw' || g.corner === 'sw';
      const isTop = g.corner === 'nw' || g.corner === 'ne';

      const rawWidth = isLeft ? g.origLayout.width - dx : g.origLayout.width + dx;
      const nextWidth = clampCardWidth(rawWidth);

      // Free resize by default; hold Shift to lock aspect ratio
      const lockAspect = e.shiftKey;
      const rawHeight = lockAspect
        ? nextWidth / g.ratio
        : isTop
        ? g.origHeight - dy
        : g.origHeight + dy;
      const nextHeight = clampCardHeight(rawHeight);

      const nextX = isLeft ? g.origLayout.x + (g.origLayout.width - nextWidth) : g.origLayout.x;
      const nextY = isTop ? g.origLayout.y + (g.origHeight - nextHeight) : g.origLayout.y;

      g.changed = true;
      onApplySnapshot(
        {
          layouts: {
            ...g.origLayouts,
            [g.itemId]: {
              ...g.origLayout,
              x: Math.round(nextX),
              y: Math.round(nextY),
              width: nextWidth,
              height: lockAspect ? undefined : nextHeight,
            },
          },
          groups,
          notes,
        },
        false
      );
      return;
    }

    if (g.kind === 'resize-group') {
      const dx = (e.clientX - g.startClientX) / zoom;
      const isLeft = g.corner === 'nw' || g.corner === 'sw';
      const nextWidth = isLeft ? g.origBounds.width - dx : g.origBounds.width + dx;
      const scaleFactor = Math.max(0.35, Math.min(3, nextWidth / Math.max(80, g.origBounds.width)));
      g.changed = true;
      onApplySnapshot(
        {
          layouts: scaleGroupMembers(g.groupId, visibleItems, g.origLayouts, g.anchor, scaleFactor),
          groups,
          notes,
        },
        false
      );
      return;
    }

    if (g.kind === 'marquee') {
      const world = clientToWorld(e.clientX, e.clientY);
      g.currentWorldX = world.x;
      g.currentWorldY = world.y;
      const rect: BoundingBox = {
        x: Math.min(g.startWorldX, world.x),
        y: Math.min(g.startWorldY, world.y),
        width: Math.abs(world.x - g.startWorldX),
        height: Math.abs(world.y - g.startWorldY),
      };
      setMarquee(rect);
      setSelectedIds(getItemsInMarquee(rect, visibleItems, layouts));
    }
  };

  const handleStagePointerUp = () => {
    const g = gestureRef.current;
    gestureRef.current = null;
    setMarquee(null);
    setGuides([]);
    setDropTargetGroupId(null);

    if (!g) return;

    if (g.kind === 'move-items') {
      let didChange = g.moved;
      const targetGroup = dropTargetRef.current;
      dropTargetRef.current = undefined;

      if (g.moved && !g.isGroupDrag && targetGroup !== undefined && g.itemIds.length > 0) {
        const nextLayouts = { ...g.lastLayouts };
        for (const id of g.itemIds) {
          if (nextLayouts[id]) {
            nextLayouts[id] = { ...nextLayouts[id], groupId: targetGroup };
          }
        }
        onApplySnapshot({ layouts: nextLayouts, groups, notes }, false);
        didChange = true;
        if (targetGroup) {
          const grpName = groups.find((x) => x.id === targetGroup)?.name || 'group';
          onNotify(`Added to "${grpName}".`);
        } else {
          onNotify('Removed from group.');
        }
      }
      onCommitBatch(didChange);
    } else if (g.kind === 'resize-item' || g.kind === 'resize-group') {
      onCommitBatch(g.changed);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    setZoom((prev) => Math.min(2.5, Math.max(0.35, Math.round(prev * factor * 100) / 100)));
  };

  const startItemDrag = (e: React.PointerEvent, itemId: string) => {
    if (tool === 'hand' || spaceDownRef.current || e.button !== 0) return;
    e.stopPropagation();

    let nextSelected: string[];
    if (e.shiftKey) {
      nextSelected = selectedIds.includes(itemId)
        ? selectedIds.filter((id) => id !== itemId)
        : [...selectedIds, itemId];
      setSelectedIds(nextSelected);
      setSelectedGroupId(null);
    } else if (!selectedIds.includes(itemId)) {
      nextSelected = [itemId];
      setSelectedIds(nextSelected);
      setSelectedGroupId(null);
    } else {
      nextSelected = selectedIds;
    }

    setMoreMenuId(null);
    setGroupMenuId(null);
    onBeginBatch();

    gestureRef.current = {
      kind: 'move-items',
      startClientX: e.clientX,
      startClientY: e.clientY,
      itemIds: nextSelected,
      noteIds: [],
      isGroupDrag: false,
      origLayouts: layouts,
      origNotes: notes,
      lastLayouts: layouts,
      moved: false,
    };
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const startGroupDrag = (e: React.PointerEvent, groupId: string) => {
    if (tool === 'hand' || spaceDownRef.current || e.button !== 0) return;
    e.stopPropagation();
    setSelectedGroupId(groupId);
    setSelectedIds([]);
    setMoreMenuId(null);
    setGroupMenuId(null);
    onBeginBatch();

    const memberItemIds = visibleItems
      .filter((i) => layouts[i.id]?.groupId === groupId)
      .map((i) => i.id);
    const memberNoteIds = notes.filter((n) => n.groupId === groupId).map((n) => n.id);

    gestureRef.current = {
      kind: 'move-items',
      startClientX: e.clientX,
      startClientY: e.clientY,
      itemIds: memberItemIds,
      noteIds: memberNoteIds,
      isGroupDrag: true,
      origLayouts: layouts,
      origNotes: notes,
      lastLayouts: layouts,
      moved: false,
    };
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const startItemResize = (e: React.PointerEvent, item: MoodItem, corner: Corner) => {
    e.stopPropagation();
    const layout = layouts[item.id];
    if (!layout) return;
    const h = getEffectiveCardHeight(layout, item.aspectRatio, item.mediaType);
    onBeginBatch();
    gestureRef.current = {
      kind: 'resize-item',
      itemId: item.id,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origLayout: layout,
      origHeight: h,
      ratio: layout.width / Math.max(1, h),
      origLayouts: layouts,
      changed: false,
    };
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const startGroupResize = (
    e: React.PointerEvent,
    groupId: string,
    bounds: BoundingBox,
    corner: Corner
  ) => {
    e.stopPropagation();
    const anchor = {
      x: corner === 'nw' || corner === 'sw' ? bounds.x + bounds.width : bounds.x,
      y: corner === 'nw' || corner === 'ne' ? bounds.y + bounds.height : bounds.y,
    };
    onBeginBatch();
    gestureRef.current = {
      kind: 'resize-group',
      groupId,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origBounds: bounds,
      anchor,
      origLayouts: layouts,
      changed: false,
    };
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const startNoteDrag = (e: React.PointerEvent, noteId: string) => {
    if (tool === 'hand' || spaceDownRef.current || e.button !== 0) return;
    e.stopPropagation();
    onBeginBatch();
    gestureRef.current = {
      kind: 'move-items',
      startClientX: e.clientX,
      startClientY: e.clientY,
      itemIds: [],
      noteIds: [noteId],
      isGroupDrag: false,
      origLayouts: layouts,
      origNotes: notes,
      lastLayouts: layouts,
      moved: false,
    };
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const gridSpacing = Math.max(14, Math.round(24 * zoom));
  const singleSelectedId = selectedIds.length === 1 ? selectedIds[0] : null;

  return (
    <div
      ref={containerRef}
      data-testid="stitch-canvas"
      data-zoom={zoom}
      data-tool={tool}
      data-snap={snapEnabled ? 'on' : 'off'}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onWheel={handleWheel}
      style={{
        backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
        backgroundPosition: `calc(50% + ${pan.x}px) calc(50% + ${pan.y}px)`,
      }}
      className={`stitch-dot-grid relative w-full h-screen overflow-hidden select-none touch-none ${
        tool === 'hand'
          ? 'cursor-grab active:cursor-grabbing'
          : tool === 'note'
          ? 'cursor-crosshair'
          : 'cursor-default'
      }`}
    >
      {/* Non-tiling subtle ambient glow behind canvas dots */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_0%,rgba(94,92,230,0.06),transparent_70%)] dark:bg-[radial-gradient(ellipse_75%_55%_at_50%_0%,rgba(123,120,255,0.11),transparent_70%)]"
      />

      {/* Direct file drop overlay */}
      {isDragOverFiles && (
        <div className="fixed inset-0 z-50 bg-[#5E5CE6]/10 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="stitch-glass px-8 py-6 rounded-3xl border-2 border-dashed border-[#5E5CE6] flex flex-col items-center gap-2 text-center">
            <Upload className="w-7 h-7 text-[#5E5CE6] dark:text-[#8E8BFF]" />
            <p className="text-sm font-semibold text-[#141413] dark:text-[#F4F4F5]">
              Drop media onto canvas
            </p>
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
              Images, videos & audio quick-save immediately — add your reflection anytime
            </p>
          </div>
        </div>
      )}

      {/* Infinite transformed world layer */}
      <div
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className="absolute left-1/2 top-1/2 w-0 h-0"
      >
        {/* Group container frames rendered behind their member items */}
        {groups.map((group) => {
          const bounds = computeGroupBounds(group.id, visibleItems, layouts, notes);
          if (!bounds) return null;
          const memberCount =
            visibleItems.filter((i) => layouts[i.id]?.groupId === group.id).length +
            notes.filter((n) => n.groupId === group.id).length;
          const isGroupSelected = selectedGroupId === group.id;
          const isDropTarget = dropTargetGroupId === group.id;

          return (
            <div
              key={group.id}
              data-testid={`canvas-group-${group.id}`}
              style={{
                left: bounds.x,
                top: bounds.y,
                width: bounds.width,
                height: bounds.height,
                borderColor: isDropTarget
                  ? '#5E5CE6'
                  : isGroupSelected
                  ? '#5E5CE6'
                  : `${group.colorHex}80`,
                backgroundColor: isDropTarget
                  ? 'rgba(94, 92, 230, 0.14)'
                  : isGroupSelected
                  ? 'rgba(94, 92, 230, 0.06)'
                  : 'rgba(128, 128, 150, 0.045)',
              }}
              onPointerDown={(e) => startGroupDrag(e, group.id)}
              className={`absolute rounded-2xl border-2 transition-all ${
                isDropTarget
                  ? 'border-solid ring-4 ring-[#5E5CE6]/25 shadow-lg'
                  : isGroupSelected
                  ? 'border-solid shadow-sm'
                  : 'border-dashed'
              }`}
            >
              {/* Floating Stitch-style Group Header Tab */}
              <div
                style={{
                  top: -(GROUP_HEADER_HEIGHT + 8),
                  backgroundColor: isDropTarget || isGroupSelected ? '#5E5CE6' : group.colorHex,
                }}
                onPointerDown={(e) => startGroupDrag(e, group.id)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingGroupId(group.id);
                  setGroupNameDraft(group.name);
                }}
                className="absolute left-0 inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-white text-xs font-medium shadow-sm cursor-grab active:cursor-grabbing whitespace-nowrap"
              >
                <GripVertical className="w-3 h-3 opacity-80 shrink-0" />
                {editingGroupId === group.id ? (
                  <input
                    type="text"
                    value={groupNameDraft}
                    autoFocus
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => setGroupNameDraft(e.target.value)}
                    onBlur={() => commitGroupName(group.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitGroupName(group.id);
                      if (e.key === 'Escape') setEditingGroupId(null);
                    }}
                    className="bg-white/20 text-white placeholder:text-white/70 px-1.5 py-0.5 rounded text-xs focus:outline-none w-36"
                  />
                ) : (
                  <>
                    <span>{group.name}</span>
                    <span className="font-mono text-[10px] opacity-80 tabular-nums">
                      {isDropTarget ? '+ drop' : memberCount}
                    </span>
                  </>
                )}
              </div>

              {/* Group quick ungroup & resize pill when selected */}
              {isGroupSelected && (
                <>
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="stitch-glass absolute top-2 -right-12 flex flex-col items-center gap-1 p-1 rounded-2xl z-30"
                  >
                    <button
                      type="button"
                      onClick={() => handleResizeSelectionPreset('small')}
                      title="Make group small"
                      aria-label="Make group small"
                      className="w-8 h-8 rounded-xl text-[11px] font-semibold text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      S
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResizeSelectionPreset('medium')}
                      title="Make group medium"
                      aria-label="Make group medium"
                      className="w-8 h-8 rounded-xl text-[11px] font-semibold text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResizeSelectionPreset('large')}
                      title="Make group large"
                      aria-label="Make group large"
                      className="w-8 h-8 rounded-xl text-[11px] font-semibold text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      L
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUngroup(group.id)}
                      title="Ungroup items (Ctrl+Shift+G)"
                      aria-label={`Ungroup ${group.name}`}
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:text-red-500 hover:bg-red-500/10"
                    >
                      <FolderMinus className="w-4 h-4" />
                    </button>
                  </div>

                  {(['nw', 'ne', 'sw', 'se'] as Corner[]).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      aria-label={`Resize group from ${corner}`}
                      onPointerDown={(e) => startGroupResize(e, group.id, bounds, corner)}
                      className={`absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-[#5E5CE6] shadow-sm z-30 hover:scale-125 transition-transform ${
                        corner === 'nw'
                          ? '-top-2 -left-2 cursor-nwse-resize'
                          : corner === 'ne'
                          ? '-top-2 -right-2 cursor-nesw-resize'
                          : corner === 'sw'
                          ? '-bottom-2 -left-2 cursor-nesw-resize'
                          : '-bottom-2 -right-2 cursor-nwse-resize'
                      }`}
                    />
                  ))}
                </>
              )}
            </div>
          );
        })}

        {/* Canvas Mood Item Cards */}
        {visibleItems.map((item) => {
          const layout = layouts[item.id];
          if (!layout) return null;
          const cardHeight = getEffectiveCardHeight(layout, item.aspectRatio, item.mediaType);
          const isSelected = selectedIds.includes(item.id);
          const isHovered = hoveredItemId === item.id;
          const isSingle = singleSelectedId === item.id;
          const category = categories.find((c) => c.id === item.categoryId);
          const imgUrl = item.mediaType === 'image' ? item.mediaUrl : item.posterUrl || '';
          const unreflected = needsReflection(item);

          const showHoverPopover =
            popoverItemId === item.id &&
            !gestureRef.current &&
            moreMenuId !== item.id &&
            groupMenuId !== item.id;

          return (
            <div
              key={item.id}
              data-testid={`canvas-item-${item.id}`}
              data-width={layout.width}
              data-height={cardHeight}
              data-selected={isSelected ? 'true' : 'false'}
              style={{
                left: layout.x,
                top: layout.y,
                width: layout.width,
                height: cardHeight,
                zIndex: showHoverPopover ? 260 : isSelected ? 100 + layout.zIndex : layout.zIndex,
              }}
              onPointerDown={(e) => {
                clearPopoverTimers();
                setPopoverItemId(null);
                startItemDrag(e, item.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onOpenLightbox(item);
              }}
              onMouseEnter={() => handleCardMouseEnter(item.id)}
              onMouseLeave={() => handleCardMouseLeave(item.id)}
              className="group absolute"
            >
              {/* Floating Stitch-style label tab above hovered or selected item */}
              {(isSelected || isHovered) && (
                <div
                  onPointerDown={(e) => startItemDrag(e, item.id)}
                  className={`absolute -top-8 left-0 inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-xs font-medium shadow-sm cursor-grab active:cursor-grabbing whitespace-nowrap max-w-[260px] transition-opacity ${
                    isSelected
                      ? 'bg-[#5E5CE6] text-white opacity-100'
                      : 'stitch-glass text-[#141413] dark:text-[#F4F4F5] opacity-95'
                  }`}
                >
                  <GripVertical className="w-3 h-3 opacity-80 shrink-0" />
                  <span className="truncate">{item.title}</span>
                </div>
              )}

              {/* Media Frame */}
              <div
                className={`relative w-full h-full rounded-xl overflow-hidden bg-white dark:bg-[#16161C] shadow-sm transition-shadow ${
                  isSelected
                    ? 'ring-2 ring-[#5E5CE6] shadow-lg shadow-[#5E5CE6]/15'
                    : 'border border-black/[0.08] dark:border-white/[0.1] group-hover:ring-1 group-hover:ring-[#5E5CE6]/60'
                }`}
              >
                {item.mediaType === 'video' ? (
                  <HoverVideoMedia
                    item={item}
                    isHovered={isHovered}
                    compact={layout.width < 220}
                  />
                ) : imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover select-none pointer-events-none"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#ECEAE4] to-[#DCD9D0] dark:from-[#1E1E28] dark:to-[#13131A]">
                    {item.mediaType === 'audio' ? (
                      <Volume2 className="w-6 h-6 text-[#57534E] dark:text-[#A1A1AA] mb-1.5" />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-[#57534E] dark:text-[#A1A1AA] mb-1.5" />
                    )}
                    <span className="text-xs text-[#57534E] dark:text-[#A1A1AA] truncate max-w-full">
                      {item.title}
                    </span>
                  </div>
                )}

                {/* Audio play button */}
                {item.mediaType === 'audio' && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleAudio(item);
                    }}
                    aria-label={
                      isPlayingAudioId === item.id ? `Pause ${item.title}` : `Play ${item.title}`
                    }
                    className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-medium hover:bg-black/90 transition-colors"
                  >
                    {isPlayingAudioId === item.id ? (
                      <Pause className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3" />
                    )}
                    <span>{isPlayingAudioId === item.id ? 'Pause' : 'Listen'}</span>
                  </button>
                )}

                {/* Subtle reflection nudge on quick-saved items */}
                {unreflected && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditReflection(item);
                    }}
                    title="Quick-saved — add why you kept this and how it feels"
                    className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-[10px] font-medium text-white hover:bg-[#5E5CE6] transition-colors"
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>Add reflection</span>
                  </button>
                )}
              </div>

              {/* Tiny quiet unboxed caption under wide cards */}
              {layout.width >= 180 && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#71717A] dark:text-[#B4B4BF] truncate pointer-events-none">
                  {category && (
                    <span
                      style={{ color: category.accentHex }}
                      className="font-medium shrink-0 dark:brightness-150 dark:saturate-125"
                    >
                      {category.name}
                    </span>
                  )}
                  {!unreflected && layout.width >= 260 && (
                    <>
                      <span aria-hidden="true" className="opacity-60 shrink-0">·</span>
                      <span className="truncate">{item.feeling}</span>
                    </>
                  )}
                </div>
              )}

              {/* Quick hover metadata popover with reflection notes & source link */}
              {showHoverPopover && (
                <HoverMetadataPopover
                  item={item}
                  category={category}
                  placement="below"
                  onEditReflection={(it) => {
                    clearPopoverTimers();
                    setPopoverItemId(null);
                    onEditReflection(it);
                  }}
                  onInspect={(it) => {
                    clearPopoverTimers();
                    setPopoverItemId(null);
                    onOpenLightbox(it);
                  }}
                />
              )}

              {/* 4 Circular Corner Resize Handles (free resize; Shift locks ratio) */}
              {isSingle && (
                <>
                  {(['nw', 'ne', 'sw', 'se'] as Corner[]).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      data-testid={`resize-${item.id}-${corner}`}
                      title="Drag to resize freely · Hold Shift to lock aspect ratio"
                      aria-label={`Resize ${item.title} from ${corner}`}
                      onPointerDown={(e) => startItemResize(e, item, corner)}
                      className={`absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-[#5E5CE6] shadow-sm z-20 hover:scale-125 transition-transform ${
                        corner === 'nw'
                          ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                          : corner === 'ne'
                          ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                          : corner === 'sw'
                          ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                          : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                      }`}
                    />
                  ))}

                  {/* Floating vertical contextual action pill */}
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="stitch-glass absolute top-1 -right-12 flex flex-col items-center gap-0.5 p-1 rounded-2xl z-30"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(item)}
                      title="Inspect & zoom fullscreen"
                      aria-label={`Inspect ${item.title}`}
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepItemWidth(item.id, 70)}
                      title="Make bigger"
                      aria-label={`Make ${item.title} bigger`}
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepItemWidth(item.id, -70)}
                      title="Make smaller"
                      aria-label={`Make ${item.title} smaller`}
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuId(null);
                        setGroupMenuId((prev) => (prev === item.id ? null : item.id));
                      }}
                      title="Group item (or drag into a group)"
                      aria-label={`Assign ${item.title} to group`}
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Layers className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGroupMenuId(null);
                        setMoreMenuId((prev) => (prev === item.id ? null : item.id));
                      }}
                      title="More actions"
                      aria-label={`More actions for ${item.title}`}
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Group assignment popover */}
                  {groupMenuId === item.id && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="stitch-glass absolute top-24 -right-56 w-44 p-1.5 rounded-xl z-40 text-xs"
                    >
                      <p className="px-2 py-1 text-[11px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                        Move to group
                      </p>
                      {groups.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => handleAssignItemToGroup(item.id, g.id)}
                          className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/10 ${
                            layout.groupId === g.id
                              ? 'text-[#5E5CE6] dark:text-[#8E8BFF] font-medium'
                              : 'text-[#141413] dark:text-[#F4F4F5]'
                          }`}
                        >
                          <span className="truncate">{g.name}</span>
                        </button>
                      ))}
                      {layout.groupId && (
                        <button
                          type="button"
                          onClick={() => handleAssignItemToGroup(item.id, null)}
                          className="w-full text-left px-2 py-1.5 rounded-lg text-[#57534E] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          Remove from group
                        </button>
                      )}
                      <div className="my-1 border-t border-black/[0.08] dark:border-white/[0.08]" />
                      <button
                        type="button"
                        onClick={() => {
                          setGroupMenuId(null);
                          handleCreateGroupFromSelection();
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg text-[#5E5CE6] dark:text-[#8E8BFF] font-medium flex items-center gap-1.5 hover:bg-[#5E5CE6]/10"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>New group</span>
                      </button>
                    </div>
                  )}

                  {/* More actions popover */}
                  {moreMenuId === item.id && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="stitch-glass absolute top-32 -right-56 w-44 p-1.5 rounded-xl z-40 text-xs"
                    >
                      <p className="px-2 py-1 text-[11px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                        Size preset
                      </p>
                      <div className="grid grid-cols-3 gap-1 px-1 pb-1.5">
                        {(['small', 'medium', 'large'] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => {
                              handleResizeSelectionPreset(sz);
                              setMoreMenuId(null);
                            }}
                            className="py-1 rounded-md border border-black/[0.1] dark:border-white/[0.12] text-[#141413] dark:text-[#F4F4F5] hover:border-[#5E5CE6]"
                          >
                            {sz[0].toUpperCase()}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const created = onDuplicateItems([item.id]);
                          if (created.length > 0) setSelectedIds(created);
                          setMoreMenuId(null);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg text-[#141413] dark:text-[#F4F4F5] flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Copy className="w-3.5 h-3.5 opacity-70" />
                        <span>Duplicate</span>
                      </button>
                      {typeof layout.height === 'number' && (
                        <button
                          type="button"
                          onClick={() => handleResetAspectRatio(item.id)}
                          className="w-full text-left px-2 py-1.5 rounded-lg text-[#141413] dark:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          Reset ratio
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          bringToFront([item.id]);
                          setMoreMenuId(null);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg text-[#141413] dark:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        Bring to front
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onEditReflection(item);
                          setMoreMenuId(null);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg text-[#141413] dark:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        {unreflected ? 'Add reflection' : 'Edit reflection'}
                      </button>
                      <div className="my-1 border-t border-black/[0.08] dark:border-white/[0.08]" />
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteItems([item.id]);
                          setSelectedIds([]);
                          setMoreMenuId(null);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg text-red-600 dark:text-red-400 flex items-center gap-1.5 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}

        {/* Floating Canvas Text Notes */}
        {notes.map((note) => (
          <div
            key={note.id}
            style={{
              left: note.x,
              top: note.y,
              width: note.width,
              zIndex: 80 + note.zIndex,
            }}
            onPointerDown={(e) => startNoteDrag(e, note.id)}
            className="group absolute rounded-xl bg-[#FEFCE8] dark:bg-[#232014] border border-[#FDE68A] dark:border-[#52461B] shadow-sm p-3 cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-medium text-[#854D0E] dark:text-[#FCD34D]">
                Note
              </span>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() =>
                  onApplySnapshot(
                    { layouts, groups, notes: notes.filter((n) => n.id !== note.id) },
                    true
                  )
                }
                aria-label="Delete note"
                className="opacity-60 hover:opacity-100 text-[#854D0E] dark:text-[#FCD34D]"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            {editingNoteId === note.id ? (
              <textarea
                rows={3}
                value={note.text}
                autoFocus
                placeholder="Write a mood note..."
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onApplySnapshot(
                    {
                      layouts,
                      groups,
                      notes: notes.map((n) =>
                        n.id === note.id ? { ...n, text: e.target.value } : n
                      ),
                    },
                    false
                  )
                }
                onBlur={() => setEditingNoteId(null)}
                className="w-full bg-transparent text-xs text-[#422006] dark:text-[#FEF3C7] focus:outline-none resize-none leading-relaxed"
              />
            ) : (
              <p
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingNoteId(note.id);
                }}
                className="text-xs text-[#422006] dark:text-[#FEF3C7] min-h-[36px] whitespace-pre-wrap leading-relaxed"
              >
                {note.text || 'Double-click to write...'}
              </p>
            )}
          </div>
        ))}

        {/* Magnetic Alignment Guide Lines */}
        {guides.map((guide, i) =>
          guide.orientation === 'vertical' ? (
            <div
              key={`v-${i}`}
              style={{
                left: guide.position,
                top: guide.start,
                height: Math.max(1, guide.end - guide.start),
                width: 1,
              }}
              className="absolute bg-[#EC4899] pointer-events-none z-[998]"
            />
          ) : (
            <div
              key={`h-${i}`}
              style={{
                top: guide.position,
                left: guide.start,
                width: Math.max(1, guide.end - guide.start),
                height: 1,
              }}
              className="absolute bg-[#EC4899] pointer-events-none z-[998]"
            />
          )
        )}

        {/* Marquee drag selection rectangle */}
        {marquee && (
          <div
            style={{
              left: marquee.x,
              top: marquee.y,
              width: marquee.width,
              height: marquee.height,
            }}
            className="absolute border border-[#5E5CE6] bg-[#5E5CE6]/10 rounded-md pointer-events-none z-[999]"
          />
        )}
      </div>

      {/* Empty State */}
      {visibleItems.length === 0 && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-10 px-6">
          <div className="stitch-glass pointer-events-auto text-center max-w-sm rounded-2xl p-6">
            <p className="font-display text-xl text-[#141413] dark:text-[#F4F4F5] mb-1.5">
              {selectedCategoryId ? 'Nothing here in this mood' : 'This board is clear'}
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] mb-4 leading-relaxed">
              Drop images, videos, or audio right onto the canvas, press Ctrl+V to paste, or save a link.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenSave}
                className="px-4 py-2 text-xs font-semibold rounded-full bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90"
              >
                Save item
              </button>
              {hasClipboard && (
                <button
                  type="button"
                  onClick={() => {
                    const pasted = onPasteItems(getViewportWorldCenter());
                    if (pasted.length > 0) setSelectedIds(pasted);
                  }}
                  className="stitch-glass px-4 py-2 text-xs font-medium rounded-full text-[#141413] dark:text-[#F4F4F5]"
                >
                  Paste copied
                </button>
              )}
              {selectedCategoryId && (
                <button
                  type="button"
                  onClick={() => onSelectCategory(null)}
                  className="stitch-glass px-4 py-2 text-xs font-medium rounded-full text-[#141413] dark:text-[#F4F4F5]"
                >
                  Show all
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Multi-select floating bottom bar */}
      {selectedIds.length >= 2 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="stitch-glass fixed bottom-6 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full"
        >
          <span className="text-xs font-medium text-[#141413] dark:text-[#F4F4F5] pr-1 font-mono tabular-nums">
            {selectedIds.length} selected
          </span>
          <button
            type="button"
            onClick={handleCreateGroupFromSelection}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full bg-[#5E5CE6] text-white hover:opacity-90"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Group</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const created = onDuplicateItems(selectedIds);
              if (created.length > 0) setSelectedIds(created);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-full text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>
          <div className="h-4 w-px bg-black/10 dark:bg-white/10" />
          <button
            type="button"
            onClick={() => handleResizeSelectionPreset('small')}
            className="px-2 py-1 text-xs font-medium rounded-full text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
          >
            Small
          </button>
          <button
            type="button"
            onClick={() => handleResizeSelectionPreset('medium')}
            className="px-2 py-1 text-xs font-medium rounded-full text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
          >
            Med
          </button>
          <button
            type="button"
            onClick={() => handleResizeSelectionPreset('large')}
            className="px-2 py-1 text-xs font-medium rounded-full text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
          >
            Large
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            aria-label="Clear selection"
            className="p-1.5 rounded-full text-[#71717A] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Subtle reflection nudge pill if quick-saved items exist */}
      {missingReflectionCount > 0 && selectedIds.length < 2 && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            const first = boardItems.find(needsReflection);
            if (first) onEditReflection(first);
          }}
          className="stitch-glass fixed bottom-5 right-5 z-20 hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[#141413] dark:text-[#F4F4F5] hover:border-[#5E5CE6]/60 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#5E5CE6] dark:text-[#8E8BFF]" />
          <span>
            {missingReflectionCount} awaiting reflection
          </span>
        </button>
      )}

      {/* Exact Stitch Floating Right-Side Vertical Tool Dock (+ desktop Quick Save icon!) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        role="toolbar"
        aria-label="Canvas tools"
        className="stitch-glass fixed right-3.5 sm:right-5 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1 p-1.5 rounded-full"
      >
        {(
          [
            { id: 'select', label: 'Select (V)', Icon: MousePointer2 },
            { id: 'hand', label: 'Pan (H or hold Space)', Icon: Hand },
            { id: 'note', label: 'Add note (T)', Icon: Type },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tool === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              aria-label={label}
              title={label}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                active
                  ? 'bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] shadow-sm'
                  : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}

        <div className="w-5 h-px bg-black/10 dark:bg-white/10 my-0.5" />

        <button
          type="button"
          onClick={onOpenCompanion}
          aria-label="Open Quick Capture & Android bar"
          title="Quick Capture & Android bar"
          className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#5E5CE6] dark:hover:text-[#8E8BFF] transition-colors"
        >
          <Smartphone className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setShowFilters((s) => !s)}
          aria-label="Filter by mood category"
          title="Filter by mood category"
          className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
            selectedCategoryId || showFilters
              ? 'text-[#5E5CE6] dark:text-[#8E8BFF] bg-[#5E5CE6]/12 dark:bg-[#7B78FF]/18'
              : 'text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenCurator}
          aria-label="Open Curator chat"
          title="Open Curator chat"
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
        >
          <MessageSquare className="w-4 h-4" />
        </button>
      </div>

      {/* Category filter popover toggled from dock */}
      {showFilters && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="stitch-glass fixed right-16 top-1/2 -translate-y-1/2 z-30 w-52 p-2 rounded-2xl text-xs space-y-0.5"
        >
          <p className="px-2 py-1 text-[11px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
            Filter mood
          </p>
          <button
            type="button"
            onClick={() => {
              onSelectCategory(null);
              setShowFilters(false);
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded-lg ${
              !selectedCategoryId
                ? 'bg-[#5E5CE6]/12 dark:bg-[#7B78FF]/20 text-[#4338CA] dark:text-[#B4B2FF] font-medium'
                : 'text-[#141413] dark:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            All moods
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                onSelectCategory(cat.id);
                setShowFilters(false);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between ${
                selectedCategoryId === cat.id
                  ? 'bg-[#5E5CE6]/12 dark:bg-[#7B78FF]/20 text-[#4338CA] dark:text-[#B4B2FF] font-medium'
                  : 'text-[#141413] dark:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <span className="truncate">{cat.name}</span>
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: cat.accentHex }}
              />
            </button>
          ))}
        </div>
      )}

      {/* Bottom-left compact Undo/Redo + Snap + Zoom + Fit pill */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="stitch-glass fixed bottom-5 left-3.5 sm:left-5 z-20 inline-flex items-center gap-0.5 px-1.5 py-1 rounded-full"
      >
        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-black/10 dark:bg-white/10 mx-1" />

        <button
          type="button"
          onClick={() => {
            setSnapEnabled((s) => {
              const next = !s;
              onNotify(next ? 'Snap & alignment guides on.' : 'Snap & alignment guides off.');
              return next;
            });
          }}
          aria-label="Toggle snap to grid and guides"
          aria-pressed={snapEnabled}
          title={snapEnabled ? 'Snap & guides ON (hold Alt to bypass)' : 'Snap & guides OFF'}
          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
            snapEnabled
              ? 'text-[#5E5CE6] dark:text-[#8E8BFF] bg-[#5E5CE6]/12 dark:bg-[#7B78FF]/18'
              : 'text-[#71717A] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-black/10 dark:bg-white/10 mx-1" />

        <button
          type="button"
          onClick={() =>
            setZoom((z) => Math.max(0.35, Math.round((z - 0.15) * 100) / 100))
          }
          aria-label="Zoom out canvas"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="text-[11px] font-mono tabular-nums min-w-[38px] text-center text-[#52525B] dark:text-[#A1A1AA]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() =>
            setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100))
          }
          aria-label="Zoom in canvas"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleFitView}
          aria-label="Fit board to screen"
          title="Fit all items to view"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10"
        >
          <Scan className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
