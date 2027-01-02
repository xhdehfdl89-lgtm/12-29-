const MUTE_KEY = 'trading_game_sfx_muted_v1';
const VOL_KEY = 'trading_game_sfx_volume_v1';

let sharedCtx: AudioContext | null = null;
let sfxBus: {
  gain: GainNode;
  compressor: DynamicsCompressorNode;
  reverbSend: GainNode;
  pinkBuffer: AudioBuffer;
  stereoReverb: ConvolverNode;
} | null = null;

type DuckListener = (ms: number) => void;
const duckListeners = new Set<DuckListener>();

/** Registers a listener (used by BGM engine) to briefly duck background music during SFX hits. */
export function onSfxDuck(fn: DuckListener): () => void {
  duckListeners.add(fn);
  return () => {
    duckListeners.delete(fn);
  };
}

function triggerDuck(ms: number): void {
  for (const fn of duckListeners) {
    try {
      fn(ms);
    } catch {
      // ignore
    }
  }
}

/** Silky pink-filtered air buffer (wind & crystalline shimmer without harsh static). */
function createPinkNoiseBuffer(ctx: AudioContext, seconds = 2.0): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.025) * 1.8;
  }
  return buffer;
}

/**
 * Luminous acoustic-fantasy impulse response (2.9s lush shrine/chamber hall):
 * - Distinct stereo early reflections for liquid/crystal acoustic space
 * - Airy high-harmonic tail so water drops, celesta bells, and harp plucks bloom naturally
 */
function createFantasyHallImpulse(ctx: AudioContext, seconds = 2.9, decay = 2.35): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  const earlyTaps = [0.017, 0.031, 0.049, 0.073, 0.103];

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const preDelay = Math.floor(rate * 0.014);
      if (i < preDelay) {
        data[i] = 0;
        continue;
      }
      const fadeIn = Math.min(1, (i - preDelay) / (rate * 0.035));
      const env = Math.pow(1 - t, decay) * fadeIn;
      const raw = (Math.random() * 2 - 1) * env * 0.44;
      lp = lp * 0.34 + raw * 0.66;
      data[i] = lp;
    }

    earlyTaps.forEach((sec, idx) => {
      const pos = Math.floor(rate * (sec + (ch === 1 ? 0.0045 : 0)));
      if (pos < length) {
        data[pos] += (idx % 2 === 0 ? 1 : -1) * (0.24 / (idx + 1));
      }
    });
  }
  return impulse;
}

/** Shared AudioContext so BGM and SFX stay phase-tight and smoothly mastered. */
export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!sharedCtx) sharedCtx = new AudioCtor();
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function getSfxVolume(): number {
  if (typeof window === 'undefined') return 0.85;
  try {
    const raw = window.localStorage.getItem(VOL_KEY);
    if (raw == null) return 0.85;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.85;
  } catch {
    return 0.85;
  }
}

export function setSfxVolume(vol: number): void {
  const clamped = Math.max(0, Math.min(1, vol));
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VOL_KEY, String(clamped));
    }
  } catch {
    // ignore
  }
  if (sfxBus && sharedCtx) {
    sfxBus.gain.gain.setTargetAtTime(clamped * 0.95, sharedCtx.currentTime, 0.025);
  }
}

