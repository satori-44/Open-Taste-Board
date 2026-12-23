import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTapPitchMultiplier,
  DEFAULT_FEEL_SETTINGS,
  getVibrationPattern,
  isTactileKind,
  parseFeelSettings,
  pickSfxUrlForKind,
  TACTILE_SFX_URLS,
  TACTILE_SYNTH_SPECS,
} from './tactileFeedback.ts';

test('parseFeelSettings falls back cleanly on null or malformed JSON', () => {
  assert.deepEqual(parseFeelSettings(null), DEFAULT_FEEL_SETTINGS);
  assert.deepEqual(parseFeelSettings('{invalid'), DEFAULT_FEEL_SETTINGS);
  assert.deepEqual(
    parseFeelSettings(JSON.stringify({ soundEnabled: false, hapticsEnabled: true })),
    { soundEnabled: false, hapticsEnabled: true }
  );
  assert.deepEqual(
    parseFeelSettings(JSON.stringify({ soundEnabled: true })),
    { soundEnabled: true, hapticsEnabled: true }
  );
});

test('getVibrationPattern returns distinct crisp tactile pulses for every feedback kind', () => {
  assert.equal(getVibrationPattern('snap'), 6);
  assert.equal(getVibrationPattern('tap'), 8);
  assert.equal(getVibrationPattern('pop'), 12);
  assert.deepEqual(getVibrationPattern('success'), [10, 26, 16]);
  assert.deepEqual(getVibrationPattern('delete'), [14, 24]);
});

test('computeTapPitchMultiplier keeps pitch jitter subtly within +/- 4%', () => {
  assert.equal(computeTapPitchMultiplier(0), 0.96);
  assert.equal(computeTapPitchMultiplier(0.5), 1);
  assert.ok(Math.abs(computeTapPitchMultiplier(1) - 1.04) < 1e-9);
  assert.equal(computeTapPitchMultiplier(-5), 0.96);
  assert.ok(Math.abs(computeTapPitchMultiplier(99) - 1.04) < 1e-9);
});

test('TACTILE_SYNTH_SPECS and TACTILE_SFX_URLS cover all tactile kinds', () => {
  for (const kind of ['tap', 'pop', 'snap', 'success', 'delete'] as const) {
    assert.equal(isTactileKind(kind), true);
    const spec = TACTILE_SYNTH_SPECS[kind];
    assert.ok(spec.durationSec > 0 && spec.durationSec <= 0.2);
    assert.ok(spec.gain > 0 && spec.gain <= 0.2);
    assert.ok(spec.freqStart > 0 && spec.freqEnd > 0);
    assert.ok(TACTILE_SFX_URLS[kind].length >= 1);
    assert.ok(pickSfxUrlForKind(kind, 0.2).startsWith('/sfx/'));
  }
  assert.equal(pickSfxUrlForKind('tap', 0.1), '/sfx/tap.mp3');
  assert.equal(pickSfxUrlForKind('tap', 0.9), '/sfx/tap2.mp3');
  assert.equal(isTactileKind('unknown'), false);
});
