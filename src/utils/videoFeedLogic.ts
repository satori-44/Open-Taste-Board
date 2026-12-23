import type { AspectRatioOption, MoodItem } from '../types/mood';
import { deriveTitleFromFilename } from './localVideoUpload';

export type FeedSortMode =
  | 'folder-asc'
  | 'newest'
  | 'unreflected'
  | 'liked-first'
  | 'shuffle';

export type FeedFilterMode = 'all' | 'local-folder' | 'liked' | 'unreflected';

export type FeedVideoSource = 'local-folder' | 'workspace-folder' | 'archive';

export interface FeedVideoEntry {
  key: string;
  id: string;
  title: string;
  src: string;
  posterUrl: string;
  folderPath: string;
  relativePath: string;
  fileName: string;
  duration: string;
  aspectRatio: AspectRatioOption;
  sizeBytes: number;
  lastModified: number;
  source: FeedVideoSource;
  archiveItemId?: string;
  initialFeeling?: string;
  initialWhySaved?: string;
}

export interface FeedFeelingComment {
  id: string;
  feelingTag: string;
  intensity: 1 | 2 | 3 | 4 | 5;
  text: string;
  createdAt: string;
}

export interface FeedEngagementState {
  likedKeys: string[];
  commentsByKey: Record<string, FeedFeelingComment[]>;
  deletedKeys: string[];
  sortMode: FeedSortMode;
  filterMode: FeedFilterMode;
}

export interface WorkspaceVideoMeta {
  relativePath: string;
  url: string;
  folderPath: string;
  fileName: string;
  sizeBytes: number;
  lastModified: number;
}

export const DEFAULT_FEED_ENGAGEMENT: FeedEngagementState = {
  likedKeys: [],
  commentsByKey: {},
  deletedKeys: [],
  sortMode: 'folder-asc',
  filterMode: 'all',
};

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function naturalCompareStrings(a: string, b: string): number {
  return collator.compare(a, b);
}

export function extractFolderAndName(
  relativePath: string,
  fallbackFolder = 'Local Folder'
): { folderPath: string; fileName: string; normalizedPath: string } {
  const clean = (relativePath || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!clean) {
    return {
      folderPath: fallbackFolder,
      fileName: 'clip.mp4',
      normalizedPath: `${fallbackFolder}/clip.mp4`,
    };
  }
  const parts = clean.split('/').filter(Boolean);
  if (parts.length <= 1) {
    return {
      folderPath: fallbackFolder,
      fileName: parts[0] || clean,
      normalizedPath: `${fallbackFolder}/${parts[0] || clean}`,
    };
  }
  const fileName = parts[parts.length - 1];
  const folderPath = parts.slice(0, -1).join(' / ');
  return {
    folderPath,
    fileName,
    normalizedPath: parts.join('/'),
  };
}

export function buildLocalFolderEntry(
  file: {
    name: string;
    webkitRelativePath?: string;
    size?: number;
    lastModified?: number;
  },
  objectUrl: string,
  meta?: {
    duration?: string;
    aspectRatio?: AspectRatioOption;
    posterUrl?: string;
    title?: string;
  },
  fallbackFolder = 'Selected Folder'
): FeedVideoEntry {
  const rel = file.webkitRelativePath?.trim() || file.name;
  const { folderPath, fileName, normalizedPath } = extractFolderAndName(rel, fallbackFolder);
  const sizeBytes = Number.isFinite(file.size) ? Number(file.size) : 0;
  const lastModified = Number.isFinite(file.lastModified) ? Number(file.lastModified) : Date.now();
  const key = `local:${normalizedPath}:${sizeBytes}`;
  return {
    key,
    id: `feed-${key.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 72)}`,
    title: meta?.title?.trim() || deriveTitleFromFilename(fileName),
    src: objectUrl,
    posterUrl: meta?.posterUrl || '',
    folderPath,
    relativePath: normalizedPath,
    fileName,
    duration: meta?.duration || '',
    aspectRatio: meta?.aspectRatio || '9:16',
    sizeBytes,
    lastModified,
    source: 'local-folder',
  };
}

