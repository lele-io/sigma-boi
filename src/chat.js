// Public chat + usernames, ported from One in a Cupidium (relay/chat.js on the Rally Riot relay, same protocol).
// One public room: see everyone online, talk to everyone, or DM one person.
// Cost rules (Durable Object time is limited): it's a hibernating WebSocket, so an idle connection costs nothing and
// keepalive pings are answered by the relay without waking it. We only stay connected while the tab is visible and the
// player has done something in the last 15 minutes; hidden for 2 minutes = disconnect. Status updates at most once a minute.
// Usernames are unique: the relay's /names registry gives each name to one device (profile.id).
import { h } from "./ui.js";
import { profile, update, acctGet, acctSet, onReplace } from "./save.js";
import { RELAY_URL } from "./net.js";
import { sfx } from "./sfx.js";
import { hasAccount, accountGate, renameAccount, reclaimName, acct } from "./account.js";
import { binds, keyName } from "./keybinds.js";
import { devJwk, devSign } from "./devkey.js";
import { gateQuery, gateToken } from "./ban.js";
import { RACKET, RARITY } from "./rackets.js";
import { racketIcon } from "./screens.js";
import { TITLES, NAMED, titleCls, cos } from "./cosmetics.js";
import "./chat.css";

// chat key (= your chat identity), DMs and mutes follow the ACCOUNT (synced profile), not the device (owner 2026-12-12)
const store = { get: (k, d) => acctGet(k, d), set: (k, v) => acctSet(k, v) };
const IDLE = 15 * 60e3, HIDE = 2 * 60e3;
// name color (owner 2026-12-12): picked in the chat header, saved in profile.settings.chatColor (follows the account), sent with
// every message (`c`) so everyone sees it; messages without one keep the default colors
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const myColor = () => (COLOR_RE.test(profile().settings?.chatColor || "") ? profile().settings.chatColor : "");
const nameStyle = (m) => (m.c && COLOR_RE.test(m.c) ? `color:${m.c}` : null);
// equipped title next to the name (owner, 2026-12-15): messages carry its id (`ti`); a personal title only shows on its owner
const myTitle = () => { const t = cos().title || ""; return t ? { ti: t } : {}; };
const titleChip = (m) => { const T = m.ti && Object.hasOwn(TITLES, m.ti) ? TITLES[m.ti] : null;
  if (!T || (T.personal && !(NAMED[String(m.n).trim().toLowerCase()] || []).includes(m.ti))) return null;
  return h("span", { class: "ptitle chti" + titleCls(T), style: `--tc:${T.color}` }, T.name); };
// yours = sent by this chat identity, or by your account name from another device (older messages had per-device ids)
const isMe = (m) => m.i === CH.me || (!!profile().name && m.n === profile().name);
const CH = {
  ws: null, me: null, on: {}, log: [], dm: store.get("rallyriot.chat.dm", {}), mute: store.get("rallyriot.chat.mute", {}),
  view: "pub", peer: null, open: false, unread: 0, reply: null, lastAct: Date.now(), hiddenAt: 0, tries: 0, fails: 0,
  replaced: false, st: "", stAt: 0, retry: null, state: "off", doing: () => "in the menu",
};
let btn = null, drawer = null, toastFn = (t) => console.log(t), onNameFn = () => {};
// Element.append(null) would insert the text "null": drop empty children first
const put = (el, ...k) => el.append(...k.flat().filter((x) => x != null && x !== false && x !== ""));

