// The Cupidium's convene (owner, 2026-12-14; reworked the same day): the 1 in 1,562,500 pull. A heart beats slowly in the dark, a silhouette
// archer draws a bow nobody can make out yet, its arrow flies in a high arch past the moon and bursts into a giant heart, and that heart slowly
// shrinks into the big heart on the real racket while the rest of the racket grows out of it. Then the name card.
// Same rules as Event Horizon (convene.js): own renderer + bloom on a full-screen overlay, never skipped (screens.js reveal), and
// everything comes from `this.t` (no CSS animations, no wall clock, seeded randomness), so `manual: true` + step(dt) records frame by frame.
// The bow is the real racket model (blender/racket_cupidium.py) drawn as a black shape with a pink contour (`dress(true)`): its "Arrow" object is
// taken off, nocked and fired, and the bowstring is drawn between the model's userData anchors (bowTop, bowBottom, nock) only here.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { makeRacket, makeAvatar, toonRamp } from "./assets.js";
import { Rig } from "./anim.js";
import { sfx } from "./sfx.js";
import { h } from "./ui.js";

// timeline (seconds)
const T = {
  beats: [0.9, 2.3, 3.7],     // a plain heart, beating slowly in the dark
  archer: 4.3, raised: 6.2,   // it sinks into the archer's chest, the rim light fades up, the bow is raised
  string: 6.5,                // the bowstring lights up, the camera starts pushing in
  lift: 6.65, nock: 7.3,      // the arrow leaves the racket and is nocked
  full: 8.5, release: 8.8,    // full draw, aimed up, then let go
  burst: 12.1,                // the arch ends: the arrowhead bursts into the giant heart
  turn: 13.9,                 // the heart has the sky to itself; it starts turning into the racket
  form: 14.2, slot: 17.2,     // it shrinks into the racket's own heart, the rest grows out of it
  hero: 17.3, card: 17.9, m1: 19.4, m2: 19.85, done: 20.2,
};
const PITCH = 0.5;            // how far up the archer aims (rad) = the slope the arch starts with
const ARCH = { L: 58 };       // length of the arch on the ground; its height follows from PITCH (L · tan / 4)
const HEART = { at: [0.125, 0.664, 0.012], size: 0.128, rot: -0.55 };   // the racket's biggest heart (model space): the giant heart ends up exactly there
const C = { hot: 0xff4f93, pink: 0xff7cb5, soft: 0xffd1e6 };
const SC = 1.4;               // racket size in the archer's hand (and in the hero shot: the camera moves in instead)
const BIG = 1.65;             // the arrow grows by this much while it is nocked / flying
const HERO = [0.5, 0.67, 0.9];   // where the racket's butt stands in the hero shot
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lin = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const seg = (t, a, b) => ease(lin(t, a, b));
const bump = (t, a, b, c, d) => seg(t, a, b) * (1 - seg(t, c, d));
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const glow = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...extra });

function canvasTex(w, hh, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = hh; draw(c.getContext("2d"), w, hh);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const stopsOn = (gr, stops) => { for (const [a, c] of stops) gr.addColorStop(a, c); return gr; };
const radial = (stops) => canvasTex(256, 256, (g, S) => { g.fillStyle = stopsOn(g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2), stops); g.fillRect(0, 0, S, S); });
// silhouette shading: flat black with a thin pink rim (a matcap: the look only depends on how far a surface turns from the camera)
const rimTex = () => radial([[0, "#000"], [0.8, "#000"], [0.9, "#7c2350"], [0.97, "#ff7cb5"], [1, "#ffc4de"]]);
const cloudTex = () => canvasTex(128, 128, (g, S) => { g.fillStyle = stopsOn(g.createLinearGradient(0, 0, 0, S), [[0, "#b04f93"], [0.3, "#6a2769"], [0.62, "#331046"], [1, "#1a0526"]]); g.fillRect(0, 0, S, S); });
// the giant heart: glossy candy, light from the top left, bright pink rim
const candyTex = () => canvasTex(256, 256, (g, S) => {
  g.fillStyle = stopsOn(g.createRadialGradient(S * 0.4, S * 0.34, 0, S * 0.5, S * 0.5, S * 0.52), [[0, "#ff8fbd"], [0.4, "#ff4f93"], [0.78, "#d42a72"], [0.93, "#ff7cb5"], [1, "#ffd1e6"]]); g.fillRect(0, 0, S, S);
  g.fillStyle = stopsOn(g.createRadialGradient(S * 0.36, S * 0.28, 0, S * 0.36, S * 0.28, S * 0.15), [[0, "rgba(255,255,255,.95)"], [0.45, "rgba(255,240,247,.6)"], [1, "rgba(255,200,225,0)"]]); g.fillRect(0, 0, S, S);
});
// four-point sparkle
const glintTex = () => canvasTex(128, 128, (g, S) => {
  const c = S / 2; g.translate(c, c); g.fillStyle = stopsOn(g.createRadialGradient(0, 0, 0, 0, 0, c), [[0, "#fff"], [0.12, "rgba(255,190,220,.5)"], [0.4, "rgba(255,90,160,.1)"], [1, "rgba(0,0,0,0)"]]); g.fillRect(-c, -c, S, S);
  g.fillStyle = stopsOn(g.createRadialGradient(0, 0, 0, 0, 0, c), [[0, "#fff"], [1, "rgba(255,160,205,0)"]]);
  for (const a of [0, Math.PI / 2]) { g.rotate(a); g.beginPath(); g.moveTo(-c, 0); g.quadraticCurveTo(0, 0, 0, -4); g.quadraticCurveTo(0, 0, c, 0); g.quadraticCurveTo(0, 0, 0, 4); g.quadraticCurveTo(0, 0, -c, 0); g.fill(); }
});
const skyTex = (R) => canvasTex(1024, 512, (g, W, H) => {
  g.fillStyle = stopsOn(g.createLinearGradient(0, 0, 0, H), [[0, "#07010b"], [0.45, "#12031b"], [0.62, "#2a0838"], [1, "#0c0210"]]); g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 34; i++) {
    const x = R() * W, y = H * (0.3 + R() * 0.4), r = 50 + R() * 130;
    g.fillStyle = stopsOn(g.createRadialGradient(x, y, 0, x, y, r), [[0, i % 3 ? "rgba(150,30,100,.10)" : "rgba(120,50,170,.12)"], [1, "rgba(0,0,0,0)"]]); g.fillRect(x - r, y - r, r * 2, r * 2);
  }
});
// a big pale full moon with a halo
const moonTex = (R) => canvasTex(1024, 1024, (g, S) => {
  const c = S / 2, r = S * 0.3; g.fillStyle = stopsOn(g.createRadialGradient(c, c, r * 0.9, c, c, c), [[0, "rgba(255,120,185,.55)"], [0.25, "rgba(205,70,160,.22)"], [1, "rgba(90,20,110,0)"]]); g.fillRect(0, 0, S, S);
  g.save(); g.beginPath(); g.arc(c, c, r, 0, 6.3); g.clip(); g.fillStyle = stopsOn(g.createRadialGradient(c - r * 0.35, c - r * 0.35, 0, c, c, r * 1.1), [[0, "#fff4fa"], [0.55, "#ffd3e7"], [1, "#e88fbd"]]); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r * 0.95, q = r * (0.04 + R() * 0.16), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d; g.fillStyle = `rgba(214,110,165,${0.10 + R() * 0.14})`; g.beginPath(); g.ellipse(x, y, q, q * (0.7 + R() * 0.3), R() * 3, 0, 6.3); g.fill(); }
  g.restore();
});
const raysTex = (R) => canvasTex(1024, 1024, (g, S) => {
  const c = S / 2;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * 6.283 + R() * 0.07, w = 0.008 + R() * 0.03, r0 = c * (0.2 + R() * 0.2), r1 = c * (0.65 + R() * 0.35);
    g.fillStyle = stopsOn(g.createRadialGradient(c, c, r0, c, c, r1), [[0, "rgba(255,255,255,0)"], [0.25, "rgba(255,235,245,.75)"], [1, "rgba(255,120,180,0)"]]);
    g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a - w) * r1, c + Math.sin(a - w) * r1); g.lineTo(c + Math.cos(a + w) * r1, c + Math.sin(a + w) * r1); g.fill();
  }
});

