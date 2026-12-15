// Event Horizon convene (owner, 2026-12-11): the Singular pull gets its own cinematic instead of the shrine cutscene. Inspired by the
// owner's three "Court Orrery" clips (Kling): a court of light floating in space, golden orbit rings stacked over it with shuttles
// riding them, a black hole opening in the middle and swallowing it all, an eclipse with the racket's outline, a white flash, then
// the racket. It always plays in full: Skip / Skip all never cut it (screens.js reveal), and it starts from 1.6 s of silent black.
// Ends on the name card: the letters of EVENT HORIZON orbit in, the last N stretches toward the hole and snaps back with a thump,
// the stat bars come in redshifted and wobbling and snap to white with it.
// Everything is driven by `this.t` (no CSS animations, no wall clock) so a recorder can step it frame by frame: `manual: true`
// turns off the built-in requestAnimationFrame loop and the caller calls step(dt).
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { makeRacket } from "./assets.js";
import { sfx } from "./sfx.js";
import { h } from "./ui.js";

// timeline (seconds)
const T = {
  black: 1.6,          // silent black screen
  streak: 1.8,         // a violet streak of light bends toward the middle; stars wake up
  court: 3.0,          // the court draws itself in light
  rings: 3.6,          // golden orbit rings rise and stack over the court, shuttles riding them
  open: 5.7,           // the black hole opens
  fall: 6.4,           // ...and swallows everything
  dark: 8.4,           // eclipse: darkness, the racket's oval outline in front of the hole, heartbeats
  flash: 9.9,          // white flash
  hero: 10.05,         // the racket
  card: 11.9,          // name card: letters orbit in
  stretch: 13.35,      // the last N stretches...
  snap: 13.75,         // ...and snaps back (thump), stats go white
  done: 14.3,          // rarity line + Continue
};
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const seg = (t, a, b) => ease((t - a) / (b - a));
const lin = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const add = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });

function canvasTex(size, draw) {
  const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const dotTex = () => canvasTex(64, (g, S) => { const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.6)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, S, S); });
