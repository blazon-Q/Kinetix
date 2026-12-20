const SFX_KEY = 'kinetix-sfx';

let audioCtx: AudioContext | null = null;

export function isSfxEnabled(): boolean {
  try {
    return localStorage.getItem(SFX_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSfxEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SFX_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage errors
  }
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined' || !isSfxEnabled()) return null;
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.08
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Crisp two-note handheld menu confirm chime */
export function playTap(): void {
  const ctx = getContext();
  if (!ctx) return;
  playTone(ctx, 660, 0, 0.07, 'triangle', 0.05);
}

/** Energetic ascending 3-note route start chime */
export function playRouteStart(): void {
  const ctx = getContext();
  if (!ctx) return;
  playTone(ctx, 523.25, 0, 0.11, 'triangle', 0.08);
  playTone(ctx, 659.25, 0.09, 0.11, 'triangle', 0.08);
  playTone(ctx, 783.99, 0.18, 0.22, 'triangle', 0.09);
}

/** Uplifting 4-note route cleared victory fanfare */
export function playVictory(): void {
  const ctx = getContext();
  if (!ctx) return;
  playTone(ctx, 523.25, 0, 0.12, 'triangle', 0.09);
  playTone(ctx, 659.25, 0.1, 0.12, 'triangle', 0.09);
  playTone(ctx, 783.99, 0.2, 0.14, 'triangle', 0.09);
  playTone(ctx, 1046.5, 0.32, 0.36, 'triangle', 0.11);
}

/** Sparkly rising arpeggio when unlocking a new badge */
export function playBadgeUnlock(): void {
  const ctx = getContext();
  if (!ctx) return;
  playTone(ctx, 587.33, 0, 0.1, 'sine', 0.08);
  playTone(ctx, 739.99, 0.08, 0.1, 'sine', 0.08);
  playTone(ctx, 880, 0.16, 0.1, 'sine', 0.08);
  playTone(ctx, 1174.66, 0.25, 0.4, 'triangle', 0.1);
}
