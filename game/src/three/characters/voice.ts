import { sfx } from '../../audio/sfx';
import type { VoiceSpec } from './cast';

// Gibberish: every character babbles in their own made-up language, never real words. A buzzy source
// (their own pitch and waveform) goes through two band-pass "formant" filters set per syllable to a
// random vowel, under a short envelope, with a pitch contour that rises for questions, falls for grumbles
// and wobbles for the old and the nervous. The syllable timings come back so the mouth can flap in time,
// with or without sound.

export type Line = 'talk' | 'laugh' | 'yelp' | 'gasp' | 'grumble' | 'cackle' | 'snore' | 'cheer' | 'hmm' | 'sniff' | 'ooh';

/** Vowel formants (F1, F2) in Hz: a, e, i, o, u, and a schwa. */
const VOWELS: [number, number][] = [
  [800, 1200],
  [500, 1900],
  [320, 2300],
  [500, 900],
  [350, 750],
  [550, 1500],
];

export interface Syllable {
  /** Start and end, in seconds from now. */
  a: number;
  b: number;
  /** Loudness 0..1 (drives how wide the mouth opens). */
  v: number;
}

interface Plan {
  syl: Syllable[];
  /** Pitch multiplier at each syllable's start and end. */
  pitch: [number, number][];
  vowel: number[];
}

function plan(line: Line, v: VoiceSpec): Plan {
  const syl: Syllable[] = [];
  const pitch: [number, number][] = [];
  const vowel: number[] = [];
  const push = (a: number, len: number, vol: number, p0: number, p1: number, vw = Math.floor(Math.random() * VOWELS.length)) => {
    syl.push({ a, b: a + len, v: vol });
    pitch.push([p0, p1]);
    vowel.push(vw);
  };
  const gap = 1 / v.rate;
  switch (line) {
    case 'laugh':
    case 'cackle': {
      const n = line === 'cackle' ? 7 : 5;
      for (let k = 0; k < n; k++) push(k * gap * 0.9, gap * 0.55, 1 - k * 0.08, (line === 'cackle' ? 1.5 : 1.15) - k * 0.05, (line === 'cackle' ? 1.35 : 1.0) - k * 0.05, 0);
      break;
    }
    case 'yelp':
      push(0, 0.42, 1, 1.4, 2.3, 2);
      break;
    case 'gasp':
      push(0, 0.3, 0.8, 1.3, 1.6, 0);
      break;
    case 'ooh':
      push(0, 0.55, 0.9, 1.1, 1.5, 4);
      push(0.62, 0.4, 0.8, 1.5, 1.1, 4);
      break;
    case 'hmm':
      push(0, 0.5, 0.6, 1, 0.92, 4);
      break;
    case 'sniff':
      push(0, 0.12, 0.4, 1.6, 1.6, 2);
      push(0.18, 0.12, 0.4, 1.6, 1.6, 2);
      break;
    case 'snore':
      push(0, 1.1, 0.7, 0.55, 0.5, 3);
      break;
    case 'grumble': {
      for (let k = 0; k < 5; k++) push(k * gap, gap * 0.8, 0.8, 0.9 - k * 0.03, 0.82 - k * 0.03);
      break;
    }
    case 'cheer': {
      for (let k = 0; k < 3; k++) push(k * gap * 1.2, gap, 1, 1.2 + k * 0.12, 1.35 + k * 0.15, k === 2 ? 0 : 1);
      push(3 * gap * 1.2, 0.5, 1, 1.6, 1.3, 0);
      break;
    }
    default: {
      // A sentence: 4 to 8 syllables with a phrase contour, the last one stretched.
      const n = 4 + Math.floor(Math.random() * 5);
      const up = Math.random() < 0.4;
      for (let k = 0; k < n; k++) {
        const f = k / (n - 1);
        const len = gap * (k === n - 1 ? 1.6 : 0.6 + Math.random() * 0.4);
        const base = 1 + Math.sin(f * Math.PI) * 0.12 + (up ? f * 0.25 : -f * 0.15);
        push(k * gap, len, 0.7 + Math.random() * 0.3, base, base * (0.96 + Math.random() * 0.08));
      }
    }
  }
  return { syl, pitch, vowel };
}

