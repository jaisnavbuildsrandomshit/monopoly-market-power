// Every sound is synthesized with the Web Audio API: no audio files ship with the game.
// Three buses (effects, music, ambience) feed a master bus with a gentle compressor
// and a short shared reverb so everything sits in the same room.

export type SfxName =
  | 'click'
  | 'tick'
  | 'shake'
  | 'clack'
  | 'hop'
  | 'land'
  | 'coin'
  | 'paper'
  | 'buy'
  | 'chaching'
  | 'build'
  | 'card'
  | 'stingGood'
  | 'stingBad'
  | 'gavel'
  | 'siren'
  | 'fanfare'
  | 'cheer'
  | 'pop'
  | 'error'
  | 'payday'
  | 'trombone'
  | 'turn'
  | 'heartbeat'
  | 'boing'
  | 'slide'
  | 'bonk'
  | 'whoosh'
  | 'splat'
  | 'corkpop'
  | 'chipsrattle'
  | 'harp'
  | 'wheeltick'
  | 'wheelwin'
  | 'finale'
  | 'thunder';

export interface Volumes {
  master: number;
  effects: number;
  music: number;
  ambience: number;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let fxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let ambBus: GainNode | null = null;
let reverbSend: GainNode | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;
let musicOn = false;
let ambienceOn = true;
let musicTimer: number | null = null;
let ambienceNodes: AudioNode[] = [];
let hallTimer: number | null = null;
let volumes: Volumes = { master: 0.8, effects: 0.9, music: 0.45, ambience: 0.5 };

function impulse(c: AudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
  }
  return buf;
}

function ac(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    master = ctx.createGain();
    master.connect(comp).connect(ctx.destination);
    const verb = ctx.createConvolver();
    verb.buffer = impulse(ctx, 1.6, 3);
    reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.18;
    reverbSend.connect(verb).connect(master);
    fxBus = ctx.createGain();
    fxBus.connect(master);
    fxBus.connect(reverbSend);
    musicBus = ctx.createGain();
    musicBus.connect(master);
    musicBus.connect(reverbSend);
    ambBus = ctx.createGain();
    ambBus.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVolumes();
    return ctx;
  } catch {
    return null;
  }
}

function applyVolumes() {
  if (!ctx || !master || !fxBus || !musicBus || !ambBus) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(volumes.master * 0.7, t, 0.05);
  fxBus.gain.setTargetAtTime(enabled ? volumes.effects : 0, t, 0.05);
  musicBus.gain.setTargetAtTime(musicOn ? volumes.music : 0, t, 0.3);
  ambBus.gain.setTargetAtTime(ambienceOn ? volumes.ambience : 0, t, 0.5);
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  to?: number;
  attack?: number;
  dest?: AudioNode;
  detune?: number;
  vibrato?: number;
}

function tone(freq: number, t0: number, dur: number, o: ToneOpts = {}) {
  const c = ctx!;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (o.detune) osc.detune.value = o.detune;
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
  if (o.vibrato) {
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 6;
    lg.gain.value = o.vibrato;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + dur + 0.1);
  }
  const peak = o.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(o.dest ?? fxBus!);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

interface HissOpts {
  freq?: number;
  q?: number;
  gain?: number;
  type?: BiquadFilterType;
  sweepTo?: number;
  attack?: number;
  dest?: AudioNode;
}

function hiss(t0: number, dur: number, o: HissOpts = {}) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.setValueAtTime(o.freq ?? 2500, t0);
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t0 + dur);
  f.Q.value = o.q ?? 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t0 + (o.attack ?? 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(o.dest ?? fxBus!);
  src.start(t0, Math.random() * 1.5);
  src.stop(t0 + dur + 0.05);
}

const r = (a: number, b: number) => a + Math.random() * (b - a);