function getBus() {
  const ctx = getSharedAudioContext();
  if (!ctx) return null;
  if (!sfxBus) {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-15, ctx.currentTime);
    compressor.knee.setValueAtTime(16, ctx.currentTime);
    compressor.ratio.setValueAtTime(4.0, ctx.currentTime);
    compressor.attack.setValueAtTime(0.005, ctx.currentTime);
    compressor.release.setValueAtTime(0.24, ctx.currentTime);

    const clarityEq = ctx.createBiquadFilter();
    clarityEq.type = 'peaking';
    clarityEq.frequency.setValueAtTime(260, ctx.currentTime);
    clarityEq.Q.setValueAtTime(1.1, ctx.currentTime);
    clarityEq.gain.setValueAtTime(-2.2, ctx.currentTime);

    const airShelf = ctx.createBiquadFilter();
    airShelf.type = 'highshelf';
    airShelf.frequency.setValueAtTime(4200, ctx.currentTime);
    airShelf.gain.setValueAtTime(2.6, ctx.currentTime);

    const ceiling = ctx.createBiquadFilter();
    ceiling.type = 'lowpass';
    ceiling.frequency.setValueAtTime(13800, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(getSfxVolume() * 0.95, ctx.currentTime);

    const convolver = ctx.createConvolver();
    convolver.buffer = createFantasyHallImpulse(ctx, 2.9, 2.35);
    const reverbSend = ctx.createGain();
    reverbSend.gain.setValueAtTime(0.52, ctx.currentTime);

    compressor.connect(clarityEq);
    clarityEq.connect(airShelf);
    airShelf.connect(ceiling);
    ceiling.connect(gain);

    reverbSend.connect(convolver);
    convolver.connect(gain);
    gain.connect(ctx.destination);

    sfxBus = {
      gain,
      compressor,
      reverbSend,
      pinkBuffer: createPinkNoiseBuffer(ctx, 2.0),
      stereoReverb: convolver,
    };
  }
  return {ctx, ...sfxBus};
}

export function getSharedReverbBuffer(): AudioBuffer | null {
  const bus = getBus();
  return bus ? bus.stereoReverb.buffer : null;
}

export function isSfxMuted(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    }
  } catch {
    // ignore
  }
}

export function toggleSfxMuted(): boolean {
  const next = !isSfxMuted();
  setSfxMuted(next);
  if (!next) playWaterDropSound(true);
  return next;
}

function connectWithPan(
  node: AudioNode,
  pan: number,
  t: number,
  wetLevel = 1.0,
): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx, compressor, reverbSend} = bus;

  const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  if (panner) {
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), t);
    node.connect(panner);
    panner.connect(compressor);
    if (wetLevel > 0) {
      if (wetLevel >= 0.99) {
        panner.connect(reverbSend);
      } else {
        const wg = ctx.createGain();
        wg.gain.setValueAtTime(wetLevel, t);
        panner.connect(wg);
        wg.connect(reverbSend);
      }
    }
  } else {
    node.connect(compressor);
    if (wetLevel > 0) node.connect(reverbSend);
  }
}

/**
 * Iconic YouTube Shorts / Viral Water-Droplet ("뾱~ / 뾰옹!") Synthesizer:
 * Pure clean sine wave sweeping smoothly UPWARD across ~2.8x–3.0x pitch over 45–60ms
 * with zero noisy clicks and a subtle wet-room echo tail.
 */
function playWaterDrop(
  endHz: number,
  offset: number,
  dur = 0.145,
  peak = 0.28,
  pan = 0,
  startRatio = 0.34,
  withEchoBubble = false,
): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx} = bus;
  const t = ctx.currentTime + offset;
  const startHz = Math.max(160, endHz * startRatio);
  const glideDur = Math.min(0.062, Math.max(0.028, dur * 0.42));

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startHz, t);
  osc.frequency.exponentialRampToValueAtTime(endHz, t + glideDur);
  osc.frequency.exponentialRampToValueAtTime(endHz * 1.03, t + dur);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.004);
  env.gain.exponentialRampToValueAtTime(peak * 0.38, t + glideDur);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(env);
  connectWithPan(env, pan, t, 0.55);
  osc.start(t);
  osc.stop(t + dur + 0.03);

  // Optional tiny gentle secondary bead bounce (155ms later, like water splash ripple)
  if (withEchoBubble) {
    const t2 = t + 0.155;
    const f2End = endHz * 1.36;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(f2End * 0.38, t2);
    osc2.frequency.exponentialRampToValueAtTime(f2End, t2 + 0.036);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t2);
    g2.gain.linearRampToValueAtTime(peak * 0.32, t2 + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.095);
    osc2.connect(g2);
    connectWithPan(g2, pan * -0.5, t2, 0.65);
    osc2.start(t2);
    osc2.stop(t2 + 0.12);
  }
}

