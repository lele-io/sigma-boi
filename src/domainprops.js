// Set pieces inside the awakening domains (domain.js): each world gets props that belong to its series / character, built
// from primitives here (no downloaded assets): Malevolent Shrine's shrine on a skull pile, Higuruma's courtroom with Judgeman,
// DIO's clocks and road roller, Namek with Frieza's ship, Madara's Susanoo and falling meteor, Marineford's ships and ice,
// Las Noches for Aizen, the Infinite Void's galaxy, and so on. Everything stands outside the court (|x| > 11, |z| > 7).
// buildProps(theme, ownerX) -> { group, update(t, grow), split(keep, seam), dispose() }. `ownerX` puts the centerpiece
// behind whoever opened the domain (so the people they play against look straight at it).
import * as THREE from "three";
import { toonRamp } from "./assets.js";

const mats = new Map();
const M = (c, e = 0, extra) => {
  const k = c + "|" + e + "|" + (extra ? JSON.stringify(extra) : "");
  if (!mats.has(k)) mats.set(k, new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), emissive: e ? new THREE.Color(c) : new THREE.Color(0), emissiveIntensity: e || 1, ...(extra || {}) }));
  return mats.get(k);
};
const GLOW = (c, o = 0.5) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r0, r1, h, m, seg = 12) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m);
const ball = (r, m, seg = 14) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1)), m);
const cone = (r, h, m, seg = 10) => new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
// turn a group so its +Z faces the court centre
const face = (g) => { g.rotation.y = Math.atan2(-g.position.x, -g.position.z); return g; };
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);
// n spots on an ellipse ring around the court (radius r0..r1, x stretched 1.3x)
function around(n, r0, r1, fn) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rr(-0.2, 0.2), r = rr(r0, r1);
    fn(Math.cos(a) * r * 1.3, Math.sin(a) * r, i, a);
  }
}
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------- pieces
function skullPile(g, x, z, r, n) {
  const geo = new THREE.SphereGeometry(1, 10, 8), im = new THREE.InstancedMesh(geo, M("#efe6d6"), n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r, h = Math.max(0, (1 - d / r) * r * 0.55) + rr(0, 0.5);
    const s = rr(0.35, 0.8); m4.compose(new THREE.Vector3(x + Math.cos(a) * d, h, z + Math.sin(a) * d), q.setFromEuler(new THREE.Euler(rr(0, 3), rr(0, 3), 0)), new THREE.Vector3(s, s * 0.9, s * 1.05));
    im.setMatrixAt(i, m4);
  }
  g.add(im);
}
function pagodaRoof(w, d, y, m, trim) {
  const g = new THREE.Group();
  const roof = cone(1, 1, m, 4); roof.rotation.y = Math.PI / 4; roof.scale.set(w * 0.75, 2.6, d * 0.75); roof.position.y = y + 1.3; g.add(roof);
  const edge = box(w + 1.2, 0.35, d + 1.2, trim); edge.position.y = y; g.add(edge);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const tip = cone(0.25, 1.4, trim, 5); tip.position.set(sx * (w / 2 + 0.6), y + 0.5, sz * (d / 2 + 0.6)); tip.rotation.z = -sx * 0.9; g.add(tip); }
  return g;
}
// Malevolent Shrine: a temple on a mountain of skulls, its gate a gaping mouth of teeth, horns on the roof
function malevolentShrine(g, sx) {
  const s = new THREE.Group(); s.position.set(sx * 31, 0, 0); face(s); g.add(s);
  skullPile(s, 0, 0, 13, 420);
  const red = M("#8a0c16"), dark = M("#1a0608"), bone = M("#efe6d6"), gold = M("#c9a24a", 0.2);
  s.add(at(box(14, 3, 10, dark), 0, 5.5, 0));
  for (const x of [-5.5, -2, 2, 5.5]) for (const z of [-3.6, 3.6]) s.add(at(cyl(0.45, 0.5, 8, red), x, 11, z));
  s.add(pagodaRoof(14, 10, 15, dark, red), pagodaRoof(10, 7, 19.5, dark, red), pagodaRoof(6, 4.5, 23.5, dark, gold));
  // the mouth gate with teeth
  const mouth = ball(1, M("#2a0004"), 24); mouth.scale.set(4.2, 3.2, 1.2); mouth.position.set(0, 10.5, 5); s.add(mouth);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.85;
    const top = cone(0.32, 1.4, bone, 6); top.rotation.x = Math.PI; top.position.set(x, 12.6 - Math.abs(x) * 0.18, 5.9); s.add(top);
    const bot = cone(0.3, 1.2, bone, 6); bot.position.set(x, 8.5 + Math.abs(x) * 0.18, 5.9); s.add(bot);
  }
  for (const x of [-1, 1]) { const horn = cone(0.7, 7, bone, 8); horn.position.set(x * 2.4, 28, 0); horn.rotation.z = -x * 0.45; s.add(horn); }
  // hanging red lanterns + a glow in the mouth
  for (const x of [-6, 6]) s.add(at(ball(0.7, M("#ff3a3a", 1.2)), x, 13.3, 5.2));
  const g2 = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), GLOW("#ff2233", 0.45)); g2.position.set(0, 10.5, 5.6); s.add(g2);
  // bones on the ground everywhere else
  const bmat = M("#e8dcc4");
  around(40, 15, 34, (x, z) => { if (Math.abs(x - sx * 31) < 14) return; const b = cyl(0.12, 0.12, rr(1, 2.2), bmat, 6); b.rotation.set(Math.PI / 2, rr(0, 3), 0); b.position.set(x, 0.15, z); g.add(b); g.add(at(ball(0.2, bmat, 6), x + 0.3, 0.2, z)); });
}
// Deadly Sentencing: a courtroom floating in the dark: judge's bench with Judgeman, two podiums, rails, hanging lamps
function courtroom(g, sx) {
  const wood = M("#4a2a16"), dark = M("#2a170c"), gold = M("#e8c35a", 0.25), black = M("#121014"), white = M("#f2f0ec");
  const b = new THREE.Group(); b.position.set(sx * 20, 0, 0); face(b); g.add(b);
  b.add(at(box(10, 4.5, 3, wood), 0, 2.25, 0), at(box(10.4, 0.4, 3.4, dark), 0, 4.6, 0), at(box(10.2, 0.25, 0.2, gold), 0, 3.6, 1.55));
  b.add(at(box(12, 9, 1, dark), 0, 4.5, -2.2));
  const seal = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32), M("#e8c35a", 0.4)); seal.position.set(0, 7.2, -1.65); b.add(seal);
  // Judgeman: hooded black body, round white face with stitched X eyes, judge's hat
  const jm = new THREE.Group(); jm.position.set(0, 4.8, -0.6); b.add(jm);
  jm.add(at(cone(1.6, 4.2, black, 12), 0, 2.1, 0), at(ball(1.15, white, 20), 0, 4.6, 0.1));
  for (const x of [-0.42, 0.42]) for (const r of [0.6, -0.6]) { const st = box(0.5, 0.08, 0.05, black); st.position.set(x, 4.85, 1.2); st.rotation.z = r; jm.add(st); }
  const mouth = box(0.9, 0.06, 0.05, black); mouth.position.set(0, 4.2, 1.22); jm.add(mouth);
  jm.add(at(cyl(0.9, 1.1, 0.6, black, 16), 0, 5.75, 0), at(box(2.4, 0.12, 2.4, black), 0, 5.45, 0));
  // podiums left/right of the court, wooden rails around it
  for (const z of [-11, 11]) { const p = new THREE.Group(); p.position.set(0, 0, z); face(p); p.add(at(box(3, 2.2, 1.6, wood), 0, 1.1, 0), at(box(3.2, 0.2, 1.8, gold), 0, 2.25, 0)); g.add(p); }
  const rail = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 1.2), r = box(len, 0.18, 0.22, wood);
    r.position.set((x0 + x1) / 2, 1.1, (z0 + z1) / 2); r.rotation.y = -Math.atan2(z1 - z0, x1 - x0); g.add(r);
    for (let i = 0; i <= n; i++) { const t = i / n; g.add(at(cyl(0.07, 0.09, 1.05, dark, 6), x0 + (x1 - x0) * t, 0.52, z0 + (z1 - z0) * t)); }
  };
  rail(-13, -8.5, 13, -8.5); rail(-13, 8.5, 13, 8.5);
  // hanging lamps + light cones down onto the court
  for (const x of [-8, 0, 8]) for (const z of [-6, 6]) {
    g.add(at(cyl(0.02, 0.02, 6, black, 4), x, 15, z), at(cone(0.6, 0.5, gold, 10), x, 12, z), at(ball(0.25, M("#fff2c0", 2)), x, 11.8, z));
    const beam = cone(3, 11.5, GLOW("#ffe8a8", 0.07), 20); beam.position.set(x, 6, z); g.add(beam);
  }
  // empty gallery benches behind
  around(14, 17, 24, (x, z) => { if (Math.abs(x - sx * 20) < 8) return; const bn = new THREE.Group(); bn.position.set(x, 0, z); face(bn); bn.add(at(box(4, 0.4, 1, wood), 0, 0.8, 0), at(box(4, 1.2, 0.2, dark), 0, 1.4, -0.45)); g.add(bn); });
}
// Hisoka: circus big top (striped canvas wall), giant playing cards stuck in the ground, spotlights
function circus(g) {
  const N = 28, R = 30;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, w = 2 * Math.PI * R / N + 0.2, p = box(w, 16, 0.3, M(i % 2 ? "#ff5fb4" : "#f8f2ea"));
    p.position.set(Math.cos(a) * R * 1.3, 8, Math.sin(a) * R); face(p); g.add(p);
  }
  const suits = ["♠", "♥", "♣", "♦"];
  around(16, 14, 22, (x, z, i) => {
    const s = suits[i % 4], red = s === "♥" || s === "♦";
    const tex = canvasTex(128, 180, (c) => { c.fillStyle = "#f8f4ee"; c.fillRect(0, 0, 128, 180); c.strokeStyle = "#ff5fb4"; c.lineWidth = 6; c.strokeRect(6, 6, 116, 168); c.fillStyle = red ? "#d8204a" : "#1f1b24"; c.font = "bold 80px serif"; c.textAlign = "center"; c.fillText(s, 64, 115); });
    const card = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.4, 0.06), new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp() }));
    card.position.set(x, 1.5, z); face(card); card.rotation.z = rr(-0.3, 0.3); card.rotation.x = rr(-0.2, 0.1); g.add(card);
  });
  for (const x of [-12, 12]) for (const z of [-9, 9]) { const b = cone(2.5, 18, GLOW("#ffd0ec", 0.08), 18); b.position.set(x, 9, z); b.rotation.z = -Math.sign(x) * 0.25; g.add(b); }
  g.add(at(cyl(0.4, 0.5, 22, M("#f8f2ea"), 10), 0, 11, -24), at(cyl(0.4, 0.5, 22, M("#f8f2ea"), 10), 0, 11, 24));
}
// DIO: time stopped: giant clock faces and gears hanging in the air, Cairo rooftops, and the road roller
function clockFace(r) {
  const tex = canvasTex(256, 256, (c) => {
    c.fillStyle = "#f4ead0"; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill(); c.strokeStyle = "#2a2010"; c.lineWidth = 8; c.stroke();
    c.fillStyle = "#2a2010"; c.font = "bold 26px serif"; c.textAlign = "center"; c.textBaseline = "middle";
    const R = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2; c.fillText(R[i], 128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); }
    c.lineCap = "round"; c.lineWidth = 9; c.beginPath(); c.moveTo(128, 128); c.lineTo(128, 50); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(128, 128); c.lineTo(190, 150); c.stroke();
  });
  const g = new THREE.Group();
  const f = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp(), side: THREE.DoubleSide })); g.add(f);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.06, 8, 40), M("#c9a24a", 0.3)); g.add(rim);
  return g;
}
function gear(r, m) {
  const g = new THREE.Group(); g.add(cyl(r, r, r * 0.25, m, 20)); const n = 12;
  for (let i = 0; i < n; i++) { const t = box(r * 0.3, r * 0.25, r * 0.3, m); const a = i / n * Math.PI * 2; t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); t.rotation.y = -a; g.add(t); }
  g.rotation.x = Math.PI / 2; return g;
}
function timeStop(g, sx) {
  around(9, 18, 28, (x, z) => { const c = clockFace(rr(2.5, 5)); c.position.set(x, rr(8, 18), z); face(c); c.rotation.z = rr(-0.4, 0.4); c.userData.spin = rr(-0.05, 0.05); g.add(c); });
  const brass = M("#b8902a", 0.15);
  around(10, 20, 32, (x, z) => { const k = gear(rr(1.5, 3.5), brass); k.position.set(x, rr(6, 20), z); k.rotation.y = rr(0, 3); g.add(k); });
  // frozen debris hanging mid-air (knives, a few broken stones): nothing falls while time is stopped
  const steel = M("#d8dce8", 0.2);
  around(40, 13, 26, (x, z) => { const kf = cone(0.08, 0.9, steel, 4); kf.position.set(x, rr(1.5, 7), z); kf.rotation.set(rr(0, 3), rr(0, 3), rr(0, 3)); g.add(kf); });
  around(14, 16, 30, (x, z) => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(0.4, 1.2), 0), M("#8a7a5a")); r.position.set(x, rr(3, 12), z); r.rotation.set(rr(0, 3), rr(0, 3), 0); g.add(r); });
  // the road roller, dropping from the sky behind DIO
  const rd = new THREE.Group(); rd.position.set(sx * 16, 9, rr(-3, 3)); rd.rotation.set(0.5, sx > 0 ? -1.2 : 1.9, 0.3); g.add(rd);
  const yel = M("#f2c81a"), blk = M("#1f1b24");
  rd.add(at(box(3.6, 2.2, 2.4, yel), 0, 1.6, 0), at(box(1.8, 1.4, 2.2, yel), -0.8, 3.3, 0), at(box(1.6, 0.15, 2.3, blk), -0.8, 4.1, 0));
  const drum = cyl(1.2, 1.2, 2.6, M("#8a8a92"), 20); drum.rotation.x = Math.PI / 2; drum.position.set(2.3, 1.2, 0); rd.add(drum);
  const w2 = cyl(1, 1, 2.6, blk, 16); w2.rotation.x = Math.PI / 2; w2.position.set(-1.6, 1, 0); rd.add(w2);
  rd.add(at(box(0.3, 1.4, 0.3, blk), 1.2, 3.1, 0.9));
}
// Akaza: Destructive Death compass painted across the ground, a full moon, dark pine forest, stone lanterns
function compass(g) {
  const tex = canvasTex(1024, 1024, (c, W) => {
    const C = W / 2; c.translate(C, C); c.strokeStyle = "#9fe2ff"; c.shadowColor = "#7ad0ff"; c.shadowBlur = 18; c.lineCap = "round";
    for (const [r, w] of [[490, 10], [455, 4], [300, 6], [140, 6]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
    for (let i = 0; i < 12; i++) {   // 12 needles with branches: a snowflake compass
      c.save(); c.rotate(i / 12 * Math.PI * 2); c.lineWidth = i % 3 === 0 ? 10 : 6;
      c.beginPath(); c.moveTo(0, 60); c.lineTo(0, 480); c.stroke();
      for (const y of [200, 320, 420]) { c.beginPath(); c.moveTo(0, y); c.lineTo(-50, y + 50); c.moveTo(0, y); c.lineTo(50, y + 50); c.stroke(); }
      c.restore();
    }
    c.font = "bold 46px serif"; c.fillStyle = "#c8ecff"; c.textAlign = "center"; c.textBaseline = "middle";
    const K = ["羅", "針", "破", "壊", "殺", "式", "乱", "式", "冠", "先", "滅", "式"];
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; c.fillText(K[i], Math.cos(a) * 380, Math.sin(a) * 380); }
  });
  const f = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  f.rotation.x = -Math.PI / 2; f.position.y = 0.02; f.userData.spin = 0.05; f.userData.flat = true; g.add(f);
  const pine = M("#0e1a22"), trunk = M("#1a1210");
  around(46, 20, 34, (x, z) => { const h = rr(8, 16); g.add(at(cyl(0.3, 0.45, h * 0.4, trunk, 6), x, h * 0.2, z)); for (let k = 0; k < 3; k++) g.add(at(cone(h * 0.22 * (1 - k * 0.22), h * 0.4, pine, 7), x, h * (0.35 + k * 0.2), z)); });
  const stone = M("#6a6a72");
  around(10, 14, 16, (x, z) => { g.add(at(cyl(0.25, 0.35, 1.2, stone, 6), x, 0.6, z), at(box(0.9, 0.7, 0.9, stone), x, 1.5, z), at(ball(0.25, M("#ffb85a", 2), 8), x, 1.5, z), at(cone(0.8, 0.6, stone, 4), x, 2.15, z)); });
}
// Frieza: Namek: blue grass hills, ball-topped ajisa trees, rock pillars, three suns, his spaceship hovering
function namek(g, sx) {
  const trunk = M("#4a6a5a"), top = M("#3aa8b8"), rock = M("#6a9a8a"), rock2 = M("#5a8a7a");
  around(30, 15, 30, (x, z) => { const h = rr(4, 8); g.add(at(cyl(0.12, 0.2, h, trunk, 6), x, h / 2, z), at(ball(rr(1, 1.8), top, 12), x, h + 0.6, z)); });
  around(12, 24, 36, (x, z, i) => { const h = rr(8, 22), r = rr(2, 4); g.add(at(cyl(r * 0.9, r, h, i % 2 ? rock : rock2, 9), x, h / 2, z), at(cyl(r * 1.15, r * 0.9, 1.2, rock2, 9), x, h, z)); });
  around(16, 16, 28, (x, z) => { const hill = ball(rr(3, 6), M("#2f8a6a"), 12); hill.scale.y = 0.3; hill.position.set(x, 0, z); g.add(hill); });
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), GLOW("#fff6d8", 0.9)); s.position.set(-30 + i * 9, 26 + i * 3, -38); g.add(s); }
  const ship = new THREE.Group(); ship.position.set(sx * 22, 12, -6); g.add(ship);
  const hull = ball(5, M("#e8e4f0"), 28); hull.scale.y = 0.38; ship.add(hull);
  ship.add(at(ball(2.2, M("#e8e4f0"), 18), 0, 1.4, 0));
  const band = new THREE.Mesh(new THREE.TorusGeometry(5, 0.25, 8, 40), M("#c77dff", 0.6)); band.rotation.x = Math.PI / 2; ship.add(band);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; ship.add(at(ball(0.3, M("#ff6a6a", 1.5), 8), Math.cos(a) * 4.4, -0.2, Math.sin(a) * 4.4)); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, leg = cyl(0.15, 0.2, 4, M("#b8b4c0"), 6); leg.position.set(Math.cos(a) * 3, -2.4, Math.sin(a) * 3); leg.rotation.z = Math.cos(a) * 0.3; leg.rotation.x = -Math.sin(a) * 0.3; ship.add(leg); }
  ship.userData.bob = 1;
}
// Madara: a huge Susanoo rises behind him (translucent violet armor, horned helmet, wings), Tengai Shinsei meteor overhead
function susanoo(g, sx) {
  const s = new THREE.Group(); s.position.set(sx * 26, 0, 0); face(s); g.add(s);
  const arm = new THREE.MeshToonMaterial({ color: "#7a4ad8", gradientMap: toonRamp(), emissive: new THREE.Color("#5a2ab8"), emissiveIntensity: 0.9, transparent: true, opacity: 0.75, depthWrite: false });
  const glow = GLOW("#b08aff", 0.25);
  s.add(at(cone(7, 14, arm, 8), 0, 7, 0));                                    // robe / lower body
  const chest = box(11, 8, 5, arm); chest.position.y = 17; s.add(chest);
  for (const x of [-1, 1]) {
    const sh = ball(3, arm, 12); sh.scale.set(1.2, 0.8, 1); sh.position.set(x * 7, 20, 0); s.add(sh);
    const up = cyl(1.4, 1.2, 8, arm, 8); up.position.set(x * 8.5, 15, 2); up.rotation.z = x * 0.35; up.rotation.x = -0.4; s.add(up);
    const fist = ball(2, arm, 10); fist.position.set(x * 9.5, 11, 5); s.add(fist);
    const wing = cone(4, 16, glow, 4); wing.position.set(x * 9, 26, -3); wing.rotation.z = -x * 0.9; wing.scale.z = 0.2; s.add(wing);
  }
  const head = new THREE.Group(); head.position.set(0, 24.5, 0); s.add(head);
  const helm = ball(3.2, arm, 16); helm.scale.set(1, 1.15, 1); head.add(helm);
  for (const x of [-1, 1]) { const horn = cone(0.7, 6, arm, 6); horn.position.set(x * 2, 4.2, -0.5); horn.rotation.z = -x * 0.5; head.add(horn); head.add(at(ball(0.5, M("#ff2a2a", 2.5), 8), x * 1.1, 0.4, 2.9)); }
  const halo = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), GLOW("#7a4ad8", 0.08)); halo.position.y = 16; s.add(halo);
  // the meteor
  const met = new THREE.Group(); met.position.set(-sx * 10, 42, -24); g.add(met);
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 1), M("#4a3a30")); met.add(rock);
  const fire = new THREE.Mesh(new THREE.SphereGeometry(10.5, 20, 14), GLOW("#ff7a3d", 0.3)); met.add(fire);
  met.userData.fall = 1;
}
// Whitebeard: Marineford: the sea all around, frozen tsunami walls, pirate ships, the Moby Dick and the fortress
function ship(color, sail, whale) {
  const s = new THREE.Group(), hull = M(color), wood = M("#4a2a16");
  const h = box(12, 3, 4, hull); h.position.y = 1; s.add(h);
  const bow = cone(2, 4, hull, 4); bow.rotation.z = -Math.PI / 2; bow.rotation.x = Math.PI / 4; bow.position.set(8, 1, 0); bow.scale.set(1, 1, 0.9); s.add(bow);
  if (whale) { const w = ball(2.4, M("#f4f4f4"), 16); w.scale.set(1.4, 1, 1); w.position.set(8.5, 2.2, 0); s.add(w); for (const z of [-1, 1]) s.add(at(ball(0.35, M("#1f1b24"), 8), 10.2, 2.8, z * 1.3)); }
  for (const x of [-3, 2]) {
    s.add(at(cyl(0.2, 0.25, 12, wood, 6), x, 8, 0));
    const sl = box(0.15, 5, 7, M(sail)); sl.position.set(x + 0.3, 9, 0); s.add(sl);
  }
  return s;
}
function marineford(g, sx) {
  const ice = M("#cfeaff", 0.15), ice2 = M("#9fd0f0", 0.1);
  for (const z of [-1, 1]) for (let i = 0; i < 9; i++) {   // Aokiji's frozen tsunami along both sides
    const w = cone(rr(3, 5), rr(10, 18), i % 2 ? ice : ice2, 5); w.position.set(-36 + i * 9, 5, z * rr(24, 28)); w.rotation.z = rr(-0.3, 0.3); w.rotation.x = z * 0.25; g.add(w);
  }
  const ships = [ship("#f2f0ec", "#f8f8f8", true), ship("#6a3a1a", "#f2f0ec"), ship("#2d4a9e", "#f2f0ec"), ship("#6a3a1a", "#1f1b24")];
  ships[0].position.set(sx * 32, -0.5, 10); ships[0].rotation.y = sx > 0 ? Math.PI : 0;
  ships[1].position.set(sx * 28, -0.5, -14); ships[1].rotation.y = 2.4;
  ships[2].position.set(-sx * 34, -0.5, 14); ships[2].rotation.y = 0.4;
  ships[3].position.set(-sx * 30, -0.5, -16); ships[3].rotation.y = -0.6;
  for (const s of ships) { s.userData.bob = 1; g.add(s); }
  // the Marine fortress far away
  const f = new THREE.Group(); f.position.set(-sx * 46, 0, 0); g.add(f);
  const stone = M("#d8d4cc"), roof = M("#2d4a9e");
  f.add(at(box(14, 16, 14, stone), 0, 8, 0), at(box(8, 10, 8, stone), 0, 21, 0), at(cone(6, 6, roof, 4), 0, 29, 0));
  for (const x of [-8, 8]) f.add(at(cyl(2, 2.4, 20, stone, 10), x, 10, 8), at(cone(2.6, 4, roof, 10), x, 22, 8));
}
// Shigaraki: a city crumbling to dust: broken, leaning towers and rubble
function ruins(g) {
  const con = [M("#8a8a90"), M("#6a6a72"), M("#9a9286")], win = M("#2a2a30");
  around(26, 18, 34, (x, z, i) => {
    const w = rr(3, 6), h = rr(6, 20), b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.set(rr(-0.12, 0.12), rr(0, 3), rr(-0.12, 0.12)); g.add(b);
    b.add(at(box(w, h, w, con[i % 3]), 0, h / 2, 0));
    for (let k = 1; k < h / 2.2; k++) b.add(at(box(w * 0.7, 0.6, w + 0.05, win), 0, k * 2.2, 0));
    const top = box(w * 0.6, rr(1, 3), w * 0.5, con[(i + 1) % 3]); top.position.set(rr(-1, 1), h + 0.5, 0); top.rotation.z = rr(-0.6, 0.6); b.add(top);
  });
  const rub = M("#7a7470");
  around(60, 12, 26, (x, z) => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(0.3, 1.2), 0), rub); r.position.set(x, 0.3, z); r.rotation.set(rr(0, 3), rr(0, 3), 0); g.add(r); });
}
// Aizen: Hueco Mundo: white sand, quartz trees, the white dome of Las Noches and its towers under a crescent moon
function lasNoches(g, sx) {
  const white = M("#f2f0ec"), quartz = M("#dde6ec", 0.1);
  const p = new THREE.Group(); p.position.set(sx * 50, 0, 0); g.add(p);
  const dome = ball(22, white, 36); dome.scale.y = 0.45; p.add(dome);
  for (const [x, z, h] of [[-8, -14, 34], [6, -18, 28], [-2, 16, 40], [10, 14, 24], [16, -4, 30]]) p.add(at(cyl(1.6, 2, h, white, 10), x, h / 2, z), at(cone(2.2, 4, white, 10), x, h + 2, z));
  around(22, 15, 30, (x, z) => {   // quartz trees: bare white trunks that fork
    const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = rr(0, 6); g.add(t);
    const h = rr(3, 6); t.add(at(cyl(0.12, 0.25, h, quartz, 6), 0, h / 2, 0));
    for (let k = 0; k < 4; k++) { const br = cyl(0.05, 0.1, rr(1.5, 2.5), quartz, 5); br.position.set(0, h * rr(0.6, 1), 0); br.rotation.set(rr(-1, 1), rr(0, 6), rr(0.5, 1.1) * (k % 2 ? 1 : -1)); t.add(br); }
  });
  around(14, 14, 28, (x, z) => { const d = ball(rr(3, 6), M("#e8e4da"), 12); d.scale.y = 0.2; d.position.set(x, 0, z); g.add(d); });
}
// Infinite Void: a galaxy wheeling overhead and an endless sea of stars
function infiniteVoid(g) {
  const N = 6000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const arm = i % 3, r = Math.pow(rnd(), 0.6) * 40, a = arm * 2.09 + r * 0.18 + rr(-0.35, 0.35);
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = rr(-1.5, 1.5) * (1 - r / 45); pos[i * 3 + 2] = Math.sin(a) * r;
    c.set(r < 8 ? "#fff6e8" : i % 4 ? "#8fb8ff" : "#d0a8ff"); col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const gal = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.35, vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  gal.position.set(16, 24, 0); gal.rotation.x = 0.6; gal.userData.spin = 0.04; g.add(gal);
  const core = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 14), GLOW("#fff2e0", 0.6)); core.position.copy(gal.position); g.add(core);
  for (let i = 0; i < 5; i++) { const rg = new THREE.Mesh(new THREE.TorusGeometry(14 + i * 5, 0.06, 4, 80), GLOW("#8fb8ff", 0.25)); rg.rotation.x = Math.PI / 2; rg.position.y = 0.05; rg.userData.flat = true; g.add(rg); }
}
// Founding Titan: the Paths: endless pale sand under a starry sky, the great glowing tree of light behind him, branching up
function paths(g, sx) {
  const light = GLOW("#bfe8ff", 0.55), core = M("#e8f6ff", 2);
  const branch = (x, y, z, len, r, ang, tilt, depth) => {
    const c = cyl(r * 0.6, r, len, depth < 2 ? core : light, 6);
    const dir = new THREE.Vector3(Math.sin(tilt) * Math.cos(ang), Math.cos(tilt), Math.sin(tilt) * Math.sin(ang));
    c.position.set(x + dir.x * len / 2, y + dir.y * len / 2, z + dir.z * len / 2);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(c);
    if (depth > 3) return;
    const ex = x + dir.x * len, ey = y + dir.y * len, ez = z + dir.z * len;
    for (let k = 0; k < 3; k++) branch(ex, ey, ez, len * rr(0.55, 0.75), r * 0.55, ang + rr(-1.4, 1.4), Math.min(1.3, tilt + rr(0.2, 0.6)), depth + 1);
  };
  branch(sx * 34, 0, 0, 16, 1.6, 0, 0, 0);
  g.add(at(ball(5, GLOW("#bfe8ff", 0.25), 16), sx * 34, 14, 0));
  const dune = M("#cbb48e");
  around(22, 22, 60, (x, z) => { const d = ball(rr(4, 10), dune, 16); d.scale.y = 0.18; d.position.set(x, 0, z); g.add(d); });
  around(50, 14, 40, (x, z) => g.add(at(ball(0.12, GLOW("#bfe8ff", 0.9), 6), x, rr(0.5, 12), z)));   // drifting light motes
}
// --- shorter sets for the other worlds
const sets = {
  paths: (g, sx) => paths(g, sx),
  shrine: (g, sx) => malevolentShrine(g, sx),
  court: (g, sx) => courtroom(g, sx),
  circus: (g) => circus(g),
  timestop: (g, sx) => timeStop(g, sx),
  compass: (g) => compass(g),
  namek: (g, sx) => namek(g, sx),
  susanoo: (g, sx) => susanoo(g, sx),
  quake: (g, sx) => marineford(g, sx),
  ruins: (g) => ruins(g),
  netspace: (g, sx) => netspace(g, sx),
  rage: (g, sx) => berserkBlock(g, sx),
  thriller: (g, sx) => thrillerBark(g, sx),
  purgatory: (g, sx) => purgatory(g, sx),
  mahoraga: (g, sx) => dharmaWheel(g, sx),
  mirror: (g, sx) => lasNoches(g, sx),
  void: (g) => infiniteVoid(g),
  cyber: (g) => { around(30, 18, 34, (x, z, i) => { const h = rr(10, 34), w = rr(3, 6); g.add(at(box(w, h, w, M("#0a1410")), x, h / 2, z)); for (let k = 0; k < 4; k++) g.add(at(box(w + 0.05, 0.15, w + 0.05, M(i % 2 ? "#3dff8a" : "#ff2d6e", 1.5)), x, rr(2, h), z)); }); },
  ice: (g) => { around(40, 15, 32, (x, z, i) => { const s = cone(rr(0.8, 2.2), rr(4, 12), M(i % 2 ? "#e8f8ff" : "#9fd8ff", 0.15), 5); s.position.set(x, 2, z); s.rotation.set(rr(-0.25, 0.25), rr(0, 3), rr(-0.25, 0.25)); g.add(s); }); },
  fire: (g) => { around(26, 16, 32, (x, z) => { const h = rr(5, 14); g.add(at(cone(rr(2, 4), h, M("#2a1410"), 6), x, h / 2, z), at(ball(0.8, M("#ff7a2a", 2), 8), x, h, z)); }); around(14, 13, 22, (x, z) => { const l = new THREE.Mesh(new THREE.CircleGeometry(rr(1.5, 3), 16), M("#ff5a1a", 1.6)); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.03, z); g.add(l); }); },
  forest: (g) => { around(44, 15, 32, (x, z) => { const h = rr(6, 13); g.add(at(cyl(0.3, 0.5, h * 0.5, M("#4a2e1a"), 6), x, h * 0.25, z), at(ball(h * 0.28, M("#2f7a3e"), 10), x, h * 0.65, z)); }); },
  ocean: (g) => { around(40, 14, 30, (x, z, i) => { const h = rr(2, 7); const k = cyl(0.1, 0.25, h, M(i % 3 ? "#ff7fae" : "#ffb35a"), 5); k.position.set(x, h / 2, z); k.rotation.z = rr(-0.3, 0.3); g.add(k); g.add(at(ball(rr(0.4, 0.9), M("#6ad8c8"), 8), x, h, z)); }); },
  moon: (g) => { around(18, 14, 30, (x, z) => { const c = new THREE.Mesh(new THREE.TorusGeometry(rr(1.5, 3.5), 0.35, 6, 20), M("#4a4a58")); c.rotation.x = -Math.PI / 2; c.position.set(x, 0.1, z); g.add(c); }); },
  storm: (g) => { around(18, 16, 30, (x, z) => { const h = rr(10, 22); g.add(at(cyl(0.15, 0.3, h, M("#3a3428"), 6), x, h / 2, z), at(ball(0.5, M("#fff27a", 2), 8), x, h, z)); }); around(10, 22, 34, (x, z) => { const r = new THREE.Mesh(new THREE.IcosahedronGeometry(rr(2, 4), 0), M("#4a4030")); r.position.set(x, rr(10, 20), z); r.userData.bob = 1; g.add(r); }); },
  wind: (g) => { around(12, 18, 32, (x, z) => { const is = new THREE.Group(); is.position.set(x, rr(6, 16), z); is.userData.bob = 1; is.add(at(cone(rr(2, 4), 4, M("#8a7a5a"), 7), 0, -2, 0)); const top = cyl(rr(2, 4), rr(2, 4), 0.6, M("#6ad89a"), 8); is.add(top); is.add(at(cone(0.8, 2.5, M("#2f7a3e"), 6), 0, 1.5, 0)); g.add(is); }); },
  steam: (g) => {   // Attack on Titan: the curved Wall around everything, titans peeking over it
    const N = 40, R = 38, wall = M("#b8ad98");
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, p = box(2 * Math.PI * R / N + 0.3, 22, 3, wall); p.position.set(Math.cos(a) * R * 1.2, 11, Math.sin(a) * R); face(p); g.add(p); }
    for (const [a, s] of [[0.3, 1], [2.6, 1.3], [4.2, 0.9]]) { const t = new THREE.Group(); t.position.set(Math.cos(a) * R * 1.25, 18, Math.sin(a) * (R + 1)); face(t); t.add(at(ball(4 * s, M("#d89a7a"), 14), 0, 4 * s, 0)); for (const x of [-1, 1]) t.add(at(ball(0.6 * s, M("#1f1b24"), 8), x * 1.4 * s, 5 * s, 3.6 * s)); g.add(t); }
  },
  stone: (g) => { around(20, 16, 28, (x, z) => { const h = rr(6, 14); g.add(at(cyl(1, 1.2, h, M("#8a8070"), 8), x, h / 2, z), at(box(3, 0.8, 3, M("#6a6458")), x, h, z)); }); },
  space: (g) => { for (const [x, y, z, r, c] of [[-30, 20, -30, 8, "#c77dff"], [34, 26, 20, 5, "#5ad1ff"], [10, 34, -40, 12, "#ff9f5a"]]) { g.add(at(ball(r, M(c, 0.3), 24), x, y, z)); const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.6, r * 0.12, 6, 40), M("#e8d0ff", 0.4)); ring.position.set(x, y, z); ring.rotation.x = 1.2; g.add(ring); } },
  abyss: (g) => { around(34, 14, 30, (x, z) => { const s = cone(rr(0.6, 1.6), rr(5, 16), M("#140a1c"), 5); s.position.set(x, 3, z); s.rotation.set(rr(-0.3, 0.3), 0, rr(-0.3, 0.3)); g.add(s); }); },
  cartoon: (g) => { around(16, 18, 30, (x, z) => { const c = new THREE.Group(); c.position.set(x, rr(8, 18), z); c.userData.bob = 1; for (let k = 0; k < 4; k++) c.add(at(ball(rr(1.5, 2.6), M("#ffffff", 0.3), 12), k * 1.8 - 2.7, rr(-0.5, 0.5), 0)); g.add(c); }); const sun = ball(5, M("#fff27a", 0.8), 24); sun.position.set(20, 28, -30); g.add(sun); },
  blackflash: (g) => { around(28, 14, 28, (x, z) => { const s = new THREE.Mesh(new THREE.OctahedronGeometry(rr(0.8, 2), 0), M("#120004")); s.scale.y = rr(2, 4); s.position.set(x, rr(1, 4), z); s.rotation.set(rr(-0.4, 0.4), rr(0, 3), rr(-0.4, 0.4)); g.add(s); g.add(at(ball(0.3, M("#ff2244", 2), 6), x, 0.4, z)); }); },
};

