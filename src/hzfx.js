// Event Horizon R1 black hole + R2 Tidal Lock visuals, anime-impact style (owner, 2026-12-12: "like the ones in the tiktoks i sent",
// the two Roblox "Claude VFX" clips): a dark cracked orb with a magenta core, white starburst spike lines, crescent swirl slashes,
// flying debris cubes, a glowing crack decal on the floor, a light pillar and inward speed lines. Render-time only (no gameplay):
// match.js calls these from blackHole / tidalWell / the Tidal Lock grab and ticks `update(clock)` every frame. Driven by the match
// clock (sim / replay time), so pause and clip scrubbing freeze them like everything else.
import * as THREE from "three";
import { fxK } from "./gfx.js";

const PINK = new THREE.Color("#ff5ad1"), VIOLET = new THREE.Color("#b46bff"), WHITE = new THREE.Color("#ffffff");
const hdr = (c, k) => c.clone().multiplyScalar(k);
const rnd = (a, b) => a + Math.random() * (b - a);

// ---- canvas textures (made once, shared)
let TX = null;
function canvas(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function toTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function crackPath(g, x, y, a, len, w, depth) {
  // one jagged branch, splitting as it goes
  g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    a += rnd(-0.45, 0.45); const l = len / steps;
    x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y);
    if (depth > 0 && Math.random() < 0.35) { g.stroke(); crackPath(g, x, y, a + rnd(-1, 1), len * 0.45, w * 0.6, depth - 1); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); }
  }
  g.stroke();
}
function makeTex() {
  // floor crack: branching magenta cracks with white cores from the middle out
  const [cc, cg] = canvas(512); cg.lineCap = "round"; cg.lineJoin = "round";
  const seeds = []; for (let i = 0; i < 10; i++) seeds.push([i / 10 * Math.PI * 2 + rnd(-0.2, 0.2), rnd(150, 235)]);
  for (const pass of [[14, "rgba(255,70,200,0.55)", 18], [5, "rgba(255,120,230,0.95)", 6], [1.6, "rgba(255,255,255,1)", 0]]) {
    cg.strokeStyle = pass[1]; cg.shadowColor = "rgba(255,60,200,1)"; cg.shadowBlur = pass[2];
    Math.random = mulberry(7);   // same branches every pass
    for (const [a, l] of seeds) crackPath(cg, 256, 256, a, l, pass[0], 2);
    Math.random = RAND;
  }
  const rg = cg.createRadialGradient(256, 256, 0, 256, 256, 90); rg.addColorStop(0, "rgba(255,120,230,0.8)"); rg.addColorStop(1, "rgba(255,60,200,0)");
  cg.shadowBlur = 0; cg.fillStyle = rg; cg.fillRect(0, 0, 512, 512);
  // starburst: thin white wedges of random length + a hot middle
  const [sc, sg] = canvas(256);
  for (let i = 0; i < 44; i++) {
    const a = rnd(0, Math.PI * 2), l = rnd(55, 126), w = rnd(1.5, 5.5);
    const gr = sg.createLinearGradient(128, 128, 128 + Math.cos(a) * l, 128 + Math.sin(a) * l);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.8, "rgba(255,255,255,0.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); sg.fillStyle = gr;
    sg.beginPath(); sg.moveTo(128 - Math.sin(a) * w, 128 + Math.cos(a) * w); sg.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l);
    sg.lineTo(128 + Math.sin(a) * w, 128 - Math.cos(a) * w);
    // ink edge so the white reads on the bright court (drawn with normal blending, anime style)
    sg.shadowColor = "rgba(70,8,60,0.85)"; sg.shadowBlur = 4; sg.fill(); sg.shadowBlur = 0;
  }
  const sr = sg.createRadialGradient(128, 128, 0, 128, 128, 22); sr.addColorStop(0, "rgba(255,255,255,1)"); sr.addColorStop(1, "rgba(255,255,255,0)");
  sg.fillStyle = sr; sg.fillRect(0, 0, 256, 256);
  // crescent slash: a moon shape, white edge fading to pink
  const [kc, kg] = canvas(256);
  kg.shadowColor = "rgba(80,6,70,0.9)"; kg.shadowBlur = 7; kg.fillStyle = "#fff";
  kg.beginPath(); kg.arc(128, 128, 112, 0, Math.PI * 2); kg.fill();
  kg.globalCompositeOperation = "destination-out"; kg.shadowBlur = 0; kg.beginPath(); kg.arc(146, 120, 106, 0, Math.PI * 2); kg.fill();
  kg.globalCompositeOperation = "source-atop"; const kgr = kg.createLinearGradient(0, 0, 256, 0);
  kgr.addColorStop(0, "#ffffff"); kgr.addColorStop(0.45, "#ffd0f4"); kgr.addColorStop(1, "#ff5ad1"); kg.fillStyle = kgr; kg.fillRect(0, 0, 256, 256);
  // the orb: near-black disc, magenta cracks inside, hot pink rim
  const [oc, og] = canvas(256);
  const org = og.createRadialGradient(128, 128, 20, 128, 128, 100); org.addColorStop(0, "#05000a"); org.addColorStop(0.75, "#1a0430"); org.addColorStop(0.93, "#ff4fd0"); org.addColorStop(1, "rgba(255,79,208,0)");
  og.fillStyle = org; og.beginPath(); og.arc(128, 128, 104, 0, Math.PI * 2); og.fill();
  og.save(); og.beginPath(); og.arc(128, 128, 90, 0, Math.PI * 2); og.clip(); og.lineCap = "round";
  for (const pass of [[5, "rgba(255,60,200,0.7)", 10], [1.4, "rgba(255,230,250,1)", 0]]) {
    og.strokeStyle = pass[1]; og.shadowColor = "rgba(255,60,200,1)"; og.shadowBlur = pass[2]; Math.random = mulberry(3);
    for (let i = 0; i < 6; i++) crackPath(og, 128 + rnd(-30, 30), 128 + rnd(-30, 30), rnd(0, 6.3), rnd(50, 90), pass[0], 1);
    Math.random = RAND;
  }
  og.restore();
  // soft glow + vertical fade (pillar)
  const [gc, gg] = canvas(128); const ggr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
  ggr.addColorStop(0, "rgba(255,255,255,1)"); ggr.addColorStop(0.35, "rgba(255,255,255,0.45)"); ggr.addColorStop(1, "rgba(255,255,255,0)"); gg.fillStyle = ggr; gg.fillRect(0, 0, 128, 128);
  const [pc, pg] = canvas(4, 128); const pgr = pg.createLinearGradient(0, 128, 0, 0);
  pgr.addColorStop(0, "rgba(255,255,255,1)"); pgr.addColorStop(0.6, "rgba(255,255,255,0.35)"); pgr.addColorStop(1, "rgba(255,255,255,0)"); pg.fillStyle = pgr; pg.fillRect(0, 0, 4, 128);
  return { crack: toTex(cc), spikes: toTex(sc), crescent: toTex(kc), orb: toTex(oc), glow: toTex(gc), pillar: toTex(pc) };
}
const RAND = Math.random;
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const inkMat = (map, color, o = 1) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });
const addMat = (map, color, o = 1) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });
const spr = (map, color, blend = THREE.AdditiveBlending) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, blending: blend, depthWrite: false, toneMapped: false, fog: false }));
const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const fade = (t, a, b) => 1 - Math.min(1, Math.max(0, (t - a) / (b - a)));

