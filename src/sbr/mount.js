// What a rider looks like: horse + rider in the race scene, animated with the clips from public/models/sbr_horse_anims.glb (blender/sbr_anims.py).
// The clips hold bones only; `bake` turns them into rotations around the model's axes and puts them on whichever horse is loaded (the owner's
// uploaded Valkyrie / Slow Dancer or the built-in one: same bone names), so nobody has to upload a horse again.
import * as THREE from "three";
import { horseModel, riderModel } from "./models.js";
import { makeHorse, makeRider, coatFor } from "./horse.js";
import { horseClips } from "./props.js";
import { clamp } from "./track.js";

const Q = THREE.Quaternion, V = THREE.Vector3, _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new Q(), _v = new V();
const worldQ = (o, root) => { const q = new Q(); for (let n = o; n && n !== root; n = n.parent) q.premultiply(n.quaternion); return q; };
const baked = new Map();
function bake(root, key) {
  if (baked.has(key)) return baked.get(key); const A = horseClips(); if (!A) return null; const src = {}, dst = {}, out = {};
  A.scene.traverse((o) => { if (o.name && !src[o.name]) src[o.name] = { r: o.quaternion.clone(), p: o.position.clone(), P: worldQ(o.parent || A.scene, A.scene.parent) }; });
  root.traverse((o) => { if (o.name && src[o.name] && !dst[o.name]) dst[o.name] = { r: o.quaternion.clone(), p: o.position.clone(), P: worldQ(o.parent, root) }; });
  const rest = []; for (const [n, d] of Object.entries(dst)) { rest.push(new THREE.QuaternionKeyframeTrack(n + ".quaternion", [0], d.r.toArray())); if (n === "Body") rest.push(new THREE.VectorKeyframeTrack("Body.position", [0], d.p.toArray())); }
  const restClip = new THREE.AnimationClip("rest", 1, rest);
  for (const c of A.list) {
    const T = []; for (const t of c.tracks) {
      const [n, prop] = t.name.split("."), s = src[n], d = dst[n]; if (!s || !d) continue; const v = t.values.slice();
      if (prop === "quaternion") { const Ra = s.P.clone().multiply(s.r).invert(), Rt = d.P.clone().multiply(d.r), Pi = d.P.clone().invert(); for (let i = 0; i < v.length; i += 4) { _q.fromArray(v, i); const q = Pi.clone().multiply(s.P).multiply(_q).multiply(Ra).multiply(Rt); q.toArray(v, i); } T.push(new THREE.QuaternionKeyframeTrack(t.name, t.times, v)); }
      else if (prop === "position" && n === "Body") { const Pi = d.P.clone().invert(); for (let i = 0; i < v.length; i += 3) { _v.fromArray(v, i).sub(s.p).applyQuaternion(s.P).applyQuaternion(Pi).add(d.p).toArray(v, i); } T.push(new THREE.VectorKeyframeTrack(t.name, t.times, v)); }
    }
    const clip = new THREE.AnimationClip(c.name, c.duration, T); if (/^lean_/.test(c.name)) THREE.AnimationUtils.makeClipAdditive(clip, 0, restClip); out[c.name] = clip;
  }
  baked.set(key, out); return out;
}
const GAITS = ["idle", "trot", "canter", "gallop", "boost_gallop", "drift"];

