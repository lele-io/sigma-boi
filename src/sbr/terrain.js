// SBR: one stage's world. A seeded heightmap with a winding dirt trail (the Steel Ball Run route), checkpoints along it and
// a goal; you may leave the trail anywhere (free route, like the race in the manga) but rough ground, hills, water and obstacles
// cost speed. Stages: 0 San Diego Beach (sand + ocean), 1 Arizona Desert (red sand, mesas, cacti), 2 Rocky Mountains (pines, snow).
import * as THREE from "three";

export const STAGES = [
  { id: "beach", name: "1st Stage · San Diego Beach", amp: 9, sky: ["#8fd3ff", "#ffe6c2"], fog: "#f6e2c4",
    ground: ["#e9cf98", "#d9b97a"], trail: "#b98d58", high: "#c9a56a", water: true },
  { id: "desert", name: "2nd Stage · Arizona Desert", amp: 13, sky: ["#6fb6ff", "#ffd2a0"], fog: "#f1c79a",
    ground: ["#d98a52", "#c06a3c"], trail: "#9c5a33", high: "#b9623a", mesas: 9 },
  { id: "rockies", name: "3rd Stage · Rocky Mountains", amp: 55, sky: ["#5aa8ff", "#e6f2ff"], fog: "#dfe9f2",
    ground: ["#6fa35a", "#4f8044"], trail: "#8a6a48", high: "#8a8f96", snow: 40 },
];
export const SIZE = 1400, GRID = 320, CELL = SIZE / GRID, TRAIL_W = 7;

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise2(seed) {
  const h = (x, z) => { let n = (x * 374761393 + z * 668265263 + seed * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const s = (t) => t * t * (3 - 2 * t);
  const v = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = s(x - xi), fz = s(z - zi);
    const a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), d = h(xi + 1, zi + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; };
  return (x, z, oct = 4) => { let f = 0, amp = 0.5, fr = 1; for (let i = 0; i < oct; i++) { f += amp * v(x * fr, z * fr); amp *= 0.5; fr *= 2.03; } return f; };
}

export class Terrain {
  constructor(stageIdx, seed) {
    const S = this.S = STAGES[stageIdx], R = rng(seed + stageIdx * 101), N = noise2(seed + stageIdx * 7);
    this.stageIdx = stageIdx; this.N = N; this.R2 = rng(seed * 3 + 17);
    // the route: start at the south edge, goal at the north, wandering sideways
    const pts = [];
    let x = (R() - 0.5) * 200;
    for (let i = 0; i <= 8; i++) { const z = -560 + i * 140; pts.push(new THREE.Vector3(x, 0, z)); x = THREE.MathUtils.clamp(x + (R() - 0.5) * 360, -420, 420); }
    if (S.water) for (const p of pts) p.x = Math.max(p.x, -150);   // keep the beach route off the sea
    this.curve = new THREE.CatmullRomCurve3(pts);
    this.route = this.curve.getSpacedPoints(600).map((p) => [p.x, p.z]);
    this.len = this.curve.getLength();
    // mesas (desert): steep flat-topped rocks off the route
    this.mesas = [];
    for (let i = 0; i < (S.mesas || 0); i++) {
      for (let tries = 0; tries < 30; tries++) {
        const m = { x: (R() - 0.5) * 1200, z: (R() - 0.5) * 1200, r: 40 + R() * 55 };
        if (this.routeDist(m.x, m.z).d > m.r + 45) { this.mesas.push(m); break; }
      }
    }
    // heights + trail mask on a grid; everything at runtime samples this (bilinear)
    const G = GRID + 1;
    this.h = new Float32Array(G * G); this.trail = new Uint8Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const wx = -SIZE / 2 + i * CELL, wz = -SIZE / 2 + j * CELL;
      let hgt = N(wx / 260, wz / 260) * S.amp * 2 - S.amp;
      if (S.id === "rockies") hgt = Math.pow(N(wx / 330, wz / 330, 5), 1.6) * S.amp * 2.2 - 10;
      if (S.id === "beach") hgt = hgt * 0.6 + THREE.MathUtils.smoothstep(wx, -420, -180) * 6 - 4;   // the shore falls into the sea to the west
      // owner: "the course is really flat": rolling hills + dunes / ridges + small bumps everywhere (the trail is carved through them below)
      const inland = S.id === "beach" ? THREE.MathUtils.smoothstep(wx, -200, 0) : 1;
      hgt += (N(wx / 110 + 40, wz / 110, 3) - 0.5) * (S.id === "rockies" ? 26 : S.id === "desert" ? 22 : 14) * inland;
      if (S.id === "beach") hgt += Math.pow(Math.abs(Math.sin(wx / 23 + N(wx / 80, wz / 80) * 6)), 3) * 2.2 * inland;   // dune ridges
      if (S.id === "desert") hgt += Math.max(0, N(wx / 70 + 9, wz / 70, 3) - 0.62) * 60;                                // rocky buttes
      hgt += (N(wx / 14, wz / 14, 2) - 0.5) * 1.6;                                                                      // bumps
      for (const m of this.mesas) { const d = Math.hypot(wx - m.x, wz - m.z), top = 1 - THREE.MathUtils.smoothstep(d, m.r - 6, m.r + 4); hgt += 46 * top + (top > 0.98 ? 3 * Math.round(N(wx / 30, wz / 30) * 2) : 0); }
      const rd = this.routeDist(wx, wz);
      // the trail is carved: flattened toward its own smooth height, a gentle valley on either side
      const k = 1 - THREE.MathUtils.smoothstep(rd.d, TRAIL_W, TRAIL_W + 40);
      const trailH = S.id === "rockies" ? Math.min(hgt, 8 + rd.t * 18) : (S.id === "beach" ? 1.2 : hgt * 0.4);
      hgt = THREE.MathUtils.lerp(hgt, trailH, k * (S.id === "rockies" ? 1 : 0.85));
      this.h[j * G + i] = hgt; this.trail[j * G + i] = rd.d < TRAIL_W ? 1 : 0;
    }
    // checkpoints along the route (the manga's stage relay points), then the goal
    this.cps = [0.25, 0.5, 0.75, 1].map((t) => { const p = this.curve.getPointAt(t); return { x: p.x, z: p.z, t, r: t === 1 ? 26 : 24 }; });
    this.start = this.curve.getPointAt(0); this.startDir = this.curve.getTangentAt(0.002).setY(0).normalize();
    // obstacles: tall (cactus / pine / boulder, never jumpable) off the trail; logs across the trail (jump them)
    this.obs = []; this.grid = new Map();
    const tall = S.id === "desert" ? "cactus" : S.id === "rockies" ? "pine" : "palm";
    for (let n = 0; n < 900; n++) {
      const ox = (R() - 0.5) * (SIZE - 60), oz = (R() - 0.5) * (SIZE - 60), rd = this.routeDist(ox, oz);
      if (rd.d < TRAIL_W + 3 || (S.water && this.height(ox, oz) < 0.4)) continue;
      const kind = R() < 0.36 ? "rock" : tall, r = kind === "rock" ? 1.2 + R() * 1.8 : kind === "pine" ? 1.3 : 0.7;
      this.addObs({ x: ox, z: oz, r, kind, hgt: kind === "rock" ? r * 1.2 : 9, s: 0.8 + R() * 0.6, rot: R() * 6.3 });
    }
    // frontier settlements beside the trail (relay posts, a town at each checkpoint): solid, you ride around them
    this.houses = [];
    const nh = S.id === "beach" ? 3 : 5;
    for (const [ci, cp] of this.cps.entries()) for (let k = 0; k < nh + (ci === 3 ? 3 : 0); k++) {
      const tg = this.curve.getTangentAt(Math.min(0.999, cp.t)), side = k % 2 ? 1 : -1, along = (Math.floor(k / 2) - 1) * 16 + (R() - 0.5) * 4;
      const x = cp.x + tg.x * along + tg.z * side * (TRAIL_W + 16 + R() * 10), z = cp.z + tg.z * along - tg.x * side * (TRAIL_W + 16 + R() * 10);
      const w = 7 + R() * 5, d = 6 + R() * 4, hh = 4 + R() * 3;
      const o = { x, z, r: Math.max(w, d) * 0.55, kind: "house", hgt: hh, w, d, hh, rot: Math.atan2(tg.x, tg.z) + (R() < 0.5 ? 0 : Math.PI / 2), col: R(), s: 1 };
      if (this.routeDist(x, z).d > TRAIL_W + 8) { this.addObs(o); this.houses.push(o); }
    }
    for (let t = 0.06; t < 0.97; t += 0.075 + R() * 0.05) {
      const p = this.curve.getPointAt(t), tg = this.curve.getTangentAt(t);
      this.addObs({ x: p.x, z: p.z, r: 0, kind: "log", hgt: 0.9, len: TRAIL_W * 2.2, ang: Math.atan2(tg.x, tg.z), s: 1 });
    }
  }
  addObs(o) { this.obs.push(o); const k = this.cell(o.x, o.z); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(o); }
  cell(x, z) { return Math.floor(x / 20) + ":" + Math.floor(z / 20); }
  near(x, z) { const out = [], cx = Math.floor(x / 20), cz = Math.floor(z / 20); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = this.grid.get(cx + a + ":" + (cz + b)); if (L) out.push(...L); } return out; }
  // distance to the route polyline + how far along it the closest point is (0..1)
  routeDist(x, z) {
    let best = 1e9, bt = 0; const R = this.route, n = R.length - 1;
    for (let i = 0; i < n; i++) {
      const [ax, az] = R[i], [bx, bz] = R[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      let u = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const px = ax + dx * u - x, pz = az + dz * u - z, d = px * px + pz * pz;
      if (d < best) { best = d; bt = (i + u) / n; }
    }
    return { d: Math.sqrt(best), t: bt };
  }
  sample(arr, x, z) {
    const G = GRID + 1, fx = THREE.MathUtils.clamp((x + SIZE / 2) / CELL, 0, GRID - 0.001), fz = THREE.MathUtils.clamp((z + SIZE / 2) / CELL, 0, GRID - 0.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = arr[j * G + i], b = arr[j * G + i + 1], c = arr[(j + 1) * G + i], d = arr[(j + 1) * G + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  height(x, z) { return this.sample(this.h, x, z); }
  onTrail(x, z) { return this.sample(this.trail, x, z) > 0.5; }
  wet(x, z) { return !!this.S.water && this.height(x, z) < 0.3; }
  // ground speed factor: trail 1, open ground by stage, water 0.55
  groundK(x, z) { if (this.wet(x, z)) return 0.55; if (this.onTrail(x, z)) return 1; return this.S.id === "rockies" ? (this.height(x, z) > (this.S.snow || 1e9) ? 0.72 : 0.86) : this.S.id === "beach" ? 0.84 : 0.88; }

  // non-solid scenery: sky dome, distant ranges, grass / shrubs / pebbles, fences along the trail, houses, mesa stripes, surf
  buildScenery(scene) {
    const S = this.S, R = this.R2, id = S.id, D = new THREE.Object3D();
    const inst = (geo, mat, list, place) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((o, i) => { place(D, o, i); D.updateMatrix(); m.setMatrixAt(i, D.matrix); if (o.c) m.setColorAt(i, o.c); }); m.castShadow = !!mat.userData.shadow; scene.add(m); return m; };
    // sky: gradient dome
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(S.sky[0]) }, hor: { value: new THREE.Color(S.sky[1]) } },
      vertexShader: "varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: "uniform vec3 top, hor; varying vec3 vp; void main(){ float k = smoothstep(-0.05, 0.45, vp.y); gl_FragColor = vec4(mix(hor, top, k), 1.); }" }));
    sky.renderOrder = -10; scene.add(sky); this.sky = sky;
    // distant ranges on the horizon (outside the course, never reachable): three rings, fading into the haze
    const fogC = new THREE.Color(S.fog);
    for (const [ring, rad, hmul, tint] of [[0, 1150, 1, 0.55], [1, 980, 0.7, 0.35], [2, 860, 0.45, 0.2]]) {
      const base = new THREE.Color(id === "rockies" ? "#5b6b7a" : id === "desert" ? "#a4573a" : "#7d8f6a").lerp(fogC, tint), list = [];
      const n = 70 - ring * 10;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R() * 0.05; if (S.water && Math.cos(a) < -0.3) continue;
        list.push({ a, r: rad + (R() - 0.5) * 80, h: (id === "rockies" ? 260 : id === "desert" ? 110 : 90) * hmul * (0.5 + R()), w: 120 + R() * 140, c: base.clone().offsetHSL(0, 0, (R() - 0.5) * 0.06) }); }
      const geo = id === "desert" ? new THREE.CylinderGeometry(0.75, 1, 1, 7).translate(0, 0.5, 0) : new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0);
      inst(geo, new THREE.MeshBasicMaterial({ fog: false }), list, (d, o) => { d.position.set(Math.cos(o.a) * o.r, -8, Math.sin(o.a) * o.r); d.scale.set(o.w, o.h, o.w * 0.8); d.rotation.set(0, o.a * 3, 0); });
      if (id === "rockies" && ring === 0) inst(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color("#f4f7fb").lerp(fogC, 0.3), fog: false }), list,
        (d, o) => { d.position.set(Math.cos(o.a) * o.r, -8 + o.h * 0.62, Math.sin(o.a) * o.r); d.scale.set(o.w * 0.39, o.h * 0.39, o.w * 0.31); d.rotation.set(0, o.a * 3, 0); });
    }
    // clouds
    const cloudM = new THREE.SpriteMaterial({ map: cloudTex(), transparent: true, depthWrite: false, fog: false, opacity: 0.9 });
    for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(cloudM); const a = R() * 6.3, r = 300 + R() * 800; s.position.set(Math.cos(a) * r, 160 + R() * 140, Math.sin(a) * r); s.scale.set(160 + R() * 160, 50 + R() * 40, 1); scene.add(s); }
    // ground cover: lots of small non-solid things so the ground never reads as an empty plane
    const cover = { beach: [["#9aa75a", "grass"], ["#c9b48a", "shell"]], desert: [["#8f8a4a", "shrub"], ["#9b5a35", "pebble"], ["#d9cdb0", "bone"]], rockies: [["#5e8f45", "grass"], ["#7f8a5a", "shrub"], ["#8b8478", "pebble"], ["#e8d54a", "flower"]] }[id];
    const geos = { grass: new THREE.ConeGeometry(0.35, 1.1, 4).translate(0, 0.5, 0), shrub: new THREE.IcosahedronGeometry(0.8, 0).scale(1, 0.7, 1), pebble: new THREE.DodecahedronGeometry(0.35, 0),
      shell: new THREE.SphereGeometry(0.25, 5, 3).scale(1, 0.4, 1), bone: new THREE.CylinderGeometry(0.08, 0.08, 1.2, 5).rotateZ(Math.PI / 2), flower: new THREE.IcosahedronGeometry(0.22, 0).translate(0, 0.35, 0) };
    for (const [col, kind] of cover) {
      const list = [], n = kind === "bone" ? 250 : kind === "flower" ? 2500 : 6000, base = new THREE.Color(col);
      for (let i = 0; i < n * 3 && list.length < n; i++) {
        const x = (R() - 0.5) * (SIZE - 20), z = (R() - 0.5) * (SIZE - 20);
        if (this.onTrail(x, z) || this.wet(x, z) || (S.snow && this.height(x, z) > S.snow)) continue;
        if (kind === "grass" || kind === "flower") { if (this.N(x / 40, z / 40) < 0.45) continue; }
        list.push({ x, z, s: 0.6 + R() * 1.1, r: R() * 6.3, c: base.clone().offsetHSL((R() - 0.5) * 0.04, 0, (R() - 0.5) * 0.12) });
      }
      const m = new THREE.MeshLambertMaterial({ color: "#fff" });
      inst(geos[kind], m, list, (d, o) => { d.position.set(o.x, this.height(o.x, o.z), o.z); d.scale.setScalar(o.s); d.rotation.set(0, o.r, 0); });
    }
    // tufts on the trail edges
    const edge = [];
    for (let i = 0; i < this.route.length; i += 1) for (const sd of [-1, 1]) {
      const [x0, z0] = this.route[i], [x1, z1] = this.route[Math.min(this.route.length - 1, i + 1)], l = Math.hypot(x1 - x0, z1 - z0) || 1;
      const x = x0 - (z1 - z0) / l * sd * (TRAIL_W + 0.6 + R() * 2), z = z0 + (x1 - x0) / l * sd * (TRAIL_W + 0.6 + R() * 2);
      if (!this.wet(x, z)) edge.push({ x, z, s: 0.5 + R() * 0.8, r: R() * 6 });
    }
    inst(new THREE.DodecahedronGeometry(0.5, 0).scale(1.4, 0.5, 1), new THREE.MeshLambertMaterial({ color: id === "rockies" ? "#7a7064" : id === "desert" ? "#8a4f30" : "#b59a68" }), edge,
      (d, o) => { d.position.set(o.x, this.height(o.x, o.z) + 0.1, o.z); d.scale.setScalar(o.s); d.rotation.set(0, o.r, 0); });
    // split-rail fences along stretches of the trail
    const posts = [], rails = [];
    for (let s = 0; s < 14; s++) {
      const t0 = 0.03 + R() * 0.92, sd = R() < 0.5 ? -1 : 1;
      for (let k = 0; k < 14; k++) {
        const t = t0 + k * 0.0022; if (t > 0.995) break;
        const p = this.curve.getPointAt(t), tg = this.curve.getTangentAt(t), off = TRAIL_W + 2.2;
        const x = p.x + tg.z * sd * off, z = p.z - tg.x * sd * off, y = this.height(x, z);
        posts.push({ x, z, y }); if (k) { const q = posts[posts.length - 2]; rails.push({ a: q, b: { x, z, y } }); }
      }
    }
    const wood = new THREE.MeshLambertMaterial({ color: "#6e4b2e" }); wood.userData.shadow = true;
    inst(new THREE.BoxGeometry(0.22, 1.5, 0.22).translate(0, 0.75, 0), wood, posts, (d, o) => { d.position.set(o.x, o.y, o.z); d.scale.setScalar(1); d.rotation.set(0, 0, 0); });
    for (const hgt of [0.6, 1.2]) inst(new THREE.BoxGeometry(1, 0.12, 0.1), wood, rails, (d, o) => {
      const dx = o.b.x - o.a.x, dz = o.b.z - o.a.z, l = Math.hypot(dx, dz);
      d.position.set((o.a.x + o.b.x) / 2, (o.a.y + o.b.y) / 2 + hgt, (o.a.z + o.b.z) / 2); d.scale.set(l, 1, 1); d.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(o.b.y - o.a.y, l)); });
    // houses (solid obstacles registered in the constructor): walls, pitched roof, porch posts, door, a flag on the town at the goal
    const wallC = id === "desert" ? ["#c98a5a", "#b8734a", "#d9a06a"] : id === "rockies" ? ["#b0835a", "#c49a6a", "#9a7048"] : ["#f1e6cf", "#e2d2b0", "#c9e0e6"];
    const hs = this.houses.map((o) => ({ ...o, c: new THREE.Color(wallC[Math.floor(o.col * 3)]) }));
    const wallM = new THREE.MeshLambertMaterial({ color: "#fff" }); wallM.userData.shadow = true;
    inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), wallM, hs, (d, o) => { d.position.set(o.x, this.height(o.x, o.z) - 0.5, o.z); d.scale.set(o.w, o.hh + 0.5, o.d); d.rotation.set(0, o.rot, 0); });
    const roofM = new THREE.MeshLambertMaterial({ color: id === "desert" ? "#7a4a2a" : id === "rockies" ? "#6a4a3a" : "#b5543a" }); roofM.userData.shadow = true;
    const roofG = new THREE.CylinderGeometry(0.5, 0.5, 1, 3).rotateZ(Math.PI / 2).scale(1, 0.5, 1).translate(0, 0.25, 0);
    inst(roofG, roofM, hs, (d, o) => { d.position.set(o.x, this.height(o.x, o.z) + o.hh, o.z); d.scale.set(o.w * 1.08, o.d * 0.9, o.d * 1.2); d.rotation.set(0, o.rot, 0); });
    inst(new THREE.BoxGeometry(1.4, 2.2, 0.1).translate(0, 1.1, 0), new THREE.MeshLambertMaterial({ color: "#3a2818" }), hs, (d, o) => {
      const fx = Math.sin(o.rot), fz = Math.cos(o.rot); d.position.set(o.x + fx * (o.d / 2 + 0.05), this.height(o.x, o.z), o.z + fz * (o.d / 2 + 0.05)); d.scale.setScalar(1); d.rotation.set(0, o.rot, 0); });
    // desert: banded mesa cliffs (rings of darker rock up the walls)
    if (this.mesas.length) {
      const bands = [];
      for (const m of this.mesas) for (let k = 0; k < 4; k++) bands.push({ m, k, c: new THREE.Color(k % 2 ? "#8a3f24" : "#c77a48") });
      inst(new THREE.CylinderGeometry(1, 1.06, 1, 28, 1, true), new THREE.MeshLambertMaterial({ color: "#fff", side: THREE.DoubleSide }), bands, (d, o) => {
        const y = this.height(o.m.x + o.m.r + 12, o.m.z); d.position.set(o.m.x, y + 6 + o.k * 9, o.m.z); d.scale.set(o.m.r - 3.5 - o.k * 0.9, 4, o.m.r - 3.5 - o.k * 0.9); d.rotation.set(0, 0, 0); });
    }
    // beach: surf line + a pier and a few boats on the water
    if (S.water) {
      const foam = [];
      for (let z = -SIZE / 2; z < SIZE / 2; z += 6) { let x = -SIZE / 2; while (x < SIZE / 2 && this.height(x, z) < 0.05) x += 3; if (x < SIZE / 2 - 10) foam.push({ x: x - 2, z }); }
      inst(new THREE.PlaneGeometry(7, 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }), foam,
        (d, o) => { d.position.set(o.x, 0.09, o.z); d.scale.setScalar(1); d.rotation.set(0, 0, 0); });
      const boats = []; for (let i = 0; i < 8; i++) boats.push({ x: -SIZE / 2 - 60 - R() * 300, z: (R() - 0.5) * SIZE, r: R() * 6 });
      inst(new THREE.BoxGeometry(10, 2.4, 3.4).translate(0, 0.6, 0), new THREE.MeshLambertMaterial({ color: "#8a5a3a" }), boats, (d, o) => { d.position.set(o.x, 0, o.z); d.scale.setScalar(1); d.rotation.set(0, o.r, 0); });
      inst(new THREE.PlaneGeometry(6, 9).translate(0, 6.5, 0), new THREE.MeshLambertMaterial({ color: "#fff7e8", side: THREE.DoubleSide }), boats, (d, o) => { d.position.set(o.x, 0, o.z); d.scale.setScalar(1); d.rotation.set(0, o.r + 1.57, 0); });
    }
  }

  build(scene) {
    const S = this.S, G = GRID + 1;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, GRID, GRID); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    const g0 = new THREE.Color(S.ground[0]), g1 = new THREE.Color(S.ground[1]), tr = new THREE.Color(S.trail), hi = new THREE.Color(S.high), snow = new THREE.Color("#f4f7fb"), c = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), z = pos.getZ(k), i = Math.round((x + SIZE / 2) / CELL), j = Math.round((z + SIZE / 2) / CELL), y = this.h[j * G + i];
      pos.setY(k, y);
      c.copy(g0).lerp(g1, THREE.MathUtils.clamp((Math.sin(x * 0.05) * Math.cos(z * 0.043) + 1) * 0.35 + (this.N(x / 18, z / 18, 3) - 0.5) * 1.1 + 0.15, 0, 1));
      // slopes show bare rock / darker earth
      const sl = Math.hypot(this.height(x + 2, z) - this.height(x - 2, z), this.height(x, z + 2) - this.height(x, z - 2)) / 4;
      c.lerp(hi, THREE.MathUtils.smoothstep(sl, 0.35, 0.9) * 0.8);
      if (S.id === "desert" || S.id === "rockies") c.lerp(hi, THREE.MathUtils.smoothstep(y, S.amp * 0.4, S.amp * 1.4));
      if (S.snow && y > S.snow) c.lerp(snow, THREE.MathUtils.smoothstep(y, S.snow, S.snow + 12));
      if (S.water && y < 0.6) c.set("#f2dfb0");
      if (this.trail[j * G + i]) c.lerp(tr, 0.85);
      col.set([c.r, c.g, c.b], k * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const det = detailTex(S.id); det.repeat.set(SIZE / 9, SIZE / 9);
    const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: det })); ground.receiveShadow = true; scene.add(ground);
    this.buildScenery(scene);
    if (S.water) {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 3, SIZE * 3), new THREE.MeshLambertMaterial({ color: "#3fa4c8", transparent: true, opacity: 0.85 }));
      sea.rotation.x = -Math.PI / 2; sea.position.y = 0.05; scene.add(sea); this.sea = sea;
    }
    // obstacles as instanced meshes
    const kinds = {};
    for (const o of this.obs) (kinds[o.kind] ||= []).push(o);
    const mk = (geo2, color, list, place) => { const m = new THREE.InstancedMesh(geo2, new THREE.MeshLambertMaterial({ color }), list.length); const d = new THREE.Object3D();
      list.forEach((o, i) => { place(d, o); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.castShadow = true; scene.add(m); };
    if (kinds.cactus) mk(new THREE.CylinderGeometry(0.45, 0.55, 6, 7).translate(0, 3, 0), "#3e8a4a", kinds.cactus, (d, o) => { d.position.set(o.x, this.height(o.x, o.z), o.z); d.scale.setScalar(o.s); d.rotation.set(0, o.rot, 0); });
    if (kinds.cactus) mk(new THREE.CylinderGeometry(0.3, 0.35, 2.6, 6).translate(0, 1.3, 0), "#3e8a4a", kinds.cactus, (d, o) => { d.position.set(o.x + 0.9 * o.s, this.height(o.x, o.z) + 2.4 * o.s, o.z); d.scale.setScalar(o.s); d.rotation.set(0, 0, -0.2); });
    if (kinds.pine) { mk(new THREE.ConeGeometry(2.4, 8, 7).translate(0, 6, 0), "#2f6a3e", kinds.pine, (d, o) => { d.position.set(o.x, this.height(o.x, o.z), o.z); d.scale.setScalar(o.s); d.rotation.set(0, o.rot, 0); });
      mk(new THREE.CylinderGeometry(0.35, 0.45, 2.4, 6).translate(0, 1.2, 0), "#6b4a2f", kinds.pine, (d, o) => { d.position.set(o.x, this.height(o.x, o.z), o.z); d.scale.setScalar(o.s); }); }
    if (kinds.palm) { mk(new THREE.CylinderGeometry(0.25, 0.4, 8, 6).translate(0, 4, 0), "#8a6a46", kinds.palm, (d, o) => { d.position.set(o.x, this.height(o.x, o.z), o.z); d.scale.setScalar(o.s); d.rotation.set(0.1, o.rot, 0.12); });
      // fronds: 7 drooping leaves around the crown (merged into one geometry)
      const leaf = new THREE.BoxGeometry(0.9, 0.08, 4.2).translate(0, 0, 2.1).rotateX(0.45), parts = [];
      for (let k = 0; k < 7; k++) parts.push(leaf.clone().rotateY(k / 7 * Math.PI * 2));
      const pos = [], idx = []; let off = 0;
      for (const g2 of parts) { const g3 = g2.toNonIndexed(); pos.push(...g3.attributes.position.array); off += g3.attributes.position.count; }
      const crown = new THREE.BufferGeometry(); crown.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); crown.computeVertexNormals(); crown.translate(0, 8, 0);
      mk(crown, "#3f9a52", kinds.palm, (d, o) => { d.position.set(o.x, this.height(o.x, o.z), o.z); d.scale.setScalar(o.s); d.rotation.set(0.1, o.rot, 0.12); }); }
    if (kinds.rock) mk(new THREE.DodecahedronGeometry(1, 0), S.id === "desert" ? "#a0532f" : "#8b8478", kinds.rock, (d, o) => { d.position.set(o.x, this.height(o.x, o.z) + o.r * 0.3, o.z); d.scale.set(o.r, o.r * 1.1, o.r * 0.9); d.rotation.set(o.rot, o.rot * 2, 0); });
    if (kinds.log) mk(new THREE.CylinderGeometry(0.45, 0.45, 1, 8).rotateZ(Math.PI / 2), "#7a5232", kinds.log, (d, o) => { d.position.set(o.x, this.height(o.x, o.z) + 0.45, o.z); d.scale.set(o.len, 1, 1);
      // across the trail, where riders trip on it (the trunk runs along local X; + PI/2 laid it ALONG the trail, owner 2026-12-15), tilted with the ground
      const c = Math.cos(o.ang) * o.len / 2, s = Math.sin(o.ang) * o.len / 2, a = this.height(o.x + c, o.z - s), b = this.height(o.x - c, o.z + s);
      d.position.y = Math.max(this.height(o.x, o.z), (a + b) / 2) + 0.4; d.rotation.set(0, o.ang, Math.atan2(a - b, o.len), "YZX"); });
    // checkpoints: two posts, a banner and a glowing ring on the ground
    this.cpObjs = this.cps.map((cp, i) => {
      const g = new THREE.Group(), y = this.height(cp.x, cp.z), goal = i === this.cps.length - 1;
      const tg = this.curve.getTangentAt(Math.min(0.999, cp.t)), ang = Math.atan2(tg.x, tg.z);
      const postM = new THREE.MeshLambertMaterial({ color: goal ? "#ffd23d" : "#f4efe6" });
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 9, 8), postM); p.position.set(s * 12, 4.5, 0); g.add(p); }
      const ban = new THREE.Mesh(new THREE.BoxGeometry(24, 2, 0.3), new THREE.MeshLambertMaterial({ color: goal ? "#d9302c" : "#2c5fd9" })); ban.position.y = 8.2; g.add(ban);
      const ring = new THREE.Mesh(new THREE.RingGeometry(cp.r - 1.2, cp.r, 48), new THREE.MeshBasicMaterial({ color: goal ? "#ffd23d" : "#7fd8ff", transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4; g.add(ring);
      g.position.set(cp.x, y, cp.z); g.rotation.y = ang; scene.add(g); return { g, ring };
    });
    return ground;
  }
}

