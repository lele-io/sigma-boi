// Coins, supply crates, boost pads and everything that comes out of a crate. Each client decides what hits its own riders (race.owns) and tells the
// others; what flies around is simulated the same everywhere from one `use` message.
// The rivals never throw Steel Balls, only Gyro does, like in the story (owner, 2026-12-15); the others get the rest of the crate.
import * as THREE from "three";
import { clamp, rng } from "./track.js";
import { prop, propGeo } from "./props.js";
import { kitMats, part, box, cyl, ico, join } from "./kit.js";
import { angle } from "./rider.js";

export const ITEMS = {
  ball: { name: "Steel Ball", text: "Rolls straight ahead and knocks over the first rider it meets", c: "#cfd8e2" },
  homing: { name: "Golden Spin", text: "A ball that follows the trail and curves into the rider ahead", c: "#ffd23d" },
  trap: { name: "Caltrops", text: "Drop them behind you", c: "#a99ad0" },
  carrot: { name: "Carrot", text: "A burst of speed and some stamina", c: "#ff9430" },
  carrot3: { name: "Carrot Bundle", text: "Three carrots, one press each", c: "#ff7a1e" },
  star: { name: "Spirit Gallop", text: "Nothing can stop you for a few seconds", c: "#7dffea" },
  storm: { name: "Storm", text: "Slows everyone ahead of you", c: "#8fb4e8" },
  hunter: { name: "Lead Hunter", text: "A giant ball that finds the rider in first place", c: "#ff5a6a" },
};
const ODDS = [   // weights at the front, in the middle, at the back of the field
  { ball: 20, homing: 4, trap: 40, carrot: 34, carrot3: 0, star: 0, storm: 0, hunter: 0 },
  { ball: 20, homing: 26, trap: 14, carrot: 26, carrot3: 14, star: 2, storm: 3, hunter: 1 },
  { ball: 4, homing: 16, trap: 2, carrot: 16, carrot3: 26, star: 18, storm: 10, hunter: 8 },
];
const THROWN = ["ball", "homing", "hunter"], ROLL = 1.5, BOX_BACK = 4, COIN_BACK = 9;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

// ---- crate icons (HUD + results): small drawings in ink and flat colour
const I = (b) => `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1d1426" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${b}</g></svg>`;
const bal = (c, l, r = 20) => `<circle cx="32" cy="32" r="${r}" fill="${c}"/><path d="M${32 - r * 0.7} ${32 - r * 0.2}A${r * 0.8} ${r * 0.8} 0 0 1 ${32 + r * 0.1} ${32 - r * 0.75}" fill="none" stroke="#fff" stroke-width="4"/><path d="M32 32m-3 0a3 3 0 0 1 6-1a6 6 0 0 1-9 5a10 10 0 0 1-1-13a14 14 0 0 1 20 1" fill="none" stroke="${l}" stroke-width="3.500"/>`;
const car = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 -17c-2-7-8-8-9-6 4 1 6 4 7 7M1 -17c1-8 7-10 9-8-4 2-5 5-6 9" fill="#4fb85a"/><path d="M-8-13C-10-18 10-18 8-13L1.500 19C1 22-1 22-1.500 19z" fill="#ff8a2a"/><path d="M-6-6h6M0 2h5M-3 9h4" stroke-width="2"/></g>`;
export const ICON = {
  ball: I(bal("#b9c6d4", "#e0a52c")), homing: I(`<path d="M6 46C10 20 22 12 34 14" fill="none" stroke="#ffd23d" stroke-width="6"/>${bal("#ffd23d", "#b0641a", 17)}`), trap: I(`<path d="M20 44L24 20 30 40 50 34 34 48 40 58 28 51 10 56z" fill="#a99ad0"/><circle cx="29" cy="45" r="4" fill="#fff"/>`),
  carrot: I(car(32, 34, 30)), carrot3: I(car(20, 36, -22) + car(44, 36, 24) + car(32, 33, 2)), star: I(`<path d="M32 6l7 16 18 2-13 12 4 18-16-9-16 9 4-18L7 24l18-2z" fill="#7dffea"/><path d="M26 28c0-6 12-6 12 0v8M26 28v8" fill="none"/>`),
  storm: I(`<path d="M14 34a10 10 0 0 1 4-19 13 13 0 0 1 25 2 9 9 0 0 1 5 17z" fill="#9fc0ee"/><path d="M34 32l-9 14h8l-4 13 15-18h-9l5-9z" fill="#ffd23d"/>`), hunter: I(`<path d="M8 12l10 8M56 12l-10 8M32 2v10" stroke="#ff5a6a" stroke-width="5"/>${bal("#ff5a6a", "#ffd23d", 19)}`),
};

