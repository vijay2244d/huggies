// Phase 4: Subtle real-world ambient soundscape (morning breeze + distant birds, fireplace crackle, soft night crickets)
export class AmbianceEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.breezeGain = null;
    this.fireGain = null;
    this.mode = 'soft'; // 'soft' | 'full' | 'off'
    this.started = false;
    this.lastChirpAt = 0;
  }

  ensureStarted() {
    if (this.started || this.mode === 'off') return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.mode === 'full' ? 0.55 : 0.25;
      this.masterGain.connect(this.ctx.destination);

      // Gentle filtered pink-ish garden breeze
      const len = this.ctx.sampleRate * 3;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        d[i] = (last + 0.025 * white) / 1.025;
        last = d[i];
        d[i] *= 2.4;
      }
      const breeze = this.ctx.createBufferSource();
      breeze.buffer = buf;
      breeze.loop = true;
      const bFilter = this.ctx.createBiquadFilter();
      bFilter.type = 'lowpass';
      bFilter.frequency.value = 340;
      this.breezeGain = this.ctx.createGain();
      this.breezeGain.gain.value = 0.22;
      breeze.connect(bFilter);
      bFilter.connect(this.breezeGain);
      this.breezeGain.connect(this.masterGain);
      breeze.start();

      // Subtle warm hearth crackle layer near the OLED fireplace TV
      const fBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const fd = fBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const pop = Math.random() > 0.9985 ? (Math.random() * 2 - 1) * 0.75 : 0;
        fd[i] = pop + (Math.random() * 2 - 1) * 0.025;
      }
      const fire = this.ctx.createBufferSource();
      fire.buffer = fBuf;
      fire.loop = true;
      const fFilter = this.ctx.createBiquadFilter();
      fFilter.type = 'bandpass';
      fFilter.frequency.value = 820;
      fFilter.Q.value = 0.7;
      this.fireGain = this.ctx.createGain();
      this.fireGain.gain.value = 0.0;
      fire.connect(fFilter);
      fFilter.connect(this.fireGain);
      this.fireGain.connect(this.masterGain);
      fire.start();

      this.started = true;
    } catch {}
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'off') {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      }
      return;
    }
    this.ensureStarted();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mode === 'full' ? 0.55 : 0.25, this.ctx.currentTime, 0.25);
    }
  }

  playBirdChirp() {
    if (!this.ctx || !this.masterGain || this.mode === 'off') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 2400 + Math.random() * 900;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.018, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  update(elapsed, timeOfDay, camPos, tvIsFireplace) {
    if (!this.started || this.mode === 'off' || !this.ctx) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;

    // Gentle morning breeze fades into hushed serene night
    const breezeTarget = timeOfDay < 0.55 ? 0.24 : 0.09;
    this.breezeGain.gain.setTargetAtTime(breezeTarget, now, 0.5);

    // Distance-attenuated hearth crackle when near the Living Room 65" OLED Fireplace TV
    const distTv = Math.hypot(camPos.x - -6.2, camPos.y - 1.7, camPos.z - 1.2);
    const prox = tvIsFireplace ? Math.max(0, 1 - distTv / 6.5) : 0;
    this.fireGain.gain.setTargetAtTime(prox * 0.42, now, 0.3);

    // Occasional distant gentle morning birdsong outside the courtyard
    if (timeOfDay < 0.42 && elapsed - this.lastChirpAt > 4.5 + Math.random() * 5.0) {
      this.lastChirpAt = elapsed;
      this.playBirdChirp();
    }
  }
}
