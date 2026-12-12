/**
 * Hitster Web Audio API Synthesizer — plays recognizable rhythmic melody loops
 * for every song card with zero external audio files or copyright issues!
 */

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class HitsterAudioPlayer {
  constructor() {
    this.ctx = null;
    this.timer = null;
    this.playingSongId = null;
    this.step = 0;
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.playingSongId = null;
    this.step = 0;
  }

  playSong(song) {
    if (!song || !Array.isArray(song.notes) || song.notes.length === 0) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    this.stop();
    this.playingSongId = song.id;
    this.step = 0;

    const tempo = Math.max(65, Math.min(185, song.tempo || 120));
    const stepMs = Math.round((60 / tempo) * 500); // eighth-note groove
    const wave = song.wave || 'triangle';

    const playTick = () => {
      if (!this.ctx || this.playingSongId !== song.id) return;
      const now = this.ctx.currentTime;
      const midi = song.notes[this.step % song.notes.length];

      // Lead synth voice
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(midiToFreq(midi), now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + Math.max(0.14, stepMs / 1000 * 0.92));

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + stepMs / 1000);

      // Subtle bass pulse on even beats
      if (this.step % 2 === 0) {
        const bass = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(midiToFreq(midi - 24), now);
        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.exponentialRampToValueAtTime(0.1, now + 0.015);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        bass.connect(bGain);
        bGain.connect(this.ctx.destination);
        bass.start(now);
        bass.stop(now + 0.2);
      }

      this.step += 1;
      if (this.step >= song.notes.length * 2) {
        this.stop();
      }
    };

    playTick();
    this.timer = setInterval(playTick, stepMs);
  }
}

export const hitsterAudio = new HitsterAudioPlayer();
