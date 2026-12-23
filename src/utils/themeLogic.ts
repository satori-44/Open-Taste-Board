export type ThemePresetId =
  | 'alabaster'
  | 'warm-linen'
  | 'cool-mist'
  | 'obsidian'
  | 'midnight-pine';

export type AccentColorId =
  | 'ink'
  | 'indigo'
  | 'cobalt'
  | 'rose'
  | 'sage'
  | 'amber';

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  shortName: string;
  isDark: boolean;
  bgHex: string;
  surfaceHex: string;
  mutedSurfaceHex: string;
  glassCss: string;
  borderCss: string;
  textHex: string;
  mutedTextHex: string;
  dotColorCss: string;
  cardPlaceholderBg: string;
}

export interface AccentPreset {
  id: AccentColorId;
  name: string;
  lightHex: string;
  lightFgHex: string;
  darkHex: string;
  darkFgHex: string;
}

export interface ThemePreference {
  themeId: ThemePresetId;
  accentId: AccentColorId;
  customAccentHex?: string | null;
}

export interface ResolvedThemeTokens {
  preset: ThemePreset;
  accentId: AccentColorId;
  isCustomAccent: boolean;
  isDark: boolean;
  accentHex: string;
  accentFgHex: string;
  accentSoftCss: string;
  glowCss: string;
}

export const DEFAULT_THEME_PREF: ThemePreference = {
  themeId: 'alabaster',
  accentId: 'ink',
  customAccentHex: null,
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'alabaster',
    name: 'Alabaster Ink',
    shortName: 'Alabaster',
    isDark: false,
    bgHex: '#F7F6F3',
    surfaceHex: '#FFFFFF',
    mutedSurfaceHex: '#EFECE6',
    glassCss: 'rgba(255, 255, 255, 0.92)',
    borderCss: 'rgba(17, 17, 19, 0.085)',
    textHex: '#111113',
    mutedTextHex: '#6E6E77',
    dotColorCss: 'rgba(17, 17, 19, 0.12)',
    cardPlaceholderBg: '#ECEAE4',
  },
  {
    id: 'warm-linen',
    name: 'Warm Linen',
    shortName: 'Linen',
    isDark: false,
    bgHex: '#F3EFE7',
    surfaceHex: '#FBF9F5',
    mutedSurfaceHex: '#EAE3D6',
    glassCss: 'rgba(251, 249, 245, 0.92)',
    borderCss: 'rgba(35, 30, 26, 0.09)',
    textHex: '#231E1A',
    mutedTextHex: '#756B61',
    dotColorCss: 'rgba(35, 30, 26, 0.13)',
    cardPlaceholderBg: '#E7E0D3',
  },
  {
    id: 'cool-mist',
    name: 'Cool Mist',
    shortName: 'Mist',
    isDark: false,
    bgHex: '#F2F4F8',
    surfaceHex: '#FFFFFF',
    mutedSurfaceHex: '#E7EBF2',
    glassCss: 'rgba(255, 255, 255, 0.91)',
    borderCss: 'rgba(19, 23, 34, 0.09)',
    textHex: '#131722',
    mutedTextHex: '#647084',
    dotColorCss: 'rgba(19, 23, 34, 0.13)',
    cardPlaceholderBg: '#E5E9F0',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Night',
    shortName: 'Obsidian',
    isDark: true,
    bgHex: '#0B0B0F',
    surfaceHex: '#16161D',
    mutedSurfaceHex: '#1E1E27',
    glassCss: 'rgba(22, 22, 29, 0.88)',
    borderCss: 'rgba(255, 255, 255, 0.1)',
    textHex: '#F4F4F5',
    mutedTextHex: '#A1A1AA',
    dotColorCss: 'rgba(210, 215, 242, 0.15)',
    cardPlaceholderBg: '#1E1E28',
  },
  {
    id: 'midnight-pine',
    name: 'Midnight Pine',
    shortName: 'Pine',
    isDark: true,
    bgHex: '#0B110F',
    surfaceHex: '#131C19',
    mutedSurfaceHex: '#1B2723',
    glassCss: 'rgba(19, 28, 25, 0.89)',
    borderCss: 'rgba(236, 253, 245, 0.11)',
    textHex: '#ECFDF5',
    mutedTextHex: '#8AA89E',
    dotColorCss: 'rgba(167, 243, 208, 0.14)',
    cardPlaceholderBg: '#17231F',
  },
];

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'ink',
    name: 'Ink',
    lightHex: '#111113',
    lightFgHex: '#FFFFFF',
    darkHex: '#F4F4F5',
    darkFgHex: '#111113',
  },
  {
    id: 'indigo',
    name: 'Indigo',
    lightHex: '#5E5CE6',
    lightFgHex: '#FFFFFF',
    darkHex: '#7B78FF',
    darkFgHex: '#FFFFFF',
  },
  {
    id: 'cobalt',
    name: 'Cobalt',
    lightHex: '#2563EB',
    lightFgHex: '#FFFFFF',
    darkHex: '#60A5FA',
    darkFgHex: '#0B111E',
  },
  {
    id: 'rose',
    name: 'Rose',
    lightHex: '#E11D48',
    lightFgHex: '#FFFFFF',
    darkHex: '#FB7185',
    darkFgHex: '#1A070D',
  },
  {
    id: 'sage',
    name: 'Sage',
    lightHex: '#0D9488',
    lightFgHex: '#FFFFFF',
    darkHex: '#2DD4BF',
    darkFgHex: '#071B18',
  },
  {
    id: 'amber',
    name: 'Amber',
    lightHex: '#D97706',
    lightFgHex: '#FFFFFF',
    darkHex: '#FBBF24',
    darkFgHex: '#1C1202',
  },
];

