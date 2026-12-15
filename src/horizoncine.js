// Event Horizon convene, version 2 "Singularity" (owner, 2026-12-14: "a lot better and higher quality with more camera action and better 3d models
// and backgrounds using blender"). One shuttle drifts through a ruined colonnade in space, lands on a floating court inside three giant orrery
// rings, and the hole opens over the net: the court cracks apart, arches and rings spiral in, the camera is dragged round the hole, over the burning
// disc and into the dark. Three beats, then the racket comes back out. Models: blender/horizon_cine.py, stage: hzstage.js.
import * as THREE from "three";
import { HzStage, V, ease, seg, lin, mix, track, makeHole, noiseTex, dots } from "./hzstage.js";
import { sfx } from "./sfx.js";

const T = {
  wake: 0.9,        // black, then the shuttle up close
  go: 3.3,          // something pulls at it: through the arches
  out: 6.2,         // out of the last arch: the court and the rings
  land: 8.3,        // it touches down on the middle of the court
  open: 9.7,        // the hole opens
  crack: 10.5,      // the court breaks
  fall: 11.2,       // everything spirals in, the camera with it
  dive: 14.2,       // over the disc, into the hole
  dark: 16.2,       // nothing but a thin ring of light: three beats
  flash: 18.1, hero: 18.2, card: 20.4, stretch: 21.85, snap: 22.25, done: 22.8,
};
const FLOOR = -7, GATES = [60, 52, 44, 36, 28, 21];
// the path of anything that falls in (the same maths as SPIRAL in the court's shader). k 0..1
const spiral = (s, k, out = V()) => { const a = Math.atan2(s.z, s.x) + 5.2 * k * k * k + 0.8 * k * k, r = Math.hypot(s.x, s.z) * (1 - k ** 1.7) + 0.2 + Math.sin(k * Math.PI) * 2.2; return out.set(Math.cos(a) * r, s.y * (1 - ease(k)) + Math.sin(k * Math.PI) * 1.2, Math.sin(a) * r); };
const SPIRAL = `vec3 spiral(vec3 s, float k){ float a = atan(s.z, s.x) + 5.2 * k * k * k + .8 * k * k, r = length(s.xz) * (1.0 - pow(k, 1.7)) + .2 + sin(k * 3.14159) * 2.2; return vec3(cos(a) * r, s.y * (1.0 - k * k * (3.0 - 2.0 * k)) + sin(k * 3.14159) * 1.2, sin(a) * r); }
  mat3 turn(vec3 a, float w){ float c = cos(w), s = sin(w), o = 1.0 - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }`;

export class HorizonCine extends HzStage {
  static packs = ["hz_cine"]; static tex = [["sky", "ui/hz_sky.webp"]];
  set(S) {
    const R = this.rnd, res = this.res, N = noiseTex();
    this.hole = makeHole({ sky: res.sky }); S.add(this.hole); this.tilt(0.1, 0.16);
    S.environment = this.env([["#b9a2ff", 5, [0, 12, 3], 16, 5], ["#ffdcae", 7, [12, 2, 5], 5, 12], ["#6c3bff", 4, [-12, 1, -2], 6, 12], ["#ffffff", 9, [3, 6, 12], 3, 3], ["#1a0b33", 1, [0, -12, 0], 30, 30], ["#ff9a4a", 4, [-4, -3, -12], 12, 2]]);
    this.key = new THREE.DirectionalLight("#efe6ff", 2.6); this.key.position.set(9, 16, 12); this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.03;
    Object.assign(this.key.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 60 }); S.add(this.key, this.key.target);
    this.rim = new THREE.DirectionalLight("#7a4bff", 2); this.rim.position.set(-10, 5, -14); S.add(this.rim);
    this.burn = new THREE.PointLight("#ffb070", 0, 70, 1.1); S.add(this.burn);