export function buildWorkspaceVideoEntry(raw: WorkspaceVideoMeta): FeedVideoEntry {
  const key = `ws:${raw.relativePath}`;
  const isVerticalHint =
    raw.relativePath.includes('coastal/') || raw.relativePath.includes('studies/');
  return {
    key,
    id: `ws-${raw.relativePath.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
    title: deriveTitleFromFilename(raw.fileName),
    src: raw.url,
    posterUrl: '',
    folderPath: raw.folderPath || 'Media Folder',
    relativePath: raw.relativePath,
    fileName: raw.fileName,
    duration: '00:04',
    aspectRatio: isVerticalHint ? '9:16' : '16:9',
    sizeBytes: raw.sizeBytes || 0,
    lastModified: raw.lastModified || Date.now(),
    source: 'workspace-folder',
  };
}

export function buildArchiveVideoEntry(item: MoodItem): FeedVideoEntry {
  const ts = item.createdAt ? Date.parse(item.createdAt) : Date.now();
  return {
    key: `archive:${item.id}`,
    id: item.id,
    title: item.title || 'Saved Video',
    src: item.mediaUrl,
    posterUrl: item.posterUrl || '',
    folderPath: item.sourceLabel || 'Saved Archive',
    relativePath: `Archive/${item.title || item.id}`,
    fileName: `${item.title || item.id}.mp4`,
    duration: item.duration || '',
    aspectRatio: item.aspectRatio || '16:9',
    sizeBytes: 0,
    lastModified: Number.isFinite(ts) ? ts : Date.now(),
    source: 'archive',
    archiveItemId: item.id,
    initialFeeling: item.feeling,
    initialWhySaved: item.whySaved,
  };
}

export function mergeFeedEntries(
  localEntries: FeedVideoEntry[],
  workspaceEntries: FeedVideoEntry[],
  archiveItems: MoodItem[]
): FeedVideoEntry[] {
  const archiveVideos = archiveItems
    .filter((it) => it.mediaType === 'video' && Boolean(it.mediaUrl))
    .map(buildArchiveVideoEntry);

  const usedSrcs = new Set<string>(localEntries.map((e) => e.src));
  const merged: FeedVideoEntry[] = [...localEntries];

  for (const arc of archiveVideos) {
    if (!usedSrcs.has(arc.src)) {
      usedSrcs.add(arc.src);
      merged.push(arc);
    }
  }

  for (const ws of workspaceEntries) {
    if (!usedSrcs.has(ws.src)) {
      usedSrcs.add(ws.src);
      merged.push(ws);
    }
  }

  return merged;
}

export function getCommentsForEntry(
  entry: FeedVideoEntry,
  engagement: FeedEngagementState
): FeedFeelingComment[] {
  return engagement.commentsByKey[entry.key] || [];
}

export function hasFeelingNotes(
  entry: FeedVideoEntry,
  engagement: FeedEngagementState
): boolean {
  const comments = engagement.commentsByKey[entry.key];
  if (comments && comments.length > 0) return true;
  return Boolean(entry.initialWhySaved && entry.initialWhySaved.trim());
}

export function buildFolderBreakdown(
  entries: FeedVideoEntry[],
  deletedKeys: string[]
): Array<{ folder: string; count: number }> {
  const deletedSet = new Set(deletedKeys);
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (deletedSet.has(entry.key)) continue;
    counts.set(entry.folderPath, (counts.get(entry.folderPath) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => naturalCompareStrings(a[0], b[0]))
    .map(([folder, count]) => ({ folder, count }));
}

function deterministicHash(str: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function arrangeFeedVideos(
  entries: FeedVideoEntry[],
  engagement: FeedEngagementState,
  folderFilter: string | null = null,
  shuffleSeed = 1
): FeedVideoEntry[] {
  const deletedSet = new Set(engagement.deletedKeys);
  const likedSet = new Set(engagement.likedKeys);

  const filtered = entries.filter((entry) => {
    if (deletedSet.has(entry.key)) return false;
    if (folderFilter && entry.folderPath !== folderFilter) return false;
    if (engagement.filterMode === 'local-folder' && entry.source !== 'local-folder') {
      return false;
    }
    if (engagement.filterMode === 'liked' && !likedSet.has(entry.key)) {
      return false;
    }
    if (engagement.filterMode === 'unreflected' && hasFeelingNotes(entry, engagement)) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered];
  switch (engagement.sortMode) {
    case 'newest':
      sorted.sort((a, b) => b.lastModified - a.lastModified || naturalCompareStrings(a.relativePath, b.relativePath));
      break;
    case 'liked-first':
      sorted.sort((a, b) => {
        const la = likedSet.has(a.key) ? 1 : 0;
        const lb = likedSet.has(b.key) ? 1 : 0;
        if (lb !== la) return lb - la;
        return naturalCompareStrings(a.relativePath, b.relativePath);
      });
      break;
    case 'unreflected':
      sorted.sort((a, b) => {
        const ra = hasFeelingNotes(a, engagement) ? 1 : 0;
        const rb = hasFeelingNotes(b, engagement) ? 1 : 0;
        if (ra !== rb) return ra - rb;
        return naturalCompareStrings(a.relativePath, b.relativePath);
      });
      break;
    case 'shuffle':
      sorted.sort(
        (a, b) =>
          deterministicHash(a.key, shuffleSeed) - deterministicHash(b.key, shuffleSeed)
      );
      break;
    case 'folder-asc':
    default:
      sorted.sort((a, b) => {
        // Prioritize user-selected local folder videos first, then subfolder/natural filename order
        const srcRank = (s: FeedVideoSource) =>
          s === 'local-folder' ? 0 : s === 'workspace-folder' ? 1 : 2;
        const rankDiff = srcRank(a.source) - srcRank(b.source);
        if (rankDiff !== 0) return rankDiff;
        return naturalCompareStrings(a.relativePath, b.relativePath);
      });
      break;
  }

  return sorted;
}

export function toggleFeedLike(
  engagement: FeedEngagementState,
  key: string
): FeedEngagementState {
  const exists = engagement.likedKeys.includes(key);
  return {
    ...engagement,
    likedKeys: exists
      ? engagement.likedKeys.filter((k) => k !== key)
      : [key, ...engagement.likedKeys],
  };
}

export function addFeelingComment(
  engagement: FeedEngagementState,
  key: string,
  input: {
    feelingTag: string;
    text: string;
    intensity?: 1 | 2 | 3 | 4 | 5;
  }
): FeedEngagementState {
  const cleanText = input.text.trim();
  if (!cleanText) return engagement;
  const cleanTag = input.feelingTag.trim() || 'Present Reflection';
  const rawIntensity = input.intensity ?? 3;
  const intensity = Math.min(5, Math.max(1, Math.round(rawIntensity))) as 1 | 2 | 3 | 4 | 5;
  const entry: FeedFeelingComment = {
    id: `fc-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    feelingTag: cleanTag,
    intensity,
    text: cleanText,
    createdAt: new Date().toISOString(),
  };
  const prevList = engagement.commentsByKey[key] || [];
  return {
    ...engagement,
    commentsByKey: {
      ...engagement.commentsByKey,
      [key]: [entry, ...prevList],
    },
  };
}

