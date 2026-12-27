// House Music Player — selects & plays mood tracks automatically (incl. "Marakkavillaye" from Jersey for Fight -> Reconcile!)
export class HouseMusicPlayer {
  constructor() {
    this.tracks = {
      reconcile: { url: null, name: 'Marakkavillaye (Jersey) — Upload MP3', isCustom: false },
      morning:   { url: null, name: 'Soft Morning — Ambient Synth', isCustom: false },
      romantic:  { url: null, name: 'Golden Dusk — Ambient Synth', isCustom: false },
      sleep:     { url: null, name: 'Quiet Night — Ambient Synth', isCustom: false },
    };
    this.audioEl = new Audio();
    this.audioEl.loop = true;
    this.audioEl.crossOrigin = 'anonymous';

    this.ctx = null;
    this.padGain = null;
    this.padTimer = null;
    this.padChordIdx = 0;

    this.currentMood = null;
    this.volume = 0.55;
    this.muted = false;
    this.manualOverride = false;
    this.onChange = null;
  }

  ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.padGain = this.ctx.createGain();
      this.padGain.gain.value = 0;
      this.padGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setTrackUrl(mood, url, name, isCustom = true) {
    if (!this.tracks[mood]) return;
    this.tracks[mood] = { url, name, isCustom };
    if (this.currentMood === mood && !this.muted) {
      this.playMood(mood, true);
    }
    this.emitChange();
  }

  clearTrack(mood) {
    if (!this.tracks[mood]) return;
    const defaults = {
      reconcile: 'Marakkavillaye (Jersey) — Upload MP3',
      morning: 'Soft Morning — Ambient Synth',
      romantic: 'Golden Dusk — Ambient Synth',
      sleep: 'Quiet Night — Ambient Synth',
    };
    this.tracks[mood] = { url: null, name: defaults[mood], isCustom: false };
    if (this.currentMood === mood) {
      this.audioEl.pause();
      this.startFallbackPad(mood);
    }
    this.emitChange();
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    this.audioEl.volume = this.muted ? 0 : this.volume;
    if (this.padGain && this.ctx) {
      this.padGain.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.18, this.ctx.currentTime, 0.15);
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.muted) {
      this.audioEl.pause();
      this.stopFallbackPad();
    } else if (this.currentMood) {
      this.playMood(this.currentMood, true);
    }
    this.emitChange();
  }

  stop() {
    this.currentMood = null;
    this.audioEl.pause();
    this.stopFallbackPad();
    this.emitChange();
  }

  stopFallbackPad() {
    if (this.padTimer) {
      clearInterval(this.padTimer);
      this.padTimer = null;
    }
    if (this.padGain && this.ctx) {
      this.padGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    }
  }

  // Gentle soulful chord fallback when user hasn't dropped the MP3 yet
  startFallbackPad(mood) {
    this.stopFallbackPad();
    if (this.muted) return;
    this.ensureCtx();
    const chords =
      mood === 'reconcile'
        ? [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 349.23], [196.0, 246.94, 293.66, 392.0]] // heartfelt nostalgic Cmaj7-Am7-Fmaj7-G feel
        : mood === 'romantic'
        ? [[220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]]
        : mood === 'sleep'
        ? [[174.61, 220.0, 261.63], [164.81, 196.0, 246.94]]
        : [[261.63, 329.63, 392.0], [293.66, 349.23, 440.0]];

    const triggerChord = () => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const notes = chords[this.padChordIdx % chords.length];
      this.padChordIdx++;
      const now = this.ctx.currentTime;
      for (const freq of notes) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.65);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
        osc.connect(g);
        g.connect(this.padGain);
        osc.start(now);
        osc.stop(now + 3.5);
      }
    };
    this.padGain.gain.setTargetAtTime(this.volume * 0.25, this.ctx.currentTime, 0.35);
    triggerChord();
    this.padTimer = setInterval(triggerChord, 3200);
  }

  playMood(mood, force = false) {
    if (!this.tracks[mood]) return;
    if (!force && this.currentMood === mood) return;
    this.currentMood = mood;
    const t = this.tracks[mood];
    if (this.muted) {
      this.emitChange();
      return;
    }

    if (t.url) {
      this.stopFallbackPad();
      if (this.audioEl.src !== new URL(t.url, window.location.origin).href) {
        this.audioEl.src = t.url;
      }
      this.audioEl.volume = this.volume;
      this.audioEl.play().catch(() => {
        // Fallback gently if browser blocked autoplay before first gesture
      });
    } else {
      this.audioEl.pause();
      this.startFallbackPad(mood);
    }
    this.emitChange();
  }

  // Distance attenuation so Living Room turntable sounds fuller downstairs & hushed upstairs!
  updateSpatial(camPos) {
    if (this.muted || !this.currentMood) return;
    const dist = Math.hypot(camPos.x - -6.08, camPos.y - 1.0, camPos.z - 0.12);
    const factor = Math.max(0.32, Math.min(1.0, 1.15 - dist / 14.0));
    this.audioEl.volume = this.volume * factor;
    if (this.padGain && this.ctx) {
      this.padGain.gain.setTargetAtTime(this.volume * 0.22 * factor, this.ctx.currentTime, 0.2);
    }
  }

  getNowPlayingLabel() {
    if (this.muted || !this.currentMood) return null;
    const t = this.tracks[this.currentMood];
    const moodTag = {
      reconcile: 'Reconcile',
      morning: 'Morning',
      romantic: 'Romantic',
      sleep: 'Sleep',
    }[this.currentMood];
    const cleanName = t.isCustom
      ? t.name.replace(/\.(mp3|wav|ogg|m4a)$/i, '')
      : this.currentMood === 'reconcile'
      ? 'Marakkavillaye (Fallback Melody)'
      : t.name.split(' — ')[0];
    return `♪ ${cleanName} · ${moodTag}`;
  }

  emitChange() {
    if (this.onChange) this.onChange(this.getNowPlayingLabel(), this.currentMood);
  }
}
