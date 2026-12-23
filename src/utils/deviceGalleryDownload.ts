export interface GalleryPreferences {
  autoSaveToDevice: boolean;
  preferMobileShareSheet: boolean;
}

export const DEFAULT_GALLERY_PREFERENCES: GalleryPreferences = {
  autoSaveToDevice: false,
  preferMobileShareSheet: true,
};

export interface GallerySaveResult {
  status: 'saved-download' | 'shared-gallery' | 'unsupported' | 'error';
  filename: string;
  message: string;
}

const DIRECT_VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv)(?:[?#].*)?$/i;

export function inferVideoExtension(url: string, contentType?: string): string {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('webm')) return 'webm';
  if (ct.includes('quicktime')) return 'mov';
  if (ct.includes('ogg')) return 'ogv';
  if (ct.includes('mp4')) return 'mp4';

  const clean = (url || '').split(/[?#]/)[0];
  const m = clean.match(/\.([a-z0-9]{2,5})$/i);
  if (m) {
    const ext = m[1].toLowerCase();
    if (ext === 'mp4' || ext === 'webm' || ext === 'mov' || ext === 'm4v' || ext === 'ogv') {
      return ext;
    }
  }
  return 'mp4';
}

export function sanitizeDownloadFilename(title: string, ext = 'mp4'): string {
  const cleanBase = (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const safeExt = (ext || 'mp4').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  return `${cleanBase || 'stillhouse-video'}.${safeExt}`;
}

export function isDirectDownloadableMediaUrl(url: string): boolean {
  const raw = (url || '').trim();
  if (!raw) return false;
  if (
    raw.startsWith('blob:') ||
    raw.startsWith('data:video/') ||
    raw.startsWith('/media/') ||
    raw.startsWith('/videos/')
  ) {
    return true;
  }
  if (/^https?:\/\//i.test(raw)) {
    return DIRECT_VIDEO_EXT_RE.test(raw);
  }
  return false;
}

export function parseGalleryPreferences(raw: string | null | undefined): GalleryPreferences {
  if (!raw) return { ...DEFAULT_GALLERY_PREFERENCES };
  try {
    const parsed = JSON.parse(raw) as Partial<GalleryPreferences>;
    return {
      autoSaveToDevice:
        typeof parsed.autoSaveToDevice === 'boolean'
          ? parsed.autoSaveToDevice
          : DEFAULT_GALLERY_PREFERENCES.autoSaveToDevice,
      preferMobileShareSheet:
        typeof parsed.preferMobileShareSheet === 'boolean'
          ? parsed.preferMobileShareSheet
          : DEFAULT_GALLERY_PREFERENCES.preferMobileShareSheet,
    };
  } catch {
    return { ...DEFAULT_GALLERY_PREFERENCES };
  }
}

export function buildDownloadProxyUrl(remoteUrl: string, filename: string): string {
  const params = new URLSearchParams({
    url: remoteUrl,
    filename,
  });
  return `/api/media/download?${params.toString()}`;
}

function triggerAnchorDownload(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function isLikelyMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

/**
 * Downloads a local, same-origin, or direct remote video into the user's device
 * Downloads / Gallery (via Web Share sheet on mobile when supported, or <a download>).
 */
export async function saveVideoToDeviceGallery(opts: {
  src: string;
  title: string;
  preferShareSheet?: boolean;
}): Promise<GallerySaveResult> {
  const src = (opts.src || '').trim();
  if (!src) {
    return {
      status: 'error',
      filename: 'stillhouse-video.mp4',
      message: 'No video source to save.',
    };
  }

  const isRemote = /^https?:\/\//i.test(src);
  const ext = inferVideoExtension(src);
  const filename = sanitizeDownloadFilename(opts.title, ext);

  if (isRemote && !isDirectDownloadableMediaUrl(src)) {
    // Still probe via proxy if remote doesn't have an explicit extension, or return clear guidance
    return {
      status: 'unsupported',
      filename,
      message:
        'Only direct video links (.mp4, .webm, .mov) or local clips can be saved directly in-browser.',
    };
  }

  try {
    const fetchUrl = isRemote ? buildDownloadProxyUrl(src, filename) : src;
    const response = await fetch(fetchUrl);
    if (!response.ok) {
      let errMsg = 'Could not download video.';
      try {
        const json = (await response.json()) as { error?: string };
        if (json?.error) errMsg = json.error;
      } catch {
        // ignore non-json error
      }
      return { status: 'error', filename, message: errMsg };
    }

    const blob = await response.blob();
    const resolvedExt = inferVideoExtension(src, blob.type);
    const finalName = sanitizeDownloadFilename(opts.title, resolvedExt);

    if (
      opts.preferShareSheet &&
      isLikelyMobileDevice() &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof File === 'function'
    ) {
      try {
        const file = new File([blob], finalName, {
          type: blob.type || 'video/mp4',
        });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: opts.title || finalName,
          });
          return {
            status: 'shared-gallery',
            filename: finalName,
            message: `Sent "${finalName}" to device share/gallery sheet.`,
          };
        }
      } catch (shareErr) {
        if (shareErr instanceof Error && shareErr.name === 'AbortError') {
          return {
            status: 'error',
            filename: finalName,
            message: 'Share sheet cancelled.',
          };
        }
        // Fall through to standard file download
      }
    }

    const objUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(objUrl, finalName);
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(objUrl);
      } catch {
        // ignore
      }
    }, 4000);

    return {
      status: 'saved-download',
      filename: finalName,
      message: `Saved "${finalName}" to device downloads.`,
    };
  } catch {
    return {
      status: 'error',
      filename,
      message: 'Could not save this video to your device.',
    };
  }
}
