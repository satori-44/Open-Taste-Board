import type {
  CanvasBoard,
  CanvasConnector,
  CanvasGroup,
  MoodCategory,
  MoodItem,
} from '../types/mood';
import type {
  CertificationStatus,
  OntologyGraphNode,
  OntologyQueryResult,
  OntologyQueryStep,
  OntologyRelation,
  OntologyRelationType,
  OntologyState,
  OntologyTerm,
} from '../types/ontology';
import { sanitizeSlugId } from './moodLogic';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'over',
  'when',
  'feel',
  'feels',
  'felt',
  'your',
  'have',
  'been',
  'being',
  'about',
  'what',
  'which',
  'where',
  'there',
  'their',
  'while',
  'before',
  'after',
  'other',
  'more',
  'most',
  'some',
  'just',
  'like',
  'very',
  'make',
  'makes',
  'only',
  'through',
  'against',
  'want',
  'saved',
  'save',
  'keep',
  'kept',
  'note',
  'notes',
  'item',
  'items',
  'reference',
  'study',
  'pending',
  'reflection',
  'unsorted',
  'quiet',
  'still',
]);

interface SemanticConceptSeed {
  id: string;
  name: string;
  description: string;
  keywords: string[];
  synonyms: string[];
  preferredZone?: string;
}

const CONCEPT_SEEDS: SemanticConceptSeed[] = [
  {
    id: 'term-architectural-chiaroscuro',
    name: 'Architectural Chiaroscuro',
    description: 'High-contrast diagonal daylight cutting across monolithic concrete and quiet spatial volumes.',
    keywords: ['concrete', 'light', 'diagonal', 'chiaroscuro', 'brutalist', 'shadow', 'stairwell', 'scale', 'architectural'],
    synonyms: ['diagonal sunlight', 'monolithic shadow', 'spatial light'],
    preferredZone: 'Quiet Wonder',
  },
  {
    id: 'term-rain-soaked-twilight',
    name: 'Rain-Soaked Twilight',
    description: 'Nocturnal refraction, blurred sodium streetlamps, and unhurried cinematic pacing through wet glass.',
    keywords: ['rain', 'twilight', 'streetlights', 'amber', 'evening', 'glass', 'droplets', 'headlights', 'film', 'nostalgic'],
    synonyms: ['wet glass refraction', 'sodium glow', 'evening drizzle'],
    preferredZone: 'Warm Nostalgia',
  },
  {
    id: 'term-tactile-materiality',
    name: 'Tactile Materiality',
    description: 'Honest raw surfaces—hand-thrown stoneware, travertine, dried botanicals, and restrained negative space.',
    keywords: ['stoneware', 'ceramic', 'travertine', 'texture', 'organic', 'matte', 'eucalyptus', 'material', 'craft', 'grounded'],
    synonyms: ['honest materials', 'raw ceramic', 'earthy restraint'],
    preferredZone: 'Grounded Craft',
  },
  {
    id: 'term-archival-horizon',
    name: 'Archival Horizon',
    description: 'Muted mist, open silver-gelatin gradients, and minimalist horizontal calm that resets mental noise.',
    keywords: ['ocean', 'horizon', 'mist', 'dusk', 'silver', 'ripples', 'stillness', 'melancholic', 'drift', 'minimalist'],
    synonyms: ['silver mist', 'open water calm', 'low-horizon stillness'],
    preferredZone: 'Melancholic Drift',
  },
  {
    id: 'term-analog-tape-warmth',
    name: 'Analog Tape Warmth',
    description: 'Soft low-pass harmonic pads, tape saturation, and unhurried room-tone textures for late-night creation.',
    keywords: ['tape', 'analog', 'reel', 'harmonic', 'pad', 'warmth', 'synth', 'sketch', 'chord', 'studio', 'creative'],
    synonyms: ['reel-to-reel hum', 'harmonic pad', 'late-night synth'],
    preferredZone: 'Creative Spark',
  },
  {
    id: 'term-spacious-field-pacing',
    name: 'Spacious Field Pacing',
    description: 'Ambient field recordings and breathing pauses before percussion or dense structure enters.',
    keywords: ['tide', 'surf', 'breathing', 'tempo', 'open air', 'transitions', 'audio', 'voice', 'field', 'ambient', 'spacious'],
    synonyms: ['ambient pause', 'field note tempo', 'slow swell'],
    preferredZone: 'Melancholic Drift',
  },
];

