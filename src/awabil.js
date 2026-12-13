// Awakening abilities (owner, 2026-12-09: "make the techniques do more than +10% ___ ... involve stuff from the characters' anime";
// only for awakenings, not Q skills; compromises so none is too strong or too weak; not every one adds a helper on court).
// Gated by upd("dom") (dev.html → Updates). Five kinds of ability:
//   savers   - something on the owner's court returns a shot (afterimage, Read Block wall, Mikasa, flame lion, Zoro as Asura,
//              vines, Liebe, Susanoo, yo-yo, thunder flash, Armored charge). Host / offline decide (like ghostSave) and send a
//              normal hit tagged `as` (+ `ax` = where the helper stood) so every client draws it.
//   shots    - the owner's own shots change: portal drop from the sky (`tp`), The World freeze + new direction (`tp.hold`), net
//              cut lower (`ln`), skimmer drops, Black Flash chain, Death Beam pierce (`pc`), Drive Shot decoy (`dc`), wind gust.
//              All of it travels inside the hit, so the shuttle stays deterministic on every client.
//   zones    - court effects on the other team: Gravity craters, Explosion Storm tornado, Decay patches, Malevolent Shrine slash
//              lines, Ice World rink. Each client applies them to its own player / the host's bots (like debuffFoes).
//   events   - things the owner triggers on a timer or an action (Valkyrie water dragon, Berserk shoulder check, Demon-Slayer steal,
//              Quickhack reroute): `{k:"ab", id, a, d}` → go() on every client.
//   starts   - one-off on the awakening itself (Haki faints / cracked rackets, Unlimited Void star flood, Gear 5 rubber court).
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { COURT, step, simulate, solveShot } from "./shuttle.js";
import { upd } from "./flags.js";
import { SKILL, AWAKEN } from "./skills.js";
import { sfx } from "./sfx.js";
import { prop, fade, dropProp, mikasaId, makeLiebe, dropLiebe, fadeLiebe, preloadLiebe } from "./abmodels.js";

export const LN = 0.62;          // Mugetsu: the net is cut to this fraction of its height for the owner's shots
const R2 = (v) => Math.round(v * 100) / 100;
export const awake = (p) => !!p && (p.kind === "remote" ? (p.remoteBuffs || []).includes("awaken") : p.buffs.awaken > 0);
const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// extra stat multipliers while awakened (player.refreshD, only with the update on)
export const XM = { rubber: { dashSpeed: 1.45 }, berserk: { dashCd: 0.7 }, armored: { dashCd: 0.7 } };

// saver numbers: r = reach of the helper (m), cd = s between saves, low = only shots below this height
const SAVE = {
  blink: { cd: 0, r: 1.5, low: 1.6 },        // each afterimage returns one shot
  wall: { cd: 3.5 },                        // Read Block: low shots crossing the net are stuffed back
  thunder: { cd: 4.5, min: 2.2, max: 6 },   // Sixfold: thunder flash to a shot out of reach, auto power shot
  bolt: { cd: 5, min: 2, max: 6.5 },        // Whirlwind: yo-yo yanks a shot out of reach back over
  titan: { cd: 6 },                         // Mikasa flies in for one shot that would land
  armored: { cd: 2.8, r: 1.9, low: 2.3 },   // Full Hardening: anything that hits the armored body bounces back
  flame: { cd: 2.2, r: 1.9, low: 2.6 },     // Salamander: the flame lion pounces (owner: "doesn't seem to be hitting the birdies": it now leaps for shots up to 2.6 m, before you can reach them)
  asura: { cd: 4, r: 2.6, low: 2.4 },       // Three Thousand Worlds: Zoro himself becomes Asura (owner: no clones); nine swords cut shots near him
  thorns: { cd: 4.5, r: 1.3, low: 0.8 },    // Spirit of Gaia: vine patches catch shots landing in them (each regrows)
  demon: { cd: 5, r: 2.4, low: 2.2 },       // Union Mode: Liebe grabs an enemy smash / technique shot
  susanoo: { cd: 3, r: 2.8, low: 2.6 },     // Perfect Susanoo swats near Madara
};
// zone effects (debuff keys in skills.js DEBUFF; refreshD applies them)
const KEEP = { frost: "iced", rubber: "rubbered", haki: "cracked" };
const ZONE = { crater: "zslow", tornado: "zslow", decay: "zslow", slash: "zcut" };

// a flight from `from` to `tgt` on the same side of the net (solveShot only aims across it): shoot, read the landing, correct
function aimSameSide(from, tgt, vy) {
  const v = [(tgt[0] - from[0]) * 1.2, vy, (tgt[1] - from[2]) * 1.2];
  for (let i = 0; i < 8; i++) {
    const r = simulate({ p: [...from], v: [...v], s: 0, t: 0, dv: 0, j: null, jt: 0 }, 6), L = r.land;
    const ex = tgt[0] - L[0], ez = tgt[1] - L[1];
    if (Math.hypot(ex, ez) < 0.25) return v;
    const T = Math.max(0.3, r.time); v[0] += ex / T; v[2] += ez / T;
  }
  return null;
}

export class AwAbil {
  constructor(m) {
    this.m = m; this.st = new Map(); this.zones = []; this.cd = {}; this.decoys = []; this.pending = []; this.anims = [];
    this.on = upd("dom"); this.vfxOn = upd("vfx"); this.othOn = upd("oth");
    if (this.on) preloadLiebe();   // ~330 KB: Liebe (public/models/liebe.glb), ready before any Union Mode cutscene
  }
  get scene() { return this.m.scene; }
  owns(p) { return p === this.m.local || p.kind === "bot"; }
  host() { const m = this.m; return !m.replay && (!m.net || m.opts.isHost); }
  S(p) { let s = this.st.get(p); if (!s) this.st.set(p, (s = { objs: [], t: 0 })); return s; }
  ready(key, cd) { const t = this.m.time; if (t < (this.cd[key] || 0)) return false; this.cd[key] = t + cd; return true; }
  emit(p, a, d = {}) { this.go(p, a, d); if (this.m.net) this.m.net.send({ k: "ab", id: p.id, a, d }); }
  onNet(m) { const p = this.m.players.find((q) => q.id === m.id); if (p && p !== this.m.local && p.kind !== "bot") this.go(p, m.a, m.d || {}); }
  foes(p) { return this.m.players.filter((q) => q.team !== p.team); }
  immune(q) { return q.buffs.armored || q.buffs.berserk; }
  put(q, k, t) { if (this.immune(q)) return; const had = q.buffs[k]; q.buffs[k] = Math.max(q.buffs[k] || 0, t); if (!had) q.refreshD(); }

