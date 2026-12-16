// Steel Ball Run: one race (a Game view). Owns the clock, laps / sectors / checkpoints, the finishing order, the cameras and the online sync, and
// turns every race event (`ev`) into sound (audio.js), effects (juice.js) and horse moves (mount.js). Physics = rider.js, rivals = ai.js,
// crates and coins = items.js, landscape = world.js. After the goal: show.js (podium, results, replay).
// Online: every client simulates its own rider and sends {k:"st"} 15/s; the host also runs the rivals. A hit is decided by the victim's owner.
import * as THREE from "three";
import { h } from "../ui.js";
import { Track, clamp, inU } from "./track.js";
import { World } from "./world.js";
import { SPEED, LEVELS, STAGE_PTS } from "./stages.js";
import { Rider, contacts, drafting, angle, COINS } from "./rider.js";
import { Brain } from "./ai.js";
import { Juice, TIER, TIER_NAME } from "./juice.js";
import { RaceAudio } from "./audio.js";
import { Mount, nameTag, clearBakes } from "./mount.js";
import { Items, ITEMS } from "./items.js";
import { Hud, fmt } from "./hud.js";
import { Controls } from "./controls.js";
import { uCheer } from "./kit.js";
import { Recorder, Ghost, Finale } from "./show.js";
import { raceSet, setRaceSet, recOf } from "./store.js";

export const RIVALS = ["Gyro Zeppeli", "Johnny Joestar", "Diego Brando", "Hot Pants", "Pocoloco", "Sandman", "Mountain Tim", "Dot Haggar", "Norisuke IV", "Fritz von Stroheim", "Baba Yaga", "Gaucho"];
const INTRO = -7.4, GRID = -3.9, FORWARD = new Set(["hit", "fall", "drop", "trick", "land", "start", "boost", "block", "takeoff"]), CAMS = ["Chase", "Close", "First person"];
// who hit you and with what (owner 2026-12-16: "Gyro got you" said nothing about how)
const GOT = { trap: (n) => `${n} spiked you!`, ball: (n) => `${n} hit you with a Steel Ball!`, homing: (n) => `${n}'s Golden Spin got you!`, hunter: (n) => `${n}'s Lead Hunter flattened you!`, star: (n) => `${n} trampled you!` };
const GAVE = { trap: (n) => `You spiked ${n}!`, ball: (n) => `Steel Ball hit ${n}!`, homing: (n) => `Golden Spin hit ${n}!`, hunter: (n) => `Lead Hunter flattened ${n}!`, star: (n) => `You trampled ${n}!` };
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), NONE = { steer: 0, gas: false, brake: false, drift: false, item: false };

