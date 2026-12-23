export type TactileKind = 'tap' | 'pop' | 'snap' | 'success' | 'delete';

export interface FeelSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export const DEFAULT_FEEL_SETTINGS: FeelSettings = {
  soundEnabled: true,
  hapticsEnabled: true,
};

export interface TactileSynthSpec {
  wave: OscillatorType;
  freqStart: number;
  freqEnd: number;
  durationSec: number;
  gain: number;
  noiseMix: number;
  secondToneFreq?: number;
}

export const TACTILE_SYNTH_SPECS: Record<TactileKind, TactileSynthSpec> = {
  tap: {
    wave: 'triangle',
    freqStart: 1080,
    freqEnd: 410,
    durationSec: 0.032,
    gain: 0.085,
    noiseMix: 0.04,
  },
  pop: {
    wave: 'sine',
    freqStart: 460,
    freqEnd: 780,
    durationSec: 0.048,
    gain: 0.09,
    noiseMix: 0.015,
  },
  snap: {
    wave: 'sine',
    freqStart: 1620,
    freqEnd: 940,
    durationSec: 0.024,
    gain: 0.075,
    noiseMix: 0.025,
  },
  success: {
    wave: 'sine',
    freqStart: 587.33,
    freqEnd: 880,
    durationSec: 0.14,
    gain: 0.085,
    noiseMix: 0,
    secondToneFreq: 880,
  },
  delete: {
    wave: 'triangle',
    freqStart: 320,
    freqEnd: 135,
    durationSec: 0.06,
    gain: 0.085,
    noiseMix: 0.02,
  },
};

export const TACTILE_SFX_URLS: Record<TactileKind, readonly string[]> = {
  tap: ['/sfx/tap.mp3', '/sfx/tap2.mp3'],
  pop: ['/sfx/pop.mp3'],
  snap: ['/sfx/snap.mp3'],
  success: ['/sfx/success.mp3'],
  delete: ['/sfx/delete.mp3'],
};

export function pickSfxUrlForKind(kind: TactileKind, unitRandom = 0): string {
  const candidates = TACTILE_SFX_URLS[kind] || TACTILE_SFX_URLS.tap;
  if (candidates.length <= 1) return candidates[0];
  const clamped = Number.isFinite(unitRandom) ? Math.min(0.9999, Math.max(0, unitRandom)) : 0;
  return candidates[Math.floor(clamped * candidates.length)];
}

export function parseFeelSettings(raw: string | null | undefined): FeelSettings {
  if (!raw) return { ...DEFAULT_FEEL_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<FeelSettings>;
    return {
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_FEEL_SETTINGS.soundEnabled,
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : DEFAULT_FEEL_SETTINGS.hapticsEnabled,
    };
  } catch {
    return { ...DEFAULT_FEEL_SETTINGS };
  }
}

export function getVibrationPattern(kind: TactileKind): number | number[] {
  switch (kind) {
    case 'snap':
      return 6;
    case 'tap':
      return 8;
    case 'pop':
      return 12;
    case 'success':
      return [10, 26, 16];
    case 'delete':
      return [14, 24];
    default:
      return 8;
  }
}

export function computeTapPitchMultiplier(unitRandom: number): number {
  const clamped = Number.isFinite(unitRandom) ? Math.min(1, Math.max(0, unitRandom)) : 0.5;
  return 0.96 + clamped * 0.08;
}

export function isTactileKind(val: string | null | undefined): val is TactileKind {
  return val === 'tap' || val === 'pop' || val === 'snap' || val === 'success' || val === 'delete';
}

// --- Browser Runtime Engine (AudioBuffer SFX + Synth Fallback) ---

let currentSettings: FeelSettings = { ...DEFAULT_FEEL_SETTINGS };
let sharedAudioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let feedbackCounter = 0;

const rawSfxBytes = new Map<string, ArrayBuffer>();
const pendingFetchUrls = new Set<string>();
const decodedSfxBuffers = new Map<string, AudioBuffer>();
const pendingDecodeUrls = new Set<string>();

