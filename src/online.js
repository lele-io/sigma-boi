// Online play with friends: parties (share a 5-letter code; public ones are listed under Active parties, anyone can
// spectate as a ghost). The room doubles as the game room:
// the host sends {k:"start", roster} and everyone builds the same Match.
import { STANDS, jojoLive, mySkill, standTech, equipSkill } from "./jojo/data.js";
import { trailColor } from "./cosmetics.js";
// the transformation look this player picked for their technique (Loadout → Techniques, profile.formVar)
// equipped Stand (JoJo pass): sent like the technique so everyone sees and plays against it
const myStand = () => { const q = profile(); return jojoLive() && q.stand && q.stands?.[q.stand] && STANDS[q.stand] ? q.stand : ""; };
const okStand = (v) => (typeof v === "string" && STANDS[v] ? v : "");
const myFv = () => { const q = profile(); return ((q.formVar || {})[mySkill(q)] | 0); };
import { BOSS_IDS, bossDef, bossLive } from "./bosses.js";
import { h } from "./ui.js";
import { connect, Session, RELAY_URL } from "./net.js";
import { gateToken } from "./ban.js";
import { profile, update } from "./save.js";
import { randomRacket, RACKET, RARITY } from "./rackets.js";
import { SKILL, skillGlyph, techRarityColor } from "./skills.js";
import { racketIcon } from "./screens.js";
import { standArt } from "./pass.js";
import { normalizeLook, randomLook } from "./looks.js";
import { sfx } from "./sfx.js";

const BOTN = ["Netbot", "Auto-Ace", "Shuttle-9", "RoboRally", "Circuit", "Servo"];
const myId = () => profile().id + Math.random().toString(36).slice(2, 5); // unique per tab/session

// ---------------------------------------------------------------- Play with Friends panel body
// Create a party (public = listed under Active parties, private = code only), join by code, or pick one from the list
// to join (while it's in the lobby) or spectate as a flying ghost (any time).
export function privateTab(game) {
  const box = h("div", { class: "col", style: "align-items:stretch;gap:12px" });
  const code = h("input", { class: "codein", maxlength: 5, placeholder: "CODE" });
  let pub = true;
  const vis = h("div", { class: "seg" });
  const drawVis = () => { vis.innerHTML = ""; for (const [n, v] of [["Public", true], ["Private", false]]) vis.append(h("button", { class: pub === v ? "on" : "", title: v ? "Shows up under Active parties" : "Only people with the code can join", onclick: () => { pub = v; drawVis(); } }, n)); };
  drawVis();
  const list = h("div", { class: "partylist" }, h("div", { class: "muted" }, "Looking for parties…"));
  box.append(
    h("div", { class: "muted" }, "Party up: create a party and share its code, or jump into one below."),
    h("div", { class: "row", style: "justify-content:flex-start;flex-wrap:wrap" },
      h("button", { class: "btn hot", onclick: () => room(game, box, makeCode(), true, { pub }) }, "Create party"), vis),
    h("div", { class: "row", style: "justify-content:flex-start;flex-wrap:wrap" },
      code, h("button", { class: "btn cool", onclick: () => code.value.trim() && room(game, box, code.value.trim().toUpperCase(), false) }, "JOIN"),
      h("button", { class: "btn", onclick: () => code.value.trim() && room(game, box, code.value.trim().toUpperCase(), false, { spectate: true }) }, "Spectate")),
    h("div", { class: "lbl partyhead" }, "Active parties"), list);
  // poll the public list while this panel is on screen
  const load = async () => {
    if (!box.isConnected && load.started) return;
    load.started = true;
    let parties = null;
    try { const r = await fetch(RELAY_URL + "/parties"); parties = (await r.json()).parties; } catch (e) {}
    if (!box.isConnected) return;
    // only redraw when something changed (a rebuild mid-click would swallow the click)
    const sig = JSON.stringify(parties && parties.map(({ at, ...q }) => q));
    if (sig === load.sig) return;
    load.sig = sig;
    list.innerHTML = "";
    if (!parties) list.append(h("div", { class: "muted" }, "Can't reach the online server right now."));
    else if (!parties.length) list.append(h("div", { class: "muted" }, "No public parties right now. Create one!"));
    else for (const q of parties) {
      const playing = q.status === "playing";
      list.append(h("div", { class: "partyrow" },
        h("div", { class: "pinfo" },
          h("b", {}, `${q.host}'s party`),
          h("span", { class: "muted" }, `${q.size}v${q.size} · ${q.players} player${q.players === 1 ? "" : "s"}` + (q.specs ? ` · ${q.specs} watching` : "")),
          h("span", { class: "chip " + (playing ? "live" : "") }, playing ? (q.score ? `Playing ${q.score[0]}–${q.score[1]}` : "Playing") : "In lobby")),
        h("div", { class: "row", style: "gap:6px" },
          playing ? null : h("button", { class: "btn hot sm", onclick: () => room(game, box, q.code, false) }, "Join"),
          h("button", { class: "btn cool sm", onclick: () => room(game, box, q.code, false, { spectate: true }) }, "Spectate"))));
    }
  };
  setTimeout(load, 0);
  const iv = setInterval(() => { if (load.started && !box.isConnected) clearInterval(iv); else load(); }, 5000);
  return box;
}
const makeCode = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");

