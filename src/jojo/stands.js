// Stands (JoJo pass, switched on by jojo/index.js at JOJO_START; built in the lab first): you fight with your equipped Stand
// (Loadout → Stands, profile.stand, owned ones in profile.stands) next to your technique, or instead of it (`tech` Stands).
// Kits / numbers / player-facing texts: STANDS, ST, standMoves in jojo/data.js.
// Keys: binds standRush (Z) / standDuo (X). Host / offline decides saves (like the awakening savers); hits carry `st` so every client
// draws them. Online: the roster carries each player's Stand (online.js `stand`); Rush / Duo starts go out as {k:"stand", id, a},
// the host runs every Stand's Guard / zone / Duo saves and sends Duo stamina + its end, so the Stand is out on every screen.
// Look: the uploaded model (dev.html → Boss models, id = STANDS[id].model) via attachStand; a tinted copy of you until it loads.
import * as THREE from "three";
import "./jojo.css";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { h } from "../ui.js";
import { profile } from "../save.js";
import { Match } from "../match.js";
import { Player } from "../player.js";
import { COURT } from "../shuttle.js";
import { attachStand, needModel, hasBossModel } from "../bossmodel.js";
import { binds, keyName } from "../keybinds.js";
import { SKILL } from "../skills.js";
import { STANDS, kitText, ST, ZONE_CD, ZONE_NAME } from "./data.js";

export { STANDS, kitText };

const { GUARD_CD, GUARD_R, RUSH_CD, RUSH_T, DUO_CD, DUO_T, DUO_SPEED, DUO_R, DUO_POWER, TECH_CD } = ST;

// lab: the stand bots get in the next match (on window: the lab can load this module twice, only the first one installs the patches)
export const setBotStand = (id) => { window.__botStand = id; };
const has = (p, k) => !!p.jstand && STANDS[p.jstand].kit.includes(k);
const host = (m) => !m.net || m.opts.isHost;

// ---------------------------------------------------------------- looks: a tinted copy of the user's avatar that copies the pose
function makeLook(m, p) {
  const S = STANDS[p.jstand];
  if (S.model) {
    needModel(S.model);
    if (hasBossModel(S.model)) { const st = attachStand(p, S.model); if (st) {
      const col = new THREE.Color(S.color);
      st.obj.traverse((o) => { if (o.isMesh) for (const x of [].concat(o.material)) { if (x.emissive) { x.emissive = col.clone(); x.emissiveIntensity = 0.18; } } });
      return { real: st }; } }
    if (!m.standWait?.has(p)) (m.standWait ||= new Set()).add(p);   // the model is still loading: a stand-in until it arrives
  }
  const av = p.avatar; if (!av) return null;
  const g = cloneSkinned(av), col = new THREE.Color(S.color);
  const mat = new THREE.MeshLambertMaterial({ color: col, emissive: col.clone().multiplyScalar(0.45), transparent: true, opacity: 0.82, depthWrite: false });
  g.traverse((o) => { if (o.isMesh) { o.visible = !!o.isSkinnedMesh && !o.userData.outline; o.material = mat; o.castShadow = false; o.frustumCulled = false; } });
  const pairs = [], src = {}; av.traverse((o) => { if (o.isBone) src[o.name] ||= o; });
  g.traverse((o) => { if (o.isBone && src[o.name]) pairs.push([src[o.name], o]); });
  g.scale.setScalar(1.12);
  m.scene.add(g);
  const aura = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
  aura.scale.set(0.7, 1.1, 0.7); aura.position.y = 1.1; g.add(aura);
  return { g, pairs, mat, aura };
}
function syncLook(m, p, s, dt) {
  const L = s.look; if (!L) return;
  if (L.real) {
    L.real.sync(dt);
    const o = L.real.obj, av = p.avatar;
    if (s.duo) { av.updateWorldMatrix(true, false); o.position.copy(av.worldToLocal(new THREE.Vector3(s.duo.x, 0.15 + Math.sin(s.t * 3) * 0.08, s.duo.z))); }
    o.visible = true; s.t += dt;
    return;
  }
  for (const [a, b] of L.pairs) { b.quaternion.copy(a.quaternion); if (a.name === "Hips") b.position.copy(a.position); }
  const av = p.avatar; av.updateWorldMatrix(true, false);
  const q = av.getWorldQuaternion(new THREE.Quaternion()), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize(), side = new THREE.Vector3(fwd.z, 0, -fwd.x);
  s.t += dt;
  let want;
  if (s.duo) want = new THREE.Vector3(s.duo.x, 0.25 + Math.sin(s.t * 3) * 0.08, s.duo.z);
  else {
    const lunge = Math.max(0, s.lunge -= dt) / 0.35, swing = p.swing?.st === "charge" || p.swing?.st === "swing" || s.rushT > 0 ? 1 : 0;
    s.out += (Math.max(swing, lunge > 0 ? 1 : 0) - s.out) * Math.min(1, dt * (swing ? 14 : 5));
    want = p.pos.clone().addScaledVector(fwd, -0.55 + s.out * 1.25 + lunge * 0.8).addScaledVector(side, 0.45 * (1 - s.out)).setY(p.pos.y + 0.2 + Math.sin(s.t * 2.2) * 0.05);
    if (s.rushT > 0) want.addScaledVector(side, Math.sin(s.t * 60) * 0.06);
  }
  L.g.position.lerp(want, s.duo ? Math.min(1, dt * 10) : 1);
  if (s.duo) { const tq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.side > 0 ? -Math.PI / 2 : Math.PI / 2); L.g.quaternion.slerp(tq, Math.min(1, dt * 6)); }
  else L.g.quaternion.copy(q);
  L.g.visible = !!p.avatar.visible;
  L.mat.opacity = s.duo ? 0.9 : 0.55 + s.out * 0.35;
}

