// All of Cloudroot's sound is synthesised here with WebAudio: no audio files.
// Break and place blips, a crystal chime, a low rumble when ground gives way,
// a rising swell when a glowseed takes root, and a soft wind bed.
// Browsers refuse audio before a gesture, so ensure() builds the context on Start.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.windGain = null;
    this.noise = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    const length = Math.floor(this.ctx.sampleRate * 2);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;

    this.startWind();
    return true;
  }

  startWind() {
    if (!this.ctx || this.windGain) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    lfo.start();
    this.windGain = gain;
  }

  tone({ freq = 440, endFreq = null, type = 'sine', duration = 0.2, gain = 0.2, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noiseBurst({ duration = 0.25, gain = 0.2, frequency = 900, type = 'lowpass' }) {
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
    this.tone({ freq: 240, endFreq: 90, type: 'triangle', duration: 0.1, gain: 0.16 });
    this.noiseBurst({ duration: 0.09, gain: 0.09, frequency: 1600 });
  }

  place() {
    this.tone({ freq: 340, endFreq: 200, type: 'square', duration: 0.09, gain: 0.1 });
    this.noiseBurst({ duration: 0.06, gain: 0.05, frequency: 700 });
  }

  crystal() {
    this.tone({ freq: 880, type: 'sine', duration: 0.5, gain: 0.18 });
    this.tone({ freq: 1320, type: 'sine', duration: 0.6, gain: 0.12, delay: 0.06 });
    this.tone({ freq: 1760, type: 'sine', duration: 0.45, gain: 0.07, delay: 0.12 });
  }

  seed() {
    this.tone({ freq: 520, type: 'sine', duration: 0.14, gain: 0.1 });
    this.tone({ freq: 780, type: 'sine', duration: 0.12, gain: 0.06, delay: 0.07 });
  }

  grow() {
    for (let i = 0; i < 5; i += 1) {
      this.tone({ freq: 260 * (1.22 ** i), type: 'sine', duration: 0.35, gain: 0.1, delay: i * 0.09 });
    }
    this.noiseBurst({ duration: 0.6, gain: 0.05, frequency: 500 });
  }

  crumble() {
    this.tone({ freq: 70, endFreq: 38, type: 'sine', duration: 0.7, gain: 0.25 });
    this.noiseBurst({ duration: 0.8, gain: 0.16, frequency: 320 });
  }

  win() {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((freq, i) => this.tone({ freq, type: 'sine', duration: 0.7, gain: 0.14, delay: i * 0.11 }));
  }

  lose() {
    const notes = [392, 330, 262, 196];
    notes.forEach((freq, i) => this.tone({ freq, type: 'triangle', duration: 0.6, gain: 0.16, delay: i * 0.16 }));
    this.noiseBurst({ duration: 1.2, gain: 0.1, frequency: 220 });
  }
}
