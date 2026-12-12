// Awakening domains (owner's ask: "the map changes into something themed"): when someone awakens, a sphere grows out of them
// and swallows the arena; inside it the island / city is hidden and replaced by a themed world (sky dome, floor, fog, drifting
// particles) until their awakening ends, then it shrinks away. Only the court surface, lines and net stay.
// THEME = look per world; DOMAIN_OF = which world each technique (AWAKEN key) opens.
import * as THREE from "three";
import { buildProps } from "./domainprops.js";
import { fxK } from "./gfx.js";

// top / bot: sky gradient, floor / floor2: floor colors, pat: sky + floor pattern (0 none, 1 rays, 2 grid, 3 rings, 4 stripes, 5 cracks)
// part: particle kind, pc: particle color, n: particle count, fog: fog color
export const THEME = {
  mahoraga: { top: "#000000", bot: "#16161c", floor: "#030305", floor2: "#e8dcb8", pat: 3, part: "ash", pc: "#f4f0e6", n: 560, fog: "#0a0a0e" },   // Mahoraga: shadow water, white mist
  void:     { top: "#05030f", bot: "#3a2a8a", floor: "#0a0820", floor2: "#5a7dff", pat: 3, part: "stars", pc: "#ffffff", n: 900, fog: "#140c34" },
  shrine:   { top: "#0a0000", bot: "#5a0a10", floor: "#3a0408", floor2: "#c8102e", pat: 0, part: "slashes", pc: "#ff4a5a", n: 220, fog: "#2a0306" },
  court:    { top: "#020202", bot: "#141008", floor: "#2a1a10", floor2: "#e8c35a", pat: 0, part: "motes", pc: "#ffd77a", n: 160, fog: "#0c0a06" },
  circus:   { top: "#2a0630", bot: "#ff5fb4", floor: "#1c0420", floor2: "#ff9fd8", pat: 4, part: "cards", pc: "#ffd0ec", n: 160, fog: "#4a0f48" },
  cyber:    { top: "#020a06", bot: "#0f4a2a", floor: "#03100a", floor2: "#3dff8a", pat: 2, part: "sparks", pc: "#7dffb8", n: 400, fog: "#06261a" },
  ice:      { top: "#cfefff", bot: "#5fb8e8", floor: "#e8f8ff", floor2: "#8fd8ff", pat: 5, part: "snow", pc: "#ffffff", n: 700, fog: "#bfe6ff" },
  ocean:    { top: "#021a3a", bot: "#1a8ac8", floor: "#06305a", floor2: "#5ad1ff", pat: 3, part: "bubbles", pc: "#bdf2ff", n: 360, fog: "#0a4070" },
  moon:     { top: "#000000", bot: "#1a1a2a", floor: "#08080c", floor2: "#c9d6ff", pat: 1, part: "ash", pc: "#cfd8ff", n: 300, fog: "#0c0c18", moon: "#f2f4ff" },
  storm:    { top: "#120e02", bot: "#5a4a10", floor: "#14100a", floor2: "#ffe94d", pat: 5, part: "sparks", pc: "#fff27a", n: 380, fog: "#2a2208" },
  fire:     { top: "#1a0400", bot: "#d8400a", floor: "#200602", floor2: "#ff7a3d", pat: 5, part: "embers", pc: "#ffb35a", n: 600, fog: "#4a1004" },
  forest:   { top: "#04140a", bot: "#2f7a3e", floor: "#0a2010", floor2: "#7dff9a", pat: 3, part: "leaves", pc: "#a6ff8a", n: 320, fog: "#0e3418" },
  wind:     { top: "#d8fff0", bot: "#5fd6a8", floor: "#e8fff6", floor2: "#9dffd0", pat: 4, part: "streaks", pc: "#ffffff", n: 260, fog: "#c8f8e4" },
  steam:    { top: "#2a1a10", bot: "#c86a3a", floor: "#3a2416", floor2: "#ffb35a", pat: 5, part: "steam", pc: "#ffe8d8", n: 260, fog: "#6a3a22" },
  stone:    { top: "#2a2824", bot: "#8a8070", floor: "#3a362e", floor2: "#e8dcc0", pat: 5, part: "ash", pc: "#d8d0c0", n: 220, fog: "#5a544a" },
  space:    { top: "#02000a", bot: "#4a1a8a", floor: "#0a0418", floor2: "#c77dff", pat: 3, part: "stars", pc: "#e8d0ff", n: 800, fog: "#1a0838" },
  abyss:    { top: "#000000", bot: "#2a0a3a", floor: "#06020a", floor2: "#9a7bff", pat: 1, part: "ash", pc: "#b89aff", n: 320, fog: "#12041c" },
  cartoon:  { top: "#ffffff", bot: "#e8e0ff", floor: "#ffffff", floor2: "#c9a2ff", pat: 1, part: "bubbles", pc: "#ffffff", n: 200, fog: "#f4f0ff", moon: "#ffffff" },
  blackflash: { top: "#000000", bot: "#300008", floor: "#050002", floor2: "#ff3355", pat: 5, part: "sparks", pc: "#ff2244", n: 420, fog: "#1a0004" },
  mirror:   { top: "#000000", bot: "#1c1a2a", floor: "#d8d2c4", floor2: "#ffffff", pat: 0, part: "butterflies", pc: "#8a63e0", n: 120, fog: "#2a2838", moon: "#f4f2ff" },
  namek:    { top: "#1a6a3a", bot: "#9dffb0", floor: "#2a5a6a", floor2: "#c77dff", pat: 3, part: "motes", pc: "#e8d0ff", n: 260, fog: "#5aa88a" },
  susanoo:  { top: "#0a0418", bot: "#5a2aa8", floor: "#120626", floor2: "#9a6aff", pat: 1, part: "embers", pc: "#c9a2ff", n: 500, fog: "#200c40" },
  timestop: { top: "#2a2a1a", bot: "#d8c86a", floor: "#2a2618", floor2: "#ffe86a", pat: 3, part: "motes", pc: "#fff6c8", n: 200, fog: "#6a6440", invert: true },
  compass:  { top: "#020818", bot: "#1a2a5a", floor: "#050a20", floor2: "#7a9aff", pat: 0, part: "snow", pc: "#c8d8ff", n: 300, fog: "#0c1640", moon: "#f2f4ff" },
  quake:    { top: "#f4f8ff", bot: "#7aa8d8", floor: "#1a5a8a", floor2: "#bfe6ff", pat: 3, part: "streaks", pc: "#e8f4ff", n: 260, fog: "#9ac0e8" },
  paths:    { top: "#02061a", bot: "#2a5a9a", floor: "#cbb48e", floor2: "#fff4c8", pat: 0, part: "motes", pc: "#bfe8ff", n: 420, fog: "#1a2a4a" },   // Founding Titan: the Paths
  // Edgerunners: three techniques, three worlds (owner: same series, still different domains)
  netspace: { top: "#00030a", bot: "#062a4a", floor: "#010812", floor2: "#00f0ff", pat: 2, part: "bits", pc: "#7ff8ff", n: 520, fog: "#04182c", moon: "#e8fbff" },   // Lucy: cyberspace, her moon
  rage:     { top: "#0a0000", bot: "#6a0808", floor: "#140404", floor2: "#ff3b3b", pat: 5, part: "embers", pc: "#ff5a3a", n: 520, fog: "#2a0404" },   // Maine: Berserk
  thriller: { top: "#12051c", bot: "#5a2a6a", floor: "#1a0c22", floor2: "#ff9ad5", pat: 3, part: "ash", pc: "#ffc4e6", n: 420, fog: "#2a1236", moon: "#ffe9f6" },   // Perona: Thriller Bark
  purgatory: { top: "#07020c", bot: "#4a0c3e", floor: "#0e0610", floor2: "#c23aa0", pat: 5, part: "slashes", pc: "#e07bff", n: 300, fog: "#1c0620", moon: "#ff2a3a" },   // Zoro: Asura's purgatory (owner, 2026-12-11: was the yellow storm world)
  ruins:    { top: "#1a1a1e", bot: "#6a6a70", floor: "#222226", floor2: "#9aa3ad", pat: 5, part: "ash", pc: "#c8c8d0", n: 500, fog: "#3a3a40" },
};
export const DOMAIN_OF = {
  asura: "purgatory", wheel: "mahoraga", blink: "moon", splitter: "moon", wall: "stone", armored: "stone", thunder: "storm", bolt: "storm", haki: "storm",
  mirage: "court", verdict: "court", meteor: "fire", flame: "fire", phantom: "abyss", demon: "abyss", anti: "abyss",
  cyclone: "wind", zephyr: "wind", rubber: "cartoon", spark: "blackflash", gravity: "space", portal: "space",
  flow: "ocean", valkyrie: "ocean", frost: "ice", domain: "void", infinity: "void", overclock: "cyber", bungee: "circus",
  shrine: "shrine", titan: "steam", colossal: "steam", thorns: "forest", hollow: "thriller",
  hypnosis: "mirror", deathbeam: "namek", susanoo: "susanoo", zawarudo: "timestop", compass: "compass", decay: "ruins", quake: "quake", rumbling: "paths", quickhack: "netspace", berserk: "rage",
};

