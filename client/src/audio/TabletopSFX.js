// Zero-dependency lightweight Web Audio API synthesizer for tabletop sound effects
// Designed to be subtle, pleasant, instant, and completely muteable via localStorage.

const STORAGE_KEY = 'tag_sfx_muted';

class TabletopSFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastPlayed = {};
    try {
      this.muted = localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  canPlay(key, minGapMs = 110) {
    const now = performance.now ? performance.now() : Date.now();
    if (this.lastPlayed[key] && now - this.lastPlayed[key] < minGapMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(val) {
    this.muted = Boolean(val);
    try {
      localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
    } catch {}
    return this.muted;
  }

  toggleMute() {
    const next = this.setMuted(!this.muted);
    if (!next) this.playClick();
    return next;
  }

  ensureContext() {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, { type = 'sine', startOffset = 0, duration = 0.08, gain = 0.08, endFreq = null } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.012, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noiseBurst({ startOffset = 0, duration = 0.055, gain = 0.045, filterFreq = 1800, q = 1.4 } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-i / length) * 3.5);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;

    const g = ctx.createGain();
    const now = ctx.currentTime + startOffset;
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  // Subtle UI tap
  playClick() {
    if (!this.canPlay('click', 65)) return;
    this.tone(560, { type: 'triangle', duration: 0.045, gain: 0.045, endFreq: 420 });
  }

  // Crisp paper card flip / flick
  playCard() {
    if (!this.canPlay('card', 110)) return;
    this.noiseBurst({ duration: 0.06, gain: 0.065, filterFreq: 2400, q: 1.1 });
    this.tone(240, { type: 'triangle', startOffset: 0.01, duration: 0.045, gain: 0.03, endFreq: 160 });
  }

  // Wooden tabletop dice rattle (3 staggered clacks)
  playDice() {
    if (!this.canPlay('dice', 180)) return;
    const offsets = [0, 0.055, 0.115];
    const freqs = [920, 760, 1080];
    offsets.forEach((off, i) => {
      this.noiseBurst({ startOffset: off, duration: 0.04, gain: 0.055, filterFreq: freqs[i] * 2.1, q: 2.2 });
      this.tone(freqs[i], { type: 'triangle', startOffset: off, duration: 0.035, gain: 0.04, endFreq: freqs[i] * 0.65 });
    });
  }

  // Wooden pawn / tile placement knock
  playPiece() {
    if (!this.canPlay('piece', 110)) return;
    this.tone(195, { type: 'sine', duration: 0.075, gain: 0.085, endFreq: 110 });
    this.noiseBurst({ duration: 0.03, gain: 0.035, filterFreq: 950, q: 1.8 });
  }

  // Bright coin clink
  playCoin() {
    if (!this.canPlay('coin', 140)) return;
    this.tone(1320, { type: 'sine', startOffset: 0, duration: 0.09, gain: 0.06 });
    this.tone(1760, { type: 'sine', startOffset: 0.055, duration: 0.14, gain: 0.055 });
  }

  // Gentle 2-note chime when it becomes your turn
  playAlert() {
    if (!this.canPlay('alert', 400)) return;
    this.tone(587.33, { type: 'sine', startOffset: 0, duration: 0.12, gain: 0.07 });
    this.tone(880, { type: 'sine', startOffset: 0.09, duration: 0.19, gain: 0.075 });
  }

  // Soft bubble pop for table emoji reactions
  playReaction() {
    if (!this.canPlay('reaction', 120)) return;
    this.tone(440, { type: 'sine', startOffset: 0, duration: 0.085, gain: 0.055, endFreq: 760 });
  }

  // Low alert thud for traps, bombs, danger, or timer warning
  playDanger() {
    if (!this.canPlay('danger', 180)) return;
    this.tone(220, { type: 'sawtooth', startOffset: 0, duration: 0.13, gain: 0.05, endFreq: 130 });
    this.tone(155, { type: 'triangle', startOffset: 0.08, duration: 0.16, gain: 0.06, endFreq: 110 });
  }

  // Celebratory rising chord on victory
  playWin() {
    if (!this.canPlay('win', 500)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, { type: 'triangle', startOffset: idx * 0.085, duration: 0.28, gain: 0.075 });
    });
  }
}

export const sfx = new TabletopSFX();
