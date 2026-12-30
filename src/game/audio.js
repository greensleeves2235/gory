/**
 * Оригинальный процедурный поп-панк и звуки деревни на Web Audio API.
 * Никаких записей Blink-182 / The Offspring здесь нет — только собственные
 * короткие риффы «в духе» двух кассет, которые пацаны слушают на колонке.
 */

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const TRACKS = [
  {
    id: 'summer',
    title: 'ЛЕТО НА МАКСИМУМ',
    subtitle: 'сторона A · в духе Blink-182',
    short: 'Blink-182 vibes',
    bpm: 154,
    style: 'blink',
    color: '#ef7a43',
    progression: [52, 47, 49, 45, 52, 47, 50, 45],
    bars: 8,
  },
  {
    id: 'dust',
    title: 'ПЫЛЬ И ГАРАЖИ',
    subtitle: 'сторона B · в духе The Offspring',
    short: 'The Offspring vibes',
    bpm: 168,
    style: 'offspring',
    color: '#3d8f86',
    progression: [50, 50, 48, 53, 50, 50, 55, 48],
    bars: 8,
  },
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.guitarIn = null;
    this.bassIn = null;
    this.leadIn = null;
    this.drumBus = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.volume = 0.85;
    this.musicPlaying = false;
    this.currentTrack = 0;
    this.step = 0;
    this.nextNoteTime = 0;
    this.ambientOn = false;
    this.birdTimer = 2.5;
    this.windSource = null;
    this.musicFade = 0;
    this._lastTick = 0;
    this.onTrackChange = null;
  }

  init() {
    if (this.ctx) {
      this.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (e) {
      console.warn('WebAudio недоступен', e);
      return;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(ctx.destination);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 22;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.2;
    compressor.connect(this.master);
    this.mix = compressor;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0001;
    this.musicGain.connect(this.mix);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 0.72;
    this.sfxGain.connect(this.mix);

    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = 0.9;
    this.ambientGain.connect(this.mix);

    this._makeNoise();
    this._buildBuses();
    this.resume();
  }

  async resume() {
    if (!this.ctx) return;
    try {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
    } catch (e) {
      /* ignore */
    }
  }

  _makeNoise() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _buildBuses() {
    const ctx = this.ctx;

    // Guitar bus: overdriven power chords through a tiny "cabinet".
    this.guitarIn = ctx.createGain();
    this.guitarIn.gain.value = 0.2;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) {
      const x = (i / 1023.5 - 1) * 1.0;
      curve[i] = Math.tanh(x * 5.8);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 95;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3550;
    lp.Q.value = 0.8;
    this.guitarIn.connect(shaper).connect(hp).connect(lp).connect(this.musicGain);

    // Bass bus
    this.bassIn = ctx.createGain();
    this.bassIn.gain.value = 0.7;
    const bassLp = ctx.createBiquadFilter();
    bassLp.type = 'lowpass';
    bassLp.frequency.value = 520;
    bassLp.Q.value = 0.7;
    this.bassIn.connect(bassLp).connect(this.musicGain);

    // Lead bus with a short slapback delay
    this.leadIn = ctx.createGain();
    this.leadIn.gain.value = 0.5;
    this.leadIn.connect(this.musicGain);
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.27;
    const fb = ctx.createGain();
    fb.gain.value = 0.26;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    this.leadIn.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(this.musicGain);

    // Drum bus with slight compression
    this.drumBus = ctx.createGain();
    this.drumBus.gain.value = 0.82;
    const drumComp = ctx.createDynamicsCompressor();
    drumComp.threshold.value = -14;
    drumComp.ratio.value = 5;
    drumComp.attack.value = 0.003;
    drumComp.release.value = 0.12;
    this.drumBus.connect(drumComp).connect(this.musicGain);
  }

  // -------------------------------------------------------------------------
  // Small synth voices
  // -------------------------------------------------------------------------
  _env(gainNode, t, peak, attack, decay, sustain = 0.0001, hold = 0) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t + attack + decay);
    if (hold > 0) g.setValueAtTime(Math.max(0.0001, sustain), t + hold);
  }

  _osc(type, freq, t, dur, dest, gain = 0.1, { detune = 0, slideTo = null, attack = 0.005 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    o.detune.value = detune;
    this._env(g, t, gain, attack, Math.max(0.02, dur - attack), 0.0001);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  _guitarChord(t, rootMidi, dur, gain = 0.5, muted = false) {
    const notes = [rootMidi, rootMidi + 7, rootMidi + 12];
    const ctx = this.ctx;
    for (const n of notes) {
      for (const [type, det, g] of [
        ['sawtooth', -4, 0.32],
        ['sawtooth', 4, 0.28],
        ['square', 0, 0.18],
      ]) {
        const o = ctx.createOscillator();
        const gn = ctx.createGain();
        o.type = type;
        o.frequency.value = midiToFreq(n);
        o.detune.value = det;
        const peak = gain * g;
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.linearRampToValueAtTime(peak, t + 0.004);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.04, dur));
        o.connect(gn).connect(this.guitarIn);
        o.start(t);
        o.stop(t + dur + 0.03);
      }
    }
  }

  _guitarNote(t, midi, dur, gain = 0.35) {
    const ctx = this.ctx;
    for (const [type, det, g] of [
      ['sawtooth', -6, 0.5],
      ['square', 5, 0.3],
    ]) {
      const o = ctx.createOscillator();
      const gn = ctx.createGain();
      o.type = type;
      o.frequency.value = midiToFreq(midi);
      o.detune.value = det;
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.linearRampToValueAtTime(gain * g, t + 0.006);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn).connect(this.guitarIn);
      o.start(t);
      o.stop(t + dur + 0.03);
    }
  }

  _bass(t, midi, dur, gain = 0.34) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o2.type = 'sawtooth';
    o.frequency.value = midiToFreq(midi);
    o2.frequency.value = midiToFreq(midi);
    o2.detune.value = 4;
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    o2.connect(g2).connect(g);
    g.connect(this.bassIn);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.03);
    o2.stop(t + dur + 0.03);
  }

  _kick(t, gain = 0.9) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    o.connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.2);
    // soft click
    const n = this._noiseBurst(t, 0.025, 'highpass', 1800, gain * 0.18);
    n?.connect(this.drumBus);
  }

  _snare(t, gain = 0.55) {
    const ctx = this.ctx;
    const n = this._noiseBurst(t, 0.17, 'highpass', 1300, gain);
    n?.connect(this.drumBus);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(115, t + 0.09);
    g.gain.setValueAtTime(gain * 0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.15);
  }

  _hat(t, gain = 0.16, open = false, bus = null) {
    const dur = open ? 0.2 : 0.045;
    const n = this._noiseBurst(t, dur, 'highpass', 7200, gain, bus || this.drumBus);
  }

  _crash(t, gain = 0.2) {
    this._noiseBurst(t, 0.95, 'highpass', 5200, gain, this.drumBus);
  }

  _noiseBurst(t, dur, filterType, freq, gain, dest = null) {
    if (!this.ctx || !this.noiseBuffer) return null;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g);
    if (dest) g.connect(dest);
    src.start(t);
    src.stop(t + dur + 0.04);
    return dest ? null : g;
  }

  // -------------------------------------------------------------------------
  // Sequencer
  // -------------------------------------------------------------------------
  _scheduleStep(track, step, t) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const root = track.progression[bar % track.progression.length];
    const stepDur = 60 / track.bpm / 4;
    const blink = track.style === 'blink';

    // Drums
    if (s === 0) this._crash(t, bar % 4 === 0 ? 0.19 : 0.1);
    if (blink) {
      if ([0, 8, 10].includes(s) || (s === 6 && bar % 2 === 1)) this._kick(t, 0.86);
      if (s === 4 || s === 12) this._snare(t, 0.55);
      if (s % 2 === 0) this._hat(t, s === 14 ? 0.2 : 0.15, s === 14);
      if (s === 15 && bar % 4 === 3) this._snare(t, 0.3);
    } else {
      if ([0, 3, 8, 10, 11].includes(s)) this._kick(t, 0.9);
      if (s === 4 || s === 12) this._snare(t, 0.62);
      if (s % 2 === 0) this._hat(t, s === 14 ? 0.19 : 0.14, s === 14);
      if (s === 15 && bar % 2 === 1) this._snare(t, 0.36);
    }

    // Guitar
    if (blink) {
      if (s % 2 === 0) {
        const open = s === 0 || s === 8 || (bar % 2 === 1 && s === 12);
        this._guitarChord(t, root, open ? stepDur * 3.4 : stepDur * 1.45, open ? 0.6 : 0.38);
      }
      // little lead answer in the second half of the loop
      const leadBars = {
        4: [[0, 76], [4, 71], [8, 74], [12, 76]],
        5: [[0, 78], [4, 75], [8, 78], [12, 75]],
        6: [[0, 74], [4, 69], [8, 74], [12, 76]],
        7: [[0, 73], [4, 76], [8, 73], [12, 69]],
      };
      const lead = leadBars[bar % 8];
      if (lead) {
        for (const [ls, m] of lead) {
          if (s === ls) {
            this._osc('triangle', midiToFreq(m), t, 0.24, this.leadIn, 0.2);
            this._osc('sawtooth', midiToFreq(m - 12), t, 0.2, this.leadIn, 0.05);
          }
        }
      }
    } else {
      const chugSteps = [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14];
      if (chugSteps.includes(s)) {
        const open = s === 0 || s === 8 || s === 12;
        this._guitarChord(t, root, open ? stepDur * 1.9 : stepDur * 0.8, open ? 0.62 : 0.36, !open);
      }
      // fast octave accents
      if (s === 6 || s === 14) this._guitarNote(t + stepDur * 0.02, root + 24, stepDur * 0.62, 0.26);
    }

    // Bass
    if (blink) {
      if (s % 2 === 0) this._bass(t, root - 12, stepDur * (s === 6 ? 2.5 : 1.7), 0.34);
    } else {
      if ([0, 2, 4, 6, 8, 10, 12, 14, 15].includes(s)) this._bass(t, root - 12, stepDur * 1.25, 0.34);
    }
  }

  update(dt) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.musicPlaying) {
      const track = TRACKS[this.currentTrack];
      const stepDur = 60 / track.bpm / 4;
      if (this.nextNoteTime < now - 0.45) {
        // tab was in the background — skip dropped beats instead of bursting
        this.nextNoteTime = now + 0.06;
        this.step = 0;
      }
      let guard = 0;
      while (this.nextNoteTime < now + 0.14 && guard < 24) {
        this._scheduleStep(track, this.step, this.nextNoteTime);
        this.step = (this.step + 1) % (track.bars * 16);
        this.nextNoteTime += stepDur;
        guard++;
      }
      // Target gain handled with smooth fade
      const g = this.musicGain.gain;
      if (this.musicFade < 1) {
        this.musicFade = Math.min(1, this.musicFade + dt * 2.5);
        g.setTargetAtTime(0.8 * this.musicFade, now, 0.08);
      }
    }
    if (this.ambientOn) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 2.2 + Math.random() * 5.2;
        this._chirp(now + 0.05);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Public controls
  // -------------------------------------------------------------------------
  startAmbient() {
    if (!this.ctx || this.ambientOn) return;
    this.ambientOn = true;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 430;
    f.Q.value = 0.3;
    const g = ctx.createGain();
    g.gain.value = 0.06;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain).connect(g.gain);
    lfo.start();
    src.connect(f).connect(g).connect(this.ambientGain);
    src.start();
    this.windSource = src;
  }

  _chirp(t) {
    if (!this.ctx || !this.ambientGain) return;
    const ctx = this.ctx;
    const count = 2 + Math.floor(Math.random() * 3);
    const base = 2100 + Math.random() * 900;
    let pan = null;
    if (ctx.createStereoPanner) {
      pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      pan.connect(this.ambientGain);
    }
    for (let i = 0; i < count; i++) {
      const t0 = t + i * (0.095 + Math.random() * 0.04);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      const f0 = base + Math.random() * 500;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(f0 * (1.25 + Math.random() * 0.25), t0 + 0.055);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.95, t0 + 0.09);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.022, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.105);
      o.connect(g);
      g.connect(pan || this.ambientGain);
      o.start(t0);
      o.stop(t0 + 0.14);
    }
  }

  startMusic(index = 0) {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    this.resume();
    const changed = this.currentTrack !== index || !this.musicPlaying;
    this.currentTrack = index % TRACKS.length;
    const now = this.ctx.currentTime;
    if (changed) {
      this.step = 0;
      this.nextNoteTime = now + 0.1;
      this.musicFade = 0.15;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(0.0001, now);
      this.musicGain.gain.setTargetAtTime(0.8, now + 0.02, 0.1);
      this.musicFade = 1;
      this.musicPlaying = true;
      this.onTrackChange?.(this.currentTrack);
    }
  }

  stopMusic() {
    if (!this.ctx) return;
    this.musicPlaying = false;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(0.0001, now, 0.08);
  }

  toggleMute(force) {
    this.muted = typeof force === 'boolean' ? force : !this.muted;
    if (!this.ctx) return this.muted;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.muted ? 0.0001 : this.volume, now, 0.03);
    return this.muted;
  }

  get current() {
    return TRACKS[this.currentTrack];
  }

  // -------------------------------------------------------------------------
  // SFX
  // -------------------------------------------------------------------------
  sfx(name) {
    if (!this.ctx) return;
    this.resume();
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const out = this.sfxGain;
    switch (name) {
      case 'click':
        this._osc('sine', 620, t, 0.055, out, 0.07);
        break;
      case 'tick':
        this._osc('triangle', 880, t, 0.04, out, 0.045);
        break;
      case 'pickup': {
        const notes = [76, 79, 83, 88];
        notes.forEach((m, i) => this._osc('triangle', midiToFreq(m), t + i * 0.065, 0.2, out, 0.12));
        break;
      }
      case 'heal': {
        const notes = [72, 76, 79, 84, 88];
        notes.forEach((m, i) => {
          this._osc('sine', midiToFreq(m), t + i * 0.075, 0.42, out, 0.13);
          this._osc('triangle', midiToFreq(m - 12), t + i * 0.075, 0.3, out, 0.055);
        });
        break;
      }
      case 'jump':
        this._osc('sine', 190, t, 0.14, out, 0.08, { slideTo: 350 });
        break;
      case 'hurt':
        this._osc('sawtooth', 150, t, 0.22, out, 0.1, { slideTo: 72 });
        this._osc('square', 95, t + 0.05, 0.15, out, 0.05, { slideTo: 65 });
        break;
      case 'wrong':
        this._osc('square', 160, t, 0.1, out, 0.07);
        this._osc('square', 125, t + 0.11, 0.13, out, 0.07);
        break;
      case 'kick': {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(165, t);
        o.frequency.exponentialRampToValueAtTime(48, t + 0.16);
        g.gain.setValueAtTime(0.6, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.25);
        this._noiseBurst(t, 0.07, 'lowpass', 900, 0.22, out);
        break;
      }
      case 'save':
        this._osc('triangle', 130, t, 0.22, out, 0.2, { slideTo: 70 });
        this._noiseBurst(t, 0.1, 'lowpass', 500, 0.2, out);
        break;
      case 'whistle':
        this._osc('sine', 2400, t, 0.16, out, 0.1);
        this._osc('sine', 2550, t + 0.02, 0.18, out, 0.07);
        break;
      case 'bell': {
        const ping = (t0) => {
          this._osc('sine', 1760, t0, 0.5, out, 0.12);
          this._osc('sine', 2640, t0, 0.35, out, 0.055);
          this._osc('triangle', 3520, t0, 0.18, out, 0.025);
        };
        ping(t);
        ping(t + 0.19);
        break;
      }
      case 'goal': {
        const noise = this._noiseBurst(t, 0.9, 'bandpass', 750, 0.25, out);
        if (noise) {
          noise.gain;
        }
        [60, 64, 67, 72, 76].forEach((m, i) =>
          this._osc('triangle', midiToFreq(m), t + i * 0.065, 0.55, out, 0.13),
        );
        break;
      }
      case 'win': {
        const notes = [72, 76, 79, 84, 79, 84, 88];
        notes.forEach((m, i) => {
          this._osc('triangle', midiToFreq(m), t + i * 0.115, 0.35, out, 0.13);
          this._osc('square', midiToFreq(m - 12), t + i * 0.115, 0.28, out, 0.035);
        });
        break;
      }
      case 'lose':
        [67, 64, 60, 57].forEach((m, i) => this._osc('triangle', midiToFreq(m), t + i * 0.14, 0.3, out, 0.11));
        break;
      case 'modal':
        this._osc('sine', 520, t, 0.08, out, 0.06);
        this._osc('sine', 780, t + 0.05, 0.1, out, 0.045);
        break;
      case 'whoosh':
        this._noiseBurst(t, 0.35, 'bandpass', 900, 0.16, out);
        break;
      case 'kickHit':
        this._osc('triangle', 190, t, 0.12, out, 0.14, { slideTo: 95 });
        this._noiseBurst(t, 0.06, 'bandpass', 1300, 0.13, out);
        break;
      case 'pop':
        this._osc('sine', 440, t, 0.08, out, 0.1, { slideTo: 880 });
        break;
      case 'moo': {
        const low = ctx.createOscillator();
        const throat = ctx.createBiquadFilter();
        const g = ctx.createGain();
        low.type = 'sawtooth';
        low.frequency.setValueAtTime(138, t);
        low.frequency.linearRampToValueAtTime(108, t + 0.28);
        low.frequency.linearRampToValueAtTime(84, t + 0.72);
        throat.type = 'lowpass';
        throat.frequency.value = 620;
        throat.Q.value = 2.6;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.2, t + 0.1);
        g.gain.setValueAtTime(0.17, t + 0.38);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.86);
        low.connect(throat).connect(g).connect(out);
        low.start(t);
        low.stop(t + 0.9);
        this._osc('triangle', 69, t, 0.74, out, 0.12, { slideTo: 43, attack: 0.1 });
        break;
      }
      case 'plop':
        this._osc('sine', 280, t, 0.13, out, 0.2, { slideTo: 68 });
        this._osc('triangle', 180, t + 0.03, 0.14, out, 0.12, { slideTo: 58 });
        this._noiseBurst(t, 0.13, 'bandpass', 520, 0.16, out);
        break;
      case 'racket':
        // a short "thwock" of a stone leaving tennis strings
        this._osc('triangle', 220, t, 0.09, out, 0.2, { slideTo: 78 });
        this._noiseBurst(t, 0.065, 'bandpass', 1150, 0.18, out);
        break;
      case 'glass': {
        // crack, tinkle and a handful of falling shards
        this._noiseBurst(t, 0.26, 'highpass', 2600, 0.22, out);
        this._osc('triangle', 150, t, 0.16, out, 0.15, { slideTo: 62 });
        [2540, 3120, 3840, 4660, 5410, 6330].forEach((f, i) => {
          this._osc('sine', f, t + 0.025 + i * 0.036, 0.23, out, 0.034, { slideTo: f * 0.72 });
        });
        break;
      }
      case 'thunk':
        this._osc('sine', 125, t, 0.13, out, 0.16, { slideTo: 54 });
        this._noiseBurst(t, 0.055, 'lowpass', 360, 0.1, out);
        break;
      case 'splash':
        this._noiseBurst(t, 0.24, 'bandpass', 1500, 0.19, out);
        this._noiseBurst(t + 0.025, 0.3, 'highpass', 2700, 0.11, out);
        this._osc('sine', 920, t, 0.14, out, 0.055, { slideTo: 330 });
        break;
      case 'whoosh':
        this._noiseBurst(t, 0.16, 'bandpass', 760, 0.13, out);
        this._osc('sine', 300, t, 0.18, out, 0.04, { slideTo: 120 });
        break;
      case 'punch':
        this._osc('sine', 170, t, 0.12, out, 0.22, { slideTo: 48 });
        this._noiseBurst(t, 0.07, 'lowpass', 330, 0.14, out);
        break;
      case 'slap':
        this._noiseBurst(t, 0.09, 'bandpass', 1200, 0.18, out);
        this._osc('triangle', 260, t, 0.1, out, 0.1, { slideTo: 110 });
        break;
      case 'clink':
        this._osc('sine', 1850, t, 0.14, out, 0.06, { slideTo: 1500 });
        this._osc('sine', 2460, t + 0.02, 0.12, out, 0.035, { slideTo: 2100 });
        this._noiseBurst(t, 0.025, 'highpass', 5200, 0.045, out);
        break;
      case 'sizzle':
        this._noiseBurst(t, 0.2, 'highpass', 1900, 0.085, out);
        this._noiseBurst(t + 0.05, 0.12, 'bandpass', 4200, 0.05, out);
        this._osc('sine', 3200, t, 0.09, out, 0.022, { slideTo: 2100 });
        break;
      case 'beep':
        this._osc('square', 392, t, 0.26, out, 0.055);
        this._osc('square', 494, t + 0.01, 0.24, out, 0.04);
        break;
      case 'unlock':
        this._noiseBurst(t, 0.09, 'lowpass', 240, 0.2, out);
        this._osc('triangle', 190, t, 0.13, out, 0.14, { slideTo: 72 });
        this._osc('sine', 760, t + 0.13, 0.28, out, 0.055, { slideTo: 1180 });
        break;
      case 'tackle':
        this._osc('sine', 150, t, 0.17, out, 0.24, { slideTo: 42 });
        this._noiseBurst(t, 0.2, 'bandpass', 520, 0.19, out);
        this._noiseBurst(t + 0.02, 0.1, 'highpass', 2600, 0.07, out);
        break;
      case 'crowd':
        this._noiseBurst(t, 0.68, 'bandpass', 860, 0.09, out);
        this._noiseBurst(t + 0.1, 0.5, 'highpass', 2100, 0.032, out);
        break;
      case 'ctShot':
        this._osc('square', 760, t, 0.07, out, 0.032, { slideTo: 320 });
        this._noiseBurst(t, 0.04, 'highpass', 2400, 0.035, out);
        break;
      case 'ctHit':
        this._osc('square', 320, t, 0.06, out, 0.05, { slideTo: 140 });
        this._noiseBurst(t, 0.05, 'bandpass', 1100, 0.075, out);
        break;
      case 'squawk':
        this._osc('sawtooth', 1050, t, 0.07, out, 0.055, { slideTo: 520 });
        this._osc('square', 760, t + 0.055, 0.1, out, 0.045, { slideTo: 260 });
        this._noiseBurst(t, 0.13, 'highpass', 1900, 0.06, out);
        break;
      default:
        break;
    }
  }
}
