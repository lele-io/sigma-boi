// SBR models: the owner's downloads prepared in Blender (scene "sbr_prep"), saved to local-bosses/ (gitignored; the owner uploads them on dev.html → Boss models):
// sbr_valkyrie / sbr_slowdancer = horses rigged with Body / Neck / Head / Tail / Leg|Shin + FL FR BL BR (every bone's local X = the
// model's X, so a leg swings with rest * rotX(a); positive = backward, the horse faces +Z), sbr_gyro / sbr_johnny = static riders
// baked in a riding pose, origin at the hips. Textures 1024 max, WebP. Missing files: race.js falls back to the built-in horse / avatar.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { toonRamp } from "../assets.js";
import { modelUrl } from "../bossmodel.js";

export const SBR_MODELS = { valkyrie: "sbr_valkyrie", slowdancer: "sbr_slowdancer", gyro: "sbr_gyro", johnny: "sbr_johnny" };
const got = {};
let loading = null;
const toon = (m) => new THREE.MeshToonMaterial({ name: m.name, color: m.color?.clone() || new THREE.Color("#fff"), map: m.map || null, gradientMap: toonRamp(),
  transparent: m.transparent, alphaTest: m.alphaTest || (m.transparent ? 0.4 : 0), side: m.side });
export function loadSbrModels() {
  if (loading) return loading;
  const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (loading = Promise.all(Object.entries(SBR_MODELS).map(([k, id]) => modelUrl(id).then((u) => (u ? L.loadAsync(u) : Promise.reject(new Error("not uploaded")))).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = Array.isArray(o.material) ? o.material.map(toon) : toon(o.material); } });
    got[k] = g.scene;
  }).catch(() => {}))));
}
export const hasModel = (k) => !!got[k];
// a horse clone with its bones and their rest rotations
export function horseModel(k) {
  if (!got[k]) return null;
  const g = new THREE.Group(), m = cloneSkinned(got[k]); g.add(m);
  let sk = null; m.traverse((o) => { if (!o.isSkinnedMesh) return; if (sk && o.skeleton.bones.every((b, i) => b === sk.bones[i])) { o.skeleton.dispose(); o.skeleton = sk; } else sk ||= o.skeleton; });   // one skeleton for all its pieces
  const B = {}; m.traverse((o) => { if (o.isBone) B[o.name] = { b: o, rest: o.quaternion.clone() }; });
  g.userData = { real: true, B, phase: Math.random() * 6.3 };
  return g;
}
export function riderModel(k) { return got[k] ? got[k].clone() : null; }
const _q = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0);
const rot = (B, n, a) => { const r = B[n]; if (r) r.b.quaternion.copy(r.rest).multiply(_q.setFromAxisAngle(_x, a)); };
// same gait as the built-in horse (horse.js animateHorse), on the bones
export function animateRealHorse(g, dt, speed, air) {
  const U = g.userData, B = U.B, gallop = speed > 15, k = Math.min(1, speed / 6);
  U.phase += dt * (gallop ? 9.5 : speed > 7 ? 7.5 : 4.5) * Math.max(0.25, k);
  const legs = [["FL", true], ["FR", true], ["BL", false], ["BR", false]], off = gallop ? [0, 0.12, 0.55, 0.66] : [0, 0.5, 0.25, 0.75];
  legs.forEach(([s, front], i) => {
    if (air) { rot(B, "Leg" + s, front ? -0.9 : 0.7); rot(B, "Shin" + s, front ? 1.3 : -1.0); return; }
    const ph = (U.phase / (Math.PI * 2) + off[i]) * Math.PI * 2;
    rot(B, "Leg" + s, Math.sin(ph) * 0.55 * k);
    rot(B, "Shin" + s, (front ? 1 : -1) * Math.max(0, Math.cos(ph)) * 0.8 * k);
  });
  rot(B, "Neck", Math.sin(U.phase) * 0.1 * k);
  rot(B, "Tail", -(gallop ? 0.5 : 0.1) - Math.sin(U.phase * 0.5) * 0.12);
  return Math.abs(Math.sin(U.phase)) * 0.06 * k;
}
