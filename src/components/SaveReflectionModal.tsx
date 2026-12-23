import { useEffect, useRef, useState } from 'react';
import { Film, Image as ImageIcon, Loader2, Upload, Volume2, X } from 'lucide-react';
import {
  ASPECT_RATIO_OPTIONS,
  FEELING_PRESETS,
  type AspectRatioOption,
  type MediaType,
  type MoodCategory,
  type PendingCaptureDraft,
} from '../types/mood';
import {
  detectMediaFromUrl,
  suggestCategoryFromReflection,
  validateMoodItemDraft,
} from '../utils/moodLogic';
import { isDirectVideoUrl } from '../utils/canvasLogic';
import { extractLocalVideoMetadata, isVideoFile } from '../utils/localVideoUpload';
import { triggerTactileFeedback } from '../utils/tactileFeedback';

interface SaveReflectionModalProps {
  open: boolean;
  initialDraft: PendingCaptureDraft | null;
  categories: MoodCategory[];
  onClose: () => void;
  onSave: (item: {
    title: string;
    mediaType: MediaType;
    mediaUrl: string;
    posterUrl: string;
    sourceLabel: string;
    whySaved: string;
    feeling: string;
    categoryId: string;
    aspectRatio: AspectRatioOption;
    duration: string;
    aiAnalysis: string;
    transcript: string;
  }) => void;
}