/** Tactile chest wooden-brass latch knock ("찰칵!" before chest lid opens). */
function playChestLatchClick(offset: number, peak = 0.22): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx, pinkBuffer} = bus;
  const t = ctx.currentTime + offset;

  // Warm wooden chest body knock
  const wood = ctx.createOscillator();
  wood.type = 'triangle';
  wood.frequency.setValueAtTime(340, t);
  wood.frequency.exponentialRampToValueAtTime(145, t + 0.045);
  const wg = ctx.createGain();
  wg.gain.setValueAtTime(0.0001, t);
  wg.gain.linearRampToValueAtTime(peak, t + 0.003);
  wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
  wood.connect(wg);
  connectWithPan(wg, -0.1, t, 0.45);
  wood.start(t);
  wood.stop(t + 0.08);

  // Brass latch metallic snap (28ms later)
  const tLatch = t + 0.022;
  const src = ctx.createBufferSource();
  src.buffer = pinkBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.setValueAtTime(2900, tLatch);
  hp.Q.setValueAtTime(3.2, tLatch);
  const lg = ctx.createGain();
  lg.gain.setValueAtTime(0.0001, tLatch);
  lg.gain.linearRampToValueAtTime(peak * 0.85, tLatch + 0.002);
  lg.gain.exponentialRampToValueAtTime(0.0001, tLatch + 0.028);
  src.connect(hp);
  hp.connect(lg);

  const ring = ctx.createOscillator();
  ring.type = 'sine';
  ring.frequency.setValueAtTime(1760, tLatch);
  const rg = ctx.createGain();
  rg.gain.setValueAtTime(0.0001, tLatch);
  rg.gain.linearRampToValueAtTime(peak * 0.25, tLatch + 0.002);
  rg.gain.exponentialRampToValueAtTime(0.0001, tLatch + 0.075);
  ring.connect(rg);

  connectWithPan(lg, 0.12, tLatch, 0.5);
  connectWithPan(rg, 0.12, tLatch, 0.65);
  src.start(tLatch);
  ring.start(tLatch);
  src.stop(tLatch + 0.04);
  ring.stop(tLatch + 0.09);
}

/** Warm acoustic taiko/body pulse (never boomy). */
function playSubPulse(offset: number, startHz: number, endHz: number, dur: number, peak: number): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx, compressor, reverbSend} = bus;
  const t = ctx.currentTime + offset;

  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startHz, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(28, endHz), t + dur * 0.65);

  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  const mallet = ctx.createOscillator();
  const mg = ctx.createGain();
  mallet.type = 'triangle';
  mallet.frequency.setValueAtTime(startHz * 2.1, t);
  mallet.frequency.exponentialRampToValueAtTime(Math.max(40, endHz * 1.4), t + 0.055);
  mg.gain.setValueAtTime(0.0001, t);
  mg.gain.linearRampToValueAtTime(peak * 0.32, t + 0.004);
  mg.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

  osc.connect(g);
  mallet.connect(mg);
  g.connect(compressor);
  mg.connect(compressor);

  const rSend = ctx.createGain();
  rSend.gain.setValueAtTime(0.3, t);
  g.connect(rSend);
  rSend.connect(reverbSend);

  osc.start(t);
  mallet.start(t);
  osc.stop(t + dur + 0.05);
  mallet.stop(t + 0.09);
}