const VOICES: Record<SfxName, (t: number, s: number) => void> = {
  click: (t) => {
    tone(1250, t, 0.04, { gain: 0.05, type: 'triangle' });
    hiss(t, 0.02, { freq: 6000, gain: 0.03, type: 'highpass' });
  },
  tick: (t) => tone(2100, t, 0.025, { gain: 0.018, type: 'sine' }),
  turn: (t) => {
    tone(659, t, 0.35, { gain: 0.05 });
    tone(988, t + 0.08, 0.45, { gain: 0.04 });
  },
  // Dice shaken in a cupped hand.
  // The harder the shake, the louder, brighter and busier.
  shake: (t, s) => {
    const n = 4 + Math.round(8 * s);
    for (let k = 0; k < n; k++) hiss(t + (k * 0.42) / n + r(0, 0.02), 0.03, { freq: r(2000, 3200 + 1400 * s), q: 4, gain: 0.025 + 0.075 * s });
  },
  // One die hitting the lacquer; s = impact strength 0..1.
  clack: (t, s) => {
    const g = 0.05 + 0.22 * s;
    tone(r(150, 210), t, 0.07, { gain: g, type: 'triangle', to: 80 });
    hiss(t, 0.05, { freq: r(1800, 3200), q: 2.5, gain: g * 0.8 });
    tone(r(2600, 3400), t, 0.03, { gain: g * 0.25, type: 'square' });
  },
  hop: (t) => {
    tone(r(240, 300), t, 0.08, { gain: 0.09, type: 'triangle', to: 130 });
    hiss(t, 0.03, { freq: 3400, gain: 0.04 });
  },
  land: (t) => tone(110, t, 0.18, { gain: 0.18, to: 60 }),
  coin: (t) => {
    const d = r(0.94, 1.08);
    tone(1850 * d, t, 0.25, { gain: 0.05 });
    tone(2470 * d, t + 0.015, 0.32, { gain: 0.035 });
    tone(3720 * d, t + 0.02, 0.2, { gain: 0.015 });
  },
  paper: (t) => hiss(t, 0.22, { freq: 2600, sweepTo: 5200, q: 0.7, gain: 0.07, attack: 0.04 }),
  buy: (t) => {
    hiss(t, 0.07, { freq: 900, q: 0.8, gain: 0.1 });
    tone(1320, t + 0.04, 0.8, { gain: 0.1 });
    tone(1980, t + 0.04, 0.6, { gain: 0.04 });
    VOICES.coin(t + 0.1, 1);
  },
  chaching: (t) => {
    hiss(t, 0.05, { freq: 1500, gain: 0.12 });
    hiss(t + 0.09, 0.05, { freq: 1700, gain: 0.12 });
    tone(2093, t + 0.16, 0.9, { gain: 0.09 });
    tone(2637, t + 0.16, 0.7, { gain: 0.05 });
    VOICES.coin(t + 0.2, 1);
  },
  build: (t) => {
    hiss(t, 0.5, { freq: 260, sweepTo: 2600, q: 0.9, gain: 0.1, attack: 0.08 });
    tone(92, t + 0.42, 0.4, { gain: 0.28, to: 50 });
    hiss(t + 0.42, 0.25, { freq: 700, q: 0.6, gain: 0.08 });
    [1568, 2093, 2637].forEach((f, k) => tone(f, t + 0.5 + k * 0.05, 0.3, { gain: 0.025 }));
  },
  card: (t) => {
    hiss(t, 0.16, { freq: 5200, type: 'highpass', gain: 0.08 });
    hiss(t + 0.1, 0.1, { freq: 3800, q: 1, gain: 0.05 });
  },
  stingGood: (t) => [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => tone(f, t + k * 0.06, 0.9, { gain: 0.045, type: 'triangle' })),
  stingBad: (t) => {
    [233.08, 277.18, 329.63].forEach((f) => tone(f, t, 1.2, { gain: 0.06, type: 'sawtooth', detune: r(-8, 8) }));
    tone(58, t, 1.2, { gain: 0.16 });
  },
  gavel: (t) => {
    for (const at of [t, t + 0.24, t + 0.48]) {
      tone(120, at, 0.2, { gain: 0.32, to: 68 });
      hiss(at, 0.05, { freq: 1500, gain: 0.14 });
    }
  },
  siren: (t) => {
    for (let k = 0; k < 6; k++) tone(k % 2 ? 640 : 900, t + k * 0.24, 0.24, { gain: 0.045, type: 'sawtooth' });
  },
  fanfare: (t) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => tone(f, t + k * 0.12, 0.5, { gain: 0.08, type: 'triangle' }));
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => tone(f, t + 0.52, 1.3, { gain: 0.05, type: 'sawtooth', detune: r(-6, 6) }));
    tone(130.81, t + 0.52, 1.3, { gain: 0.14 });
  },
  // A crowd: many short noise bursts swelling and fading, plus whistles.
  cheer: (t) => {
    hiss(t, 2.2, { freq: 1100, q: 0.5, gain: 0.09, attack: 0.5 });
    for (let k = 0; k < 18; k++) hiss(t + r(0.1, 1.6), r(0.1, 0.3), { freq: r(600, 2200), q: 2, gain: 0.03 });
    tone(2200, t + 0.4, 0.5, { gain: 0.02, to: 2900 });
  },
  pop: (t) => {
    hiss(t, 0.06, { freq: 1200, q: 1, gain: 0.12 });
    tone(r(500, 900), t, 0.08, { gain: 0.05, to: 200 });
  },
  error: (t) => {
    tone(220, t, 0.09, { gain: 0.07, type: 'square' });
    tone(180, t + 0.1, 0.12, { gain: 0.07, type: 'square' });
  },
  payday: (t) => [784, 988, 1175, 1568].forEach((f, k) => tone(f, t + k * 0.07, 0.6, { gain: 0.045 })),
  // The sad trombone: four sliding notes with vibrato on the last.
  trombone: (t) => {
    const notes = [392, 370, 349, 330];
    notes.forEach((f, k) => tone(f, t + k * 0.42, k === 3 ? 1.3 : 0.4, { gain: 0.09, type: 'sawtooth', vibrato: k === 3 ? 9 : 0, to: k === 3 ? 300 : undefined }));
  },
  boing: (t) => {
    tone(r(180, 230), t, 0.22, { gain: 0.07, type: 'sine', to: r(420, 520), vibrato: 18 });
  },
  // A crack, then the long roll that follows it across the sky.
  thunder: (t) => {
    hiss(t, 0.2, { freq: 2600, sweepTo: 300, q: 0.5, gain: 0.14, attack: 0.004 });
    hiss(t + 0.1, 2.6, { freq: 130, q: 0.4, gain: 0.3, attack: 0.12 });
    for (let k = 0; k < 6; k++) hiss(t + 0.3 + k * 0.3 + r(0, 0.2), 0.5, { freq: r(70, 180), q: 0.6, gain: 0.12, attack: 0.06 });
  },
  slide: (t) => tone(420, t, 0.55, { gain: 0.05, type: 'sine', to: 1250, vibrato: 6 }),
  bonk: (t) => {
    tone(520, t, 0.09, { gain: 0.12, type: 'square', to: 300 });
    tone(880, t, 0.05, { gain: 0.05, type: 'triangle' });
  },
  // Table pranks: a thrown thing, a wet splat, a cork, a rattle of chips and a soft harp.
  whoosh: (t) => hiss(t, 0.32, { freq: 700, sweepTo: 3200, q: 0.8, gain: 0.09, attack: 0.12 }),
  splat: (t) => {
    hiss(t, 0.16, { freq: 650, sweepTo: 220, q: 0.7, gain: 0.2, attack: 0.004 });
    tone(150, t, 0.14, { gain: 0.16, to: 70 });
    for (let k = 0; k < 4; k++) hiss(t + 0.06 + k * 0.04 + r(0, 0.03), 0.05, { freq: r(900, 1800), q: 3, gain: 0.05 });
  },
  corkpop: (t) => {
    tone(r(300, 340), t, 0.11, { gain: 0.16, type: 'sine', to: 90 });
    hiss(t, 0.07, { freq: 1500, q: 0.8, gain: 0.14, attack: 0.002 });
    hiss(t + 0.09, 0.4, { freq: 4800, q: 0.6, gain: 0.03, type: 'highpass', attack: 0.05 });
  },
  chipsrattle: (t) => {
    for (let k = 0; k < 9; k++) {
      const at = t + k * 0.055 + r(0, 0.03);
      tone(r(2300, 3100), at, 0.07, { gain: 0.05 * (1 - k / 14), type: 'triangle' });
      hiss(at, 0.03, { freq: r(3000, 5000), q: 4, gain: 0.05 });
    }
  },
  harp: (t) => [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
    tone(f, t + k * 0.09, 1.3, { gain: 0.05, type: 'triangle', attack: 0.01 });
    tone(f * 2, t + k * 0.09, 0.8, { gain: 0.012 });
  }),
  // The Market Wheel: the pointer on a peg, and the chime when the ball settles.
  wheeltick: (t) => {
    tone(r(1500, 1700), t, 0.03, { gain: 0.05, type: 'triangle' });
    hiss(t, 0.018, { freq: 3200, q: 5, gain: 0.06 });
  },
  wheelwin: (t) => {
    [659.25, 830.61, 987.77, 1318.51].forEach((f, k) => tone(f, t + k * 0.08, 0.8, { gain: 0.06, type: 'triangle' }));
    VOICES.coin(t + 0.36, 1);
  },
  // The last round: a rolling drum, a gong, and a rising call.
  finale: (t) => {
    for (let k = 0; k < 14; k++) tone(82, t + k * 0.07, 0.16, { gain: 0.05 + k * 0.013, to: 58 });
    const g = t + 1;
    [98, 147.5, 203, 262, 331, 415].forEach((f, k) => tone(f, g, 3.2 - k * 0.3, { gain: 0.11 / (1 + k * 0.7), detune: r(-6, 6) }));
    hiss(g, 1.6, { freq: 5200, type: 'highpass', gain: 0.04 });
    [392, 523.25, 659.25, 783.99].forEach((f, k) => tone(f, g + 0.15 + k * 0.13, 0.9, { gain: 0.05, type: 'triangle' }));
  },
  heartbeat: (t) => {
    tone(62, t, 0.15, { gain: 0.25, to: 45 });
    tone(58, t + 0.22, 0.18, { gain: 0.18, to: 42 });
  },
};

