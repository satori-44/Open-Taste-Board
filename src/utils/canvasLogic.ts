import type {
  AlignmentGuide,
  AspectRatioOption,
  CanvasBoard,
  CanvasFilterState,
  CanvasGroup,
  CanvasNodeLayout,
  CanvasNote,
  CanvasState,
  MediaType,
  MoodItem,
  NoteColorId,
  NoteFontId,
} from '../types/mood';

export const MIN_CARD_WIDTH = 120;
export const MAX_CARD_WIDTH = 960;
export const MIN_CARD_HEIGHT = 80;
export const MAX_CARD_HEIGHT = 960;
export const DEFAULT_CARD_WIDTH = 290;
export const GROUP_PADDING = 28;
export const GROUP_HEADER_HEIGHT = 24;
export const GRID_SNAP = 12;
export const HISTORY_LIMIT = 50;

export const GROUP_COLORS = [
  '#5E5CE6', // Stitch indigo-violet
  '#2563EB', // Cobalt
  '#0D9488', // Teal
  '#B45309', // Warm amber
  '#DC2626', // Crimson
  '#475569', // Slate
] as const;

export function aspectRatioToNumber(ratio: AspectRatioOption): number {
  switch (ratio) {
    case '1:1':
      return 1;
    case '2:3':
      return 2 / 3;
    case '3:2':
      return 3 / 2;
    case '3:4':
      return 3 / 4;
    case '4:3':
      return 4 / 3;
    case '9:16':
      return 9 / 16;
    case '21:9':
      return 21 / 9;
    case '16:9':
    default:
      return 16 / 9;
  }
}

export function clampCardWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_CARD_WIDTH;
  return Math.round(Math.min(MAX_CARD_WIDTH, Math.max(MIN_CARD_WIDTH, width)));
}

export function clampCardHeight(height: number): number {
  if (!Number.isFinite(height)) return 200;
  return Math.round(Math.min(MAX_CARD_HEIGHT, Math.max(MIN_CARD_HEIGHT, height)));
}

export function resolveCanvasSizePreset(preset: 'small' | 'medium' | 'large'): number {
  switch (preset) {
    case 'small':
      return 200;
    case 'large':
      return 460;
    case 'medium':
    default:
      return 310;
  }
}

export function computeCardHeight(
  width: number,
  ratio: AspectRatioOption,
  mediaType: MediaType
): number {
  const effectiveRatio = mediaType === 'audio' ? 4 / 3 : aspectRatioToNumber(ratio);
  return Math.max(MIN_CARD_HEIGHT, Math.round(width / effectiveRatio));
}

export function getEffectiveCardHeight(
  layout: Pick<CanvasNodeLayout, 'width' | 'height'>,
  ratio: AspectRatioOption,
  mediaType: MediaType
): number {
  if (typeof layout.height === 'number' && Number.isFinite(layout.height) && layout.height > 0) {
    return clampCardHeight(layout.height);
  }
  return computeCardHeight(layout.width, ratio, mediaType);
}

export function isDirectVideoUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  return (
    trimmed.startsWith('data:video/') ||
    trimmed.startsWith('blob:') ||
    /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(trimmed)
  );
}

/**
 * Curated initial Stitch-style spatial board composition with one pre-built group
 * so users immediately discover dragging, resizing, and grouped clusters.
 */
export function buildDefaultCanvasState(items: MoodItem[]): CanvasState {
  const layouts: Record<string, CanvasNodeLayout> = {};
  const presetPositions: Record<string, { x: number; y: number; width: number; groupId?: string }> = {
    'seed-stairwell-light': { x: -560, y: -210, width: 230 },
    'seed-rain-window': { x: -280, y: -210, width: 390 },
    'seed-ceramic-vessel': { x: -280, y: 60, width: 195 },
    'seed-analog-tape': { x: -45, y: 60, width: 225 },
    'seed-ocean-horizon': { x: 275, y: -210, width: 280, groupId: 'group-coastal-calm' },
    'seed-coastal-audio': { x: 275, y: 12, width: 280, groupId: 'group-coastal-calm' },
  };

  let fallbackIndex = 0;
  items.forEach((item, idx) => {
    const preset = presetPositions[item.id];
    if (preset) {
      layouts[item.id] = {
        x: preset.x,
        y: preset.y,
        width: preset.width,
        zIndex: idx + 1,
        groupId: preset.groupId ?? null,
      };
    } else {
      const col = fallbackIndex % 3;
      const row = Math.floor(fallbackIndex / 3);
      layouts[item.id] = {
        x: -360 + col * 320,
        y: 280 + row * 280,
        width: DEFAULT_CARD_WIDTH,
        zIndex: idx + 1,
        groupId: null,
      };
      fallbackIndex += 1;
    }
  });

  const hasCoastalGroupItems = items.some((i) => layouts[i.id]?.groupId === 'group-coastal-calm');
  const groups: CanvasGroup[] = hasCoastalGroupItems
    ? [
        {
          id: 'group-coastal-calm',
          name: 'Quiet Coastal & Dusk',
          colorHex: '#475569',
          createdAt: Date.now(),
        },
      ]
    : [];

  return {
    boardTitle: 'Stillhouse Mood Board',
    layouts,
    groups,
    notes: [],
  };
}

