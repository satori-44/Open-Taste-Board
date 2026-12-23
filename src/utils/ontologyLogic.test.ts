import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CATEGORIES, SEED_ITEMS } from '../data/seedItems.ts';
import { buildDefaultBoard } from './canvasLogic.ts';
import {
  compileMoodOntology,
  computeOntologyGraphLayout,
  materializeTermOntoBoard,
  queryMoodOntology,
} from './ontologyLogic.ts';

test('compileMoodOntology extracts concepts, preserves certifications, and builds grounded relations', () => {
  const board = buildDefaultBoard(SEED_ITEMS);
  const compiled = compileMoodOntology(SEED_ITEMS, DEFAULT_CATEGORIES, [board]);

  assert.ok(compiled.terms.length >= 4);
  assert.ok(compiled.relations.length >= compiled.terms.length);
  assert.equal(compiled.meta.itemCount, SEED_ITEMS.length);

  // Certifying a term should survive recompilation
  const targetTerm = compiled.terms[0];
  const edited = {
    ...compiled,
    terms: compiled.terms.map((t) =>
      t.id === targetTerm.id
        ? { ...t, certification: 'certified' as const, description: 'Curator-verified concept.' }
        : t
    ),
  };

  const recompiled = compileMoodOntology(SEED_ITEMS, DEFAULT_CATEGORIES, [board], edited);
  const preserved = recompiled.terms.find((t) => t.id === targetTerm.id);
  assert.ok(preserved);
  assert.equal(preserved.certification, 'certified');
  assert.equal(preserved.description, 'Curator-verified concept.');
});

test('computeOntologyGraphLayout filters cleanly across all, semantic, and item layers', () => {
  const board = buildDefaultBoard(SEED_ITEMS);
  const ontology = compileMoodOntology(SEED_ITEMS, DEFAULT_CATEGORIES, [board]);

  const allGraph = computeOntologyGraphLayout(ontology, SEED_ITEMS, 'all');
  assert.ok(allGraph.nodes.some((n) => n.kind === 'term'));
  assert.ok(allGraph.nodes.some((n) => n.kind === 'item'));
  assert.ok(allGraph.edges.length > 0);

  const semanticOnly = computeOntologyGraphLayout(ontology, SEED_ITEMS, 'semantic');
  assert.ok(semanticOnly.nodes.every((n) => n.kind === 'term'));
  assert.ok(semanticOnly.edges.every((e) => e.sourceKind === 'term' && e.targetKind === 'term'));

  const searched = computeOntologyGraphLayout(ontology, SEED_ITEMS, 'all', null, 'concrete');
  assert.ok(searched.nodes.length >= 1);
  assert.ok(searched.nodes.length < allGraph.nodes.length);
});

test('queryMoodOntology resolves relevant concepts, steps, and grounded archive items', () => {
  const board = buildDefaultBoard(SEED_ITEMS);
  const ontology = compileMoodOntology(SEED_ITEMS, DEFAULT_CATEGORIES, [board]);

  const result = queryMoodOntology('Which items capture concrete light and quiet wonder?', ontology, SEED_ITEMS);
  assert.ok(result.resolvedTerms.length >= 1);
  assert.ok(result.matchedItemIds.includes('seed-stairwell-light'));
  assert.equal(result.steps.length, 3);
  assert.ok(result.answer.length > 10);
});

test('materializeTermOntoBoard creates a concept group and connectors on the active board', () => {
  const board = buildDefaultBoard(SEED_ITEMS);
  const ontology = compileMoodOntology(SEED_ITEMS, DEFAULT_CATEGORIES, [board]);
  const multiItemTerm = ontology.terms.find((t) => t.itemIds.length >= 2) || ontology.terms[0];

  const materialized = materializeTermOntoBoard(multiItemTerm, board, ontology);
  assert.ok(materialized.groups.some((g) => g.name === multiItemTerm.name));
  if (materialized.assignedItemIds.length >= 2) {
    assert.ok(materialized.connectors.length >= 1);
  }
});