    // marble with veins, engraved gold, strokes of light
    const veins = (m, k = 1) => { m.onBeforeCompile = (sh) => { sh.uniforms.uN = { value: N }; sh.vertexShader = "varying vec3 vL;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vL = position;");
      sh.fragmentShader = "varying vec3 vL; uniform sampler2D uN;\n" + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        vec4 n1 = texture2D(uN, vL.xy * .21 + vL.z * .13), n2 = texture2D(uN, vL.zy * .37 + n1.rg * .2); float vein = smoothstep(.06, .0, abs(n1.r * .6 + n2.g * .4 - .5)); diffuseColor.rgb *= mix(.72, 1.18, n2.b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .42, .68), vein * ${(0.5 * k).toFixed(2)});`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor *= mix(.7, 1.25, n1.a);"); }; return m; };
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1, ...o });
    this.M = { Stone: veins(std({ color: "#716c80", roughness: 0.6, metalness: 0.05 }), 0.6), Gold: std({ color: "#e0a24a", roughness: 0.3, metalness: 1, envMapIntensity: 1.25 }), Light: new THREE.MeshBasicMaterial({ color: new THREE.Color("#b58cff").multiplyScalar(1.7), toneMapped: false }),
      Feather: std({ color: "#b9b3c8", roughness: 0.8, side: THREE.DoubleSide, emissive: "#5a4a90", emissiveIntensity: 0.12 }), Cork: veins(std({ color: "#ecd9b4", roughness: 0.75 }), 0.2), Band: std({ color: "#6a2bff", roughness: 0.4, emissive: "#6a2bff", emissiveIntensity: 0.7 }) };
    const inst = (name, n) => res[name].map(({ g, mat }) => { const m = new THREE.InstancedMesh(g, this.M[mat], n); m.frustumCulled = false; m.castShadow = m.receiveShadow = mat !== "Light"; S.add(m); return m; });
    const solo = (name) => { const g = new THREE.Group(); for (const p of res[name]) { const m = new THREE.Mesh(p.g, this.M[p.mat]); m.castShadow = m.receiveShadow = p.mat !== "Light"; m.frustumCulled = false; g.add(m); } S.add(g); return g; };

    // arches: the row of gates the shuttle flies through, then a broken circle of them round the court. each stands on its own rock
    const put = (x, z, yaw, s, y, broken, gate) => ({ p: V(x, y, z), yaw, s, broken, gate, d: R(), ax: V(R() - 0.5, R() - 0.5, R() - 0.5).normalize() }), L = [];
    GATES.forEach((z, i) => L.push(put(Math.sin(i * 1.7) * 0.8, z, (i % 2 ? 0.05 : -0.05), 1.05, -9.2 + Math.sin(i * 2.1) * 0.35, i === 2 || i === 4, true)));
    for (let i = 0; i < 11; i++) { const a = (i + 0.5) / 11 * Math.PI * 2 + Math.PI / 2 + 0.28; if (Math.sin(a) > 0.93) continue; const r = 19 + (i % 3) * 1.4; L.push(put(Math.cos(a) * r, Math.sin(a) * r, Math.PI / 2 - a, 1.25 + (i % 2) * 0.35, -9.4 - (i % 3) * 0.7, i % 3 === 1, false)); }
    this.whole = L.filter((a) => !a.broken); this.cut = L.filter((a) => a.broken); this.archI = inst("Arch", this.whole.length); this.cutI = inst("ArchB", this.cut.length);
    // rocks: a foot under every arch, a belt of them all around, a few big ones near the camera's way
    this.rocks = [[], [], []]; const rock = (p, s, foot) => this.rocks[(R() * 3) | 0].push({ p, s, foot, d: R(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(foot ? 0 : R() * 6, R() * 6, foot ? 0 : R() * 6)), ax: V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), w: (R() - 0.5) * 0.5 });
    for (const a of L) for (const sx of [-1, 1]) rock(a.p.clone().add(V(sx * 2.5 * a.s, -1.35 * a.s, 0).applyAxisAngle(V(0, 1, 0), a.yaw)), V(1.75, 1.55, 1.6).multiplyScalar(a.s), true);
    for (let i = 0; i < 330; i++) { const a = R() * 6.283, r = 12 + R() ** 0.8 * 34, s = 0.12 + R() ** 4 * 2.6; rock(V(Math.cos(a) * r, -11 - R() * 9 + (r > 30 ? R() * 26 : 0), Math.sin(a) * r), V(s, s, s), false); }
    for (let i = 0; i < 120; i++) { const sx = i % 2 ? 1 : -1, s = 0.08 + R() ** 3 * 1.5; rock(V(sx * (5 + R() * 14), -14 + R() * 18, 14 + R() * 62), V(s, s, s), false); }
    this.rockI = this.rocks.map((l, i) => inst("Rock" + (i + 1), l.length)[0]);

    // the court: every chunk knows its centre, so the vertex shader can break it up and send it down the spiral
    const cu = this.cu = { uFall: { value: 0 }, uLine: { value: 0 }, uCrack: { value: 0 }, uWave: { value: 9 } };
    const cm = std({ color: "#2c2740", roughness: 0.5, metalness: 0.2, envMapIntensity: 1.1 }); cm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, cu, { uN: { value: N } });
      sh.vertexShader = `attribute vec2 uv1; uniform float uFall; varying vec3 vL; varying float vTop, vK; ${SPIRAL}
        float kOf(){ vec2 c = (uv - .5) * 24.0; return clamp((uFall - length(c) * .10 - uv1.x * .55) / 2.5, 0.0, 1.0); } mat3 rOf(float k){ return turn(normalize(vec3(uv1.x - .5, fract(uv1.x * 7.3) - .5, fract(uv1.x * 13.7) - .5)), k * (5.0 + uv1.x * 7.0)); }\n` +
        sh.vertexShader.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n objectNormal = rOf(kOf()) * objectNormal;")
          .replace("#include <begin_vertex>", `float k = kOf(); vec3 c = vec3((uv.x - .5) * 24.0, 0.0, (uv.y - .5) * 24.0); float shake = smoothstep(0.0, .5, uFall) * (1.0 - step(.001, k)) * .03 * sin(uFall * 50.0 + uv1.x * 40.0);
            vec3 at = k > 0.0 ? spiral(c + vec3(0.0, ${FLOOR.toFixed(1)}, 0.0), k) - vec3(0.0, ${FLOOR.toFixed(1)}, 0.0) : c + vec3(0.0, shake, 0.0); vec3 transformed = rOf(k) * (position - c) * (1.0 - .9 * smoothstep(.55, 1.0, k)) + at; vL = position; vTop = 1.0 - uv1.y; vK = k;`);
      sh.fragmentShader = `varying vec3 vL; varying float vTop, vK; uniform sampler2D uN; uniform float uLine, uCrack, uWave;
        float bar(vec2 p, vec2 a, vec2 b){ vec2 d = max(a - p, p - b); return max(d.x, d.y); }
        float lines(vec2 p){ vec2 q = abs(p); float w = .035, hl = 6.4, hw = 2.95, sw = 2.5, sv = 1.9, lb = 5.65, d = 9.0;
          if (q.x < hl + w && q.y < hw + w) { d = min(d, abs(q.x - hl)); d = min(d, abs(q.y - hw)); d = min(d, abs(q.y - sw)); d = min(d, abs(q.x - sv)); d = min(d, abs(q.x - lb)); if (q.x > sv) d = min(d, q.y); d = min(d, q.x + .012); } return d; }\n` +
        sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
          vec4 n1 = texture2D(uN, vL.xz * .17), n2 = texture2D(uN, vL.zx * .43 + n1.rg * .25); float vein = smoothstep(.05, .0, abs(n1.r * .6 + n2.g * .4 - .5)); diffuseColor.rgb *= mix(.6, 1.35, n2.b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .30, .62), vein * .55);
          float top = step(.97, vTop); vec2 g = abs(fract(vL.xz / 1.2) - .5); float inlay = smoothstep(.488, .496, max(g.x, g.y)) * top; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85, .58, .22), inlay * .8);`)
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 1.0, inlay);")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float rr = length(vL.xz), ld = lines(vL.xz), on = smoothstep(uLine * 9.0, uLine * 9.0 - .8, rr) * top; totalEmissiveRadiance += on * (smoothstep(.045, .025, ld) * vec3(1.0, .72, .36) * 2.6 + exp(-ld * 9.0) * vec3(.5, .22, 1.0) * .30);
          float wv = exp(-abs(rr - uWave) * 5.0) * top; totalEmissiveRadiance += wv * vec3(.8, .55, 1.0) * 1.5 * smoothstep(8.0, 2.0, uWave); float edge = smoothstep(.0, .3, vTop) * smoothstep(1.0, .75, vTop); totalEmissiveRadiance += edge * uCrack * vec3(1.0, .34, .10) * 1.7;`); };
    this.court = new THREE.Mesh(res.Court[0].g, cm); this.court.position.y = FLOOR; this.court.frustumCulled = false; this.court.receiveShadow = true; S.add(this.court);

    this.rings = [["Ring1", [0.5, 0, 0.35], 0.22, 0.55], ["Ring2", [-0.75, 0, 0.5], -0.16, 0.3], ["Ring3", [0.2, 0, -0.62], 0.1, 0]].map(([n, rot, w, d]) => ({ o: solo(n), rot, w, d }));
    this.sh = solo("Shuttle"); this.shGlow = dots(1, () => [0, 0, 0, 3.2, "#8a5cff"], 0); S.add(this.shGlow);
    // dust: along the way in, and a whirl round the hole
    this.dust = dots(1500, () => { const z = -20 + R() * 100, a = R() * 6.283, r = 1 + R() ** 0.7 * 16; return [Math.cos(a) * r, -5 + Math.sin(a) * r * 0.7, z, 0.02 + R() * 0.05, R() < 0.3 ? "#ffcf9a" : "#a98bff"]; }, 0.7); S.add(this.dust);
    this.swN = 2600; this.sw = []; for (let i = 0; i < this.swN; i++) this.sw.push({ s: V((R() - 0.5) * 34, -9 + R() * 14, (R() - 0.5) * 34), d: R() * 4.6, v: 0.8 + R() * 0.7 });
    this.swirl = dots(this.swN, () => [0, -999, 0, 0.03 + R() ** 3 * 0.12, ["#ffb35a", "#ff7a4a", "#c08bff", "#fff0d8"][(R() * 4) | 0]], 1.3); S.add(this.swirl);
    // the hero's sparks, and streaks for the way back out
    this.spk = []; for (let i = 0; i < 260; i++) this.spk.push({ a: R() * 6.283, r: 0.9 + R() * 3.4, y: (R() - 0.5) * 4.6, s: 0.3 + R(), p: R() * 6.283 });
    this.sparks = dots(260, () => [0, -999, 0, 0.025 + R() ** 3 * 0.09, R() < 0.5 ? "#ffd9a0" : "#c9a2ff"], 1.2); this.hero.add(this.sparks); this.hero.position.set(0, 0, 10);
    this.hKey = new THREE.DirectionalLight("#ffffff", 0); this.hKey.position.set(3, 4, 20); this.hKey.target = this.hero; S.add(this.hKey);
    this.pullT = { value: 0 };
  }

  // where the shuttle is
  shuttleAt(t) {
    if (t < T.go) return V(Math.sin(t * 0.7) * 0.06, -5 + Math.sin(t * 0.9) * 0.05, 70);
    const u = (t - T.go) / (T.land - T.go), k = u ** 1.35 * (2 - u ** 1.35) * 0.35 + 0.65 * u ** 1.6, z = 70 * (1 - k);
    return V(Math.sin(z * 0.11) * 0.9 * seg(z, 0, 14) * seg(70 - z, 0, 10), mix(-5 + Math.sin((70 - z) * 0.16) * 0.7, FLOOR + 0.16, 1 - seg(z, 0, 20)) + Math.sin(Math.PI * lin(20 - z, 0, 20)) * 2.2, z);
  }

  frame(t, dt) {
    const h = this.hole.u, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1), hero = t >= T.flash;
    const grow = seg(t, T.open, T.open + 1.5), fall = t - T.fall;
    h.uMass.value = hero ? 1 : Math.min(1, grow * (1 + 0.12 * Math.sin((t - T.open) * 22) * Math.exp(-(t - T.open) * 2.4))); h.uReach.value = hero ? 11 : 2.8 + 8.2 * seg(t, T.open + 0.8, T.fall + 1.4); h.uDisk.value = hero ? 0.7 : 1.1 * seg(t, T.open + 0.6, T.fall + 0.8);
    h.uSkyK.value = 1.35; h.uStars.value = 1; h.uSpin.value = hero ? 9 : 0; h.uTurn.value = 0.12;

    // ---- scenery
    const gone = (d, v = 2.6) => lin(fall - d, 0, v), at = V();
    // once it all starts to turn, the arches part for the camera: none may cross between it and the hole
    const cp = this.camera.position, far = cp.length(), dir = cp.clone().multiplyScalar(-1 / Math.max(far, 0.01)), off = V(), part = seg(t, T.crack - 0.7, T.crack + 0.3);
    const clear = (p) => { if (!part) return; off.copy(p).sub(cp); const along = off.dot(dir), w = seg(along, -20, -9) * (1 - seg(along, far - 13, far - 5)); if (w <= 0) return; off.addScaledVector(dir, -along).setY(0); const d = Math.max(0.01, off.length()), R = 13 + Math.max(0, along) * 0.75; if (d < R) p.addScaledVector(off, ((R - d) * w * part) / d); };
    const place = (list, meshes, size) => { list.forEach((a, i) => { const k = t >= T.dark ? 1 : gone(a.gate ? 0.1 + a.p.z * 0.02 : 0.5 + a.d * 1.3, 2.4), s = a.s * (1 - 0.88 * ease(lin(k, 0.5, 1))); q.setFromAxisAngle(V(0, 1, 0), a.yaw); if (k > 0) q.premultiply(new THREE.Quaternion().setFromAxisAngle(a.ax, k * k * 9)); if (k > 0) spiral(a.p, k, at); else at.copy(a.p).y += Math.sin(t * 0.5 + a.d * 9) * 0.06; clear(at); m4.compose(at, q, one.clone().multiplyScalar(k >= 1 ? 0 : s)); for (const m of meshes) m.setMatrixAt(i, m4); }); for (const m of meshes) m.instanceMatrix.needsUpdate = true; };
    const scene = t < T.dark; for (const o of [...this.archI, ...this.cutI, ...this.rockI, this.court, this.dust]) o.visible = scene;
    if (scene) {
      place(this.whole, this.archI); place(this.cut, this.cutI);
      this.rocks.forEach((l, i) => { const I = this.rockI[i]; l.forEach((r, j) => { const k = gone(0.15 + r.d * 2.0, 2.2); q.setFromAxisAngle(r.ax, r.foot && k <= 0 ? 0 : r.w * t + k * 8).multiply(r.q); if (k > 0) spiral(r.p, k, at); else at.copy(r.p); m4.compose(at, q, r.s.clone().multiplyScalar(k >= 1 ? 0 : 1 - 0.85 * ease(lin(k, 0.5, 1)))); I.setMatrixAt(j, m4); }); I.instanceMatrix.needsUpdate = true; });
      this.cu.uFall.value = Math.max(0, t - T.crack - 0.35); this.cu.uLine.value = seg(t, T.land, T.land + 1.2) * 1.0; this.cu.uCrack.value = seg(t, T.crack - 0.5, T.crack + 0.2); this.cu.uWave.value = t < T.land ? 99 : (t - T.land) * 5.2;
      this.dust.material.uniforms.uO.value = 0.8 * seg(t, T.wake, T.wake + 1) * (1 - seg(t, T.fall + 1, T.dive));
    }
    for (const r of this.rings) {
      const k = gone(1.1 + r.d * 1.6, 2.0), sp = t * r.w + seg(t, T.open, T.dive) * 5 * (t - T.open) * r.w; r.o.visible = scene && k < 1; if (!r.o.visible) continue;
      r.o.rotation.set(r.rot[0] * (1 - k * 0.7) + Math.sin(t * 0.3 + r.d * 9) * 0.05 + k * 2.4, 0, r.rot[2] * (1 - k * 0.7)); r.o.rotateY(sp); r.o.scale.setScalar(1 - 0.93 * ease(k)); r.o.position.y = -1.5 * (1 - k);
    }
    // ---- the shuttle
    const sp = this.shuttleAt(Math.min(t, T.land)), next = this.shuttleAt(Math.min(t, T.land) + 0.02), vel = next.clone().sub(sp), inK = lin(t, T.open + 1.2, T.open + 2.4), S = this.sh; S.visible = t < T.open + 2.4;
    if (S.visible) {
      if (t < T.go + 0.02) S.quaternion.setFromEuler(new THREE.Euler(1.15 + Math.sin(t * 0.5) * 0.12, t * 0.32, 0.5 + Math.sin(t * 0.43) * 0.1));
      else if (t < T.land) { const aim = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), vel.clone().normalize().negate()); const spin = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (t - T.go) * 7); S.quaternion.slerp(aim.multiply(spin), 1 - Math.exp(-dt * 7)); }
      else { const aim = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), t * 0.4); S.quaternion.slerp(aim, 1 - Math.exp(-dt * 9)); }
      if (inK > 0) { sp.lerp(V(0, 0, 0), ease(inK) ** 1.5); S.quaternion.setFromAxisAngle(V(0.3, 1, 0).normalize(), inK * 14); }
      S.position.copy(sp); S.scale.setScalar(0.9).multiply(V(1 - 0.7 * inK, 1 + inK * 2.2, 1 - 0.7 * inK)).multiplyScalar(1 - 0.8 * inK ** 3);
    }
    this.shGlow.visible = S.visible; this.shGlow.position.copy(sp); this.shGlow.material.uniforms.uO.value = 0.04 + 0.12 * seg(t, T.go, T.go + 1) * (1 - inK);
    // ---- light
    this.key.target.position.set(0, -6, t < T.out ? sp.z - 6 : 0); this.key.position.copy(this.key.target.position).add(V(9, 22, 12)); this.key.target.updateMatrixWorld();
    const wake = seg(t, T.wake, T.wake + 1.6); this.key.intensity = hero ? 0.8 : 2.6 * wake * (1 - 0.55 * grow); this.rim.intensity = hero ? 2.2 : 1.9 * wake; this.burn.intensity = (hero ? 40 : 75 * h.uDisk.value) * (t >= T.dark && !hero ? 0 : 1); this.hKey.intensity = hero ? 2.6 : 0; this.scene.environmentIntensity = hero ? 1 : 0.25 + 0.75 * wake;
    // ---- dust whirl
    this.swirl.visible = t > T.open && scene;
    if (this.swirl.visible) { const P = this.swirl.geometry.attributes.position; this.sw.forEach((d, i) => { const a = t - T.open - d.d; if (a < 0) return; const k = (a * d.v / 2.6) % 1; if (a * d.v / 2.6 > 2.2) { P.setXYZ(i, 0, -999, 0); return; } spiral(d.s, k, at); if (at.lengthSq() < 4.4) at.y = -999; P.setXYZ(i, at.x, at.y, at.z); }); P.needsUpdate = true; this.swirl.material.uniforms.uO.value = 1.3 * seg(t, T.open, T.fall); }

    // ---- camera
    let blur = 0; this.kick = Math.max(this.kick, t > T.crack && t < T.dive ? 0.05 : 0);
    if (t < T.go + 0.45) {                                                  // macro: round the shuttle
      const k = lin(t, 0, T.go + 0.45), a = 2.5 - k * 1.5, p = this.shuttleAt(T.go); this.shoot([p.x + Math.cos(a) * 1.75, p.y - 0.25 + k * 0.5, p.z + Math.sin(a) * 1.75], [p.x, p.y + 0.06, p.z], 38 - 5 * k, 0.18 - k * 0.2, 0.006);
    } else if (t < T.out + 0.5) {                                           // chase through the gates
      const k = seg(t, T.go + 0.45, T.out + 0.3), b = sp.clone(), side = Math.sin((t - T.go) * 1.9); blur = 0.05 * seg(t, T.go + 0.8, T.out - 0.4) * (1 - seg(t, T.out - 0.2, T.out + 0.4));
      this.shoot([b.x * 0.6 + side * 1.0 * (1 - k * 0.4), b.y + 0.9 - 1.1 * Math.sin(k * 3.1), b.z + mix(4.6, 3.6, k)], [b.x, b.y + 0.25, b.z - 7], 56 + 12 * Math.sin(k * 3.14), side * -0.16, 0.02);
    } else {
      const z0 = this.shuttleAt(T.out + 0.5).z + 3.6;
      if (t < T.dive - 0.4) {
        const r = track([[T.out + 0.5, [0.6, -5.2, z0, 0, -5.6, 0, 58, 0]], [T.out + 1.5, [9, 3.4, 23, 0, -4.4, 0, 50, 0.06]], [T.land, [6.4, -3.2, 12, 0, -5.8, 0, 42, 0.02]], [T.open - 0.2, [2.6, -6.2, 6.2, 0, -5.3, 0, 40, -0.02]], [T.open + 0.9, [0.4, -6.3, 8.4, 0, -1.4, 0, 56, 0]], [T.crack + 0.5, [-5, -3.4, 14.5, 0, -2.2, 0, 60, 0.08]],
          [T.fall + 0.9, [-25, 8.5, 17, 0, -1.4, 0, 50, 0.16]], [T.fall + 1.9, [-23, 10, -15, 0, -0.6, 0, 48, 0.24]], [T.dive - 0.4, [9, 5.2, -20, 0, 0, 0, 52, 0.32]]], t);
        this.shoot(r.slice(0, 3), r.slice(3, 6), r[6], r[7], 0.04); blur = 0.04 * seg(t, T.fall, T.fall + 1);
      } else if (t < T.dark) {                                              // round once more, low over the disc, and in
        const r = track([[T.dive - 0.4, [9, 5.2, -20, 0, 0, 0, 52, 0.32]], [T.dive + 0.35, [15.5, 2.0, -2, 0, 0, 0, 56, 0.3]], [T.dive + 1.0, [9.2, 1.0, 6.6, 0, 0, 0, 66, 0.16]], [T.dive + 1.6, [2.2, 0.75, 5.2, 0, 0, 0, 80, 0.04]], [T.dark, [0, 0.12, 1.25, 0, 0, 0, 96, 0]]], t);
        this.shoot(r.slice(0, 3), r.slice(3, 6), r[6], r[7], 0.02); blur = 0.10 * seg(t, T.dive + 0.6, T.dark - 0.2);
      } else if (!hero) {                                                   // the dark: a thin ring of light that beats
        let b = 0; for (const d of [0.35, 0.95, 1.5]) if (t > T.dark + d) b = Math.max(b, Math.exp(-(t - T.dark - d) * 6)); const c = seg(t, T.flash - 0.28, T.flash - 0.02);
        this.shoot([0, 9.5 + c * 26, 0.02], [0, 0, 0], 40 - b * 2.2, t * 0.2, 0); h.uSkyK.value = 0; h.uStars.value = 0; h.uReach.value = 3.15 + b * 0.5; h.uIn.value = 2.62; h.uDisk.value = (0.14 + b * 0.6) * seg(t, T.dark + 0.1, T.dark + 0.5);
      } else {                                                              // the racket, with the hole burning behind it
        h.uIn.value = 2.7; const k = seg(t, T.hero, T.card + 0.2), a = mix(-1.15, 0, k), d = mix(4.4, 6.5, k), yaw = this.narrow ? 0 : seg(t, T.card - 0.3, T.card + 0.8) * 0.185, p = [Math.sin(a) * d, mix(-1.0, 0.75, k), 10 + Math.cos(a) * d];
        const look = V(-p[0], 0.02 - p[1], 10 - p[2]).applyAxisAngle(V(0, 1, 0), -yaw); this.shoot(p, [p[0] + look.x, p[1] + look.y, p[2] + look.z], 48, 0.14 * (1 - k), 0.02);
      }
    }
    this.grade.uniforms.uBlur.value = blur; this.grade.uniforms.uFr.value = 0.0012 + blur * 0.05;

    // ---- hero
    this.hero.visible = hero;
    if (hero) {
      const ht = t - T.hero, ct = Math.max(0, t - T.card), inn = 1 - Math.exp(-Math.max(0, ht) * 4.5); this.heroTurn.rotation.y = (1 - inn) * 9 - 0.5 * (1 - seg(t, T.hero + 0.5, T.card)) + ct * (Math.PI * 2 / 8) * seg(ct, 0, 1.4); this.hero.position.set(0, Math.sin(ht * 1.2) * 0.05 + (this.narrow ? 0.9 : 0), 10 * inn); this.heroTurn.scale.setScalar(0.05 + 0.95 * inn);
      const P = this.sparks.geometry.attributes.position; this.spk.forEach((s, i) => { const a = s.a + ht * s.s * 0.5, r = s.r * (1 + 2.5 * Math.exp(-ht * 3)); P.setXYZ(i, Math.cos(a) * r, s.y + Math.sin(ht * s.s + s.p) * 0.2, Math.sin(a) * r * 0.6); }); P.needsUpdate = true;
    }
    const fl = t < T.flash ? 0 : t < T.flash + 0.1 ? (t - T.flash) / 0.1 : Math.exp(-(t - T.flash - 0.1) * 3.4); this.flash.style.opacity = fl.toFixed(3);
    this.blackout.style.opacity = String(Math.max(1 - seg(t, T.wake, T.wake + 1.2), seg(t, T.dark - 0.16, T.dark) * (1 - seg(t, T.dark + 0.06, T.dark + 0.12))));
    this.bloom.strength = (hero ? 0.26 : 0.34) + fl * 0.5;
  }

  sounds() {
    const s = sfx, at = (id, when, fn) => this.once(id, when, fn);
    at("wind", T.wake, () => s.hzWind(2.8)); at("go", T.go, () => { s.hzRise(1.8); s.hzWind(3.4); });
    GATES.forEach((z, i) => { if (this.gateT === undefined) this.gateT = []; if (!this.gateT[i]) { let a = T.go; while (a < T.land && this.shuttleAt(a).z > z - 3.5) a += 0.02; this.gateT[i] = a; } at("gate" + i, this.gateT[i], () => s.hzPass(i)); });
    at("out", T.out + 0.5, () => { s.hzChime(0); }); at("out2", T.out + 1.1, () => s.hzChime(1)); at("out3", T.out + 1.7, () => s.hzChime(2)); at("land", T.land, () => { s.hzTouch(); this.kick = 0.05; });
    at("open", T.open, () => { s.hzOpen(); this.kick = 0.16; }); at("crack", T.crack, () => { s.hzCrack(1); this.kick = 0.24; }); at("roar", T.fall - 0.2, () => s.hzRoar(5.0)); at("crack2", T.fall + 0.8, () => s.hzCrack(0.6)); at("dive", T.dive + 0.4, () => s.hzWind(1.6)); at("suck", T.dark - 0.75, () => s.hzSuck());
    [0.35, 0.95, 1.5].forEach((d, i) => at("beat" + i, T.dark + d, () => { s.hzBeat(i); this.kick = 0.03; }));
    at("flash", T.flash, () => { s.hzFlash(); this.kick = 0.2; }); at("hero", T.hero + 0.3, () => s.summon?.(7)); at("snap", T.snap, () => { s.hzThump(); this.kick = 0.1; });
  }
}
HorizonCine.prototype.T = T;
