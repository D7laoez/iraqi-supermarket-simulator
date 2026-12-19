// All sounds are synthesized locally with the Web Audio API — no audio files, no network.
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.volume = 0.7;
    this.muted = false;
    this.ambientNodes = null;
    this.enabled = true;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch {
      return false;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    const len = Math.floor(this.ctx.sampleRate * 1.0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  _tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.1, gain = 0.2, delay = 0, attack = 0.005 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  _noise({ dur = 0.08, gain = 0.15, freq = 1200, q = 1, delay = 0, type = 'lowpass' }) {
    if (!this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  play(name, opts = {}) {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    switch (name) {
      case 'step':
        this._noise({ dur: 0.07, gain: 0.09 + Math.random() * 0.04, freq: 500 + Math.random() * 500 });
        break;
      case 'door':
        this._tone({ type: 'sawtooth', f0: 190, f1: 110, dur: 0.32, gain: 0.06 });
        this._noise({ dur: 0.2, gain: 0.05, freq: 900 });
        break;
      case 'pickup':
        this._tone({ type: 'sine', f0: 420, f1: 660, dur: 0.09, gain: 0.16 });
        break;
      case 'place':
        this._tone({ type: 'sine', f0: 320, f1: 190, dur: 0.08, gain: 0.15 });
        this._noise({ dur: 0.05, gain: 0.06, freq: 800 });
        break;
      case 'scan':
        this._tone({ type: 'square', f0: 1760, dur: 0.075, gain: 0.1 });
        break;
      case 'cash':
        this._tone({ type: 'triangle', f0: 880, dur: 0.09, gain: 0.16 });
        this._tone({ type: 'triangle', f0: 1320, dur: 0.14, gain: 0.16, delay: 0.08 });
        this._noise({ dur: 0.12, gain: 0.08, freq: 3200, type: 'highpass', delay: 0.02 });
        break;
      case 'pay':
        this._tone({ type: 'triangle', f0: 660, f1: 990, dur: 0.18, gain: 0.15 });
        break;
      case 'ui':
        this._tone({ type: 'sine', f0: 720, dur: 0.045, gain: 0.1 });
        break;
      case 'alert':
        this._tone({ type: 'square', f0: 880, dur: 0.08, gain: 0.09 });
        this._tone({ type: 'square', f0: 880, dur: 0.08, gain: 0.09, delay: 0.12 });
        break;
      case 'error':
        this._tone({ type: 'sawtooth', f0: 180, f1: 140, dur: 0.2, gain: 0.11 });
        break;
      case 'angry':
        this._tone({ type: 'sawtooth', f0: 150, f1: 110, dur: 0.24, gain: 0.08 });
        break;
      case 'day':
        this._tone({ type: 'triangle', f0: 523, dur: 0.16, gain: 0.13 });
        this._tone({ type: 'triangle', f0: 659, dur: 0.16, gain: 0.13, delay: 0.12 });
        this._tone({ type: 'triangle', f0: 784, dur: 0.24, gain: 0.13, delay: 0.24 });
        break;
      case 'restock':
        this._noise({ dur: 0.07, gain: 0.07, freq: 350 });
        break;
      case 'chime':
        this._tone({ type: 'sine', f0: 988, dur: 0.18, gain: 0.1 });
        this._tone({ type: 'sine', f0: 1319, dur: 0.22, gain: 0.08, delay: 0.09 });
        break;
      default:
        break;
    }
    void opts;
  }

  // Continuous supermarket ambience: fridge hum + air-conditioning + street traffic.
  // `setOutdoorMix(0..1)` crossfades interior hum against road noise (player on sidewalk/road).
  startAmbient() {
    if (!this.ctx || this.ambientNodes) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 1.5);
    g.connect(this.master);

    // --- interior: fridge hum + air-conditioning noise
    const humGain = this.ctx.createGain();
    humGain.gain.value = 0.55;
    humGain.connect(g);
    const o1 = this.ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = 60;
    const o2 = this.ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 120;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.35;
    o1.connect(humGain);
    o2.connect(g2).connect(humGain);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.35;
    src.connect(lp).connect(ng).connect(humGain);
    o1.start();
    o2.start();
    src.start();

    // --- street: band-passed noise with a slow swell (passing cars)
    const trafficGain = this.ctx.createGain();
    trafficGain.gain.value = 0.02;
    trafficGain.connect(g);
    const src2 = this.ctx.createBufferSource();
    src2.buffer = this.noiseBuf;
    src2.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 360;
    bp.Q.value = 0.6;
    src2.connect(bp).connect(trafficGain);
    src2.start();
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain).connect(bp.frequency);
    lfo.start();

    this._outdoor = 0;
    this.ambientNodes = { g, o1, o2, src, src2, lfo, humGain, trafficGain };
  }

  setOutdoorMix(t) {
    if (!this.ambientNodes || !this.ctx) return;
    const v = Math.max(0, Math.min(1, t));
    if (Math.abs(v - (this._outdoor ?? 0)) < 0.05) return;
    this._outdoor = v;
    const now = this.ctx.currentTime;
    this.ambientNodes.humGain.gain.setTargetAtTime(0.55 * (1 - 0.65 * v), now, 0.4);
    this.ambientNodes.trafficGain.gain.setTargetAtTime(0.02 + 0.55 * v * v, now, 0.4);
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  stopAmbient() {
    if (!this.ambientNodes) return;
    try {
      const n = this.ambientNodes;
      n.o1.stop();
      n.o2.stop();
      n.src.stop();
      n.src2.stop();
      n.lfo.stop();
      n.g.disconnect();
    } catch {
      /* already stopped */
    }
    this.ambientNodes = null;
  }
}
