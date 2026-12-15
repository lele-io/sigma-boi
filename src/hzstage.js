// Shared stage of the two newer Event Horizon convenes (owner, 2026-12-14): horizoncine.js ("Singularity") and horizonmosaic.js ("Mosaic").
// Gives them: the Blender models (blender/horizon_cine.py), a black hole that really bends light (makeHole: every pixel's ray is marched through
// the hole's gravity, so the sky and the disc wrap around it from any camera position), camera tracks, and the last image pass.
// Same rules as convene.js: everything comes from `this.t`, seeded randomness, `manual: true` + step(dt) records frame by frame.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { HorizonConvene } from "./convene.js";
import { makeRacket } from "./assets.js";

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const seg = (t, a, b) => ease((t - a) / (b - a));
export const lin = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
export const mix = (a, b, k) => a + (b - a) * k;
export const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// a smooth curve through [time, [values]] keys (Hermite, so the camera never jerks at a key)
export function track(keys, t) {
  const n = keys.length; if (t <= keys[0][0]) return keys[0][1].slice(); if (t >= keys[n - 1][0]) return keys[n - 1][1].slice();
  let i = 0; while (t >= keys[i + 1][0]) i++;
  const [ta, a] = keys[i], [tb, b] = keys[i + 1], h = tb - ta, u = (t - ta) / h, p = keys[i - 1], q = keys[i + 2], u2 = u * u, u3 = u2 * u;
  return a.map((x, j) => { const m0 = p ? ((b[j] - p[1][j]) / (tb - p[0])) * h : 0, m1 = q ? ((q[1][j] - x) / (q[0] - ta)) * h : 0; return (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * m1; });
}

// tileable fractal noise (rgba = four different ones), used by the disc, the marble and the brush strokes
let noiseT = null;
export function noiseTex() {
  if (noiseT) return noiseT;
  const S = 256, d = new Uint8Array(S * S * 4), R = rng(5);
  for (let c = 0; c < 4; c++) {
    const f = new Float32Array(S * S); let amp = 1, sum = 0;
    for (let o = 4; o <= 128; o *= 2) {
      const g = new Float32Array(o * o).map(() => R()); sum += amp;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * o, v = (y / S) * o, i = u | 0, j = v | 0, a = ease(u - i), b = ease(v - j), G = (p, q) => g[(q % o) * o + (p % o)];
        f[y * S + x] += amp * mix(mix(G(i, j), G(i + 1, j), a), mix(G(i, j + 1), G(i + 1, j + 1), a), b);
      }
      amp *= 0.55;
    }
    for (let i = 0; i < S * S; i++) d[i * 4 + c] = Math.max(0, Math.min(255, ((f[i] / sum - 0.5) * 1.9 + 0.5) * 255));
  }
  noiseT = new THREE.DataTexture(d, S, S); noiseT.wrapS = noiseT.wrapT = THREE.RepeatWrapping; noiseT.magFilter = THREE.LinearFilter; noiseT.minFilter = THREE.LinearMipmapLinearFilter; noiseT.generateMipmaps = true; noiseT.anisotropy = 8; noiseT.needsUpdate = true;
  return noiseT;
}

// models: name -> plain float geometry in metres, with its own transform already applied
const packs = {};
export function loadPack(file) {
  return (packs[file] ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + "models/" + file + ".glb").then((g) => {
    const out = {}; g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const s = o.geometry, q = new THREE.BufferGeometry();
      for (const k in s.attributes) { const a = s.attributes[k], n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j); q.setAttribute(k, new THREE.BufferAttribute(f, n)); }
      if (s.index) q.setIndex(s.index.clone()); q.applyMatrix4(o.matrixWorld);
      const name = g.parser.json.nodes[g.parser.associations.get(o)?.nodes ?? g.parser.associations.get(o.parent)?.nodes]?.name || o.name;
      (out[name] ||= []).push({ g: q, mat: o.material.name });
    });
    return out;
  }).catch((e) => { delete packs[file]; throw e; }));
}
export const loadTex = (url) => new Promise((ok, no) => new THREE.TextureLoader().load(import.meta.env.BASE_URL + url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; ok(t); }, undefined, no));