export function SaveReflectionModal({
  open,
  initialDraft,
  categories,
  onClose,
  onSave,
}: SaveReflectionModalProps) {
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('image');
  const [sourceLabel, setSourceLabel] = useState('Web Reference');
  const [title, setTitle] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('4:3');
  const [duration, setDuration] = useState('');
  const [whySaved, setWhySaved] = useState('');
  const [feeling, setFeeling] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'quiet-wonder');
  const [userPickedCategory, setUserPickedCategory] = useState(false);
  const [suggestionNote, setSuggestionNote] = useState('');
  const [classifying, setClassifying] = useState(false);
  const [processingVideo, setProcessingVideo] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSuggestionNote('');
    setProcessingVideo(false);
    setIsDraggingFile(false);
    if (initialDraft) {
      setMediaUrl(initialDraft.mediaUrl);
      setMediaType(initialDraft.mediaType);
      setSourceLabel(initialDraft.sourceLabel);
      setTitle(initialDraft.title || '');
      setPosterUrl(initialDraft.posterUrl || '');
      setAspectRatio(initialDraft.aspectRatio || (initialDraft.mediaType === 'video' ? '16:9' : '4:3'));
      setDuration(initialDraft.duration || '');
    } else {
      setMediaUrl('');
      setMediaType('image');
      setSourceLabel('Direct Link');
      setTitle('');
      setPosterUrl('');
      setAspectRatio('4:3');
      setDuration('');
    }
    setWhySaved('');
    setFeeling('');
    setCategoryId(categories[0]?.id || 'quiet-wonder');
    setUserPickedCategory(false);
  }, [open, initialDraft, categories]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleUrlBlur = () => {
    const trimmed = mediaUrl.trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/src/assets/')) return;
    const detected = detectMediaFromUrl(trimmed);
    setMediaType(detected.mediaType);
    setSourceLabel(detected.sourceLabel);
    setAspectRatio(detected.aspectRatio);
    if (!title.trim()) {
      setTitle(detected.suggestedTitle);
    }
  };

  const processSelectedFile = async (file: File) => {
    setError('');
    if (isVideoFile(file)) {
      setProcessingVideo(true);
      try {
        const meta = await extractLocalVideoMetadata(file);
        setMediaType('video');
        setMediaUrl(meta.objectUrl);
        setPosterUrl(meta.posterUrl);
        setAspectRatio(meta.aspectRatio);
        setDuration(meta.duration);
        setSourceLabel('Local Video');
        if (!title.trim()) {
          setTitle(meta.title);
        }
        triggerTactileFeedback('success');
      } finally {
        setProcessingVideo(false);
      }
      return;
    }

    if (file.type.startsWith('audio/')) {
      setMediaType('audio');
      setAspectRatio('4:3');
      setMediaUrl(URL.createObjectURL(file));
      setPosterUrl('');
      setDuration('');
      setSourceLabel('Local Audio');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      }
      triggerTactileFeedback('success');
      return;
    }

    if (file.size > 1_200_000) {
      setMediaType('image');
      setAspectRatio('4:3');
      setMediaUrl(URL.createObjectURL(file));
      setPosterUrl('');
      setDuration('');
      setSourceLabel('Local Upload');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      }
      triggerTactileFeedback('success');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      setMediaType('image');
      setAspectRatio('4:3');
      setMediaUrl(result);
      setPosterUrl('');
      setDuration('');
      setSourceLabel('Local Upload');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      }
      triggerTactileFeedback('success');
    };
    reader.readAsDataURL(file);
  };

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void processSelectedFile(file);
  };

  const handleDropFileInModal = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = Array.from(e.dataTransfer.files || []).find(
      (f) => f.type.startsWith('image/') || isVideoFile(f) || f.type.startsWith('audio/')
    );
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleAutoCategorize = async () => {
    if (!whySaved.trim() || !feeling.trim()) {
      setError('Tell us why you are saving this and what feeling it gives first.');
      return;
    }
    setError('');
    setClassifying(true);
    try {
      const res = await fetch('/api/ai/categorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          mediaType,
          whySaved,
          feeling,
          sourceLabel,
          categories: categories.map((c) => ({
            id: c.id,
            name: c.name,
            description: c.description,
          })),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.categoryId) setCategoryId(data.categoryId);
        if (!title.trim() && data.suggestedTitle) setTitle(data.suggestedTitle);
        setSuggestionNote(data.reason || 'Suggested category updated.');
      } else {
        const fallbackId = suggestCategoryFromReflection(whySaved, feeling, categories);
        setCategoryId(fallbackId);
        const cat = categories.find((c) => c.id === fallbackId);
        setSuggestionNote(`Matched locally to ${cat?.name || 'category'}.`);
      }
    } catch {
      const fallbackId = suggestCategoryFromReflection(whySaved, feeling, categories);
      setCategoryId(fallbackId);
      const cat = categories.find((c) => c.id === fallbackId);
      setSuggestionNote(`Matched locally to ${cat?.name || 'category'}.`);
    } finally {
      setClassifying(false);
    }
  };

  const submitItem = (quickSave: boolean) => {
    const resolvedTitle = title.trim() || detectMediaFromUrl(mediaUrl).suggestedTitle || 'Untitled Save';
    const validationErr = validateMoodItemDraft({
      title: resolvedTitle,
      mediaUrl,
      whySaved,
      feeling,
      categoryId,
      mediaType,
      quickSave,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const bestCategory =
      categories.find((c) => c.id === categoryId)?.id ||
      suggestCategoryFromReflection(whySaved, feeling, categories);

    onSave({
      title: resolvedTitle,
      mediaType,
      mediaUrl: mediaUrl.trim(),
      posterUrl: posterUrl.trim(),
      sourceLabel: sourceLabel.trim() || 'Saved Item',
      whySaved: whySaved.trim(),
      feeling: feeling.trim(),
      categoryId: bestCategory,
      aspectRatio,
      duration: duration.trim(),
      aiAnalysis: suggestionNote,
      transcript: '',
    });
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitItem(true);
  };

  const canPreviewImage =
    mediaType === 'image' &&
    (mediaUrl.startsWith('data:image/') ||
      mediaUrl.startsWith('blob:') ||
      mediaUrl.startsWith('/src/assets/') ||
      /\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/i.test(mediaUrl));

  const canPreviewVideo = mediaType === 'video' && isDirectVideoUrl(mediaUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Save to mood board with reflection"
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="sh-animate-sheet w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[var(--sh-surface)] border border-[var(--sh-border)] shadow-2xl">
        <div className="px-6 py-5 border-b border-[var(--sh-border)] flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl text-[var(--sh-text)]">
              Save to canvas
            </h2>
            <p className="text-xs text-[var(--sh-muted)] mt-0.5">
              Quick-save images or device videos right onto your board, or add why you kept it.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save modal"
            className="sh-press sh-edge-glow p-2 rounded-full text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Media type selector & local device upload controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              className="flex items-center gap-1 p-1 rounded-full bg-[var(--sh-surface-muted)]"
              role="group"
              aria-label="Media section"
            >
              {([
                { id: 'image', label: 'Image', Icon: ImageIcon },
                { id: 'video', label: 'Video', Icon: Film },
                { id: 'audio', label: 'Audio', Icon: Volume2 },
              ] as const).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMediaType(id)}
                  className={`sh-press inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full ${
                    mediaType === id
                      ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] shadow-sm'
                      : 'text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/*"
                data-testid="local-video-upload-input"
                aria-label="Upload video from device"
                onChange={handleLocalFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                disabled={processingVideo}
                className="sh-press sh-edge-glow inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)] hover:border-[var(--sh-accent)]/60 disabled:opacity-60"
              >
                {processingVideo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--sh-accent)]" />
                ) : (
                  <Film className="w-3.5 h-3.5 text-[var(--sh-accent)]" />
                )}
                <span>{processingVideo ? 'Reading video…' : 'Upload Video'}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*,audio/*"
                data-testid="local-file-upload-input"
                onChange={handleLocalFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="sh-press sh-edge-glow inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-[var(--sh-border)] text-[var(--sh-text)] hover:border-[var(--sh-accent)]/60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Choose file</span>
              </button>
            </div>
          </div>

          {/* Drag & drop media zone */}
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                setIsDraggingFile(true);
              }
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDropFileInModal}
            className={`rounded-2xl border border-dashed px-4 py-3 text-center transition-all ${
              isDraggingFile
                ? 'sh-drop-glow border-[var(--sh-accent)] bg-[var(--sh-accent-soft)]'
                : 'border-[var(--sh-border)] bg-[var(--sh-surface-muted)]/45'
            }`}
          >
            <p className="text-xs text-[var(--sh-muted)]">
              Drag &amp; drop a local <span className="font-medium text-[var(--sh-text)]">MP4 / WebM / MOV</span> video, photo, or audio file here — or paste a link below.
            </p>
          </div>

          {/* Link & Title */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="save-url" className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
                Media or social link
              </label>
              <input
                id="save-url"
                type="text"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                onBlur={handleUrlBlur}
                placeholder="Paste YouTube, Reel, TikTok, image, or audio URL"
                className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface-muted)]/60 text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35"
              />
            </div>
            <div>
              <label htmlFor="save-title" className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
                Title
              </label>
              <input
                id="save-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Short memory anchor"
                className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface-muted)]/60 text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35"
              />
            </div>
          </div>

          {canPreviewImage && (
            <div className="flex justify-center">
              <img
                src={mediaUrl}
                alt="Preview"
                referrerPolicy="no-referrer"
                className="h-32 w-auto max-w-full object-contain rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface-muted)]"
              />
            </div>
          )}

          {canPreviewVideo && (
            <div
              data-testid="save-video-preview"
              className="flex flex-col items-center gap-2 p-3 rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-surface-muted)]/50"
            >
              <video
                src={mediaUrl}
                poster={posterUrl || undefined}
                controls
                muted
                loop
                playsInline
                className="max-h-44 w-auto max-w-full rounded-xl bg-black/90 shadow-sm"
              />
              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[var(--sh-muted)]">
                <span>{sourceLabel}</span>
                {duration && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{duration}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{aspectRatio}</span>
              </div>
            </div>
          )}

          {/* Optional Reflection Question 1 */}
          <div>
            <label htmlFor="save-why" className="block text-xs font-semibold text-[var(--sh-text)] mb-1">
              Why are you saving this? <span className="font-normal text-[var(--sh-muted)]">(optional now)</span>
            </label>
            <textarea
              id="save-why"
              rows={2}
              value={whySaved}
              onChange={(e) => setWhySaved(e.target.value)}
              placeholder="What caught your eye — the lighting, pacing, texture, honesty, sound?"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface-muted)]/60 text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35"
            />
          </div>

          {/* Optional Reflection Question 2 */}
          <div className="space-y-2">
            <label htmlFor="save-feeling" className="block text-xs font-semibold text-[var(--sh-text)]">
              What feeling does this give you? <span className="font-normal text-[var(--sh-muted)]">(optional now)</span>
            </label>
            <input
              id="save-feeling"
              type="text"
              value={feeling}
              onChange={(e) => setFeeling(e.target.value)}
              placeholder="e.g., Quiet Wonder, Warm Nostalgia, Creative Spark..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface-muted)]/60 text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/35"
            />
            <div className="flex flex-wrap gap-1.5">
              {FEELING_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setFeeling(preset);
                    if (!userPickedCategory) {
                      const matchedId = suggestCategoryFromReflection(whySaved, preset, categories);
                      setCategoryId(matchedId);
                      const cat = categories.find((c) => c.id === matchedId);
                      if (cat) setSuggestionNote(`Suggested: ${cat.name}`);
                    }
                  }}
                  className={`sh-press sh-edge-glow px-2.5 py-1 text-xs rounded-full border ${
                    feeling === preset
                      ? 'border-[var(--sh-accent)] bg-[var(--sh-accent)] text-[var(--sh-accent-fg)]'
                      : 'border-[var(--sh-border)] text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Category + Aspect Ratio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="save-cat" className="text-xs font-medium text-[var(--sh-muted)]">
                  Mood category
                </label>
                <button
                  type="button"
                  disabled={classifying}
                  onClick={handleAutoCategorize}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--sh-accent)] hover:underline disabled:opacity-50"
                >
                  {classifying && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Auto-categorize</span>
                </button>
              </div>
              <select
                id="save-cat"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setUserPickedCategory(true);
                  setSuggestionNote('');
                }}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {suggestionNote && (
                <p className="text-[11px] text-[var(--sh-muted)] mt-1">
                  {suggestionNote}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="save-ratio" className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
                Frame aspect ratio
              </label>
              <select
                id="save-ratio"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioOption)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)]"
              >
                {ASPECT_RATIO_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[var(--sh-border)]">
            <button
              type="button"
              onClick={onClose}
              className="sh-press px-4 py-2 text-sm font-medium text-[var(--sh-muted)] hover:text-[var(--sh-text)]"
            >
              Cancel
            </button>
            <button
              type="button"
              data-tactile="success"
              onClick={() => submitItem(true)}
              className="sh-press sh-edge-glow px-4 py-2 text-sm font-medium rounded-full border border-[var(--sh-border)] text-[var(--sh-text)] hover:border-[var(--sh-accent)]/60"
            >
              Quick save
            </button>
            <button
              type="button"
              data-tactile="success"
              onClick={() => submitItem(false)}
              className="sh-press sh-edge-glow px-5 py-2 text-sm font-semibold rounded-full bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] hover:opacity-90"
            >
              Save with reflection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
