// Everything the Cupidium racket draws in a match (rules: cupidracket.js). Models: public/models/cupid_fx.glb (blender/cupid_fx.py).
// Roses follow the owner's references (Phrolova's Scarlet Coda, Camellya's bloom, Silver Palace's Red Rose, with red roses instead of
// their flowers): GROW = a thorn beam strikes the floor white-pink, runners whip out still glowing and cool to dark thorny crimson, the
// bud swells and its petals unfold outside-in with hot rims. BURST = the flower snaps shut, flashes white, then throws petals, thorns
// and light up in a V. FADE = petals blacken, curl and fall, runners turn to embers from the tips, the red floor light goes last.
// All of it is render-time only and runs on the match clock (`now`), so pause, slow motion and clips drive it too.
import * as THREE from "three";
import { fxGeometry } from "./assets.js";
import { fxK } from "./gfx.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (c) => new THREE.Color(c);
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const out3 = (x) => 1 - (1 - cl(x)) ** 3;
const back = (x, k = 1.7) => { x = cl(x) - 1; return x * x * ((k + 1) * x + k) + 1; };
const rnd = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
const UP = V(0, 1, 0);

const SUN = "normalize(vec3(0.45, 0.8, 0.4))";
const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// ---------------------------------------------------------------- materials
// soft candy / metal: three colors by light, a rim and a sharp highlight. Instanced meshes pass iK = (heat, seed).
function litMaterial({ a, b, c, rim = "#ffffff", rimK = 0.5, spec = 0.8, glow = 0, bend = false, side = THREE.FrontSide }) {
  return new THREE.ShaderMaterial({
    side, uniforms: { uA: { value: C(a) }, uB: { value: C(b) }, uC: { value: C(c) }, uRim: { value: C(rim) }, uK: { value: new THREE.Vector4(rimK, spec, glow, 0) },
      uHot: { value: 0 }, uHotC: { value: C("#ff5a8c") }, uBend: { value: 0 }, uDiss: { value: 0 } },
    vertexShader: `attribute vec2 iK; attribute vec2 uv1; varying vec3 vN, vW; varying vec2 vUv, vI, vU1; uniform float uBend;
      void main() { vUv = uv; vI = iK; vU1 = uv1; vec4 p = vec4(position, 1.0); vec3 n = normal;
        ${bend ? "float d = uv.x; p.z -= uBend * pow(d, 1.6) * 0.75; p.x *= 1.0 - abs(uBend) * 0.10 * d;" : ""}
        #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uA, uB, uC, uRim, uHotC; uniform vec4 uK; uniform float uHot, uDiss; varying vec3 vN, vW; varying vec2 vUv, vI, vU1; ${NOISE}
      void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
        if (uDiss > 0.0 && vn(vW.xy * 9.0 + vW.z * 7.0) < uDiss) discard;
        float l = dot(N, ${SUN}) * 0.5 + 0.5, f = pow(1.0 - max(0.0, dot(N, V)), 2.4);
        vec3 c = mix(uA, uB, smoothstep(0.22, 0.55, l)); c = mix(c, uC, smoothstep(0.62, 0.96, l));
        ${bend ? "c = mix(c, uC * 1.15, smoothstep(0.35, 0.0, abs(vU1.x - 0.5)) * 0.35); c *= 0.80 + 0.30 * vUv.y;" : ""}
        c += uRim * f * uK.x + vec3(uK.y) * pow(max(0.0, dot(N, normalize(${SUN} + V))), 70.0) + uB * uK.z;
        float hot = max(uHot, vI.x); c = mix(c, uHotC * 1.3 + vec3(0.9, 0.5, 0.6) * hot, hot * 0.85);
        gl_FragColor = vec4(c, 1.0); ${OUT} }`,
  });
}

