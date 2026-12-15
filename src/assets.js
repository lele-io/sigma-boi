import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { RACKET } from "./rackets.js";
import { normalizeLook, HATS_COVER_HAIR, OUTFIT_FIT } from "./looks.js";

const RACKET_FAMILIES = ["classic", "aero", "blade", "storm", "seraph", "celestial"];
const NAMES = ["court", "lobby", "backdrop", "avatar", "shuttle", "weapon_bisento", "racket_cupidium", "cupid_fx", ...RACKET_FAMILIES.map((f) => "racket_" + f)];
const models = {};

// ---- art style: cel shading (3-band toon ramp) + inverted-hull ink outlines
let ramp = null;
export function toonRamp() {
  if (ramp) return ramp;
  const d = new Uint8Array([70, 150, 215, 255]);
  ramp = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  return ramp;
}
export const INK = new THREE.Color("#2b2033");

function toToon(m) {
  const t = new THREE.MeshToonMaterial({
    name: m.name, color: m.color.clone(), gradientMap: toonRamp(),
    emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0), emissiveIntensity: m.emissiveIntensity ?? 1,
    transparent: m.transparent, opacity: m.opacity, side: m.side, map: m.map || null, emissiveMap: /^Cupid_/.test(m.name) ? m.emissiveMap : null,   // textured models (weapon_bisento) keep their texture
  });
  return t;
}