/** Gentle BotW / Anemo airy wind swirl. */
function playAirWhoosh(
  offset: number,
  dur: number,
  fromHz: number,
  toHz: number,
  peak: number,
  q = 1.5,
  pan = 0,
): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx, pinkBuffer} = bus;
  const t = ctx.currentTime + offset;

  const src = ctx.createBufferSource();
  src.buffer = pinkBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(q, t);
  filter.frequency.setValueAtTime(fromHz, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(70, toHz), t + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  src.connect(filter);
  filter.connect(g);
  connectWithPan(g, pan, t, 0.9);
  src.start(t);
  src.stop(t + dur + 0.05);
}

/**
 * Signature Genshin / BotW Crystalline Celesta & Glass Bell.
 */
function playCelestaBell(
  freq: number,
  offset: number,
  dur: number,
  peak = 0.2,
  pan = 0,
): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx} = bus;
  const t = ctx.currentTime + offset;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, t);
  master.gain.linearRampToValueAtTime(peak, t + 0.006);
  master.gain.exponentialRampToValueAtTime(peak * 0.28, t + Math.min(0.32, dur * 0.42));
  master.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  const partials: Array<{ratio: number; amp: number; decayMul: number}> = [
    {ratio: 1.0, amp: 1.0, decayMul: 1.0},
    {ratio: 2.0, amp: 0.38, decayMul: 0.72},
    {ratio: 3.0, amp: 0.14, decayMul: 0.46},
    {ratio: 4.015, amp: 0.07, decayMul: 0.35},
  ];

  for (const p of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * p.ratio, t);

    const pg = ctx.createGain();
    pg.gain.setValueAtTime(p.amp, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + dur * p.decayMul);

    osc.connect(pg);
    pg.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.06);
  }

  const strike = ctx.createOscillator();
  strike.type = 'triangle';
  strike.frequency.setValueAtTime(Math.min(7200, freq * 3.0), t);
  const sg = ctx.createGain();
  sg.gain.setValueAtTime(0.0001, t);
  sg.gain.linearRampToValueAtTime(peak * 0.32, t + 0.002);
  sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
  strike.connect(sg);
  sg.connect(master);
  strike.start(t);
  strike.stop(t + 0.035);

  connectWithPan(master, pan, t, 1.0);
}

/**
 * Genshin Mondstadt/Liyue Acoustic Harp Pluck.
 */
function playHarpPluck(
  freq: number,
  offset: number,
  dur: number,
  peak = 0.16,
  pan = 0,
): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx} = bus;
  const t = ctx.currentTime + offset;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.4, t);
  filter.frequency.setValueAtTime(Math.min(9500, freq * 7.5), t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.55), t + Math.min(0.45, dur * 0.65));

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.007);
  env.gain.exponentialRampToValueAtTime(peak * 0.35, t + dur * 0.38);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  const strA = ctx.createOscillator();
  const strB = ctx.createOscillator();
  const body = ctx.createOscillator();
  strA.type = 'sawtooth';
  strB.type = 'triangle';
  body.type = 'sine';

  strA.frequency.setValueAtTime(freq, t);
  strB.frequency.setValueAtTime(freq * 1.0032, t);
  body.frequency.setValueAtTime(freq, t);

  const gA = ctx.createGain();
  const gB = ctx.createGain();
  const gBody = ctx.createGain();
  gA.gain.setValueAtTime(0.42, t);
  gB.gain.setValueAtTime(0.55, t);
  gBody.gain.setValueAtTime(0.45, t);

  strA.connect(gA);
  strB.connect(gB);
  gA.connect(filter);
  gB.connect(filter);
  filter.connect(env);
  body.connect(gBody);
  gBody.connect(env);

  connectWithPan(env, pan, t, 0.95);

  strA.start(t);
  strB.start(t);
  body.start(t);
  strA.stop(t + dur + 0.06);
  strB.stop(t + dur + 0.06);
  body.stop(t + dur + 0.06);
}

/**
 * Warm Acoustic Piano Bloom.
 */
