// The feel toolbox: camera shake and kicks, hit-stop and slow motion, flashes, pop words, comic particles, ribbons, speed lines, tweens.
// Every event in the race goes through here (race.js `ev`), so each action gets its picture, its word and its sound (audio.js) at once.
// Settings → Racing "Calm effects" scales shakes, flashes and slow motion down (`calm`).
import * as THREE from "three";
import { h } from "../ui.js";
import { rng } from "./track.js";

const TAU = Math.PI * 2, _c = new THREE.Color();
export const TIER = ["#39b8ff", "#ff9a2e", "#ff4fd0"], TIER_NAME = ["MINI BOOST", "SUPER BOOST", "ULTRA BOOST"];
const SPR = { puff: 0, star: 1, glow: 2, ring: 3, paper: 4, streak: 5, coin: 6, crack: 7 };
function atlas() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 128; const g = c.getContext("2d"), at = (i) => { g.setTransform(1, 0, 0, 1, i * 128 + 64, 64); };
  at(0); const R = rng(6), L = Array.from({ length: 8 }, (_, i) => [Math.cos(i / 8 * TAU) * 27, Math.sin(i / 8 * TAU) * 24, 21 + R() * 9]); L.push([0, 0, 34]);
  // dust = soft round lobes, lit from above, without a pen outline (with one it read as stones)
  const lobes = (dx, dy, k, rgb, a) => { for (const [x, y, r0] of L) { const r = r0 * k, f = g.createRadialGradient(x + dx, y + dy, r * 0.25, x + dx, y + dy, r); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(0.6, `rgba(${rgb},${a * 0.7})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.beginPath(); g.arc(x + dx, y + dy, r, 0, TAU); g.fill(); } }; lobes(0, 2, 1.12, "214,200,192", 0.7); g.save(); g.globalCompositeOperation = "source-atop"; lobes(-4, -9, 0.95, "255,255,255", 0.9); g.restore();
  at(1); g.fillStyle = "#fff"; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = i % 2 ? 11 : 58; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
  at(2); const q = g.createRadialGradient(0, 0, 2, 0, 0, 62); q.addColorStop(0, "#fff"); q.addColorStop(0.35, "rgba(255,255,255,.6)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(-64, -64, 128, 128);
  at(3); g.strokeStyle = "#fff"; g.lineWidth = 9; g.setLineDash([70, 12, 30, 9]); g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.stroke(); g.setLineDash([]); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 42, 0.4, 4); g.stroke();
  at(4); g.fillStyle = "#fff"; g.fillRect(-34, -20, 68, 40); at(5); g.fillStyle = "#fff"; g.beginPath(); g.ellipse(0, 0, 60, 7, 0, 0, TAU); g.fill();
  at(6); g.fillStyle = "#7a4a10"; g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.fill(); g.fillStyle = "#ffc93a"; g.beginPath(); g.arc(0, 0, 49, 0, TAU); g.fill(); g.fillStyle = "#fff0a8"; g.beginPath(); g.arc(-6, -6, 32, 0, TAU); g.fill();
  at(7); g.fillStyle = "#fff"; g.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, r = i % 2 ? 24 + R() * 8 : 42 + R() * 20; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// billboards in one draw per blend mode
class Parts {
  constructor(scene, n, tex, add) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ t: 1, life: 0 })); this.pos = new Float32Array(n * 3); this.dat = new Float32Array(n * 4); this.col = new Float32Array(n * 4); this.flat = new Float32Array(n);
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, a, s] of [["iP", this.pos, 3], ["iD", this.dat, 4], ["iC", this.col, 4], ["iF", this.flat, 1]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
    const m = this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide, uniforms: { map: { value: tex } }, vertexShader: `attribute vec3 iP; attribute vec4 iD, iC; attribute float iF; varying vec2 vU; varying vec4 vC;
      void main(){ float c = cos(iD.y), s = sin(iD.y); vec2 q = position.xy * vec2(iD.x * iD.w, iD.x); q = mat2(c, s, -s, c) * q; vU = vec2((position.x + .5 + iD.z) / 8., position.y + .5); vC = iC;
        vec4 mv; if (iF > .5) mv = viewMatrix * vec4(iP + vec3(q.x, 0., q.y), 1.); else { mv = viewMatrix * vec4(iP, 1.); mv.xy += q; } gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec4 vC; void main(){ vec4 t = texture2D(map, vU); gl_FragColor = vec4(t.rgb * vC.rgb, t.a * vC.a); if (gl_FragColor.a < .01) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const me = this.mesh = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = add ? 6 : 5; scene.add(me);
  }
  add(o) { const p = this.p[this.i = (this.i + 1) % this.n]; Object.assign(p, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, s0: 1, s1: 0, rot: Math.random() * TAU, vr: 0, spr: 2, asp: 1, a: 1, flat: 0, floor: null, r: 1, gg: 1, b: 1, t: 0, life: 0.5, inn: 0 }, o); if (o.c) { _c.set(o.c); p.r = _c.r * (o.hot || 1); p.gg = _c.g * (o.hot || 1); p.b = _c.b * (o.hot || 1); } }
  update(dt) {
    const { pos, dat, col, flat } = this; let n = 0;
    for (const p of this.p) { if (p.t >= p.life) continue; p.t += dt; if (p.t >= p.life) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = (p.vy - p.g * dt) * d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; if (p.floor != null && p.y < p.floor) { p.y = p.floor; p.vy *= -0.4; p.vx *= 0.6; p.vz *= 0.6; }
      const k = p.t / p.life, e = 1 - (1 - k) ** 2, a = p.a * (k < p.inn ? k / p.inn : 1) * (k > 0.55 ? 1 - (k - 0.55) / 0.45 : 1); pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z; dat[n * 4] = p.s0 + (p.s1 - p.s0) * e; dat[n * 4 + 1] = p.rot; dat[n * 4 + 2] = p.spr; dat[n * 4 + 3] = p.asp; col[n * 4] = p.r; col[n * 4 + 1] = p.gg; col[n * 4 + 2] = p.b; col[n * 4 + 3] = a; flat[n] = p.flat; n++; }
    this.g.instanceCount = n; this.mesh.visible = n > 0; for (const k of ["iP", "iD", "iC", "iF"]) this.g.attributes[k].needsUpdate = true;
  }
  dispose() { this.g.dispose(); this.m.dispose(); }
}
// flat glowing tape behind a boosting / drifting horse
class Ribbon {
  constructor(scene) { this.n = 22; this.pts = []; const g = this.g = new THREE.BufferGeometry(); this.P = new Float32Array(this.n * 6); this.C = new Float32Array(this.n * 8); g.setAttribute("position", new THREE.BufferAttribute(this.P, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.C, 4)); const I = []; for (let i = 0; i < this.n - 1; i++) { const o = i * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } g.setIndex(I); this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh); this.acc = 0; }
  update(dt, x, y, z, hd, col) { this.acc += dt; if (this.acc > 0.022) { this.acc = 0; this.pts.unshift([x, y, z, -Math.cos(hd), Math.sin(hd), col]); if (this.pts.length > this.n) this.pts.pop(); } const on = this.pts.some((p) => p[5]); this.mesh.visible = on; if (!on) return;
    for (let i = 0; i < this.n; i++) { const p = this.pts[Math.min(i, this.pts.length - 1)] || [x, y, z, 1, 0, null], k = 1 - i / this.n, w = 0.55 * k; _c.set(p[5] || "#000"); const a = p[5] ? 0.75 * k : 0; for (const s of [0, 1]) { const o = i * 2 + s, e = s ? w : -w; this.P.set([p[0] + p[3] * e, p[1], p[2] + p[4] * e], o * 3); this.C.set([_c.r * 1.5, _c.g * 1.5, _c.b * 1.5, a], o * 4); } } this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true; }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); }
}

