// SBR: a Game view.
// Stages are free-route races: start line -> 3 checkpoints -> goal; you must pass every checkpoint in order, anything else goes
// (cut across the desert, take the trail, ford the shallows). Finishing order gives stage points (STAGE_PTS); a Grand Prix is the
// three stages back to back and the most points wins (how the Steel Ball Run itself is scored: stage placings -> points).
// Horse: W canter, hold Shift to gallop (drains stamina; at 0 the horse is spent and can only trot until it recovers), S slows,
// A/D steer, Space jumps (logs across the trail; tall things can't be jumped). Ground: trail fastest, rough ground / snow / water slower,
// steep slopes slow you uphill and are walls past a limit.
// Online: the lab lobby (lab.js) passes `net` = a relay room connection. Every client runs its own rider and sends {k:"st"} 15/s; the
// host also runs the bots and sends theirs. A rider who crosses the goal sends {k:"fin", id, t}; everyone builds the same results.
import * as THREE from "three";
import { binds } from "../keybinds.js";
import { typing } from "../input.js";
import { Terrain, STAGES } from "./terrain.js";
import { makeHorse, animateHorse, makeRider, poseRider, coatFor } from "./horse.js";
import { h } from "../ui.js";
import { SpeedFx } from "./speedfx.js";
import { getModel } from "../assets.js";
import { horseModel, riderModel, animateRealHorse } from "./models.js";

export const STAGE_PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const BOT_RIDERS = ["Gyro Zeppeli", "Johnny Joestar", "Diego Brando", "Hot Pants", "Pocoloco", "Sandman", "Mountain Tim", "Dot Haggar", "Norisuke IV", "Fritz von Stroheim"];
const CANTER = 14, GALLOP = 22, TROT = 8, WALK = 4, SPENT = 9;
// Steel Balls (owner 2026-12-12: "steel ball shuttles", and nothing you can spam): Q flings a spinning shuttle at the rider ahead.
// Anti-spam: you carry BALLS 2 (like Gyro); a thrown ball comes back after BALL_BACK 7 s; a rider who was just hit is immune for
// IMMUNE 4 s; a throw needs a target in front within BALL_RANGE 45 m (no blind throws). Dodge: be in the air (Space) when it arrives.
const BALLS = 2, BALL_BACK = 7, BALL_RANGE = 45, BALL_CONE = 0.45, BALL_SPEED = 20, IMMUNE = 4, BALL_STUN = 1.1;
// throw physics: a lob under BALL_G that lands on where the target WILL be (re-aimed every frame over the time left), with a
// spin curve sideways (the Golden Rotation); flight time grows with distance; a dodged ball flies on, bounces and rolls away
const BALL_G = 26, BALL_T0 = 0.42, BALL_TK = 1 / 40, BALL_CURVE = 3.2;

