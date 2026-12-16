// SBR: a horse built in code (low-poly, toon) with a gallop / canter / walk leg cycle, and the rider (the game's avatar,
// seated: legs astride, hands forward on the reins). Placeholder until the owner picks a horse model (see the lab notes).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeAvatar, toonRamp } from "../assets.js";
import { Rig } from "../anim.js";

const COATS = ["#7a4a2a", "#3b2a20", "#c8a070", "#e9e4da", "#5a5a5e", "#9a5a30", "#2a2a2e", "#b98a5a"];

export function makeHorse(coat, mane = "#1d1410") {
  const T = toonRamp();
  const M = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: T });
  const body = M(coat), dark = M(mane), hoof = M("#2a2220"), saddle = M("#6b2e1e");
  const g = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), body); torso.scale.set(0.55, 0.6, 1.15); torso.position.y = 1.45; g.add(torso);
  const neck = new THREE.Group(); neck.position.set(0, 1.75, 0.85); neck.rotation.x = -0.75; g.add(neck);
  const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 1.1, 9), body); nk.position.y = 0.45; neck.add(nk);
  const head = new THREE.Group(); head.position.y = 1.0; head.rotation.x = 1.55; neck.add(head);
  const hd = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.85), body); hd.position.z = 0.3; head.add(hd);
  const muz = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.3), dark); muz.position.set(0, -0.04, 0.72); head.add(muz);
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 5), body); ear.position.set(s * 0.12, 0.25, -0.02); head.add(ear); }
  const mn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.22), dark); mn.position.set(0, 0.5, -0.2); neck.add(mn);
  const tail = new THREE.Group(); tail.position.set(0, 1.6, -1.1); tail.rotation.x = 0.6; g.add(tail);
  const tl = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.0, 7), dark); tl.position.y = -0.5; tl.rotation.x = Math.PI; tail.add(tl);
  const sd = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.7), saddle); sd.position.set(0, 2.03, 0.05); g.add(sd);
  // legs: hip pivot -> upper (0.62) -> knee pivot -> lower (0.62) -> hoof
  const legs = [];
  for (const [x, z, front] of [[-0.3, 0.72, 1], [0.3, 0.72, 1], [-0.3, -0.75, 0], [0.3, -0.75, 0]]) {
    const hip = new THREE.Group(); hip.position.set(x, 1.32, z); g.add(hip);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.66, 7), body); up.position.y = -0.33; hip.add(up);
    const knee = new THREE.Group(); knee.position.y = -0.64; hip.add(knee);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.62, 7), body); lo.position.y = -0.31; knee.add(lo);
    const hf = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.1, 7), hoof); hf.position.y = -0.64; knee.add(hf);
    legs.push({ hip, knee, front });
  }
  for (const o of g.children) o.traverse?.((c) => { if (c.isMesh) c.castShadow = true; });
  g.userData = { legs, neck, tail, torso, phase: Math.random() * 6.3 };
  return g;
}

// gait cycle: speed (m/s) picks the cadence and stride; air = mid-jump (legs tucked)
export function animateHorse(g, dt, speed, air) {
  const U = g.userData, gallop = speed > 15, k = Math.min(1, speed / 6);
  U.phase += dt * (gallop ? 9.5 : speed > 7 ? 7.5 : 4.5) * Math.max(0.25, k);
  const off = gallop ? [0, 0.12, 0.55, 0.66] : [0, 0.5, 0.25, 0.75];   // gallop: front pair then hind pair; trot / walk: diagonal
  U.legs.forEach((L, i) => {
    const ph = (U.phase / (Math.PI * 2) + off[i]) * Math.PI * 2, sw = Math.sin(ph) * 0.65 * k;
    if (air) { L.hip.rotation.x = L.front ? -0.9 : 0.8; L.knee.rotation.x = L.front ? 1.4 : -1.1; return; }
    L.hip.rotation.x = sw; L.knee.rotation.x = (L.front ? 1 : -1) * Math.max(0, Math.cos(ph)) * 0.9 * k;
  });
  const bob = Math.abs(Math.sin(U.phase)) * 0.08 * k;
  U.torso.position.y = 1.45 + bob; U.neck.rotation.x = -0.75 + Math.sin(U.phase) * 0.12 * k; U.tail.rotation.x = 0.3 + (gallop ? 0.45 : 0) + Math.sin(U.phase * 0.5) * 0.15;
  return bob;
}

