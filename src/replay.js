// Match replays (owner's ask). Every match is recorded while it plays: REC_HZ snapshots a second of game time (every player's
// position / facing / swing / dash / charge, the shuttle, the score, the state) plus events (hits, points, buff changes).
// The recording only lives in memory: the end screen asks "Save replay?"; Save uploads it to the relay (/clips, unposted),
// No (or leaving the end screen) drops it, so nothing is stored for matches nobody wanted.
// Title screen → Replays: "Posted" (everyone's posted replays) and "My replays" (post / unpost / delete). dev.html lists all.
// Playback = a Match with opts.replay (see ReplayDriver): every player is a puppet fed from the frames; camera = Ghost
// (free-fly spectator camera) or Video (automatic broadcast camera).
import * as THREE from "three";
import { RELAY_URL } from "./net.js";
import { profile, acctGet, acctSet, acctDel } from "./save.js";
import { acctHeaders } from "./account.js";
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { binds, keyName } from "./keybinds.js";

export const REC_HZ = 20;
const MAX_T = 20 * 60;                                              // record at most 20 minutes of game time
const SW = ["idle", "charge", "swing", "recover"];
const ST = ["intro", "serve", "rally", "point", "over", "boss"];
const PF = 6;                                                        // numbers per player per frame
const cm = (v) => Math.round(v * 100);

export class Recorder {
  constructor(m) {
    this.m = m; this.t = 0; this.next = 0; this.frames = []; this.ev = []; this.full = false; this.bf = new Map();
  }
  // Match.tick (game time; slow motion records slower, like it played)
  tick(dt) {
    if (this.full) return;
    this.t += dt;
    if (this.t + 1e-6 < this.next) return;
    this.next += 1 / REC_HZ;
    if (this.t > MAX_T) { this.full = true; return; }
    const m = this.m, sh = m.shuttle, f = [];
    for (const p of m.players) {
      const sw = Math.max(0, SW.indexOf(p.swing.st));
      f.push(cm(p.pos.x), cm(p.pos.y), cm(p.pos.z), Math.round(Math.atan2(p.facing.z, p.facing.x) * 100), sw | (p.dashT > 0 ? 4 : 0), Math.round((p.swing.charge || 0) * 100));
      const buffs = p.kind === "remote" ? p.remoteBuffs || [] : Object.keys(p.buffs);
      const arm = p.kind === "remote" ? p.remoteArm || [] : Object.keys(p.arm).filter((k) => p.arm[k]);
      const b = [...buffs, ...arm.map((k) => "+" + k)].join(",");
      if ((this.bf.get(p.id) ?? "") !== b) { this.bf.set(p.id, b); this.ev.push([this.frames.length, "b", p.id, b]); }
    }
    f.push(cm(sh.p[0]), cm(sh.p[1]), cm(sh.p[2]), (sh.flying ? 1 : 0) | (Math.max(0, ST.indexOf(m.state)) << 1), m.score[0], m.score[1]);
    // Founding Titan: the wall titans' clock, how many are on duty and where each one is (clips used to let them walk on their own: out of sync)
    const R = m.rumbling;
    if (R) { f.push(cm(R.clock), R.active); for (const w of R.walkers) f.push(cm(w.z), w.dir); }
    this.frames.push(f);
  }
  event(...e) { if (!this.full) this.ev.push([this.frames.length, ...e]); }
  // → {meta, data: Uint8Array (gzipped JSON)}; frames are stored column by column as deltas (they compress to almost nothing)
  async pack(cfg, names) {
    const m = this.m, n = this.frames.length, w = n ? this.frames[0].length : 0, cols = [];
    for (let c = 0; c < w; c++) { const col = new Array(n); let prev = 0; for (let i = 0; i < n; i++) { const v = this.frames[i][c]; col[i] = v - prev; prev = v; } cols.push(col); }
    // (model / size / hands: Mahoraga and other model bodies; fv: transformation look; arena: forced arenas like Endless / moon / cyber)
    const players = m.opts.players.map(({ id, name, team, racket, rank, look, skill, boss, wall, model, size, hands, fv, trail, omni }) => ({ id, name, team, racket, rank, look, skill, boss, wall, model, size, hands, fv, trail, omni }));
    const body = { v: 1, hz: REC_HZ, n, cols, ev: this.ev, players, names, size: m.opts.teamSize, points: m.pointsToWin, courtK: m.courtK, oneRally: !!m.opts.oneRally, arena: m.opts.arena, endless: !!m.opts.endless, rum: m.rumbling ? m.rumbling.walkers.length : 0 };
    const data = await gzip(JSON.stringify(body));
    const meta = { names, score: [...m.score], dur: Math.round(n / REC_HZ), mode: modeLabel(cfg) };
    if (cfg?.wall) meta.rally = this.ev.filter((e) => e[1] === "h").length;   // The Wall: the clip card shows the rally length, not a score
    return { meta, data };
  }
}

