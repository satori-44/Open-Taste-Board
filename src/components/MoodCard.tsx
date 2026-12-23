import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Maximize2, Pause, Play, Volume2 } from 'lucide-react';
import type { MoodCategory, MoodItem } from '../types/mood';
import { getAspectRatioClass } from '../utils/moodLogic';
import { HoverVideoMedia } from './HoverVideoMedia';
import { HoverMetadataPopover } from './HoverMetadataPopover';

interface MoodCardProps {
  item: MoodItem;
  category?: MoodCategory;
  isPlayingAudio: boolean;
  onToggleAudio: (item: MoodItem) => void;
  onOpenLightbox: (item: MoodItem) => void;
  compact?: boolean;
}

export function MoodCard({
  item,
  category,
  isPlayingAudio,
  onToggleAudio,
  onOpenLightbox,
  compact = false,
}: MoodCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showPopover, setShowPopover] = useState(false);
  const enterTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (enterTimerRef.current) window.clearTimeout(enterTimerRef.current);
      if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const handleMouseEnter = () => {
    if (leaveTimerRef.current) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setIsHovered(true);
    enterTimerRef.current = window.setTimeout(() => {
      setShowPopover(true);
    }, 160);
  };

  const handleMouseLeave = () => {
    if (enterTimerRef.current) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    setIsHovered(false);
    leaveTimerRef.current = window.setTimeout(() => {
      setShowPopover(false);
    }, 140);
  };

  const previewUrl =
    item.mediaType === 'image' ? item.mediaUrl : item.posterUrl || '';

  const showImage = Boolean(previewUrl) && !imgFailed;
  const ratioClass = item.mediaType === 'audio' ? 'aspect-[4/3]' : getAspectRatioClass(item.aspectRatio);

  return (
    <article
      className="group flex flex-col break-inside-avoid"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div
        className={`relative w-full ${ratioClass} rounded-xl overflow-hidden bg-[#E9E7E1] dark:bg-[#1A1A1E] border border-[#E5E3DD] dark:border-[#27272A] transition-shadow group-hover:shadow-md`}
      >
        {item.mediaType === 'video' ? (
          <HoverVideoMedia item={item} isHovered={isHovered} compact={compact} />
        ) : showImage ? (
          <img
            src={previewUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center bg-gradient-to-br from-[#EAE8E2] to-[#DDDAD2] dark:from-[#1B1B20] dark:to-[#111114]">
            {item.mediaType === 'audio' ? (
              <Volume2 aria-hidden="true" className="w-7 h-7 text-[#57534E] dark:text-[#A1A1AA] mb-2" />
            ) : (
              <ImageIcon aria-hidden="true" className="w-7 h-7 text-[#57534E] dark:text-[#A1A1AA] mb-2" />
            )}
            <span className="text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] max-w-[180px] truncate">
              {item.sourceLabel || item.mediaType}
            </span>
          </div>
        )}

        {/* Scrim for interactive media affordances */}
        {item.mediaType !== 'video' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none"
          />
        )}

        {/* Primary card open button covering frame */}
        <button
          type="button"
          onClick={() => onOpenLightbox(item)}
          aria-label={`Inspect and zoom ${item.title}`}
          className="absolute inset-0 w-full h-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5E5CE6]"
        />

        {/* Subtle zoom icon on hover */}
        <div
          aria-hidden="true"
          className="absolute top-3 right-3 p-2 rounded-lg bg-black/55 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </div>

        {/* Media affordance control for audio */}
        {item.mediaType === 'audio' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleAudio(item);
            }}
            aria-label={isPlayingAudio ? `Pause ${item.title}` : `Play ${item.title}`}
            className={`absolute ${
              showPopover ? 'top-3 left-3' : 'bottom-3 left-3'
            } inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/75 text-white text-xs font-medium hover:bg-black/90 transition-all z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5E5CE6]`}
          >
            {isPlayingAudio ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlayingAudio ? 'Pause' : 'Listen'}</span>
          </button>
        )}

        {/* Hover metadata popover with reflection notes & source link */}
        {showPopover && !compact && (
          <HoverMetadataPopover
            item={item}
            category={category}
            placement="overlay"
            onEditReflection={onOpenLightbox}
            onInspect={onOpenLightbox}
          />
        )}
      </div>

      {/* Unboxed editorial metadata below frame */}
      <div className={compact ? 'pt-2.5' : 'pt-3'}>
        <button
          type="button"
          onClick={() => onOpenLightbox(item)}
          className="text-left w-full text-sm font-semibold text-[#141413] dark:text-[#F4F4F5] hover:text-[#5E5CE6] dark:hover:text-[#A5A3FF] transition-colors truncate"
        >
          {item.title}
        </button>

        <div className="mt-1 flex items-center gap-1.5 text-xs text-[#78716C] dark:text-[#A1A1AA] truncate">
          {category && (
            <>
              <span
                style={{ color: category.accentHex }}
                className="font-medium shrink-0 dark:brightness-150 dark:saturate-125"
              >
                {category.name}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="truncate">{item.feeling}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums uppercase shrink-0">{item.mediaType}</span>
        </div>

        {!compact && (
          <p className="mt-1.5 text-xs text-[#57534E] dark:text-[#A1A1AA] line-clamp-2 leading-relaxed">
            {item.whySaved}
          </p>
        )}
      </div>
    </article>
  );
}
