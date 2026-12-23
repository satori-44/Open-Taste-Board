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
    <section className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="font-display text-3xl sm:text-4xl tracking-tight text-[#141413] dark:text-[#F4F4F5] mb-2">
            Feeling Categories
          </h1>
          <p className="text-sm text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
            Every picture, video, and audio clip you save is grouped by the feeling it leaves behind and why you paused for it.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] text-[#141413] dark:text-[#F4F4F5] hover:border-[#2563EB]/60 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Close' : 'New Category'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="p-6 rounded-2xl border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div>
            <label htmlFor="cat-name" className="block text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1">
              Category name
            </label>
            <input
              id="cat-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Soft Urgency"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
            />
          </div>
          <div>
            <label htmlFor="cat-keywords" className="block text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1">
              Feeling keywords (comma-separated)
            </label>
            <input
              id="cat-keywords"
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="e.g., dawn, focus, motion, crisp"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="cat-desc" className="block text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1">
              Description
            </label>
            <input
              id="cat-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What makes you save something here?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C] text-[#141413] dark:text-[#F4F4F5]"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#57534E] dark:text-[#A1A1AA]">Tone</span>
            <div className="flex items-center gap-2">
              {SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentHex(hex)}
                  aria-label={`Select swatch ${hex}`}
                  style={{ backgroundColor: hex }}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    accentHex === hex ? 'ring-2 ring-offset-2 ring-[#141413] dark:ring-white scale-110' : ''
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-end gap-3">
            {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413]"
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
              className="flex flex-col rounded-2xl border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] overflow-hidden"
            >
              <div
                className={`grid h-36 shrink-0 overflow-hidden gap-px bg-[#E5E3DD] dark:bg-[#27272A] ${
                  thumbs.length >= 3
                    ? 'grid-cols-3'
                    : thumbs.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-1'
                }`}
              >
                {thumbs.length > 0 ? (
                  thumbs.map((src, idx) => (
                    <div key={idx} className="relative h-full w-full min-h-0 overflow-hidden bg-[#EFECE6] dark:bg-[#1B1B20]">
                      <img
                        src={src}
                        alt={`${category.name} preview ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    </div>
                  ))
                ) : (
                  <div className="h-full w-full bg-[#EFECE6] dark:bg-[#1B1B20] flex items-center justify-center text-xs text-[#78716C]">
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
                      onClick={() => onDeleteCategory(category.id)}
                      aria-label={`Delete category ${category.name}`}
                      className="p-1 text-[#78716C] hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <h2 className="font-display text-xl text-[#141413] dark:text-[#F4F4F5] mb-1.5">
                  {category.name}
                </h2>
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed mb-4 flex-1">
                  {category.description}
                </p>

                <button
                  type="button"
                  onClick={() => onSelectCategory(category.id)}
                  className="inline-flex items-center justify-between w-full pt-3 border-t border-[#E5E3DD] dark:border-[#27272A] text-xs font-medium text-[#141413] dark:text-[#F4F4F5] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors"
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
