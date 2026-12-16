// Starts races (race.js) from the Steel Ball Run page (modes.js `sbrStage`): offline against rivals, the nine-stage Full Race, Time Trials, or a
// room with friends (`sbr-<CODE>` on the relay, up to MAX riders, pays nothing). Loaded on demand with the rest of src/sbr/.
import "./race.css";
import * as THREE from "three";
import { h } from "../ui.js";
import { profile } from "../save.js";
import { connect } from "../net.js";
import { chatVisible } from "../chat.js";
import { normalizeLook, randomLook } from "../looks.js";
import { raceResult } from "../modes.js";
import { SbrRace, RIVALS } from "./race.js";
import { STAGES, SPEED, FORMATS } from "./stages.js";
import { loadSbrModels } from "./models.js";
import { loadProps } from "./props.js";
import { raceSet, saveRec } from "./store.js";
import { ord } from "./hud.js";
export { STAGES, SPEED, LEVELS, FORMATS } from "./stages.js";

const G = () => window.__game, FIELD = 11, MAX = 10, seed = () => (Math.random() * 1e9) | 0;
const meLook = () => normalizeLook(profile().look || {});
const rivals = (n) => [...RIVALS].sort(() => Math.random() - 0.5).slice(0, Math.max(0, n)).map((name, i) => ({ id: "bot" + i, name, bot: true, look: randomLook() }));
// an empty view between races: the old one is gone before the next map is built (they share materials, and memory)
class Blank { constructor() { this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(); this.scene.background = new THREE.Color("#1d1426"); } update() {} resize() {} dispose() {} }
function loading(o) { const S = STAGES[o.stage], bar = h("i"), el = h("div", { class: "rx-load", style: `--a:${S.sky.low || "#c8553a"}` }, h("small", {}, o.title || S.no), h("b", {}, S.name), h("p", {}, S.text), h("div", { class: "bar" }, bar)); document.body.append(el); return { el, step: (n, k) => (bar.style.width = k * 100 + "%") }; }
let busy = false;
async function open(o) {
  if (busy) return null; busy = true; const g = G(), L = loading(o);
  try {
    g.lobby = null; g.menu = null; g.topbar = null; g.passBtn = null; g.eventsBtn = null; g.matchCfg = null; chatVisible(false); document.activeElement?.blur?.(); g.clearUI(); g.setView(new Blank()); if (!matchMedia("(pointer: coarse)").matches) g.input.setWantLock(true);   // the mouse locks with the click on Start (owner 2026-12-16), race.js frees it for menus and results
    await Promise.race([Promise.all([loadSbrModels(), loadProps()]), new Promise((r) => setTimeout(r, 9000))]); const R = await SbrRace.load({ game: g, onRows: (rows) => { lastOrder = orderOf(rows); }, ...o }, L.step); if (o.dead?.()) { R.dispose(); g.input.setWantLock(false); return null; } g.setView(R); R.mountHud(); return R;
  } catch (e) { console.error("race", e); g.toast("The race could not start. Try again."); g.input.setWantLock(false); home(); return null; } finally { busy = false; L.el.remove(); }
}
function home() { const g = G(); g.goTitle(); g.openMenu("sim", "sbr"); }
const over = (...kids) => { const el = h("div", { class: "sbr-over" }, h("div", { class: "sbr-card" }, ...kids)); document.body.append(el); return el; };
const grid = (me, list, at) => { const l = [...list]; l.splice(at, 0, me); return l; };
// the starting grid follows the finishing order of the last race (owner 2026-12-16): winner on pole, you where you finished. Riders who weren't in
// it line up behind. Rivals are matched by name, players by id; a room keeps its own order.
const gkey = (p) => (p.bot ? "b:" + p.name : "p:" + p.id);
let lastOrder = null;
const byLast = (list, order) => { if (!order) return list; const at = (p) => { const i = order.indexOf(gkey(p)); return i < 0 ? 1e3 + list.indexOf(p) : i; }; return [...list].sort((a, b) => at(a) - at(b)); };
const orderOf = (rows) => [...rows].sort((a, b) => a.place - b.place).map(gkey);
// records + event rewards + pass XP for one finished race
const reward = (c) => (rows) => { const R = G().view, me = rows.find((r) => r.me), rec = saveRec(c.stage, c.cls, { lap: me.best && c.format !== "rally" ? me.best : 0, rally: c.format === "rally" ? me.t : 0, sec: R.me?.bs }); return { rec, ...raceResult({ stage: c.stage, place: me.place, of: rows.length, cls: c.cls, level: c.level, format: c.format, laps: c.format === "rally" ? 1 : c.laps, fastest: me.fastest && rows.length > 1, clean: !me.pen && !(R.me?.falls > 0), record: rec.lap || rec.rally }) }; };

