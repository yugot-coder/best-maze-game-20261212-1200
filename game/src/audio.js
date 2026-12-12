// Aurelia — every sound is synthesised with WebAudio; no audio files.
let ctx = null, muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slide = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + when;
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

export const sfx = {
  step:  () => tone(190 + Math.random() * 60, 0.07, 'triangle', 0.025),
  bump:  () => tone(90, 0.12, 'sine', 0.08, 0, -40),
  gem:   (n = 0) => { tone(880 + n * 90, 0.22, 'sine', 0.11); tone(1320 + n * 90, 0.3, 'sine', 0.07, 0.06); },
  key:   () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.11, i * 0.09)),
  locked:() => { tone(220, 0.16, 'square', 0.05); tone(185, 0.22, 'square', 0.05, 0.13); },
  hint:  () => tone(1175, 0.4, 'sine', 0.08, 0, 300),
  win:   () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.55, 'triangle', 0.12, i * 0.14)),
  start: () => [392, 523, 659].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, i * 0.1)),
};
