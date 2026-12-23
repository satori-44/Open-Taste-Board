import { useState, type FormEvent } from 'react';
import { Heart, MessageSquareHeart, Send, Trash2, X } from 'lucide-react';
import { FEELING_PRESETS } from '../types/mood';
import {
  getResonanceLabel,
  type FeedFeelingComment,
  type FeedVideoEntry,
} from '../utils/videoFeedLogic';

interface VideoFeedCommentsPanelProps {
  entry: FeedVideoEntry | null;
  comments: FeedFeelingComment[];
  isLiked: boolean;
  openOnMobile: boolean;
  onClose: () => void;
  onAddComment: (input: {
    feelingTag: string;
    intensity: 1 | 2 | 3 | 4 | 5;
    text: string;
  }) => void;
  onDeleteComment: (commentId: string) => void;
}

function formatCommentTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Just now';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Just now';
  }
}

export function VideoFeedCommentsPanel({
  entry,
  comments,
  isLiked,
  openOnMobile,
  onClose,
  onAddComment,
  onDeleteComment,
}: VideoFeedCommentsPanelProps) {
  const [feelingTag, setFeelingTag] = useState<string>(
    entry?.initialFeeling?.trim() || FEELING_PRESETS[0]
  );
  const [intensity, setIntensity] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [draftText, setDraftText] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean || !entry) return;
    onAddComment({
      feelingTag: feelingTag.trim() || 'Present Reflection',
      intensity,
      text: clean,
    });
    setDraftText('');
  };

  const panelBody = (
    <div
      data-testid="video-feed-comments-panel"
      className="flex flex-col h-full bg-[var(--sh-surface)] text-[var(--sh-text)]"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-[var(--sh-border)] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[var(--sh-muted)]">
            <MessageSquareHeart className="w-3.5 h-3.5 text-[var(--sh-accent)] shrink-0" />
            <span>Feelings Journal</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {comments.length} {comments.length === 1 ? 'note' : 'notes'}
            </span>
            {isLiked && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-rose-500 font-medium">
                  <Heart className="w-3 h-3 fill-current" />
                  <span>Liked</span>
                </span>
              </>
            )}
          </div>
          <h2 className="font-display text-lg font-normal text-[var(--sh-text)] truncate mt-0.5">
            {entry ? entry.title : 'Select a video'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close feelings comments"
          className="sh-press min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Composer: Explain how this video makes you feel */}
      {entry && (
        <form
          onSubmit={handleSubmit}
          className="p-4 border-b border-[var(--sh-border)] space-y-3 bg-[var(--sh-bg)]/45"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="feed-feeling-label"
                className="text-xs font-medium text-[var(--sh-text)]"
              >
                How does this clip make you feel?
              </label>
              <span className="text-[11px] text-[var(--sh-muted)]">
                {getResonanceLabel(intensity)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {FEELING_PRESETS.slice(0, 6).map((preset) => {
                const active = feelingTag.toLowerCase() === preset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    data-tactile="pop"
                    onClick={() => setFeelingTag(preset)}
                    className={`sh-press px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] border-transparent'
                        : 'bg-[var(--sh-surface)] text-[var(--sh-muted)] border-[var(--sh-border)] hover:text-[var(--sh-text)]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                id="feed-feeling-label"
                type="text"
                value={feelingTag}
                onChange={(e) => setFeelingTag(e.target.value)}
                placeholder="Name the feeling..."
                aria-label="Feeling label"
                maxLength={80}
                className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-xs text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35"
              />
              <div
                role="group"
                aria-label="Emotional resonance strength"
                className="flex items-center gap-1 px-2 py-1 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)]"
              >
                {([1, 2, 3, 4, 5] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    data-tactile="snap"
                    onClick={() => setIntensity(lvl)}
                    aria-label={`Resonance level ${lvl}: ${getResonanceLabel(lvl)}`}
                    aria-pressed={intensity >= lvl}
                    className="w-4 h-5 flex items-center justify-center"
                  >
                    <span
                      className={`w-2 rounded-full transition-all ${
                        intensity >= lvl
                          ? 'bg-[var(--sh-accent)]'
                          : 'bg-[var(--sh-border)]'
                      }`}
                      style={{ height: `${6 + lvl * 2}px` }}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <textarea
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  const clean = draftText.trim();
                  if (!clean) return;
                  onAddComment({
                    feelingTag: feelingTag.trim() || 'Present Reflection',
                    intensity,
                    text: clean,
                  });
                  setDraftText('');
                }
              }}
              rows={3}
              placeholder="Explain why—what shifts in your chest, what memory it pulls up, or what the pacing feels like..."
              aria-label="Explain how this video makes you feel"
              className="w-full px-3 py-2 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-xs sm:text-sm text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--sh-muted)]">
                Private to your journal · Ctrl+Enter to save
              </span>
              <button
                type="submit"
                data-tactile="success"
                disabled={!draftText.trim()}
                className="sh-press sh-edge-glow inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Save Feeling</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Existing comments stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {entry?.initialWhySaved && entry.initialWhySaved.trim() && (
          <div className="p-3.5 rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-bg)]/60 space-y-1">
            <div className="flex items-center gap-2 text-[11px] text-[var(--sh-muted)]">
              <span className="font-semibold text-[var(--sh-text)]">
                {entry.initialFeeling || 'Saved Reflection'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Archive note</span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--sh-text)] leading-relaxed">
              {entry.initialWhySaved}
            </p>
          </div>
        )}

        {comments.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1.5">
            <p className="text-sm font-medium text-[var(--sh-text)]">
              No feeling notes on this clip yet
            </p>
            <p className="text-xs text-[var(--sh-muted)] max-w-[26ch] mx-auto leading-relaxed">
              Write a few honest lines above about what this video stirs in you.
            </p>
          </div>
        ) : (
          comments.map((c) => (
            <article
              key={c.id}
              data-testid={`feeling-comment-${c.id}`}
              className="p-3.5 rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-surface)] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--sh-muted)] min-w-0">
                  <span className="font-semibold text-[var(--sh-accent)] truncate">
                    {c.feelingTag}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{getResonanceLabel(c.intensity)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatCommentTime(c.createdAt)}</span>
                </div>
                <button
                  type="button"
                  data-tactile="delete"
                  onClick={() => onDeleteComment(c.id)}
                  aria-label="Delete feeling note"
                  className="sh-press p-1.5 rounded-lg text-[var(--sh-muted)] hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-[var(--sh-text)] leading-relaxed whitespace-pre-wrap">
                {c.text}
              </p>
            </article>
          ))
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop docked panel */}
      <aside className="hidden lg:flex w-[360px] xl:w-[400px] shrink-0 border-l border-[var(--sh-border)] h-full flex-col">
        {panelBody}
      </aside>

      {/* Mobile slide-up bottom sheet */}
      {openOnMobile && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end"
          onClick={onClose}
        >
          <div
            role="dialog"
            aria-label="How this video makes you feel"
            onClick={(e) => e.stopPropagation()}
            className="sh-animate-sheet w-full h-[80vh] rounded-t-3xl overflow-hidden border-t border-[var(--sh-border)] bg-[var(--sh-surface)] flex flex-col"
          >
            <div className="w-10 h-1.5 rounded-full bg-[var(--sh-border)] mx-auto my-2.5 shrink-0" />
            <div className="flex-1 min-h-0">{panelBody}</div>
          </div>
        </div>
      )}
    </>
  );
}
