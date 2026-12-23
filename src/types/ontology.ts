export type CertificationStatus = 'draft' | 'certified' | 'needs-review';

export type OntologyRelationType =
  | 'EVOKES'
  | 'SHARES_PALETTE'
  | 'CONTRASTS_WITH'
  | 'ANCHORS_THEME'
  | 'TEMPO_ECHO'
  | 'GROUNDED_IN';

export interface OntologyTerm {
  id: string;
  name: string;
  description: string;
  synonyms: string[];
  zoneId: string;
  zoneName: string;
  zoneColor: string;
  certification: CertificationStatus;
  itemIds: string[];
  boardIds: string[];
  confidence: number;
  updatedAt: string;
}

export interface OntologyRelation {
  id: string;
  sourceId: string;
  targetId: string;
  sourceKind: 'term' | 'item';
  targetKind: 'term' | 'item';
  relationType: OntologyRelationType;
  label: string;
  evidence: string[];
  weight: number;
}

export interface OntologyCompilationMeta {
  lastCompiledAt: string | null;
  engine: 'local' | 'gemini';
  itemCount: number;
  termCount: number;
  relationCount: number;
}

export interface OntologyState {
  terms: OntologyTerm[];
  relations: OntologyRelation[];
  meta: OntologyCompilationMeta;
}

export interface OntologyGraphNode {
  id: string;
  kind: 'term' | 'item';
  label: string;
  subtitle: string;
  description: string;
  zoneName: string;
  colorHex: string;
  certification?: CertificationStatus;
  mediaType?: 'image' | 'video' | 'audio';
  posterOrMediaUrl?: string;
  synonyms: string[];
  degree: number;
  x: number;
  y: number;
  radius: number;
}

export interface OntologyQueryStep {
  title: string;
  detail: string;
}

export interface OntologyQueryResult {
  question: string;
  answer: string;
  resolvedTerms: OntologyTerm[];
  matchedItemIds: string[];
  steps: OntologyQueryStep[];
  engine: 'local' | 'gemini';
}