// the rose: one mesh, modelled open. uOpen 0 = bud, 1 = open; uWither 0..1 = curled and black; uHot = glowing from the strike
const HINGE = [[0.016, 0.03], [0.034, 0.022], [0.054, 0.014], [0.074, 0.006], [0.092, -0.004], [0.108, -0.014], [0.05, -0.035]];
const SHUT = [0.02, 0.10, 0.24, 0.44, 0.72, 1.04, -1.0];   // how far (rad) each layer turns in to close
const roseUniforms = () => ({ uOpen: { value: 0 }, uWither: { value: 0 }, uHot: { value: 0 }, uDiss: { value: 0 }, uT: { value: 0 }, uLift: { value: 0 } });
function roseMaterial() {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: roseUniforms(),
    vertexShader: `attribute vec2 uv1; uniform float uOpen, uWither, uT; varying vec3 vN, vW; varying vec2 vUv; varying float vL, vR;
      void main() {
        float u = uv.x * 2.0 - 1.0, v = 1.0 - uv.y, L = floor((1.0 - uv1.y) * 8.0 + 0.5), rr = uv1.x; vUv = vec2(u, v); vL = L; vR = rr;
        float r = length(position.xz), h = position.y - 0.30; vec2 dir = r > 1e-4 ? position.xz / r : vec2(1.0, 0.0);
        vec2 hg = vec2(0.016, 0.03); float shut = 0.02;
        ${HINGE.map(([a, b], i) => `if (abs(L - ${i}.0) < 0.5) { hg = vec2(${a}, ${b.toFixed(3)}); shut = ${SHUT[i].toFixed(2)}; }`).join("\n        ")}
        // outer petals unfold first, each at its own moment
        float o = clamp(uOpen * 1.65 - (5.0 - min(L, 5.0)) * 0.09 - rr * 0.14, 0.0, 1.25);
        float w = clamp(uWither * 1.5 - rr * 0.35 - (5.0 - min(L, 5.0)) * 0.06, 0.0, 1.0);
        float a = -shut * (1.0 - min(o, 1.0)) + max(0.0, o - 1.0) * 0.5 * step(1.5, L);
        a += w * (0.35 + 0.75 * v) * (0.35 + 0.16 * L) + sin(uT * 2.1 + rr * 6.3) * 0.018 * v * o;
        if (L > 5.5) a = (1.0 - min(o, 1.0)) * -0.9 * v;
        vec2 p = vec2(r, h) - hg; float ca = cos(a), sa = sin(a);
        p = vec2(p.x * ca + p.y * sa, p.y * ca - p.x * sa) * (1.0 - 0.22 * w * v);
        // closed: hugged into the bud's outline so no lip sticks out
        if (L < 5.5) { float bud = (0.05 + 0.018 * L) * (0.55 + 1.25 * sin(3.14159 * min(1.0, 0.12 + v * 0.80))); p.x = mix(min(p.x + hg.x, bud + 0.012 * rr) - hg.x, p.x, smoothstep(0.0, 0.85, o)); }
        p.x += w * v * 0.05 * sin(u * 9.0 + rr * 20.0);
        p += hg;
        vec3 q = vec3(dir.x * max(0.004, p.x), p.y + 0.30, dir.y * max(0.004, p.x));
        float nr = dot(normal.xz, dir); vec3 tang = vec3(normal.x - dir.x * nr, 0.0, normal.z - dir.y * nr);
        vec2 n2 = vec2(nr * ca + normal.y * sa, normal.y * ca - nr * sa);
        vec3 n = tang + vec3(dir.x * n2.x, n2.y, dir.y * n2.x);
        vec4 wp = modelMatrix * vec4(q, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uWither, uHot, uDiss, uT; varying vec3 vN, vW; varying vec2 vUv; varying float vL, vR; ${NOISE}
      void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); bool inner = !gl_FrontFacing; if (dot(N, V) < 0.0) N = -N;
        float n0 = vn(vUv * vec2(5.0, 7.0) + vR * 30.0 + vL * 7.0); if (uDiss > 0.0 && n0 * 0.75 + (1.0 - vUv.y) * 0.25 < uDiss) discard;
        float l = dot(N, ${SUN}) * 0.5 + 0.5, f = pow(1.0 - max(0.0, dot(N, V)), 2.2), v = vUv.y, e = abs(vUv.x);
        vec3 deep = vec3(0.030, 0.000, 0.004), mid = vec3(0.105, 0.000, 0.006), lit = vec3(0.36, 0.004, 0.014), rim = vec3(0.92, 0.12, 0.12);
        // velvet: dark in the throat and under the neighbour, lit on the shoulder, a thin pale lip; faint veins run up the petal
        float ao = smoothstep(0.22, 0.95, v) * (0.75 + 0.05 * min(vL, 5.0)); float vein = 0.92 + 0.08 * sin(vUv.x * 34.0 + sin(v * 6.0));
        vec3 c = mix(deep, mid, smoothstep(0.15, 0.50, l) * ao + 0.06); c = mix(c, lit, smoothstep(0.50, 0.98, l) * ao); c *= 1.0 - 0.45 * smoothstep(0.10, 0.0, abs(v - 0.86)) * (1.0 - smoothstep(0.7, 1.0, e)); c *= vein;
        float lip = smoothstep(0.90, 0.97, v) * 1.0 + smoothstep(0.86, 1.0, e) * smoothstep(0.35, 0.7, v) * 0.7;
        c = mix(c, rim, clamp(lip, 0.0, 1.0) * (0.22 + 0.5 * l)); c += vec3(0.50, 0.02, 0.05) * f * 0.30;
        if (vL > 5.5) { c = mix(vec3(0.02, 0.05, 0.012), vec3(0.13, 0.26, 0.05), l); c += vec3(0.3, 0.02, 0.03) * smoothstep(0.6, 1.0, v); }
        float w = clamp(uWither * 1.5 - vR * 0.35, 0.0, 1.0); c = mix(c, vec3(0.030, 0.006, 0.010) + c * 0.12, smoothstep(0.0, 0.8, w));
        c += vec3(2.6, 0.35, 0.10) * smoothstep(0.10, 0.0, abs(n0 - w * 1.1)) * step(0.02, w) * (1.0 - w) * 0.8;      // ember line eating in
        if (uDiss > 0.0) c += vec3(3.4, 0.6, 0.35) * smoothstep(0.10, 0.0, n0 * 0.75 + (1.0 - v) * 0.25 - uDiss);
        vec3 hot = mix(vec3(1.25, 0.04, 0.14), vec3(2.3, 0.95, 1.05), clamp(lip + f * 0.6 + (1.0 - smoothstep(0.0, 0.35, v)) * 0.8, 0.0, 1.0));
        c = mix(c, hot, clamp(uHot, 0.0, 1.0)); gl_FragColor = vec4(c, 1.0); ${OUT} }` });
}

function vineMaterial() {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uGrow: { value: 0 }, uHot: { value: 0 }, uDiss: { value: 0 }, uT: { value: 0 } },
    vertexShader: `attribute vec2 uv1; uniform float uGrow; varying vec3 vN, vW; varying vec2 vUv; varying float vK;
      void main() { float t = uv.x, rad = 1.0 - uv1.y; vUv = uv; vK = uv1.x; vec3 p = position;
        if (uv1.x < 0.25) p -= normal * rad * (1.0 - smoothstep(0.0, 0.16, uGrow - t));   // the growing tip tapers to a point
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uGrow, uHot, uDiss; varying vec3 vN, vW; varying vec2 vUv; varying float vK; ${NOISE}
      void main() { float t = vUv.x, lag = vK > 0.25 ? 0.07 : 0.0; if (t > uGrow - lag) discard; float n0 = vn(vW.xz * 11.0 + vW.y * 9.0);
        if (uDiss > 0.0 && (1.0 - t) * 0.6 + n0 * 0.4 < uDiss) discard;
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
        float l = dot(N, ${SUN}) * 0.5 + 0.5, f = pow(1.0 - max(0.0, dot(N, V)), 2.5), tip = 1.0 - vUv.y;
        vec3 c = mix(vec3(0.030, 0.006, 0.014), vec3(0.110, 0.014, 0.026), smoothstep(0.25, 0.9, l)) + vec3(0.02, 0.05, 0.01) * n0;
        if (vK > 0.25 && vK < 0.75) c = mix(vec3(0.10, 0.004, 0.014), vec3(0.85, 0.05, 0.10), tip * (0.4 + 0.6 * l));
        if (vK > 0.75) c = mix(vec3(0.010, 0.035, 0.012), vec3(0.09, 0.22, 0.05), l) + vec3(0.25, 0.01, 0.02) * tip * 0.5;
        c += vec3(0.9, 0.06, 0.14) * f * 0.35;
        float front = smoothstep(0.20, 0.0, uGrow - t) * step(uGrow, 1.12); c = mix(c, vec3(2.8, 0.55, 1.1), clamp(max(uHot, front), 0.0, 1.0) * 0.9);
        if (uDiss > 0.0) c += vec3(3.2, 0.55, 0.25) * smoothstep(0.10, 0.0, (1.0 - t) * 0.6 + n0 * 0.4 - uDiss);
        gl_FragColor = vec4(c, 1.0); ${OUT} }` });
}