function playPianoNote(
  freq: number,
  offset: number,
  dur: number,
  peak = 0.16,
  pan = 0,
): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx} = bus;
  const t = ctx.currentTime + offset;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(0.7, t);
  filter.frequency.setValueAtTime(Math.min(7200, freq * 5.2), t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.8), t + dur * 0.75);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.009);
  env.gain.exponentialRampToValueAtTime(peak * 0.42, t + dur * 0.32);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  const fund = ctx.createOscillator();
  const h2 = ctx.createOscillator();
  const h3 = ctx.createOscillator();
  fund.type = 'triangle';
  h2.type = 'sine';
  h3.type = 'sine';

  fund.frequency.setValueAtTime(freq, t);
  h2.frequency.setValueAtTime(freq * 2.001, t);
  h3.frequency.setValueAtTime(freq * 3.002, t);

  const g2 = ctx.createGain();
  const g3 = ctx.createGain();
  g2.gain.setValueAtTime(0.36, t);
  g3.gain.setValueAtTime(0.14, t);

  fund.connect(filter);
  h2.connect(g2);
  h3.connect(g3);
  g2.connect(filter);
  g3.connect(filter);
  filter.connect(env);

  connectWithPan(env, pan, t, 0.92);

  fund.start(t);
  h2.start(t);
  h3.start(t);
  fund.stop(t + dur + 0.06);
  h2.stop(t + dur + 0.06);
  h3.stop(t + dur + 0.06);
}

/** Warm Fantasy String Swell. */
function playFantasyStrings(
  freq: number,
  offset: number,
  dur: number,
  peak = 0.1,
  cutoffHz = 1450,
  pan = 0,
  slideToHz?: number,
): void {
  const bus = getBus();
  if (!bus) return;
  const {ctx} = bus;
  const t = ctx.currentTime + offset;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(0.75, t);
  filter.frequency.setValueAtTime(cutoffHz * 0.52, t);
  filter.frequency.linearRampToValueAtTime(cutoffHz * 1.35, t + Math.min(0.22, dur * 0.3));
  filter.frequency.exponentialRampToValueAtTime(Math.max(200, cutoffHz * 0.5), t + dur);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + Math.min(0.08, dur * 0.22));
  env.gain.setValueAtTime(peak * 0.86, t + dur * 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  const oscC = ctx.createOscillator();
  oscA.type = 'triangle';
  oscB.type = 'sawtooth';
  oscC.type = 'sawtooth';

  oscA.frequency.setValueAtTime(freq, t);
  oscB.frequency.setValueAtTime(freq * 1.0032, t);
  oscC.frequency.setValueAtTime(freq * 0.9968, t);
  if (slideToHz) {
    oscA.frequency.exponentialRampToValueAtTime(slideToHz, t + dur);
    oscB.frequency.exponentialRampToValueAtTime(slideToHz * 1.0032, t + dur);
    oscC.frequency.exponentialRampToValueAtTime(slideToHz * 0.9968, t + dur);
  }

  const gB = ctx.createGain();
  const gC = ctx.createGain();
  gB.gain.setValueAtTime(0.24, t);
  gC.gain.setValueAtTime(0.24, t);

  oscA.connect(filter);
  oscB.connect(gB);
  oscC.connect(gC);
  gB.connect(filter);
  gC.connect(filter);
  filter.connect(env);

  connectWithPan(env, pan, t, 0.95);

  oscA.start(t);
  oscB.start(t);
  oscC.start(t);
  oscA.stop(t + dur + 0.06);
  oscB.stop(t + dur + 0.06);
  oscC.stop(t + dur + 0.06);
}

/** Genshin Starlight & Dewdrop Shimmer Dust (alternating stereo fairy chime + water droplets). */
function playStarlightDust(baseOffset: number, notes: number[], stepSec = 0.048, peak = 0.075): void {
  notes.forEach((hz, i) => {
    const pan = Math.max(-0.85, Math.min(0.85, i % 2 === 0 ? -0.35 - i * 0.06 : 0.35 + i * 0.06));
    playCelestaBell(hz, baseOffset + i * stepSec, 0.55 + i * 0.06, peak * (1 - i * 0.06), pan);
    if (i % 2 === 1) {
      playWaterDrop(hz * 0.5, baseOffset + i * stepSec + 0.015, 0.12, peak * 0.85, -pan * 0.7, 0.35, false);
    }
  });
}

