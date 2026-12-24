const MUTE_KEY = 'earth_online_sound_muted_v1';

let audioCtx: AudioContext | null = null;

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore vibration errors
    }
  }
}

function getCtx(): AudioContext | null {
  if (isSoundMuted() || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delay = 0,
  endFreq?: number
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playFakeBadge() {
  playTone(980, 0.08, 'sine', 0.06, 0, 1320);
}

export function playUnlock() {
  playTone(523.25, 0.12, 'triangle', 0.08, 0);
  playTone(659.25, 0.14, 'triangle', 0.08, 0.08);
  playTone(783.99, 0.24, 'triangle', 0.09, 0.16);
}

export function playTrapReceipt() {
  playTone(420, 0.11, 'square', 0.045, 0, 310);
  playTone(260, 0.18, 'square', 0.045, 0.1, 180);
  vibrate(35);
}

export function playDopamineHit() {
  playTone(580, 0.09, 'sine', 0.09, 0, 920);
  playTone(920, 0.14, 'triangle', 0.07, 0.06, 1280);
}

export function playCalmSkip() {
  playTone(280, 0.08, 'sine', 0.05, 0, 220);
}

export function playCorrect() {
  playTone(660, 0.09, 'triangle', 0.08, 0);
  playTone(880, 0.12, 'triangle', 0.07, 0.06);
}

export function playWrong() {
  playTone(210, 0.14, 'sawtooth', 0.045, 0, 145);
  vibrate(40);
}

export function playBalloonPump(pumpNumber: number) {
  const base = 240 + Math.min(12, pumpNumber) * 42;
  playTone(base, 0.11, 'sine', 0.08, 0, base + 95);
}

export function playAlarmPulse() {
  playTone(135, 0.12, 'sine', 0.1, 0, 88);
  playTone(125, 0.1, 'sine', 0.08, 0.13, 82);
}

export function playBalloonPop() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const bufferSize = Math.floor(ctx.sampleRate * 0.16);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1600, now);
  filter.frequency.exponentialRampToValueAtTime(220, now + 0.15);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
  vibrate([60, 30, 80]);
}

export function playHoldTick(progress01: number) {
  const freq = 300 + progress01 * 480;
  playTone(freq, 0.07, 'sine', 0.045, 0, freq + 30);
}

export function playRevealTick() {
  playTone(760, 0.04, 'triangle', 0.04, 0, 620);
}

export function playStamp() {
  playTone(150, 0.22, 'triangle', 0.13, 0, 58);
  playTone(440, 0.28, 'sine', 0.07, 0.04);
  vibrate(50);
}