// puffy heart (point down, about 1 unit tall), domed on both sides
function heartGeo(n = 30, rings = 5) {
  const out = [], pos = [], idx = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([Math.sin(a) ** 3 * 0.53, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 30]); }
  for (const s of [1, -1]) {
    const base = pos.length / 3; pos.push(0, 0.05, s * 0.2);
    for (let k = 1; k <= rings; k++) { const r = Math.sin((k / rings) * Math.PI / 2), z = s * 0.2 * Math.sqrt(Math.max(0, 1 - r ** 2.2)); const m = r ** 2.4; out.forEach(([x, y], i) => { const a = (i / n) * Math.PI * 2; pos.push((x * m + Math.sin(a) * 0.36 * (1 - m)) * r, 0.05 + ((y - 0.05) * m + Math.cos(a) * 0.27 * (1 - m)) * r, z); }); }
    const tri = (a, b, c) => (s > 0 ? idx.push(a, c, b) : idx.push(a, b, c));
    for (let j = 0; j < n; j++) {
      const j1 = (j + 1) % n; tri(base, base + 1 + j, base + 1 + j1);
      for (let k = 0; k < rings - 1; k++) { const a = base + 1 + k * n, b = a + n; tri(a + j, b + j, a + j1); tri(a + j1, b + j, b + j1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// camera-facing strip through a list of points, rebuilt every frame (bowstring, arrow trail)
class Strip {
  constructor(n, color, k, map) {
    this.n = n; const g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const uv = new Float32Array(n * 4); for (let i = 0; i < n; i++) uv.set([0, 0.5, 1, 0.5], i * 4); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx); this.mesh = new THREE.Mesh(g, glow(color, 1, { vertexColors: true, map })); this.mesh.material.color.multiplyScalar(k); this.mesh.frustumCulled = false;
  }
  update(pts, width, cam, fade) {
    const p = this.mesh.geometry.attributes.position, c = this.mesh.geometry.attributes.color, d = V(), e = V();
    for (let i = 0; i < this.n; i++) {
      d.copy(pts[Math.min(this.n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]); e.copy(cam.position).sub(pts[i]); d.cross(e).normalize();
      const u = i / (this.n - 1), w = width(u) / 2, f = fade(u), q = pts[i];
      p.setXYZ(i * 2, q.x + d.x * w, q.y + d.y * w, q.z + d.z * w); p.setXYZ(i * 2 + 1, q.x - d.x * w, q.y - d.y * w, q.z - d.z * w);
      c.setXYZ(i * 2, f, f, f); c.setXYZ(i * 2 + 1, f, f, f);
    }
    p.needsUpdate = c.needsUpdate = true;
  }
}

// two-bone IK: puts `end` (the hand bone) at `target`, elbow toward `pole` (all world space)
function turn(bone, from, to) {   // swing a bone so its child moves from direction `from` to direction `to`
  const w = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize()));
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(w)); bone.updateWorldMatrix(false, true);
}
function reach(upper, fore, end, target, pole) {
  const at = (o) => o.getWorldPosition(V());
  upper.updateWorldMatrix(true, true);
  const a = at(upper), l1 = a.distanceTo(at(fore)), l2 = at(fore).distanceTo(at(end)), to = target.clone().sub(a), d = Math.min(to.length(), (l1 + l2) * 0.999); to.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), pv = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
  const elbow = a.clone().addScaledVector(to, x).addScaledVector(pv, y), tip = a.clone().addScaledVector(to, d);
  turn(upper, at(fore).sub(a), elbow.sub(a)); const f = at(fore); turn(fore, at(end).sub(f), tip.sub(f));
}

// The torso pieces carry some arm weight, which stretches the shirt into a cape in a full draw: give that weight to the spine (on a copy).
function stiffTorso(o) {
  const g = o.geometry, P = g.attributes.position, bones = o.skeleton.bones, at = (n) => bones.findIndex((b) => b.name === n), spine = [at("Hips"), at("Spine"), at("Chest")];
  let lo = 9, hi = 0; for (let i = 0; i < P.count; i++) { const x = Math.abs(P.getX(i)); lo = Math.min(lo, x); hi = Math.max(hi, x); }
  if (lo > 0.05 || hi > 0.26 || spine.includes(-1)) return;   // arms and sleeves have nothing near the middle, the hands reach further out
  const c = g.clone(), J = c.attributes.skinIndex;
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i);
    for (let k = 0; k < 4; k++) if (/^(Arm|Forearm|Hand)/.test(bones[J.getComponent(i, k)].name)) J.setComponent(i, k, spine[y > 0.78 ? 2 : y > 0.6 ? 1 : 0]);
  }
  o.geometry = c;
}