/** Exported viral Shorts-style Water-Droplet pop ("뾱~ / 뾰옹!") sound. */
export function playWaterDropSound(up = true): void {
  if (isSfxMuted()) return;
  if (up) {
    playWaterDrop(1280, 0.0, 0.145, 0.34, 0, 0.33, true);
  } else {
    playWaterDrop(920, 0.0, 0.135, 0.28, 0, 0.38, false);
  }
}

/** Crisp single liquid water-droplet tick for animated LP counter. */
export function playLpTick(up = true): void {
  if (isSfxMuted()) return;
  if (up) {
    playWaterDrop(1420, 0, 0.095, 0.18, 0.14, 0.36, false);
  } else {
    playWaterDrop(880, 0, 0.095, 0.15, -0.14, 0.42, false);
  }
}

/**
 * Genshin Impact Treasure Chest Opening ("원신 보물상자 열기") on Profit/Win!
 * 1) 0.00s: Tactile wooden chest & brass latch click ("찰칵")
 * 2) 0.04s: Luminous wind swirl + ascending harp loot glissando
 * 3) 0.16s: Iconic Genshin Treasure Sparkle Fanfare (D-major/Lydian celesta + water-drop mora/primogem shimmer)
 */
export function playWinSound(grade?: string): void {
  if (isSfxMuted()) return;
  triggerDuck(1050);

  // 1. Chest latch click & gentle open whoosh
  playChestLatchClick(0.0, 0.24);
  playSubPulse(0.03, 118, 52, 0.3, 0.26);
  playAirWhoosh(0.03, 0.48, 620, 4400, 0.14, 1.4, 0);

  // 2. Warm chest bloom chord + quick rising harp glissando (A4 - D5 - E5 - F#5 - A5)
  playPianoNote(146.83, 0.05, 0.92, 0.15, -0.22); // D3
  playPianoNote(220.0, 0.06, 0.9, 0.14, 0.22); // A3
  playHarpPluck(587.33, 0.045, 0.52, 0.15, -0.35); // D5
  playHarpPluck(659.25, 0.085, 0.54, 0.15, 0.32); // E5
  playHarpPluck(739.99, 0.125, 0.58, 0.16, -0.25); // F#5
  playHarpPluck(880.0, 0.165, 0.65, 0.17, 0.25); // A5

  // 3. Signature Genshin Treasure Loot Burst (bright D6 - E6 - F#6 - A6 bells + water-drop loot sparkles)
  playCelestaBell(1174.66, 0.21, 0.92, 0.19, -0.18); // D6
  playCelestaBell(1479.98, 0.275, 1.05, 0.19, 0.2); // F#6
  playWaterDrop(1244.51, 0.22, 0.14, 0.16, -0.28, 0.34, false);
  playWaterDrop(1661.22, 0.31, 0.15, 0.16, 0.28, 0.35, true);

  if (grade === 'S' || grade === 'S+') {
    // Precious / Luxurious Chest Bloom!
    playCelestaBell(1760.0, 0.34, 1.15, 0.18, 0); // A6
    playStarlightDust(0.36, [1760.0, 2217.46, 2349.32, 2959.96], 0.048, 0.085);
    if (grade === 'S+') {
      playFantasyStrings(293.66, 0.18, 1.25, 0.095, 1750, 0); // D4 radiant strings
      playAirWhoosh(0.24, 0.72, 2200, 7400, 0.1, 1.9, 0.1);
    }
  }
}

/**
 * Raindrop & bittersweet BotW piano cadence on normal loss;
 * Solemn cathedral bell toll + heavy raindrop on liquidation (청산).
 */