export function normalizeHexColor(input: string | null | undefined): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  const six = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (six) return `#${six[1].toUpperCase()}`;
  const three = /^#?([0-9a-fA-F]{3})$/.exec(trimmed);
  if (three) {
    const [r, g, b] = three[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const norm = normalizeHexColor(hex);
  if (!norm) return null;
  const n = parseInt(norm.slice(1), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

/**
 * Returns WCAG-contrast-safe foreground ('#111113' or '#FFFFFF') for any hex background.
 */
export function getContrastForeground(hex: string): '#111113' | '#FFFFFF' {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#FFFFFF';
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
  return lum > 0.36 ? '#111113' : '#FFFFFF';
}

export function getThemePreset(id: string | null | undefined): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) || THEME_PRESETS[0];
}

export function getAccentPreset(id: string | null | undefined): AccentPreset {
  return ACCENT_PRESETS.find((a) => a.id === id) || ACCENT_PRESETS[0];
}

export function resolveThemeTokens(pref: Partial<ThemePreference> | null | undefined): ResolvedThemeTokens {
  const preset = getThemePreset(pref?.themeId);
  const accentPreset = getAccentPreset(pref?.accentId);
  const validCustom = normalizeHexColor(pref?.customAccentHex);

  const isCustomAccent = Boolean(validCustom);
  const accentHex = validCustom
    ? validCustom
    : preset.isDark
    ? accentPreset.darkHex
    : accentPreset.lightHex;

  const accentFgHex = validCustom
    ? getContrastForeground(validCustom)
    : preset.isDark
    ? accentPreset.darkFgHex
    : accentPreset.lightFgHex;

  const rgb = hexToRgb(accentHex) || { r: 17, g: 17, b: 19 };
  const softAlpha = preset.isDark ? 0.18 : 0.1;
  const glowAlpha = preset.isDark ? 0.1 : 0.045;

  return {
    preset,
    accentId: accentPreset.id,
    isCustomAccent,
    isDark: preset.isDark,
    accentHex,
    accentFgHex,
    accentSoftCss: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${softAlpha})`,
    glowCss: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${glowAlpha})`,
  };
}

export function parseStoredThemePreference(
  rawV2: string | null,
  legacyV1: string | null
): ThemePreference {
  if (rawV2) {
    try {
      const parsed = JSON.parse(rawV2) as Partial<ThemePreference>;
      if (parsed && typeof parsed === 'object') {
        const themeId = THEME_PRESETS.some((t) => t.id === parsed.themeId)
          ? (parsed.themeId as ThemePresetId)
          : DEFAULT_THEME_PREF.themeId;
        const accentId = ACCENT_PRESETS.some((a) => a.id === parsed.accentId)
          ? (parsed.accentId as AccentColorId)
          : DEFAULT_THEME_PREF.accentId;
        const customAccentHex = normalizeHexColor(parsed.customAccentHex);
        return { themeId, accentId, customAccentHex };
      }
    } catch {
      // ignore malformed JSON
    }
  }

  if (legacyV1 === 'dark') {
    return { themeId: 'obsidian', accentId: 'indigo', customAccentHex: null };
  }
  return { ...DEFAULT_THEME_PREF };
}

export function toggleLightDarkTheme(currentId: ThemePresetId): ThemePresetId {
  const current = getThemePreset(currentId);
  if (current.isDark) {
    return 'alabaster';
  }
  return 'obsidian';
}

export function applyThemeCssVars(root: HTMLElement, resolved: ResolvedThemeTokens): void {
  const { preset, accentHex, accentFgHex, accentSoftCss, glowCss, isDark } = resolved;
  root.classList.toggle('dark', isDark);
  root.dataset.theme = preset.id;
  root.dataset.accent = resolved.isCustomAccent ? 'custom' : resolved.accentId;
  root.style.setProperty('--sh-bg', preset.bgHex);
  root.style.setProperty('--sh-surface', preset.surfaceHex);
  root.style.setProperty('--sh-surface-muted', preset.mutedSurfaceHex);
  root.style.setProperty('--sh-glass', preset.glassCss);
  root.style.setProperty('--sh-border', preset.borderCss);
  root.style.setProperty('--sh-text', preset.textHex);
  root.style.setProperty('--sh-muted', preset.mutedTextHex);
  root.style.setProperty('--sh-dot', preset.dotColorCss);
  root.style.setProperty('--sh-accent', accentHex);
  root.style.setProperty('--sh-accent-fg', accentFgHex);
  root.style.setProperty('--sh-accent-soft', accentSoftCss);
  root.style.setProperty('--sh-glow', glowCss);
}
