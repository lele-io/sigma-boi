// Event Horizon convene, version 3 "Mosaic" (owner, 2026-12-14: the same revamp again "taking inspiration from silver palace's loading screen").
// A painting that makes itself: gold and ultramarine relief tiles flip up out of the dark like a wave, brush strokes sweep in from the corners, one
// razor line of light opens into the hole, a ring of small moons unrolls round it. Then the tiles lift off the wall and stream in, the camera after
// them, three beats in the dark, and the racket comes out in front of the finished picture. The whole image goes through a brush-stroke filter
// (hzstage.js, uPaint). Models (16 tiles, 7 moons): blender/horizon_cine.py. The painted sky is drawn here (canvas, seeded).
import * as THREE from "three";
import { HzStage, V, ease, seg, lin, mix, track, makeHole, noiseTex, dots, rng } from "./hzstage.js";
import { sfx } from "./sfx.js";

const T = {
  tiles: 0.8,       // the first tile turns over, then the wave of them
  rise: 3.5,        // the camera looks up, brush strokes come in from the corners
  line: 5.9,        // one thin line of light
  open: 6.8,        // it opens: the hole
  moons: 8.0,       // the ring of moons unrolls, rays, the picture is finished
  lift: 11.3,       // the tiles come off the wall
  dive: 12.6,       // the camera goes after them
  dark: 14.6,       // a thin painted ring, three beats
  flash: 16.5, hero: 16.6, card: 18.8, stretch: 20.25, snap: 20.65, done: 21.2,
};
// the picture plane: x -1.78..1.78, y -1..1 as seen by the composition camera at CAM
const CAM = [0, 8, 4], FAR = -60, H = Math.tan(20 * Math.PI / 180) * (4 - FAR), P = (x, y, z = FAR) => { const k = (4 - z) / (4 - FAR); return V(x * H * k, 8 + y * H * k, z); };
const HOLE = P(0, -0.04), PAPER = "#0a0a3a";

// the sky: navy over ultramarine, dabs of the brush, engraved spirals, squares and triangles (equirectangular; the picture is at its middle)
function skyCanvas() {
  const W = 4096, HH = 2048, c = document.createElement("canvas"); c.width = W; c.height = HH; const g = c.getContext("2d"), R = rng(31);
  const gr = g.createLinearGradient(0, 0, 0, HH); for (const [p, k] of [[0, "#03031a"], [0.36, "#04052a"], [0.47, "#070a44"], [0.53, "#0c1272"], [0.585, "#1220a8"], [0.66, "#0d1580"], [1, "#05063a"]]) gr.addColorStop(p, k); g.fillStyle = gr; g.fillRect(0, 0, W, HH);
  for (let i = 0; i < 5200; i++) { const x = R() * W, y = HH * (0.2 + R() * 0.6), k = Math.max(0, 1 - Math.abs(y / HH - 0.58) * 5), l = 14 + R() * 60; g.strokeStyle = `rgba(${20 + R() * 40 + k * 30 | 0},${24 + R() * 34 + k * 40 | 0},${90 + R() * 70 + k * 80 | 0},${0.05 + R() * 0.13})`; g.lineWidth = 2 + R() * 7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + (R() - 0.5) * 22, x + l, y + (R() - 0.5) * 26); g.stroke(); }
  const ink = (a) => `rgba(${110 + R() * 60 | 0},${130 + R() * 60 | 0},235,${a})`;
  for (let i = 0; i < 620; i++) {                                        // engraved shapes
    const x = W * (0.5 + (R() - 0.5) * 0.5), y = HH * (0.34 + R() * 0.3), s = 6 + R() ** 2 * 34, a = 0.08 + R() * 0.24; g.strokeStyle = ink(a); g.lineWidth = 1 + R() * 1.4; g.beginPath();
    const k = R(); if (k < 0.62) { const n = 2 + (R() * 2 | 0), d = R() < 0.5 ? 1 : -1, o = R() * 6; for (let j = 0; j <= 60; j++) { const b = (j / 60) * n * 6.283 * d + o, r = s * (j / 60); g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); } }
    else if (k < 0.8) { g.rect(x - s / 2, y - s / 2, s, s); g.rect(x - s / 4, y - s / 4, s / 2, s / 2); } else { for (let j = 0; j < 4; j++) { const b = -1.571 + j * 2.094; g.lineTo(x + Math.cos(b) * s * 0.7, y + Math.sin(b) * s * 0.7); } } g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