// ---------------------------------------------------------------------------
// Music: a slow lounge loop (soft chords, walking bass, brushed hats).
// ---------------------------------------------------------------------------

const PROGRESSION = [
  { chord: [220, 261.63, 329.63, 392], bass: [110, 130.81, 146.83, 164.81] },
  { chord: [174.61, 220, 261.63, 329.63], bass: [87.31, 110, 130.81, 116.54] },
  { chord: [196, 246.94, 293.66, 349.23], bass: [98, 123.47, 146.83, 123.47] },
  { chord: [164.81, 207.65, 246.94, 293.66], bass: [82.41, 103.83, 123.47, 103.83] },
];

/** The last round of a game: the band picks up the pace. */
let driving = false;
const beatNow = () => (driving ? 0.44 : 0.62);

function playBar(k: number) {
  if (!ctx || !musicBus) return;
  const t = ctx.currentTime + 0.05;
  const beat = beatNow();
  const { chord, bass } = PROGRESSION[k % PROGRESSION.length];
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1300;
  lp.connect(musicBus);
  for (const f of chord) {
    tone(f, t, beat * 3.6, { gain: 0.018, type: 'triangle', attack: 0.08, dest: lp, detune: r(-4, 4) });
    tone(f * 2, t + beat * 2, beat * 1.4, { gain: 0.006, type: 'sine', attack: 0.05, dest: lp });
  }
  bass.forEach((f, i) => tone(f, t + i * beat, beat * 0.9, { gain: 0.07, type: 'sine', attack: 0.01, dest: musicBus! }));
  for (let i = 0; i < 8; i++) hiss(t + i * (beat / 2) + (i % 2 ? 0.04 : 0), 0.06, { freq: 8000, type: 'highpass', gain: i % 2 ? 0.006 : 0.012, dest: musicBus! });
  if (!driving) return;
  // A kick on every beat and the chord stabbed off the beat.
  for (let i = 0; i < 4; i++) {
    tone(96, t + i * beat, 0.16, { gain: 0.13, to: 44, dest: musicBus });
    for (const f of chord) tone(f * 2, t + (i + 0.5) * beat, 0.12, { gain: 0.007, type: 'sawtooth', dest: lp });
  }
}