export class Items {
  constructor(race) {
    const R = this.R = race, T = R.T, S = T.S; this.flying = []; this.traps = []; this.rnd = rng(R.seed + 77); const s = R.scene, M = kitMats(); this.on = R.useItems;
    // coins: lines of five along the racing line every now and then, and down each shortcut
    const C = this.coins = []; if (this.on) { const put = (x, y, z, s, d) => C.push({ x, y: y + 1.05, z, s, d, t: 0 }); for (let u = 0.045, k = 0; u < 0.985; u += 0.052, k++) { const s0 = u * T.L, side = [0, 1, -1, 0.6, -0.6][k % 5]; for (let i = 0; i < 5; i++) { const ss = s0 + i * 5.2, j = T.at(ss).j, d = clamp(T.line[j] + side * 3 + (k % 3 === 2 ? Math.sin(i * 1.2) * 1.6 : 0), -T.w[j] + 1.6, T.w[j] - 1.6), p = T.at(ss, d); put(p.x, p.y + T.rampAt(ss % T.L, d), p.z, ss, d); } } for (const c of T.cuts) for (let i = 5; i < c.P.length - 5; i += 3) { const p = c.P[i]; put(p.x, p.y, p.z, -1, 99); } }
    const geo = propGeo("Coin") || part(cyl(0.6, 0.6, 0.16, 16), "#ffd23d", [], [1.57, 0, 0]); this.cm = new THREE.InstancedMesh(geo, M.toon, Math.max(1, C.length)); this.cl = new THREE.InstancedMesh(geo, M.line, Math.max(1, C.length)); for (const m of [this.cm, this.cl]) { m.frustumCulled = false; m.count = C.length; s.add(m); } this.cm.castShadow = true;
    // crates: a row of five across the track
    this.boxes = []; if (this.on) for (const u of S.boxes || []) { const ss = u * T.L, w = T.at(ss).w; for (let i = -2; i <= 2; i++) { const d = i * (w - 1.5) / 2, p = T.at(ss, d); this.boxes.push({ x: p.x, y: p.y + 1.35, z: p.z, s: ss, d, t: 0, r: i }); } }
    const bg = propGeo("Crate") || part(box(1.7, 1.7, 1.7), "#c98d4e"); this.bm = new THREE.InstancedMesh(bg, M.toon, Math.max(1, this.boxes.length)); this.bl = new THREE.InstancedMesh(bg, M.line, Math.max(1, this.boxes.length)); for (const m of [this.bm, this.bl]) { m.frustumCulled = false; m.count = this.boxes.length; s.add(m); } this.bm.castShadow = true;
    // pads: moving chevrons painted on the ground
    const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d"); g.fillStyle = "rgba(255,106,20,.92)"; g.fillRect(0, 0, 64, 128); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#fff6c8" : "#ffd23d"; g.beginPath(); const y = 128 - i * 32; g.moveTo(4, y); g.lineTo(32, y - 22); g.lineTo(60, y); g.lineTo(60, y - 13); g.lineTo(32, y - 35); g.lineTo(4, y - 13); g.fill(); } this.pt = new THREE.CanvasTexture(c); this.pt.wrapT = THREE.RepeatWrapping; this.pt.colorSpace = THREE.SRGBColorSpace;
    this.pads = (S.pads || []).map(([u, d]) => { const ss = u * T.L; R.world?.decal(ss, ss + 6.5, d, 1.7, "#ffffff", 1, this.pt); return { s: ss, d }; });
    this.row = [...this.pads.map((p) => ({ s: p.s, d: p.d, v: 1.6, k: "pad" })), ...T.ramps.map((r) => ({ s: r.s, d: r.d, v: 1.8, k: "ramp" })), ...this.boxes.map((b) => ({ s: b.s, d: b.d, v: 2.2, b, k: "box" })), ...C.filter((q) => q.s >= 0).map((q) => ({ s: q.s, d: q.d, v: 0.2, b: q, k: "coin" }))].sort((a, b) => a.s - b.s);
  }
  // what a rival sees within [a, b] metres ahead
  goodies(s, a, b, r) { const L = this.R.T.L, out = []; for (const o of this.row) { const ds = (o.s - s + L) % L; if (ds > a && ds < b && !(o.b?.t > 0) && !(o.k === "box" && r?.item)) out.push({ d: o.d, ds, v: o.v }); } return out; }
  bad(s, b) { const L = this.R.T.L; return this.traps.filter((t) => { const ds = (t.s - s + L) % L; return ds < b; }); }
  roll(r) {
    const R = this.R, n = R.riders.length, f = n > 1 ? (R.place(r) - 1) / (n - 1) : 0, W = {}, lo = Math.min(1, Math.floor(f * 2)), k = f * 2 - lo; for (const i in ITEMS) W[i] = ODDS[lo][i] * (1 - k) + ODDS[lo + 1][i] * k;
    if (r.bot && !/gyro/i.test(r.name)) for (const i of THROWN) W[i] = 0; if (R.prog1st(r) < 60) W.hunter = W.storm = 0; if (R.t < 18) W.hunter = W.storm = W.star = 0;
    let t = 0; for (const i in W) t += W[i]; let x = this.rnd() * t; for (const i in W) if ((x -= W[i]) <= 0) return i; return "carrot";
  }
  worth(r) {   // would a rival use it now?
    const R = this.R, k = r.item; if (k === "trap") return R.riders.some((o) => o !== r && r.prog - o.prog > 4 && r.prog - o.prog < 28); if (k === "ball") return !!this.ahead(r, 40, 0.1); if (k === "homing") return !!this.ahead(r, 90, 3);
    if (/carrot/.test(k)) return !r.boost && !r.drift && Math.abs(R.T.curv[R.T.at(r.N.s + 25).j]) < 0.008; return true;
  }
  ahead(r, far, cone) { let b = null, bd = far; for (const o of this.R.riders) { if (o === r || o.done || o.dead || o.gone) continue; const dx = o.x - r.x, dz = o.z - r.z, d = Math.hypot(dx, dz); if (d < bd && d > 3 && Math.abs(angle(Math.atan2(dx, dz) - r.hd)) < cone && o.prog > r.prog) { b = o; bd = d; } } return b; }
  // 0 in the lead .. 1 in last place: items used further back are stronger (owner 2026-12-16), decided by the user and sent with `use`
  power(r) { const R = this.R, n = R.riders.filter((o) => !o.gone).length; return n > 1 ? clamp((R.place(r) - 1) / (n - 1), 0, 1) : 0; }
  use(r) {
    const k = r.item; if (!k || r.roll > 0 || r.spin > 0 || r.dead > 0) return false; if (k === "carrot3" && --r.count > 0) { /* keeps the rest */ } else r.item = null;
    const m = { k: "use", id: r.id, it: k === "carrot3" ? "carrot" : k, x: r.x, z: r.z, hd: r.hd, sp: r.sp, p: r.prog, d: r.N.d, pw: Math.round(this.power(r) * 100) / 100 }; if (k === "homing") m.to = (this.ahead(r, 140, 1.3) || this.next(r))?.id; if (k === "hunter") m.to = this.R.riders.filter((o) => !o.done && o !== r).sort((a, b) => b.prog - a.prog)[0]?.id;
    this.R.net?.send(m); this.act(m); return true;
  }
  next(r) { return this.R.riders.filter((o) => o !== r && !o.done && !o.gone && o.prog > r.prog).sort((a, b) => a.prog - b.prog)[0]; }
  act(m) {
    const R = this.R, T = R.T, r = R.by(m.id); if (!r) return; R.ev("use", r, m); const own = R.owns(r), pw = m.pw ?? 0.5;
    // in the lead: carrot ×1.2 for 1.1 s, Spirit Gallop 5 s, storm 2.3 s, hits spin 0.8 s; in last place ×1.34 for 2 s, 8.5 s, 4.2 s, 1.4 s
    if (m.it === "carrot") { if (own) { r.addBoost(1.2 + 0.14 * pw, 1.1 + 0.9 * pw, "carrot"); r.st = Math.min(1, r.st + 0.12 + 0.18 * pw); } }
    else if (m.it === "star") { r.star = 5 + 3.5 * pw; r.starPw = pw; r.spin = 0; }
    else if (m.it === "storm") { for (const o of R.riders) if (o !== r && o.prog > r.prog && !o.done && !(o.star > 0) && R.owns(o)) { o.slow = 2.3 + 1.9 * pw; R.ev("stormed", o, { from: r }); } }
    else if (m.it === "trap") { const p = T.at(m.p - 4.5, clamp(m.d, -T.w[T.at(m.p).j] - 2, T.w[T.at(m.p).j] + 2)), g = prop("Caltrops") || join2([part(ico(0.6), "#a99ad0")]); g.position.set(m.x - Math.sin(m.hd) * 4.5, 0, m.z - Math.cos(m.hd) * 4.5); const N = T.nearest(g.position.x, g.position.z); g.position.y = T.height(g.position.x, g.position.z, N); g.scale.setScalar(1.5); R.scene.add(g); this.traps.push({ g, x: g.position.x, z: g.position.z, s: N.s, d: N.d, t: 0, by: r, pw, id: `${m.id}:${Math.round(m.p)}` }); void p; }
    else { const g = new THREE.Group(), b = prop("SteelBall") || join2([part(ico(0.55, 2), "#b9c6d4")]); b.scale.setScalar(m.it === "hunter" ? 3 : 1.35); g.add(b); g.position.set(m.x + Math.sin(m.hd) * 2.6, r.y + 1, m.z + Math.cos(m.hd) * 2.6); R.scene.add(g); this.flying.push({ g, b, it: m.it, by: r, to: R.by(m.to), x: g.position.x, z: g.position.z, hd: m.hd, v: Math.max(m.sp, 12) + (m.it === "ball" ? 26 : m.it === "homing" ? 22 : 44), t: 0, s: m.p, d: m.d, hop: 0, pw }); }
  }
  update(dt, t) {
    const R = this.R, T = R.T, near = (r, o, d) => Math.abs(o.x - r.x) < d && Math.abs(o.z - r.z) < d && Math.hypot(o.x - r.x, o.z - r.z) < d;
    this.pt.offset.y = -(t * 1.7) % 1;
    for (const r of R.riders) {
      if (r.dead || r.gone) continue; const own = R.owns(r);
      for (const c of this.coins) if (!(c.t > 0) && near(r, c, 1.75) && Math.abs(r.y + 1 - c.y) < 2.6) { c.t = COIN_BACK; if (own) { r.coins = Math.min(10, r.coins + 1); } R.ev("coin", r, c); }
      for (const b of this.boxes) if (!(b.t > 0) && near(r, b, 1.95) && r.y < b.y + 1.5) { b.t = BOX_BACK; R.ev("box", r, b); if (own && !r.item && !r.done) { r.item = this.roll(r); r.count = r.item === "carrot3" ? 3 : 1; r.roll = ROLL; } }
      if (own) { if (r.roll > 0) { const b = r.roll; r.roll -= dt; if (Math.floor(b * 11) !== Math.floor(r.roll * 11)) R.ev("tick", r, { i: Math.floor(r.roll * 11) }); if (r.roll <= 0) { r.roll = 0; R.ev("got", r, { it: r.item }); } }
        for (const p of this.pads) { const ds = (r.N.s - p.s + T.L) % T.L; if (!r.air && ds < 6.5 && Math.abs(r.N.d - p.d) < 2.2 && !(r.padT > R.t)) { r.padT = R.t + 0.8; r.addBoost(1.27, 1.05, "pad"); } } }
    }
    for (const L of [this.coins, this.boxes]) for (const c of L) if (c.t > 0) c.t -= dt;
    this.coins.forEach((c, i) => { const k = c.t > 0 ? (c.t < 0.3 ? 1 - c.t / 0.3 : 0) : 1; _m.compose(_v.set(c.x, c.y + Math.sin(t * 3 + i) * 0.08, c.z), _q.setFromEuler(_e.set(0, t * 3.2 + i * 0.3, 0)), _s.setScalar(k || 0.0001)); this.cm.setMatrixAt(i, _m); this.cl.setMatrixAt(i, _m); });
    this.boxes.forEach((b, i) => { const k = b.t > 0 ? (b.t < 0.35 ? (1 - b.t / 0.35) * 1.15 : 0) : 1; _m.compose(_v.set(b.x, b.y + Math.sin(t * 2.2 + b.r) * 0.16, b.z), _q.setFromEuler(_e.set(0.25 * Math.sin(t * 1.3 + i), t * 1.1 + i, 0.25)), _s.setScalar(k * 0.92 || 0.0001)); this.bm.setMatrixAt(i, _m); this.bl.setMatrixAt(i, _m); }); for (const m of [this.cm, this.cl, this.bm, this.bl]) m.instanceMatrix.needsUpdate = true;
    for (let i = this.traps.length - 1; i >= 0; i--) { const q = this.traps[i]; q.t += dt; let gone = q.t > 70; for (const r of R.riders) if (!r.dead && !r.air && !(r === q.by && q.t < 1) && near(r, q, 1.7)) { gone = true; if (R.owns(r)) { R.strike(r, "trap", q.by, q.pw); } R.J?.burst(q.x, r.y + 0.5, q.z, 10, { c: "#c9c2e8" }); break; } if (gone) { R.scene.remove(q.g); this.traps.splice(i, 1); } }
    for (let i = this.flying.length - 1; i >= 0; i--) if (this.fly(this.flying[i], dt)) { const f = this.flying[i]; R.scene.remove(f.g); this.flying.splice(i, 1); }
  }
  fly(f, dt) {
    const R = this.R, T = R.T; f.t += dt; f.b.rotation.x += dt * 22; f.b.rotation.z += dt * 5;
    if (f.it === "hunter") {   // high over the track, then straight down on the leader
      const q = f.to; if (!q || q.done || q.gone) return f.t > 1; const gap = q.prog - f.s, v = clamp(gap * 1.1, q.sp + 26, 105); if (gap > 5) { f.s += v * dt; const p = T.at(f.s, 0); const k = Math.min(1, f.t / 0.5); f.x += (p.x - f.x) * Math.min(1, dt * 9 * k + k * 0.3); f.z += (p.z - f.z) * Math.min(1, dt * 9 * k + k * 0.3); f.g.position.set(f.x, p.y + 1 + 6 * k, f.z); if (q.mine && gap < 150 && !f.warn) { f.warn = 1; R.ev("warn", q, { it: "hunter" }); } R.J?.glow.add({ x: f.x, y: f.g.position.y, z: f.z, spr: 2, s0: 3, s1: 0.4, life: 0.4, c: "#ff5a6a", hot: 1.6 }); return f.t > 14; }
      f.dive = (f.dive || 0) + dt; const k = f.dive / 0.55; f.x += (q.x - f.x) * Math.min(1, dt * 16); f.z += (q.z - f.z) * Math.min(1, dt * 16); f.g.position.set(f.x, q.y + 7 * (1 - k * k) + 1, f.z); if (k < 1) return false;
      R.ev("boom", q, { x: f.x, z: f.z }); for (const r of R.riders) if (Math.hypot(r.x - f.x, r.z - f.z) < 6 && R.owns(r)) R.strike(r, "hunter", f.by, f.pw); return true;
    }
    if (f.it === "homing") {
      const q = f.to, dq = q && !q.done && !q.gone ? Math.hypot(q.x - f.x, q.z - f.z) : 1e9; let want; if (dq < 26) want = Math.atan2(q.x + Math.sin(q.hd) * q.sp * 0.12 - f.x, q.z + Math.cos(q.hd) * q.sp * 0.12 - f.z); else { const N = f.N = T.nearest(f.x, f.z, f.N?.j ?? -1), p = T.at(N.s + 16, T.line[N.j] * 0.6); want = Math.atan2(p.x - f.x, p.z - f.z); }
      f.hd += clamp(angle(want - f.hd), -dt * 5.5, dt * 5.5); if (q?.mine && dq < 60 && !f.warn) { f.warn = 1; R.ev("warn", q, { it: "homing" }); }
    }
    f.x += Math.sin(f.hd) * f.v * dt; f.z += Math.cos(f.hd) * f.v * dt; const N = f.N = T.nearest(f.x, f.z, f.N?.j ?? -1), e = Math.abs(N.d) - T.w[N.j];
    if (f.it === "ball" && e > 1.2) { const a = Math.atan2(T.tx[N.j], T.tz[N.j]); f.hd = 2 * a - f.hd; const k = -(e - 1.1) * Math.sign(N.d); f.x += -T.tz[N.j] * k; f.z += T.tx[N.j] * k; f.hop = (f.hop || 0) + 1; R.ev("steel", f.by, f); if (f.hop > 5) return true; }
    const gy = T.height(f.x, f.z, N) + 0.72; f.y = f.y == null ? gy : Math.max(gy, f.y - 14 * dt); f.g.position.set(f.x, f.y, f.z); if (R.J && (f.em = (f.em || 0) + dt) > 0.03) { f.em = 0; R.J.glow.add({ x: f.x, y: f.y, z: f.z, spr: f.it === "homing" ? 1 : 2, s0: 1.5, s1: 0.2, life: 0.32, c: f.it === "homing" ? "#ffd23d" : "#bfe0ff", hot: 1.5 }); R.J.puff(f.x, f.y - 0.5, f.z, { s0: 0.3, s1: 0.8, life: 0.35 }); }
    for (const r of R.riders) if (!r.dead && !r.gone && !(r === f.by && f.t < 0.6) && Math.hypot(r.x - f.x, r.z - f.z) < 1.75 && Math.abs(r.y + 1 - f.y) < 2.2) { if (R.owns(r)) R.strike(r, f.it, f.by, f.pw); return true; }
    for (let i = 0; i < this.traps.length; i++) if (Math.hypot(this.traps[i].x - f.x, this.traps[i].z - f.z) < 1.6) { R.scene.remove(this.traps[i].g); this.traps.splice(i, 1); R.ev("steel", f.by, f); return true; }
    if (f.it === "homing" && R.near(f.x, f.z).some((o) => Math.hypot(o.x - f.x, o.z - f.z) < o.r + 0.4)) return true; return f.t > (f.it === "ball" ? 5 : 9);
  }
  dispose() { for (const m of [this.cm, this.cl, this.bm, this.bl]) m.dispose(); this.pt.dispose(); }
}
const join2 = (l) => { const g = new THREE.Group(); g.add(new THREE.Mesh(join(l), kitMats().toon)); return g; };