export class SbrRace {
  // o: { game, stage, format, laps, cls, level, seed, players, me, net, host, title, reward(rows), onNext, onAgain, onQuit, nextLabel, totals }
  constructor(o) {
    this.o = o; this.game = o.game; this.seed = o.seed | 0; this.set = raceSet(); this.T = new Track(o.stage); this.world = new World(this.T, this.set.gfx); this.scene = this.world.scene;
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 2600); this.top = SPEED[o.cls].top; this.t = INTRO; this.hold = !!o.net; this.paused = false; this.over = false; this.useItems = o.format !== "tt";
  }
  // builds in steps (step(name, 0..1) moves the loading bar), never blocking for long
  static async load(o, step) {
    const R = new SbrRace(o); let i = 0; for (const n of R.world.build()) { step(n, ++i / 10); await new Promise((r) => setTimeout(r, 0)); } R.begin(); step("Riders", 0.95); try { const s = R.world.cells.flatMap((c) => c.ms).filter((m) => !m.visible); for (const m of s) m.visible = true; R.game.renderer.compile(R.scene, R.camera); } catch (e) { /* compiles while racing instead */ } await new Promise((r) => setTimeout(r, 0)); return R;
  }
  get bloomK() { return this.set.gfx ? 0.16 : 0; }
  get maxPR() { return [0.85, 1.25, 2][this.set.gfx]; }
  begin() {
    const { o, T } = this, L = T.L; this.laps = o.format === "rally" ? 1 : o.laps; this.total = o.format === "rally" ? T.goal * L : this.laps * L; this.hazards = this.world.hazards; this.lineV = T.speeds(this.top, 1, 20);
    this.juice = this.J = new Juice(this, { calm: this.set.calm, k: [0.45, 0.8, 1][this.set.gfx] }); this.A = new RaceAudio(T.S, this.set); this.A.unlock();
    this.C = new Controls((c) => this.key(c)); this.keyNames = this.C.names; const K = this.keyNames; this.help = [[K.gas, "gallop"], [K.left + " " + K.right, "steer"], ["Space", "hold to drift, trick in the air"], ...(this.useItems ? [["Shift", "use item"]] : []), ["C", "camera"], [K.pause, "pause"]];
    const R = this.rec0 = recOf(o.stage, o.cls); this.record = o.format === "rally" ? R.rally : R.lap;
    const N = o.players.length; this.riders = o.players.map((pl, i) => { const row = Math.floor(i / 3), c = i % 3, r = new Rider(this, pl, i, L - 5 - row * 6.5 - c * 1.6, (c - 1) * Math.min(3.4, T.at(L - 5 - row * 6.5).w - 2)); r.mine = pl.id === o.me; r.lap = 1; r.lapAt = 0; r.sec = 0; r.secAt = 0; r.net = { x: r.x, z: r.z, y: r.y, hd: r.hd, sp: 0, p: r.prog, age: 0 }; return r; });
    this.me = this.riders.find((r) => r.mine) || null; this.order = [...this.riders]; this.items = new Items(this);
    const lv = LEVELS[o.level ?? 1].k; for (const r of this.riders) { r.m = new Mount(this.scene, r, r.i, r.mine ? null : nameTag(r.name)); if (r.bot) r.brain = new Brain(this, r, clamp(lv + (Math.sin(r.i * 7.3 + this.seed) * 0.018), 0.85, 1.05)); r.m.update(0.01, r); }
    this.bestSec = [0, 1, 2].map(() => 1e9); this.rec = new Recorder(this); this.ghost = o.format === "tt" ? new Ghost(this) : null; this.marks = this.checkpoints();
    this.cam = { yaw: this.me ? this.me.hd : 0, pos: new THREE.Vector3(), fov: 62, mode: this.set.cam || 0, y: 0 }; this.pos0 = this.me ? this.order.indexOf(this.me) + 1 : 0; this.posT = 0; this.nearT = 0; this.sendT = 0; this.dustT = 0;
    void N;
  }
  // called once the view is on screen
  mountHud() {
    this.game.clearUI?.(); this.hud = new Hud(this); const ui = this.hud.el; ui.prepend(this.J.el); ui.append(h("button", { class: "rx-pausebtn", "aria-label": "Pause", onclick: () => this.setPaused(!this.menu) }, h("i"), h("i")), this.menuEl = h("div", { class: "rx-menu", hidden: true }), this.intro = h("div", { class: "rx-intro" }, h("small", {}, this.o.title || this.T.S.no), h("b", {}, this.T.S.name), h("span", {}, `${this.T.S.from} to ${this.T.S.to}`)), this.hint = h("div", { class: "rx-hint", hidden: true }, this.C.touch ? "Touch the screen as GO appears for a rocket start" : `Press ${this.keyNames.gas} right as GO appears for a rocket start`));
    if (this.C.touch) ui.append(this.C.buildPad()); this.game.ui.append(ui); this.hb = () => { if (document.hidden && !this.o.net && !this.over && this.t > 0) this.setPaused(true); }; document.addEventListener("visibilitychange", this.hb);
    if (!this.C.touch) { const I = this.game.input; I.setWantLock(true); I.onLockChange = (on) => { if (!on && I.wantLock && !I.altHeld && !this.over) { this.lockLost = performance.now(); this.setPaused(true); } }; }   // Esc frees the mouse = pause, like a match
    if (this.o.net) { this.off = this.o.net.on((m) => this.onNet(m)); this.o.net.send({ k: "rdy", id: this.o.me }); this.rdy = new Set([this.o.me]); this.holdT = 0; if (this.o.early) for (const m of this.o.early) this.onNet(m); }
  }
  // ---- small helpers other files use
  near(x, z) { return this.world.near(x, z); }
  by(id) { return this.riders.find((r) => r.id === id); }
  place(r) { return this.order.indexOf(r) + 1; }
  prog1st(r) { return (this.order.find((q) => !q.done) || r).prog - r.prog; }
  owns(r) { return r.mine || (r.bot && (!this.o.net || this.o.host)); }
  goodies(s, a, b) { return this.items.goodies(s, a, b, this.thinking); }
  bad(s, b) { return this.items.bad(s, b); }
  humanGap(r) { let g = 1e9; for (const o of this.riders) if (!o.bot && !o.gone && !o.done) { const d = r.prog - o.prog; if (Math.abs(d) < Math.abs(g)) g = d; } return g === 1e9 ? 0 : g; }
  strike(v, kind, from, pw) { v.hit(kind, from || null, pw); }
  send(m) { this.o.net?.send(m); }
  get net() { return this.o.net; }
  // ---------------------------------------------------------------- what happens
  ev(n, r, d = {}, far = false) {
    if (this.o.net && !far && this.owns(r) && FORWARD.has(n)) { const q = { ...d }; if (q.from) q.from = q.from.id; this.send({ k: "ev", n, id: r.id, d: q }); }
    if (this.bg) return; const J = this.J, A = this.A, me = r === this.me && !this.replay, c = this.camera.position, dist = Math.hypot(r.x - c.x, r.z - c.z), see = dist < 130, v = me ? 1 : clamp(1 - dist / 55, 0, 1) * 0.55, snd = (x, o = {}) => v > 0.04 && A.play(x, { v, ...o }), y = r.y, m = r.m, buzz = (p) => me && this.C.touch && navigator.vibrate?.(p); this.rec?.ev(n, r, d);
    switch (n) {
      case "start": this.startFx(r, d.q, me, snd); break;
      case "drift": m.squash(-1.6); snd("drift"); if (see) J.dustRing(r.x, y, r.z, 6, 0.7); break;
      case "hop": m.squash(-1.8); snd("hop"); break;
      case "tier": { const C = TIER[d.tier - 1]; snd("tier", { tier: d.tier }); if (see) { const b = this.hind(r); J.burst(b.x, y + 0.4, b.z, 12 + d.tier * 5, { c: C, v: 7, up: 5 }); J.ring(b.x, y, b.z, 3 + d.tier, C, 0.3); } if (me) { J.shake(0.1 + d.tier * 0.05); buzz(15 * d.tier); } break; }
      case "boost": this.boostFx(r, d, me, snd, see); break;
      case "takeoff": m.play("jump_takeoff", { hold: true }); snd("jump"); if (see) J.dustRing(r.x, y, r.z, 8, 1); break;
      case "trick": m.play("air_trick_" + d.n, { speed: 1.1, hold: true }); snd("trick"); m.squash(2.2); if (see) { J.burst(r.x, y + 2, r.z, 16, { c: "#ffe27a", v: 7, up: 5 }); J.ring(r.x, y + 1, r.z, 6, "#ffe27a", 0.35); } if (me) { J.slowmo(0.5, 0.26); J.word(["Giddy up!", "Side kick!", "High five!"][d.n - 1], "pop gold", 750); buzz(20); } break;
      case "land": m.stop(); m.squash(-(2.2 + (d.hard || 0) * 4)); m.play("landing_squash", { speed: 1.5, fade: 0.04 }); snd("land", { h: d.hard }); if (see) { J.dustRing(r.x, y, r.z, d.trick ? 16 : 11, 1 + (d.hard || 0), this.dustC(r)); if (d.trick) J.ring(r.x, y, r.z, 8, "#ffe27a"); } if (me) { J.shake(0.14 + (d.hard || 0) * 0.32); this.cam.y -= 0.35 + (d.hard || 0) * 0.5; } break;
      case "bonk": snd("bonk"); m.squash(-2); if (see) { J.impact(d.x ?? r.x, y + 1.3, d.z ?? r.z, "#fff3c8"); J.burst(r.x, y + 1.4, r.z, 8, { normal: true, spr: "puff", s0: 0.5, s1: 1.1, v: 5, up: 3, g: 3 }); } if (me) { J.shake(0.4); J.hitstop(0.035); buzz(40); } break;
      case "bump": { const o = d.b, mine = me || o === this.me; if (mine || v > 0.1) A.play("bump", { v: mine ? 0.8 : v }); r.m.squash(-1); o?.m.squash(-1); if (see && o) { const X = (r.x + o.x) / 2, Z = (r.z + o.z) / 2; J.burst(X, y + 1.2, Z, 7, { c: "#fff0b0", v: 6, up: 3 }); } if (mine) J.shake(0.13); break; }
      case "hit": this.hitFx(r, d, me, snd, see); break;
      case "block": snd("block"); if (see) J.burst(r.x, y + 1.4, r.z, 8, { c: "#7dffea" }); break;
      case "fall": snd(d.why === "water" ? "splash" : "fall"); if (see) { if (d.why === "water") { for (let i = 0; i < 22; i++) { const a = Math.random() * 6.3, s = 2 + Math.random() * 4; J.puff(r.x, y, r.z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 5 + Math.random() * 6, g: 15, s0: 0.5, s1: 1, life: 0.9, c: "#cfeaff" }); } J.ring(r.x, y, r.z, 8, "#dff4ff", 0.6); } else J.dustRing(r.x, y, r.z, 14, 1.4); } r.deadHide = true; r.dropped = false; r.falls = (r.falls || 0) + 1; if (me) { J.flash("#fff", 0.4, 400); J.word(d.why === "water" ? "Splash!" : d.why === "stuck" ? "Back you go" : "Whoops!", "pop", 1100); } break;
      case "drop": r.deadHide = false; m.stop(); m.squash(-5); m.play("landing_squash", { speed: 1.2, fade: 0.03 }); snd("drop2"); if (see) J.dustRing(r.x, y, r.z, 14, 1.3, this.dustC(r)); if (me) J.shake(0.25); break;
      case "limits": if (me) { A.play("bad"); J.word(`Track limits +${d.p.toFixed(1)} s`, "pop red small", 1400); } break;
      case "draft": if (me) { A.play("draftReady"); J.word("Slingshot ready", "side sky", 800); } break;
      case "coin": if (see) J.burst(d.x, d.y, d.z, me ? 7 : 3, { c: "#ffe27a", v: 4, up: 4, s0: 0.4 }); if (me) { this.coinN = this.t - (this.coinT || -9) < 1.2 ? (this.coinN || 0) + 1 : 0; this.coinT = this.t; A.play("coin", { n: this.coinN }); if (r.coins >= COINS && !this.coinFull) { this.coinFull = true; A.play("coinMax"); J.word("10 coins: top speed!", "pop gold small", 1000); } if (r.coins < COINS) this.coinFull = false; } break;
      case "box": snd("box"); if (see) { J.burst(d.x, d.y, d.z, 14, { normal: true, spr: "paper", c: "#c98d4e", s0: 0.7, s1: 0.4, v: 9, up: 6, g: 18 }); J.burst(d.x, d.y, d.z, 10, { c: "#ffd23d", v: 8 }); J.ring(d.x, d.y - 1, d.z, 5, "#ffd23d", 0.3); } if (me) { J.shake(0.07); buzz(15); } break;
      case "tick": if (me) A.play("tick", d); break;
      case "got": if (me) { A.play("got"); J.word(ITEMS[d.it].name, "side", 900); } break;
      case "use": this.useFx(r, d, me, snd, see); break;
      case "stormed": if (me) { A.play("storm"); J.word("Storm!", "pop sky", 1200); if (d.from && d.from !== r) J.word(`${d.from.name}'s storm slowed you`, "side small", 1600); J.shake(0.3); } break;
      case "steel": snd("steel"); break;
      case "warn": if (me) { this.hud?.warn(d.it); A.play(d.it === "hunter" ? "hunter" : "warn"); } break;
      case "boom": A.play("hit", { v: Math.max(0.35, v) }); if (dist < 200) { J.impact(d.x, y + 1.2, d.z, "#ff5a6a"); J.dustRing(d.x, y, d.z, 26, 2.6, "#ffb9a8"); J.ring(d.x, y, d.z, 18, "#ff5a6a", 0.6); } J.shake(me ? 0.7 : v); break;
      case "starEnd": break;
    }
  }
  hind(r) { const y = r.hd + (r.yaw || 0); return { x: r.x - Math.sin(y) * 1.15, z: r.z - Math.cos(y) * 1.15 }; }
  dustC(r) { const n = r.surf?.name; return { sand: "#f0d9a4", snow: "#ffffff", ice: "#dff2ff", grass: "#cfd59a", wheat: "#ead9a0", cobble: "#d4cbc0", wood: "#d8c2a0", rock: "#d9b596" }[n] || "#dcb88c"; }
  startFx(r, q, me, snd) {
    const J = this.J, b = this.hind(r); if (q === "perfect" || q === "good") { r.m.squash(3); snd("rocket"); J.dustRing(b.x, r.y, b.z, 18, 1.8, this.dustC(r)); if (me) { J.punch(q === "perfect" ? 24 : 14, 1.6); J.shake(0.4); setTimeout(() => !this.dead && J.word(q === "perfect" ? "PERFECT START!" : "Good start", "pop gold" + (q === "perfect" ? " big" : ""), 1300), this.t < 0.2 ? 650 : 0); if (q === "perfect") J.flash("#fff3c0", 0.35); } }
    else if (q === "early") { r.m.play("rear_up", { speed: 1.25 }); snd("rear"); if (me) J.word("Too early! Whoa!", "pop red", 1300); }
  }
  boostFx(r, d, me, snd, see) {
    const J = this.J, why = d.why || "", tier = /^drift/.test(why) ? +why[5] : 0, C = tier ? TIER[tier - 1] : { pad: "#ff9a2e", trick: "#ffe27a", slingshot: "#9fe0ff", carrot: "#ff9430", start: "#ffd23d" }[why] || "#ffd23d", b = this.hind(r); r.boostC = C; r.m.squash(2 + tier * 0.6);
    if (why !== "start") snd(tier ? "boost" : why === "pad" ? "pad" : why === "slingshot" ? "sling" : "boost", { tier: tier || 1 }); if (see) { J.burst(b.x, r.y + 0.6, b.z, 12 + tier * 7, { c: C, v: 9, up: 5 }); J.ring(b.x, r.y, b.z, 5 + tier * 1.5, C, 0.35); J.dustRing(b.x, r.y, b.z, 7, 1.1, this.dustC(r)); }
    if (!me) return; J.lc = C; J.kick = 1; J.punch([9, 10, 14, 19][tier], 0.7 + tier * 0.3); J.shake(0.1 + tier * 0.08); if (tier) J.word(TIER_NAME[tier - 1], `side t${tier}`, 800); else if (why === "slingshot") J.word("SLINGSHOT", "side sky", 800); else if (why === "trick") J.word("TRICK BOOST", "side gold", 750); if (this.C.touch) navigator.vibrate?.(25 + tier * 15);
  }
  hitFx(r, d, me, snd, see) {
    const J = this.J, by = d.from; r.m.play("stumble_spinout", { speed: r.spin0 > 1 ? 1 : 1.4, fade: 0.04 }); snd("hit"); if (see) { J.impact(r.x, r.y + 1.4, r.z); J.coinSpray(r.x, r.y + 1.6, r.z, d.n || 0, r.gy ?? r.y); J.dustRing(r.x, r.y, r.z, 12, 1.4, this.dustC(r)); }
    if (me) { J.hitstop(0.07); J.flash("#fff", 0.5, 180); J.shake(0.75); J.word({ trap: "Spiked!", crack: "Thin ice!", tumble: "Tumbleweed!", tornado: "Tornado!", ball: "Steel Ball!", homing: "Golden Spin!", hunter: "Lead Hunter!", star: "Trampled!" }[d.kind] || "Ouch!", "pop red", 900); if (by && by !== r) J.word((GOT[d.kind] || ((n) => `${n} got you!`))(by.name), "side small", 1600); if (this.C.touch) navigator.vibrate?.([60, 30, 60]); }
    else if (by && by === this.me && !this.replay) { this.A.play("hitGood"); J.hitstop(0.04); J.word("HIT!", "pop gold", 800); J.word((GAVE[d.kind] || ((n) => `You hit ${n}!`))(r.name), "side", 1400); }
  }
  useFx(r, d, me, snd, see) {
    const J = this.J; if (me && d.pw >= 0.5) J.word(d.pw >= 0.85 ? "Comeback power: MAX" : "Comeback power", "top gold", 1100); if (/ball|homing|hunter/.test(d.it)) { r.m.throwArm(); snd(d.it === "hunter" ? "hunter" : "throw"); if (me) { J.punch(6); J.shake(0.12); } if (see) J.ring(r.x, r.y + 1.5, r.z, 4, d.it === "homing" ? "#ffd23d" : "#cfe6ff", 0.25); }
    else if (d.it === "trap") snd("drop"); else if (d.it === "carrot") snd("carrot"); else if (d.it === "star") { A0(this, r, "star", me); if (see) J.burst(r.x, r.y + 1.4, r.z, 30, { c: "#7dffea", v: 10 }); if (me) { J.flash("#7dffea", 0.35, 400); J.punch(16, 1); J.word("SPIRIT GALLOP", "pop teal", 1100); } } else if (d.it === "storm") { snd("storm"); if (me) J.word("Storm sent", "side sky", 900); }
  }
  // ---------------------------------------------------------------- the clock
  update(dt) {
    dt = Math.min(dt, 0.05); if (this.dead) return; if (!this.hud) return;
    if (this.fin?.podium || this.replay) { if (this.o.net && this.o.host && !this.allIn) this.rideOn(dt); this.fin.update(dt); return; }
    if (this.paused) { this.C.edge.clear(); return; }
    const sdt = dt * this.J.scale(dt); this.holdNet(dt); if (!this.hold) this.t += sdt; const t = this.t, I = this.C.read(); if (t < GRID && !this.o.net && (I.gas || I.item || this.C.k.has("Enter")) && t > INTRO + 0.6) this.t = GRID;
    this.countdown(I); const n = Math.max(1, Math.ceil(sdt / 0.0175)), d = sdt / n; if (t >= 0) for (let i = 0; i < n; i++) this.sim(d, I, i === 0); else for (const r of this.riders) r.draft = 0;
    this.sort(sdt); for (const r of this.riders) { this.trail(r, sdt); r.m.update(sdt, r, this.camera.position); } this.items.update(sdt, t < 0 ? t + 9 : t); this.rec.tick(sdt); this.ghost?.update(sdt);
    if (this.fin) this.fin.update(dt); this.look(dt, sdt); this.world.update(sdt, this.camera.position, this.me ? _v.set(this.me.x, this.me.y, this.me.z) : this.camera.position); this.J.update(dt, sdt, this.me); if (!this.fin) this.hud.update(dt, t);
    const crowd = this.crowd(); uCheer.value += ((0.25 + crowd * 0.75) - uCheer.value) * Math.min(1, dt * 3); this.A.update(dt, this.me, this.me?.m.phase, crowd, t > -0.2 && !this.fin?.quiet);
    this.tell(dt, t);
  }
  // online, host on the podium: the rivals ride on (unseen here) for friends who are still racing; once all are home everyone gets the final table
  rideOn(dt) {
    this.t += dt; this.bg = true; const n = Math.max(1, Math.ceil(dt / 0.0175)); for (let i = 0; i < n; i++) this.sim(dt / n, NONE, false); this.bg = false; this.sort(0); this.tell(dt, this.t);
    if (this.riders.every((r) => r.done || r.gone)) { this.allIn = true; this.rows = this.table(); this.send({ k: "res", rows: this.rows.map((r) => ({ ...r, me: undefined })) }); this.fin.refresh(); }
  }
  tell(dt, t) {
    if (this.o.net && t >= 0 && (this.sendT -= dt) <= 0) { this.sendT = 1 / 15; const L = this.riders.filter((r) => this.owns(r) && !r.gone).map((r) => [r.id, +r.x.toFixed(2), +r.y.toFixed(2), +r.z.toFixed(2), +r.hd.toFixed(3), +r.yaw.toFixed(2), +r.sp.toFixed(1), +r.prog.toFixed(1), +r.steer.toFixed(1), (r.drift ? (r.drift.dir > 0 ? 1 : 2) : 0) | (r.boost ? 4 : 0) | (r.star > 0 ? 8 : 0) | (r.air ? 16 : 0) | (r.drift?.tier || 0) << 5 | (r.slow > 0 ? 128 : 0), r.coins]); this.send({ k: "st", l: L }); }
  }
  countdown(I) {
    const t = this.t, c = t < -3 || t > 0.9 ? "" : t < 0 ? String(Math.ceil(-t)) : "GO!"; if (c !== this.cnt) { this.cnt = c; this.hud.count(c, c === "GO!" ? "go" : ""); if (c && c !== "GO!") { this.A.play("count"); this.J.punch(4); } } const intro = t < GRID; if (this.intro.classList.contains("off") === intro) this.intro.classList.toggle("off", !intro); this.hud.el.classList.toggle("introing", intro); this.hint.hidden = !(t > GRID && t < 0.1); const gas = this.C.pad ? this.C.gasNow() : I.gas, me = this.me;
    if (me && t > GRID && t < 0.25) { if (gas && !this.gasOn) this.gasAt = t; if (!gas) this.gasAt = null; this.gasOn = gas; if (gas && t < 0) { if (Math.random() < 0.4) { const b = this.hind(me); this.J.puff(b.x, me.y + 0.2, b.z, { vy: 0.8, s0: 0.3, s1: 1, c: this.dustC(me) }); } } }
    if (t >= 0 && !this.went) { this.went = true; this.A.play("go"); this.J.punch(8); this.J.shake(0.25); this.hud.q.keys.classList.add("on"); if (me && this.gasAt != null) { this.launched = true; this.launch(me, this.gasAt > -0.62 ? "perfect" : this.gasAt > -1.05 ? "good" : "early"); } for (const r of this.riders) if (r.bot && this.owns(r)) { const x = Math.random(); this.launch(r, x < (r.brain.k - 0.84) * 2.6 ? "perfect" : x > 0.97 ? "early" : "none"); } } else if (t >= 0 && t < 0.22 && me && !this.launched && gas) { this.launched = true; this.launch(me, t < 0.12 ? "perfect" : "good"); }
  }
  launch(r, q) { if (q === "perfect") { r.sp = this.top * 0.5; r.addBoost(1.24, 1.5, "start"); } else if (q === "good") { r.sp = this.top * 0.3; r.addBoost(1.12, 0.8, "start"); } else if (q === "early") r.stall = 1.15; this.ev("start", r, { q }); }
  sim(dt, I, first) {
    for (const r of this.riders) {
      if (r.gone) continue; if (!this.owns(r)) { this.follow(r, dt); continue; } let J = null;
      if (r.stall > 0) { r.stall -= dt; r.sp = 0; } else if (r.done) { J = r.brain.think(dt); J.drift = J.item = false; if (r.sp > this.top * 0.6) J.gas = false; } else if (r.mine) { J = first ? I : { ...I, item: false }; } else { this.thinking = r; J = r.brain.think(dt); this.thinking = null; }
      r.step(J, dt); if (J?.item && r.item && !(r.roll > 0) && !this.bg) this.items.use(r); if (r.dead > 0 && r.dead <= 0.85 && !r.dropped) { r.dropped = true; r.deadHide = false; r.m.play("respawn_drop", { hold: true }); } this.laps_(r);
    }
    contacts(this, this.riders.filter((r) => !r.gone)); drafting(this, this.riders, dt);
  }
  // laps, sectors (thirds of a lap / of the stage = checkpoints) and the goal
  laps_(r) {
    if (r.done) return; const L = this.o.format === "rally" ? this.total : this.T.L, base = (r.lap - 1) * L, t = this.t, me = r === this.me;
    if (r.prog >= base + L * (r.sec + 1) / 3) { const s = t - r.secAt, i = r.sec, all = this.bestSec[i], mine = Math.min(r.bs?.[i] ?? 1e9, me ? this.rec0.sec?.[i] ?? 1e9 : 1e9), first = !r.bs?.[i] && !(me && this.rec0.sec?.[i]); (r.bs ||= [])[i] = Math.min(r.bs[i] ?? 1e9, s); this.bestSec[i] = Math.min(all, s); r.secAt = t; r.sec++;
      if (me) { const kind = s < all && (s < mine || first) ? "purple" : s < mine ? "green" : "yellow"; this.hud.sector(i, kind, s.toFixed(2)); this.A.play("sector", { good: kind !== "yellow" }); if (!first || kind === "purple") this.J.word((first ? "" : (s < mine ? "-" : "+") + Math.abs(s - mine).toFixed(2) + " ") + (kind === "purple" ? "fastest" : ""), "top " + kind, 1500); if (this.o.format === "rally" && i < 2) { r.st = Math.min(1, r.st + 0.25); this.J.word(`Checkpoint ${i + 1}`, "pop small", 1100); this.A.roar(0.5); } } }
    if (r.sec < 3) return; r.sec = 0; const lt = t - r.lapAt; r.lapAt = t; r.bestLap = Math.min(r.bestLap ?? 1e9, lt); r.lap++; if (me) this.ghost?.lap(lt);
    if (r.prog >= this.total - 0.5) return this.finish(r); if (!me) return; const last = r.lap === this.laps; this.hud.clearSectors(); this.J.punch(6); this.hud.bump(this.hud.q.lap.parentElement); this.J.word(last ? "FINAL LAP!" : `Lap ${r.lap}`, last ? "pop gold big" : "pop", last ? 1700 : 1000); this.J.word(fmt(lt), "top", 1900); this.A.play(last ? "final" : "lap"); if (last) this.A.fast = true; const g = this.T.at(0); for (const s of [-1, 1]) this.J.confetti(g.x - g.tz * s * 8, g.y + 5, g.z + g.tx * s * 8, 22, 4);
  }
  finish(r, t = this.t) {
    if (r.done) return; r.done = true; r.t = t; r.item = null; r.drift = null; r.brain ||= new Brain(this, r, 0.9); r.final = this.riders.filter((o) => o.done).length; if (this.owns(r)) this.send({ k: "fin", id: r.id, t, pen: r.pen, bl: r.bestLap || 0 }); if (!this.bg && this.owns(r) && r.bot) { const g = this.T.at(this.o.format === "rally" ? this.total : 0); if (Math.hypot(g.x - this.camera.position.x, g.z - this.camera.position.z) < 150) this.J.confetti(g.x, g.y + 7, g.z, 20, 14); }
    if (r === this.me) { this.over = true; this.sort(0); this.hud.el.classList.add("finishing"); this.menuEl.hidden = true; this.fin = new Finale(this); }
  }
  sort(dt) {
    const k = (r) => (r.done ? 1e7 - (r.t + r.pen) : r.gone ? -1e6 + r.i : r.prog), was = this.order; this.order = [...this.riders].sort((a, b) => k(b) - k(a)); const me = this.me; if (!me || me.done || this.t < 2.5) { if (me) this.pos0 = this.place(me); return; }
    const p = this.place(me); if (p !== this.pos0) { if ((this.posT += dt) > 0.28) { const up = p < this.pos0; this.A.play(up ? "up" : "down"); if (up) { const o = was[p]; if (p === 1) { this.J.word("You lead the race", "side gold", 1100); this.A.roar(0.4); } else if (o && o !== me) this.J.word(`Passed ${o.name}`, "side small", 900); this.J.punch(4); } this.pos0 = p; this.posT = 0; } } else this.posT = 0;
    // riding past somebody very close
    if ((this.nearT -= dt) < 0 && !me.air && !me.spin) for (const o of this.riders) if (o !== me && !o.gone && !o.dead && me.sp - o.sp > 6) { const dx = o.x - me.x, dz = o.z - me.z, al = dx * Math.sin(me.hd) + dz * Math.cos(me.hd), la = Math.abs(dx * Math.cos(me.hd) - dz * Math.sin(me.hd)); if (Math.abs(al) < 1 && la < 2.3) { this.nearT = 5; this.A.play("near"); this.J.slowmo(0.72, 0.16); break; } }
  }
  crowd() { const S = this.T.S, me = this.me; if (!me) return 0; const u = me.N.s / this.T.L; let b = 1; for (const [a, c] of [...(S.crowd || []), ...(S.stands || []), [0.985, 0.015]]) { if (inU(u, a, c)) return 1; for (const e of [a, c]) { const d = Math.abs(((u - e + 1.5) % 1) - 0.5); b = Math.min(b, d); } } return clamp(1 - b * this.T.L / 90, 0, 1); }
  // ground effects behind each horse: dust, drift sparks, boost ribbons
  trail(r, dt) {
    const J = this.J, c = this.camera.position, d = Math.hypot(r.x - c.x, r.z - c.z); if (d > 120 || r.gone || (r.dead && r.deadHide)) { r.rib?.update(dt, r.x, r.y, r.z, r.hd, null); return; } const b = this.hind(r), D = r.drift, col = r.star > 0 ? `hsl(${(this.t * 420) % 360 | 0} 90% 65%)` : r.boost ? r.boostC || "#ffd23d" : D?.tier ? TIER[D.tier - 1] : null;
    J.ribbon(r).update(dt, b.x, r.y + 0.55, b.z, r.hd, col); r.em = (r.em || 0) + dt * clamp(r.sp / 34, 0, 1.5) * (d < 45 ? 1 : 0.5); if (r.air || r.sp < 3) return;
    const step = D || r.surf.off ? 0.028 : 0.062; while (r.em > step) { r.em -= step; const w = (Math.random() - 0.5) * 0.9, dc = this.dustC(r); J.puff(b.x + Math.cos(r.hd) * w, r.y + 0.15, b.z - Math.sin(r.hd) * w, { vx: -Math.sin(r.hd) * 2 + (D ? Math.cos(r.hd) * D.dir * -5 : 0), vz: -Math.cos(r.hd) * 2 - (D ? Math.sin(r.hd) * D.dir * -5 : 0), vy: 0.9 + Math.random() * 1.2, s0: 0.5, s1: r.surf.off || D ? 2.9 : 2.1, life: 0.6, c: r.wet ? "#d8f0ff" : dc, a: D ? 0.62 : 0.45 });
      if (D?.tier) { const C = TIER[D.tier - 1]; for (let i = 0; i <= D.tier; i++) J.spark(b.x + (Math.random() - 0.5) * 0.7, r.y + 0.25, b.z + (Math.random() - 0.5) * 0.7, { vx: -Math.sin(r.hd) * 6 - Math.cos(r.hd) * D.dir * 5 + (Math.random() - 0.5) * 5, vz: -Math.cos(r.hd) * 6 + Math.sin(r.hd) * D.dir * 5 + (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 5, c: C, s0: 0.5 + D.tier * 0.12 }); } if (r.star > 0) J.spark(r.x + (Math.random() - 0.5) * 2, r.y + Math.random() * 2.6, r.z + (Math.random() - 0.5) * 2, { c: col, g: 0, life: 0.5 }); }
  }
  // ---------------------------------------------------------------- cameras
  look(dt, sdt) {
    const C = this.camera, K = this.cam, me = this.me, J = this.J; if (this.fin?.cam(dt)) return; if (!me) return;
    if (this.t < GRID) {   // fly over the course, then down behind the grid
      const k = clamp((this.t - INTRO) / (GRID - INTRO), 0, 1), s = 120 - k * 150, p = this.T.at(s, 0), q = this.T.at(s - 60, 0); C.position.set(p.x - p.tz * 9 * (1 - k), p.y + 13 - k * 8, p.z + p.tx * 9 * (1 - k)); C.lookAt(q.x, q.y + 3, q.z); C.fov = 55; C.updateProjectionMatrix(); K.yaw = me.hd; K.y = 0; return;
    }
    const v = me.sp / this.top, D = me.drift, mode = K.mode, want = me.hd + (D ? D.dir * 0.15 : 0); K.yaw += angle(want - K.yaw) * Math.min(1, dt * (mode === 2 ? 14 : D ? 4.6 : 6.5)); if (me.spin > 0) K.yaw += 0; K.y += (0 - K.y) * Math.min(1, dt * 7); const fx = Math.sin(K.yaw), fz = Math.cos(K.yaw), bob = me.air ? 0 : Math.sin(me.m.phase * Math.PI * 2) * 0.05 * Math.min(1, v);
    K.roll = (K.roll || 0) + (((me.steer || 0) * 0.02 + (D ? D.dir * 0.045 : 0)) * (this.set.calm ? 0.4 : 1) - (K.roll || 0)) * Math.min(1, dt * 5); me.m.rider.visible = mode !== 2 || !!this.fin;
    if (mode === 2) { const y = me.hd + me.yaw * 0.5; C.position.set(me.x + Math.sin(y) * 0.05, me.y + 2.85 + bob * 1.4, me.z + Math.cos(y) * 0.05); _a.set(me.x + Math.sin(K.yaw) * 14, me.y + 2.1 + (me.vy || 0) * 0.08 + (me.slope || 0) * 9, me.z + Math.cos(K.yaw) * 14); C.lookAt(_a); }
    else { const dist = (mode ? 4.9 : 7.4) + v * 0.9 - J.pull + (me.boost ? 0.5 : 0), hgt = (mode ? 2.75 : 3.6) + K.y; _v.set(me.x - fx * dist, me.y + hgt + bob, me.z - fz * dist); if (me.dead > 0.85) _v.copy(K.pos); const g = this.ground(_v.x, _v.z) + 0.9; if (_v.y < g) _v.y = g; const jump = K.pos.distanceToSquared(_v) > 900 || !K.on; K.on = true; if (jump) K.pos.copy(_v); else { const a = Math.min(1, dt * 18); K.pos.x += (_v.x - K.pos.x) * a; K.pos.z += (_v.z - K.pos.z) * a; K.pos.y += (_v.y - K.pos.y) * Math.min(1, dt * 11); } C.position.copy(K.pos); _a.set(me.x + fx * 5.5, me.y + (mode ? 2 : 2.1) + (me.slope || 0) * 3, me.z + fz * 5.5); C.lookAt(_a); }
    C.rotateZ(-K.roll); K.fov += ((mode === 2 ? 74 : 63) + clamp(v - 0.5, 0, 0.8) * 15 + (me.boost ? 7 : 0) - K.fov) * Math.min(1, dt * 4); C.fov = K.fov + J.fov * (this.set.calm ? 0.4 : 1); C.updateProjectionMatrix(); J.applyCam(C); void sdt;
  }
  ground(x, z) { const N = this.T.nearest(x, z, this.camN ?? -1); this.camN = N.j; return this.T.height(x, z, N); }
  // ---------------------------------------------------------------- keys, pause, leaving
  key(c) {
    const B = this.C.B; if (this.replay) return this.fin.key(c); if (c === "KeyC" && !this.fin) { this.cam.mode = (this.cam.mode + 1) % 3; setRaceSet({ cam: this.cam.mode }); this.J.word(CAMS[this.cam.mode], "top", 900); }
    else if (c === "Escape" && performance.now() - (this.lockLost || -9e9) < 400) return; else if ((c === B.pause || c === "Escape") && !this.fin) this.setPaused(!this.menu); else if (c === B.menu && !this.fin) { if (performance.now() - (this.mAt || -9e9) < 1500) this.quit(); else { this.mAt = performance.now(); this.J.word(`Press ${this.keyNames.menu} again to leave`, "top", 1500); } }
  }
  setPaused(on) {
    if (this.over || this.t < GRID) return; this.menu = on; if (!this.C.touch) this.game.input.setWantLock(!on); this.paused = on && !this.o.net; const M = this.menuEl; M.hidden = !on; M.replaceChildren(); this.A.c?.[this.paused ? "suspend" : "resume"]?.(); if (!on) return;
    M.append(h("div", { class: "rx-card" }, h("h2", {}, this.o.net ? "Menu" : "Paused"), this.o.net ? h("p", {}, "The race goes on.") : null, h("button", { class: "btn start", onclick: () => this.setPaused(false) }, "Resume"), this.o.onAgain && !this.o.net ? h("button", { class: "btn", onclick: () => this.o.onAgain() }, "Restart") : null, this.o.format !== "tt" && !this.o.net ? h("button", { class: "btn", onclick: (e) => { this.o.bump = this.o.bump === false; setRaceSet({ bump: this.o.bump }); e.target.textContent = `Collisions: ${this.o.bump ? "on" : "off"}`; } }, `Collisions: ${this.o.bump === false ? "off" : "on"}`) : null, h("button", { class: "btn", onclick: () => this.quit() }, "Leave race")));
  }
  quit() { if (this.left) return; this.left = true; this.over = true; this.send({ k: "fin", id: this.o.me, t: 9999 }); this.o.onQuit(); }
  // ---------------------------------------------------------------- online
  holdNet(dt) { if (!this.hold) return; this.holdT += dt; if (this.o.host && (this.holdT > 14 || this.riders.every((r) => r.bot || r.gone || this.rdy.has(r.id)))) { this.hold = false; this.send({ k: "clk" }); } else if (this.holdT > 20) this.hold = false; }
  onNet(m) {
    if (m.k === "rdy") this.rdy.add(m.id); else if (m.k === "clk") this.hold = false;
    else if (m.k === "st") { for (const q of m.l || []) { const r = this.by(q[0]); if (!r || this.owns(r)) continue; const [, x, y, z, hd, yaw, sp, p, st, f, coins] = q; r.net = { x, y, z, hd, yaw, sp, p, age: 0.05 }; r.steer = st; r.coins = coins; r.drift = f & 3 ? { dir: f & 1 ? 1 : -1, t: 0, tier: (f >> 5) & 3 } : null; r.boost = f & 4 ? r.boost || { k: 1.2, t: 1 } : null; r.star = f & 8 ? 1 : 0; r.slow = f & 128 ? 1 : 0; r.airR = !!(f & 16); } }
    else if (m.k === "ev") { const r = this.by(m.id); if (!r || this.owns(r)) return; const d = { ...m.d }; if (d.from) d.from = this.by(d.from); if (m.n === "hit") r.spin = r.spin0 = 1.1; if (m.n === "fall") { r.dead = 1.5; } if (m.n === "drop") r.dead = 0; this.ev(m.n, r, d, true); }
    else if (m.k === "use") this.items.act(m); else if (m.k === "fin") { const r = this.by(m.id); if (!r || this.owns(r)) return; if (m.t > 9000) { this.lost(r); return; } r.pen = m.pen || 0; r.bestLap = m.bl || null; this.finish(r, m.t); this.fin?.refresh(); }
    else if (m.k === "res") { this.rows = m.rows.map((r) => ({ ...r, me: r.id === this.o.me })); for (const b of this.riders) if (b.bot) this.lost(b); this.fin?.refresh(); } else if (m.k === "leave") { const r = this.by(m.id); if (r) this.lost(r); if (this.o.hostId === m.id) for (const b of this.riders) if (b.bot) this.lost(b); }
  }
  lost(r) { if (r.done || r.gone || r.mine) return; r.gone = true; r.m.g.visible = false; this.fin?.refresh(); }
  follow(r, dt) {
    const N = r.net; N.age += dt; if (r.spin > 0) r.spin -= dt; if (r.dead > 0) { const b = r.dead; r.dead = Math.max(0.01, r.dead - dt); if (b > 0.85 && r.dead <= 0.85) { r.deadHide = false; r.m.play("respawn_drop", { hold: true }); } } const e = Math.min(N.age, 0.4), tx = N.x + Math.sin(N.hd) * N.sp * e, tz = N.z + Math.cos(N.hd) * N.sp * e, far = Math.hypot(tx - r.x, tz - r.z) > 14, k = far ? 1 : Math.min(1, dt * 11); r.x += (tx - r.x) * k; r.z += (tz - r.z) * k; r.hd += angle(N.hd - r.hd) * Math.min(1, dt * 12); r.yaw += ((N.yaw || 0) - r.yaw) * Math.min(1, dt * 10); r.sp += (N.sp - r.sp) * Math.min(1, dt * 8); r.prog = N.p + N.sp * e;
    r.N = this.T.nearest(r.x, r.z, r.N.j); r.surf = this.T.surface(r.x, r.z, r.N); const g = this.T.height(r.x, r.z, r.N), py = r.y; r.gy = g; if (r.airR) { r.air += dt; r.y += (N.y - r.y) * Math.min(1, dt * 10); r.vy = (r.y - py) / Math.max(dt, 0.001); } else { r.air = 0; r.vy = 0; r.y += (g - r.y) * Math.min(1, dt * 20); const ya = this.T.at(r.N.s + 2).y - this.T.at(r.N.s - 2).y; r.slope = ya / 4; }
  }
  // ---------------------------------------------------------------- results
  // final table: finished riders by time + penalties, the others by the time they would need at their pace
  table() {
    const rows = this.riders.map((r) => { const est = !r.done; return { id: r.id, name: r.name, me: r.mine, bot: !!r.bot, est, dnf: !!r.gone, t: r.gone ? 9999 : (r.done ? r.t : this.t + Math.max(0, this.total - r.prog) / (this.top * 0.86)) + r.pen, pen: r.pen, best: r.bestLap || null, i: r.i }; }).sort((a, b) => a.t - b.t); rows.forEach((r, i) => { r.place = i + 1; r.pts = r.dnf ? 0 : STAGE_PTS[i] || 0; }); const f = Math.min(...rows.map((r) => r.best || 1e9)); for (const r of rows) r.fastest = r.best === f && f < 1e9; return rows;
  }
  checkpoints() {   // two flags at each split of a rally stage
    if (this.o.format !== "rally") return null; const g = new THREE.Group(), pole = new THREE.CylinderGeometry(0.1, 0.14, 6, 6), flag = new THREE.PlaneGeometry(2.2, 1.3), mp = new THREE.MeshLambertMaterial({ color: "#8a5f3c" }), mf = new THREE.MeshLambertMaterial({ color: "#ffd23d", side: THREE.DoubleSide }); for (const k of [1, 2]) { const s = this.total * k / 3, o = this.T.at(s); this.world.decal(s - 0.6, s + 0.6, 0, o.w, "#ffd23d", 0.85); for (const e of [-1, 1]) { const p = this.T.at(s, e * (o.w + 1.1)), a = new THREE.Mesh(pole, mp), b = new THREE.Mesh(flag, mf); a.position.set(p.x, p.y + 2.6, p.z); b.position.set(p.x, p.y + 4.8, p.z); b.rotation.y = Math.atan2(p.tx, p.tz); b.translateX(e * -1.15); g.add(a, b); } } this.scene.add(g); return g;
  }
  resize(w, hh) { this.camera.aspect = w / hh; this.camera.updateProjectionMatrix(); }
  dispose() {
    if (this.dead) return; this.dead = true; if (this.fin && !this.left) try { this.o.onRows?.(this.rows || this.table()); } catch (e) { /* the next grid just keeps its order */ } this.game.input.onLockChange = null; this.game.input.setWantLock(false); document.removeEventListener("visibilitychange", this.hb); this.off?.(); this.C?.dispose(); this.A?.dispose(); this.fin?.dispose(); for (const r of this.riders || []) r.m?.dispose(); this.J?.dispose(); this.items?.dispose(); this.hud?.dispose(); this.world.dispose(); clearBakes();
  }
}
const A0 = (R, r, n, me) => R.A.play(n, { v: me ? 1 : 0.4 });
export { CAMS };