export function tokenizeSemanticText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

function buildItemCorpus(item: MoodItem, category?: MoodCategory): string {
  return [
    item.title,
    item.feeling,
    item.whySaved,
    item.aiAnalysis,
    item.transcript,
    item.sourceLabel,
    category?.name || '',
    category?.feelingKeywords || '',
  ]
    .filter(Boolean)
    .join(' ');
}

function pickBestCategoryForKeywords(
  tokens: Set<string>,
  categories: MoodCategory[],
  preferredZone?: string
): MoodCategory {
  if (preferredZone) {
    const exact = categories.find(
      (c) => c.name.toLowerCase() === preferredZone.toLowerCase()
    );
    if (exact) return exact;
  }

  let best = categories[0];
  let bestScore = -1;
  for (const cat of categories) {
    const catTokens = tokenizeSemanticText(`${cat.name} ${cat.description} ${cat.feelingKeywords}`);
    let score = 0;
    for (const ct of catTokens) {
      if (tokens.has(ct)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = cat;
    }
  }
  return (
    best || {
      id: 'general',
      ownerId: 'local',
      name: 'General',
      description: '',
      feelingKeywords: '',
      accentHex: '#475569',
    }
  );
}

/**
 * Deterministic Auto-Ontology compiler:
 * Extracts canonical semantic terms from Stillhouse items, categories, notes, and boards,
 * reconciles synonyms, tracks grounding item references, and generates typed semantic edges.
 * Preserves existing user certification status & manual descriptions when recompiling.
 */
export function compileMoodOntology(
  items: MoodItem[],
  categories: MoodCategory[],
  boards: CanvasBoard[],
  previous?: OntologyState | null
): OntologyState {
  const prevById = new Map<string, OntologyTerm>();
  const prevByName = new Map<string, OntologyTerm>();
  for (const t of previous?.terms || []) {
    prevById.set(t.id, t);
    prevByName.set(t.name.toLowerCase(), t);
  }

  const nowIso = new Date().toISOString();
  const catById = new Map(categories.map((c) => [c.id, c]));

  const itemBoardsMap = new Map<string, Set<string>>();
  for (const b of boards) {
    for (const itemId of Object.keys(b.layouts)) {
      if (!itemBoardsMap.has(itemId)) itemBoardsMap.set(itemId, new Set());
      itemBoardsMap.get(itemId)!.add(b.id);
    }
  }

  const termMap = new Map<string, OntologyTerm>();

  // 1. Seed & ground canonical aesthetic concepts against the user's archive
  for (const seed of CONCEPT_SEEDS) {
    const matchedItemIds: string[] = [];
    const matchedBoardIds = new Set<string>();

    for (const item of items) {
      const corpus = buildItemCorpus(item, catById.get(item.categoryId)).toLowerCase();
      const hits = seed.keywords.filter((kw) => corpus.includes(kw));
      if (hits.length >= 2 || (hits.length === 1 && seed.preferredZone && catById.get(item.categoryId)?.name === seed.preferredZone)) {
        matchedItemIds.push(item.id);
        for (const bid of itemBoardsMap.get(item.id) || []) matchedBoardIds.add(bid);
      }
    }

    if (matchedItemIds.length === 0) continue;

    const zone = pickBestCategoryForKeywords(new Set(seed.keywords), categories, seed.preferredZone);
    const existing = prevById.get(seed.id) || prevByName.get(seed.name.toLowerCase());

    termMap.set(seed.id, {
      id: seed.id,
      name: existing?.name || seed.name,
      description: existing?.description || seed.description,
      synonyms:
        existing?.synonyms && existing.synonyms.length > 0 ? existing.synonyms : seed.synonyms,
      zoneId: zone.id,
      zoneName: zone.name,
      zoneColor: zone.accentHex,
      certification: existing?.certification || 'draft',
      itemIds: matchedItemIds,
      boardIds: Array.from(matchedBoardIds),
      confidence: Math.min(0.98, 0.72 + matchedItemIds.length * 0.08),
      updatedAt: nowIso,
    });
  }

  // 2. Ensure every MoodCategory with items also compiles a Zone Theme concept if uncovered
  for (const cat of categories) {
    const catItems = items.filter((it) => it.categoryId === cat.id);
    if (catItems.length === 0) continue;

    const termId = `term-cat-${sanitizeSlugId(cat.id)}`;
    const alreadyCovered = Array.from(termMap.values()).some(
      (t) =>
        t.zoneId === cat.id &&
        catItems.every((ci) => t.itemIds.includes(ci.id))
    );
    if (alreadyCovered && termMap.size >= 4) continue;

    const existing = prevById.get(termId) || prevByName.get(cat.name.toLowerCase());
    const keywords = cat.feelingKeywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    const boardIds = new Set<string>();
    for (const it of catItems) {
      for (const bid of itemBoardsMap.get(it.id) || []) boardIds.add(bid);
    }

    termMap.set(termId, {
      id: termId,
      name: existing?.name || cat.name,
      description: existing?.description || cat.description || `Mood collection centered around ${cat.name}.`,
      synonyms: existing?.synonyms?.length ? existing.synonyms : keywords,
      zoneId: cat.id,
      zoneName: cat.name,
      zoneColor: cat.accentHex,
      certification: existing?.certification || 'draft',
      itemIds: catItems.map((i) => i.id),
      boardIds: Array.from(boardIds),
      confidence: 0.85,
      updatedAt: nowIso,
    });
  }

  // 3. Extract emergent terms from canvas sticky notes or custom feelings not yet represented
  const feelingCounts = new Map<string, { label: string; items: MoodItem[] }>();
  for (const item of items) {
    const raw = item.feeling.trim();
    if (!raw || raw.toLowerCase() === 'unsorted') continue;
    const key = raw.toLowerCase();
    const entry = feelingCounts.get(key);
    if (entry) entry.items.push(item);
    else feelingCounts.set(key, { label: raw, items: [item] });
  }

  for (const [key, entry] of feelingCounts.entries()) {
    const termId = `term-feeling-${sanitizeSlugId(key)}`;
    const dup = Array.from(termMap.values()).some(
      (t) =>
        t.name.toLowerCase() === key ||
        t.synonyms.some((s) => s.toLowerCase() === key)
    );
    if (dup) continue;

    // Only emit emergent feeling term if it connects multiple items or isn't already covered
    const coveredByAllTerms = entry.items.every((it) =>
      Array.from(termMap.values()).some((t) => t.itemIds.includes(it.id))
    );
    if (coveredByAllTerms && entry.items.length < 2) continue;

    const firstItem = entry.items[0];
    const zone = catById.get(firstItem.categoryId) || categories[0];
    const existing = prevById.get(termId);
    const boardIds = new Set<string>();
    for (const it of entry.items) {
      for (const bid of itemBoardsMap.get(it.id) || []) boardIds.add(bid);
    }

    termMap.set(termId, {
      id: termId,
      name: existing?.name || entry.label,
      description:
        existing?.description ||
        `Emotional resonance recurring across ${entry.items.length} saved ${entry.items.length === 1 ? 'reference' : 'references'}.`,
      synonyms: existing?.synonyms || [],
      zoneId: zone?.id || 'general',
      zoneName: zone?.name || 'General',
      zoneColor: zone?.accentHex || '#475569',
      certification: existing?.certification || 'draft',
      itemIds: entry.items.map((i) => i.id),
      boardIds: Array.from(boardIds),
      confidence: 0.78,
      updatedAt: nowIso,
    });
  }

  // Keep user-created or manually certified custom terms even if items change slightly
  for (const prevTerm of previous?.terms || []) {
    if (!termMap.has(prevTerm.id) && prevTerm.certification === 'certified') {
      const validIds = prevTerm.itemIds.filter((id) => items.some((it) => it.id === id));
      if (validIds.length > 0) {
        termMap.set(prevTerm.id, { ...prevTerm, itemIds: validIds });
      }
    }
  }

  const terms = Array.from(termMap.values()).sort((a, b) => {
    if (a.certification === 'certified' && b.certification !== 'certified') return -1;
    if (b.certification === 'certified' && a.certification !== 'certified') return 1;
    return b.itemIds.length - a.itemIds.length || a.name.localeCompare(b.name);
  });

  // 4. Build Ontology Relations: Term <-> Item (GROUNDED_IN) and Term <-> Term semantic bridges
  const relations: OntologyRelation[] = [];
  const relationKeys = new Set<string>();

  const pushRelation = (rel: OntologyRelation) => {
    const key = `${rel.sourceId}::${rel.targetId}::${rel.relationType}`;
    if (relationKeys.has(key)) return;
    relationKeys.add(key);
    relations.push(rel);
  };

  for (const term of terms) {
    for (const itemId of term.itemIds) {
      const item = items.find((i) => i.id === itemId);
      if (!item) continue;
      const evidence: string[] = [];
      if (item.feeling) evidence.push(`Feeling: "${item.feeling}"`);
      if (item.whySaved) evidence.push(`Reflection: "${item.whySaved}"`);
      else evidence.push('Grounded via visual & keyword profile');

      pushRelation({
        id: `rel-${term.id}-${item.id}`,
        sourceId: term.id,
        targetId: item.id,
        sourceKind: 'term',
        targetKind: 'item',
        relationType: 'GROUNDED_IN',
        label: 'grounded in',
        evidence,
        weight: 0.9,
      });
    }
  }

  // Cross-term relationships: shared items, shared board, or complementary/contrasting mood pairs
  const tokenCache = new Map<string, Set<string>>();
  for (const t of terms) {
    const itemText = t.itemIds
      .map((id) => items.find((it) => it.id === id))
      .filter((it): it is MoodItem => Boolean(it))
      .map((it) => buildItemCorpus(it, catById.get(it.categoryId)))
      .join(' ');
    tokenCache.set(
      t.id,
      new Set(tokenizeSemanticText(`${t.name} ${t.description} ${t.synonyms.join(' ')} ${itemText}`))
    );
  }

  for (let i = 0; i < terms.length; i += 1) {
    for (let j = i + 1; j < terms.length; j += 1) {
      const a = terms[i];
      const b = terms[j];
      const sharedItems = a.itemIds.filter((id) => b.itemIds.includes(id));
      const sharedBoards = a.boardIds.filter((id) => b.boardIds.includes(id));
      const tokensA = tokenCache.get(a.id) || new Set();
      const tokensB = tokenCache.get(b.id) || new Set();
      const sharedTokens = Array.from(tokensA).filter((tok) => tokensB.has(tok));

      // Check existing user connectors between items belonging to term A and term B
      const boardLinks: string[] = [];
      for (const board of boards) {
        for (const conn of board.connectors || []) {
          const aHasFrom = a.itemIds.includes(conn.fromId);
          const bHasTo = b.itemIds.includes(conn.toId);
          const aHasTo = a.itemIds.includes(conn.toId);
          const bHasFrom = b.itemIds.includes(conn.fromId);
          if ((aHasFrom && bHasTo) || (aHasTo && bHasFrom)) {
            boardLinks.push(
              conn.label
                ? `Canvas connector "${conn.label}" on ${board.title}`
                : `Linked directly on board "${board.title}"`
            );
          }
        }
      }

      const isContrastPair =
        (a.zoneName.toLowerCase().includes('quiet') && b.zoneName.toLowerCase().includes('warm')) ||
        (a.zoneName.toLowerCase().includes('warm') && b.zoneName.toLowerCase().includes('quiet')) ||
        (a.zoneName.toLowerCase().includes('melancholic') &&
          b.zoneName.toLowerCase().includes('creative'));

      if (
        sharedItems.length > 0 ||
        sharedTokens.length >= 2 ||
        boardLinks.length > 0 ||
        isContrastPair ||
        (a.zoneId === b.zoneId && sharedBoards.length > 0)
      ) {
        let relationType: OntologyRelationType = 'EVOKES';
        let label = 'evokes';
        if (isContrastPair && sharedItems.length === 0) {
          relationType = 'CONTRASTS_WITH';
          label = 'contrasts with';
        } else if (
          sharedTokens.some((t) =>
            ['amber', 'silver', 'slate', 'light', 'shadow', 'warm', 'blue'].includes(t)
          )
        ) {
          relationType = 'SHARES_PALETTE';
          label = 'shares palette';
        } else if (
          sharedTokens.some((t) => ['tempo', 'pacing', 'rhythm', 'audio', 'slow'].includes(t))
        ) {
          relationType = 'TEMPO_ECHO';
          label = 'echoes tempo';
        } else if (a.zoneId === b.zoneId) {
          relationType = 'ANCHORS_THEME';
          label = 'anchors theme';
        }

        const evidence: string[] = [
          ...boardLinks,
          ...(sharedItems.length > 0
            ? [`Co-grounded across ${sharedItems.length} shared archive reference(s)`]
            : []),
          ...(sharedTokens.length > 0
            ? [`Shared semantic motifs: ${sharedTokens.slice(0, 4).join(', ')}`]
            : []),
          ...(isContrastPair
            ? [`Complementary emotional tension between ${a.zoneName} and ${b.zoneName}`]
            : []),
        ];

        pushRelation({
          id: `rel-${a.id}-${b.id}`,
          sourceId: a.id,
          targetId: b.id,
          sourceKind: 'term',
          targetKind: 'term',
          relationType,
          label,
          evidence,
          weight: Math.min(1, 0.45 + sharedItems.length * 0.2 + sharedTokens.length * 0.08 + boardLinks.length * 0.25),
        });
      }
    }
  }

  return {
    terms,
    relations,
    meta: {
      lastCompiledAt: nowIso,
      engine: 'local',
      itemCount: items.length,
      termCount: terms.length,
      relationCount: relations.length,
    },
  };
}

/**
 * Computes clean, deterministic radial-clustered 2D coordinates for the
 * Auto Ontology Exploration Graph (Term circle nodes + Item rounded-square nodes).
 */
export function computeOntologyGraphLayout(
  ontology: OntologyState,
  items: MoodItem[],
  layer: 'all' | 'semantic' | 'items',
  zoneFilter: string | null = null,
  searchQuery = ''
): { nodes: OntologyGraphNode[]; edges: OntologyRelation[] } {
  const q = searchQuery.trim().toLowerCase();

  const filteredTerms = ontology.terms.filter((t) => {
    if (zoneFilter && t.zoneName !== zoneFilter) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.synonyms.some((s) => s.toLowerCase().includes(q)) ||
      t.zoneName.toLowerCase().includes(q)
    );
  });

  const termIds = new Set(filteredTerms.map((t) => t.id));
  const includedItemIds = new Set<string>();
  if (layer !== 'semantic') {
    for (const t of filteredTerms) {
      for (const id of t.itemIds) includedItemIds.add(id);
    }
    if (filteredTerms.length === 0 || (!zoneFilter && !q)) {
      for (const it of items) includedItemIds.add(it.id);
    }
  }

  const edges = ontology.relations.filter((rel) => {
    if (layer === 'semantic') {
      return (
        rel.sourceKind === 'term' &&
        rel.targetKind === 'term' &&
        termIds.has(rel.sourceId) &&
        termIds.has(rel.targetId)
      );
    }
    if (layer === 'items') {
      return (
        rel.sourceKind === 'item' &&
        rel.targetKind === 'item' &&
        includedItemIds.has(rel.sourceId) &&
        includedItemIds.has(rel.targetId)
      );
    }
    const srcOk =
      rel.sourceKind === 'term' ? termIds.has(rel.sourceId) : includedItemIds.has(rel.sourceId);
    const tgtOk =
      rel.targetKind === 'term' ? termIds.has(rel.targetId) : includedItemIds.has(rel.targetId);
    return srcOk && tgtOk;
  });

  const degreeMap = new Map<string, number>();
  for (const e of edges) {
    degreeMap.set(e.sourceId, (degreeMap.get(e.sourceId) || 0) + 1);
    degreeMap.set(e.targetId, (degreeMap.get(e.targetId) || 0) + 1);
  }

  const nodes: OntologyGraphNode[] = [];
  const termCount = Math.max(1, filteredTerms.length);
  const termRingRadius = layer === 'semantic' ? 210 : 185;

  const termPosMap = new Map<string, { x: number; y: number }>();

  if (layer !== 'items') {
    filteredTerms.forEach((term, idx) => {
      const angle = (idx / termCount) * Math.PI * 2 - Math.PI / 2;
      const x =
        filteredTerms.length === 1 ? 0 : Math.round(Math.cos(angle) * termRingRadius);
      const y =
        filteredTerms.length === 1 ? 0 : Math.round(Math.sin(angle) * termRingRadius * 0.84);
      termPosMap.set(term.id, { x, y });
      const deg = degreeMap.get(term.id) || 0;

      nodes.push({
        id: term.id,
        kind: 'term',
        label: term.name,
        subtitle: `${term.zoneName} · ${term.itemIds.length} ${term.itemIds.length === 1 ? 'item' : 'items'}`,
        description: term.description,
        zoneName: term.zoneName,
        colorHex: term.zoneColor || '#58762d',
        certification: term.certification,
        synonyms: term.synonyms,
        degree: deg,
        x,
        y,
        radius: Math.min(44, Math.max(28, 26 + Math.min(6, term.itemIds.length) * 3)),
      });
    });
  }

  if (layer !== 'semantic') {
    const filteredItems = items.filter((it) => {
      if (!includedItemIds.has(it.id)) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.feeling.toLowerCase().includes(q) ||
        it.whySaved.toLowerCase().includes(q) ||
        filteredTerms.some((t) => t.itemIds.includes(it.id))
      );
    });

    const outerRadius = layer === 'items' ? 210 : 340;
    filteredItems.forEach((item, idx) => {
      // Position item near its primary connected Term, fanned outward cleanly
      const parentTerm = filteredTerms.find((t) => t.itemIds.includes(item.id));
      let x = 0;
      let y = 0;

      if (parentTerm && termPosMap.has(parentTerm.id)) {
        const pPos = termPosMap.get(parentTerm.id)!;
        const baseAngle = Math.atan2(pPos.y, pPos.x);
        const siblings = filteredItems.filter((fi) => parentTerm.itemIds.includes(fi.id));
        const sibIdx = Math.max(0, siblings.findIndex((s) => s.id === item.id));
        const spread = (sibIdx - (siblings.length - 1) / 2) * 0.42;
        const dist = outerRadius + (sibIdx % 2) * 38;
        x = Math.round(Math.cos(baseAngle + spread) * dist);
        y = Math.round(Math.sin(baseAngle + spread) * dist * 0.86);
      } else {
        const angle = (idx / Math.max(1, filteredItems.length)) * Math.PI * 2 - Math.PI / 4;
        x = Math.round(Math.cos(angle) * outerRadius);
        y = Math.round(Math.sin(angle) * outerRadius * 0.84);
      }

      const termColor = parentTerm?.zoneColor || '#4c6bba';
      nodes.push({
        id: item.id,
        kind: 'item',
        label: item.title,
        subtitle: `${item.mediaType} · ${item.feeling || 'Pending reflection'}`,
        description: item.whySaved || item.aiAnalysis || 'Saved without reflection note yet.',
        zoneName: parentTerm?.zoneName || 'Archive',
        colorHex: termColor,
        mediaType: item.mediaType,
        posterOrMediaUrl: item.mediaType === 'image' ? item.mediaUrl : item.posterUrl || undefined,
        synonyms: [],
        degree: degreeMap.get(item.id) || 0,
        x,
        y,
        radius: 26,
      });
    });
  }

  return { nodes, edges };
}