export class Juice {
  constructor(race, { calm = false, k = 1 } = {}) {
    this.R = race; this.calm = calm; this.k = k; this.trauma = 0; this.fov = 0; this.roll = 0; this.pull = 0; this.stop = 0; this.slow = null; this.tweens = []; this.t = 0; this.tex = atlas();
    this.dust = new Parts(race.scene, Math.round(260 * Math.max(0.35, k)), this.tex, false); this.glow = new Parts(race.scene, Math.round(520 * Math.max(0.35, k)), this.tex, true);
    this.el = h("div", { class: "rx-fx" }, this.cv = h("canvas", { class: "rx-lines" }), this.fl = h("div", { class: "rx-flash" }), this.vg = h("div", { class: "rx-vig" }), this.words = h("div", { class: "rx-words" })); this.g = this.cv.getContext("2d");
    this.lines = Array.from({ length: 84 }, (_, i) => ({ a: (i + Math.random()) / 84 * TAU, t: Math.random(), v: 0.8 + Math.random() * 0.9, w: 0.6 + Math.random() })); this.ls = 0; this.lc = "#fff"; this.kick = 0;
  }
  // ---- camera and time
  shake(n) { this.trauma = Math.min(1, this.trauma + n * (this.calm ? 0.2 : 1)); }
  punch(fov, pull = 0) { this.fov = Math.max(this.fov, fov); this.pull = Math.max(this.pull, pull); }
  hitstop(s) { if (!this.R.o.net) this.stop = Math.max(this.stop, this.calm ? s * 0.5 : s); }
  slowmo(k, s) { if (!this.R.o.net && !this.calm) this.slow = { k, t: s, s }; }
  flash(c, a = 0.5, ms = 220) { const e = this.fl; e.style.transition = "none"; e.style.background = c; e.style.opacity = a * (this.calm ? 0.2 : 1); e.offsetWidth; e.style.transition = `opacity ${ms}ms ease-out`; e.style.opacity = 0; }
  vignette(c, on) { if (this.vc === (on ? c : null)) return; this.vc = on ? c : null; this.vg.style.setProperty("--v", c); this.vg.classList.toggle("on", !!on); }
  tween(dur, fn, done) { this.tweens.push({ t: 0, dur, fn, done }); }
  scale(dt) { if (this.stop > 0) { this.stop -= dt; return 0.02; } if (this.slow) { this.slow.t -= dt; const s = this.slow, k = s.t / s.s; if (s.t <= 0) this.slow = null; else return k < 0.3 ? s.k + (1 - s.k) * (1 - k / 0.3) : s.k; } return 1; }
  // ---- words: "pop" slams in the upper middle, "side" beside the horse, "kata" = big comic sound letters
  word(text, cls = "", ms = 900) { const same = [...this.words.children].filter((e) => e.dataset.slot === cls.split(" ")[0]); if (same.length > 1) same[0].remove(); const e = h("div", { class: "rx-word " + cls }, text); e.dataset.slot = cls.split(" ")[0]; e.style.setProperty("--r", (Math.random() * 8 - 4).toFixed(1) + "deg"); e.style.setProperty("--ms", ms + "ms"); this.words.append(e); setTimeout(() => e.remove(), ms); return e; }
  // ---- particles
  puff(x, y, z, o = {}) { this.dust.add({ x, y, z, spr: SPR.puff, s0: 0.5, s1: 1.6, life: 0.55, vy: 1.2, drag: 2, a: 0.85, vr: (Math.random() - 0.5) * 2, ...o }); }
  spark(x, y, z, o = {}) { this.glow.add({ x, y, z, spr: SPR.star, s0: 0.5, s1: 0, life: 0.35, g: 12, drag: 1, hot: 1.6, c: "#ffd23d", ...o }); }
  burst(x, y, z, n, o = {}) { const { v = 8, up = 4, spr = "star", normal, ...q } = o, L = normal ? this.dust : this.glow; for (let i = 0; i < n * Math.max(0.4, this.k); i++) { const a = Math.random() * TAU, e = Math.random(), s = v * (0.35 + e * 0.8); L.add({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: up * (0.3 + Math.random()), spr: SPR[spr], s0: 0.55, s1: 0, life: 0.35 + Math.random() * 0.4, g: 14, drag: 1.5, vr: (Math.random() - 0.5) * 14, hot: normal ? 1 : 1.7, ...q }); } }
  ring(x, y, z, size, c = "#fff", life = 0.45, add = true) { (add ? this.glow : this.dust).add({ x, y: y + 0.14, z, spr: SPR.ring, s0: size * 0.2, s1: size, life, flat: 1, c, hot: add ? 1.6 : 1, vr: 2 }); }
  dustRing(x, y, z, n, size, c) { for (let i = 0; i < n * Math.max(0.5, this.k); i++) { const a = i / n * TAU, v = 5 + Math.random() * 4; this.puff(x + Math.cos(a) * 0.8, y + 0.3, z + Math.sin(a) * 0.8, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1 + Math.random(), s0: size * 0.5, s1: size * 1.5, life: 0.5 + Math.random() * 0.3, drag: 3.2, c }); } }
  confetti(x, y, z, n = 60, r = 8) { const C = ["#ff5a4a", "#ffd23d", "#4ab0ff", "#7dff8a", "#ffffff", "#ff7ad0"]; for (let i = 0; i < n * Math.max(0.5, this.k); i++) this.dust.add({ x: x + (Math.random() - 0.5) * r, y: y + Math.random() * 3, z: z + (Math.random() - 0.5) * r, vx: (Math.random() - 0.5) * 7, vy: 4 + Math.random() * 8, vz: (Math.random() - 0.5) * 7, g: 7, drag: 1.1, spr: SPR.paper, s0: 0.34, s1: 0.28, life: 1.8 + Math.random() * 1.4, vr: (Math.random() - 0.5) * 18, asp: 0.8, c: C[i % 6] }); }
  firework(x, y, z, c) { this.glow.add({ x, y, z, spr: SPR.glow, s0: 3, s1: 26, life: 0.3, c, hot: 2 }); for (let i = 0; i < 46 * Math.max(0.5, this.k); i++) { const a = Math.random() * TAU, b = Math.acos(Math.random() * 2 - 1), v = 20 + Math.random() * 7; this.glow.add({ x, y, z, vx: Math.sin(b) * Math.cos(a) * v, vy: Math.cos(b) * v, vz: Math.sin(b) * Math.sin(a) * v, g: 9, drag: 1.5, spr: i % 3 ? SPR.star : SPR.glow, s0: 2.1, s1: 0.2, life: 1 + Math.random() * 0.7, c: i % 4 ? c : "#ffffff", hot: 2 }); } }
  impact(x, y, z, c = "#ffd23d") { this.glow.add({ x, y, z, spr: SPR.crack, s0: 1, s1: 5.4, life: 0.2, c: "#fff", hot: 2 }); this.glow.add({ x, y, z, spr: SPR.crack, s0: 0.6, s1: 4, life: 0.3, c, hot: 1.8 }); this.ring(x, y - 1, z, 9, c); }
  coinSpray(x, y, z, n, fl) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU; this.dust.add({ x, y, z, vx: Math.cos(a) * 5, vz: Math.sin(a) * 5, vy: 8 + Math.random() * 3, g: 24, spr: SPR.coin, s0: 0.8, s1: 0.75, life: 1.1, vr: 9, floor: fl + 0.35 }); } }
  ribbon(r) { return (r.rib ||= new Ribbon(this.R.scene)); }
  // ---- per frame (real time, so kicks settle during a hit-stop)
  update(dt, sdt, me) {
    this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 1.7); this.fov *= Math.exp(-dt * 3.2); this.pull *= Math.exp(-dt * 2.6); this.kick = Math.max(0, this.kick - dt * 1.5);
    for (let i = this.tweens.length - 1; i >= 0; i--) { const w = this.tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(k); if (k >= 1) { this.tweens.splice(i, 1); w.done?.(); } }
    this.dust.update(sdt); this.glow.update(sdt); if (me) this.draw(dt, me);
  }
  applyCam(cam) { const s = this.trauma * this.trauma, t = this.t * 31; if (s > 0.0005) { cam.position.x += (Math.sin(t * 1.3) + Math.sin(t * 2.7)) * 0.16 * s; cam.position.y += (Math.sin(t * 1.9 + 2) + Math.sin(t * 3.1)) * 0.15 * s; cam.rotateZ((Math.sin(t * 1.1) + Math.sin(t * 2.3 + 1)) * 0.028 * s); } }
  // speed lines from the rim, colour of whatever pushes you
  draw(dt, me) {
    const v = me.sp / this.R.top, b = me.boost ? 1 : 0, want = Math.min(1, Math.max(0, v - 0.86) * 1.6 + b * 0.62 + me.draft * 0.3 + this.kick * 0.6) * (this.calm ? 0.45 : 1) * (me.done ? 0 : 1); this.ls += (want - this.ls) * Math.min(1, dt * 8); const g = this.g;
    if (this.ls < 0.03) { if (this.dr) { g.clearRect(0, 0, this.cv.width, this.cv.height); this.dr = false; } return; } const w = innerWidth >> 1, H = innerHeight >> 1; if (this.cv.width !== w || this.cv.height !== H) { this.cv.width = w; this.cv.height = H; } g.clearRect(0, 0, w, H); this.dr = true; g.lineCap = "round";
    const D = Math.hypot(w, H) / 2, n = 84 * Math.max(0.4, this.k); for (let i = 0; i < n; i++) { const L = this.lines[i]; L.t += dt * L.v * (1.1 + this.ls * 1.8); if (L.t > 1) { L.t = 0; L.a = Math.random() * TAU; } const r0 = D * (0.56 + L.t * 0.5), len = D * (0.07 + 0.3 * this.ls) * L.w, c = Math.cos(L.a), s = Math.sin(L.a); g.globalAlpha = Math.min(0.9, this.ls * 1.2) * Math.sin(Math.PI * Math.min(1, L.t * 1.1)); g.strokeStyle = i % 2 ? this.lc : "#fff"; g.lineWidth = L.w * (0.8 + this.ls * 2); g.beginPath(); g.moveTo(w / 2 + c * r0, H / 2 + s * r0); g.lineTo(w / 2 + c * (r0 + len), H / 2 + s * (r0 + len)); g.stroke(); } g.globalAlpha = 1;
  }
  dispose() { this.dust.dispose(); this.glow.dispose(); this.tex.dispose(); for (const r of this.R.riders) r.rib?.dispose(); this.el.remove(); }
}