export function deleteFeelingComment(
  engagement: FeedEngagementState,
  key: string,
  commentId: string
): FeedEngagementState {
  const prevList = engagement.commentsByKey[key] || [];
  const nextList = prevList.filter((c) => c.id !== commentId);
  return {
    ...engagement,
    commentsByKey: {
      ...engagement.commentsByKey,
      [key]: nextList,
    },
  };
}

export function markVideoDeleted(
  engagement: FeedEngagementState,
  key: string
): FeedEngagementState {
  if (engagement.deletedKeys.includes(key)) return engagement;
  return {
    ...engagement,
    deletedKeys: [...engagement.deletedKeys, key],
    likedKeys: engagement.likedKeys.filter((k) => k !== key),
  };
}

export function restoreDeletedVideo(
  engagement: FeedEngagementState,
  key: string
): FeedEngagementState {
  return {
    ...engagement,
    deletedKeys: engagement.deletedKeys.filter((k) => k !== key),
  };
}

export function parseFeedEngagementState(raw: string | null | undefined): FeedEngagementState {
  if (!raw) return { ...DEFAULT_FEED_ENGAGEMENT };
  try {
    const parsed = JSON.parse(raw) as Partial<FeedEngagementState>;
    const validSorts: FeedSortMode[] = [
      'folder-asc',
      'newest',
      'unreflected',
      'liked-first',
      'shuffle',
    ];
    const validFilters: FeedFilterMode[] = ['all', 'local-folder', 'liked', 'unreflected'];
    return {
      likedKeys: Array.isArray(parsed.likedKeys)
        ? parsed.likedKeys.filter((k): k is string => typeof k === 'string')
        : [],
      commentsByKey:
        parsed.commentsByKey && typeof parsed.commentsByKey === 'object'
          ? parsed.commentsByKey
          : {},
      deletedKeys: Array.isArray(parsed.deletedKeys)
        ? parsed.deletedKeys.filter((k): k is string => typeof k === 'string')
        : [],
      sortMode: validSorts.includes(parsed.sortMode as FeedSortMode)
        ? (parsed.sortMode as FeedSortMode)
        : 'folder-asc',
      filterMode: validFilters.includes(parsed.filterMode as FeedFilterMode)
        ? (parsed.filterMode as FeedFilterMode)
        : 'all',
    };
  } catch {
    return { ...DEFAULT_FEED_ENGAGEMENT };
  }
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getResonanceLabel(intensity: 1 | 2 | 3 | 4 | 5): string {
  switch (intensity) {
    case 1:
      return 'Whisper';
    case 2:
      return 'Soft';
    case 3:
      return 'Present';
    case 4:
      return 'Deep';
    case 5:
      return 'Overwhelming';
    default:
      return 'Present';
  }
}