// Quickhack (Lucy): cyberspace. A wireframe grid world of floating data blocks and ICE walls, a huge wireframe moon behind her
// (the moon she always wanted to reach), and data streams falling from the sky.
function netspace(g, sx) {
  const wire = (geo, c, o = 0.8) => new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, toneMapped: false, fog: false }));
  const moon = wire(new THREE.IcosahedronGeometry(16, 2), "#e8fbff", 0.7); moon.position.set(sx * 46, 30, 0); moon.userData.spin = 0.05; g.add(moon);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(19, 40), GLOW("#00f0ff", 0.12)); halo.position.copy(moon.position); halo.lookAt(0, 30, 0); g.add(halo);
  around(26, 16, 34, (x, z, i) => { const s = rr(1.2, 3.4), c = wire(new THREE.BoxGeometry(s, s, s), i % 3 ? "#00f0ff" : "#ff3df0");
    c.position.set(x, rr(3, 16), z); c.rotation.set(rr(0, 3), rr(0, 3), 0); c.userData.bob = 1; c.userData.flat = 1; g.add(c);
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(s * 0.5, s * 0.5, s * 0.5), GLOW(i % 3 ? "#00f0ff" : "#ff3df0", 0.25)), x, c.position.y, z)); });
  // ICE: translucent firewall panels with a hex lattice
  const hex = canvasTex(256, 256, (x, w, h) => { x.strokeStyle = "#00f0ff"; x.lineWidth = 3; for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) { const cx = c * 32 + (r % 2) * 16, cy = r * 28; x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14); } x.closePath(); x.stroke(); } });
  for (const z of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.MeshBasicMaterial({ map: hex, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.position.set(0, 7, z * 22); g.add(m); }
  // data rain: thin glowing columns
  around(40, 14, 36, (x, z) => { const h = rr(8, 26); g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), GLOW("#7ff8ff", 0.5)), x, h / 2 + rr(2, 10), z)); });
}
// Berserk (Maine): a wrecked Night City block seen through the implant's red haze: crushed cars, burning barrels,
// bent street lights, warning beacons and a giant cracked red HUD ring behind him.
function berserkBlock(g, sx) {
  const metal = M("#2a2224"), rust = M("#5a2a1a"), red = M("#ff3b3b", 1.4), fire = GLOW("#ff7a2a", 0.6);
  around(14, 16, 30, (x, z) => { const car = new THREE.Group(); car.position.set(x, 0, z); car.rotation.set(rr(-0.2, 0.2), rr(0, 6), rr(-0.4, 0.4));
    car.add(at(box(4.2, 1.1, 2, rust), 0, 0.7, 0), at(box(2.2, 0.8, 1.8, metal), -0.3, 1.5, 0)); car.children[1].rotation.z = rr(-0.4, 0.4); g.add(car); });
  around(12, 14, 26, (x, z) => { g.add(at(cyl(0.6, 0.6, 1.6, metal), x, 0.8, z)); const f = cone(0.7, 2.2, fire, 8); f.position.set(x, 2.4, z); f.userData.flat = 1; g.add(f); });
  around(10, 20, 30, (x, z) => { const pole = cyl(0.15, 0.2, 9, metal, 6); pole.position.set(x, 4.5, z); pole.rotation.z = rr(-0.5, 0.5); g.add(pole); g.add(at(ball(0.5, red, 8), x, rr(2, 8), z)); });
  around(24, 28, 40, (x, z) => { const h = rr(10, 26), w = rr(4, 8); g.add(at(box(w, h, w, M("#140808")), x, h / 2, z)); g.add(at(box(w + 0.1, 0.3, w + 0.1, red), x, rr(2, h - 1), z)); });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(15, 0.6, 8, 48, Math.PI * 1.7), GLOW("#ff2a2a", 0.7)); ring.position.set(sx * 40, 18, 0); ring.lookAt(0, 18, 0); ring.userData.spin = 0.2; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(11, 0.3, 6, 40, Math.PI * 1.2), GLOW("#ff6a3a", 0.6)); ring2.position.copy(ring.position); ring2.lookAt(0, 18, 0); ring2.userData.spin = -0.35; g.add(ring2);
}

