// Steel Ball Run on the Simulation page (JoJo pass event, modes.js `sbr`): starts the horse races (race.js) offline or in a room.
// Offline = you + FIELD bots; placings go to sbrResult (modes.js), which pays the event rewards. Rooms (`sbr-<CODE>`, relay room like a
// party) are for racing friends and pay nothing. Loaded on demand: the race code only downloads when somebody opens a race.
import "./sbr.css";
import { h } from "../ui.js";
import { profile } from "../save.js";
import { connect } from "../net.js";
import { chatVisible } from "../chat.js";
import { normalizeLook, randomLook } from "../looks.js";
import { showRewards } from "../bossrewards.js";
import { sbrResult, rewardPop } from "../modes.js";
import { SbrRace, BOT_RIDERS } from "./race.js";
import { STAGES } from "./terrain.js";
import { loadSbrModels } from "./models.js";

const G = () => window.__game;
const FIELD = 7, LEVEL = 0.9, MAX = 8;
const meLook = () => normalizeLook(profile().look || {});
function botsFor(n) {
  const names = [...BOT_RIDERS].sort(() => Math.random() - 0.5);
  return Array.from({ length: Math.max(0, n) }, (_, i) => ({ id: "bot" + i, name: names[i % names.length], bot: true, level: Math.min(1, LEVEL + (Math.random() - 0.5) * 0.2), look: randomLook() }));
}
// the title screen leaves, the race takes the screen (what startMatch does before a match)
function enter(race) { const g = G(); g.lobby = null; g.menu = null; g.topbar = null; g.passBtn = null; g.eventsBtn = null; g.matchCfg = null; chatVisible(false); g.setView(race()); }
function home() { const g = G(); g.goTitle(); g.openMenu("sim", "sbr"); }
const models = () => Promise.race([loadSbrModels(), new Promise((r) => setTimeout(r, 8000))]);
const over = (...kids) => { const el = h("div", { class: "sbr-over" }, h("div", { class: "sbr-card" }, ...kids)); document.body.append(el); return el; };
const pop = (rw, text) => { if (rw) showRewards(rewardPop(rw), text); };

let busy = false;
// stages: [0] one stage, [0, 1, 2] the Grand Prix
export async function raceOffline(stages) {
  if (busy) return; busy = true;
  G().toast("Saddling up…");
  await models(); busy = false;
  const gp = stages.length > 1, me = { id: profile().id || "me", name: profile().name || "You", look: meLook() };
  const players = [me, ...botsFor(FIELD)], totals = {}, won = [];
  const run = (k) => enter(() => new SbrRace({ game: G(), stage: stages[k], seed: (Math.random() * 1e9) | 0, players, me: me.id,
    title: (gp ? `Grand Prix ${k + 1}/${stages.length} · ` : "") + STAGES[stages[k]].name, nextLabel: gp && k + 1 < stages.length ? "Next stage" : "Finish", onQuit: home,
    onEnd: (res) => {
      for (const r of res) totals[r.id] = (totals[r.id] || 0) + r.pts;
      const at = res.findIndex((r) => r.id === me.id), place = at >= 0 && res[at].t < 9999 ? at + 1 : 0;   // 0 = did not finish: pays nothing
      if (place) won.push(sbrResult({ stage: stages[k], place }));
      if (k + 1 < stages.length) return run(k + 1);
      if (gp) { const t = table(players, totals); won.push(sbrResult({ gp: true, place: t.findIndex((r) => r.id === me.id) + 1 })); home(); standings(t, me.id, won); }
      else { home(); pop(sum(won), `${STAGES[stages[k]].name}: ${ord(place)} place`); }
    } }));
  run(0);
}
const ord = (n) => n + (["th", "st", "nd", "rd"][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10]);
const sum = (list) => { const o = {}; for (const g of list) for (const [k, v] of Object.entries(g || {})) o[k] = (o[k] || 0) + v; return Object.keys(o).length ? o : null; };
// most points first; equal points keep the entry order
const table = (players, totals) => players.map((p) => ({ id: p.id, name: p.name, pts: totals[p.id] || 0 })).sort((a, b) => b.pts - a.pts);
function standings(t, me, won = []) {
  const el = over(h("h2", {}, `Grand Prix: ${ord(t.findIndex((r) => r.id === me) + 1)}`),
    ...t.map((r, i) => h("div", { class: "sbr-row" + (r.id === me ? " me" : "") }, h("b", {}, String(i + 1)), h("span", {}, r.name), h("i", {}, r.pts + " pts"))),
    h("div", { class: "row" }, h("button", { class: "btn start", onclick: () => { el.remove(); pop(sum(won), "Steel Ball Run Grand Prix"); } }, "Continue")));
}

