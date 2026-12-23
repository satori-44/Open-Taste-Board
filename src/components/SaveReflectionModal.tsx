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
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSuggestionNote('');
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

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      if (file.type.startsWith('video/')) {
        setMediaType('video');
        setAspectRatio('16:9');
      } else if (file.type.startsWith('audio/')) {
        setMediaType('audio');
        setAspectRatio('4:3');
      } else {
        setMediaType('image');
        setAspectRatio('4:3');
      }
      setMediaUrl(result);
      setSourceLabel('Local Upload');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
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
      mediaUrl.startsWith('/src/assets/') ||
      /\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/i.test(mediaUrl));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Save to mood board with reflection"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141416] border border-[#E5E3DD] dark:border-[#27272A]">
        <div className="px-6 py-5 border-b border-[#E5E3DD] dark:border-[#27272A] flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl text-[#141413] dark:text-[#F4F4F5]">
              Save to canvas
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#A1A1AA] mt-0.5">
              Quick-save right onto your board now, or add why you kept it and how it feels.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save modal"
            className="p-2 rounded-lg text-[#57534E] dark:text-[#A1A1AA] hover:bg-[#F6F5F2] dark:hover:bg-[#1F1F24]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Media type selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex items-center gap-1 p-1 rounded-lg bg-[#F6F5F2] dark:bg-[#0B0B0C]"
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    mediaType === id
                      ? 'bg-white dark:bg-[#27272A] text-[#141413] dark:text-[#F4F4F5] shadow-sm'
                      : 'text-[#57534E] dark:text-[#A1A1AA]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*,audio/*"
              onChange={handleLocalFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] text-[#141413] dark:text-[#F4F4F5] hover:border-[#2563EB]/60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Choose file</span>
            </button>
          </div>

          {/* Link & Title */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="save-url" className="block text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1">
                Media or social link
              </label>
              <input
                id="save-url"
                type="text"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                onBlur={handleUrlBlur}
                placeholder="Paste YouTube, Reel, TikTok, image, or audio URL"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
              />
            </div>
            <div>
              <label htmlFor="save-title" className="block text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1">
                Title
              </label>
              <input
                id="save-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Short memory anchor"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
              />
            </div>
          </div>

          {canPreviewImage && (
            <div className="flex justify-center">
              <img
                src={mediaUrl}
                alt="Preview"
                referrerPolicy="no-referrer"
                className="h-32 w-auto max-w-full object-contain rounded-xl border border-[#E5E3DD] dark:border-[#27272A] bg-[#E9E7E1] dark:bg-[#1A1A1E]"
              />
            </div>
          )}

          {/* Optional Reflection Question 1 */}
          <div>
            <label htmlFor="save-why" className="block text-xs font-semibold text-[#141413] dark:text-[#F4F4F5] mb-1">
              Why are you saving this? <span className="font-normal text-[#78716C]">(optional now)</span>
            </label>
            <textarea
              id="save-why"
              rows={2}
              value={whySaved}
              onChange={(e) => setWhySaved(e.target.value)}
              placeholder="What caught your eye — the lighting, pacing, texture, honesty, sound?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
            />
          </div>

          {/* Optional Reflection Question 2 */}
          <div className="space-y-2">
            <label htmlFor="save-feeling" className="block text-xs font-semibold text-[#141413] dark:text-[#F4F4F5]">
              What feeling does this give you? <span className="font-normal text-[#78716C]">(optional now)</span>
            </label>
            <input
              id="save-feeling"
              type="text"
              value={feeling}
              onChange={(e) => setFeeling(e.target.value)}
              placeholder="e.g., Quiet Wonder, Warm Nostalgia, Creative Spark..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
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
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    feeling === preset
                      ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#1D4ED8] dark:text-[#60A5FA]'
                      : 'border-[#E5E3DD] dark:border-[#27272A] text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5]'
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
                <label htmlFor="save-cat" className="text-xs font-medium text-[#57534E] dark:text-[#A1A1AA]">
                  Mood category
                </label>
                <button
                  type="button"
                  disabled={classifying}
                  onClick={handleAutoCategorize}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline disabled:opacity-50"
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
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {suggestionNote && (
                <p className="text-[11px] text-[#78716C] dark:text-[#A1A1AA] mt-1">
                  {suggestionNote}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="save-ratio" className="block text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1">
                Frame aspect ratio
              </label>
              <select
                id="save-ratio"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioOption)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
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

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E5E3DD] dark:border-[#27272A]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => submitItem(true)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] text-[#141413] dark:text-[#F4F4F5] hover:border-[#5E5CE6]"
            >
              Quick save
            </button>
            <button
              type="button"
              onClick={() => submitItem(false)}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90 transition-opacity"
            >
              Save with reflection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
