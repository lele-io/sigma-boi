// JoJo pass techniques (switched on by jojo/index.js at JOJO_START): registers the techniques, rackets, titles and trails, then wraps
// the match (Match / Player prototype patches) for what the techniques do. Moved from the lab (src/lab/jojo.js) unchanged in behaviour.
// Online: the effects run on the player's own client (like the lab); the host decides Stone Free saves and Bites the Dust.
import * as THREE from "three";
import "./jojo.css";
import { h } from "../ui.js";
import { SKILLS, SKILL, AWAKEN, DEBUFF } from "../skills.js";
import { RACKETS, RACKET } from "../rackets.js";
import { TITLES, TRAILS } from "../cosmetics.js";
import { Match } from "../match.js";
import { Player } from "../player.js";
import { step } from "../shuttle.js";
import { JOJO_SKILLS, JOJO_AWAKEN, JOJO_RACKETS, JOJO_TITLES, JOJO_TRAILS } from "./data.js";

const FAMILY = { transcendent: "celestial", mythical: "seraph", legendary: "storm", epic: "blade" };

export function installJojoContent() {
  if (globalThis.__jojoContent) return; globalThis.__jojoContent = true;
  for (const s of JOJO_SKILLS) if (!SKILL[s.id]) { SKILLS.push(s); SKILL[s.id] = s; }
  Object.assign(AWAKEN, JOJO_AWAKEN);
  DEBUFF.requiem = DEBUFF.requiem || { name: "Requiem", color: "#ffd23d", fx: "your next smash turns into a lob" };
  DEBUFF.mih = DEBUFF.mih || { name: "Made in Heaven", color: "#e6e6ff", fx: "time is running away from you" };
  // rackets: Rally Pass exclusives (never summoned, never given to bots); stand-in looks by rarity family until their models exist
  for (const [id, name, rarity, frame, accent, st, blurb] of JOJO_RACKETS) if (!RACKET[id]) {
    const r = { id, name, rarity, model: FAMILY[rarity], frame, accent, blurb, exclusive: "pass", stats: Object.fromEntries(["movement", "dash", "jump", "power", "speed", "reach", "spin"].map((k, i) => [k, st[i]])) };
    RACKETS.push(r); RACKET[id] = r;
  }
  for (const [id, [name, color]] of Object.entries(JOJO_TITLES)) TITLES["jj_" + id] ||= { name, color };
  for (const [id, [name, color]] of Object.entries(JOJO_TRAILS)) TRAILS["jj_" + id] ||= { name, color, text: "JoJo pass trail." };
  patchMatch();
}

