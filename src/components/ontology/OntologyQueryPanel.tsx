import { useState } from 'react';
import { ArrowUpRight, Loader2, Search, Send } from 'lucide-react';
import type { MoodItem } from '../../types/mood';
import type { OntologyQueryResult, OntologyState } from '../../types/ontology';
import { queryMoodOntology } from '../../utils/ontologyLogic';

interface OntologyQueryPanelProps {
  ontology: OntologyState;
  items: MoodItem[];
  onOpenItemLightbox: (item: MoodItem) => void;
  onFocusItemOnBoard: (itemId: string) => void;
}

const STARTER_QUESTIONS = [
  'Which saved works pair architectural stillness with warm light?',
  'How do my audio field notes connect to visual dusk references?',
  'What themes center around tactile craft and honest materials?',
];

export function OntologyQueryPanel({
  ontology,
  items,
  onOpenItemLightbox,
  onFocusItemOnBoard,
}: OntologyQueryPanelProps) {
  const [question, setQuestion] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<OntologyQueryResult | null>(() =>
    queryMoodOntology(STARTER_QUESTIONS[0], ontology, items)
  );

  const runQuery = async (qText: string) => {
    const clean = qText.trim();
    if (!clean || running) return;
    setQuestion(clean);
    setRunning(true);

    // Compute local grounded resolution first so terms & steps are guaranteed deterministic
    const localResult = queryMoodOntology(clean, ontology, items);

    try {
      const res = await fetch('/api/ai/ontology-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: clean,
          terms: ontology.terms.slice(0, 16).map((t) => ({
            id: t.id,
            name: t.name,
            description: t.description,
            synonyms: t.synonyms,
            zoneName: t.zoneName,
            certification: t.certification,
            itemIds: t.itemIds,
          })),
          items: items.slice(0, 30).map((it) => ({
            id: it.id,
            title: it.title,
            mediaType: it.mediaType,
            feeling: it.feeling,
            whySaved: it.whySaved,
          })),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          answer?: string;
          resolvedTermIds?: string[];
          matchedItemIds?: string[];
        };
        const resolvedTerms =
          Array.isArray(data.resolvedTermIds) && data.resolvedTermIds.length > 0
            ? ontology.terms.filter((t) => data.resolvedTermIds!.includes(t.id))
            : localResult.resolvedTerms;
        const matchedItemIds =
          Array.isArray(data.matchedItemIds) && data.matchedItemIds.length > 0
            ? data.matchedItemIds
            : localResult.matchedItemIds;

        setResult({
          question: clean,
          answer: data.answer?.trim() || localResult.answer,
          resolvedTerms: resolvedTerms.length > 0 ? resolvedTerms : localResult.resolvedTerms,
          matchedItemIds,
          steps: [
            {
              title: 'Resolved ontology concepts',
              detail: (resolvedTerms.length > 0 ? resolvedTerms : localResult.resolvedTerms)
                .map((t) => `${t.name} (${t.certification})`)
                .join(' · '),
            },
            ...localResult.steps.slice(1),
          ],
          engine: 'gemini',
        });
        setRunning(false);
        return;
      }
    } catch {
      // Fall back transparently to deterministic local resolution
    }

    setResult(localResult);
    setRunning(false);
  };

  const matchedItems = result
    ? items.filter((it) => result.matchedItemIds.includes(it.id))
    : [];

  return (
    <div data-testid="ontology-query-panel" className="space-y-6">
      {/* Grounded Query Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runQuery(question);
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-[var(--sh-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask across your compiled ontology (e.g. What connects rain twilight to my audio notes?)"
            aria-label="Ask ontology question"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-sm text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--sh-accent)]/40"
          />
        </div>
        <button
          type="submit"
          disabled={running || !question.trim()}
          className="sh-press inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] text-xs font-semibold hover:opacity-90 disabled:opacity-45 shrink-0"
        >
          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>Ask Ontology</span>
        </button>
      </form>

      {/* Starter Prompts */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[var(--sh-muted)]">Try:</span>
        {STARTER_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void runQuery(q)}
            className="sh-press px-3 py-1 rounded-lg border border-[var(--sh-border)] bg-[var(--sh-surface)] text-[var(--sh-text)] hover:border-[var(--sh-accent)]/45 text-left"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Grounded Answer + Steps + Resolved Terms */}
      {result && (
        <div
          data-testid="ontology-query-result"
          className="rounded-2xl border border-[var(--sh-border)] bg-[var(--sh-surface)] p-5 space-y-5"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--sh-muted)]">
              <span className="font-semibold uppercase tracking-wider">Grounded Answer</span>
              <span className="font-mono">
                Resolved {result.resolvedTerms.length} concepts · {matchedItems.length} items
              </span>
            </div>
            <p className="text-sm text-[var(--sh-text)] whitespace-pre-line leading-relaxed">
              {result.answer}
            </p>
          </div>

          {/* Grounding Steps (mirrors Auto Ontology "Steps" trace) */}
          <div className="pt-4 border-t border-[var(--sh-border)] space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
              Resolution Steps
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {result.steps.map((step, idx) => (
                <div
                  key={step.title}
                  className="p-3 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-bg)]/50 space-y-1"
                >
                  <p className="font-semibold text-[var(--sh-text)]">
                    0{idx + 1}. {step.title}
                  </p>
                  <p className="text-[var(--sh-muted)] leading-relaxed">{step.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Matched Grounded Archive Items */}
          {matchedItems.length > 0 && (
            <div className="pt-4 border-t border-[var(--sh-border)] space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
                Grounded Archive References
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {matchedItems.map((it) => (
                  <div
                    key={it.id}
                    className="p-3 rounded-xl border border-[var(--sh-border)] flex items-start justify-between gap-2 text-xs hover:border-[var(--sh-accent)]/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--sh-text)] truncate">{it.title}</p>
                      <p className="text-[11px] text-[var(--sh-muted)] mt-0.5">
                        {it.mediaType} · {it.feeling || 'Pending reflection'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenItemLightbox(it)}
                        className="px-2 py-1 rounded-lg border border-[var(--sh-border)] text-[11px] text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => onFocusItemOnBoard(it.id)}
                        aria-label={`Open ${it.title} on canvas`}
                        title="Open on board"
                        className="p-1 rounded-lg text-[var(--sh-accent)] hover:bg-[var(--sh-accent-soft)]"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
