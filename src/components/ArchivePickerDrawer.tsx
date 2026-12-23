import { useMemo, useState } from 'react';
import {
  Check,
  Film,
  Image as ImageIcon,
  Library,
  Plus,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import type { MediaType, MoodCategory, MoodItem } from '../types/mood';

interface ArchivePickerDrawerProps {
  open: boolean;
  onClose: () => void;
  boardTitle: string;
  items: MoodItem[];
  categories: MoodCategory[];
  placedIds: Set<string>;
  onPlaceItems: (itemIds: string[]) => void;
}

export function ArchivePickerDrawer({
  open,
  onClose,
  boardTitle,
  items,
  categories,
  placedIds,
  onPlaceItems,
}: ArchivePickerDrawerProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<MediaType | 'all'>('all');

  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.mediaType !== typeFilter) return false;
      if (!q) return true;
      const cat = categories.find((c) => c.id === item.categoryId);
      const hay = `${item.title} ${item.feeling} ${item.whySaved} ${cat?.name || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [categories, items, query, typeFilter]);

  const unplacedVisible = useMemo(
    () => available.filter((item) => !placedIds.has(item.id)),
    [available, placedIds]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex justify-end"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Add items from Archive"
        data-testid="archive-picker-drawer"
        onClick={(e) => e.stopPropagation()}
        className="sh-animate-drawer w-full max-w-md h-full bg-[var(--sh-surface)] border-l border-[var(--sh-border)] shadow-2xl flex flex-col"
      >
        <div className="px-5 py-4 border-b border-[var(--sh-border)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[var(--sh-text)]">
              <Library className="w-4 h-4 text-[var(--sh-accent)] shrink-0" />
              <h2 className="font-semibold text-sm truncate">Add from Archive</h2>
            </div>
            <p className="text-[11px] text-[var(--sh-muted)] truncate mt-0.5">
              Pull saved inspiration onto “{boardTitle}”
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Archive picker"
            className="sh-press p-2 rounded-full text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 space-y-2.5 border-b border-[var(--sh-border)]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--sh-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search archive by title, mood, or feeling..."
              aria-label="Search archive items"
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] text-xs text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(['all', 'image', 'video', 'audio'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`sh-press px-2.5 py-1 rounded-full text-[11px] font-medium capitalize ${
                    typeFilter === t
                      ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)]'
                      : 'text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {unplacedVisible.length > 1 && (
              <button
                type="button"
                onClick={() => onPlaceItems(unplacedVisible.map((i) => i.id))}
                className="text-[11px] font-semibold text-[var(--sh-accent)] hover:underline whitespace-nowrap"
              >
                Add all ({unplacedVisible.length})
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {available.length === 0 ? (
            <p className="py-12 text-center text-xs text-[var(--sh-muted)]">
              No items match your search.
            </p>
          ) : (
            available.map((item) => {
              const isPlaced = placedIds.has(item.id);
              const cat = categories.find((c) => c.id === item.categoryId);
              const thumb = item.mediaType === 'image' ? item.mediaUrl : item.posterUrl;
              const Icon =
                item.mediaType === 'video' ? Film : item.mediaType === 'audio' ? Volume2 : ImageIcon;

              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 p-2.5 rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-bg)]/60 hover:border-[var(--sh-accent)]/40 transition-colors"
                >
                  <div className="w-16 h-12 rounded-xl overflow-hidden bg-black/[0.05] dark:bg-white/[0.06] shrink-0 flex items-center justify-center">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Icon className="w-4 h-4 text-[var(--sh-muted)]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-[var(--sh-text)] truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[var(--sh-muted)] truncate">
                      {[cat?.name, item.mediaType].filter(Boolean).join(' · ')}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isPlaced}
                    onClick={() => onPlaceItems([item.id])}
                    className={`sh-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-medium shrink-0 ${
                      isPlaced
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 cursor-default'
                        : 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] hover:opacity-90'
                    }`}
                  >
                    {isPlaced ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>On board</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