export class HzFX {
  constructor(scene) {
    this.scene = scene; this.list = []; this.now = 0;
    TX ||= makeTex(); this.tx = TX;
    this.box = new THREE.BoxGeometry(1, 1, 1); this.plane = new THREE.PlaneGeometry(1, 1);
    this.tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 24, 1, true); this.tube.translate(0, 0.5, 0);
    this.rockM = new THREE.MeshBasicMaterial({ color: 0x2a1640, fog: false });
  }
  add(o, tick) { this.scene.add(o); this.list.push({ o, tick, t0: this.now }); }
  update(now) {
    this.now = now;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i], t = now - e.t0;
      if (t < 0 || e.tick(t) === false) { this.scene.remove(e.o); this.free(e.o); this.list.splice(i, 1); }
    }
  }
  free(o) { o.traverse((c) => { if (c.geometry && c.geometry !== this.box && c.geometry !== this.plane && c.geometry !== this.tube) c.geometry.dispose(); if (c.material && c.material !== this.rockM) c.material.dispose(); }); }
  dispose() { for (const e of this.list) { this.scene.remove(e.o); this.free(e.o); } this.list = []; this.box.dispose(); this.plane.dispose(); this.tube.dispose(); this.rockM.dispose(); }

  // debris cubes thrown out of `at` (dark chunks, spin, fall, settle on the floor)
  debris(at, n, speed, up) {
    const g = new THREE.Group(), R = [];
    n = Math.max(2, Math.round(n * fxK()));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.box, this.rockM), s = rnd(0.08, 0.22); m.scale.setScalar(s);
      const a = rnd(0, Math.PI * 2), v = rnd(0.5, 1) * speed;
      R.push({ m, s, p: at.clone(), v: new THREE.Vector3(Math.cos(a) * v, rnd(0.6, 1.2) * up, Math.sin(a) * v), w: new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)) });
      g.add(m);
    }
    let last = 0;
    this.add(g, (t) => {
      const dt = Math.min(0.05, t - last); last = t;
      for (const r of R) {
        r.v.y -= 14 * dt; r.p.addScaledVector(r.v, dt);
        if (r.p.y < r.s * 0.5) { r.p.y = r.s * 0.5; r.v.multiplyScalar(0.4); r.v.y = Math.abs(r.v.y) * 0.3; r.w.multiplyScalar(0.5); }
        r.m.position.copy(r.p); r.m.rotation.x += r.w.x * dt; r.m.rotation.y += r.w.y * dt; r.m.rotation.z += r.w.z * dt;
        r.m.scale.setScalar(r.s * fade(t, 1.1, 1.6));
      }
      return t < 1.6;
    });
  }

  // floor crack decal under a point (pops in, glows, fades)
  crack(x, z, size, hold = 0.6) {
    const m = new THREE.Mesh(this.plane, addMat(this.tx.crack, hdr(PINK, 1.6))); m.rotation.x = -Math.PI / 2; m.rotation.z = rnd(0, 6.3);
    m.position.set(x, 0.04, z); m.renderOrder = 2;
    this.add(m, (t) => { m.scale.setScalar(size * (0.55 + 0.45 * ease(t / 0.08))); m.material.opacity = (t < hold ? 1 : fade(t, hold, hold + 0.8)) * (0.85 + 0.15 * Math.sin(t * 30)); return t < hold + 0.8; });
  }

  // the anime impact: flash, starburst spikes, crescent slashes, pillar, debris, floor crack
  impact(at, k = 1, opts = {}) {
    const g = new THREE.Group(); g.position.copy(at);
    const flash = spr(this.tx.glow, hdr(new THREE.Color("#ffc4f0"), 1.4)), spikeW = spr(this.tx.spikes, WHITE, THREE.NormalBlending), spikeP = spr(this.tx.spikes, new THREE.Color("#ff7ad8"), THREE.NormalBlending);
    spikeW.material.rotation = rnd(0, 6.3); spikeP.material.rotation = rnd(0, 6.3);
    g.add(flash, spikeP, spikeW); spikeP.renderOrder = 4; spikeW.renderOrder = 5;
    const cres = [];
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(this.plane, inkMat(this.tx.crescent, i ? new THREE.Color("#ff9be4") : WHITE)); c.renderOrder = 4;
      const piv = new THREE.Group(); piv.rotation.set(rnd(-1.2, 1.2), rnd(0, 6.3), rnd(-0.5, 0.5)); piv.add(c); g.add(piv);
      cres.push({ c, w: rnd(9, 15) * (Math.random() < 0.5 ? -1 : 1), s: k * rnd(1.8, 2.8) });
    }
    const pillar = new THREE.Mesh(this.tube, addMat(this.tx.pillar, hdr(new THREE.Color("#e070ff"), 1.1)));
    pillar.position.y = -at.y; g.add(pillar);
    this.add(g, (t) => {
      flash.scale.setScalar(k * (1.2 + 2.6 * ease(t / 0.1))); flash.material.opacity = 0.7 * fade(t, 0.03, 0.16);
      const s = k * (1.2 + 2.4 * ease(t / 0.22));
      spikeW.scale.setScalar(s); spikeP.scale.setScalar(s * 1.25); spikeW.material.opacity = fade(t, 0.12, 0.34); spikeP.material.opacity = 0.8 * fade(t, 0.1, 0.4);
      for (const q of cres) { q.c.rotation.z = q.w * t * 0.25 + 1; q.c.scale.setScalar(q.s * (0.6 + 0.4 * ease(t / 0.15))); q.c.material.opacity = fade(t, 0.2, 0.6); }
      const pk = opts.pillar ?? 1; pillar.visible = pk > 0;
      pillar.scale.set(k * 0.9 * pk * (1 - 0.8 * ease((t - 0.08) / 0.5)), (at.y + 5 * k) * ease(t / 0.1), k * 0.9 * pk * (1 - 0.8 * ease((t - 0.08) / 0.5)));
      pillar.material.opacity = 0.7 * fade(t, 0.12, 0.5);
      return t < 0.65;
    });
    if (opts.debris !== false) this.debris(at.clone(), 9 * k, 5 * k, 5);
    if (opts.crack !== false) this.crack(at.x, at.z, 3.4 * k);
  }

  // R1: the black hole that catches a shot. Speed lines rush in, a dark cracked orb with a hot rim and a spinning lens ring holds,
  // then it bursts (impact) as the shot is flung back. ~1.2 s (owner's number for the black hole).
  blackHole(at) {
    const g = new THREE.Group(); g.position.copy(at); g.position.y = Math.max(0.6, at.y);
    const halo = spr(this.tx.glow, hdr(new THREE.Color("#9a3cff"), 1.6));
    const orb = spr(this.tx.orb, new THREE.Color(1, 1, 1), THREE.NormalBlending); orb.renderOrder = 3;
    const lens = new THREE.Mesh(this.plane, addMat(this.tx.crescent, hdr(PINK, 2)));
    const lens2 = new THREE.Mesh(this.plane, addMat(this.tx.crescent, hdr(WHITE, 1.6)));
    const tilt = new THREE.Group(); tilt.rotation.x = -1.15; tilt.add(lens, lens2); g.add(halo, tilt, orb);
    // speed lines: segments that slide in toward the middle
    const N = 28, pos = new Float32Array(N * 6), dirs = [];
    for (let i = 0; i < N; i++) { const d = new THREE.Vector3(rnd(-1, 1), rnd(-0.7, 0.9), rnd(-1, 1)).normalize(); dirs.push([d, rnd(2.2, 3.6), rnd(0, 0.12)]); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: hdr(new THREE.Color("#ffc6f2"), 2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    g.add(lines);
    let burst = false;
    this.add(g, (t) => {
      // in: 0-0.3 s lines rush in + orb grows; hold to 0.8 s; burst at 0.8; orb collapses by 1.0
      for (let i = 0; i < N; i++) {
        const [d, r0, dl] = dirs[i], u = ease((t - dl) / 0.32), r = r0 * (1 - u), l = 0.8 * (1 - u) + 0.05;
        pos.set([d.x * r, d.y * r, d.z * r, d.x * (r + l), d.y * (r + l), d.z * (r + l)], i * 6);
      }
      lg.attributes.position.needsUpdate = true; lines.material.opacity = t < 0.4 ? 1 : 0; lines.visible = t < 0.4;
      const grow = ease(t / 0.22), col = t < 0.8 ? 1 : fade(t, 0.8, 1.0), wob = 1 + 0.05 * Math.sin(t * 40);
      orb.scale.setScalar(Math.max(0.001, 1.25 * grow * col * wob)); halo.scale.setScalar(3.4 * grow * col); halo.material.opacity = 0.55 * col;
      lens.scale.setScalar(2.6 * grow * col); lens2.scale.setScalar(2.2 * grow * col); lens.rotation.z = -t * 9; lens2.rotation.z = -t * 9 + Math.PI;
      lens.material.opacity = lens2.material.opacity = col;
      if (!burst && t >= 0.8) { burst = true; this.impact(g.position.clone(), 0.9); }
      return t < 1.05;
    });
  }

  // R4 Time Dilation Field: a clock dial on the owner's half (ticks + two hands turning slowly) and a pale-blue time-glass wall at the net
  dilation(side, dur, COURT) {
    if (!this.tx.dial) {
      const [c, g] = canvas(512); g.translate(256, 256); g.strokeStyle = "#fff"; g.shadowColor = "rgba(120,200,255,1)"; g.shadowBlur = 10;
      g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 240, 0, Math.PI * 2); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 200, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, l = i % 5 ? 14 : 34; g.lineWidth = i % 5 ? 2 : 6; g.beginPath(); g.moveTo(Math.cos(a) * 236, Math.sin(a) * 236); g.lineTo(Math.cos(a) * (236 - l), Math.sin(a) * (236 - l)); g.stroke(); }
      this.tx.dial = toTex(c);
    }
    const g = new THREE.Group(), cx = side * COURT.halfL * 0.5, R = Math.min(COURT.halfL * 0.5, COURT.halfW) * 1.05;
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), addMat(this.tx.dial, hdr(new THREE.Color("#9fd8ff"), 1.3))); dial.rotation.x = -Math.PI / 2; dial.position.set(cx, 0.05, 0); dial.scale.setScalar(R * 2);
    const hand = (len, w) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), addMat(this.tx.glow, hdr(new THREE.Color("#cfeeff"), 1.5))); m.geometry.translate(0, len / 2, 0); const piv = new THREE.Group(); piv.rotation.x = -Math.PI / 2; piv.position.set(cx, 0.06, 0); piv.add(m); return piv; };
    const h1 = hand(R * 0.8, 0.35), h2 = hand(R * 0.55, 0.5);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(COURT.halfW * 2.2, 4), addMat(this.tx.pillar, hdr(new THREE.Color("#8fd0ff"), 1))); wall.rotation.y = Math.PI / 2; wall.position.set(side * 0.05, 0, 0); wall.geometry.translate(0, 2, 0);
    g.add(dial, h1, h2, wall);
    this.add(g, (t) => {
      const k = Math.min(1, t / 0.2) * fade(t, dur, dur + 0.4);
      dial.material.opacity = 0.75 * k; wall.material.opacity = 0.35 * k * (0.8 + 0.2 * Math.sin(t * 9));
      for (const [hh, sp] of [[h1, 0.6], [h2, 0.12]]) { hh.children[0].material.opacity = 0.9 * k; hh.rotation.z = -t * sp; }
      dial.rotation.z = t * 0.2; return t < dur + 0.4;
    });
  }

  // R2 Tidal Lock well dressing: glowing floor cracks under the pool, two crescent slashes circling flat on the floor, and rocks
  // lifting off and spiralling over it. Children of the well group (match.tidalWell removes / disposes it); returns a per-frame
  // tick(t, k = shown 0..1, flare = grab 1..0).
  wellDress(g) {
    // own geometry / material: the well's removal disposes everything under it
    const plane = new THREE.PlaneGeometry(1, 1), box = new THREE.BoxGeometry(1, 1, 1), rockM = this.rockM.clone();
    const crack = new THREE.Mesh(plane, addMat(this.tx.crack, hdr(PINK, 1.3))); crack.rotation.x = -Math.PI / 2; crack.position.y = 0.006; crack.scale.setScalar(4.6);
    const ring = new THREE.Group(); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
    const cs = [0, 1].map((i) => { const c = new THREE.Mesh(plane, addMat(this.tx.crescent, hdr(i ? PINK : WHITE, 1.4))); c.scale.setScalar(3.3 - i * 0.5); c.rotation.z = i * Math.PI; ring.add(c); return c; });
    const rocks = [];
    for (let i = 0, n = Math.max(3, Math.round(7 * fxK())); i < n; i++) {
      const m = new THREE.Mesh(box, rockM); m.scale.setScalar(rnd(0.08, 0.18)); g.add(m);
      rocks.push({ m, a: rnd(0, 6.3), r: rnd(0.5, 1.4), h: rnd(0.4, 1.8), sp: rnd(1.2, 2.4), ph: rnd(0, 6.3), w: rnd(1, 4) });
    }
    g.add(crack, ring);
    return (t, k, flare) => {
      crack.material.opacity = k * (0.55 + 0.25 * Math.sin(t * 6) + 0.6 * flare); crack.rotation.z = t * 0.15;
      ring.rotation.z = t * 5; for (const c of cs) c.material.opacity = k * (0.7 + 0.3 * flare);
      for (const r of rocks) {
        const lift = Math.min(1, t / 0.6), a = r.a + t * r.sp, rr = r.r * (1 - 0.25 * flare);
        r.m.position.set(Math.cos(a) * rr, 0.1 + lift * (r.h + 0.15 * Math.sin(t * 2 + r.ph)) * (1 + 0.6 * flare), Math.sin(a) * rr);
        r.m.rotation.set(t * r.w, t * r.w * 0.7, 0); r.m.visible = k > 0.05;
      }
    };
  }
}
