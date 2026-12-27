// Web Audio engine for exact user MP3 footstep playback & calibration across the whole house
export class StepAudioEngine {
  constructor() {
    this.ctx = null;
    this.customBuffer = null;
    this.customName = '';
    this.volume = 0.9;
    this.pitch = 1.0;
    this.trimStartMs = 0; // auto-detected on load to strip leading silence, user-tunable
    this.mode = 'all';    // 'all' (stairs + whole house) | 'stairs' (staircase only)
    this.hasCustom = false;
    this.lastPlayedAt = 0;
    this.footSide = -1;   // alternates -1 (left) / +1 (right)
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  // Scan decoded audio buffer to find first audible sample (> -38dB) so footstep hits with zero lag
  detectLeadingSilenceMs(buffer) {
    const ch = buffer.getChannelData(0);
    const threshold = 0.012;
    const maxScan = Math.min(ch.length, Math.floor(buffer.sampleRate * 1.5));
    for (let i = 0; i < maxScan; i++) {
      if (Math.abs(ch[i]) >= threshold) {
        return Math.max(0, Math.round((i / buffer.sampleRate) * 1000) - 4);
      }
    }
    return 0;
  }

  async decodeArrayBuffer(arrayBuf, name = 'custom-step.mp3') {
    this.ensureContext();
    this.customBuffer = await this.ctx.decodeAudioData(arrayBuf.slice(0));
    this.customName = name;
    this.hasCustom = true;
    this.trimStartMs = this.detectLeadingSilenceMs(this.customBuffer);
    return {
      duration: this.customBuffer.duration,
      trimStartMs: this.trimStartMs,
    };
  }

  async loadFile(file) {
    const arrayBuf = await file.arrayBuffer();
    const meta = await this.decodeArrayBuffer(arrayBuf, file.name);
    return { ...meta, arrayBuf };
  }

  async loadFromUrl(url, label) {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arrayBuf = await res.arrayBuffer();
      return await this.decodeArrayBuffer(arrayBuf, label || url.split('/').pop());
    } catch {
      return null;
    }
  }

  clearCustom() {
    this.customBuffer = null;
    this.customName = '';
    this.hasCustom = false;
    this.trimStartMs = 0;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1.5, v));
  }

  setPitch(p) {
    this.pitch = Math.max(0.7, Math.min(1.35, p));
  }

  setTrimStartMs(ms) {
    this.trimStartMs = Math.max(0, Math.min(600, ms));
  }

  setMode(mode) {
    this.mode = mode === 'stairs' ? 'stairs' : 'all';
  }

  // surface: 'stair' (floating oak tread) | 'oak' (flat floor) | 'stone' (microcement foyer)
  playStep(surface = 'stair', intensity = 1.0) {
    if (this.mode === 'stairs' && surface !== 'stair') return;

    this.ensureContext();
    const nowMs = performance.now();
    // Guard against double-triggering on a tread seam
    if (nowMs - this.lastPlayedAt < 135) return;
    this.lastPlayedAt = nowMs;

    this.footSide *= -1;
    const now = this.ctx.currentTime;

    // Subtle acoustic matching per real surface
    const surfaceProfile = {
      stair: { gainMul: 1.06, pitchMul: 0.96, filterFreq: 3200, filterType: 'lowpass' },
      oak:   { gainMul: 0.78, pitchMul: 1.0,  filterFreq: 2100, filterType: 'lowpass' },
      stone: { gainMul: 0.86, pitchMul: 1.07, filterFreq: 4800, filterType: 'lowpass' },
    }[surface] || { gainMul: 0.9, pitchMul: 1.0, filterFreq: 2800, filterType: 'lowpass' };

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = this.footSide * 0.14;

    const filter = this.ctx.createBiquadFilter();
    filter.type = surfaceProfile.filterType;
    filter.frequency.value = surfaceProfile.filterFreq;

    const gain = this.ctx.createGain();
    const humanGain = 0.9 + Math.random() * 0.18;
    gain.gain.value = this.volume * intensity * surfaceProfile.gainMul * humanGain;

    if (panner) {
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(this.ctx.destination);
    } else {
      filter.connect(gain);
      gain.connect(this.ctx.destination);
    }

    if (this.customBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.customBuffer;
      // Subtle L/R alternation + organic pitch variation so repeated steps feel natural
      const humanPitch = 0.96 + Math.random() * 0.08;
      src.playbackRate.value = this.pitch * surfaceProfile.pitchMul * humanPitch;
      src.connect(filter);

      const offsetSec = Math.min(
        Math.max(0, this.trimStartMs / 1000),
        Math.max(0, this.customBuffer.duration - 0.05)
      );
      src.start(now, offsetSec);
      return;
    }

    // Calibrated oak/stone footstep synthesis fallback (until user uploads MP3)
    const osc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = (surface === 'stair' ? 88 : surface === 'stone' ? 128 : 98) * this.pitch;
    const f = baseFreq + (this.footSide > 0 ? 5 : -4) + (Math.random() - 0.5) * 10;
    osc.frequency.setValueAtTime(f * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.52, now + 0.085);

    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.28, now + 0.007);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(bodyGain);
    bodyGain.connect(filter);
    osc.start(now);
    osc.stop(now + 0.12);

    // Subtle heel contact tap
    const bufLen = Math.floor(this.ctx.sampleRate * 0.045);
    const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.24));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.value = (surface === 'stone' ? 1150 : 650) * this.pitch;
    nFilter.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.value = surface === 'stone' ? 0.12 : 0.085;
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(filter);
    noise.start(now);
  }
}