function startMusic() {
  if (!ctx || musicTimer !== null) return;
  let k = 0;
  const next = () => {
    playBar(k++);
    musicTimer = window.setTimeout(next, beatNow() * 4 * 1000);
  };
  next();
}

function stopMusic() {
  if (musicTimer !== null) window.clearTimeout(musicTimer);
  musicTimer = null;
}

// ---------------------------------------------------------------------------
// Ambience: a casino floor. A crowd murmurs, machines chime to either side, chips click, a ball runs round a wheel,
// and now and then somebody wins.
// ---------------------------------------------------------------------------

let crowd: AudioBuffer | null = null;

/** Twenty people talking at once, none of them clearly: ten seconds that repeat without a seam. */
async function murmur(c: AudioContext): Promise<AudioBuffer> {
  if (crowd) return crowd;
  const rate = 16000;
  const len = rate * 10;
  const buf = c.createBuffer(2, len, rate);
  const out = [buf.getChannelData(0), buf.getChannelData(1)];
  for (let v = 0; v < 20; v++) {
    // One voice at a time, so that the picture never waits for them.
    await new Promise((ok) => window.setTimeout(ok, 30));
    const f0 = v % 2 ? r(175, 235) : r(92, 135);
    const side = r(0.15, 0.85);
    let at = Math.floor(r(0, len));
    const end = at + len;
    while (at < end - rate * 0.4) {
      // A few syllables, then somebody else's turn.
      const words = 3 + Math.floor(r(0, 9));
      for (let k = 0; k < words && at < end - rate * 0.4; k++) {
        const n = Math.floor(rate * r(0.09, 0.24));
        const f = f0 * r(0.88, 1.18) * (1 - 0.018 * k);
        const [a, b] = [r(320, 720), r(950, 1900)];
        const loud = r(0.5, 1);
        const parts = Array.from({ length: 9 }, (_, h) => {
          const x = f * (h + 1);
          return (Math.exp(-(((x - a) / 210) ** 2)) + 0.45 * Math.exp(-(((x - b) / 330) ** 2)) + 0.12 / (h + 1)) * loud;
        });
        for (let i = 0; i < n; i++) {
          const t = i / rate;
          let y = 0;
          for (let h = 0; h < 9; h++) y += parts[h] * Math.sin(6.2832 * f * (h + 1) * t * (1 + 0.02 * Math.sin(t * 19)));
          y *= Math.sin((Math.PI * i) / n) ** 0.7 * 0.05;
          const o = (at + i) % len;
          out[0][o] += y * (1 - side);
          out[1][o] += y * side;
        }
        at += n + Math.floor(rate * r(0.01, 0.06));
      }
      at += Math.floor(rate * r(0.5, 2.6));
    }
  }
  return (crowd = buf);
}