// Perona: Thriller Bark (the ghost-ship island): the crooked mansion behind her, dead twisted trees, gravestones, pumpkins,
// floating pink ghosts and bats
// Mahoraga's domain: a giant Dharma wheel hangs in the black sky behind him (`DomWheel`, its `spin` child is turned one notch per
// adaptation by match.wheelTurn), shadow-water pools on the floor and a ring of black stone teeth
function dharmaWheel(g, sx) {
  const gold = M("#c9a85a", 0.35), dark = M("#16161a"), glow = GLOW("#f2d27a", 0.35), ink = GLOW("#000000", 0.0);
  const W = new THREE.Group(); W.name = "DomWheel"; W.position.set(sx * 34, 26, 0); W.rotation.y = Math.PI / 2;
  const spin = new THREE.Group(); spin.name = "spin"; W.add(spin);
  const R = 14;
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(R, 1.1, 10, 64), gold));
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(R * 0.32, 0.8, 8, 32), gold));
  spin.add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.6, 24).rotateX(Math.PI / 2), dark));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, arm = new THREE.Group(); arm.rotation.z = a;
    arm.add(at(box(0.9, R - 2, 0.9, gold), 0, R / 2 + 1, 0));
    const handle = cyl(0.8, 0.8, 5, gold, 10); handle.position.set(0, R + 3, 0); arm.add(handle);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 8), gold); knob.position.set(0, R + 6, 0); arm.add(knob);
    spin.add(arm);
  }
  const halo = new THREE.Mesh(new THREE.RingGeometry(R - 3, R + 8, 64), glow); halo.position.z = -1; spin.add(halo);
  g.add(W);
  // shadow water: dark glossy pools with pale rims
  for (let i = 0; i < 14; i++) {
    const x = rr(-30, 30), z = rr(-22, 22); if (Math.abs(x) < 10 && Math.abs(z) < 6) continue;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(rr(2, 6), 32), M("#020204")); pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.02, z); pool.userData.flat = true; g.add(pool);
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.04, 48), GLOW("#e8dcb8", 0.25)); rim.rotation.x = -Math.PI / 2; rim.scale.setScalar(pool.geometry.parameters.radius);
    rim.position.set(x, 0.03, z); rim.userData.flat = true; g.add(rim);
  }
  // black stone teeth around the arena
  around(26, 30, 40, (x, z) => { const h = rr(6, 18); const t = cyl(0.2, rr(1.2, 2.4), h, dark, 6); g.add(at(t, x, h / 2, z, rr(0, 3))); });
  void ink;
}