// ---- particle sprites (canvas)
const sprites = {};
function sprite(kind) {
  if (sprites[kind]) return sprites[kind];
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  g.translate(32, 32); g.fillStyle = "#fff"; g.strokeStyle = "#fff";
  const glow = (r) => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
  if (kind === "stars") { glow(10); g.fillStyle = "#fff"; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 4 : 28; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }
  else if (kind === "snow") { g.lineWidth = 4; for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-24, 0); g.lineTo(24, 0); g.stroke(); } }
  else if (kind === "slashes" || kind === "streaks") { g.rotate(-0.7); g.fillRect(-30, -2, 60, kind === "slashes" ? 4 : 2); }
  else if (kind === "cards") { g.fillRect(-14, -20, 28, 40); g.globalCompositeOperation = "destination-out"; g.font = "bold 26px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("♠", 0, 2); }
  else if (kind === "bubbles") { g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.stroke(); g.beginPath(); g.arc(-8, -8, 5, 0, 7); g.fill(); }
  else if (kind === "leaves" || kind === "butterflies") {
    if (kind === "leaves") { g.rotate(0.6); g.beginPath(); g.ellipse(0, 0, 26, 11, 0, 0, 7); g.fill(); }
    else { for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 13, -6, 13, 16, s * 0.4, 0, 7); g.fill(); g.beginPath(); g.ellipse(s * 9, 12, 8, 10, s * 0.3, 0, 7); g.fill(); } }
  } else if (kind === "steam") glow(30);
  else if (kind === "bits") { glow(8); g.fillStyle = "#fff"; g.fillRect(-9, -9, 18, 18); g.clearRect(-5, -5, 10, 10); }
  else glow(kind === "embers" || kind === "sparks" ? 14 : 18);
  return (sprites[kind] = new THREE.CanvasTexture(c));
}
// how each kind moves: [vx, vy, vz, wobble] in m/s
const MOVE = {
  stars: [0, 0, 0, 0.15], snow: [0.3, -1.2, 0, 0.6], slashes: [3, -6, 1, 0], streaks: [9, 0, 2, 0.2], cards: [0.2, -0.5, 0, 1],
  bubbles: [0, 1, 0, 0.5], leaves: [0.8, -0.9, 0.3, 1.2], butterflies: [0.5, 0.2, 0.3, 1.5], embers: [0, 2, 0, 0.8], sparks: [0, 0, 0, 3],
  ash: [0.2, -0.4, 0.1, 0.4], bits: [0, 0.9, 0, 0.3], steam: [0, 1.4, 0, 0.6], motes: [0, 0.3, 0, 0.5],
};
const SIZE = { stars: 0.6, snow: 0.35, slashes: 1.8, streaks: 2.2, cards: 0.7, bubbles: 0.5, leaves: 0.5, butterflies: 0.6, embers: 0.3, sparks: 0.25, ash: 0.25, steam: 3, motes: 0.3, bits: 0.35 };

