import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampZoom,
  detectMediaFromUrl,
  extractYouTubeId,
  filterMoodItems,
  formatZoomPercent,
  getSourceDisplayInfo,
  isSafeMediaUrl,
  needsReflectionNote,
  stepZoom,
  suggestCategoryFromReflection,
  validateCategoryDraft,
  validateMoodItemDraft,
} from './moodLogic';
import type { MoodCategory, MoodItem } from '../types/mood';

const categories: MoodCategory[] = [
  {
    id: 'quiet-wonder',
    ownerId: 'u1',
    name: 'Quiet Wonder',
    description: 'Still light, architecture, calm air',
    feelingKeywords: 'calm, serene, architectural, stillness, awe, light, concrete',
    accentHex: '#2563EB',
  },
  {
    id: 'warm-nostalgia',
    ownerId: 'u1',
    name: 'Warm Nostalgia',
    description: 'Rain, evenings, tape hiss, old cinema',
    feelingKeywords: 'nostalgic, rain, evening, memory, analog, warm, twilight',
    accentHex: '#B45309',
  },
  {
    id: 'raw-energy',
    ownerId: 'u1',
    name: 'Raw Energy',
    description: 'Motion, bold color, momentum',
    feelingKeywords: 'energy, fast, electric, street, kinetic, pulse, bold',
    accentHex: '#DC2626',
  },
];

const items: MoodItem[] = [
  {
    id: 'i1',
    ownerId: 'u1',
    title: 'Concrete Stairwell Light',
    mediaType: 'image',
    mediaUrl: '/src/assets/images/test.jpg',
    posterUrl: '',
    sourceLabel: 'Camera Roll',
    whySaved: 'Love the diagonal shadow across raw concrete.',
    feeling: 'Quiet wonder and stillness',
    categoryId: 'quiet-wonder',
    aspectRatio: '3:4',
    duration: '',
    aiAnalysis: '',
    transcript: '',
  },
  {
    id: 'i2',
    ownerId: 'u1',
    title: 'Rain Window Reel',
    mediaType: 'video',
    mediaUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    posterUrl: '',
    sourceLabel: 'YouTube',
    whySaved: 'Reminds me of late autumn train rides.',
    feeling: 'Warm nostalgic memory',
    categoryId: 'warm-nostalgia',
    aspectRatio: '16:9',
    duration: '01:24',
    aiAnalysis: '',
    transcript: '',
  },
  {
    id: 'i3',
    ownerId: 'u1',
    title: 'Tape Loop Sketch',
    mediaType: 'audio',
    mediaUrl: 'https://example.com/loop.mp3',
    posterUrl: '',
    sourceLabel: 'Studio',
    whySaved: 'Texture for calm writing mornings.',
    feeling: 'Calm grounded focus',
    categoryId: 'quiet-wonder',
    aspectRatio: '4:3',
    duration: '00:48',
    aiAnalysis: '',
    transcript: 'Soft analog hiss in the background.',
  },
];

test('zoom math clamps and steps reliably', () => {
  assert.equal(clampZoom(5, 0.5, 4), 4);
  assert.equal(clampZoom(0.1, 0.5, 4), 0.5);
  assert.equal(stepZoom(1, 'in', 0.25, 0.5, 2), 1.25);
  assert.equal(stepZoom(0.5, 'out', 0.25, 0.5, 2), 0.5);
  assert.equal(formatZoomPercent(1.5), '150%');
});

test('detects YouTube, Instagram Reel, TikTok, image, and audio URLs accurately', () => {
  assert.equal(extractYouTubeId('https://youtu.be/abcDEF12345'), 'abcDEF12345');
  assert.equal(detectMediaFromUrl('https://www.youtube.com/shorts/abcDEF12345').mediaType, 'video');
  assert.equal(detectMediaFromUrl('https://www.youtube.com/shorts/abcDEF12345').aspectRatio, '9:16');
  assert.equal(detectMediaFromUrl('https://www.instagram.com/reel/Cx12345/').mediaType, 'video');
  assert.equal(detectMediaFromUrl('https://www.tiktok.com/@creator/video/987654').mediaType, 'video');
  assert.equal(detectMediaFromUrl('https://example.com/photo/dune-light.jpg').mediaType, 'image');
  assert.equal(detectMediaFromUrl('https://example.com/track/ocean-rain.mp3').mediaType, 'audio');
});