export function setTactileFeelSettings(next: FeelSettings): void {
  currentSettings = { ...next };
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.feelSound = next.soundEnabled ? 'on' : 'off';
    document.documentElement.dataset.feelHaptics = next.hapticsEnabled ? 'on' : 'off';
  }
}

export function getTactileFeelSettings(): FeelSettings {
  return { ...currentSettings };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

async function fetchSfxBytes(url: string): Promise<ArrayBuffer | null> {
  if (rawSfxBytes.has(url)) return rawSfxBytes.get(url) || null;
  if (pendingFetchUrls.has(url) || typeof fetch !== 'function') return null;
  pendingFetchUrls.add(url);
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    rawSfxBytes.set(url, buf);
    return buf;
  } catch {
    return null;
  } finally {
    pendingFetchUrls.delete(url);
  }
}

async function ensureDecodedSfxBuffer(url: string, ctx: AudioContext): Promise<AudioBuffer | null> {
  const existing = decodedSfxBuffers.get(url);
  if (existing) return existing;
  if (pendingDecodeUrls.has(url)) return null;
  pendingDecodeUrls.add(url);
  try {
    const bytes = rawSfxBytes.get(url) || (await fetchSfxBytes(url));
    if (!bytes) return null;
    const decoded = await ctx.decodeAudioData(bytes.slice(0));
    decodedSfxBuffers.set(url, decoded);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.sfxReadyCount = String(decodedSfxBuffers.size);
    }
    return decoded;
  } catch {
    return null;
  } finally {
    pendingDecodeUrls.delete(url);
  }
}

export function prefetchAllTactileSfx(): void {
  const allUrls = new Set<string>();
  for (const list of Object.values(TACTILE_SFX_URLS)) {
    for (const url of list) allUrls.add(url);
  }
  for (const url of allUrls) {
    void fetchSfxBytes(url);
  }
}

function warmupDecodedBuffers(ctx: AudioContext): void {
  for (const list of Object.values(TACTILE_SFX_URLS)) {
    for (const url of list) {
      if (!decodedSfxBuffers.has(url)) {
        void ensureDecodedSfxBuffer(url, ctx);
      }
    }
  }
}

function getClickNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  try {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.025));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const decay = 1 - i / length;
      data[i] = (Math.random() * 2 - 1) * decay * decay;
    }
    noiseBuffer = buf;
    return buf;
  } catch {
    return null;
  }
}

function playSynthFallback(kind: TactileKind, ctx: AudioContext): void {
  const spec = TACTILE_SYNTH_SPECS[kind];
  const now = ctx.currentTime;
  const pitch = computeTapPitchMultiplier(Math.random());

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = spec.wave;
  osc.frequency.setValueAtTime(spec.freqStart * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(40, spec.freqEnd * pitch),
    now + spec.durationSec
  );

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(spec.gain, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + spec.durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + spec.durationSec + 0.008);

  if (spec.secondToneFreq) {
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    const t2 = now + 0.055;
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(spec.secondToneFreq, t2);
    gain2.gain.setValueAtTime(0.0001, t2);
    gain2.gain.linearRampToValueAtTime(spec.gain * 0.9, t2 + 0.008);
    gain2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.14);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(t2);
    osc2.stop(t2 + 0.15);
  }

  if (spec.noiseMix > 0) {
    const buf = getClickNoiseBuffer(ctx);
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400 * pitch, now);
      filter.Q.setValueAtTime(1.4, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(spec.noiseMix, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now);
    }
  }
}

export function playTactileSound(kind: TactileKind): void {
  if (!currentSettings.soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  warmupDecodedBuffers(ctx);

  try {
    const url = pickSfxUrlForKind(kind, Math.random());
    const buffer = decodedSfxBuffers.get(url);

    if (buffer) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffer;
      src.playbackRate.value =
        kind === 'tap' || kind === 'pop' ? computeTapPitchMultiplier(Math.random()) : 1;
      gain.gain.value = kind === 'success' || kind === 'delete' ? 0.55 : 0.65;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.tactileSource = 'pack';
      }
      return;
    }

    // Trigger async decode for next clicks while playing instant fallback
    void ensureDecodedSfxBuffer(url, ctx);
    playSynthFallback(kind, ctx);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.tactileSource = 'synth';
    }
  } catch {
    // Ignore blocked Web Audio contexts gracefully
  }
}

