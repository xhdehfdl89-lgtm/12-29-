import {getSharedAudioContext, getSharedReverbBuffer, onSfxDuck} from './gameSounds';

const BGM_MUTE_KEY = 'trading_game_bgm_muted_v1';
const BGM_VOL_KEY = 'trading_game_bgm_volume_v1';

/**
 * Silver Palace inspired Victorian Gaslamp Urban-Fantasy 6/8 Waltz Progression (G minor):
 * Gm9 -> Ebmaj7 -> Cm9 -> D7#5/D7 (aristocratic clockwork mystery, rain & chamber strings)
 */
const SILVER_BARS = [
  // Bar 1: Gm9 (G2 bass, velvety minor 9 chamber pad, music-box waltz motif)
  {
    bass: 98.0, // G2
    cello: 196.0, // G3
    pad: [196.0, 233.08, 293.66, 392.0], // G3 Bb3 D4 G4
    arp: [392.0, 466.16, 587.33, 698.46, 587.33, 466.16], // G4 Bb4 D5 F5 D5 Bb4
    lead: [783.99, null, 698.46, 587.33, null, 466.16], // G5 - F5 D5 - Bb4
  },
  // Bar 2: Ebmaj7#11 (Eb2 bass, luminous noir contrast)
  {
    bass: 77.78, // Eb2
    cello: 155.56, // Eb3
    pad: [155.56, 233.08, 293.66, 349.23], // Eb3 Bb3 D4 F4
    arp: [311.13, 392.0, 466.16, 587.33, 466.16, 392.0], // Eb4 G4 Bb4 D5 Bb4 G4
    lead: [622.25, null, 587.33, 466.16, null, 392.0], // Eb5 - D5 Bb4 - G4
  },
  // Bar 3: Cm9 (C2/C3 bass, rainy cobblestone melancholy)
  {
    bass: 65.41, // C2
    cello: 130.81, // C3
    pad: [130.81, 196.0, 233.08, 311.13], // C3 G3 Bb3 Eb4
    arp: [261.63, 311.13, 392.0, 466.16, 587.33, 392.0], // C4 Eb4 G4 Bb4 D5 G4
    lead: [523.25, null, 587.33, 622.25, null, 587.33], // C5 - D5 Eb5 - D5
  },
  // Bar 4: D7sus4 -> D7(b9) (harmonic-minor Victorian intrigue turnaround via F#!)
  {
    bass: 73.42, // D2
    cello: 146.83, // D3
    pad: [146.83, 220.0, 261.63, 369.99], // D3 A3 C4 F#4
    arp: [293.66, 369.99, 440.0, 523.25, 440.0, 369.99], // D4 F#4 A4 C5 A4 F#4
    lead: [587.33, null, 523.25, 466.16, null, 440.0], // D5 - C5 Bb4 - A4
  },
] as const;

let isPlaying = false;
let gameActive = false;
let intensity = 0; // 0 = calm gaslamp rain, 1 = streak tension, 2 = promo climax
let stepTimer: number | null = null;
let stepIdx = 0;
let unsubDuck: (() => void) | null = null;
let duckTimer: number | null = null;

let bus: {
  ctx: AudioContext;
  master: GainNode;
  duck: GainNode;
  padFilter: BiquadFilterNode;
  reverb: ConvolverNode | null;
  delayL: DelayNode;
  delayR: DelayNode;
} | null = null;

export const BGM_SYNC_EVENT = 'trading-bgm-sync';

function emitBgmSync(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(BGM_SYNC_EVENT, {
        detail: {muted: isBgmMuted(), volume: getBgmVolume(), playing: isPlaying},
      }),
    );
  } catch {
    // ignore
  }
}

export function isBgmMuted(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(BGM_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setBgmMuted(muted: boolean): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(BGM_MUTE_KEY, muted ? '1' : '0');
    }
  } catch {
    // ignore
  }
  syncBgmPlayback();
  emitBgmSync();
}