// screen-space constant-width outline drawn from back faces
let outlineMat = null;
export function outlineMaterial() {
  if (outlineMat) return outlineMat;
  outlineMat = new THREE.ShaderMaterial({
    name: "Outline", side: THREE.BackSide,
    uniforms: { uWidth: { value: 0.006 }, uColor: { value: INK }, uAspect: { value: innerWidth / innerHeight } },
    vertexShader: `uniform float uWidth; uniform float uAspect;
      void main() {
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vec2 off = normalize((projectionMatrix * vec4(n, 0.0)).xy + 1e-5);
        off.x /= uAspect;
        clip.xy += off * uWidth * clip.w * min(1.0, 14.0 / max(clip.w, 1.0)) * 6.0 / 6.0;
        gl_Position = clip;
      }`,
    fragmentShader: `uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }`,
  });
  addEventListener("resize", () => (outlineMat.uniforms.uAspect.value = innerWidth / innerHeight));
  return outlineMat;
}
// same screen-space hull for skinned meshes: a basic material whose vertex shader pushes the skinned vertex out along its normal
let outlineSkinned = null;
function outlineSkinnedMaterial() {
  if (outlineSkinned) return outlineSkinned;
  const base = outlineMaterial();
  outlineSkinned = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, name: "OutlineSkinned" });
  outlineSkinned.onBeforeCompile = (sh) => {
    sh.uniforms.uWidth = base.uniforms.uWidth; sh.uniforms.uAspect = base.uniforms.uAspect;
    sh.vertexShader = "uniform float uWidth; uniform float uAspect;\n" + sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vec3 nOl = normalize(normalMatrix * objectNormal);
      vec2 offOl = normalize((projectionMatrix * vec4(nOl, 0.0)).xy + 1e-5);
      offOl.x /= uAspect;
      gl_Position.xy += offOl * uWidth * gl_Position.w * min(1.0, 14.0 / max(gl_Position.w, 1.0));`);
  };
  return outlineSkinned;
}
function addOutlines(root, skip = () => false) {
  const list = [];
  root.traverse((o) => { if (o.isMesh && !skip(o)) list.push(o); });
  for (const o of list) {
    if (o.isSkinnedMesh) {   // sibling skinned hull bound to the same skeleton (SkeletonUtils.clone re-binds it per player)
      const ol = new THREE.SkinnedMesh(o.geometry, outlineSkinnedMaterial());
      ol.name = o.name + "_ol"; ol.castShadow = false; ol.receiveShadow = false; ol.userData.outline = true; ol.frustumCulled = false;
      ol.position.copy(o.position); ol.quaternion.copy(o.quaternion); ol.scale.copy(o.scale);
      o.parent.add(ol); ol.bind(o.skeleton, o.bindMatrix);
      continue;
    }
    const ol = new THREE.Mesh(o.geometry, outlineMaterial());
    ol.name = o.name + "_ol"; ol.castShadow = false; ol.receiveShadow = false; ol.userData.outline = true;
    o.add(ol);
  }
}

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);   // models are meshopt-compressed (blender/build_models.py)
  const base = import.meta.env.BASE_URL + "models/";
  let done = 0;
  await Promise.all(NAMES.map(async (n) => {
    const g = await loader.loadAsync(base + n + ".glb");
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      o.material = n === "backdrop" && /^Far/.test(o.material.name)
        ? new THREE.MeshBasicMaterial({ name: o.material.name, color: o.material.color, fog: true })
        : toToon(o.material);
    });
    models[n] = g.scene;
    onProgress && onProgress(++done / NAMES.length);
  }));
  // richer, less washed-out palette for the big surfaces
  const recolor = { Stone: "#cdb79c", Grass: "#7fb257", GrassDark: "#4f8a4a", CourtA: "#d98a5f", CourtB: "#5f9ea3", Rock: "#8e7d93", Cream: "#efe0c2" };
  for (const n of ["court", "lobby", "backdrop"]) models[n].traverse((o) => { if (o.isMesh && recolor[o.material.name]) o.material.color.set(recolor[o.material.name]); });
  // tame very bright emissives for the daylight scene
  for (const n of ["court", "lobby"]) models[n].traverse((o) => { if (o.isMesh && /Rune|Line|Lantern/.test(o.material.name)) o.material.emissiveIntensity = o.material.name === "Lantern" ? 1.2 : 0.35; });
  // flat ground pieces don't cast shadows or get outlines
  const flat = /IslandTop|IslandRim|Underside|Plaza|Tiles|Side[AB]|Lines|Tufts|Net|Rune|Torus/;
  for (const n of ["court", "lobby"]) models[n].traverse((o) => { if (o.isMesh && flat.test(o.name)) o.castShadow = false; });
  models.backdrop.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  // ink lines on characters, gear and the bigger props
  // (small face strokes and trims stay outline-free: an ink hull would turn them into blobs)
  models.avatar.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });   // skinned bounds don't follow the pose
  addOutlines(models.avatar, (o) => /Nose|EarInner|Lace|Cuff|Sock|Eye|Shine|Lash|Lid|Brow|Mouth|Teeth|Scar|Stitch|Blush|Freckle|Bandaid|EyeBlack|Halo|Jewel|Details|Button|Aglet|Zip|Buckle|ClaspGem|Glass|Pocket|Knot|Tie|Logo|Seam|Stripe|Placket|Neckline|Waistband|Hem|Band[LR]|Pendant|Chain|Shades/.test(o.name));
  addOutlines(models.shuttle); addOutlines(models.racket_cupidium, (o) => /CupidGlow|Strings/.test(o.name));
  for (const f of RACKET_FAMILIES) addOutlines(models["racket_" + f], (o) => /Strings|Groove|Glow|GripTape|Orbit|Halo/.test(o.name));
  for (const n of ["court", "lobby"]) addOutlines(models[n], (o) => flat.test(o.name) || /tile|tuft|Banner/i.test(o.name) || o.material.emissiveIntensity > 1.5);
}

// deep clone with private copies of the materials we recolor
function cloneWith(name, tint = {}) {
  const o = models[name].clone(true);
  o.traverse((m) => {
    if (!m.isMesh || m.userData.outline) return;
    const t = tint[m.material.name];
    if (t) {
      m.material = m.material.clone();
      m.material.color.set(t.color);
      if (t.emissive != null) { m.material.emissive.set(t.color); m.material.emissiveIntensity = t.emissive; }
    }
  });
  return o;
}

export const getModel = (name) => cloneWith(name);
// plain geometry of one object in cupid_fx.glb (roses, hearts, wings...: cupidfx.js gives them their own shaders), baked to model space
const fxGeo = new Map();
export function fxGeometry(name) {
  if (fxGeo.has(name)) return fxGeo.get(name);
  const root = models.cupid_fx; root.updateMatrixWorld(true); const o = root.getObjectByName(name), g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(o.geometry.attributes)) { const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
  if (o.geometry.index) g.setIndex(o.geometry.index.clone()); g.applyMatrix4(o.matrixWorld); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.6; fxGeo.set(name, g); return g;
}

// Build a character: clone the rigged avatar (skeleton + every part variant, see blender/avatar_rig.py), keep the base pieces
// and the chosen "<slot>_<id>__*" pieces, recolor by material name. Bones: Hips Spine Chest Neck Head, Arm/Forearm/Hand,
// Leg/Shin/Foot (+L/R) — driven by anim.js.
const SLOT_KEY = { outfit: "outfit", hair: "hair", eyes: "eyeStyle", brows: "brows", mouth: "mouth", hat: "hat", face: "face", eyewear: "eyewear", neck: "neck", wrist: "wrist" };
const BUILD_K = { slim: 0.93, athletic: 1, strong: 1.07 };
export function makeAvatar(look, teamColor) {
  const L = normalizeLook(look);
  const root = cloneSkinned(models.avatar);
  const want = new Set(Object.entries(SLOT_KEY).map(([slot, key]) => `${slot}_${L[key]}`));
  const fit = OUTFIT_FIT[L.outfit] || OUTFIT_FIT.tee;
  const drop = [];
  root.traverse((o) => {
    const m = /^([a-z]+_[a-z]+)__/.exec(o.name);
    if (m && !want.has(m[1])) { drop.push(o); return; }
    if (/^base__CuffShort/.test(o.name)) { if (fit.sleeve !== "short") drop.push(o); }
    else if (/^base__Cuff/.test(o.name)) { if (!fit.cuff) drop.push(o); }
    if (HATS_COVER_HAIR.has(L.hat) && /^hair_[a-z]+__Tuft/.test(o.name)) drop.push(o);
  });
  for (const o of drop) o.removeFromParent();

  const legs = fit.legs === "skin" ? L.skin : L[fit.legs] || fit.legs;
  const colors = { Skin: L.skin, Hair: L.hairColor, Eye: L.eyes, Outfit1: L.c1, Outfit2: L.c2, HatMain: L.hatColor, HatBand: L.hatBand, Team: teamColor,
    Legs: legs, Legs2: legs, Sleeve: fit.sleeve === "none" ? L.skin : L.c1, Sleeve2: fit.sleeve === "long" ? L.c1 : L.skin, Cuff: L.c2, Undershirt: fit.sleeve === "none" ? L.skin : L.c1 };
  const cache = {};
  root.traverse((m) => {
    if (!m.isMesh || m.userData.outline) return;
    const n = m.material.name, c = colors[n];
    if (c == null) return;
    m.material = cache[n] || (cache[n] = m.material.clone());
    m.material.color.set(c);
  });
  // build: a touch wider / narrower body, head kept as is
  const k = BUILD_K[L.build] || 1;
  if (k !== 1) { root.scale.set(k, 1, k); const head = root.getObjectByName("Head"); if (head) head.scale.set(1 / k, 1, 1 / k); }
  root.userData.look = L;
  return root;
}

// frame paint: a pattern painted in the toon shader from object-space position (works without UVs; the toon pass drops textures)
const PATTERNS = { solid: 0, gradient: 1, stripes: 2, carbon: 3, flames: 4, stars: 5, split: 6, rings: 7, prism: 8 };
function paintFrame(mat, color2, pattern) {
  const m = mat.clone();
  m.userData.paint = { uColB: { value: new THREE.Color(color2) }, uPat: { value: PATTERNS[pattern] ?? 0 } };
  m.customProgramCacheKey = () => "rk-paint";
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.paint);
    sh.vertexShader = "varying vec3 vRk;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRk = position;");
    sh.fragmentShader = "uniform vec3 uColB; uniform int uPat; varying vec3 vRk;\n" + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      float x = vRk.x, y = vRk.y, mk = 0.0;
      if (uPat == 1) mk = smoothstep(0.42, 0.74, y);
      else if (uPat == 2) mk = step(0.5, fract((x * 0.8 + y) * 16.0));
      else if (uPat == 3) { vec2 c = floor(vec2(x + y, y - x) * 70.0); mk = mod(c.x + c.y, 2.0) * 0.55; }
      else if (uPat == 4) mk = smoothstep(0.0, 1.0, (y - 0.4) * 5.0 + 0.45 * sin(x * 70.0 + y * 30.0));
      else if (uPat == 5) { vec2 cell = floor(vec2(x, y) * 60.0); vec2 g = fract(vec2(x, y) * 60.0) - 0.5;
        float hh = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453); mk = hh > 0.8 ? 1.0 - smoothstep(0.08, 0.3, length(g)) : 0.0; }
      else if (uPat == 6) mk = step(0.0, x);
      else if (uPat == 7) mk = step(0.55, fract(y * 24.0));
      if (uPat == 8) {   // prism (Transcendent): an iridescent rainbow sweeping along the frame, tinted by the second color
        vec3 hue = clamp(abs(mod(fract(y * 2.2 + x * 1.5) * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(hue, uColB, 0.25) * 1.1, 0.7);
      } else
      diffuseColor.rgb = mix(diffuseColor.rgb, uColB, clamp(mk, 0.0, 1.0));`);
  };
  return m;
}

