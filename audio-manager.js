/**
 * THE PSYCHE FILES — Optional Soothing Web Audio API Noir Soundscape
 * 100% original synthesized procedural audio (no external licensed files).
 * Features:
 * - Warm evolving minor-9th ambient pad with slow LFO filter breathing
 * - Gentle stereo brown-noise late-night rain/room atmosphere
 * - Occasional distant felt-piano harmonics with long silky decay
 * - Softened UI cues (no harsh square waves or abrasive drones)
 * Strictly OFF by default, persistent toggle, graceful silent fallback.
 */

const CALM_CHORDS = [
  [110.0, 164.81, 246.94, 261.63],   // Am9 (A2, E3, B3, C4)
  [87.31, 130.81, 164.81, 220.0],    // Fmaj7 (F2, C3, E3, A3)
  [73.42, 110.0, 174.61, 220.0],     // Dm7 (D2, A2, F3, A3)
  [82.41, 123.47, 164.81, 246.94]    // Esus/Em (E2, B2, E3, B3)
];

const FELT_NOTES = [220.0, 246.94, 261.63, 293.66, 329.63, 392.0, 440.0];

export class AudioManager {
  constructor(storage) {
    this.storage = storage;
    this.enabled = storage.getAudioPreference();
    this.ctx = null;
    this.masterGain = null;
    this.ambientNodes = null;
    this.chordTimer = null;
    this.noteTimer = null;
    this.chordIndex = 0;
    this.initialized = false;
  }

  _ensureContext() {
    if (this.initialized) return Boolean(this.ctx);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
      this.initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  _createSoftRainBuffer(durationSec = 6) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        // Blend brown & pink noise for velvety, non-fatiguing rain texture
        lastOut = (lastOut + 0.024 * white) / 1.024;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        const pink = (b0 + b1 + b2 + white * 0.015) * 0.28;
        data[i] = (lastOut * 1.65 + pink * 0.45) * 0.55;
      }

