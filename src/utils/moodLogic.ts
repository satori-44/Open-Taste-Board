import {
  ASPECT_RATIO_OPTIONS,
  BLUEPRINT_LIMITS,
  type AspectRatioOption,
  type MediaType,
  type MoodCategory,
  type MoodItem,
  type SectionTab,
} from '../types/mood';

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

export function isValidEntityId(id: string): boolean {
  return id.length >= 1 && id.length <= BLUEPRINT_LIMITS.idMax && ID_REGEX.test(id);
}

export function sanitizeSlugId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `item-${Date.now()}`;
}

export function clampZoom(value: number, min = 0.5, max = 4): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(max, Math.max(min, Math.round(value * 100) / 100));
}

export function stepZoom(current: number, direction: 'in' | 'out', step = 0.25, min = 0.5, max = 2): number {
  const delta = direction === 'in' ? step : -step;
  return clampZoom(current + delta, min, max);
}

export function formatZoomPercent(zoom: number): string {
  return `${Math.round(clampZoom(zoom, 0.25, 4) * 100)}%`;
}

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/media/')) return true;
  if (trimmed.startsWith('blob:')) return true;
  if (trimmed.startsWith('synth:')) return true;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('data:audio/') || trimmed.startsWith('data:video/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface DetectedMediaInfo {
  mediaType: MediaType;
  sourceLabel: string;
  suggestedTitle: string;
  embedUrl: string | null;
  aspectRatio: AspectRatioOption;
}