// additive sprites / floor decals from small canvas textures
let TX = null;
function tex() {
  if (TX) return TX;
  const cv = (n, f) => { const c = document.createElement("canvas"); c.width = c.height = n; f(c.getContext("2d"), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const radial = (stops) => (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (const [k, c] of stops) r.addColorStop(k, c); g.fillStyle = r; g.fillRect(0, 0, n, n); };
  TX = {
    dot: cv(64, radial([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,.7)"], [1, "rgba(255,255,255,0)"]])),
    pool: cv(128, radial([[0, "rgba(255,255,255,.95)"], [0.45, "rgba(255,255,255,.45)"], [1, "rgba(255,255,255,0)"]])),
    star: cv(256, (g, n) => {   // a burst of thin wedges: the white frame of an impact
      for (let i = 0; i < 34; i++) { const a = rnd(0, TAU), l = rnd(50, 126), w = rnd(1, 5); g.fillStyle = "rgba(255,255,255,.9)";
        g.beginPath(); g.moveTo(n / 2 - Math.sin(a) * w, n / 2 + Math.cos(a) * w); g.lineTo(n / 2 + Math.cos(a) * l, n / 2 + Math.sin(a) * l); g.lineTo(n / 2 + Math.sin(a) * w, n / 2 - Math.cos(a) * w); g.fill(); }
      radial([[0, "rgba(255,255,255,1)"], [0.4, "rgba(255,255,255,0)"]])(g, n); }),
    ring: cv(256, (g, n) => { g.translate(n / 2, n / 2); for (let i = 0; i < 3; i++) { g.beginPath(); g.lineWidth = [10, 4, 2][i]; g.strokeStyle = `rgba(255,255,255,${[0.25, 0.7, 1][i]})`; g.arc(0, 0, 112, 0, TAU); g.stroke(); } }),
  };
  return TX;
}
const glowMat = (map, color, k = 1, o = 1) => { const m = new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }); m.color.multiplyScalar(k); return m; };
// a soft shaft of light: brightest where the tube faces you, gone at its edges and at the top
const beamMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, uniforms: { uO: { value: 0 } },
  vertexShader: "varying vec3 vN, vW; varying float vY; void main(){ vY = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }",
  fragmentShader: `uniform float uO; varying vec3 vN, vW; varying float vY; void main(){ vec3 V = cameraPosition - vW; V.y = 0.0; float f = abs(dot(normalize(vec3(vN.x, 0.0, vN.z)), normalize(V)));
    gl_FragColor = vec4(mix(vec3(1.0, 0.32, 0.56), vec3(1.5, 1.05, 1.2), pow(f, 9.0)), uO * pow(f, 3.0) * smoothstep(1.0, 0.35, vY)); ${OUT} }` });
const FLAT = new THREE.PlaneGeometry(1, 1);

