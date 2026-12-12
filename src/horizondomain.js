// Event Horizon R5 domain (owner 2026-12-12): "DOMAIN EXPANSION · SCHWARZSCHILD THRONE". Same API as domain.js startDomain
// ({update, end, close, split, shatter, done, fog, ...}), so match.js runs it like any other domain (clashes included).
// Built in code, no model: a deep-space sky (nebula + star field) with a giant black hole behind the owner's half (shadow,
// photon ring, lensed halo, Doppler-bright accretion band, the stars bent around it), the real Milky Way point cloud overhead
// ("Our Milky Way galaxy" by aditya299792, CC BY 4.0: public/models/galaxy.bin, 120k points), a slowly turning accretion disc for
// a floor, stars streaking into the hole and court debris lifting off and spiralling up. Opening: ground shockwave; ending:
// the hole collapses to a point and flashes white.
import * as THREE from "three";
import { fxK } from "./gfx.js";

const R = 90;   // sky radius (m)
const SKY_VS = `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const NOISE = `
float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }`;
const SKY_FS = `uniform float t, op, rs, collapse, flash, keep, seam, rad; uniform vec3 F, U, V, N; varying vec3 vP;
${NOISE}
vec3 stars(vec3 d, float sc, float th){ vec3 q = d * sc, id = floor(q), f = fract(q) - 0.5; float h = hash3(id);
  float s = step(th, h) * smoothstep(0.42, 0.0, length(f)); float tw = 0.6 + 0.4 * sin(t * (2.0 + h * 6.0) + h * 40.0);
  vec3 c = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.95), fract(h * 13.0)); return c * s * tw * (1.5 + 3.0 * fract(h * 7.0)); }
vec3 space(vec3 d){
  float band = exp(-pow(dot(d, N) * 2.6, 2.0));                       // the galactic plane: a bright band across the sky
  float n1 = fbm(d * 2.2 + vec3(0.0, 0.0, t * 0.01)), n2 = fbm(d * 5.0 - vec3(t * 0.015));
  vec3 c = mix(vec3(0.010, 0.012, 0.045), vec3(0.05, 0.02, 0.10), smoothstep(-0.4, 0.8, d.y));
  vec3 neb = mix(vec3(0.10, 0.18, 0.75), vec3(0.85, 0.15, 0.75), smoothstep(0.35, 0.75, n1));
  neb = mix(neb, vec3(1.0, 0.45, 0.25), smoothstep(0.62, 0.85, n2) * 0.6);
  c += neb * pow(smoothstep(0.30, 0.85, n1 * 0.7 + n2 * 0.5), 1.6) * (0.25 + 1.2 * band);
  c -= vec3(0.06) * smoothstep(0.55, 0.75, n2) * band;               // dark dust lanes
  c += stars(d, 220.0, 0.975) + stars(d, 520.0, 0.985) * 0.7 + stars(d, 90.0, 0.994) * 1.4;
  return max(c, vec3(0.0)); }
