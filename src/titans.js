// The Rumbling (Founding Titan boss, bosses.js `titans`): wall titans march back and forth across the boss's half of the court,
// sideline to sideline, always inside the court. They never swing; a shuttle that runs into one is SENT BACK as if the boss had hit
// it (match.titanSave). The Founding Titan himself never plays (bosses.js `behind`): he hangs far behind his titans, like the manga
// panel, as a giant statue (public/models/founding_titan.glb, or an uploaded "founder" model). A joke boss: nearly impossible,
// but there are gaps between the walkers.
// Look: a custom "wall_titan" model if the owner uploaded one (dev.html → Boss models, same as the bosses; rigged with the game's
// bone names it walks: legs / arms are swung here), else a skinless giant built from primitives (exposed muscle, ribs, jaw, steam).
import * as THREE from "three";
import { toonRamp, outlineMaterial } from "./assets.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { bossModelClone } from "./bossmodel.js";
import { COURT } from "./shuttle.js";

const H = 11;             // m: titan height (they tower over the 18 m court)
export const TITAN_R = 3.0;   // m: body + arm reach: a shuttle this close is swatted back
const LOW_R = 5.4;        // m: reach for a shuttle below 3 m (about to land)
const SPEED = 1.35;       // m/s walking speed

const toon = (c, e = 0) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), emissive: new THREE.Color(e ? c : 0), emissiveIntensity: e || 1 });
function outlined(m) { const o = new THREE.Mesh(m.geometry, outlineMaterial()); o.userData.outline = true; m.add(o); return m; }

// procedural wall titan: unit height 1, feet at y=0, facing +Z; legs / arms swing in update
function buildTitan() {
  const g = new THREE.Group(), muscle = toon("#8e5a50"), sinew = toon("#b8857a"), bone = toon("#e8dcc4"), dark = toon("#4a2a26");
  const add = (geo, mat, x, y, z, parent = g) => { const m = outlined(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); parent.add(m); return m; };
  const torso = add(new THREE.CylinderGeometry(0.16, 0.12, 0.34, 10), muscle, 0, 0.66, 0); torso.scale.z = 0.7;
  for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.1, 0.012, 5, 14, Math.PI), sinew, 0, 0.73 - i * 0.045, 0.06).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.12, 0.14, 0.12, 10), dark, 0, 0.47, 0);
  const head = add(new THREE.SphereGeometry(0.085, 12, 10), muscle, 0, 0.9, 0.01); head.scale.set(1, 1.15, 1);
  add(new THREE.BoxGeometry(0.11, 0.035, 0.06), bone, 0, 0.84, 0.06);                         // bare teeth / jaw
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.014, 6, 6), toon("#fff2b0", 1.5), s * 0.03, 0.91, 0.08);
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.07, 0.48, 0); g.add(hip);
    add(new THREE.CylinderGeometry(0.055, 0.045, 0.25, 8), muscle, 0, -0.125, 0, hip);
    add(new THREE.CylinderGeometry(0.042, 0.035, 0.22, 8), sinew, 0, -0.36, 0, hip);
    add(new THREE.BoxGeometry(0.06, 0.03, 0.12), dark, 0, -0.47, 0.03, hip);
    legs.push(hip);
    const sh = new THREE.Group(); sh.position.set(s * 0.18, 0.78, 0); g.add(sh);
    add(new THREE.CylinderGeometry(0.045, 0.035, 0.24, 8), muscle, 0, -0.12, 0, sh);
    add(new THREE.CylinderGeometry(0.035, 0.03, 0.22, 8), sinew, 0, -0.35, 0, sh);
    add(new THREE.SphereGeometry(0.04, 8, 6), dark, 0, -0.47, 0, sh);
    sh.rotation.z = s * 0.12; arms.push(sh);
  }
  g.userData.legs = legs; g.userData.arms = arms;
  return g;
}

