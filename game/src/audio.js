// audio.js — every sound Cloudroot makes, built from oscillators at runtime.
//
// Nothing is downloaded: musical cues are short oscillator envelopes, and impacts are
// filtered bursts of one looping noise buffer. Browsers keep an AudioContext suspended
// until the player gestures, so ensure() is called from the Start button; it also starts
// the high-altitude wind bed that sits under the whole run.

const MASTER_LEVEL = 0.5;

export class Sound {
  constructor() {
    this.ctx = null;
    this.out = null;
    this.noise = null;
    this.wind = null;
    this.muted = false;
  }

  // Safe to call on every click; builds the context only once.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;

    this.ctx = new AudioCtor();
    this.out = this.ctx.createGain();
    this.out.gain.value = MASTER_LEVEL;
    this.out.connect(this.ctx.destination);

    const frames = Math.floor(this.ctx.sampleRate * 2);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;

    this.startWind();
    return true;
  }

  // A slow filtered noise bed with a drifting amplitude: the sound of standing in the sky.
  startWind() {
    if (!this.ctx || this.wind) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;

    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 430;
    band.Q.value = 0.75;

    const level = this.ctx.createGain();
    level.gain.value = 0.038;

    const swing = this.ctx.createOscillator();
    swing.frequency.value = 0.09;
    const depth = this.ctx.createGain();
    depth.gain.value = 0.025;
    swing.connect(depth);
    depth.connect(level.gain);

    source.connect(band);
    band.connect(level);
    level.connect(this.out);
    source.start();
    swing.start();
    this.wind = level;
  }

  // One note: pitch, optional sweep, fast attack, exponential decay.
  tone({
    freq = 440,
    to = null,
    type = 'sine',
    duration = 0.2,
    gain = 0.2,
    delay = 0,
    detune = 0,
    attack = 0.012,
  }) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freq, start);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(amp);
    amp.connect(this.out);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  // A filtered burst of the noise buffer: pick strikes, rubble, gusts.
  burst({ duration = 0.25, gain = 0.2, freq = 900, type = 'lowpass', delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;

    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(Math.max(0.0002, gain), start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(filter);
    filter.connect(amp);
    amp.connect(this.out);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  mine() {
    this.tone({ freq: 235, to: 92, type: 'triangle', duration: 0.1, gain: 0.15 });
    this.burst({ duration: 0.09, gain: 0.08, freq: 1600 });
  }

  place() {
    const pitch = 315 + Math.random() * 65;
    this.tone({ freq: pitch, to: pitch * 0.6, type: 'square', duration: 0.09, gain: 0.085 });
    this.burst({ duration: 0.06, gain: 0.05, freq: 720 });
  }

  crystal() {
    this.tone({ freq: 880, duration: 0.5, gain: 0.16 });
    this.tone({ freq: 1320, duration: 0.6, gain: 0.11, delay: 0.06 });
    this.tone({ freq: 1760, duration: 0.45, gain: 0.06, delay: 0.12 });
    this.tone({ freq: 880, type: 'triangle', duration: 0.4, gain: 0.05, detune: 7 });
  }

  // Deep gold bell, lower and longer than a cyan strike, with a shimmer above it.
  sun() {
    this.tone({ freq: 392, duration: 0.9, gain: 0.18 });
    this.tone({ freq: 587, duration: 0.95, gain: 0.13, delay: 0.04 });
    this.tone({ freq: 784, duration: 1.1, gain: 0.09, delay: 0.1 });
    this.tone({ freq: 1175, duration: 0.8, gain: 0.05, delay: 0.16, detune: 5 });
    this.tone({ freq: 1568, duration: 1.2, gain: 0.045, delay: 0.22 });
    this.burst({ duration: 0.5, gain: 0.06, freq: 2400 });
  }

  // Each further shard in a chain climbs a step.
  combo(level) {
    const base = 660 + level * 220;
    this.tone({ freq: base, to: base * 1.5, duration: 0.22, gain: 0.1 });
    this.tone({ freq: base * 2, duration: 0.18, gain: 0.045, delay: 0.05 });
  }

  // The fifth shard of a chain: a bright three-note firework.
  resonance() {
    [988, 1319, 1760].forEach((freq, index) => {
      this.tone({ freq, type: 'triangle', duration: 0.45, gain: 0.1, delay: index * 0.07 });
      this.tone({ freq: freq * 2, duration: 0.3, gain: 0.035, delay: 0.02 + index * 0.07 });
    });
    this.burst({ duration: 0.45, gain: 0.09, freq: 2800, type: 'highpass' });
  }

  feather() {
    this.tone({ freq: 700, to: 1400, type: 'triangle', duration: 0.35, gain: 0.1 });
    this.tone({ freq: 1050, to: 2100, duration: 0.3, gain: 0.05, delay: 0.06 });
    this.tone({ freq: 1900, duration: 0.5, gain: 0.035, delay: 0.12 });
  }

  seed() {
    this.tone({ freq: 520, duration: 0.14, gain: 0.09 });
    this.tone({ freq: 780, duration: 0.12, gain: 0.05, delay: 0.07 });
  }

  // A rising arpeggio: the ground taking hold.
  grow() {
    for (let step = 0; step < 5; step += 1) {
      this.tone({ freq: 260 * 1.22 ** step, duration: 0.35, gain: 0.09, delay: step * 0.085 });
    }
    this.burst({ duration: 0.6, gain: 0.05, freq: 500 });
  }

  crumble() {
    this.tone({ freq: 72, to: 38, duration: 0.7, gain: 0.22 });
    this.burst({ duration: 0.8, gain: 0.15, freq: 320 });
  }

  win() {
    [523, 659, 784, 1047, 1319].forEach((freq, index) => {
      this.tone({ freq, duration: 0.7, gain: 0.13, delay: index * 0.11 });
    });
  }

  // On top of win(): a held chord under a bright run of notes.
  fanfare() {
    [261, 392, 523].forEach((freq, index) => {
      this.tone({ freq, duration: 1.8, gain: 0.06, delay: 0.18 + index * 0.02 });
    });
    [784, 988, 1175, 1568].forEach((freq, index) => {
      this.tone({ freq, type: 'triangle', duration: 0.5, gain: 0.055, delay: 0.42 + index * 0.1 });
    });
    this.burst({ duration: 1.4, gain: 0.05, freq: 3000, type: 'highpass' });
  }

  lose() {
    [392, 330, 262, 196].forEach((freq, index) => {
      this.tone({ freq, type: 'triangle', duration: 0.6, gain: 0.15, delay: index * 0.16 });
    });
    this.burst({ duration: 1.2, gain: 0.1, freq: 220 });
  }
}
