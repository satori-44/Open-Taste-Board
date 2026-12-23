import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addFeelingComment,
  arrangeFeedVideos,
  buildArchiveVideoEntry,
  buildFolderBreakdown,
  buildLocalFolderEntry,
  DEFAULT_FEED_ENGAGEMENT,
  deleteFeelingComment,
  markVideoDeleted,
  mergeFeedEntries,
  parseFeedEngagementState,
  restoreDeletedVideo,
  toggleFeedLike,
} from './videoFeedLogic';
import type { MoodItem } from '../types/mood';

test('buildLocalFolderEntry extracts folder path and natural filename sorting works', () => {
  const f10 = buildLocalFolderEntry(
    { name: 'clip_10.mp4', webkitRelativePath: 'Vacation/Day 2/clip_10.mp4', size: 2048, lastModified: 100 },
    'blob:10'
  );
  const f2 = buildLocalFolderEntry(
    { name: 'clip_2.mp4', webkitRelativePath: 'Vacation/Day 2/clip_2.mp4', size: 1024, lastModified: 200 },
    'blob:2'
  );
  const f1 = buildLocalFolderEntry(
    { name: 'intro.mp4', webkitRelativePath: 'Vacation/Day 1/intro.mp4', size: 512, lastModified: 300 },
    'blob:1'
  );

  assert.equal(f10.folderPath, 'Vacation / Day 2');
  assert.equal(f2.title, 'clip 2');

  const arranged = arrangeFeedVideos([f10, f2, f1], DEFAULT_FEED_ENGAGEMENT);
  assert.deepEqual(
    arranged.map((v) => v.fileName),
    ['intro.mp4', 'clip_2.mp4', 'clip_10.mp4']
  );

  const breakdown = buildFolderBreakdown(arranged, []);
  assert.deepEqual(breakdown, [
    { folder: 'Vacation / Day 1', count: 1 },
    { folder: 'Vacation / Day 2', count: 2 },
  ]);
});

test('like, feeling comment, filter, and delete/restore state transitions work cleanly', () => {
  const v1 = buildLocalFolderEntry(
    { name: 'morning.mp4', webkitRelativePath: 'Reels/morning.mp4', size: 100, lastModified: 100 },
    'blob:a'
  );
  const v2 = buildLocalFolderEntry(
    { name: 'night.mp4', webkitRelativePath: 'Reels/night.mp4', size: 200, lastModified: 200 },
    'blob:b'
  );

  let state = toggleFeedLike(DEFAULT_FEED_ENGAGEMENT, v2.key);
  assert.equal(state.likedKeys.includes(v2.key), true);

  state = addFeelingComment(state, v1.key, {
    feelingTag: 'Nostalgic Warmth',
    intensity: 4,
    text: 'Reminds me of quiet early-morning train rides.',
  });
  assert.equal(state.commentsByKey[v1.key].length, 1);
  assert.equal(state.commentsByKey[v1.key][0].intensity, 4);

  // Liked filter only shows v2
  const likedOnly = arrangeFeedVideos([v1, v2], { ...state, filterMode: 'liked' });
  assert.deepEqual(likedOnly.map((v) => v.key), [v2.key]);

  // Unreflected filter only shows v2 (v1 already has a feeling comment)
  const unreflectedOnly = arrangeFeedVideos([v1, v2], { ...state, filterMode: 'unreflected' });
  assert.deepEqual(unreflectedOnly.map((v) => v.key), [v2.key]);

  // Delete v1 and restore v1
  state = markVideoDeleted(state, v1.key);
  assert.equal(arrangeFeedVideos([v1, v2], state).length, 1);
  state = restoreDeletedVideo(state, v1.key);
  assert.equal(arrangeFeedVideos([v1, v2], state).length, 2);

  // Delete comment
  const commentId = state.commentsByKey[v1.key][0].id;
  state = deleteFeelingComment(state, v1.key, commentId);
  assert.equal(state.commentsByKey[v1.key].length, 0);
});

test('mergeFeedEntries deduplicates archive and workspace sources cleanly', () => {
  const archiveItem: MoodItem = {
    id: 'seed-rain-window',
    ownerId: 'local',
    title: 'Twilight Street Through Rain Glass',
    mediaType: 'video',
    mediaUrl: '/media/rain_window_loop.mp4',
    posterUrl: '',
    sourceLabel: 'Film Reference',
    whySaved: 'Warm headlights through rain.',
    feeling: 'Nostalgic Warmth',
    categoryId: 'warm-nostalgia',
    aspectRatio: '16:9',
    duration: '01:18',
    aiAnalysis: '',
    transcript: '',
  };

  const merged = mergeFeedEntries(
    [],
    [
      {
        key: 'ws:rain_window_loop.mp4',
        id: 'ws-rain',
        title: 'rain window loop',
        src: '/media/rain_window_loop.mp4',
        posterUrl: '',
        folderPath: 'Media Folder',
        relativePath: 'rain_window_loop.mp4',
        fileName: 'rain_window_loop.mp4',
        duration: '00:04',
        aspectRatio: '16:9',
        sizeBytes: 341000,
        lastModified: 1,
        source: 'workspace-folder',
      },
      {
        key: 'ws:coastal/dusk_horizon_loop.mp4',
        id: 'ws-dusk',
        title: 'dusk horizon loop',
        src: '/media/coastal/dusk_horizon_loop.mp4',
        posterUrl: '',
        folderPath: 'coastal',
        relativePath: 'coastal/dusk_horizon_loop.mp4',
        fileName: 'dusk_horizon_loop.mp4',
        duration: '00:04',
        aspectRatio: '9:16',
        sizeBytes: 106000,
        lastModified: 2,
        source: 'workspace-folder',
      },
    ],
    [archiveItem]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].archiveItemId, 'seed-rain-window');
  assert.equal(buildArchiveVideoEntry(archiveItem).archiveItemId, 'seed-rain-window');

  const reparsed = parseFeedEngagementState(JSON.stringify({ sortMode: 'invalid', likedKeys: ['a'] }));
  assert.equal(reparsed.sortMode, 'folder-asc');
  assert.deepEqual(reparsed.likedKeys, ['a']);
});