export class CupidiumConvene {
  constructor({ racketId = "cupidium", card, look, onDone, manual = false } = {}) {
    this.t = 0; this.card = card; this.onDone = onDone; this.events = new Set(); this.rand = rng(20261214); this.shakeR = rng(7); this.kick = 0;
    this.el = h("div", { class: "hzc cpc" });
    this.canvas = h("canvas", { class: "hzc-cv" }); this.blackout = h("div", { class: "hzc-black" }); this.beatC = h("canvas", { class: "hzc-cv cpc-beat" });
    this.flash = h("div", { class: "hzc-flash" }); this.ui = h("div", { class: "hzc-ui" });
    this.el.append(this.canvas, this.blackout, this.beatC, this.flash, this.ui); document.body.append(this.el);
    const R = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setClearColor(0x000000, 1); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(40, 1, 0.03, 400); this.scene.add(this.camera);
    this.composer = new EffectComposer(R, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })); this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass((this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.45, 1))); this.composer.addPass(new OutputPass());
    this.buildSky(); this.buildRacket(racketId); this.buildArcher(look); this.buildFx(); this.buildCard();
    this.resize = this.resize.bind(this); addEventListener("resize", this.resize); this.resize();
    if (!manual) { let last = performance.now(); const loop = (now) => { if (this.dead) return; this.step(Math.min(0.05, (now - last) / 1000)); last = now; this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
  }

  // ---------------------------------------------------------------- build
  points(n, size) {
    const g = new THREE.BufferGeometry(); for (const k of ["position", "color"]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: this.dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); p.frustumCulled = false; return p;
  }

  buildSky() {
    const S = this.scene, R = this.rand; this.dot = radial([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,.55)"], [1, "rgba(255,255,255,0)"]]);
    this.sky = new THREE.Group(); S.add(this.sky);   // follows the camera
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex(R), side: THREE.BackSide, depthWrite: false })); this.sky.add(this.dome);
    const st = this.stars = this.points(1500, 1.2), P = st.geometry.attributes.position, K = st.geometry.attributes.color; this.sky.add(st);
    for (let i = 0; i < 1500; i++) {
      const u = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u), b = 0.25 + R() ** 2 * 0.75, w = R() < 0.3;
      P.setXYZ(i, Math.cos(a) * q * 150, u * 150, Math.sin(a) * q * 150); K.setXYZ(i, b, b * (w ? 0.7 : 0.92), b * (w ? 0.86 : 1));
    }
    S.add((this.hemi = new THREE.HemisphereLight(0xffe6f2, 0x6a3070, 0)));
    this.keyL = new THREE.DirectionalLight(0xffffff, 0); this.keyL.position.set(1.5, 3, 4); S.add(this.keyL);

    // the moon the arch crosses, and a sea of clouds under it
    this.flight = new THREE.Group(); S.add(this.flight); this.flight.visible = false;
    const moon = this.moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: moonTex(R), transparent: true, depthWrite: false, toneMapped: false })); moon.position.set(ARCH.L * 0.56, 8.5, -62); moon.scale.setScalar(46); moon.renderOrder = -2; this.flight.add(moon);
    const puffs = [], o = new THREE.Object3D();
    for (let i = 0; i < 150; i++) {
      const far = i % 3 === 0, x = -14 + R() * 96, z = far ? -34 - R() * 22 : -24 + R() * 30, y = far ? -7 - R() * 4 : -6.5 - R() * 4.5 - Math.max(0, z) * 0.25, s = (far ? 2.2 : 1.1) * (0.7 + R() * 0.9);
      for (let k = 0; k < 15; k++) { const u = (k / 14) * 2 - 1, top = 1 - u * u; puffs.push([x + (u * 2.6 + (R() - 0.5) * 0.7) * s, y + R() * 0.8 * s * top, z + (R() - 0.5) * 0.7 * s, (0.45 + 0.85 * top * (0.5 + R() * 0.5)) * s]); }
    }
    this.cloudM = new THREE.MeshMatcapMaterial({ matcap: cloudTex() }); const cl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), this.cloudM, puffs.length); cl.frustumCulled = false;
    puffs.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.scale.set(s, s * 0.72, s); o.updateMatrix(); cl.setMatrixAt(i, o.matrix); }); this.flight.add(cl);
    const L = 420; this.lines = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), glow(C.soft, 0.5), L); this.lines.frustumCulled = false; this.lineD = [];
    for (let i = 0; i < L; i++) { const a = R() * 6.283, d = 1.5 + R() * 9; this.lineD.push({ u: R() * 1.15, y: Math.sin(a) * d, z: Math.cos(a) * d, l: 0.7 + R() * 2.6, w: 0.004 + R() * 0.011 }); }
    this.flight.add(this.lines);
  }

  buildRacket(id) {
    const rk = this.rk = makeRacket(id), A = rk.userData; this.scene.add(rk);
    this.an = {}; for (const [k, name] of [["top", "bowTop"], ["bot", "bowBottom"], ["nock", "nock"], ["tail", "arrowTail"], ["tip", "arrowTip"]]) this.an[k] = V(...A[name]);
    this.grip = V(0, 0.33, 0); this.strings = rk.getObjectByName("CupidStrings");
    // the Arrow comes off the racket: from here on it is placed in world space (tail position, rotation, scale)
    const ar = this.arrow = rk.getObjectByName("Arrow"); this.scene.add(ar); ar.matrixAutoUpdate = false; ar.traverse((o) => (o.frustumCulled = false));
    this.level = Math.atan2(this.an.tip.y - this.an.tail.y, this.an.tail.x - this.an.tip.x);
    this.dir0 = this.an.tip.clone().sub(this.an.tail).normalize(); this.alen = this.an.tip.distanceTo(this.an.tail);
    this.qBow = Q(Y, Math.PI).multiply(Q(Z, this.level));   // arrow level, pointing at +X
    this.headL = new THREE.PointLight(C.pink, 0, 3, 1.5); this.scene.add(this.headL);
    // two sets of clothes: a silhouette (black shape, pink contour behind it) and the real materials, which can also be revealed outward from a point
    this.rev = { uC: { value: V() }, uR: { value: 99 }, uE: { value: 0 } };
    this.sil = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, side: THREE.DoubleSide }); this.con = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { uK: { value: 0 }, uW: { value: 0.0045 }, uA: { value: 1.6 } },
      vertexShader: `uniform float uW, uA; void main(){ vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec2 o = normalize((projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy + 1e-5); o.x /= uA; c.xy += o * uW * c.w; gl_Position = c; }`,
      fragmentShader: "uniform float uK; void main(){ gl_FragColor = vec4(vec3(1.0, 0.36, 0.62) * uK * 1.25, 1.0); }" });
    this.parts = []; for (const root of [rk, ar]) root.traverse((o) => { if (o.isMesh) this.parts.push({ o, real: this.revealMat(o.material), ol: !!o.userData.outline, ar: root === ar }); });
    this.dress(true, true);
  }
  // a copy of a racket material that only shows within uR of uC (world space), with a burning pink edge where it is still growing
  revealMat(src) {
    const m = src.clone(), rev = this.rev, was = src.onBeforeCompile?.bind(src), edge = src.isShaderMaterial ? "" : "gl_FragColor.rgb += vec3(2.6, 0.55, 1.2) * smoothstep(0.075, 0.0, uR - rdR) * uE;";
    const patch = (vs, fs) => [vs.replace(/void main\s*\(\)\s*\{/, "varying vec3 vWr; void main() { vWr = (modelMatrix * vec4(position, 1.0)).xyz;"),
      fs.replace(/void main\s*\(\)\s*\{/, `uniform vec3 uC; uniform float uR, uE; varying vec3 vWr; void main() { vec3 rq = vWr - uC; float rdR = length(rq) + 0.018 * sin(rq.x * 60.0 + rq.y * 23.0) + 0.018 * sin(rq.y * 71.0 - rq.x * 31.0); if (rdR > uR) discard;`).replace(/\}\s*$/, edge + "}")];
    if (src.isShaderMaterial) { [m.vertexShader, m.fragmentShader] = patch(src.vertexShader, src.fragmentShader); m.uniforms = { ...src.uniforms, ...rev }; }
    else { m.onBeforeCompile = (sh, r) => { was?.(sh, r); Object.assign(sh.uniforms, rev); [sh.vertexShader, sh.fragmentShader] = patch(sh.vertexShader, sh.fragmentShader); }; m.customProgramCacheKey = () => "cupReveal" + (src.customProgramCacheKey?.() || "") + src.uuid; }
    return m;
  }
  dress(bow, arrow) { for (const p of this.parts) { const on = p.ar ? arrow : bow; p.o.material = !on ? p.real : p.ol ? this.con : this.sil; p.o.renderOrder = on ? (p.ol ? 2 : 3) : 0; } }

  buildArcher(look) {
    const av = this.archer = makeAvatar(look || {}, "#000000"); this.scene.add(av);
    this.rim = new THREE.MeshMatcapMaterial({ matcap: rimTex(), transparent: true });
    this.fringe = this.rim.clone(); Object.assign(this.fringe, { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 2000 });   // fringe tips that barely poke through the face stay hidden
    this.flat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true });
    this.feather = new THREE.MeshMatcapMaterial({ matcap: this.rim.matcap, transparent: true });
    av.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.outline || /Nose|EarInner|Lace|Eye|Shine|Lash|Lid|Brow|Mouth|Teeth|Scar|Stitch|Blush|Freckle|Bandaid|Logo|Seam|Stripe|Placket|Button/i.test(o.name)) { o.visible = false; return; }
      o.material = /Ear|Neckline|Waistband|Hem|Tongue/.test(o.name) ? this.flat : /Fringe/.test(o.name) ? this.fringe : this.rim; o.frustumCulled = false; if (o.isSkinnedMesh) stiffTorso(o);   // inner pieces get no rim, so the body reads as one shape
    });
    this.rig = new Rig(av); this.bone = (n) => av.getObjectByName(n);
    // feathered wings: three rows of flattened feathers fanned from each shoulder blade
    const fg = new THREE.SphereGeometry(1, 12, 10), p = fg.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = Math.max(0, -p.getY(i)) ** 2; p.setX(i, p.getX(i) * (1 - k * 0.55) + k * 0.25); }   // tapers and curls toward the tip
    fg.translate(0, -0.9, 0); fg.computeVertexNormals();
    this.wings = [1, -1].map((s) => {
      const w = new THREE.Group(), f = []; w.position.set(s * 0.07, 0.9, -0.15); w.scale.x = s; av.add(w);
      for (const [n, len, wd, z, drop] of [[9, 0.34, 0.062, -0.035, 0.1], [8, 0.23, 0.056, -0.012, 0.06], [6, 0.14, 0.05, 0.012, 0.02]])
        for (let i = 0; i < n; i++) { const u = i / (n - 1), m = new THREE.Mesh(fg, this.feather); m.scale.set(wd, len * (0.62 + 0.38 * Math.sin(u * 2.4 + 0.5)), 0.02); m.position.z = z + i * 0.002; w.add(m); f.push({ m, u, drop }); }
      return { w, f, s };
    });
  }

  buildFx() {
    const S = this.scene, R = this.rand, plane = new THREE.PlaneGeometry(1, 1), card = (color, map) => { const m = new THREE.Mesh(plane, glow(color, 0, { map })); S.add(m); return m; };
    const halo = radial([[0, "rgba(255,170,210,.9)"], [0.25, "rgba(255,90,160,.45)"], [0.6, "rgba(190,50,150,.12)"], [1, "rgba(120,20,110,0)"]]), rays = raysTex(R);
    this.halo = card(0xffffff, halo); this.pulse = card(0xffffff, halo); this.bigGlow = card(0xffffff, halo);
    this.rays = card(C.soft, rays); this.heroRays = card(C.pink, rays); this.spark = card(0xffffff, glintTex()); this.spark.material.color.multiplyScalar(1.8);
    const soft = canvasTex(64, 4, (g, w, hh) => { g.fillStyle = stopsOn(g.createLinearGradient(0, 0, w, 0), [[0, "#000"], [0.5, "#fff"], [1, "#000"]]); g.fillRect(0, 0, w, hh); });
    this.str = new Strip(33, 0xffc9e2, 2.6, soft); this.strGlow = new Strip(33, C.hot, 1.2, soft); this.trail = new Strip(70, C.pink, 1.1, soft); this.trailCore = new Strip(70, 0xffd9ea, 2.2, soft);   // brighter than 1 = blooms
    S.add(this.str.mesh, this.strGlow.mesh, this.trail.mesh, this.trailCore.mesh);

    // puffy hearts: one instanced pool, placed from the clock
    const toon = (c, e, k) => new THREE.MeshToonMaterial({ color: c, emissive: e, emissiveIntensity: k, gradientMap: toonRamp() });
    this.HN = 190; this.hearts = new THREE.InstancedMesh(heartGeo(), toon(0xffffff, 0x7a1238, 0.9), this.HN); this.hearts.frustumCulled = false; S.add(this.hearts);
    const cols = [0xff4f93, 0xff7cb5, 0xffa6cd, 0xe8306f].map((c) => new THREE.Color(c)); this.hd = [];
    for (let i = 0; i < this.HN; i++) { this.hearts.setColorAt(i, cols[i % 4]); this.hd.push({ a: R() * 6.283, b: R(), c: R(), d: R(), e: R(), s: 0.6 + R() * 0.8 }); }
    this.big = new THREE.Mesh(heartGeo(96, 24), new THREE.MeshMatcapMaterial({ matcap: candyTex(), transparent: true })); this.big.visible = false; S.add(this.big);

    // gold sparkles around the racket
    this.gold = this.points(130, 0.034); S.add(this.gold);
    this.gd = Array.from({ length: 130 }, () => ({ a: R() * 6.283, r: 0.2 + R() * 0.75, y: R() * 1.5, s: 0.2 + R() * 0.6, p: R() * 6.283 }));
  }

  // name card (DOM, positioned by step()); both I's of CUPIDIUM are small arrows
  buildCard() {
    const c = this.card || {}, arrow = () => {
      const s = h("i", { class: "cpc-arrow" });
      s.innerHTML = `<svg viewBox="0 0 24 64"><path d="M12 15V60" stroke="#ffe38a" stroke-width="4.4" stroke-linecap="round"/><path d="M12 19C5 14 2 10 2 6.5C2 3 4.6 1 7.2 1C9.4 1 11.2 2.4 12 4.2C12.8 2.4 14.6 1 16.8 1C19.4 1 22 3 22 6.5C22 10 19 14 12 19Z" transform="rotate(180 12 10)" fill="#ff4f93" stroke="#fff" stroke-width="1.6"/><path d="M12 45L4 52M12 51L4 58M12 45L20 52M12 51L20 58" stroke="#ffd1e6" stroke-width="3.6" stroke-linecap="round"/></svg>`;
      return s;
    };
    this.letters = [];
    const line = (txt, cls) => h("div", { class: cls }, ...[...txt].map((ch) => { const e = h("span", { class: "hzc-l" }, cls === "cpc-l2" && ch === "I" ? arrow() : ch === " " ? " " : ch); this.letters.push(e); return e; }));
    this.nameEl = h("div", { class: "hzc-name", "aria-label": "Cupidium" }, line("CUPIDIUM", "cpc-l2"));
    this.lastM = this.letters[this.letters.length - 1];
    this.rarEl = h("div", { class: "hzc-rar" }, h("div", { class: "cpc-odds" }, c.sub || "CUPIDIUM · 1 IN 1,562,500"), c.status || "");
    this.statsEl = h("div", { class: "hzc-stats" }, c.stats || "");
    this.btn = h("button", { class: "btn hot hzc-go", onclick: () => this.close() }, c.button || "Continue");
    this.cardEl = h("div", { class: "hzc-card" }, this.nameEl, this.rarEl, this.statsEl, this.btn); this.ui.append(this.cardEl);
    const R = rng(99); this.petal = this.letters.map(() => ({ x: (R() - 0.5) * 120, p: R() * 6.283, w: 20 + R() * 34, r: (R() - 0.5) * 240 }));
  }

  resize() {
    const w = innerWidth, hh = innerHeight;
    this.renderer.setSize(w, hh, false); this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, hh); this.camera.aspect = w / hh; if (this.con) this.con.uniforms.uA.value = w / hh; this.narrow = w / hh < 1;
    this.camera.fov = this.narrow ? 62 : 40; this.camera.updateProjectionMatrix(); this.beatC.width = w; this.beatC.height = hh;
  }
  once(id, at, fn) { if (this.t >= at && !this.events.has(id)) { this.events.add(id); fn(); } }

  // ---------------------------------------------------------------- per frame
  step(dt) {
    this.t += dt; const t = this.t; this.kick = Math.max(0, this.kick - dt * 0.35);
    this.away = t > T.release + 0.6 && t < T.turn;   // the camera is off with the arrow: archer and racket are not drawn
    this.sounds(); this.stepBow(t); this.stepArcher(t); this.stepArrow(t); this.stepCamera(t); this.stepFx(t); this.stepScreen(t); this.cardStep(t);
    this.composer.render(dt);
  }

  // where the racket is: raised by the archer, held, then upright on its own for the hero shot
  stepBow(t) {
    const up = seg(t, T.archer + 0.3, T.raised), rk = this.rk, aim = PITCH * seg(t, T.string + 0.3, T.full - 0.1), late = t >= T.turn;
    if (late !== this.late || (t >= T.release) !== this.lit) { this.late = late; this.lit = t >= T.release; this.dress(!late, !this.lit); }   // the arrow lights up as it leaves, the bow only at the end
    const hand = this.hand = V(0.30, 0.50, 0.30).lerp(V(0.50, 0.80, 0.25), up); hand.y += Math.sin(t * 1.7) * 0.006 + Math.sin(up * Math.PI) * 0.05 + aim * 0.36; hand.x -= aim * 0.08;
    const rec = t > T.release ? Math.exp(-(t - T.release) * 7) * Math.sin((t - T.release) * 34) * 0.05 : 0;
    const q = Q(Z, aim + rec - 1.15 * (1 - up)).multiply(this.qBow);   // head low, then level, then up
    const pos = hand.clone().sub(this.grip.clone().multiplyScalar(SC).applyQuaternion(q));
    if (late) {
      const spin = Math.max(0, t - T.card) * (Math.PI * 2 / 8) * seg(t, T.card, T.card + 1);   // a full turn every 8 s while the card is up
      q.copy(Q(Y, spin - 0.5 * (1 - seg(t, T.form + 0.6, T.slot)))); pos.set(...HERO).add(V(0, Math.sin(Math.max(0, t - T.hero) * 1.2) * 0.012, 0));
    }
    rk.position.copy(pos); rk.quaternion.copy(q); rk.scale.setScalar(SC); rk.updateMatrixWorld(true);
    rk.visible = t >= T.archer && !this.away;
    this.w = {}; for (const k in this.an) this.w[k] = rk.localToWorld(this.an[k].clone());
    this.head = rk.localToWorld(V(-0.06, 0.575, 0)); this.heartAt = rk.localToWorld(V(...HEART.at));
    // the string: rest -> full draw (back along the arrow) -> snaps forward and rings
    this.draw = seg(t, T.nock, T.full); const d = V(Math.cos(aim), Math.sin(aim), 0); this.full = this.w.nock.clone().addScaledVector(d, -0.36).add(V(0, 0, 0.06));
    const k = t - T.release, pull = k < 0 ? this.draw : k < 0.03 ? 1 - k / 0.03 : Math.exp(-k * 5) * Math.cos(k * 62) * 0.16;
    this.np = this.w.nock.clone().lerp(this.full, pull);
    if (!this.fireP && k >= 0) this.fireP = this.full.clone();   // where the arrow left from
  }

  stepArcher(t) {
    const r = this.rig, up = seg(t, T.archer + 0.3, T.raised), pull = t < T.release ? this.draw : 0, off = 0, av = this.archer;
    const rim = this.rimK = seg(t, T.archer, T.archer + 1.3); this.con.uniforms.uK.value = rim;
    this.rim.color.setScalar(rim); this.fringe.color.setScalar(rim); this.feather.color.setScalar(rim * 0.85);
    av.visible = !this.away && t < T.turn;
    if (!av.visible) return;
    av.position.set(-0.35 * off, 0, -1.3 * off); av.rotation.y = 0.12; r.reset();
    r.set("LegL", 0, 0, 0.26); r.set("LegR", 0, 0, -0.26); r.set("ShinL", 0.05); r.set("ShinR", 0.05); r.set("FootL", 0, 0.5, -0.2); r.set("FootR", 0, 0, 0.2);
    r.set("Spine", 0, 0.05, 0.06 + pull * 0.12); r.set("Chest", -0.04 + Math.sin(t * 1.7) * 0.012, 0, 0.03 + pull * 0.10);   // leans back as they aim up
    r.set("Neck", 0, 0.3 * up, 0.02 * pull); r.set("Head", 0.02 - 0.16 * pull, 0.75 * up, 0.04 * pull);
    av.updateMatrixWorld(true);
    const letgo = 0, down = (x) => V(x, 0.5, 0.14).add(av.position);
    reach(this.bone("ArmL"), this.bone("ForearmL"), this.bone("HandL"), this.hand.clone().add(V(-0.07, 0.005, -0.03)).lerp(down(0.28), letgo), V(0.1, -1, 0.1));
    // drawing hand: at the side, then on the string, then flung back by the release
    const tgt = down(-0.3);
    if (t < T.release) tgt.lerp(this.np.clone().add(V(-0.06, -0.03, -0.03)), seg(t, T.string + 0.1, T.nock - 0.05));
    else tgt.copy(this.full).lerp(V(-0.42, 0.98, 0.14), 1 - Math.exp(-(t - T.release) * 16)).lerp(down(-0.3), letgo);
    reach(this.bone("ArmR"), this.bone("ForearmR"), this.bone("HandR"), tgt, V(-1, 0.45, 0.1));
    // wings: half open, opening a little more with the draw, kicked by the release
    const snap = t > T.release ? Math.exp(-(t - T.release) * 5) * Math.sin((t - T.release) * 14) : 0, open = 0.42 + 0.2 * up + 0.12 * pull + snap * 0.22 + Math.sin(t * 1.3) * 0.02 - off * 0.2;
    for (const { w, f, s } of this.wings) {
      const op = open * (s > 0 ? 1 - 0.35 * up : 1);   // the wing behind the bow stays tucked so the bow reads clearly
      w.rotation.set(0.1, s * 0.25, s * 0.1);
      for (const { m, u, drop } of f) { const arm = 0.1 + u * 0.36; m.position.x = 0.02 + arm * Math.sin(0.9 + op * 0.9) * (0.35 + 0.65 * u) + drop * 0.2; m.position.y = arm * Math.cos(0.9 + op * 0.2) * 1.15 - drop; m.rotation.z = 0.35 + op * 2.35 * u; }
    }
  }

  // a true arch: starts along the aimed arrow, hangs a little at the top, comes down as steep as it went up. after = the same curve, carried on
  flightPos(t) {
    const D = T.burst - T.release, x = (Math.min(t, T.burst) - T.release) / D, u = Math.max(0, x + Math.sin(x * Math.PI * 2) * 0.055), p = this.fireP;
    return V(p.x + ARCH.L * u, p.y + ARCH.L * Math.tan(PITCH) * u * (1 - u), p.z - 1.5 * Math.sin(u * Math.PI));
  }
  place(tail, q, s) {
    const a = this.arrow, n = this.an.tail; a.matrix.compose(tail, q, V(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-n.x, -n.y, -n.z)); a.matrixWorldNeedsUpdate = true;
    this.aTip = tail.clone().addScaledVector(this.dir0.clone().applyQuaternion(q), this.alen * s);
  }
  // the arrow: in its slot -> lifted out toward the camera -> nocked -> drawn -> fired -> (burst) -> flies back into the slot
  stepArrow(t) {
    const qr = this.rk.quaternion, a = this.arrow; a.visible = t < T.release ? this.rk.visible : t < T.burst;
    if (t < T.release) {
      const k = seg(t, T.lift, T.nock), out = Math.sin(Math.PI * k);
      this.place(this.w.tail.clone().lerp(this.np, k).add(V(0.1 * out, 0.16 * out, 0.26 * out)), qr, SC * (1 + (BIG - 1) * k));
    } else if (t < T.burst) {
      const p = this.flightPos(t), d = this.flightPos(t + 0.02).sub(p); if (d.lengthSq() < 1e-8) d.copy(X);
      this.place(p, new THREE.Quaternion().setFromUnitVectors(X, d.normalize()).multiply(Q(X, seg(t, T.release + 0.1, T.burst) * 12)).multiply(this.qBow), SC * BIG);
    } else if (t >= T.turn) { a.visible = true; this.place(this.w.tail, qr, SC); }   // back in its place: it is revealed with the racket
    else a.visible = false;
  }
  burstAt() { return this._ba || (this._ba = this.flightPos(T.burst).add(V(0.85, -0.4, 0))); }
  // the giant heart: at the burst, then (the world turns under it: same picture, seen from the hero camera) down into the racket's own heart
  heartState(t) {
    const b = t - T.burst, pump = (x) => { let k = 0; for (const a of [0.55, 1.55, 2.6]) k += Math.max(0, Math.exp(-(x - a) * 7) * (x > a)) * 0.07 + Math.max(0, Math.exp(-(x - a - 0.26) * 8) * (x > a + 0.26)) * 0.045; return k; };
    const s = (0.3 + (1 - Math.exp(-Math.max(0, b) * 5)) * 2.5 + Math.exp(-b * 4) * Math.sin(b * 18) * 0.3) * (1 + pump(b));
    if (t < T.turn) return { p: this.burstAt(), s, k: 0, r: 0 };
    const k = seg(t, T.form, T.slot - 0.15), far = V(HERO[0], 1.2, 3 - 4.4), near = this.heartAt.clone().add(V(0, 0, 0.012));
    // an even shrink on screen the whole way
    return { p: far.lerp(near, k), s: s * (HEART.size * SC / s) ** k, k, r: HEART.rot * seg(k, 0.35, 0.95) };
  }

  stepCamera(t) {
    const cam = this.camera, H = t < T.raised ? this.head : (this.headFix ||= this.head.clone()), close = H.clone().add(V(0.12, 0.02, 1.62)), lookC = H.clone().add(V(-0.16, 0.12, 0));
    let pos, look, fov = this.narrow ? 62 : 40;
    if (t < T.release) {
      const k = seg(t, T.string, T.release - 0.1);
      pos = V(0.26, 0.94, 4.0 - 0.3 * lin(t, T.beats[0], T.string)).lerp(close, k); look = V(0.24, 0.88, 0).lerp(lookC, k);
    } else if (t < T.turn) {
      // along with the arrow for a moment -> far out, so the whole arch crosses the moon -> down with it into the burst
      const c = this.flightPos(t), n = t - T.release, f = seg(n, 0.06, 0.45), wide = seg(n, 0.3, 1.05) * (1 - seg(n, 1.75, 2.65)), x = ARCH.L;
      const chase = c.clone().add(V(-2.2, 0.35 + 0.7 * seg(n, 1.6, 2.8), 2.1)), side = V(x * 0.45 + (c.x - x * 0.5) * 0.22, 4.2, 40);
      pos = close.lerp(chase, f).lerp(side, wide); look = lookC.lerp(c.clone().add(V(0.9, 0, 0)), f).lerp(V(x * 0.48 + (c.x - x * 0.5) * 0.3, 5.6, 0), wide);
      const b = seg(t, T.burst - 0.05, T.burst + 0.9);
      if (b > 0) { const tip = this.burstAt(); pos.lerp(tip.clone().add(V(-4.4, 0, 0)), b); look.lerp(tip, b); }
    } else {
      const cd = seg(t, T.card - 0.15, T.card + 0.8), near = seg(t, T.form + 0.8, T.slot - 0.2) * (1 - seg(t, T.slot - 0.1, T.hero + 0.7)), hp = this.heartAt;
      pos = V(0.5, 1.2, 3); look = V(0.5, 1.2, 0.9);
      const c = V(hp.x - 0.06, hp.y - 0.02, 0); pos.lerp(V(c.x, c.y, 2.35), near); look.lerp(V(c.x, c.y, 0.9), near);   // leans in to see the heart settle
      const sh = this.narrow ? V(0, -0.34 * cd, 0) : V(0.5 * cd * Math.min(1.1, cam.aspect / 1.78), 0, 0.12 * cd); pos.add(sh); look.add(sh);   // make room for the card
    }
    if (this.narrow && t < T.release) pos.z *= 1.15;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    pos.x += (this.shakeR() - 0.5) * this.kick; pos.y += (this.shakeR() - 0.5) * this.kick;
    cam.position.copy(pos); cam.lookAt(look); cam.updateMatrixWorld(true); this.sky.position.copy(pos); this.sky.rotation.y = t >= T.turn ? Math.PI / 2 : 0;   // the hero shot looks along -Z, the burst along +X: the stars turn with it, so nothing jumps
  }

  stepFx(t) {
    const cam = this.camera, o = this.obj ||= new THREE.Object3D(), face = (m, p, s) => { m.position.copy(p); m.quaternion.copy(cam.quaternion); m.scale.setScalar(s); };
    const behind = (p, d) => p.clone().addScaledVector(p.clone().sub(cam.position).normalize(), d);
    const flying = t > T.release + 0.12 && t < T.turn, HS = t >= T.burst ? this.heartState(t) : null, hero = seg(t, T.hero - 0.25, T.hero + 0.5), mid = V(HERO[0], 1.2, HERO[2]);
    this.stars.material.opacity = seg(t, T.archer, T.archer + 1.4) * (flying ? 1 : 0.65); this.dome.material.color.setScalar(seg(t, T.archer, T.archer + 1.6) * (flying ? 1.5 : 1));
    this.pulse.material.opacity = 0;
    // soft glow behind the racket's head
    const hp = this.head.clone().lerp(mid, hero);
    face(this.halo, behind(hp, 0.6), 1.7 + hero * 0.8 + this.draw * 0.2); this.halo.material.opacity = (bump(t, T.archer + 0.5, T.raised, T.release + 0.1, T.release + 0.5) + (t >= T.turn ? seg(t, T.form + 1, T.hero) : 0)) * 0.42;
    face(this.heroRays, behind(hp, 0.9), 3.2); this.heroRays.rotateZ(t * 0.07); this.heroRays.material.opacity = hero * 0.16;
    this.headL.position.copy(this.head).add(V(0, 0.1, 0.5)); this.headL.intensity = this.draw * 0.12;
    const lit = seg(t, T.archer + 0.1, T.raised - 0.4); this.rev.uC.value.copy(this.heartAt); this.hemi.intensity = (0.85 + hero * 0.15) * lit; this.keyL.intensity = (1.2 + hero * 0.3) * lit;   // the racket comes out of the dark with the rim light

    // bowstring
    const on = seg(t, T.string, T.string + 0.35) * (t < T.turn), vis = on > 0 && this.rk.visible; this.str.mesh.visible = this.strGlow.mesh.visible = vis;
    if (this.strings) this.strings.visible = t >= T.turn;   // the model's own strings only show on the finished racket
    if (vis) {
      const pts = []; for (let i = 0; i < 33; i++) { const u = i / 32; pts.push(u < 0.5 ? this.w.top.clone().lerp(this.np, u * 2) : this.np.clone().lerp(this.w.bot, u * 2 - 1)); }
      const grown = seg(t, T.string, T.string + 0.3) * 1.02, f = (u) => (Math.abs(u - 0.5) * 2 > 1 - grown ? on * (1 + (t < T.release ? this.draw * 0.5 : 0)) : 0);   // lights up from both tips
      this.str.update(pts, () => 0.011, cam, f); this.strGlow.update(pts, () => 0.035, cam, (u) => f(u) * 0.34);
    }

    // arrow trail: long enough to draw the whole arch while the camera is far out
    const tr = t > T.release && t < T.burst + 0.5, wide = seg(t - T.release, 0.3, 1.05) * (1 - seg(t - T.release, 1.75, 2.65)); this.trail.mesh.visible = this.trailCore.mesh.visible = tr;
    if (tr) {
      const len = Math.min(0.25 + 2.6 * seg(t - T.release, 0.2, 1.2), t - T.release), pts = [], f = 1 - lin(t, T.burst, T.burst + 0.45), w = 1 + wide * 4.5;
      for (let i = 0; i < 70; i++) { const u = (i / 69) ** 1.5, p = this.flightPos(t - u * len); p.y += Math.sin(u * 16 + t * 20) * 0.07 * u; p.z += Math.cos(u * 13 + t * 17) * 0.07 * u; pts.push(p); }
      this.trail.update(pts, (u) => 0.26 * w * (0.35 + u * 0.6), cam, (u) => (1 - u) ** 1.2 * 0.5 * f); this.trailCore.update(pts, (u) => 0.05 * w * (1 - u * 0.6), cam, (u) => (1 - u) ** 1.6 * 0.85 * f);
    }
    // glint on the arrowhead at full draw and on the way (far out it is the arrow), and as the heart settles into the racket
    const home = t >= T.slot - 0.35, gl = home ? Math.exp(-Math.abs(t - T.slot) * 5) * 0.45 : Math.max(bump(t, T.full - 0.5, T.full, T.release, T.release + 0.1), wide * 0.9);
    this.spark.material.opacity = gl; if (gl > 0) face(this.spark, behind(home ? this.heartAt : this.aTip, -0.25), home ? 0.8 : 0.5 + wide * 3);

    // speed lines + clouds
    const gone = seg(t, T.burst + 0.5, T.turn - 0.15); this.flight.visible = flying;
    if (flying) {
      this.cloudM.color.setScalar(1 - 0.55 * seg(t, T.burst, T.turn)); this.flight.position.y = -14 * gone ** 2; this.moon.material.opacity = 1 - gone;   // the sky empties under the heart
      const sp = seg(t - T.release, 0.1, 0.6) * (1 - wide) * (1 - seg(t, T.burst, T.burst + 0.5)); this.lines.material.opacity = 0.42 * sp; this.lines.visible = sp > 0.01;
      if (this.lines.visible) { this.lineD.forEach((d, i) => { const u = d.u, sl = Math.tan(PITCH) * (1 - 2 * u); o.position.set(this.fireP.x + ARCH.L * u, this.fireP.y + ARCH.L * Math.tan(PITCH) * u * (1 - u) + d.y, d.z); o.rotation.set(0, 0, Math.atan(sl)); o.scale.set(d.l * (0.15 + sp), d.w, d.w); o.updateMatrix(); this.lines.setMatrixAt(i, o.matrix); }); this.lines.instanceMatrix.needsUpdate = true; }
    }

    // the giant heart, light lines behind it; then it becomes the racket
    const b = t - T.burst, B = this.big; B.visible = this.bigGlow.visible = this.rays.visible = b >= 0 && t < T.hero + 0.25;
    if (B.visible) {
      const k = HS.k, still = 1 - seg(k, 0, 0.5);
      face(B, HS.p, HS.s); B.rotateY(Math.sin(b * 1.5) * 0.2 * still); B.rotateZ(Math.sin(b * 2) * 0.04 * still + HS.r); B.scale.z *= 1 - 0.35 * k; B.material.depthTest = t < T.form; B.renderOrder = t < T.form ? 0 : 6; B.material.opacity = 1 - seg(t, T.slot - 0.2, T.hero + 0.2);
      face(this.bigGlow, behind(HS.p, 0.5 * (1 - k) + 0.05), HS.s * 2.6 + k * 0.5); this.bigGlow.material.opacity = 0.6 * (1 - seg(t, T.slot - 0.1, T.hero + 0.2));
      face(this.rays, behind(HS.p, 1.2), 5 + Math.min(b, 1.8) * 7); this.rays.rotateZ(b * 0.2); this.rays.material.opacity = 0.75 * (1 - lin(b, 0.6, 1.8));
    }
    // the racket grows out of the heart as it closes in: nothing until the heart is small enough to hide it, then outward to the butt
    const grow = lin(t, T.form + 1.75, T.slot + 0.3); this.rev.uR.value = t < T.turn || grow >= 1 ? 99 : grow <= 0 ? -1 : 0.06 + 1.28 * grow ** 1.5; this.rev.uE.value = 1 - seg(t, T.slot - 0.1, T.slot + 0.2);

    // small hearts
    let n = 0; const put = (p, s, rx, ry, rz) => { if (s <= 0.0005) return; o.position.copy(p); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); o.updateMatrix(); this.hearts.setMatrixAt(n++, o.matrix); };
    this.hd.forEach((d, i) => {
      if (t >= T.string && t < T.release + 0.6) {                              // popping off the bow's frame
        const age = t - T.string - d.b * 1.9; if (i >= 44 || age < 0 || age > 1.1) return;
        const r = 0.13 + d.c * 0.16 + age * 0.22; put(this.head.clone().add(V(-0.05 + Math.cos(d.a) * r, Math.sin(d.a) * r + age * 0.2, 0.06 + d.d * 0.2 + age * 0.08)), 0.05 * d.s * Math.min(1, age * 9) * (1 - lin(age, 0.6, 1.1)), 0, Math.sin(age * 4 + d.a) * 0.7, (d.e - 0.5) * 0.9);
      } else if (t >= T.release + 0.6 && t < T.burst) {                         // dropping off the trail
        const per = 0.95, age = (t - T.release + d.b * per) % per, born = t - age; if (born < T.release + 0.15 || i >= 120) return;
        put(this.flightPos(born).add(V(age * (3 + d.c * 9), (d.d - 0.45) * 1.4 * age - age * age * 1.6, (d.e - 0.5) * 2.2 * age)), 0.13 * d.s * Math.min(1, age * 7) * (1 - lin(age, 0.7, per)), age * 3, age * 4 + d.a, d.a);
      } else if (b >= 0 && t < T.turn) {                                        // thrown out by the burst, toward the camera
        if (i % 3 === 2) return; const g = 1 - Math.exp(-b * 2.6), e = 0.25 + g * (1.35 + d.b * 2.3), c = this.burstAt();
        put(V(c.x - 0.3 - d.c * g * 1.6, c.y + Math.cos(d.a) * e - b * b * 0.4, c.z + Math.sin(d.a) * e * 1.25), 0.16 * d.s * Math.min(1, b * 8) * (1 - seg(b, 1.0, T.turn - T.burst - 0.1)), Math.sin(b * 2 + d.d * 6) * 0.4, -Math.PI / 2 + Math.sin(d.a + b * 3) * 0.8, (d.e - 0.5) * 2 + b);
      } else if (t >= T.form && t < T.slot) {                                   // streaming in: the racket is made of them
        const per = 1.5, age = t - T.form - d.b * 1.5 - 0.5; if (i >= 110 || age < 0 || age > per) return; const g = (age / per) ** 1.6, w = (1 - g) * (1.1 + d.c * 1.3), a = d.a + g * 3.5;
        put(V(this.heartAt.x - 0.05 + Math.cos(a) * w, this.heartAt.y - 0.25 * (1 - d.e) * g + Math.sin(a) * w * 0.8, 0.9 + (d.d - 0.3) * 0.8 * (1 - g)), 0.075 * d.s * Math.min(1, age * 5) * (1 - 0.75 * g), 0, Math.sin(age * 4 + d.a) * 0.8, (d.e - 0.5) * 1.2);
      } else if (t >= T.slot) {                                                        // drifting around the hero racket
        if (i >= 34) return; const age = t - T.slot, y = ((d.b * 2.2 + age * 0.09 * (0.6 + d.c)) % 2.2) - 1.1, r = 0.55 + d.d * 0.75;
        put(V(mid.x + Math.cos(d.a + age * 0.12) * r * 1.3, mid.y + y, mid.z - 0.35 - d.e * 0.9), 0.055 * d.s * seg(age, 0, 0.6) * (1 - Math.abs(y / 1.1) ** 4), 0, Math.sin(age * 0.9 + d.a) * 0.7, (d.e - 0.5) * 0.7);
      }
    });
    this.hearts.count = n; this.hearts.visible = n > 0; this.hearts.instanceMatrix.needsUpdate = true;

    // gold sparkles
    const gk = bump(t, T.string, T.string + 0.6, T.release, T.release + 0.3) + (t >= T.turn ? seg(t, T.form + 1.4, T.slot) : 0); this.gold.visible = gk > 0.01;
    if (this.gold.visible) {
      const P = this.gold.geometry.attributes.position, K = this.gold.geometry.attributes.color, early = t < T.release + 1, c = early ? this.head : mid, w = early ? 0.75 : 1;
      this.gd.forEach((d, i) => { const a = d.a + t * d.s * 0.35, f = (0.5 + 0.5 * Math.sin(t * (3 + d.s * 5) + d.p)) ** 2 * gk; P.setXYZ(i, c.x + Math.cos(a) * d.r * w, c.y + (((d.y + t * 0.05 * d.s) % 1.5) - 0.75) * w, c.z + Math.sin(a) * d.r * 0.6 * w); K.setXYZ(i, f, f * 0.82, f * 0.42); });
      P.needsUpdate = K.needsUpdate = true;
    }
    this.bloom.strength = 0.35 + (B.visible ? 0.25 * Math.exp(-b * 3) : 0) + Math.exp(-Math.abs(t - T.release) * 8) * 0.25;
  }

  // DOM layers: black, the beating heart, the pink flashes
  stepScreen(t) {
    this.blackout.style.opacity = String(1 - seg(t, T.archer, T.archer + 0.7));
    const f = (at, k, p) => (t < at ? 0 : Math.exp(-(t - at) * k) * p);
    this.flash.style.opacity = Math.min(1, f(T.release, 11, 0.7) + f(T.burst, 6, 0.85) + f(T.slot, 7, 0.4)).toFixed(3);
    const c = this.beatC, g = c.getContext("2d"), W = c.width, H = c.height, on = seg(t, 0.25, 0.85) * (1 - seg(t, T.archer + 0.35, T.archer + 1.0)); g.clearRect(0, 0, W, H); if (on <= 0) return;
    // one beat = a quick swell and a smaller second one, then a long rest
    let b = 0; for (const a of T.beats) for (const [d, k] of [[0, 1], [0.3, 0.55]]) { const x = t - a - d; if (x > 0) b += k * Math.min(1, x / 0.09) * Math.exp(-Math.max(0, x - 0.09) * 5.5); }
    // after the last beat it shrinks into the archer's chest
    const go = seg(t, T.archer - 0.1, T.archer + 0.9), q = V(-0.02, 0.93, 0.12).project(this.camera), x = W / 2 + (W * (0.5 + q.x / 2) - W / 2) * go, y = H / 2 + (H * (0.5 - q.y / 2) - H / 2) * go, s = H * 0.15 * (1 + 0.17 * b) * (1 - 0.86 * go);
    g.save(); g.translate(x, y); g.scale(s, s); g.globalAlpha = on * (0.62 + 0.38 * Math.min(1, b)) ;
    g.beginPath(); g.moveTo(0, 0.92); g.bezierCurveTo(-0.5, 0.48, -1.08, 0.08, -1.08, -0.4); g.bezierCurveTo(-1.08, -0.78, -0.8, -0.98, -0.53, -0.98); g.bezierCurveTo(-0.29, -0.98, -0.09, -0.85, 0, -0.62);
    g.bezierCurveTo(0.09, -0.85, 0.29, -0.98, 0.53, -0.98); g.bezierCurveTo(0.8, -0.98, 1.08, -0.78, 1.08, -0.4); g.bezierCurveTo(1.08, 0.08, 0.5, 0.48, 0, 0.92); g.closePath();
    g.shadowColor = "#ff4f93"; g.shadowBlur = H * (0.035 + 0.06 * Math.min(1, b)); g.fillStyle = "#ff4f93"; g.fill(); g.restore();
  }

  // the letters fall like petals, the last M beats twice, the stats come in pink, pulse once and settle
  cardStep(t) {
    const show = t >= T.card; this.cardEl.style.visibility = show ? "visible" : "hidden"; if (!show) return;
    const beat = (at) => (t < at ? 0 : Math.exp(-(t - at) * 9) * Math.min(1, (t - at) * 30 + 0.3));
    this.letters.forEach((el, i) => {
      const p = lin(t, T.card + i * 0.05, T.card + i * 0.05 + 0.75), r = (1 - p) ** 2, d = this.petal[i], m = el === this.lastM ? 1 + (beat(T.m1) + beat(T.m2)) * 0.34 : 1;
      el.style.opacity = String(Math.min(1, p * 4));
      el.style.transform = `translate(${((d.x + Math.sin(p * 7 + d.p) * d.w) * r).toFixed(1)}px, ${(-330 * r).toFixed(1)}px) rotate(${((d.r + Math.sin(p * 9 + d.p) * 24) * r).toFixed(1)}deg) rotateY(${(r * 200).toFixed(0)}deg) scale(${m.toFixed(3)})`;
    });
    const rin = seg(t, T.card + 0.75, T.card + 1.15), sin = seg(t, T.card + 0.95, T.card + 1.35), pulse = beat(T.m1);
    this.rarEl.style.opacity = String(rin); this.rarEl.style.transform = `translateY(${((1 - rin) * 14).toFixed(1)}px)`;
    this.statsEl.style.opacity = String(sin); this.statsEl.style.transform = `translateY(${((1 - sin) * 18).toFixed(1)}px) scale(${(1 + pulse * 0.035).toFixed(4)})`;
    this.statsEl.style.setProperty("--pk", (1 - seg(t, T.m2 + 0.1, T.done + 0.2)).toFixed(3)); this.statsEl.style.boxShadow = `0 0 ${(14 + pulse * 46).toFixed(0)}px rgba(255, 79, 147, ${(0.16 + pulse * 0.6).toFixed(2)})`;
    const fin = lin(t, T.done, T.done + 0.3); this.btn.style.opacity = String(fin); this.btn.style.pointerEvents = fin > 0.5 ? "auto" : "none";
  }

  sounds() {
    const s = sfx, at = (id, when, fn) => this.once(id, when, fn);
    T.beats.forEach((b, i) => at("beat" + i, b, () => s.cupBeat(i)));
    at("rise", T.archer + 0.2, () => s.cupRise()); at("string", T.string, () => s.cupString()); at("lift", T.lift, () => s.cupLift());
    at("creak", T.nock, () => s.cupCreak(T.full - T.nock + 0.2));
    at("twang", T.release, () => { s.cupTwang(); this.kick = 0.07; }); at("whoosh", T.release + 0.12, () => s.cupWhoosh(T.burst - T.release - 0.1));
    at("burst", T.burst, () => { s.cupBurst(); this.kick = 0.22; }); [0.55, 1.55, 2.6].forEach((d, i) => at("pump" + i, T.burst + d, () => s.cupThump(0)));
    at("form", T.form + 0.9, () => s.cupRise()); at("form2", T.form + 1.7, () => s.cupLift());
    at("slot", T.slot, () => { s.cupSlot(); this.kick = 0.02; }); at("petals", T.card, () => s.cupPetals());
    at("m1", T.m1, () => { s.cupThump(0); this.kick = 0.018; }); at("m2", T.m2, () => { s.cupThump(1); this.kick = 0.018; });
  }

  close() {
    if (this.dead) return;
    this.dead = true; cancelAnimationFrame(this.raf); removeEventListener("resize", this.resize); this.el.remove();
    const tex = new Set(); this.dress(false, false); for (const m of [this.sil, this.con]) m.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose();
      for (const m of [].concat(o.material || [])) { for (const k of ["map", "matcap", "emissiveMap", "gradientMap"]) if (m[k]) tex.add(m[k]); m.dispose(); }
    });
    for (const x of tex) x.dispose();   // (textures shared with the game just upload again the next time they are drawn)
    for (const p of this.composer.passes) p.dispose?.(); this.composer.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
    this.onDone?.();
  }
}
// play it; resolves when the player presses Continue
export const playCupidiumConvene = (opts) => new Promise((res) => new CupidiumConvene({ ...opts, onDone: () => { opts?.onDone?.(); res(); } }));
