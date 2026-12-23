import { useState } from 'react';
import { BookOpen, Loader2, MessageSquareText, Network, RefreshCw } from 'lucide-react';
import type { CanvasBoard, MoodCategory, MoodItem } from '../../types/mood';
import type { CertificationStatus, OntologyState, OntologyTerm } from '../../types/ontology';
import { OntologyGraphCanvas } from './OntologyGraphCanvas';
import { OntologyGlossaryView } from './OntologyGlossaryView';
import { OntologyQueryPanel } from './OntologyQueryPanel';

interface OntologyViewProps {
  ontology: OntologyState;
  items: MoodItem[];
  categories: MoodCategory[];
  boards: CanvasBoard[];
  isDark: boolean;
  isCompiling: boolean;
  onCompileOntology: () => void;
  onUpdateTerm: (termId: string, patch: Partial<OntologyTerm>) => void;
  onAddTerm: (term: OntologyTerm) => void;
  onToggleCertification: (termId: string, next: CertificationStatus) => void;
  onMaterializeTerm: (term: OntologyTerm) => void;
  onOpenItemLightbox: (item: MoodItem) => void;
  onFocusItemOnBoard: (itemId: string) => void;
}

type OntologySubTab = 'graph' | 'glossary' | 'query';

export function OntologyView({
  ontology,
  items,
  categories,
  isDark,
  isCompiling,
  onCompileOntology,
  onUpdateTerm,
  onAddTerm,
  onToggleCertification,
  onMaterializeTerm,
  onOpenItemLightbox,
  onFocusItemOnBoard,
}: OntologyViewProps) {
  const [subTab, setSubTab] = useState<OntologySubTab>('graph');

  const certifiedCount = ontology.terms.filter((t) => t.certification === 'certified').length;

  return (
    <div data-testid="ontology-workspace" className="space-y-4">
      {/* Top Section Header + Compile Trigger */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-4xl font-normal tracking-tight text-[var(--sh-text)] [text-wrap:balance]">
            Auto Ontology
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--sh-muted)] leading-relaxed">
            Discover canonical themes, reconcile feelings and synonyms, certify concepts, and explore grounded connections across your mood boards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[var(--sh-muted)] font-mono tabular-nums">
            {ontology.terms.length} terms · {certifiedCount} certified · {ontology.relations.length} links
          </span>
          <button
            type="button"
            data-tactile="success"
            disabled={isCompiling}
            onClick={onCompileOntology}
            className="sh-press sh-edge-glow inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] text-xs font-semibold hover:opacity-90 disabled:opacity-55 whitespace-nowrap shrink-0"
          >
            {isCompiling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{isCompiling ? 'Compiling Ontology…' : 'Compile Ontology'}</span>
          </button>
        </div>
      </section>

      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label="Ontology workspace views"
        className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--sh-border)] bg-[var(--sh-surface)] text-xs"
      >
        {(
          [
            { id: 'graph', label: 'Exploration Graph', icon: Network },
            { id: 'glossary', label: 'Terms Glossary', icon: BookOpen },
            { id: 'query', label: 'Ask Ontology', icon: MessageSquareText },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-tactile="pop"
              onClick={() => setSubTab(tab.id)}
              className={`sh-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium whitespace-nowrap ${
                active
                  ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] shadow-xs'
                  : 'text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active View */}
      {subTab === 'graph' && (
        <OntologyGraphCanvas
          ontology={ontology}
          items={items}
          isDark={isDark}
          onToggleCertification={onToggleCertification}
          onMaterializeTerm={onMaterializeTerm}
          onOpenItemLightbox={onOpenItemLightbox}
          onFocusItemOnBoard={onFocusItemOnBoard}
        />
      )}

      {subTab === 'glossary' && (
        <OntologyGlossaryView
          ontology={ontology}
          items={items}
          categories={categories}
          onUpdateTerm={onUpdateTerm}
          onAddTerm={onAddTerm}
          onMaterializeTerm={onMaterializeTerm}
          onFocusItemOnBoard={onFocusItemOnBoard}
        />
      )}

      {subTab === 'query' && (
        <OntologyQueryPanel
          ontology={ontology}
          items={items}
          onOpenItemLightbox={onOpenItemLightbox}
          onFocusItemOnBoard={onFocusItemOnBoard}
        />
      )}
    </div>
  );
}
