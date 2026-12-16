// Hero props of the races, modelled in Blender (source art-src/sbr_props.blend, script blender/sbr_props.py): one meshopt GLB with a named
// object per prop, coloured with vertex colours. prop(name) = a toon-shaded copy with the ink outline; null until loaded (code-built fallbacks).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { kitMats, smoothNormals } from "./kit.js";

const got = {}; let loading = null, clips = null;
const load = (f) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + "models/" + f);
export function loadProps() {
  return (loading ||= Promise.all([
    load("sbr_props.glb").then((g) => { for (const o of [...g.scene.children]) { o.traverse((m) => { if (m.isMesh) { const q = m.geometry.attributes.position; if (q.array.constructor !== Float32Array || q.isInterleavedBufferAttribute) m.geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from({ length: q.count * 3 }, (_, i) => q.getComponent(Math.floor(i / 3), i % 3)), 3)); smoothNormals(m.geometry); } }); got[o.name] = o; } }).catch((e) => console.warn("race props", e)),
    load("sbr_horse_anims.glb").then((g) => { clips = { scene: g.scene, list: g.animations }; }).catch((e) => console.warn("horse clips", e)),
  ]));
}
export const horseClips = () => clips;
export function prop(name, ink = true) {
  const s = got[name]; if (!s) return null; const M = kitMats(), o = s.clone(), add = [];
  o.traverse((m) => { if (m.isMesh) { m.material = /Glow/.test(m.name) ? M.glow : M.two; m.castShadow = m.receiveShadow = true; if (ink && !/Glow/.test(m.name)) add.push(m); } });
  for (const m of add) { const l = new THREE.Mesh(m.geometry, M.line); l.userData.ink = true; m.add(l); }
  o.position.set(0, 0, 0); const w = new THREE.Group(); w.add(o); return w;
}
// plain geometry of a one-mesh prop (instanced coins, crates)
export function propGeo(name) { let g = null; got[name]?.traverse((m) => { if (m.isMesh && !g) g = m.geometry; }); return g; }