function modeLabel(cfg) {
  if (!cfg) return "Match";
  if (cfg.wall) return "vs The Wall";
  if (cfg.boss) return "Boss";
  if (cfg.trial) return "Court Trial";
  if (cfg.type === "online") return `Party ${cfg.size}v${cfg.size}`;
  return `vs Bots ${cfg.size}v${cfg.size}`;
}

async function gzip(text) {
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function gunzip(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(s).text());
}
export function unpack(body) {
  const { n, cols } = body, frames = new Array(n);
  const sums = cols.map(() => 0);
  for (let i = 0; i < n; i++) { const f = new Array(cols.length); for (let c = 0; c < cols.length; c++) { sums[c] += cols[c][i]; f[c] = sums[c]; } frames[i] = f; }
  return { ...body, frames };
}

// ---------------------------------------------------------------- relay
const owner = () => profile().id;
export async function saveClip(rec) {
  const meta = { ...rec.meta, o: owner(), by: profile().name };
  const r = await fetch(`${RELAY_URL}/clips`, { method: "POST", headers: { "x-clip": encodeURIComponent(JSON.stringify(meta)), ...acctHeaders() }, body: rec.data });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || "Couldn't save the clip");
  return j.id;
}
export async function listClips() {
  const r = await fetch(`${RELAY_URL}/clips?o=${encodeURIComponent(owner())}`, { cache: "no-store", headers: acctHeaders() });
  if (!r.ok) throw new Error("Couldn't load clips");
  return (await r.json()).clips || [];
}
export async function loadClip(id) {
  const r = await fetch(`${RELAY_URL}/clips/${id}`);
  if (!r.ok) throw new Error("That clip is gone");
  return unpack(await gunzip(new Uint8Array(await r.arrayBuffer())));
}
export async function clipAct(id, act) {
  const r = await fetch(`${RELAY_URL}/clips/${id}`, { method: "POST", headers: { "content-type": "application/json", ...acctHeaders() }, body: JSON.stringify({ o: owner(), act }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || "Couldn't change the clip");
  return j;
}

// ---------------------------------------------------------------- playback
const lerp = (a, b, k) => a + (b - a) * k;
const angLerp = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

export class ReplayDriver {
  constructor(m, clip, view) {
    this.m = m; this.clip = clip; this.view = view; this.t = 0; this.speed = 1; this.paused = false;
    this.dur = Math.max(0, (clip.n - 1) / clip.hz); this.lastF = -1;
    this.ids = clip.players.map((p) => p.id);
    // buff timeline per player: [[frame, "a,b,+c"], ...]
    this.buffs = new Map(this.ids.map((id) => [id, []]));
    for (const e of clip.ev) if (e[1] === "b") this.buffs.get(e[2])?.push([e[0], e[3]]);
    // clips saved before awakenings were recorded as events: rebuild them from the buff timeline (a player gaining "awaken")
    if (!clip.ev.some((e) => e[1] === "aw")) {
      const add = [];
      for (const [id, tl] of this.buffs) { let was = false; for (const [fr, b] of tl) { const on = b.split(",").includes("awaken"); if (on && !was) add.push([fr, "aw", id]); was = on; } }
      if (add.length) clip.ev = [...clip.ev, ...add].sort((a, b) => a[0] - b[0]);
    }
    this.cam = { pos: new THREE.Vector3(0, 10, 16), look: new THREE.Vector3() };
    // The Wall: hit frames (rally count) and the frames the rally ran (clock), so the HUD shows them instead of 0 – 0
    this.wall = !!clip.oneRally || clip.names?.[1] === "The Wall";
    if (this.wall) {
      this.hitF = clip.ev.filter((e) => e[1] === "h").map((e) => e[0]);
      const so = this.ids.length * PF + 3, rally = ST.indexOf("rally");
      this.rallyF = [];
      for (let i = 0; i < clip.n; i++) if (clip.frames[i][so] >> 1 === rally) this.rallyF.push(i);
    }
  }
  frameAt(t) {
    const x = Math.max(0, Math.min(this.clip.n - 1, t * this.clip.hz)), i = Math.floor(x);
    return { i, k: x - i, a: this.clip.frames[i], b: this.clip.frames[Math.min(this.clip.n - 1, i + 1)] };
  }
  seek(t) {
    this.t = Math.max(0, Math.min(this.dur, t)); this.lastF = Math.floor(this.t * this.clip.hz);
    // scrubbing skips events: drop any cutscene / clash / domain in progress (they come back at the next awakening)
    const m = this.m;
    m.endCine?.(); if (m.clash) { m.clash.el?.remove(); m.clash.L.D.close(); m.clash.R.D.close(); m.clash = null; }
    if (m.domain) { m.domain.close(); m.domain = null; }
    this.apply(0, true); m.cupid.seek(this.clip.ev, this.lastF, this.clip.hz);
    // landed inside an awakening: bring its domain back (no cutscene) so the scene matches the moment
    const f = this.lastF, awake = (id) => { let b = ""; for (const [fr, s] of this.buffs.get(id) || []) { if (fr > f) break; b = s; } return b.split(",").includes("awaken"); };
    const last = this.clip.ev.filter((e) => e[1] === "aw" && e[0] <= f && awake(e[2])).pop();
    const p = last && m.players.find((q) => q.id === last[2]);
    if (p) { if (last[3]) p.skill = last[3]; m.openDomain(p); }
  }
  // the clash result recorded after the awakening that started it: ["ce", winner id, push timeline]
  clashAfter() { return this.clip.ev.find((e) => e[1] === "ce" && e[0] >= this.evF); }
  update(dt) {
    if (!this.paused) this.t += dt * this.speed;
    if (this.t >= this.dur) { this.t = this.dur; this.paused = true; }
    this.apply(dt, false);
  }
  pose(t) {
    const { a, b, k } = this.frameAt(t), out = [];
    for (let j = 0; j < this.ids.length; j++) {
      const o = j * PF;
      out.push({ x: lerp(a[o], b[o], k) / 100, y: lerp(a[o + 1], b[o + 1], k) / 100, z: lerp(a[o + 2], b[o + 2], k) / 100, f: angLerp(a[o + 3] / 100, b[o + 3] / 100, k), s: a[o + 4], c: a[o + 5] / 100 });
    }
    const o = this.ids.length * PF;
    return { pl: out, sh: [lerp(a[o], b[o], k) / 100, lerp(a[o + 1], b[o + 1], k) / 100, lerp(a[o + 2], b[o + 2], k) / 100], fl: a[o + 3] & 1, st: ST[a[o + 3] >> 1] || "rally", score: [a[o + 4], a[o + 5]] };
  }
  // the recorded wall titans at the current time (clips with `rum`), for rumbling.update(dt, cb, ext)
  rumble() {
    const n = this.clip.rum; if (!n) return null;
    const { a, b, k } = this.frameAt(this.t), o = this.ids.length * PF + 6;
    if (a[o] == null) return null;
    const out = { t: lerp(a[o], b[o], k) / 100, a: a[o + 1], z: [], d: [] };
    for (let i = 0; i < n; i++) { const j = o + 2 + i * 2; out.z.push(lerp(a[j], b[j], k) / 100); out.d.push(a[j + 1]); }
    return out;
  }
  apply(dt, jump) {
    const m = this.m, now = this.pose(this.t), before = this.pose(Math.max(0, this.t - 1 / 60)), f = Math.floor(this.t * this.clip.hz);
    m.players.forEach((p, j) => {
      const q = now.pl[j], pb = before.pl[j];
      p.prevPos.set(pb.x, pb.y, pb.z); p.pos.set(q.x, q.y, q.z);
      p.facing.set(Math.cos(q.f), 0, Math.sin(q.f));
      p.onGround = q.y < 0.03;
      const tl = this.buffs.get(p.id); let bs = "";
      for (const [fr, s] of tl) { if (fr > f) break; bs = s; }
      p.setRemote({ p: [q.x, q.y, q.z], v: [0, 0, 0], f: [p.facing.x, p.facing.z], sw: SW[q.s & 3], c: q.c, d: q.s & 4 ? 1 : 0, rk: p.racketId, rr: p.rank, sk: bs }, 0);
      if (p.swing.st === "swing") p.swing.t += dt; else p.swing.t = 0;
    });
    const sh = m.shuttle;
    const prev = before.sh;
    m.prevShuttle.set(...prev); sh.p = now.sh; sh.flying = !!now.fl;
    sh.v = [(now.sh[0] - prev[0]) * 60, (now.sh[1] - prev[1]) * 60, (now.sh[2] - prev[2]) * 60];
    if (m.state !== now.st) { m.state = now.st; m.stateT = 0; }
    if (this.wall) {
      let n = 0, rf = 0;
      for (const x of this.hitF) { if (x > f) break; n++; }
      for (const x of this.rallyF) { if (x > f) break; rf++; }
      m.ui?.wall(n, rf / this.clip.hz);
    } else if (m.score[0] !== now.score[0] || m.score[1] !== now.score[1]) { m.score = [...now.score]; m.ui?.score(m.score, 0); }
    // events between the last applied frame and this one (none while scrubbing)
    if (!jump && f > this.lastF) for (const e of this.clip.ev) if (e[0] > this.lastF && e[0] <= f) this.event(e);
    this.lastF = f;
  }
  event(e) {
    const m = this.m, at = new THREE.Vector3(...m.shuttle.p);
    this.evF = e[0];
    if (e[1] === "aw") {   // awakening: cutscene + domain (or a domain clash if an enemy domain is already up)
      const p = m.players.find((q) => q.id === e[2]); if (!p) return;
      if (e[3]) p.skill = e[3];
      m.awakenGoes(p);
    } else if (e[1] === "thr") {   // Event Horizon R5 domain
      const p = m.players.find((q) => q.id === e[2]); if (p) m.throneGoes(p);
    } else if (e[1] === "h") {
      const smash = e[3] === "smash";
      if (smash) sfx.smash(); else sfx.hit(e[4] || 0.4, 0);
      if (e[5]) sfx.perfect();
      if (e[6]) m.blackHole(at);   // Event Horizon catch (hit carried hz)
      // Tidal Lock: the opponents' return uses the well up (the pull itself is already in the recorded flight)
      const hp = m.players.find((q) => q.id === e[2]), W = m.tidal;
      if (W && hp && hp.team !== W.team && !W.used && m.clock() < W.until) { W.used = !W.multi; W.grabAt = m.clock(); W.hold = true; W.px = undefined; m.fx.ring(new THREE.Vector3(W.x, 0.3, W.z), "#c77dff", 3.4, 0.45); m.ui?.popGlowC?.("TIDAL LOCK!", "#c77dff"); }
      m.fx.emit(at, smash ? "#ff6b4a" : "#ffffff", smash ? 30 : 12, smash ? 6 : 3, 0.4);
      if (hp) m.cupid.onHit({ by: e[2], kind: e[3], c: e[4], pf: e[5], cu: e[7] || 0, p: [at.x, at.y, at.z] }, hp);   // Cupidium
    } else if (e[1] === "cu") { m.cupid.replay(e);
    } else if (e[1] === "tw") {   // Tidal Lock well (Event Horizon R2+ smash): [f, "tw", by, x, z, flight time]
      const p = m.players.find((q) => q.id === e[2]); if (p) m.tidalWell(p, { x: e[3], z: e[4], t: e[5] });
    } else if (e[1] === "p") {
      m.cupid.onPoint(e[2], e[4]);
      const team = e[2], reason = e[3], col = team === 0 ? "#7dffb0" : "#ff7d9b";
      m.ui?.banner(reason === "in" ? "IN!" : reason === "out" ? "OUT!" : "FAULT!", col, 1.4, `Point to ${m.opts.names?.[team] ?? "them"}`);
      sfx.point(true);
      m.fx.ring(new THREE.Vector3(at.x, 0.05, at.z), reason === "in" ? "#ffe36b" : "#ff5c5c", 2.5);
    }
  }
  // Video view: a broadcast camera on the side of the court that follows the shuttle
  renderCam(dt) {
    const m = this.m, sp = m.shuttleObj.position, c = this.cam;
    const want = new THREE.Vector3(sp.x * 0.45, 8.5, 15.5 * m.courtK + Math.max(0, sp.z) * 0.3);
    const look = new THREE.Vector3(sp.x * 0.7, Math.min(3, sp.y * 0.3) + 0.6, sp.z * 0.35);
    const k = 1 - Math.exp(-dt * 3);
    c.pos.lerp(want, k); c.look.lerp(look, k);
    const cam = m.camera;
    if (Math.abs(cam.fov - 50) > 0.01) { cam.fov = 50; cam.updateProjectionMatrix(); }
    cam.position.copy(c.pos); cam.lookAt(c.look);
  }
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// the control bar under a replay: play / pause, speed, scrub, Ghost ⇄ Video, Exit
export function replayBar(m, onExit) {
  const R = m.replay;
  const play = h("button", { class: "rp-b" }, "❚❚");
  const range = h("input", { type: "range", min: 0, max: 1000, value: 0, class: "rp-range" });
  const time = h("span", { class: "rp-t" }, "0:00");
  const speeds = [0.25, 0.5, 1, 2], spBtns = speeds.map((s) => h("button", { class: "rp-b sp" + (s === 1 ? " on" : ""), onclick: () => { R.speed = s; spBtns.forEach((b, i) => b.classList.toggle("on", speeds[i] === s)); } }, s + "×"));
  const vBtn = (v, label) => h("button", { class: "rp-b vw" + (R.view === v ? " on" : ""), onclick: () => { R.view = v; m.setReplayView(v); bar.querySelectorAll(".vw").forEach((b) => b.classList.toggle("on", b.textContent === label)); } }, label);
  let drag = false;
  range.addEventListener("input", () => { drag = true; R.seek((range.value / 1000) * R.dur); });
  range.addEventListener("change", () => { drag = false; });
  play.onclick = () => { if (R.t >= R.dur) R.seek(0); R.paused = !R.paused; };
  const bar = h("div", { class: "rpbar" }, play, ...spBtns, range, time, vBtn("ghost", "Ghost"), vBtn("video", "Video"),
    h("button", { class: "rp-b exit", onclick: () => onExit() }, "Exit"));
  const help = h("div", { class: "rphelp" });
  const tick = () => {
    if (!bar.isConnected) return;
    play.textContent = R.paused ? "▶" : "❚❚";
    if (!drag) range.value = String(Math.round((R.t / (R.dur || 1)) * 1000));
    time.textContent = `${fmt(R.t)} / ${fmt(R.dur)}`;
    wrap.classList.toggle("video", R.view === "video");
    const k = (a) => keyName(binds()[a]);
    help.textContent = (R.view === "ghost" ? `Ghost: WASD fly · ${k("ghostUp")} up · ${k("ghostDown")} down · ${k("ghostFast")} fast · mouse look · ` : "Video · ")
      + `hold ${k("cursor")} to unlock the mouse · K pause`;
    requestAnimationFrame(tick);
  };
  const wrap = h("div", { class: "rpwrap" }, help, bar);
  requestAnimationFrame(tick);
  return wrap;
}

// ---------------------------------------------------------------- Replays page (title screen)
// red dot on the title screen's Clips button: someone else posted a clip since you last opened the page
const SEEN = "rallyriot.clipsSeen";
const MINE_NEW = "rallyriot.clipsMineNew";   // set when you save a clip: the dot shows until you open Clips
export function markMineNew() { acctSet(MINE_NEW, "1"); }   // clip dots follow the account
const postedAt = (c) => c.pAt || c.at || 0;
export async function newClips() {
  if (acctGet(MINE_NEW, "")) return true;
  try { const seen = +acctGet(SEEN, 0) || 0; return (await listClips()).some((c) => c.posted && !c.mine && postedAt(c) > seen); } catch { return false; }
}
function markSeen(clips) { const t = Math.max(Date.now(), ...clips.map(postedAt)); acctSet(SEEN, t); acctDel(MINE_NEW); }

export function replaysBody(game) {
  let tab = "posted", clips = null, err = "";
  const box = h("div", { class: "replays" });
  const draw = () => {
    box.innerHTML = "";
    const tabs = h("div", { class: "rtabs" }, ...[["posted", "Posted"], ["mine", "My clips"]].map(([id, label]) =>
      h("button", { class: "rtab" + (tab === id ? " on" : ""), onclick: () => { sfx.ui(); tab = id; draw(); } }, label)));
    box.append(tabs);
    if (err) { box.append(h("div", { class: "muted" }, err)); return; }
    if (!clips) { box.append(h("div", { class: "muted" }, "Loading…")); return; }
    const list = clips.filter((c) => (tab === "posted" ? c.posted : c.mine));
    if (!list.length) box.append(h("div", { class: "muted rempty" }, tab === "posted" ? "No posted clips yet. Save one after a match, then post it from My clips." : "No saved clips yet. After a match, press Save clip on the end screen."));
    for (const c of list) box.append(card(c));
  };
  const act = async (c, a, btn) => {
    sfx.ui(); btn.disabled = true;
    try { await clipAct(c.id, a); if (a === "del") clips = clips.filter((x) => x.id !== c.id); else c.posted = a === "post"; } catch (e) { game.toast(e.message); }
    draw();
  };
  const card = (c) => {
    const when = new Date(c.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " " + new Date(c.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    const watch = (v) => h("button", { class: "btn sm" + (v === "video" ? " hot" : ""), onclick: (e) => { sfx.ui(); e.target.disabled = true; game.watchReplay(c.id, v).catch((er) => { game.toast(er.message); e.target.disabled = false; }); } }, "Watch");   // Ghost view = the Ghost button in the replay's own control bar
    const mine = c.mine ? [
      c.posted ? h("button", { class: "btn sm", onclick: (e) => act(c, "unpost", e.target) }, "Unpost") : h("button", { class: "btn sm cool", onclick: (e) => act(c, "post", e.target) }, "Post"),
      h("button", { class: "btn sm bad", onclick: (e) => { if (confirm("Delete this clip?")) act(c, "del", e.target); } }, "Delete"),
    ] : [];
    return h("div", { class: "rcard" },
      h("div", { class: "rc-top" }, h("b", {}, c.mode === "vs The Wall" ? `${c.names?.[0] ?? "?"}${c.rally != null ? `  ·  ${c.rally}-shot rally` : ""}` : `${c.names?.[0] ?? "?"}  ${c.score?.[0] ?? 0} – ${c.score?.[1] ?? 0}  ${c.names?.[1] ?? "?"}`),
        c.mine ? h("span", { class: "rchip" + (c.posted ? " on" : "") }, c.posted ? "Posted" : "Not posted") : null),
      h("div", { class: "rc-sub" }, `${c.mode || "Match"} · ${fmt(c.dur || 0)} · ${c.by || "?"} · ${when}`),
      h("div", { class: "rc-row" }, watch("video"), ...mine));
  };
  draw();
  listClips().then((c) => { clips = c; markSeen(c); game.clipDot?.(false); draw(); }).catch((e) => { err = e.message; draw(); });
  return box;
}
