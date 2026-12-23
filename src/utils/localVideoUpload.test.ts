import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveTitleFromFilename,
  formatVideoDuration,
  inferAspectRatioFromDimensions,
  isVideoFile,
} from './localVideoUpload.ts';

test('isVideoFile matches MIME types and common video extensions', () => {
  assert.equal(isVideoFile({ type: 'video/mp4', name: 'clip.bin' }), true);
  assert.equal(isVideoFile({ type: 'video/quicktime', name: 'iphone.MOV' }), true);
  assert.equal(isVideoFile({ type: '', name: 'morning_study.webm' }), true);
  assert.equal(isVideoFile({ type: '', name: 'reel.m4v' }), true);
  assert.equal(isVideoFile({ type: 'image/png', name: 'still.png' }), false);
  assert.equal(isVideoFile({ type: 'audio/mpeg', name: 'voice.mp3' }), false);
});

test('formatVideoDuration formats seconds cleanly into MM:SS or H:MM:SS', () => {
  assert.equal(formatVideoDuration(0), '');
  assert.equal(formatVideoDuration(-3), '');
  assert.equal(formatVideoDuration(Number.NaN), '');
  assert.equal(formatVideoDuration(8.4), '00:08');
  assert.equal(formatVideoDuration(24.6), '00:25');
  assert.equal(formatVideoDuration(92), '01:32');
  assert.equal(formatVideoDuration(3665), '1:01:05');
});

test('inferAspectRatioFromDimensions snaps width/height to closest board ratio', () => {
  assert.equal(inferAspectRatioFromDimensions(1920, 1080), '16:9');
  assert.equal(inferAspectRatioFromDimensions(1080, 1920), '9:16');
  assert.equal(inferAspectRatioFromDimensions(1080, 1080), '1:1');
  assert.equal(inferAspectRatioFromDimensions(1600, 1200), '4:3');
  assert.equal(inferAspectRatioFromDimensions(1200, 1600), '3:4');
  assert.equal(inferAspectRatioFromDimensions(1500, 1000), '3:2');
  assert.equal(inferAspectRatioFromDimensions(0, 0), '16:9');
});

test('deriveTitleFromFilename cleans delimiters and extensions', () => {
  assert.equal(deriveTitleFromFilename('rain_window-study_01.mp4'), 'rain window study 01');
  assert.equal(deriveTitleFromFilename('   .mp4'), 'Local Video');
});