/** Somewhere in the hall: `pan` from left to right, already far away. */
function hall(pan: number): AudioNode {
  const p = ctx!.createStereoPanner();
  p.pan.value = pan;
  p.connect(ambBus!);
  return p;
}

/** Machines are all tuned to the same chord, so that a hundred of them together are never sour. */
const CHIME = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];

function somewhere() {
  if (!ctx || !ambBus) return;
  const t = ctx.currentTime + 0.02;
  const out = hall(r(-0.9, 0.9));
  const kind = Math.random();
  if (kind < 0.62) {
    // A spin that came to nothing.
    const n = 3 + Math.floor(r(0, 4));
    const start = Math.floor(r(0, 3));
    for (let k = 0; k < n; k++) tone(CHIME[(start + k) % CHIME.length], t + k * r(0.09, 0.12), 0.16, { gain: 0.012, type: 'triangle', dest: out });
  } else if (kind < 0.76) {
    // A spin that did not.
    for (let k = 0; k < 14; k++) tone(CHIME[(k * 2) % 6] * (k > 7 ? 2 : 1), t + k * 0.075, 0.2, { gain: 0.017, type: 'square', dest: out });
    for (let k = 0; k < 16; k++) tone(r(2400, 3900), t + 0.7 + k * r(0.05, 0.08), 0.05, { gain: 0.012, type: 'triangle', dest: out });
  } else if (kind < 0.9) {
    // Chips being thought about.
    for (let k = 0; k < 6; k++) tone(r(1900, 2700), t + k * r(0.05, 0.1), 0.03, { gain: 0.016, type: 'triangle', dest: out });
  } else {
    // The ball, losing interest.
    let at = t;
    for (let k = 0; k < 26; k++) {
      tone(r(1500, 1750), at, 0.025, { gain: 0.012, type: 'triangle', dest: out });
      at += 0.045 + 0.0011 * k * k;
    }
  }
}

