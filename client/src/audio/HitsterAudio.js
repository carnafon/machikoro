/**
 * Hitster Real Music Player — Streams authentic 30s audio previews via Apple iTunes / Deezer
 * through /api/hitster/preview/:songId (no spoilers, no ads, no login!),
 * with seamless automatic fallback to Web Audio synthesizer if offline.
 */

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class HitsterAudioPlayer {
  constructor() {
    this.audio = null;
    this.ctx = null;
    this.synthTimer = null;
    this.playingSongId = null;
    this.status = 'idle'; // 'idle' | 'loading' | 'playing' | 'paused'
    this.source = null; // 'itunes' | 'deezer' | 'synth' | null
    this.step = 0;
    this.previewCache = new Map(); // songId -> { previewUrl, source }
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) {
      try {
        fn(this.getStatus());
      } catch {
        // ignore UI callback errors
      }
    }
  }

  getStatus() {
    return {
      songId: this.playingSongId,
      status: this.status,
      source: this.source
    };
  }

  stop() {
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.src = '';
      } catch {
        // ignore
      }
      this.audio = null;
    }
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    this.playingSongId = null;
    this.status = 'idle';
    this.source = null;
    this.step = 0;
    this.notify();
  }

  async toggleSong(song) {
    if (!song) return;
    if (this.playingSongId === song.id && this.status === 'playing') {
      if (this.audio) {
        this.audio.pause();
        this.status = 'paused';
        this.notify();
      } else {
        this.stop();
      }
      return;
    }
    if (this.playingSongId === song.id && this.status === 'paused' && this.audio) {
      try {
        await this.audio.play();
        this.status = 'playing';
        this.notify();
        return;
      } catch {
        // replay fresh below
      }
    }
    await this.playSong(song);
  }

  async playSong(song) {
    if (!song) return;
    this.stop();
    this.playingSongId = song.id;
    this.status = 'loading';
    this.source = null;
    this.notify();

    // 1. Resolve authentic 30s preview URL from our backend (/api/hitster/preview/:songId -> iTunes/Deezer)
    let resolved = this.previewCache.get(song.id);
    if (!resolved) {
      try {
        const resp = await fetch(`/api/hitster/preview/${encodeURIComponent(song.id)}`);
        if (resp.ok) {
          const data = await resp.json();
          if (data.ok && data.previewUrl) {
            resolved = { previewUrl: data.previewUrl, source: data.source || 'itunes' };
            this.previewCache.set(song.id, resolved);
          }
        }
      } catch {
        // Fall through to Web Audio synth
      }
    }

    // Abort if user switched song or stopped while loading
    if (this.playingSongId !== song.id) return;

    if (resolved?.previewUrl) {
      try {
        const audio = new Audio(resolved.previewUrl);
        audio.preload = 'auto';
        audio.volume = 0.85;
        this.audio = audio;
        this.source = resolved.source;

        audio.addEventListener('ended', () => {
          if (this.audio === audio) {
            this.status = 'idle';
            this.notify();
          }
        });
        audio.addEventListener('error', () => {
          if (this.audio === audio && this.playingSongId === song.id) {
            this.playSynthFallback(song);
          }
        });

        await audio.play();
        if (this.playingSongId === song.id) {
          this.status = 'playing';
          this.notify();
        }
        return;
      } catch {
        // Autoplay or stream error -> fall back cleanly to synth
      }
    }

    if (this.playingSongId === song.id) {
      this.playSynthFallback(song);
    }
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

  playSynthFallback(song) {
    if (this.audio) {
      try {
        this.audio.pause();
      } catch {
        // ignore
      }
      this.audio = null;
    }
    if (!song || !Array.isArray(song.notes) || song.notes.length === 0) {
      this.stop();
      return;
    }
    const ctx = this.ensureCtx();
    if (!ctx) {
      this.stop();
      return;
    }

    this.playingSongId = song.id;
    this.status = 'playing';
    this.source = 'synth';
    this.step = 0;
    this.notify();

    const tempo = Math.max(65, Math.min(185, song.tempo || 120));
    const stepMs = Math.round((60 / tempo) * 500);
    const wave = song.wave || 'triangle';

    const playTick = () => {
      if (!this.ctx || this.playingSongId !== song.id) return;
      const now = this.ctx.currentTime;
      const midi = song.notes[this.step % song.notes.length];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(midiToFreq(midi), now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + Math.max(0.14, (stepMs / 1000) * 0.92));

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + stepMs / 1000);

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
    this.synthTimer = setInterval(playTick, stepMs);
  }
}

export const hitsterAudio = new HitsterAudioPlayer();
