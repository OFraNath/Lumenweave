/* Lumenweave — procedural Web Audio soundscape.
   Warm pads, void resonance, lantern hum that harmonizes with weave tension,
   crystalline chimes, stone-vs-gold footsteps, wind in the cape —
   and a seven-voice score that completes itself as the spans are woven. */

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.started = false;
    this._stepAccum = 0;
    // the woven score: one voice unlocks per locked span (0..7)
    this.musicLevel = 0;
    this._endingMusic = false;
    this._endingT = 0;
    this._endingIntensity = 0; // 0→1 swell that drives the ending's intensity
  }

  /** Must be called from a user gesture. */
  init() {
    if (this.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.started = true;

    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(c.destination);
    // gentle fade-in of the whole world
    this.master.gain.setValueAtTime(0.0, c.currentTime);
    this.master.gain.linearRampToValueAtTime(0.85, c.currentTime + 4);

    // --- spacious feedback delay for chimes ---
    this.delay = c.createDelay(1.2);
    this.delay.delayTime.value = 0.42;
    this.delayFb = c.createGain();
    this.delayFb.gain.value = 0.34;
    this.delayWet = c.createGain();
    this.delayWet.gain.value = 0.35;
    this.delay.connect(this.delayFb).connect(this.delay);
    this.delay.connect(this.delayWet).connect(this.master);

    this._buildPad();
    this._buildVoid();
    this._buildWind();
    this._buildWeaveVoice();
    this._buildMusic();
  }

  _noiseBuffer(seconds = 2) {
    const c = this.ctx;
    const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _buildPad() {
    const c = this.ctx;
    this.padGain = c.createGain();
    this.padGain.gain.value = 0.16;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 720;
    this.padGain.connect(lp).connect(this.master);

    // A minor-ish open voicing, slowly breathing
    this.padOscs = [];
    const freqs = [55, 110, 164.81, 220, 329.63];
    freqs.forEach((f, i) => {
      const o = c.createOscillator();
      o.type = i < 2 ? 'sine' : 'triangle';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 8;
      const g = c.createGain();
      g.gain.value = i < 2 ? 0.5 : 0.16 / (i - 1);
      // slow LFO per voice
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.05 + Math.random() * 0.08;
      const lfoG = c.createGain();
      lfoG.gain.value = g.gain.value * 0.5;
      lfo.connect(lfoG).connect(g.gain);
      o.connect(g).connect(this.padGain);
      o.start();
      lfo.start();
      this.padOscs.push(o);
    });
  }

  _buildVoid() {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = 38;
    const g = c.createGain();
    g.gain.value = 0.10;
    o.connect(g).connect(this.master);
    o.start();

    const n = c.createBufferSource();
    n.buffer = this._noiseBuffer(4);
    n.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 110;
    const ng = c.createGain();
    ng.gain.value = 0.05;
    n.connect(lp).connect(ng).connect(this.master);
    n.start();
  }

  _buildWind() {
    const c = this.ctx;
    const n = c.createBufferSource();
    n.buffer = this._noiseBuffer(3);
    n.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 480;
    bp.Q.value = 0.6;
    this.windGain = c.createGain();
    this.windGain.gain.value = 0.0;
    n.connect(bp).connect(this.windGain).connect(this.master);
    n.start();
  }

  _buildWeaveVoice() {
    const c = this.ctx;
    // two detuned sines whose pitch rises with tension + shimmer
    this.weaveOsc1 = c.createOscillator();
    this.weaveOsc2 = c.createOscillator();
    this.weaveOsc1.type = 'sine';
    this.weaveOsc2.type = 'sine';
    this.weaveOsc1.frequency.value = 220;
    this.weaveOsc2.frequency.value = 220 * 1.005;
    this.weaveGain = c.createGain();
    this.weaveGain.gain.value = 0;
    this.weaveFilter = c.createBiquadFilter();
    this.weaveFilter.type = 'lowpass';
    this.weaveFilter.frequency.value = 1400;
    this.weaveOsc1.connect(this.weaveGain);
    this.weaveOsc2.connect(this.weaveGain);
    this.weaveGain.connect(this.weaveFilter);
    this.weaveFilter.connect(this.master);
    this.weaveFilter.connect(this.delay);
    this.weaveOsc1.start();
    this.weaveOsc2.start();
  }

  /** Per-frame state sync. */
  update(dt, st) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;

    // weave voice follows tension
    const targetGain = st.weaving ? 0.05 + st.tension * 0.10 : 0;
    this.weaveGain.gain.setTargetAtTime(targetGain, t, 0.08);
    const base = 196 * (1 + st.tension * 1.5);
    this.weaveOsc1.frequency.setTargetAtTime(base, t, 0.1);
    this.weaveOsc2.frequency.setTargetAtTime(base * 1.4983, t, 0.1); // fifth above
    this.weaveFilter.frequency.setTargetAtTime(900 + st.tension * 2600, t, 0.15);

    // wind with speed
    this.windGain.gain.setTargetAtTime(0.015 + st.speed * 0.05, t, 0.3);

    // pad swells as journey progresses, but bows to the growing score
    const bed = 0.14 + st.progress * 0.10;
    this.padGain.gain.setTargetAtTime(bed * (1 - 0.35 * this.musicLevel / 7), t, 1.5);

    // footsteps
    this._stepAccum += st.distanceMoved;
    if (this._stepAccum > (st.onBridge ? 1.35 : 1.7) && st.grounded && st.speed > 0.6) {
      this._stepAccum = 0;
      this.step(st.onBridge);
    } else if (this._stepAccum > 2.4) {
      this._stepAccum = 0;
    }

    // the score: voices unlock as spans lock; it swells into the finale
    if (this.musicLevel > 0 || this._endingMusic) this._scheduleMusic();
  }

  step(onBridge) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;
    if (onBridge) {
      // luminous glass tick
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(1180 + Math.random() * 240, t);
      o.frequency.exponentialRampToValueAtTime(760, t + 0.12);
      const g = c.createGain();
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g);
      g.connect(this.master);
      g.connect(this.delay);
      o.start(t);
      o.stop(t + 0.3);
    } else {
      // muted stone thud
      const n = c.createBufferSource();
      n.buffer = this._noiseBuffer(0.2);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 300 + Math.random() * 120;
      const g = c.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      n.connect(lp).connect(g).connect(this.master);
      n.start(t);
    }
  }

  /** Bell-like chime when a span locks. partials tuned to a warm fifth stack. */
  chime(rootHz = 392, vol = 0.22) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;
    const partials = [1, 2.0, 2.98, 4.2];
    partials.forEach((p, i) => {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = rootHz * p;
      const g = c.createGain();
      const v = vol / (i + 1.2);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 - i * 0.4);
      o.connect(g);
      g.connect(this.master);
      g.connect(this.delay);
      o.start(t);
      o.stop(t + 3);
    });
  }

  pulse() {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1560, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.35);
    const g = c.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g);
    g.connect(this.master);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + 0.6);
  }

  fall() {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 1.4);
    const g = c.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 1.7);
  }

  /** Rising chord for the finale ignition. */
  finale() {
    if (!this.started) return;
    const c = this.ctx;
    const t0 = c.currentTime;
    [130.81, 196, 261.63, 392, 523.25, 784].forEach((f, i) => {
      const t = t0 + i * 0.55;
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
      o.connect(g);
      g.connect(this.master);
      g.connect(this.delay);
      o.start(t);
      o.stop(t + 3.6);
    });
  }

  // ---------------- the woven score ----------------
  // A slow 4-bar loop in A minor (Am–F–C–G). Every locked span unlocks one
  // voice; by the seventh the ensemble is complete. At the ending the score
  // swells — bus rises, tempo lifts, density grows — and a rising flourish
  // lands in a full A-major triumph while the world darkens underneath.

  /** Enable score voices — call with the locked-span count. */
  setMusicLevel(n) {
    if (!this.started) return;
    this.musicLevel = Math.max(0, Math.min(this._layerGains.length, n));
    const t = this.ctx.currentTime;
    this._layerGains.forEach((g, i) => {
      g.gain.setTargetAtTime(i < this.musicLevel ? 1 : 0, t, 1.4);
    });
  }

  /** Ending: the ensemble swells into a triumphant flourish — it never
      fades out on its own; the world darkens underneath it (slowFade). */
  beginEndingMusic() {
    if (!this.started) return;
    this._endingMusic = true;
    this._endingT = this.ctx.currentTime;
    this._endingIntensity = 0;
    const t = this.ctx.currentTime;
    // headroom for the finale: the score rises above the ambient bed
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, t);
    this.musicBus.gain.linearRampToValueAtTime(2.05, t + 9);
    // the flourish: a rising run of light that lands in full A major
    this._flourish(t + 1.2);
  }

  /** The world slowly dims — master fades to silence over `seconds`. */
  slowFade(seconds = 10) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + seconds);
  }

  _buildMusic() {
    const c = this.ctx;
    // the score gets its own bus: headroom above the ambient bed, a touch of
    // compression so the ensemble glues instead of blurring, one shared echo
    this.musicBus = c.createGain();
    this.musicBus.gain.value = 1.4;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.004;
    comp.release.value = 0.24;
    this.musicBus.connect(comp).connect(this.master);
    const busSend = c.createGain();
    busSend.gain.value = 0.2;
    this.musicBus.connect(busSend).connect(this.delay);

    // one gain + tone-shaping filter + stereo position per voice, so each
    // layer carves its own band of the spectrum and its own place in the field
    this._layerGains = [];
    const shape = [
      { type: 'highpass', freq: 220, pan: -0.28 }, // 1 · bell arpeggio
      { type: 'lowpass', freq: 260, pan: 0 },      // 2 · bass heartbeat
      { type: 'lowpass', freq: 3400, pan: 0.22 },  // 3 · melody
      { type: 'lowpass', freq: 1900, pan: -0.12 }, // 4 · harmony swell
      { type: 'highpass', freq: 2600, pan: 0.38 }, // 5 · shimmer
      { type: 'highpass', freq: 700, pan: 0.3 },   // 6 · harp echo
      { type: 'lowpass', freq: 4200, pan: 0.1 },   // 7 · chorus
    ];
    shape.forEach((sf) => {
      const g = c.createGain();
      g.gain.value = 0;
      const filt = c.createBiquadFilter();
      filt.type = sf.type;
      filt.frequency.value = sf.freq;
      const pan = c.createStereoPanner();
      pan.pan.value = sf.pan;
      g.connect(filt).connect(pan).connect(this.musicBus);
      this._layerGains.push(g);
    });
    this._musicStep = 0;
    this._musicNextT = 0;
    this._musicBpm = 72;
  }

  _scheduleMusic() {
    const c = this.ctx, now = c.currentTime;
    if (!this._musicNextT) this._musicNextT = now + 0.1;
    if (this._musicNextT < now - 0.5) this._musicNextT = now + 0.05; // resync after a stall
    if (this._endingMusic) {
      // the ending swells: intensity ramps in over 10 s and the tempo lifts
      // slightly — the score grows brighter and more driven, never fades
      this._endingIntensity = Math.min(1, (now - this._endingT) / 10);
      this._musicBpm = 72 + 5 * this._endingIntensity;
    }
    const breathe = 1 + 0.014 * Math.sin(now * 0.21); // slow tempo breathing
    const stepDur = (60 / this._musicBpm / 2) / breathe;
    while (this._musicNextT < now + 0.35) {
      this._playStep(this._musicStep, this._musicNextT, stepDur);
      this._musicStep++;
      this._musicNextT += stepDur;
    }
  }

  _playStep(step, t, stepDur) {
    const L = this.musicLevel;
    const bar = Math.floor(step / 8) % 4;
    const s = step % 8;
    const ch = CHORDS[bar];
    const barDur = stepDur * 8;
    const ARP = [0, 1, 2, 3, 4, 3, 2, 1];
    const inten = this._endingIntensity;                        // ending swell
    const vel = () => (0.86 + Math.random() * 0.28) * (1 + 0.35 * inten); // humanized dynamics
    const jt = () => (Math.random() - 0.5) * stepDur * 0.08;   // humanized timing

    // 1 · bell arpeggio — the thread motif
    if (L >= 1) {
      const v = (s === 0 || s === 4) ? 0.115 : 0.075;
      this._note(0, ch.tones[ARP[s]], t + jt(), Math.min(1.5, stepDur * 2.6), v * vel(), 'sine', 0.012);
      if (inten > 0.5 && (s === 0 || s === 4)) {
        // celebratory octave echo trailing the downbeats
        this._note(0, ch.tones[ARP[s]] + 12, t + stepDur * 0.5, 0.9, 0.038 * inten, 'sine', 0.01);
      }
    }
    // 2 · bass heartbeat — roots on the downbeats, a fifth answering
    if (L >= 2 && (s === 0 || s === 4)) {
      this._note(1, ch.root, t, Math.min(2.4, barDur * 0.55), 0.19 * vel(), 'sine', 0.025);
      if (s === 4) this._note(1, ch.root + 7, t, 1.3, 0.1 * vel(), 'sine', 0.025);
      if (inten > 0.35) this._note(1, ch.root + 12, t, 0.75, 0.05 * inten * vel(), 'sine', 0.02); // drive
    }
    // 3 · melody — one long phrase every two bars, with an answering fall
    if (L >= 3 && s === 0) {
      const phrase = Math.floor(step / 16) % 4;
      const m = PENTA[(phrase * 2 + bar) % PENTA.length];
      this._note(2, m, t + jt(), Math.min(3.4, barDur * 1.7), 0.095 * vel(), 'triangle', 0.07);
      if (phrase === 2) this._note(2, m + 2, t + stepDur * 2, 1.4, 0.06 * vel(), 'triangle', 0.06);
      if (phrase === 3) this._note(2, m - 5, t + stepDur * 3, 1.6, 0.05 * vel(), 'triangle', 0.05);
    }
    // 4 · harmony swell — a sustained, slightly detuned chord under each bar
    if (L >= 4 && s === 0) {
      for (let i = 0; i < 3; i++) {
        this._note(3, ch.tones[i], t, barDur * 1.05, 0.055 * vel() * (1 + 0.3 * inten), 'triangle', 0.9, (i - 1) * 4);
      }
    }
    // 5 · shimmer — sparse high sparkle, denser as the ending swells
    if (L >= 5) {
      const h = (step * 2654435761 >>> 0) % 89;
      if (h < 8 + Math.round(14 * inten)) this._note(4, ch.tones[(step + 2) % 5] + 24, t + jt(), 1.7, 0.055 * vel(), 'sine', 0.01);
    }
    // 6 · harp echo — quiet off-beat octaves; every step in the finale
    if (L >= 6 && (s % 2 === 1 || inten > 0.6)) {
      this._note(5, ch.tones[(s >> 1) % 5] + 12, t, 0.9, 0.045 * vel(), 'sine', 0.008);
    }
    // 7 · chorus — slow octave-up swells on the bar's shoulders (not ticks)
    if (L >= 7 && (s === 0 || s === 4)) {
      const d = Math.min(2.6, barDur * 0.52);
      const cv = 0.05 + 0.03 * inten;
      this._note(6, ch.tones[ARP[s]] + 12, t, d, cv * vel(), 'sine', 0.35, -8);
      this._note(6, ch.tones[ARP[s]] + 12, t, d, cv * vel(), 'sine', 0.35, 8);
      if (inten > 0.5) this._note(6, ch.tones[ARP[s]], t, d, 0.03 * inten, 'sine', 0.4, 0); // body below
    }
  }

  _note(li, midi, t, dur, vol, type = 'sine', attack = 0.012, detune = 0) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = mtof(midi);
    o.detune.value = detune;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this._layerGains[li]);
    o.start(t);
    o.stop(t + dur + 0.1);
  }

  /** The triumphant flourish: a rising run of light that lands in a full
      A-major swell — the score's answer to the whole journey. */
  _flourish(t0) {
    // ascending A-major run, bell-bright, quickening into the landing
    const run = [69, 73, 76, 81, 85, 88, 93, 97]; // A4 C#5 E5 A5 C#6 E6 A6 C#7
    let t = t0;
    run.forEach((m, i) => {
      this._note(0, m, t, 1.2, 0.085, 'sine', 0.01);
      this._note(4, m + 12, t, 0.9, 0.028, 'sine', 0.01); // shimmer octave above
      t += 0.16 - i * 0.013;
    });
    this._resolveChord(t);
  }

  /** The landing: a wide, warm A-major swell with a bloom of light. */
  _resolveChord(t) {
    const c = this.ctx;
    // A1 · A2 · E3 · A3 · C#4 · E4 · A4 · C#5 · E5 — deep body, bright crown
    [33, 45, 52, 57, 61, 64, 69, 73, 76].forEach((m, i) => {
      const o = c.createOscillator();
      o.type = i < 3 ? 'sine' : 'triangle';
      o.frequency.value = mtof(m);
      o.detune.value = (Math.random() - 0.5) * 6;
      const g = c.createGain();
      const v = 0.068 / (1 + i * 0.16);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 1.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 11);
      o.connect(g);
      g.connect(this.musicBus); // rides the score bus for presence
      o.start(t);
      o.stop(t + 11.5);
    });
    // a bloom of light: filtered noise rising and falling under the chord
    const n = c.createBufferSource();
    n.buffer = this._noiseBuffer(2.5);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.026, t + 0.5);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 6.5);
    n.connect(hp).connect(ng).connect(this.musicBus);
    n.start(t);
    n.stop(t + 7);
  }
}

/* the score: Am – F – C – G, one chord per bar */
const CHORDS = [
  { root: 45, tones: [57, 60, 64, 69, 72] }, // Am
  { root: 41, tones: [53, 57, 60, 65, 69] }, // F
  { root: 48, tones: [55, 60, 64, 67, 72] }, // C
  { root: 43, tones: [50, 55, 59, 62, 67] }, // G
];
const PENTA = [69, 72, 74, 76, 79, 81]; // A minor pentatonic — melody pool
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);