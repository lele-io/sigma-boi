// One horse and rider: the arcade physics (no drawing: mount.js draws it, race.js listens to what happens through race.ev).
// Heading hd: forward = (sin hd, cos hd); steer > 0 = right = hd goes down. Speeds in m/s, `top` = the speed class's top speed.
import { clamp, sm } from "./track.js";

export const DRIFT_T = [0.8, 1.6, 2.6];               // seconds of charge for a blue / orange / violet drift
const DRIFT_B = [[1.2, 0.75], [1.26, 1.5], [1.32, 2.3]];   // [speed, seconds] of the boost each one gives
export const COINS = 10, COIN_K = 0.0065, G = 24, DRAFT_T = 1.15, RESPAWN = 1.5;
const wrap = (d, L) => ((d % L) + L * 1.5) % L - L / 2;
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Rider {
  constructor(race, pl, i, s, d) {
    const p = race.T.at(s, d); Object.assign(this, { ...pl, race, i, x: p.x, z: p.z, hd: Math.atan2(p.tx, p.tz), sp: 0, vy: 0, vg: 0, air: 0, yaw: 0, steer: 0, px: 0, pz: 0, drift: null, boost: null, st: 1, coins: 0, item: null, roll: 0, count: 0,
      spin: 0, inv: 0, star: 0, slow: 0, dead: 0, draft: 0, sling: 0, prog: s > race.T.L / 2 ? s - race.T.L : s, pen: 0, off: 0, gain: 0, lost: 0, wrong: 0, done: false, t: 0, lead: 0, dist: 0, net: null });
    this.N = race.T.nearest(this.x, this.z); this.y = this.gy = race.T.height(this.x, this.z, this.N); this.surf = race.T.surface(this.x, this.z, this.N); this.safe = this.prog;
  }
  get speedK() { return this.sp / this.race.top; }
  addBoost(k, t, why) { if (this.boost && this.boost.k * 0.98 > k && this.boost.t > t) return; this.boost = { k: Math.max(k, this.boost?.k || 0), t: Math.max(t, this.boost?.t || 0), t0: t, why }; this.race.ev("boost", this, { k, t, why }); }
  // knocked into a spin: short, then a moment nobody can hit you
  // pw 0..1 = how far back the thrower was when they used the item: items from the back of the field hit harder (owner 2026-12-16)
  hit(kind, from, pw = 0.5) {
    if (this.inv > 0 || this.star > 0 || this.dead > 0 || this.done) { this.race.ev("block", this, { kind, from }); return false; }
    const bump = kind === "bump" || !from, n = Math.min(this.coins, bump ? 3 : 2 + Math.round(pw * 2)); this.coins -= n; this.spin = kind === "bump" ? 0.75 : bump ? 1.1 : 0.8 + 0.6 * pw; this.spin0 = this.spin; this.inv = this.spin + 1.7; this.sp *= bump ? 0.36 : 0.44 - 0.14 * pw; this.drift = null; this.boost = null; this.draft = this.sling = 0; this.race.ev("hit", this, { kind, from, n }); return true;
  }
  respawn(why) { if (this.dead > 0) return; this.dead = RESPAWN; this.cutOn = null; this.back = this.safeP && !(this.race.t - (this.dropAt ?? -99) < 4) ? this.safeP : null; this.drift = this.boost = null; this.spin = 0; this.sp = 0; this.px = this.pz = 0; this.coins = Math.max(0, this.coins - 2); this.race.ev("fall", this, { why }); }
  step(I, dt) {
    const R = this.race, T = R.T, top0 = R.top;
    for (const k of ["inv", "star", "slow"]) if (this[k] > 0 && (this[k] -= dt) <= 0) { this[k] = 0; if (k === "star") R.ev("starEnd", this); }
    if (this.dead > 0) {   // fallen: lifted back over the track, dropped from the sky
      const b = this.dead; this.dead -= dt; if (b > 0.85 && this.dead <= 0.85) { const B = this.back; if (B) { this.x = B.x; this.z = B.z; this.hd = B.hd; this.prog = B.prog; } else { const p = T.at(this.safe, 0); this.x = p.x; this.z = p.z; this.hd = Math.atan2(p.tx, p.tz); this.prog = this.safe; } this.N = T.nearest(this.x, this.z); this.surf = T.surface(this.x, this.z, this.N); this.yaw = 0; this.lost = 0; }
      const g = T.height(this.x, this.z, this.N); if (this.dead < 0.85) this.y = g + 9 * Math.max(0, this.dead / 0.85) ** 2; if (this.dead <= 0) { this.dead = 0; this.y = this.gy = g; this.air = 0; this.vy = this.vg = 0; this.sp = top0 * 0.35; this.inv = 1.6; this.gain = 0; this.lost = 0; this.dropAt = R.t; R.ev("drop", this); } this.progress(dt, true); return;
    }
    I ||= NONE; const spin = this.spin > 0; if (spin && (this.spin -= dt) <= 0) this.spin = 0;
    const S = this.surf, boost = this.boost && !spin, star = this.star > 0;
    // ---- steering and drifting
    const want = spin ? 0 : clamp(I.steer || 0, -1, 1); this.steer += clamp(want - this.steer, -dt * 7, dt * 7);
    const v = this.sp / top0, grip = S.grip * (star ? 1.05 : 1);
    if (this.drift) {
      const D = this.drift, into = this.steer * D.dir; if (!I.drift || this.sp < top0 * 0.32 || spin) { this.drift = null; if (!spin && D.tier) { const [k, t] = DRIFT_B[D.tier - 1]; this.addBoost(k, t, "drift" + D.tier); } else R.ev("driftEnd", this); }
      else {
        this.hd -= D.dir * (0.82 + 0.6 * into) * (0.75 + 0.25 * grip) * dt * (this.air ? 0.5 : 1) * clamp(v * 1.3, 0.6, 1.1);
        if (!this.air) D.t += dt * (into > 0 ? 1 + into * 0.75 : 1 + into * 0.4) * (S.off ? 0.55 : 1);
        const tier = DRIFT_T.filter((t) => D.t >= t).length; if (tier > D.tier) { D.tier = tier; R.ev("tier", this, { tier }); }
        this.yaw += (-D.dir * (0.42 + 0.16 * into) - this.yaw) * Math.min(1, dt * 7);
      }
    } else {
      this.hd -= this.steer * (2.15 - 1.15 * sm(0.15, 0.9, v)) * grip * dt * (this.air ? 0.45 : 1) * Math.min(1, Math.abs(this.sp) / 5) * Math.sign(this.sp || 1); this.yaw *= Math.exp(-dt * 9);
      if (I.drift && !this.held && !this.air && !spin) { if (Math.abs(want) > 0.15 && this.sp > top0 * 0.42) { this.drift = { dir: Math.sign(want), t: 0, tier: 0 }; this.vy = 2.6; this.air = 0.001; this.small = true; R.ev("drift", this); } else if (this.sp > 4) { this.vy = 4.6; this.air = 0.001; this.small = true; R.ev("hop", this); } }
    }
    if (I.drift && !this.held && this.air > 0.05 && !this.trick && !this.small && !spin) { this.trick = 1 + (this.steer < -0.3 ? 1 : this.steer > 0.3 ? 2 : 0); R.ev("trick", this, { n: this.trick }); }
    this.held = !!I.drift;
    // ---- speed
    const fx = Math.sin(this.hd), fz = Math.cos(this.hd), slope = this.air ? 0 : this.slope || 0; let k = 1;
    if (!boost && !star) k *= S.k; if (this.slow > 0 && !star) k *= 0.66; k *= 1 + Math.min(COINS, this.coins) * COIN_K; k *= clamp(1 - slope * 0.75, 0.8, 1.14); if (this.st < 0.25) k *= 0.955; if (this.draft > 0.15) k *= 1.04; k *= this.lv || 1; if (this.pit) k *= 0.6; if (this.drift) k *= 0.985; if (star) k *= 1.16; if (boost) k *= this.boost.k;
    const top = top0 * k;
    if (spin) this.sp += (top0 * 0.22 - this.sp) * Math.min(1, dt * 2.6);
    else if (I.brake && this.sp > 0.5) this.sp = Math.max(0, this.sp - 25 * dt); else if (I.brake && !I.gas) this.sp = Math.max(-5, this.sp - 8 * dt);
    else if (this.sp > top) this.sp = Math.max(top, this.sp - (S.off && !boost ? 26 : 9) * dt); else if (I.gas || boost) this.sp = Math.min(top, this.sp + ((boost ? 46 : 15.5) * (1 - this.sp / top) + (boost ? 14 : 1.8)) * dt); else this.sp -= Math.sign(this.sp) * Math.min(Math.abs(this.sp), 4.5 * dt);
    if (this.boost && (this.boost.t -= dt) <= 0) this.boost = null;
    if (!this.bot) this.st = clamp(this.st + (this.pit ? 0.42 : -0.0042 - (boost ? 0.012 : 0) - (this.drift ? 0.006 : 0)) * dt * Math.min(1, v * 1.4), 0, 1);
    // ---- move
    const lat = this.drift && !this.air ? -this.drift.dir * this.sp * 0.07 : 0;   // a drift slides to the outside
    let nx = this.x + (fx * this.sp - fz * lat + this.px) * dt, nz = this.z + (fz * this.sp + fx * lat + this.pz) * dt; const pd = Math.exp(-dt * 3.4); this.px *= pd; this.pz *= pd;
    for (const o of R.near(nx, nz)) { const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz) || 1, m = o.r + 0.85; if (d > m || this.y > o.y + o.h) continue; const ux = dx / d, uz = dz / d, into = -(fx * ux + fz * uz); nx = o.x + ux * m; nz = o.z + uz * m; if (into > 0.2 && this.sp > 3) { const hard = into > 0.55 && this.sp > top0 * 0.4; this.sp *= 1 - 0.62 * into * into; this.px += ux * 5 * into; this.pz += uz * 5 * into; this.hd += angle(Math.atan2(fx + ux * into, fz + uz * into) - this.hd) * 0.5; if (hard && !this.bonk) { this.bonk = 0.5; this.drift = null; R.ev("bonk", this, { x: nx, z: nz }); } } }
    if (this.bonk > 0) this.bonk -= dt;
    this.dist += Math.hypot(nx - this.x, nz - this.z); this.x = nx; this.z = nz;
    const N = this.N = T.nearest(nx, nz, this.N.j); this.surf = T.surface(nx, nz, N);
    // once on a shortcut it keeps counting (wider, and across a stretch of track it passes) until you reach its far end or leave it
    if (this.surf.cut) this.cutOn = this.surf.cut.c; else if (this.cutOn) { const q = T.cutAt(this.cutOn, nx, nz); if (q.dist < 9 && q.k > 0.04 && q.k < 0.96) this.surf = { name: "dirt", k: 0.86, grip: 0.95, snd: "dirt", off: 1, cut: q }; else this.cutOn = null; } const gy = T.height(nx, nz, N), vg = clamp((gy - this.gy) / dt, -24, 24);
    // ---- up and down: the ground falling away faster than gravity pulls = take-off
    if (this.air) {
      this.air += dt; this.vy -= G * dt; this.y += this.vy * dt;
      if (this.y <= gy && this.vy <= vg + 0.5) { const hard = clamp((vg - this.vy) / 16, 0, 1), big = !this.small, tr = this.trick, at = this.air; this.y = gy; this.air = 0; this.vy = 0; this.small = false; this.trick = 0; if (big) R.ev("land", this, { hard, air: at, trick: tr }); if (tr && !spin) this.addBoost(1.24, 0.9 + Math.min(0.7, at * 0.5), "trick"); }
      else if (this.y < gy) this.y = gy;
    } else {
      const py = this.y + this.vg * dt - 0.5 * G * dt * dt;
      if (this.vg > 3.6 && py > gy + 0.1) { this.air = 0.001; this.vy = Math.min(10.5, this.vg * 1.04); this.y = py; this.small = false; R.ev("takeoff", this); } else if (gy < this.y - 0.75) { this.air = 0.001; this.vy = Math.min(0, this.vg); this.small = false; } else this.y = gy;
    }
    this.vg = this.gy === undefined ? 0 : vg; this.gy = gy; this.slope = this.slope === undefined ? 0 : this.slope + (clamp(vg / Math.max(6, this.sp), -0.6, 0.6) - this.slope) * Math.min(1, dt * 8);
    // ---- water, holes, the edge of the world
    const sea = T.S.sea, e = Math.abs(N.d) - T.w[N.j];
    if (sea != null && !T.S.ice && this.y < sea - 0.75 && !(T.bridge[N.j] && e < 0)) return this.respawn("water");
    if (e > 52 && !this.surf.cut && !T.nearCut(nx, nz, 0, 196)) return this.respawn("out"); if (this.air && !this.surf.cut && this.y < T.at(N.s).y - 13) return this.respawn("cliff");
    this.wet = sea != null && !T.S.ice && this.y < sea + 0.2 && !T.bridge[N.j];
    for (const h of R.hazards) { const d = Math.hypot(h.x - nx, h.z - nz); if (d > h.r || this.air > 0.12 && h.kind !== "tornado") continue; if (h.kind === "tornado") { if (d < h.r * 0.55 && !this.star && !(this.inv > 0)) { this.hit("tornado"); this.vy = 11; this.air = 0.01; this.small = true; } else { const q = 7 * (1 - d / h.r); this.px += (h.x - nx) / d * q * dt * 5; this.pz += (h.z - nz) / d * q * dt * 5; } } else if (!(this.hzT > R.t)) { this.hzT = R.t + 2; this.hit(h.kind); } }
    const P = R.world?.pit; this.pit = !!P && !this.air && N.s > P.s0 && N.s < P.s1 && Math.sign(N.d) === P.side && T.w[N.j] - Math.abs(N.d) < 3.2 && this.st < 0.97 && !star;
    this.progress(dt, false);
  }
  progress(dt, still) {
    const T = this.race.T, c = this.surf.cut, e = Math.abs(this.N.d) - T.w[this.N.j], s = c ? c.c.s0 + c.k * (c.c.s1 - c.c.s0) : this.N.s, d = wrap(s - this.prog, T.L), was = this.prog;
    if (still) return; if (Math.abs(d) > 130) { if ((this.lost += dt) > 1.6) this.respawn("out"); return; } this.lost = 0; this.prog += d;
    const face = Math.cos(angle(this.hd - Math.atan2(T.tx[this.N.j], T.tz[this.N.j]))); this.wrong = !c && face < -0.35 && this.sp > 3 ? this.wrong + dt : 0;
    // track limits: ground won by cutting a corner across the infield (shortcuts are fair) costs time
    if (e > 3 && !c) { this.off += dt; this.gain += this.prog - was - this.sp * dt * 1.06; } else if (e < 0.5) { if (this.off > 0.3 && this.gain > 9 && !this.bot) { const p = clamp(Math.round(this.gain / 14) * 0.5, 0.5, 3); this.pen += p; this.race.ev("limits", this, { p }); } this.off = 0; this.gain = 0; } if (c) this.gain = 0;
    // where a fall puts you back: the track, or the shortcut you are on (a fall on a shortcut used to drop you before it with the progress of the
    // far end, so every respawn was "lost" again: the infinite death loop)
    if (!this.air && !this.wet) { if (e < 1 && !c) { this.safe = this.prog - 4; this.safeP = null; } else if (c && c.dist < 2.5 && c.i > 1) { const P = c.c.P[c.i - 1]; this.safeP = { x: P.x, z: P.z, hd: Math.atan2(P.tx, P.tz), prog: this.prog - 3 }; } }
  }
}
const NONE = { steer: 0, gas: false, brake: false, drift: false };