/**
 * Grounded Semantic Query over the Stillhouse Ontology & Archive:
 * Resolves question terms against canonical ontology concepts & synonyms,
 * follows relationships to archive items, and formats transparent grounding steps.
 */
export function queryMoodOntology(
  question: string,
  ontology: OntologyState,
  items: MoodItem[]
): OntologyQueryResult {
  const trimmed = question.trim();
  const qTokens = tokenizeSemanticText(trimmed);
  const qLower = trimmed.toLowerCase();

  const scoredTerms = ontology.terms
    .map((term) => {
      const hay = `${term.name} ${term.description} ${term.synonyms.join(' ')} ${term.zoneName}`.toLowerCase();
      let score = 0;
      if (qLower.includes(term.name.toLowerCase())) score += 5;
      for (const syn of term.synonyms) {
        if (qLower.includes(syn.toLowerCase())) score += 4;
      }
      for (const tok of qTokens) {
        if (hay.includes(tok)) score += 1.5;
      }
      return { term, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const resolvedTerms =
    scoredTerms.length > 0
      ? scoredTerms.slice(0, 4).map((e) => e.term)
      : ontology.terms.slice(0, 3);

  const itemScores = new Map<string, number>();
  for (const term of resolvedTerms) {
    for (const itemId of term.itemIds) {
      itemScores.set(itemId, (itemScores.get(itemId) || 0) + 2);
    }
  }
  for (const item of items) {
    const corpus = `${item.title} ${item.feeling} ${item.whySaved} ${item.aiAnalysis} ${item.mediaType}`.toLowerCase();
    for (const tok of qTokens) {
      if (corpus.includes(tok)) {
        itemScores.set(item.id, (itemScores.get(item.id) || 0) + 1.5);
      }
    }
  }

  const matchedItems = items
    .filter((it) => (itemScores.get(it.id) || 0) > 0)
    .sort((a, b) => (itemScores.get(b.id) || 0) - (itemScores.get(a.id) || 0))
    .slice(0, 6);

  const finalItems = matchedItems.length > 0 ? matchedItems : items.slice(0, 3);

  const steps: OntologyQueryStep[] = [
    {
      title: 'Resolved ontology concepts',
      detail: resolvedTerms.map((t) => `${t.name} (${t.certification})`).join(' · '),
    },
    {
      title: 'Traversed semantic relationships',
      detail: `${ontology.relations.filter((r) => resolvedTerms.some((t) => t.id === r.sourceId || t.id === r.targetId)).length} edges connecting ${finalItems.length} grounded archive references`,
    },
    {
      title: 'Grounded item synthesis',
      detail: finalItems.map((i) => `"${i.title}" [${i.mediaType}]`).join(', '),
    },
  ];

  const termLead = resolvedTerms
    .map((t) => `${t.name} (${t.zoneName})`)
    .join(', ');
  const itemSummaries = finalItems
    .map((it) => `• ${it.title} (${it.mediaType}): ${it.whySaved || it.feeling || 'Quick-saved item'}`)
    .join('\n');

  const answer =
    finalItems.length > 0
      ? `Resolved through ${termLead}.\n\n${itemSummaries}`
      : 'No matching items found yet. Compile the ontology after adding items to your archive.';

  return {
    question: trimmed,
    answer,
    resolvedTerms,
    matchedItemIds: finalItems.map((i) => i.id),
    steps,
    engine: 'local',
  };
}

/**
 * Materializes a selected Ontology Term onto the active spatial mood board:
 * - Creates/updates a CanvasGroup named after the Term
 * - Assigns placed items to that group (or places missing items)
 * - Generates labeled CanvasConnectors between co-grounded items
 */
export function materializeTermOntoBoard(
  term: OntologyTerm,
  board: CanvasBoard,
  ontology: OntologyState
): {
  groups: CanvasGroup[];
  connectors: CanvasConnector[];
  assignedItemIds: string[];
} {
  const existingGroup = board.groups.find(
    (g) => g.id === `ont-${term.id}` || g.name.toLowerCase() === term.name.toLowerCase()
  );
  const groupId = existingGroup?.id || `ont-${term.id}`;
  const groups = existingGroup
    ? board.groups
    : [
        ...board.groups,
        {
          id: groupId,
          name: term.name,
          colorHex: term.zoneColor || '#5E5CE6',
          createdAt: Date.now(),
        },
      ];

  const placedTermItems = term.itemIds.filter((id) => Boolean(board.layouts[id]));
  const existingConnectors = Array.isArray(board.connectors) ? board.connectors : [];
  const nextConnectors = [...existingConnectors];

  for (let i = 0; i < placedTermItems.length - 1; i += 1) {
    const fromId = placedTermItems[i];
    const toId = placedTermItems[i + 1];
    const already = nextConnectors.some(
      (c) =>
        (c.fromId === fromId && c.toId === toId) ||
        (c.fromId === toId && c.toId === fromId)
    );
    if (!already) {
      const relLabel =
        ontology.relations.find((r) => r.sourceId === term.id)?.relationType === 'CONTRASTS_WITH'
          ? 'contrasts'
          : term.name;
      nextConnectors.push({
        id: `conn-ont-${Date.now()}-${i}`,
        fromId,
        toId,
        label: relLabel.slice(0, 28),
        colorHex: term.zoneColor || '#5E5CE6',
        style: 'dashed',
        hasArrow: true,
      });
    }
  }

  return {
    groups,
    connectors: nextConnectors,
    assignedItemIds: placedTermItems,
  };
}
