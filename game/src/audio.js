// audio.js — every sound Cloudroot makes, synthesised at runtime.
//
// No audio files: oscillators for the musical cues, a looping noise buffer for the wind,
// rubble and pick strikes. Browsers keep an AudioContext suspended until a user gesture,
// so ensure() is called from the Start button, and the wind starts with it.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.wind = null;
    this.noise = null;
    this.muted = false;
  }

  // Builds the context on the first user gesture; safe to call repeatedly.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;

    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    // Two seconds of white noise, looped, is the source for wind and every impact.
    const frames = Math.floor(this.ctx.sampleRate * 2);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;

    this.startWind();
    return true;
  }

  // A slow, filtered noise bed with a drifting amplitude — the sound of being high up.
  startWind() {
    if (!this.ctx || this.wind) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;

    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 480;
    band.Q.value = 0.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0.028;
    lfo.connect(lfoDepth);
    lfoDepth.connect(gain.gain);

    source.connect(band);
    band.connect(gain);
    gain.connect(this.master);
    source.start();
    lfo.start();
    this.wind = gain;
  }

  // A short blip: an oscillator with an optional pitch sweep and a fast envelope.
  tone({ freq = 440, to = null, type = 'sine', duration = 0.2, gain = 0.2, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  // A filtered burst of the noise buffer: impacts, rubble, wind gusts.
  burst({ duration = 0.25, gain = 0.2, frequency = 900, type = 'lowpass' }) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    source.start(now);
    source.stop(now + duration);
  }

  mine() {
    this.tone({ freq: 240, to: 90, type: 'triangle', duration: 0.1, gain: 0.16 });
    this.burst({ duration: 0.09, gain: 0.09, frequency: 1600 });
  }

  place() {
    this.tone({ freq: 340, to: 200, type: 'square', duration: 0.09, gain: 0.1 });
    this.burst({ duration: 0.06, gain: 0.05, frequency: 700 });
  }

  crystal() {
    this.tone({ freq: 880, duration: 0.5, gain: 0.18 });
    this.tone({ freq: 1320, duration: 0.6, gain: 0.12, delay: 0.06 });
    this.tone({ freq: 1760, duration: 0.45, gain: 0.07, delay: 0.12 });
  }

  seed() {
    this.tone({ freq: 520, duration: 0.14, gain: 0.1 });
    this.tone({ freq: 780, duration: 0.12, gain: 0.06, delay: 0.07 });
  }

  // Rising arpeggio: the ground taking hold.
  grow() {
    for (let step = 0; step < 5; step += 1) {
      this.tone({ freq: 260 * 1.22 ** step, duration: 0.35, gain: 0.1, delay: step * 0.09 });
    }
    this.burst({ duration: 0.6, gain: 0.05, frequency: 500 });
  }

  crumble() {
    this.tone({ freq: 70, to: 38, duration: 0.7, gain: 0.25 });
    this.burst({ duration: 0.8, gain: 0.16, frequency: 320 });
  }

  win() {
    [523, 659, 784, 1047, 1319].forEach((freq, i) => this.tone({ freq, duration: 0.7, gain: 0.14, delay: i * 0.11 }));
  }

  lose() {
    [392, 330, 262, 196].forEach((freq, i) => this.tone({ freq, type: 'triangle', duration: 0.6, gain: 0.16, delay: i * 0.16 }));
    this.burst({ duration: 1.2, gain: 0.1, frequency: 220 });
  }
}
