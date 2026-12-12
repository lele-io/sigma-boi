// Mass (Event Horizon R4+, owner 2026-12-12) visuals. Every hit the holder makes in a rally adds a Mass stack (max 5); a shot
// carrying stacks (hit `ms`) is drawn heavy: a dark galaxy-smoke trail with star sparkles inside it (after the owner's reference
// clips), dark-matter motes orbiting the shuttle (more per stack), a lensing shadow behind it, and at 5 stacks a spinning accretion
// ring. Crossing the net (where the extra pull kicks in) sends a gravity ripple down; the landing punches a dark crater with a
// violet rim, a shockwave, debris chunks and sparks. Render-time only (no gameplay here): match.js owns the stacks and the flight.
import * as THREE from "three";
import { fxK } from "./gfx.js";

const VIOLET = new THREE.Color("#8a4dff"), ORANGE = new THREE.Color("#ffb066"), PINK = new THREE.Color("#ff5ad1");
const HDR = (c, k) => c.clone().multiplyScalar(k);

// soft round point sprites with per-point size / alpha / color; `dark` = normal blending (smoke), else additive (glow)
function puffSystem(scene, N, dark) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("size", new THREE.BufferAttribute(size, 1));
  g.setAttribute("alpha", new THREE.BufferAttribute(alpha, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, fog: false,
    blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
      void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * 420.0 / max(0.5, -mv.z); }`,
    fragmentShader: dark
      ? `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
          float a = smoothstep(1.0, 0.15, r); gl_FragColor = vec4(vC, a * a * vA); }`
      : `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
          float a = pow(1.0 - r, 2.2); gl_FragColor = vec4(vC * a * vA, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = dark ? 4 : 5; scene.add(pts);
  const P = { N, i: 0, pts, pos, col, size, alpha, vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N),
    s0: new Float32Array(N), s1: new Float32Array(N), a0: new Float32Array(N), drag: new Float32Array(N), grav: new Float32Array(N), tw: new Float32Array(N), base: new Float32Array(N * 3) };
  P.add = (p, v, c, life, s0, s1, a0, drag = 1, grav = 0, tw = 0) => {
    const i = P.i; P.i = (P.i + 1) % N;
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    P.vel[i * 3] = v.x; P.vel[i * 3 + 1] = v.y; P.vel[i * 3 + 2] = v.z;
    P.base[i * 3] = c.r; P.base[i * 3 + 1] = c.g; P.base[i * 3 + 2] = c.b;
    P.life[i] = P.max[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.a0[i] = a0; P.drag[i] = drag; P.grav[i] = grav; P.tw[i] = tw;
  };
  P.update = (dt, t) => {
    for (let i = 0; i < N; i++) {
      if (P.life[i] <= 0) { alpha[i] = 0; continue; }
      P.life[i] -= dt;
      const f = Math.max(0, P.life[i] / P.max[i]), k = Math.exp(-P.drag[i] * dt);
      P.vel[i * 3] *= k; P.vel[i * 3 + 1] = P.vel[i * 3 + 1] * k - P.grav[i] * dt; P.vel[i * 3 + 2] *= k;
      pos[i * 3] += P.vel[i * 3] * dt; pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < 0.02) { pos[i * 3 + 1] = 0.02; P.vel[i * 3 + 1] *= -0.3; }
      size[i] = P.s1[i] + (P.s0[i] - P.s1[i]) * f;
      const tw = P.tw[i] ? 0.55 + 0.45 * Math.sin(t * P.tw[i] + i * 1.7) : 1;
      alpha[i] = P.a0[i] * Math.min(1, f * 3) * f * tw;   // quick fade-in feel, long fade-out
      col[i * 3] = P.base[i * 3]; col[i * 3 + 1] = P.base[i * 3 + 1]; col[i * 3 + 2] = P.base[i * 3 + 2];
    }
    for (const k of ["position", "color", "size", "alpha"]) g.attributes[k].needsUpdate = true;
  };
  P.dispose = () => { scene.remove(pts); g.dispose(); m.dispose(); };
  return P;
}