function startAmbience() {
  if (!ctx || !ambBus || ambienceNodes.length) return;
  // The room itself: air, and the city through the glass.
  const hum = ctx.createBufferSource();
  hum.buffer = noise;
  hum.loop = true;
  const hf = ctx.createBiquadFilter();
  hf.type = 'lowpass';
  hf.frequency.value = 190;
  const hg = ctx.createGain();
  hg.gain.value = 0.07;
  hum.connect(hf).connect(hg).connect(ambBus);
  hum.start();
  ambienceNodes = [hum];
  // Making the crowd takes a moment: not in the middle of a click.
  window.setTimeout(async () => {
    if (!ctx) return;
    const voices = await murmur(ctx);
    if (!ambBus || !ambienceNodes.length) return;
    const talk = ctx.createBufferSource();
    talk.buffer = voices;
    talk.loop = true;
    const lf = ctx.createBiquadFilter();
    lf.type = 'lowpass';
    lf.frequency.value = 1500;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, ctx.currentTime);
    lg.gain.linearRampToValueAtTime(0.34, ctx.currentTime + 3);
    talk.connect(lf).connect(lg).connect(ambBus);
    talk.start();
    ambienceNodes.push(talk);
  }, 600);
  const next = () => {
    if (Math.random() < 0.85) somewhere();
    hallTimer = window.setTimeout(next, r(900, 3800));
  };
  hallTimer = window.setTimeout(next, 1500);
}

function stopAmbience() {
  for (const n of ambienceNodes) {
    try {
      (n as AudioScheduledSourceNode).stop();
    } catch {
      /* already stopped */
    }
  }
  ambienceNodes = [];
  if (hallTimer !== null) window.clearTimeout(hallTimer);
  hallTimer = null;
}

export const sfx = {
  /** The running context and the effects bus, for voices made elsewhere; null while muted or locked. */
  bus(): { ctx: AudioContext; out: AudioNode } | null {
    if (!enabled) return null;
    const c = ac();
    if (!c || c.state !== 'running' || !fxBus) return null;
    return { ctx: c, out: fxBus };
  },
  unlock() {
    const c = ac();
    if (!c) return;
    if (c.state === 'suspended') void c.resume().catch(() => undefined);
    if (musicOn) startMusic();
    if (ambienceOn) startAmbience();
  },
  /** Play a sound `delay` seconds from now; `strength` scales impact sounds (0..1). */
  play(name: SfxName, delay = 0, strength = 1) {
    if (!enabled) return;
    const c = ac();
    if (!c || c.state !== 'running') return;
    try {
      VOICES[name](c.currentTime + Math.max(0, delay) + 0.01, Math.max(0, Math.min(1, strength)));
    } catch {
      /* never let audio break the game */
    }
  },
  setEnabled(on: boolean) {
    enabled = on;
    applyVolumes();
  },
  /** The last round of a game: faster music with a beat under it. */
  setDriving(on: boolean) {
    driving = on;
  },
  setMusic(on: boolean) {
    musicOn = on;
    applyVolumes();
    if (!ctx) return;
    if (on) startMusic();
    else stopMusic();
  },
  setAmbience(on: boolean) {
    ambienceOn = on;
    applyVolumes();
    if (!ctx) return;
    if (on) startAmbience();
    else stopAmbience();
  },
  setVolumes(v: Partial<Volumes>) {
    volumes = { ...volumes, ...v };
    applyVolumes();
  },
};
