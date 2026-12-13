// Procedural WebAudio: tiny synth voices for UI, steel, arrows, fire and fanfare.
// No audio files, no network. Created lazily on the first user gesture.
let ctx = null, master = null, muted = false;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    return true;
  } catch { return false; }
}

function tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
  if (!ensure() || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.4, freq = 1200, delay = 0) {
  if (!ensure() || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.25); },
  move() { noise(0.12, 0.12, 500); tone(220, 0.1, 'sine', 0.12, 180); },
  sword() { noise(0.16, 0.4, 2600); tone(180, 0.14, 'square', 0.16, 70); },
  arrow() { noise(0.2, 0.25, 1800); tone(900, 0.18, 'sine', 0.1, 300); },
  fire() { noise(0.45, 0.5, 700); tone(120, 0.4, 'sawtooth', 0.2, 45); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.22, null, i * 0.09)); },
  hurt() { tone(160, 0.16, 'square', 0.2, 90); },
  miss() { noise(0.14, 0.18, 3200); },
  shield() { tone(440, 0.25, 'triangle', 0.3, 660); },
  death() { tone(320, 0.5, 'triangle', 0.3, 60); },
  turn() { tone(392, 0.12, 'triangle', 0.22); tone(587, 0.16, 'triangle', 0.22, null, 0.1); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.3, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.28, null, i * 0.16)); },
  toggleMute() { muted = !muted; return muted; },
  get muted() { return muted; },
};