// [points in the picture, width, colours, start, how long, depth]
const GOLD = ["#e6b54a", "#b98a3a", "#f3dfa0"], LILAC = ["#b7a8e6", "#d8cff0", "#7b6cc4"], TEAL = ["#6fb3c9", "#a9d3dc", "#3d6fa8"], MIXED = ["#cdbfe8", "#e6c878", "#79b4cc", "#f1e8d2"];
const FLOWS = [
  [[[-2.0, -0.06], [-1.62, 0.22], [-1.2, 0.30], [-0.86, 0.14], [-0.58, 0.02], [-0.42, -0.16], [-0.22, -0.30], [0.02, -0.30], [0.14, -0.22]], 0.11, MIXED, 0, 1.6, -58],
  [[[-1.72, 1.12], [-1.60, 0.72], [-1.42, 0.46], [-1.10, 0.30], [-0.80, 0.20], [-0.66, 0.08]], 0.17, GOLD, 0.15, 1.3, -55],
  [[[-0.88, 1.12], [-1.02, 0.86], [-1.13, 0.60], [-1.10, 0.42], [-0.92, 0.26], [-0.70, 0.12]], 0.07, LILAC, 0.3, 1.2, -60],
  [[[-1.12, 0.40], [-0.98, 0.70], [-0.72, 0.84], [-0.44, 0.88], [-0.23, 0.78], [-0.16, 0.64], [-0.22, 0.56], [-0.32, 0.60], [-0.33, 0.70], [-0.25, 0.73], [-0.21, 0.66]], 0.08, LILAC, 0.7, 1.7, -59],
  [[[-2.0, 0.62], [-1.74, 0.50], [-1.5, 0.40], [-1.24, 0.30]], 0.10, GOLD, 0.4, 0.9, -52],
  [[[1.52, 1.12], [1.72, 0.78], [1.74, 0.46], [1.58, 0.26], [1.44, 0.06], [1.10, -0.08], [0.72, -0.18], [0.42, -0.34], [0.22, -0.60], [0.16, -0.86], [0.22, -1.14]], 0.16, MIXED, 0.2, 1.9, -55],
  [[[2.0, 0.22], [1.74, 0.06], [1.40, -0.04], [1.0, -0.05], [0.66, -0.16], [0.40, -0.24]], 0.09, TEAL, 0.5, 1.2, -58],
  [[[1.86, 1.12], [1.78, 0.70], [1.82, 0.44], [1.66, 0.24], [1.50, 0.10]], 0.15, GOLD, 0.35, 1.2, -50],
  [[[0.40, 1.12], [0.58, 0.88], [0.76, 0.72], [0.87, 0.54], [0.90, 0.40]], 0.08, GOLD, 0.6, 1.0, -60],
  [[[-0.10, -1.14], [0.02, -0.86], [0.24, -0.58], [0.48, -0.36], [0.60, -0.24]], 0.06, TEAL, 0.8, 1.0, -53],
];

