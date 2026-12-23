export type MediaType = 'image' | 'video' | 'audio';

export type AspectRatioOption =
  | '1:1'
  | '2:3'
  | '3:2'
  | '3:4'
  | '4:3'
  | '9:16'
  | '16:9'
  | '21:9';

export type SectionTab = 'board' | 'feed' | 'image' | 'video' | 'audio' | 'categories' | 'ontology';

export interface MoodCategory {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  feelingKeywords: string;
  accentHex: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MoodItem {
  id: string;
  ownerId: string;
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
  createdAt?: string;
  updatedAt?: string;
}

export interface ChatSource {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  text: string;
  modelLabel: string;
  sources?: ChatSource[];
  createdAt?: string;
}

export interface PendingCaptureDraft {
  mediaUrl: string;
  mediaType: MediaType;
  sourceLabel: string;
  title?: string;
  posterUrl?: string;
  aspectRatio?: AspectRatioOption;
  duration?: string;
  localFileDataUrl?: string;
}

export type CanvasTool = 'select' | 'hand' | 'note' | 'connect';

export interface CanvasNodeLayout {
  x: number;
  y: number;
  width: number;
  /** Optional explicit height for free (unlocked aspect ratio) resizing. */
  height?: number;
  zIndex: number;
  groupId?: string | null;
}

export interface CanvasGroup {
  id: string;
  name: string;
  colorHex: string;
  createdAt: number;
}

export type NoteColorId = 'amber' | 'sky' | 'sage' | 'rose' | 'lavender' | 'slate';
export type NoteFontId = 'sans' | 'serif' | 'mono';

export interface CanvasNote {
  id: string;
  x: number;
  y: number;
  width: number;
  text: string;
  color?: NoteColorId;
  font?: NoteFontId;
  groupId?: string | null;
  zIndex: number;
}

export type ConnectorStyle = 'solid' | 'dashed';

export interface CanvasConnector {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
  colorHex: string;
  style?: ConnectorStyle;
  hasArrow?: boolean;
}

export interface CanvasFilterState {
  categoryId: string | null;
  mediaType: MediaType | 'all';
  feeling: string | null;
  reflectionStatus: 'all' | 'missing' | 'reflected';
}

export interface CanvasState {
  boardTitle: string;
  layouts: Record<string, CanvasNodeLayout>;
  groups: CanvasGroup[];
  notes: CanvasNote[];
  connectors?: CanvasConnector[];
}

export interface CanvasBoard {
  id: string;
  title: string;
  createdAt: number;
  layouts: Record<string, CanvasNodeLayout>;
  groups: CanvasGroup[];
  notes: CanvasNote[];
  connectors?: CanvasConnector[];
}

export interface BoardWorkspace {
  activeBoardId: string;
  boards: CanvasBoard[];
}

export interface AlignmentGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
  start: number;
  end: number;
}

export const ASPECT_RATIO_OPTIONS: AspectRatioOption[] = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
];

export const FEELING_PRESETS: string[] = [
  'Calm & Grounded',
  'Nostalgic Warmth',
  'Quiet Wonder',
  'Creative Spark',
  'Sharp Focus',
  'Melancholic Stillness',
  'Raw Energy',
  'Dreamy Drift',
];

export const BLUEPRINT_LIMITS = {
  idMax: 128,
  titleMax: 140,
  mediaUrlMax: 2000,
  posterUrlMax: 2000,
  sourceLabelMax: 80,
  whySavedMax: 600,
  feelingMax: 160,
  durationMax: 24,
  aiAnalysisMax: 2000,
  transcriptMax: 4000,
  categoryNameMax: 60,
  categoryDescMax: 240,
  categoryKeywordsMax: 240,
  boardTitleMax: 120,
  boardPayloadMax: 200000,
} as const;