// The black hole as the backdrop of the whole picture. Units of the shader: 1 = the hole's radius, hole at uPos, uS metres per unit.
// uMass 0..1 grows it from nothing, uDisk = brightness of the disc, uReach = how far out the disc has formed.
export function makeHole({ sky, paint = false, steps = 150 }) {
  const u = { uSky: { value: sky }, uN: { value: noiseTex() }, uInv: { value: new THREE.Matrix4() }, uCam: { value: V() }, uPos: { value: V() }, uS: { value: 1 }, uTilt: { value: new THREE.Matrix3() }, uTime: { value: 0 },
    uMass: { value: 0 }, uDisk: { value: 0 }, uReach: { value: 11 }, uSkyK: { value: 1 }, uStars: { value: 1 }, uPx: { value: 0.001 }, uIn: { value: 2.7 }, uSpin: { value: 0 }, uTurn: { value: 0 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, defines: { STEPS: steps, ...(paint ? { PAINT: 1 } : {}) },
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }",
    fragmentShader: `varying vec2 vP; uniform sampler2D uSky, uN; uniform mat4 uInv; uniform vec3 uCam, uPos; uniform mat3 uTilt; uniform float uS, uTime, uMass, uDisk, uReach, uSkyK, uStars, uPx, uIn, uSpin, uTurn;
    vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
    vec3 stars(vec3 d){ vec3 c = vec3(0.0); for (int l = 0; l < 3; l++) { float n = l == 0 ? 34.0 : l == 1 ? 70.0 : 130.0; vec3 p = d * n, i = floor(p), h = h3(i + float(l) * 17.0);
        if (h.x < (l == 0 ? .05 : .085)) { vec3 o = (h3(i + 5.0) - .5) * .5 + .5; float r = length(p - i - o) / n, s = uPx * (l == 0 ? 1.5 : .95); c += exp(-r * r / (s * s)) * mix(vec3(.65, .75, 1.0), vec3(1.0, .82, .62), h.y) * (l == 0 ? 5.0 : 1.6) * (.35 + h.z); } } return c; }
    vec3 skyAt(vec3 d){ vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + .5 + uTurn, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + .5);
      vec3 c = textureGrad(uSky, uv, vec2(.0004, 0.0), vec2(0.0, .0006)).rgb * uSkyK; return c + stars(d) * uStars; }
    // light of the disc where a ray crosses it. rgb = glow, a = how much it hides what is behind
    vec4 disc(vec3 p, vec3 v){ float r = length(p.xz), a = atan(p.z, p.x) / 6.2831853; float e = (r - uIn) / (uReach - uIn); if (e < 0.0 || e > 1.0) return vec4(0.0);
      float n = 0.0, w = 0.0; for (int k = 0; k < 2; k++) { float ph = fract(uTime / 9.0 + float(k) * .5), age = (ph - .5) * 9.0 + uSpin, tw = 1.0 - abs(ph * 2.0 - 1.0); vec2 q = vec2(a * 3.0 - age * .42 * pow(r / 3.0, -1.5), r * .21 + float(k) * .37);
        vec4 t = textureGrad(uN, q, vec2(.004, 0.0), vec2(0.0, .004)), t2 = textureGrad(uN, q * vec2(2.0, 5.3), vec2(.004, 0.0), vec2(0.0, .004)); n += tw * (t.r * .62 + t2.g * .38); w += tw; } n /= w;
      vec3 tv = normalize(vec3(p.z, 0.0, -p.x)); float beam = pow(clamp(1.0 + dot(tv, -v) * .62 * sqrt(3.0 / r), .35, 1.8), 1.9);
    #ifdef PAINT
      float st = smoothstep(.30, .72, n); vec3 c = mix(vec3(.10, .035, .05), vec3(.95, .68, .30), st); c = mix(c, vec3(.42, .24, .46), smoothstep(.10, .0, abs(n - .42)) * .6); c = mix(vec3(1.0, .90, .66) * 1.25, c, smoothstep(0.02, .17, e));
      float al = smoothstep(0.0, .02, e) * mix(1.0, .55, smoothstep(.3, .75, e)) * smoothstep(1.0, .86, e) * smoothstep(.16, .46, n + .22 * (1.0 - e)); return vec4(c * (1.0 - .45 * e) * mix(1.0, beam, .25) * al, al * .96);
    #else
      float hot = exp(-e * 4.6); vec3 c = mix(vec3(.50, .10, .42), vec3(1.0, .40, .13), smoothstep(.85, .22, e)); c = mix(c, vec3(1.0, .80, .52), smoothstep(.34, .03, e)); c *= .22 + 1.9 * hot;
      float al = smoothstep(0.0, .03, e) * pow(1.0 - e, .8) * smoothstep(.20, .68, n + .30 * hot); return vec4(c * beam * (.35 + 1.5 * n * n) * al, al * .95);
    #endif
    }
    void main(){ vec4 f = uInv * vec4(vP, 1.0, 1.0); vec3 rd = normalize(f.xyz / f.w - uCam); vec3 p = uTilt * ((uCam - uPos) / uS), v = uTilt * rd; vec3 col = vec3(0.0); float T = 1.0; bool in_ = false;
      if (uMass > .001) { vec3 hh = cross(p, v); float h2 = dot(hh, hh), far = max(34.0, length(p) * 1.25); float r = length(p);
        for (int i = 0; i < STEPS; i++) { float dt = clamp(.085 * r, .045, 9.0); if (r < 12.0) dt = min(dt, .035 + .55 * abs(p.y) + .05 * r); vec3 a = -1.5 * uMass * h2 * p / pow(r, 5.0); vec3 v1 = v + a * dt * .5, q = p + v1 * dt; float rq = length(q);
          vec3 a1 = -1.5 * uMass * h2 * q / pow(max(rq, .3), 5.0); v = v1 + a1 * dt * .5;
          if (uDisk > 0.0 && p.y * q.y < 0.0) { vec3 x = mix(p, q, p.y / (p.y - q.y)); vec4 d = disc(x, normalize(v)); col += T * d.rgb * uDisk; T *= 1.0 - d.a * min(1.0, uDisk); }
          col += T * uDisk * dt * vec3(1.0, .50, .22) * .0035 * exp(-abs(q.y) * 3.2) * smoothstep(uReach, uIn, rq) * smoothstep(1.2, 2.6, rq);
          p = q; r = rq; if (r < uMass * 1.01) { in_ = true; break; } if ((r > far && dot(p, v) > 0.0) || T < .01) break; } }
      if (!in_) col += T * skyAt(normalize(v * uTilt)); col *= 2.6 / (2.6 + dot(col, vec3(.3, .5, .2))); gl_FragColor = vec4(col, 1.0); }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); mesh.frustumCulled = false; mesh.renderOrder = -1000; mesh.u = u; return mesh;
}

// last pass: pull toward a point (radial blur), colour fringes, grain, vignette. paint = brush strokes (Kuwahara filter) on a canvas weave
const gradeShader = (paint) => ({ uniforms: { tDiffuse: { value: null }, uN: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uBlur: { value: 0 }, uAt: { value: new THREE.Vector2(0.5, 0.5) }, uFr: { value: 0.0012 }, uPaint: { value: 1 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse, uN; uniform vec2 uRes, uAt; uniform float uT, uBlur, uFr, uPaint;
  vec3 at(vec2 u){ vec2 d = u - .5; float k = dot(d, d) * uFr * 8.0; return vec3(texture2D(tDiffuse, u + d * k).r, texture2D(tDiffuse, u).g, texture2D(tDiffuse, u - d * k).b); }
  vec3 brush(vec2 u){ vec2 px = vec2(1.0) / uRes * (uRes.y / 1080.0) * 1.25; u += (texture2D(uN, u * vec2(1.78, 1.0) * 5.0).rg - .5) * px * 5.0 * uPaint; vec3 best = vec3(0.0); float bv = 1e9;
    for (int s = 0; s < 4; s++) { vec2 o = vec2(s == 0 || s == 3 ? -1.0 : 1.0, s < 2 ? -1.0 : 1.0); vec3 m = vec3(0.0), q = vec3(0.0); for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) { vec3 c = texture2D(tDiffuse, u + o * vec2(float(x), float(y)) * px * uPaint).rgb; m += c; q += c * c; }
      m /= 25.0; q = abs(q / 25.0 - m * m); float v = q.r + q.g + q.b; if (v < bv) { bv = v; best = m; } } return best; }
  void main(){ vec3 c = ${paint ? "uPaint > .02 ? brush(vUv) : at(vUv)" : "at(vUv)"}; if (uBlur > .001) { vec3 s = c; for (int i = 1; i < 12; i++) s += texture2D(tDiffuse, mix(vUv, uAt, uBlur * float(i) / 12.0)).rgb; c = s / 12.0; }
    float g = fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - .5; vec2 d = vUv - .5; c *= 1.0 - dot(d, d) * .75;
    ${paint ? "vec2 w = gl_FragCoord.xy * 1080.0 / uRes.y; float cv = (sin(w.x * 1.9) * sin(w.y * 1.9)) * .5 + (texture2D(uN, w / 420.0).b - .5) * 1.6; c *= 1.0 + cv * .07 * uPaint; c += g * .012;" : "c += g * .022;"} gl_FragColor = vec4(c, 1.0); }` });