// ---------------------------------------------------------------- per-match state
function st(m, p) {
  m.stands ||= new Map();
  let s = m.stands.get(p);
  if (!s) { s = { t: 0, out: 0, lunge: 0, guardAt: 0, rushT: 0, rushCd: 0, duoCd: 0, duo: null, zoneAt: 0, look: null }; m.stands.set(p, s); }
  return s;
}
function assign(m) {
  if (m.standsSet) return; m.standsSet = true;
  for (const p of m.players) {
    if (p.jstand !== undefined) continue;
    const me = profile(), mine = me.stand && (me.stands?.[me.stand] || globalThis.__RR_LAB) ? me.stand : null;
    const o = m.opts.players?.find((q) => q.id === p.id);
    p.jstand = p === m.local ? mine : p.kind === "bot" && window.__botStand ? window.__botStand : m.net && o?.stand ? o.stand : null;
    if (p.jstand && !STANDS[p.jstand]) p.jstand = null;
    // a Stand with its own technique can't come along when the mode picked your technique (Endstate Matrix, the "sealed" modifier)
    if (p === m.local && STANDS[p.jstand]?.tech && p.skill !== STANDS[p.jstand].tech) { m.ui?.pop(`${STANDS[p.jstand].name} stays home: this mode sets your technique`, STANDS[p.jstand].color, true); p.jstand = null; }
    if (p.jstand) p.refreshD();
  }
  if (m.local?.jstand) standHud(m);
}

// a Stand return: the Stand (not the user's racket) sends the shuttle back from where it is
function standReturn(m, p, at, power, tag) {
  const s = st(m, p); s.lunge = 0.35;
  const L = (window.__standLog ||= {}); L[p.jstand + ':' + tag] = (L[p.jstand + ':' + tag] || 0) + 1;
  // a partner hits from where IT stands: with the user's spot, anyone playing the net got the near-net rule on every partner return (slow lobs)
  const ux = p.pos.x, uz = p.pos.z; if (tag === "duo" && s.duo) { p.pos.x = s.duo.x; p.pos.z = s.duo.z; }
  m.stFx = true; try { m.ab?.fire(p, "stand", at, power, { st: tag }); } finally { m.stFx = false; p.pos.x = ux; p.pos.z = uz; }
  if (tag === "duo" && s.duo) m.net?.send({ k: "stand", id: p.id, a: "sta", v: Math.round(s.duo.sta * 100) / 100 });
  standFx(m, p, at, tag);
}
function standFx(m, p, at, tag) {
  const S = STANDS[p.jstand], v = new THREE.Vector3(at.x, Math.max(0.6, at.y ?? m.shuttle.p[1]), at.z);
  m.fx.emit(v, S.color, 40, 5, 0.5); m.fx.ring(v, S.color, 2.2, 0.4, false);
  const say = { guard: S.guardSoft ? "RETURN TO ZERO" : S.cry.split(" ")[0] + "!", duo: S.name.toUpperCase() + "!", zone: S.zone === "barrier" ? "EMERALD SPLASH!" : S.zone === "flame" ? "CROSSFIRE HURRICANE!" : "STRING WEB!" }[tag];
  if (say && (p.team === m.local?.team)) m.ui?.popGlowC?.(say, S.color);
}