test('isSafeMediaUrl rejects javascript: URLs and allows https / local assets', () => {
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('https://example.com/img.png'), true);
  assert.equal(isSafeMediaUrl('/src/assets/images/sample.jpg'), true);
});

test('suggestCategoryFromReflection matches emotion and whySaved keywords', () => {
  assert.equal(
    suggestCategoryFromReflection('Warm twilight rain on the window reminded me of childhood', 'nostalgic memory', categories),
    'warm-nostalgia'
  );
  assert.equal(
    suggestCategoryFromReflection('The kinetic street footage gives me momentum', 'bold electric energy', categories),
    'raw-energy'
  );
});

test('filterMoodItems filters by section, category, and search query', () => {
  assert.equal(filterMoodItems(items, 'video', null, '').length, 1);
  assert.equal(filterMoodItems(items, 'audio', null, 'analog').length, 1);
  assert.equal(filterMoodItems(items, 'board', 'quiet-wonder', '').length, 2);
  assert.equal(filterMoodItems(items, 'image', 'warm-nostalgia', '').length, 0);
});

test('validation rejects missing reflection, missing feeling, unsafe URLs, and invalid hex', () => {
  assert.ok(
    validateMoodItemDraft({
      title: 'Test',
      mediaUrl: 'https://example.com/a.jpg',
      whySaved: '',
      feeling: 'Calm',
      categoryId: 'quiet-wonder',
      mediaType: 'image',
    })
  );
  assert.ok(
    validateMoodItemDraft({
      title: 'Test',
      mediaUrl: 'javascript:alert(1)',
      whySaved: 'Because',
      feeling: 'Calm',
      categoryId: 'quiet-wonder',
      mediaType: 'image',
    })
  );
  assert.equal(
    validateMoodItemDraft({
      title: 'Stairwell',
      mediaUrl: 'https://example.com/a.jpg',
      whySaved: 'Light geometry',
      feeling: 'Quiet wonder',
      categoryId: 'quiet-wonder',
      mediaType: 'image',
    }),
    null
  );
  assert.ok(
    validateCategoryDraft({
      name: 'Valid',
      description: 'Desc',
      feelingKeywords: 'calm',
      accentHex: 'blue',
    })
  );
  assert.equal(
    validateCategoryDraft({
      name: 'Valid',
      description: 'Desc',
      feelingKeywords: 'calm',
      accentHex: '#2563EB',
    }),
    null
  );
});

test('getSourceDisplayInfo parses external links, local assets, and synth notes', () => {
  const ext = getSourceDisplayInfo({
    mediaUrl: 'https://www.youtube.com/watch?v=abcDEF12345',
    sourceLabel: 'YouTube',
    mediaType: 'video',
  });
  assert.equal(ext.isExternal, true);
  assert.equal(ext.hostname, 'youtube.com');
  assert.equal(ext.href, 'https://www.youtube.com/watch?v=abcDEF12345');

  const local = getSourceDisplayInfo({
    mediaUrl: '/media/rain_window_loop.mp4',
    sourceLabel: 'Film Reference',
    mediaType: 'video',
  });
  assert.equal(local.isExternal, false);
  assert.equal(local.isLocalAsset, true);
  assert.equal(local.href, '/media/rain_window_loop.mp4');

  const synth = getSourceDisplayInfo({
    mediaUrl: 'synth:warm-tape-drone',
    sourceLabel: 'Audio Sketch',
    mediaType: 'audio',
  });
  assert.equal(synth.isExternal, false);
  assert.equal(synth.href, null);

  assert.equal(needsReflectionNote({ whySaved: '', feeling: '' }), true);
  assert.equal(needsReflectionNote({ whySaved: 'Pending reflection', feeling: 'Unsorted' }), true);
  assert.equal(needsReflectionNote({ whySaved: 'Quiet light', feeling: 'Calm' }), false);
});