// Zoro (Asura): a graveyard of swords stuck in the ground, red Wano torii, giant purple slash marks across the sky and the
// three-headed, six-armed Asura apparition looming behind him, a sword in every hand and one in each mouth (nine swords)
function katana(len, wrap) {
  const k = new THREE.Group(), steel = M("#d8dce6", 0.15), gold = M("#c9a24a", 0.2);
  k.add(at(box(0.13, len, 0.035, steel), 0, len / 2, 0));
  const tip = cone(0.075, 0.5, steel, 4); tip.position.y = len + 0.25; tip.rotation.y = Math.PI / 4; tip.scale.z = 0.3; k.add(tip);
  k.add(at(cyl(0.22, 0.22, 0.06, gold, 10), 0, 0, 0));
  k.add(at(box(0.12, len * 0.28, 0.12, M(wrap)), 0, -len * 0.14, 0));
  return k;
}
function purgatory(g, sx) {
  const WRAPS = ["#111116", "#f2f0ea", "#b3122a", "#3a1a5a"];
  around(64, 12.5, 32, (x, z, i) => {   // the sword graveyard: blades buried point-down at odd angles
    const k = katana(rr(1.6, 3), WRAPS[i % 4]); k.rotation.set(Math.PI + rr(-0.35, 0.35), rr(0, 6), rr(-0.35, 0.35)); k.position.set(x, rr(1.6, 2.6), z); g.add(k);
  });
  for (const zz of [-24, 24]) for (const xx of [-14, 14]) {   // red torii
    const t = new THREE.Group(); t.position.set(xx, 0, zz); const red = M("#b3122a"), blk = M("#141012");
    for (const px of [-3, 3]) t.add(at(cyl(0.35, 0.42, 9, red, 10), px, 4.5, 0));
    t.add(at(box(9.4, 0.7, 0.9, blk), 0, 9.3, 0), at(box(8.2, 0.45, 0.6, red), 0, 7.6, 0), at(box(0.5, 1.4, 0.4, red), 0, 8.4, 0));
    face(t); g.add(t);
  }
  for (let i = 0; i < 6; i++) {   // giant crescent slashes in the sky, crossed in pairs
    const arc = new THREE.Mesh(new THREE.TorusGeometry(rr(14, 22), rr(0.35, 0.7), 6, 48, rr(1.4, 2.2)), GLOW(i % 3 ? "#d36bff" : "#ff3d8a", 0.55));
    arc.position.set(rr(-40, 40), rr(22, 36), (i % 2 ? 1 : -1) * rr(28, 44)); arc.rotation.set(rr(-0.4, 0.4), rr(-0.6, 0.6), (i % 2 ? 0.8 : -0.8) + rr(-0.3, 0.3));
    g.add(arc);
  }
  // Asura apparition behind the domain owner (faces the court)
  const A = new THREE.Group(); A.position.set(sx * 40, 0, 0);
  const shade = M("#1a0a26", 0.25), aura = GLOW("#b04aff", 0.22), eye = M("#ff3a5a", 3);
  A.add(at(cone(9, 26, shade, 16), 0, 13, 0));   // robe of smoke
  const auraShell = at(cone(12, 32, aura, 16), 0, 15, 0); A.add(auraShell);
  for (const [ang, hx] of [[0, 0], [-0.9, -3.2], [0.9, 3.2]]) {   // three heads, each biting a sword
    const hd = new THREE.Group(); hd.position.set(hx, 27, ang ? -1.5 : 0); hd.rotation.y = ang;
    hd.add(ball(2.6, shade, 16));
    for (const ex of [-0.9, 0.9]) hd.add(at(box(0.8, 0.22, 0.2, eye), ex, 0.5, 2.4));
    for (const hx2 of [-1.3, 1.3]) { const horn = at(cone(0.35, 2.2, shade, 6), hx2, 2.6, 0); horn.rotation.z = -hx2 * 0.3; hd.add(horn); }
    const bite = katana(6, "#f2f0ea"); bite.scale.set(2.5, 1, 2.5); bite.rotation.z = Math.PI / 2; bite.position.set(3, -0.9, 2.2); hd.add(bite);
    A.add(hd);
  }
  for (const side of [-1, 1]) for (const [y, lift] of [[22, 0.5], [18, 0.95], [14, 1.4]]) {   // six arms, each holding a sword
    const arm = new THREE.Group(); arm.position.set(side * 5, y, 0.8); arm.rotation.z = side * -lift;
    arm.add(at(cyl(0.7, 1, 9, shade, 8), 0, 4.5, 0));
    arm.add(at(ball(1.2, shade, 10), 0, 9.2, 0));
    const sw = katana(11, side > 0 ? "#3a1a5a" : "#b3122a"); sw.scale.set(3.2, 1, 3.2); sw.position.set(0, 9.2, 0.6); sw.rotation.z = side * 0.25; arm.add(sw);
    A.add(arm);
  }
  face(A); g.add(A);
}
function thrillerBark(g, sx) {
  const wall = M("#3a2a44"), roof = M("#1e1426"), win = M("#ffd27a", 1.2), wood = M("#2a1c22"), stone = M("#6a6474"), pink = GLOW("#ff9ad5", 0.55);
  const house = new THREE.Group(); house.position.set(sx * 40, 0, 0);
  for (const [x, z, w, h] of [[0, 0, 14, 16], [-9, 6, 8, 22], [9, -6, 8, 20], [0, -9, 6, 28]]) {
    const b = at(box(w, h, w * 0.8, wall), x, h / 2, z); b.rotation.z = rr(-0.06, 0.06); house.add(b);
    const r = at(cone(w * 0.75, w * 0.9, roof, 4), x, h + w * 0.42, z, Math.PI / 4); r.rotation.z = rr(-0.15, 0.15); house.add(r);
    for (let i = 0; i < 3; i++) house.add(at(box(1.2, 1.8, 0.2, win), x + rr(-w / 3, w / 3), rr(3, h - 2), z + w * 0.41));
  }
  face(house); g.add(house);
  around(16, 18, 30, (x, z) => {   // dead trees: a bent trunk and three crooked branches
    const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = rr(0, 6);
    const tr = at(cyl(0.25, 0.7, 7, wood, 6), 0, 3.5, 0); tr.rotation.z = rr(-0.25, 0.25); t.add(tr);
    for (let i = 0; i < 3; i++) { const br = at(cyl(0.06, 0.2, 3.2, wood, 5), rr(-0.5, 0.5), rr(4.5, 6.8), 0, rr(0, 6)); br.rotation.z = rr(0.7, 1.3) * (i % 2 ? 1 : -1); t.add(br); }
    g.add(t);
  });
  around(26, 13, 20, (x, z) => { const s = at(box(1, 1.6, 0.3, stone), x, 0.8, z); s.lookAt(0, 0.8, 0); s.rotation.z = rr(-0.2, 0.2); g.add(s); g.add(at(box(0.18, 0.9, 0.12, stone), x, 2, z)); });
  around(10, 14, 22, (x, z) => { const pk = at(ball(0.7, M("#ff8a2a", 0.3), 10), x, 0.55, z); pk.scale.y = 0.8; g.add(pk); });
  around(14, 12, 26, (x, z) => { const gh = at(ball(rr(0.8, 1.6), pink, 12), x, rr(5, 12), z); gh.scale.y = 1.25; gh.userData.bob = 1; g.add(gh); });
  around(20, 16, 34, (x, z) => { const bat = at(box(1.4, 0.08, 0.5, M("#0a0610")), x, rr(9, 20), z, rr(0, 6)); bat.userData.bob = 1; g.add(bat); });
}