const SKY_VS = `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
// keep / seam: domain clash split. keep = 0 whole dome; +1 / -1 = only the side where world x is above / below seam (m)
const SKY_FS = `uniform vec3 top, bot, acc; uniform float pat, t, op, moon, keep, seam, rad; uniform vec3 moonC; varying vec3 vP;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  float wx = vP.x * rad;
  if (keep != 0.0 && keep * (wx - seam) < 0.0) discard;
  float h = vP.y; vec3 c = mix(bot, top, smoothstep(-0.2, 0.8, h));
  float a = atan(vP.z, vP.x), e = asin(clamp(h, -1.0, 1.0)), k = 0.0;
  if (pat > 0.5 && pat < 1.5) k = pow(max(0.0, sin(a * 18.0 + t * 0.3)), 24.0) * (1.0 - abs(h));
  else if (pat < 2.5 && pat > 1.5) k = (step(0.97, fract(a * 12.0)) + step(0.97, fract(e * 12.0 - t * 0.2))) * 0.7;
  else if (pat < 3.5 && pat > 2.5) k = pow(max(0.0, sin(e * 40.0 - t * 1.5)), 18.0) * 0.6;
  else if (pat < 4.5 && pat > 3.5) k = step(0.5, fract(a * 6.0 + e * 2.0 + t * 0.05)) * 0.18;
  else if (pat > 4.5) { vec2 g = floor(vec2(a * 30.0, e * 30.0)); k = step(0.985, hash(g)) * 0.9; }
  c += acc * k * 0.55;
  if (moon > 0.5) { vec3 md = normalize(vec3(-0.4, 0.45, -0.8)); float d = dot(vP, md); c = mix(c, moonC, smoothstep(0.985, 0.99, d)); c += moonC * pow(max(0.0, d), 60.0) * 0.4; }
  if (keep != 0.0) { float sd = abs(wx - seam); c += vec3(1.0, 0.95, 0.9) * (exp(-sd * 1.2) * 1.4 + step(0.97, hash(floor(vec2(vP.y * 40.0, t * 12.0)))) * exp(-sd * 0.4) * 0.8); }
  gl_FragColor = vec4(c, op);
}`;
const FLOOR_FS = `uniform vec3 f1, f2; uniform float pat, t, op, R, keep, seam; varying vec2 vU;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  if (keep != 0.0 && keep * (vU.x - seam) < 0.0) discard;
  float r = length(vU), a = atan(vU.y, vU.x), k = 0.0;
  if (pat > 0.5 && pat < 1.5) k = pow(max(0.0, sin(a * 16.0)), 30.0);
  else if (pat < 2.5 && pat > 1.5) k = step(0.94, fract(vU.x * 0.5)) + step(0.94, fract(vU.y * 0.5));
  else if (pat < 3.5 && pat > 2.5) k = pow(max(0.0, sin(r * 1.2 - t * 2.0)), 20.0);
  else if (pat < 4.5 && pat > 3.5) k = step(0.5, fract(a * 4.0 + r * 0.05)) * 0.35;
  else if (pat > 4.5) { vec2 g = floor(vU * 1.2); k = step(0.9, hash(g)) * 0.6 * step(0.4, fract(vU.x * 1.2 + hash(g.yx))); }
  vec3 c = mix(f1, f2, clamp(k, 0.0, 1.0) * 0.6) + f2 * 0.12 * (1.0 - smoothstep(0.0, R, r));
  if (keep != 0.0) c += vec3(1.0) * exp(-abs(vU.x - seam) * 2.5) * 1.2;
  gl_FragColor = vec4(c, op * (1.0 - smoothstep(R * 0.8, R, r)));
}`;

// Build a domain for `theme` centered at (x, z). Returns { update(dt), close(), done }. hide(true/false) hides the normal arena.
export function startDomain(scene, themeId, x, z, hide, ownerX = x) {
  const T = THEME[themeId] || THEME.void, R = 80;
  const group = new THREE.Group(); group.position.set(x, 0, z); scene.add(group);
  const acc = new THREE.Color(T.floor2);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: true, fog: false,
    uniforms: { top: { value: new THREE.Color(T.top) }, bot: { value: new THREE.Color(T.bot) }, acc: { value: acc }, pat: { value: T.pat }, t: { value: 0 }, op: { value: 0 },
      moon: { value: T.moon ? 1 : 0 }, moonC: { value: new THREE.Color(T.moon || "#fff") }, keep: { value: 0 }, seam: { value: 0 }, rad: { value: 1 } },
    vertexShader: SKY_VS, fragmentShader: SKY_FS }));
  sky.renderOrder = -10; sky.material.depthWrite = false; group.add(sky);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { f1: { value: new THREE.Color(T.floor) }, f2: { value: acc }, pat: { value: T.pat }, t: { value: 0 }, op: { value: 0 }, R: { value: R }, keep: { value: 0 }, seam: { value: 0 } },
    vertexShader: `varying vec2 vU; void main(){ vU = (modelMatrix * vec4(position,1.0)).xz - vec2(${x.toFixed(2)}, ${z.toFixed(2)}); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: FLOOR_FS }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.005; floor.renderOrder = -9; group.add(floor);
  // the set pieces of this world (domainprops.js), around the court centre, rising out of the ground
  const props = buildProps(themeId, ownerX); scene.add(props.group);
  // particles inside the dome (world space, around the court)
  const N = Math.round(T.n * fxK()), pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 70 - x; pos[i * 3 + 1] = Math.random() * 22; pos[i * 3 + 2] = (Math.random() - 0.5) * 50 - z; seed[i] = Math.random() * 100; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: SIZE[T.part] || 0.3, color: T.pc, map: sprite(T.part), transparent: true, opacity: 0,
    depthWrite: false, blending: T.part === "cards" || T.part === "butterflies" || T.part === "leaves" || T.part === "ash" ? THREE.NormalBlending : THREE.AdditiveBlending }));
  group.add(pts);
  let t = 0, closing = -1, hidden = false, shatterT = -1;
  let suck = -1, suckTo = null;
  const api = {
    done: false, theme: themeId, fog: T.fog, color: T.floor2,
    get ending() { return closing >= 0; },
    // domain clash: show only one side of the seam (keep +1 / -1), or the whole dome again (keep 0)
    split(keep, seam) { for (const m of [sky.material, floor.material]) { m.uniforms.keep.value = keep; m.uniforms.seam.value = seam; } props.split(keep, seam); },
    // lost a clash: the dome cracks and falls apart fast (flicker, then gone)
    shatter() { if (shatterT < 0) { shatterT = 0; closing = 0.5; } },
    // swallowed by Schwarzschild Throne's black hole (Event Horizon R5): the whole world spins, shrinks and falls into `to`
    swallow(to) { if (suck < 0 && !api.done) { suck = 0; suckTo = to.clone(); } },
    update(dt) {
      t += dt;
      if (suck >= 0) {
        suck += dt; const k = THREE.MathUtils.smoothstep(suck, 0, 1.5), e = k * k;
        for (const g of [group, props.group]) { g.position.lerpVectors(g.userData.p0 || (g.userData.p0 = g.position.clone()), suckTo, e); g.scale.setScalar(Math.max(0.001, 1 - e)); g.rotation.y += dt * (2 + 14 * k); }
        sky.material.uniforms.op.value = 1 - k * 0.6;
        if (suck > 1.5) return api.close(true);
        props.update(t, 1); return;
      }
      const grow = closing < 0 ? THREE.MathUtils.smoothstep(t, 0.2, 1.6) : 1 - THREE.MathUtils.smoothstep(closing, 0, 0.8);
      if (closing >= 0) { closing += dt; if (closing > 0.85) return api.close(true); }
      const r = 0.5 + grow * R;
      sky.scale.setScalar(r); floor.scale.setScalar(r); sky.material.uniforms.rad.value = r;
      if (shatterT >= 0) { shatterT += dt; const f = Math.sin(shatterT * 90) > 0 ? 1 : 0.2; sky.material.uniforms.op.value = f * (1 - shatterT * 2.5); }
      else sky.material.uniforms.op.value = Math.min(1, grow * 1.4);
      sky.material.uniforms.t.value = t;
      floor.material.uniforms.op.value = grow; floor.material.uniforms.t.value = t;
      pts.material.opacity = grow * 0.9;
      props.update(t, grow);
      // once the dome is past the arena, the normal world goes away (and comes back as it shrinks)
      const want = grow > 0.45;
      if (want !== hidden) { hidden = want; hide(want, api); }
      const M = MOVE[T.part] || MOVE.motes, a = pg.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const s = seed[i], w = M[3];
        a[i * 3] += (M[0] + Math.sin(t * 1.3 + s) * w) * dt; a[i * 3 + 1] += (M[1] + Math.cos(t * 1.1 + s * 2) * w * 0.4) * dt; a[i * 3 + 2] += (M[2] + Math.cos(t * 0.9 + s) * w) * dt;
        if (a[i * 3 + 1] < 0) a[i * 3 + 1] = 22; else if (a[i * 3 + 1] > 22) a[i * 3 + 1] = 0;
        if (a[i * 3] - (-x) > 40) a[i * 3] -= 75; else if (a[i * 3] - (-x) < -40) a[i * 3] += 75;
      }
      pg.attributes.position.needsUpdate = true;
    },
    end() { if (closing < 0) closing = 0; },   // shrink away (0.8 s)
    close(now) {
      if (api.done) return; api.done = true;
      if (hidden) hide(false, api);
      props.dispose();
      scene.remove(group); sky.geometry.dispose(); sky.material.dispose(); floor.geometry.dispose(); floor.material.dispose(); pg.dispose(); pts.material.dispose();
      void now;
    },
  };
  return api;
}
