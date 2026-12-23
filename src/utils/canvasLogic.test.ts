import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultCanvasState,
  clampCardWidth,
  computeCardHeight,
  computeGroupBounds,
  computeSnapAndGuides,
  countActiveFilters,
  createHistory,
  EMPTY_CANVAS_FILTERS,
  findDropTargetGroup,
  fitViewportToBounds,
  getConnectorGeometry,
  getEffectiveCardHeight,
  getItemsInMarquee,
  getNoteColorPreset,
  getNoteFontPreset,
  GROUP_PADDING,
  isDirectVideoUrl,
  matchesCanvasFilters,
  pushHistory,
  redoHistory,
  scaleGroupMembers,
  translateNodes,
  undoHistory,
  wrapTextLines,
} from './canvasLogic';
import type { MoodItem } from '../types/mood';

const sampleItems: MoodItem[] = [
  {
    id: 'a',
    ownerId: 'local',
    title: 'A',
    mediaType: 'image',
    mediaUrl: '/src/assets/images/a.jpg',
    posterUrl: '',
    sourceLabel: 'Test',
    whySaved: 'Light',
    feeling: 'Calm',
    categoryId: 'quiet-wonder',
    aspectRatio: '16:9',
    duration: '',
    aiAnalysis: '',
    transcript: '',
  },
  {
    id: 'b',
    ownerId: 'local',
    title: 'B',
    mediaType: 'video',
    mediaUrl: '/media/rain_window_loop.mp4',
    posterUrl: '',
    sourceLabel: 'Clip',
    whySaved: 'Rain',
    feeling: 'Nostalgic',
    categoryId: 'warm-nostalgia',
    aspectRatio: '16:9',
    duration: '00:06',
    aiAnalysis: '',
    transcript: '',
  },
];

test('clampCardWidth enforces min and max bounds', () => {
  assert.equal(clampCardWidth(40), 120);
  assert.equal(clampCardWidth(1800), 960);
  assert.equal(clampCardWidth(340), 340);
});

test('computeCardHeight and getEffectiveCardHeight honor free height override', () => {
  assert.equal(computeCardHeight(320, '16:9', 'video'), 180);
  assert.equal(computeCardHeight(300, '1:1', 'image'), 300);
  assert.equal(getEffectiveCardHeight({ width: 320, height: 420 }, '16:9', 'image'), 420);
  assert.equal(getEffectiveCardHeight({ width: 320 }, '16:9', 'image'), 180);
});

test('isDirectVideoUrl detects local mp4 and rejects youtube URLs', () => {
  assert.equal(isDirectVideoUrl('/media/rain_window_loop.mp4'), true);
  assert.equal(isDirectVideoUrl('https://cdn.example.com/clip.webm?token=1'), true);
  assert.equal(isDirectVideoUrl('https://www.youtube.com/watch?v=abcDEF12345'), false);
});

test('translateNodes shifts only selected items', () => {
  const start = {
    a: { x: 10, y: 20, width: 200, zIndex: 1, groupId: null },
    b: { x: 100, y: 120, width: 200, zIndex: 2, groupId: null },
  };
  const next = translateNodes(start, ['a'], 50, -10);
  assert.equal(next.a.x, 60);
  assert.equal(next.a.y, 10);
  assert.equal(next.b.x, 100);
  assert.equal(next.b.y, 120);
});

test('computeGroupBounds wraps member items with padding', () => {
  const layouts = {
    a: { x: 0, y: 0, width: 320, zIndex: 1, groupId: 'g1' },
    b: { x: 340, y: 40, width: 320, zIndex: 2, groupId: 'g1' },
  };
  const bounds = computeGroupBounds('g1', sampleItems, layouts);
  assert.ok(bounds);
  assert.equal(bounds.x, -GROUP_PADDING);
  assert.equal(bounds.y, -GROUP_PADDING);
  assert.equal(bounds.width, 660 + GROUP_PADDING * 2);
});

test('scaleGroupMembers proportionally resizes group items and custom heights', () => {
  const layouts = {
    a: { x: 100, y: 100, width: 200, height: 140, zIndex: 1, groupId: 'g1' },
    b: { x: 320, y: 100, width: 200, zIndex: 2, groupId: 'g1' },
  };
  const scaled = scaleGroupMembers('g1', sampleItems, layouts, { x: 100, y: 100 }, 1.5);
  assert.equal(scaled.a.width, 300);
  assert.equal(scaled.a.height, 210);
  assert.equal(scaled.b.width, 300);
  assert.equal(scaled.a.x, 100);
  assert.equal(scaled.b.x, 430);
});