export function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'reel')) {
        return /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function extractVimeoId(url: string): string | null {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const match = u.pathname.match(/\/(?:video\/)?(\d{6,12})/);
      return match ? match[1] : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function detectMediaFromUrl(rawUrl: string): DetectedMediaInfo {
  const url = rawUrl.trim();
  const lower = url.toLowerCase();

  // Check file extensions first
  if (/\.(mp3|wav|ogg|m4a|flac|aac)(\?.*)?$/i.test(lower)) {
    return {
      mediaType: 'audio',
      sourceLabel: 'Audio File',
      suggestedTitle: deriveTitleFromUrl(url, 'Saved Audio'),
      embedUrl: null,
      aspectRatio: '16:9',
    };
  }
  if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(lower)) {
    return {
      mediaType: 'video',
      sourceLabel: 'Direct Video',
      suggestedTitle: deriveTitleFromUrl(url, 'Saved Video'),
      embedUrl: null,
      aspectRatio: '16:9',
    };
  }
  if (/\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/i.test(lower)) {
    return {
      mediaType: 'image',
      sourceLabel: 'Web Image',
      suggestedTitle: deriveTitleFromUrl(url, 'Saved Image'),
      embedUrl: null,
      aspectRatio: '4:3',
    };
  }

  // Known social media platforms
  const ytId = extractYouTubeId(url);
  if (ytId) {
    const isShort = lower.includes('/shorts/');
    return {
      mediaType: 'video',
      sourceLabel: isShort ? 'YouTube Shorts' : 'YouTube',
      suggestedTitle: isShort ? 'Saved YouTube Short' : 'Saved YouTube Video',
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
      aspectRatio: isShort ? '9:16' : '16:9',
    };
  }

  const vimeoId = extractVimeoId(url);
  if (vimeoId) {
    return {
      mediaType: 'video',
      sourceLabel: 'Vimeo',
      suggestedTitle: 'Saved Vimeo Film',
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      aspectRatio: '16:9',
    };
  }

  if (lower.includes('tiktok.com')) {
    return {
      mediaType: 'video',
      sourceLabel: 'TikTok',
      suggestedTitle: 'Saved TikTok Clip',
      embedUrl: null,
      aspectRatio: '9:16',
    };
  }

  if (lower.includes('instagram.com/reel') || lower.includes('instagram.com/tv')) {
    return {
      mediaType: 'video',
      sourceLabel: 'Instagram Reel',
      suggestedTitle: 'Saved Instagram Reel',
      embedUrl: null,
      aspectRatio: '9:16',
    };
  }

  if (lower.includes('instagram.com/p/')) {
    return {
      mediaType: 'image',
      sourceLabel: 'Instagram Post',
      suggestedTitle: 'Saved Instagram Frame',
      embedUrl: null,
      aspectRatio: '4:3',
    };
  }

  if (lower.includes('spotify.com') || lower.includes('soundcloud.com') || lower.includes('bandcamp.com') || lower.includes('music.apple.com')) {
    return {
      mediaType: 'audio',
      sourceLabel: lower.includes('spotify') ? 'Spotify' : lower.includes('soundcloud') ? 'SoundCloud' : 'Audio Link',
      suggestedTitle: 'Saved Sound Reference',
      embedUrl: null,
      aspectRatio: '1:1',
    };
  }

  if (lower.includes('pinterest.com') || lower.includes('pin.it') || lower.includes('are.na')) {
    return {
      mediaType: 'image',
      sourceLabel: lower.includes('are.na') ? 'Are.na' : 'Pinterest',
      suggestedTitle: 'Saved Visual Reference',
      embedUrl: null,
      aspectRatio: '3:4',
    };
  }

  if (lower.includes('x.com') || lower.includes('twitter.com')) {
    const looksVideo = lower.includes('/video/');
    return {
      mediaType: looksVideo ? 'video' : 'image',
      sourceLabel: 'X / Social',
      suggestedTitle: looksVideo ? 'Saved Social Clip' : 'Saved Social Post',
      embedUrl: null,
      aspectRatio: looksVideo ? '16:9' : '4:3',
    };
  }

  return {
    mediaType: 'image',
    sourceLabel: 'Web Reference',
    suggestedTitle: deriveTitleFromUrl(url, 'Saved Reference'),
    embedUrl: null,
    aspectRatio: '4:3',
  };
}

function deriveTitleFromUrl(url: string, fallback: string): string {
  try {
    const u = new URL(url);
    const segment = u.pathname.split('/').filter(Boolean).pop() ?? '';
    const cleaned = decodeURIComponent(segment)
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (cleaned.length >= 3 && cleaned.length <= 60 && !/^[0-9a-f]{16,}$/i.test(cleaned)) {
      return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
  } catch {
    // ignore invalid URL
  }
  return fallback;
}

export function suggestCategoryFromReflection(
  whySaved: string,
  feeling: string,
  categories: MoodCategory[]
): string {
  if (categories.length === 0) return 'quiet-wonder';
  const haystack = `${whySaved} ${feeling}`.toLowerCase();

  let bestCategory = categories[0];
  let bestScore = -1;

  for (const cat of categories) {
    let score = 0;
    const keywords = `${cat.name} ${cat.description} ${cat.feelingKeywords}`
      .toLowerCase()
      .split(/[\s,;·/]+/)
      .filter((w) => w.length >= 3);

    for (const kw of keywords) {
      if (haystack.includes(kw)) {
        score += kw.length >= 6 ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  }

  return bestCategory.id;
}

export function filterMoodItems(
  items: MoodItem[],
  section: SectionTab,
  selectedCategoryId: string | null,
  searchQuery: string
): MoodItem[] {
  const q = searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (section === 'image' && item.mediaType !== 'image') return false;
    if (section === 'video' && item.mediaType !== 'video') return false;
    if (section === 'audio' && item.mediaType !== 'audio') return false;
    if (selectedCategoryId && item.categoryId !== selectedCategoryId) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.whySaved.toLowerCase().includes(q) ||
      item.feeling.toLowerCase().includes(q) ||
      item.sourceLabel.toLowerCase().includes(q) ||
      item.transcript.toLowerCase().includes(q) ||
      item.aiAnalysis.toLowerCase().includes(q)
    );
  });
}

export function groupItemsByCategory(
  items: MoodItem[],
  categories: MoodCategory[]
): Array<{ category: MoodCategory; items: MoodItem[] }> {
  return categories.map((category) => ({
    category,
    items: items.filter((item) => item.categoryId === category.id),
  }));
}

export function getAspectRatioClass(ratio: AspectRatioOption): string {
  switch (ratio) {
    case '1:1':
      return 'aspect-square';
    case '2:3':
      return 'aspect-[2/3]';
    case '3:2':
      return 'aspect-[3/2]';
    case '3:4':
      return 'aspect-[3/4]';
    case '4:3':
      return 'aspect-[4/3]';
    case '9:16':
      return 'aspect-[9/16]';
    case '21:9':
      return 'aspect-[21/9]';
    case '16:9':
    default:
      return 'aspect-video';
  }
}

export function normalizeAspectRatio(raw?: string): AspectRatioOption {
  if (raw && (ASPECT_RATIO_OPTIONS as readonly string[]).includes(raw)) {
    return raw as AspectRatioOption;
  }
  return '4:3';
}

export function validateMoodItemDraft(draft: {
  title: string;
  mediaUrl: string;
  whySaved: string;
  feeling: string;
  categoryId: string;
  mediaType: MediaType;
  quickSave?: boolean;
}): string | null {
  const title = draft.title.trim();
  if (!title) return 'Add a short title for this item.';
  if (title.length > BLUEPRINT_LIMITS.titleMax) return `Title must be under ${BLUEPRINT_LIMITS.titleMax} characters.`;

  const mediaUrl = draft.mediaUrl.trim();
  if (!mediaUrl || !isSafeMediaUrl(mediaUrl)) return 'Enter a valid http(s) media link or choose a local file.';
  if (mediaUrl.length > BLUEPRINT_LIMITS.mediaUrlMax) return 'Media URL is too long to save.';

  const why = draft.whySaved.trim();
  if (!draft.quickSave && !why) return 'Please share why you are saving this.';
  if (why.length > BLUEPRINT_LIMITS.whySavedMax) return `Reflection must be under ${BLUEPRINT_LIMITS.whySavedMax} characters.`;

  const feeling = draft.feeling.trim();
  if (!draft.quickSave && !feeling) return 'Please share what feeling this gives you.';
  if (feeling.length > BLUEPRINT_LIMITS.feelingMax) return `Feeling must be under ${BLUEPRINT_LIMITS.feelingMax} characters.`;

  if (!isValidEntityId(draft.categoryId)) return 'Choose a valid mood category.';
  return null;
}

export function validateCategoryDraft(draft: {
  name: string;
  description: string;
  feelingKeywords: string;
  accentHex: string;
}): string | null {
  const name = draft.name.trim();
  if (!name) return 'Enter a category name.';
  if (name.length > BLUEPRINT_LIMITS.categoryNameMax) return `Category name must be under ${BLUEPRINT_LIMITS.categoryNameMax} characters.`;
  if (draft.description.length > BLUEPRINT_LIMITS.categoryDescMax) return 'Description is too long.';
  if (draft.feelingKeywords.length > BLUEPRINT_LIMITS.categoryKeywordsMax) return 'Keywords list is too long.';
  if (!HEX_REGEX.test(draft.accentHex)) return 'Accent color must be a valid 6-digit hex code.';
  return null;
}

export function truncateForFirestore(value: string, maxLen: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return trimmed.slice(0, maxLen);
}

export function canStoreUrlInFirestore(url: string): boolean {
  return url.length >= 1 && url.length <= BLUEPRINT_LIMITS.mediaUrlMax && !url.startsWith('blob:');
}

export interface SourceDisplayInfo {
  label: string;
  href: string | null;
  hostname: string | null;
  isExternal: boolean;
  isLocalAsset: boolean;
}

export function getSourceDisplayInfo(item: Pick<MoodItem, 'mediaUrl' | 'sourceLabel' | 'mediaType'>): SourceDisplayInfo {
  const trimmed = (item.mediaUrl || '').trim();
  const label = (item.sourceLabel || '').trim() || (item.mediaType === 'video' ? 'Video Source' : item.mediaType === 'audio' ? 'Audio Source' : 'Saved Item');

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const hostname = parsed.hostname.replace(/^www\./, '');
      return {
        label,
        href: parsed.toString(),
        hostname,
        isExternal: true,
        isLocalAsset: false,
      };
    } catch {
      return { label, href: null, hostname: null, isExternal: false, isLocalAsset: false };
    }
  }

  if (trimmed.startsWith('/media/') || trimmed.startsWith('/src/assets/')) {
    return {
      label,
      href: trimmed,
      hostname: null,
      isExternal: false,
      isLocalAsset: true,
    };
  }

  return {
    label,
    href: null,
    hostname: null,
    isExternal: false,
    isLocalAsset: trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('synth:'),
  };
}

export function needsReflectionNote(item: Pick<MoodItem, 'whySaved' | 'feeling'>): boolean {
  const why = (item.whySaved || '').trim();
  const feel = (item.feeling || '').trim();
  return !why || !feel || why === 'Pending reflection' || feel === 'Unsorted';
}