export function playLossSound(liquidated = false): void {
  if (isSfxMuted()) return;
  triggerDuck(liquidated ? 1450 : 780);

  if (liquidated) {
    playSubPulse(0, 118, 34, 0.85, 0.48);
    playAirWhoosh(0, 0.88, 1400, 180, 0.26, 1.1, 0);
    playFantasyStrings(146.83, 0.0, 1.15, 0.14, 760, -0.25, 130.81);
    playFantasyStrings(110.0, 0.16, 1.28, 0.15, 580, 0.25, 73.42);
    playPianoNote(293.66, 0.0, 0.72, 0.17, -0.15);
    playPianoNote(261.63, 0.18, 0.75, 0.16, 0.18);
    playPianoNote(220.0, 0.36, 0.92, 0.16, -0.12);
    playCelestaBell(349.23, 0.04, 1.1, 0.1, 0.1);
    playWaterDrop(680.0, 0.42, 0.16, 0.18, -0.2, 0.38, true);
  } else {
    playSubPulse(0, 92, 44, 0.28, 0.2);
    playPianoNote(220.0, 0.0, 0.55, 0.13, -0.18);
    playWaterDrop(1046.5, 0.0, 0.14, 0.19, 0.22, 0.35, false);
    playWaterDrop(820.0, 0.11, 0.15, 0.18, -0.18, 0.38, true);
    playPianoNote(440.0, 0.18, 0.62, 0.12, 0.1);
  }
}

/**
 * Grand Promotion Fanfare (Chest + Radiant 5-Star Blossom Climax).
 */
export function playPromoFanfare(): void {
  if (isSfxMuted()) return;
  triggerDuck(1900);

  playChestLatchClick(0.0, 0.2);
  playSubPulse(0, 106, 46, 0.42, 0.34);
  playAirWhoosh(0, 0.68, 520, 4800, 0.18, 1.3, 0);
  playFantasyStrings(146.83, 0.0, 0.72, 0.11, 1180, -0.3);
  playFantasyStrings(220.0, 0.12, 0.72, 0.11, 1380, 0.3);

  playHarpPluck(587.33, 0.0, 0.58, 0.15, -0.35);
  playHarpPluck(659.25, 0.075, 0.58, 0.15, 0.32);
  playHarpPluck(739.99, 0.15, 0.62, 0.16, -0.26);
  playHarpPluck(880.0, 0.225, 0.68, 0.17, 0.26);
  playCelestaBell(987.77, 0.3, 0.78, 0.17, -0.18);
  playCelestaBell(1174.66, 0.38, 0.85, 0.19, 0.18);

  playSubPulse(0.48, 146.83, 44, 0.72, 0.4);
  playAirWhoosh(0.46, 1.05, 1800, 7600, 0.15, 1.7, 0);

  playPianoNote(146.83, 0.48, 1.45, 0.18, -0.25);
  playPianoNote(293.66, 0.48, 1.45, 0.16, 0.25);
  playFantasyStrings(293.66, 0.48, 1.55, 0.12, 1850, -0.38);
  playFantasyStrings(369.99, 0.48, 1.55, 0.11, 1950, 0.38);
  playFantasyStrings(440.0, 0.48, 1.55, 0.11, 2000, 0);

  playCelestaBell(1174.66, 0.49, 1.65, 0.2, -0.22);
  playCelestaBell(1479.98, 0.54, 1.6, 0.16, 0.24);
  playWaterDrop(1479.98, 0.52, 0.15, 0.18, -0.3, 0.34, true);
  playStarlightDust(0.62, [1760.0, 2217.46, 2349.32, 2959.96], 0.06, 0.085);
}