// a rigged custom titan: swing its game-named bones with rotations given in model space (applied on top of the rest pose)
const AXX = new THREE.Vector3(1, 0, 0), AXZ = new THREE.Vector3(0, 0, 1);
function rigBones(root) {
  root.updateMatrixWorld(true);
  const rootQi = root.getWorldQuaternion(new THREE.Quaternion()).invert(), B = {};
  root.traverse((o) => { if (o.isBone && /^(Leg|Shin|Arm|Forearm)[LR]$/.test(o.name) && !B[o.name]) B[o.name] = o; });
  if (Object.keys(B).length < 4) return null;
  const rest = {};
  for (const [n, b] of Object.entries(B)) rest[n] = { local: b.quaternion.clone(), world: rootQi.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())) };
  const dq = new THREE.Quaternion(), tq = new THREE.Quaternion();
  // bone n turned by `delta` (model space) from its rest pose
  const turn = (n, delta) => {
    const b = B[n], r = rest[n]; if (!b) return;
    tq.copy(r.world).invert().multiply(delta).multiply(r.world);
    b.quaternion.copy(r.local).multiply(tq);
  };
  return (step) => {
    for (const s of ["L", "R"]) {
      const k = s === "L" ? 1 : -1, ph = step * k;
      turn("Leg" + s, dq.setFromAxisAngle(AXX, -ph * 0.42));
      turn("Shin" + s, dq.setFromAxisAngle(AXX, Math.max(0, ph) * 0.5));
      // T-pose arms hang down (about Z), then swing against the legs
      turn("Arm" + s, dq.setFromAxisAngle(AXZ, -k * 1.25).premultiply(tq.setFromAxisAngle(AXX, ph * 0.3)));
      turn("Forearm" + s, dq.setFromAxisAngle(AXX, -0.25));
    }
  };
}