// { stage, format: gp | rally | full | tt, laps, cls, level }
export function raceOffline(c) {
  const me = { id: profile().id || "me", name: profile().name || "You", look: meLook() }; if (c.format === "full") return fullRace(c, me);
  const run = () => open({ ...c, bump: raceSet().bump !== false, seed: seed(), players: c.format === "tt" ? [me] : byLast(grid(me, rivals(FIELD), 7), lastOrder), me: me.id, title: `${FORMATS.find((f) => f.id === c.format).name} · ${SPEED[c.cls].name}`, reward: reward(c), onNext: home, nextLabel: "Continue", onAgain: run, onQuit: home }); return run();
}
// all nine stages one after the other, points added up
function fullRace(c, me) {
  const field = grid(me, rivals(FIELD), 7), tot = {}; const run = (k) => { const s = { ...c, stage: k, format: "rally", bump: raceSet().bump !== false }, last = k === STAGES.length - 1; return open({ ...s, seed: seed(), players: byLast(field, lastOrder), me: me.id, title: `Full Race, stage ${k + 1} of ${STAGES.length}`, totals: { ...tot }, reward: reward(s), nextLabel: last ? "Final standings" : "Next stage", onQuit: home, onNext: (rows) => { for (const r of rows) tot[r.id] = (tot[r.id] || 0) + r.pts; if (!last) return run(k + 1); const t = table(field, tot), g = raceResult({ full: true, place: t.findIndex((r) => r.id === me.id) + 1 }); home(); standings(t, me.id, g.give); } }); }; return run(0);
}
const table = (players, tot) => players.map((p) => ({ id: p.id, name: p.name, pts: tot[p.id] || 0 })).sort((a, b) => b.pts - a.pts);
function standings(t, me, give) { const el = over(h("h2", {}, `Steel Ball Run: ${ord(t.findIndex((r) => r.id === me) + 1)} place`), ...t.map((r, i) => h("div", { class: "rx-row" + (r.id === me ? " me" : ""), style: `--i:${i};--c:#fff0;grid-template-columns:28px 1fr auto` }, h("b", {}, String(i + 1)), h("span", {}, r.name), h("u", {}, r.pts + " pts"))), give?.length ? h("div", { class: "rx-give" }, ...give) : null, h("div", { class: "row" }, h("button", { class: "btn start", onclick: () => el.remove() }, "Continue"))); }

