import * as THREE from "three";
import { fxK } from "./gfx.js";

// Additive particles: colors fade to black, which reads as transparent with additive blending.
const N = 1200;
export class FX {
  constructor(scene) {
    this.scene = scene;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3);
    this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N);
    this.base = new Float32Array(N * 3); this.grav = new Float32Array(N);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.22, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, map: dotTexture(),
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.i = 0;

    // shuttle trail: ONE solid-colored ribbon (owner: the old dotted trail had dark rims and gaps). It faces the camera
    // (rebuilt in onBeforeRender) and tapers to a point at the tail instead of fading, so it is always one flat color.
    this.trailN = 40;
    const tg = new THREE.BufferGeometry();
    this.tPos = new Float32Array(this.trailN * 2 * 3);
    tg.setAttribute("position", new THREE.BufferAttribute(this.tPos, 3));
    const idx = [];
    for (let i = 0; i < this.trailN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tg.setIndex(idx);
    this.trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    this.trail.frustumCulled = false;
    const tA = new THREE.Vector3(), tD = new THREE.Vector3(), tV = new THREE.Vector3(), tS = new THREE.Vector3();
    this.trail.onBeforeRender = (r, s, cam) => {
      const H = this.hist, n = Math.min(this.trailLen || 0, H.length), P = this.tPos;
      for (let i = 0; i < this.trailN; i++) {
        if (i >= n) { const q = H[Math.max(0, n - 1)] || tA.set(0, -999, 0); for (let k = 0; k < 2; k++) P.set([q.x, q.y, q.z], (i * 2 + k) * 3); continue; }
        const p = H[i], nx = H[Math.min(i + 1, n - 1)], pv = H[Math.max(i - 1, 0)];
        tD.subVectors(pv, nx); if (tD.lengthSq() < 1e-8) tD.set(1, 0, 0);
        tV.subVectors(cam.position, p);
        tS.crossVectors(tD, tV).normalize();
        const w = this.trailW * (1 - i / Math.max(1, n - 1)) * (this.trailThin ? Math.min(1, Math.max(0.12, tV.length() / 9)) * this.trailThin : 1);
        P.set([p.x + tS.x * w, p.y + tS.y * w, p.z + tS.z * w], i * 6);
        P.set([p.x - tS.x * w, p.y - tS.y * w, p.z - tS.z * w], i * 6 + 3);
      }
      tg.attributes.position.needsUpdate = true;
    };
    scene.add(this.trail);
    this.trailColor = new THREE.Color("#ff8a2a"); this.trailBoost = 0; this.hist = [];

    this.rings = [];
    this.shakeAmt = 0;
  }

  emit(p, color, n = 30, speed = 6, life = 0.6, up = 0, grav = 6) {
    const c = new THREE.Color(color);
    if (n > 1) n = Math.max(1, Math.round(n * fxK()));   // Settings → Low graphics & VFX
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % N;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = speed * (0.35 + Math.random() * 0.65);
      this.vel[i * 3] = r * Math.cos(a) * s; this.vel[i * 3 + 1] = u * s + up; this.vel[i * 3 + 2] = r * Math.sin(a) * s;
      this.life[i] = this.max[i] = life * (0.6 + Math.random() * 0.6);
      this.base[i * 3] = c.r; this.base[i * 3 + 1] = c.g; this.base[i * 3 + 2] = c.b; this.grav[i] = grav;
    }
  }

  ring(p, color, size = 3, life = 0.45, flat = true) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(p); if (flat) m.rotation.x = Math.PI / 2;
    this.scene.add(m); this.rings.push({ m, t: 0, life, size });
  }

  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }

  // a white / near-white trail is unreadable next to the white shuttle on bright backgrounds: those become warm orange
  setTrail(color, boost = 0, thin = 0) {   // thin: × width, and thinner still close to the camera (Cupidium: petals / hearts carry the trail)
    this.trailColor.set(color); this.trailBoost = boost; this.trailThin = thin;
    // pastel accents (pale cyan etc.) read as white too: keep the hue, force it vivid and mid-bright
    const hsl = this.trailColor.getHSL({});
    if (hsl.s < 0.2) this.trailColor.set("#ff8a2a");
    else this.trailColor.setHSL(hsl.h, Math.max(hsl.s, 0.9), Math.min(hsl.l, 0.55));
  }
  clearTrail() { this.hist.length = 0; }

  update(dt, shuttlePos, flying) {
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const f = Math.max(0, this.life[i] / this.max[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.vel[i * 3] *= 0.97; this.vel[i * 3 + 2] *= 0.97;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.col[i * 3] = this.base[i * 3] * f; this.col[i * 3 + 1] = this.base[i * 3 + 1] * f; this.col[i * 3 + 2] = this.base[i * 3 + 2] * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;

    if (flying) { this.hist.unshift(shuttlePos.clone()); if (this.hist.length > this.trailN) this.hist.pop(); }
    else if (this.hist.length) this.hist.pop();
    this.trailLen = this.trailBoost > 0 ? this.trailN : 18;
    this.trailW = 0.07 + Math.min(this.trailBoost, 2) * 0.05;
    this.trail.material.color.copy(this.trailColor);
    if (flying && this.trailBoost > 0 && Math.random() < 0.6) this.emit(shuttlePos, this.trailColor, 1, 1.2, 0.35, 0, 0);

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt;
      const f = r.t / r.life;
      r.m.scale.setScalar(0.2 + f * r.size); r.m.material.opacity = 1 - f;
      if (f >= 1) { this.scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); this.rings.splice(i, 1); }
    }
    this.shakeAmt *= Math.exp(-dt * 7);
  }

  dispose() {
    this.scene.remove(this.points); this.scene.remove(this.trail);
    for (const r of this.rings) this.scene.remove(r.m);
  }
}

let dotTex = null;
function dotTexture() {
  if (dotTex) return dotTex;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (dotTex = new THREE.CanvasTexture(c));
}

// Softer glow everywhere (owner, 2026-12-10: "lessen the white glow ... at all times, not just for awakenings"): every additive
// material in a match scene draws at GLOW_K of its color (patched once per material, so VFX that set opacity every frame keep
// working). White cores stacking up under bloom were washing out whole cutscenes (Killua's Whirlwind was a white screen).
export const GLOW_K = 0.6;
const glowPatch = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, "\tgl_FragColor.rgb *= " + GLOW_K.toFixed(3) + ";\n}"); };
export function softGlow(scene) {
  scene.traverse((o) => {
    const ms = o.material; if (!ms) return;
    for (const m of Array.isArray(ms) ? ms : [ms]) {
      if (!m?.isMaterial || m.userData.gk || m.blending !== THREE.AdditiveBlending) continue;   // (Perona's ghosts put an opacity proxy on `.material`: not a real material)
      m.userData.gk = true; m.onBeforeCompile = glowPatch; m.customProgramCacheKey = () => "glowk"; m.needsUpdate = true;
    }
  });
}
