// Lantern Yard Football — sounds, synthesized with WebAudio.
// No audio files: every whistle, kick and cheer is built from oscillators
// and filtered noise, so the game stays silent until the player interacts
// (browsers require a gesture before audio may start).

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  // Call from a user gesture (click or key press). Safe to call often.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
  }

  _tone(freqStart, freqEnd, duration, type, gain) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
      amp.gain.setValueAtTime(gain, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(amp);
      amp.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    } catch {
      // Audio is decoration; a failure here must never break the game.
    }
  }

  _noise(duration, filterFreq, gain) {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 0.8;
      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(gain, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + duration);
      src.connect(filter);
      filter.connect(amp);
      amp.connect(this.ctx.destination);
      src.start(t);
      src.stop(t + duration + 0.02);
    } catch {
      // See _tone.
    }
  }

  // A boot hitting the ball.
  kick(power = 1) {
    this._tone(170, 55, 0.09, 'sine', 0.25 + 0.25 * Math.min(1, power));
  }

  // A soft pass tick.
  passTick() {
    this._tone(320, 240, 0.05, 'triangle', 0.12);
  }

  // The referee's whistle: one short blast, or three for full time.
  whistle(blasts = 1) {
    if (!this.ctx || this.muted) return;
    for (let i = 0; i < blasts; i++) {
      const delay = i * 0.28;
      setTimeout(() => this._tone(2150, 2050, 0.22, 'square', 0.08), delay * 1000);
    }
  }

  // The crowd going up when the ball crosses the line.
  cheer() {
    this._noise(1.6, 900, 0.35);
    this._tone(523, 784, 0.5, 'triangle', 0.1);
  }

  click() {
    this._tone(660, 660, 0.04, 'square', 0.06);
  }
}