function canvasTex(draw, n = 256) {
  const c = document.createElement("canvas"); c.width = c.height = n; draw(c.getContext("2d"), n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// lensing shadow behind the shuttle: black core, thin hot photon rim, faint violet halo
const lensTex = () => canvasTex((g, n) => {
  const c = n / 2, gr = g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, "rgba(0,0,0,0.95)"); gr.addColorStop(0.34, "rgba(4,0,10,0.9)"); gr.addColorStop(0.4, "rgba(255,214,160,1)");
  gr.addColorStop(0.46, "rgba(150,80,255,0.75)"); gr.addColorStop(0.7, "rgba(90,40,200,0.18)"); gr.addColorStop(1, "rgba(60,20,160,0)");
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
});
// accretion ring (seen face-on; tilted in 3D): hot white-orange inner edge to violet, streaky
const diskTex = () => canvasTex((g, n) => {
  const c = n / 2;
  for (let i = 0; i < 1400; i++) {
    const r = c * (0.42 + Math.pow(Math.random(), 1.6) * 0.56), a = Math.random() * Math.PI * 2, len = 0.15 + Math.random() * 0.5;
    const k = (r / c - 0.42) / 0.56, hot = 1 - k;
    g.strokeStyle = `rgba(${Math.round(255 - 110 * k)},${Math.round(200 * hot + 70 * k)},${Math.round(140 * hot + 255 * k)},${0.05 + 0.25 * hot})`;
    g.lineWidth = 1 + Math.random() * 2.5 * hot; g.beginPath(); g.arc(c, c, r, a, a + len); g.stroke();
  }
  const gr = g.createRadialGradient(c, c, c * 0.38, c, c, c * 0.5); gr.addColorStop(0, "rgba(255,240,210,0)"); gr.addColorStop(0.4, "rgba(255,236,200,0.9)"); gr.addColorStop(1, "rgba(255,170,90,0)");
  g.fillStyle = gr; g.beginPath(); g.arc(c, c, c * 0.5, 0, 7); g.arc(c, c, c * 0.38, 0, 7, true); g.fill();
}, 512);

export class MassFX {
  constructor(scene) {
    this.scene = scene; this.t = 0;
    const K = Math.max(0.35, fxK());
    this.smoke = puffSystem(scene, Math.round(900 * K), true);
    this.glow = puffSystem(scene, Math.round(1400 * K), false);
    this.K = K;
    // lensing shadow + accretion ring + orbit motes, following the shuttle
    this.lens = new THREE.Sprite(new THREE.SpriteMaterial({ map: lensTex(), transparent: true, depthWrite: false, toneMapped: false, fog: false, opacity: 0 }));
    this.lens.renderOrder = 3; scene.add(this.lens);
    this.disk = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: diskTex(), transparent: true, depthWrite: false, toneMapped: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0, fog: false, color: new THREE.Color(1.6, 1.4, 1.6) }));
    this.disk.renderOrder = 5; scene.add(this.disk);
    this.motes = Array.from({ length: 15 }, (_, i) => ({ a: Math.random() * 7, r: 0.28 + (i % 3) * 0.13, w: 5 + Math.random() * 4, tilt: (i % 3) * 1.05 + 0.3, c: i % 2 ? HDR(VIOLET, 3) : HDR(ORANGE, 2.6) }));
    // debris chunks (impact): small dark rocks with a violet edge glow
    const DN = 48;
    this.deb = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: "#1a0d2e", fog: false }), DN);
    this.deb.frustumCulled = false; this.deb.count = DN; scene.add(this.deb);
    this.debs = Array.from({ length: DN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 }));
    this.dm = new THREE.Object3D(); this.di = 0;
    this.craters = []; this.ripples = [];
    this.F = null;   // the current heavy flight: {id, n, crossed, landed, side}
    this.lastP = new THREE.Vector3();
  }
  // a hit happened (every client, applyHit). n = Mass stacks this shot carries (0 = not a heavy shot)
  onHit(h, n, hitId, at) {
    this.F = n > 0 ? { id: hitId, n, crossed: false, landed: false, x0: h.p[0] } : null;
    if (!n) return;
    // contact: matter collapses into the shuttle (inward streaks) + a violet flash
    for (let k = 0; k < Math.round((10 + n * 6) * this.K); k++) {
      const d = new THREE.Vector3().randomDirection(), r = 0.9 + Math.random() * 0.6;
      this.glow.add(at.clone().addScaledVector(d, r), d.clone().multiplyScalar(-r * 4.5), Math.random() < 0.5 ? HDR(VIOLET, 2.5) : HDR(ORANGE, 2), 0.22, 0.05, 0.12, 1, 0);
    }
    this.glow.add(at, new THREE.Vector3(), HDR(PINK, 2), 0.25, 0.4 + n * 0.12, 1.4 + n * 0.25, 0.9, 0);
  }
  // Galactic Core shot (R5): a white-gold star core on the shuttle for this flight + a bright spark burst at contact
  core(at, pct) {
    this.C = { id: null, k: Math.min(1, pct / 20), t: 0 };
    for (let i = 0; i < Math.round((12 + pct) * this.K); i++) { const d = new THREE.Vector3().randomDirection();
      this.glow.add(at.clone(), d.multiplyScalar(2 + Math.random() * 4), Math.random() < 0.6 ? new THREE.Color(2.6, 2.2, 1.6) : HDR(ORANGE, 2.2), 0.35, 0.08, 0.02, 1, 0.9, 2); }
    this.glow.add(at, new THREE.Vector3(), new THREE.Color(2.6, 2.3, 1.8), 0.2, 0.3 + this.C.k * 0.3, 1 + this.C.k, 0.9, 0);
  }
  update(dt, sp, sh, hidden) {
    // Galactic Core: hot core glow + a thin gold spiral of sparks along the flight
    const C = this.C;
    if (C) {
      if (C.id === null) C.id = sh.hitId;
      if (C.id !== sh.hitId || !sh.flying) this.C = null;
      else if (!hidden) {
        C.t += dt;
        this.glow.add(sp.clone(), new THREE.Vector3(), new THREE.Color(2.4, 2.0, 1.4), 0.12, 0.16 + 0.12 * C.k, 0.05, 0.9, 0);
        for (let q = 0; q < 2; q++) { const a = C.t * 22 + q * Math.PI, r = 0.12 + 0.06 * C.k;
          this.glow.add(sp.clone().add(new THREE.Vector3(0, Math.cos(a) * r, Math.sin(a) * r)), new THREE.Vector3(0, 0.15, 0), q ? HDR(ORANGE, 2.2) : new THREE.Color(2.4, 2.2, 1.8), 0.4, 0.05, 0.01, 1, 0.6); }
      }
    }
    this.t += dt; const t = this.t, F = this.F, live = F && sh.hitId === F.id && sh.flying && !hidden;
    if (F && sh.hitId !== F.id) this.F = null;
    const n = live ? F.n : 0, k = n / 5;
    // follow-the-shuttle pieces fade in / out
    const lm = this.lens.material; lm.opacity += ((live ? 0.55 + 0.45 * k : 0) - lm.opacity) * Math.min(1, dt * 10);
    this.lens.position.copy(sp); this.lens.scale.setScalar(0.45 + 0.35 * k + 0.04 * Math.sin(t * 9));
    const dmat = this.disk.material; dmat.opacity += ((live && n >= 5 ? 1 : 0) - dmat.opacity) * Math.min(1, dt * 8);
    if (dmat.opacity > 0.01) {
      this.disk.position.copy(sp); this.disk.scale.setScalar(1.25 + 0.06 * Math.sin(t * 5));
      this.disk.rotation.set(-1.15, 0.25, t * 4.5);
    }
    if (live) {
      const dist = sp.distanceTo(this.lastP), steps = Math.min(6, Math.ceil(dist / 0.18));
      // dark galaxy smoke left along the path (with star sparkles inside), more per stack
      for (let s = 0; s < steps; s++) {
        const p = this.lastP.clone().lerp(sp, (s + 1) / steps);
        if (Math.random() < 0.28 + 0.06 * n) {   // (owner 2026-12-12: less dark fog) one thin puff, fades faster
          const j = new THREE.Vector3().randomDirection().multiplyScalar(0.04 + 0.03 * n);
          this.smoke.add(p.clone().add(j), j.clone().multiplyScalar(1.2).setY(0.12), new THREE.Color().setHSL(0.73 + Math.random() * 0.06, 0.8, 0.05 + Math.random() * 0.06),
            0.6 + 0.08 * n, 0.2 + 0.03 * n, 0.45 + 0.08 * n, 0.55, 1.3, 0);
        }
        for (let q = 0; q < 2; q++) if (Math.random() < 0.3 + 0.12 * n) {
          const j = new THREE.Vector3().randomDirection().multiplyScalar(0.12 + 0.05 * n);
          this.glow.add(p.clone().add(j), new THREE.Vector3(0, 0.1, 0), Math.random() < 0.7 ? new THREE.Color(2.4, 2.2, 3) : HDR(PINK, 2.2), 0.5 + Math.random() * 0.4, 0.03, 0.05, 1, 0.5, 0, 14 + Math.random() * 20);
        }
      }
      // dark-matter motes on tilted orbits (3 per stack)
      for (let i = 0; i < Math.min(this.motes.length, n * 3); i++) {
        const m = this.motes[i]; m.a += m.w * dt;
        const o = new THREE.Vector3(Math.cos(m.a) * m.r, Math.sin(m.a) * m.r * Math.cos(m.tilt), Math.sin(m.a) * m.r * Math.sin(m.tilt));
        this.glow.add(sp.clone().add(o), new THREE.Vector3(), m.c, 0.09, 0.07, 0.03, 1, 0);
      }
      // net crossing: the extra pull starts here -> a vertical gravity ripple and a downward rush
      if (!F.crossed && Math.sign(sp.x) !== Math.sign(F.x0) && Math.abs(sp.x) > 0.05) {
        F.crossed = true;
        this.ripples.push(this.ripple(sp.clone(), 0.35 + 0.1 * n));
        for (let i = 0; i < Math.round(14 * n * this.K); i++) this.glow.add(sp.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.3)),
          new THREE.Vector3((Math.random() - 0.5) * 2, -4 - Math.random() * 4, (Math.random() - 0.5) * 2), HDR(VIOLET, 2.2), 0.35, 0.06, 0.02, 1, 0.8);
      }
      if (!F.landed && sp.y < 0.12) { F.landed = true; this.impact(new THREE.Vector3(sp.x, 0.02, sp.z), n); }
    }
    this.lastP.copy(sp);
    this.smoke.update(dt, t); this.glow.update(dt, t);
    // debris
    for (let i = 0; i < this.debs.length; i++) {
      const d = this.debs[i];
      if (d.life > 0) {
        d.life -= dt; d.v.y -= 14 * dt; d.p.addScaledVector(d.v, dt);
        if (d.p.y < 0.04) { d.p.y = 0.04; d.v.y *= -0.35; d.v.x *= 0.6; d.v.z *= 0.6; }
        d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
      }
      this.dm.position.copy(d.p); this.dm.rotation.copy(d.r); this.dm.scale.setScalar(d.life > 0 ? d.s * Math.min(1, d.life * 2) : 0.0001);
      this.dm.updateMatrix(); this.deb.setMatrixAt(i, this.dm.matrix);
    }
    this.deb.instanceMatrix.needsUpdate = true;
    this.craters = this.craters.filter((c) => c(dt));
    this.ripples = this.ripples.filter((c) => c(dt));
  }
  // vertical ring that bends space as the shot crosses the net
  ripple(at, s) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { o: { value: 1 }, c: { value: HDR(VIOLET, 2.4) }, w: { value: HDR(PINK, 2.6) } },
      vertexShader: `varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float o; uniform vec3 c, w; varying vec2 vU; void main(){ float r = length(vU);
        float band = exp(-pow((r - 0.8) * 10.0, 2.0)), inner = exp(-pow((r - 0.62) * 22.0, 2.0)) * 0.6;
        gl_FragColor = vec4((c * band + w * inner) * o, 1.0); }` }));
    m.position.copy(at); m.rotation.y = Math.PI / 2; this.scene.add(m);
    let u = 0;
    return (dt) => { u += dt; const f = u / 0.45; m.scale.setScalar(0.2 + f * s * 2.2); m.material.uniforms.o.value = Math.max(0, 1 - f);
      if (f >= 1) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); return false; } return true; };
  }
  // landing: dark crater with a hot violet rim (fades), shockwave, debris, sparks, dust
  impact(at, n) {
    const R = 0.7 + 0.22 * n;
    const crater = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false,
      uniforms: { u: { value: 0 }, c: { value: HDR(VIOLET, 2.6) }, o: { value: HDR(ORANGE, 2.4) } },
      vertexShader: `varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float u; uniform vec3 c, o; varying vec2 vU;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ float r = length(vU), a = atan(vU.y, vU.x);
          float crack = step(0.93, h(vec2(floor(a * 9.0), 1.0))) * smoothstep(1.0, 0.4, r) * step(0.35, r);
          float rim = exp(-pow((r - 0.62) * 9.0, 2.0)), fade = 1.0 - smoothstep(0.2, 1.0, u);
          vec3 col = mix(c, o, exp(-u * 6.0)) * (rim * 1.3 + crack * 0.9);
          float dark = smoothstep(0.75, 0.2, r) * 0.85;
          gl_FragColor = vec4(col * fade, max(dark * fade, (rim + crack) * fade)); }` }));
    crater.rotation.x = -Math.PI / 2; crater.position.copy(at); crater.scale.setScalar(R); crater.renderOrder = 2; this.scene.add(crater);
    let u = 0;
    this.craters.push((dt) => { u += dt / 1.4; crater.material.uniforms.u.value = u;
      if (u >= 1) { this.scene.remove(crater); crater.geometry.dispose(); crater.material.dispose(); return false; } return true; });
    // shockwave (flat ring) + a second slower one
    for (const [life, k] of [[0.35, 1], [0.7, 0.6]]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: HDR(k === 1 ? ORANGE : VIOLET, 2.2), transparent: true, depthWrite: false,
        toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      m.rotation.x = -Math.PI / 2; m.position.copy(at).setY(0.05); this.scene.add(m);
      let w = 0;
      this.ripples.push((dt) => { w += dt; const f = w / life; m.scale.setScalar(0.3 + f * R * 3.2 * k); m.material.opacity = Math.max(0, 1 - f);
        if (f >= 1) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); return false; } return true; });
    }
    // debris chunks
    for (let i = 0; i < 6 + n * 4; i++) {
      const d = this.debs[this.di]; this.di = (this.di + 1) % this.debs.length;
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * (2 + n);
      d.life = 0.9 + Math.random() * 0.6; d.p.copy(at).setY(0.08); d.v.set(Math.cos(a) * s, 3 + Math.random() * (2 + n * 0.8), Math.sin(a) * s);
      d.r.set(Math.random() * 6, Math.random() * 6, 0); d.w.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18); d.s = 0.6 + Math.random() * (0.6 + n * 0.15);
    }
    // sparks + dark dust + a hot core flash
    for (let i = 0; i < Math.round((24 + n * 10) * this.K); i++) {
      const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 6;
      this.glow.add(at.clone().setY(0.1), new THREE.Vector3(Math.cos(a) * s, 2 + Math.random() * 5, Math.sin(a) * s), Math.random() < 0.5 ? HDR(ORANGE, 2.6) : HDR(VIOLET, 2.6), 0.5, 0.06, 0.02, 2, 9);
    }
    for (let i = 0; i < Math.round((10 + n * 4) * this.K); i++) {
      const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5;
      this.smoke.add(at.clone().setY(0.15), new THREE.Vector3(Math.cos(a) * s, 0.6 + Math.random(), Math.sin(a) * s), new THREE.Color().setHSL(0.75, 0.5, 0.06), 1.2, 0.3, 1.1 + n * 0.12, 0.8, 1.2, 0);
    }
    this.glow.add(at.clone().setY(0.25), new THREE.Vector3(), new THREE.Color(3, 2.6, 3.2), 0.2, 0.6, 2.2 + n * 0.3, 1, 0);
  }
  dispose() {
    this.smoke.dispose(); this.glow.dispose();
    for (const o of [this.lens, this.disk, this.deb]) { this.scene.remove(o); o.geometry?.dispose(); o.material.map?.dispose(); o.material.dispose(); }
    this.craters.length = 0; this.ripples.length = 0;
  }
}
