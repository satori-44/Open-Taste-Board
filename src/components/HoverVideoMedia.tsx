import { useEffect, useRef, useState } from 'react';
import { Film, Play, Volume2, VolumeX } from 'lucide-react';
import type { MoodItem } from '../types/mood';
import { extractYouTubeId } from '../utils/moodLogic';
import { isDirectVideoUrl } from '../utils/canvasLogic';

interface HoverVideoMediaProps {
  item: MoodItem;
  isHovered: boolean;
  className?: string;
  compact?: boolean;
}

/**
 * Renders video poster at rest and immediately plays video when hovered.
 * Supports direct HTML5 video files (.mp4/.webm/.mov/blob/data) and YouTube hover embeds.
 */
export function HoverVideoMedia({
  item,
  isHovered,
  className = '',
  compact = false,
}: HoverVideoMediaProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [posterFailed, setPosterFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [mountIframe, setMountIframe] = useState(false);

  const isDirect = isDirectVideoUrl(item.mediaUrl);
  const ytId = !isDirect ? extractYouTubeId(item.mediaUrl) : null;
  const posterUrl = item.posterUrl || '';

  // Direct HTML5 video hover playback
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isDirect) return;

    if (isHovered) {
      el.muted = muted;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setIsPlaying(true);
          })
          .catch(() => {
            // Browser blocked autoplay (e.g. unmuted); retry muted
            el.muted = true;
            setMuted(true);
            el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
          });
      }
    } else {
      el.pause();
      setIsPlaying(false);
      setProgress(0);
      try {
        el.currentTime = 0;
      } catch {
        // ignore if metadata not loaded yet
      }
    }
  }, [isHovered, isDirect, muted]);

  // Delayed YouTube iframe mount on hover so brushing past doesn't spam embeds
  useEffect(() => {
    if (!ytId) return;
    if (!isHovered) {
      setMountIframe(false);
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setMountIframe(true);
      setIsPlaying(true);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isHovered, ytId]);

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#16161A] ${className}`}>
      {/* Poster / fallback background */}
      {posterUrl && !posterFailed ? (
        <img
          src={posterUrl}
          alt={item.title}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setPosterFailed(true)}
          className={`w-full h-full object-cover select-none transition-opacity duration-200 ${
            isHovered && isPlaying && videoReady ? 'opacity-0' : 'opacity-100'
          }`}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#1F1F26] to-[#121216]">
          <Film aria-hidden="true" className="w-7 h-7 text-white/60 mb-1.5" />
          <span className="text-[11px] font-medium text-white/70 truncate max-w-[90%]">
            {item.sourceLabel || 'Video'}
          </span>
        </div>
      )}

      {/* Real HTML5 Video Layer (always mounted for direct video so hover starts instantaneously) */}
      {isDirect && (
        <video
          ref={videoRef}
          src={item.mediaUrl}
          poster={posterUrl && !posterFailed ? posterUrl : undefined}
          muted={muted}
          loop
          playsInline
          preload="metadata"
          data-testid={`hover-video-${item.id}`}
          data-playing={isPlaying ? 'true' : 'false'}
          onCanPlay={() => setVideoReady(true)}
          onPlaying={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.duration && Number.isFinite(v.duration)) {
              setProgress(Math.min(100, (v.currentTime / v.duration) * 100));
            }
          }}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 pointer-events-none ${
            isHovered ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Hover YouTube embed preview */}
      {ytId && mountIframe && (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&mute=1&controls=0&loop=1&playlist=${ytId}&modestbranding=1&rel=0`}
          title={item.title}
          allow="autoplay; encrypted-media"
          className="absolute inset-0 w-full h-full border-0 pointer-events-none"
        />
      )}

      {/* Bottom duration / live playing badge */}
      <div
        style={
          isHovered && isPlaying
            ? { backgroundColor: 'var(--sh-accent)', color: 'var(--sh-accent-fg)' }
            : undefined
        }
        className={`absolute bottom-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums backdrop-blur-sm transition-colors pointer-events-none ${
          isHovered && isPlaying
            ? 'shadow-sm'
            : 'bg-black/70 text-white'
        }`}
      >
        <Play className={`w-2.5 h-2.5 fill-current ${isHovered && isPlaying ? 'animate-pulse' : ''}`} />
        <span>
          {isHovered && isPlaying ? 'Playing' : item.duration || 'Hover to play'}
        </span>
      </div>

      {/* Quick mute/unmute button while direct video is hovered */}
      {isDirect && isHovered && !compact && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setMuted((m) => !m);
          }}
          aria-label={muted ? 'Unmute video preview' : 'Mute video preview'}
          className="sh-press absolute bottom-2.5 right-2.5 z-20 p-1.5 rounded-md bg-black/70 hover:bg-black/90 text-white transition-colors"
        >
          {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
        </button>
      )}

      {/* Sleek video playback progress bar along bottom edge */}
      {isHovered && isDirect && (
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/25 z-10 pointer-events-none"
        >
          <div
            style={{ width: `${progress}%`, backgroundColor: 'var(--sh-accent)' }}
            className="h-full transition-[width] duration-100 ease-linear"
          />
        </div>
      )}
    </div>
  );
}