export class Mount {
  constructor(scene, pl, i, tag) {
    const who = /gyro/i.test(pl.name) ? "gyro" : /johnny/i.test(pl.name) ? "johnny" : null, id = who === "gyro" ? "valkyrie" : who === "johnny" ? "slowdancer" : i % 2 ? "valkyrie" : "slowdancer";
    const real = horseModel(id), horse = real || makeHorse(coatFor(i)); this.g = new THREE.Group(); this.b = new THREE.Group(); this.g.add(this.b); this.b.add(horse); this.horse = horse; scene.add(this.g); this.scene = scene;
    this.body = horse.getObjectByName("Body"); horse.updateMatrixWorld(true); this.restInv = new THREE.Matrix4().copy(horse.matrixWorld).invert().multiply(this.body.matrixWorld).invert();
    const special = pl.bot && who && riderModel(who), rider = this.rider = special || makeRider(pl.look || {}, pl.color || "#e0b04a"); this.special = !!special; const M = rider.userData.merged; this.merged = M?.length === 2 ? M : null;
    if (special) rider.position.set(0, 1.72, 0.1); else { rider.position.set(0, real ? 1.08 : 1.45, real ? 0.05 : -0.05); rider.scale.setScalar(0.95); }
    this.seat = new THREE.Group(); this.seat.matrixAutoUpdate = false; this.seat.add(rider); horse.add(this.seat); this.ry = rider.position.y;
    if (tag) { this.tag = tag; tag.position.y = 3.7; this.g.add(tag); }
    const clips = bake(horse, real ? id : "built"); this.mix = new THREE.AnimationMixer(horse); this.act = {}; this.phase = Math.random(); this.w = { idle: 1 }; this.one = null; this.sq = 0; this.sqv = 0; this.roll = 0; this.pitch = 0; this.t = Math.random() * 9;
    for (const [n, c] of Object.entries(clips || {})) { const a = this.act[n] = this.mix.clipAction(c); if (GAITS.includes(n)) { a.play(); a.timeScale = 0; a.setEffectiveWeight(0); a.enabled = false; } else if (/^lean/.test(n)) { a.blendMode = THREE.AdditiveAnimationBlendMode; a.play(); a.setEffectiveWeight(0); a.enabled = false; } else if (n !== "celebrate" && n !== "respawn_drop") { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
  }
  // a one-off move on top of the gaits (jump, trick, landing, stumble, rearing...), faded in and out; hold = stays until stop()
  play(n, { speed = 1, fade = 0.07, hold = false, out = 0.14 } = {}) { const a = this.act[n]; if (!a) return; if (this.one && this.one.a !== a) { this.old = this.one; this.old.end = true; } a.reset(); a.timeScale = speed; a.setEffectiveWeight(this.one?.a === a ? 1 : 0.001); a.play(); this.one = { n, a, k: this.one?.a === a ? 1 : 0, fade, out, hold, left: a.getClip().duration / speed }; }
  stop(n) { if (this.one && (!n || this.one.n === n)) { this.one.hold = false; this.one.left = 0; } }
  squash(v) { this.sqv += v; }
  update(dt, r, cam, zoom = 1) {
    this.t += dt; const g = this.g, sp = Math.abs(r.sp), v = sp / 34; g.position.set(r.x, r.y, r.z); g.rotation.y = r.hd;
    // springs: squash & stretch, lean into the turn, pitch with the ground
    this.sqv += (-this.sq * 260 - this.sqv * 17) * dt; this.sq = clamp(this.sq + this.sqv * dt, -0.34, 0.3); const s = this.sq; this.b.scale.set(1 - s * 0.55, 1 + s, 1 - s * 0.4);
    const lean = r.dead ? 0 : (r.drift ? r.drift.dir * 0.2 : 0) + (r.steer || 0) * 0.17 * Math.min(1, v * 1.4); this.roll += (lean - this.roll) * Math.min(1, dt * 8); const pt = r.air ? clamp(-r.vy * 0.028, -0.3, 0.38) : -Math.atan(r.slope || 0); this.pitch += (pt - this.pitch) * Math.min(1, dt * (r.air ? 5 : 12)); this.b.rotation.set(this.pitch, r.yaw || 0, this.roll, "YXZ");
    // gaits: weights by speed, one shared phase so feet never jump when they blend
    this.phase += dt * (sp < 0.5 ? 0.31 : sp < 10 ? 0.6 + sp * 0.13 : 1.75 + (sp - 10) * 0.052 + (r.boost ? 0.35 : 0)); const want = { idle: sp < 0.6 ? 1 : 0, trot: sp >= 0.6 && sp < 8 ? 1 : 0, canter: sp >= 8 && sp < 17 ? 1 : 0, gallop: sp >= 17 && !r.boost ? 1 : 0, boost_gallop: sp >= 17 && r.boost ? 1 : 0, drift: 0 }; if (r.drift && !r.air) for (const k in want) want[k] = k === "drift" ? 1 : 0;
    const O = this.one; if (O) { O.left -= dt; const on = O.hold || O.left > O.out; O.k = clamp(O.k + (on ? dt / O.fade : -dt / O.out), 0, 1); O.a.setEffectiveWeight(Math.max(0.001, O.k)); if (!on && O.k <= 0) { O.a.stop(); this.one = null; } } if (this.old) { const o = this.old; o.k -= dt / 0.08; if (o.k <= 0) { o.a.stop(); this.old = null; } else o.a.setEffectiveWeight(o.k); }
    const rest = 1 - (O?.k || 0); for (const k of GAITS) { const a = this.act[k]; if (!a) continue; this.w[k] = (this.w[k] || 0) + ((want[k] || 0) - (this.w[k] || 0)) * Math.min(1, dt * 9); const w = this.w[k] * rest; a.enabled = w > 0.004; if (a.enabled) { a.setEffectiveWeight(w); a.time = (this.phase % 1) * a.getClip().duration; } }
    const st = clamp((r.steer || 0) * Math.min(1, v * 2) + (r.drift ? r.drift.dir * 0.7 : 0), -1, 1); for (const [n, k] of [["lean_left", -st], ["lean_right", st]]) { const a = this.act[n]; if (!a) continue; a.enabled = k > 0.02; if (a.enabled) a.setEffectiveWeight(k * rest); }
    const far = cam ? Math.hypot(cam.x - r.x, cam.z - r.z) : 0; if (this.tag) { const q = clamp((far - 7) / 5, 0, 1) * clamp((75 - far) / 15, 0, 1), z = clamp(far / 17, 0.55, 2) * zoom; this.tag.material.opacity = q; this.tag.visible = q > 0.02; this.tag.scale.set(3.6 * z, 0.73 * z, 1); } if (far < 150 || (this.skip = !this.skip)) this.mix.update(dt); if (this.merged) { this.merged[1].visible = far < 60; this.merged[0].castShadow = far < 70; }
    // the rider follows the horse's back
    this.horse.updateWorldMatrix(false, false); this.body.updateWorldMatrix(true, false); _m.copy(this.horse.matrixWorld).invert().multiply(this.body.matrixWorld).multiply(this.restInv); this.seat.matrix.copy(_m); this.poseRider(dt, r, v);
    const bl = r.inv > 0 && !r.spin && !r.star && !r.dead; g.visible = !(r.dead > 0.85 && r.deadHide) && !(bl && Math.floor(this.t * 14) % 2);
  }
  poseRider(dt, r, v) {
    const O = this.one?.n, bob = Math.sin(this.phase * Math.PI * 2); this.rider.position.y = this.ry + Math.max(0, bob) * 0.06 * Math.min(1, v) + (r.boost ? 0.05 : 0); const R = this.rider.userData.rig; this.cr = (this.cr || 0) + ((r.boost ? 1 : 0) - (this.cr || 0)) * Math.min(1, dt * 8);
    const L = Math.min(1, v) * 0.42 + this.cr * 0.34; if (!R) { this.rider.rotation.set((L - 0.3) * 0.5 + bob * 0.03, 0, -this.roll * 0.4); return; }
    const t = this.t, up = /^air_trick/.test(O), cheer = O === "celebrate" || O === "rear_up", ouch = O === "stumble_spinout" || O === "respawn_drop"; R.set("Spine", up ? 0.3 : cheer ? -0.5 : ouch ? 0.3 * Math.sin(t * 14) : -L, 0, this.roll * -0.5); R.set("Chest", -L * 0.45 + bob * 0.04, 0, 0); R.set("Head", up ? 0.3 : L * 1.1, (r.steer || 0) * -0.35, 0);
    for (const [s, k] of [["L", 1], ["R", -1]]) {
      R.set("Leg" + s, -1.35, 0, k * 0.55); R.set("Shin" + s, 1.5 + this.cr * 0.2, 0, 0); R.set("Foot" + s, -0.2, 0, 0); let a = -1 - L * 0.5 + bob * 0.09 * Math.min(1, v), o = k * -0.15, f = -0.6;
      if (up || (cheer && s === "R")) { a = -2.75 + Math.sin(t * 12) * 0.15; o = k * 0.45; f = -0.15; } else if (ouch) { a = -1.5 + Math.sin(t * 17 + k) * 1.1; o = k * 0.8; f = -0.3; } else if (this.thr > 0 && s === "R") { const q = this.thr / 0.35; a = -2.9 + (1 - q) * 2.1; f = -0.9 * q; } R.set("Arm" + s, a, 0, o); R.set("Forearm" + s, f, 0, 0);
    }
    if (this.thr > 0) this.thr -= dt; R.apply?.();
  }
  throwArm() { this.thr = 0.35; }
  dispose() { this.mix.stopAllAction(); this.mix.uncacheRoot(this.horse); this.scene.remove(this.g); this.g.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); if (/^merged_/.test(o.name)) { o.geometry.dispose(); if (o.name === "merged_toon") o.material.dispose(); } }); this.tag?.material.map?.dispose(); this.tag?.material.dispose(); }
}
export function nameTag(name, me) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 52; const g = c.getContext("2d"); g.font = "700 27px 'RR Body', sans-serif"; g.textAlign = "center"; g.lineJoin = "round"; g.lineWidth = 8; g.strokeStyle = "#1d1426"; g.strokeText(name, 128, 36); g.fillStyle = me ? "#ffd23d" : "#fff"; g.fillText(name, 128, 36);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(3.6, 0.73, 1); return s;
}
export const clearBakes = () => baked.clear();
