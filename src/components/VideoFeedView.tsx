import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  ArrowUpDown,
  BookmarkCheck,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Download,
  Film,
  FolderOpen,
  Heart,
  Link2,
  Loader2,
  MessageSquareHeart,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatVideoDuration } from '../utils/localVideoUpload';
import { triggerTactileFeedback } from '../utils/tactileFeedback';
import {
  buildFolderBreakdown,
  formatByteSize,
  getCommentsForEntry,
  type FeedEngagementState,
  type FeedFilterMode,
  type FeedSortMode,
  type FeedVideoEntry,
} from '../utils/videoFeedLogic';
import { VideoFeedCommentsPanel } from './VideoFeedCommentsPanel';

interface VideoFeedViewProps {
  entries: FeedVideoEntry[];
  allEntries: FeedVideoEntry[];
  allEntriesCount: number;
  engagement: FeedEngagementState;
  folderFilter: string | null;
  selectedFolderName: string | null;
  onChangeFolderFilter: (folder: string | null) => void;
  onChangeSortMode: (mode: FeedSortMode) => void;
  onChangeFilterMode: (mode: FeedFilterMode) => void;
  onReshuffle: () => void;
  onLoadLocalFiles: (files: FileList | File[]) => void;
  onToggleLike: (key: string) => void;
  onAddComment: (
    key: string,
    input: { feelingTag: string; intensity: 1 | 2 | 3 | 4 | 5; text: string }
  ) => void;
  onDeleteComment: (key: string, commentId: string) => void;
  onDeleteVideo: (entry: FeedVideoEntry) => void;
  onRestoreLastDeleted: () => void;
  onSaveVideoToBoard: (entry: FeedVideoEntry) => void;
  autoSaveToDevice: boolean;
  onToggleAutoSave: () => void;
  onDownloadVideo: (entry: FeedVideoEntry) => Promise<void> | void;
  onDownloadFromUrl: (
    url: string,
    alsoAddToFeed: boolean
  ) => Promise<{ ok: boolean; message: string }>;
}

const SORT_LABELS: Array<{ id: FeedSortMode; label: string }> = [
  { id: 'folder-asc', label: 'Folder Order' },
  { id: 'newest', label: 'Newest First' },
  { id: 'unreflected', label: 'Needs Feeling First' },
  { id: 'liked-first', label: 'Liked First' },
  { id: 'shuffle', label: 'Shuffle Feed' },
];

const FILTER_TABS: Array<{ id: FeedFilterMode; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'local-folder', label: 'Local' },
  { id: 'liked', label: 'Liked' },
  { id: 'unreflected', label: 'Unreflected' },
];

interface ReelSlideProps {
  entry: FeedVideoEntry;
  index: number;
  total: number;
  isActive: boolean;
  isMuted: boolean;
  isLiked: boolean;
  commentCount: number;
  downloading: boolean;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onOpenComments: () => void;
  onDelete: () => void;
  onSaveToBoard: () => void;
  onDownload: () => void;
  onActivate: () => void;
}