export function buildDefaultBoard(items: MoodItem[]): CanvasBoard {
  const def = buildDefaultCanvasState(items);
  return {
    id: 'board-main',
    title: def.boardTitle,
    createdAt: Date.now(),
    layouts: def.layouts,
    groups: def.groups,
    notes: def.notes,
  };
}

export function buildBlankBoard(title: string): CanvasBoard {
  return {
    id: `board-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    title: title.trim() || 'Untitled Board',
    createdAt: Date.now(),
    layouts: {},
    groups: [],
    notes: [],
  };
}

export function ensureItemLayouts(
  items: MoodItem[],
  layouts: Record<string, CanvasNodeLayout>,
  center: { x: number; y: number } = { x: 0, y: 0 }
): Record<string, CanvasNodeLayout> {
  let changed = false;
  const next = { ...layouts };
  let maxZ = Object.values(next).reduce((m, l) => Math.max(m, l.zIndex || 0), 1);
  let offsetCount = 0;

  for (const item of items) {
    if (!next[item.id]) {
      changed = true;
      maxZ += 1;
      const step = offsetCount * 36;
      next[item.id] = {
        x: Math.round(center.x - DEFAULT_CARD_WIDTH / 2 + step),
        y: Math.round(center.y - 120 + step),
        width: DEFAULT_CARD_WIDTH,
        zIndex: maxZ,
        groupId: null,
      };
      offsetCount += 1;
    }
  }
  return changed ? next : layouts;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeGroupBounds(
  groupId: string,
  items: MoodItem[],
  layouts: Record<string, CanvasNodeLayout>,
  notes: CanvasNote[] = [],
  padding = GROUP_PADDING
): BoundingBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (const item of items) {
    const layout = layouts[item.id];
    if (!layout || layout.groupId !== groupId) continue;
    const h = getEffectiveCardHeight(layout, item.aspectRatio, item.mediaType);
    const captionH = layout.width >= 190 ? 22 : 0;
    minX = Math.min(minX, layout.x);
    minY = Math.min(minY, layout.y);
    maxX = Math.max(maxX, layout.x + layout.width);
    maxY = Math.max(maxY, layout.y + h + captionH);
    count += 1;
  }

  for (const note of notes) {
    if (note.groupId !== groupId) continue;
    const estH = 110;
    minX = Math.min(minX, note.x);
    minY = Math.min(minY, note.y);
    maxX = Math.max(maxX, note.x + note.width);
    maxY = Math.max(maxY, note.y + estH);
    count += 1;
  }

  if (count === 0) return null;

  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

export function translateNodes(
  layouts: Record<string, CanvasNodeLayout>,
  itemIds: string[],
  dx: number,
  dy: number
): Record<string, CanvasNodeLayout> {
  if (itemIds.length === 0 || (dx === 0 && dy === 0)) return layouts;
  const next = { ...layouts };
  for (const id of itemIds) {
    const cur = next[id];
    if (!cur) continue;
    next[id] = {
      ...cur,
      x: Math.round(cur.x + dx),
      y: Math.round(cur.y + dy),
    };
  }
  return next;
}

/**
 * Proportionally scales all items inside a group from an anchor point (typically opposite corner).
 */
export function scaleGroupMembers(
  groupId: string,
  items: MoodItem[],
  startLayouts: Record<string, CanvasNodeLayout>,
  anchor: { x: number; y: number },
  rawScaleFactor: number
): Record<string, CanvasNodeLayout> {
  const memberIds = items
    .map((i) => i.id)
    .filter((id) => startLayouts[id]?.groupId === groupId);

  if (memberIds.length === 0) return startLayouts;

  let minAllowed = 0.25;
  let maxAllowed = 4;
  for (const id of memberIds) {
    const w = startLayouts[id].width;
    minAllowed = Math.max(minAllowed, MIN_CARD_WIDTH / w);
    maxAllowed = Math.min(maxAllowed, MAX_CARD_WIDTH / w);
  }
  const factor = Math.max(minAllowed, Math.min(maxAllowed, rawScaleFactor));

  const next = { ...startLayouts };
  for (const id of memberIds) {
    const cur = startLayouts[id];
    next[id] = {
      ...cur,
      x: Math.round(anchor.x + (cur.x - anchor.x) * factor),
      y: Math.round(anchor.y + (cur.y - anchor.y) * factor),
      width: clampCardWidth(cur.width * factor),
      height: typeof cur.height === 'number' ? clampCardHeight(cur.height * factor) : undefined,
    };
  }
  return next;
}

export function getItemsInMarquee(
  rect: BoundingBox,
  items: MoodItem[],
  layouts: Record<string, CanvasNodeLayout>
): string[] {
  const rx1 = rect.width >= 0 ? rect.x : rect.x + rect.width;
  const rx2 = rect.width >= 0 ? rect.x + rect.width : rect.x;
  const ry1 = rect.height >= 0 ? rect.y : rect.y + rect.height;
  const ry2 = rect.height >= 0 ? rect.y + rect.height : rect.y;

  const hits: string[] = [];
  for (const item of items) {
    const l = layouts[item.id];
    if (!l) continue;
    const h = getEffectiveCardHeight(l, item.aspectRatio, item.mediaType);
    const ix1 = l.x;
    const iy1 = l.y;
    const ix2 = l.x + l.width;
    const iy2 = l.y + h;

    if (ix1 < rx2 && ix2 > rx1 && iy1 < ry2 && iy2 > ry1) {
      hits.push(item.id);
    }
  }
  return hits;
}

export function computeContentBounds(
  items: MoodItem[],
  layouts: Record<string, CanvasNodeLayout>,
  notes: CanvasNote[] = []
): BoundingBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (const item of items) {
    const l = layouts[item.id];
    if (!l) continue;
    const h = getEffectiveCardHeight(l, item.aspectRatio, item.mediaType);
    minX = Math.min(minX, l.x);
    minY = Math.min(minY, l.y);
    maxX = Math.max(maxX, l.x + l.width);
    maxY = Math.max(maxY, l.y + h);
    count += 1;
  }

  for (const note of notes) {
    minX = Math.min(minX, note.x);
    minY = Math.min(minY, note.y);
    maxX = Math.max(maxX, note.x + note.width);
    maxY = Math.max(maxY, note.y + 110);
    count += 1;
  }

  if (count === 0) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function fitViewportToBounds(
  bounds: BoundingBox,
  viewportWidth: number,
  viewportHeight: number,
  marginPx = 120
): { zoom: number; pan: { x: number; y: number } } {
  const safeW = Math.max(300, viewportWidth - marginPx * 2);
  const safeH = Math.max(240, viewportHeight - marginPx * 2);
  const zx = safeW / Math.max(100, bounds.width);
  const zy = safeH / Math.max(100, bounds.height);
  const zoom = Math.min(1.25, Math.max(0.35, Math.round(Math.min(zx, zy) * 100) / 100));

  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;

  return {
    zoom,
    pan: {
      x: Math.round(-centerX * zoom),
      y: Math.round(-centerY * zoom),
    },
  };
}

export function snapToGrid(value: number, step = GRID_SNAP): number {
  if (!Number.isFinite(value) || step <= 0) return Math.round(value);
  return Math.round(value / step) * step;
}

/**
 * Computes magnetic edge/center alignment guides against sibling cards and falls back
 * to dot-grid snapping on any axis without a magnetic match.
 */
export function computeSnapAndGuides(
  movingBox: BoundingBox,
  otherBoxes: BoundingBox[],
  threshold = 7,
  gridStep = GRID_SNAP
): { dx: number; dy: number; guides: AlignmentGuide[] } {
  const mLeft = movingBox.x;
  const mRight = movingBox.x + movingBox.width;
  const mCx = movingBox.x + movingBox.width / 2;
  const mTop = movingBox.y;
  const mBottom = movingBox.y + movingBox.height;
  const mCy = movingBox.y + movingBox.height / 2;

  let bestDx = 0;
  let bestXDist = threshold + 1;
  let xGuide: AlignmentGuide | null = null;

  let bestDy = 0;
  let bestYDist = threshold + 1;
  let yGuide: AlignmentGuide | null = null;

  for (const o of otherBoxes) {
    const oLeft = o.x;
    const oRight = o.x + o.width;
    const oCx = o.x + o.width / 2;
    const oTop = o.y;
    const oBottom = o.y + o.height;
    const oCy = o.y + o.height / 2;

    const xPairs: Array<[number, number]> = [
      [mLeft, oLeft],
      [mLeft, oRight],
      [mRight, oLeft],
      [mRight, oRight],
      [mCx, oCx],
    ];
    for (const [mv, ov] of xPairs) {
      const dist = Math.abs(ov - mv);
      if (dist <= threshold && dist < bestXDist) {
        bestXDist = dist;
        bestDx = ov - mv;
        xGuide = {
          orientation: 'vertical',
          position: ov,
          start: Math.min(mTop, oTop) - 24,
          end: Math.max(mBottom, oBottom) + 24,
        };
      }
    }

    const yPairs: Array<[number, number]> = [
      [mTop, oTop],
      [mTop, oBottom],
      [mBottom, oTop],
      [mBottom, oBottom],
      [mCy, oCy],
    ];
    for (const [mv, ov] of yPairs) {
      const dist = Math.abs(ov - mv);
      if (dist <= threshold && dist < bestYDist) {
        bestYDist = dist;
        bestDy = ov - mv;
        yGuide = {
          orientation: 'horizontal',
          position: ov,
          start: Math.min(mLeft, oLeft) - 24,
          end: Math.max(mRight, oRight) + 24,
        };
      }
    }
  }

  const guides: AlignmentGuide[] = [];
  if (xGuide) {
    guides.push(xGuide);
  } else if (gridStep > 0) {
    bestDx = snapToGrid(movingBox.x, gridStep) - movingBox.x;
  }

  if (yGuide) {
    guides.push(yGuide);
  } else if (gridStep > 0) {
    bestDy = snapToGrid(movingBox.y, gridStep) - movingBox.y;
  }

  return { dx: bestDx, dy: bestDy, guides };
}

/**
 * Determines whether dragging an item's center should drop it into a group,
 * remove it from its current group, or leave membership unchanged.
 */
export function findDropTargetGroup(
  center: { x: number; y: number },
  currentGroupId: string | null | undefined,
  groupBoundsList: Array<{ id: string; bounds: BoundingBox }>,
  exitMargin = 18
): string | null | undefined {
  // First check if inside any group bounds
  for (const g of groupBoundsList) {
    const b = g.bounds;
    if (
      center.x >= b.x &&
      center.x <= b.x + b.width &&
      center.y >= b.y &&
      center.y <= b.y + b.height
    ) {
      return g.id === currentGroupId ? undefined : g.id;
    }
  }

  // Not inside any group: if it belonged to one and exited past margin, detach it
  if (currentGroupId) {
    const own = groupBoundsList.find((g) => g.id === currentGroupId);
    if (!own) return null;
    const b = own.bounds;
    const clearlyOutside =
      center.x < b.x - exitMargin ||
      center.x > b.x + b.width + exitMargin ||
      center.y < b.y - exitMargin ||
      center.y > b.y + b.height + exitMargin;
    if (clearlyOutside) return null;
  }

  return undefined;
}

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(stack: HistoryStack<T>, next: T, limit = HISTORY_LIMIT): HistoryStack<T> {
  const past = [...stack.past, stack.present];
  if (past.length > limit) past.splice(0, past.length - limit);
  return { past, present: next, future: [] };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future].slice(0, HISTORY_LIMIT),
  };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present].slice(-HISTORY_LIMIT),
    present: next,
    future: stack.future.slice(1),
  };
}

export interface NoteColorPreset {
  id: NoteColorId;
  label: string;
  swatch: string;
  lightBg: string;
  lightBorder: string;
  lightText: string;
  lightMuted: string;
  darkBg: string;
  darkBorder: string;
  darkText: string;
  darkMuted: string;
}

export const NOTE_COLOR_PRESETS: NoteColorPreset[] = [
  {
    id: 'amber',
    label: 'Warm Amber',
    swatch: '#F59E0B',
    lightBg: '#FEFCE8',
    lightBorder: '#FDE68A',
    lightText: '#422006',
    lightMuted: '#854D0E',
    darkBg: '#252013',
    darkBorder: '#5C4B1D',
    darkText: '#FEF3C7',
    darkMuted: '#FCD34D',
  },
  {
    id: 'sky',
    label: 'Soft Sky',
    swatch: '#38BDF8',
    lightBg: '#F0F9FF',
    lightBorder: '#BAE6FD',
    lightText: '#0C4A6E',
    lightMuted: '#0369A1',
    darkBg: '#12202A',
    darkBorder: '#1E4E6E',
    darkText: '#E0F2FE',
    darkMuted: '#7DD3FC',
  },
  {
    id: 'sage',
    label: 'Sage Mist',
    swatch: '#4ADE80',
    lightBg: '#F0FDF4',
    lightBorder: '#BBF7D0',
    lightText: '#14532D',
    lightMuted: '#15803D',
    darkBg: '#132419',
    darkBorder: '#235234',
    darkText: '#DCFCE7',
    darkMuted: '#86EFAC',
  },
  {
    id: 'rose',
    label: 'Blush Rose',
    swatch: '#FB7185',
    lightBg: '#FFF1F2',
    lightBorder: '#FECDD3',
    lightText: '#881337',
    lightMuted: '#BE123C',
    darkBg: '#271419',
    darkBorder: '#632637',
    darkText: '#FFE4E6',
    darkMuted: '#FDA4AF',
  },
  {
    id: 'lavender',
    label: 'Soft Violet',
    swatch: '#A78BFA',
    lightBg: '#F5F3FF',
    lightBorder: '#DDD6FE',
    lightText: '#2E1065',
    lightMuted: '#6D28D9',
    darkBg: '#1D182C',
    darkBorder: '#43356E',
    darkText: '#EDE9FE',
    darkMuted: '#C4B5FD',
  },
  {
    id: 'slate',
    label: 'Graphite Paper',
    swatch: '#94A3B8',
    lightBg: '#F8FAFC',
    lightBorder: '#CBD5E1',
    lightText: '#0F172A',
    lightMuted: '#475569',
    darkBg: '#181A20',
    darkBorder: '#333846',
    darkText: '#E2E8F0',
    darkMuted: '#94A3B8',
  },
];

export interface NoteFontPreset {
  id: NoteFontId;
  label: string;
  cssFamily: string;
  sample: string;
}

export const NOTE_FONT_PRESETS: NoteFontPreset[] = [
  { id: 'sans', label: 'Sans', cssFamily: '"Plus Jakarta Sans", -apple-system, sans-serif', sample: 'Aa' },
  { id: 'serif', label: 'Serif', cssFamily: '"Fraunces", Georgia, serif', sample: 'Aa' },
  { id: 'mono', label: 'Mono', cssFamily: '"JetBrains Mono", ui-monospace, monospace', sample: 'Aa' },
];

export function getNoteColorPreset(colorId?: NoteColorId): NoteColorPreset {
  return NOTE_COLOR_PRESETS.find((c) => c.id === colorId) || NOTE_COLOR_PRESETS[0];
}

export function getNoteFontPreset(fontId?: NoteFontId): NoteFontPreset {
  return NOTE_FONT_PRESETS.find((f) => f.id === fontId) || NOTE_FONT_PRESETS[0];
}

/**
 * Splits a multi-paragraph note string into wrapped lines fitting maxCharsPerLine
 * (used as a deterministic pure helper for tests and fallback rendering).
 */
export function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  const limit = Math.max(8, Math.floor(maxCharsPerLine));
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= limit) {
        current += ` ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export const DEFAULT_CONNECTOR_COLORS = [
  '#5E5CE6', // Stitch Indigo
  '#EC4899', // Rose
  '#0D9488', // Teal
  '#D97706', // Amber
  '#64748B', // Slate
] as const;

export const EMPTY_CANVAS_FILTERS: CanvasFilterState = {
  categoryId: null,
  mediaType: 'all',
  feeling: null,
  reflectionStatus: 'all',
};

export function countActiveFilters(filters: CanvasFilterState): number {
  let count = 0;
  if (filters.categoryId) count += 1;
  if (filters.mediaType !== 'all') count += 1;
  if (filters.feeling) count += 1;
  if (filters.reflectionStatus !== 'all') count += 1;
  return count;
}

export function matchesCanvasFilters(
  item: Pick<MoodItem, 'categoryId' | 'mediaType' | 'feeling' | 'whySaved'>,
  filters: CanvasFilterState
): boolean {
  if (filters.categoryId && item.categoryId !== filters.categoryId) return false;
  if (filters.mediaType !== 'all' && item.mediaType !== filters.mediaType) return false;
  if (filters.feeling && item.feeling.trim().toLowerCase() !== filters.feeling.trim().toLowerCase()) {
    return false;
  }
  const why = (item.whySaved || '').trim();
  const feel = (item.feeling || '').trim();
  const missing = !why || !feel || why === 'Pending reflection' || feel === 'Unsorted';
  if (filters.reflectionStatus === 'missing' && !missing) return false;
  if (filters.reflectionStatus === 'reflected' && missing) return false;
  return true;
}

export function estimateNoteHeight(note: Pick<CanvasNote, 'text' | 'width'>): number {
  const charsPerLine = Math.max(12, Math.floor((note.width - 28) / 7.2));
  const lines = wrapTextLines(note.text || 'Note', charsPerLine);
  return Math.max(96, 48 + lines.length * 19);
}

export interface ConnectorGeometry {
  start: { x: number; y: number };
  end: { x: number; y: number };
  cp1: { x: number; y: number };
  cp2: { x: number; y: number };
  mid: { x: number; y: number };
  svgPath: string;
  endAngleRad: number;
}

/**
 * Picks the closest edge midpoints between two canvas bounding boxes and builds
 * a smooth cubic Bezier path for both SVG display and HTML5 Canvas PNG export.
 */
export function getConnectorGeometry(
  fromBox: BoundingBox,
  toBox: BoundingBox
): ConnectorGeometry {
  const fcx = fromBox.x + fromBox.width / 2;
  const fcy = fromBox.y + fromBox.height / 2;
  const tcx = toBox.x + toBox.width / 2;
  const tcy = toBox.y + toBox.height / 2;

  const dx = tcx - fcx;
  const dy = tcy - fcy;

  let start: { x: number; y: number };
  let end: { x: number; y: number };
  let cp1: { x: number; y: number };
  let cp2: { x: number; y: number };

  if (Math.abs(dx) >= Math.abs(dy)) {
    const goRight = dx >= 0;
    start = { x: goRight ? fromBox.x + fromBox.width : fromBox.x, y: fcy };
    end = { x: goRight ? toBox.x : toBox.x + toBox.width, y: tcy };
    const curve = Math.max(48, Math.min(180, Math.abs(end.x - start.x) * 0.45));
    cp1 = { x: start.x + (goRight ? curve : -curve), y: start.y };
    cp2 = { x: end.x + (goRight ? -curve : curve), y: end.y };
  } else {
    const goDown = dy >= 0;
    start = { x: fcx, y: goDown ? fromBox.y + fromBox.height : fromBox.y };
    end = { x: tcx, y: goDown ? toBox.y : toBox.y + toBox.height };
    const curve = Math.max(48, Math.min(180, Math.abs(end.y - start.y) * 0.45));
    cp1 = { x: start.x, y: start.y + (goDown ? curve : -curve) };
    cp2 = { x: end.x, y: end.y + (goDown ? -curve : curve) };
  }

  // Exact cubic Bezier midpoint at t = 0.5
  const mid = {
    x: 0.125 * start.x + 0.375 * cp1.x + 0.375 * cp2.x + 0.125 * end.x,
    y: 0.125 * start.y + 0.375 * cp1.y + 0.375 * cp2.y + 0.125 * end.y,
  };

  // Tangent direction arriving at end point for crisp arrowhead rotation
  const endAngleRad = Math.atan2(end.y - cp2.y, end.x - cp2.x);

  const svgPath = `M ${Math.round(start.x)} ${Math.round(start.y)} C ${Math.round(cp1.x)} ${Math.round(cp1.y)}, ${Math.round(cp2.x)} ${Math.round(cp2.y)}, ${Math.round(end.x)} ${Math.round(end.y)}`;

  return { start, end, cp1, cp2, mid, svgPath, endAngleRad };
}


