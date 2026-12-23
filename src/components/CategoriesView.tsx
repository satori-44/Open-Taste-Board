import { useState } from 'react';
import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import type { MoodCategory, MoodItem } from '../types/mood';
import { groupItemsByCategory, validateCategoryDraft } from '../utils/moodLogic';

interface CategoriesViewProps {
  categories: MoodCategory[];
  items: MoodItem[];
  onSelectCategory: (categoryId: string) => void;
  onAddCategory: (draft: { name: string; description: string; feelingKeywords: string; accentHex: string }) => void;
  onDeleteCategory: (categoryId: string) => void;
}

const SWATCHES = ['#2563EB', '#B45309', '#3F6212', '#475569', '#C2410C', '#7C3AED', '#0F766E'];

export function CategoriesView({
  categories,
  items,
  onSelectCategory,
  onAddCategory,
  onDeleteCategory,
}: CategoriesViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [keywords, setKeywords] = useState('');
  const [accentHex, setAccentHex] = useState('#2563EB');
  const [error, setError] = useState('');

  const grouped = groupItemsByCategory(items, categories);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateCategoryDraft({
      name,
      description,
      feelingKeywords: keywords,
      accentHex,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }
    onAddCategory({
      name: name.trim(),
      description: description.trim() || 'Saved references connected by shared emotion.',
      feelingKeywords: keywords.trim(),
      accentHex,
    });
    setName('');
    setDescription('');
    setKeywords('');
    setError('');
    setShowForm(false);
  };

  return (
    <section className="sh-animate-fade-up space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="font-display text-3xl sm:text-4xl tracking-tight text-[var(--sh-text)] mb-2">
            Feeling Categories
          </h1>
          <p className="text-sm text-[var(--sh-muted)] leading-relaxed">
            Every picture, video, and audio clip you save is grouped by the feeling it leaves behind and why you paused for it.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="sh-press sh-edge-glow inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-[var(--sh-text)] hover:bg-[var(--sh-surface-muted)] transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Close' : 'New Category'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="sh-animate-pop p-6 rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-surface)] grid grid-cols-1 md:grid-cols-2 gap-4 shadow-sm"
        >
          <div>
            <label htmlFor="cat-name" className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
              Category name
            </label>
            <input
              id="cat-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Soft Urgency"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)]"
            />
          </div>
          <div>
            <label htmlFor="cat-keywords" className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
              Feeling keywords (comma-separated)
            </label>
            <input
              id="cat-keywords"
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="e.g., dawn, focus, motion, crisp"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="cat-desc" className="block text-xs font-medium text-[var(--sh-muted)] mb-1">
              Description
            </label>
            <input
              id="cat-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What makes you save something here?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sh-border)] bg-[var(--sh-surface-muted)] text-[var(--sh-text)]"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[var(--sh-muted)]">Tone</span>
            <div className="flex items-center gap-2">
              {SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentHex(hex)}
                  aria-label={`Select swatch ${hex}`}
                  style={{ backgroundColor: hex }}
                  className={`sh-press w-6 h-6 rounded-full transition-transform ${
                    accentHex === hex ? 'ring-2 ring-offset-2 ring-[var(--sh-text)] scale-110' : ''
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-end gap-3">
            {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
            <button
              type="submit"
              className="sh-press px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sh-accent)] text-[var(--sh-accent-fg)]"
            >
              Create Category
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {grouped.map(({ category, items: catItems }) => {
          const thumbs = catItems
            .map((i) => (i.mediaType === 'image' ? i.mediaUrl : i.posterUrl))
            .filter(Boolean)
            .slice(0, 3);

          return (
            <article
              key={category.id}
              className="sh-edge-glow group flex flex-col rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-surface)] overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div
                className={`grid h-36 shrink-0 overflow-hidden gap-px bg-[var(--sh-border)] ${
                  thumbs.length >= 3
                    ? 'grid-cols-3'
                    : thumbs.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-1'
                }`}
              >
                {thumbs.length > 0 ? (
                  thumbs.map((src, idx) => (
                    <div key={idx} className="relative h-full w-full min-h-0 overflow-hidden bg-[var(--sh-surface-muted)]">
                      <img
                        src={src}
                        alt={`${category.name} preview ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                  ))
                ) : (
                  <div className="h-full w-full bg-[var(--sh-surface-muted)] flex items-center justify-center text-xs text-[var(--sh-muted)]">
                    No items yet
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span
                    style={{ color: category.accentHex }}
                    className="text-xs font-mono tabular-nums font-medium"
                  >
                    {catItems.length} {catItems.length === 1 ? 'item' : 'items'}
                  </span>
                  {categories.length > 1 && catItems.length === 0 && (
                    <button
                      type="button"
                      data-tactile="delete"
                      onClick={() => onDeleteCategory(category.id)}
                      aria-label={`Delete category ${category.name}`}
                      className="sh-press p-1 text-[var(--sh-muted)] hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <h2 className="font-display text-xl text-[var(--sh-text)] mb-1.5">
                  {category.name}
                </h2>
                <p className="text-xs text-[var(--sh-muted)] leading-relaxed mb-4 flex-1">
                  {category.description}
                </p>

                <button
                  type="button"
                  onClick={() => onSelectCategory(category.id)}
                  className="sh-press inline-flex items-center justify-between w-full pt-3 border-t border-[var(--sh-border)] text-xs font-medium text-[var(--sh-text)] hover:text-[var(--sh-accent)] transition-colors"
                >
                  <span>Browse collection</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