function patchMatch() {
  const M = Match.prototype, P = Player.prototype;
  const useSkill = M.useSkill;
  M.useSkill = function (p) {
    const id = p.skill, was = p.skillCd;
    useSkill.call(this, p);
    if (!(p.skillCd > was) || !JOJO_SKILLS.some((s) => s.id === id)) return;   // didn't fire
    const mine = p.team === this.local?.team;
    const say = (t, c) => this.ui?.popGlowC?.(t, c);
    if (id === "ora") say("ORA ORA ORA!", "#7a5cff");
    if (id === "requiem") say("GOLD EXPERIENCE REQUIEM", "#ffd23d");
    if (id === "crazyd") { p.cdFix = true; say("DORA!", "#ff8ad8"); }
    if (id === "whitesnake") say("DISC STOLEN", "#e6e6ff");
    if (id === "btd") { if (this.btdUsed?.has(p)) { p.buffs.btd = 0; if (mine) this.ui?.pop("Already used this match", "#ff5a8a", true); } else say("BITES THE DUST", "#ff5a8a"); }
    if (id === "stonefree") say("STONE FREE!", "#5ad1ff");
    if (id === "sticky") say("ARRIVEDERCI!", "#5aa8ff");
    if (id === "kcrimson") say("KING CRIMSON", "#d9304a");
    this.fx.ring(p.pos.clone().setY(1), SKILL[id].color, 4, 0.5, false);
  };
  // what a technique does to the other team runs on every client (skillGoes also runs on the "sk" message), so it works online too
  const skillGoes = M.skillGoes;
  M.skillGoes = function (p, S) {
    skillGoes.call(this, p, S);
    const foes = this.players.filter((q) => q.team !== p.team);
    if (S.id === "requiem") for (const q of foes) q.buffs.requiem = 8;
    if (S.id === "whitesnake") for (const q of foes) { q.buffs.confiscated = Math.max(q.buffs.confiscated || 0, 4); q.refreshD(); }
  };
  const computeShot = M.computeShot;
  M.computeShot = function (p, aim, serving, closeness) {
    const A = p.arm; let restore = null;
    if (!serving && A.ora) { delete A.ora; A.mirage = true; const had = A.photon; A.photon = (had || 1) * 1.25; restore = () => { if (had) A.photon = had; else delete A.photon; }; }
    if (!serving && A.sticky) { delete A.sticky; A.portal = true; }
    let hit;
    if (!serving && p.buffs.requiem > 0) {   // GER: a smash never reaches its end -> soft lob
      const pw = p.swing.power, py = p.pos.y; p.swing.power = 0.2; p.pos.y = 0;
      hit = computeShot.call(this, p, [aim[0] * 0.85, aim[1]], serving, closeness);
      p.swing.power = pw; p.pos.y = py;
      if (hit.kind !== "smash") { p.buffs.requiem = 0; this.ui?.popGlowC?.("REQUIEM: it never arrives", "#ffd23d"); }
    } else hit = computeShot.call(this, p, aim, serving, closeness);
    restore?.();
    if (!serving && A.hierophant) { delete A.hierophant; hit.hg = 1; }
    return hit;
  };
  const applyHit = M.applyHit;
  M.applyHit = function (h) {
    applyHit.call(this, h);
    const p = this.players.find((q) => q.id === h.by); if (!p) return;
    if (h.hg) emeraldCopies(this);
    // King Crimson: the next shot the other team hits while it's up skips 0.6 s of flight
    const kc = this.players.find((q) => q.team !== p.team && q.buffs.kcrimson > 0);
    if (kc && h.kind !== "serve") {
      kc.buffs.kcrimson = 0;
      const sh = this.shuttle;
      for (let t = 0; t < 0.6; t += 1 / 120) {
        if (sh.v[1] < 0 && sh.p[1] < 1.2 && sh.p[0] * kc.side > 0.5) break;   // never past the point where it can still be hit (a smash would end up under the floor)
        step(sh, 1 / 120);
      }
      this.prevShuttle.set(...sh.p);
      // the holder acted during the erased time: they are already where it comes down (up to 9 m; each client moves its own player)
      const L = this.landing;
      if (L && L.id !== -1 && L.x * kc.side > 0.5 && !this.replay && (kc === this.local || kc.kind === "bot")) {
        const dx = L.x - kc.pos.x, dz = L.z - kc.pos.z, d = Math.hypot(dx, dz), k = Math.min(1, 9 / (d || 1)), y = kc.pos.y, sw = kc.swing;
        if (d > 0.8) { kc.place(kc.pos.x + dx * k, kc.pos.z + dz * k); kc.pos.y = y; kc.swing = sw; }
      }
      if (kc.team === this.local?.team) this.ui?.popGlowC?.("TIME ERASED", "#d9304a"); else this.ui?.banner("TIME SKIPPED", "#d9304a", 0.8);
      crimsonFlash();
    }
  };
  // Crazy Diamond: a net cord by the holder is "restored" and goes over; Stone Free web saves
  const stepShuttle = M.stepShuttle;
  M.stepShuttle = function (dt) {
    const sh = this.shuttle, wasNet = sh.netted;
    stepShuttle.call(this, dt);
    if (!wasNet && sh.netted) {
      const p = this.players.find((q) => q.team === sh.lastTeam && q.cdFix);
      if (p) { p.cdFix = false; sh.netted = false; sh.p[0] = -p.side * 0.3; sh.p[1] = Math.max(sh.p[1], 1.7); sh.v = [-p.side * 5, 3, sh.v[2] * 2];
        this.fx.emit(new THREE.Vector3(...sh.p), "#ff8ad8", 30, 3, 0.5); this.ui?.popGlowC?.("RESTORED!", "#ff8ad8"); }
    }
    if (sh.flying && this.state === "rally" && (!this.net || this.opts.isHost)) stoneFree(this);
  };
  // Bites the Dust: a point the holder's team loses is erased (once a match)
  const awardPoint = M.awardPoint;
  M.awardPoint = function (team, reason, at) {
    const p = this.players.find((q) => q.team !== team && q.buffs.btd > 0 && !this.btdUsed?.has(q));
    if (p && this.state === "rally") {
      (this.btdUsed ||= new Set()).add(p); p.buffs.btd = 0;
      const st = this.serveTeam, si = [...this.serveIdx];
      awardPoint.call(this, team, reason, at);
      this.score[team]--; this.serveTeam = st; this.serveIdx = si;
      bitesTheDust(); return;
    }
    awardPoint.call(this, team, reason, at);
  };
  // Made in Heaven: while awake, the whole sim runs 1.5× and the other team is held back to their normal pace
  const update = M.update;
  M.update = function (dt) {
    const mih = this.players.find((q) => q.skill === "whitesnake" && q.buffs.awaken > 0);
    for (const q of this.players) { const on = !!mih && q.team !== mih.team; if (!!q.buffs.mih !== on) { q.buffs.mih = on ? 999 : 0; if (!on) delete q.buffs.mih; q.refreshD(); } }
    mihOverlay(!!mih);
    return update.call(this, mih && !this.cine && !this.clash ? dt * 1.5 : dt);
  };
  const refreshD = P.refreshD;
  P.refreshD = function () {
    refreshD.call(this);
    if (this.buffs?.mih) { const d = this.d; d.move /= 1.5; d.dashSpeed /= 1.5; d.chargeTime *= 1.5; d.recover *= 1.5; d.reach *= 0.9; }
  };
}
function stoneFree(m) {
  const sh = m.shuttle;
  if (!(sh.p[1] < 1.1 && sh.v[1] < 0)) return;
  const p = m.players.find((q) => q.buffs.stonefree > 0 && q.team !== sh.lastTeam && sh.p[0] * q.side > 0.3 && Math.abs(sh.p[0]) < 9 && Math.abs(sh.p[2]) < 5);
  if (!p) return;
  p.buffs.stonefree = 0;
  const at = new THREE.Vector3(...sh.p);
  for (let i = 0; i < 6; i++) m.vfx.bolt(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3)), at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, -0.4, (Math.random() - 0.5) * 3)), "#5ad1ff", 0.5);
  sh.p[1] = Math.max(0.6, sh.p[1]); m.prevShuttle.set(...sh.p);
  const pw = p.swing.power; p.swing.power = 0.35;
  const hit = m.computeShot(p, [-p.side * (4 + Math.random() * 4), (Math.random() * 2 - 1) * 3], false, 0.3);
  p.swing.power = pw; hit.base = sh.hitId; m.applyHit(hit);
  m.ui?.popGlowC?.("STONE FREE: caught!", "#5ad1ff");
}
// Hierophant Green: three emerald copies on nudged flights (visual only; bots and the rules follow the real one)
function emeraldCopies(m) {
  const base = m.shuttle, geo = new THREE.SphereGeometry(0.11, 8, 6);
  for (let i = 0; i < 3; i++) {
    const st = JSON.parse(JSON.stringify({ p: base.p, v: base.v, s: base.s || 0, t: 0, dv: base.dv || 0 }));
    const yaw = (i - 1) * 0.16 + (Math.random() - 0.5) * 0.05, c = Math.cos(yaw), s = Math.sin(yaw);
    st.v = [st.v[0] * c - st.v[2] * s, st.v[1] * (0.95 + Math.random() * 0.1), st.v[0] * s + st.v[2] * c];
    const mesh = m.shuttleObj.clone(); mesh.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color?.set("#3dff8a"); o.material.emissive?.set("#1a8a4a"); } });
    m.scene.add(mesh);
    const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#3dff8a", transparent: true, opacity: 0.6 })); mesh.add(glow);
    let life = 0;
    const tick = () => {
      if (!m.scene || life > 5) { m.scene?.remove(mesh); return; }
      const dt = 1 / 60; life += dt; for (let k = 0; k < 2; k++) step(st, dt / 2);
      mesh.position.set(...st.p);
      if (st.p[1] < 0.05 || (m.shuttle.hitId !== base.hitId)) { m.fx.emit(mesh.position.clone(), "#3dff8a", 14, 2, 0.4); m.scene.remove(mesh); return; }
      requestAnimationFrame(tick);
    };
    tick();
  }
  m.ui?.popGlowC?.("EMERALD SPLASH!", "#3dff8a");
}
function crimsonFlash() { const d = h("div", { class: "jj-kc" }); document.body.append(d); setTimeout(() => d.remove(), 700); }
function bitesTheDust() { const d = h("div", { class: "jj-btd" }, h("b", {}, "BITES THE DUST"), h("span", {}, "That point never happened.")); document.body.append(d); setTimeout(() => d.remove(), 1800); }
let mihEl = null;
function mihOverlay(on) {
  if (on && !mihEl) { mihEl = h("div", { class: "jj-mih" }, h("i"), h("i"), h("b", {}, "MADE IN HEAVEN")); document.body.append(mihEl); }
  if (!on && mihEl) { mihEl.remove(); mihEl = null; }
}