test('getItemsInMarquee selects intersecting items cleanly', () => {
  const layouts = {
    a: { x: 0, y: 0, width: 160, zIndex: 1, groupId: null },
    b: { x: 400, y: 400, width: 160, zIndex: 2, groupId: null },
  };
  assert.deepEqual(getItemsInMarquee({ x: -10, y: -10, width: 100, height: 100 }, sampleItems, layouts), ['a']);
  assert.deepEqual(getItemsInMarquee({ x: 350, y: 350, width: 100, height: 100 }, sampleItems, layouts), ['b']);
});

test('computeSnapAndGuides snaps edges magnetically and falls back to grid', () => {
  const res = computeSnapAndGuides(
    { x: 104, y: 19, width: 200, height: 150 },
    [{ x: 100, y: 200, width: 200, height: 150 }],
    7,
    12
  );
  assert.equal(res.dx, -4);
  assert.ok(res.guides.some((g) => g.orientation === 'vertical' && g.position === 100));
  assert.equal(res.dy, 5); // 19 snaps to 24
});

test('findDropTargetGroup handles drag-into and drag-out-of groups', () => {
  const groups = [{ id: 'g1', bounds: { x: 0, y: 0, width: 300, height: 300 } }];
  assert.equal(findDropTargetGroup({ x: 150, y: 150 }, null, groups), 'g1');
  assert.equal(findDropTargetGroup({ x: 150, y: 150 }, 'g1', groups), undefined);
  assert.equal(findDropTargetGroup({ x: 400, y: 150 }, 'g1', groups), null);
});

test('history stack supports push, undo, and redo cleanly', () => {
  let h = createHistory(1);
  h = pushHistory(h, 2);
  h = pushHistory(h, 3);
  assert.equal(h.present, 3);
  h = undoHistory(h);
  assert.equal(h.present, 2);
  h = undoHistory(h);
  assert.equal(h.present, 1);
  h = redoHistory(h);
  assert.equal(h.present, 2);
  h = pushHistory(h, 4);
  assert.deepEqual(h.future, []);
});

test('buildDefaultCanvasState and fitViewportToBounds yield valid zoom/pan', () => {
  const state = buildDefaultCanvasState(sampleItems);
  assert.ok(state.layouts.a);
  const fit = fitViewportToBounds({ x: -400, y: -200, width: 800, height: 400 }, 1440, 900);
  assert.ok(fit.zoom >= 0.35 && fit.zoom <= 1.25);
});

test('sticky note presets resolve cleanly and wrapTextLines splits paragraphs', () => {
  assert.equal(getNoteColorPreset('lavender').id, 'lavender');
  assert.equal(getNoteColorPreset(undefined).id, 'amber');
  assert.equal(getNoteFontPreset('serif').id, 'serif');
  assert.equal(getNoteFontPreset(undefined).id, 'sans');

  const lines = wrapTextLines('Keep the light calm and airy\nSecond line', 14);
  assert.ok(lines.length >= 3);
  assert.equal(lines[lines.length - 1], 'Second line');
});

test('getConnectorGeometry chooses closest edges and matchesCanvasFilters combines criteria', () => {
  const geoH = getConnectorGeometry(
    { x: 0, y: 0, width: 200, height: 100 },
    { x: 400, y: 0, width: 200, height: 100 }
  );
  assert.equal(geoH.start.x, 200);
  assert.equal(geoH.end.x, 400);
  assert.ok(geoH.svgPath.startsWith('M 200 50 C'));

  const geoV = getConnectorGeometry(
    { x: 0, y: 0, width: 200, height: 100 },
    { x: 0, y: 300, width: 200, height: 100 }
  );
  assert.equal(geoV.start.y, 100);
  assert.equal(geoV.end.y, 300);

  const f = {
    ...EMPTY_CANVAS_FILTERS,
    mediaType: 'video' as const,
    reflectionStatus: 'missing' as const,
  };
  assert.equal(countActiveFilters(f), 2);
  assert.equal(
    matchesCanvasFilters({ categoryId: 'c1', mediaType: 'video', feeling: '', whySaved: '' }, f),
    true
  );
  assert.equal(
    matchesCanvasFilters({ categoryId: 'c1', mediaType: 'video', feeling: 'Calm', whySaved: 'Light' }, f),
    false
  );
});