/**
 * Says a line: plays it (when sound is on) and returns its syllables, so the mouth can move either way.
 * `pan` is −1 (left of the viewer) to 1 (right).
 */
export function say(line: Line, v: VoiceSpec, pan = 0): Syllable[] {
  const p = plan(line, v);
  const bus = sfx.bus();
  if (!bus) return p.syl;
  try {
    const { ctx, out } = bus;
    const t0 = ctx.currentTime + 0.02;
    const end = t0 + p.syl[p.syl.length - 1].b + 0.2;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    const level = ctx.createGain();
    level.gain.value = line === 'snore' ? 0.5 : 0.85;
    panner.connect(level).connect(out);

    // Source: an oscillator with vibrato, through two formant filters.
    const osc = ctx.createOscillator();
    osc.type = v.wave;
    const vib = ctx.createOscillator();
    vib.frequency.value = line === 'snore' ? 3 : 5.5 + Math.random();
    const vibGain = ctx.createGain();
    vibGain.gain.value = v.f0 * v.vibrato;
    vib.connect(vibGain).connect(osc.frequency);
    const f1 = ctx.createBiquadFilter();
    const f2 = ctx.createBiquadFilter();
    f1.type = f2.type = 'bandpass';
    f1.Q.value = 7;
    f2.Q.value = 9;
    const env = ctx.createGain();
    env.gain.value = 0;
    const mix = ctx.createGain();
    mix.gain.value = 1;
    osc.connect(f1).connect(env);
    osc.connect(f2).connect(env);
    env.connect(mix).connect(panner);

    p.syl.forEach((s, i) => {
      const a = t0 + s.a;
      const b = t0 + s.b;
      const [p0, p1] = p.pitch[i];
      osc.frequency.setValueAtTime(v.f0 * p0, a);
      osc.frequency.linearRampToValueAtTime(v.f0 * p1, b);
      const [F1, F2] = VOWELS[p.vowel[i]];
      f1.frequency.setValueAtTime(F1 * v.bright, a);
      f2.frequency.setValueAtTime(F2 * v.bright, a);
      const peak = 0.55 * s.v;
      env.gain.setValueAtTime(0.0001, a);
      env.gain.exponentialRampToValueAtTime(peak, a + Math.min(0.03, (b - a) * 0.3));
      env.gain.setValueAtTime(peak, Math.max(a + 0.031, b - 0.05));
      env.gain.exponentialRampToValueAtTime(0.0001, b);
    });

    // Snores and sniffs are breath: filtered noise on top.
    if (line === 'snore' || line === 'sniff' || line === 'gasp') {
      const len = Math.max(0.3, end - t0);
      const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = ctx.createBufferSource();
      n.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = line === 'snore' ? 'lowpass' : 'bandpass';
      lp.frequency.value = line === 'snore' ? 420 : 2600;
      const ng = ctx.createGain();
      ng.gain.value = 0;
      for (const s of p.syl) {
        ng.gain.setValueAtTime(0.0001, t0 + s.a);
        ng.gain.exponentialRampToValueAtTime(line === 'snore' ? 0.5 : 0.25, t0 + (s.a + s.b) / 2);
        ng.gain.exponentialRampToValueAtTime(0.0001, t0 + s.b);
      }
      n.connect(lp).connect(ng).connect(panner);
      n.start(t0);
      n.stop(end);
    }
    osc.start(t0);
    vib.start(t0);
    osc.stop(end);
    vib.stop(end);
    osc.onended = () => {
      panner.disconnect();
    };
  } catch {
    /* never let a voice break the game */
  }
  return p.syl;
}