// pickleball paddle (built here, not in Blender): solid rounded face with an edge guard, short wrapped handle.
// Same layout as the racket models: grip butt at the origin, handle up +Y, face in the XY plane.
function makePaddle(r) {
  const g = new THREE.Group(), toon = (c, e) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), emissive: e ? new THREE.Color(c) : new THREE.Color(0), emissiveIntensity: e || 1 });
  const W = 0.105, y0 = 0.25, y1 = 0.62, rr = 0.05, shape = new THREE.Shape();
  shape.moveTo(-W, y0 + rr); shape.lineTo(-W, y1 - rr * 1.6); shape.quadraticCurveTo(-W, y1, -W + rr * 1.6, y1); shape.lineTo(W - rr * 1.6, y1);
  shape.quadraticCurveTo(W, y1, W, y1 - rr * 1.6); shape.lineTo(W, y0 + rr); shape.quadraticCurveTo(W, y0, W - rr, y0); shape.lineTo(-W + rr, y0); shape.quadraticCurveTo(-W, y0, -W, y0 + rr);
  const face = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 10 }), toon(r.frame));
  face.geometry.translate(0, 0, -0.007); face.material.name = "Frame"; face.name = "PaddleFace";
  const edgePts = shape.getPoints(40).map((v) => new THREE.Vector3(v.x, v.y, 0));
  const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePts, true), 80, 0.0105, 6, true), toon(r.accent, 1.4)); edge.material.name = "Accent"; edge.name = "PaddleEdge";
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.26, 8), toon("#1c1c22")); grip.position.y = 0.13; grip.material.name = "Grip";
  const tape = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.004, 4, 12), toon(r.accent)); tape.rotation.x = Math.PI / 2;
  for (let k = 0; k < 6; k++) { const t2 = tape.clone(); t2.position.y = 0.04 + k * 0.035; t2.rotation.y = 0.3; g.add(t2); }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.02, 10), toon(r.accent, 1.2)); cap.position.y = 0.0;
  const throat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), toon(r.frame)); throat.position.y = 0.255;
  // a few dots on the face (pickleball-paddle texture) in the accent color
  for (const [x, y] of [[-0.05, 0.5], [0.05, 0.5], [0, 0.43], [-0.05, 0.36], [0.05, 0.36]]) {
    for (const z of [-0.0105, 0.0105]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.008, 10), new THREE.MeshBasicMaterial({ color: r.accent })); d.position.set(x, y, z); if (z < 0) d.rotation.y = Math.PI; g.add(d); }
  }
  g.add(face, edge, grip, cap, throat);
  for (const m of [face, grip, throat]) { const ol = new THREE.Mesh(m.geometry, outlineMaterial()); ol.userData.outline = true; m.add(ol); }
  g.traverse((o) => { if (o.isMesh && !o.userData.outline) o.castShadow = true; });
  g.userData.accent = new THREE.Color(r.accent); g.userData.accentMat = edge.material;
  return g;
}