void main(){
  vec3 d = normalize(vP);
  if (keep != 0.0 && keep * (d.x * rad - seam) < 0.0) discard;
  float cf = dot(d, F), rsE = rs * (1.0 - collapse * 0.985);
  vec3 sd = d, col; vec2 uv = vec2(0.0); float r = 9.0;
  if (cf > 0.05) {
    uv = vec2(dot(d, U), dot(d, V)) / cf; r = length(uv);
    vec2 src = uv * max(0.0, 1.0 - rsE * rsE * 1.8 / (r * r + 1e-5));  // gravitational lensing: the sky behind is pulled around it
    sd = normalize(F + U * src.x + V * src.y);
  }
  col = space(sd);
  if (cf > 0.05) {
    float sh = smoothstep(rsE * 0.97, rsE * 1.03, r); col *= sh;   // the shadow
    float ring = exp(-pow((r - rsE * 1.04) / (rsE * 0.018 + 0.0005), 2.0));
    float halo = exp(-pow((r - rsE * 1.2) / (rsE * 0.12 + 0.001), 2.0)) * (0.35 + 0.9 * abs(uv.y) / max(r, 1e-3));
    // the accretion disc seen almost edge-on: a hot band through the middle, brighter on the side spinning toward us
    float ax = abs(uv.x), y = uv.y + uv.x * 0.08, th = rsE * (0.05 + 0.07 * smoothstep(rsE, rsE * 5.0, ax));   // long disc: it reaches across both ends' skies
    float bandD = exp(-pow(y / th, 2.0)) * smoothstep(rsE * 5.4, rsE * 1.5, ax);
    float streak = 0.55 + 0.45 * fbm(vec3(ax / rsE * 3.0 - t * 1.6 * sign(uv.x), y / rsE * 30.0, 1.0));
    float dop = 1.0 + 0.75 * clamp(-uv.x / (ax + rsE), -1.0, 1.0);
    float k = smoothstep(rsE * 5.0, rsE * 1.1, ax);
    vec3 hot = mix(mix(vec3(0.55, 0.12, 0.85), vec3(1.0, 0.45, 0.15), k), vec3(1.0, 0.95, 0.85), k * k);
    float live = 1.0 - collapse;
    col += hot * bandD * streak * dop * 3.2 * live;
    col += mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.9, 0.8), 0.5) * halo * 1.6 * live * (0.8 + 0.4 * sin(t * 2.0));
    col += vec3(1.0, 0.92, 0.8) * ring * 3.5 * live;
    col += vec3(1.0, 0.95, 1.0) * flash * exp(-r / (rs * 1.5)) * 6.0;   // the collapse flash
  }
  if (keep != 0.0) { float sdx = abs(d.x * rad - seam); col += vec3(1.0, 0.95, 0.9) * exp(-sdx * 1.2) * 1.4; }
  gl_FragColor = vec4(col, op);
}`;
// the floor: a slowly turning accretion disc (hot near the court, violet further out), spiral streaks flowing inward
const FLOOR_FS = `uniform float t, op, keep, seam, Rr; varying vec2 vU;
${NOISE}
void main(){
  if (keep != 0.0 && keep * (vU.x - seam) < 0.0) discard;
  float r = length(vU), a = atan(vU.y, vU.x);
  float sp = a * 3.0 + log(r + 1.0) * 5.0 - t * 0.6;
  float s1 = fbm(vec3(cos(sp) * 2.0, sin(sp) * 2.0, r * 0.08 - t * 0.05)), s2 = fbm(vec3(vU * 0.12, t * 0.03));
  float k = smoothstep(42.0, 11.0, r);
  // mostly black space: thin glowing filaments spiral in, hot only in a narrow ring round the court, dust lanes break it up
  float fil = pow(smoothstep(0.5, 0.95, s1), 2.0);
  vec3 c = vec3(0.008, 0.005, 0.02) + vec3(0.16, 0.05, 0.32) * fil * (0.6 + 0.4 * s2);
  float hotR = exp(-pow((r - 14.0) / 5.0, 2.0));
  c += vec3(1.0, 0.45, 0.15) * fil * hotR * 0.9;
  c += vec3(1.0, 0.85, 0.6) * pow(max(0.0, sin(sp * 4.0 + s2 * 6.0)), 40.0) * hotR * 0.35;
  c *= smoothstep(0.25, 0.6, s2) * 0.8 + 0.2;
  if (keep != 0.0) c += vec3(1.0) * exp(-abs(vU.x - seam) * 2.5) * 1.2;
  gl_FragColor = vec4(c, op * (1.0 - smoothstep(Rr * 0.75, Rr, r)));
}`;

let galaxyData = null;   // {pos: Float32Array, col: Float32Array} after the first load
async function loadGalaxy() {
  if (galaxyData) return galaxyData;
  const b = await (await fetch(import.meta.env.BASE_URL + "models/galaxy.bin")).arrayBuffer();
  const n = new DataView(b).getUint32(0, true), P = new Int16Array(b, 4, n * 3), C = new Uint8Array(b, 4 + n * 6, n * 3);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) { pos[i] = P[i] / 32767; col[i] = Math.pow(C[i] / 255, 1.1) * 2.2; }
  return (galaxyData = { pos, col, n });
}

export function startHorizonDomain(scene, hide, ownerX) {
  const s = Math.sign(ownerX) || 1, K = Math.max(0.35, fxK());
  const group = new THREE.Group(); scene.add(group);
  // the hole hangs over the side of the court (owner: both players must see it), its disc runs along the court's length so
  // each end sees part of it; the galaxy sits over the other side
  const F = new THREE.Vector3(s * 0.12, 0.42, -1).normalize();
  const U = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), F).normalize(), V = new THREE.Vector3().crossVectors(F, U).normalize();
  const N = new THREE.Vector3(0.3, 0.5, 0.81).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { t: { value: 0 }, op: { value: 0 }, rs: { value: 0.3 }, collapse: { value: 0 }, flash: { value: 0 }, keep: { value: 0 }, seam: { value: 0 }, rad: { value: 1 },
      F: { value: F }, U: { value: U }, V: { value: V }, N: { value: N } },
    vertexShader: SKY_VS, fragmentShader: SKY_FS }));
  sky.renderOrder = -10; group.add(sky);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { t: { value: 0 }, op: { value: 0 }, keep: { value: 0 }, seam: { value: 0 }, Rr: { value: 80 } },
    vertexShader: `varying vec2 vU; void main(){ vU = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: FLOOR_FS }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.005; floor.renderOrder = -9; group.add(floor);
  // Milky Way overhead, beyond the opponents' side
  const gal = new THREE.Group(); gal.position.set(-s * 30, 40, 55); gal.scale.setScalar(48); gal.lookAt(0, 6, 0); gal.rotateX(0.95); group.add(gal);
  const galMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { op: { value: 0 }, px: { value: 1 } },
    vertexShader: `attribute vec3 color; varying vec3 vC; uniform float px; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(px * 90.0 / -mv.z, 1.0, 4.0); }`,
    fragmentShader: `varying vec3 vC; uniform float op; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - r) * op, 1.0); }` });
  loadGalaxy().then((G) => {
    if (api.done) return;
    const take = Math.round(G.n * Math.max(0.4, K)), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(G.pos.subarray(0, take * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(G.col.subarray(0, take * 3), 3));
    const pts = new THREE.Points(g, galMat); pts.frustumCulled = false; pts.renderOrder = -8; gal.add(pts); api.galGeo = g;
  }).catch(() => {});
  // stars falling into the hole: short streaks accelerating toward it
  const BH = F.clone().multiplyScalar(R * 0.82), SN = Math.round(170 * K);
  const sPos = new Float32Array(SN * 6), sCol = new Float32Array(SN * 6), streaks = [];
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sPos, 3)); sg.setAttribute("color", new THREE.BufferAttribute(sCol, 3));
  const sLines = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.AdditiveBlending }));
  sLines.frustumCulled = false; sLines.renderOrder = -7; group.add(sLines);
  const spawnStreak = (o, far) => {
    const d = new THREE.Vector3().randomDirection(); if (d.dot(F) > 0.6) d.negate();
    o.p = BH.clone().addScaledVector(d, far ? 40 + Math.random() * 45 : 15 + Math.random() * 70); o.v = 2 + Math.random() * 4;
    o.c = Math.random() < 0.6 ? [1.6, 1.7, 2.4] : [2.2, 1.0, 2.6];
  };
  for (let i = 0; i < SN; i++) { const o = {}; spawnStreak(o, false); streaks.push(o); }
  // debris: court rubble lifting off and spiralling up toward the hole
  const DN = Math.round(40 * K), deb = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: "#1c1424", roughness: 0.9, emissive: new THREE.Color("#3a1466"), emissiveIntensity: 0.6 }), DN);
  deb.frustumCulled = false; group.add(deb);
  const rocks = Array.from({ length: DN }, () => ({}));
  const spawnRock = (o, first) => {
    const a = Math.random() * Math.PI * 2, r = 11 + Math.random() * 22;
    o.a = a; o.r = r; o.y = first ? Math.random() * 10 : -0.5; o.vy = 0.4 + Math.random() * 1.1; o.w = (0.08 + Math.random() * 0.12) * (Math.random() < 0.5 ? -1 : 1);
    o.s = 0.12 + Math.random() * Math.random() * 0.7; o.rot = new THREE.Euler(Math.random() * 6, Math.random() * 6, 0); o.spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2);
  };
  rocks.forEach((o) => spawnRock(o, true));
  const dm = new THREE.Object3D();
  // opening shockwave over the ground from the owner
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 3.2), transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  shock.rotation.x = -Math.PI / 2; shock.position.set(ownerX, 0.06, 0); group.add(shock);

  let t = 0, closing = -1, hidden = false, shatterT = -1;
  const U_ = sky.material.uniforms;
  const api = {
    done: false, hz: true, theme: "horizon", bh: BH.clone().multiplyScalar(0.9), fog: "#05030c", color: "#8a4dff",
    get ending() { return closing >= 0; },
    split(keep, seam) { for (const m of [sky.material, floor.material]) { m.uniforms.keep.value = keep; m.uniforms.seam.value = seam; } },
    shatter() { if (shatterT < 0) { shatterT = 0; closing = 0.6; } },
    update(dt) {
      t += dt;
      // ending: the hole collapses to a point (0.7 s), flashes, then the whole domain fades (0.6 s)
      let grow = THREE.MathUtils.smoothstep(t, 0.15, 1.5), col = 0, fl = 0;
      if (closing >= 0) {
        closing += dt;
        col = THREE.MathUtils.smoothstep(closing, 0, 0.7); fl = closing < 0.7 ? 0 : Math.max(0, 1 - (closing - 0.7) / 0.35);
        grow = 1 - THREE.MathUtils.smoothstep(closing, 0.75, 1.35);
        if (closing > 1.4) return api.close(true);
      }
      const r = 0.5 + grow * R;
      sky.scale.setScalar(r); floor.scale.setScalar(Math.min(r, 80)); U_.rad.value = r;
      U_.t.value = t; U_.collapse.value = col; U_.flash.value = fl; U_.rs.value = 0.4 * (0.6 + 0.4 * THREE.MathUtils.smoothstep(t, 0.4, 2.2));
      if (shatterT >= 0) { shatterT += dt; U_.op.value = (Math.sin(shatterT * 90) > 0 ? 1 : 0.2) * Math.max(0, 1 - shatterT * 2.5); }
      else U_.op.value = Math.min(1, grow * 1.4);
      floor.material.uniforms.t.value = t; floor.material.uniforms.op.value = grow;
      galMat.uniforms.op.value = grow * (1 - col * 0.6); galMat.uniforms.px.value = innerHeight / 720;
      gal.rotateZ(dt * 0.012);
      // shockwave (first 1.2 s)
      const sk = t / 1.2; shock.visible = sk < 1; if (sk < 1) { shock.scale.setScalar(1 + sk * 70); shock.material.opacity = 1 - sk; }
      // streaks: accelerate into the hole; swallowed ones respawn far away
      for (let i = 0; i < SN; i++) {
        const o = streaks[i], to = BH.clone().sub(o.p), d = to.length();
        o.v += (260 / Math.max(25, d * d) * 60) * dt; to.multiplyScalar(1 / d);
        o.p.addScaledVector(to, o.v * dt);
        if (d < 4 + 18 * (1 - col)) spawnStreak(o, true);
        const tail = o.p.clone().addScaledVector(to, -Math.min(9, 0.12 * o.v + 0.6)), f = grow * Math.min(1, (d - 3) / 20);
        sPos.set([o.p.x, o.p.y, o.p.z, tail.x, tail.y, tail.z], i * 6);
        sCol.set([o.c[0] * f, o.c[1] * f, o.c[2] * f, 0, 0, 0], i * 6);
      }
      sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true;
      // debris: orbit + rise, pulled toward the hole as they climb
      for (let i = 0; i < DN; i++) {
        const o = rocks[i]; o.a += o.w * dt; o.y += o.vy * dt * (1 + o.y * 0.08); o.rot.x += o.spin.x * dt; o.rot.y += o.spin.y * dt;
        const pull = THREE.MathUtils.smoothstep(o.y, 3, 26);
        dm.position.set(Math.cos(o.a) * o.r, o.y, Math.sin(o.a) * o.r).lerp(BH, pull * 0.55);
        if (o.y > 30) spawnRock(o, false);
        dm.rotation.copy(o.rot); dm.scale.setScalar(o.s * grow * Math.min(1, (o.y + 0.5) * 2));
        dm.updateMatrix(); deb.setMatrixAt(i, dm.matrix);
      }
      deb.instanceMatrix.needsUpdate = true;
      const want = grow > 0.45;
      if (want !== hidden) { hidden = want; hide(want, api); }
    },
    end() { if (closing < 0) closing = 0; },
    close() {
      if (api.done) return; api.done = true;
      if (hidden) hide(false, api);
      scene.remove(group);
      for (const o of [sky, floor, sLines, deb, shock]) { o.geometry.dispose(); o.material.dispose(); }
      galMat.dispose(); api.galGeo?.dispose();
    },
  };
  return api;
}