export function toggleBgmMuted(): boolean {
  const next = !isBgmMuted();
  setBgmMuted(next);
  return next;
}

export function getBgmVolume(): number {
  if (typeof window === 'undefined') return 0.42;
  try {
    const raw = window.localStorage.getItem(BGM_VOL_KEY);
    if (raw == null) return 0.42;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.42;
  } catch {
    return 0.42;
  }
}

export function setBgmVolume(vol: number): void {
  const clamped = Math.max(0, Math.min(1, vol));
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(BGM_VOL_KEY, String(clamped));
    }
  } catch {
    // ignore
  }
  if (bus) {
    bus.master.gain.setTargetAtTime(isBgmMuted() ? 0 : clamped * 0.56, bus.ctx.currentTime, 0.08);
  }
  emitBgmSync();
}

function ensureBus() {
  const ctx = getSharedAudioContext();
  if (!ctx) return null;
  if (!bus) {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);

    const duck = ctx.createGain();
    duck.gain.setValueAtTime(1, ctx.currentTime);

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.Q.setValueAtTime(0.75, ctx.currentTime);
    padFilter.frequency.setValueAtTime(760, ctx.currentTime);

    // Dotted-eighth stereo chamber echo (adds aristocratic hall depth to music box & violin)
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.setValueAtTime(0.32, ctx.currentTime);
    delayR.delayTime.setValueAtTime(0.48, ctx.currentTime);
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.setValueAtTime(0.3, ctx.currentTime);
    fbR.gain.setValueAtTime(0.26, ctx.currentTime);
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.setValueAtTime(2600, ctx.currentTime);

    delayL.connect(fbL);
    fbL.connect(dlp);
    dlp.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    const delayWet = ctx.createGain();
    delayWet.gain.setValueAtTime(0.24, ctx.currentTime);
    delayL.connect(delayWet);
    delayR.connect(delayWet);

    let reverb: ConvolverNode | null = null;
    const revBuf = getSharedReverbBuffer();
    if (revBuf) {
      reverb = ctx.createConvolver();
      reverb.buffer = revBuf;
      const revWet = ctx.createGain();
      revWet.gain.setValueAtTime(0.48, ctx.currentTime);
      reverb.connect(revWet);
      revWet.connect(duck);
    }

    padFilter.connect(duck);
    delayWet.connect(duck);
    duck.connect(master);
    master.connect(ctx.destination);

    bus = {ctx, master, duck, padFilter, reverb, delayL, delayR};

    if (!unsubDuck) {
      unsubDuck = onSfxDuck((ms) => {
        if (!bus) return;
        const now = bus.ctx.currentTime;
        bus.duck.gain.cancelScheduledValues(now);
        bus.duck.gain.setTargetAtTime(0.3, now, 0.04);
        if (duckTimer != null) window.clearTimeout(duckTimer);
        duckTimer = window.setTimeout(() => {
          if (!bus) return;
          bus.duck.gain.setTargetAtTime(1, bus.ctx.currentTime, 0.4);
          duckTimer = null;
        }, Math.max(450, ms));
      });
    }
  }
  return bus;
}

/** Velvet Victorian Chamber Strings Swell */
function playChamberStrings(notes: readonly number[], durSec: number): void {
  const b = ensureBus();
  if (!b) return;
  const {ctx, padFilter, reverb} = b;
  const now = ctx.currentTime;

  const targetCutoff = intensity >= 2 ? 1450 : intensity >= 1 ? 1050 : 760;
  padFilter.frequency.setTargetAtTime(targetCutoff, now, 0.7);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.055, now + 0.75);
  g.gain.setValueAtTime(0.048, now + Math.max(1.0, durSec - 0.85));
  g.gain.exponentialRampToValueAtTime(0.0001, now + durSec + 0.45);

  for (const freq of notes) {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'triangle';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, now);
    o2.frequency.setValueAtTime(freq * 1.0034, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.28, now);
    o1.connect(g);
    o2.connect(g2);
    g2.connect(g);
    o1.start(now);
    o2.start(now);
    o1.stop(now + durSec + 0.5);
    o2.stop(now + durSec + 0.5);
  }
  g.connect(padFilter);
  if (reverb) g.connect(reverb);
}

