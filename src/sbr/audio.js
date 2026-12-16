// Race sound, all synthesized: effects with pitch variation, hooves that follow speed and ground, wind, a crowd bed that swells near the stands,
// and a small sequencer that plays each stage's tune (tempo + key from stages.js; the last lap runs faster and a tone higher).
// Three volumes (Settings → Racing): effects, music, crowd.
import { SURF } from "./track.js";

const N = (m) => 440 * 2 ** ((m - 69) / 12), rnd = (a) => 1 + (Math.random() - 0.5) * a;
export class RaceAudio {
  constructor(S, vol = {}) {
    this.S = S; this.vol = { sfx: 0.8, music: 0.6, crowd: 0.6, ...vol }; this.t = 0; this.hoof = 0; this.beat = 0; this.step = 0; this.next = 0; this.fast = 0; this.on = false;
    try { const c = this.c = new AudioContext(); const comp = this.out = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; const m = c.createGain(); m.gain.value = 0.55; comp.connect(m); m.connect(c.destination); for (const k of ["sfx", "music", "crowd"]) { const g = this[k] = c.createGain(); g.gain.value = this.vol[k]; g.connect(comp); }
      const b = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (f, q, type, to) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const F = c.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(F); F.connect(g); g.connect(to); s.start(); return { g: g.gain, f: F.frequency }; };
      this.wind = loop(500, 0.6, "bandpass", this.sfx); this.draftL = loop(1700, 3, "bandpass", this.sfx); this.murmur = loop(620, 0.8, "bandpass", this.crowd); this.roarL = loop(1150, 0.6, "bandpass", this.crowd); this.storm = loop(340, 0.5, "lowpass", this.sfx);
    } catch (e) { this.c = null; }
  }
  unlock() { if (this.c?.state === "suspended") this.c.resume().catch(() => {}); }
  setVol(k, v) { this.vol[k] = v; if (this.c) this[k].gain.value = v; }
  noise(dur, f, q, g, type = "bandpass", at = 0, f1 = 0, bus = this.sfx) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.nb; s.loop = true; const F = c.createBiquadFilter(); F.type = type; F.frequency.setValueAtTime(f, t); if (f1) F.frequency.exponentialRampToValueAtTime(f1, t + dur); F.Q.value = q; const G = c.createGain(); G.gain.setValueAtTime(0.0001, t); G.gain.linearRampToValueAtTime(g, t + 0.006); G.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(F); F.connect(G); G.connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  tone(f0, f1, dur, g, type = "sine", at = 0, bus = this.sfx, vib = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), G = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.6; lg.gain.value = f0 * vib; l.connect(lg); lg.connect(o.frequency); l.start(t + 0.12); l.stop(t + dur); } G.gain.setValueAtTime(0.0001, t); G.gain.linearRampToValueAtTime(g, t + 0.008); G.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(G); G.connect(bus); o.start(t); o.stop(t + dur + 0.02); }
  duck(k = 0.35, s = 0.5) { if (!this.c) return; const g = this.music.gain, t = this.c.currentTime, v = this.vol.music; g.cancelScheduledValues(t); g.setValueAtTime(v * k, t); g.linearRampToValueAtTime(v, t + s); }
  key(semi) { return N(this.S.key + 60 + semi + (this.fast ? 2 : 0)); }
  // ---- one sound per action (d = distance fade for other riders)
  play(n, o = {}) {
    if (!this.c) return; const v = o.v ?? 1, T = (...a) => { a[3] *= v; this.tone(...a); }, Z = (...a) => { a[3] *= v; this.noise(...a); }, K = (s) => this.key(s);
    switch (n) {
      case "count": T(K(0), K(0), 0.22, 0.3, "square"); T(K(-12), K(-12), 0.3, 0.3, "triangle"); Z(0.08, 900, 1, 0.5); break;
      case "go": [0, 4, 7, 12].forEach((s) => T(K(s), K(s), 0.7, 0.16, "square")); Z(0.5, 2500, 0.7, 0.5, "highpass"); T(90, 40, 0.5, 0.6); this.roar(1); break;
      case "rocket": Z(0.9, 300, 0.8, 1.1, "bandpass", 0, 3800); T(110, 520, 0.6, 0.4, "sawtooth"); [0, 4, 7, 12, 16].forEach((s, i) => T(K(s + 12), K(s + 12), 0.2, 0.14, "triangle", i * 0.05)); this.whinny(0.5); break;
      case "rear": this.whinny(1); T(300, 90, 0.5, 0.2, "sawtooth", 0.1); break;
      case "tier": { const s = [7, 12, 16][o.tier - 1]; T(K(s), K(s), 0.16, 0.24, "square"); T(K(s + 12), K(s + 12), 0.3, 0.14, "triangle", 0.03); Z(0.14, 4200 + o.tier * 900, 2, 0.4); break; }
      case "drift": Z(0.22, 700, 1.2, 0.45 * rnd(0.3)); break;
      case "boost": { const t = o.tier || 1; T(140 * rnd(0.08), 420 + t * 130, 0.28, 0.3, "sawtooth"); Z(0.35 + t * 0.14, 500, 0.8, 0.75 + t * 0.15, "bandpass", 0, 3000 + t * 900); T(80, 45, 0.25, 0.6); [0, 7, 12].slice(0, t).forEach((s, i) => T(K(s + 12), K(s + 12), 0.16, 0.12, "square", 0.04 + i * 0.05)); break; }
      case "sling": Z(0.5, 900, 1.4, 0.8, "bandpass", 0, 5200); T(260, 980, 0.3, 0.16, "triangle"); break;
      case "draftReady": T(K(7), K(12), 0.14, 0.18, "triangle"); T(K(12), K(19), 0.16, 0.14, "triangle", 0.08); break;
      case "pad": T(220, 880, 0.2, 0.22, "square"); T(330, 1320, 0.22, 0.14, "square", 0.05); Z(0.3, 1600, 1, 0.6, "bandpass", 0, 4200); break;
      case "hop": T(210, 330, 0.09, 0.16, "triangle"); break;
      case "jump": Z(0.4, 400, 0.7, 0.5, "bandpass", 0, 1800); T(200, 520, 0.3, 0.12, "triangle"); break;
      case "trick": [0, 4, 7].forEach((s, i) => T(K(s + 12), K(s + 12) * 1.01, 0.2, 0.2, "triangle", i * 0.045)); Z(0.12, 6500, 2, 0.35, "highpass"); break;
      case "land": T(120 * rnd(0.1), 40, 0.2, 0.75 * (0.4 + (o.h || 0.4))); Z(0.2, 380, 0.8, 0.8 * (0.4 + (o.h || 0.4))); break;
      case "coin": { const s = [12, 14, 16, 19, 21, 24, 26, 28, 31, 33][Math.min(9, o.n || 0)]; T(K(s), K(s), 0.07, 0.17, "square"); T(K(s + 5), K(s + 5), 0.24, 0.14, "square", 0.06); break; }
      case "coinMax": [12, 16, 19, 24].forEach((s, i) => T(K(s), K(s), 0.3, 0.14, "square", i * 0.06)); break;
      case "box": Z(0.2, 2600, 1, 0.85); Z(0.1, 700, 1.5, 0.8); T(500, 150, 0.1, 0.3, "square"); break;
      case "tick": T(K([0, 4, 7, 12, 7, 4][Math.abs(o.i || 0) % 6] + 12), K(12), 0.05, 0.1, "square"); break;
      case "got": T(K(12), K(12), 0.1, 0.22, "square"); T(K(19), K(19), 0.34, 0.22, "square", 0.09); break;
      case "throw": Z(0.22, 900, 1, 0.8, "bandpass", 0, 3600); T(300, 1100, 0.16, 0.2, "triangle"); break;
      case "steel": T(1250 * rnd(0.1), 1180, 0.4, 0.15); T(1890 * rnd(0.1), 1800, 0.25, 0.1); break;
      case "drop": T(420, 160, 0.14, 0.24, "triangle"); Z(0.1, 3000, 2, 0.3); break;
      case "carrot": Z(0.07, 2200, 2, 0.7); Z(0.07, 1700, 2, 0.7, "bandpass", 0.09); break;
      case "star": [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => T(K(s), K(s), 0.24, 0.17, "square", i * 0.05)); this.whinny(0.7); break;
      case "storm": Z(1.8, 260, 0.6, 1.3, "bandpass", 0, 900); T(70, 34, 1.2, 0.7); T(64, 30, 1, 0.5, "sawtooth", 0.15); break;
      case "hunter": [0, 1, 0, 1, 0, 1].forEach((s, i) => T(K(12 + s * 3), K(12 + s * 3), 0.12, 0.16, "sawtooth", i * 0.13)); break;
      case "warn": T(K(19), K(19), 0.07, 0.15, "square"); break;
      case "hit": T(190, 45, 0.3, 0.9); Z(0.26, 900, 0.7, 1.2); T(700, 120, 0.35, 0.2, "sawtooth", 0.02); this.duck(0.2, 0.7); this.whinny(0.6); break;
      case "hitGood": T(160, 60, 0.2, 0.5); Z(0.14, 1800, 1, 0.7); T(K(12), K(19), 0.16, 0.22, "square", 0.06); break;
      case "block": T(900, 1500, 0.12, 0.2, "triangle"); Z(0.08, 5200, 2, 0.4); break;
      case "bonk": T(150, 70, 0.16, 0.7, "triangle"); Z(0.12, 500, 1, 0.8); break;
      case "bump": T(170 * rnd(0.2), 90, 0.11, 0.4, "triangle"); Z(0.08, 620 * rnd(0.2), 1, 0.4); break;
      case "up": T(K(7), K(7), 0.09, 0.2, "square"); T(K(12), K(12), 0.18, 0.2, "square", 0.07); break;
      case "down": T(K(3), K(3), 0.1, 0.15, "triangle"); T(K(-2), K(-2), 0.22, 0.15, "triangle", 0.08); break;
      case "near": Z(0.35, 1400, 2.4, 0.9, "bandpass", 0, 420); break;
      case "fall": T(720, 110, 0.9, 0.22, "triangle"); break;
      case "splash": Z(0.6, 900, 0.6, 1.1, "bandpass", 0, 300); Z(0.3, 3800, 0.8, 0.5, "highpass", 0.05); break;
      case "drop2": T(90, 40, 0.24, 0.8); Z(0.25, 420, 0.8, 0.8); T(K(7), K(12), 0.14, 0.14, "square", 0.05); break;
      case "bad": T(K(1), K(-3), 0.35, 0.2, "sawtooth"); break;
      case "sector": T(K(o.good ? 19 : 12), K(o.good ? 24 : 11), 0.14, 0.14, "triangle"); break;
      case "lap": [0, 7, 12].forEach((s, i) => T(K(s + 12), K(s + 12), 0.22, 0.18, "square", i * 0.08)); this.roar(0.5); break;
      case "final": this.duck(0.1, 1.6); [0, 0, 0, 5, 5, 7, 12].forEach((s, i) => { T(K(s), K(s), i === 6 ? 0.8 : 0.13, 0.2, "square", i * 0.12); T(K(s + 7), K(s + 7), i === 6 ? 0.8 : 0.13, 0.12, "square", i * 0.12); }); this.roar(0.8); break;
      case "finish": this.duck(0.05, 3); [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => { const at = [0, 0.14, 0.28, 0.42, 0.7, 0.84, 0.98][i]; T(K(s), K(s), i === 6 ? 1.4 : 0.2, 0.22, "square", at); T(K(s - 12), K(s - 12), i === 6 ? 1.4 : 0.24, 0.22, "triangle", at); }); this.roar(1.4); break;
      case "firework": T(300, 1300, 0.5, 0.06, "sine"); Z(0.5, 1500, 0.5, 0.7, "lowpass", 0.5); Z(0.6, 5200, 1, 0.2, "highpass", 0.6); break;
      case "stamp": T(130, 50, 0.22, 0.9); Z(0.14, 1300, 0.8, 1); break;
      case "ui": T(K(12), K(14), 0.06, 0.12, "square"); break; case "num": T(K(12 + (o.n || 0) % 12), K(12 + (o.n || 0) % 12), 0.04, 0.08, "square"); break;
      case "whinny": this.whinny(v); break;
    }
  }
  whinny(v = 1) { const c = this.c; if (!c) return; const t = c.currentTime, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter(), g = c.createGain(), p = rnd(0.2); o.type = "sawtooth"; o.frequency.setValueAtTime(560 * p, t); o.frequency.linearRampToValueAtTime(1050 * p, t + 0.16); o.frequency.exponentialRampToValueAtTime(330 * p, t + 0.95); l.frequency.setValueAtTime(11, t); l.frequency.linearRampToValueAtTime(17, t + 0.9); lg.gain.value = 120; l.connect(lg); lg.connect(o.frequency); f.type = "bandpass"; f.frequency.value = 1500; f.Q.value = 1.4; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * v, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0008, t + 1); o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); l.start(t); o.stop(t + 1.05); l.stop(t + 1.05); }
  roar(v = 1) { this.cheer = Math.max(this.cheer || 0, v); }
  clop(surf, v, front) { const k = SURF[surf]?.snd || surf; const p = rnd(0.16); if (k === "wood") { this.tone(190 * p, 110, 0.07, 0.5 * v, "triangle"); this.noise(0.05, 900 * p, 1.5, 0.5 * v); } else if (k === "cobble") { this.tone(1150 * p * (front ? 1.1 : 1), 700, 0.035, 0.12 * v, "square"); this.noise(0.04, 2400 * p, 2, 0.5 * v); } else if (k === "ice") { this.tone(1500 * p, 1200, 0.05, 0.07 * v, "triangle"); this.noise(0.05, 3400 * p, 2, 0.35 * v); } else if (k === "snow" || k === "sand") this.noise(0.09, (k === "snow" ? 1500 : 800) * p, 0.8, 0.42 * v); else { this.tone(118 * p, 55, 0.07, 0.55 * v); this.noise(0.06, (k === "grass" ? 480 : 640) * p, 0.9, 0.5 * v); } }
  // me = followed rider, phase = its gait clock (0..1 per stride, 4 beats bunched together at a gallop), near = 0..1 closeness of the crowd
  update(dt, me, gait, near, playing) {
    if (!this.c || this.c.state !== "running") return; const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.12), k = me ? Math.max(0, me.sp / 34) : 0;
    set(this.wind.g, k ** 2 * 0.2 + (me?.boost ? 0.16 : 0) + (me?.air ? 0.08 : 0)); set(this.wind.f, 340 + k * 900 + (me?.boost ? 600 : 0)); set(this.draftL.g, me ? me.draft * 0.14 : 0); set(this.storm.g, me?.slow > 0 ? 0.5 : 0);
    this.cheer = Math.max(0, (this.cheer || 0) - dt * 0.45); set(this.murmur.g, near * 0.3 + this.cheer * 0.2); set(this.roarL.g, near * 0.14 * (0.7 + 0.3 * Math.sin(this.t * 2.1)) + this.cheer * 0.4); this.t += dt;
    if (me && gait != null && !me.air && me.sp > 0.6) { const b = me.sp > me.race.top * 0.4 ? [0.02, 0.17, 0.34, 0.5] : me.sp > 7 ? [0, 0.5] : [0, 0.25, 0.5, 0.75], p = this.hoof; this.hoof = gait % 1; for (const [i, q] of b.entries()) if (p <= this.hoof ? q > p && q <= this.hoof : q > p || q <= this.hoof) this.clop(me.surf.name, 0.3 + Math.min(0.35, k * 0.3), i > 1); }
    if (playing && this.vol.music > 0) this.music_(t);
  }
  // ---- the band: gallop drums, walking bass, strummed chords, a whistle that carries the tune and a brass answer
  music_(now) {
    if (!this.on) { this.on = true; this.next = now + 0.06; this.step = 0; } if (this.next < now - 0.5) this.next = now + 0.05;
    while (this.next < now + 0.16) { this.sixteenth(this.step, this.next - now); this.step++; this.next += 60 / (this.S.bpm * (this.fast ? 1.14 : 1)) / 4; }
  }
  sixteenth(i, at) {
    const M = this.music, tr = this.S.key + (this.fast ? 2 : 0), bar = Math.floor(i / 16), s = i % 16, sec = Math.floor(bar / 8) % 4, pr = PROG[(this.S.song || 0) % PROG.length], ch = pr[bar % pr.length], minor = ch[1], root = 36 + tr + ch[0], n = (m, d, g, ty, v) => this.tone(N(m), N(m), d, g, ty, at, M, v);
    if (s % 4 === 0 || s % 4 === 2 && s % 8 !== 2) this.tone(s % 8 === 0 ? 120 : 84, 42, 0.13, s % 8 === 0 ? 0.5 : 0.22, "sine", at, M); if (s % 4 !== 1) this.noise(0.045, s % 8 === 4 ? 1700 : 5200, 0.9, s % 8 === 4 ? 0.34 : s % 4 === 0 ? 0.07 : 0.13, "bandpass", at, 0, M);
    if (s % 2 === 0) n([root, root + 12, root + 7, root + 12][(s / 2) % 4] + (s === 14 ? -2 : 0), 0.16, 0.26, "triangle");
    if (s % 8 === 4 || (s % 8 === 6 && sec)) for (const q of [0, minor ? 3 : 4, 7]) n(root + 24 + q, 0.09, 0.055, "square");
    const mel = TUNES[((this.S.song || 0) * 2 + (sec > 1 ? 1 : 0)) % TUNES.length], m = mel[(bar % 4) * 8 + (s >> 1)]; if (s % 2 === 0 && m != null && sec !== 3) { const d = mel.slice((bar % 4) * 8 + (s >> 1) + 1).findIndex((x) => x != null), len = Math.min(8, (d < 0 ? 4 : d + 1)) * 60 / this.S.bpm / 2; n(72 + tr + m, len * 0.95, 0.13, "sine", 0.012); n(72 + tr + m, len * 0.6, 0.035, "square"); if (sec === 2) n(60 + tr + m, len * 0.7, 0.07, "sawtooth"); }
    if (sec === 3 && (s === 0 || s === 3 || s === 6 || s === 12)) for (const q of [12, 19, minor ? 27 : 28]) n(root + q + 12, s === 12 ? 0.3 : 0.14, 0.07, "sawtooth"); if (this.fast && s % 4 === 2) this.noise(0.03, 8000, 1, 0.12, "highpass", at, 0, M);
  }
  dispose() { this.c?.close?.().catch(() => {}); this.c = null; }
}
// chords as [semitones above the key, minor?]; tunes = 4 bars of eighth notes (semitones, null = hold)
const _ = null, PROG = [[[0, 1], [0, 1], [-4, 0], [-2, 0]], [[0, 1], [-2, 0], [-4, 0], [-5, 0]], [[0, 0], [5, 0], [-3, 1], [-5, 0]], [[0, 1], [3, 0], [-2, 0], [5, 0]]];
const TUNES = [
  [7, _, 7, 10, 12, _, _, 10, 7, _, 5, 3, 5, _, _, _, 3, _, 3, 5, 7, _, 8, 7, 5, _, 2, _, -2, _, _, _], [12, _, 15, 14, 12, _, 10, _, 7, 8, 10, _, 7, _, _, _, 8, _, 12, 10, 8, _, 7, _, 5, 7, 10, _, 14, _, _, _],
  [0, 3, 7, _, 12, _, 10, 7, 10, _, 5, _, 2, _, _, _, 0, 3, 8, _, 12, _, 10, 8, 7, _, 11, _, 14, _, _, _], [15, _, 14, 12, 14, _, 10, _, 8, _, 7, 5, 7, _, _, _, 12, _, 10, 8, 10, _, 7, _, 7, _, 11, _, 7, _, _, _],
  [4, _, 7, _, 12, _, 11, 9, 9, _, 5, _, 9, _, _, _, 4, _, 9, 7, 4, _, 0, _, 2, _, 7, _, 11, _, _, _], [12, 11, 12, 14, 16, _, 12, _, 17, _, 16, 14, 12, _, _, _, 16, _, 12, 9, 12, _, 9, _, 14, _, 11, _, 7, _, _, _],
  [7, 7, 7, _, 3, _, 7, _, 10, _, 7, _, 3, _, _, _, 5, 5, 5, _, 2, _, 5, _, 9, _, 12, _, 9, _, _, _], [12, _, 10, 7, 12, _, 15, _, 14, _, 10, _, 7, _, _, _, 14, _, 12, 10, 14, _, 17, _, 17, _, 16, 14, 12, _, _, _],
];
