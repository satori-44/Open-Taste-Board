import { useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Film,
  Image as ImageIcon,
  Smartphone,
  X,
} from 'lucide-react';
import type { PendingCaptureDraft } from '../types/mood';
import { detectMediaFromUrl } from '../utils/moodLogic';

interface AndroidFloatingCaptureProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  onCaptureDraft: (draft: PendingCaptureDraft) => void;
}

const SIM_POSTS = [
  {
    id: 'sim-video',
    kind: 'video' as const,
    app: 'Social Reels',
    handle: '@quietcinema',
    caption: 'Rain hitting cafe glass at blue hour — slow ambient loop',
    url: 'https://www.instagram.com/reel/StillhouseRainDemo/',
    poster: '/src/assets/images/mood_rain_window_1798009808959.jpg',
    ratio: '9:16' as const,
  },
  {
    id: 'sim-image',
    kind: 'image' as const,
    app: 'Photo Feed',
    handle: '@monograph.light',
    caption: 'Diagonal sunlight carving across raw gallery concrete',
    url: '/src/assets/images/mood_brutalist_light_1798009808804.jpg',
    poster: '/src/assets/images/mood_brutalist_light_1798009808804.jpg',
    ratio: '3:4' as const,
  },
];

export function AndroidFloatingCapture({
  open,
  onToggleOpen,
  onCaptureDraft,
}: AndroidFloatingCaptureProps) {
  const [tab, setTab] = useState<'paste' | 'simulator' | 'setup'>('paste');
  const [pastedLink, setPastedLink] = useState('');
  const [error, setError] = useState('');
  const [activePostIdx, setActivePostIdx] = useState(0);
  const [showEdgeArrows, setShowEdgeArrows] = useState(true);
  const [screenshotPrompt, setScreenshotPrompt] = useState(false);
  const [toast, setToast] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const currentPost = SIM_POSTS[activePostIdx];
  const shareUrlTemplate = `${window.location.origin}/?share_url={CLIPBOARD_URL}`;

  const handlePasteClipboard = async () => {
    setError('');
    try {
      const text = await navigator.clipboard.readText();
      if (text) setPastedLink(text.trim());
    } catch {
      setError('Clipboard read was blocked. Paste your link into the box directly.');
    }
  };

  const handleCaptureSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = pastedLink.trim();
    if (!raw) {
      setError('Paste a video, image, or audio link first.');
      return;
    }
    const detected = detectMediaFromUrl(raw);
    setError('');
    onToggleOpen(false);
    onCaptureDraft({
      mediaUrl: raw,
      mediaType: detected.mediaType,
      sourceLabel: detected.sourceLabel,
      title: detected.suggestedTitle,
      aspectRatio: detected.aspectRatio,
    });
    setPastedLink('');
  };

  const handleSendSimPost = () => {
    setScreenshotPrompt(false);
    onToggleOpen(false);
    onCaptureDraft({
      mediaUrl: currentPost.url,
      mediaType: currentPost.kind,
      sourceLabel: currentPost.app,
      title: currentPost.caption.slice(0, 60),
      posterUrl: currentPost.poster,
      aspectRatio: currentPost.ratio,
      duration: currentPost.kind === 'video' ? '00:42' : '',
    });
  };

  const handleScreenshotDecision = (destination: 'moodboard' | 'gallery') => {
    setScreenshotPrompt(false);
    if (destination === 'gallery') {
      setToast('Saved to Normal Gallery.');
      window.setTimeout(() => setToast(''), 2500);
      return;
    }
    onToggleOpen(false);
    onCaptureDraft({
      mediaUrl: currentPost.poster,
      mediaType: 'image',
      sourceLabel: 'Android Screenshot',
      title: `Screenshot · ${currentPost.handle}`,
      posterUrl: '',
      aspectRatio: currentPost.ratio,
    });
  };

  return (
    <>
      {/* Mobile-only right-edge side arrow handle (on desktop it lives inside the tool dock / menu) */}
      {!open && (
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          aria-label="Open floating quick capture sidebar"
          className="sm:hidden fixed right-0 top-[78%] -translate-y-1/2 z-40 flex flex-col items-center justify-center gap-1 py-2.5 pl-1.5 pr-1 rounded-l-xl bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] shadow-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5E5CE6]"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      {/* Slide-out floating Android companion drawer */}
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Floating Android Quick Capture"
          className="fixed right-4 top-20 bottom-4 z-40 w-[min(360px,calc(100vw-32px))] flex flex-col rounded-2xl border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] shadow-2xl overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="px-4 py-3.5 border-b border-[#E5E3DD] dark:border-[#27272A] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-sm font-semibold text-[#141413] dark:text-[#F4F4F5]">
                Android Floating Bar
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onToggleOpen(false)}
              aria-label="Collapse floating sidebar"
              className="p-1.5 rounded-lg text-[#57534E] dark:text-[#A1A1AA] hover:bg-[#F6F5F2] dark:hover:bg-[#1E1E22]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Segmented tabs */}
          <div className="px-4 pt-3">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F6F5F2] dark:bg-[#0B0B0C]">
              {([
                { id: 'paste', label: 'Paste Link' },
                { id: 'simulator', label: 'Feed Demo' },
                { id: 'setup', label: 'Install' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-white dark:bg-[#27272A] text-[#141413] dark:text-[#F4F4F5] shadow-sm'
                      : 'text-[#57534E] dark:text-[#A1A1AA]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {tab === 'paste' && (
              <form onSubmit={handleCaptureSubmit} className="space-y-4">
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                  Copied a video, reel, picture, or audio link from social media? Paste it below — Stillhouse routes it to the right section and asks how it makes you feel.
                </p>

                <div>
                  <label htmlFor="quick-link" className="block text-xs font-medium text-[#141413] dark:text-[#F4F4F5] mb-1.5">
                    Social media or media URL
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="quick-link"
                      type="text"
                      value={pastedLink}
                      onChange={(e) => setPastedLink(e.target.value)}
                      placeholder="https://instagram.com/reel/..."
                      className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
                    />
                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      aria-label="Paste from clipboard"
                      className="px-2.5 rounded-lg border border-[#E5E3DD] dark:border-[#27272A] text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5]"
                    >
                      <ClipboardPaste className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {pastedLink.trim() && (
                  <div className="p-3 rounded-lg bg-[#F6F5F2] dark:bg-[#0B0B0C] border border-[#E5E3DD] dark:border-[#27272A] flex items-center gap-2 text-xs">
                    {detectMediaFromUrl(pastedLink).mediaType === 'video' ? (
                      <Film className="w-4 h-4 text-[#2563EB] shrink-0" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-[#2563EB] shrink-0" />
                    )}
                    <span className="text-[#141413] dark:text-[#F4F4F5] truncate">
                      Routes to <strong className="capitalize">{detectMediaFromUrl(pastedLink).mediaType}</strong> section · {detectMediaFromUrl(pastedLink).sourceLabel}
                    </span>
                  </div>
                )}

                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-medium rounded-lg bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90 transition-opacity"
                >
                  Capture &amp; Add Reflection
                </button>

                <div className="pt-3 border-t border-[#E5E3DD] dark:border-[#27272A] space-y-2">
                  <p className="text-[11px] font-medium text-[#78716C] dark:text-[#A1A1AA]">
                    Try a sample social link
                  </p>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPastedLink('https://www.youtube.com/shorts/aqz-KE-bpKQ')}
                      className="text-left text-xs text-[#2563EB] dark:text-[#60A5FA] hover:underline truncate"
                    >
                      YouTube Short video link
                    </button>
                    <button
                      type="button"
                      onClick={() => setPastedLink('https://www.instagram.com/reel/Cx8910Calm/')}
                      className="text-left text-xs text-[#2563EB] dark:text-[#60A5FA] hover:underline truncate"
                    >
                      Instagram Reel link
                    </button>
                  </div>
                </div>
              </form>
            )}

            {tab === 'simulator' && (
              <div className="space-y-3">
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                  Preview how the floating side arrows appear over any social media app, and test the screenshot save prompt.
                </p>

                {/* Simulated Android Phone Viewport */}
                <div className="relative mx-auto w-full max-w-[260px] h-[390px] rounded-[26px] border-[6px] border-[#141413] dark:border-[#27272A] bg-black overflow-hidden">
                  <img
                    src={currentPost.poster}
                    alt={currentPost.caption}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/45 pointer-events-none" />

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-white text-[11px]">
                    <span className="font-medium">{currentPost.app}</span>
                    <button
                      type="button"
                      onClick={() => setActivePostIdx((i) => (i + 1) % SIM_POSTS.length)}
                      className="inline-flex items-center gap-0.5 text-white/80 hover:text-white"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Floating Android Edge Arrow Strip */}
                  {showEdgeArrows && !screenshotPrompt && (
                    <div className="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col gap-1.5 bg-black/75 backdrop-blur-md border border-r-0 border-white/20 rounded-l-xl p-1.5">
                      <button
                        type="button"
                        onClick={handleSendSimPost}
                        title={`Send ${currentPost.kind} to Mood Board`}
                        aria-label={`Send ${currentPost.kind} to Mood Board`}
                        className="p-2 rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setScreenshotPrompt(true)}
                        title="Simulate Screenshot"
                        aria-label="Simulate Android screenshot prompt"
                        className="p-2 rounded-lg bg-white/15 text-white hover:bg-white/25 transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Simulated Screenshot Prompt Modal inside phone */}
                  {screenshotPrompt && (
                    <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
                      <div className="w-full rounded-xl bg-white dark:bg-[#141416] p-4 space-y-3 text-center">
                        <p className="text-xs font-semibold text-[#141413] dark:text-[#F4F4F5]">
                          Save this screenshot to?
                        </p>
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => handleScreenshotDecision('moodboard')}
                            className="w-full py-2 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                          >
                            Mood Board
                          </button>
                          <button
                            type="button"
                            onClick={() => handleScreenshotDecision('gallery')}
                            className="w-full py-2 text-xs font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] text-[#141413] dark:text-[#F4F4F5]"
                          >
                            Normal Gallery
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3 right-12 text-white">
                    <p className="text-[11px] font-semibold">{currentPost.handle}</p>
                    <p className="text-[10px] text-white/80 line-clamp-2 mt-0.5">{currentPost.caption}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setScreenshotPrompt(true)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] text-[#141413] dark:text-[#F4F4F5]"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Test Screenshot Prompt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEdgeArrows((v) => !v)}
                    className="px-3 py-2 text-xs font-medium rounded-lg text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5]"
                  >
                    {showEdgeArrows ? 'Hide bar' : 'Show bar'}
                  </button>
                </div>

                {toast && (
                  <p className="text-xs text-center text-[#141413] dark:text-[#F4F4F5] font-medium">
                    {toast}
                  </p>
                )}
              </div>
            )}

            {tab === 'setup' && (
              <div className="space-y-4 text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                <p>
                  Stillhouse includes a real Android <strong>Web Share Target</strong> manifest so it can receive shared links directly from Instagram, TikTok, YouTube, or Chrome.
                </p>
                <ol className="list-decimal pl-4 space-y-2 text-[#141413] dark:text-[#F4F4F5]">
                  <li>Open Stillhouse in Chrome on Android and tap <strong>Add to Home screen</strong>.</li>
                  <li>On any social media app, tap <strong>Share → Stillhouse</strong>.</li>
                  <li>Stillhouse opens directly to the reflection prompt asking why you saved it and what feeling it brings.</li>
                </ol>
                <div className="p-3 rounded-lg bg-[#F6F5F2] dark:bg-[#0B0B0C] border border-[#E5E3DD] dark:border-[#27272A] space-y-2">
                  <p className="text-[11px] font-medium text-[#78716C]">Quick-capture deep link</p>
                  <code className="block text-[10px] font-mono break-all text-[#141413] dark:text-[#F4F4F5]">
                    {shareUrlTemplate}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareUrlTemplate).catch(() => {});
                      setCopiedUrl(true);
                      window.setTimeout(() => setCopiedUrl(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA]"
                  >
                    {copiedUrl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedUrl ? 'Copied' : 'Copy link template'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