export function buildProps(themeId, ownerX = 0) {
  seed = 1 + [...themeId].reduce((a, c) => a + c.charCodeAt(0), 0) * 97;
  const group = new THREE.Group(), sx = ownerX >= 0 ? 1 : -1;
  (sets[themeId] || (() => {}))(group, sx);
  group.traverse((o) => { if (o.isMesh && !o.material.blending) o.castShadow = false; });
  const items = [...group.children];
  const base = items.map((o) => o.position.y);
  return {
    group,
    update(t, grow) {
      // rise out of the ground (flat things just fade in with the dome)
      for (let i = 0; i < items.length; i++) {
        const o = items[i], u = o.userData;
        o.visible = !u.hidden && grow > 0.05;
        if (!u.flat) o.position.y = base[i] - (1 - grow) * 30;
        if (u.spin) o.rotation.z += u.spin * 0.016;
        if (u.bob) o.position.y += Math.sin(t * 0.8 + i) * 0.4;
        if (u.fall) o.position.y = base[i] - Math.min(14, t * 1.2) - (1 - grow) * 30;
      }
    },
    // domain clash: keep only the props on this domain's side of the seam
    split(keep, seam) { for (const o of items) o.userData.hidden = keep !== 0 && keep * (o.position.x - seam) < 0; },
    // (canvas textures too: each domain paints new ones, up to 1024², and leaking them every awakening filled GPU memory)
    dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { if (m.map?.isCanvasTexture) m.map.dispose(); if (!m.gradientMap) m.dispose?.(); } }); group.parent?.remove(group); },
  };
}

// shared kit for the boss arenas (bossarena.js)
export const kit = { M, GLOW, box, cyl, ball, cone, at, face, around, rr, canvasTex, skullPile, ship, clockFace, gear, reseed: (n) => { seed = n; }, sets };