export class HzStage extends HorizonConvene {
  static packs = []; static tex = [];
  static async load() { const C = this; C.res = {}; await Promise.all([...C.packs.map(async (f) => Object.assign(C.res, await loadPack(f))), ...C.tex.map(async ([k, u]) => { C.res[k] = await loadTex(u); })]); }
  build(racketId) {
    const R = this.renderer, S = this.scene, C = this.constructor; this.rnd = rng(7); this.res = C.res; this.u = { t: { value: 0 } }; this.junk = [];
    for (const k of ["renderTarget1", "renderTarget2"]) this.composer[k].samples = 4;
    this.bloom.threshold = 1; this.bloom.strength = 0.5; this.bloom.radius = 0.65;
    this.grade = new ShaderPass(gradeShader(C.paint)); this.grade.uniforms.uN.value = noiseTex(); this.composer.addPass(this.grade);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    this.rk = makeRacket(racketId); this.rk.scale.setScalar(4.4); this.rk.position.y = -2.05; this.hero = new THREE.Group(); this.heroTurn = new THREE.Group(); this.heroTurn.add(this.rk); this.hero.add(this.heroTurn); this.hero.visible = false; S.add(this.hero);
    this.shakeR = rng(21); this.set(S);
  }
  // softboxes the gold and the marble reflect
  env(list) {
    const s = new THREE.Scene(); for (const [c, k, p, w, hh] of list) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); }
    const g = new THREE.PMREMGenerator(this.renderer), rt = g.fromScene(s, 0.04); g.dispose(); this.junk.push(rt); return rt.texture;
  }
  resize() { super.resize(); this.composer.setPixelRatio(this.renderer.getPixelRatio()); const v = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.grade?.uniforms.uRes.value.copy(v); this.pxH = v.y; }
  // pos / look = [x, y, z], roll in radians; hand = how much the camera breathes
  shoot(pos, look, fov = 48, roll = 0, hand = 0.02) {
    const cam = this.camera, t = this.t, k = this.kick || 0;
    cam.position.set(pos[0] + Math.sin(t * 1.1) * hand + (this.shakeR() - 0.5) * k, pos[1] + Math.sin(t * 1.43 + 1) * hand + (this.shakeR() - 0.5) * k, pos[2] + Math.sin(t * 0.83 + 2) * hand);
    if (this.narrow) fov = Math.min(88, fov * 1.45); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.up.set(0, 1, 0); cam.lookAt(look[0], look[1], look[2]); cam.rotateZ(roll + (this.shakeR() - 0.5) * k * 0.08); cam.updateMatrixWorld(true); this.seeHole();
  }
  seeHole() {
    const h = this.hole?.u, cam = this.camera; if (!h) return;
    h.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); h.uCam.value.copy(cam.position); h.uTime.value = this.t; h.uPx.value = (cam.fov * Math.PI / 180) / (this.pxH || 1080);
  }
  tilt(x, z) { this.hole.u.uTilt.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, 0, z))); }
  step(dt) {
    this.t += dt; const t = this.t; this.kick = Math.max(0, (this.kick || 0) - dt * 0.8); this.grade.uniforms.uT.value = t; this.sounds(); this.frame(t, dt); this.cardStep(t); this.composer.render(dt);
  }
  close() { if (this.dead) return; for (const j of this.junk) j.dispose?.(); this.scene.traverse((o) => o.customDepthMaterial?.dispose()); super.close(); this.scene.environment = null; }
}

// points with a soft round dot. each: () => [x, y, z, size, colour]
export function dots(n, each, opacity = 1) {
  const p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n), k = new THREE.Color(); for (let i = 0; i < n; i++) { const [x, y, z, w, col] = each(i); p.set([x, y, z], i * 3); s[i] = w; k.set(col).toArray(c, i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.setAttribute("size", new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uO: { value: opacity }, uH: { value: 1080 } },
    vertexShader: "attribute float size; attribute vec3 color; varying vec3 vC; uniform float uH; void main(){ vC = color; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(uH * .12, size * uH * projectionMatrix[1][1] * .5 / max(.1, -m.z)); gl_Position = projectionMatrix * m; }",
    fragmentShader: "varying vec3 vC; uniform float uO; void main(){ float r = length(gl_PointCoord - .5) * 2.0; gl_FragColor = vec4(vC * uO * pow(max(0.0, 1.0 - r), 2.0), 1.0); }" });
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o;
}