// ---------------------------------------------------------------- party (one per room connection, lives across rematches)
// The host keeps the public listing fresh and welcomes anyone who joins mid-match as a spectator.
function makeParty(game, conn, code, me, isHost, pub) {
  const party = { conn, code, me, isHost, pub: !!pub, specs: new Set(), players: 1, cfg: null, size: 1, name: profile().name };
  const match = () => { const v = game.view; return v && v.net && v.net.conn === conn ? v : null; };
  const post = (body) => fetch(RELAY_URL + "/parties", { method: "POST", keepalive: true, headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, dv: profile().id, t: gateToken(), ...body }) }).catch(() => {});
  party.bump = () => {
    if (!isHost) return;
    if (!conn.open || !party.pub) { if (party.listed) { party.listed = false; post({ gone: true }); } return; }
    const m = match(), live = m && m.state !== "over";
    const players = party.cfg ? party.cfg.roster.filter((p) => !p.bot).length : party.players;
    party.listed = true;
    post({ host: party.name, size: party.cfg?.size || party.size, players, specs: party.specs.size, status: live ? "playing" : "lobby", score: live ? m.score : null });
  };
  party.setPublic = (on) => { party.pub = on; party.bump(); };
  if (isHost) {
    // owner: an ended party stayed listed for a while. Leaving from the match / end screen closes the room through Session.close
    // (not the lobby's Leave), which never told the list; now every close of the host's room takes it off the list at once
    const close0 = conn.close.bind(conn);
    conn.close = () => { close0(); if (party.listed) { party.listed = false; post({ gone: true }); } };
    const iv = setInterval(() => { party.bump(); if (!conn.open) { clearInterval(iv); removeEventListener("pagehide", bye); } }, 15000);
    const bye = () => { if (party.listed) post({ gone: true }); };
    addEventListener("pagehide", bye);
    // the host answers newcomers for the whole life of the room (lobby, match, end screen)
    conn.on((m) => {
      if (m.k === "leave") { if (party.specs.delete(m.id)) party.bump(); }
      if (m.k !== "hi" || !m.from || m.from === me) return;
      const started = !!party.cfg;
      if (m.spec || started) {
        if (!party.specs.has(m.from)) { party.specs.add(m.from); party.bump(); }
        if (started) {
          const v = match();
          conn.send({ k: "spec", start: party.cfg, s: v && v.state !== "over" ? v.syncState() : null }, m.from);
        }
      }
    });
  }
  return party;
}

