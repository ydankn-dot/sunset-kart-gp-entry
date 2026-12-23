// All sound is synthesized with WebAudio — no audio files. A little engine
// hum that follows the player's speed, skid noise while drifting, and
// one-shot blips for pickups, hits, countdown beeps and the finish fanfare.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let skidSource = null;
let skidGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 70;
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 620;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter).connect(engineGain).connect(master);
  engineOsc.start();

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  skidSource = ctx.createBufferSource();
  skidSource.buffer = noise;
  skidSource.loop = true;
  const skidFilter = ctx.createBiquadFilter();
  skidFilter.type = 'bandpass';
  skidFilter.frequency.value = 1500;
  skidFilter.Q.value = 2.2;
  skidGain = ctx.createGain();
  skidGain.gain.value = 0;
  skidSource.connect(skidFilter).connect(skidGain).connect(master);
  skidSource.start();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

// Called every frame with the player's state.
export function updateEngine(speed, throttle, drifting, racing) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = 62 + Math.abs(speed) * 0.34 + (throttle > 0 ? 26 : 0);
  engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.045 + Math.abs(speed) / 9000 : 0, t, 0.09);
  skidGain.gain.setTargetAtTime(drifting && Math.abs(speed) > 200 ? 0.05 : 0, t, 0.05);
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  countdown(final) { tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.12); },
  pickup() { tone(660, 0.12, 'sine', 0.16, 990); tone(990, 0.16, 'sine', 0.14, 1320, 0.07); },
  itemReady() { tone(784, 0.1, 'triangle', 0.18); tone(1175, 0.18, 'triangle', 0.18, null, 0.08); },
  boost() { tone(300, 0.42, 'sawtooth', 0.1, 980); },
  rocket() { tone(900, 0.5, 'sawtooth', 0.07, 240); },
  hit() { tone(190, 0.34, 'square', 0.16, 70); },
  slip() { tone(700, 0.4, 'sine', 0.15, 180); },
  shield() { tone(520, 0.3, 'sine', 0.14, 780); },
  star() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.16, null, i * 0.09)); },
  lap() { tone(880, 0.14, 'triangle', 0.16); tone(1319, 0.24, 'triangle', 0.16, null, 0.11); },
  fanfare() {
    [523, 523, 523, 659, 784, 1047].forEach((f, i) =>
      tone(f, i === 5 ? 0.7 : 0.17, 'triangle', 0.2, null, i * 0.16));
  },
};