export class SbrRace {
  // opts: { game, stage, seed, players: [{id, name, look, bot, level}], me, net, host, onEnd(results), title }
  constructor(opts) {
    this.o = opts; this.game = opts.game;
    const scene = this.scene = new THREE.Scene();
    const T = this.T = new Terrain(opts.stage, opts.seed);
    const S = T.S;
    scene.background = new THREE.Color(S.sky[0]); scene.fog = new THREE.Fog(S.fog, 160, 900);
    const hemi = new THREE.HemisphereLight(S.sky[0], S.ground[1], 1.1); scene.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight("#fff1d6", 2.2); sun.position.set(80, 140, 40); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 400 }); scene.add(sun, sun.target);
    T.build(scene);
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 1600);
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camPitch = 0.28;
    // riders on the start line, 4 abreast
    const sd = T.startDir, side = new THREE.Vector3(sd.z, 0, -sd.x);
    this.riders = opts.players.map((pl, i) => {
      const row = Math.floor(i / 4), col = (i % 4) - 1.5;
      const x = T.start.x + side.x * col * 4 - sd.x * row * 6, z = T.start.z + side.z * col * 4 - sd.z * row * 6;
      // the real horses (owner's Valkyrie + Slow Dancer, both used: Gyro rides Valkyrie, Johnny Slow Dancer, everyone else alternates);
      // Gyro / Johnny bots ride as themselves (baked riding pose), the rest as game avatars
      const who = /gyro/i.test(pl.name) ? "gyro" : /johnny/i.test(pl.name) ? "johnny" : null;
      const horse = horseModel(who === "gyro" ? "valkyrie" : who === "johnny" ? "slowdancer" : i % 2 ? "valkyrie" : "slowdancer") || makeHorse(coatFor(i));
      const real = !!horse.userData.real, special = pl.bot && who && riderModel(who);
      const rider = special || makeRider(pl.look || {}, pl.color || "#e0b04a");
      if (special) rider.position.set(0, 1.72, 0.1);
      else { rider.position.set(0, real ? 1.08 : 1.45, real ? 0.05 : -0.05); rider.scale.setScalar(0.95); }
      horse.add(rider);
      const tag = nameTag(pl.name); tag.position.y = 3.4; horse.add(tag);
      scene.add(horse);
      return { ...pl, i, x, z, y: T.height(x, z), hd: Math.atan2(sd.x, sd.z), sp: 0, st: 1, spent: false, cp: 0, air: 0, vy: 0, done: false, t: 0,
        horse, rider, tag, balls: BALLS, back: [], immune: 0, prog: 0, stumble: 0, think: 0, tx: x, tz: z, lane: (Math.random() - 0.5) * 8, mine: pl.id === opts.me, net: { x, z, hd: Math.atan2(sd.x, sd.z), sp: 0, age: 0 } };   // age must start at 0: undefined made every remote rider NaN
    });
    this.me = this.riders.find((r) => r.mine); this.camYaw = this.me ? this.me.hd : 0;
    this.t = -4;   // countdown
    this.results = []; this.sendT = 0; this.over = false; this.shots = [];
    this.buildHud();
    if (opts.net) this.off = opts.net.on((m) => this.onNet(m));
    this.resize(innerWidth, innerHeight);
  }
  get bloomK() { return 0.15; }

  buildHud() {
    const ui = this.game.ui; this.game.clearUI?.();
    this.fx = new SpeedFx(this);
    this.hud = h("div", { class: "sbr-hud" }, this.fx.cv,
      h("div", { class: "sbr-top" }, h("b", { class: "sbr-pos" }, "-"), h("div", {}, h("div", { class: "sbr-stage" }, this.o.title || this.T.S.name), h("div", { class: "sbr-cp" }, ""))),
      h("canvas", { class: "sbr-map", width: 190, height: 190 }),
      h("div", { class: "sbr-bot" }, this.fx.dial, h("div", { class: "sbr-stam" }, h("i"), h("span", {}, "Stamina")),
        h("div", { class: "sbr-keys" }, "W ride · let go to glide · mouse / A D steer · hold SHIFT gallop · SPACE jump · P pause · M twice menu")),
      h("div", { class: "sbr-balls" }, h("div", { class: "sbr-bk" }, "Q"), h("div", { class: "sbr-bl" }, h("b", {}, "STEEL BALLS"), h("div", { class: "sbr-bi" }), h("small", {}, ""))),
      h("div", { class: "sbr-count" }, ""), h("div", { class: "sbr-res", hidden: true }));
    ui.append(this.hud);
    this.mapBg = this.drawMapBg();
    // P pauses (offline; online it only opens the menu), M twice leaves to the title, the Exit button opens the pause menu;
    // losing the mouse lock (Esc) pauses too, like a match
    this.hud.append(h("button", { class: "sbr-exit", onclick: () => this.setPaused(true) }, "Exit"),
      h("div", { class: "sbr-pause", hidden: true }, h("h2", {}, "Paused"), h("p", {}, "P resume · M twice back to menu"),
        h("div", { class: "row" }, h("button", { class: "btn start", onclick: () => this.setPaused(false) }, "Resume"),
          h("button", { class: "btn", onclick: () => this.quit() }, "Back to menu"))));
    const B = binds();
    this.esc = (e) => {
      if (this.over || e.repeat || typing(e)) return;
      if (e.code === B.pause) this.setPaused(!this.paused);
      else if (e.code === B.menu) { if (this.mAt && performance.now() - this.mAt < 1500) this.quit(); else { this.mAt = performance.now(); this.flash("Press M again to leave"); } }
    };
    addEventListener("keydown", this.esc);
    this.hud.append(h("div", { class: "sbr-lockhint", hidden: true }, "Click to lock the mouse"));
  }
  setPaused(on) {
    if (this.over) return;
    this.paused = !this.o.net && on;   // online races can't stop: the menu still opens
    this.menuOpen = on; this.hud.querySelector(".sbr-pause").hidden = !on;
    this.hud.querySelector(".sbr-pause h2").textContent = this.o.net ? "Menu (the race goes on)" : "Paused";
    this.game.input.setWantLock(!on);
  }
  quit() { if (this.quitting) return; this.quitting = true; if (this.o.net) this.o.net.send({ k: "fin", id: this.me.id, t: 9999 }); this.over = true; (this.o.onQuit || (() => this.game.goTitle()))(); }
  drawMapBg() {
    const c = document.createElement("canvas"); c.width = c.height = 190; const g = c.getContext("2d"), T = this.T, k = 190 / 1400;
    g.fillStyle = "rgba(20,14,10,.55)"; g.fillRect(0, 0, 190, 190);
    g.strokeStyle = "#e6c58a"; g.lineWidth = 2.5; g.beginPath();
    T.route.forEach(([x, z], i) => { const px = (x + 700) * k, pz = 190 - (z + 700) * k; i ? g.lineTo(px, pz) : g.moveTo(px, pz); }); g.stroke();
    g.fillStyle = "#7b4b2a"; for (const m of T.mesas) { g.beginPath(); g.arc((m.x + 700) * k, 190 - (m.z + 700) * k, m.r * k, 0, 7); g.fill(); }
    return c;
  }
  drawMap() {
    const cv = this.hud.querySelector(".sbr-map"), g = cv.getContext("2d"), k = 190 / 1400, P = (x, z) => [(x + 700) * k, 190 - (z + 700) * k];
    g.clearRect(0, 0, 190, 190); g.drawImage(this.mapBg, 0, 0);
    this.T.cps.forEach((c, i) => { const [x, y] = P(c.x, c.z); g.fillStyle = i === this.T.cps.length - 1 ? "#ffd23d" : i < (this.me?.cp || 0) ? "#5c8a5c" : "#7fd8ff"; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); });
    for (const r of this.riders) { const [x, y] = P(r.x, r.z); g.fillStyle = r.mine ? "#ff5a4a" : r.bot ? "#f4efe6" : "#8affb0"; g.beginPath(); g.arc(x, y, r.mine ? 4 : 3, 0, 7); g.fill(); }
  }

  // ---------------------------------------------------------------- simulation
  update(dt) {
    dt = Math.min(dt, 0.05);
    // owner: the mouse locks at the very start (first frame, before the countdown; setView disposes the old view AFTER our
    // constructor, and its cleanup used to free the mouse again). If the browser refuses (no recent click), any click locks it.
    const I = this.game.input;
    if (!this.lockInit) { this.lockInit = true; I.setWantLock(true);
      this.prevLock = I.onLockChange; I.onLockChange = this.lockFn = (on) => { if (!on && I.wantLock && !I.altHeld && !this.over) this.setPaused(true); }; }
    const lh = this.hud.querySelector(".sbr-lockhint"), showHint = !I.locked && !this.menuOpen && !this.over; if (lh.hidden === showHint) lh.hidden = !showHint;
    // the camera is locked to the mouse from the start (like a match): it orbits the horse, the horse turns toward where you look
    const L = this.game.input.takeLook();
    if (!this.paused) { this.camYaw -= L.dx * 0.0032; this.camPitch = THREE.MathUtils.clamp(this.camPitch + L.dy * 0.0025, -0.35, 0.9); }
    if (this.paused) { I.endTick(); this.updateCam(0); return; }
    this.t += dt;
    const go = this.t >= 0, cnt = this.hud.querySelector(".sbr-count");
    const c = this.t < 0 ? String(Math.ceil(-this.t)) : this.t < 1 ? "GO!" : "";
    if (cnt.textContent !== c) { cnt.textContent = c; cnt.classList.toggle("go", c === "GO!"); }
    for (const r of this.riders) {
      if (r.mine) this.ride(r, go && !r.done ? this.readInput() : null, dt);
      else if (r.bot && (!this.o.net || this.o.host)) this.ride(r, go && !r.done ? this.botInput(r, dt) : null, dt);
      else this.follow(r, dt);
      this.place(r, dt);
    }
    I.endTick();   // key presses last one frame: without this a single Q kept throwing for the whole race (and its messages hid every other one)
    this.collideRiders();
    this.tickBalls(dt);
    if (this.o.net && go) { this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 1 / 15; this.sendStates(); } }
    this.fx.update(dt); this.updateHud(); this.updateCam(dt);
    for (const [i, o] of (this.T.cpObjs || []).entries()) { o.ring.material.opacity = i === (this.me?.cp ?? -1) ? 0.55 + 0.35 * Math.sin(this.t * 6) : 0.3; }
  }
  readInput() {
    const I = this.game.input;
    const mouseSteer = Math.abs(Math.atan2(Math.sin(this.camYaw - this.me.hd), Math.cos(this.camYaw - this.me.hd))) > 0.02;
    return { steer: mouseSteer && (I.act("forward") || this.me.sp > 2) ? this.camYaw : null, fwd: I.act("forward"), back: I.act("back"), left: I.act("left"), right: I.act("right"), gallop: I.act("dash"), jump: I.act("jump"), ball: I.actPressed("skill") };
  }
  // the bots ride like the field in the manga: the trail mostly, a few cut corners; gallop while there's stamina to burn, ease off
  // to a canter before they're spent; they swerve around tall obstacles and jump the logs
  botInput(r, dt) {
    const T = this.T, lv = r.level ?? 0.8;
    r.think -= dt;
    if (r.think <= 0) {
      r.think = 0.25;
      const nextCp = T.cps[Math.min(r.cp, T.cps.length - 1)], rd = T.routeDist(r.x, r.z);
      const ahead = Math.min(nextCp.t, rd.t + 0.03 + lv * 0.015), p = T.curve.getPointAt(Math.min(1, ahead)), tg = T.curve.getTangentAt(Math.min(0.999, ahead));
      const dir = Math.hypot(nextCp.x - r.x, nextCp.z - r.z) < 60 ? nextCp : { x: p.x + tg.z * r.lane, z: p.z - tg.x * r.lane };
      r.tx = dir.x; r.tz = dir.z;
    }
    let want = Math.atan2(r.tx - r.x, r.tz - r.z);
    // swerve: a tall obstacle within 9 m in front
    for (const o of T.near(r.x, r.z)) {
      if (o.kind === "log") continue;
      const dx = o.x - r.x, dz = o.z - r.z, fwd = dx * Math.sin(r.hd) + dz * Math.cos(r.hd), lat = dx * Math.cos(r.hd) - dz * Math.sin(r.hd);
      if (fwd > 0 && fwd < 9 && Math.abs(lat) < o.r + 1.6) want += (lat > 0 ? -1 : 1) * 0.9;
    }
    let d = want - r.hd; d = Math.atan2(Math.sin(d), Math.cos(d));
    const logAhead = T.near(r.x, r.z).some((o) => o.kind === "log" && Math.hypot(o.x - r.x, o.z - r.z) < 4 + r.sp * 0.18);
    const keep = 0.25 + (1 - lv) * 0.3;
    r.galloping = r.galloping ? r.st > keep * 0.5 : r.st > keep + 0.25;
    // Steel Balls: Gyro throws at someone ahead now and then; everyone may jump an incoming ball if they see it (skill)
    const inc = this.shots.find((s) => s.to === r && s.eta < 0.35 && !s.seen?.has(r));
    let dodge = false; if (inc) { (inc.seen ||= new Set()).add(r); dodge = Math.random() < 0.15 + lv * 0.35; }
    // owner 2026-12-15: like in the anime, the other racers don't throw; the Steel Balls are Gyro's (players keep theirs)
    const ball = /gyro/i.test(r.name) && r.balls > 0 && this.t > 3 && Math.random() < dt * (0.15 + lv * 0.2) && !!this.ballTarget(r);
    return { fwd: true, back: false, left: d > 0.06, right: d < -0.06, gallop: r.galloping && Math.abs(d) < 0.5, jump: dodge || (logAhead && Math.random() < 0.3 + lv * 0.6), ball };
  }
  ride(r, inp, dt) {
    const T = this.T;
    let target = 0;
    if (inp) {
      if (r.spent && r.st > 0.3) r.spent = false;
      r.coast = !inp.fwd && !inp.back;   // owner: let go of W and the horse glides on, easing off slowly
      target = inp.back ? WALK : inp.fwd ? (inp.gallop && !r.spent ? GALLOP : CANTER) : r.sp;
      if (r.spent) target = Math.min(target, SPENT);
      const turn = (r.sp > 16 ? 1.15 : 1.7) * dt;
      if (inp.left) r.hd += turn; if (inp.right) r.hd -= turn;
      if (inp.steer != null) { const d = Math.atan2(Math.sin(inp.steer - r.hd), Math.cos(inp.steer - r.hd)); r.hd += THREE.MathUtils.clamp(d, -turn, turn); }
      if (inp.jump && !r.air) { r.air = 0.0001; r.vy = 6.2; }
      if (inp.ball && !r.done) this.throwBall(r);
      const gal = inp.fwd && inp.gallop && !r.spent && r.sp > CANTER - 1;
      r.st += gal ? -dt / 11 : r.sp > CANTER - 1 ? dt / 40 : dt / 9;
      if (r.st <= 0) { r.st = 0; r.spent = true; }
      r.st = Math.min(1, r.st);
    }
    // ground + slope
    const fx = Math.sin(r.hd), fz = Math.cos(r.hd);
    const slope = (T.height(r.x + fx * 2, r.z + fz * 2) - T.height(r.x, r.z)) / 2;
    let k = T.groundK(r.x, r.z) * (slope > 0 ? Math.max(0.35, 1 - slope * 1.6) : Math.min(1.12, 1 - slope * 0.4));
    if (r.stumble > 0) { r.stumble -= dt; k *= 0.35; }
    r.immune = Math.max(0, r.immune - dt);
    for (let i = r.back.length - 1; i >= 0; i--) if ((r.back[i] -= dt) <= 0) { r.back.splice(i, 1); r.balls = Math.min(BALLS, r.balls + 1); if (r.mine) this.flash("Steel Ball back"); }
    if (!(this.o.speedK > 0)) k *= r.bot ? 0.93 + (r.level ?? 0.8) * 0.09 : 1;
    const tv = target * k;
    // glide (owner, 2nd pass: "still unnoticeable, you lose too much speed when not shifting"): letting go of SHIFT or W never brakes.
    // Speed above what you ask for bleeds off slowly (0.45 m/s² on the trail, a bit more on rough ground / uphill); only S, obstacles,
    // balls and walls brake hard
    const brake = inp?.back || r.stumble > 0 || !inp;
    const easeOff = (0.45 + Math.max(0, 1 - k) * 3) * dt;
    if (inp && r.coast) r.sp = Math.max(0, Math.min(r.sp, GALLOP * Math.max(k, 0.6)) - easeOff);
    else r.sp += THREE.MathUtils.clamp(tv - r.sp, brake ? -12 * dt : -easeOff, 6 * dt);
    let nx = r.x + fx * r.sp * dt, nz = r.z + fz * r.sp * dt;
    // too steep (mesa walls, crags): you can't climb it
    if (T.height(nx, nz) - T.height(r.x, r.z) > 1.6 * Math.max(0.2, r.sp * dt) + 0.5) { nx = r.x; nz = r.z; r.sp *= 0.3; }
    // jumping
    if (r.air) { r.air += dt; r.vy -= 18 * dt; r.y += r.vy * dt; const gy = T.height(nx, nz); if (r.y <= gy && r.vy < 0) { r.air = 0; r.y = gy; } }
    else r.y = T.height(nx, nz);
    // obstacles: tall ones stop you, logs trip you unless you're in the air
    for (const o of T.near(nx, nz)) {
      if (o.kind === "log") {
        const dx = nx - o.x, dz = nz - o.z, along = dx * Math.sin(o.ang) + dz * Math.cos(o.ang), across = Math.abs(dx * Math.cos(o.ang) - dz * Math.sin(o.ang));
        if (Math.abs(along) < 0.8 && across < o.len / 2 && (!r.air || r.y - T.height(nx, nz) < o.hgt) && !r.logHit?.has(o)) { (r.logHit ||= new Set()).add(o); r.stumble = 0.9; r.sp *= 0.45; if (r.mine) this.flash("Tripped on a log! Jump them with Space"); }
        continue;
      }
      const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), min = o.r + 0.9;
      if (d < min) { nx = o.x + dx / (d || 1) * min; nz = o.z + dz / (d || 1) * min; r.sp *= 0.5; if (!r.stumble) r.stumble = 0.4; }
    }
    const lim = 690; r.x = THREE.MathUtils.clamp(nx, -lim, lim); r.z = THREE.MathUtils.clamp(nz, -lim, lim);
    this.checkpoint(r);
  }
  checkpoint(r) {
    if (r.done || this.t < 0) return;
    const T = this.T, cp = T.cps[r.cp];
    if (cp && Math.hypot(r.x - cp.x, r.z - cp.z) < cp.r) {
      r.cp++;
      if (r.cp >= T.cps.length) {
        r.done = true; r.t = this.t;
        if (r.mine || (r.bot && (!this.o.net || this.o.host))) { this.addResult(r.id, r.t); this.o.net?.send({ k: "fin", id: r.id, t: r.t }); }
        if (r.mine) { this.flash("FINISH!"); this.finish(false); }
      } else if (r.mine) this.flash(`Checkpoint ${r.cp} / ${T.cps.length - 1}`);
    }
    const rd = T.routeDist(r.x, r.z); r.prog = r.done ? 10 + (1 - r.t / 1e4) : r.cp + Math.min(rd.t, T.cps[Math.min(r.cp, T.cps.length - 1)].t) * 0.999;
  }
  addResult(id, t) { if (!this.results.some((x) => x.id === id)) { this.results.push({ id, t }); this.results.sort((a, b) => a.t - b.t); if (this.over) this.showResults(); } }
  follow(r, dt) {   // a remote rider: ease toward the last state
    const N = r.net; const a = Math.min(1, dt * 10);
    r.x += (N.x + Math.sin(N.hd) * N.sp * N.age - r.x) * a; r.z += (N.z + Math.cos(N.hd) * N.sp * N.age - r.z) * a;
    N.age = (N.age || 0) + dt;
    let d = N.hd - r.hd; d = Math.atan2(Math.sin(d), Math.cos(d)); r.hd += d * a; r.sp = N.sp; r.air = N.air; r.cp = N.cp ?? r.cp;
    r.y = r.air ? Math.max(this.T.height(r.x, r.z), r.y) : this.T.height(r.x, r.z); if (N.y != null && r.air) r.y = N.y;
    r.prog = N.prog ?? r.prog;
  }
  place(r, dt) {
    const g = r.horse; g.position.set(r.x, r.y, r.z); g.rotation.y = r.hd;
    // tilt with the ground
    const T = this.T, fx = Math.sin(r.hd), fz = Math.cos(r.hd);
    g.rotation.x = -Math.atan2(T.height(r.x + fx * 1.2, r.z + fz * 1.2) - T.height(r.x - fx * 1.2, r.z - fz * 1.2), 2.4) * (r.air ? 0 : 1);
    if (g.userData.real) animateRealHorse(g, dt, r.sp, r.air > 0); else animateHorse(g, dt, r.sp, r.air > 0);
    poseRider(r.rider, r.sp, this.t);
  }
  collideRiders() {
    const R = this.riders;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i], b = R[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > 0 && d < 1.6) { const p = (1.6 - d) / 2, ux = dx / d, uz = dz / d; if (!a.mine || !b.net) { a.x -= ux * p; a.z -= uz * p; } b.x += ux * p; b.z += uz * p; }
    }
  }

  // ---------------------------------------------------------------- Steel Balls
  ballTarget(r) {   // the nearest rider in front (within the cone and range), not finished, not immune
    let best = null, bd = BALL_RANGE;
    for (const q of this.riders) {
      if (q === r || q.done || q.gone || q.immune > 0) continue;
      const dx = q.x - r.x, dz = q.z - r.z, d = Math.hypot(dx, dz);
      if (d > bd || d < 2) continue;
      let a = Math.atan2(dx, dz) - r.hd; a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) < BALL_CONE) { best = q; bd = d; }
    }
    return best;
  }
  throwBall(r) {
    if (this.t < 0 || r.balls <= 0) { if (r.mine && r.balls <= 0) this.flash("No Steel Balls: they're coming back"); return; }
    const q = this.ballTarget(r); if (!q) { if (r.mine) this.flash("Nobody ahead to hit"); return; }
    r.balls--; r.back.push(BALL_BACK);
    this.spawnBall(r, q);
    if (this.o.net) this.o.net.send({ k: "sb", id: r.id, to: q.id });
  }
  spawnBall(r, q) {
    const g = new THREE.Group(), sh = getModel("shuttle"); sh.scale.setScalar(4.5); g.add(sh);
    // Golden Rectangle spin: two gold rings turning round the shuttle
    for (let i = 0; i < 2; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75 + i * 0.22, 0.045, 6, 32), new THREE.MeshBasicMaterial({ color: i ? "#ffe9a8" : "#ffd23d", transparent: true, opacity: 0.85 })); ring.rotation.x = Math.PI / 2 + i * 0.8; g.add(ring); }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ffd23d", transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.setScalar(2.4); g.add(glow);
    g.position.set(r.x, r.y + 2.2, r.z); this.scene.add(g);
    const d = Math.hypot(q.x - r.x, q.z - r.z), T = BALL_T0 + d * BALL_TK;
    this.shots.push({ from: r, to: q, g, t: 0, T, eta: T, p: g.position, v: new THREE.Vector3(), base: g.position.clone(), side: Math.random() < 0.5 ? -1 : 1 });
    if (r.mine || q.mine) this.flash(r.mine ? "Steel Ball!" : `${r.name} threw a Steel Ball: JUMP!`);
  }
  tickBalls(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], q = s.to;
      s.g.rotation.y += dt * 40; s.g.children[1].rotation.z += dt * 14; s.g.children[2].rotation.y += dt * 18;
      if ((s.tr = (s.tr || 0) - dt) <= 0) { s.tr = 0.025; this.trail(s.p); }
      if (s.loose) {   // missed: plain ballistics, bounces off the ground, fades
        s.v.y -= BALL_G * dt; s.base.addScaledVector(s.v, dt); const gy = this.T.height(s.base.x, s.base.z) + 0.5;
        if (s.base.y < gy) { s.base.y = gy; s.v.y = Math.abs(s.v.y) * 0.45; s.v.x *= 0.7; s.v.z *= 0.7; }
        s.p.copy(s.base); s.t += dt; if (s.t > 1.6) { this.scene.remove(s.g); this.shots.splice(i, 1); } continue;
      }
      s.t += dt; const tau = Math.max(0.0001, s.T - s.t); s.eta = tau;
      // guidance: velocity that lands on the target's predicted spot in the time left under gravity, then integrate
      const ax = q.x + Math.sin(q.hd) * q.sp * tau, az = q.z + Math.cos(q.hd) * q.sp * tau, ay = q.y + 1.5;
      s.v.set((ax - s.base.x) / tau, (ay - s.base.y) / tau + 0.5 * BALL_G * tau, (az - s.base.z) / tau);
      s.v.y -= BALL_G * dt; s.base.addScaledVector(s.v, dt);
      // spin curve: a sideways bulge that is zero at both ends
      const k = Math.sin(Math.PI * Math.min(1, s.t / s.T)) * BALL_CURVE * s.side, hl = Math.hypot(s.v.x, s.v.z) || 1;
      s.p.set(s.base.x + (s.v.z / hl) * k, s.base.y, s.base.z - (s.v.x / hl) * k);
      if (s.t < s.T) continue;
      // the victim's own client decides (the host for bots): in the air = dodged
      const owns = q.mine || (q.bot && (!this.o.net || this.o.host));
      const dodged = q.air > 0 || q.immune > 0;
      if (dodged || !owns) { s.loose = true; s.t = 0; s.v.multiplyScalar(0.8); } else { this.scene.remove(s.g); this.shots.splice(i, 1); this.ballBurst(s.p); }
      if (!owns) continue;
      this.ballResult(q, dodged, s.from);
      if (this.o.net) this.o.net.send({ k: "sbr", id: q.id, dodged, from: s.from.id });
    }
  }
  ballBurst(p) {   // impact: gold ring + flash where it struck
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.12, 6, 28), new THREE.MeshBasicMaterial({ color: "#ffd23d", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(p); m.lookAt(this.camera.position); this.scene.add(m);
    let life = 0; m.onBeforeRender = () => { life += 1 / 60; m.scale.setScalar(1 + life * 9); m.material.opacity = 1 - life / 0.4; if (life > 0.4) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } };
  }
  trail(p) {   // gold spin sparks left behind the ball
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 4, 16), new THREE.MeshBasicMaterial({ color: "#ffe08a", transparent: true, opacity: 0.7, depthWrite: false }));
    m.position.copy(p); m.rotation.set(Math.random() * 3, Math.random() * 3, 0); this.scene.add(m);
    let life = 0; m.onBeforeRender = () => { life += 1 / 60; m.material.opacity = 0.7 * (1 - life / 0.5); m.scale.setScalar(1 + life * 2); if (life > 0.5) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } };
  }
  ballResult(q, dodged, from) {
    if (!dodged) { q.stumble = Math.max(q.stumble, BALL_STUN); q.sp *= 0.4; q.immune = IMMUNE; }
    if (q.mine) this.flash(dodged ? "Dodged!" : `Hit by ${from?.name ? from.name + "'s" : "a"} Steel Ball!`);
    else if (from?.mine) this.flash(dodged ? `${q.name} dodged it` : `Hit ${q.name}!`);
  }

  // ---------------------------------------------------------------- online
  sendStates() {
    const net = this.o.net, q = (v) => Math.round(v * 100) / 100;
    for (const r of this.riders) if (r.mine || (r.bot && this.o.host)) net.send({ k: "st", id: r.id, x: q(r.x), z: q(r.z), y: q(r.y), hd: q(r.hd), sp: q(r.sp), air: r.air > 0 ? 1 : 0, cp: r.cp, prog: q(r.prog) });
  }
  onNet(m) {
    if (m.k === "st") { const r = this.riders.find((q) => q.id === m.id); if (r && !r.mine && !(r.bot && this.o.host)) { Object.assign(r.net, m); r.net.age = 0; } }
    else if (m.k === "fin") { const r = this.riders.find((q) => q.id === m.id); if (r) { r.done = true; r.t = m.t; } this.addResult(m.id, m.t); }
    else if (m.k === "sb") { const r = this.riders.find((q) => q.id === m.id), q = this.riders.find((x) => x.id === m.to); if (r && q) this.spawnBall(r, q); }
    else if (m.k === "sbr") { const q = this.riders.find((x) => x.id === m.id), f = this.riders.find((x) => x.id === m.from); if (q && !q.mine) this.ballResult(q, m.dodged, f); }
    else if (m.k === "leave") { const r = this.riders.find((q) => q.id === m.id); if (r && !r.done) { r.gone = true; r.tag.material.opacity = 0.3; } }
  }

  // ---------------------------------------------------------------- HUD + camera
  flash(t) { this.hud.querySelector(".sbr-flash")?.remove(); const f = h("div", { class: "sbr-flash" }, t); this.hud.append(f); setTimeout(() => f.remove(), 1400); }
  updateHud() {
    const me = this.me; if (!me) return;
    const order = [...this.riders].sort((a, b) => b.prog - a.prog), pos = order.indexOf(me) + 1;
    const H = this.hud, P = H.querySelector(".sbr-pos"); const pt = `${pos}${["th", "st", "nd", "rd"][pos % 10 > 3 || Math.floor(pos / 10) === 1 ? 0 : pos % 10]}`;
    if (P.textContent !== pt + " / " + this.riders.length) P.textContent = pt + " / " + this.riders.length;
    const cp = this.T.cps[Math.min(me.cp, this.T.cps.length - 1)], dist = Math.round(Math.hypot(cp.x - me.x, cp.z - me.z));
    const ct = me.done ? "Finished" : `${me.cp === this.T.cps.length - 1 ? "GOAL" : "Checkpoint " + (me.cp + 1)} · ${dist} m · ${fmt(Math.max(0, this.t))}`;
    const C = H.querySelector(".sbr-cp"); if (C.textContent !== ct) C.textContent = ct;
    // Steel Balls: big panel bottom right, one ball per charge (refilling ones show a ring filling up)
    const B = H.querySelector(".sbr-balls"), bi = B.querySelector(".sbr-bi"), backs = [...me.back].sort((a, b) => a - b);
    if (bi.children.length !== BALLS) { bi.innerHTML = ""; for (let i = 0; i < BALLS; i++) bi.append(h("i")); }
    [...bi.children].forEach((el, i) => { const ready = i < me.balls, f = ready ? 1 : 1 - (backs[i - me.balls] ?? BALL_BACK) / BALL_BACK; el.className = ready ? "on" : ""; el.style.setProperty("--f", f.toFixed(3)); });
    B.classList.toggle("empty", me.balls === 0); B.classList.toggle("aim", me.balls > 0 && !!this.ballTarget(me));
    const sm = me.immune > 0 ? "Immune to Steel Balls" : me.balls === 0 ? `Next ball in ${Math.ceil(backs[0] ?? 0)}s` : this.ballTarget(me) ? "Target in range: press Q" : "No rider ahead in range";
    const S2 = B.querySelector("small"); if (S2.textContent !== sm) S2.textContent = sm;
    const st = H.querySelector(".sbr-stam"); st.firstChild.style.width = me.st * 100 + "%"; st.classList.toggle("spent", me.spent); st.lastChild.textContent = me.spent ? "Spent: let it breathe" : "Stamina";
    this.drawMap();
  }
  updateCam(dt) {
    const r = this.me || this.riders[0];
    if (this.camYaw == null || !this.me) this.camYaw = r.hd;
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), D = 7 + (this.pull = (this.pull || 0) + (this.fx.pull - (this.pull || 0)) * (1 - Math.exp(-dt * 5))), cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const want = new THREE.Vector3(r.x - fx * D * cp, r.y + 2.2 + D * sp, r.z - fz * D * cp);
    want.y = Math.max(want.y, this.T.height(want.x, want.z) + 1.5);
    const a = 1 - Math.exp(-dt * 5);
    if (!this.camInit) { this.camPos.copy(want); this.camInit = true; } else this.camPos.lerp(want, 1 - Math.exp(-dt * 14));
    this.camLook.lerp(new THREE.Vector3(r.x + fx * 6, r.y + 1.8, r.z + fz * 6), a * 1.4 > 1 ? 1 : a * 1.4);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    this.camera.fov = 62 + Math.min(1, r.sp / GALLOP) * 12 + (this.fovK = (this.fovK || 0) + (this.fx.fov - (this.fovK || 0)) * (1 - Math.exp(-dt * 6))); this.camera.updateProjectionMatrix();
    for (const q of this.riders) { const d = this.camera.position.distanceTo(q.horse.position); q.tag.visible = !q.mine && d > 7; q.tag.material.opacity = Math.min(1, (d - 7) / 6) * (q.gone ? 0.3 : 1); }
    this.T.sky?.position.set(this.camPos.x, 0, this.camPos.z);
    this.sun.position.set(r.x + 80, r.y + 140, r.z + 40); this.sun.target.position.set(r.x, r.y, r.z);
  }

  // ---------------------------------------------------------------- end
  finish(left) {
    if (this.over) return; this.over = true; this.left = left; this.game.input.setWantLock(false);
    if (left && this.o.net) this.o.net.send({ k: "fin", id: this.me.id, t: 9999 });
    // offline: the bots still racing are finished by projecting their pace (so the table fills at once)
    if (!this.o.net) for (const r of this.riders) if (!r.done && r.bot) { const left2 = Math.max(0.05, 4 - r.prog); r.t = this.t + left2 * 26 / Math.max(0.6, (r.level ?? 0.8)); this.addResult(r.id, r.t); r.done = true; }
    this.showResults();
  }
  showResults() {
    const box = this.hud.querySelector(".sbr-res"); box.hidden = false; box.innerHTML = "";
    const name = (id) => this.riders.find((r) => r.id === id)?.name || "?";
    const pts = (i) => STAGE_PTS[i] || 0;
    box.append(h("h2", {}, this.left ? "You left the stage" : "Stage results"),
      h("div", { class: "sbr-table" }, ...this.results.map((x, i) => h("div", { class: "sbr-row" + (x.id === this.me?.id ? " me" : "") },
        h("b", {}, String(i + 1)), h("span", {}, name(x.id)), h("em", {}, x.t >= 9999 ? "DNF" : fmt(x.t)), h("i", {}, x.t >= 9999 ? "0" : "+" + pts(i))))),
      h("div", { class: "row" }, h("button", { class: "btn start", onclick: () => this.o.onEnd?.(this.standing()) }, this.o.nextLabel || "Continue")));
  }
  standing() { return this.results.map((x, i) => ({ id: x.id, name: this.riders.find((r) => r.id === x.id)?.name, t: x.t, pts: x.t >= 9999 ? 0 : STAGE_PTS[i] || 0 })); }

  resize(w, h2) { this.camera.aspect = w / h2; this.camera.updateProjectionMatrix(); }
  dispose() {
    removeEventListener("keydown", this.esc); this.off?.(); this.fx.dispose(); this.hud?.remove(); const I2 = this.game.input; if (I2.onLockChange === this.lockFn) { I2.onLockChange = this.prevLock || null; I2.setWantLock(false); }
    this.scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material || [])) { if (m.map !== _glow) m.map?.dispose?.(); m.dispose?.(); } });
  }
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}.${Math.floor((s % 1) * 10)}`;
function nameTag(name) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 48; const g = c.getContext("2d");
  g.font = "bold 26px sans-serif"; g.textAlign = "center"; g.fillStyle = "rgba(20,14,10,.6)"; g.fillRect(0, 6, 256, 36);
  g.fillStyle = "#fff"; g.fillText(name, 128, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.scale.set(3.2, 0.6, 1); return s;
}
let _glow = null;
function glowTex() {
  if (_glow) return _glow;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "#fff"); gr.addColorStop(0.4, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (_glow = new THREE.CanvasTexture(c));
}