/** Warm Solo Cello / Bowed Bass Sustain */
function playCelloBass(freq: number, celloHz: number, durSec: number): void {
  const b = ensureBus();
  if (!b) return;
  const {ctx, duck, reverb} = b;
  const now = ctx.currentTime;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(intensity >= 1 ? 460 : 320, now);

  const sub = ctx.createOscillator();
  const bow = ctx.createOscillator();
  sub.type = 'sine';
  bow.type = 'sawtooth';
  sub.frequency.setValueAtTime(freq, now);
  bow.frequency.setValueAtTime(celloHz, now);

  const gSub = ctx.createGain();
  const gBow = ctx.createGain();
  gSub.gain.setValueAtTime(0.0001, now);
  gSub.gain.linearRampToValueAtTime(0.11, now + 0.25);
  gSub.gain.setValueAtTime(0.09, now + durSec * 0.72);
  gSub.gain.exponentialRampToValueAtTime(0.0001, now + durSec + 0.28);

  gBow.gain.setValueAtTime(0.0001, now);
  gBow.gain.linearRampToValueAtTime(0.06, now + 0.45);
  gBow.gain.exponentialRampToValueAtTime(0.0001, now + durSec + 0.25);

  sub.connect(gSub);
  bow.connect(lp);
  lp.connect(gBow);
  gSub.connect(duck);
  gBow.connect(duck);
  if (reverb) gBow.connect(reverb);

  sub.start(now);
  bow.start(now);
  sub.stop(now + durSec + 0.35);
  bow.stop(now + durSec + 0.35);
}

