import * as THREE from "three";
import { makeAvatar, makeRacket, toonRamp, outlineMaterial } from "./assets.js";
import { CU } from "./cupidracket.js";
import { racketStats, derive, jukeFor, RACKET } from "./rackets.js";
import { Rig, poseAthlete } from "./anim.js";
import { armorUp } from "./skillfx.js";
import { attachBossModel, attachStand, attachForm, attachSwords, formId, formFor, hasBossModel } from "./bossmodel.js";
import { AWAKEN, SKILL } from "./skills.js";
import { bossDef } from "./bosses.js";
import { FLAGS } from "./flags.js";
import { upd } from "./flags.js";
import { XM } from "./awabil.js";

const GRAV = 24;            // player gravity (snappier than the shuttle)
const CAP_HALF = 0.5, CAP_R = 0.32, CAP_Y = CAP_HALF + CAP_R; // capsule centre height above feet
const SWING_ACTIVE = 0.17;  // s the racket can connect after release
const TAP = 0.14;           // presses shorter than this are plain (uncharged) swings

// Arm pitch angles (rad) about the shoulder's x axis. Idle = racket forward/down, charge = cocked back overhead.
const ARM_IDLE = 5.35, ARM_BACK = 2.55, ARM_FOLLOW = 6.15;
// charge tiers (Mario Kart drift-spark style): blue -> orange -> pink, each one announced with sparks + a rising ding
export const TIER_COLORS = ["#ffffff", "#7fd8ff", "#ffb347", "#ff6bd5"];
export const chargeTier = (c) => (c >= 1 ? 3 : c >= 0.66 ? 2 : c >= 0.33 ? 1 : 0);

export const TEAM_COLORS = ["#3d8bff", "#ff4d6d"];

// racket in the HandR bone: the bone's +Y runs from the wrist to the fingertips, so the handle simply continues the arm
// The Wall (owner: "an actual stone wall"): the avatar's body is swapped for a brick wall the size of a player, with stone arms
// and legs on the same bones, so it runs, jumps and swings like any bot (the racket stays for the hit maths, invisible).
// Pieces are built in world space at the rest pose and attached to their bones (Object3D.attach keeps the world transform).
function stoneWall(av) {
  av.updateMatrixWorld(true);
  av.traverse((o) => { if (o.isMesh || o.isSkinnedMesh) o.visible = false; });
  const B = (n) => av.getObjectByName(n), at = (n) => B(n).getWorldPosition(new THREE.Vector3());
  const toon = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp() });
  const stones = ["#a89a86", "#9a8c78", "#b5a892", "#8f8170"].map(toon), mortar = toon("#5e554a"), moss = toon("#6f8a4a");
  const box = (w, h, d, mat, x, y, z, bone) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const o = new THREE.Mesh(m.geometry, outlineMaterial()); o.userData.outline = true; m.add(o);
    m.position.set(x, y, z); m.castShadow = true; B(bone).attach(m); return m;
  };
  // the wall: bricks in offset rows from the hips to head height, on the chest so it leans into swings
  const top = 1.62 * av.scale.y, bot = at("Hips").y - 0.05, W = 0.95, D = 0.34, rows = 6, rh = (top - bot) / rows;
  box(W - 0.04, top - bot - 0.02, D - 0.06, mortar, 0, (top + bot) / 2, 0, "Chest");
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 0.5 : 0, n = 3, bw = W / n, y = bot + rh * (r + 0.5);
    for (let i = -1; i <= n; i++) {
      const x0 = Math.max(-W / 2, (i - off) * bw - W / 2), x1 = Math.min(W / 2, (i + 1 - off) * bw - W / 2);
      if (x1 - x0 < 0.05) continue;
      box(x1 - x0 - 0.025, rh - 0.025, D, stones[(r * 3 + i + 8) % 4], (x0 + x1) / 2, y, 0, "Chest");
    }
  }
  box(W * 0.5, 0.05, D * 1.04, moss, -0.12, top - 0.01, 0, "Chest");                                    // a bit of moss on top
  for (const s of [-1, 1]) box(0.07, 0.1, 0.03, toon("#1e1a16"), s * 0.15, top - rh * 1.4, D / 2 + 0.005, "Chest");   // two little eyes
  // stone limbs along the arm / leg bones
  const limb = (a, b, t, bone) => {
    const A = at(a), Bp = b ? at(b) : A.clone().add(new THREE.Vector3(0, -0.12, 0)), L = A.distanceTo(Bp);
    const m = new THREE.Mesh(new THREE.BoxGeometry(t, L + t * 0.4, t), stones[Math.floor(L * 100) % 4]);
    const o = new THREE.Mesh(m.geometry, outlineMaterial()); o.userData.outline = true; m.add(o);
    m.position.copy(A).add(Bp).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bp.clone().sub(A).normalize());
    m.castShadow = true; B(bone).attach(m);
  };
  for (const s of ["L", "R"]) {
    limb("Arm" + s, "Forearm" + s, 0.13, "Arm" + s); limb("Forearm" + s, "Hand" + s, 0.12, "Forearm" + s); limb("Hand" + s, null, 0.15, "Hand" + s);
    limb("Leg" + s, "Shin" + s, 0.17, "Leg" + s); limb("Shin" + s, "Foot" + s, 0.15, "Shin" + s);
    const f = at("Foot" + s); box(0.2, 0.1, 0.28, stones[3], f.x, Math.max(0.05, f.y - 0.04), f.z + 0.05, "Foot" + s);
  }
  return true;
}