// ---------------------------------------------------------------- usernames
const named = () => !!profile().named;
export async function nameClaim(n) {
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(RELAY_URL + "/names", { method: "POST", body: JSON.stringify({ i: profile().id, t: gateToken(), n }), signal: ctl.signal });
    clearTimeout(to);
    const j = await r.json();
    if (j && j.ok) return true;
    return j && j.taken ? false : null;   // null = relay unreachable: allow it for now
  } catch (e) { return null; }
}
// set a new name (claims it first); returns false if someone else has it
export async function setName(v, pw) {
  v = String(v || "").trim().slice(0, 16);
  if (v.length < 2) return "short";
  if (hasAccount()) {   // the username is the account name: moving it needs the password
    if (!pw) return "needpw";
    try { await renameAccount(v, pw); } catch (e) { return /taken/.test(e.message) ? "taken" : "err:" + e.message; }
  } else {
    if ((await nameClaim(v)) === false) return "taken";
    update((p) => { p.name = v; p.named = true; });
  }
  onNameFn(v);
  if (CH.ws) { chatClose(); setTimeout(chatConnect, 300); }   // a new name reconnects so everyone sees it
  return "ok";
}
// first launch: ask for a username before anything else (Esc / clicks behind it do nothing)
export function nameGate(why, done) {
  if (document.getElementById("nameGate")) return;
  const inp = h("input", { maxlength: 16, placeholder: "username", autocomplete: "off", spellcheck: "false" });
  const err = h("div", { class: "ng-err" }, why || "");
  const go = h("button", { class: "btn hot", style: "font-size:20px;padding:12px 34px" }, "Let's go");
  const gate = h("div", { id: "nameGate" }, h("div", { class: "card ng-card" },
    h("div", { class: "logo" }, h("span", { class: "l1" }, "RALLY"), h("span", { class: "l2" }, "RIOT")),
    h("div", { class: "ng-q" }, "Enter a username"), inp, err, go,
    h("div", { class: "muted", style: "font-size:12px" }, "Shown to other players in chat and online matches. You can change it later (click your name, top right)."),
    h("a", { href: "#", class: "ag-sw", onclick: (e) => { e.preventDefault(); gate.remove(); accountGate(() => { onNameFn(profile().name); setTimeout(chatConnect, 500); }, "Log in to your account."); } }, "I already have an account")));
  let busy = false;
  const bad = (t) => { err.textContent = t; inp.classList.remove("shake"); void inp.offsetWidth; inp.classList.add("shake"); };
  const submit = async () => {
    if (busy) return;
    busy = true; err.textContent = "Checking…";
    const r = await setName(inp.value);
    busy = false;
    if (r === "short") return bad("Type at least 2 letters.");
    if (r === "taken") return bad(`"${inp.value.trim()}" is taken. Try another name.`);
    gate.remove(); sfx.ui(); toastFn(`Welcome, ${profile().name}!`); done && done();
    setTimeout(chatConnect, 500);
  };
  go.onclick = submit;
  inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") submit(); });
  inp.addEventListener("keyup", (e) => e.stopPropagation());
  document.body.append(gate);
  setTimeout(() => inp.focus(), 50);
}

