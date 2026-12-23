import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDownloadProxyUrl,
  inferVideoExtension,
  isDirectDownloadableMediaUrl,
  parseGalleryPreferences,
  sanitizeDownloadFilename,
} from './deviceGalleryDownload';

test('sanitizeDownloadFilename produces clean gallery-safe filenames', () => {
  assert.equal(
    sanitizeDownloadFilename('Twilight Street Through Rain Glass!', 'mp4'),
    'twilight-street-through-rain-glass.mp4'
  );
  assert.equal(sanitizeDownloadFilename('   ', 'MOV'), 'stillhouse-video.mov');
});

test('inferVideoExtension and isDirectDownloadableMediaUrl distinguish direct videos from pages', () => {
  assert.equal(inferVideoExtension('/media/coastal/dusk_horizon_loop.mp4'), 'mp4');
  assert.equal(inferVideoExtension('https://cdn.example.com/clip.webm?token=123'), 'webm');
  assert.equal(inferVideoExtension('blob:http://localhost:3000/abc', 'video/quicktime'), 'mov');

  assert.equal(isDirectDownloadableMediaUrl('/media/rain_window_loop.mp4'), true);
  assert.equal(isDirectDownloadableMediaUrl('blob:http://localhost:3000/123'), true);
  assert.equal(isDirectDownloadableMediaUrl('https://cdn.example.com/reel.mp4?v=1'), true);
  assert.equal(isDirectDownloadableMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), false);
  assert.equal(isDirectDownloadableMediaUrl('https://www.tiktok.com/@user/video/123'), false);
});

test('parseGalleryPreferences and buildDownloadProxyUrl handle persistence safely', () => {
  assert.deepEqual(parseGalleryPreferences(null), {
    autoSaveToDevice: false,
    preferMobileShareSheet: true,
  });
  assert.deepEqual(
    parseGalleryPreferences(JSON.stringify({ autoSaveToDevice: true, preferMobileShareSheet: false })),
    {
      autoSaveToDevice: true,
      preferMobileShareSheet: false,
    }
  );

  const proxy = buildDownloadProxyUrl('https://cdn.example.com/clip.mp4', 'clip.mp4');
  assert.equal(
    proxy,
    '/api/media/download?url=https%3A%2F%2Fcdn.example.com%2Fclip.mp4&filename=clip.mp4'
  );
});