// tiling detail texture for the ground (owner: "the texture for the map is blurry"): near-white so the vertex colors stay in charge,
// grain + speckles per stage (sand ripples, cracked desert floor, grass strokes), mipmapped + anisotropic so it stays crisp far off
function detailTex(id) {
  const n = 256, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), R = rng(id.length * 77);
  g.fillStyle = "#eeeeee"; g.fillRect(0, 0, n, n);
  const im = g.getImageData(0, 0, n, n), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const v = 222 + (R() - 0.5) * 46; d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(im, 0, 0);
  const wrap = (f) => { for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };
  if (id === "beach") { g.strokeStyle = "rgba(150,130,100,.22)"; g.lineWidth = 2; for (let y = 0; y < n; y += 11) wrap(() => { g.beginPath(); for (let x = 0; x <= n; x += 8) g.lineTo(x, y + Math.sin(x / 19 + y) * 3); g.stroke(); }); }
  if (id === "desert") { g.strokeStyle = "rgba(90,40,20,.28)"; g.lineWidth = 1.5;
    for (let k = 0; k < 40; k++) { let x = R() * n, y = R() * n; const pts = []; for (let s = 0; s < 6; s++) { pts.push([x, y]); x += (R() - 0.5) * 40; y += (R() - 0.5) * 40; }
      wrap(() => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke(); }); } }
  if (id === "rockies") { g.lineWidth = 1.4; for (let k = 0; k < 900; k++) { const x = R() * n, y = R() * n, l = 4 + R() * 6, a = -1.57 + (R() - 0.5) * 0.8;
    g.strokeStyle = R() < 0.5 ? "rgba(40,80,30,.3)" : "rgba(255,255,220,.25)"; wrap(() => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); } }
  for (let k = 0; k < 260; k++) { const x = R() * n, y = R() * n, r = 0.8 + R() * 2.2; g.fillStyle = R() < 0.5 ? "rgba(60,40,25,.35)" : "rgba(255,255,255,.4)"; wrap(() => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function cloudTex() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d"), R = rng(5);
  for (let i = 0; i < 18; i++) { const x = 40 + R() * 176, y = 50 + R() * 40, r = 20 + R() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); }
  return new THREE.CanvasTexture(c);
}