// a party room is also the game room: the creator is host and starts when ready
async function room(game, box, code, isHost, { pub = true, spectate = false } = {}) {
  sfx.ui();
  const me = myId(), p = profile();
  const conn = connect("p-" + code, me);
  const party = makeParty(game, conn, code, me, isHost, pub);
  const myLook = normalizeLook(p.look);
  // party loadout (owner 2026-12-13): racket + technique can be changed in the lobby; everyone presses Ready, the host can start once all are
  const mine = () => { const q = profile(); return { name: q.name, racket: q.equipped, rank: (q.ranks || {})[q.equipped] || 0, skill: mySkill(q), look: myLook, trail: trailColor() || "", fv: myFv(), stand: myStand(), ready }; };
  let ready = false, connected = false;
  const members = new Map(), specs = new Map();
  if (spectate) specs.set(me, { name: p.name }); else members.set(me, mine());
  let hostId = isHost ? me : null, size = 1, done = false;
  box.innerHTML = "";
  const list = h("div", { class: "col", style: "gap:6px" }), info = h("div", { class: "muted" }), specLine = h("div", { class: "muted" });
  const sizeSeg = h("div", { class: "seg" });
  const drawSize = () => { sizeSeg.innerHTML = ""; for (const n of [1, 2, 3]) sizeSeg.append(h("button", { class: n === size ? "on" : "", onclick: () => { size = n; party.size = n; drawSize(); party.bump(); } }, `${n}v${n}`)); };
  // mode: normal teams, or everyone in the party (up to 4) on one side against Ironclad (3-4 players: a bigger court)
  let mode = "teams", bossId = "ironclad";
  const modeSeg = h("div", { class: "seg" }), bossSeg = h("div", { class: "seg" });
  const drawBoss = () => { bossSeg.innerHTML = ""; for (const id of BOSS_IDS.filter(bossLive)) bossSeg.append(h("button", { class: bossId === id ? "on bossseg" : "", onclick: () => { bossId = id; drawBoss(); draw(); } }, bossDef(id).name)); bossSeg.style.display = mode === "boss" ? "" : "none"; };
  const drawMode = () => { modeSeg.innerHTML = ""; for (const [n, v] of [["Teams", "teams"], ["vs Boss", "boss"]]) modeSeg.append(h("button", { class: (mode === v ? "on" : "") + (v === "boss" ? " bossseg" : ""), onclick: () => { mode = v; drawMode(); drawBoss(); draw(); } }, n)); sizeSeg.style.display = mode === "boss" ? "none" : ""; };
  const visSeg = h("div", { class: "seg" });
  const drawVis = () => { visSeg.innerHTML = ""; for (const [n, v] of [["Public", true], ["Private", false]]) visSeg.append(h("button", { class: party.pub === v ? "on" : "", onclick: () => { party.setPublic(v); drawVis(); } }, n)); };
  const start = h("button", { class: "btn start", disabled: true, onclick: () => go() }, "Start");   // enabled once connected + everyone is Ready
  // your racket / technique / Stand pickers: the Loadout's icon cards (owned only, rarest first); picking one equips it and un-readies you
  const tier = (r) => RARITY[r]?.tier ?? 0;
  let tab = "rackets";
  const tabs = h("div", { class: "seg pltabs" }), pgrid = h("div", { class: "rgrid plgrid" });
  const pick = (fn) => { update(fn); ready = false; sfx.ui(); fillSel(); refreshMe(); };
  const card = (on, cls, rc, art, name, onclick, extra) => h("button", { class: "rcard " + cls + (on ? " eq" : ""), style: `--rc:${rc}`, onclick }, art, h("div", { class: "rn" }, name), extra || null);
  function fillSel() {
    const q = profile(), standsOn = jojoLive() && Object.keys(q.stands || {}).some((id) => STANDS[id]);
    if (tab === "stands" && !standsOn) tab = "rackets";
    tabs.innerHTML = "";
    for (const [k, n] of [["rackets", "Racket"], ["skills", "Technique"], ...(standsOn ? [["stands", "Stand"]] : [])])
      tabs.append(h("button", { class: tab === k ? "on" : "", onclick: () => { tab = k; sfx.ui(); fillSel(); } }, n));
    pgrid.innerHTML = "";
    if (tab === "rackets") {
      Object.keys(q.inv || {}).filter((id) => q.inv[id] > 0 && RACKET[id]).sort((a, b) => tier(RACKET[b].rarity) - tier(RACKET[a].rarity) || RACKET[a].name.localeCompare(RACKET[b].name))
        .forEach((id) => { const r = RACKET[id], rk = (q.ranks || {})[id] || 0;
          pgrid.append(card(id === q.equipped, RARITY[r.rarity]?.prism ? "prism" : "", RARITY[r.rarity]?.color, racketIcon(r), r.name, () => pick((x) => (x.equipped = id)), rk ? h("div", { class: "rank" }, "R" + (1 + rk)) : null)); });
    } else if (tab === "skills") {
      pgrid.append(card(!mySkill(q), "skcard", "#8a8a92", h("span", { class: "plnone" }, "—"), "No technique", () => pick((x) => { if (standTech(x)) x.stand = ""; x.skill = ""; })));
      Object.keys(q.skills || {}).filter((id) => q.skills[id] > 0 && SKILL[id]).sort((a, b) => tier(SKILL[b].rarity) - tier(SKILL[a].rarity) || SKILL[a].name.localeCompare(SKILL[b].name))
        .forEach((id) => pgrid.append(card(id === q.skill && !standTech(q), "skcard", techRarityColor(id), skillGlyph(id, 52), SKILL[id].name, () => pick((x) => equipSkill(x, id)))));
    } else {
      pgrid.append(card(!q.stand, "stcard", "#8a8a92", h("span", { class: "plnone" }, "—"), "No Stand", () => pick((x) => (x.stand = ""))));
      Object.keys(q.stands || {}).filter((id) => q.stands[id] && STANDS[id])
        .forEach((id) => pgrid.append(card(id === q.stand, "stcard", STANDS[id].color, standArt(id, "", 52), STANDS[id].name, () => pick((x) => (x.stand = id)), STANDS[id].tech ? h("div", { class: "sttag" }, "Replaces technique") : null)));
    }
  }
  const readyBtn = h("button", { class: "btn hot", onclick: () => { ready = !ready; sfx.ui(); refreshMe(); } }, "Ready");
  const loadout = spectate ? null : h("div", { class: "plload" }, h("div", { class: "plhead" }, tabs, readyBtn), pgrid);
  function refreshMe() {
    if (spectate) return;
    members.set(me, mine());
    readyBtn.textContent = ready ? "Ready ✓" : "Ready"; readyBtn.classList.toggle("on", ready);
    draw(); if (connected) hi();
  }
  const leave = h("button", { class: "btn", onclick: () => { done = true; conn.close(); party.bump(); box.replaceWith(privateTab(game)); } }, "Leave");
  box.append(h("div", { class: "roomcode" }, spectate ? "SPECTATING " : "PARTY ", h("b", {}, code)), list, specLine, loadout, info,
    isHost ? h("div", { class: "row", style: "justify-content:flex-start;flex-wrap:wrap" }, modeSeg, bossSeg, sizeSeg, visSeg, start, leave) : h("div", { class: "row" }, leave));
  const draw = () => {
    list.innerHTML = "";
    [...members].forEach(([id, m], i) => list.append(h("div", { class: "member" }, h("span", { class: "dot t" + (mode === "boss" ? 0 : i % 2) }), m.name, id === hostId ? h("span", { class: "chip" }, "HOST") : null, id === me ? h("span", { class: "muted" }, "(you)") : null,
      h("span", { class: "plgear muted" }, `${RACKET[m.racket]?.name || "Racket"}${m.rank ? " R" + (1 + m.rank) : ""} · ${STANDS[m.stand]?.tech ? "Stand" : SKILL[m.skill]?.name || "No technique"}${m.stand && STANDS[m.stand] ? " · " + STANDS[m.stand].name : ""}`),
      h("span", { class: "plready" + (m.ready ? " on" : "") }, m.ready ? "READY" : "NOT READY"))));
    const allReady = [...members.values()].every((m) => m.ready);
    if (start.dataset.conn) start.disabled = !allReady;
    start.title = allReady ? "" : "Everyone has to press Ready first";
    specLine.textContent = specs.size ? "👻 Watching: " + [...specs.values()].map((s) => s.name).join(", ") : "";
    info.textContent = isHost && mode === "boss" ? `Everyone teams up against ${bossDef(bossId).name} (${Math.min(4, members.size)}v1, Yen ×${bossDef(bossId).mult}${members.size >= 3 ? ", bigger court" : ""})${members.size > 4 ? ". Only the first 4 play, the rest watch" : ""}. · code ${code}`
      : isHost ? `Teams alternate in join order. Empty seats are bots. ${party.pub ? "Listed under Active parties." : "Private: only people with the code"} · code ${code}`
      : spectate ? "You'll watch as a ghost when the match starts (WASD, Space up, Shift down; change them in Settings)." : ready ? "Waiting for the host to start…" : "Pick your racket and technique, then press Ready.";
    if (isHost && ![...members.values()].every((m) => m.ready)) info.textContent += " · Start unlocks when everyone is Ready.";
    if (isHost && size * 2 < members.size) { size = Math.min(3, Math.ceil(members.size / 2)); party.size = size; drawSize(); }
    party.players = members.size;
  };
  drawSize(); drawVis(); drawMode(); drawBoss(); fillSel();
  try { await conn.ready; } catch (e) { info.textContent = "Can't reach the online server right now."; return; }
  if (isHost) party.bump();
  start.dataset.conn = 1; connected = true;
  function hi(to) { const m = mine(); conn.send({ k: "hi", from: me, name: m.name, racket: m.racket, rank: m.rank, skill: m.skill, look: myLook, trail: m.trail, fv: m.fv, stand: m.stand, ready: spectate ? false : ready, host: isHost, spec: spectate }, to); }
  const off = conn.on((m) => {
    if (m.k === "hello") { if (!isHost && !m.members.length) info.textContent = "No party with that code (yet)."; hi(); }
    if (m.k === "join") hi(m.id);
    if (m.k === "hi" && m.from) {
      if (m.host) hostId = m.from;
      // a party holds 6 players; anyone past that (or asking to watch) spectates
      if (m.spec || (!members.has(m.from) && members.size >= 6)) specs.set(m.from, { name: m.name });
      else members.set(m.from, { name: m.name, racket: m.racket, rank: m.rank | 0, skill: String(m.skill || ""), look: normalizeLook(m.look), trail: /^#[0-9a-f]{6}$/i.test(m.trail || "") ? m.trail : "", fv: Math.max(0, Math.min(4, m.fv | 0)), stand: okStand(m.stand), ready: !!m.ready });
      draw(); if (isHost) party.bump();
    }
    if (m.k === "leave") { members.delete(m.id); specs.delete(m.id); if (m.id === hostId) info.textContent = "The host left."; draw(); if (isHost) party.bump(); }
    if (m.k === "spec" && !isHost && m.start) { off(); watch(m.start, m.s); }
    if (m.k === "spec" && !isHost && !m.start) info.textContent = "A match just ended. You'll watch the next one.";
    if (m.k === "start") { off(); begin(m); }
  });
  draw();
  // owner: a party stayed listed with nobody in it. Closing the Party panel (X / Esc / another menu) without pressing Leave kept
  // the room open and the host kept re-listing it every 15 s. Now the lobby panel going away before a match starts = Leave.
  let begun = false;
  const gone = setInterval(() => {
    if (done || begun || !conn.open) { clearInterval(gone); return; }
    if (!box.isConnected) { clearInterval(gone); done = true; off(); conn.close(); party.bump(); }
  }, 1000);
  function go() {
    if (![...members.values()].every((m) => m.ready)) return;
    const boss = mode === "boss";
    const humans = [...members].slice(0, boss ? 4 : 99).map(([id, m], i) => ({ id, name: m.name, racket: m.racket, rank: m.rank || 0, skill: m.skill || "", look: m.look, trail: m.trail || "", fv: m.fv | 0, stand: m.stand || "", team: boss ? 0 : i % 2 }));
    const n = boss ? humans.length : size;
    const ros = boss ? [...humans, { ...game.bossPlayer("boss", bossId), team: 1, bot: true }] : roster(humans, size);
    const msg = { k: "start", size: n, roster: ros, host: me, points: n === 1 ? 11 : 15 };
    conn.send(msg); off(); begin(msg);
  }
  function begin(m) {
    if (done) return;
    begun = true;
    const watching = spectate || !m.roster.some((q) => q.id === me);
    if (!game.RAPIER) { game.physics.then(() => begin(m)); return; }   // physics loads after the title (main.js): wait for it
    startOnline(game, { conn, me, hostId: m.host, size: m.size, roster: m.roster, points: m.points, spectate: watching, party });
  }
  // joined mid-match: build the same match with no player of our own, then jump to the host's snapshot
  function watch(start, snap) {
    if (done) return;
    begun = true;
    if (!game.RAPIER) { game.physics.then(() => watch(start, snap)); return; }
    const mt = startOnline(game, { conn, me, hostId: start.host, size: start.size, roster: start.roster, points: start.points, spectate: true, party });
    if (snap) mt.applySync(snap);
  }
}

// fill empty seats with bots, deterministic for everyone because only the host builds it
function roster(humans, size) {
  const out = [...humans], names = [...BOTN].sort(() => Math.random() - 0.5);
  for (const t of [0, 1]) {
    let n = out.filter((p) => p.team === t).length;
    while (n < size) { out.push({ id: `bot${t}${n}`, name: names.pop(), racket: randomRacket(3), team: t, bot: true, look: randomLook() }); n++; }
  }
  return out;
}

// vs Ironclad: 3 players get a 20% bigger court, 4 players 35% (same for every client: it comes from the roster)
const courtFor = (n) => (n >= 4 ? 1.35 : n === 3 ? 1.2 : 1);

export function startOnline(game, { conn, me, hostId, size, roster, points, spectate = false, party = null }) {
  const net = new Session(conn, { me, hostId, spectator: spectate });
  const isHost = me === hostId;
  if (party) { party.cfg = { k: "start", host: hostId, size, roster, points }; setTimeout(() => party.bump(), 0); }
  const players = roster.map((p) => ({
    id: p.id, name: p.name, team: p.team, racket: p.racket, rank: Math.max(0, Math.min(4, p.rank | 0)), skill: p.id === me ? mySkill(profile()) : p.boss ? bossDef(p.boss).skill || "" : "", look: normalizeLook(p.look),
    kind: p.id === me ? "local" : p.bot && isHost ? "bot" : "remote", level: p.level ?? 0.45, boss: p.boss || undefined, trail: /^#[0-9a-f]{6}$/i.test(p.trail || "") ? p.trail : "", fv: Math.max(0, Math.min(4, p.fv | 0)),
    stand: p.id === me ? myStand() : okStand(p.stand),
  }));
  const boss = roster.find((p) => p.boss);   // party vs Ironclad
  const meP = roster.find((p) => p.id === me);
  const first = (t) => roster.find((p) => p.team === t && !p.bot) || roster.find((p) => p.team === t);
  const tn = (t) => (boss && t === boss.team ? boss.name : size === 1 ? roster.find((p) => p.team === t)?.name : spectate ? `${first(t)?.name || "Team " + (t + 1)}'s team` : t === meP.team ? "Your team" : "Rivals");
  return game.startMatch({ type: "online", size, players, localId: me, names: [tn(0), tn(1)], points, net, isHost, spectate, boss: boss ? boss.boss : undefined, courtK: boss ? courtFor(roster.filter((p) => !p.boss).length) : 1, online: { conn, me, hostId, size, roster, points, spectate, party } });
}

// end-screen rematch: the host restarts the same room with the same teams (anyone who left is a bot now);
// the others can ask for one, which shows up on the host's screen
export function rematchBox(game, cfg) {
  const o = cfg.online, net = cfg.net, conn = o.conn, isHost = o.me === o.hostId;
  if (!conn?.open) return null;
  const wants = h("div", { class: "wants" }), voters = new Set();
  const begin = (m) => { off(); net.off(); startOnline(game, { conn, me: o.me, hostId: m.host, size: m.size, roster: m.roster, points: m.points, spectate: o.spectate || !m.roster.some((q) => q.id === o.me), party: o.party }); };
  const btn = h("button", { class: "btn hot", onclick: () => {
    sfx.ui();
    if (isHost) {
      const roster = o.roster.map((p) => (net.left.has(p.id) && !p.bot ? { ...p, bot: true, name: p.name + " (bot)" } : p));
      const msg = { k: "start", size: o.size, roster, host: o.me, points: o.points };
      conn.send(msg); begin(msg);
    } else { conn.send({ k: "again", name: profile().name }, o.hostId); btn.disabled = true; btn.textContent = "Waiting for the host"; }
  } }, isHost ? "Rematch" : "Ask for a rematch");
  const off = conn.on((m) => {
    if (m.k === "again" && isHost) { voters.add(m.name); wants.textContent = [...voters].join(", ") + (voters.size > 1 ? " want" : " wants") + " a rematch!"; sfx.ui(); }
    if (m.k === "start" && !isHost) begin(m);
    if (!isHost && ((m.k === "leave" && m.id === o.hostId) || m.k === "closed")) { wants.textContent = "The host left the room."; btn.disabled = true; }
  });
  if (!isHost && net.pendingStart) { const m = net.pendingStart; net.pendingStart = null; setTimeout(() => begin(m), 0); }
  if (o.spectate) { btn.disabled = true; btn.textContent = "Watching for a rematch…"; }
  return h("div", { class: "col", style: "align-items:center;gap:6px;margin-top:4px" }, btn, wants);
}

export const relayInfo = () => RELAY_URL;
