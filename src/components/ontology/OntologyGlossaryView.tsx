import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Check,
  CircleDashed,
  Edit3,
  Layers,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { MoodCategory, MoodItem } from '../../types/mood';
import type { CertificationStatus, OntologyState, OntologyTerm } from '../../types/ontology';
import { sanitizeSlugId } from '../../utils/moodLogic';

interface OntologyGlossaryViewProps {
  ontology: OntologyState;
  items: MoodItem[];
  categories: MoodCategory[];
  onUpdateTerm: (termId: string, patch: Partial<OntologyTerm>) => void;
  onAddTerm: (term: OntologyTerm) => void;
  onMaterializeTerm: (term: OntologyTerm) => void;
  onFocusItemOnBoard: (itemId: string) => void;
}

export function OntologyGlossaryView({
  ontology,
  items,
  categories,
  onUpdateTerm,
  onAddTerm,
  onMaterializeTerm,
  onFocusItemOnBoard,
}: OntologyGlossaryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CertificationStatus>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftSynonyms, setDraftSynonyms] = useState('');

  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newSynonyms, setNewSynonyms] = useState('');
  const [newZoneId, setNewZoneId] = useState(categories[0]?.id || '');

  const stats = useMemo(() => {
    const certified = ontology.terms.filter((t) => t.certification === 'certified').length;
    const draft = ontology.terms.length - certified;
    return {
      total: ontology.terms.length,
      certified,
      draft,
      relations: ontology.relations.length,
    };
  }, [ontology]);

  const filteredTerms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ontology.terms.filter((t) => {
      if (statusFilter !== 'all' && t.certification !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.synonyms.some((s) => s.toLowerCase().includes(q)) ||
        t.zoneName.toLowerCase().includes(q)
      );
    });
  }, [ontology.terms, search, statusFilter]);

  const startEdit = (term: OntologyTerm) => {
    setEditingId(term.id);
    setDraftName(term.name);
    setDraftDesc(term.description);
    setDraftSynonyms(term.synonyms.join(', '));
  };

  const commitEdit = (termId: string) => {
    const cleanName = draftName.trim();
    if (!cleanName) return;
    onUpdateTerm(termId, {
      name: cleanName,
      description: draftDesc.trim(),
      synonyms: draftSynonyms
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  const handleCreateTerm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const cat = categories.find((c) => c.id === newZoneId) || categories[0];
    onAddTerm({
      id: sanitizeSlugId(`term-custom-${cleanName}-${Date.now()}`),
      name: cleanName,
      description: newDesc.trim() || `Curated semantic concept under ${cat?.name || 'General'}.`,
      synonyms: newSynonyms
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      zoneId: cat?.id || 'general',
      zoneName: cat?.name || 'General',
      zoneColor: cat?.accentHex || '#475569',
      certification: 'certified',
      itemIds: items.filter((i) => i.categoryId === cat?.id).map((i) => i.id),
      boardIds: [],
      confidence: 1,
      updatedAt: new Date().toISOString(),
    });
    setNewName('');
    setNewDesc('');
    setNewSynonyms('');
    setNewOpen(false);
  };

  return (
    <div data-testid="ontology-glossary-view" className="space-y-6">
      {/* Compact Stats Bar (Clean Tabular Typography, no card sandwiches) */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-y border-[var(--sh-border)] text-xs">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-[var(--sh-muted)]">Terms </span>
            <span className="font-mono tabular-nums font-semibold text-[var(--sh-text)]">
              {stats.total}
            </span>
          </div>
          <div>
            <span className="text-[var(--sh-muted)]">Certified </span>
            <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
              {stats.certified}
            </span>
          </div>
          <div>
            <span className="text-[var(--sh-muted)]">Draft / Review </span>
            <span className="font-mono tabular-nums font-semibold text-[var(--sh-text)]">
              {stats.draft}
            </span>
          </div>
          <div>
            <span className="text-[var(--sh-muted)]">Relationships </span>
            <span className="font-mono tabular-nums font-semibold text-[var(--sh-text)]">
              {stats.relations}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setNewOpen((o) => !o)}
          className="sh-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] text-xs font-medium hover:opacity-90"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Term</span>
        </button>
      </div>

      {/* Add Term Drawer/Form */}
      {newOpen && (
        <form
          onSubmit={handleCreateTerm}
          className="rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-surface)] p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[var(--sh-text)]">Define New Ontology Concept</h3>
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              aria-label="Cancel new term"
              className="p-1 rounded-lg text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Term name (e.g. Soft Sodium Chiaroscuro)"
              className="px-3 py-2 rounded-xl border border-[var(--sh-border)] bg-transparent text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
            />
            <select
              value={newZoneId}
              onChange={(e) => setNewZoneId(e.target.value)}
              aria-label="Semantic zone"
              className="px-3 py-2 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  Zone: {c.name}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Definition of what this aesthetic or mood concept means..."
            className="w-full px-3 py-2 rounded-xl border border-[var(--sh-border)] bg-transparent text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
          />
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newSynonyms}
              onChange={(e) => setNewSynonyms(e.target.value)}
              placeholder="Synonyms (comma separated, e.g. dusk glow, amber mist)"
              className="flex-1 px-3 py-2 rounded-xl border border-[var(--sh-border)] bg-transparent text-[var(--sh-text)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
            />
            <button
              type="submit"
              className="sh-press px-4 py-2 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] font-medium"
            >
              Save Concept
            </button>
          </div>
        </form>
      )}

      {/* Search + Certification Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search
            aria-hidden="true"
            className="w-3.5 h-3.5 text-[var(--sh-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search terms, synonyms, or zones..."
            aria-label="Search ontology glossary"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-xs text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-xs">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'certified', label: 'Certified' },
              { id: 'draft', label: 'Draft' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`sh-press px-3 py-1 rounded-lg font-medium ${
                statusFilter === f.id
                  ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)]'
                  : 'text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Glossary Terms List */}
      <div className="divide-y divide-[var(--sh-border)] border border-[var(--sh-border)] rounded-2xl bg-[var(--sh-surface)] overflow-hidden">
        {filteredTerms.length === 0 ? (
          <div className="py-14 px-6 text-center text-xs text-[var(--sh-muted)]">
            No ontology terms match this filter yet.
          </div>
        ) : (
          filteredTerms.map((term) => {
            const isEditing = editingId === term.id;
            const groundedItems = items.filter((it) => term.itemIds.includes(it.id));

            return (
              <div
                key={term.id}
                data-testid={`ontology-term-row-${term.id}`}
                className="p-4 sm:p-5 space-y-2.5 transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
              >
                {isEditing ? (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        aria-label="Edit term name"
                        className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--sh-border)] bg-transparent font-semibold text-sm text-[var(--sh-text)]"
                      />
                      <button
                        type="button"
                        onClick={() => commitEdit(term.id)}
                        className="sh-press inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] font-medium"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="sh-press px-2.5 py-1.5 rounded-lg border border-[var(--sh-border)] text-[var(--sh-muted)]"
                      >
                        Cancel
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={draftDesc}
                      onChange={(e) => setDraftDesc(e.target.value)}
                      aria-label="Edit term definition"
                      className="w-full px-3 py-1.5 rounded-lg border border-[var(--sh-border)] bg-transparent text-[var(--sh-text)]"
                    />
                    <input
                      type="text"
                      value={draftSynonyms}
                      onChange={(e) => setDraftSynonyms(e.target.value)}
                      aria-label="Edit term synonyms"
                      placeholder="Synonyms (comma separated)"
                      className="w-full px-3 py-1.5 rounded-lg border border-[var(--sh-border)] bg-transparent text-[var(--sh-text)]"
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-lg font-medium text-[var(--sh-text)]">
                            {term.name}
                          </h3>
                          <span className="text-xs text-[var(--sh-muted)]">
                            {term.zoneName} ·{' '}
                            <span className="font-mono tabular-nums">
                              {groundedItems.length}{' '}
                              {groundedItems.length === 1 ? 'reference' : 'references'}
                            </span>{' '}
                            · {term.certification === 'certified' ? 'Certified' : 'Draft'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs sm:text-sm text-[var(--sh-text)]/85 leading-relaxed">
                          {term.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-tactile="success"
                          onClick={() =>
                            onUpdateTerm(term.id, {
                              certification:
                                term.certification === 'certified' ? 'draft' : 'certified',
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          aria-label={
                            term.certification === 'certified'
                              ? `Mark ${term.name} as draft`
                              : `Certify ${term.name}`
                          }
                          className={`sh-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border ${
                            term.certification === 'certified'
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--sh-border)] text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
                          }`}
                        >
                          {term.certification === 'certified' ? (
                            <>
                              <BadgeCheck className="w-3.5 h-3.5" />
                              <span>Certified</span>
                            </>
                          ) : (
                            <>
                              <CircleDashed className="w-3.5 h-3.5" />
                              <span>Certify</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => startEdit(term)}
                          aria-label={`Edit ${term.name}`}
                          className="sh-press p-1.5 rounded-xl border border-[var(--sh-border)] text-[var(--sh-muted)] hover:text-[var(--sh-text)]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onMaterializeTerm(term)}
                          title="Create group and connectors on active mood board"
                          className="sh-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--sh-border)] text-xs font-medium text-[var(--sh-text)] hover:border-[var(--sh-accent)]/50"
                        >
                          <Layers className="w-3.5 h-3.5 text-[var(--sh-accent)]" />
                          <span>Send to Board</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--sh-muted)]">
                      {term.synonyms.length > 0 && (
                        <span>
                          <strong className="font-medium text-[var(--sh-text)]">Synonyms:</strong>{' '}
                          {term.synonyms.join(', ')}
                        </span>
                      )}
                      {groundedItems.length > 0 && (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <strong className="font-medium text-[var(--sh-text)]">Grounded in:</strong>
                          {groundedItems.map((it) => (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => onFocusItemOnBoard(it.id)}
                              className="underline decoration-[var(--sh-border)] hover:decoration-[var(--sh-accent)] hover:text-[var(--sh-text)]"
                            >
                              {it.title}
                            </button>
                          ))}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