// Room: the host opens `sbr-<CODE>`, friends join with the code; empty places are bots, the host picks what to race and starts
export async function raceRoom(joinCode = null) {
  if (busy) return; busy = true;
  await models(); busy = false;
  const host = !joinCode, code = joinCode || Array.from({ length: 4 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.random() * 31 | 0]).join("");
  const me = (profile().id || "p") + "-" + Math.random().toString(36).slice(2, 6), conn = connect("sbr-" + code, me);
  const members = new Map([[me, { name: profile().name, look: meLook() }]]);
  let hostId = host ? me : null, racing = false, box = null, lost = false;
  const leave = () => { conn.close(); box?.remove(); };
  const draw = () => {
    if (racing) return;
    box?.remove();
    box = over(h("h2", {}, "Race room ", h("b", {}, code)),
      h("p", {}, lost ? "The host left." : host ? `Friends join with this code on the Steel Ball Run page. Up to ${MAX} riders, bots fill the rest.` : hostId ? "Waiting for the host to start." : "Looking for the host…"),
      h("div", { class: "sbr-mem" }, ...[...members].map(([id, m]) => h("div", {}, m.name + (id === hostId ? " · host" : "") + (id === me ? " (you)" : "")))),
      h("div", { class: "row" }, host ? [h("button", { class: "btn start", onclick: () => go([0, 1, 2]) }, "Grand Prix"), ...STAGES.map((s, i) => h("button", { class: "btn", onclick: () => go([i]) }, `Stage ${i + 1}`))] : null,
        h("button", { class: "btn", onclick: leave }, "Leave")));
  };
  const hi = (to) => conn.send({ k: "hi", id: me, name: profile().name, look: meLook(), host }, to);
  conn.on((m) => {
    if (m.k === "hello") hi();
    else if (m.k === "join") hi(m.id);
    else if (m.k === "hi") { members.set(m.id, { name: String(m.name || "?").slice(0, 16), look: normalizeLook(m.look || {}) }); if (m.host) { hostId = m.id; lost = false; } draw(); }
    else if (m.k === "leave") { members.delete(m.id); if (m.id === hostId) { hostId = null; lost = true; } draw(); }
    else if (m.k === "go" && !host && m.players?.some((q) => q.id === me)) run(m);
  });
  const go = (stages) => {
    const riders = [...members].slice(0, MAX).map(([id, m]) => ({ id, name: m.name, look: m.look }));
    const c = { k: "go", stages, at: 0, seed: (Math.random() * 1e9) | 0, players: [...riders, ...botsFor(MAX - riders.length)], totals: {} };
    conn.send(c); run(c);
  };
  const run = (c) => {
    racing = true; box?.remove();
    const k = c.at, last = k + 1 >= c.stages.length, gp = c.stages.length > 1;
    enter(() => new SbrRace({ game: G(), stage: c.stages[k], seed: c.seed + k, players: c.players, me, net: conn, host,
      title: (gp ? `Grand Prix ${k + 1}/${c.stages.length} · ` : "") + `${STAGES[c.stages[k]].name} · Room ${code}`, nextLabel: !host ? "Back to the room" : last ? "Finish" : "Next stage",
      onQuit: () => { conn.close(); home(); },
      onEnd: (res) => {
        const totals = { ...c.totals }; for (const r of res) totals[r.id] = (totals[r.id] || 0) + r.pts;
        if (host && !last) { const n = { ...c, at: k + 1, totals }; conn.send(n); return run(n); }
        racing = false; home(); draw();
        if (gp && last) standings(table(c.players, totals), me);
      } }));
  };
  conn.ready.then(draw).catch(() => { conn.close(); G().toast("Could not reach the server."); });
}