// ---------------------------------------------------------------- connection
function chatKey() {
  let k = store.get("rallyriot.chatKey", "");
  if (!/^[a-z0-9]{24}$/.test(k)) { k = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join(""); store.set("rallyriot.chatKey", k); }
  return k;
}
const saveDm = () => {
  const ids = Object.keys(CH.dm).sort((a, b) => last(CH.dm[b]) - last(CH.dm[a]));
  ids.slice(40).forEach((i) => delete CH.dm[i]);
  for (const i in CH.dm) CH.dm[i].m = CH.dm[i].m.slice(-60);
  store.set("rallyriot.chat.dm", CH.dm);
};
// DM history on every device (owner 2026-12-15). Two sources, both merged by message id, never replaced:
//  - the relay keeps each chat identity's last DMs, sent and received, and hands them over on connect (`dh`)
//  - the account's synced save (kv). This module used to read it once at load and then write its old copy back over a newer save
//    from another device, which is how DMs went missing.
function mergeDm(src) {
  let ch = false;
  for (const [i, t] of Object.entries(src || {})) {
    if (CH.mute[i] || !Array.isArray(t?.m)) continue;
    const th = thread(i, CH.dm[i] ? null : t.n), had = new Map(th.m.map((x) => [(x.me ? "m" : "o") + x.mid, x]));
    for (const x of t.m) { const o = had.get((x.me ? "m" : "o") + x.mid); if (!o) { th.m.push(x); ch = true; } else if ((x.st || 0) > (o.st || 0)) { o.st = x.st; ch = true; } }
    th.m.sort((a, b) => a.t - b.t);
  }
  return ch;
}
// the relay's list: [{ p: peer id, pn: peer name, me, x, t, mid, on }]
function mergeHist(list) {
  const by = {};
  for (const d of list || []) { const t = (by[d.p] ||= { n: d.pn || "?", m: [] }); if (d.pn) t.n = d.pn; t.m.push({ me: d.me ? 1 : 0, x: d.x, t: d.t, mid: d.mid, ...(d.me ? { st: d.on ? 2 : 1 } : {}) }); }
  return mergeDm(by);
}
// someone who is online proves which chat identity goes with their name: older threads under the same name (their ids were per
// device before 2026-12-12) fold into this one, so the conversation isn't split in two
function foldDm(p) {
  const key = (n) => String(n || "").trim().toLowerCase(), k = key(p?.n); if (!k || k === "player" || p.i === CH.me) return;
  const old = Object.keys(CH.dm).filter((i) => i !== p.i && !CH.on[i] && !CH.mute[i] && key(CH.dm[i].n) === k); if (!old.length) return;
  for (const i of old) { const t = CH.dm[i]; delete CH.dm[i]; mergeDm({ [p.i]: t }); const th = thread(p.i, p.n); th.u = (th.u || 0) + (t.u || 0); if (CH.peer === i) CH.peer = p.i; }
  saveDm();
}
onReplace((login) => {
  // a login can be somebody else's account: its DMs and mutes replace what was here, they never mix
  if (login) { for (const o of [CH.dm, CH.mute]) for (const k of Object.keys(o)) delete o[k]; Object.assign(CH.mute, store.get("rallyriot.chat.mute", {})); Object.assign(CH.dm, store.get("rallyriot.chat.dm", {})); return; }
  Object.assign(CH.mute, store.get("rallyriot.chat.mute", {}));
  const had = JSON.stringify(CH.dm);
  mergeDm(store.get("rallyriot.chat.dm", {}));
  if (JSON.stringify(CH.dm) !== JSON.stringify(store.get("rallyriot.chat.dm", {}))) setTimeout(saveDm, 0);   // this device had some the save didn't
  if (had !== JSON.stringify(CH.dm)) { badge(); render(); }
});
const last = (th) => (th && th.m.length ? th.m[th.m.length - 1].t : 0);
const dmUnread = () => Object.values(CH.dm).reduce((a, t) => a + (t.u || 0), 0);
const onlineN = () => Object.keys(CH.on).length;
function want() {
  return named() && !CH.replaced && (CH.fails < 3 || CH.open) && !(document.hidden && Date.now() - CH.hiddenAt > HIDE) && (CH.open || Date.now() - CH.lastAct < IDLE);
}
export function chatConnect() {
  if (CH.ws || !want()) return;
  clearTimeout(CH.retry); CH.state = "connecting";
  const u = RELAY_URL.replace(/^http/, "ws") + "/chat?k=" + chatKey() + "&n=" + encodeURIComponent(profile().name) + "&d=" + encodeURIComponent(CH.doing()) + gateQuery();
  let ws; try { ws = new WebSocket(u); } catch (e) { CH.state = "off"; return; }
  CH.ws = ws; CH.st = CH.doing(); CH.stAt = Date.now();
  let opened = false;
  ws.onopen = () => { opened = true; CH.tries = 0; CH.fails = 0; };
  ws.onmessage = (ev) => { if (ev.data === "pong") return; let m; try { m = JSON.parse(ev.data); } catch (e) { return; } chatIn(m); };
  ws.onclose = () => {
    if (CH.ws !== ws) return;
    CH.ws = null; CH.on = {}; CH.state = "off"; if (!opened) CH.fails++;
    badge(); render(); hudRender();
    if (!CH.replaced && want()) { CH.tries++; CH.retry = setTimeout(chatConnect, Math.min(60e3, 2000 * 2 ** Math.min(5, CH.tries - 1))); }
  };
  ws.onerror = () => {};
  render();
}
function chatClose() { clearTimeout(CH.retry); const ws = CH.ws; CH.ws = null; CH.on = {}; CH.state = "off"; if (ws) try { ws.close(1000); } catch (e) {} badge(); render(); }
function sendRaw(o) { if (CH.ws && CH.ws.readyState === 1) { try { CH.ws.send(JSON.stringify(o)); return true; } catch (e) {} } return false; }
function thread(id, n) {
  const th = (CH.dm[id] = CH.dm[id] || { n: n || "?", m: [], u: 0 }); if (n) th.n = String(n).slice(0, 16);
  return th;
}
function chatIn(m) {
  if (m.k === "hi") {
    CH.me = m.me; CH.state = "on"; CH.on = {}; (m.on || []).forEach((p) => (CH.on[p.i] = p)); CH.log = (m.h || []).slice(-80);
    (m.dm || []).forEach((d) => gotDm(d, true));
    if (mergeHist(m.dh)) saveDm();
    (m.on || []).forEach(foldDm);
    flushPulls();
    const n = (m.dm || []).length; if (n) notify(`${n} message${n > 1 ? "s" : ""} while you were away`, "", () => show("dms"));
  } else if (m.k === "bye") { CH.replaced = true; chatClose(); CH.state = "replaced"; }
  else if (m.k === "on") { CH.on[m.i] = { i: m.i, n: m.n, d: m.d || "" }; if (CH.dm[m.i]) CH.dm[m.i].n = m.n; foldDm(m); }
  else if (m.k === "off") delete CH.on[m.i];
  else if (m.k === "st") { const p = CH.on[m.i]; if (p) p.d = m.d || ""; }
  else if (m.k === "say") {
    if (CH.log.some((x) => x.mid === m.mid && x.i === m.i)) return;
    CH.log.push(m); if (CH.log.length > 80) CH.log.shift();
    if (m.i !== CH.me && !CH.mute[m.i] && !(CH.open && CH.view === "pub")) { CH.unread++; if (isPull(m)) CH.pull = m.pull; }
    if (isPull(m)) hudLong = Date.now() + 20e3;
  } else if (m.k === "del") CH.log = CH.log.filter((x) => !(x.mid === m.mid && x.i === m.i));
  else if (m.k === "dm") gotDm(m, false);
  else if (m.k === "dmok") { const th = thread(m.to); const x = th.m.find((q) => q.me && q.mid === m.mid); if (x) { x.st = m.on ? 2 : 1; x.x = m.x; } saveDm(); }
  else if (m.k === "slow") toastFn("Slow down a little: max 6 messages every 15 seconds");
  badge(); render(); hudRender();
}
function gotDm(d, quiet) {
  if (CH.mute[d.i]) return;
  const th = thread(d.i, d.n); if (th.m.some((q) => q.mid === d.mid && !q.me)) return;
  th.m.push({ me: 0, x: d.x, t: d.t, mid: d.mid });
  const looking = CH.open && CH.view === "dm" && CH.peer === d.i;
  if (!looking) th.u = (th.u || 0) + 1;
  saveDm();
  if (!looking && !quiet) notify(d.n, d.x.slice(0, 80), () => show("dm", d.i));
}
function status() {
  const d = CH.doing();
  if (d !== CH.st && Date.now() - CH.stAt > 60e3 && sendRaw({ k: "st", d })) { CH.st = d; CH.stAt = Date.now(); }
}