      // Gentle crossfade seam so the 6-second loop is completely seamless
      const fadeSamples = Math.floor(sampleRate * 0.6);
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const inv = 1 - t;
        data[length - fadeSamples + i] = data[length - fadeSamples + i] * inv + data[i] * t;
      }
    }
    return buffer;
  }

  isEnabled() {
    return this.enabled;
  }

  toggle() {
    this.enabled = !this.enabled;
    this.storage.setAudioPreference(this.enabled);
    if (this.enabled) {
      this.startAmbient();
      this.playClick();
    } else {
      this.stopAmbient();
    }
    return this.enabled;
  }

  resumeIfEnabled() {
    if (!this.enabled) return;
    if (!this.ambientNodes) {
      this.startAmbient();
    } else if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  startAmbient() {
    if (!this.enabled || !this._ensureContext()) return;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (this.ambientNodes) return;

    const now = this.ctx.currentTime;
    const ambientBus = this.ctx.createGain();
    ambientBus.gain.setValueAtTime(0.0001, now);
    ambientBus.gain.linearRampToValueAtTime(1.0, now + 2.4);
    ambientBus.connect(this.masterGain);

    // 1. Soft stereo rain / quiet night atmosphere
    const rainSource = this.ctx.createBufferSource();
    rainSource.buffer = this._createSoftRainBuffer(6);
    rainSource.loop = true;

    const rainLow = this.ctx.createBiquadFilter();
    rainLow.type = "lowpass";
    rainLow.frequency.setValueAtTime(460, now);
    rainLow.Q.setValueAtTime(0.5, now);

    const rainHigh = this.ctx.createBiquadFilter();
    rainHigh.type = "highpass";
    rainHigh.frequency.setValueAtTime(95, now);

    const rainGain = this.ctx.createGain();
    rainGain.gain.setValueAtTime(0.24, now);

    // Gentle breeze LFO modulating rain warmth
    const rainLfo = this.ctx.createOscillator();
    const rainLfoGain = this.ctx.createGain();
    rainLfo.type = "sine";
    rainLfo.frequency.setValueAtTime(0.075, now);
    rainLfoGain.gain.setValueAtTime(110, now);
    rainLfo.connect(rainLfoGain);
    rainLfoGain.connect(rainLow.frequency);

    rainSource.connect(rainHigh);
    rainHigh.connect(rainLow);
    rainLow.connect(rainGain);
    rainGain.connect(ambientBus);
    rainSource.start(now);
    rainLfo.start(now);

    // 2. Warm breathing ambient pad (4 detuned soft voices)
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.setValueAtTime(340, now);
    padFilter.Q.setValueAtTime(0.7, now);

    const padLfo = this.ctx.createOscillator();
    const padLfoGain = this.ctx.createGain();
    padLfo.type = "sine";
    padLfo.frequency.setValueAtTime(0.055, now);
    padLfoGain.gain.setValueAtTime(95, now);
    padLfo.connect(padLfoGain);
    padLfoGain.connect(padFilter.frequency);

    const padGain = this.ctx.createGain();
    padGain.gain.setValueAtTime(0.11, now);
    padFilter.connect(padGain);
    padGain.connect(ambientBus);

    const initialChord = CALM_CHORDS[this.chordIndex % CALM_CHORDS.length];
    const padOscs = initialChord.map((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const voiceGain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, now);
      // Slight gentle detune creates natural warm chorus shimmer
      osc.detune.setValueAtTime((idx - 1.5) * 4.5, now);
      voiceGain.gain.setValueAtTime(idx === 0 ? 0.36 : 0.22, now);
      osc.connect(voiceGain);
      voiceGain.connect(padFilter);
      osc.start(now);
      return osc;
    });
    padLfo.start(now);

    // Smooth master fade-in to comfortable, non-intrusive listening level
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.32, now, 1.1);

    this.ambientNodes = {
      ambientBus,
      rainSource,
      rainLfo,
      padLfo,
      padOscs
    };

    // Slowly evolve pad harmony every 18 seconds
    this.chordTimer = setInterval(() => {
      if (!this.enabled || !this.ambientNodes || !this.ctx) return;
      this.chordIndex = (this.chordIndex + 1) % CALM_CHORDS.length;
      const targetChord = CALM_CHORDS[this.chordIndex];
      const t = this.ctx.currentTime;
      this.ambientNodes.padOscs.forEach((osc, i) => {
        osc.frequency.cancelScheduledValues(t);
        osc.frequency.setTargetAtTime(targetChord[i], t, 2.2);
      });
    }, 18000);

    // Occasional distant felt-piano harmonic whisper
    this._scheduleSoftNote();
  }

  _scheduleSoftNote() {
    if (!this.enabled) return;
    const delayMs = 7500 + Math.random() * 9000;
    this.noteTimer = setTimeout(() => {
      if (!this.enabled || !this.ambientNodes || !this.ctx) return;
      if (this.ctx.state === "running") {
        this._playDistantFeltNote();
      }
      this._scheduleSoftNote();
    }, delayMs);
  }

  _playDistantFeltNote() {
    if (!this.ctx || !this.ambientNodes) return;
    const now = this.ctx.currentTime;
    const freq = FELT_NOTES[Math.floor(Math.random() * FELT_NOTES.length)];

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 4.8);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.026, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 5.2);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.ambientNodes.ambientBus);

    osc.start(now);
    osc.stop(now + 5.4);
  }

  stopAmbient() {
    if (this.chordTimer) {
      clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.noteTimer) {
      clearTimeout(this.noteTimer);
      this.noteTimer = null;
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.45);
    if (this.ambientNodes) {
      const nodes = this.ambientNodes;
      this.ambientNodes = null;
      setTimeout(() => {
        try {
          nodes.rainSource.stop();
          nodes.rainLfo.stop();
          nodes.padLfo.stop();
          nodes.padOscs.forEach((o) => o.stop());
        } catch {}
      }, 1400);
    }
  }

  playClick() {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.055);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playDocumentOpen() {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.18);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.17);
    filter.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
  }

  playTransition() {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(146.83, now);
    osc.frequency.exponentialRampToValueAtTime(82.41, now + 0.55);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(280, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  playReveal() {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    [110.0, 164.81, 246.94].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 2.2);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.065 : 0.04, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 2.5);
    });
  }

  playTypeTick() {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520 + Math.random() * 80, now);
    g.gain.setValueAtTime(0.006, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.02);
  }
}
