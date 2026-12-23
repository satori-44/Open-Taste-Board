import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Film,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { MoodCategory, MoodItem } from '../types/mood';
import {
  clampZoom,
  extractVimeoId,
  extractYouTubeId,
  formatZoomPercent,
} from '../utils/moodLogic';
import {
  isDirectDownloadableMediaUrl,
  saveVideoToDeviceGallery,
} from '../utils/deviceGalleryDownload';

interface MediaLightboxProps {
  item: MoodItem | null;
  categories: MoodCategory[];
  isPlayingAudio: boolean;
  onToggleAudio: (item: MoodItem) => void;
  onClose: () => void;
  onUpdateItem: (id: string, patch: Partial<MoodItem>) => void;
  onDeleteItem: (id: string) => void;
}

export function MediaLightbox({
  item,
  categories,
  isPlayingAudio,
  onToggleAudio,
  onClose,
  onUpdateItem,
  onDeleteItem,
}: MediaLightboxProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsMode, setTtsMode] = useState<'single' | 'dialogue'>('single');
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState('');
  const [editingReflection, setEditingReflection] = useState(false);
  const [whyDraft, setWhyDraft] = useState('');
  const [feelingDraft, setFeelingDraft] = useState('');
  const [catDraft, setCatDraft] = useState('');
  const [savingToDevice, setSavingToDevice] = useState(false);
  const [deviceSaveNote, setDeviceSaveNote] = useState('');

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setAnalyzeError('');
    setTtsError('');
    setTtsAudioUrl(null);
    setEditingReflection(false);
    setDeviceSaveNote('');
    if (item) {
      setWhyDraft(item.whySaved);
      setFeelingDraft(item.feeling);
      setCatDraft(item.categoryId);
    }
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') setZoom((z) => clampZoom(z + 0.25, 0.75, 4));
      if (e.key === '-') setZoom((z) => clampZoom(z - 0.25, 0.75, 4));
      if (e.key === '0') {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const ytId = extractYouTubeId(item.mediaUrl);
  const vimeoId = extractVimeoId(item.mediaUrl);
  const isDirectVideo =
    item.mediaType === 'video' &&
    (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(item.mediaUrl) ||
      item.mediaUrl.startsWith('data:video/') ||
      item.mediaUrl.startsWith('blob:'));
  const canSaveToDevice =
    item.mediaType === 'video' && isDirectDownloadableMediaUrl(item.mediaUrl);

  const currentCategory = categories.find((c) => c.id === item.categoryId);
  const isExternalLink = item.mediaUrl.startsWith('http://') || item.mediaUrl.startsWith('https://');

  const handleSaveToDevice = async () => {
    if (savingToDevice) return;
    setSavingToDevice(true);
    setDeviceSaveNote('');
    try {
      const res = await saveVideoToDeviceGallery({
        src: item.mediaUrl,
        title: item.title,
        preferShareSheet: true,
      });
      setDeviceSaveNote(res.message);
    } finally {
      setSavingToDevice(false);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setZoom((prev) => {
      const next = clampZoom(prev + delta, 0.75, 4);
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleAnalyze = async () => {
    if (item.mediaType === 'audio') return;
    setAnalyzing(true);
    setAnalyzeError('');
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaType: item.mediaType,
          title: item.title,
          whySaved: item.whySaved,
          feeling: item.feeling,
          mediaUrl: item.mediaUrl,
          posterUrl: item.posterUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed.');
      onUpdateItem(item.id, { aiAnalysis: data.analysis });
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Unable to analyze media.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleReadAloud = async () => {
    setTtsLoading(true);
    setTtsError('');
    try {
      const speechText =
        ttsMode === 'dialogue'
          ? `${item.title}. ${item.whySaved}\nIt gives a feeling of ${item.feeling}. ${item.aiAnalysis || ''}`
          : `${item.title}. Saved because: ${item.whySaved}. Feeling: ${item.feeling}. ${item.aiAnalysis || ''}`;
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: speechText.slice(0, 1800),
          mode: ttsMode,
          voice: 'Kore',
          style: 'Calm, reflective museum curator',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Speech generation failed.');
      setTtsAudioUrl(`data:audio/wav;base64,${data.audioBase64}`);
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'Unable to synthesize speech.');
    } finally {
      setTtsLoading(false);
    }
  };

  const handleSaveReflection = () => {
    if (!whyDraft.trim() || !feelingDraft.trim()) return;
    onUpdateItem(item.id, {
      whySaved: whyDraft.trim(),
      feeling: feelingDraft.trim(),
      categoryId: catDraft,
    });
    setEditingReflection(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Zoom view: ${item.title}`}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6"
    >
      <div className="sh-animate-sheet w-full max-w-[1320px] h-full max-h-[880px] bg-[var(--sh-surface)] rounded-2xl overflow-hidden flex flex-col lg:flex-row border border-[var(--sh-border)] shadow-2xl">
        {/* Left: Zoomable media stage */}
        <div className="relative flex-1 min-h-[320px] bg-[#0B0B0D] flex items-center justify-center overflow-hidden">
          {/* Zoom Toolbar overlay */}
          <div className="absolute top-4 left-4 z-10 flex items-center gap-1.5 bg-black/70 backdrop-blur-md border border-white/15 rounded-lg px-2 py-1 text-white">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => {
                  const next = clampZoom(z - 0.25, 0.75, 4);
                  if (next <= 1) setPan({ x: 0, y: 0 });
                  return next;
                })
              }
              aria-label="Zoom out media"
              className="p-1.5 rounded hover:bg-white/15 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums min-w-[48px] text-center">
              {formatZoomPercent(zoom)}
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + 0.25, 0.75, 4))}
              aria-label="Zoom in media"
              className="p-1.5 rounded hover:bg-white/15 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Reset zoom"
              className="p-1.5 rounded hover:bg-white/15 transition-colors border-l border-white/15 ml-0.5 pl-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close viewer"
            className="lg:hidden absolute top-4 right-4 z-10 p-2 rounded-lg bg-black/70 text-white border border-white/15"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Zoomable stage content */}
          <div
            className={`w-full h-full flex items-center justify-center p-6 ${zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
            onWheel={handleWheel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <div
              data-testid="lightbox-zoom-stage"
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transition: dragRef.current.active ? 'none' : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="w-full h-full flex items-center justify-center"
            >
              {ytId ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                  title={item.title}
                  className="w-full max-w-[820px] aspect-video rounded-xl border border-white/10"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : vimeoId ? (
                <iframe
                  src={`https://player.vimeo.com/video/${vimeoId}`}
                  title={item.title}
                  className="w-full max-w-[820px] aspect-video rounded-xl border border-white/10"
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                />
              ) : isDirectVideo ? (
                <video
                  src={item.mediaUrl}
                  poster={item.posterUrl || undefined}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="max-w-full max-h-full rounded-xl"
                />
              ) : item.mediaType === 'image' ? (
                <img
                  src={item.mediaUrl}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="max-w-full max-h-full object-contain rounded-lg select-none"
                />
              ) : item.posterUrl ? (
                <div className="relative max-w-full max-h-full flex flex-col items-center">
                  <img
                    src={item.posterUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="max-h-[60vh] object-contain rounded-xl select-none"
                  />
                  {item.mediaType === 'audio' && (
                    <button
                      type="button"
                      onClick={() => onToggleAudio(item)}
                      className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-[#141413] text-sm font-medium hover:bg-white/90 transition-colors"
                    >
                      {isPlayingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>{isPlayingAudio ? 'Pause Audio' : 'Play Audio Reference'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-center text-white/80 max-w-sm">
                  {item.mediaType === 'audio' ? (
                    <Volume2 className="w-10 h-10 mx-auto mb-3 opacity-80" />
                  ) : (
                    <Film className="w-10 h-10 mx-auto mb-3 opacity-80" />
                  )}
                  <p className="font-display text-xl text-white mb-2">{item.title}</p>
                  <p className="text-xs text-white/60 mb-4">{item.sourceLabel}</p>
                  {item.mediaType === 'audio' && (
                    <button
                      type="button"
                      onClick={() => onToggleAudio(item)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-[#141413] text-xs font-medium"
                    >
                      {isPlayingAudio ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlayingAudio ? 'Pause' : 'Play Audio'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <p className="absolute bottom-3 right-4 px-2.5 py-1 rounded-md bg-black/60 backdrop-blur-xs text-[11px] font-mono text-white/85 pointer-events-none">
            Scroll or use +/− to zoom · Drag when zoomed
          </p>
        </div>

        {/* Right: Reflection, categorization & actions */}
        <aside className="w-full lg:w-[390px] border-t lg:border-t-0 lg:border-l border-[var(--sh-border)] flex flex-col max-h-[50vh] lg:max-h-full overflow-y-auto bg-[var(--sh-surface)]">
          <div className="p-6 flex-1 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[var(--sh-muted)] mb-1">
                  <span style={{ color: currentCategory?.accentHex }} className="font-medium">
                    {currentCategory?.name || 'Uncategorized'}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="uppercase font-mono">{item.mediaType}</span>
                  {item.duration && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{item.duration}</span>
                    </>
                  )}
                </p>
                <h2 className="font-display text-2xl leading-tight text-[var(--sh-text)]">
                  {item.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewer"
                className="sh-press hidden lg:inline-flex p-2 rounded-lg text-[var(--sh-muted)] hover:bg-[var(--sh-surface-muted)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Reflection fields */}
            {!editingReflection ? (
              <div className="space-y-4 border-t border-[var(--sh-border)] pt-4">
                <div>
                  <h3 className="text-xs font-medium text-[var(--sh-muted)] mb-1">
                    Why you saved this
                  </h3>
                  <p className="text-sm text-[var(--sh-text)] leading-relaxed">
                    {item.whySaved}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-medium text-[var(--sh-muted)] mb-1">
                    Feeling it gives
                  </h3>
                  <p className="text-sm font-medium text-[var(--sh-text)]">
                    {item.feeling}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingReflection(true)}
                    className="sh-press text-xs font-medium text-[var(--sh-accent)] hover:underline"
                  >
                    Edit reflection or category
                  </button>
                  {canSaveToDevice && (
                    <button
                      type="button"
                      data-testid="lightbox-save-gallery-btn"
                      disabled={savingToDevice}
                      onClick={() => void handleSaveToDevice()}
                      className="sh-press inline-flex items-center gap-1 text-xs font-medium text-[var(--sh-text)] hover:text-[var(--sh-accent)] disabled:opacity-50"
                    >
                      {savingToDevice ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>{savingToDevice ? 'Saving...' : 'Save to Gallery'}</span>
                    </button>
                  )}
                  {isExternalLink && (
                    <a
                      href={item.mediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--sh-muted)] hover:text-[var(--sh-text)]"
                    >
                      <span>Open source</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                {deviceSaveNote && (
                  <p role="status" className="text-[11px] text-[var(--sh-muted)]">
                    {deviceSaveNote}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3 border-t border-[var(--sh-border)] pt-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
                    Why are you saving this?
                  </label>
                  <textarea
                    rows={2}
                    value={whyDraft}
                    onChange={(e) => setWhyDraft(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
                    What feeling does it give?
                  </label>
                  <input
                    type="text"
                    value={feelingDraft}
                    onChange={(e) => setFeelingDraft(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
                    Category
                  </label>
                  <select
                    value={catDraft}
                    onChange={(e) => setCatDraft(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveReflection}
                    className="sh-press px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--sh-accent)] text-[var(--sh-accent-fg)]"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingReflection(false)}
                    className="sh-press px-3 py-1.5 text-xs font-medium text-[var(--sh-muted)] hover:text-[var(--sh-text)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Gemini visual/video notes */}
            {item.mediaType !== 'audio' && (
              <div className="border-t border-[var(--sh-border)] pt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-medium text-[var(--sh-muted)]">
                    Curator Study Note
                  </h3>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={handleAnalyze}
                    className="sh-press inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sh-accent)] hover:underline disabled:opacity-50"
                  >
                    {analyzing && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>{item.aiAnalysis ? 'Refresh note' : 'Analyze with Gemini'}</span>
                  </button>
                </div>
                {item.aiAnalysis && (
                  <p className="text-xs text-[var(--sh-muted)] leading-relaxed">
                    {item.aiAnalysis}
                  </p>
                )}
                {analyzeError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{analyzeError}</p>
                )}
              </div>
            )}

            {/* Transcript */}
            {item.transcript && (
              <div className="border-t border-[var(--sh-border)] pt-4 space-y-1.5">
                <h3 className="text-xs font-medium text-[var(--sh-muted)]">
                  Transcript
                </h3>
                <p className="text-xs text-[var(--sh-muted)] leading-relaxed">
                  {item.transcript}
                </p>
              </div>
            )}

            {/* Text-to-speech reflection narration */}
            <div className="border-t border-[var(--sh-border)] pt-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-[var(--sh-muted)]">
                  Listen to Reflection
                </h3>
                <div className="flex items-center gap-1 bg-[var(--sh-surface-muted)] rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setTtsMode('single')}
                    className={`sh-press px-2 py-0.5 text-[11px] font-medium rounded ${
                      ttsMode === 'single'
                        ? 'bg-[var(--sh-surface)] text-[var(--sh-text)] shadow-xs'
                        : 'text-[var(--sh-muted)]'
                    }`}
                  >
                    Solo
                  </button>
                  <button
                    type="button"
                    onClick={() => setTtsMode('dialogue')}
                    className={`sh-press px-2 py-0.5 text-[11px] font-medium rounded ${
                      ttsMode === 'dialogue'
                        ? 'bg-[var(--sh-surface)] text-[var(--sh-text)] shadow-xs'
                        : 'text-[var(--sh-muted)]'
                    }`}
                  >
                    Duo
                  </button>
                </div>
              </div>
              <button
                type="button"
                disabled={ttsLoading}
                onClick={handleReadAloud}
                className="sh-press w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sh-border)] hover:bg-[var(--sh-surface-muted)] text-[var(--sh-text)] transition-colors disabled:opacity-50"
              >
                {ttsLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>{ttsLoading ? 'Generating audio...' : 'Read reflection aloud'}</span>
              </button>
              {ttsAudioUrl && (
                <audio controls src={ttsAudioUrl} autoPlay className="w-full h-9" />
              )}
              {ttsError && (
                <p className="text-xs text-red-600 dark:text-red-400">{ttsError}</p>
              )}
            </div>
          </div>

          <div className="p-4 border-t border-[var(--sh-border)] flex items-center justify-between text-xs text-[var(--sh-muted)]">
            <span>{item.sourceLabel || 'Saved item'}</span>
            <button
              type="button"
              onClick={() => {
                onDeleteItem(item.id);
                onClose();
              }}
              className="sh-press inline-flex items-center gap-1.5 text-red-600 dark:text-red-400 hover:underline font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