// ---------------------------------------------------------------- big pulls (owner, 2026-12-15)
// Pulling Event Horizon (gold) or Cupidium (pink) posts a big card in public chat for everyone. The pull waits in localStorage until the
// cutscene is over (no spoiler) and chat is connected, so closing the game mid-cutscene doesn't lose it.
const PULLQ = "rallyriot.pullq";
let pullHold = false;
const pullQ = () => { try { const q = JSON.parse(localStorage.getItem(PULLQ)); return Array.isArray(q) ? q : []; } catch (e) { return []; } };
const setPullQ = (q) => { try { if (q.length) localStorage.setItem(PULLQ, JSON.stringify(q)); else localStorage.removeItem(PULLQ); } catch (e) {} };
export function announcePull(id) { pullHold = true; if (!pullQ().includes(id)) setPullQ([...pullQ(), id]); }
export function pullsShown() { pullHold = false; CH.lastAct = Date.now(); flushPulls(); }
function flushPulls() {
  if (pullHold || !pullQ().length) return;
  if (CH.state !== "on") return chatConnect();   // "hi" comes back here
  setPullQ(pullQ().filter((r) => !sendRaw({ k: "pull", r, ...myTitle() })));
}
const isPull = (m) => !!(m.pull && RACKET[m.pull] && RARITY[RACKET[m.pull].rarity]?.singular);
function pullCard(m, hud) {
  const R = RACKET[m.pull], mine = isMe(m);
  return h(hud ? "div" : "button", { class: `chpull ${m.pull}` + (hud ? " hud" : ""), id: hud ? null : "chm-" + m.mid, title: hud || mine ? null : "Message " + m.n, onclick: hud || mine ? null : () => openDm(m.i, m.n) },
    racketIcon(R), h("span", { class: "chp-t" }, h("span", { class: "chp-who" }, h("b", {}, m.n), " ", titleChip(m), " pulled"), h("strong", {}, R.name),
      h("small", {}, `1 in ${RARITY[R.rarity].odds.toLocaleString("en-US")}`, hud ? null : ` · ${timeOf(m.t)}`)));
}

// a small card that pops in at the top right (DMs)
function notify(title, body, go) {
  let box = document.getElementById("chatNotifs");
  if (!box) { box = h("div", { id: "chatNotifs" }); document.body.append(box); }
  const el = h("button", { class: "chnotif" }, h("b", {}, title), body ? h("span", {}, body) : null);
  el.onclick = () => { el.remove(); go && go(); };
  box.prepend(el); while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 400); }, 7000);
  sfx.ui();
}

// ---------------------------------------------------------------- developer delete (the dev's signing key on this device)
// Same key the Cupidium dev page stores (both games are on the same GitHub Pages origin, so it's shared).

