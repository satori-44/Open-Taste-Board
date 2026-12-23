import type { AspectRatioOption } from '../types/mood';

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv|mkv)$/i;

export interface ExtractedLocalVideo {
  objectUrl: string;
  duration: string;
  aspectRatio: AspectRatioOption;
  posterUrl: string;
  title: string;
}

export function isVideoFile(file: { type?: string; name?: string }): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('video/')) return true;
  const name = (file.name || '').trim();
  return VIDEO_EXT_RE.test(name);
}

export function formatVideoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

const ASPECT_RATIO_CANDIDATES: Array<{ id: AspectRatioOption; ratio: number }> = [
  { id: '1:1', ratio: 1 },
  { id: '3:4', ratio: 3 / 4 },
  { id: '4:3', ratio: 4 / 3 },
  { id: '3:2', ratio: 3 / 2 },
  { id: '9:16', ratio: 9 / 16 },
  { id: '16:9', ratio: 16 / 9 },
];

export function inferAspectRatioFromDimensions(
  width: number,
  height: number
): AspectRatioOption {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return '16:9';
  }
  const actual = width / height;
  let best: AspectRatioOption = '16:9';
  let bestDiff = Infinity;
  for (const cand of ASPECT_RATIO_CANDIDATES) {
    const diff = Math.abs(Math.log(actual / cand.ratio));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = cand.id;
    }
  }
  return best;
}

export function deriveTitleFromFilename(filename: string): string {
  const base = (filename || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return base || 'Local Video';
}

/**
 * Creates a fast Object URL for local video playback and extracts real duration,
 * natural aspect ratio, and a JPEG poster frame thumbnail offscreen.
 */
export async function extractLocalVideoMetadata(file: File): Promise<ExtractedLocalVideo> {
  const objectUrl = URL.createObjectURL(file);
  const title = deriveTitleFromFilename(file.name);

  if (typeof document === 'undefined') {
    return {
      objectUrl,
      duration: '',
      aspectRatio: '16:9',
      posterUrl: '',
      title,
    };
  }

  return new Promise<ExtractedLocalVideo>((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let finished = false;
    let duration = '';
    let aspectRatio: AspectRatioOption = '16:9';
    let posterUrl = '';

    const finalize = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeoutId);
      video.removeAttribute('src');
      video.load();
      resolve({
        objectUrl,
        duration,
        aspectRatio,
        posterUrl,
        title,
      });
    };

    const captureFrame = () => {
      try {
        const vw = video.videoWidth || 0;
        const vh = video.videoHeight || 0;
        if (vw > 0 && vh > 0) {
          aspectRatio = inferAspectRatioFromDimensions(vw, vh);
          const maxW = 640;
          const scale = vw > maxW ? maxW / vw : 1;
          const cw = Math.max(1, Math.round(vw * scale));
          const ch = Math.max(1, Math.round(vh * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, cw, ch);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
            if (dataUrl.startsWith('data:image/')) {
              posterUrl = dataUrl;
            }
          }
        }
      } catch {
        // Ignore cross-origin or decoder frame capture restrictions
      }
      finalize();
    };

    const timeoutId = window.setTimeout(() => {
      finalize();
    }, 2200);

    video.onloadedmetadata = () => {
      duration = formatVideoDuration(video.duration);
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        aspectRatio = inferAspectRatioFromDimensions(video.videoWidth, video.videoHeight);
      }
      const seekTarget =
        Number.isFinite(video.duration) && video.duration > 0.25
          ? Math.min(0.35, video.duration * 0.15)
          : 0.05;
      try {
        video.currentTime = seekTarget;
      } catch {
        finalize();
      }
    };

    video.onseeked = captureFrame;
    video.onloadeddata = () => {
      if (video.readyState >= 2 && video.currentTime === 0) {
        captureFrame();
      }
    };
    video.onerror = finalize;

    video.src = objectUrl;
  });
}