// a camera-facing glowing ribbon through `n` points; light runs along it
class Ribbon {
  constructor(scene, n, color, width) {
    this.n = n; this.w = width; this.pts = Array.from({ length: n }, () => V()); this.scene = scene;
    const g = new THREE.BufferGeometry(), idx = [], uv = new Float32Array(n * 4);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    for (let i = 0; i < n; i++) uv.set([i / (n - 1), 0, i / (n - 1), 1], i * 4);
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: C(color) }, uO: { value: 1 }, uT: { value: 0 }, uHead: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 uC; uniform float uO, uT, uHead; varying vec2 vUv; void main(){ if (vUv.x > uHead) discard; float a = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float run = pow(0.5 + 0.5 * sin(vUv.x * 26.0 - uT * 14.0), 8.0), head = smoothstep(0.12, 0.0, uHead - vUv.x);
        vec3 c = mix(uC, vec3(1.0, 0.55, 0.62), smoothstep(0.62, 1.0, a) * (0.55 + 0.4 * run)) * (1.5 + 1.2 * run + 2.0 * head);
        gl_FragColor = vec4(c, uO * (smoothstep(0.0, 0.35, a) * 0.28 + smoothstep(0.50, 0.72, a))); ${OUT} }` });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh);
    const d = V(), e = V();
    this.mesh.onBeforeRender = (r, s, cam) => {
      const p = g.attributes.position, P = this.pts;
      for (let i = 0; i < n; i++) {
        d.copy(P[Math.min(n - 1, i + 1)]).sub(P[Math.max(0, i - 1)]); e.copy(cam.position).sub(P[i]);
        const w = this.w * cl(e.length() / 7, 0.45, 2.2); d.cross(e).normalize().multiplyScalar(w); const q = P[i];
        p.setXYZ(i * 2, q.x + d.x, q.y + d.y, q.z + d.z); p.setXYZ(i * 2 + 1, q.x - d.x, q.y - d.y, q.z - d.z);
      }
      p.needsUpdate = true;
    };
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// a pool of instanced pieces (petals, small hearts, light streaks) with a tiny simulation
class Bits {
  constructor(scene, geo, mat, n, { align = false, drag = 1.6, grav = 1.6, flutter = 1 } = {}) {
    Object.assign(this, { scene, n, align, drag, grav, flutter, i: 0, list: [] });
    const g = geo.clone(); this.k = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute("iK", this.k);
    this.mesh = new THREE.InstancedMesh(g, mat, n); this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh);
  }
  add(o) { if (this.list.length >= this.n) this.list.shift(); this.list.push({ t: 0, life: 1, size: 0.1, hot: 0, v: V(), r: V(rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)), w: V(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)), s: Math.random(), ...o }); }
  // n pieces from `at` in a cone around +Y (spread 0 = straight up, 1 = flat)
  burst(at, n, { speed = 4, up = 1, spread = 0.8, size = 0.1, life = 1.2, hot = 1, r = 0.1 } = {}) {
    n = Math.max(2, Math.round(n * fxK()));
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), q = rnd(0.15, 1) * spread, sp = speed * rnd(0.45, 1.1);
      this.add({ p: V(at.x + Math.cos(a) * r * Math.random(), at.y, at.z + Math.sin(a) * r * Math.random()), v: V(Math.cos(a) * q * sp, (1 - q * 0.65) * sp * up, Math.sin(a) * q * sp), life: life * rnd(0.6, 1.2), size: size * rnd(0.6, 1.3), hot });
    }
  }
  update(dt) {
    const M = this.M || (this.M = new THREE.Matrix4()), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), d = V();
    this.list = this.list.filter((b) => (b.t += dt) < b.life);
    this.list.forEach((b, i) => {
      const k = b.t / b.life, dr = Math.exp(-this.drag * dt); b.v.multiplyScalar(dr); b.v.y -= this.grav * dt;
      if (this.flutter) { b.v.x += Math.sin(b.t * 5 + b.s * 20) * this.flutter * dt; b.v.z += Math.cos(b.t * 4.3 + b.s * 31) * this.flutter * dt; }
      b.p.addScaledVector(b.v, dt); if (b.p.y < 0.03) { b.p.y = 0.03; b.v.multiplyScalar(0.6); b.w.multiplyScalar(0.7); }
      const s = b.size * ss(0, 0.06, k) * (1 - ss(0.72, 1, k));
      if (this.align) { const l = b.v.length(); Q.setFromUnitVectors(UP, d.copy(b.v).normalize()); S.set(s * 0.12, s * (0.6 + l * 0.35), s * 0.12); }
      else { b.r.addScaledVector(b.w, dt); Q.setFromEuler(E.set(b.r.x, b.r.y, b.r.z)); S.setScalar(s); }
      this.mesh.setMatrixAt(i, M.compose(b.p, Q, S)); this.k.setXY(i, b.hot * (1 - ss(0.05, 0.55, k)), b.s);
    });
    this.mesh.count = this.list.length; this.mesh.instanceMatrix.needsUpdate = true; this.k.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

// ---------------------------------------------------------------- one thorn rose on the floor
const BLOOM_T = 1.7, ROSE_K = 0.82;
class ThornRose {
  constructor(fx, { x, z, t0, life, by, team }) {
    Object.assign(this, { fx, x, z, t0, life, by, team, shed: 0.8 });
    const g = this.g = new THREE.Group(); g.position.set(x, 0.02, z); g.rotation.y = (x * 7.3 + z * 3.1) % TAU;   // same turn on every client
    this.rm = roseMaterial(); this.vm = vineMaterial();
    this.rose = new THREE.Mesh(fxGeometry("Rose"), this.rm); this.vines = new THREE.Mesh(fxGeometry("Vines"), this.vm); this.rose.castShadow = this.vines.castShadow = true;
    const T = tex(); this.pool = new THREE.Mesh(FLAT, glowMat(T.pool, "#ff1236", 1.5, 0)); this.dark = new THREE.Mesh(FLAT, new THREE.MeshBasicMaterial({ map: T.pool, color: "#16000a", transparent: true, opacity: 0, depthWrite: false }));
    for (const [o, y, s] of [[this.dark, 0.052, 2.3], [this.pool, 0.056, 2.7]]) { o.rotation.x = -Math.PI / 2; o.position.y = y; o.scale.setScalar(s); g.add(o); }
    this.dark.renderOrder = 3; this.pool.renderOrder = 4;
    // the strike: a thorn beam that comes down at an angle (Scarlet Coda)
    this.beam = new THREE.Mesh(fxGeometry("Thorn"), glowMat(null, "#ff6fb0", 2.6, 1)); this.beam.rotation.set(Math.PI - 0.35, 0.8, 0.1); g.add(this.beam);
    g.add(this.rose, this.vines); fx.scene.add(g); this.update(fx.now);
  }
  get open() { return this.t > 0.25 && this.tb == null && this.t < this.life; }
  update(now, dt = 0) {
    const t = this.t = now - this.t0, R = this.rm.uniforms, W = this.vm.uniforms, at = V(this.x, 0.3, this.z), F = this.fx;
    R.uT.value = W.uT.value = now; this.g.visible = t >= 0;
    if (this.tb != null) return this.bloomUpdate(now - this.tb);
    if (t > 0.07 && !this.struck) {
      this.struck = true; if (t < 1) { F.flash(at.clone().setY(0.25), 1.7, "#ff7aa8", 0.16); F.wave(this.x, this.z, 1.9, 0.4); F.petals.burst(at, 14, { speed: 3.4, size: 0.12, hot: 1, life: 1.3 }); F.streaks.burst(at, 12, { speed: 6, size: 0.30, life: 0.32, spread: 0.7 }); }
    }
    // strike (0 .. 0.16) > runners (0.05 .. 0.6) > bud up (0.2 ..) > petals unfold (0.4 .. 1.15) > idle > wither (last 1.1 s)
    const bk = cl(t / 0.07), be = 1 - ss(0.08, 0.2, t); this.beam.visible = be > 0; this.beam.position.set(1.1 * (1 - bk), 1.0 + 3.4 * (1 - bk), 0.5 * (1 - bk)); this.beam.scale.set(0.9 * be, 2.6, 0.9 * be); this.beam.material.opacity = be;
    const w = ss(this.life - 1.1, this.life - 0.1, t), up = back((t - 0.18) / 0.42, 1.3);
    W.uGrow.value = out3((t - 0.05) / 0.6) * 1.2; W.uHot.value = 1 - ss(0.15, 0.95, t); W.uDiss.value = ss(this.life - 0.75, this.life, t);
    R.uOpen.value = t < 0.4 ? 0 : back((t - 0.4) / 0.8, 1.2) + Math.sin(now * 2.2) * 0.012; R.uWither.value = w; R.uHot.value = (1 - ss(0.35, 1.25, t)) * 0.95; R.uDiss.value = ss(this.life - 0.4, this.life + 0.05, t);
    this.rose.castShadow = t > 0.35 && t < this.life - 0.35; this.vines.castShadow = t > 0.3 && t < this.life - 0.6;   // (the shadow pass doesn't know the growth / dissolve)
    const s = Math.max(0.001, up) * ROSE_K * (1 - 0.10 * w); this.rose.scale.setScalar(s); this.rose.position.y = -0.08 * w; this.rose.rotation.z = Math.sin(now * 1.3 + this.x) * 0.03; this.vines.scale.setScalar(0.92);
    const k = ss(0, 0.2, t) * (1 - ss(this.life - 0.5, this.life + 0.25, t)); this.dark.material.opacity = 0.62 * k; this.pool.material.opacity = k * (0.34 + 0.06 * Math.sin(now * 5) + 0.6 * (1 - ss(0.1, 0.8, t)));
    if (t > this.shed && t < this.life && dt) { this.shed = t + (w > 0.1 ? 0.07 : 0.8); F.petals.add({ p: at.clone().add(V(rnd(-0.4, 0.4), 0.25, rnd(-0.4, 0.4))), v: V(rnd(-0.5, 0.5), rnd(0.1, w > 0.1 ? 1 : 0.4), rnd(-0.5, 0.5)), life: 1.5, size: 0.11, hot: w > 0.1 ? 0.5 : 0 }); }
    return t > this.life + 0.3;
  }
  bloom(now) {
    if (this.tb != null) return; this.tb = now; this.beam.visible = false;
    // the crown of thorns, hidden under the floor until the flash
    const n = 11, g = fxGeometry("Thorn").clone(); this.km = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute("iK", this.km);
    this.thorns = new THREE.InstancedMesh(g, litMaterial({ a: "#1c0309", b: "#6e0a1c", c: "#ff4a5e", rim: "#ff5a78", rimK: 0.8, spec: 0.5 }), n); this.thorns.frustumCulled = false; this.thorns.castShadow = true;
    this.spikes = Array.from({ length: n }, (_, i) => ({ a: TAU * i / n + rnd(-0.2, 0.2), r: i % 3 ? rnd(0.50, 0.62) : 0.28, lean: i % 3 ? rnd(0.25, 0.5) : 0.12, h: i % 3 ? rnd(0.8, 1.25) : rnd(1.3, 1.6), d: rnd(0, 0.07) })); this.g.add(this.thorns);
  }
  bloomUpdate(u) {
    const R = this.rm.uniforms, W = this.vm.uniforms, F = this.fx, at = V(this.x, 0.35, this.z), hit = 0.17;
    // snap shut and heat up > white flash > wide open, petals and thorns thrown > everything burns away
    const shut = ss(0, 0.13, u) * (1 - step(u, hit)), o = u < hit ? 1 - shut : 1.0 + 0.35 * out3((u - hit) / 0.3);
    W.uGrow.value = 1.2; W.uHot.value = u < hit ? shut : 1 - ss(hit, 0.9, u); W.uDiss.value = ss(0.75, 1.5, u);
    this.rose.castShadow = u < 0.85; this.vines.castShadow = u < 1; R.uOpen.value = o; R.uWither.value = ss(0.55, 1.2, u) * 0.6; R.uHot.value = u < hit ? shut : 1 - ss(hit + 0.02, 0.50, u); R.uDiss.value = ss(0.6, 1.25, u);
    this.rose.scale.setScalar(ROSE_K * (u < hit ? 1 - 0.25 * shut : lerp(0.8, 1.75, out3((u - hit) / 0.28)))); this.rose.position.y = u < hit ? 0.05 * shut : 0;
    if (u >= hit && !this.burst) {
      this.burst = true; F.flash(at.clone().setY(0.6), 3.0, "#ff7a98", 0.16); F.wave(this.x, this.z, 3.6, 0.55); F.wave(this.x, this.z, 2.2, 0.8);
      F.petals.burst(at, 46, { speed: 8.5, size: 0.17, life: 1.9, spread: 0.75 }); F.petals.burst(at, 18, { speed: 4, size: 0.22, life: 2.3, spread: 1 }); F.streaks.burst(at, 30, { speed: 13, size: 0.28, life: 0.42, spread: 0.8 });
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
    this.spikes.forEach((s, i) => {
      const k = u < hit ? 0 : back((u - hit - s.d) / 0.16, 2) * (1 - ss(0.85 + s.d, 1.15 + s.d, u));
      Q.setFromAxisAngle(UP, -s.a).multiply(q2.setFromAxisAngle(V(0, 0, 1), -s.lean));
      this.thorns.setMatrixAt(i, M.compose(V(Math.cos(s.a) * s.r, -0.05, Math.sin(s.a) * s.r), Q, V(s.h * 0.95, Math.max(0.001, s.h * k), s.h * 0.95))); this.km.setXY(i, 1 - ss(hit, 0.65, u), 0);
    });
    this.thorns.instanceMatrix.needsUpdate = this.km.needsUpdate = true; this.thorns.visible = u >= hit;
    const p = u < hit ? 0.4 : 1.4 * (1 - ss(hit, BLOOM_T, u)); this.pool.material.opacity = p; this.pool.scale.setScalar(u < hit ? 2.7 : 4.4); this.dark.material.opacity = 0.6 * (1 - ss(0.9, 1.5, u));
    return u > BLOOM_T;
  }
  dispose() { this.fx.scene.remove(this.g); this.rm.dispose(); this.vm.dispose(); this.pool.material.dispose(); this.dark.material.dispose(); this.beam.material.dispose(); if (this.thorns) { this.thorns.geometry.dispose(); this.thorns.material.dispose(); this.thorns.dispose(); } }
}
const step = (x, e) => (x >= e ? 1 : 0);

// ---------------------------------------------------------------- things worn by a player
const HEART = { a: "#b3124f", b: "#ff4f93", c: "#ffb6d0", rim: "#ffd0e0", rimK: 0.45, spec: 0.9, glow: 0.12 };
// hearts over the head (Heart Containers), stolen hearts circling the body, the golden wings
class Worn {
  constructor(fx, p) {
    this.fx = fx; this.p = p; this.mat = litMaterial(HEART); this.g = new THREE.Group(); fx.scene.add(this.g); this.shown = 0; this.pop = [9, 9, 9]; this.broke = [];
    const H = fxGeometry("Heart"); this.hearts = [0, 1, 2].map(() => { const m = new THREE.Mesh(H, this.mat); m.visible = false; this.g.add(m); return m; });
    this.red = litMaterial({ ...HEART, a: "#7c0620", b: "#ff2c4c", c: "#ff9aa2" }); this.orbit = [0, 1, 2].map(() => { const m = new THREE.Mesh(H, this.red); m.visible = false; this.g.add(m); return m; });
  }
  update(now, dt, cam, S) {
    const at = this.p.root.position, big = this.p.avatar?.scale.y || 1, y = at.y + 1.62 * Math.max(1, big / (this.p.avatarBase?.y || 1)) + 0.42, d = V().subVectors(cam.position, at).setY(0).normalize(), side = V(-d.z, 0, d.x).multiplyScalar(-1);
    while (this.shown < S.hearts) this.pop[this.shown++] = 0;
    while (this.shown > S.hearts) { this.shown--; const h = this.hearts[this.shown]; if (h.visible) this.snap(h); }
    const yaw = Math.atan2(d.x, d.z);
    this.hearts.forEach((h, i) => {
      h.visible = i < S.hearts; if (!h.visible) return; this.pop[i] += dt; const k = back(this.pop[i] / 0.35, 2.6), beat = 1 + 0.09 * Math.max(0, Math.sin(now * 3.1 - i * 0.45)) ** 6, x = (i - (S.hearts - 1) / 2) * 0.29;
      h.position.copy(at).addScaledVector(side, x).setY(y + Math.sin(now * 2 + i * 1.1) * 0.025 - Math.abs(x) * 0.12); h.rotation.set(0, yaw + Math.sin(now * 1.4 + i) * 0.35, -x * 0.5); h.scale.setScalar(0.30 * k * beat);
    });
    this.orbit.forEach((h, i) => { const n = S.steal; h.visible = i < n; if (!h.visible) return; const a = now * 2.1 + i * TAU / Math.max(1, n); h.position.set(at.x + Math.cos(a) * 0.62, at.y + 0.95 + Math.sin(now * 2.6 + i * 2) * 0.12, at.z + Math.sin(a) * 0.62); h.rotation.y = -a + Math.PI / 2; h.scale.setScalar(0.19); });
    for (const b of this.broke) { b.t += dt; const u = b.t, k = 1 - ss(0.55, 0.95, u); b.m.position.copy(b.at).addScaledVector(side, b.s * (0.05 + 0.5 * u)).setY(b.at.y + 0.9 * u - 2.6 * u * u); b.m.rotation.set(0, yaw, -b.s * (0.15 + 2.2 * u)); b.m.scale.setScalar(b.k * 1.25 * Math.max(0.001, k)); }
    this.broke = this.broke.filter((b) => { if (b.t < 1) return true; this.g.remove(b.m); return false; });
    this.wingUpdate(now, dt, S.wings);
  }
  snap(h) {   // a heart cracks in two and falls
    for (const [n, s] of [["HeartL", -1], ["HeartR", 1]]) { const m = new THREE.Mesh(fxGeometry(n), this.mat); this.g.add(m); this.broke.push({ m, s, t: 0, at: h.position.clone(), k: 0.30 }); }
    this.fx.hearts.burst(h.position, 7, { speed: 2.4, size: 0.07, life: 0.8, hot: 0.6 }); this.fx.flash(h.position.clone(), 0.8, "#ff7fb0", 0.14);
  }
  wingUpdate(now, dt, on) {
    this.wk = cl((this.wk || 0) + (on ? dt / 0.9 : -dt / 0.45)); if (!this.wk) { if (this.wings) { this.g.remove(this.wings); this.wm.dispose(); this.wings = null; } return; }
    if (!this.wings) {
      this.wm = litMaterial({ a: "#a3530c", b: "#ffc23d", c: "#fff3bf", rim: "#fff2c0", rimK: 0.7, spec: 1.1, glow: 0.16, bend: true, side: THREE.DoubleSide }); this.wm.uniforms.uHotC.value.set("#ffd98a");
      this.wings = new THREE.Group(); for (const s of [1, -1]) { const j = new THREE.Group(), m = new THREE.Mesh(fxGeometry("Wing"), this.wm); j.scale.set(s, 1, -1); j.add(m); m.castShadow = true; j.userData.s = s; this.wings.add(j); }
      this.g.add(this.wings); this.bone = this.p.avatar.getObjectByName("Chest"); this.fx.flash(this.p.root.position.clone().setY(1.2), 3, "#ffd25c", 0.3);
    }
    const f = this.p.facing, at = this.bone ? this.bone.getWorldPosition(V()) : this.p.root.position.clone().setY(1.1), k = this.wk, u = back(k, 1.5), fl = Math.sin(now * 3.4);
    this.wings.position.copy(at).addScaledVector(f, -0.15).add(V(0, 0.10, 0)); this.wings.rotation.y = Math.atan2(f.x, f.z); this.wings.scale.setScalar(0.92 * (0.25 + 0.75 * u));
    for (const j of this.wings.children) j.rotation.set(0, j.userData.s * (lerp(1.35, 0.34, u) + 0.16 * fl), j.userData.s * (lerp(-0.7, 0.20, u) + 0.07 * fl));
    this.wm.uniforms.uBend.value = 0.25 + 0.35 * Math.sin(now * 3.4 - 0.9); this.wm.uniforms.uHot.value = on ? 0.75 * (1 - ss(0.25, 0.8, k)) : 0;
    if (dt && Math.random() < dt * 14) this.fx.gold.add({ p: this.wings.position.clone().add(V(rnd(-1.2, 1.2), rnd(-0.2, 0.7), 0).applyAxisAngle(UP, this.wings.rotation.y)), v: V(rnd(-0.2, 0.2), rnd(-0.1, 0.3), rnd(-0.2, 0.2)), life: 1.2, size: 0.10, hot: 1 });
  }
  dispose() { this.fx.scene.remove(this.g); this.mat.dispose(); this.red.dispose(); this.wm?.dispose(); }
}

// the racket head grows ×3: the vertices above the throat are moved on private copies of the meshes (outlines share the geometry)
const THROAT = 0.335;
export class BigHead {
  constructor(obj, k = 3) {
    this.parts = []; obj.updateMatrixWorld(true); const inv = obj.matrixWorld.clone().invert(), seen = new Map(), P = V();
    obj.traverse((o) => {
      if (!o.isMesh) return; let e = seen.get(o.geometry);
      if (!e) {
        const M = inv.clone().multiply(o.matrixWorld), B = M.clone().invert(), src = o.geometry.attributes.position, g = o.geometry.clone(), n = src.count, a = new Float32Array(n * 3), b = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { P.fromBufferAttribute(src, i); P.toArray(a, i * 3); P.applyMatrix4(M); const q = 1 + (k - 1) * ss(THROAT - 0.06, THROAT + 0.05, P.y); P.set(P.x * q, P.y > THROAT ? THROAT + (P.y - THROAT) * q : P.y, P.z * q).applyMatrix4(B).toArray(b, i * 3); }
        g.setAttribute("position", new THREE.BufferAttribute(a.slice(), 3)); g.boundingSphere = new THREE.Sphere(V(), 3); seen.set(o.geometry, e = { g, a, b, old: o.geometry });
      }
      this.parts.push([o, e]); o.geometry = e.g;
    });
    this.es = [...seen.values()]; this.k = -1; this.set(0);
  }
  set(k) { if (Math.abs(k - this.k) < 1e-3) return; this.k = k; for (const e of this.es) { const p = e.g.attributes.position, a = p.array; for (let i = 0; i < a.length; i++) a[i] = e.a[i] + (e.b[i] - e.a[i]) * k; p.needsUpdate = true; } }
  dispose() { for (const [o, e] of this.parts) o.geometry = e.old; for (const e of this.es) e.g.dispose(); }
}

// ---------------------------------------------------------------- the manager (match.cupid.fx)
export class CupidFx {
  constructor(scene) {
    this.scene = scene; this.now = 0; this.roses = []; this.worn = new Map(); this.strings = new Map(); this.quick = []; this.sky = [];
    this.petals = new Bits(scene, fxGeometry("Petal"), litMaterial({ a: "#4a0310", b: "#c8102e", c: "#ff5a5f", rim: "#ff8a8a", rimK: 0.35, spec: 0.12, side: THREE.DoubleSide }), 320, { flutter: 5, grav: 2.2, drag: 2.0 });
    this.hearts = new Bits(scene, fxGeometry("Heart"), litMaterial(HEART), 120, { flutter: 1, grav: 1.5, drag: 1.2 });
    this.gold = new Bits(scene, fxGeometry("Petal"), litMaterial({ a: "#c9781a", b: "#ffd25c", c: "#fff6d0", rimK: 0.4, spec: 0.5, glow: 0.4, side: THREE.DoubleSide }), 60, { flutter: 2, grav: 0.7, drag: 1.4 });
    const sg = new THREE.OctahedronGeometry(0.5, 0), sm = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff5f86").multiplyScalar(2.6), toneMapped: false }); this.streaks = new Bits(scene, sg, sm, 160, { align: true, flutter: 0, grav: 2, drag: 2.4 });
  }
  flash(at, size, color, life) { const T = tex(), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.star, color: C(color).multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, rotation: rnd(0, TAU) }));
    m.position.copy(at); m.renderOrder = 9; this.scene.add(m); this.quick.push({ m, t: 0, life, f: (k) => { m.scale.setScalar(size * (0.5 + 0.9 * out3(k))); m.material.opacity = 1 - k * k; } }); }
  wave(x, z, size, life, color = "#ff3d62") { const m = new THREE.Mesh(FLAT, glowMat(tex().ring, color, 2, 1)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.075, z); m.renderOrder = 5; this.scene.add(m); this.quick.push({ m, t: 0, life, f: (k) => { m.scale.setScalar(size * (0.2 + 0.95 * out3(k))); m.material.opacity = (1 - k) ** 1.5; } }); }
  plant(o) { const r = new ThornRose(this, o); this.roses.push(r); return r; }

  // Red String of Fate: hand → landing spot. S = { hand(), x, z, t0, end } (end set = it fades)
  string(id, S) { this.strings.get(id)?.rb.dispose(); if (!S) return this.strings.delete(id); const rb = new Ribbon(this.scene, 28, "#ff0026", 0.050); S.knot = new THREE.Mesh(fxGeometry("Heart"), this.knotM ||= litMaterial({ ...HEART, a: "#6a0418", b: "#ff1f45", c: "#ff8a96", glow: 0.3 })); this.scene.add(S.knot); S.rb = rb; this.strings.set(id, S); return S; }
  dropString(id) { const S = this.strings.get(id); if (!S) return; S.rb.dispose(); this.scene.remove(S.knot); this.strings.delete(id); }

  // heart-arrow flight: a clone of the racket's own arrow flies in the shuttle's place
  arrowFrom(racketObj) {
    const src = racketObj?.getObjectByName("Arrow"); if (!src) return null;
    const u = racketObj.userData, tip = V(...u.arrowTip), tail = V(...u.arrowTail), w = new THREE.Group(), a = src.clone(true);
    a.position.set(0, 0, 0); a.quaternion.identity(); a.scale.copy(src.scale); const box = new THREE.Box3().setFromObject(a), c = box.getCenter(V()); a.position.sub(c); const holder = new THREE.Group(); holder.add(a); w.add(holder);
    holder.quaternion.setFromUnitVectors(tip.sub(tail).normalize(), V(0, 0, 1)); a.traverse((o) => { o.visible = true; }); return w;   // points along +Z
  }
  showArrow(racketObj, on) {
    if (this.arrow) { this.scene.remove(this.arrow.g); this.arrow.halo.material.dispose(); this.arrow = null; }
    if (!on) return; const g = this.arrowFrom(racketObj); if (!g) return; g.scale.setScalar(3.1);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex().dot, color: C("#ff4f93").multiplyScalar(1.4), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); halo.scale.setScalar(0.40); g.add(halo);
    this.scene.add(g); this.arrow = { g, halo, t: 0 };
  }
  moveArrow(pos, vel, dt) {
    const A = this.arrow; if (!A) return; A.t += dt; A.g.position.copy(pos); if (vel.lengthSq() > 0.2) A.g.lookAt(pos.clone().add(vel)); A.g.rotateZ(A.t * 5); A.g.scale.setScalar(3.1 * back(A.t / 0.16, 1.6));
    this.drip = (this.drip || 0) + dt * 34 * fxK(); while (this.drip > 1) { this.drip--; this.hearts.add({ p: pos.clone().add(V(rnd(-0.12, 0.12), rnd(-0.12, 0.12), rnd(-0.12, 0.12))), v: vel.clone().multiplyScalar(0.10).add(V(rnd(-0.6, 0.6), rnd(-0.1, 0.8), rnd(-0.6, 0.6))), life: rnd(0.7, 1.3), size: rnd(0.06, 0.13), hot: 0.35 }); }
  }
  // Cupid's Arrow: the racket's arrow, as long as a bus, drops out of the sky into the racket. onHit fires at the strike.
  skyArrow(racketObj, onHit) {
    const g = this.arrowFrom(racketObj); if (!g) return onHit?.(); g.scale.setScalar(14); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 1, 40, 1, true), beamMat()); m.renderOrder = -1; this.scene.add(g, m);
    const tm = []; g.traverse((o) => { if (!o.isMesh) return; o.material = o.material.clone(); o.material.transparent = true; o.renderOrder = 7; tm.push(o.material);   // (transparent = drawn after the beam, so the light never washes it out)
      if (o.material.emissive) { o.material.emissive.set("#ff2f74"); o.material.emissiveIntensity = 0.5; } });
    this.sky.push({ g, m, tm, t: 0, target: () => racketObj.localToWorld(V(0, 0.56, 0)), onHit });
  }
  update(dt, now, cam, wear) {
    this.now = now;
    this.roses = this.roses.filter((r) => { if (!r.update(now, dt)) return true; r.dispose(); return false; });
    for (const b of [this.petals, this.hearts, this.gold, this.streaks]) b.update(dt);
    this.quick = this.quick.filter((q) => { q.t += dt; const k = q.t / q.life; if (k < 1) { q.f(k); return true; } this.scene.remove(q.m); q.m.material.dispose(); return false; });
    for (const [p, S] of wear) { let w = this.worn.get(p); if (!w) this.worn.set(p, w = new Worn(this, p)); w.update(now, dt, cam, S); }
    for (const [id, S] of this.strings) {
      const u = now - S.t0, gone = S.end != null ? (now - S.end) / 0.22 : 0; if (gone >= 1 || u < -0.05) { this.dropString(id); continue; }
      const a = S.hand(), b = V(S.x, 0.09, S.z), n = S.rb.n, len = a.distanceTo(b), sag = Math.min(0.9, 0.12 * len) * (1 - 0.65 * ss(0, 0.45, u)), sd = V(b.z - a.z, 0, a.x - b.x).normalize(), head = out3(u / 0.20);
      for (let i = 0; i < n; i++) { const k = i / (n - 1), e = Math.sin(k * Math.PI); S.rb.pts[i].lerpVectors(a, b, k).addScaledVector(sd, Math.sin(k * 11 - now * 9) * 0.10 * e * (1 - 0.7 * ss(0, 0.6, u))); S.rb.pts[i].y = Math.max(0.07, S.rb.pts[i].y - sag * e); }
      const U = S.rb.mesh.material.uniforms; U.uHead.value = head; U.uO.value = 1 - cl(gone); U.uT.value = now;
      S.knot.visible = head > 0.95; S.knot.position.set(b.x, 0.28 + 0.04 * Math.sin(now * 6), b.z); S.knot.rotation.y = now * 2.4; S.knot.scale.setScalar(0.34 * back((u - 0.18) / 0.2, 2) * (1 - cl(gone)));
    }
    this.sky = this.sky.filter((s) => {
      s.t += dt; const T = 0.95, tg = s.target(), k = cl(s.t / T), e = k < 0.45 ? 0.10 * (k / 0.45) : 0.10 + 0.90 * ((k - 0.45) / 0.55) ** 2.4, from = V(tg.x - 0.8, 12.5, tg.z - 0.5), dir = tg.clone().sub(from).normalize(), tip = from.clone().lerp(tg, e), L = 0.43 * 14 / 2;
      // hangs in the light for a beat, then drops; after the strike it sinks into the racket and dissolves into hearts
      const sunk = ss(T, T + 0.28, s.t); s.g.position.copy(tip).addScaledVector(dir, -L * (1 - sunk)); s.g.lookAt(s.g.position.clone().add(dir)); s.g.rotateZ(s.t * 2.2); s.g.scale.setScalar(14 * Math.max(0.001, ss(0, 0.25, s.t) * (1 - sunk)));
      s.m.position.set(tg.x, 8, tg.z); s.m.scale.set(1.1, 16, 1.1); s.m.material.uniforms.uO.value = 0.75 * ss(0, 0.3, s.t) * (1 - ss(T, T + 0.5, s.t));
      if (Math.random() < dt * 60) this.hearts.add({ p: s.g.position.clone().add(V(rnd(-0.5, 0.5), rnd(-1, 2), rnd(-0.5, 0.5))), v: V(rnd(-1, 1), rnd(0, 1.5), rnd(-1, 1)), life: 1.1, size: rnd(0.1, 0.22), hot: 0.5 });
      if (k >= 1 && !s.hit) { s.hit = true; this.flash(tg, 5, "#ffb0cf", 0.32); this.flash(tg, 2.6, "#ffffff", 0.2); this.wave(tg.x, tg.z, 6, 0.6, "#ff6fa5"); this.wave(tg.x, tg.z, 3.6, 0.9, "#ffd25c"); this.hearts.burst(tg, 40, { speed: 7, size: 0.16, life: 1.5, spread: 0.95 }); this.petals.burst(tg, 24, { speed: 6, size: 0.15, life: 1.6, spread: 1 }); this.streaks.burst(tg, 26, { speed: 12, size: 0.4, life: 0.4, spread: 1 }); s.onHit?.(); }
      if (s.t < T + 0.6) return true; this.scene.remove(s.g, s.m); s.m.geometry.dispose(); s.m.material.dispose(); for (const m of s.tm) m.dispose(); return false;
    });
  }
  clear() { for (const r of this.roses) r.dispose(); this.roses = []; for (const id of [...this.strings.keys()]) this.dropString(id); this.showArrow(null, false); for (const s of this.sky) this.scene.remove(s.g, s.m); this.sky = []; for (const b of [this.petals, this.hearts, this.gold, this.streaks]) b.list = []; }
  dispose() { this.clear(); for (const w of this.worn.values()) w.dispose(); for (const b of [this.petals, this.hearts, this.gold, this.streaks]) b.dispose(); for (const q of this.quick) { this.scene.remove(q.m); q.m.material.dispose(); } this.knotM?.dispose(); }
}