// Room: the host opens `sbr-<CODE>` and picks the race; friends join with the code, rivals fill the grid
export async function raceRoom(joinCode = null) {
  const host = !joinCode, code = joinCode || Array.from({ length: 4 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.random() * 31 | 0]).join(""), me = (profile().id || "p") + "-" + Math.random().toString(36).slice(2, 6), conn = connect("sbr-" + code, me), members = new Map([[me, { name: profile().name || "You", look: meLook() }]]), S = raceSet();
  const pick = { stage: S.map || 0, format: S.format === "full" ? "full" : "gp", laps: S.laps || 3, cls: S.cls ?? 1, level: S.level ?? 1, bump: S.bump !== false }; let order = null, hostId = host ? me : null, racing = false, box = null, lost = false, closed = false, early = null;
  const leave = () => { closed = true; conn.close(); box?.remove(); }, seg = (k, list) => h("div", { class: "rs-seg" }, ...list.map(([v, n]) => h("button", { class: pick[k] === v ? "on" : "", onclick: () => { pick[k] = v; if (k === "bump") hi(); draw(); } }, n)));
  const draw = () => {
    if (racing || closed) return; box?.remove(); box = over(h("h2", {}, "Race room ", h("b", {}, code)), h("p", {}, lost ? "The host left." : host ? `Friends join with this code on the Steel Ball Run page. Up to ${MAX} riders, rivals fill the rest.` : hostId ? "Waiting for the host to start." : "Looking for the host…"),
      h("div", { class: "sbr-mem" }, ...[...members].map(([id, m]) => h("div", {}, m.name + (id === hostId ? " · host" : "") + (id === me ? " (you)" : "")))),
      host ? h("div", { class: "rs-opts" }, h("div", { class: "rs-opt" }, h("span", {}, "Race"), seg("format", [["gp", "Grand Prix"], ["full", "Full Race"]])), pick.format === "full" ? null : h("div", { class: "rs-opt" }, h("span", {}, "Map"), seg("stage", STAGES.map((s, i) => [i, s.name]))), h("div", { class: "rs-opt" }, h("span", {}, "Speed"), seg("cls", SPEED.map((s, i) => [i, s.name]))), pick.format === "gp" ? h("div", { class: "rs-opt" }, h("span", {}, "Laps"), seg("laps", [1, 2, 3, 5].map((n) => [n, String(n)]))) : null, h("div", { class: "rs-opt" }, h("span", {}, "Collisions"), seg("bump", [[true, "On"], [false, "Off"]]))) : h("p", {}, `Collisions: ${pick.bump ? "on" : "off"}`),
      h("div", { class: "row" }, host ? h("button", { class: "btn start", onclick: go }, "Start") : null, h("button", { class: "btn", onclick: leave }, "Leave")));
  };
  const hi = (to) => conn.send({ k: "hi", id: me, name: profile().name, look: meLook(), host, ...(host ? { bump: pick.bump } : {}) }, to);
  conn.on((m) => {
    if (m.k === "hello") hi(); else if (m.k === "join") hi(m.id);
    else if (m.k === "hi") { members.set(m.id, { name: String(m.name || "?").slice(0, 16), look: normalizeLook(m.look || {}) }); if (m.host) { hostId = m.id; lost = false; if (typeof m.bump === "boolean") pick.bump = m.bump; } draw(); }
    else if (m.k === "leave") { members.delete(m.id); if (m.id === hostId) { hostId = null; lost = true; } draw(); early?.push(m); } else if (m.k === "go2" && !host && m.players?.some((q) => q.id === me)) run(m); else if (/^(rdy|clk|fin)$/.test(m.k)) early?.push(m);
  });
  const go = () => { const riders = [...members].slice(0, MAX).map(([id, m]) => ({ id, name: m.name, look: m.look })), c = { k: "go2", ...pick, full: pick.format === "full", at: 0, seed: seed(), players: byLast([...rivals(MAX - riders.length), ...riders], order), totals: {} }; if (c.full) { c.stage = 0; c.format = "rally"; } conn.send(c); run(c); };
  const back = (rows, c) => { racing = false; home(); draw(); if (c.full && rows) { const tot = { ...c.totals }; for (const r of rows) tot[r.id] = (tot[r.id] || 0) + r.pts; standings(table(c.players, tot), me); } };
  const run = async (c) => {
    racing = true; box?.remove(); const last = !c.full || c.at >= STAGES.length - 1; early = []; const ev = early; while (busy) await new Promise((r) => setTimeout(r, 60));
    await open({ stage: c.stage, format: c.format, laps: c.laps, cls: c.cls, level: c.level, bump: c.bump !== false, seed: c.seed, players: c.players, me, net: conn, host, hostId, early: ev, onRows: (rows) => { order = orderOf(rows); }, title: (c.full ? `Full Race, stage ${c.at + 1} of ${STAGES.length}` : FORMATS.find((f) => f.id === c.format).name) + ` · Room ${code}`, totals: c.full ? c.totals : null, nextLabel: !last && host ? "Next stage" : last && c.full ? "Final standings" : "Back to the room", dead: () => closed, onQuit: () => { closed = true; conn.close(); home(); },
      onNext: !last && !host ? null : (rows) => { if (!last) { const tot = { ...c.totals }; for (const r of rows) tot[r.id] = (tot[r.id] || 0) + r.pts; const n = { ...c, at: c.at + 1, stage: c.at + 1, seed: seed(), totals: tot, players: byLast(c.players, orderOf(rows)) }; conn.send(n); return run(n); } back(rows, c); } }); if (early === ev) early = null;
  };
  conn.ready.then(draw).catch(() => { conn.close(); G().toast("Could not reach the server."); });
}