/** Gentle sunset piano & raindrop descending cadence on demotion. */
export function playDemoteSound(): void {
  if (isSfxMuted()) return;
  triggerDuck(1200);

  playSubPulse(0, 102, 38, 0.52, 0.34);
  playAirWhoosh(0, 0.58, 1300, 240, 0.14, 1.5, 0);

  playFantasyStrings(293.66, 0.0, 0.58, 0.11, 950, -0.2);
  playPianoNote(587.33, 0.0, 0.55, 0.15, -0.25);
  playWaterDrop(1046.5, 0.14, 0.15, 0.18, 0.22, 0.35, false);
  playHarpPluck(440.0, 0.32, 0.72, 0.14, -0.15);
  playFantasyStrings(174.61, 0.42, 0.92, 0.12, 680, 0.15, 146.83);
  playWaterDrop(760.0, 0.46, 0.16, 0.18, 0, 0.38, true);
}

/** Genshin Commission / Chest Claimed Reward Motif with crystal droplets. */
export function playQuestClaimSound(): void {
  if (isSfxMuted()) return;
  triggerDuck(1150);

  playChestLatchClick(0.0, 0.18);
  playSubPulse(0.02, 124, 54, 0.24, 0.22);
  playAirWhoosh(0.05, 0.58, 2000, 6500, 0.11, 1.9, 0);

  playHarpPluck(392.0, 0.03, 0.72, 0.14, -0.28);
  playHarpPluck(587.33, 0.08, 0.72, 0.14, 0.28);
  playCelestaBell(783.99, 0.03, 0.48, 0.17, -0.25);
  playCelestaBell(880.0, 0.1, 0.48, 0.17, 0.22);
  playCelestaBell(987.77, 0.17, 0.52, 0.18, -0.18);
  playCelestaBell(1174.66, 0.24, 0.95, 0.21, 0.14);
  playWaterDrop(1480.0, 0.28, 0.15, 0.19, 0, 0.34, true);
  playStarlightDust(0.32, [1975.53, 2349.32, 3135.96], 0.055, 0.07);
}

/**
 * Genshin Treasure / Constellation Streak Motif (2..7+ streak).
 */
export function playStreakSound(streak: number): void {
  if (isSfxMuted()) return;
  const s = Math.max(2, Math.min(8, Math.floor(streak)));
  const lift = Math.pow(2, (s - 2) / 12);
  const root = 293.66 * lift;

  triggerDuck(s >= 5 ? 1750 : 1200);
  playChestLatchClick(0.0, 0.2);
  playSubPulse(0.02, 114 + s * 5, 44, 0.38, 0.32);
  playAirWhoosh(0.02, 0.5, 800, 4200 + s * 320, 0.14, 1.5, 0);

  playPianoNote(root * 0.5, 0.03, 0.78, 0.15, -0.25);
  playHarpPluck(root, 0.03, 0.62, 0.15, -0.3);
  playHarpPluck(root * 1.25, 0.085, 0.65, 0.15, 0.28);
  playHarpPluck(root * 1.5, 0.145, 0.72, 0.16, -0.18);

  playCelestaBell(root * 2, 0.07, 0.62, 0.16, -0.22);
  playCelestaBell(root * 2.5, 0.14, 0.72, 0.18, 0.24);
  playCelestaBell(root * 3, 0.21, 0.95, 0.2, 0);
  playWaterDrop(root * 3, 0.22, 0.14, 0.17, 0.24, 0.35, true);

  if (s >= 5) {
    playSubPulse(0.26, 146, 40, 0.65, 0.4);
    playAirWhoosh(0.22, 0.92, 2200, 7400, 0.15, 1.6, 0);
    playFantasyStrings(root, 0.24, 1.25, 0.11, 1850, -0.3);
    playFantasyStrings(root * 1.5, 0.24, 1.25, 0.1, 2000, 0.3);
    playWaterDrop(root * 4, 0.27, 0.15, 0.19, -0.22, 0.34, true);
    playStarlightDust(0.3, [root * 4, root * 5, root * 6, root * 7.5], 0.052, 0.085);
  }
}