// ---------------------------------------------------------------- UI
function badge() {
  if (!btn) return;
  const u = dmUnread() + CH.unread;
  btn.innerHTML = ""; btn.classList.remove("horizon", "cupidium"); if (CH.pull) btn.classList.add(CH.pull);   // glows until the chat is opened
  put(btn, h("span", {}, "Chat"), CH.state === "on" ? h("span", { class: "chon" }, h("i", { class: "sdot" }), String(onlineN())) : null, u ? h("em", {}, String(u)) : null);
}
function show(view, peer) { CH.view = view || CH.view; if (peer) CH.peer = peer; toggle(true); }
function toggle(force) {
  CH.open = force !== undefined ? force : !CH.open;
  drawer.hidden = !CH.open;
  if (CH.open) { CH.lastAct = Date.now(); chatConnect(); render(); }
}
const timeOf = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
function dayOf(t) {
  const d = new Date(t), k = d.toDateString(), n = new Date();
  if (k === n.toDateString()) return "Today";
  n.setDate(n.getDate() - 1); if (k === n.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}
const openDm = (id, n) => { if (!id || id === CH.me) return; thread(id, n); CH.peer = id; CH.view = "dm"; render(); };

// one public message: optional reply quote (click to jump to the original), name, text, time, reply / delete buttons.
// cont = same sender as the message above within 7 minutes: no name line (like Discord); its time shows on hover
function line(m, cont) {
  const mine = isMe(m), dev = !!devJwk();
  const acts = h("span", { class: "chact" }, cont ? h("small", {}, timeOf(m.t)) : null,
    h("button", { title: "Reply", onclick: () => { CH.reply = { mid: m.mid, n: m.n, x: m.x.slice(0, 60) }; render(); drawer.querySelector(".chin")?.focus(); } }, "↩"),
    m.i === CH.me ? h("button", { title: "Delete", onclick: () => { if (confirm("Delete this message for everyone?") && !sendRaw({ k: "del", mid: m.mid })) toastFn("Chat isn't connected yet"); } }, "🗑")
      : dev && !mine ? h("button", { class: "chdev", title: "Developer: delete for everyone", onclick: async () => {
        if (!confirm(`Developer delete: remove ${m.n}'s message for everyone?`)) return;
        let sg; try { sg = await devSign({ act: "chatDel", mid: m.mid, i: m.i, ts: Date.now() }); } catch (e) { return toastFn("Dev key missing on this device"); }
        if (!sendRaw({ k: "devdel", p: sg.p, sig: sg.sig })) toastFn("Chat isn't connected yet");
      } }, "🛡🗑") : null);
  return h("div", { class: "chline" + (cont ? " cont" : ""), id: "chm-" + m.mid },
    m.re ? h("div", { class: "chre", onclick: () => { const el = document.getElementById("chm-" + m.re.mid); if (!el) return toastFn("That message is too old to show"); el.scrollIntoView({ block: "center" }); el.classList.remove("chflash"); void el.offsetWidth; el.classList.add("chflash"); } },
      "↪ ", h("b", {}, m.re.n), " ", m.re.x) : null,
    cont ? null : h("div", { class: "chhd" }, h("button", { class: "chname" + (mine ? " me" : ""), style: nameStyle(m), title: mine ? "" : "Message " + m.n, onclick: () => { if (!mine) openDm(m.i, m.n); } }, m.n), titleChip(m), h("small", {}, timeOf(m.t))),
    h("div", { class: "chtx" }, m.x), acts);
}

function render() {
  if (!drawer || drawer.hidden) return;
  const tab = (v, label, n) => h("button", { class: CH.view === v || (v === "dms" && CH.view === "dm") ? "on" : "", onclick: () => { CH.view = v; sfx.ui(); render(); badge(); } }, label, n ? h("em", {}, String(n)) : null);
  const close = h("button", { class: "x", onclick: () => { sfx.ui(); toggle(false); } }, "✕");
  const colIn = h("input", { type: "color", value: myColor() || "#3fd0c9", title: "Your name color (everyone sees it)",
    onchange: (e) => { const c = e.target.value; if (COLOR_RE.test(c)) { update((q) => { (q.settings ||= {}).chatColor = c; }); sfx.ui(); render(); } } });
  const colPick = h("label", { class: "chcol", title: "Your name color (everyone sees it on your new messages)" }, colIn, h("span", { style: myColor() ? `color:${myColor()}` : null }, "Name color"));
  const head = [h("div", { class: "chhead" }, h("b", {}, "Chat"), colPick, close),
    h("div", { class: "tabs chtabs" }, tab("pub", "Public", CH.view !== "pub" && CH.unread), tab("who", "Online" + (CH.state === "on" ? " " + onlineN() : "")), tab("dms", "DMs", dmUnread()))];
  const hint = (t, ...more) => h("p", { class: "muted chhint" }, t, ...more);
  drawer.innerHTML = "";
  if (!named()) { put(drawer, ...head, hint("Pick a username to chat."), h("button", { class: "btn hot", onclick: () => { toggle(false); nameGate(); } }, "Pick a username")); return; }
  if (CH.state === "replaced") { put(drawer, ...head, hint("Chat is open in another tab or on another device. Use it there, or reconnect here."), h("button", { class: "btn hot", onclick: () => { CH.replaced = false; CH.fails = 0; CH.tries = 0; CH.state = "off"; chatConnect(); } }, "Use chat here")); return; }
  const wait = CH.state === "on" ? null : CH.fails >= 3 && !CH.ws
    ? hint("Chat can't connect right now. ", h("a", { href: "#", onclick: (e) => { e.preventDefault(); CH.fails = 0; CH.tries = 0; chatConnect(); } }, "Try again"))
    : hint("Connecting…");

  if (CH.view === "pub") {
    CH.unread = 0; CH.pull = "";
    const draft = drawer.dataset.draft || "";
    const log = CH.log.filter((m) => !CH.mute[m.i]);
    const box = h("div", { class: "chlog" });
    // day dividers; a small gap after 20+ quiet minutes on the same day; same sender within 7 minutes = one group
    let day = "", prev = null;
    for (const m of log) {
      const k = dayOf(m.t);
      if (k !== day) { box.append(h("div", { class: "chday" }, h("span", {}, k))); day = k; prev = null; }
      else if (prev && m.t - prev.t >= 20 * 60e3) { box.append(h("div", { class: "chgap" })); prev = null; }
      if (isPull(m)) { box.append(pullCard(m)); prev = null; continue; }
      const cont = !!prev && prev.i === m.i && (prev.ti || "") === (m.ti || "") && m.t - prev.t < 7 * 60e3 && !m.re;
      prev = m; box.append(line(m, cont));
    }
    if (!log.length) box.append(hint("No messages yet. Say hi!"));
    const inp = h("input", { class: "chin", maxlength: 200, placeholder: "Message everyone…", autocomplete: "off" });
    inp.value = draft;
    const say = () => {
      const x = inp.value.trim().slice(0, 200); if (!x) return;
      const o = { k: "say", x, mid: Math.random().toString(36).slice(2, 10) }; if (CH.reply) o.re = CH.reply; if (myColor()) o.c = myColor(); Object.assign(o, myTitle());
      if (!sendRaw(o)) return toastFn("Chat isn't connected yet");
      inp.value = ""; drawer.dataset.draft = ""; if (CH.reply) { CH.reply = null; render(); }
    };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") say(); });
    inp.addEventListener("input", () => (drawer.dataset.draft = inp.value));
    put(drawer, ...head, wait || "", box,
      CH.reply ? h("div", { class: "chrebar" }, h("span", {}, "Replying to ", h("b", {}, CH.reply.n), ": " + CH.reply.x), h("button", { class: "x sm", title: "Cancel reply", onclick: () => { CH.reply = null; render(); } }, "✕")) : null,
      h("div", { class: "chsend" }, inp, h("button", { class: "btn hot", onclick: say }, "Send")),
      hint("Everyone online can read this. Click a name to DM them. Be nice!"));
    box.scrollTop = box.scrollHeight;
    inp.focus();
    badge(); return;
  }
  if (CH.view === "who") {
    const ppl = Object.values(CH.on).sort((a, b) => (b.i === CH.me) - (a.i === CH.me) || String(a.n).localeCompare(b.n));
    put(drawer, ...head, wait || "", h("div", { class: "chlist" }, ...ppl.map((p) => h("div", { class: "chrow" }, h("i", { class: "sdot" }),
      h("span", { class: "grow" }, h("b", {}, p.n), p.i === CH.me ? h("small", { class: "muted" }, " (you)") : null, h("br"), h("small", { class: "muted" }, p.d || "")),
      p.i === CH.me ? null : h("button", { class: "btn cool sm", onclick: () => openDm(p.i, p.n) }, "DM")))),
    !ppl.length && CH.state === "on" ? hint("Nobody else is online right now.") : null);
    return;
  }
  if (CH.view === "dms") {
    const th = Object.entries(CH.dm).filter(([i]) => !CH.mute[i]).sort((a, b) => last(b[1]) - last(a[1]));
    put(drawer, ...head, h("div", { class: "chlist" }, ...th.map(([i, t]) => {
      const l = t.m[t.m.length - 1];
      return h("button", { class: "chrow btnrow", onclick: () => openDm(i, t.n) }, h("i", { class: "sdot" + (CH.on[i] ? "" : " off") }),
        h("span", { class: "grow" }, h("b", {}, t.n), h("br"), h("small", { class: "muted" }, l ? (l.me ? "you: " : "") + l.x.slice(0, 40) : "")), t.u ? h("em", {}, String(t.u)) : null);
    })), th.length ? null : hint("No DMs yet. Open Online and click DM next to someone."));
    return;
  }
  // one DM thread
  const id = CH.peer, t = thread(id), on = CH.on[id];
  t.u = 0; saveDm(); badge();
  const msgs = h("div", { class: "chlog dm" }, ...(t.m.length ? t.m.map((m) => h("div", { class: "smsg" + (m.me ? " me" : "") }, h("span", {}, m.x),
    h("small", {}, timeOf(m.t) + (m.me ? (m.st === 2 ? " · delivered" : m.st === 1 ? " · they'll get it when they're online" : m.st === -1 ? " · not sent" : " · sending…") : ""))))
    : [hint(`Say hi to ${t.n}. Messages to someone offline wait for them (up to a day).`)]));
  const inp = h("input", { class: "chin", maxlength: 200, placeholder: "Message…", autocomplete: "off" });
  const send = () => {
    const x = inp.value.trim().slice(0, 200); if (!x) return;
    const mid = Math.random().toString(36).slice(2, 10);
    t.m.push({ me: 1, x, t: Date.now(), mid, st: 0 }); saveDm();
    if (!sendRaw({ k: "dm", to: id, x, mid })) t.m[t.m.length - 1].st = -1;
    inp.value = ""; render();
  };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
  put(drawer, 
    h("div", { class: "chhead" }, h("button", { class: "x", title: "Back", onclick: () => { CH.view = "dms"; render(); } }, "◀"),
      h("b", { class: "grow" }, t.n, " ", h("small", { class: "muted" }, on ? "online" + (on.d ? " · " + on.d : "") : "offline")), close),
    msgs, h("div", { class: "chsend" }, inp, h("button", { class: "btn hot", onclick: send }, "Send")),
    h("div", { class: "row", style: "justify-content:flex-start;margin-top:8px" }, h("button", { class: "btn sm", onclick: () => {
      if (!confirm(`Mute ${t.n}? You won't see their messages any more.`)) return;
      CH.mute[id] = 1; store.set("rallyriot.chat.mute", CH.mute); delete CH.dm[id]; saveDm(); CH.view = "pub"; render(); badge();
    } }, "Mute")));
  msgs.scrollTop = msgs.scrollHeight;
  inp.focus();
}

// set up once: the Chat button + drawer, activity tracking, the 30 s keepalive loop.
// onName(name) runs after the username changes. doing() describes what you're up to ("in the menu", "playing vs bots"); toast shows short messages.
export function initChat({ doing, toast, onName }) {
  if (doing) CH.doing = doing;
  if (toast) toastFn = toast;
  if (onName) onNameFn = onName;
  btn = h("button", { id: "chatBtn", onclick: () => { sfx.ui(); toggle(); } });
  drawer = h("div", { id: "chatDrawer", class: "card" }); drawer.hidden = true;
  // typing in chat must not move your player or trigger hotkeys
  for (const ev of ["keydown", "keyup", "keypress"]) drawer.addEventListener(ev, (e) => { e.stopPropagation(); if (e.key === "Escape") toggle(false); });
  drawer.addEventListener("mousedown", (e) => e.stopPropagation());
  document.body.append(btn, drawer);
  const act = () => { CH.lastAct = Date.now(); if (!CH.ws && want()) chatConnect(); };
  addEventListener("pointerdown", act, { passive: true }); addEventListener("keydown", act, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) CH.hiddenAt = Date.now(); else act(); });
  // every 30 s: keepalive ping (answered by the relay without waking it), drop the connection when hidden/idle, status updates
  setInterval(() => {
    if (CH.ws && !want() && !CH.open) return chatClose();
    if (CH.ws && CH.ws.readyState === 1) { try { CH.ws.send("ping"); } catch (e) {} status(); } else if (!CH.ws) chatConnect();
  }, 30e3);
  badge();
  if (!hasAccount()) accountGate(() => { onNameFn(profile().name); setTimeout(chatConnect, 500); });   // everyone makes an account (or logs in) first
  else {
    // players who picked a name before names were unique: claim it now, and ask for a new one if someone got there first
    // logged in: the name is the account's, so take it back from the old device instead of asking (owner hit this after the address change)
    setTimeout(async () => {
      if ((await nameClaim(profile().name)) !== false) return;
      if ((await reclaimName()) && (await nameClaim(profile().name)) !== false) return;
      if (acct()?.u && acct().u.trim().toLowerCase() === profile().name.trim().toLowerCase()) return;   // relay unsure: never ask an account holder to rename themselves
      nameGate(`Someone else is already called "${profile().name}". Pick a new username.`);
    }, 3000);
    setTimeout(chatConnect, 2500);
  }
}
// hide the Chat button during a match (the camera owns the mouse there)
export function chatVisible(on) { if (btn) btn.hidden = !on; if (!on && CH.open) toggle(false); }

