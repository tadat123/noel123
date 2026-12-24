// Jingle Bells (James Lord Pierpont, 1857) — public domain.
// Quarter-note lengths in beats. null = rest.
const CAROL_BPM = 96;
const CAROL_MELODY = [
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['G4', 1], ['C5', 1], ['D5', 1],
  ['E5', 4],

  ['F5', 1], ['F5', 1], ['F5', 1], ['F5', 1],
  ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 1],
  ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1],
  ['D5', 2], ['G4', 2],

  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['G4', 1], ['C5', 1], ['D5', 1],
  ['E5', 4],

  ['F5', 1], ['F5', 1], ['F5', 1], ['F5', 1],
  ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 1],
  ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1],
  ['C5', 4],
  [null, 4],
];

const CAROL_FREQ = {
  C3: 130.81, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, G4: 392.0,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99,
};

// One chord per 4-beat bar, aligned with CAROL_MELODY (68 beats).
const CAROL_CHORDS = [
  [130.81, 164.81, 196.0], // C
  [130.81, 164.81, 196.0], // C
  [130.81, 164.81, 196.0], // C
  [130.81, 164.81, 196.0], // C
  [174.61, 220.0, 261.63], // F
  [130.81, 164.81, 196.0], // C
  [196.0, 246.94, 293.66], // G
  [196.0, 246.94, 293.66], // G
  [130.81, 164.81, 196.0], // C
  [130.81, 164.81, 196.0], // C
  [130.81, 164.81, 196.0], // C
  [130.81, 164.81, 196.0], // C
  [174.61, 220.0, 261.63], // F
  [130.81, 164.81, 196.0], // C
  [196.0, 246.94, 293.66], // G
  [130.81, 164.81, 196.0], // C
  [130.81, 164.81, 196.0], // C (resting bar)
];

class FestiveAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this._lastStepAt = 0;
    this._musicGain = null;
    this._carolTimer = null;
    this._carolNextTime = 0;
    this._carolIndex = 0;
    this._carolBeat = 0;
  }

  _ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.startCarol();
    else this.stopCarol();
    return this.enabled;
  }

  startCarol() {
    if (!this.enabled || this._carolTimer) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._ensureMusicBus(ctx);

    const now = ctx.currentTime;
    const gain = this._musicGain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(Math.max(gain.value, 0.0001), now);
    gain.linearRampToValueAtTime(1, now + 0.8);

    this._carolNextTime = now + 0.12;
    this._carolIndex = 0;
    this._carolBeat = 0;
    this._scheduleCarol();
    this._carolTimer = window.setInterval(() => this._scheduleCarol(), 100);
  }

  stopCarol() {
    if (this._carolTimer) {
      clearInterval(this._carolTimer);
      this._carolTimer = null;
    }
    if (!this._musicGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const gain = this._musicGain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(Math.max(gain.value, 0.0001), now);
    gain.linearRampToValueAtTime(0.0001, now + 0.25);
  }

  _ensureMusicBus(ctx) {
    if (this._musicGain) return;
    this._musicGain = ctx.createGain();
    this._musicGain.gain.value = 0.0001;
    this._musicGain.connect(ctx.destination);
  }

  _scheduleCarol() {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;

    const beat = 60 / CAROL_BPM;
    const horizon = ctx.currentTime + 0.35;

    while (this._carolNextTime < horizon) {
      const [name, beats] = CAROL_MELODY[this._carolIndex];
      const start = this._carolNextTime;
      const dur = beats * beat;

      if (this._carolBeat % 4 === 0) {
        const chord = CAROL_CHORDS[(this._carolBeat / 4) % CAROL_CHORDS.length];
        this._playPad(start, chord, 4 * beat);
      }
      if (name && this._carolBeat % 8 === 0) {
        this._playSleigh(start);
      }
      if (name) {
        this._playBoxNote(start, CAROL_FREQ[name], dur);
      }

      this._carolNextTime += dur;
      this._carolBeat += beats;
      this._carolIndex = (this._carolIndex + 1) % CAROL_MELODY.length;
      if (this._carolIndex === 0) this._carolBeat = 0;
    }
  }

  _playBoxNote(time, freq, dur) {
    const ctx = this.ctx;
    const out = this._musicGain;
    const toneDur = Math.min(Math.max(dur * 0.9, 0.12), 0.48);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.055, time + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + toneDur);
    osc.connect(gain).connect(out);
    osc.start(time);
    osc.stop(time + toneDur + 0.03);

    const partial = ctx.createOscillator();
    const partialGain = ctx.createGain();
    partial.type = 'sine';
    partial.frequency.setValueAtTime(freq * 2.01, time);
    partialGain.gain.setValueAtTime(0.0001, time);
    partialGain.gain.exponentialRampToValueAtTime(0.016, time + 0.012);
    partialGain.gain.exponentialRampToValueAtTime(0.0001, time + toneDur * 0.55);
    partial.connect(partialGain).connect(out);
    partial.start(time);
    partial.stop(time + toneDur * 0.55 + 0.03);
  }

  _playPad(time, freqs, dur) {
    const ctx = this.ctx;
    const out = this._musicGain;
    freqs.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.016, time + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain).connect(out);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    });
  }

  _playSleigh(time) {
    const ctx = this.ctx;
    const out = this._musicGain;
    [1318.51, 1567.98, 2093.0].forEach((freq, i) => {
      const t = time + i * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.02, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  playTreeBounce() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.28);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.33);
  }

  playGiftOpen() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6 chime
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }

  playBoing() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.25);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  playSnowShake() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const bellNotes = [880, 1174.66, 1318.5, 1760];
    bellNotes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  playStep() {
    const nowMs = performance.now();
    if (nowMs - this._lastStepAt < 150) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastStepAt = nowMs;

    const now = ctx.currentTime;
    const duration = 0.045;

    // Soft snowy crunch using filtered short white noise
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.Q.setValueAtTime(1.8, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.038, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter).connect(noiseGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration + 0.005);

    // Subtle low muffled tap
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.05);

    oscGain.gain.setValueAtTime(0.032, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playWrong() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const playNote = (startFreq, endFreq, offset, dur) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };

    playNote(240, 205, 0, 0.14);
    playNote(195, 148, 0.14, 0.22);
  }

  playVictoryFanfare() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const melody = [
      [523.25, 0.0, 0.24],
      [659.25, 0.12, 0.24],
      [783.99, 0.24, 0.26],
      [1046.5, 0.38, 0.32],
      [880.0, 0.56, 0.26],
      [1046.5, 0.72, 0.85],
    ];

    melody.forEach(([freq, offset, dur]) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);

      // Soft octave chime shimmer
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(freq * 2, t);

      shimmerGain.gain.setValueAtTime(0.001, t);
      shimmerGain.gain.linearRampToValueAtTime(0.04, t + 0.02);
      shimmerGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.7);

      shimmer.connect(shimmerGain).connect(ctx.destination);
      shimmer.start(t);
      shimmer.stop(t + dur * 0.72 + 0.02);
    });

    // Warm sustained C-major chord on final note
    [523.25, 659.25, 783.99].forEach((freq) => {
      const t = now + 0.72;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.92);
    });
  }

  playFireworkLaunch(volumeScale = 1) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const vol = Math.max(0.1, Math.min(1.2, volumeScale));
    const pitch = 0.88 + Math.random() * 0.26;
    const now = ctx.currentTime;
    const duration = 0.36;

    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(3.2, now);
    filter.frequency.setValueAtTime(380 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(1750 * pitch, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.048 * vol, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  playFireworkBurst(volumeScale = 1) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const vol = Math.max(0.1, Math.min(1.2, volumeScale));
    const startFreq = 120 + Math.random() * 35;
    const endFreq = 36 + Math.random() * 10;
    const now = ctx.currentTime;

    // Soft low celebratory thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(startFreq, now);
    thump.frequency.exponentialRampToValueAtTime(endFreq, now + 0.19);

    thumpGain.gain.setValueAtTime(0.095 * vol, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    thump.connect(thumpGain).connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.24);

    // Sparkling highpass crackle tail
    const duration = 0.36;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1200, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.068 * vol, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter).connect(noiseGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration + 0.02);

    // Delayed secondary glittering crackle burst
    const crackleStart = now + 0.09;
    const crackleDur = 0.22;
    const cBufSize = Math.max(1, Math.floor(ctx.sampleRate * crackleDur));
    const cBuf = ctx.createBuffer(1, cBufSize, ctx.sampleRate);
    const cData = cBuf.getChannelData(0);
    for (let i = 0; i < cBufSize; i++) {
      cData[i] = Math.random() * 2 - 1;
    }

    const cNoise = ctx.createBufferSource();
    cNoise.buffer = cBuf;

    const cFilter = ctx.createBiquadFilter();
    cFilter.type = 'bandpass';
    cFilter.frequency.setValueAtTime(2400, crackleStart);
    cFilter.Q.setValueAtTime(1.6, crackleStart);

    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.001, crackleStart);
    cGain.gain.linearRampToValueAtTime(0.042 * vol, crackleStart + 0.025);
    cGain.gain.exponentialRampToValueAtTime(0.001, crackleStart + crackleDur);

    cNoise.connect(cFilter).connect(cGain).connect(ctx.destination);
    cNoise.start(crackleStart);
    cNoise.stop(crackleStart + crackleDur + 0.02);
  }

  playWheelTick() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.028);

    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playPrizeWin() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      [587.33, 0.0, 0.25],
      [739.99, 0.08, 0.25],
      [880.0, 0.16, 0.28],
      [1174.66, 0.25, 0.34],
      [1318.5, 0.36, 0.58],
    ];

    notes.forEach(([freq, offset, dur]) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);

      // Soft octave sine shimmer
      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(freq * 2, t);

      sGain.gain.setValueAtTime(0.001, t);
      sGain.gain.linearRampToValueAtTime(0.038, t + 0.02);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.72);

      shimmer.connect(sGain).connect(ctx.destination);
      shimmer.start(t);
      shimmer.stop(t + dur * 0.74 + 0.02);
    });
  }
}

export const festiveAudio = new FestiveAudio();