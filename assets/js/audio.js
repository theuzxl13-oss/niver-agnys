// Motor de áudio (Web Audio API).
// Trilha principal: arquivo de áudio fornecido pelo anfitrião (TRACK_URL), tocado em loop e
// roteado pelo mesmo mixer (volume, clima do calabouço, fades). Se o arquivo não carregar,
// entra automaticamente a valsa original sintetizada abaixo. Os efeitos sonoros são sintetizados.

const PREF_KEY = 'hogwarts-audio-v1';
const TRACK_URL = 'assets/audio/trilha.mp3'; // deixe '' para usar apenas a trilha sintetizada
const TRACK_START = 2.1; // segundos: pula o silêncio inicial e começa quando o piano entra
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const N = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const note = (s) => { const m = /^([A-G][#b]?)(\d)$/.exec(s); return 12 * (+m[2] + 1) + N[m[1]]; };

// Melodia (nota, duração em tempos) — 16 compassos em 3/4
const MELODY = [
  [['D5', 1.5], ['E5', 0.5], ['F5', 1]], [['A5', 2], ['G5', 1]],
  [['F5', 1], ['D5', 1], ['Bb4', 1]], [['C5', 1.5], ['D5', 0.5], ['C5', 1]],
  [['Bb4', 1], ['D5', 1], ['G5', 1]], [['Bb5', 2], ['A5', 1]],
  [['G5', 1], ['E5', 1], ['C#5', 1]], [['E5', 3]],
  [['D5', 1.5], ['E5', 0.5], ['F5', 1]], [['C6', 2], ['A5', 1]],
  [['G5', 1], ['E5', 1], ['C5', 1]], [['E5', 1.5], ['D5', 0.5], ['C5', 1]],
  [['D5', 1], ['F5', 1], ['Bb5', 1]], [['A5', 1.5], ['G5', 0.5], ['D5', 1]],
  [['E5', 1], ['G5', 1], ['C#5', 1]], [['D5', 3]],
];
// Harmonia por compasso: baixo + notas do acorde
const CHORDS = [
  ['D2', ['D3', 'F3', 'A3']], ['D2', ['D3', 'F3', 'A3']], ['Bb1', ['Bb2', 'D3', 'F3']], ['Bb1', ['Bb2', 'D3', 'F3']],
  ['G1', ['G2', 'Bb2', 'D3']], ['G1', ['G2', 'Bb2', 'D3']], ['A1', ['A2', 'C#3', 'E3']], ['A1', ['A2', 'C#3', 'G3']],
  ['D2', ['D3', 'F3', 'A3']], ['F2', ['F2', 'A2', 'C3']], ['C2', ['C3', 'E3', 'G3']], ['A1', ['A2', 'C3', 'E3']],
  ['Bb1', ['Bb2', 'D3', 'F3']], ['G1', ['G2', 'Bb2', 'D3']], ['A1', ['A2', 'C#3', 'E3']], ['D2', ['D3', 'F3', 'A3']],
];
const BPM = 78;
const BEAT = 60 / BPM;

const MOODS = {
  facade: { cutoff: 5200, drone: 0.0, mel: 1, harp: 0.9, pad: 0.8 },
  hall: { cutoff: 7000, drone: 0.0, mel: 1, harp: 1, pad: 1 },
  dungeon: { cutoff: 900, drone: 0.6, mel: 0.35, harp: 0.4, pad: 0.7 },
  rsvp: { cutoff: 8000, drone: 0, mel: 0.9, harp: 1, pad: 0.9 },
  confirm: { cutoff: 9500, drone: 0, mel: 1.1, harp: 1.1, pad: 1 },
};

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.prefs = { music: true, sfx: true, volume: 0.7 };
    try { Object.assign(this.prefs, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); } catch { /* ignore */ }
    this.mood = MOODS.facade;
    this.bar = 0; this.loop = 0; this.nextTime = 0; this.timer = null;
    this.listeners = new Set();
  }

  onChange(fn) { this.listeners.add(fn); }
  emit() { this.listeners.forEach((fn) => fn(this.prefs, this.started)); }
  save() { try { localStorage.setItem(PREF_KEY, JSON.stringify(this.prefs)); } catch { /* ignore */ } this.emit(); }

  /**
   * Tenta tocar assim que o site abre. A maioria dos navegadores (principalmente celulares)
   * só permite som após um toque; nesse caso devolve false e a música começa no primeiro toque.
   */
  async tryAutoplay() {
    if (!this.prefs.music) return false;
    try { this.unlock(); } catch { return false; } // cria o contexto e já tenta dar o play
    if (!this.ctx) return false;
    await Promise.race([this.ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
    await new Promise((r) => setTimeout(r, 400)); // dá tempo do play() ser aceito ou recusado
    return this.playing;
  }
  get playing() { return !!(this.ctx && this.ctx.state === 'running' && this.started && (this.synth || (this.track && !this.track.paused))); }

  /** Deve ser chamado dentro de um gesto do usuário (clique/toque/tecla). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC({ latencyHint: 'playback' });
      this.build();
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) { this.ctx.suspend(); this.track?.pause(); }
        else { this.ctx.resume(); if (this.started && this.track && !this.synth) this.track.play().catch(() => {}); }
      });
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.prefs.music && !this.started) this.startMusic();
  }

  build() {
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.prefs.volume;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    this.master.connect(comp).connect(c.destination);

    this.reverb = c.createConvolver(); this.reverb.buffer = this.impulse(3.2, 2.6);
    this.revGain = c.createGain(); this.revGain.gain.value = 0.55;
    this.reverb.connect(this.revGain).connect(this.master);

    this.musicBus = c.createGain(); this.musicBus.gain.value = 0;
    this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = this.mood.cutoff;
    this.musicBus.connect(this.musicFilter);
    this.musicFilter.connect(this.master);
    this.musicSend = c.createGain(); this.musicSend.gain.value = 0.5;
    this.musicFilter.connect(this.musicSend).connect(this.reverb);

    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.prefs.sfx ? 0.9 : 0;
    this.sfxBus.connect(this.master);
    this.sfxSend = c.createGain(); this.sfxSend.gain.value = 0.45;
    this.sfxBus.connect(this.sfxSend).connect(this.reverb);

    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Drone sombrio (calabouço) — sempre ligado, volume controlado pelo clima
    this.droneGain = c.createGain(); this.droneGain.gain.value = 0;
    this.droneGain.connect(this.musicBus);
    for (const [f, t] of [[midi(38), 'sawtooth'], [midi(44), 'sawtooth'], [midi(26), 'sine']]) {
      const o = c.createOscillator(); o.type = t; o.frequency.value = f; o.detune.value = Math.random() * 8 - 4;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
      const g = c.createGain(); g.gain.value = t === 'sine' ? 0.18 : 0.05;
      o.connect(lp).connect(g).connect(this.droneGain); o.start();
    }
    this.ambient();

    // Trilha gravada
    this.synth = !TRACK_URL;
    if (TRACK_URL) {
      const el = new Audio();
      el.src = TRACK_URL; el.loop = false; el.preload = 'auto';
      el.addEventListener('loadedmetadata', () => { if (el.currentTime < TRACK_START) el.currentTime = TRACK_START; });
      el.addEventListener('ended', () => { el.currentTime = TRACK_START; if (this.started) el.play().catch(() => {}); });
      el.setAttribute('playsinline', '');
      el.addEventListener('error', () => this.fallbackToSynth());
      try {
        c.createMediaElementSource(el).connect(this.musicBus);
        this.track = el;
        this.musicSend.gain.value = 0.1; // a gravação já tem a acústica da sala
      } catch { this.synth = true; }
    }
  }

  fallbackToSynth() {
    if (this.synth) return;
    this.synth = true;
    this.track = null;
    this.musicSend.gain.value = 0.5;
    if (this.started) this.startScheduler();
  }
  startScheduler() {
    clearInterval(this.timer);
    this.nextTime = this.ctx.currentTime + 0.15;
    this.timer = setInterval(() => this.schedule(), 120);
    this.schedule();
  }

  impulse(sec, decay) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  /* ---------- Trilha ---------- */
  startMusic() {
    if (!this.ctx || this.started) return;
    this.started = true;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, t);
    this.musicBus.gain.linearRampToValueAtTime(this.synth ? 0.85 : 0.75, t + 3);
    if (this.synth) this.startScheduler();
    else {
      clearTimeout(this.pauseTimer);
      if (this.track.currentTime < TRACK_START) { try { this.track.currentTime = TRACK_START; } catch { /* metadados ainda não carregados */ } }
      // play() precisa acontecer dentro do gesto do usuário (iOS/Android)
      this.track.play().catch((e) => { if (e?.name !== 'NotAllowedError') this.fallbackToSynth(); else { this.started = false; this.emit(); } });
    }
    this.emit();
  }
  stopMusic() {
    if (!this.ctx || !this.started) return;
    this.started = false;
    clearInterval(this.timer);
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, t);
    this.musicBus.gain.linearRampToValueAtTime(0, t + 0.8);
    if (this.track) { clearTimeout(this.pauseTimer); this.pauseTimer = setTimeout(() => { if (!this.started) this.track.pause(); }, 900); }
    this.emit();
  }
  schedule() {
    const c = this.ctx;
    while (this.nextTime < c.currentTime + 0.6) {
      this.playBar(this.bar, this.nextTime);
      this.nextTime += BEAT * 3;
      this.bar = (this.bar + 1) % 16;
      if (this.bar === 0) this.loop++;
    }
  }
  playBar(i, t) {
    const m = this.mood, [bass, chord] = CHORDS[i];
    const variation = this.loop % 2 === 1;
    // baixo pizzicato no 1º tempo, quinta no 3º
    this.pluck(midi(note(bass)), t, 0.32, 1.2);
    if (i % 2 === 1) this.pluck(midi(note(bass) + 7), t + BEAT * 2, 0.16, 0.8);
    // cordas sustentadas
    if (i % 2 === 0) chord.forEach((n) => this.pad(midi(note(n) + 12), t, BEAT * 6, 0.05 * m.pad));
    // harpa em colcheias
    const arp = [...chord, chord[1]].map((n) => note(n) + 12);
    for (let k = 0; k < 6; k++) {
      const n = arp[k % 4] + (k >= 4 ? 12 : 0);
      this.harp(midi(n), t + k * BEAT * 0.5, 0.06 * m.harp);
    }
    // melodia: celesta; na variação, flauta + celesta em terça
    let beat = 0;
    for (const [n, d] of MELODY[i]) {
      const f = midi(note(n));
      const at = t + beat * BEAT;
      if (variation) {
        this.flute(f, at, d * BEAT * 0.95, 0.07 * m.mel);
        if (d >= 1) this.celesta(f * 2, at, 0.04 * m.mel);
      } else {
        this.celesta(f, at, 0.11 * m.mel);
      }
      beat += d;
    }
  }

  env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  celesta(f, t, v) {
    const c = this.ctx;
    for (const [mult, amp, dec] of [[1, 1, 1.6], [4, 0.28, 0.4], [2, 0.12, 0.9]]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * mult;
      const g = c.createGain(); this.env(g, t, 0.004, v * amp, dec);
      o.connect(g).connect(this.musicBus); o.start(t); o.stop(t + dec + 0.1);
    }
  }
  harp(f, t, v) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.6);
    const g = c.createGain(); this.env(g, t, 0.005, v, 1.4);
    o.connect(lp).connect(g).connect(this.musicBus); o.start(t); o.stop(t + 1.5);
  }
  pluck(f, t, v, dec) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2;
    const g = c.createGain(); this.env(g, t, 0.008, v, dec);
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2).connect(g); g.connect(this.musicBus);
    o.start(t); o2.start(t); o.stop(t + dec + 0.1); o2.stop(t + dec + 0.1);
  }
  pad(f, t, dur, v) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + dur * 0.35);
    g.gain.linearRampToValueAtTime(v * 0.8, t + dur * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.5;
    lp.connect(g).connect(this.musicBus);
    for (const det of [-7, 6]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.8);
    }
  }
  flute(f, t, dur, v) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const vib = c.createOscillator(); vib.frequency.value = 5.2;
    const vg = c.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + 0.3);
    vib.connect(vg).connect(o.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.08);
    g.gain.setValueAtTime(v * 0.85, t + Math.max(0.1, dur - 0.1)); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.15);
    o.connect(g).connect(this.musicBus);
    o.start(t); vib.start(t); o.stop(t + dur + 0.2); vib.stop(t + dur + 0.2);
  }

  setMood(name) {
    this.mood = MOODS[name] || MOODS.hall;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicFilter.frequency.cancelScheduledValues(t);
    this.musicFilter.frequency.setValueAtTime(this.musicFilter.frequency.value, t);
    this.musicFilter.frequency.exponentialRampToValueAtTime(this.mood.cutoff, t + 2.5);
    this.droneGain.gain.cancelScheduledValues(t);
    this.droneGain.gain.setValueAtTime(this.droneGain.gain.value, t);
    this.droneGain.gain.linearRampToValueAtTime(this.mood.drone, t + 3);
    this.windTo(name === 'dungeon' ? 0.05 : name === 'facade' ? 0.035 : 0.018);
  }

  /* ---------- Preferências ---------- */
  setMusic(on) { this.prefs.music = on; this.save(); if (on) { this.unlock(); this.startMusic(); } else this.stopMusic(); }
  setSfx(on) {
    this.prefs.sfx = on; this.save();
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.1);
  }
  setVolume(v) {
    this.prefs.volume = v; this.save();
    if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /* ---------- Efeitos ---------- */
  get ok() { return this.ctx && this.prefs.sfx; }
  src(dur, t) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    s.start(t, Math.random()); s.stop(t + dur); return s;
  }
  ambient() {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.8;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
    const lg = c.createGain(); lg.gain.value = 220; lfo.connect(lg).connect(bp.frequency);
    this.wind = c.createGain(); this.wind.gain.value = 0;
    s.connect(bp).connect(this.wind).connect(this.sfxBus);
    s.start(t); lfo.start(t);
    this.windTo(0.035);
  }
  windTo(v) { if (this.wind) this.wind.gain.setTargetAtTime(v, this.ctx.currentTime, 1.2); }

  door(dur = 2.6) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + 0.02;
    // rangido: dente-de-serra com frequência irregular (atrito) em filtros ressonantes
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(22, t);
    let x = t;
    while (x < t + dur) { x += 0.08 + Math.random() * 0.18; o.frequency.linearRampToValueAtTime(18 + Math.random() * 55, x); }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.25);
    g.gain.setValueAtTime(0.5, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const [fq, q, v] of [[620, 9, 0.9], [1350, 7, 0.6], [2600, 5, 0.25]]) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
      const gg = c.createGain(); gg.gain.value = v;
      o.connect(bp).connect(gg).connect(g);
    }
    g.connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.1);
    this.boom(t + dur - 0.15, 0.6);
  }
  boom(t = this.ctx.currentTime, v = 0.8) {
    if (!this.ok) return;
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.8);
    const g = c.createGain(); this.env(g, t, 0.01, v, 1.2);
    o.connect(g).connect(this.sfxBus); o.start(t); o.stop(t + 1.4);
    const n = this.src(0.8, t), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const ng = c.createGain(); this.env(ng, t, 0.005, v * 0.6, 0.6);
    n.connect(lp).connect(ng).connect(this.sfxBus);
  }
  steps(count = 5, gap = 0.48) {
    if (!this.ok) return;
    const c = this.ctx;
    for (let i = 0; i < count; i++) {
      const t = c.currentTime + 0.05 + i * gap + Math.random() * 0.04;
      const n = this.src(0.2, t), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700 + Math.random() * 300;
      const g = c.createGain(); this.env(g, t, 0.004, 0.5, 0.12);
      n.connect(lp).connect(g).connect(this.sfxBus);
      const o = c.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.1);
      const og = c.createGain(); this.env(og, t, 0.004, 0.35, 0.12);
      o.connect(og).connect(this.sfxBus); o.start(t); o.stop(t + 0.2);
    }
  }
  magic(v = 0.12) {
    if (!this.ok) return;
    const c = this.ctx, scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    for (let i = 0; i < 14; i++) {
      const t = c.currentTime + i * 0.045 + Math.random() * 0.02;
      const f = midi(86 + scale[Math.floor(Math.random() * scale.length)]);
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.02, t + 0.5);
      const g = c.createGain(); this.env(g, t, 0.003, v * (1 - i / 18), 0.6);
      o.connect(g).connect(this.sfxBus); o.start(t); o.stop(t + 0.7);
    }
    const t = c.currentTime;
    const n = this.src(1.2, t), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4;
    bp.frequency.setValueAtTime(2500, t); bp.frequency.exponentialRampToValueAtTime(9000, t + 1);
    const g = c.createGain(); this.env(g, t, 0.15, 0.08, 0.9);
    n.connect(bp).connect(g).connect(this.sfxBus);
  }
  hover() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.frequency.value = midi(93 + Math.floor(Math.random() * 3) * 2);
    const g = c.createGain(); this.env(g, t, 0.003, 0.035, 0.5);
    o.connect(g).connect(this.sfxBus); o.start(t); o.stop(t + 0.6);
  }
  rumble(dur = 2) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const n = this.src(dur + 0.5, t), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.4, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);
    n.connect(lp).connect(g).connect(this.sfxBus);
  }
  crack() {
    if (!this.ok) return;
    const c = this.ctx;
    for (let i = 0; i < 9; i++) {
      const t = c.currentTime + i * 0.05 + Math.random() * 0.06;
      const n = this.src(0.12, t), hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 900 + Math.random() * 2500; hp.Q.value = 1.5;
      const g = c.createGain(); this.env(g, t, 0.002, 0.6, 0.08 + Math.random() * 0.1);
      n.connect(hp).connect(g).connect(this.sfxBus);
    }
    this.boom(c.currentTime + 0.1, 0.5);
  }
  whoosh(dur = 2.4) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const n = this.src(dur + 0.3, t), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(1800, t); bp.frequency.exponentialRampToValueAtTime(260, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
    n.connect(bp).connect(g).connect(this.sfxBus);
    // grito descendente "fantasmagórico" bem sutil
    const o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(180, t + dur);
    const og = c.createGain(); this.env(og, t, 0.3, 0.05, dur);
    o.connect(og).connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.4);
  }
  thud() { if (this.ok) { this.boom(this.ctx.currentTime, 1); this.crack(); } }
  drip() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.frequency.setValueAtTime(1400 + Math.random() * 600, t); o.frequency.exponentialRampToValueAtTime(500, t + 0.08);
    const g = c.createGain(); this.env(g, t, 0.002, 0.08, 0.12);
    o.connect(g).connect(this.sfxBus); o.start(t); o.stop(t + 0.2);
  }
  rise() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    [62, 66, 69, 74, 78, 81].forEach((m, i) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = midi(m + 12);
      const g = c.createGain(); this.env(g, t + i * 0.09, 0.01, 0.06, 1.2);
      o.connect(g).connect(this.sfxBus); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 1.3);
    });
    const n = this.src(1.6, t), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(4000, t + 1.4);
    const g = c.createGain(); this.env(g, t, 0.5, 0.3, 1);
    n.connect(bp).connect(g).connect(this.sfxBus);
  }
  paper() {
    if (!this.ok) return;
    const c = this.ctx;
    for (let i = 0; i < 16; i++) {
      const t = c.currentTime + i * 0.05 + Math.random() * 0.04;
      const n = this.src(0.08, t), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500 + Math.random() * 3000;
      const g = c.createGain(); this.env(g, t, 0.003, 0.12, 0.05);
      n.connect(hp).connect(g).connect(this.sfxBus);
    }
  }
  confirm() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    this.boom(t, 0.5);
    [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => {
      const at = t + 0.25 + i * 0.11;
      for (const [mult, amp] of [[1, 1], [4, 0.2]]) {
        const o = c.createOscillator(); o.frequency.value = midi(m + 12) * mult;
        const g = c.createGain(); this.env(g, at, 0.004, 0.09 * amp, 1.8);
        o.connect(g).connect(this.sfxBus); o.start(at); o.stop(at + 2);
      }
    });
    setTimeout(() => this.magic(0.1), 900);
  }
  error() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    [58, 53].forEach((m, i) => {
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(m);
      const g = c.createGain(); this.env(g, t + i * 0.14, 0.01, 0.08, 0.4);
      o.connect(g).connect(this.sfxBus); o.start(t + i * 0.14); o.stop(t + i * 0.14 + 0.5);
    });
  }
}

export const audio = new AudioEngine();
