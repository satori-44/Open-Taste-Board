import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_PREF,
  getContrastForeground,
  normalizeHexColor,
  parseStoredThemePreference,
  resolveThemeTokens,
  THEME_PRESETS,
  toggleLightDarkTheme,
} from './themeLogic';

test('default Alabaster Ink theme resolves clean light surfaces and ink accent', () => {
  const resolved = resolveThemeTokens(DEFAULT_THEME_PREF);
  assert.equal(resolved.preset.id, 'alabaster');
  assert.equal(resolved.isDark, false);
  assert.equal(resolved.preset.bgHex, '#F7F6F3');
  assert.equal(resolved.preset.surfaceHex, '#FFFFFF');
  assert.equal(resolved.accentHex, '#111113');
  assert.equal(resolved.accentFgHex, '#FFFFFF');
});

test('dark theme flips ink accent to bright crisp foreground for contrast', () => {
  const resolved = resolveThemeTokens({ themeId: 'midnight-pine', accentId: 'ink' });
  assert.equal(resolved.isDark, true);
  assert.equal(resolved.preset.bgHex, '#0B110F');
  assert.equal(resolved.accentHex, '#F4F4F5');
  assert.equal(resolved.accentFgHex, '#111113');
});

test('custom accent hex overrides preset and computes contrast foreground', () => {
  assert.equal(normalizeHexColor('ff6b6b'), '#FF6B6B');
  assert.equal(normalizeHexColor('#abc'), '#AABBCC');
  assert.equal(normalizeHexColor('invalid'), null);

  assert.equal(getContrastForeground('#FACC15'), '#111113');
  assert.equal(getContrastForeground('#1E293B'), '#FFFFFF');

  const resolved = resolveThemeTokens({
    themeId: 'warm-linen',
    accentId: 'indigo',
    customAccentHex: '#FACC15',
  });
  assert.equal(resolved.isCustomAccent, true);
  assert.equal(resolved.accentHex, '#FACC15');
  assert.equal(resolved.accentFgHex, '#111113');
});

test('migrates legacy v1 theme storage and validates v2 JSON', () => {
  const fromDark = parseStoredThemePreference(null, 'dark');
  assert.equal(fromDark.themeId, 'obsidian');

  const fromLight = parseStoredThemePreference(null, 'light');
  assert.equal(fromLight.themeId, 'alabaster');
  assert.equal(fromLight.accentId, 'ink');

  const fromValidV2 = parseStoredThemePreference(
    JSON.stringify({ themeId: 'cool-mist', accentId: 'rose', customAccentHex: '#E11D48' }),
    null
  );
  assert.equal(fromValidV2.themeId, 'cool-mist');
  assert.equal(fromValidV2.accentId, 'rose');
  assert.equal(fromValidV2.customAccentHex, '#E11D48');

  const fromCorrupt = parseStoredThemePreference('{bad json', 'light');
  assert.equal(fromCorrupt.themeId, 'alabaster');
});

test('toggleLightDarkTheme switches cleanly between light and dark presets', () => {
  assert.equal(toggleLightDarkTheme('alabaster'), 'obsidian');
  assert.equal(toggleLightDarkTheme('warm-linen'), 'obsidian');
  assert.equal(toggleLightDarkTheme('obsidian'), 'alabaster');
  assert.equal(toggleLightDarkTheme('midnight-pine'), 'alabaster');
  assert.equal(THEME_PRESETS.length, 5);
});