function VideoReelSlide({
  entry,
  index,
  total,
  isActive,
  isMuted,
  isLiked,
  commentCount,
  downloading,
  onToggleMute,
  onToggleLike,
  onOpenComments,
  onDelete,
  onSaveToBoard,
  onDownload,
  onActivate,
}: ReelSlideProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef<number>(0);
  const tapTimerRef = useRef<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [heartBurst, setHeartBurst] = useState(false);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = isMuted;
  }, [isMuted]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (isActive && !isPaused) {
      vid.play().catch(() => {
        // Autoplay with audio may be blocked until first user click; fallback to muted play
        if (!vid.muted) {
          vid.muted = true;
          vid.play().catch(() => {});
        }
      });
    } else {
      vid.pause();
    }
  }, [isActive, isPaused, entry.src]);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    };
  }, []);

  const triggerHeartBurst = () => {
    setHeartBurst(true);
    window.setTimeout(() => setHeartBurst(false), 620);
  };

  const handleVideoTap = () => {
    onActivate();
    const now = Date.now();
    if (now - lastTapRef.current < 270) {
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      if (!isLiked) {
        onToggleLike();
      } else {
        triggerTactileFeedback('pop');
      }
      triggerHeartBurst();
      return;
    }

    lastTapRef.current = now;
    tapTimerRef.current = window.setTimeout(() => {
      const vid = videoRef.current;
      if (!vid) return;
      if (vid.paused) {
        vid.play().catch(() => {});
        setIsPaused(false);
      } else {
        vid.pause();
        setIsPaused(true);
      }
      triggerTactileFeedback('tap');
    }, 240);
  };

  const isPortrait =
    entry.aspectRatio === '9:16' ||
    entry.aspectRatio === '3:4' ||
    entry.aspectRatio === '2:3';

  return (
    <section
      data-testid={`feed-slide-${index}`}
      data-video-key={entry.key}
      aria-label={`Video ${index + 1} of ${total}: ${entry.title}`}
      className="h-full w-full snap-start snap-always flex items-center justify-center p-2 sm:p-5 relative shrink-0"
    >
      <div className="relative h-full max-h-[800px] w-full max-w-[440px] sm:w-auto sm:aspect-[9/16] rounded-3xl overflow-hidden bg-black shadow-2xl border border-white/10 select-none">
        {/* Ambient blurred fill behind horizontal/square videos */}
        {!isPortrait && entry.posterUrl && (
          <img
            src={entry.posterUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-45 pointer-events-none"
          />
        )}

        {/* Video element */}
        <video
          ref={videoRef}
          src={entry.src}
          poster={entry.posterUrl || undefined}
          loop
          playsInline
          muted={isMuted}
          preload="metadata"
          onClick={handleVideoTap}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.duration > 0) {
              setDurationSec(v.duration);
              setCurrentTimeSec(v.currentTime);
              setProgress((v.currentTime / v.duration) * 100);
            }
          }}
          className={`relative z-10 w-full h-full cursor-pointer ${
            isPortrait ? 'object-cover' : 'object-contain'
          }`}
        />

        {/* Centered pause / play feedback badge */}
        {isPaused && (
          <button
            type="button"
            onClick={handleVideoTap}
            aria-label="Resume video"
            className="absolute inset-0 z-20 m-auto w-16 h-16 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center border border-white/20 sh-animate-pop"
          >
            <Play className="w-7 h-7 fill-white ml-0.5" />
          </button>
        )}

        {/* Double-tap heart burst */}
        {heartBurst && (
          <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center">
            <Heart className="w-20 h-20 text-rose-500 fill-rose-500 drop-shadow-xl sh-animate-pop" />
          </div>
        )}

        {/* Top bar inside reel: index & sound */}
        <div className="absolute top-3 left-3.5 right-3.5 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <div className="text-[11px] font-mono tabular-nums text-white/90 drop-shadow-sm px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-md">
            {index + 1} / {total}
          </div>
          <button
            type="button"
            data-tactile="snap"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Unmute video' : 'Mute video'}
            className="pointer-events-auto sh-press min-h-[44px] min-w-[44px] rounded-full bg-black/40 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-black/60"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Measured Bottom Contrast Scrim with metadata & latest feeling note */}
        <div className="absolute inset-x-0 bottom-0 z-20 pt-20 pb-5 px-4 pr-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none">
          <div className="space-y-1.5 pointer-events-auto">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-white/75">
              <span>{entry.folderPath}</span>
              {(entry.duration || durationSec > 0) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {entry.duration || formatVideoDuration(durationSec)}
                  </span>
                </>
              )}
              {entry.sizeBytes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatByteSize(entry.sizeBytes)}
                  </span>
                </>
              )}
            </div>

            <h2 className="font-display text-lg sm:text-xl font-normal text-white leading-snug line-clamp-2">
              {entry.title}
            </h2>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenComments();
              }}
              className="text-left group block w-full pt-0.5"
            >
              {entry.initialWhySaved ? (
                <p className="text-xs text-white/85 line-clamp-2 leading-relaxed group-hover:text-white">
                  <span className="font-semibold text-white">
                    {entry.initialFeeling || 'Feeling'}:
                  </span>{' '}
                  {entry.initialWhySaved}
                </p>
              ) : (
                <p className="text-xs text-white/70 group-hover:text-white inline-flex items-center gap-1.5">
                  <MessageSquareHeart className="w-3.5 h-3.5" />
                  <span>Tap to note how this clip makes you feel</span>
                </p>
              )}
            </button>
          </div>
        </div>

        {/* TikTok-style Right-Edge Vertical Action Rail */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-2.5 bottom-12 z-30 flex flex-col items-center gap-3"
        >
          {/* Like */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              data-tactile="pop"
              data-testid="feed-like-btn"
              onClick={onToggleLike}
              aria-label={isLiked ? `Unlike ${entry.title}` : `Like ${entry.title}`}
              aria-pressed={isLiked}
              className={`sh-press sh-edge-glow min-h-[44px] min-w-[44px] rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                isLiked
                  ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/30'
                  : 'bg-black/45 text-white border-white/15 hover:bg-black/65'
              }`}
            >
              <Heart className={`w-5 h-5 ${isLiked ? 'fill-white' : ''}`} />
            </button>
            <span className="text-[11px] font-mono tabular-nums text-white/90 drop-shadow">
              {isLiked ? '1' : '0'}
            </span>
          </div>

          {/* Feelings Comment Section */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              data-tactile="tap"
              data-testid="feed-comments-btn"
              onClick={onOpenComments}
              aria-label={`Open feelings comments for ${entry.title}`}
              className="sh-press sh-edge-glow min-h-[44px] min-w-[44px] rounded-full bg-black/45 backdrop-blur-md text-white border border-white/15 hover:bg-black/65 flex items-center justify-center"
            >
              <MessageSquareHeart className="w-5 h-5" />
            </button>
            <span className="text-[11px] font-mono tabular-nums text-white/90 drop-shadow">
              {commentCount}
            </span>
          </div>

          {/* Save to Mood Board */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              data-tactile="success"
              onClick={onSaveToBoard}
              disabled={Boolean(entry.archiveItemId)}
              aria-label={
                entry.archiveItemId
                  ? `${entry.title} already on mood board`
                  : `Save ${entry.title} to mood board`
              }
              title={entry.archiveItemId ? 'On Mood Board' : 'Save to Mood Board'}
              className={`sh-press sh-edge-glow min-h-[44px] min-w-[44px] rounded-full backdrop-blur-md border flex items-center justify-center ${
                entry.archiveItemId
                  ? 'bg-emerald-600/80 text-white border-emerald-400/50'
                  : 'bg-black/45 text-white border-white/15 hover:bg-black/65'
              }`}
            >
              {entry.archiveItemId ? (
                <BookmarkCheck className="w-5 h-5" />
              ) : (
                <BookmarkPlus className="w-5 h-5" />
              )}
            </button>
            <span className="text-[10px] text-white/80 drop-shadow">
              {entry.archiveItemId ? 'Saved' : 'Board'}
            </span>
          </div>

          {/* Save to Device Gallery / Downloads */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              data-tactile="success"
              data-testid="feed-download-btn"
              disabled={downloading}
              onClick={onDownload}
              aria-label={`Save ${entry.title} to device gallery`}
              title="Save video to device gallery / downloads"
              className="sh-press sh-edge-glow min-h-[44px] min-w-[44px] rounded-full bg-black/45 backdrop-blur-md text-white border border-white/15 hover:bg-black/65 flex items-center justify-center disabled:opacity-60"
            >
              {downloading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Download className="w-5 h-5" />
              )}
            </button>
            <span className="text-[10px] text-white/80 drop-shadow">
              {downloading ? 'Saving' : 'Gallery'}
            </span>
          </div>

          {/* Delete */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              data-tactile="delete"
              data-testid="feed-delete-btn"
              onClick={onDelete}
              aria-label={`Delete ${entry.title}`}
              title="Remove video from feed"
              className="sh-press min-h-[44px] min-w-[44px] rounded-full bg-black/45 backdrop-blur-md text-white border border-white/15 hover:bg-rose-600/85 hover:border-rose-400/60 flex items-center justify-center transition-colors"
            >
              <Trash2 className="w-4.5 h-4.5" />
            </button>
            <span className="text-[10px] text-white/80 drop-shadow">Delete</span>
          </div>
        </div>

        {/* Hairline bottom video scrubber bar */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-0 bottom-0 z-30 px-3 pb-1.5 pt-2 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => {
              const vid = videoRef.current;
              if (!vid) return;
              if (vid.paused) {
                vid.play().catch(() => {});
                setIsPaused(false);
              } else {
                vid.pause();
                setIsPaused(true);
              }
            }}
            aria-label={isPaused ? 'Play video' : 'Pause video'}
            className="text-white/80 hover:text-white p-1"
          >
            {isPaused ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={progress}
            aria-label="Seek video position"
            onChange={(e) => {
              const pct = Number(e.target.value);
              setProgress(pct);
              const vid = videoRef.current;
              if (vid && vid.duration > 0) {
                vid.currentTime = (pct / 100) * vid.duration;
              }
            }}
            className="flex-1 h-1 accent-white cursor-pointer"
          />
          <span className="text-[10px] font-mono tabular-nums text-white/75">
            {formatVideoDuration(currentTimeSec) || '00:00'}
          </span>
        </div>
      </div>
    </section>
  );
}

export function VideoFeedView({
  entries,
  allEntries,
  allEntriesCount,
  engagement,
  folderFilter,
  selectedFolderName,
  onChangeFolderFilter,
  onChangeSortMode,
  onChangeFilterMode,
  onReshuffle,
  onLoadLocalFiles,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onDeleteVideo,
  onRestoreLastDeleted,
  onSaveVideoToBoard,
  autoSaveToDevice,
  onToggleAutoSave,
  onDownloadVideo,
  onDownloadFromUrl,
}: VideoFeedViewProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [mobileCommentsOpen, setMobileCommentsOpen] = useState(false);
  const [desktopCommentsOpen, setDesktopCommentsOpen] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [urlSaverOpen, setUrlSaverOpen] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [alsoAddToFeed, setAlsoAddToFeed] = useState(true);
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlFeedback, setUrlFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleDownloadSlide = async (entry: FeedVideoEntry) => {
    setDownloadingKey(entry.key);
    try {
      await onDownloadVideo(entry);
    } finally {
      setDownloadingKey((cur) => (cur === entry.key ? null : cur));
    }
  };

  const handleSubmitVideoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = videoUrlInput.trim();
    if (!trimmed || urlBusy) return;
    setUrlBusy(true);
    setUrlFeedback(null);
    try {
      const res = await onDownloadFromUrl(trimmed, alsoAddToFeed);
      setUrlFeedback(res);
      if (res.ok) {
        setVideoUrlInput('');
      }
    } finally {
      setUrlBusy(false);
    }
  };

  // Set webkitdirectory attributes cleanly without TS attribute friction
  useEffect(() => {
    const el = folderInputRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
  }, []);

  // Clamp activeIndex if filtered or deleted
  useEffect(() => {
    if (entries.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= entries.length) {
      setActiveIndex(entries.length - 1);
    }
  }, [entries.length, activeIndex]);

  const activeEntry = entries[activeIndex] || null;

  const folderBreakdown = useMemo(
    () => buildFolderBreakdown(allEntries, engagement.deletedKeys),
    [allEntries, engagement.deletedKeys]
  );

  const scrollToSlide = useCallback(
    (idx: number) => {
      const container = scrollerRef.current;
      if (!container || entries.length === 0) return;
      const clamped = Math.max(0, Math.min(entries.length - 1, idx));
      setActiveIndex(clamped);
      const slide = container.querySelector(
        `[data-testid="feed-slide-${clamped}"]`
      ) as HTMLElement | null;
      slide?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [entries.length]
  );

  // Track which snap slide is visible when user scrolls with wheel/touch
  useEffect(() => {
    const container = scrollerRef.current;
    if (!container || entries.length === 0) return;

    const observer = new IntersectionObserver(
      (obsEntries) => {
        let bestIdx: number | null = null;
        let bestRatio = 0;
        for (const oe of obsEntries) {
          if (oe.isIntersecting && oe.intersectionRatio >= bestRatio) {
            const raw = (oe.target as HTMLElement).dataset.testid || '';
            const num = Number(raw.replace('feed-slide-', ''));
            if (Number.isFinite(num)) {
              bestRatio = oe.intersectionRatio;
              bestIdx = num;
            }
          }
        }
        if (bestIdx !== null && bestRatio >= 0.55) {
          setActiveIndex(bestIdx);
        }
      },
      { root: container, threshold: [0.55, 0.85] }
    );

    const slides = container.querySelectorAll('[data-testid^="feed-slide-"]');
    slides.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [entries]);

  // Keyboard navigation (ArrowUp/ArrowDown/J/K) when not typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        scrollToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        scrollToSlide(activeIndex - 1);
      } else if (e.key.toLowerCase() === 'm') {
        setIsMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'l' && activeEntry) {
        onToggleLike(activeEntry.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeEntry, activeIndex, onToggleLike, scrollToSlide]);

  const handleFolderInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onLoadLocalFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onLoadLocalFiles(e.dataTransfer.files);
    }
  };

  const activeComments = activeEntry ? getCommentsForEntry(activeEntry, engagement) : [];
  const activeIsLiked = activeEntry ? engagement.likedKeys.includes(activeEntry.key) : false;

  // Enrich activeEntry overlay with latest user feeling comment if archive note is blank
  const activeSlideEntries = useMemo(
    () =>
      entries.map((item) => {
        const list = getCommentsForEntry(item, engagement);
        if (list.length > 0) {
          return {
            ...item,
            initialFeeling: list[0].feelingTag,
            initialWhySaved: list[0].text,
          };
        }
        return item;
      }),
    [entries, engagement]
  );

  return (
    <div
      data-testid="video-feed-workspace"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`h-[calc(100vh-64px)] w-full flex flex-col lg:flex-row overflow-hidden bg-[var(--sh-bg)] ${
        isDragOver ? 'sh-drop-glow ring-2 ring-[var(--sh-accent)]' : ''
      }`}
    >
      {/* Hidden local folder & video file inputs */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        accept="video/*"
        aria-label="Choose local video folder"
        onChange={handleFolderInputChange}
        className="hidden"
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept="video/*"
        aria-label="Add local video files"
        onChange={handleFolderInputChange}
        className="hidden"
      />

      {/* Mobile Compact Header Strip (respects 15% mobile sticky cap) */}
      <div className="lg:hidden px-3 py-2 border-b border-[var(--sh-border)] bg-[var(--sh-surface)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            data-tactile="pop"
            onClick={() => folderInputRef.current?.click()}
            className="sh-press inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Folder</span>
          </button>
          <span className="text-xs text-[var(--sh-muted)] font-mono tabular-nums whitespace-nowrap shrink-0">
            {entries.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-tactile="pop"
            onClick={onToggleAutoSave}
            aria-pressed={autoSaveToDevice}
            aria-label={
              autoSaveToDevice
                ? 'Disable auto-save videos to device gallery'
                : 'Enable auto-save videos to device gallery'
            }
            title="Auto-save new clips to device gallery"
            className={`sh-press inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-[11px] font-medium whitespace-nowrap ${
              autoSaveToDevice
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'border-[var(--sh-border)] bg-[var(--sh-bg)] text-[var(--sh-muted)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Auto</span>
          </button>
          <select
            aria-label="Arrange video feed"
            value={engagement.sortMode}
            onChange={(e) => onChangeSortMode(e.target.value as FeedSortMode)}
            className="px-2.5 py-2 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-bg)] text-xs text-[var(--sh-text)]"
          >
            {SORT_LABELS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Desktop Left Sidebar: Local Folder Loader & Arrangement Controls */}
      <aside className="hidden lg:flex w-72 xl:w-80 shrink-0 border-r border-[var(--sh-border)] bg-[var(--sh-surface)] flex-col p-5 gap-5 overflow-y-auto">
        <div>
          <h1 className="font-display text-3xl font-normal tracking-tight text-[var(--sh-text)] [text-wrap:balance]">
            Video Feed
          </h1>
          <div className="mt-1 flex items-center gap-2 text-xs text-[var(--sh-muted)]">
            <span className="font-mono tabular-nums">
              {entries.length} {entries.length === 1 ? 'clip' : 'clips'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{engagement.likedKeys.length} liked</span>
            {selectedFolderName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate text-[var(--sh-text)] font-medium">
                  {selectedFolderName}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Local Folder & Video Picker */}
        <div className="space-y-2">
          <button
            type="button"
            data-tactile="pop"
            onClick={() => folderInputRef.current?.click()}
            className="sh-press sh-edge-glow w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] text-xs font-semibold whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Choose Local Folder</span>
          </button>
          <button
            type="button"
            data-tactile="tap"
            onClick={() => filesInputRef.current?.click()}
            className="sh-press w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-bg)] text-xs font-medium text-[var(--sh-text)] hover:bg-[var(--sh-surface-muted)] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Video Files</span>
          </button>
          <p className="text-[11px] text-[var(--sh-muted)] leading-relaxed">
            Pick a folder or drop video files anywhere here to arrange them into your vertical feed.
          </p>
        </div>

        {/* Save to Device Gallery & Auto-Download */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--sh-border)]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sh-text)]">
              <Smartphone className="w-3.5 h-3.5 text-[var(--sh-muted)]" />
              <span>Device Gallery</span>
            </span>
            <button
              type="button"
              data-tactile="tap"
              data-testid="feed-url-saver-toggle"
              onClick={() => {
                setUrlSaverOpen((v) => !v);
                setUrlFeedback(null);
              }}
              className="text-[11px] font-medium text-[var(--sh-accent)] hover:underline inline-flex items-center gap-1"
            >
              <Link2 className="w-3 h-3" />
              <span>{urlSaverOpen ? 'Hide URL' : 'Save URL'}</span>
            </button>
          </div>

          <button
            type="button"
            data-tactile="pop"
            data-testid="feed-auto-save-toggle"
            aria-pressed={autoSaveToDevice}
            onClick={onToggleAutoSave}
            className={`sh-press w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors ${
              autoSaveToDevice
                ? 'bg-emerald-500/12 border-emerald-500/40 text-[var(--sh-text)]'
                : 'bg-[var(--sh-bg)] border-[var(--sh-border)] text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
            }`}
          >
            <span className="font-medium truncate">Auto-Save to Gallery</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                autoSaveToDevice
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[var(--sh-surface-muted)] text-[var(--sh-muted)]'
              }`}
            >
              {autoSaveToDevice ? 'On' : 'Off'}
            </span>
          </button>

          {urlSaverOpen && (
            <form onSubmit={handleSubmitVideoUrl} className="space-y-2 p-2.5 rounded-xl bg-[var(--sh-bg)] border border-[var(--sh-border)]">
              <input
                type="url"
                value={videoUrlInput}
                onChange={(e) => setVideoUrlInput(e.target.value)}
                placeholder="https://example.com/clip.mp4"
                aria-label="Direct video URL"
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--sh-border)] bg-[var(--sh-surface)] text-xs text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35"
              />
              <label className="flex items-center gap-2 text-[11px] text-[var(--sh-muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={alsoAddToFeed}
                  onChange={(e) => setAlsoAddToFeed(e.target.checked)}
                  className="rounded accent-[var(--sh-accent)]"
                />
                <span>Also add to Video Feed</span>
              </label>
              <button
                type="submit"
                data-tactile="success"
                data-testid="feed-url-save-submit"
                disabled={urlBusy || !videoUrlInput.trim()}
                className="sh-press w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] text-xs font-semibold disabled:opacity-50"
              >
                {urlBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{urlBusy ? 'Saving...' : 'Save to Gallery'}</span>
              </button>
              {urlFeedback && (
                <p
                  role="status"
                  className={`text-[11px] leading-snug ${
                    urlFeedback.ok
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {urlFeedback.message}
                </p>
              )}
            </form>
          )}

          <p className="text-[11px] text-[var(--sh-muted)] leading-relaxed">
            Saves local clips or direct .mp4/.webm links to your device Downloads or mobile Gallery share sheet.
          </p>
        </div>

        {/* Arrange / Sort Mode */}
        <div className="space-y-2 pt-3 border-t border-[var(--sh-border)]">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--sh-text)]">
            <span className="inline-flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-[var(--sh-muted)]" />
              <span>Arrange Clips</span>
            </span>
            {engagement.sortMode === 'shuffle' && (
              <button
                type="button"
                data-tactile="pop"
                onClick={onReshuffle}
                className="text-[11px] text-[var(--sh-accent)] hover:underline inline-flex items-center gap-1"
              >
                <Shuffle className="w-3 h-3" />
                <span>Reshuffle</span>
              </button>
            )}
          </div>
          <select
            aria-label="Arrange video feed"
            value={engagement.sortMode}
            onChange={(e) => onChangeSortMode(e.target.value as FeedSortMode)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-bg)] text-xs text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35"
          >
            {SORT_LABELS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <div
            role="tablist"
            aria-label="Filter video feed"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--sh-bg)] border border-[var(--sh-border)]"
          >
            {FILTER_TABS.map((tab) => {
              const active = engagement.filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-tactile="pop"
                  onClick={() => onChangeFilterMode(tab.id)}
                  className={`sh-press px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--sh-surface)] text-[var(--sh-text)] shadow-xs font-semibold'
                      : 'text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Discovered Folders Breakdown */}
        <div className="space-y-1.5 pt-3 border-t border-[var(--sh-border)] flex-1 min-h-0 overflow-y-auto">
          <div className="text-xs font-medium text-[var(--sh-muted)] mb-1">
            Arranged Folders
          </div>
          <button
            type="button"
            data-tactile="tap"
            onClick={() => onChangeFolderFilter(null)}
            className={`sh-press w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors ${
              folderFilter === null
                ? 'bg-[var(--sh-accent-soft)] text-[var(--sh-text)] font-semibold'
                : 'text-[var(--sh-muted)] hover:bg-[var(--sh-bg)] hover:text-[var(--sh-text)]'
            }`}
          >
            <span className="truncate">All Folders</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">
              {entries.length}
            </span>
          </button>

          {folderBreakdown.map((f) => (
            <button
              key={f.folder}
              type="button"
              data-tactile="tap"
              onClick={() =>
                onChangeFolderFilter(folderFilter === f.folder ? null : f.folder)
              }
              className={`sh-press w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors ${
                folderFilter === f.folder
                  ? 'bg-[var(--sh-accent-soft)] text-[var(--sh-text)] font-semibold'
                  : 'text-[var(--sh-muted)] hover:bg-[var(--sh-bg)] hover:text-[var(--sh-text)]'
              }`}
            >
              <span className="truncate">{f.folder}</span>
              <span className="font-mono tabular-nums text-[11px] opacity-75 shrink-0">
                {f.count}
              </span>
            </button>
          ))}
        </div>

        {/* Restore Deleted Undo Footer */}
        {engagement.deletedKeys.length > 0 && (
          <div className="pt-3 border-t border-[var(--sh-border)] flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--sh-muted)] font-mono tabular-nums">
              {engagement.deletedKeys.length} removed
            </span>
            <button
              type="button"
              data-tactile="pop"
              onClick={onRestoreLastDeleted}
              className="sh-press inline-flex items-center gap-1 text-[var(--sh-accent)] font-semibold hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restore last</span>
            </button>
          </div>
        )}
      </aside>

      {/* Center TikTok Snap Reel Stage */}
      <div className="flex-1 relative min-h-0 flex items-center justify-center">
        {entries.length === 0 ? (
          <div className="max-w-md mx-auto p-8 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--sh-surface)] border border-[var(--sh-border)] flex items-center justify-center text-[var(--sh-accent)]">
              <Film className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-normal text-[var(--sh-text)]">
                {allEntriesCount === 0
                  ? 'Load your local video folder'
                  : 'No videos match this filter'}
              </h2>
              <p className="text-sm text-[var(--sh-muted)] leading-relaxed">
                {allEntriesCount === 0
                  ? 'Select any folder from your device to arrange all your clips into a vertical feed with likes and feeling reflections.'
                  : 'Try switching back to All clips or restoring removed videos.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                data-tactile="pop"
                onClick={() => folderInputRef.current?.click()}
                className="sh-press sh-edge-glow inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] text-xs font-semibold"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Choose Local Folder</span>
              </button>
              {engagement.filterMode !== 'all' && (
                <button
                  type="button"
                  onClick={() => onChangeFilterMode('all')}
                  className="sh-press px-4 py-2.5 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-xs font-medium text-[var(--sh-text)]"
                >
                  Show All Clips
                </button>
              )}
              {engagement.deletedKeys.length > 0 && (
                <button
                  type="button"
                  onClick={onRestoreLastDeleted}
                  className="sh-press px-4 py-2.5 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-xs font-medium text-[var(--sh-text)]"
                >
                  Restore Removed
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div
              ref={scrollerRef}
              data-testid="video-feed-scroller"
              className="h-full w-full overflow-y-auto snap-y snap-mandatory scroll-smooth"
            >
              {activeSlideEntries.map((entry, idx) => {
                const isLiked = engagement.likedKeys.includes(entry.key);
                const commentCount = getCommentsForEntry(entry, engagement).length;
                return (
                  <VideoReelSlide
                    key={entry.key}
                    entry={entry}
                    index={idx}
                    total={activeSlideEntries.length}
                    isActive={idx === activeIndex}
                    isMuted={isMuted}
                    isLiked={isLiked}
                    commentCount={commentCount}
                    downloading={downloadingKey === entry.key}
                    onActivate={() => setActiveIndex(idx)}
                    onToggleMute={() => setIsMuted((m) => !m)}
                    onToggleLike={() => onToggleLike(entry.key)}
                    onOpenComments={() => {
                      setActiveIndex(idx);
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setMobileCommentsOpen(true);
                      } else {
                        setDesktopCommentsOpen(true);
                      }
                    }}
                    onDelete={() => {
                      onDeleteVideo(entry);
                    }}
                    onSaveToBoard={() => onSaveVideoToBoard(entry)}
                    onDownload={() => void handleDownloadSlide(entry)}
                  />
                );
              })}
            </div>

            {/* Desktop Prev / Next Reel Steppers & Feelings Toggle */}
            <div className="hidden sm:flex flex-col items-center gap-2 absolute right-4 top-1/2 -translate-y-1/2 z-30">
              <button
                type="button"
                data-tactile="tap"
                disabled={activeIndex <= 0}
                onClick={() => scrollToSlide(activeIndex - 1)}
                aria-label="Previous video"
                className="sh-press min-h-[44px] min-w-[44px] rounded-full stitch-glass flex items-center justify-center text-[var(--sh-text)] disabled:opacity-30"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
              <button
                type="button"
                data-tactile="tap"
                disabled={activeIndex >= entries.length - 1}
                onClick={() => scrollToSlide(activeIndex + 1)}
                aria-label="Next video"
                className="sh-press min-h-[44px] min-w-[44px] rounded-full stitch-glass flex items-center justify-center text-[var(--sh-text)] disabled:opacity-30"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
              {!desktopCommentsOpen && (
                <button
                  type="button"
                  data-tactile="pop"
                  onClick={() => setDesktopCommentsOpen(true)}
                  aria-label="Show feelings journal"
                  className="hidden lg:flex sh-press min-h-[44px] min-w-[44px] rounded-full stitch-glass items-center justify-center text-[var(--sh-accent)] mt-2"
                >
                  <MessageSquareHeart className="w-5 h-5" />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Right Feelings Comment Panel (Desktop collapsible + Mobile Bottom Sheet) */}
      {(desktopCommentsOpen || mobileCommentsOpen) && (
        <VideoFeedCommentsPanel
          key={activeEntry?.key || 'none'}
          entry={activeEntry}
          comments={activeComments}
          isLiked={activeIsLiked}
          openOnMobile={mobileCommentsOpen}
          onClose={() => {
            setMobileCommentsOpen(false);
            setDesktopCommentsOpen(false);
          }}
          onAddComment={(input) => {
            if (!activeEntry) return;
            onAddComment(activeEntry.key, input);
          }}
          onDeleteComment={(commentId) => {
            if (!activeEntry) return;
            onDeleteComment(activeEntry.key, commentId);
          }}
        />
      )}
    </div>
  );
}