// the rider: game avatar, seated (thighs forward and apart, shins down, arms forward on the reins, leaning in at speed)
export function makeRider(look, color) {
  const av = makeAvatar(look, color); const rig = new Rig(av);
  av.userData.rig = rig; av.userData.racket?.removeFromParent?.(); mergeAvatar(av);
  return av;
}
// The avatar is ~70 skinned pieces, each with its own skeleton: with twelve riders that was most of the frame. Here they become two meshes (toon
// with the colours per vertex, and the ink outline) on one skeleton. Pieces that can't be merged stay as they are.
function mergeAvatar(av) {
  const bins = { toon: [], ink: [] }; let sk = null, bind = null, toon = null, ink = null;
  av.traverse((o) => { if (!o.isSkinnedMesh || Array.isArray(o.material) || o.material.map || o.material.transparent) return; sk ||= o.skeleton; bind ||= o.bindMatrix; if (o.skeleton.bones.length !== sk.bones.length || o.skeleton.bones.some((b, i) => b !== sk.bones[i]) || o.skeleton.boneInverses.some((m, i) => m.elements.some((v, k) => Math.abs(v - sk.boneInverses[i].elements[k]) > 1e-4))) return; if (o.material.side === THREE.BackSide) { ink ||= o.material; bins.ink.push(o); } else { toon ||= o.material; bins.toon.push(o); } });
  for (const [k, L] of Object.entries(bins)) {
    if (L.length < 2) continue; const G = L.map((o) => { const s = o.geometry, n = s.attributes.position.count, g = new THREE.BufferGeometry(); for (const a of ["position", "normal", "skinIndex", "skinWeight"]) { const q = s.attributes[a], A = a === "skinIndex" ? new Uint16Array(n * 4) : new Float32Array(n * q.itemSize); for (let i = 0; i < n; i++) for (let c = 0; c < q.itemSize; c++) A[i * q.itemSize + c] = q.getComponent(i, c); g.setAttribute(a, new THREE.BufferAttribute(A, q.itemSize)); }
      if (k === "toon") { const c = o.material.color, A = new Float32Array(n * 3); for (let i = 0; i < n; i++) { A[i * 3] = c.r; A[i * 3 + 1] = c.g; A[i * 3 + 2] = c.b; } g.setAttribute("color", new THREE.BufferAttribute(A, 3)); } g.setIndex(s.index ? Array.from(s.index.array) : Array.from({ length: n }, (_, i) => i)); return g; });
    const geo = mergeGeometries(G), mat = k === "toon" ? toon.clone() : ink; for (const g of G) g.dispose(); if (!geo) continue; if (k === "toon") { mat.color.set("#ffffff"); mat.vertexColors = true; mat.side = THREE.DoubleSide; }
    const m = new THREE.SkinnedMesh(geo, mat); m.name = "merged_" + k; m.frustumCulled = false; m.castShadow = k === "toon"; m.receiveShadow = L[0].receiveShadow; L[0].parent.add(m); m.position.copy(L[0].position); m.quaternion.copy(L[0].quaternion); m.scale.copy(L[0].scale); m.bind(sk, bind); for (const o of L) { o.removeFromParent(); if (o.skeleton !== sk) o.skeleton.dispose(); } (av.userData.merged ||= []).push(m);
  }
}
export function poseRider(av, speed, t) {
  const r = av.userData.rig; if (!r) return;
  const lean = Math.min(1, speed / 22) * 0.45;
  r.set("Spine", -lean, 0, 0); r.set("Chest", -lean * 0.4, 0, 0); r.set("Head", lean * 0.8, 0, 0);
  for (const [s, k] of [["L", 1], ["R", -1]]) {
    r.set("Leg" + s, -1.35, 0, k * 0.55); r.set("Shin" + s, 1.5, 0, 0); r.set("Foot" + s, -0.2, 0, 0);
    r.set("Arm" + s, -1.0 - lean * 0.4 + Math.sin(t * 9) * 0.05 * Math.min(1, speed / 10), 0, k * -0.15); r.set("Forearm" + s, -0.6, 0, 0);
  }
  r.apply?.();
}
export const coatFor = (i) => COATS[i % COATS.length];