export function triggerHapticVibration(kind: TactileKind): boolean {
  if (!currentSettings.hapticsEnabled) return false;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  try {
    return navigator.vibrate(getVibrationPattern(kind));
  } catch {
    return false;
  }
}

function spawnClickBurst(clientX: number, clientY: number): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (clientX <= 0 && clientY <= 0) return;

  const ring = document.createElement('span');
  ring.className = 'sh-click-burst';
  ring.style.left = `${clientX}px`;
  ring.style.top = `${clientY}px`;
  document.body.appendChild(ring);

  const cleanup = () => {
    ring.remove();
  };
  ring.addEventListener('animationend', cleanup, { once: true });
  window.setTimeout(cleanup, 500);
}

export function triggerTactileFeedback(
  kind: TactileKind = 'tap',
  coords?: { x: number; y: number }
): void {
  playTactileSound(kind);
  triggerHapticVibration(kind);

  feedbackCounter += 1;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.lastTactile = kind;
    document.documentElement.dataset.tactileCount = String(feedbackCounter);
  }

  if (coords) {
    spawnClickBurst(coords.x, coords.y);
  }
}

const INTERACTIVE_SELECTOR =
  'button, a[href], summary, [role="button"], [role="menuitem"], [role="tab"], [role="switch"], label[data-tactile], input[type="checkbox"], input[type="radio"]';

export function installGlobalTactileFeedback(): () => void {
  if (typeof document === 'undefined') return () => {};

  prefetchAllTactileSfx();

  let rafPending = false;
  let lastMoveTarget: HTMLElement | null = null;
  let lastClientX = 0;
  let lastClientY = 0;

  const updateEdgeGlowPosition = () => {
    rafPending = false;
    if (!lastMoveTarget || !lastMoveTarget.isConnected) return;
    const rect = lastMoveTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(0, Math.min(100, ((lastClientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((lastClientY - rect.top) / rect.height) * 100));
    lastMoveTarget.style.setProperty('--sh-mx', `${xPct.toFixed(1)}%`);
    lastMoveTarget.style.setProperty('--sh-my', `${yPct.toFixed(1)}%`);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const target = e.target as HTMLElement | null;
    const glowEl = target?.closest?.('.sh-edge-glow, .stitch-glass') as HTMLElement | null;
    if (!glowEl) return;
    lastMoveTarget = glowEl;
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    if (!rafPending) {
      rafPending = true;
      window.requestAnimationFrame(updateEdgeGlowPosition);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const rawTarget = e.target as HTMLElement | null;
    const interactive = rawTarget?.closest?.(INTERACTIVE_SELECTOR) as HTMLElement | null;
    if (!interactive) return;
    if ((interactive as HTMLButtonElement).disabled) return;

    const explicitKind = interactive.dataset?.tactile;
    let kind: TactileKind = isTactileKind(explicitKind) ? explicitKind : 'tap';
    if (!explicitKind) {
      const role = interactive.getAttribute('role');
      const ariaPressed = interactive.getAttribute('aria-pressed');
      if (role === 'switch' || role === 'tab' || ariaPressed !== null) {
        kind = 'pop';
      }
    }

    const rect = interactive.getBoundingClientRect();
    const cx = e.clientX || rect.left + rect.width / 2;
    const cy = e.clientY || rect.top + rect.height / 2;
    triggerTactileFeedback(kind, { x: cx, y: cy });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const active = document.activeElement as HTMLElement | null;
    if (!active) return;
    if (active.matches?.(INTERACTIVE_SELECTOR) && !(active as HTMLButtonElement).disabled) {
      const explicitKind = active.dataset?.tactile;
      const kind: TactileKind = isTactileKind(explicitKind) ? explicitKind : 'tap';
      const rect = active.getBoundingClientRect();
      triggerTactileFeedback(kind, {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    }
  };

  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  document.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  return () => {
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    document.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
