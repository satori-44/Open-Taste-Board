import { useState } from 'react';
import { Check, Copy, ExternalLink, Maximize2, Quote, Sparkles } from 'lucide-react';
import type { MoodCategory, MoodItem } from '../types/mood';
import { getSourceDisplayInfo, needsReflectionNote } from '../utils/moodLogic';

interface HoverMetadataPopoverProps {
  item: MoodItem;
  category?: MoodCategory;
  placement?: 'below' | 'overlay';
  onEditReflection: (item: MoodItem) => void;
  onInspect: (item: MoodItem) => void;
}

export function HoverMetadataPopover({
  item,
  category,
  placement = 'below',
  onEditReflection,
  onInspect,
}: HoverMetadataPopoverProps) {
  const [copied, setCopied] = useState(false);

  const source = getSourceDisplayInfo(item);
  const unreflected = needsReflectionNote(item);

  const handleCopySource = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const textToCopy = source.href || `${item.title} — ${source.label}`;
    navigator.clipboard
      ?.writeText(textToCopy)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1400);
      })
      .catch(() => {});
  };

  const formattedMeta = [item.mediaType.toUpperCase(), item.duration?.trim()]
    .filter(Boolean)
    .join(' · ');

  const isOverlay = placement === 'overlay';

  return (
    <div
      role="tooltip"
      aria-label={`Details for ${item.title}`}
      data-testid={`hover-popover-${item.id}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className={
        isOverlay
          ? 'stitch-glass absolute left-2.5 right-2.5 bottom-2.5 z-30 rounded-xl p-3 text-left transition-all duration-150 shadow-lg'
          : "stitch-glass absolute left-0 top-[calc(100%+26px)] z-[150] w-[288px] max-w-[340px] rounded-2xl p-3.5 text-left transition-all duration-150 shadow-xl before:content-[''] before:absolute before:-top-8 before:left-0 before:right-0 before:h-8"
      }
    >
      {/* Top row: category dot + name + media type/duration */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {category && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: category.accentHex }}
              aria-hidden="true"
            />
          )}
          <span
            style={category ? { color: category.accentHex } : undefined}
            className="text-[11px] font-semibold truncate dark:brightness-150 dark:saturate-125"
          >
            {category?.name || 'Uncategorized'}
          </span>
        </div>
        <span className="text-[10px] font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA] shrink-0">
          {formattedMeta}
        </span>
      </div>

      {/* Feeling anchor */}
      {!unreflected && item.feeling && (
        <p className="text-[11px] font-medium text-[#141413] dark:text-[#F4F4F5] mb-1 truncate">
          {item.feeling}
        </p>
      )}

      {/* Reflection note */}
      {unreflected ? (
        <div className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-[#5E5CE6]/10 dark:bg-[#7B78FF]/14 mb-2">
          <span className="text-[11px] text-[#4338CA] dark:text-[#C7C6FF] flex items-center gap-1">
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>No reflection note yet</span>
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditReflection(item);
            }}
            className="text-[11px] font-semibold text-[#4338CA] dark:text-[#D5D4FF] hover:underline shrink-0"
          >
            Add
          </button>
        </div>
      ) : (
        <div className="flex items-start gap-1.5 mb-2.5">
          <Quote
            aria-hidden="true"
            className="w-3 h-3 text-[#5E5CE6] dark:text-[#8E8BFF] opacity-80 shrink-0 mt-0.5"
          />
          <p className="text-xs text-[#3F3F46] dark:text-[#D4D4D8] leading-relaxed line-clamp-3">
            {item.whySaved}
          </p>
        </div>
      )}

      {/* Source link & quick actions */}
      <div className="pt-2 border-t border-black/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {source.href ? (
            <a
              href={source.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4338CA] dark:text-[#A5A3FF] hover:underline min-w-0"
              title={`Open ${source.href}`}
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {source.hostname || source.label}
              </span>
            </a>
          ) : (
            <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] truncate">
              {source.label}
            </span>
          )}

          {source.href && (
            <button
              type="button"
              onClick={handleCopySource}
              title={copied ? 'Link copied' : 'Copy source link'}
              aria-label="Copy source link"
              className="p-1 rounded-md text-[#71717A] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!unreflected && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEditReflection(item);
              }}
              className="px-2 py-1 rounded-md text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              Edit
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect(item);
            }}
            aria-label={`Inspect ${item.title}`}
            title="Inspect fullscreen"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90 transition-opacity"
          >
            <Maximize2 className="w-2.5 h-2.5" />
            <span>Open</span>
          </button>
        </div>
      </div>
    </div>
  );
}