  // ---------------------------------------------------------------- helpers (visual)
  add(p, o) { this.scene.add(o); this.S(p).objs.push(o); return o; }
  glowMat(color, opacity = 0.6) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }); }
  // a translucent copy of a player frozen in their current pose (illusions, afterimages, Susanoo)
  ghostOf(p, color, opacity = 0.45, scale = 1) {
    const av = p.avatar; if (!av) return null;
    av.updateWorldMatrix(true, true);
    const g = cloneSkinned(av), mat = this.glowMat(color, opacity);
    g.traverse((o) => { if (o.isMesh) { if (o.userData.outline) o.visible = false; o.material = mat; o.castShadow = false; o.frustumCulled = false; } });
    av.matrixWorld.decompose(g.position, g.quaternion, g.scale); g.scale.multiplyScalar(scale);
    g.userData.mat = mat; g.userData.shared = true;
    return g;
  }
  disc(color, r, opacity = 0.5) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.035; return m;
  }
  // a short helper animation on the frame clock (Match.render dt): step(k 0..1, dt), end()
  anim(life, step, end) { this.anims.push({ t: 0, life, step, end }); }
  handPos(p, n = "HandL") { const b = p.avatar?.getObjectByName(n), v = new THREE.Vector3(); if (b) b.getWorldPosition(v); else v.copy(p.pos).setY(1.1); return v; }
  bfx() { return this.m.vfx.bfx; }
  burst(at, color, size = 1.6) { if (this.vfxOn && this.bfx()) this.bfx().burst(at, color, size); else this.m.fx.emit(at, color, 40, 5, 0.5); }

  // ---------------------------------------------------------------- awakening starts (every client; awakenGoes)
  start(p) {
    if (!this.on) return;
    this.clear(p);
    const m = this.m, id = p.skill, s = this.S(p), side = p.side;
    s.id = id; s.t = 0;
    const foes = this.foes(p).filter((q) => this.owns(q) && !m.replay);
    switch (id) {
      case "asura": { s.big = null; break; }   // the Asura apparition wrapped around Zoro (anim)
      case "thorns": {  // vine patches on your court
        s.vines = [[0.35, -0.55], [0.62, 0.5], [0.82, -0.1]].map(([fx, fz], k) => {
          const x = side * COURT.halfL * fx, z = COURT.halfW * fz, g = new THREE.Group();
          g.add(this.disc("#2f7d3a", 1.3, 0.45));
          for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5 + Math.random() * 0.4, 5), new THREE.MeshLambertMaterial({ color: i % 3 ? "#3f9a49" : "#a33a5a" })); const a = i / 9 * Math.PI * 2; c.position.set(Math.cos(a) * 0.95, 0.25, Math.sin(a) * 0.95); c.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(c); }
          g.position.set(x, 0, z); this.add(p, g);
          return { x, z, key: "thorn" + k, g };
        });
        break;
      }
      case "wall": {    // Read Block: an energy wall rises on your side of the net
        const g = new THREE.Mesh(new THREE.PlaneGeometry(COURT.halfW * 2 + 0.6, 1), this.glowMat("#ffcf6b", 0.32));
        g.rotation.y = Math.PI / 2; g.position.set(side * 0.35, 0, 0); s.wall = this.add(p, g);
        break;
      }
      case "flame": {   // Salamander: a flame lion prowls your court
        const g = new THREE.Group(), body = [];
        const lion = prop("ab_lion", { scale: 2, emissive: ["#ff5a1f", 0.55] });   // the owner's lion model, glowing like Leo Rugiens
        if (lion) { g.add(lion); for (const [x, y, r] of [[0.6, 1.1, 0.9], [-0.2, 1.0, 0.7], [-0.9, 0.9, 0.5]]) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.m.vfx.halo.material.map, color: "#ff7a2d", transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.position.set(x, y, 0); sp.scale.setScalar(r * 2.2); g.add(sp); body.push(sp); } }
        for (const [x, y, z, r] of lion ? [] : [[0, 0.55, 0, 0.5], [0.45, 0.6, 0, 0.42], [-0.45, 0.55, 0, 0.42], [0.85, 0.95, 0, 0.38], [-0.85, 0.75, 0, 0.18]]) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.m.vfx.halo.material.map, color: "#ff7a2d", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
          sp.position.set(x, y, z); sp.scale.setScalar(r * 3); g.add(sp); body.push(sp);
        }
        if (!lion) { const mane = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 8, 20), this.glowMat("#ffd23d", 0.8)); mane.position.set(0.85, 0.95, 0); mane.rotation.y = Math.PI / 2; g.add(mane); g.scale.setScalar(1.5); } g.position.set(side * COURT.halfL * 0.5, 0, 0); s.lion = this.add(p, g); s.lionBody = body; s.lionGoal = g.position.clone(); s.lionM = lion; lion?.play("walk");
        break;
      }
      case "susanoo": { s.big = null; break; }
      case "bolt": {    // Killua's yo-yo dangles from his free hand on its string
        const y = prop("ab_yoyo", { scale: 1.6 });
        if (y) { s.yoyo = this.add(p, y); s.yoStr = this.add(p, new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: "#e8eef5", transparent: true, opacity: 0.8 }))); s.yoStr.frustumCulled = false; }
        break;
      }
      case "frost": {   // Ice World: their half becomes a rink (slippery for its whole length)
        const ice = this.disc("#bfefff", 1, 0.28); ice.geometry.dispose(); ice.geometry = new THREE.PlaneGeometry(COURT.halfL, COURT.halfW * 2);
        ice.position.set(-side * COURT.halfL / 2, 0.03, 0); s.ice = this.add(p, ice);
        break;
      }
      case "rubber": {  // Gear 5: their court turns to rubber, they bounce when they land
        if (m.local && m.local.team !== p.team) m.ui?.popGlowC?.("BOING! RUBBER COURT", "#ffffff");
        break;
      }
      case "haki": {    // Advanced Conqueror's Haki: weak bots faint, everyone else's racket cracks
        for (const q of foes) {
          const lv = q.kind === "bot" ? (m.brains.get(q)?.level ?? 0.5) : 1;
          if (q.kind === "bot" && lv < 0.5 && !q.boss) this.put(q, "fainted", 1.8);
        }
        if (this.vfxOn && this.bfx()) { this.bfx().hakiStorm(p.pos.clone().setY(1.2), 14, 12, 0.6); this.bfx().flash("#b0102a", 0.45, 0.45); }
        break;
      }
      case "domain": case "infinity": {   // Unlimited Void: their screen floods with stars, their HUD drops out
        if (m.local && m.local.team !== p.team && !m.spectate) this.voidFlood(3.6);
        break;
      }
      case "splitter": {   // Mugetsu: the net is cut lower (for this player's shots) - a black-red slash line across it
        const g = new THREE.Mesh(new THREE.PlaneGeometry(0.06, COURT.halfW * 2 + 0.8), this.glowMat("#ff2b3d", 0.9));
        g.rotation.x = -Math.PI / 2; g.rotation.z = 0; g.position.set(0, COURT.netH * LN, 0); s.cut = this.add(p, g);
        // (owner: "no visible change in the net"): the real net drops to the cut height; the part above stays as a faint red ghost
        // (it still stops the other team's shots), so the lowered net reads at a glance
        const net = this.m.scene.getObjectByName("Net"), tape = this.m.scene.getObjectByName("NetTape");
        if (net && !this.netDrop) {
          net.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(net), bot = bb.min.y, top = bb.max.y, k = (COURT.netH * LN - bot) / Math.max(0.1, top - bot);
          const ghost = net.clone(true); ghost.traverse((c) => { if (c.isMesh) { c.material = new THREE.MeshBasicMaterial({ color: "#ff3b4d", transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }); } });
          ghost.userData.shared = true; net.parent.add(ghost); s.objs.push(ghost);
          const sv = [net.scale.y, net.position.y, tape?.position.y];
          const toLocalY = (o, y) => { const v = new THREE.Vector3(0, y, 0); o.parent.worldToLocal(v); return v.y; };
          const p0 = toLocalY(net, bot), pTop = tape ? tape.position.y - (toLocalY(tape, top) - toLocalY(tape, COURT.netH * LN)) : 0;
          this.netDrop = { k, apply: (u) => { net.scale.y = sv[0] * (1 - (1 - k) * u); net.position.y = sv[1] + (p0 - sv[1]) * (1 - net.scale.y / sv[0]); if (tape) tape.position.y = sv[2] + (pTop - sv[2]) * u; } };
          this.netDrop.apply(1);
          (s.undo ||= []).push(() => { net.scale.y = sv[0]; net.position.y = sv[1]; if (tape) tape.position.y = sv[2]; this.netDrop = null; });
        }
        const g2 = new THREE.Mesh(new THREE.PlaneGeometry(0.4, COURT.halfW * 2 + 0.8), this.glowMat("#120208", 0.6)); g2.rotation.x = -Math.PI / 2; g2.position.copy(g.position).setY(g.position.y - 0.01); this.add(p, g2);
        m.fx.emit(new THREE.Vector3(0, COURT.netH, 0), "#ff2b3d", 80, 6, 0.6, 1, 2);
        break;
      }
      case "anti": {    // Black Divider: steal one enemy's technique for one use (owner decides)
        if (this.owns(p) && !m.replay) {
          const v = this.foes(p).filter((q) => q.skill && SKILL[q.skill] && !["overclock", "rumbling", "wheel", "anti"].includes(q.skill))
            .sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
          if (v) this.emit(p, "steal", { v: v.id, s: v.skill });
        }
        break;
      }
    }
  }
  clear(p) {
    const s = this.st.get(p); if (!s) return;
    for (const o of s.objs) { o.parent?.remove(o); o.traverse((c) => { if (c.isMesh || c.isSprite) { if (!c.userData.shared && !o.userData.shared) c.geometry?.dispose(); c.material?.dispose?.(); } }); }
    for (const f of s.undo || []) f();
    this.st.delete(p);
  }
  voidFlood(t) {
    const root = document.body; if (document.querySelector(".voidflood")) return;
    const el = document.createElement("div"); el.className = "voidflood"; el.style.animationDuration = t + "s";
    root.append(el); root.classList.add("voided"); sfx.boom?.();
    setTimeout(() => { el.remove(); root.classList.remove("voided"); }, t * 1000);
  }

  // ---------------------------------------------------------------- owner events (every client)
  go(p, a, d) {
    if (!this.on) return;
    const m = this.m, fx = m.fx;
    if (a === "steal") {
      const v = m.players.find((q) => q.id === d.v), S = SKILL[d.s]; if (!v || !S) return;
      if (this.owns(p)) p.stolen = d.s;
      if (this.owns(v)) v.skillCd = Math.max(v.skillCd || 0, 7);
      // a black orb with the stolen technique's color streaks from the victim to the thief
      const from = v.pos.clone().setY(1.3), to = p.pos.clone().setY(1.3);
      m.vfx.bolt(from, to, "#1a0010", 0.4); m.vfx.beam(from, to, S.color, 0.5);
      this.burst(from, S.color, 1.4);
      if (p === m.local) m.ui?.popGlowC?.("STOLEN: " + S.name.toUpperCase() + " (Q)", S.color);
      if (v === m.local) m.ui?.popGlowC?.("Your technique was stolen!", "#ff7d9b");
    } else if (a === "wave") {   // Saint Valkyrie: a water dragon sweeps their court, shoving everyone toward one sideline
      const x0 = -p.side * COURT.halfL / 2, dir = d.dir || 1;
      const g = new THREE.Mesh(new THREE.BoxGeometry(COURT.halfL + 1, 2.2, 0.6), this.glowMat("#5fc8ff", 0.45));
      g.position.set(x0, 1.1, -dir * (COURT.halfW + 1)); this.add(p, g); const t0 = performance.now();
      const tick = () => { const k = (performance.now() - t0) / 650; if (k >= 1 || !g.parent) { g.parent?.remove(g); return; }
        g.position.z = -dir * (COURT.halfW + 1) + dir * (COURT.halfW * 2 + 2) * k; g.material.opacity = 0.45 * (1 - k * 0.6);
        fx.emit(g.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * COURT.halfL, Math.random() * 2, 0)), Math.random() < 0.3 ? "#ffffff" : "#5fc8ff", 3, 3, 0.6, 2, 3);
        requestAnimationFrame(tick); };
      tick(); fx.shake(0.4);
      for (const q of this.foes(p)) if (this.owns(q) && !this.immune(q)) {
        const z = THREE.MathUtils.clamp(q.pos.z + dir * 2.6, -COURT.halfW + 0.4, COURT.halfW - 0.4), y = q.pos.y, sw = q.swing;
        q.place(q.pos.x, z); q.pos.y = y; q.swing = sw;
      }
      if (m.local && m.local.team !== p.team) m.ui?.pop("SWEPT AWAY!", "#5fc8ff", true);
    } else if (a === "zone") {   // Decay patch / Shrine slash / crater / tornado (owner-placed zones)
      this.zone(p, d.z, d.x, d.y, d.life, d.a);
    } else if (a === "shove") {  // Cyberpsychosis: a shoulder check across the net knocks net-campers back
      const at = new THREE.Vector3(0, 1, p.pos.z);
      this.burst(at, "#ff3b3b", 2); m.vfx.bfx?.shell?.(at, "#ff3b3b", 3.5, 0.4); fx.shake(0.6); sfx.boom?.();
      for (const q of this.foes(p)) if (this.owns(q) && !this.immune(q) && Math.abs(q.pos.x) < 3.2) {
        const x = q.side * Math.min(COURT.arenaX - 1, Math.abs(q.pos.x) + 3), y = q.pos.y, sw = q.swing;
        q.place(x, q.pos.z); q.pos.y = y; q.swing = sw; this.put(q, "zslow", 0.6);
        fx.emit(q.pos.clone().setY(1), "#ff3b3b", 30, 5, 0.5);
      }
    } else if (a === "reroute") {   // System Reset: the shot was redirected in mid-air (the hit itself came as a normal hit)
      const at = new THREE.Vector3(...(d.at || [0, 2, 0]));
      m.vfx.beam(p.pos.clone().setY(1.4), at, "#00f0ff", 0.4); this.burst(at, "#00f0ff", 1.2);
      if (m.local && m.local.team !== p.team) document.body.classList.add("hacked"), setTimeout(() => document.body.classList.remove("hacked"), 500);
    }
  }
  // a court zone on the other team's side: kind crater / tornado / decay / slash; a = slash angle
  zone(p, kind, x, z, life, a = 0) {
    const team = 1 - p.team, r = kind === "slash" ? 0.55 : kind === "tornado" ? 2.2 : 1.35;
    const Z = { kind, x, z, r, life, t: 0, team, a, objs: [] };
    const addZ = (o) => { this.scene.add(o); Z.objs.push(o); return o; };
    if (kind === "crater") { const d = addZ(this.disc("#2a1a12", 1.35, 0.8)); d.position.set(x, 0.035, z); const rim = addZ(new THREE.Mesh(new THREE.RingGeometry(1.2, 1.45, 40), this.glowMat("#ff7a2d", 0.8))); rim.rotation.x = -Math.PI / 2; rim.position.set(x, 0.04, z); this.m.fx.emit(new THREE.Vector3(x, 0.3, z), "#8a6a4a", 40, 4, 1, 3, 5); }
    if (kind === "decay") { const d = addZ(this.disc("#6b6f78", 1.35, 0.6)); d.position.set(x, 0.035, z); this.m.fx.emit(new THREE.Vector3(x, 0.2, z), "#9aa3ad", 50, 3, 1.2, 2, 3); }
    if (kind === "slash") { const g = addZ(new THREE.Mesh(new THREE.PlaneGeometry(14, 0.18), this.glowMat("#ff1a3a", 0.9))); g.rotation.x = -Math.PI / 2; g.rotation.z = a; g.position.set(x, 0.05, z); if (this.vfxOn && this.bfx()) this.bfx().crescent(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), "#ff1a3a", 4, 0.35); }
    if (kind === "tornado") {
      const geo = new THREE.CylinderGeometry(1.4, 0.35, 4.5, 24, 1, true); geo.translate(0, 2.25, 0);
      const g = addZ(new THREE.Mesh(geo, this.glowMat("#ff8a3d", 0.45))); g.position.set(x, 0, z); Z.spin = g;
    }
    this.zones.push(Z);
  }

  // ---------------------------------------------------------------- per sim tick (Match.tick)
  tick(dt) {
    if (!this.on) return;
    const m = this.m;
    this.pending = this.pending.filter((P) => { if (m.time < P.at) return true; if (m.shuttle.hitId === P.id || m.state === "point") this.zone(P.p, P.kind, P.x, P.z, P.kind === "crater" ? 5 : 2.6); return false; });
    // zones: each client applies them to its own player / the host's bots
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const Z = this.zones[i]; Z.t += dt;
      if (Z.t >= Z.life || m.state === "over") { for (const o of Z.objs) { o.parent?.remove(o); o.geometry?.dispose(); o.material?.dispose(); } this.zones.splice(i, 1); continue; }
      const fade = Math.min(1, (Z.life - Z.t) / 0.4); for (const o of Z.objs) if (o.material) o.material.opacity = (o.userData.op ??= o.material.opacity) * fade;
      if (Z.spin) { Z.spin.rotation.y += dt * 9; if (Math.random() < 0.5) m.fx.emit(new THREE.Vector3(Z.x + (Math.random() - 0.5) * 2, Math.random() * 4, Z.z + (Math.random() - 0.5) * 2), Math.random() < 0.4 ? "#ffd23d" : "#ff5a1f", 1, 2, 0.5, -2, 0); }
      for (const q of m.players) if (q.team === Z.team && this.owns(q) && !m.replay) {
        let inside;
        if (Z.kind === "slash") { const dx = q.pos.x - Z.x, dz = q.pos.z - Z.z; inside = Math.abs(dx * Math.sin(Z.a) + dz * Math.cos(Z.a)) < Z.r; }
        else inside = Math.hypot(q.pos.x - Z.x, q.pos.z - Z.z) < Z.r;
        if (!inside) continue;
        this.put(q, ZONE[Z.kind], 0.2);
        if (Z.kind === "tornado" && !this.immune(q)) { const dx = Z.x - q.pos.x, dz = Z.z - q.pos.z, l = Math.hypot(dx, dz) || 1; q.pullV = [dx / l * 2.4, dz / l * 2.4]; q.pullT = 0.1; }
      }
    }
    // owner timers: Valkyrie waves, Decay patches, Shrine slashes, the Berserk shoulder check, Ice rink / rubber court top-ups
    for (const p of m.players) {
      const on = awake(p), s = this.st.get(p);
      if (!on) { if (s) this.clear(p); continue; }
      if (!s || s.id !== p.skill) { this.start(p); continue; }
      s.t += dt;
      // effects that last the whole awakening are topped up while it runs (its clock pauses between rallies)
      const keep = KEEP[p.skill];
      if (keep && !m.replay) for (const q of this.foes(p)) if (this.owns(q)) this.put(q, keep, 0.3);
      if (!this.owns(p) || m.replay || m.state !== "rally") continue;
      const foes = this.foes(p);
      const pick = () => foes[Math.floor(Math.random() * foes.length)];
      if (p.skill === "valkyrie" && this.ready("wave" + p.id, 5)) { const mz = foes.reduce((a, q) => a + q.pos.z, 0) / (foes.length || 1); this.emit(p, "wave", { dir: mz >= 0 ? 1 : -1 }); }
      if (p.skill === "decay" && this.ready("decay" + p.id, 3)) { const q = pick(); if (q) this.emit(p, "zone", { z: "decay", x: R2(q.pos.x), y: R2(q.pos.z), life: 4 }); }
      if (p.skill === "shrine" && this.ready("slash" + p.id, 3)) { const q = pick(); if (q) this.emit(p, "zone", { z: "slash", x: R2(q.pos.x), y: R2(q.pos.z), life: 3, a: R2(Math.random() * Math.PI) }); }
      if (p.skill === "berserk" && p.dashT > 0 && Math.abs(p.pos.x) < 3.4 && this.ready("shove" + p.id, 4)) this.emit(p, "shove");
    }
    // Drive Shot decoys fly on the same sim clock
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const D = this.decoys[i]; D.t += dt; for (let k = 0; k < 2; k++) step(D.st, dt / 2);
      if (D.t > D.life || D.st.p[1] <= 0 || m.shuttle.hitId !== D.id) { D.o.parent?.remove(D.o); this.decoys.splice(i, 1); continue; }
      D.o.position.set(...D.st.p); D.o.lookAt(D.o.position.clone().add(new THREE.Vector3(...D.st.v)));
      D.o.traverse((c) => { if (c.material) { c.material.transparent = true; c.material.opacity = Math.min(1, (D.life - D.t) / 0.25); } });
    }
  }

  // Mikasa (AoT 4 model with thunder spears, animated: "fly" loop / "strike"): circles above your back court on two ODM wires;
  // a save (s.mkDart) = 0.55 s dive to the shuttle, a thunder-spear blast, then 1.1 s back up to her circle
  mikasa(p, s, dt, now) {
    const m = this.m;
    if (!s.mk) {
      const mk = prop("ab_mikasa", { scale: 1.35 }); if (!mk) return;
      s.mk = this.add(p, mk); mk.play("fly");
      const wm = new THREE.LineBasicMaterial({ color: "#d8e0ea", transparent: true, opacity: 0.8 });
      s.mkW = [0, 1].map(() => this.add(p, new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), wm)));
      s.mkA = 0;
    }
    const mk = s.mk, R = 3, H = 3.6;
    s.mkA += dt * 0.55;
    const cx = p.side * COURT.halfL * 0.55, home = new THREE.Vector3(cx + Math.cos(s.mkA) * R * 0.8, H + Math.sin(s.mkA * 2) * 0.4, Math.sin(s.mkA) * R);
    let pos = home, lean = 0.4, D = s.mkDart;
    // a shot coming down out of your reach: she is already diving for it, so the save meets her there
    const L = m.landing, sh = m.shuttle;
    if (!D && L && sh.flying && sh.lastTeam !== p.team && L.x * p.side > 0 && Math.hypot(L.x - p.pos.x, L.z - p.pos.z) > m.reachFor(p) + 0.3) {
      s.mkGo = Math.min(1, (s.mkGo || 0) + dt * 2.2); pos = home.clone().lerp(new THREE.Vector3(L.x, 1.6, L.z), s.mkGo); lean = 0.8;
    } else if (!D) { s.mkGo = Math.max(0, (s.mkGo || 0) - dt * 1.2); if (s.mkGo > 0 && s.mkFrom) pos = home.clone().lerp(s.mkFrom, s.mkGo); }
    if (!D && s.mkGo > 0 && L) s.mkFrom = pos.clone();
    if (D) {
      D.t += dt;
      D.dur ??= Math.min(0.55, Math.max(0.15, D.from.distanceTo(D.at) / 9));
      if (D.t < D.dur) { const k = D.t / D.dur; pos = D.from.clone().lerp(D.at, k * k * (3 - 2 * k)); pos.y += Math.sin(k * Math.PI) * 0.6; lean = 0.9; }
      else {
        if (!D.boom) {   // thunder spear: a bright blast + smoke ring where she meets the shuttle
          D.boom = true; const B = m.vfx.bfx;
          m.fx.emit(D.at, "#ffb347", 70, 7, 0.6, 1, 2); m.fx.emit(D.at, "#5a5560", 40, 3, 1.1, 1.5, -0.5); m.fx.ring(D.at, "#ffd27a", 3, 0.5, false); m.fx.shake(0.35);
          B?.burst?.(D.at, "#ff9a3d", 1.2, 0.5);
        }
        const k = Math.min(1, (D.t - D.dur) / 1.1); pos = D.at.clone().lerp(home, k * k * (3 - 2 * k)); lean = 0.5;
        if (k >= 1) { s.mkDart = null; mk.play("fly", false, 0.25); }
      }
    }
    const d = pos.clone().sub(mk.position);
    if (d.lengthSq() > 1e-6) { const yaw = Math.atan2(d.x, d.z); mk.rotation.set(lean, mk.rotation.y + Math.atan2(Math.sin(yaw - mk.rotation.y), Math.cos(yaw - mk.rotation.y)) * Math.min(1, dt * 8), 0, "YXZ"); }
    mk.position.copy(pos); mk.tick(dt);
    // the two wires run from her hips up to anchors high over the sidelines
    const hip = pos.clone();
    for (const [i, w] of s.mkW.entries()) { const z = (i ? 1 : -1) * (COURT.halfW + 4); w.geometry.setFromPoints([hip, new THREE.Vector3(pos.x + p.side * 2, 14, z)]); }
    if (Math.random() < dt * 25) m.fx.emit(hip, "#e8eef5", 1, 0.6, 0.5, -1, 0);   // gas from the ODM gear
  }
  // ---------------------------------------------------------------- savers (host / offline; Match.stepShuttle)
  save() {
    const m = this.m, sh = m.shuttle;
    if (!this.on || !this.host() || m.state !== "rally" || !sh.flying || sh.netted || sh.hold > 0) return false;
    for (const p of m.players) {
      if (p.team === sh.lastTeam || !awake(p) || !SAVE[p.skill]) continue;
      const C = SAVE[p.skill], s = this.st.get(p), id = p.skill, mySide = sh.p[0] * p.side;
      const down = sh.v[1] < 0, inCourt = Math.abs(sh.p[0]) <= COURT.halfL + 0.05 && Math.abs(sh.p[2]) <= COURT.halfW + 0.05;
      const near = (x, z, r) => Math.hypot(sh.p[0] - x, sh.p[2] - z) < r;
      let at = null, key = id + p.id, power = 0.35;
      if (id === "wall") {
        // a low shot just crossing the net onto your side: stuffed straight back
        if (mySide > 0 && mySide < 0.5 && sh.v[0] * p.side > 0 && sh.p[1] < COURT.netH + 0.7 && Math.abs(sh.p[2]) < COURT.halfW) at = { x: sh.p[0], z: sh.p[2] };
      } else if (mySide <= 0.3) continue;
      else if (id === "blink") {
        for (const a of s?.after || []) if (!a.used && down && sh.p[1] < C.low && near(a.x, a.z, C.r)) { a.used = true; at = a; key = null; break; }
      } else if (id === "thunder" || id === "bolt") {
        const d = Math.hypot(sh.p[0] - p.pos.x, sh.p[2] - p.pos.z);
        if (down && inCourt && sh.p[1] < 1.3 && d > C.min && d < C.max) at = { x: sh.p[0], z: sh.p[2] };
        if (id === "thunder") power = 0.85;
      } else if (id === "titan") {
        if (down && inCourt && sh.p[1] < 0.8 && Math.hypot(sh.p[0] - p.pos.x, sh.p[2] - p.pos.z) > m.reachFor(p) + 0.3) at = { x: sh.p[0], z: sh.p[2] };
      } else if (id === "flame") {
        const L = s?.lion; if (L && down && sh.p[1] < C.low && near(L.position.x, L.position.z, C.r)) at = { x: L.position.x, z: L.position.z };
      } else if (id === "thorns") {
        for (const V of s?.vines || []) if (down && sh.p[1] < C.low && near(V.x, V.z, C.r) && m.time >= (this.cd[V.key + p.id] || 0)) { at = V; key = V.key + p.id; break; }
      } else if (id === "demon") {
        const lh = m.lastHit; if (lh && (lh.kind === "smash" || lh.sk) && down && sh.p[1] < C.low && near(p.pos.x, p.pos.z, C.r)) at = { x: sh.p[0], z: sh.p[2] };
      } else if (id === "armored" || id === "susanoo" || id === "asura") {
        if (sh.p[1] < C.low && near(p.pos.x, p.pos.z, C.r)) at = { x: sh.p[0], z: sh.p[2] };
      }
      if (!at) continue;
      if (key && m.time < (this.cd[key] || 0)) continue;
      if (key) this.cd[key] = m.time + C.cd;
      this.fire(p, id, at, power);
      return true;
    }
    return false;
  }
  fire(p, id, at, power, extra) {
    const m = this.m, sh = m.shuttle;
    sh.p[1] = Math.max(sh.p[1], 0.5); m.prevShuttle.set(...sh.p);
    const pw = p.swing.power; p.swing.power = power;
    let rcv = null, rd = -1;   // aim away from the other team's players
    const ox = -p.side, cands = [];
    for (let k = 0; k < 6; k++) cands.push([ox * (3 + Math.random() * (COURT.halfL - 4)), (Math.random() * 2 - 1) * (COURT.halfW - 1.2)]);
    for (const c of cands) { let dmin = 1e9; for (const q of this.foes(p)) dmin = Math.min(dmin, Math.hypot(q.pos.x - c[0], q.pos.z - c[1])); if (dmin > rd) { rd = dmin; rcv = c; } }
    const hit = m.computeShot(p, rcv, false, 0.3);
    p.swing.power = pw;
    hit.base = sh.hitId; hit.as = id; hit.ax = [R2(at.x), R2(at.z)];
    if (extra) Object.assign(hit, extra);
    m.applyHit(hit);
    m.net?.send({ k: "hit", ...hit, rt: Math.round(m.net.rtt * 1000) / 1000 });
  }

  // ---------------------------------------------------------------- the owner's shots (computeShot, on the hitter's client)
  netCut(p) { return this.on && p.skill === "splitter" && awake(p); }
  gust(p, serving) { if (!this.on || serving || p.skill !== "zephyr" || !awake(p)) return false; p.gustN = (p.gustN || 0) + 1; return p.gustN % 2 === 1; }
  speedK(p) {
    if (!this.on) return 1;
    let k = 1; const lh = this.m.lastHit;
    if (lh?.pc && lh.team !== p.team && lh.base + 1 === this.m.shuttle.hitId) { k *= 0.68; if (p === this.m.local) this.m.ui?.pop("PIERCED! weak return", "#ffd23d", true); }   // Golden Frieza: the beam went through your racket
    if (p.skill === "spark" && awake(p)) k *= 1 + 0.04 * Math.min(3, p.bfN || 0);   // The Zone: Black Flash chain
    return k;
  }
  shot(p, h, serving) {
    if (!this.on || serving || !awake(p)) return h;
    const id = p.skill, ox = -p.side;
    if (id === "splitter") h.ln = 1;
    if (id === "deathbeam") h.pc = 1;
    if (id === "spark") p.bfN = h.pf ? (p.bfN || 0) + 1 : 0;
    if (id === "mirage" && h.kind !== "smash") h.dc = [R2(h.v[0]), R2(h.v[1]), R2(-h.v[2] + (Math.abs(h.v[2]) < 2 ? (h.v[2] >= 0 ? -4 : 4) : 0))];
    // Triple Counter: every other shot dies right past the tape and skims in
    if (id === "cyclone" && h.kind !== "smash" && (p.cyN = (p.cyN || 0) + 1) % 2 === 0) {
      const sol = solveShot(h.p, [ox * 1.4, THREE.MathUtils.clamp(h.p[2] + (Math.random() - 0.5) * 4, -COURT.halfW + 0.8, COURT.halfW - 0.8)], Math.hypot(...h.v) * 0.7, 0, 0, { clear: 0.08, dive: 40 });
      if (sol.err < 50) { h.v = sol.v; h.s = 0; h.t = 0; h.dv = 40; h.j = null; h.kind = "drop"; }
    }
    // Dimension Rift: 0.3 s in, the shuttle drops into a portal and falls out of one over their back line
    // The World: Over Heaven: 40% of the way, it stops dead for 0.6 s, then flies off toward the open side
    if (id === "portal" || id === "zawarudo") {
      const st = { p: [...h.p], v: [...h.v], s: h.s, t: h.t, dv: h.dv || 0, j: null, jt: 0 };
      const T = simulate(st, 6).time, at = id === "portal" ? Math.min(0.3, T * 0.4) : T * 0.4;
      for (let t = 0; t < at; t += 1 / 120) step(st, 1 / 120);
      let rz = 0; for (const q of this.foes(p)) rz += q.pos.z; rz = rz >= 0 ? -1 : 1;
      const tgt = [ox * (COURT.halfL - 1 - Math.random() * 2), rz * (COURT.halfW - 1 - Math.random() * 1.2)];
      const from = id === "portal" ? [ox * (COURT.halfL - 2.5), 5.2, tgt[1] * 0.6] : st.p;
      if (id === "zawarudo" && from[0] * ox < 0.5) return h;   // still on his side of the net: no freeze this shot
      const v = aimSameSide(from, tgt, id === "portal" ? -2 : 3);
      if (v) h.tp = { at: R2(at), p: from.map(R2), v: v.map(R2), hold: id === "zawarudo" ? 0.6 : 0, k: id };
    }
    return h;
  }
  // the reroute (System Reset): press Q while your shot flies; returns true if it took the press
  reroute(p) {
    const m = this.m, sh = m.shuttle;
    if (!this.on || p.skill !== "quickhack" || !awake(p) || !sh.flying || sh.lastHitter !== p.id || m.flightT < 0.12 || sh.qh === sh.hitId || sh.p[1] < 0.6) return false;
    let best = null, bd = -1; const ox = -p.side;
    for (let k = 0; k < 8; k++) { const c = [ox * (2.5 + Math.random() * (COURT.halfL - 3.3)), (Math.random() * 2 - 1) * (COURT.halfW - 0.8)]; let dmin = 1e9; for (const q of this.foes(p)) dmin = Math.min(dmin, Math.hypot(q.pos.x - c[0], q.pos.z - c[1])); if (dmin > bd) { bd = dmin; best = c; } }
    const sol = solveShot([...sh.p], best, 13, 0, 0, { clear: 0.25 });
    if (sol.err > 50) return false;
    const hit = { by: p.id, team: p.team, p: sh.p.map(R2), v: sol.v, s: 0, t: 0, dv: 0, j: null, kind: "hit", c: 0, seq: ++m.hitSeq, pf: 0, sk: "quickhack", ph: 0, base: sh.hitId, qh: 1 };
    m.applyHit(hit); m.net?.send({ k: "hit", ...hit, rt: Math.round((m.net.rtt || 0) * 1000) / 1000 });
    this.emit(p, "reroute", { at: hit.p });
    return true;
  }

  // ---------------------------------------------------------------- every hit (applyHit, every client)
  onHit(h, p) {
    const m = this.m, sh = m.shuttle;
    sh.ln = h.ln ? 1 : 0; sh.tp = h.tp || null; sh.ft = 0; sh.hold = 0; if (h.qh) sh.qh = sh.hitId;
    if (!this.on || !p) return;
    const at = new THREE.Vector3(...h.p), fx = m.fx;
    // a helper returned it: draw the helper's move
    if (h.as) {
      const ax = new THREE.Vector3(h.ax?.[0] ?? h.p[0], 0, h.ax?.[1] ?? h.p[2]), col = SKILL[h.as]?.color || "#ffffff";
      const pop = { blink: "AFTERIMAGE!", wall: "READ BLOCK!", thunder: "THUNDERCLAP!", bolt: "YO-YO!", titan: "MIKASA!", armored: "HARDENED!", flame: "SALAMANDER!", asura: "ASURA!", thorns: "THORNY BIND!", demon: "LIEBE!", susanoo: "SUSANOO!" }[h.as];
      if (pop && m.local && p.team === m.local.team) m.ui?.popGlowC?.(pop, col);
      this.burst(at, col, 1.4);
      if (h.as === "thunder") {
        m.vfx.bolt(p.pos.clone().setY(1), at, "#ffe14d", 0.3); m.vfx.bolt(at.clone().setY(9), at, "#ffe14d", 0.3);
        if (this.owns(p) && !m.replay) { const y = p.pos.y, sw = p.swing; p.place(THREE.MathUtils.clamp(ax.x - p.side * 0.5, -COURT.arenaX, COURT.arenaX), ax.z); p.pos.y = y; p.swing = sw; p.swing.st = "swing"; p.swing.t = 0; p.swing.hit = true; }
      } else if (h.as === "bolt") {
        const hp = this.handPos(p), s = this.st.get(p);
        if (s?.yoyo) {   // the yo-yo shoots out to the shuttle on its string and snaps back
          s.yoThrow = true; const y = s.yoyo, to = at.clone();
          this.anim(0.55, (k) => { const hp2 = this.handPos(p), q = k < 0.45 ? k / 0.45 : 1 - (k - 0.45) / 0.55; y.position.lerpVectors(hp2, to, Math.sin(q * Math.PI / 2)); y.rotation.x += 0.9;
            s.yoStr.geometry.setFromPoints([hp2, y.position]); }, () => { s.yoThrow = false; });
          m.vfx.beam(hp, at, "#8fe8ff", 0.25);
        } else { m.vfx.beam(hp, at, "#8fe8ff", 0.5); m.vfx.beam(hp, at, "#ffffff", 0.25); }
      }
      else if (h.as === "titan") {   // Mikasa (owner: "too fast, can barely notice her"): she circles your court the whole awakening
        // (render), so a save is a visible dart: she dives at the shuttle, fires a thunder spear, and swings back up on her wires
        const s = this.st.get(p);
        if (s?.mk) { s.mkGo = 0; s.mkDart = { t: 0, from: s.mk.position.clone(), at: ax.clone().setY(1.1), boom: false }; s.mk.play("strike", true, 0.1); }
        const g = s?.mk ? null : this.ghostOf(p, "#e04a4a", 0.55, 0.92);
        if (g) { const from = new THREE.Vector3(ax.x, 3, Math.sign(ax.z || 1) * (COURT.halfW + 3)); this.scene.add(g); g.position.copy(from);
          this.anim(1.4, (k) => { g.position.lerpVectors(from, ax, Math.min(1, k * 1.6)).setY(k < 0.6 ? 3 - k * 4 : 0.6 + (k - 0.6) * 6); g.userData.mat.opacity = 0.55 * (1 - Math.max(0, k - 0.6) / 0.4); },
            () => { g.parent?.remove(g); g.userData.mat.dispose(); });
          m.vfx.beam(from.clone().setY(8), ax.clone().setY(1.5), "#d8e0ea", 0.5); }
      } else if (h.as === "demon") {
        const L = makeLiebe("grab");
        {   // Liebe bursts out of the grimoire's black mist and grabs it (his own model, abmodels.js)
          L.position.set(ax.x, -1.2, ax.z); L.rotation.y = Math.atan2(-p.side, 0); this.scene.add(L);
          this.anim(1.0, (k) => { L.position.y = -1.2 + 1.2 * sm(Math.min(1, k / 0.18)) + (k > 0.18 ? Math.sin((k - 0.18) * 9) * 0.05 : 0); fadeLiebe(L, k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
            if (Math.random() < 0.7) m.fx.emit(L.position.clone().setY(0.3 + Math.random()), Math.random() < 0.6 ? "#14060a" : "#3a0018", 2, 1.5, 0.6, 1, 0); }, () => dropLiebe(L));
        }
        this.burst(at, "#3a0018", 2);
      }
      else if (h.as === "thorns") { for (let i = 0; i < 8; i++) m.vfx.beam(ax.clone().setY(0.1), at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6)), "#3fbf5a", 0.4); }
      else if (h.as === "flame") { const s = this.st.get(p); if (s?.lion) { s.pounce = 0.6; s.lionM?.play("pounce", true, 0.08); } }
      else if (h.as === "susanoo" || h.as === "asura") { const s = this.st.get(p); if (s) s.swat = 0.45; }
      else if (h.as === "wall") { const s = this.st.get(p); if (s?.wall) s.wallFlash = 0.4; }
      if (this.vfxOn && this.bfx()) this.bfx().crescent(at, new THREE.Vector3(-p.side, 0, 0), col, 2.6, 0.3, Math.random() - 0.5);
    }
    // The Zone: a Black Flash chain
    if (h.pf && p.skill === "spark" && awake(p)) {
      const n = p.bfN || 1;
      for (let k = 0; k < 3; k++) m.vfx.bolt(at, at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3)), k % 2 ? "#ff1a3a" : "#0a0008", 0.25);
      if (p === m.local && n > 1) m.ui?.popGlowC?.("BLACK FLASH ×" + n, "#ff1a3a");
    }
    // Drive Tiger Twin Shot: a decoy shuttle peels away on a mirrored line and fades
    if (h.dc && m.shuttleObj) {
      const o = m.shuttleObj.clone(true); o.traverse((c) => { if (c.material) c.material = c.material.clone(); });
      this.scene.add(o); const life = Math.max(0.4, (m.landing?.t || 1.2) * 0.6);
      this.decoys.push({ o, st: { p: [...h.p], v: [...h.dc], s: 0, t: 0, dv: 0, j: null, jt: 0 }, t: 0, life, id: sh.hitId });
    }
    // Meteor (Gravity Blade): a crater where it comes down; Explosion Storm: smashes leave a fire tornado at the landing spot
    if (awake(p) && m.landing && (p.skill === "gravity" || p.skill === "meteor" && h.kind === "smash")) {
      const L = m.landing, kind = p.skill === "gravity" ? "crater" : "tornado";
      // (on the sim clock: it opens just before the shuttle comes down; dropped if the flight is hit back first)
      if (L.x * p.side < 0) this.pending.push({ at: m.time + Math.max(0, L.t - 0.15), p, kind, x: L.x, z: L.z, id: sh.hitId });
    }
    // Annihilation Type (Akaza): his compass needle reads your hit, he flash-steps to where it will land
    for (const q of m.players) if (q.skill === "compass" && q.team !== p.team && awake(q) && this.owns(q) && !m.replay && m.landing && m.landing.x * q.side > 0 && this.ready("compass" + q.id, 3.5)) {
      const L = m.landing, from = q.pos.clone().setY(1);
      const x = THREE.MathUtils.clamp(L.x + q.side * 0.9, -COURT.arenaX, COURT.arenaX), z = L.z * 0.85, y = q.pos.y, sw = q.swing;
      if (Math.hypot(x - q.pos.x, z - q.pos.z) < 2) continue;
      q.place(x, z); q.pos.y = y; q.swing = sw;
      m.vfx.bolt(from, q.pos.clone().setY(1), "#4fe0ff", 0.3); fx.ring(q.pos.clone().setY(0.1), "#4fe0ff", 3, 0.4);
    }
  }
  // Match.stepShuttle, before the physics step: The World hold and portal / freeze jumps (deterministic: part of the hit)
  flight(sh, dt) {
    if (sh.hold > 0) { sh.hold -= dt; return true; }
    sh.ft = (sh.ft || 0) + dt;
    const T = sh.tp;
    if (T && sh.ft >= T.at) {
      sh.tp = null; const m = this.m, from = new THREE.Vector3(...sh.p);
      sh.p = [...T.p]; sh.v = [...T.v]; sh.s = 0; sh.t = 0; sh.dv = 0; sh.j = null; sh.hold = T.hold || 0;
      m.prevShuttle.set(...sh.p);
      const to = new THREE.Vector3(...sh.p), col = T.k === "portal" ? SKILL.portal?.color || "#b08cff" : "#ffd23d";
      if (T.k === "portal") { for (const v of [from, to]) { m.vfx.sigil(v, col, 1.6, 0.8, 4).rotation.set(0, Math.PI / 2, 0); this.burst(v, col, 1.2); } }
      else { this.burst(to, col, 1.8); m.fx.shake(0.4); if (this.vfxOn && this.bfx()) { this.bfx().shell(to, col, 3, 0.5); this.bfx().flash("#ffe9a0", 0.3, 0.3); } if (m.local) m.ui?.pop("THE WORLD!", col, true); }
      if (m.landing && m.landing.id === sh.hitId) { const sim = simulate(sh, 6); m.landing.x = sim.end.p[0]; m.landing.z = sim.end.p[2]; m.landing.t = m.flightT + sim.time + (sh.hold || 0); }
      sh.juked = sh.hitId;   // bots re-read the flight like after a swerve
    }
    return false;
  }
  netH(sh) { return sh.ln ? COURT.netH * LN : COURT.netH; }

  // ---------------------------------------------------------------- per frame visuals (Match.render)
  render(dt) {
    this.renderV4(dt);
    if (!this.on) return;
    this.anims = this.anims.filter((A) => { A.t += dt; const k = Math.min(1, A.t / A.life); A.step(k, dt); if (k >= 1) { A.end?.(); return false; } return true; });
    const m = this.m, now = m.time;
    for (const [p, s] of this.st) {
      if (!m.players.includes(p)) { this.clear(p); continue; }
      const id = s.id;
      if (id === "blink") {   // a new afterimage every 2.5 s where you stood (it returns one shot, then fades)
        s.after ||= [];
        if (!s.lastA || now - s.lastA > 2.5) {
          s.lastA = now; const g = this.ghostOf(p, "#8fd8ff", 0.4);
          if (g) { this.scene.add(g); s.after.push({ x: p.pos.x, z: p.pos.z, t: now, g, used: false }); }
        }
        s.after = s.after.filter((a) => { const age = now - a.t, gone = age > 2.6 || a.used && age > 0.1; if (a.used && !a.done) { a.done = true; a.t = now - 2.3; this.burst(new THREE.Vector3(a.x, 1, a.z), "#8fd8ff", 1); }
          if (age > 2.6) { a.g.parent?.remove(a.g); a.g.userData.mat.dispose(); return false; } a.g.userData.mat.opacity = 0.4 * Math.min(1, (2.6 - age) / 0.4); return !gone || age <= 2.6; });
      }
      if (id === "asura") {   // Asura: a huge three-faced demon apparition of Zoro looming over him (one Zoro, transformed; owner)
        if (!s.big) { s.big = this.ghostOf(p, "#7affb0", 0.2, 1.9); if (s.big) this.add(p, s.big); }
        if (s.big) {
          s.swat = Math.max(0, (s.swat || 0) - dt); const cut = Math.sin(Math.min(1, s.swat / 0.45) * Math.PI);
          s.big.position.copy(p.root.position).add(new THREE.Vector3(p.side * 0.7, 0, 0)); s.big.quaternion.copy(p.root.quaternion); s.big.rotateY(cut * 0.5);
          s.big.userData.mat.opacity = 0.16 + 0.05 * Math.sin(now * 4) + cut * 0.2;
          if (Math.random() < dt * 12) m.fx.emit(s.big.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 2)), "#7affb0", 1, 0.6, 0.5, 1, 0);
        }
      }
      if (id === "thorns") for (const V of s.vines || []) V.g.scale.setScalar(m.time < (this.cd[V.key + p.id] || 0) ? 0.35 : 1);
      if (id === "wall" && s.wall) { s.wallFlash = Math.max(0, (s.wallFlash || 0) - dt); s.wall.scale.y = (COURT.netH + 0.7) * sm(s.t / 0.5); s.wall.position.y = s.wall.scale.y / 2; s.wall.material.opacity = 0.22 + s.wallFlash * 1.2 + 0.05 * Math.sin(now * 5); }
      if (id === "titan") this.mikasa(p, s, dt, now);
      if (id === "flame" && s.lion) {   // prowl toward where the next shot lands on your side
        const L = m.landing, g = s.lion;
        if (L && L.x * p.side > 0 && m.shuttle.flying && m.shuttle.lastTeam !== p.team) s.lionGoal.set(L.x, 0, L.z);
        else if (Math.random() < dt * 0.5) s.lionGoal.set(p.side * (2 + Math.random() * (COURT.halfL - 3)), 0, (Math.random() * 2 - 1) * (COURT.halfW - 1));
        const d = s.lionGoal.clone().sub(g.position).setY(0), L2 = d.length(), sp = (L2 > 2 ? 7.5 : 4.5) * dt;   // bounds to the landing spot, walks the last metres
        if (L2 > 0.05) { g.position.addScaledVector(d, Math.min(1, sp / L2)); g.rotation.y = Math.atan2(-d.z, d.x); }
        const was = s.pounce || 0; s.pounce = Math.max(0, was - dt); g.position.y = Math.sin(Math.min(1, s.pounce / 0.6) * Math.PI) * 1.4;
        if (s.lionM) {   // walk cycle paced by its speed; back to walking after a pounce
          if (was > 0 && s.pounce === 0) s.lionM.play("walk");
          s.lionM.tick(dt * (s.pounce > 0 ? 1 : L2 > 0.05 ? (L2 > 2 ? 1.8 : 1.1) : 0.35));
        }
        for (const [i, b] of (s.lionBody || []).entries()) b.material.opacity = (s.lion.children.length > 3 && i < 3 ? 0.4 : 0.75) + 0.25 * Math.sin(now * 14 + i);
        if (Math.random() < dt * 40) m.fx.emit(g.position.clone().add(new THREE.Vector3((Math.random() - 0.5), 0.5 + Math.random() * 0.6, (Math.random() - 0.5))), Math.random() < 0.3 ? "#ffd23d" : "#ff5a1f", 1, 1, 0.5, -3, 0);
      }
      if (id === "susanoo") {   // a giant translucent warrior looming behind Madara
        if (!s.big) { const M = prop("ab_susanoo", { glow: "#6a4cff", opacity: 0.5, emissive: 0.9 }); s.big = M || this.ghostOf(p, "#7a5aff", 0.22, 2.6); s.bigModel = !!M; if (s.big) this.add(p, s.big); }
        if (s.big) {
          s.swat = Math.max(0, (s.swat || 0) - dt); const lean = Math.sin(Math.min(1, s.swat / 0.45) * Math.PI) * 0.35;
          s.big.position.copy(p.root.position).add(new THREE.Vector3(p.side * 1.6, 0, 0)); s.big.quaternion.copy(p.root.quaternion); s.big.rotateX(lean);
          if (s.bigModel) fade(s.big, 0.85 + 0.15 * Math.sin(now * 3) + lean); else s.big.userData.mat.opacity = 0.18 + 0.05 * Math.sin(now * 3);
        }
      }
      if (id === "frost" && s.ice) s.ice.material.opacity = 0.22 + 0.06 * Math.sin(now * 2);
      if (id === "bolt" && s.yoyo && !s.yoThrow) {   // up and down on its string, spinning
        const hp = this.handPos(p), d = 0.25 + 0.35 * Math.abs(Math.sin(now * 3.2));
        s.yoyo.position.copy(hp).add(new THREE.Vector3(0, -d, 0)); s.yoyo.rotation.y = p.root.rotation.y; s.yoyo.rotation.x += dt * 18;
        s.yoStr.geometry.setFromPoints([hp, s.yoyo.position]);
      }
    }
    // Chemical Reaction (Flow): you read every incoming shot - its whole path is drawn the moment it's hit
    const L = m.local, sh = m.shuttle;
    if (L && L.skill === "flow" && awake(L) && sh.flying && sh.lastTeam !== L.team) {
      if (this.pathId !== sh.hitId) {
        this.pathId = sh.hitId; const pts = [];
        simulate({ p: [...sh.p], v: [...sh.v], s: sh.s, t: sh.t, dv: sh.dv || 0, j: sh.j || null, jt: sh.jt || 0 }, 6, (st) => { pts.push(new THREE.Vector3(...st.p)); });
        if (!this.path) { this.path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#7affd0", transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false })); this.path.frustumCulled = false; this.scene.add(this.path); }
        this.path.geometry.setFromPoints(pts.filter((_, i) => i % 2 === 0));
      }
      this.path.visible = true;
    } else if (this.path) this.path.visible = false;
  }
  // Race V4 awakening look (upd("vfx")): white flash -> glowing outline, light ribbons, a breathing ground ring; for your own
  // awakening the screen edge darkens and pulses in the technique's color (CSS .v4vig)
  renderV4(dt) {
    if (!this.vfxOn) return;
    const m = this.m; this.v4s ||= new Map();
    for (const p of m.players) {
      const on = awake(p) && m.cine?.p !== p && !m.replay?.paused;
      let v = this.v4s.get(p);
      if (on && !v && this.bfx()) { v = this.bfx().v4(p, SKILL[p.skill]?.color || "#ffd23d"); if (v) this.v4s.set(p, v); }
      if (v && !on && m.cine?.p !== p) { v.dispose(); this.v4s.delete(p); continue; }
      v?.update(dt);
    }
    const L = m.local, mine = !!L && awake(L) && !m.cine && !m.clash, root = m.ui?.root;
    if (root) {
      if (mine && !this.vig) { this.vig = document.createElement("div"); this.vig.className = "v4vig"; root.append(this.vig); }
      if (this.vig) { this.vig.style.setProperty("--c", SKILL[L?.skill]?.color || "#ffd23d"); this.vig.classList.toggle("on", mine); }
    }
  }
  dispose() {
    this.disposed = true;
    for (const v of this.v4s?.values() || []) v.dispose(); this.vig?.remove();
    for (const p of [...this.st.keys()]) this.clear(p);
    for (const Z of this.zones) for (const o of Z.objs) { o.parent?.remove(o); o.geometry?.dispose(); o.material?.dispose(); }
    for (const D of this.decoys) D.o.parent?.remove(D.o);
    for (const A of this.anims) A.end?.(); this.anims = [];
    if (this.path) { this.path.parent?.remove(this.path); this.path.geometry.dispose(); this.path.material.dispose(); }
    document.querySelector(".voidflood")?.remove(); document.body.classList.remove("voided");
  }
}