// ---------------------------------------------------------------- in-game chat (Roblox style)
// During a match: the last public messages sit at the top left and fade when nothing happens; press the chat key
// (default "/") to type, Enter sends, Esc or Enter on an empty line goes back to the game. While typing, the game's
// keys are released so your player stops (onTyping).
let hud = null, hudLog = null, hudIn = null, hudFade = null, onTypingFn = () => {};
const HUD_LINES = 8;
let hudLong = 0;   // a big pull keeps the in-game log up for 20 s
function hudLine(m) {
  if (isPull(m)) return pullCard(m, true);
  return h("div", { class: "chg-line" + (m.sys ? " sys" : "") }, m.sys ? null : h("b", { class: isMe(m) ? "me" : "", style: nameStyle(m) }, m.n), titleChip(m) && [" ", titleChip(m)], m.sys ? null : h("b", { class: isMe(m) ? "me" : "", style: nameStyle(m) }, ":"), " ", m.x);
}
function hudRender() {
  if (!hud) return;
  hudLog.innerHTML = "";
  const log = CH.log.filter((m) => !CH.mute[m.i]).slice(-HUD_LINES);
  put(hudLog, ...log.map(hudLine), CH.state === "on" ? null : hudLine({ sys: 1, x: named() ? "Chat is connecting…" : "Pick a username on the title screen to chat." }));
  hudWake();
}
// show the log fully for a while, then let it fade
function hudWake() {
  if (!hud) return;
  hud.classList.add("awake");
  clearTimeout(hudFade);
  hudFade = setTimeout(() => { if (hud && document.activeElement !== hudIn) hud.classList.remove("awake"); }, Math.max(9000, hudLong - Date.now()));
}
function hudType(on) {
  if (!hud) return;
  hud.classList.toggle("typing", on);
  if (on) { hudIn.value = ""; hudIn.focus(); onTypingFn(true); hudWake(); }
  else { hudIn.blur(); onTypingFn(false); hudWake(); }
}
function hudKey(e) {
  if (!hud || e.repeat || document.activeElement === hudIn) return;
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.code !== binds().chat) return;
  e.preventDefault(); e.stopImmediatePropagation();
  CH.lastAct = Date.now(); chatConnect();
  hudType(true);
}
// on = true when a match starts (the chat log appears at the top left), false when it ends
export function chatInGame(on, opts = {}) {
  if (opts.onTyping) onTypingFn = opts.onTyping;
  if (!on) { if (hud) { hud.remove(); hud = null; removeEventListener("keydown", hudKey, true); } return; }
  if (hud) return;
  hudLog = h("div", { class: "chg-log" });
  hudIn = h("input", { class: "chg-in", maxlength: 200, placeholder: "Type here to chat (Enter to send, Esc to cancel)", autocomplete: "off", spellcheck: "false" });
  const send = () => {
    const x = hudIn.value.trim().slice(0, 200);
    if (x && !sendRaw({ k: "say", x, mid: Math.random().toString(36).slice(2, 10), ...(myColor() ? { c: myColor() } : {}), ...myTitle() })) toastFn("Chat isn't connected yet");
    hudType(false);
  };
  hudIn.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); send(); }
    else if (e.key === "Escape") { e.preventDefault(); hudType(false); }
  });
  hudIn.addEventListener("keyup", (e) => e.stopPropagation());
  hudIn.addEventListener("blur", () => { if (hud && hud.classList.contains("typing")) { hud.classList.remove("typing"); onTypingFn(false); } });
  const key = binds().chat;
  const shut = h("button", { class: "chg-x" });
  const look = (c) => { shut.textContent = c ? "Chat" : "✕"; shut.title = c ? "Open chat" : "Close chat"; };
  shut.addEventListener("click", (e) => { e.stopPropagation(); const c = hud.classList.toggle("closed"); look(c); acctSet("rallyriot.chatClosed", c ? 1 : 0); });
  const dms = h("button", { class: "chg-x", title: "Open your DMs" }, "DMs");
  dms.addEventListener("click", (e) => { e.stopPropagation(); document.exitPointerLock?.(); show("dms"); });
  const closed = !!acctGet("rallyriot.chatClosed", 0);
  look(closed);
  hud = h("div", { id: "chatHud", class: closed ? "closed" : "" }, h("div", { class: "chg-top" }, shut, dms), hudLog, hudIn, h("div", { class: "chg-hint" }, `Press ${keyName(key)} to chat`));
  document.body.append(hud);
  addEventListener("keydown", hudKey, true);
  hudRender();
}