function makeWalker(scene) {
  const custom = bossModelClone("wall_titan");
  let obj, legs = [], arms = [], pose = null;
  if (custom) {
    obj = new THREE.Group(); custom.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(custom), k = H / Math.max(0.01, bb.max.y - bb.min.y);
    custom.scale.multiplyScalar(k); custom.position.y -= bb.min.y * k; obj.add(custom);
    pose = rigBones(custom);
  } else {
    obj = buildTitan(); obj.scale.setScalar(H); legs = obj.userData.legs; arms = obj.userData.arms;
  }
  obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(obj);
  // steam puffs off the shoulders
  const steam = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshBasicMaterial({ color: "#f2e8e0", transparent: true, opacity: 0.18, depthWrite: false }));
  steam.position.y = H * 0.85; obj.add(steam); steam.scale.divideScalar(obj.scale.x);
  // heat haze: a hot glow around the body (the heat that burned Hange), pulses brighter before a heat burst (match.heatBlast)
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), new THREE.MeshBasicMaterial({ color: "#ff7a3a", transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(5, H * 1.05, 4).divideScalar(obj.scale.x); glow.position.y = (H * 0.5) / obj.scale.x; obj.add(glow);
  return { obj, legs, arms, steam, glow, pose, hot: 0 };
}

// the Founding Titan: the shipped model (or an uploaded "founder" one), loaded once
let statueSrc = null;
const loadStatue = () => (statueSrc ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .loadAsync(import.meta.env.BASE_URL + "models/founding_titan.glb").then((g) => g.scene).catch((e) => { console.warn("founding titan not loaded", e); return null; }));
function toonify(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false; o.frustumCulled = false;
    const conv = (m) => new THREE.MeshToonMaterial({ color: m.color ? m.color.clone() : new THREE.Color("#e8dcc4"), map: m.map || null, gradientMap: toonRamp(),
      emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0.18, side: THREE.DoubleSide, transparent: !!m.transparent, opacity: m.opacity ?? 1 });
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
}

// lanes on the boss's half (side = +1: x > 0), staggered so there is always some gap to aim at; every walker stays inside the
// court (owner: they walk ON the court), turning round at the sidelines
export function startRumbling(scene, side, count = 10) {
  const lanes = [0.05, 0.62, 0.35, 0.85, 0.2, 0.72, 0.5, 0.95, 0.12, 0.42].map((f) => side * (1.4 + f * (COURT.halfL - 1.8)));
  const W = COURT.halfW - 0.6, walkers = [];
  for (let i = 0; i < count; i++) {
    const w = makeWalker(scene);
    w.x = lanes[i % lanes.length]; w.dir = i % 2 ? -1 : 1; w.z = -W + ((i * 0.37 + 0.15) % 1) * 2 * W; w.ph = i * 1.7; w.stomp = 0; w.yaw = w.dir > 0 ? 0 : Math.PI;
    walkers.push(w);
  }
  let t = 0, statue = null, disposed = false;
  const R = {
    walkers, active: 9,   // walkers beyond `active` are off duty (hidden); the awakening brings all of them
    statueAt: new THREE.Vector3(side * (COURT.arenaX + 16), 16, 0),   // where the Founding Titan hangs (boss intro camera)
    get clock() { return t; },
    // ext (clips): {t, a, z[], d[]} recorded by replay.js; the walkers are placed from it instead of walking on their own
    update(dt, onStomp, ext) {
      if (ext) { t = ext.t; this.active = ext.a; } else t += dt;
      walkers.forEach((w, i) => (w.obj.visible = i < this.active));
      for (const [i, w] of walkers.entries()) {
        if (!w.obj.visible) continue;
        if (ext) { w.z = ext.z[i] ?? w.z; w.dir = ext.d[i] || w.dir; }
        else if (this.part) {   // boss intro: they step aside to both sidelines so the camera sees the Founding Titan down the middle
          const side = w.z >= 0 ? 1 : -1;
          w.dir = side; w.z = Math.min(W + 2.5, Math.abs(w.z) + SPEED * 4 * dt) * side;
        } else {
          w.z += w.dir * SPEED * dt;
          if (w.z * w.dir > W) { w.z = w.dir * W; w.dir = -w.dir; }
        }
        w.yaw += ((w.dir > 0 ? 0 : Math.PI) - w.yaw) * Math.min(1, dt * 2.5);   // turns round at the sideline
        const step = Math.sin(t * 1.6 + w.ph);
        w.obj.position.set(w.x, Math.abs(step) * 0.25, w.z);
        w.obj.rotation.y = w.yaw;
        w.obj.rotation.z = step * 0.03;
        w.legs.forEach((l, k) => (l.rotation.x = (k ? 1 : -1) * step * 0.45));
        w.arms.forEach((a, k) => (a.rotation.x = (k ? -1 : 1) * step * 0.35));
        w.pose?.(step);
        w.steam.material.opacity = 0.12 + 0.08 * Math.sin(t * 2 + w.ph);
        w.hot = Math.max(0, w.hot - dt);
        w.glow.material.opacity = 0.06 + 0.04 * Math.sin(t * 3 + w.ph) + w.hot * 0.35;
        const stomp = step > 0.97 || step < -0.97;
        if (stomp && !w.stomp) onStomp?.(w);
        w.stomp = stomp;
      }
      if (statue) {   // hangs in the sky behind his titans, slowly breathing
        statue.position.y = statue.userData.y + Math.sin(t * 0.5) * 0.6;
        statue.rotation.z = Math.sin(t * 0.3) * 0.015;
      }
    },
    // the active walker nearest to (x, z)
    nearest(x, z) {
      let best = null, bd = 1e9;
      walkers.forEach((w, i) => { if (i < this.active) { const d = Math.hypot(w.x - x, w.z - z); if (d < bd) { bd = d; best = w; } } });
      return best;
    },
    // the titan the shuttle at p ran into (null if none)
    hitBy(p) {
      // low shots: they bend down and scoop wider (LOW_R)
      for (const w of walkers) if (w.obj.visible && p[1] < H * 0.95 && Math.hypot(p[0] - w.x, p[2] - w.z) < (p[1] < 3 ? LOW_R : TITAN_R)) return w;
      return null;
    },
    dispose() { disposed = true; for (const w of walkers) scene.remove(w.obj); if (statue) scene.remove(statue); },
  };
  // the Founding Titan: its long spine points away from the court, head toward his titans, rib wings spread (manga panel)
  const custom = bossModelClone("founder");
  (custom ? Promise.resolve(custom) : loadStatue().then((src) => src && src.clone())).then((s) => {
    if (!s || disposed) return;
    if (!custom) toonify(s);
    const g = new THREE.Group(); g.add(s);
    s.updateMatrixWorld(true);
    let bb = new THREE.Box3().setFromObject(s), size = bb.getSize(new THREE.Vector3());
    const long = Math.max(size.x, size.z), k = custom ? 32 / size.y : 75 / long;   // shipped model: lying along its x axis
    s.scale.multiplyScalar(k);
    if (!custom && side > 0) s.rotation.y = Math.PI;   // head (+x end) toward the court
    s.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(s);
    const nearX = side > 0 ? bb.min.x : bb.max.x;
    s.position.x += side * (COURT.arenaX + 10) - nearX; s.position.z -= (bb.min.z + bb.max.z) / 2; s.position.y -= bb.min.y;
    g.userData.y = 4; g.position.y = 4;
    scene.add(g); statue = g;
    s.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(s);
    R.statueAt.set((bb.min.x + bb.max.x) / 2 * 0.5 + side * (COURT.arenaX + 10) * 0.5, 4 + (bb.max.y - bb.min.y) * 0.55, 0);
  });
  return R;
}