export class HorizonMosaic extends HzStage {
  static packs = ["hz_mosaic"]; static tex = []; static paint = true;
  set(S) {
    const R = this.rnd, res = this.res, sky = skyCanvas(); this.junk.push(sky);
    this.hole = makeHole({ sky, paint: true }); S.add(this.hole); const h = this.hole.u; h.uPos.value.copy(HOLE); h.uS.value = 1.5; h.uTurn.value = 0.75; h.uIn.value = 2.75; this.tilt(-0.06, 0.004); this.el.classList.add("hzm");
    S.environment = this.env([["#ffe2a8", 6, [0, 12, 6], 14, 6], ["#8fa2ff", 3, [-12, 3, 3], 6, 12], ["#fff6dd", 5, [9, 5, 9], 5, 8], ["#140a44", 1, [0, -12, 0], 30, 30]]);
    this.key = new THREE.DirectionalLight("#fff0d2", 2.4); this.key.position.set(10, 18, 20); S.add(this.key); this.fill = new THREE.DirectionalLight("#5a6bff", 1.1); this.fill.position.set(-12, 4, 8); S.add(this.fill);
    this.holeL = new THREE.PointLight("#ffe7b0", 0, 120, 0.9); this.holeL.position.copy(HOLE).add(V(0, 0, 8)); S.add(this.holeL);

    // paint by numbers: each copy of a tile brings its own three paints
    const paints = (o = {}) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.8, ...o }); m.onBeforeCompile = (sh) => { sh.uniforms.uN = { value: noiseTex() };
      sh.vertexShader = "attribute vec3 pA, pB, pC; attribute float lit; varying vec3 vA, vB, vC3, vL; varying float vI;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vA = pA; vB = pB; vC3 = pC; vI = lit; vL = position + vec3(instanceMatrix[3].xy * .37, instanceMatrix[3].z);");
      sh.fragmentShader = "varying vec3 vA, vB, vC3, vL; varying float vI; uniform sampler2D uN;\n" + sh.fragmentShader.replace("#include <color_fragment>", `vec3 pt = mix(mix(vA, vB, step(.5, vColor.r)), vC3, step(.5, vColor.g)); vec4 nn = texture2D(uN, vL.xz * .31), n2 = texture2D(uN, vL.zx * vec2(.9, .22));
          diffuseColor.rgb = pt * mix(.35, 1.0, vColor.b) * mix(.62, 1.3, nn.r) * mix(.8, 1.2, n2.g);`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vI;"); }; return m; };
    const inst = (name, n, mat) => { const g = res[name][0].g.clone(); for (const k of ["pA", "pB", "pC"]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("lit", new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; S.add(m); return m; };
    const paint = (m, i, a, b, c, lit) => { const k = new THREE.Color(); [["pA", a], ["pB", b], ["pC", c]].forEach(([n, x]) => k.set(x).toArray(m.geometry.attributes[n].array, i * 3)); m.geometry.attributes.lit.array[i] = lit; };

    // the mosaic: a floor that runs to a wall, the wall stands taller at both sides. cells of 1, 2 or 4 units
    const cells = [], S0 = 2.1, pick = (a) => a[(R() * a.length) | 0];
    const grid = (nx, ny, at) => { const used = new Set(); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { if (used.has(x + "," + y)) continue; let s = 1; const z = R(); for (const q of z < 0.07 ? [3, 2] : z < 0.28 ? [2] : []) { let ok = x + q <= nx && y + q <= ny; for (let j = 0; ok && j < q; j++) for (let i = 0; i < q; i++) if (used.has(x + i + "," + (y + j))) ok = false; if (ok) { s = q; break; } } for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) used.add(x + i + "," + (y + j)); at(x + s / 2 - nx / 2, y + s / 2, s); } };
    const BLUES = ["#1226c8", "#0b1690", "#2a3be0", "#101a6c", "#3550d8", "#1b1f78"], GOLDS = ["#d9a02c", "#f0c552", "#a8741e", "#e8b840", "#c98a22"], SIDE = ["#7a8a3a", "#5b4fa8", "#8a7ac8", "#c7b48a", "#4c7f9a", "#a8552e", "#e8dfc4"];
    const tone = (g) => { const l = () => (R() < g ? pick(GOLDS) : R() < 0.2 ? pick(SIDE) : pick(BLUES)); const a = l(); let b = l(), c = l(); if (b === a) b = pick(GOLDS); if (c === a || c === b) c = pick(SIDE); return [a, b, c]; };
    grid(44, 24, (x, y, s) => cells.push({ p: V(x * S0, -14.5 + R() * 0.25 * s, 3 - y * S0), s: s * S0, wall: false, g: 0.5 }));
    const S1 = 1.45; grid(78, 22, (x, y, s) => { const u = Math.abs(x) / 39, top = 7.2 + 11 * u ** 1.2 + Math.sin(x * 0.6) * 1.1 + Math.sin(x * 1.7) * 1.0 + (R() - 0.5) * 2; if (y > top) return; const fade = y / top; cells.push({ p: V(x * S1, -16 + y * S1, -50 + u * u * 9 - R() * 0.7), s: s * S1, wall: true, g: 0.78 - fade * 0.7, fade }); });
    const byT = Array.from({ length: 16 }, () => []); for (const c of cells) { const i = (R() * 16) | 0; c.r = R(); c.q = (R() * 4) | 0; c.ax = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); c.at = c.wall ? 2.0 + Math.abs(c.p.x) * 0.012 + (c.p.y + 15) * 0.05 + c.r * 0.35 : Math.hypot(c.p.x * 0.8, c.p.z - 1) * 0.052 + c.r * 0.28; byT[i].push(c); }
    const tm = paints(); this.tiles = byT.map((l, i) => { const m = inst("Tile" + i, l.length, tm); l.forEach((c, j) => { const dim = (x) => new THREE.Color(x).lerp(new THREE.Color("#0a1058"), c.wall ? 0.12 + 0.62 * c.fade ** 1.6 : 0.1), [a, b, d] = tone(c.g).map(dim); paint(m, j, a, b, d, c.wall ? 0.10 * (1 - c.fade * 0.7) : 0.05); }); return { m, l }; });

    // moons: a big circle round the hole, cream on the right, grey violet on the left; small ones scattered inside
    const ML = Array.from({ length: 7 }, () => []), CREAM = ["#fff3cf", "#f3dfa6", "#e9c873"], GREY = ["#8d90c8", "#6a6aa8", "#b9bce6"]; const N = 58;
    for (let i = 0; i < N; i++) { const u = i / N, a = Math.PI * 1.62 + u * Math.PI * 2 * 0.955, right = Math.cos(a) * 0.5 + 0.5, s = 0.010 + R() ** 1.6 * 0.022 + (Math.sin(a) < -0.45 && right > 0.6 ? 0.016 : 0); ML[(R() * 7) | 0].push({ p: P(Math.cos(a) * 0.735, -0.02 + Math.sin(a) * 0.735, FAR + 3), s: s * H, d: u * 1.7, c: right, lit: 0.15 + 0.55 * right ** 2, w: R(), ring: true }); }
    for (let i = 0; i < 150; i++) { const a = R() * 6.283, r = 0.17 + R() ** 0.8 * 0.5, right = Math.cos(a) * 0.5 + 0.5; ML[[0, 4, 0, 1, 6, 0, 5][(R() * 7) | 0]].push({ p: P(Math.cos(a) * r, Math.sin(a) * r - 0.06, FAR + 2 + R() * 14), s: (0.0035 + R() * 0.0055) * H, d: 0.3 + R() * 1.8, c: right * (Math.sin(a) < 0 ? 1 : 0.6), lit: 0.15 + 0.6 * right * R(), w: R() }); }
    ML[6].push({ p: P(-0.262, 0.655, FAR + 2), s: 0.042 * H, d: 0.2, c: 0.5, lit: 0.25, w: 0.2 });   // the planet inside the curl
    const mm = paints({ roughness: 0.65, metalness: 0.1 }); this.moons = ML.map((l, i) => { const m = inst("Moon" + i, Math.max(1, l.length), mm); l.forEach((c, j) => { const L = c.c > 0.45 ? CREAM : GREY; paint(m, j, pick(L), R() < 0.15 ? "#c0564a" : pick(GREY), pick(L), c.lit); }); m.count = l.length; return { m, l }; });

    // brush strokes: bundles of bristle strands along the flows
    this.flowM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uN: { value: noiseTex() }, uT: { value: 0 }, uPull: { value: 0 }, uH: { value: HOLE } },
      vertexShader: "attribute vec4 f; attribute vec3 tint; attribute vec2 st; varying vec4 vF; varying vec3 vC; varying vec2 vS; uniform float uPull; uniform vec3 uH; void main(){ vF = f; vC = tint; vS = st; vec3 p = position; float k = clamp(uPull * 1.6 - (1.0 - f.x) * .6, 0.0, 1.0); k = k * k; vec3 d = p - uH; float a = k * 3.0; d.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * d.xy * (1.0 - k); p = uH + d; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }",
      fragmentShader: `varying vec4 vF; varying vec3 vC; varying vec2 vS; uniform sampler2D uN; uniform float uT; void main(){ float t = (uT - vS.x) / vS.y, head = 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 2.0); if (vF.x > head * 1.04) discard;
        vec2 q = vec2(vF.x * 2.4 + vF.w * 7.0 - uT * .035, vF.y * .23 + vF.w * 3.0); float n = texture2D(uN, q).r, m = texture2D(uN, q * vec2(3.0, 2.0) + .3).g; float edge = smoothstep(0.0, .28, vF.y) * smoothstep(1.0, .72, vF.y);
        float a = edge * smoothstep(.36, .60, n * .6 + m * .4 + .10 * vF.z) * smoothstep(0.0, .06, vF.x) * smoothstep(1.0, .86, vF.x) * (.35 + .65 * vF.z); float tip = smoothstep(head - .10, head, vF.x) * (1.0 - smoothstep(.95, 1.1, t)); gl_FragColor = vec4(vC * vC * (.25 + .95 * m) * (1.0 + tip * 4.0), a * .8); }` });
    const pos = [], f = [], tint = [], st = [], idx = [], K = new THREE.Color(), G = 90; this.fleck = [];
    FLOWS.forEach(([pts, w, cols, s, d, z], fi) => { const cv = new THREE.CatmullRomCurve3(pts.map(([x, y]) => P(x, y, z))), C = cv.getSpacedPoints(G), n = Math.round(20 + w * 170);
      for (let i = 0; i < n; i++) { const off = (R() - 0.5) * 2, ww = w * H * (0.025 + R() ** 2.4 * 0.13), ph = R() * 6, fq = 2 + R() * 4, sp = R(), br = R(), u0 = R() * 0.25, u1 = 1 - R() * 0.25; K.set(pick(cols)); const b0 = pos.length / 3;
        for (let j = 0; j <= G; j++) { const u = j / G, c = C[j], t = C[Math.min(G, j + 1)].clone().sub(C[Math.max(0, j - 1)]).normalize(), nx = -t.y, ny = t.x, fan = (0.35 + 0.65 * Math.abs(Math.sin(u * 2.6 + fi)) + 0.5 * (1 - u)) * w * H * 0.62, o = off * fan + Math.sin(u * fq * 3 + ph) * w * H * 0.16, k = ww * Math.sin(Math.PI * Math.min(1, u * 1.05 + 0.02)) ** 0.5;
          for (const e of [0, 1]) { pos.push(c.x + nx * (o + (e - 0.5) * k), c.y + ny * (o + (e - 0.5) * k), z + i * 0.03); f.push(lin(u, u0, u1), e, br, sp); tint.push(K.r, K.g, K.b); st.push(T.rise + 0.35 + s + sp * 0.3, d); } if (j < G) { const q = b0 + j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } }
      for (let i = 0; i < 60; i++) { const u = R(), c = cv.getPoint(u); this.fleck.push({ p: c.add(V((R() - 0.5) * w * H * 1.6, (R() - 0.5) * w * H * 1.6, R() * 2)), t: T.rise + 0.5 + s + u * d, s: (0.0016 + R() ** 3 * 0.005) * H, c: pick(cols), w: R() * 6 }); } });
    const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute("f", new THREE.Float32BufferAttribute(f, 4)); fg.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 3)); fg.setAttribute("st", new THREE.Float32BufferAttribute(st, 2)); fg.setIndex(idx);
    this.flow = new THREE.Mesh(fg, this.flowM); this.flow.frustumCulled = false; this.flow.renderOrder = 5; S.add(this.flow);
    this.flecks = dots(this.fleck.length, (i) => { const q = this.fleck[i]; return [q.p.x, q.p.y, q.p.z, q.s * 3, q.c]; }, 1.2); S.add(this.flecks);

    // the razor line and the fine white rays under the hole
    const flat = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const lg = new THREE.PlaneGeometry(1, 1, 40, 1), lp = lg.attributes.position; for (let i = 0; i < lp.count; i++) lp.setY(i, lp.getY(i) * Math.max(0.02, 1 - Math.abs(lp.getX(i) * 2) ** 1.3)); this.line = new THREE.Mesh(lg, flat("#fff2cc", 2)); this.line.position.copy(HOLE).z += 1; S.add(this.line);
    this.rayM = flat("#f4f1ff", 1.1); this.rays = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.rayM, 64); this.rays.frustumCulled = false; S.add(this.rays);
    this.rayD = Array.from({ length: 64 }, (_, i) => { const low = i < 40, a = low ? Math.PI * (1.04 + 0.92 * (i / 40)) + (R() - 0.5) * 0.04 : Math.PI * (0.05 + 0.9 * R()); return { a, r: low ? 0.115 + R() * 0.02 : 0.2 + R() * 0.02, l: (low ? 0.09 + R() ** 1.5 * 0.24 : 0.03 + R() * 0.06), w: 0.0026 + R() * 0.0026, d: R() * 0.8, k: low ? 1 : 0.35 }; });

    // racket: in front of the finished picture, a halo of tiles round it
    this.hero.position.set(0, 8, -2.6); this.halo = []; for (let i = 0; i < 96; i++) { const ring = i < 40 ? 0 : 1, n = ring ? 56 : 40, k = ring ? i - 40 : i; this.halo.push({ a: (k / n) * 6.283, r: ring ? 3.5 : 2.75, s: ring ? 0.30 : 0.34, w: R(), ax: V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), ring }); }
    const hl = Array.from({ length: 16 }, () => []); this.halo.forEach((c, i) => hl[[0, 1, 2, 6, 9, 12, 14, 3][i % 8]].push(c)); this.haloI = hl.map((l, i) => { if (!l.length) return null; const m = inst("Tile" + i, l.length, tm); l.forEach((c, j) => { const [a, b, d] = tone(c.ring ? 0.35 : 0.8); paint(m, j, a, b, d, 0.1); }); m.visible = false; return { m, l }; }).filter(Boolean);
    this.hKey = new THREE.DirectionalLight("#fff4dd", 0); this.hKey.position.set(3, 13, 8); this.hKey.target = this.hero; S.add(this.hKey);
  }

  frame(t, dt) {
    const h = this.hole.u, hero = t >= T.flash, dark = t >= T.dark && !hero, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), sc = V(), at = V(), stage = !dark;
    const op = seg(t, T.open, T.open + 1.2), pull = hero ? 0 : lin(t, T.lift, T.dark - 0.2);
    h.uMass.value = hero ? 1 : Math.min(1, op * (1 + 0.1 * Math.sin((t - T.open) * 20) * Math.exp(-(t - T.open) * 2.6))); h.uReach.value = hero ? 13 : 3 + 10 * seg(t, T.open + 0.25, T.open + 1.6); h.uDisk.value = hero ? 0.8 : 0.9 * seg(t, T.open + 0.15, T.open + 1.1); h.uIn.value = 2.75; h.uS.value = 1.5; h.uSpin.value = hero ? 6 : pull * 7;
    const day = hero ? 1 : seg(t, T.rise - 0.6, T.rise + 1.6); h.uSkyK.value = 0.9 * day; h.uStars.value = 0.5 * day;

    // ---- tiles: turn over in a wave, later lift off and stream into the hole
    for (const { m, l } of this.tiles) {
      m.visible = stage; if (!stage) continue; if (hero && this.done) continue;
      l.forEach((c, j) => {
        const u = hero ? 1 : lin(t, T.tiles + c.at, T.tiles + c.at + 0.55), e = 1 - (1 - u) ** 3, b = Math.sin(Math.PI * u), far = Math.hypot(c.p.x, c.p.y - HOLE.y, (c.p.z - HOLE.z) * 0.5), k = hero ? 0 : lin(t, T.lift + (c.wall ? far * 0.014 : 0.5 + far * 0.012) + c.r * 0.7, T.lift + (c.wall ? far * 0.014 : 0.5 + far * 0.012) + c.r * 0.7 + 1.7), kk = k * k;
        q.setFromAxisAngle(V(1, 0, 0), c.wall ? Math.PI / 2 : 0).multiply(q2.setFromAxisAngle(V(0, 1, 0), c.q * Math.PI / 2)); q.premultiply(q2.setFromAxisAngle(V(1, 0, 0), (1 - e) * -Math.PI * 0.95)); if (k > 0) q.premultiply(q2.setFromAxisAngle(c.ax, kk * 11));
        at.copy(c.p); if (!c.wall) at.y += b * 0.18 * c.s; else at.z += b * 1.5;
        if (k > 0) { const dx = at.x - HOLE.x, dy = at.y - HOLE.y, a = Math.atan2(dy, dx) + kk * 4.2, r = Math.hypot(dx, dy) * (1 - k ** 1.6) + Math.sin(k * 3.14) * 3; at.set(HOLE.x + Math.cos(a) * r, HOLE.y + Math.sin(a) * r, mix(at.z, HOLE.z, ease(k)) + Math.sin(k * 3.14) * 9); }
        m4.compose(at, q, sc.setScalar(u <= 0 || k >= 1 ? 0 : c.s * (1 - 0.8 * ease(lin(k, 0.45, 1))))); m.setMatrixAt(j, m4);
      }); m.instanceMatrix.needsUpdate = true;
    }
    if (hero) this.done = true;
    // ---- moons
    for (const { m, l } of this.moons) {
      m.visible = stage; if (!stage) continue;
      l.forEach((c, j) => { const u = hero ? 1 : lin(t, T.moons + c.d, T.moons + c.d + 0.5), e = u <= 0 ? 0 : 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2, dx = c.p.x - HOLE.x, dy = c.p.y - HOLE.y, k = hero ? 0 : lin(t, T.lift + 0.4 + c.w * 1.0, T.lift + 2.0 + c.w * 1.0) ** 2, a = Math.atan2(dy, dx) + (c.ring ? (t - T.moons) * 0.02 : Math.sin(t * 0.4 + c.w * 9) * 0.02) + k * 5, r = Math.hypot(dx, dy) * (1 - k);
        q.setFromAxisAngle(V(1, 0, 0), Math.PI / 2); q.premultiply(q2.setFromAxisAngle(V(0, 0, 1), c.w * 6 + t * 0.1)); q.premultiply(q2.setFromAxisAngle(V(0, 1, 0), (1 - u) * 3)); m4.compose(at.set(HOLE.x + Math.cos(a) * r, HOLE.y + Math.sin(a) * r, c.p.z), q, sc.setScalar(c.s * Math.max(0, e) * (1 - k))); m.setMatrixAt(j, m4); }); m.instanceMatrix.needsUpdate = true;
    }
    // ---- strokes, flecks, line, rays
    this.flow.visible = this.flecks.visible = this.rays.visible = stage && t > T.rise; this.flowM.uniforms.uT.value = t; this.flowM.uniforms.uPull.value = pull;
    if (this.flecks.visible) { const a = this.flecks.geometry.attributes; this.fleck.forEach((f, i) => { const k = lin(pull, 0.1 + (i % 7) * 0.05, 0.7) ** 2; a.size.array[i] = f.s * 3 * seg(t, f.t, f.t + 0.3) * (0.7 + 0.3 * Math.sin(t * 2 + f.w)) * (1 - k); at.copy(f.p).lerp(HOLE, k); a.position.setXYZ(i, at.x, at.y, at.z); }); a.size.needsUpdate = a.position.needsUpdate = true; }
    const ln = hero ? 1 : seg(t, T.line, T.line + 0.8), gone = 1 - seg(pull, 0.3, 0.9); this.line.visible = stage && ln > 0; this.line.scale.set(H * 2.9 * ln, H * (0.007 + 0.03 * Math.exp(-Math.abs(t - T.open) * 7)), 1); this.line.material.opacity = (hero ? 0.7 : 0.75 + 0.25 * (1 - op)) * gone;
    this.rayD.forEach((r, i) => { const k = (hero ? 1 : seg(t, T.moons - 0.4 + r.d, T.moons + 0.3 + r.d)) * gone, len = r.l * H * k * (1 + 0.08 * Math.sin(t * 1.7 + i)), c = r.r * H + len / 2; q.setFromAxisAngle(V(0, 0, 1), r.a); m4.compose(at.set(HOLE.x + Math.cos(r.a) * c, HOLE.y + Math.sin(r.a) * c, HOLE.z + 2), q, sc.set(Math.max(1e-4, len), r.w * H * (0.6 + 0.4 * r.k), 1)); this.rays.setMatrixAt(i, m4); }); this.rays.instanceMatrix.needsUpdate = true; this.rayM.opacity = 0.75;

    // ---- light: gold light runs along the tiles with the wave
    const dawn = seg(t, T.tiles, T.tiles + 1.2); this.key.intensity = (hero ? 1.5 : 1.9 * dawn) * (1 - 0.35 * op); this.fill.intensity = 1.0 * dawn; this.scene.environmentIntensity = hero ? 0.9 : 0.15 + 0.75 * dawn; this.holeL.intensity = 42 * h.uDisk.value; this.hKey.intensity = hero ? 2.6 : 0;

    // ---- camera
    let blur = 0, paint = 1; this.kick = Math.max(this.kick, t > T.lift + 0.4 && t < T.dark ? 0.04 : 0);
    if (t < T.dark) {
      const r = track([[0, [-1.6, -9.4, 5.6, -0.6, -14.6, -0.4, 36, 0.12]], [T.tiles + 0.6, [-1.0, -9.8, 4.4, -0.2, -14.4, -2.4, 40, 0.10]], [T.tiles + 1.7, [1.2, -11.4, -5, 0.6, -13.4, -20, 48, 0.02]], [T.rise, [2.6, -9.6, -13, 0.6, -8, -42, 54, -0.05]], [T.rise + 1.3, [3.4, -3, -13, -1.5, 6, -60, 56, -0.08]], [T.line, [1.2, 5.6, -10, 0, 7.4, -60, 50, -0.03]], [T.open + 0.3, [0, 7.4, -14, 0, 7.4, -60, 42, 0]], [T.moons + 0.4, [0, 7.8, -6, 0, 7.8, -60, 42, 0]],
        [T.moons + 1.9, [CAM[0], CAM[1], CAM[2] + 0.5, 0, 8, -60, 40, 0]], [T.lift + 0.3, [0, 8, 1.5, 0, 8, -60, 40, 0.0]], [T.dive, [-5, 9.5, -6, 0, 7.6, -60, 46, 0.14]], [T.dive + 1.0, [5.5, 9.4, -30, 0, HOLE.y, -60, 58, -0.22]], [T.dark, [0, HOLE.y + 0.25, -57.6, 0, HOLE.y, -60, 86, 0.1]]], t);
      this.shoot(r.slice(0, 3), r.slice(3, 6), r[6], r[7], t > T.moons + 1 && t < T.lift ? 0.05 : 0.03); blur = 0.10 * seg(t, T.dive, T.dark - 0.3);
    } else if (dark) {
      let b = 0; for (const d of [0.35, 0.95, 1.5]) if (t > T.dark + d) b = Math.max(b, Math.exp(-(t - T.dark - d) * 6)); const c = seg(t, T.flash - 0.28, T.flash - 0.02);
      h.uS.value = 1; h.uSkyK.value = h.uStars.value = 0; h.uIn.value = 2.62; h.uReach.value = 3.35 + b * 0.7; h.uDisk.value = (0.2 + b * 0.7) * seg(t, T.dark + 0.1, T.dark + 0.5); this.shoot([0, HOLE.y + 9.5 + c * 26, HOLE.z + 0.02], [0, HOLE.y, HOLE.z], 40 - b * 2.2, t * 0.2, 0);
    } else {
      const k = seg(t, T.hero, T.card), yaw = this.narrow ? 0 : seg(t, T.card - 0.3, T.card + 0.8) * 0.185, p = [mix(-2.6, 0, k), mix(6.4, 8.0, k), mix(0.6, 4.2, k)], look = V(0, mix(8.1, 7.95, k), -2.6).sub(V(...p)).applyAxisAngle(V(0, 1, 0), -yaw);
      this.shoot(p, [p[0] + look.x, p[1] + look.y, p[2] + look.z], 46, 0.16 * (1 - k), 0.015); paint = 0.55;
    }
    this.grade.uniforms.uBlur.value = blur; this.grade.uniforms.uPaint.value = paint;

    // ---- racket + halo of tiles
    this.hero.visible = hero; for (const x of this.haloI) x.m.visible = hero;
    if (hero) {
      const ht = t - T.hero, ct = Math.max(0, t - T.card), inn = 1 - Math.exp(-Math.max(0, ht) * 4.5); this.heroTurn.rotation.y = (1 - inn) * 9 - 0.45 * (1 - seg(t, T.hero + 0.5, T.card)) + ct * (Math.PI * 2 / 8) * seg(ct, 0, 1.4); this.hero.position.set(0, 8 + Math.sin(ht * 1.2) * 0.05 + (this.narrow ? 0.9 : 0), mix(-40, -2.6, inn)); this.heroTurn.scale.setScalar(0.05 + 0.95 * inn);
      for (const { m, l } of this.haloI) { l.forEach((c, j) => { const e = 1 - (1 - lin(ht, 0.25 + c.w * 0.5, 1.25 + c.w * 0.5)) ** 3, a = c.a + (c.ring ? -1 : 1) * t * 0.05 + (1 - e) * 2.5, r = c.r * (1 + (1 - e) * 2.2); q.setFromAxisAngle(V(1, 0, 0), Math.PI / 2); q.premultiply(q2.setFromAxisAngle(V(0, 0, 1), a)); q.premultiply(q2.setFromAxisAngle(c.ax, (1 - e) * 6)); m4.compose(at.set(Math.cos(a) * r, 8 + 0.05 + Math.sin(a) * r, -5.4 + (1 - e) * 5 * (c.w - 0.3)), q, sc.setScalar(c.s * Math.min(1, e * 3))); m.setMatrixAt(j, m4); }); m.instanceMatrix.needsUpdate = true; }
    }
    const fl = t < T.flash ? 0 : t < T.flash + 0.1 ? (t - T.flash) / 0.1 : Math.exp(-(t - T.flash - 0.1) * 3.4); this.flash.style.opacity = fl.toFixed(3); this.flash.style.background = "#fff3d0";
    this.blackout.style.opacity = String(Math.max(1 - seg(t, T.tiles - 0.4, T.tiles + 0.3), seg(t, T.dark - 0.16, T.dark) * (1 - seg(t, T.dark + 0.06, T.dark + 0.12)))); this.bloom.strength = 0.18 + fl * 0.5;
  }

  sounds() {
    const s = sfx, at = (id, when, fn) => this.once(id, when, fn);
    for (let i = 0; i < 22; i++) at("tile" + i, T.tiles + 0.05 + (i < 5 ? i * 0.26 : 1.3 + (i - 5) * 0.085), () => s.hzTile(i < 8 ? i : (i * 3) % 8));
    at("wind", T.tiles + 0.6, () => s.hzWind(3.2)); [0.4, 0.8, 1.25, 1.75].forEach((d, i) => at("brush" + i, T.rise + d, () => s.hzBrush(i)));
    at("line", T.line, () => s.hzLine()); at("open", T.open, () => { s.hzOpen(); this.kick = 0.1; }); for (let i = 0; i < 12; i++) at("moon" + i, T.moons + 0.1 + i * 0.145, () => s.hzMoon(i));
    at("lift", T.lift, () => { s.hzCrack(0.45); this.kick = 0.1; }); at("roar", T.lift + 0.2, () => s.hzRoar(3.4)); for (let i = 0; i < 14; i++) at("up" + i, T.lift + 0.3 + i * 0.11, () => s.hzTile((i * 5) % 8)); at("suck", T.dark - 0.75, () => s.hzSuck());
    [0.35, 0.95, 1.5].forEach((d, i) => at("beat" + i, T.dark + d, () => { s.hzBeat(i); this.kick = 0.03; })); at("flash", T.flash, () => { s.hzFlash(); this.kick = 0.16; }); for (let i = 0; i < 8; i++) at("halo" + i, T.hero + 0.5 + i * 0.09, () => s.hzTile(i));
    at("hero", T.hero + 0.3, () => s.summon?.(7)); at("snap", T.snap, () => { s.hzThump(); this.kick = 0.1; });
  }
}
HorizonMosaic.prototype.T = T;
