// All sound is synthesized with WebAudio: no audio files, no network.
// The context is created lazily on the first user gesture.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastClick = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { gain = 0.1, from = 1200, to = 300, delay = 0 } = {}) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t0);
  }

  cast() { this.noise(0.35, { gain: 0.06, from: 2400, to: 500 }); }
  splash(big = false) { this.noise(big ? 0.5 : 0.3, { gain: big ? 0.16 : 0.09, from: 900, to: 220 }); }
  nibble() { this.tone(880, 0.07, { type: 'triangle', gain: 0.05 }); }
  bite() { this.tone(1320, 0.12, { type: 'triangle', gain: 0.12 }); this.tone(1760, 0.16, { type: 'triangle', gain: 0.1, delay: 0.09 }); }
  hook() { this.noise(0.18, { gain: 0.12, from: 1600, to: 400 }); this.splash(true); }
  snap() { this.noise(0.12, { gain: 0.18, from: 3200, to: 900 }); this.tone(220, 0.3, { slideTo: 90, gain: 0.08 }); }
  escape() { this.splash(); this.tone(520, 0.35, { slideTo: 240, gain: 0.07 }); }
  reelClick() {
    const now = performance.now();
    if (now - this.lastClick < 70) return;
    this.lastClick = now;
    this.noise(0.03, { gain: 0.035, from: 2600, to: 1800 });
  }
  catchJingle(rare = false) {
    const notes = rare ? [659, 784, 988, 1319, 1568] : [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', gain: 0.11, delay: i * 0.11 }));
  }
  buy() { this.tone(988, 0.1, { type: 'triangle', gain: 0.09 }); this.tone(1319, 0.16, { type: 'triangle', gain: 0.09, delay: 0.08 }); }
  deny() { this.tone(196, 0.18, { type: 'square', gain: 0.045 }); }
  bird() {
    const base = 2200 + Math.random() * 900;
    this.tone(base, 0.09, { type: 'sine', gain: 0.025, slideTo: base * 1.25 });
    this.tone(base * 1.1, 0.08, { type: 'sine', gain: 0.02, slideTo: base * 0.9, delay: 0.13 });
  }
}
