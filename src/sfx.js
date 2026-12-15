// Tiny synthesized sound effects (no audio files).
let ctx = null, master = null;
export function audioUnlock() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  try { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination); } catch (e) {}
}
function noise(dur, freq, q, gain, type = "bandpass", delay = 0) {
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const s = ctx.createBufferSource(); s.buffer = b;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(f); f.connect(g); g.connect(master); s.start(ctx.currentTime + delay);
}
function tone(f0, f1, dur, gain, type = "sine", delay = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur);
}
// major pentatonic, semitones above C5: rally dings climb this ladder one rung per hit (like a coin streak)
const PENTA = [0, 2, 4, 7, 9];
const note = (i) => 523.25 * Math.pow(2, (PENTA[i % 5] + 12 * Math.floor(i / 5)) / 12);
export const sfx = {
  // tier 0..3 = charge tier at release: higher tiers add a bright "spark" layer on top of the thwack
  hit(power = 0, tier = 0) {
    noise(0.08, 2400 - power * 900, 1.2, 0.9 + power); tone(900 - power * 300, 300, 0.09, 0.25, "triangle");
    if (tier) { tone(1100 + tier * 260, 2200 + tier * 300, 0.12 + tier * 0.03, 0.06 + tier * 0.03, "triangle"); noise(0.05, 6000, 2, 0.25 * tier, "highpass"); }
  },
  rally(n) { tone(note(Math.min(n, 14)), note(Math.min(n, 14)) * 1.01, 0.14, 0.07, "sine"); },
  milestone() { [0, 2, 3, 5].forEach((k, i) => tone(note(k + 5), note(k + 5), 0.22, 0.13, "triangle", i * 0.075)); },
  perfect() { tone(1568, 1568, 0.18, 0.09, "sine"); tone(2093, 2093, 0.28, 0.08, "sine", 0.05); noise(0.04, 7000, 3, 0.3, "highpass"); },
  matchPoint() { tone(150, 60, 0.4, 0.4, "sine"); tone(392, 392, 0.12, 0.12, "square", 0.12); tone(523, 523, 0.3, 0.12, "square", 0.26); },
  scoreTick(good) { tone(good ? 1046 : 330, good ? 1568 : 300, 0.12, 0.08, "triangle", 0.35); },
  // Event Horizon convene (convene.js): rising whoosh, orrery chimes, the hole opening, the infall drone, heartbeats, the flash and
  // the name card's thump
  hzRise(d = 1.6) { tone(90, 420, d, 0.12, "sine"); noise(d, 2400, 0.6, 0.12, "highpass"); },
  hzChime(i = 0) { const b = [784, 988, 1175][i % 3]; tone(b, b, 1.4, 0.07, "sine"); tone(b * 1.5, b * 1.5, 1.1, 0.04, "sine", 0.04); tone(b * 2.01, b * 2, 0.9, 0.025, "triangle", 0.08); },
  hzOpen() { tone(240, 40, 1.2, 0.45, "sine"); noise(1.2, 220, 0.7, 0.6, "lowpass"); tone(60, 30, 1.6, 0.35, "sawtooth"); },
  hzDrone(d = 2) { tone(55, 38, d, 0.3, "sawtooth"); tone(82, 60, d, 0.2, "square"); noise(d, 140, 0.5, 0.7, "lowpass"); tone(180, 2400, d, 0.05, "sine"); },
  hzBeat(i = 0) { tone(70, 34, 0.35, 0.6 + i * 0.12, "sine"); noise(0.14, 120, 1, 0.5 + i * 0.1, "lowpass"); },
  hzFlash() { noise(1.4, 5000, 0.4, 0.4, "highpass"); tone(1568, 3136, 0.5, 0.12, "sine"); [0, 4, 7, 12].forEach((k, i) => tone(523.25 * Math.pow(2, k / 12), 523.25 * Math.pow(2, k / 12), 1.6, 0.07, "triangle", 0.1 + i * 0.06)); },
  // the newer Event Horizon convenes (horizoncine.js, horizonmosaic.js)
  hzWind(d = 3) { noise(d, 520, 0.7, 0.35); noise(d * 0.9, 1700, 0.5, 0.1, "bandpass", d * 0.08); tone(48, 62, d, 0.16, "sine"); },
  hzPass(i = 0) { noise(0.5, 900 + i * 120, 0.8, 0.55); tone(210 + i * 18, 120, 0.4, 0.08, "sine"); },
  hzTouch() { tone(1318, 1318, 1.8, 0.09, "sine"); tone(1976, 1974, 1.5, 0.05, "sine", 0.03); tone(120, 60, 0.3, 0.4, "sine"); },
  hzCrack(k = 1) { for (let i = 0; i < 7; i++) { noise(0.12, 500 + i * 330, 1.2, 0.9 * k, "bandpass", i * 0.05 + (i % 3) * 0.03); tone(150 - i * 12, 40, 0.2, 0.3 * k, "triangle", i * 0.06); } noise(1.6, 170, 0.6, 1 * k, "lowpass", 0.1); },
  hzRoar(d = 4) { noise(d, 190, 0.5, 0.9, "lowpass"); noise(d, 700, 0.4, 0.22); tone(44, 29, d, 0.38, "sawtooth"); tone(66, 110, d, 0.14, "sawtooth"); tone(400, 1900, d, 0.025, "sine"); },
  hzSuck() { noise(0.9, 3200, 0.5, 0.35, "highpass"); tone(1600, 30, 0.9, 0.3, "sine"); tone(90, 24, 1.1, 0.7, "sine"); },
  hzTile(i = 0) { const f = 880 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][i % 8] / 12); tone(f, f, 0.16, 0.045, "triangle"); tone(f * 2.76, f * 2.7, 0.07, 0.02, "sine"); noise(0.03, 3600, 2, 0.35, "highpass"); },
  hzBrush(i = 0) { noise(0.9, 1300 + i * 260, 0.9, 0.3); noise(0.7, 4200, 0.6, 0.08, "highpass", 0.08); const f = 392 * 2 ** ([0, 5, 9, 12][i % 4] / 12); tone(f, f * 1.002, 1.4, 0.045, "sine", 0.1); },
  hzLine() { tone(196, 784, 1.1, 0.07, "sine"); tone(1568, 3136, 1.0, 0.03, "sine", 0.1); noise(1.0, 5200, 0.6, 0.12, "highpass"); },
  hzMoon(i = 0) { const f = 523.25 * 2 ** ([0, 4, 7, 11, 14, 16][i % 6] / 12); tone(f, f, 1.2, 0.045, "sine"); tone(f * 2, f * 2, 0.8, 0.02, "sine", 0.02); },
  hzThump() { tone(110, 30, 0.5, 0.9, "sine"); noise(0.3, 180, 0.8, 1.1, "lowpass"); tone(1975, 1975, 0.6, 0.05, "sine", 0.03); },
  // One in a Cupidium convene (cupidconvene.js): soft heartbeat, shimmer up, string lighting, arrow lifting out, string creak, twang, arrow
  // flight, heart burst, whip pan, the arrow clicking home, falling letters, the M's thump
  cupBeat(i = 0) { tone(62, 36, 0.16, 0.5 + i * 0.08, "sine"); noise(0.09, 110, 1, 0.3, "lowpass"); tone(54, 32, 0.2, 0.36 + i * 0.06, "sine", 0.12); },
  cupRise() { [0, 4, 7, 11].forEach((k, i) => tone(261.6 * 2 ** (k / 12), 262.6 * 2 ** (k / 12), 2, 0.035, "sine", i * 0.28)); noise(1.8, 900, 0.5, 0.06, "bandpass"); },
  cupString() { [1568, 2093, 2637].forEach((f, i) => tone(f, f * 1.003, 0.8, 0.035, "sine", i * 0.06)); },
  cupLift() { tone(523, 1046, 0.5, 0.06, "triangle"); tone(1318, 1760, 0.45, 0.03, "sine", 0.12); noise(0.4, 3800, 1, 0.06, "highpass"); },
  cupCreak(d = 1) { for (let i = 0; i < 11; i++) { const k = i / 11; tone(150 + k * 130, 190 + k * 170, 0.05, 0.05 + k * 0.05, "sawtooth", k * d + (i % 3) * 0.012); } tone(110, 260, d, 0.05, "triangle"); },
  cupTwang() { tone(330, 150, 0.6, 0.45, "sawtooth"); tone(660, 320, 0.4, 0.22, "triangle"); tone(98, 60, 0.35, 0.6, "sine"); noise(0.08, 3200, 0.8, 1.3); for (let i = 0; i < 6; i++) tone(246, 236, 0.07, 0.13 * 0.75 ** i, "square", 0.06 + i * 0.07); },
  cupWhoosh(d = 2.4) { noise(d, 1100, 0.5, 0.75); noise(d * 0.6, 4200, 0.6, 0.22, "highpass"); tone(300, 900, d, 0.04, "sine"); [0, 4, 7, 12, 16].forEach((k, i) => tone(659 * 2 ** (k / 12), 660 * 2 ** (k / 12), 0.5, 0.045, "sine", 0.25 + i * 0.36)); },
  cupBurst() { tone(150, 38, 0.8, 0.8, "sine"); noise(0.9, 700, 0.4, 1, "lowpass"); noise(1.1, 5200, 0.5, 0.25, "highpass"); [0, 4, 7, 12, 16, 19].forEach((k, i) => tone(523.25 * 2 ** (k / 12), 524 * 2 ** (k / 12), 1.2, 0.07, "triangle", i * 0.045)); },
  cupWhip(k = 1) { noise(0.45, 1500, 0.6, 0.7 * k); tone(900, 200, 0.3, 0.05 * k, "sine"); },
  cupSlot() { tone(1046, 1046, 0.5, 0.12, "triangle"); tone(1568, 1570, 0.9, 0.09, "sine", 0.05); tone(2093, 2096, 1.1, 0.06, "sine", 0.1); noise(0.05, 5000, 2, 0.5, "highpass"); tone(180, 70, 0.16, 0.3, "sine"); },
  cupPetals() { [0, 2, 4, 7, 9, 12, 14, 16].forEach((k, i) => tone(1046.5 * 2 ** (k / 12), 1048 * 2 ** (k / 12), 0.4, 0.035, "sine", i * 0.12)); },
  // the Cupidium racket in a match (cupidracket.js)
  cupFill(n = 1) { const f = 660 * 2 ** ([0, 4, 7][n - 1] / 12); tone(f, f * 1.5, 0.12, 0.07, "sine"); tone(f * 2, f * 2, 0.3, 0.04, "triangle", 0.08); },
  cupSave() { tone(240, 110, 0.35, 0.35, "sawtooth"); tone(880, 1760, 0.4, 0.07, "sine", 0.03); noise(0.12, 2600, 0.8, 0.8); [0, 7, 12].forEach((k, i) => tone(784 * 2 ** (k / 12), 786 * 2 ** (k / 12), 0.35, 0.05, "triangle", 0.05 + i * 0.05)); },
  cupThorn() { noise(0.22, 1800, 0.8, 0.5); tone(160, 60, 0.25, 0.4, "triangle"); [0, 3, 7].forEach((k, i) => tone(392 * 2 ** (k / 12), 394 * 2 ** (k / 12), 0.4, 0.035, "sine", 0.12 + i * 0.07)); },
  cupBloom(n = 0) { tone(700, 180, 0.14, 0.06, "sine"); tone(130, 40, 0.7, n ? 0.7 : 0.3, "sine", 0.15); noise(0.7, 900, 0.5, n ? 0.9 : 0.35, "bandpass", 0.15); [0, 3, 7, 10, 15].forEach((k, i) => tone(440 * 2 ** (k / 12), 442 * 2 ** (k / 12), 0.8, 0.05, "triangle", 0.17 + i * 0.04)); },
  cupThump(i = 0) { tone(92, 34, 0.3, 0.75 + i * 0.1, "sine"); noise(0.15, 150, 0.9, 0.7, "lowpass"); tone(1318, 1318, 0.35, 0.03, "sine", 0.02); },
  smash() { noise(0.25, 900, 0.7, 1.6); tone(220, 50, 0.35, 0.6, "sawtooth"); },
  swing() { noise(0.12, 1200, 0.6, 0.15, "highpass"); },
  dash() { noise(0.18, 600, 0.5, 0.35, "lowpass"); },
  jump() { tone(300, 600, 0.12, 0.12, "square"); },
  land() { noise(0.1, 300, 1, 0.5, "lowpass"); },
  point(good) { if (good) { tone(660, 990, 0.18, 0.25, "triangle"); setTimeout(() => tone(990, 1320, 0.25, 0.25, "triangle"), 120); } else tone(400, 200, 0.35, 0.25, "triangle"); },
  ui() { tone(800, 1000, 0.06, 0.12, "square"); },
  wheelTick() { tone(1500, 1300, 0.025, 0.035, "sine"); },   // Stamp Campaign wheel clicks (owner: the old hit sound was too loud)
  // skills: a rising chime in the skill's register; Overclock = a heartbeat thump + a falling "time drag" sweep
  skill(id) {
    if (id === "overclock") { tone(90, 40, 0.5, 0.6, "sine"); tone(1800, 120, 0.9, 0.12, "sawtooth"); noise(0.6, 400, 0.5, 0.6, "lowpass"); setTimeout(() => tone(70, 40, 0.3, 0.5, "sine"), 380); return; }
    if (id === "blink") { tone(2400, 600, 0.12, 0.12, "square"); noise(0.08, 5000, 2, 0.4, "highpass"); return; }
    tone(520, 1040, 0.18, 0.14, "triangle"); tone(780, 1560, 0.22, 0.1, "sine", 0.06); noise(0.15, 3000, 1, 0.25, "highpass");
  },
  alarm() { for (let i = 0; i < 4; i++) { tone(880, 660, 0.32, 0.13, "square", i * 0.42); tone(660, 880, 0.1, 0.08, "square", i * 0.42 + 0.3); } },
  boom() { noise(0.9, 160, 0.4, 2.2, "lowpass"); tone(110, 28, 0.9, 0.9, "sine"); tone(60, 25, 1.2, 0.6, "sawtooth"); },
  growl() { tone(70, 50, 1.1, 0.35, "sawtooth"); tone(105, 72, 1.1, 0.25, "square"); noise(1, 300, 0.8, 0.6, "lowpass"); },
  summon(tier) { for (let i = 0; i <= tier; i++) setTimeout(() => tone(400 + i * 180, 800 + i * 240, 0.3, 0.2, "triangle"), i * 140); },
};
