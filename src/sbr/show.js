// After the goal: slow-motion orbit and the stamped place, then the podium with the results card, and the TV replay. Also the recorder the replay
// plays back and the Time Trial ghost.
import * as THREE from "three";
import { h } from "../ui.js";
import { clamp } from "./track.js";
import { prop } from "./props.js";
import { Mount } from "./mount.js";
import { angle } from "./rider.js";
import { fmt, ord, COL } from "./hud.js";
import { TIER } from "./juice.js";
import { loadGhost, saveGhost } from "./store.js";

const STEP = 0.1, W = 9, _v = new THREE.Vector3(), _a = new THREE.Vector3();
const CLIP = { takeoff: ["jump_takeoff", { hold: true }], land: ["landing_squash", { speed: 1.5, fade: 0.04 }], hit: ["stumble_spinout", { fade: 0.04 }], drop: ["landing_squash", { speed: 1.2 }] };

// every rider 10 times a second (position, heading, drift / boost / air bits) + the one-off moves
export class Recorder {
  constructor(R) { this.R = R; this.f = []; this.e = []; this.acc = 0; this.t = 0; }
  tick(dt) { if (this.R.t < 0 || this.stop) return; this.t += dt; this.acc += dt; if (this.acc < STEP && this.f.length) return; this.acc %= STEP; const a = new Float32Array(this.R.riders.length * W + 1); a[0] = this.t; this.R.riders.forEach((r, i) => a.set([r.x, r.y, r.z, r.hd, r.yaw, r.sp, r.steer, (r.drift ? (r.drift.dir > 0 ? 1 : 2) : 0) | (r.boost ? 4 : 0) | (r.air ? 8 : 0) | (r.star > 0 ? 16 : 0) | (r.dead > 0 && r.deadHide ? 32 : 0) | (r.drift?.tier || 0) << 6, r.prog], 1 + i * W)); this.f.push(a); if (this.f.length > 9000) this.stop = true; }
  ev(n, r, d) { if (!this.stop && this.R.t >= 0 && (CLIP[n] || n === "trick" || n === "start")) this.e.push([this.t, r.i, n, d.n || d.q || 0]); }
}

export class Ghost {
  constructor(R) { this.R = R; this.g = loadGhost(R.o.stage, R.o.cls); this.now = []; this.acc = 9; this.m = new Mount(R.scene, { name: "Ghost", look: R.me.look, color: "#bfe6ff" }, R.me.i, null); this.m.g.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: "#9fd8ff", transparent: true, opacity: 0.28, depthWrite: false }); o.castShadow = false; o.renderOrder = 3; } }); this.r = { sp: 0, yaw: 0, steer: 0, inv: 0 }; this.m.g.visible = false; }
  update(dt) {
    const R = this.R, me = R.me, t = R.t - me.lapAt; if (R.t < 0 || me.done) { this.on = false; this.m.g.visible = false; return; } this.acc += dt; if (this.acc > 0.2) { this.acc = 0; this.now.push(...[t, me.x, me.y, me.z, me.hd].map((v) => Math.round(v * 100) / 100)); }
    const G = this.g?.f, n = G ? G.length / 5 : 0; let i = this.i || 0; if (n < 3) return; if (G[i * 5] > t) i = 0; while (i < n - 2 && G[(i + 1) * 5] < t) i++; this.i = i; const a = i * 5, b = a + 5, k = clamp((t - G[a]) / (G[b] - G[a] || 1), 0, 1), L = (o) => G[a + o] + (G[b + o] - G[a + o]) * k, r = this.r; r.sp = Math.hypot(G[b + 1] - G[a + 1], G[b + 3] - G[a + 3]) / (G[b] - G[a] || 1); Object.assign(r, { x: L(1), y: L(2), z: L(3), hd: G[a + 4] + angle(G[b + 4] - G[a + 4]) * k }); this.x = r.x; this.z = r.z; this.on = t < this.g.t; const d = Math.hypot(r.x - me.x, r.z - me.z); this.m.update(dt, r, R.camera.position); this.m.g.visible = this.on && d > 3.5;
  }
  lap(t) { if (!this.g || t < this.g.t) { this.g = { t: Math.round(t * 1000) / 1000, f: this.now }; saveGhost(this.R.o.stage, this.R.o.cls, this.g); } this.now = []; this.i = 0; this.acc = 9; }
}