// Whitebeard's bisento (Murakumogiri): long dark pole, golden collar, broad curved blade. Same layout as the rackets
// (butt at the origin, up +Y); about 1.6x a racket's length so it reads as a polearm in a 1.7x boss's hand.
function makeBisento(r) {
  // the real Murakumogiri from Whitebeard's model (public/models/weapon_bisento.glb: "One Piece - WhiteBeard" by VorLucky, CC BY 4.0;
  // butt at the origin, 1.3 m up +Y). Held a third of the way up the shaft like a polearm (userData.grip), not by the butt.
  if (models.weapon_bisento) {
    const w = getModel("weapon_bisento"), g = new THREE.Group(); g.add(w);
    const ms = []; w.traverse((o) => { if (o.isMesh) ms.push(o); });
    for (const o of ms) { const ol = new THREE.Mesh(o.geometry, outlineMaterial()); ol.userData.outline = true; o.add(ol); }
    g.userData.accent = new THREE.Color(r.accent); g.userData.grip = 0.42; g.userData.rot = [-Math.PI / 2, 0, 0];
    return g;
  }
  const g = new THREE.Group(), toon = (c, e) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), emissive: e ? new THREE.Color(c) : new THREE.Color(0), emissiveIntensity: e || 1 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.86, 10), toon(r.frame)); pole.position.y = 0.43; pole.material.name = "Frame";
  const butt = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), toon(r.accent)); butt.position.y = 0.0;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.06, 12), toon(r.accent, 0.6)); collar.position.y = 0.87; collar.material.name = "Accent";
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 14), toon(r.accent)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.84;
  // blade: flat back edge, swelling curved cutting edge, pointed tip (in the XY plane)
  const s = new THREE.Shape();
  s.moveTo(-0.02, 0.0); s.lineTo(-0.024, 0.2); s.quadraticCurveTo(-0.02, 0.3, 0.012, 0.36);
  s.quadraticCurveTo(0.11, 0.26, 0.085, 0.1); s.quadraticCurveTo(0.07, 0.03, 0.03, 0.0); s.lineTo(-0.02, 0.0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 12 }), toon(r.frame2));
  blade.geometry.translate(0, 0.9, -0.004); blade.material.name = "Strings";
  const edgeLine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.012, 1.26, 0), new THREE.Vector3(0.11, 1.16, 0), new THREE.Vector3(0.085, 1.0, 0)), 16, 0.004, 4), toon("#ffffff", 0.8));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 8), toon("#3a2a1a")); grip.position.y = 0.16; grip.material.name = "Grip";
  g.add(pole, butt, collar, ring, blade, edgeLine, grip);
  for (const m of [pole, blade, collar]) { const ol = new THREE.Mesh(m.geometry, outlineMaterial()); ol.userData.outline = true; m.add(ol); }
  g.traverse((o) => { if (o.isMesh && !o.userData.outline) o.castShadow = true; });
  g.userData.accent = new THREE.Color(r.accent); g.userData.accentMat = collar.material;
  return g;
}

// shared bits for the code-built boss weapons
const wToon = (c, e) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), emissive: e ? new THREE.Color(c) : new THREE.Color(0), emissiveIntensity: e || 1 });
const wFinish = (g, outlined, accentMat, accent) => {
  for (const m of outlined) { const ol = new THREE.Mesh(m.geometry, outlineMaterial()); ol.userData.outline = true; m.add(ol); }
  g.traverse((o) => { if (o.isMesh && !o.userData.outline) o.castShadow = true; });
  g.userData.accent = new THREE.Color(accent); g.userData.accentMat = accentMat;
  return g;
};
// Higuruma's judge's gavel: wooden handle, a barrel head across the top with gold bands
function makeGavel(r) {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.5, 10), wToon(r.frame)); handle.position.y = 0.25; handle.material.name = "Frame";
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), wToon(r.frame)); knob.position.y = 0.0;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 16), wToon(r.frame2)); head.rotation.z = Math.PI / 2; head.position.y = 0.54;
  const faceA = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.025, 16), wToon(r.frame)); faceA.rotation.z = Math.PI / 2; faceA.position.set(0.1, 0.54, 0);
  const faceB = faceA.clone(); faceB.position.x = -0.1;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.006, 6, 20), wToon(r.accent, 0.15)); band.rotation.y = Math.PI / 2; band.position.set(0.05, 0.54, 0); band.material.name = "Accent";
  const band2 = band.clone(); band2.position.x = -0.05;
  g.add(handle, knob, head, faceA, faceB, band, band2);
  return wFinish(g, [handle, head], band.material, r.accent);
}
// Higuruma awakened: the Executioner's Sword, a long blade of light (self-lit, no outline so it glows)
function makeExecSword(r) {
  const g = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), wToon("#2a2620")); grip.position.y = 0.11; grip.material.name = "Grip";
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.04), wToon(r.accent, 0.8)); guard.position.y = 0.23;
  const s = new THREE.Shape(); s.moveTo(-0.035, 0); s.lineTo(-0.035, 0.86); s.lineTo(0, 0.98); s.lineTo(0.035, 0.86); s.lineTo(0.035, 0); s.lineTo(-0.035, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }),
    new THREE.MeshBasicMaterial({ color: "#fff6d0", toneMapped: false }));
  blade.geometry.translate(0, 0.245, -0.005); blade.material.name = "Accent";
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.05), new THREE.MeshBasicMaterial({ color: r.accent, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  glow.position.y = 0.73;
  g.add(grip, guard, blade, glow);
  return wFinish(g, [grip, guard], blade.material, r.accent);
}
// Sukuna's Kamutoke (summoned lightning weapon): a short dark staff with golden three-pronged vajra ends, red binding
function makeKamutoke(r) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.62, 10), wToon(r.frame)); shaft.position.y = 0.36; shaft.material.name = "Frame";
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.16, 10), wToon(r.frame2)); wrap.position.y = 0.36;
  const prongs = (y, dir) => {
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), wToon(r.accent, 0.5)); hub.position.y = y; g.add(hub);
    for (let k = 0; k < 3; k++) {
      const a = (k - 1) * 0.42, curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.sin(a) * 0.09, y + dir * 0.08, 0), new THREE.Vector3(Math.sin(a) * 0.03, y + dir * 0.19, 0));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, k === 1 ? 0.011 : 0.008, 6), wToon(r.accent, 0.5)));
    }
    return hub;
  };
  const top = prongs(0.68, 1); prongs(0.05, -1);
  // crackling lightning around the top
  const bolt = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.004, 4, 18), new THREE.MeshBasicMaterial({ color: "#ff5a6a", toneMapped: false })); bolt.position.y = 0.78; bolt.rotation.x = 1.1;
  g.add(shaft, wrap, bolt);
  return wFinish(g, [shaft], top.material, r.accent);
}