// ---------------------------------------------------------------- patches
export function installStands() {
  if (window.__stands) return; window.__stands = true;
  const M = Match.prototype, P = Player.prototype;
  // close-range Stands: a little more power and reach while it stands behind you
  const refreshD = P.refreshD;
  P.refreshD = function () { refreshD.call(this); if (this.jstand && STANDS[this.jstand]?.range === "close") { this.d.reach *= 1.05; this.d.shot *= 1.06; } };
  // a Stand that takes the technique slot recharges its own technique faster
  const useSkill = M.useSkill;
  M.useSkill = function (p) { const id = p.skill, was = p.skillCd; useSkill.call(this, p); if (p.skillCd > was && p.jstand && STANDS[p.jstand].tech === id) p.skillCd = SKILL[id].cd * TECH_CD * (p.mul?.cd ?? 1); };
  // the keys (lab: fixed Z / X), the stand AI for bots, duo movement, looks
  const update = M.update;
  M.update = function (dt) {
    // read Z / X before the match's own update (it uses up this frame's key presses)
    const I0 = this.game?.input, kz = !!I0?.actPressed?.("standRush"), kx = !!I0?.actPressed?.("standDuo");
    const r = update.call(this, dt);
    if (this.spectating || this.opts.replay) return r;
    assign(this);
    const I = this.game?.input, live = this.state === "rally" || this.state === "serve";
    for (const p of this.players) {
      if (!p.jstand) continue;
      const s = st(this, p), S = STANDS[p.jstand];
      if (!s.look && p.avatar) s.look = makeLook(this, p) || { none: true };
      else if (s.look && !s.look.real && S.model && !hasBossModel(S.model)) needModel(S.model);   // (the model list may have come in after the match started)
      if (s.look && !s.look.real && S.model && hasBossModel(S.model) && p.avatar) { if (s.look.g) { this.scene.remove(s.look.g); s.look.mat.dispose(); } s.look = makeLook(this, p) || { none: true }; }
      s.rushT = Math.max(0, s.rushT - dt); s.rushCd = Math.max(0, s.rushCd - dt); if (!s.duo) s.duoCd = Math.max(0, s.duoCd - dt);
      let wantRush = false, wantDuo = false;
      if (p === this.local && I) { wantRush = kz; wantDuo = kx; }
      else if (p.kind === "bot" && this.state === "rally") { wantRush = Math.random() < dt * 0.25; wantDuo = Math.random() < dt * 0.3; }
      const net = this.net && (p === this.local || p.kind === "bot");   // my own Stand / the host's bots: tell everyone
      if (wantRush && has(p, "rush") && !s.rushCd && live) { rushOn(this, p); if (net) this.net.send({ k: "stand", id: p.id, a: "rush" }); }
      if (wantDuo && has(p, "duo") && !s.duo && !s.duoCd && live) { duoOn(this, p); if (net) this.net.send({ k: "stand", id: p.id, a: "duo", x: p.pos.x, z: p.pos.z }); }
      if (s.duo) tickDuo(this, p, s, dt);
      if (s.look && !s.look.none) syncLook(this, p, s, dt);
    }
    if (this.local?.jstand) hudTick(this);
    return r;
  };
  // online: other players' Stand actions + the host's Duo stamina / end
  const onNet = M.onNet;
  M.onNet = function (m) {
    if (m.k !== "stand") return onNet.call(this, m);
    const p = this.players.find((q) => q.id === m.id);
    if (!p?.jstand || p === this.local || (p.kind === "bot" && host(this))) return;
    assign(this);
    const s = st(this, p);
    if (m.a === "rush" && has(p, "rush")) rushOn(this, p);
    else if (m.a === "duo" && has(p, "duo") && !s.duo) duoOn(this, p, m.x, m.z);
    else if (m.a === "sta" && s.duo) s.duo.sta = +m.v || 0;
    else if (m.a === "end" && s.duo) duoEnd(this, p, s);
  };
  // Rush: every return while it runs is a barrage (faster) and the hit staggers the receivers
  const computeShot = M.computeShot;
  M.computeShot = function (p, aim, serving, closeness) {
    const s = p.jstand && this.stands?.get(p), on = !serving && s?.rushT > 0;
    const A = p.arm, had = A.photon; if (on) A.photon = (had || 1) * 1.25;
    const hit = computeShot.call(this, p, aim, serving, closeness);
    if (on) { if (had) A.photon = had; else delete A.photon; hit.sr = 1; }
    return hit;
  };
  const applyHit = M.applyHit;
  M.applyHit = function (h) {
    applyHit.call(this, h);
    const p = this.players.find((q) => q.id === h.by); if (!p?.jstand) return;
    const S = STANDS[p.jstand], foes = this.players.filter((q) => q.team !== p.team);
    if (h.st && !host(this)) { const ss = st(this, p); if (h.st === "zone" && S.zone) ss.zoneAt = this.time + ZONE_CD[S.zone]; if (h.st === "guard") ss.guardAt = this.time + (S.guardCd || GUARD_CD); }
    if (h.st && !this.stFx) { st(this, p).lunge = 0.35; standFx(this, p, { x: h.p[0], y: h.p[1], z: h.p[2] }, h.st); }   // a host's Stand save, drawn here
    if (h.sr) { for (const q of foes) if (q === this.local || (q.kind === "bot" && host(this))) { q.buffs.timestop = Math.max(q.buffs.timestop || 0, 0.35); q.refreshD(); }
      fists(this, p, S.color); }
    if (h.st === "duo" && S.duoAb === "disc") for (const q of foes) { q.buffs.confiscated = Math.max(q.buffs.confiscated || 0, 2); q.refreshD(); }
    if (h.st === "duo" && S.duoAb === "bomb") { const at = new THREE.Vector3(h.p[0], h.p[1], h.p[2]); this.fx.emit(at, "#ffb347", 70, 7, 0.6); this.fx.shake?.(0.25);
      for (const q of foes) if (q === this.local || (q.kind === "bot" && host(this))) { q.buffs.timestop = Math.max(q.buffs.timestop || 0, 0.4); q.refreshD(); } }
    if (h.st === "duo" && S.duoAb === "string") for (const q of foes) if (q === this.local || (q.kind === "bot" && host(this))) { q.buffs.rooted = Math.max(q.buffs.rooted || 0, 0.6); q.refreshD(); }
    if (h.st === "duo" && S.duoAb === "life") for (const q of foes) if (q === this.local || (q.kind === "bot" && host(this))) { q.buffs.timestop = Math.max(q.buffs.timestop || 0, 0.6); q.refreshD(); }
    if (h.st === "duo" && S.duoAb === "emerald") this.fx.emit(new THREE.Vector3(h.p[0], h.p[1], h.p[2]), "#3dff8a", 50, 6, 0.6);
  };
  // Guard + zones (host / offline)
  const stepShuttle = M.stepShuttle;
  M.stepShuttle = function (dt) {
    stepShuttle.call(this, dt);
    const sh = this.shuttle;
    if (!sh.flying || sh.netted || this.state !== "rally" || !host(this) || !this.stands) return;
    for (const p of this.players) {
      if (!p.jstand || p.team === sh.lastTeam) continue;
      const s = st(this, p), S = STANDS[p.jstand], mySide = sh.p[0] * p.side, down = sh.v[1] < 0;
      if (mySide <= 0.3 && !(S.zone === "barrier" && mySide > -0.6)) continue;
      const lh = this.lastHit, at = { x: sh.p[0], y: sh.p[1], z: sh.p[2] };
      // Guard: a smash coming down near you
      if (has(p, "guard") && !s.duo && this.time >= s.guardAt && lh?.kind === "smash" && down && sh.p[1] < 1.5 && Math.hypot(sh.p[0] - p.pos.x, sh.p[2] - p.pos.z) < (S.guardR || GUARD_R)) {
        s.guardAt = this.time + (S.guardCd || GUARD_CD); standReturn(this, p, at, S.guardSoft ? 0.1 : 0.5, "guard"); return;
      }
      // Hierophant: 20 m Emerald Splash barrier, a low shot crossing the net is shot back
      if (S.zone === "barrier" && this.time >= s.zoneAt && mySide > 0 && mySide < 1.2 && sh.p[1] < COURT.netH + 0.8 && sh.v[0] * p.side > 0) {
        s.zoneAt = this.time + ZONE_CD.barrier; standReturn(this, p, at, 0.45, "zone"); return;
      }
      // Stone Free: string web over the back third of your court
      if (S.zone === "web" && this.time >= s.zoneAt && down && sh.p[1] < 0.9 && mySide > COURT.halfL * 0.62 && mySide < COURT.halfL && Math.abs(sh.p[2]) < COURT.halfW) {
        s.zoneAt = this.time + ZONE_CD.web; standReturn(this, p, at, 0.4, "zone"); return;
      }
      // Magician's Red: Flame Detector, a low shot anywhere in your court is burnt back
      if (S.zone === "flame" && this.time >= s.zoneAt && down && sh.p[1] < 0.7 && mySide > 0.5 && mySide < COURT.halfL && Math.abs(sh.p[2]) < COURT.halfW) {
        s.zoneAt = this.time + ZONE_CD.flame; standReturn(this, p, at, 0.45, "zone"); return;
      }
      // Duo: the Stand returns what comes near it. Your shot is yours as long as you can still get it: next to you it waits until the
      // last moment (low and falling), then takes it
      if (s.duo && this.time >= s.duo.at && mySide > 0.3 && sh.p[1] < 2.6 && Math.hypot(sh.p[0] - s.duo.x, sh.p[2] - s.duo.z) < DUO_R) {
        const mine = Math.hypot(sh.p[0] - p.pos.x, sh.p[2] - p.pos.z);
        if (mine > 2 || S.duoAuto || (down && sh.p[1] < 0.7)) { s.duo.at = this.time + 0.35; s.duo.sta -= 1; standReturn(this, p, at, S.duoAb === "rapier" ? 0.9 : DUO_POWER, "duo"); return; }
      }
    }
  };
  const dispose = M.dispose;
  M.dispose = function () {
    for (const [, s] of this.stands || []) { if (s.look?.g) { this.scene.remove(s.look.g); s.look.mat.dispose(); } }
    document.querySelector(".st-hud")?.remove();
    return dispose.call(this);
  };
}
function rushOn(m, p) {
  const s = st(m, p), S = STANDS[p.jstand];
  s.rushT = S.rushT || RUSH_T; s.rushCd = RUSH_CD;
  { const L = (window.__standLog ||= {}); L[p.jstand + ':rushOn'] = (L[p.jstand + ':rushOn'] || 0) + 1; }
  if (p.team === m.local?.team || p === m.local) m.ui?.popGlowC?.(S.cry, S.color);
  m.fx.ring(p.pos.clone().setY(1), S.color, 4, 0.5, false);
}
function duoOn(m, p, x = p.pos.x, z = p.pos.z) {
  const s = st(m, p), S = STANDS[p.jstand];
  { const L = (window.__standLog ||= {}); L[p.jstand + ':duoOn'] = (L[p.jstand + ':duoOn'] || 0) + 1; }
  s.duo = { x, z, sta: S.duoT || DUO_T, max: S.duoT || DUO_T, at: 0 };
  if (p === m.local) m.ui?.popGlowC?.(S.name.toUpperCase() + "!", S.color);
  else if (p.team !== m.local?.team) m.ui?.pop(`${p.name}: ${S.name} is out!`, S.color, true);
}
function duoEnd(m, p, s) {
  s.duo = null; s.duoCd = DUO_CD;
  if (p === m.local) m.ui?.pop(STANDS[p.jstand].name + " returns to you", STANDS[p.jstand].color, true);
}
function tickDuo(m, p, s, dt) {
  const S = STANDS[p.jstand], D = s.duo, sh = m.shuttle;
  D.sta -= m.state === "rally" ? dt : 0;
  // online the host ends it (its saves cost stamina); other clients wait for "end" (1.5 s grace if it never comes)
  const judge = host(m) || m.state === "over";
  if (judge && (D.sta <= 0 || m.state === "over")) { if (m.net && m.state !== "over") m.net.send({ k: "stand", id: p.id, a: "end" }); duoEnd(m, p, s); return; }
  if (!judge && D.sta <= -1.5) { duoEnd(m, p, s); return; }
  // where to stand: automatic (Sheer Heart Attack) chases the shuttle / its landing; the others cover the half of the court you don't
  let tx, tz;
  const incoming = sh.flying && sh.lastTeam !== p.team && m.landing;
  if (S.duoAuto) { const L = incoming ? m.landing : null; tx = L ? L[0] ?? L.x : p.side * COURT.halfL * 0.5; tz = L ? L[1] ?? L.z : 0; if (!L && sh.flying) { tx = sh.p[0]; tz = sh.p[2]; } }
  else if (incoming) { const L = m.landing; tx = L[0] ?? L.x; tz = L[1] ?? L.z; }   // always goes to the landing spot: it backs you up even on your own shots
  else { tx = p.side * COURT.halfL * 0.45; tz = -Math.sign(p.pos.z || 1) * COURT.halfW * 0.45; }
  tx = p.side > 0 ? THREE.MathUtils.clamp(tx, 0.6, COURT.halfL) : THREE.MathUtils.clamp(tx, -COURT.halfL, -0.6); tz = THREE.MathUtils.clamp(tz, -COURT.halfW, COURT.halfW);
  if (S.duoMax) { const ox = tx - p.pos.x, oz = tz - p.pos.z, od = Math.hypot(ox, oz); if (od > S.duoMax) { tx = p.pos.x + ox / od * S.duoMax; tz = p.pos.z + oz / od * S.duoMax; } }   // short-range Stands stay near their user
  const dx = tx - D.x, dz = tz - D.z, d = Math.hypot(dx, dz), sp = (S.duoSpeed || DUO_SPEED) * dt;
  if (d > 0.05) { D.x += dx / d * Math.min(d, sp); D.z += dz / d * Math.min(d, sp); }
}
function fists(m, p, color) {   // barrage: a burst of fist blobs in front of the racket
  const fwd = new THREE.Vector3(-p.side, 0, 0);
  for (let i = 0; i < 14; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
    f.position.copy(p.pos).add(new THREE.Vector3(0, 1.1 + (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1)).addScaledVector(fwd, 0.4);
    m.scene.add(f); let life = 0; const dl = 0.05 + Math.random() * 0.2;
    f.onBeforeRender = () => { life += 1 / 60; if (life < dl) return; const k = (life - dl) / 0.2; f.position.addScaledVector(fwd, 0.06); f.scale.setScalar(1 + k * 0.6); f.material.opacity = 0.85 * (1 - k);
      if (k >= 1) { m.scene.remove(f); f.geometry.dispose(); f.material.dispose(); } };
  }
}

// ---------------------------------------------------------------- HUD (your Stand: name, Rush / Duo keys, Guard ready)
function standHud(m) {
  document.querySelector(".st-hud")?.remove();
  const p = m.local, S = STANDS[p.jstand];
  const el = h("div", { class: "st-hud", style: `--c:${S.color}` }, h("b", {}, S.name), has(p, "rush") ? h("div", { class: "st-k rush" }, h("kbd", {}, keyName(binds().standRush)), h("span", {}, "Barrage"), h("i")) : null,
    has(p, "duo") ? h("div", { class: "st-k duo" }, h("kbd", {}, keyName(binds().standDuo)), h("span", {}, "Partner"), h("i")) : null,
    has(p, "guard") ? h("div", { class: "st-k guard" }, h("kbd", {}, "auto"), h("span", {}, "Smash guard"), h("i")) : null,
    S.zone ? h("div", { class: "st-k zone" }, h("kbd", {}, "auto"), h("span", {}, ZONE_NAME[S.zone]), h("i")) : null);
  document.body.append(el); m.stHud = el;
}
function hudTick(m) {
  const el = m.stHud; if (!el) return;
  const p = m.local, s = st(m, p), S = STANDS[p.jstand];
  const set = (cls, f, txt) => { const k = el.querySelector(".st-k." + cls); if (!k) return; k.querySelector("i").style.setProperty("--f", Math.max(0, Math.min(1, f)).toFixed(3)); k.classList.toggle("ready", f >= 1); if (txt != null) k.querySelector("span").textContent = txt; };
  set("rush", s.rushT > 0 ? 1 : 1 - s.rushCd / RUSH_CD, s.rushT > 0 ? `Barrage · ${Math.ceil(s.rushT)}s left` : s.rushCd > 0 ? `Barrage · ${Math.ceil(s.rushCd)}s` : "Barrage");
  if (s.duo) set("duo", s.duo.sta / s.duo.max, `Partner · ${Math.max(0, Math.ceil(s.duo.sta))}s left`); else set("duo", 1 - s.duoCd / DUO_CD, s.duoCd > 0 ? `Partner · ${Math.ceil(s.duoCd)}s` : "Partner");
  const gl = Math.max(0, s.guardAt - m.time); set("guard", 1 - gl / (S.guardCd || GUARD_CD), gl > 0 ? `Smash guard · ${Math.ceil(gl)}s` : "Smash guard");
  if (S.zone) { const zl = Math.max(0, s.zoneAt - m.time); set("zone", 1 - zl / ZONE_CD[S.zone], zl > 0 ? `${ZONE_NAME[S.zone]} · ${Math.ceil(zl)}s` : ZONE_NAME[S.zone]); }
}