export class Finale {
  constructor(R) {
    this.R = R; this.t = 0; const me = R.me, p = R.place(me), J = R.J, A = R.A; this.place = p; A.play("finish"); J.slowmo(0.32, 1.5); J.flash("#fff", 0.6, 500); J.shake(0.4); J.el.querySelectorAll(".rx-word").forEach((e) => e.remove());
    this.stamp = h("div", { class: "rx-stamp" + (p === 1 ? " gold" : p < 4 ? " pod" : "") }, h("b", {}, R.riders.length > 1 ? ord(p).toUpperCase() : "FINISH"), h("span", {}, fmt(me.t + me.pen))); setTimeout(() => { if (!R.dead) { R.hud.el.append(this.stamp); A.play("stamp"); J.shake(0.5); } }, 420); const g = this.g = R.T.at(R.o.format === "rally" ? R.total : 0); for (let i = 0; i < 4; i++) setTimeout(() => { if (R.dead) return; for (const s of [-1, 1]) J.confetti(g.x - g.tz * s * (g.w + 1), g.y + 4, g.z + g.tx * s * (g.w + 1), 34, 5); if (p < 4 || i % 2) this.rocket(); }, 150 + i * 480);
    if (p <= 3) setTimeout(() => !R.dead && !this.podium && me.m.play("celebrate", { hold: true }), 1700);
  }
  rocket() { const R = this.R, g = this.g, a = Math.random() * 60 - 30, s = 55 + Math.random() * 40; R.J.firework(g.x + g.tx * s - g.tz * a, g.y + 26 + Math.random() * 14, g.z + g.tz * s + g.tx * a, ["#ff5a4a", "#ffd23d", "#4ab0ff", "#7dff8a", "#ff7ad0"][Math.random() * 5 | 0]); R.A.play("firework", { v: 0.7 }); }
  // orbit the winner while the race rolls out
  cam(dt) { if (this.podium || this.R.replay) return true; const R = this.R, me = R.me, C = R.camera, k = clamp(this.t / 4.5, 0, 1), a = me.hd + Math.PI + 0.5 + k * 3, d = 6.2 - Math.sin(k * Math.PI) * 1.2; _v.set(me.x + Math.sin(a) * d, me.y + 2.2 + k * 1.2, me.z + Math.cos(a) * d); const g = R.ground(_v.x, _v.z) + 0.8; if (_v.y < g) _v.y = g; C.position.lerp(_v, Math.min(1, dt * (2 + this.t * 5))); C.lookAt(me.x, me.y + 1.9, me.z); C.fov += (52 - C.fov) * Math.min(1, dt * 4); C.updateProjectionMatrix(); R.J.applyCam(C); me.m.rider.visible = true; return true; }
  update(dt) { this.t += dt; if (this.R.replay) return this.play(dt); if (this.podium) return this.stand(dt); if (this.t > 4.6) this.toPodium(); }
  // ---- podium beside the arch, results on the right
  toPodium() {
    const R = this.R, J = R.J; R.rec.stop = true; this.podium = true; R.game.input.setWantLock(false); this.t = 0; this.rows = R.rows || R.table(); this.stamp.remove(); J.flash("#fff", 0.7, 500); R.hud.el.classList.add("podium"); R.items.flying.forEach((f) => R.scene.remove(f.g)); R.items.flying.length = 0; R.ghost && (R.ghost.m.g.visible = false); const base = R.o.format === "rally" ? R.total : 0, p = R.T.at(base + 11), hd = Math.atan2(p.tx, p.tz); this.base = { ...p, hd }; const P = this.p = prop("Podium") || new THREE.Mesh(new THREE.BoxGeometry(13, 1.5, 5), new THREE.MeshLambertMaterial({ color: "#f4ead2" })); P.position.set(p.x, p.y + 0.05, p.z); P.rotation.y = hd; R.scene.add(P);
    for (const r of R.riders) { r.m.g.visible = false; r.rib && (r.rib.mesh.visible = false); r.m.one?.a.stop(); r.m.one = null; } this.top = this.rows.slice(0, 3).map((q, i) => { const r = R.by(q.id), x = [0, -4.4, 4.4][i], y = [2.45, 1.65, 1.15][i]; return { r, i, f: { sp: 0, yaw: 0, steer: 0, inv: 0, air: 0, vy: 0, hd: hd + [0, 0.18, -0.18][i] }, x: p.x + Math.cos(hd) * x, z: p.z - Math.sin(hd) * x, y: p.y + y, at: [1.5, 0.95, 0.4][i] }; }); R.A.fast = false; this.panel();
  }
  stand(dt) {
    const R = this.R, B = this.base, t = this.t, C = R.camera; for (const q of this.top) { const k = t - q.at; if (k < 0) continue; const y = q.y + Math.max(0, 8 * (1 - (k / 0.4) ** 2)); Object.assign(q.f, { x: q.x, z: q.z, y }); q.r.m.g.visible = true; q.r.m.rider.visible = true; if (!q.down && k >= 0.4) { q.down = true; q.r.m.squash(-5); R.A.play("drop2", { v: 0.8 }); R.J.dustRing(q.x, q.y, q.z, 10, 1); R.J.shake(0.2); if (q.i === 0) { q.r.m.play("rear_up", {}); R.A.play("whinny"); R.A.roar(1.2); for (const s of [-1, 1]) R.J.confetti(B.x - B.tz * s * 7, B.y + 5, B.z + B.tx * s * 7, 50, 6); } else q.r.m.play("celebrate", { hold: true }); } if (q.i === 0 && q.down && !q.r.m.one && Math.random() < dt * 0.5) q.r.m.play(Math.random() < 0.5 ? "rear_up" : "celebrate", {}); q.r.m.update(dt, q.f, C.position); }
    if (Math.random() < dt * 0.9) this.rocket(); if (Math.random() < dt * 1.6) R.J.confetti(B.x, B.y + 8, B.z, 14, 14);
    const a = B.hd + 0.28 + Math.sin(t * 0.22) * 0.24, wide = innerWidth > 900, d = wide ? 17.5 : 22; C.position.set(B.x + Math.sin(a) * d, B.y + 4.6, B.z + Math.cos(a) * d); const s = wide ? 4.6 : 0; C.lookAt(B.x - Math.cos(a) * -s, B.y + 3.2, B.z + Math.sin(a) * -s); C.fov = 44; C.updateProjectionMatrix(); R.J.applyCam(C); R.world.update(dt, C.position, _a.set(B.x, B.y, B.z)); R.J.update(dt, dt, null); R.A.update(dt, null, null, 0.8, true);
  }
  panel() {
    const R = this.R, o = R.o, A = R.A, me = this.rows.find((r) => r.me), solo = this.rows.length < 2, lead = this.rows[0].t, tot = o.totals, body = h("div", { class: "rx-rows" }); this.body = body; const G = this.gain = !me.dnf && o.reward ? o.reward(this.rows) : null, rec = G?.rec || {};
    const lines = [["Time", fmt(me.t)], ...(me.best && o.format !== "rally" ? [["Best lap", fmt(me.best), me.fastest && !solo ? "Fastest lap" : rec.lap ? "New record" : ""]] : []), ...(o.format === "rally" && rec.rally ? [["Stage record", fmt(me.t), "New record"]] : []), ...(me.pen ? [["Penalties", "+" + me.pen.toFixed(1) + " s"]] : [])];
    const xp = G && h("div", { class: "rx-xp" }, h("div", {}, h("b", {}, "Rally Pass"), h("span", {}, "+0 XP")), h("div", { class: "bar" }, h("i")), h("small", {}, ""));
    const btn = h("div", { class: "rx-btns" }, o.onNext ? h("button", { class: "btn start", onclick: () => this.next() }, o.nextLabel || "Continue") : null, o.onAgain && !o.net ? h("button", { class: "btn", onclick: () => o.onAgain() }, "Race again") : null, h("button", { class: "btn", onclick: () => this.replay() }, "Watch replay"));
    this.el = h("div", { class: "rx-res" }, h("h2", {}, solo ? "Time Trial" : me.place === 1 ? "Victory!" : `${ord(me.place)} place`), h("p", {}, `${R.T.S.name}${o.title ? " · " + o.title : ""}`), solo ? null : body, h("div", { class: "rx-sum" }, ...lines.map(([a, b, c]) => h("div", {}, h("span", {}, a), h("b", {}, b), c ? h("em", {}, c) : null))), G?.give?.length ? h("div", { class: "rx-give" }, ...G.give) : null, xp, btn); R.hud.el.append(this.el); this.fill(lead, tot, true);
    if (xp) { const bar = xp.querySelector("i"), n = xp.querySelector("span"), s = xp.querySelector("small"), tier = (x) => Math.floor(x / 400), f0 = G.from % 400 / 4; bar.style.width = f0 + "%"; s.textContent = `Tier ${tier(G.from)}`; setTimeout(() => { if (R.dead) return; let last = tier(G.from), tk = 0; const run = (k) => { const e = 1 - (1 - k) ** 2, x = G.from + G.xp * e, c = tier(x); bar.style.width = (x % 400) / 4 + "%"; n.textContent = `+${Math.round(G.xp * e)} XP`; if (++tk % 5 === 0 && k < 1) A.play("num", { n: tk / 5 }); if (c > last) { last = c; s.textContent = `Tier ${c}`; A.play("got"); xp.classList.remove("pop"); xp.offsetWidth; xp.classList.add("pop"); } }; R.J.tween(1.5, run); }, 1500 + this.rows.length * 70); }
  }
  fill(lead, tot, anim) {
    this.body.replaceChildren(...this.rows.map((r, i) => { const e = h("div", { class: "rx-row" + (r.me ? " me" : ""), style: `--i:${anim ? i : -99};--c:${COL(this.R.by(r.id) || r, this.R.me)}` }, h("b", {}, String(i + 1)), h("i"), h("span", {}, r.name), r.fastest ? h("em", { title: "Fastest lap" }, "Fastest lap") : h("em"), h("u", {}, r.dnf ? "DNF" : i ? "+" + (r.t - lead).toFixed(2) : fmt(r.t)), tot ? h("s", {}, String((tot[r.id] || 0) + r.pts)) : h("s", {}, r.pts ? `${r.pts} pts` : "")); return e; })); if (anim) this.rows.forEach((_, i) => setTimeout(() => !this.R.dead && this.R.A.play("num", { n: i }), 300 + (this.rows.length - i) * 70));
  }
  refresh() { if (!this.podium || !this.body) return; this.rows = this.R.rows || this.R.table(); this.fill(this.rows[0].t, this.R.o.totals, false); }
  next() { if (this.gone) return; this.gone = true; const rows = this.R.rows || this.R.table(); if (this.R.o.host) this.R.send({ k: "res", rows }); this.R.o.onNext(rows); }
  // ---- replay: trackside cameras that cut as the rider goes by
  replay() {
    const R = this.R, f = R.rec.f; if (f.length < 20) return; this.podium = false; this.el.hidden = true; this.p.visible = false; R.replay = true; this.rt = 0; this.rate = 1; this.ei = 0; this.fi = 0; this.foc = R.me.i; this.tv = true; R.hud.el.classList.add("replaying"); this.fake = R.riders.map((r) => ({ i: r.i, sp: 0, yaw: 0, steer: 0, inv: 0, air: 0, vy: 0, x: r.x, y: r.y, z: r.z, hd: 0, surf: { name: r.surf.name }, m: r.m, prog: 0 })); for (const r of R.riders) { r.m.one?.a.stop(); r.m.one = null; }
    const b = (t, fn) => h("button", { onclick: fn }, t), bar = this.bar = h("div", { class: "rx-rbar" }, h("b", {}, "Replay"), b("◀", () => this.focus(-1)), this.fn = h("span", {}, R.riders[this.foc].name), b("▶", () => this.focus(1)), this.sc = h("input", { type: "range", min: 0, max: f.length - 1, value: 0, "aria-label": "Replay position" }), this.rb = b("1×", () => { this.rate = this.rate === 1 ? 0.35 : this.rate < 1 ? 2 : 1; this.rb.textContent = this.rate + "×"; }), this.cb = b("TV camera", () => { this.tv = !this.tv; this.cb.textContent = this.tv ? "TV camera" : "Chase camera"; }), b("Close", () => this.endReplay())); this.sc.addEventListener("input", () => { this.rt = f[+this.sc.value][0]; this.ei = R.rec.e.findIndex((e) => e[0] > this.rt); if (this.ei < 0) this.ei = 1e9; this.fi = 0; }); R.hud.el.append(bar);
  }
  focus(d) { const R = this.R, n = R.riders.length; this.foc = (this.foc + d + n) % n; this.fn.textContent = R.riders[this.foc].name; this.cut = null; }
  key(c) { if (c === "ArrowLeft") this.focus(-1); else if (c === "ArrowRight") this.focus(1); else if (c === "KeyC") this.cb.click(); else if (c === "Space") this.rb.click(); else if (c === "Escape" || c === this.R.C.B.pause) this.endReplay(); }
  endReplay() { const R = this.R; if (!R.replay) return; R.replay = false; this.bar.remove(); R.hud.el.classList.remove("replaying"); for (const r of R.riders) { r.m.g.visible = false; r.m.one?.a.stop(); r.m.one = null; if (r.rib) r.rib.mesh.visible = false; } this.podium = true; this.p.visible = true; this.el.hidden = false; for (const q of this.top) { q.r.m.roll = q.r.m.pitch = 0; if (q.i) q.r.m.play("celebrate", { hold: true }); } }
  play(dt) {
    const R = this.R, F = R.rec.f, E = R.rec.e, sdt = dt * this.rate; this.rt += sdt; if (this.rt > F.at(-1)[0]) { this.rt = 0; this.ei = 0; this.fi = 0; } let i = this.fi; while (i < F.length - 2 && F[i + 1][0] < this.rt) i++; this.fi = i; this.sc.value = i; const a = F[i], b = F[i + 1], k = clamp((this.rt - a[0]) / (b[0] - a[0] || 1), 0, 1);
    for (const r of this.fake) { const o = 1 + r.i * W, hop = Math.hypot(b[o] - a[o], b[o + 2] - a[o + 2]) > 14, q = hop ? 0 : k, L = (n) => a[o + n] + (b[o + n] - a[o + n]) * q, fl = a[o + 7], py = r.y; r.x = L(0); r.y = L(1); r.z = L(2); r.hd = a[o + 3] + angle(b[o + 3] - a[o + 3]) * q; r.yaw = L(4); r.sp = L(5); r.steer = L(6); r.prog = L(8); r.drift = fl & 3 ? { dir: fl & 1 ? 1 : -1, tier: fl >> 6 } : null; r.boost = fl & 4 ? { k: 1.2 } : null; r.air = fl & 8 ? 1 : 0; r.vy = r.air ? (r.y - py) / Math.max(0.001, sdt) : 0; r.star = fl & 16 ? 1 : 0; r.slope = r.air ? 0 : (R.T.at(r.prog + 2).y - R.T.at(r.prog - 2).y) / 4; r.boostC = r.drift?.tier ? TIER[r.drift.tier - 1] : "#ffd23d"; R.trail(r, sdt); r.m.update(sdt, r, R.camera.position, Math.tan(R.camera.fov / 114.6) * 1.6); r.m.g.visible = !(fl & 32); }
    while (this.ei < E.length && E[this.ei][0] < this.rt) { const [t, n, e, v] = E[this.ei++]; if (this.rt - t > 0.4) continue; const m = this.fake[n].m, c = CLIP[e]; if (e === "trick") m.play("air_trick_" + v, { hold: true }); else if (e === "start") { if (v === "early") m.play("rear_up"); } else if (c) m.play(...c); if (e === "land") m.squash(-3); }
    const r = this.fake[this.foc], C = R.camera; if (this.tv) { const D = 105, st = Math.floor((r.prog + 20) / D), dist = this.cut ? Math.hypot(this.cut.x - r.x, this.cut.z - r.z) : 1e9; if (!this.cut || this.cut.st !== st || dist > 130) { this.cut = this.spot(st, D); this.look = null; } C.position.set(this.cut.x, this.cut.y, this.cut.z); _a.set(r.x, r.y + 1.6, r.z); if (!this.look) this.look = _a.clone(); else this.look.lerp(_a, Math.min(1, dt * 14)); C.lookAt(this.look); const d = C.position.distanceTo(_a); C.fov += (clamp(2 * Math.atan(4.6 / d) * 57.3, 15, 62) - C.fov) * (this.look.equals(_a) ? 1 : Math.min(1, dt * 7)); }
    else { const y = r.hd; _v.set(r.x - Math.sin(y) * 7.5, r.y + 3.4, r.z - Math.cos(y) * 7.5); const g = R.ground(_v.x, _v.z) + 0.8; if (_v.y < g) _v.y = g; if (C.position.distanceTo(_v) > 25) C.position.copy(_v); else C.position.lerp(_v, Math.min(1, dt * 9)); C.lookAt(r.x + Math.sin(y) * 4, r.y + 1.8, r.z + Math.cos(y) * 4); C.fov = 64; } C.updateProjectionMatrix();
    R.world.update(sdt, C.position, _a.set(r.x, r.y, r.z)); R.items.update(0, R.t); R.J.update(dt, sdt, null); R.A.update(dt, null, null, 0.3, true);
  }
  // where the next trackside camera stands: dry land, nothing solid in the way, no crates in front of the lens
  spot(st, D) {
    const R = this.R, sea = R.T.S.sea, m = ((st % 3) + 3) % 3; let best = null;
    const block = (p, s) => { let n = 0; for (const q of R.near(p.x, p.z)) { if (Math.hypot(q.x - p.x, q.z - p.z) < q.r + 3.5) n += 3; for (const a of [-36, -18, 0, 18]) { const t = R.T.at(s + a), dx = t.x - p.x, dz = t.z - p.z, l = dx * dx + dz * dz, k = clamp(((q.x - p.x) * dx + (q.z - p.z) * dz) / l, 0, 1); if (Math.hypot(p.x + dx * k - q.x, p.z + dz * k - q.z) < q.r + 1.2) n += 1; } } return n; };
    for (const ds of [0, 12, -12, 24, -24, 36]) for (const e of [1, -1]) { const side = (st % 2 ? 1 : -1) * e, s = st * D + 42 + ds, o = R.T.at(s), p = R.T.at(s, side * (o.w + 0.9)), g = Math.max(p.y, R.T.height(p.x, p.z, R.T.nearest(p.x, p.z))), y = Math.max(g + [2.7, 3.8, 8][m], sea == null ? -1e9 : sea + 1.9); const bad = block(p, s) + R.items.goodies(R.T.at(s - 14).s ?? s - 14, 0, 28).length * 0.5 + Math.max(0, g - o.y - 3) + (sea != null && g < sea ? 1 : 0); if (!best || bad < best.bad - 0.01) best = { x: p.x, z: p.z, y, st, bad }; if (!best.bad) return best; }
    return best;
  }
  dispose() { this.bar?.remove(); this.el?.remove(); }
}
