// audio.js — synthesized WebAudio sound for Cinderwatch Tactics.
// No audio files: every click, bowstring, fireball and victory bell is
// built from oscillators and filtered noise at play time.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

// One enveloped oscillator note. type/freq glide to endFreq over dur.
function tone(type, freq, endFreq, dur, vol, delay = 0) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// Short burst of filtered noise: footsteps, impacts, fire.
function noise(dur, vol, filterFreq, delay = 0, type = 'lowpass') {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  unlock() { ensureContext(); },
  click() { tone('triangle', 720, 520, 0.07, 0.12); },
  select() { tone('sine', 520, 780, 0.09, 0.14); },
  step() { noise(0.07, 0.1, 700); },
  bow() { noise(0.16, 0.16, 3200, 0, 'bandpass'); tone('sine', 1400, 500, 0.14, 0.05); },
  sword() { noise(0.12, 0.2, 5200, 0, 'highpass'); tone('square', 900, 240, 0.1, 0.05); },
  hit() { noise(0.14, 0.28, 900); tone('sine', 180, 60, 0.16, 0.3); },
  miss() { noise(0.18, 0.1, 2400, 0, 'bandpass'); },
  fire() { noise(0.5, 0.32, 600); tone('sawtooth', 160, 45, 0.45, 0.16); },
  heal() { [523, 659, 784].forEach((f, i) => tone('sine', f, f, 0.32, 0.13, i * 0.09)); },
  shield() { tone('triangle', 330, 495, 0.25, 0.16); tone('sine', 660, 660, 0.3, 0.08, 0.05); },
  poison() { tone('sine', 880, 320, 0.3, 0.12); noise(0.25, 0.08, 1800, 0, 'bandpass'); },
  death() { tone('sawtooth', 300, 55, 0.5, 0.16); noise(0.35, 0.18, 500); },
  turn() { tone('triangle', 440, 440, 0.12, 0.1); tone('triangle', 587, 587, 0.16, 0.1, 0.1); },
  victory() {
    [392, 523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.55, 0.18, i * 0.14));
    tone('sine', 1319, 1319, 0.9, 0.1, 0.72);
  },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f * 0.97, 0.6, 0.16, i * 0.22)); },
};

// Slow plucked-string loop in D minor — quiet enough to think over.
const MUSIC_NOTES = [146.8, 220, 174.6, 261.6, 196, 293.7, 220, 174.6,
  146.8, 220, 349.2, 293.7, 261.6, 220, 196, 164.8];

export function startMusic() {
  if (musicTimer || muted) return;
  ensureContext();
  musicTimer = setInterval(() => {
    if (muted || !ctx) return;
    const note = MUSIC_NOTES[musicStep % MUSIC_NOTES.length];
    tone('triangle', note, note * 0.995, 0.85, 0.055);
    if (musicStep % 4 === 0) tone('sine', note / 2, note / 2, 1.6, 0.05);
    musicStep++;
  }, 620);
}

export function toggleMute() {
  muted = !muted;
  if (muted && musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  } else if (!muted) {
    startMusic();
  }
  return muted;
}

export function isMuted() { return muted; }