// accretion disk: white-hot inner edge -> gold -> rose -> violet, with dark lanes so the spin reads
const diskTex = () => canvasTex(512, (g, S) => {
  const C = S / 2, gr = g.createRadialGradient(C, C, C * 0.3, C, C, C);
  gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.04, "rgba(255,252,235,1)"); gr.addColorStop(0.2, "rgba(255,200,110,1)");
  gr.addColorStop(0.45, "rgba(255,105,150,.85)"); gr.addColorStop(0.72, "rgba(160,80,255,.5)"); gr.addColorStop(1, "rgba(60,20,140,0)");
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = C * (0.35 + Math.random() * 0.6); g.strokeStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.45})`; g.lineWidth = 1 + Math.random() * 4; g.beginPath(); g.arc(C, C, r, a, a + 0.4 + Math.random() * 1.6); g.stroke(); }
});
// thin bright ring (photon ring / lensed halo), billboarded
const ringTex = (inner, outer, col) => canvasTex(512, (g, S) => {
  const C = S / 2, gr = g.createRadialGradient(C, C, 0, C, C, C);
  gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(Math.max(0, inner - 0.04), "rgba(0,0,0,0)"); gr.addColorStop(inner, col); gr.addColorStop(outer, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
});
// eclipse corona: soft glow + uneven streaks
const coronaTex = () => canvasTex(512, (g, S) => {
  const C = S / 2, gr = g.createRadialGradient(C, C, C * 0.28, C, C, C);
  gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.02, "rgba(255,255,255,1)"); gr.addColorStop(0.12, "rgba(220,170,255,.75)"); gr.addColorStop(0.45, "rgba(120,50,220,.25)"); gr.addColorStop(1, "rgba(40,0,90,0)");
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 140; i++) {
    const a = Math.random() * 6.28, r0 = C * 0.3, r1 = C * (0.45 + Math.random() * 0.5);
    const l = g.createLinearGradient(C + Math.cos(a) * r0, C + Math.sin(a) * r0, C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    l.addColorStop(0, "rgba(255,240,255,.35)"); l.addColorStop(1, "rgba(160,90,255,0)");
    g.strokeStyle = l; g.lineWidth = 0.6 + Math.random() * 2; g.beginPath(); g.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0); g.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1); g.stroke();
  }
  g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.beginPath(); g.arc(C, C, C * 0.29, 0, 6.29); g.fill();
});
// nebula backdrop: violet and teal clouds
const nebulaTex = () => canvasTex(1024, (g, S) => {
  g.fillStyle = "#000"; g.fillRect(0, 0, S, S);
  const blob = (x, y, r, c) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, S, S); };
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 26; i++) blob(Math.random() * S, S * (0.25 + Math.random() * 0.5), 60 + Math.random() * 220, i % 3 ? `rgba(${90 + Math.random() * 60},30,${160 + Math.random() * 80},.16)` : "rgba(20,140,150,.12)");
});
// a court floor: faint grid + glowing teal lines (the lines are drawn as meshes on top so they can draw in)
const gridTex = () => canvasTex(512, (g, S) => {
  g.fillStyle = "rgba(10,40,48,.55)"; g.fillRect(0, 0, S, S);
  g.strokeStyle = "rgba(90,255,230,.12)"; g.lineWidth = 1;
  for (let i = 0; i <= 16; i++) { const p = (i / 16) * S; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke(); }
});

function makeShuttle() {
  const s = new THREE.Group();
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.045, 0.3, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xf4f1ff, transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
  skirt.position.y = 0.17;
  const cork = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe9b8 }));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), add(0x9fe8ff, 0.08));
  glow.position.y = 0.1; s.add(skirt, cork, glow); return s;
}

// the O's of HORIZON are small black holes (owner, like the arrow I's of CUPIDIUM): shadow, bright ring with a hot spot running round it (.hzo-s,
// turned by cardStep), the disc as a tilted line of light passing in front. Colors: --o1 ring, --o2 outer glow (style.css)
const holeO = () => { const e = h("span", { class: "hzo", "aria-hidden": "true" }); e.innerHTML = `<svg viewBox="0 0 100 100"><defs>
  <radialGradient id="hzoG"><stop offset=".56" stop-color="var(--o2)" stop-opacity=".95"/><stop offset="1" stop-color="var(--o2)" stop-opacity="0"/></radialGradient>
  <linearGradient id="hzoD"><stop offset="0" stop-color="var(--o2)" stop-opacity="0"/><stop offset=".24" stop-color="var(--o1)"/><stop offset=".5" stop-color="#fff"/><stop offset=".76" stop-color="var(--o1)"/><stop offset="1" stop-color="var(--o2)" stop-opacity="0"/></linearGradient></defs>
  <linearGradient id="hzoR" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="var(--o1)"/></linearGradient>
  <circle cx="50" cy="50" r="52" fill="url(#hzoG)"/><circle cx="50" cy="50" r="36" fill="#000" stroke="url(#hzoR)" stroke-width="10"/>
  <g class="hzo-s"><path d="M50 14A36 36 0 0 1 81 32" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/></g>
  <path d="M-30 57Q22 53 50 53Q78 53 130 57Q78 63 50 63Q22 63 -30 57Z" fill="url(#hzoD)" transform="rotate(-5 50 50)"/></svg>`; return e; };

export class HorizonConvene {
  constructor({ racketId = "horizon", card, onDone, manual = false } = {}) {
    this.t = 0; this.card = card; this.onDone = onDone; this.manual = manual; this.events = new Set();
    this.el = h("div", { class: "hzc" });
    this.canvas = h("canvas", { class: "hzc-cv" });
    this.flash = h("div", { class: "hzc-flash" });
    this.blackout = h("div", { class: "hzc-black" });
    this.ui = h("div", { class: "hzc-ui" });
    this.el.append(this.canvas, this.flash, this.ui, this.blackout);
    document.body.append(this.el);

    const R = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setClearColor(0x000000, 1);
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
    const S = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.05, 400);
    this.composer = new EffectComposer(R);
    this.composer.addPass(new RenderPass(S, this.camera));
    this.composer.addPass((this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.3, 0.4)));
    this.composer.addPass(new OutputPass());
    this.build(racketId);
    this.resize = this.resize.bind(this); addEventListener("resize", this.resize); this.resize();
    this.buildCard();
    if (!manual) { let last = performance.now(); const loop = (now) => { if (this.dead) return; this.step(Math.min(0.05, (now - last) / 1000)); last = now; this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
  }

  build(racketId) {
    const S = this.scene, dot = dotTex();
    // nebula + stars
    this.neb = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), new THREE.MeshBasicMaterial({ map: nebulaTex(), side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false }));
    S.add(this.neb);
    const N = 2600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = 60 + Math.random() * 90, q = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * q * r, u * r, Math.sin(a) * q * r], i * 3);
      const k = Math.random(), c = k < 0.15 ? [1, 0.8, 0.6] : k < 0.35 ? [0.75, 0.7, 1] : [1, 1, 1], b = 0.4 + Math.random() * 0.6;
      col.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); sg.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.6, map: dot, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    S.add(this.stars);

    // the opening streak: a curve of glowing dots that bends into the middle
    this.streakN = 140;
    const stg = new THREE.BufferGeometry(); stg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.streakN * 3), 3));
    const sc = new Float32Array(this.streakN * 3); for (let i = 0; i < this.streakN; i++) { const k = i / (this.streakN - 1); sc.set([0.75 + k * 0.25, 0.45 + k * 0.4, 1], i * 3); }
    stg.setAttribute("color", new THREE.BufferAttribute(sc, 3));
    this.streak = new THREE.Points(stg, new THREE.PointsMaterial({ size: 0.5, map: dot, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    S.add(this.streak);
    this.pin = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xd9b8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    S.add(this.pin);

    // the court of light (half scale), below the hole
    const court = this.court = new THREE.Group(); court.position.y = -3.2; S.add(court);
    const L = 6.7, W = 3.05;
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(L + 1.4, W + 1.2), new THREE.MeshBasicMaterial({ map: gridTex(), transparent: true, opacity: 0, depthWrite: false }));
    this.floor.rotation.x = -Math.PI / 2; court.add(this.floor);
    const lineM = add(0x6ffff0, 1);
    this.lines = [];
    const line = (x0, z0, x1, z1, d) => {   // a line that draws itself from its start (scale along its length)
      const len = Math.hypot(x1 - x0, z1 - z0), g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.02, 0.035), lineM);
      m.position.x = len / 2; g.add(m); g.position.set(x0, 0.01, z0); g.rotation.y = -Math.atan2(z1 - z0, x1 - x0); g.scale.x = 0.0001;
      court.add(g); this.lines.push({ g, d });
    };
    const hl = L / 2, hw = W / 2, sw = W / 2 - 0.23, sv = 0.99, lb = hl - 0.38;
    line(-hl, -hw, hl, -hw, 0); line(hl, hw, -hl, hw, 0); line(-hl, hw, -hl, -hw, 0.15); line(hl, -hw, hl, hw, 0.15);
    line(-hl, -sw, hl, -sw, 0.3); line(hl, sw, -hl, sw, 0.3);
    line(-sv, -hw, -sv, hw, 0.45); line(sv, hw, sv, -hw, 0.45); line(-lb, -hw, -lb, hw, 0.55); line(lb, hw, lb, -hw, 0.55);
    line(-hl, 0, -sv, 0, 0.65); line(hl, 0, sv, 0, 0.65);
    // net: two posts + a glowing tape + a faint mesh
    this.net = new THREE.Group(); court.add(this.net);
    const post = new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8);
    for (const z of [-hw - 0.1, hw + 0.1]) { const p = new THREE.Mesh(post, add(0xbff8ff, 0.9)); p.position.set(0, 0.39, z); this.net.add(p); }
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, W + 0.2), add(0xffffff, 1)); tape.position.y = 0.76; this.net.add(tape);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.2, 0.36), add(0x6ffff0, 0.12)); mesh.rotation.y = Math.PI / 2; mesh.position.y = 0.56; this.net.add(mesh);
    this.net.scale.y = 0.0001;

    // the orrery: golden rings stacked over the court, each with shuttles riding it
    this.rings = [];
    const RING = [[2.1, 0.35, 0.2, 1], [2.9, -0.5, 0.9, 2], [3.6, 0.22, 2.1, 1], [4.3, -0.18, 3.4, 2], [5.0, 0.12, 4.6, 1]];
    RING.forEach(([r, tilt, yaw, ns], i) => {
      const g = new THREE.Group(); S.add(g);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 160), add(0xffcf6b, 0.95));
      const halo = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 8, 160), add(0xff9d3a, 0.18));
      ring.rotation.x = halo.rotation.x = Math.PI / 2;
      // tick marks like an astrolabe
      const ticks = new THREE.Group();
      for (let k = 0; k < 24; k++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, k % 6 ? 0.12 : 0.26), add(0xffe7a8, 0.8)); const a = (k / 24) * 6.283; tk.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); tk.rotation.y = -a; ticks.add(tk); }
      g.add(ring, halo, ticks);
      const shuttles = [];
      for (let k = 0; k < ns; k++) { const s = makeShuttle(); g.add(s); shuttles.push({ s, a: (k / ns) * 6.283 + i }); }
      this.rings.push({ g, r, tilt, yaw, y: -2.6 + i * 0.62, spin: (i % 2 ? -1 : 1) * (0.5 + i * 0.12), shuttles, ticks, d: i * 0.22, ring, halo });
      g.visible = false;
    });

    // the black hole: void + photon ring + accretion disk (near edge-on) + the lensed halo behind it
    const bh = this.bh = new THREE.Group(); S.add(bh); bh.scale.setScalar(0.0001);
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 40, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    this.disk = new THREE.Mesh(new THREE.RingGeometry(1.15, 3.4, 96, 1), new THREE.MeshBasicMaterial({ map: diskTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    this.disk.rotation.x = -Math.PI / 2 + 0.2;
    this.photon = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: ringTex(0.66, 0.74, "rgba(255,245,225,1)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.lens = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), new THREE.MeshBasicMaterial({ map: ringTex(0.34, 0.6, "rgba(255,170,120,.75)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.lens.renderOrder = -1;
    bh.add(this.lens, this.disk, this.core, this.photon);

    // infall: dust spiraling into the hole
    const D = this.dustN = 1600, dp = new Float32Array(D * 3), dc = new Float32Array(D * 3);
    this.dust = [];
    for (let i = 0; i < D; i++) {
      const k = Math.random();
      this.dust.push({ r: 2 + Math.random() * 7, a: Math.random() * 6.283, y: (Math.random() - 0.5) * 3 - 1, w: 0.4 + Math.random() * 1.2, born: T.fall - 0.4 + Math.random() * 1.6 });
      const c = k < 0.5 ? [1, 0.75, 0.4] : k < 0.8 ? [0.75, 0.5, 1] : [0.45, 1, 0.95]; dc.set(c, i * 3);
    }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3)); dg.setAttribute("color", new THREE.BufferAttribute(dc, 3));
    this.dustPts = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.09, map: dot, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    S.add(this.dustPts);

    // eclipse: the racket's oval outline in front of the hole + corona
    this.eclipse = new THREE.Group(); S.add(this.eclipse); this.eclipse.visible = false;
    this.corona = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshBasicMaterial({ map: coronaTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    const ovalG = new THREE.TorusGeometry(1, 0.045, 10, 120); ovalG.scale(0.82, 1.06, 1);
    this.oval = new THREE.Mesh(ovalG, add(0xf2e6ff, 1));
    this.ovalGlow = new THREE.Mesh(ovalG.clone().scale(1.0, 1.0, 1), add(0xa45bff, 0.5)); this.ovalGlow.scale.setScalar(1.04);
    const throat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.3, 0.02), add(0xd9c2ff, 0.85)); throat.position.y = -1.7;
    // the moon of the eclipse: a black oval filling the racket outline (drawn after the corona so the middle stays dark)
    const moonG = new THREE.CircleGeometry(1, 64); moonG.scale(0.8, 1.04, 1);
    const moon = new THREE.Mesh(moonG, new THREE.MeshBasicMaterial({ color: 0x000000 })); moon.position.z = 0.01; moon.renderOrder = 2;
    this.oval.renderOrder = this.ovalGlow.renderOrder = 3;
    this.eclipse.add(this.corona, moon, this.ovalGlow, this.oval, throat);

    // lights for the racket (its frame is lit toon material): cool key from the front, violet rim from behind
    S.add(new THREE.HemisphereLight(0xe8dcff, 0x1a0830, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(2, 3, 6); S.add(key);
    const rim = new THREE.PointLight(0xc77dff, 30, 20, 1.5); rim.position.set(-2, 1, -3); S.add(rim);
    // the racket
    this.hero = new THREE.Group(); S.add(this.hero); this.hero.visible = false;
    const rk = makeRacket(racketId); rk.scale.setScalar(4.4); rk.position.y = -2.05;
    this.heroRk = rk; this.hero.add(rk);
    this.heroDisk = new THREE.Mesh(new THREE.RingGeometry(1.4, 5.2, 96, 1), new THREE.MeshBasicMaterial({ map: diskTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    this.heroDisk.position.z = -2.5; this.hero.add(this.heroDisk);
    this.heroHalo = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: coronaTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.heroHalo.position.z = -3; this.hero.add(this.heroHalo);
    const SP = 220, spp = new Float32Array(SP * 3); this.spark = [];
    for (let i = 0; i < SP; i++) this.spark.push({ a: Math.random() * 6.283, r: 1.2 + Math.random() * 3.2, y: (Math.random() - 0.5) * 4.5, s: 0.3 + Math.random(), ph: Math.random() * 6.283 });
    const spg = new THREE.BufferGeometry(); spg.setAttribute("position", new THREE.BufferAttribute(spp, 3));
    this.sparkPts = new THREE.Points(spg, new THREE.PointsMaterial({ size: 0.12, map: dot, color: 0xe6d0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.hero.add(this.sparkPts);
  }

  // name card (DOM, positioned by step(); no CSS animations so recordings are exact)
  buildCard() {
    const c = this.card || {};
    this.letters = [...(c.name || "EVENT HORIZON")].map((ch, i) => h("span", { class: "hzc-l" + (ch === " " ? " sp" : "") }, ch === " " ? " " : ch === "O" ? holeO() : ch));
    this.nameEl = h("div", { class: "hzc-name", "aria-label": "Event Horizon" }, ...this.letters); this.spinO = [...this.nameEl.querySelectorAll(".hzo-s")];
    this.statsEl = h("div", { class: "hzc-stats" }, c.stats || "");
    this.rarEl = h("div", { class: "hzc-rar" }, c.badge || "", h("div", { class: "hzc-odds" }, c.sub || "1 in 137,500"), c.status || "");
    this.btn = h("button", { class: "btn hot hzc-go", onclick: () => this.close() }, c.button || "Continue");
    this.cardEl = h("div", { class: "hzc-card" }, this.nameEl, this.statsEl, this.rarEl, this.btn);
    this.ui.append(this.cardEl);
    this.ring = h("div", { class: "hzc-ring" }); this.ui.append(this.ring);
  }

  resize() {
    const w = innerWidth, hh = innerHeight;
    this.renderer.setSize(w, hh, false); this.composer.setSize(w, hh); this.bloom.resolution.set(w, hh);
    this.camera.aspect = w / hh; this.camera.updateProjectionMatrix();
    this.narrow = w / hh < 1;
  }

  once(id, at, fn) { if (this.t >= at && !this.events.has(id)) { this.events.add(id); fn(); } }

  step(dt) {
    const t0 = this.t; this.t += dt; const t = this.t;
    this.sounds();
    const cam = this.camera;
    // ---- camera: a slow fall toward the court, an arc around the orrery, a push into the hole, then the racket
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    const keys = [[0, P(0, 0.6, 16), P(0, 0, 0)], [T.court, P(0, 1.2, 14), P(0, -0.6, 0)], [T.rings + 0.6, P(6.5, 3.4, 10.5), P(0, -1.2, 0)],
      [T.open, P(3.5, 2.2, 9.5), P(0, -0.4, 0)], [T.fall + 1.2, P(1.2, 1.0, 7.2), P(0, 0, 0)], [T.dark, P(0, 0.15, 6.2), P(0, 0, 0)],
      [T.flash, P(0, 0.05, 5.4), P(0, 0, 0)], [T.flash + 0.01, P(0, 0.9, 4.2), P(0, 0.4, 0)], [T.card, P(0, 0.4, 7.6), P(0, 0.15, 0)], [99, P(0, 0.4, 8.2), P(0, 0.15, 0)]];
    let k = 0; while (k < keys.length - 2 && t >= keys[k + 1][0]) k++;
    const [ta, pa, la] = keys[k], [tb, pb, lb] = keys[k + 1], f = seg(t, ta, tb);
    cam.position.copy(pa).lerp(pb, f); const look = la.clone().lerp(lb, f);
    if (this.narrow) cam.position.multiplyScalar(1.35);
    const shake = (t > T.fall && t < T.dark ? lin(t, T.fall, T.dark - 0.2) * 0.12 : 0) + (this.kick || 0);
    this.kick = Math.max(0, (this.kick || 0) - dt * 0.8);
    cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake;
    cam.lookAt(look);
    if (t > T.hero && t < T.card + 3) cam.position.x += Math.sin((t - T.hero) * 0.5) * 0.25;

    // ---- black, then the opening
    this.blackout.style.opacity = String(1 - lin(t, T.black - 0.05, T.black + 0.6));
    const stars = seg(t, T.streak, T.court + 0.4) * (1 - seg(t, T.dark - 0.4, T.dark + 0.2)) + seg(t, T.flash, T.hero + 0.4) * 0.9;
    this.stars.material.opacity = stars; this.neb.material.opacity = stars * 0.75;
    this.stars.rotation.y = t * 0.012; this.neb.rotation.y = -t * 0.006;
    // streak: a light trail entering from the left, bending into the middle (gravitational lensing), then gone
    const sp = this.streak.geometry.attributes.position, sk = lin(t, T.streak, T.court + 0.5);
    for (let i = 0; i < this.streakN; i++) {
      const u = i / (this.streakN - 1), head = sk * 1.25, v = Math.max(0, Math.min(1, head - (1 - u) * 0.55));
      const x = -12 + v * 12, bend = Math.pow(v, 2.4);
      sp.setXYZ(i, x * (1 - bend * 0.4), 2.6 * (1 - v) * (1 - bend) + Math.sin(v * 7 + t) * 0.05, -2 + v * 2);
    }
    sp.needsUpdate = true;
    this.streak.material.opacity = seg(t, T.streak, T.streak + 0.4) * (1 - seg(t, T.court + 0.3, T.rings));
    this.streak.material.size = 0.35 + 0.3 * Math.sin(t * 9) ** 2;
    this.pin.material.opacity = seg(t, T.streak + 0.6, T.court) * (1 - seg(t, T.open, T.open + 0.5)) * (0.75 + 0.25 * Math.sin(t * 6));
    this.pin.scale.setScalar(0.4 + seg(t, T.streak + 0.6, T.court + 1) * 1.1 + Math.sin(t * 6) * 0.1);

    // ---- court of light
    const cOn = seg(t, T.court, T.court + 0.6), cOff = seg(t, T.fall + 0.3, T.dark - 0.3);
    this.floor.material.opacity = cOn * 0.9 * (1 - cOff);
    for (const ln of this.lines) ln.g.scale.x = Math.max(0.0001, seg(t, T.court + ln.d, T.court + ln.d + 0.55) * (1 - cOff));
    this.net.scale.y = Math.max(0.0001, seg(t, T.court + 0.8, T.court + 1.2) * (1 - cOff));
    this.court.rotation.y = t * 0.06;
    this.court.position.y = -3.2 + cOff * 2.4; this.court.scale.setScalar(1 - cOff * 0.85);

    // ---- orrery rings: rise into a stack, spin, then fall into the hole
    const fall = seg(t, T.fall, T.dark - 0.2);
    for (const R of this.rings) {
      const up = seg(t, T.rings + R.d, T.rings + R.d + 1.1);
      R.g.visible = up > 0 && fall < 0.999;
      if (!R.g.visible) continue;
      const pull = Math.min(1, fall * (1.25 - R.d * 0.6) + Math.max(0, fall - 0.6));   // inner rings go first
      const rk = Math.max(0.02, 1 - pull);
      R.g.position.set(0, (-5 + (R.y + 5) * up) * rk, 0);
      R.g.rotation.set(R.tilt * (1 - pull) + pull * 0.2, R.yaw + t * R.spin * 0.25, 0);
      R.g.scale.setScalar(rk * (0.6 + 0.4 * up));
      R.ring.material.opacity = 0.95 * up; R.halo.material.opacity = 0.18 * up + pull * 0.4;
      R.ticks.rotation.y = -t * 0.3;
      for (const S of R.shuttles) {
        const a = S.a + t * R.spin * (1 + pull * 4);
        S.s.position.set(Math.cos(a) * R.r, 0.05, Math.sin(a) * R.r);
        S.s.rotation.set(0, -a, -Math.PI / 2);   // nose first along the ring
        S.s.scale.set(1 + pull * 5, Math.max(0.15, 1 - pull * 0.8), Math.max(0.15, 1 - pull * 0.8));   // spaghettified on the way in
      }
    }

    // ---- black hole
    const open = seg(t, T.open, T.fall + 0.2), gone = seg(t, T.dark - 0.3, T.dark + 0.2);
    this.bh.scale.setScalar(Math.max(0.0001, open * (1 + fall * 0.25) * (1 - gone * 0.15)));
    this.bh.visible = t < T.flash;
    this.disk.rotation.z = -t * 1.6; this.disk.material.opacity = 0.8 * (1 - gone);
    // the photon ring and lensed halo sit just behind the void (toward the far side) so the black sphere covers their middle
    const away = new THREE.Vector3().copy(cam.position).normalize().multiplyScalar(-1);
    this.photon.position.copy(away).multiplyScalar(0.95); this.lens.position.copy(away).multiplyScalar(1.25);
    this.photon.lookAt(cam.position); this.lens.lookAt(cam.position);
    this.photon.material.opacity = (0.8 + 0.2 * Math.sin(t * 13)) * (1 - gone * 0.6); this.lens.material.opacity = 0.85 * (1 - gone);
    // dust spiraling in
    const dp = this.dustPts.geometry.attributes.position;
    for (let i = 0; i < this.dustN; i++) {
      const d = this.dust[i], age = t - d.born;
      if (age < 0) { dp.setXYZ(i, 0, -999, 0); continue; }
      const r = d.r * Math.exp(-age * 0.9 * d.w), a = d.a + age * (1.2 + 3 / Math.max(0.4, r)) * d.w;
      if (r < 0.95) { dp.setXYZ(i, 0, -999, 0); continue; }
      dp.setXYZ(i, Math.cos(a) * r, d.y * Math.min(1, r / 4) * 0.4, Math.sin(a) * r);
    }
    dp.needsUpdate = true;
    this.dustPts.material.opacity = seg(t, T.fall - 0.3, T.fall + 0.3) * (1 - seg(t, T.dark - 0.2, T.dark + 0.3));

    // ---- eclipse: the racket's outline in front of the hole, corona, heartbeats
    const ec = seg(t, T.dark - 0.3, T.dark + 0.5);
    this.eclipse.visible = ec > 0 && t < T.flash + 0.05;
    if (this.eclipse.visible) {
      this.eclipse.position.z = 0.6; this.eclipse.lookAt(cam.position);
      const beat = [T.dark + 0.25, T.dark + 0.75, T.dark + 1.2].reduce((m, b) => Math.max(m, Math.exp(-Math.max(0, t - b) * 6) * (t >= b ? 1 : 0)), 0);
      this.corona.material.opacity = ec * (0.3 + beat * 0.35); this.corona.scale.setScalar(0.9 + ec * 0.1 + beat * 0.08);
      this.corona.rotation.z = t * 0.05;
      this.oval.material.opacity = ec; this.ovalGlow.material.opacity = ec * (0.4 + beat * 0.6);
      this.eclipse.scale.setScalar(0.62 + seg(t, T.dark, T.flash) * 0.18);
    }

    // ---- flash
    const fl = t < T.flash ? 0 : t < T.flash + 0.12 ? (t - T.flash) / 0.12 : Math.max(0, 1 - (t - T.flash - 0.12) / 0.75);
    this.flash.style.opacity = String(fl);

    // ---- the racket
    this.hero.visible = t >= T.flash + 0.05;
    if (this.hero.visible) {
      const ht = t - T.hero;
      // before the card: gentle sway; once the name card is up the sway fades and it turns a slow full 360° every 8 s
      const ct = Math.max(0, t - T.card), sway = 1 - seg(t, T.card, T.card + 1.2);
      this.heroRk.rotation.y = Math.sin(ht * 0.6) * 0.55 * sway + ht * 0.25 + ct * (Math.PI * 2 / 8 - 0.25);
      this.hero.position.y = Math.sin(ht * 1.2) * 0.06 + (this.narrow ? 0.4 : 0);
      this.hero.position.x = this.narrow ? 0 : -1.35 * seg(t, T.card - 0.4, T.card + 0.6);
      this.heroDisk.rotation.z = -ht * 0.9; this.heroDisk.material.opacity = seg(t, T.hero, T.hero + 0.8) * 0.75;
      this.heroHalo.material.opacity = seg(t, T.hero, T.hero + 0.6) * 0.55 + 0.1 * Math.sin(ht * 2);
      const spp = this.sparkPts.geometry.attributes.position;
      this.spark.forEach((s, i) => { const a = s.a + ht * s.s * 0.6; spp.setXYZ(i, Math.cos(a) * s.r, s.y + Math.sin(ht * s.s + s.ph) * 0.2, Math.sin(a) * s.r * 0.5); });
      spp.needsUpdate = true;
      this.sparkPts.material.opacity = seg(t, T.hero, T.hero + 0.5) * 0.9; this.sparkPts.material.size = 0.1 + 0.04 * Math.sin(ht * 7);
    }
    this.bloom.strength = 0.7 + fl * 1.0;

    this.cardStep(t);
    this.composer.render(dt);
    return t0;
  }

  // letters orbit in on shrinking ellipses (each its own phase), the last N stretches toward the hole and snaps back
  cardStep(t) {
    const T = this.T;   // the newer versions (hzstage.js) run the same card on their own timeline
    const show = t >= T.card;
    this.cardEl.style.visibility = show ? "visible" : "hidden";
    if (!show) { this.ring.style.opacity = "0"; return; }
    const n = this.letters.length; this.spinO.forEach((e, i) => e.setAttribute("transform", `rotate(${(t * 130 + i * 140) % 360} 50 50)`));
    this.letters.forEach((el, i) => {
      const last = i === n - 1, a0 = T.card + i * 0.06, p = lin(t, a0, a0 + 0.95 - i * 0.02), q = ease(p);
      const R = (1 - q) * (260 + i * 14), ang = (1 - q) * (5.5 + i * 0.35) + i * 0.9;
      const x = Math.cos(ang) * R * 1.4, y = Math.sin(ang) * R * 0.45;
      let sx = 1, skew = 0;
      if (last) {
        const st = lin(t, T.stretch, T.snap), sn = t >= T.snap ? Math.exp(-(t - T.snap) * 10) * Math.cos((t - T.snap) * 40) : 0;
        sx = t < T.snap ? 1 + ease(st) * 1.9 : 1 + sn * 0.25; skew = t < T.snap ? -ease(st) * 14 : sn * 6;
      }
      el.style.opacity = String(Math.min(1, p * 3));
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(0.4 + 0.6 * q).toFixed(3)}) scaleX(${sx.toFixed(3)}) skewX(${skew.toFixed(1)}deg)`;
      el.style.filter = p < 1 ? `blur(${((1 - q) * 3).toFixed(1)}px)` : "none";
    });
    // stats: in redshifted and wobbling, snap to white with the N
    const sIn = lin(t, T.card + 0.7, T.card + 1.1), snapped = t >= T.snap;
    this.statsEl.style.opacity = String(sIn);
    this.statsEl.classList.toggle("red", !snapped);
    this.statsEl.style.transform = snapped ? `translateY(${(Math.exp(-(t - T.snap) * 12) * -6).toFixed(1)}px)` : `translate(${(Math.sin(t * 23) * 3).toFixed(1)}px, ${(Math.sin(t * 17) * 2).toFixed(1)}px) skewX(${(Math.sin(t * 11) * 4).toFixed(1)}deg)`;
    // shock ring at the snap
    const rp = lin(t, T.snap, T.snap + 0.6);
    this.ring.style.opacity = String(rp > 0 && rp < 1 ? 1 - rp : 0);
    this.ring.style.transform = `translate(-50%, -50%) scale(${(0.2 + rp * 2.6).toFixed(3)})`;
    const N = this.letters[n - 1].getBoundingClientRect();
    if (N.width) { this.ring.style.left = N.left + N.width / 2 + "px"; this.ring.style.top = N.top + N.height / 2 + "px"; }
    this.cardEl.style.transform = t >= T.snap && t < T.snap + 0.35 ? `translate(${((Math.random() - 0.5) * 10 * (1 - (t - T.snap) / 0.35)).toFixed(1)}px, ${((Math.random() - 0.5) * 8 * (1 - (t - T.snap) / 0.35)).toFixed(1)}px)` : "";
    const fin = lin(t, T.done, T.done + 0.4);
    this.rarEl.style.opacity = String(fin); this.btn.style.opacity = String(fin); this.btn.style.pointerEvents = fin > 0.5 ? "auto" : "none";
  }

  sounds() {
    const s = sfx;
    this.once("streak", T.streak + 0.2, () => s.hzRise?.(1.6));
    this.once("court", T.court, () => s.hzChime?.(0));
    this.once("rings", T.rings + 0.3, () => s.hzChime?.(1));
    this.once("rings2", T.rings + 0.9, () => s.hzChime?.(2));
    this.once("open", T.open, () => s.hzOpen?.());
    this.once("fall", T.fall, () => s.hzDrone?.(2));
    [0.25, 0.75, 1.2].forEach((d, i) => this.once("beat" + i, T.dark + d, () => { s.hzBeat?.(i); this.kick = 0.04 + i * 0.02; }));
    this.once("flash", T.flash, () => s.hzFlash?.());
    this.once("hero", T.hero + 0.3, () => s.summon?.(7));
    this.once("snap", T.snap, () => { s.hzThump?.(); this.kick = 0.12; });
  }

  close() {
    if (this.dead) return;
    this.dead = true; cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.resize);
    this.el.remove();
    this.scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material || [])) { m.map?.dispose?.(); m.dispose?.(); } });
    this.composer.dispose?.(); this.renderer.dispose(); this.renderer.forceContextLoss?.();
    this.onDone?.();
  }
}
HorizonConvene.prototype.T = T;
export const CONVENE_T = T;
// play it; resolves when the player presses Continue
export const playHorizonConvene = (opts) => new Promise((res) => new HorizonConvene({ ...opts, onDone: () => { opts?.onDone?.(); res(); } }));