// Madara's gunbai (war fan): a big round fan on a short handle, red over white like the Uchiha crest, dark iron rim
function makeGunbai(r) {
  const g = new THREE.Group(), R0 = 0.2, cy = 0.44;
  const half = (a0, col) => { const m = new THREE.Mesh(new THREE.CircleGeometry(R0, 32, a0, Math.PI), wToon(col)); m.position.y = cy; return m; };
  const top = half(0, r.frame), bot = half(Math.PI, r.frame2); top.material.name = "Frame"; top.material.side = bot.material.side = THREE.DoubleSide;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R0, 0.012, 6, 40), wToon("#2a2626")); rim.position.y = cy;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(R0 * 2, 0.014, 0.018), wToon("#2a2626")); bar.position.y = cy;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.3, 8), wToon("#3a2418")); handle.position.y = 0.15; handle.material.name = "Grip";
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), wToon(r.accent, 0.2)); cap.position.y = 0.0; cap.material.name = "Accent";
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 14), wToon("#8a8a92")); ring.position.y = -0.04;
  g.add(top, bot, rim, bar, handle, cap, ring);
  return wFinish(g, [rim, handle], cap.material, r.accent);
}
// Aizen's zanpakuto (Kyoka Suigetsu): dark wrapped hilt, round gold guard, a long slim curved blade
function makeKatana(r) {
  const g = new THREE.Group();
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.24, 8), wToon(r.frame)); hilt.position.y = 0.12; hilt.material.name = "Grip";
  for (let k = 0; k < 6; k++) { const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), wToon(r.accent)); d.position.set(0, 0.02 + k * 0.04, 0); d.scale.set(1.3, 0.6, 1.3); g.add(d); }
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 16), wToon("#c9a24a", 0.2)); guard.position.y = 0.25;
  const s = new THREE.Shape(); s.moveTo(-0.016, 0); s.quadraticCurveTo(-0.02, 0.5, 0.02, 0.86); s.lineTo(0.03, 0.88); s.quadraticCurveTo(0.012, 0.5, 0.016, 0); s.lineTo(-0.016, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 16 }), wToon("#e8ecf4", 0.25));
  blade.geometry.translate(0, 0.256, -0.002); blade.material.name = "Strings";
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.86, 0.01), new THREE.MeshBasicMaterial({ color: r.accent, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  glow.position.y = 0.69; glow.material.name = "Accent";
  g.add(hilt, guard, blade, glow);
  const out = wFinish(g, [hilt, guard], guard.material, r.accent);
  // held like a real sword (owner: it pointed straight out of the fingers like a racket): the hilt crosses the fist, blade up,
  // gripped halfway along the hilt (same mounting as Whitebeard's bisento, mountRacket)
  out.userData.rot = [-Math.PI / 2, 0, 0]; out.userData.grip = 0.11;
  return out;
}
// Lucy's monowire (Rally Pass, Edgerunners season): a real monowire, not a racket (owner's ask). Owner's 2026-12-13 pass (after the
// anime / key art: no handle, a very thin yellow-white glowing wire that loops in long lasso curves):
// - no emitter / cuff: the wire leaves the hand itself, from a small glowing point
// - hot yellow-white core + thin yellow halo; ~2.6 m long, hanging in slow S-loops (droops toward the real floor: uDown)
// - swing = the wire lashes out straight and snaps back (crack)
// - while its holder is awakened a second wire comes out of the LEFT hand (Lucy has one in each wrist)
// - with Quickhack equipped a cyan hack spark runs down the wire on every hit (userData.onHit, called from match.applyHit)
// The wire is a straight tube bent in the vertex shader (uniforms driven by userData.anim, which Player calls every frame).
const MW_LEN = 2.6, MW_Y0 = 0.02;
function monoStrand(core, halo, phase) {
  const g = new THREE.Group();
  const U = { uT: { value: phase }, uAmp: { value: 0.3 }, uLen: { value: 1 }, uCrack: { value: 0 }, uDown: { value: new THREE.Vector3(0, -1, 0) },
    uDroop: { value: 0.4 }, uSpark: { value: -1 }, uSparkCol: { value: new THREE.Color("#7ff6ff").multiplyScalar(3) } };
  const bend = (m, key) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = "uniform float uT, uAmp, uLen, uCrack, uDroop;\nuniform vec3 uDown;\nvarying float vS;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        float s = clamp((position.y - ${MW_Y0.toFixed(3)}) / ${MW_LEN.toFixed(3)}, 0.0, 1.0); vS = s;
        float a = uAmp * pow(s, 1.15);
        float w = uT * 2.4 - s * 11.0;
        transformed.y = ${MW_Y0.toFixed(3)} + (position.y - ${MW_Y0.toFixed(3)}) * uLen;
        transformed.x += a * sin(w) + uCrack * s * s * 0.5 * sin(uT * 40.0 - s * 16.0);
        transformed.z += a * 0.8 * cos(w * 0.7 + 1.3);
        transformed += uDown * uDroop * s * s * ${MW_LEN.toFixed(3)} * uLen;`);
      sh.fragmentShader = "uniform float uSpark;\nuniform vec3 uSparkCol;\nvarying float vS;\n" + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        if (uSpark >= 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uSparkCol, smoothstep(0.09, 0.0, abs(vS - uSpark)));`);
    };
    m.customProgramCacheKey = () => "monowire2" + key;
    return m;
  };
  const wireMat = bend(new THREE.MeshBasicMaterial({ color: new THREE.Color(core).multiplyScalar(2.2), toneMapped: false }), "c"); wireMat.name = "Accent";
  const glowMat = bend(new THREE.MeshBasicMaterial({ color: halo, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), "h");
  const tube = (rad, seg) => { const geo = new THREE.CylinderGeometry(rad * 0.5, rad, MW_LEN, 5, seg, true); geo.translate(0, MW_Y0 + MW_LEN / 2, 0); return geo; };
  const wire = new THREE.Mesh(tube(0.0036, 96), wireMat), haloM = new THREE.Mesh(tube(0.016, 64), glowMat);
  wire.frustumCulled = haloM.frustumCulled = false;
  // the glowing point the wire leaves the hand from
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(core).multiplyScalar(3), toneMapped: false }));
  const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: halo, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  dot.position.y = bloom.position.y = MW_Y0;
  g.add(wire, haloM, dot, bloom);
  return { g, U, wireMat };
}
function makeMonowire(r) {
  const CORE = "#fffbe6", HALO = "#ffc84a";   // (UI + trail keep the orange-gold accent #ffa11f)
  const A = monoStrand(CORE, HALO, 0), g = A.g;
  let crack = 0, spark = -1, sparkN = 0, second = null;
  const down = new THREE.Vector3(), inv = new THREE.Matrix4();
  // one strand's look this frame: idle = long loose loops, charge = pulled in and taut, swing = lashes out straight then snaps back
  const drive = (S, obj, dt, st, ch) => {
    S.U.uT.value += dt;
    const amp = st === "swing" ? 0.04 : st === "charge" ? 0.18 - ch * 0.12 : 0.3;
    const len = st === "swing" ? 1.3 : st === "charge" ? 0.55 + ch * 0.2 : 0.85;
    const droop = st === "swing" ? 0 : st === "charge" ? 0.15 : 0.4;
    const k = (v) => Math.min(1, dt * v);
    S.U.uAmp.value += (amp - S.U.uAmp.value) * k(10);
    S.U.uLen.value += (len - S.U.uLen.value) * k(st === "swing" ? 30 : 7);   // the lash is near-instant, the snap back eases
    S.U.uDroop.value += (droop - S.U.uDroop.value) * k(6);
    S.U.uCrack.value = crack; S.U.uSpark.value = spark;
    obj.updateWorldMatrix(true, false); inv.copy(obj.matrixWorld).invert();
    S.U.uDown.value.copy(down.set(0, -1, 0).transformDirection(inv));
  };
  g.userData.anim = (dt, sw, p) => {
    const st = sw?.st, ch = st === "charge" ? sw.charge || 0 : 0;
    if (st === "swing") crack = 1;
    crack = Math.max(0, crack - dt * 3.2);
    if (spark >= 0) { spark += dt * 4.5; if (spark > 1) { sparkN--; spark = sparkN > 0 ? 0 : -1; } }
    drive(A, g, dt, st, ch);
    // second wire out of the left hand while awakened
    const awake = !!(p && (p.buffs?.awaken > 0 || p.remoteBuffs?.includes?.("awaken")));
    // (on the transformation's own left hand when one is up: the racket itself already follows the form's right hand)
    const handL = awake && (p.awForm?.obj?.getObjectByName("HandL") || p.avatar?.getObjectByName("HandL"));
    if (second && handL && second.g.parent !== handL) { second.g.removeFromParent(); second = null; }
    if (handL && !second) {
      second = monoStrand(CORE, HALO, 1.7);
      second.g.position.copy(g.position); second.g.position.x *= -1;
      second.g.quaternion.copy(g.quaternion); second.g.scale.copy(g.scale);
      second.wireMat.onBeforeRender = () => { if (!g.parent && second) { second.g.removeFromParent(); second = null; } };   // racket swapped
      handL.add(second.g);
    } else if (!handL && second) { second.g.removeFromParent(); second = null; }
    if (second) drive(second, second.g, dt, st, ch);
  };
  g.userData.onHit = (p) => { if (p?.skill === "quickhack") { spark = 0; sparkN = 2; } };
  const out = wFinish(g, [], A.wireMat, r.accent);
  out.userData.grip = 0.0; out.userData.keepInForm = true;   // a transformation keeps the wires (no aww_ weapon swap)
  return out;
}
// Mantis Blades (Rally Pass gold track): a forearm housing and a long curved, segmented blade with a hot pink edge
function makeMantis(r) {
  const g = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.2, 0.04), wToon(r.frame)); grip.position.y = 0.1; grip.material.name = "Grip";
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12), wToon("#8a8f9a")); hinge.rotation.z = Math.PI / 2; hinge.position.y = 0.22; hinge.material.name = "Frame";
  const s = new THREE.Shape();
  s.moveTo(-0.025, 0); s.lineTo(0.03, 0); s.quadraticCurveTo(0.05, 0.35, -0.02, 0.62); s.lineTo(-0.06, 0.66); s.quadraticCurveTo(-0.01, 0.35, -0.025, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 14 }), wToon("#d8dce6", 0.15));
  blade.geometry.translate(0, 0.24, -0.004); blade.material.name = "Strings";
  const edgeMat = new THREE.MeshBasicMaterial({ color: r.accent, toneMapped: false }); edgeMat.name = "Accent";
  const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.03, 0.24, 0), new THREE.Vector3(0.05, 0.59, 0), new THREE.Vector3(-0.055, 0.9, 0)), 20, 0.004, 4), edgeMat);
  for (let k = 0; k < 4; k++) { const seg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.014), wToon("#3a3a44")); seg.position.set(0.003, 0.3 + k * 0.1, 0); g.add(seg); }
  g.add(grip, hinge, blade, edge);
  return wFinish(g, [grip, hinge, blade], edgeMat, r.accent);
}
// Gorilla Arms (Rally Pass): a chunky chrome fist worn over the hand, orange-lit knuckle pistons. No handle: you punch it.
function makeGorilla(r) {
  const g = new THREE.Group();
  const fist = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.11), wToon(r.frame)); fist.position.y = 0.06; fist.material.name = "Frame";
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.12), wToon(r.frame2)); plate.position.y = 0.0; plate.material.name = "Grip";
  const litMat = new THREE.MeshBasicMaterial({ color: r.accent, toneMapped: false }); litMat.name = "Accent";
  const knuckles = [];
  for (let k = 0; k < 4; k++) {
    const kn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.12), wToon("#c9ccd6")); kn.position.set(-0.048 + k * 0.032, 0.14, 0); g.add(kn); knuckles.push(kn);
    const lit = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.008, 0.124), litMat); lit.position.set(-0.048 + k * 0.032, 0.115, 0); g.add(lit);
  }
  for (const sx of [-1, 1]) { const pis = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), wToon("#8a8f9a")); pis.position.set(sx * 0.072, 0.03, 0); g.add(pis); }
  g.add(fist, plate);
  const out = wFinish(g, [fist, plate], litMat, r.accent);
  out.userData.grip = 0.04; out.scale.setScalar(1.25);
  return out;
}
// Rebecca's Guts (Rally Pass gold track): a stubby shotgun that's mostly barrel, teal with hot pink trim, held by its grip
function makeGuts(r) {
  const g = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.05), wToon("#2a2a30")); grip.position.y = 0.07; grip.rotation.z = 0.25; grip.material.name = "Grip";
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.08), wToon(r.frame)); body.position.y = 0.2; body.material.name = "Frame";
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 14), wToon(r.frame)); barrel.position.y = 0.48;
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.05, 14), wToon(r.accent)); muzzle.position.y = 0.7;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), new THREE.MeshBasicMaterial({ color: "#0a0a0e" })); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.726;
  const stripeMat = new THREE.MeshBasicMaterial({ color: r.accent, toneMapped: false }); stripeMat.name = "Accent";
  for (const y of [0.34, 0.58]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.02, 14), stripeMat); st.position.y = y; g.add(st); }
  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.07), wToon(r.frame2)); pump.position.set(0, 0.45, 0.05);
  g.add(grip, body, barrel, muzzle, hole, pump);
  return wFinish(g, [grip, body, barrel, muzzle], stripeMat, r.accent);
}
// Hisoka's joker card: a playing card the size of a paddle face (canvas texture), held at its corner
let jokerTex = null;
function makeCard(r) {
  if (!jokerTex) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 360; const x = c.getContext("2d");
    x.fillStyle = "#f8f4ee"; x.fillRect(0, 0, 256, 360); x.strokeStyle = r.accent; x.lineWidth = 10; x.strokeRect(12, 12, 232, 336);
    x.fillStyle = "#1f1b24"; x.font = "bold 46px serif"; x.textAlign = "center"; x.fillText("♠", 40, 62); x.save(); x.translate(216, 300); x.rotate(Math.PI); x.fillText("♠", 0, 0); x.restore();
    x.fillStyle = r.accent; x.font = "bold 120px serif"; x.fillText("♦", 128, 168); x.fillStyle = "#1f1b24"; x.font = "bold 40px sans-serif"; x.fillText("JOKER", 128, 250);
    x.fillStyle = r.accent; x.font = "bold 46px serif"; x.fillText("♥", 128, 318);
    jokerTex = new THREE.CanvasTexture(c); jokerTex.colorSpace = THREE.SRGBColorSpace;
  }
  const g = new THREE.Group();
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.006), [0, 1, 2, 3].map(() => wToon("#f8f4ee")).concat([new THREE.MeshToonMaterial({ map: jokerTex, gradientMap: toonRamp() }), new THREE.MeshToonMaterial({ map: jokerTex, gradientMap: toonRamp() })]));
  card.position.y = 0.33; card.rotation.z = 0.12;
  const pinch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.006), wToon("#f8f4ee")); pinch.position.y = 0.07; pinch.material.name = "Grip";
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.43, 0.002), new THREE.MeshBasicMaterial({ color: r.accent, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  edge.position.copy(card.position); edge.rotation.z = 0.12; edge.material.name = "Accent";
  g.add(card, pinch, edge);
  return wFinish(g, [card], edge.material, r.accent);
}

// Event Horizon (the Singular racket, owner: "actual stuff and design, not a recolor"): a black hole for a head. Black void
// where the strings go, a bright photon ring hugging it, a hot accretion disk passing through it almost edge-on (Gargantua
// look) plus its lensed glow behind, two dark crescent guards with violet edges, shards orbiting the head, a head that floats
// free of the throat (three hovering rings in the gap) and a grip wound in glowing bands. Butt at the origin, up +Y, head in
// the XY plane like every racket. Spins / orbits on render (onBeforeRender), so it moves in the lobby and the loadout too.
function horizonTex() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), C = 128;
  const gr = g.createRadialGradient(C, C, 40, C, C, 128);
  gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.08, "rgba(255,250,230,1)"); gr.addColorStop(0.25, "rgba(255,190,90,1)");
  gr.addColorStop(0.5, "rgba(255,90,140,.9)"); gr.addColorStop(0.75, "rgba(170,80,255,.55)"); gr.addColorStop(1, "rgba(80,20,160,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = "destination-out";   // dark lanes so the spin reads
  for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = 50 + Math.random() * 70; g.strokeStyle = `rgba(0,0,0,${0.25 + Math.random() * 0.4})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); g.arc(C, C, r, a, a + 0.6 + Math.random() * 1.4); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.center.set(0.5, 0.5); return t;
}
function makeHorizon(r) {
  const g = new THREE.Group(), cy = 0.47, add = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const head = new THREE.Group(); head.position.y = cy; g.add(head);
  const voidM = new THREE.Mesh(new THREE.CircleGeometry(0.105, 40), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })); voidM.material.name = "Strings"; head.add(voidM);
  const photon = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.006, 6, 48), add("#fff4e0", 1)); head.add(photon);
  const lens = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.175, 48), add("#ffb35a", 0.0)); const tex = horizonTex(); lens.material.map = tex; lens.material.opacity = 0.85; lens.position.z = -0.004; head.add(lens);
  const disk = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.25, 64), add("#ffffff", 0.95)); disk.material.map = tex.clone(); disk.material.map.needsUpdate = true; disk.rotation.x = Math.PI / 2 - 0.22; head.add(disk);
  // the frame: two dark crescent guards with glowing violet edges, open at the sides where the disk passes
  const frameM = wToon(r.frame, 0); frameM.name = "Frame"; const edgeM = wToon(r.accent, 1.6); edgeM.name = "Accent";
  const crescents = [];
  for (const [a0, len] of [[0.35, 2.45], [Math.PI + 0.35, 2.45]]) {
    const c = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.016, 8, 40, len), frameM); c.rotation.z = a0; c.scale.set(1, 1.1, 1.4); head.add(c); crescents.push(c);
    const e = new THREE.Mesh(new THREE.TorusGeometry(0.183, 0.005, 6, 40, len), edgeM); e.rotation.z = a0; e.scale.set(1, 1.1, 1); head.add(e);
    for (const t of [0, 1]) { const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.06, 5), edgeM); const ang = a0 + t * len; tip.position.set(Math.cos(ang) * 0.165, Math.sin(ang) * 0.165 * 1.1, 0); tip.rotation.z = ang + (t ? 0 : Math.PI); head.add(tip); }
  }
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), edgeM); crown.position.y = 0.205; crown.scale.y = 1.8; head.add(crown);
  // shards orbiting the head on tilted paths
  const shards = [];
  for (let i = 0; i < 4; i++) { const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.011 + i * 0.002, 0), i % 2 ? edgeM : add("#e8d0ff", 1)); head.add(sh); shards.push({ m: sh, r: 0.2 + i * 0.018, sp: 1.6 + i * 0.5, ph: i * 1.7, tilt: 0.5 - i * 0.3 }); }
  // throat: two thin spines that stop short of the head, three hovering rings in the gap
  for (const sx of [-1, 1]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.13, 0.012), frameM); sp.position.set(sx * 0.016, 0.3, 0); sp.rotation.z = sx * -0.12; g.add(sp); }
  const floaters = [];
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.TorusGeometry(0.022 - i * 0.004, 0.003, 6, 20), edgeM); f.rotation.x = Math.PI / 2; f.position.y = 0.335 + i * 0.016; g.add(f); floaters.push(f); }
  // grip: dark wrap, glowing bands, a black pommel caught in its own little ring
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.25, 10), wToon("#120a1c")); grip.position.y = 0.125; grip.material.name = "Grip";
  for (let k = 0; k < 4; k++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0035, 5, 16), edgeM); band.rotation.x = Math.PI / 2; band.position.y = 0.05 + k * 0.055; g.add(band); }
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.03, 10), frameM); collar.position.y = 0.255;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), new THREE.MeshBasicMaterial({ color: 0x000000 })); pommel.position.y = -0.012;
  const pring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.003, 6, 24), add("#c77dff", 1)); pring.position.y = -0.012; pring.rotation.x = 1.2;
  g.add(grip, collar, pommel, pring);
  const t0 = performance.now();
  voidM.onBeforeRender = () => {
    const t = (performance.now() - t0) / 1000;
    disk.material.map.rotation = -t * 1.4; tex.rotation = t * 0.6; pring.rotation.z = t * 2;
    photon.material.opacity = 0.8 + 0.2 * Math.sin(t * 5);
    // Galactic Core (match sets userData.gc 0..1): the hole, its photon ring and disc swell up to 1.6x
    const u = g.userData; u.gcS = (u.gcS || 0) + ((u.gc || 0) - (u.gcS || 0)) * 0.08; const gk = 1 + u.gcS * 0.6;
    voidM.scale.setScalar(gk); photon.scale.setScalar(gk); lens.scale.setScalar(gk); disk.scale.setScalar(1 + u.gcS * 0.45);
    for (const s of shards) { const a = t * s.sp + s.ph; s.m.position.set(Math.cos(a) * s.r, Math.sin(a) * s.r * s.tilt, Math.sin(a) * s.r * 0.6); s.m.rotation.y = t * 3; }
    floaters.forEach((f, i) => { f.position.y = 0.335 + i * 0.016 + Math.sin(t * 2.5 + i) * 0.004; });
  };
  return wFinish(g, [grip, collar, ...crescents], edgeM, r.accent);
}
export function makeRacket(id, model) {
  let r = RACKET[id] || RACKET.practice;
  if (model) r = { ...r, model };
  if (r.model === "cupidium") {   // Cupidium (blender/racket_cupidium.py): own colors, no paint; userData = the bow anchors (cupidconvene.js)
    const o = cloneWith("racket_cupidium"); o.traverse((x) => { if (x.userData.bowTop) Object.assign(o.userData, x.userData); }); o.userData.gripAt = o.userData.grip; delete o.userData.grip;   // (`grip` = a number for mountRacket: how far up the shaft a weapon is held)
    o.userData.accent = new THREE.Color(r.accent); return o;
  }
  if (r.model === "paddle") return makePaddle(r);
  if (r.model === "bisento") return makeBisento(r);
  if (r.model === "gavel") return makeGavel(r);
  if (r.model === "execsword") return makeExecSword(r);
  if (r.model === "kamutoke") return makeKamutoke(r);
  if (r.model === "gunbai") return makeGunbai(r);
  if (r.model === "katana") return makeKatana(r);
  if (r.model === "card") return makeCard(r);
  if (r.model === "monowire") return makeMonowire(r);
  if (r.model === "mantis") return makeMantis(r);
  if (r.model === "gorilla") return makeGorilla(r);
  if (r.model === "guts") return makeGuts(r);
  if (r.model === "horizon") return makeHorizon(r);
  const light = new THREE.Color(r.accent).lerp(new THREE.Color("#ffffff"), 0.7);
  const o = cloneWith("racket_" + r.model, {
    Frame: { color: r.frame }, Trim: { color: r.frame2 }, GripTape: { color: r.accent },
    Strings: { color: "#" + light.getHexString() }, Accent: { color: r.accent, emissive: 1.6 },
  });
  o.userData.accent = new THREE.Color(r.accent);
  const painted = {};
  o.traverse((m) => {
    if (!m.isMesh || m.userData.outline) return;
    if (m.material.name === "Accent") o.userData.accentMat = m.material;
    if (m.material.name === "Frame") m.material = painted.f || (painted.f = paintFrame(m.material, r.frame2, r.pattern));
  });
  return o;
}
