import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import type { MoodCategory, MoodItem } from '../types/mood';
import { getSourceDisplayInfo, needsReflectionNote } from '../utils/moodLogic';

interface PresentationModalProps {
  open: boolean;
  boardTitle: string;
  items: MoodItem[];
  categories: MoodCategory[];
  isPlayingAudioId: string | null;
  onToggleAudio: (item: MoodItem) => void;
  onClose: () => void;
}

const SLIDE_DURATION_MS = 5000;

export function PresentationModal({
  open,
  boardTitle,
  items,
  categories,
  isPlayingAudioId,
  onToggleAudio,
  onClose,
}: PresentationModalProps) {
  const [index, setIndex] = useState(0);
  const [autoplay, setAutoplay] = useState(false);

  useEffect(() => {
    if (open) {
      setIndex(0);
      setAutoplay(false);
    }
  }, [open, items.length]);

  useEffect(() => {
    if (!open || items.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIndex((i) => (i + 1) % items.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIndex((i) => (i - 1 + items.length) % items.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoplay((a) => !a);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items.length, onClose, open]);

  useEffect(() => {
    if (!open || !autoplay || items.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((i) => (i + 1) % items.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [autoplay, items.length, open]);

  if (!open) return null;

  const current = items[index] || items[0];
  if (!current) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Presentation mode"
        className="fixed inset-0 z-[80] bg-[#09090D] text-white flex flex-col items-center justify-center p-6 text-center"
      >
        <p className="font-display text-2xl mb-2">Nothing to present yet</p>
        <p className="text-sm text-white/60 mb-6">
          Add a few items to “{boardTitle}” to start a slideshow.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2.5 rounded-full bg-white text-[#141413] text-xs font-semibold hover:opacity-90"
        >
          Back to canvas
        </button>
      </div>
    );
  }

  const category = categories.find((c) => c.id === current.categoryId);
  const source = getSourceDisplayInfo(current);
  const unreflected = needsReflectionNote(current);
  const isAudioPlaying = isPlayingAudioId === current.id;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Presenting ${boardTitle}`}
      data-testid="presentation-modal"
      className="sh-animate-fade-up fixed inset-0 z-[80] bg-[#09090D] text-white flex flex-col"
    >
      {/* Subtle auto-advance progress bar */}
      {autoplay && items.length > 1 && (
        <div className="h-[2px] w-full bg-white/10 overflow-hidden">
          <div
            key={`${current.id}-${index}`}
            style={{ animation: `stillhouse-slide-progress ${SLIDE_DURATION_MS}ms linear forwards` }}
            className="h-full bg-[var(--sh-accent)]"
          />
        </div>
      )}

      {/* Minimal cinematic header */}
      <header className="px-6 sm:px-10 h-16 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium text-white/90 truncate">{boardTitle}</span>
          <span className="text-xs font-mono tabular-nums text-white/50 shrink-0">
            {index + 1} / {items.length}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => setAutoplay((a) => !a)}
              className="sh-press inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-white/10 hover:bg-white/16 text-xs font-medium transition-colors"
            >
              {autoplay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoplay ? 'Pause' : 'Slideshow'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit presentation"
            className="sh-press w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main focal frame */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-12 sm:px-20 py-4">
        {items.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)}
            aria-label="Previous slide"
            className="sh-press absolute left-3 sm:left-6 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors z-10"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div className="relative max-w-5xl w-full h-full flex items-center justify-center">
          {current.mediaType === 'video' ? (
            <video
              key={current.id}
              src={current.mediaUrl}
              poster={current.posterUrl || undefined}
              autoPlay
              loop
              muted
              playsInline
              controls
              className="max-h-full max-w-full rounded-2xl shadow-2xl border border-white/10 bg-black"
            />
          ) : current.mediaType === 'audio' ? (
            <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-gradient-to-br from-[#1C1B29] to-[#111118] p-10 flex flex-col items-center text-center shadow-2xl">
              <div className="w-16 h-16 rounded-2xl bg-[var(--sh-accent-soft)] flex items-center justify-center mb-5">
                <Volume2 className="w-7 h-7 text-[var(--sh-accent)]" />
              </div>
              <p className="font-display text-2xl mb-4">{current.title}</p>
              <button
                type="button"
                onClick={() => onToggleAudio(current)}
                className="sh-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#141413] text-xs font-semibold hover:opacity-90"
              >
                {isAudioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isAudioPlaying ? 'Pause audio' : 'Play audio'}</span>
              </button>
            </div>
          ) : (
            <img
              key={current.id}
              src={current.mediaUrl}
              alt={current.title}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain rounded-2xl shadow-2xl"
            />
          )}
        </div>

        {items.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % items.length)}
            aria-label="Next slide"
            className="sh-press absolute right-3 sm:right-6 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors z-10"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Quiet editorial caption footer */}
      <footer className="px-6 sm:px-10 py-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-white/[0.08] bg-gradient-to-t from-black/50 to-transparent shrink-0">
        <div className="max-w-2xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {category && (
              <span
                className="inline-flex items-center gap-1.5 font-medium"
                style={{ color: category.accentHex }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: category.accentHex }}
                />
                {category.name}
              </span>
            )}
            {!unreflected && current.feeling && (
              <>
                <span className="text-white/30">·</span>
                <span className="text-white/75">{current.feeling}</span>
              </>
            )}
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-white">
            {current.title}
          </h2>
          {!unreflected && current.whySaved && (
            <p className="text-sm text-white/70 leading-relaxed">{current.whySaved}</p>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-white/55 shrink-0">
          {source.href ? (
            <a
              href={source.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/16 text-white/85 transition-colors"
            >
              <span>{source.label}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : source.label ? (
            <span>{source.label}</span>
          ) : null}
          <span className="hidden md:inline font-mono text-[10px] text-white/40">
            ← → · Space · Esc
          </span>
        </div>
      </footer>
    </div>
  );
}
