'use client';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', gainVal = 0.08, delaySec = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec);
}

export function playBidSound(muted: boolean) {
  if (muted) return;
  playTone(660, 0.09, 'triangle', 0.08, 0);
  playTone(880, 0.11, 'triangle', 0.07, 0.05);
}

export function playSoldSound(muted: boolean) {
  if (muted) return;
  playTone(523.25, 0.14, 'triangle', 0.1, 0);
  playTone(659.25, 0.14, 'triangle', 0.1, 0.1);
  playTone(783.99, 0.25, 'triangle', 0.12, 0.2);
}

export function playUnsoldSound(muted: boolean) {
  if (muted) return;
  playTone(320, 0.15, 'sawtooth', 0.05, 0);
  playTone(240, 0.22, 'sawtooth', 0.05, 0.12);
}