/** Delicate Clockwork Music-Box & Harpsichord Note (Silver Palace signature timbre) */
function playMusicBoxNote(freq: number, panRight: boolean, amp: number, bright = false): void {
  const b = ensureBus();
  if (!b) return;
  const {ctx, delayL, delayR, reverb, duck} = b;
  const now = ctx.currentTime;
  const dur = bright ? 1.15 : 0.88;

  const fund = ctx.createOscillator();
  const oct = ctx.createOscillator();
  const chime = ctx.createOscillator();
  fund.type = 'sine';
  oct.type = 'triangle';
  chime.type = 'sine';

  fund.frequency.setValueAtTime(freq, now);
  oct.frequency.setValueAtTime(freq * 2.0, now);
  chime.frequency.setValueAtTime(freq * 4.01, now);

  const gOct = ctx.createGain();
  const gChime = ctx.createGain();
  gOct.gain.setValueAtTime(bright ? 0.32 : 0.2, now);
  gOct.gain.exponentialRampToValueAtTime(0.002, now + dur * 0.55);
  gChime.gain.setValueAtTime(bright ? 0.1 : 0.05, now);
  gChime.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(amp, now + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  fund.connect(env);
  oct.connect(gOct);
  chime.connect(gChime);
  gOct.connect(env);
  gChime.connect(env);

  env.connect(duck);
  env.connect(panRight ? delayR : delayL);
  if (reverb) env.connect(reverb);

  fund.start(now);
  oct.start(now);
  chime.start(now);
  fund.stop(now + dur + 0.06);
  oct.stop(now + dur + 0.06);
  chime.stop(now + 0.24);
}

/** Subtle Noir Raindrop / Pizzicato Cello Pulse */
function playChamberPulse(strength: number, pitchHz = 96): void {
  const b = ensureBus();
  if (!b) return;
  const {ctx, duck, reverb} = b;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(pitchHz, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.26);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.15 * strength, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

  osc.connect(g);
  g.connect(duck);
  if (reverb) g.connect(reverb);
  osc.start(now);
  osc.stop(now + 0.38);
}

function tickBgm(): void {
  if (!isPlaying || !gameActive || isBgmMuted()) return;
  // 6/8 Victorian waltz pulse
  const stepMs = intensity >= 2 ? 360 : intensity >= 1 ? 400 : 440;
  const barStep = stepIdx % 6;
  const bar = SILVER_BARS[Math.floor(stepIdx / 6) % SILVER_BARS.length];

  if (barStep === 0) {
    const barDur = (stepMs * 6) / 1000;
    playChamberStrings(bar.pad, barDur);
    playCelloBass(bar.bass, bar.cello, barDur);
  }

  // Clockwork Victorian Music-Box waltz arpeggio
  const arpFreq = bar.arp[barStep];
  const amp = intensity >= 2 ? 0.072 : intensity >= 1 ? 0.058 : 0.048;
  playMusicBoxNote(
    arpFreq,
    barStep % 2 === 1,
    barStep === 0 || barStep === 3 ? amp * 1.18 : amp,
    false,
  );

  // Haunting Silver Palace upper melody (enters gracefully on beats 1, 3, 4, 6)
  const leadFreq = bar.lead[barStep];
  if (leadFreq) {
    playMusicBoxNote(leadFreq, barStep === 0 || barStep === 4, amp * 1.12, true);
  }

  // Refined chamber waltz bass pulse (1 - . - . - 4 - . - .)
  if (intensity >= 2) {
    if (barStep === 0 || barStep === 2 || barStep === 3 || barStep === 5) {
      playChamberPulse(barStep === 0 ? 1.05 : barStep === 3 ? 0.85 : 0.55, barStep === 0 ? 98 : 114);
    }
  } else if (intensity >= 1) {
    if (barStep === 0 || barStep === 3) {
      playChamberPulse(barStep === 0 ? 0.92 : 0.65, 96);
    }
  } else if (barStep === 0) {
    playChamberPulse(0.6, 92);
  }

  stepIdx += 1;
  stepTimer = window.setTimeout(tickBgm, stepMs);
}

let stateListenerAttached = false;

function attachStateListener(ctx: AudioContext): void {
  if (stateListenerAttached) return;
  stateListenerAttached = true;
  try {
    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'running') {
        syncBgmPlayback();
      }
    });
  } catch {
    // ignore older browsers
  }
}

function syncBgmPlayback(): void {
  const shouldPlay = gameActive && !isBgmMuted();
  if (shouldPlay) {
    const b = ensureBus();
    if (!b) return;
    attachStateListener(b.ctx);
    if (b.ctx.state === 'suspended') {
      void b.ctx
        .resume()
        .then(() => {
          if (gameActive && !isBgmMuted() && b.ctx.state === 'running') {
            syncBgmPlayback();
          }
        })
        .catch(() => {});
      return;
    }
    b.master.gain.setTargetAtTime(getBgmVolume() * 0.56, b.ctx.currentTime, 0.35);
    if (!isPlaying) {
      isPlaying = true;
      stepIdx = 0;
      tickBgm();
      emitBgmSync();
    }
  } else {
    if (stepTimer != null) {
      window.clearTimeout(stepTimer);
      stepTimer = null;
    }
    if (isPlaying) {
      isPlaying = false;
      emitBgmSync();
    }
    if (bus) {
      bus.master.gain.setTargetAtTime(0.0001, bus.ctx.currentTime, 0.25);
    }
  }
}

/** Updates whether the user is currently playing 랜덤게임 and sets musical tension level. */
export function setBgmGameState(active: boolean, tensionLevel = 0): void {
  gameActive = active;
  intensity = Math.max(0, Math.min(2, Math.floor(tensionLevel)));
  syncBgmPlayback();
}

/** Call on user gesture (click/keydown) to unlock Web Audio BGM playback immediately. */
export function unlockBgmOnGesture(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  attachStateListener(ctx);
  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => syncBgmPlayback())
      .catch(() => {});
  } else {
    syncBgmPlayback();
  }
}