// two horses side by side push each other apart, the faster one a little less; nobody gets stuck. Riding INTO somebody shoves them the way you
// were going (owner 2026-12-16: with collisions on you can push rivals and players). Collisions off (race setting `bump`): riders pass through
// each other, only a Spirit Gallop still tramples.
export function contacts(race, list) {
  const on = race.o?.bump !== false;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (a.dead || b.dead || a.gone || b.gone || Math.abs(a.y - b.y) > 2.4) continue;
    const dx = b.x - a.x, dz = b.z - a.z, fx = Math.sin(a.hd), fz = Math.cos(a.hd), al = dx * fx + dz * fz, la = dx * -fz + dz * fx; if (Math.abs(al) > 2.5 || Math.abs(la) > 1.35) continue;
    if (a.star > 0 !== b.star > 0) { const v = a.star > 0 ? b : a, o = a.star > 0 ? a : b; if (race.owns(v)) race.strike(v, "star", o, o.starPw); continue; }
    if (!on) continue;
    const side = Math.sign(la || Math.random() - 0.5), push = (1.35 - Math.abs(la)), sx = -fz * side, sz = fx * side, rel = Math.abs(a.sp - b.sp);
    for (const [r, k] of [[a, -1], [b, 1]]) { if (!race.owns(r)) continue; r.x += sx * k * push * 0.5; r.z += sz * k * push * 0.5; r.px += sx * k * (2.6 + rel * 0.16); r.pz += sz * k * (2.6 + rel * 0.16); }
    // the shove: how fast they close on each other along the line between them; most of it goes to the one being rammed
    const d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, va = (Math.sin(a.hd) * a.sp + a.px) * nx + (Math.cos(a.hd) * a.sp + a.pz) * nz, vb = (Math.sin(b.hd) * b.sp + b.px) * nx + (Math.cos(b.hd) * b.sp + b.pz) * nz, close = va - vb;
    if (close > 0.6 && !(a.shoveT > race.t && b.shoveT > race.t)) { const J = Math.min(16, 2.2 + close * 1.25); a.shoveT = b.shoveT = race.t + 0.12;
      if (race.owns(b)) { b.px += nx * J * 0.8; b.pz += nz * J * 0.8; b.drift = null; } if (race.owns(a)) { a.px -= nx * J * 0.3; a.pz -= nz * J * 0.3; } }
    if (Math.abs(al) > 1.6) { const back = al > 0 ? a : b, front = al > 0 ? b : a; if (back.sp > front.sp && race.owns(back)) { back.sp -= (back.sp - front.sp) * 0.3; } }
    if (!(a.bumpT > race.t)) { a.bumpT = b.bumpT = race.t + 0.45; race.ev("bump", a, { b }); }
  }
}
// riding in somebody's dust: the wind drops, and after DRAFT_T the slingshot is ready: swing out (or just keep going) and fly past
export function drafting(race, list, dt) {
  for (const r of list) {
    if (r.dead || r.done || !race.owns(r)) continue; let on = false;
    if (r.sp > race.top * 0.6 && !r.air && !r.spin) for (const o of list) { if (o === r || o.dead || o.gone) continue; const dx = o.x - r.x, dz = o.z - r.z, al = dx * Math.sin(r.hd) + dz * Math.cos(r.hd), la = Math.abs(dx * -Math.cos(r.hd) + dz * Math.sin(r.hd)); if (al > 2.6 && al < 15 && la < 1.9 && o.sp > race.top * 0.5 && Math.cos(o.hd - r.hd) > 0.8) { on = true; r.draftOf = o; break; } }
    if (on) { const b = r.draft; r.draft = Math.min(DRAFT_T, r.draft + dt); if (b < DRAFT_T && r.draft >= DRAFT_T) race.ev("draft", r); } else { if (r.draft >= DRAFT_T) { r.addBoost(1.2, 1.15, "slingshot"); r.draft = 0; } r.draft = Math.max(0, r.draft - dt * 1.5); }
  }
}