export function mountRacket(r) {
  // rot: polearms cross the fist (shaft upright, blade up) instead of pointing along the fingers; grip: held up the shaft, not by the butt
  r.rotation.set(...(r.userData.rot || [0, Math.PI / 2, 0])); r.position.set(0, 0.02, 0); r.scale.setScalar(1.3);
  if (r.userData.grip) r.translateY(-r.userData.grip * 1.3);
  r.userData.base = r.position.clone();
  return r;
}

// lift a model's colors with self-light (emissive = its own color / texture), so it reads against dark arenas
function brighten(root, k = 0.55) {
  root.traverse((o) => {
    if (!o.isMesh || o.userData.outline) return;
    const conv = (m) => {
      if (!m || !m.emissive || m.userData?.bright) return m;
      const c = m.clone(); c.userData = { ...m.userData, bright: true };
      c.emissive.copy(m.color || new THREE.Color("#fff")).multiplyScalar(k); c.emissiveMap = m.map || null; c.emissiveIntensity = 1;
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
}

const NEG_SLUMP = 1.3, NEG_DUR = 3, NEG_SLUMP_END = NEG_DUR - NEG_SLUMP;   // Negative Hollow: slump, then slow (keep NEG_DUR = DEBUFF.negative.dur)

export class Player {
  constructor(match, { id, name, team, racket = "practice", rank = 0, kind = "local", slot = 0, look = null, skill = "", boss = null, wall = false, mul = null, omni = null, awk = 0, noAwaken = false, fv = 0, model = null, size = 1, hands = null }) {
    this.match = match; this.id = id; this.name = name; this.team = team; this.kind = kind; this.slot = slot;
    this.side = team === 0 ? -1 : 1; // which half of the court (sign of x)
    this.wall = !!wall;               // The Wall (bot): returns everything, never smashes (match.wallSave / computeShot)
    this.boss = boss;                 // "ironclad": smashes only (match.computeShot), bigger, armored
    // mul: stat multipliers from Simulation modes / crisis modifiers (modes.js), applied last in refreshD:
    //   { move, reach, shot, jump, chargeTime, dashCd, cd (technique cooldown) }. omni: a list of techniques it rotates through
    this.mul = mul || null; this.omni = omni || null;
    this.formVar = fv | 0;   // which transformation look (bossmodel.formVariants) this player picked
    this.skill = skill || ""; this.awk = awk || 0; this.noAwaken = !!noAwaken; this.skillCd = 0; this.buffs = {}; this.arm = {};   // skills.js: cooldown, timed buffs {id: s left}, next-shot effects
    this.setRacket(racket, rank);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.prevPos = new THREE.Vector3();
    this.dashVel = new THREE.Vector3(); this.dashT = 0; this.dashCd = 0; this.airDash = false;
    this.onGround = true; this.facing = new THREE.Vector3(-this.side, 0, 0);
    this.swing = { st: "idle", t: 0, charge: 0, power: 0, hit: false };
    this.prevSwing = false; this.locked = false; this.animT = Math.random() * 10; this.armA = ARM_IDLE;
    this.lastInput = { mx: 0, mz: 0 };
    this.tier = 0; this.squash = 0; this.squashV = 0; this.wasGround = true; this.airT = 0; this.sparkAcc = 0;

    // physics body: kinematic capsule driven by Rapier's character controller
    const R = match.RAPIER, w = match.world;
    this.body = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, CAP_Y, 0));
    this.collider = w.createCollider(R.ColliderDesc.capsule(CAP_HALF, CAP_R), this.body);
    this.cc = w.createCharacterController(0.02);
    this.cc.setUp({ x: 0, y: 1, z: 0 });
    this.cc.enableSnapToGround(0.2);
    this.cc.setApplyImpulsesToDynamicBodies(false);

    // visuals
    this.root = new THREE.Group();
    this.avatar = makeAvatar(look, TEAM_COLORS[team]);
    this.titanK = 1;   // Attack Titan form: the avatar grows (render)
    const B = boss ? bossDef(boss) : null;
    if (B) { if (B.armor) this.armor = armorUp(this.avatar); this.avatar.scale.multiplyScalar(B.scale); }   // bosses tower over everyone
    this.root.add(this.avatar);
    this.avatarBase = this.avatar.scale.clone();
    this.rig = new Rig(this.avatar);          // skeleton: arms/forearms/hands, legs/shins/feet, spine (anim.js)
    this.hand = this.avatar.getObjectByName("HandR");
    this.hands = B?.hands || hands || null;   // bosses that fight without a weapon (fists / stand / finger beam): the racket stays, invisible
    this.attachRacket();
    if (boss) this.custom = attachBossModel(this, boss, { still: B.still });   // a real model for this boss, if there is one (bossmodel.js)
    // a non-boss player with its own model and size (Endless: Mahoraga, true to size like the bosses)
    if (!boss && model) { this.avatar.scale.multiplyScalar(size); this.avatarBase = this.avatar.scale.clone(); this.custom = attachBossModel(this, model); }
    if (B?.stand) this.stand = attachStand(this, B.stand);                      // DIO's The World
    if (B?.arena === "cyber") brighten(this.avatar);   // he stood out too little against the night city: self-lit so he always reads
    // team ring on the floor (the scarf is optional now, so this is what always shows the team)
    this.teamRing = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 40),
      new THREE.MeshBasicMaterial({ color: TEAM_COLORS[team], transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    this.teamRing.rotation.x = -Math.PI / 2; this.teamRing.renderOrder = 4; this.root.add(this.teamRing);
    match.scene.add(this.root);
  }

  setRacket(id, rank = 0) {
    this.racketId = id; this.rank = rank || 0; this.stats = racketStats(id, this.rank); for (const k in this.stats) this.stats[k] = Math.max(1, this.stats[k] + (this.statOff || 0)); this.d0 = derive(this.stats); this.juke = jukeFor(id, this.rank);
    if (this.boss) {
      // on a bigger court (3-4 players vs Ironclad) he covers the extra ground: faster and longer-armed in step with it
      const ck = this.match.courtK || 1;
      this.d0.jump *= 1.12; this.d0.reach *= 1.1 * (1 + (ck - 1) * 0.6); this.d0.move *= ck; this.d0.dashSpeed *= ck;
    }
    if (this.wall) { this.d0.reach *= 1.3; this.d0.move *= 1.25; }
    this.refreshD();
    if (this.hand) this.attachRacket();
  }
  // every stat up / down for the rest of the game (Cupidium: Steal Your Heart); the racket model is left alone
  addStats(k) { if (!k) return; this.statOff = (this.statOff || 0) + k; const hand = this.hand; this.hand = null; this.setRacket(this.racketId, this.rank); this.hand = hand; }
  // gameplay numbers = racket numbers changed by active skill buffs (Second Wind, Iron Wall, Flow State, Meteor Drive, Lightning Step, Frozen)
  refreshD() {
    const d = { ...this.d0 }, b = this.buffs || {};
    if (RACKET[this.racketId]?.perk?.id === "lash") d.reach *= 1.1;   // Lucy's Monowire
    if (RACKET[this.racketId]?.perk?.id === "piston") d.shot *= 1.04;   // Gorilla Arms
    if (b.hacked) { d.move *= 0.7; d.reach *= 0.85; }                   // Quickhack: Short Circuit (Rally Pass technique)
    if (b.wind) d.move *= 1.25;
    if (b.wall) d.reach *= 1.5;
    if (b.flow) { d.reach *= 1.35; d.chargeTime *= 0.5; }
    if (b.meteor) d.jump *= 1.22;   // apex height ~1.5x
    if (b.bolt) { d.move *= 1.1; d.dashSpeed *= 1.3; d.dashCd *= 0.12; }
    if (b.frozen) { d.move *= 0.55; d.jump *= 0.8; d.dashCd *= 2; }   // Frost Lock (another player's skill)
    if (b.rubber) d.reach *= 2;
    if (b.wheel) { d.reach *= 1.2; d.move *= 1.1; }                     // Mahoraga: Dharma Wheel (Endless)
    if (b.asura) { d.reach *= 1.4; d.shot *= 1.12; }                    // Zoro: Nine Sword Style Asura (PERFECT contacts: match.computeShot)
    if (b.demon) { d.move *= 1.2; d.jump *= 1.15; d.reach *= 1.15; d.shot *= 1.1; }
    if (b.pressed) { d.move *= 0.15; d.jump *= 0.5; d.dashCd *= 4; }   // King's Pressure
    if (b.domain) { d.reach *= 0.7; d.chargeTime *= 1.6; }            // Domain Expansion
    if (b.confiscated) d.reach *= 0.85;                                 // Deadly Sentencing (Higuruma)
    if (b.gummed) { d.move *= 0.65; d.dashCd *= 1.5; }                  // Bungee Gum (Hisoka)
    if (b.infinity) d.reach *= 1.6;                                     // Infinity (Gojo)
    if (b.scorched) d.move *= 0.65;
    if (b.rooted) { d.move *= 0.75; d.dashCd *= 4; }                    // Plant Magic: Thorny Bind
    if (b.cleaved) { d.move *= 0.8; d.reach *= 0.8; }                   // Sukuna: Cleave & Dismantle
    if (b.valkyrie) { d.reach *= 1.3; d.move *= 1.15; }                 // Water Magic: Valkyrie Armor
    if (b.zephyr) { d.move *= 1.2; d.jump *= 1.12; d.dashCd *= 0.5; }   // Wind Magic: Spirit of Zephyr
    if (b.timestop) { d.move *= 0.3; d.jump *= 0.5; d.dashCd *= 2.5; }  // DIO: The World (owner: a full freeze was a free point; now heavy, not stuck)
    if (b.quaked) { d.move *= 0.5; d.jump *= 0.4; d.dashCd *= 3; }      // Whitebeard: Gura Gura no Mi
    if (b.decayed) { d.reach *= 0.75; d.shot *= 0.85; }                 // Shigaraki: Decay
    if (b.trampled) { d.move *= 0.6; d.dashCd *= 3; }                   // Founding Titan: The Rumbling
    if (b.susanoo) { d.reach *= 1.5; d.shot *= 1.12; }                  // Madara: Susanoo
    if (b.compass) { d.move *= 1.25; d.reach *= 1.2; d.chargeTime *= 0.5; }   // Akaza: Compass Needle
    if (b.titan) { d.reach *= 1.6; d.jump *= 1.15; d.shot *= 1.1; d.move *= 0.9; }   // Attack Titan form
    if (b.armored) { d.reach *= 1.25; d.shot *= 1.1; }                  // Armored Titan
    // Perona: Negative Hollow (owner: "barely does anything, I can't see the difference"): now 3 s. The first NEG_SLUMP s they
    // collapse on all fours in despair (can't move, jump, dash, and barely reach), then they drag themselves up 60% slower
    if (b.negative > NEG_SLUMP_END) { d.move *= 0.05; d.jump = 0; d.dashCd *= 20; d.reach *= 0.5; d.chargeTime *= 3; }
    else if (b.negative) { d.move *= 0.4; d.jump *= 0.25; d.dashCd *= 8; d.chargeTime *= 2; }
    if (b.berserk) { d.shot *= 1.15; d.reach *= 1.1; d.jump *= 1.12; }  // Berserk implant (Rally Pass)
    // awakening abilities (awabil.js): zones and awakening effects
    if (b.zslow) d.move *= 0.6;
    if (b.dilated) { d.move *= 0.75; d.shot *= 0.85; }                 // Event Horizon R5: Schwarzschild Throne (foes)
    if (b.spent) d.move *= 0.7;                                         // ...and its owner afterwards
    if (b.thorned) d.move *= CU.SLOW;                                  // Cupidium: thorn rose / Thorned Kiss
    if (b.bloomrush) d.move *= CU.RUSH_K;                               // Cupidium: Full Bloom (the holder's team)
    if (b.cubound) { d.move = 0; d.jump = 0; }                          // ...and whoever stood on a rose
    if (this.cuBig) d.reach *= this.cuBig;                              // Cupid's Arrow: the head looks CU.BIG times as big, reach only grows this much (owner: x3 was way too strong)
    if (b.zcut) { d.shot *= 0.8; d.move *= 0.85; }
    if (b.cracked) d.shot *= 0.9;
    if (b.fainted) { d.move *= 0.05; d.jump = 0; d.reach *= 0.4; d.dashCd *= 20; }
    const aw = b.awaken && AWAKEN[this.skill];                          // Awakening (match.awaken)
    if (aw) for (const k in aw.m) d[k] *= aw.m[k];
    const xm = b.awaken && upd("dom") && XM[this.skill]; if (xm) for (const k in xm) d[k] *= xm[k];
    if (this.mul) for (const k in this.mul) if (k in d) d[k] *= this.mul[k];
    this.d = d;
  }
  // tick buff timers (sim time); returns true if one ran out
  tickBuffs(dt) {
    let ch = false;
    this.skillCd = Math.max(0, this.skillCd - dt);
    const negWas = this.buffs.negative > NEG_SLUMP_END;
    for (const k in this.buffs) { this.buffs[k] -= dt; if (this.buffs[k] <= 0) { delete this.buffs[k]; if (k === "meteor") delete this.arm.meteor; ch = true; } }
    if (negWas && !(this.buffs.negative > NEG_SLUMP_END)) ch = true;   // Negative Hollow: the slump ends
    if (ch) this.refreshD();
    return ch;
  }

  attachRacket(model) {
    if (this.racketObj) this.racketObj.parent?.remove(this.racketObj);
    this.racketObj = makeRacket(this.racketId, model);
    this.racketModel = model || null;
    mountRacket(this.racketObj);
    this.hand.add(this.racketObj);
    this.accent = this.racketObj.userData.accent;
    if (this.hands) { this.racketObj.visible = false; this.accent = new THREE.Color(this.boss ? bossDef(this.boss).color : "#f2e2b0"); }
    if (this.wall) { this.racketObj.visible = false; this.accent = new THREE.Color("#c9b99a"); if (!this.stone) this.stone = stoneWall(this.avatar); }
  }

  place(x, z) {
    this.pos.set(x, 0, z); this.prevPos.copy(this.pos); this.vel.set(0, 0, 0); this.dashVel.set(0, 0, 0); this.dashT = 0;
    this.body.setTranslation({ x, y: CAP_Y, z }, true);
    this.body.setNextKinematicTranslation({ x, y: CAP_Y, z });
    this.swing = { st: "idle", t: 0, charge: 0, power: 0, hit: false };
  }

  // where the racket meets the shuttle
  hitCenter(out = new THREE.Vector3()) {
    const f = this.facing;
    return out.set(this.pos.x + f.x * 0.45 - f.z * 0.2, this.pos.y + 1.25, this.pos.z + f.z * 0.45 + f.x * 0.2);
  }

  // input: {mx, mz (world dir, len<=1), jump, dash, swing(bool held), aim:[x,z]}
  update(dt, input) {
    this.prevPos.copy(this.pos);
    this.lastInput = input;
    const d = this.d, sw = this.swing;
    // --- swing state machine
    const held = !!input.swing;
    // a click during the recovery is remembered briefly, so a quick tap is never swallowed
    this.tapBuf = input.tap ? 0.3 : Math.max(0, (this.tapBuf || 0) - dt);
    if (sw.st === "idle" && (held || this.tapBuf > 0)) { sw.st = "charge"; sw.t = 0; sw.charge = 0; sw.tapOnly = !held; this.tapBuf = 0; }
    if (sw.st === "charge") {
      sw.t += dt; sw.charge = Math.min(1, sw.t / d.chargeTime);
      // assist: if you're still holding when the shuttle reaches your racket, swing anyway with the charge you have
      const assist = held && input.assist && this.match.shuttleAtRacket(this);
      if (!held || sw.tapOnly || assist) { sw.st = "swing"; sw.power = sw.t < TAP ? 0 : Math.min(sw.charge, input.maxPower ?? 1); sw.t = 0; sw.hit = false; sw.tapOnly = false; this.match.onSwing(this); this.match.tryHit(this); }
    } else if (sw.st === "swing") {
      sw.t += dt;
      if (!sw.hit) this.match.tryHit(this);
      if (sw.t > SWING_ACTIVE) { sw.st = "recover"; sw.t = 0; }
    } else if (sw.st === "recover") {
      sw.t += dt; if (sw.t > d.recover) { sw.st = "idle"; sw.t = 0; }
    }
    this.prevSwing = held;

    // --- movement
    let mx = input.mx || 0, mz = input.mz || 0;
    const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    const stuck = this.locked || this.buffs.cubound > 0;   // (rooted by a rose: the swing above still works)
    if (stuck) { mx = 0; mz = 0; if (this.buffs.cubound) { this.dashVel.set(0, 0, 0); this.dashT = 0; } }
    const sp = d.move * (sw.st === "charge" ? 0.72 : 1) * (this.match.cupid?.moveK(this, mx, mz) ?? 1);
    const acc = this.onGround ? (this.buffs.iced ? 11 : 70) : 22;   // (Ice World awakening: their court is a rink)
    this.vel.x += THREE.MathUtils.clamp(mx * sp - this.vel.x, -acc * dt, acc * dt);
    this.vel.z += THREE.MathUtils.clamp(mz * sp - this.vel.z, -acc * dt, acc * dt);

    this.dashCd = Math.max(0, this.dashCd - dt);
    if (input.dash && this.dashCd <= 0 && !stuck) {
      let dx = mx, dz = mz;
      if (Math.hypot(dx, dz) < 0.1) { dx = this.facing.x; dz = this.facing.z; }
      const l = Math.hypot(dx, dz) || 1;
      this.airDash = !this.onGround;
      const boost = this.airDash ? 1.12 : 1; // air dashes carry a little farther (was 1.55 × 0.24 s: way too far)
      this.dashVel.set((dx / l) * d.dashSpeed * boost, 0, (dz / l) * d.dashSpeed * boost);
      this.dashT = this.airDash ? 0.19 : 0.17; this.dashCd = d.dashCd;
      if (this.airDash) this.vel.y = Math.max(this.vel.y, 0.8);
      this.match.onDash(this);
    }
    if (this.dashT > 0) { this.dashT -= dt; if (this.dashT <= 0) this.dashVel.set(0, 0, 0); }

    if (input.jump && this.onGround && !stuck) { this.vel.y = d.jump; this.onGround = false; this.kick(-0.22); this.match.onJump(this); }
    this.vel.y -= GRAV * (this.dashT > 0 && this.airDash ? 0.5 : 1) * dt;

    const mv = { x: (this.vel.x + this.dashVel.x) * dt, y: this.vel.y * dt, z: (this.vel.z + this.dashVel.z) * dt };
    if (this.pullT > 0) { this.pullT -= dt; mv.x += this.pullV[0] * dt; mv.z += this.pullV[1] * dt; }   // Explosion Storm tornado
    const fallV = this.vel.y, wasG = this.onGround;
    this.cc.computeColliderMovement(this.collider, mv);
    const c = this.cc.computedMovement();
    const t = this.body.translation();
    const nx = t.x + c.x, ny = Math.max(CAP_Y, t.y + c.y), nz = t.z + c.z;
    this.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    this.onGround = this.cc.computedGrounded() || ny <= CAP_Y + 1e-3;
    if (this.onGround && this.vel.y < 0) this.vel.y = 0;
    // Gear 5 awakening: a rubber court bounces a hard landing back up
    if (this.buffs.rubbered && !wasG && this.onGround && fallV < -3) { this.vel.y = Math.min(6, -fallV * 0.6); this.onGround = false; this.kick(0.25); }
    this.pos.set(nx, ny - CAP_Y, nz);

    // --- facing: toward the net, turned partly toward the shuttle
    const s = this.match.shuttle.p;
    let fx = -this.side * 1.6 + (s[0] - this.pos.x) * 0.3, fz = (s[2] - this.pos.z) * 0.5;
    if (sw.st === "swing" || sw.st === "charge") { const a = input.aim; if (a) { fx = a[0] - this.pos.x; fz = a[1] - this.pos.z; } }
    if (input.face) { fx = input.face[0]; fz = input.face[1]; }
    const fl = Math.hypot(fx, fz) || 1;
    this.facing.lerp(new THREE.Vector3(fx / fl, 0, fz / fl), 0.25).normalize();
  }

  // ---- network: what we send about ourselves, and how remote players follow what they send
  netState() {
    const r = (v) => Math.round(v * 100) / 100;
    return { id: this.id, p: [r(this.pos.x), r(this.pos.y), r(this.pos.z)], v: [r(this.vel.x + this.dashVel.x), r(this.vel.y), r(this.vel.z + this.dashVel.z)],
      f: [r(this.facing.x), r(this.facing.z)], sw: this.swing.st, c: r(this.swing.charge), d: this.dashT > 0 ? 1 : 0, rk: this.racketId, rr: this.rank,
      sk: [...Object.keys(this.buffs), ...Object.keys(this.arm).map((k) => "+" + k)].join(",") };   // buffs, "+armed" next-shot skills
  }
  setRemote(st, lag = 0.05) {
    this.remote = { ...st, age: lag };   // age starts at the estimated travel time, so prediction covers the lag too
    if (st.rk && (st.rk !== this.racketId || (st.rr || 0) !== this.rank)) this.setRacket(st.rk, st.rr || 0);
    const sk = st.sk ? st.sk.split(",") : [];
    this.remoteBuffs = sk.filter((k) => k[0] !== "+"); this.remoteArm = sk.filter((k) => k[0] === "+").map((k) => k.slice(1));
    if (st.sw === "swing" && this.swing.st !== "swing") this.match.onSwing(this);
    this.swing.st = st.sw; this.swing.charge = st.c; this.dashT = st.d ? 0.1 : 0;
  }
  tickRemote(dt) {
    this.prevPos.copy(this.pos);
    const r = this.remote; if (!r) return;
    r.age += dt;
    // dead reckoning: predict where they are NOW (state age + travel time) along their velocity, then ease toward it.
    // Vertical uses gravity so jumps arc instead of overshooting; a big error (missed packets, respawn) snaps.
    const ahead = Math.min(r.age, 0.25);
    const tx = r.p[0] + r.v[0] * ahead, tz = r.p[2] + r.v[2] * ahead;
    const ty = r.p[1] > 0.02 || r.v[1] > 0 ? Math.max(0, r.p[1] + r.v[1] * ahead - 0.5 * GRAV * ahead * ahead) : 0;
    const err = Math.hypot(tx - this.pos.x, ty - this.pos.y, tz - this.pos.z);
    const k = err > 4 ? 1 : 0.3;
    this.pos.x += (tx - this.pos.x) * k; this.pos.y += (ty - this.pos.y) * k; this.pos.z += (tz - this.pos.z) * k;
    if (k === 1) this.prevPos.copy(this.pos);
    this.facing.lerp(new THREE.Vector3(r.f[0], 0, r.f[1]), 0.35).normalize();
    this.onGround = this.pos.y < 0.03;
    this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y + CAP_Y, z: this.pos.z });
  }

  // squash (+) / stretch (-) impulse; a spring brings the body back with a little wobble
  kick(a) { this.squashV += a * 22; }

  render(dt, alpha) {
    const p = this.prevPos.clone().lerp(this.pos, alpha);
    this.root.position.copy(p);
    // landing: squash proportional to the hang time (works for remote players too)
    if (!this.onGround) this.airT += dt;
    if (this.onGround && !this.wasGround) { if (this.airT > 0.12) { this.kick(Math.min(0.32, 0.1 + this.airT * 0.35)); this.match.onLand?.(this); } this.airT = 0; }
    this.wasGround = this.onGround;
    this.squashV += (-this.squash * 260 - this.squashV * 14) * dt; this.squash += this.squashV * dt;
    const sq = THREE.MathUtils.clamp(this.squash, -0.3, 0.35);
    // Attack Titan: grow to ~1.9x while the shift lasts (remote players: from their sent buff list)
    const tit = this.kind === "remote" ? (this.remoteBuffs || []).includes("titan") : !!this.buffs.titan;
    // Colossal Titan (owner): its awakening transformation stands 2.4x tall (visual; the camera rises with titanK like the Attack Titan)
    const awk = this.kind === "remote" ? (this.remoteBuffs || []).includes("awaken") : this.buffs.awaken > 0;
    const goal = awk && this.skill === "colossal" ? 2.4 : tit ? 1.9 : 1;
    const tk = this.titanK + (goal - this.titanK) * Math.min(1, dt * (goal > 1 ? 9 : 5));
    if (Math.abs(tk - this.titanK) > 1e-4 && this.avatarBase) { this.titanK = tk; this.avatar.scale.copy(this.avatarBase).multiplyScalar(tk); }
    this.root.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55);
    this.teamRing.position.y = 0.072 - p.y; // stays on the floor while jumping
    this.root.rotation.y = Math.atan2(this.facing.x, this.facing.z);
    const speed = Math.hypot(this.pos.x - this.prevPos.x, this.pos.z - this.prevPos.z) / (1 / 60);
    this.animT += dt * (3 + speed * 1.5);
    const run = Math.min(1, speed / 6) * (this.onGround ? 1 : 0.3);

    // racket arm angle about the shoulder (same convention as before: negative = forward)
    const s = this.swing;
    let target = ARM_IDLE, k = 14;
    if (s.st === "charge") { target = ARM_IDLE + (ARM_BACK - ARM_IDLE) * Math.min(1, s.t / 0.12 + s.charge * 0.3); k = 18; }
    else if (s.st === "swing") { target = ARM_FOLLOW; k = 45; }
    else if (s.st === "recover") { target = ARM_IDLE; k = 10; }
    this.armA += (target - this.armA) * Math.min(1, k * dt);
    poseAthlete(this.rig, { run, phase: this.animT * 1.2, air: !this.onGround, dash: this.dashT > 0, swing: s.st, charge: s.charge, armA: this.armA - Math.PI * 2 });
    // Negative Hollow: on all fours, head hung (remote players: the first NEG_SLUMP s after the debuff shows up in their state)
    const neg = this.kind === "remote" ? (this.remoteBuffs || []).includes("negative") : this.buffs.negative > 0;
    if (neg && this.negSince == null) this.negSince = this.match?.time || 0; else if (!neg) this.negSince = null;
    const slump = neg && (this.kind === "remote" ? (this.match?.time || 0) - this.negSince < NEG_SLUMP : this.buffs.negative > NEG_SLUMP_END);
    this.slumpK = Math.max(0, Math.min(1, (this.slumpK || 0) + (slump ? 6 : -4) * dt));
    if (this.slumpK > 0) {
      const k = this.slumpK, R = this.rig;
      R.set("LegL", -0.25 * k, 0, 0.1 * k); R.set("LegR", -0.25 * k, 0, -0.1 * k); R.set("ShinL", 1.9 * k); R.set("ShinR", 1.9 * k);
      R.set("Spine", 1.05 * k); R.set("Head", 0.55 * k);
      R.set("ArmL", -1.25 * k, 0, 0.15 * k); R.set("ArmR", -1.25 * k, 0, -0.15 * k); R.set("ForearmL", -0.15 * k); R.set("ForearmR", -0.15 * k);
      R.bob(-0.55 * k);
      // gloom: a little dark cloud raining over their head
      if (this.match?.fx && Math.random() < 0.5) this.match.fx.emit(this.pos.clone().setY(2.1 - 0.6 * k + Math.random() * 0.1), Math.random() < 0.5 ? "#4a3a6a" : "#8d7fb0", 2, 0.6, 0.6, -2, 0);
    }
    const cine = this.match?.cine;
    if (cine && cine.p === this) cine.lib?.pose(this.rig, this, cine.t);   // the technique's liberation: full-body action + root motion (liberation.js)
    // weapons that change while their owner is awakened (Higuruma's gavel -> Executioner's Sword)
    const alt = RACKET[this.racketId]?.awakenModel;
    if (alt) {
      const aw = this.kind === "remote" ? (this.remoteBuffs || []).includes("awaken") : this.buffs.awaken > 0;
      if (aw !== !!this.racketModel) this.attachRacket(aw ? alt : null);
    }
    // awakening transformation: an uploaded "aw_<technique>" model stands in for the avatar while awakened (bosses keep their own)
    // (variants: the look the player picked, `fv`; a boss technique with no aw_ model turns you into the boss itself)
    const form = !this.custom && this.skill && FLAGS.awforms ? formFor(this.skill, this.formVar, SKILL[this.skill]?.boss) : null;
    if (form) {
      const aw = this.kind === "remote" ? (this.remoteBuffs || []).includes("awaken") : this.buffs.awaken > 0;
      const hold = cine && cine.p === this && cine.t < cine.revealAt;   // the transformation is revealed on the cutscene's first cut
      if (aw && !hold && !this.awForm) { this.awForm = attachForm(this, form, "aww_" + this.skill); if (this.awForm) this.match?.fx?.emit(this.pos.clone().setY(1), "#ffffff", 50, 6, 0.6); }
      else if (!aw && this.awForm) { this.awForm.detach(); this.awForm = null; }
    }
    this.awForm?.sync();
    // Zoro's Asura without the transformation: your own avatar draws three swords (racket hidden) while it runs
    const asura = !this.awForm && !this.custom && (this.kind === "remote" ? (this.remoteBuffs || []).includes("asura") : this.buffs.asura > 0);
    if (asura && !this.swords) this.swords = attachSwords(this, this.avatar);
    else if (!asura && this.swords) { this.swords.detach(); this.swords = null; }
    this.swords?.sync();
    this.custom?.sync();   // custom boss model (bossmodel.js) copies the pose
    this.stand?.sync(dt);
    this.racketObj.userData.anim?.(dt, s, this);   // animated weapons (Lucy's monowire)
    const m = this.racketObj.userData.accentMat;
    if (m) m.emissiveIntensity = 2.2 + (s.st === "charge" ? s.charge * 10 * (0.8 + 0.2 * Math.sin(this.animT * 8)) : 0);
    // charge tiers: announce each new tier once, spit sparks in the tier's color while holding
    const tier = s.st === "charge" ? chargeTier(s.charge) : 0;
    if (tier > this.tier) this.match.onChargeTier?.(this, tier);
    this.tier = tier;
    if (tier && this.racketObj) {
      this.sparkAcc += dt * (10 + tier * 14);
      if (this.sparkAcc >= 1) {
        const at = this.racketObj.getWorldPosition(new THREE.Vector3());
        this.match.fx.emit(at, TIER_COLORS[tier], Math.floor(this.sparkAcc), 2 + tier, 0.3, 1.5, 9);
        this.sparkAcc %= 1;
      }
    }
  }

  dispose() {
    this.match.scene.remove(this.root);
    this.match.world.removeCharacterController(this.cc);
    this.match.world.removeRigidBody(this.body);
  }
}
