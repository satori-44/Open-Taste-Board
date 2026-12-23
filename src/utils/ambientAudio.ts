/**
 * Lightweight Web Audio synthesizer for built-in ambient mood sketches
 * (used when audio items reference synth:* URIs with no external MP3 dependency).
 */

interface ActiveSynth {
  ctx: AudioContext;
  gain: GainNode;
  stop: () => void;
}

let activeSynth: ActiveSynth | null = null;

export function stopAmbientSynth(): void {
  if (activeSynth) {
    try {
      activeSynth.stop();
    } catch {
      // already stopped
    }
    activeSynth = null;
  }
}

export function playAmbientSynth(preset: string, onEnded?: () => void): () => void {
  stopAmbientSynth();

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 1.2);
  master.connect(ctx.destination);

  const stops: Array<() => void> = [];

  if (preset.includes('ocean')) {
    // Filtered pink-ish noise ocean swell
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 0.6;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 210;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    noise.connect(filter);
    filter.connect(master);
    noise.start();
    lfo.start();
    stops.push(() => {
      noise.stop();
      lfo.stop();
    });
  } else {
    // Warm analog tape drone chord (Fmaj9 soft detuned sine/triangle)
    const freqs = [174.61, 220.0, 261.63, 329.63];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.connect(master);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 6;
      const g = ctx.createGain();
      g.gain.value = 0.22 / freqs.length;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      stops.push(() => osc.stop());
    });
  }

  const timer = window.setTimeout(() => {
    stopAmbientSynth();
    onEnded?.();
  }, 45000);

  const stop = () => {
    window.clearTimeout(timer);
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      window.setTimeout(() => {
        stops.forEach((fn) => {
          try {
            fn();
          } catch {
            // ignore
          }
        });
        ctx.close().catch(() => {});
      }, 380);
    } catch {
      ctx.close().catch(() => {});
    }
  };

  activeSynth = { ctx, gain: master, stop };
  return () => stopAmbientSynth();
}
