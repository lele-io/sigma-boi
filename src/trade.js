// Trading (owner's ask): offer rackets and techniques to another player for rackets / techniques of theirs.
// Relay /trades (relay/store.js). The offered items leave your save the moment you send (escrow) and come back if the offer is
// declined or cancelled; when it's accepted, the receiver gets them at once and you collect what you asked for.
// Every state change goes to the relay FIRST and the save only changes once the relay said ok, so nothing is paid out twice.
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { profile, update } from "./save.js";
import { RELAY_URL } from "./net.js";
import { RACKET, RACKETS, RARITY } from "./rackets.js";
import { cupiLive } from "./release.js";
import { SKILL, SKILLS, skillGlyph } from "./skills.js";
import { racketIcon, panel } from "./screens.js";
import { acct } from "./account.js";

const MAX_SIDE = 4;   // items per side
async function fkey() {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("rallyriot-trade:" + profile().id));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function api(path, body) {
  const a = acct();   // sign trade actions with the account key so the relay can check who is acting
  const headers = { "content-type": "application/json", ...(a ? { "x-acct-u": encodeURIComponent(a.u), "x-acct-k": a.k } : {}) };
  const r = await fetch(`${RELAY_URL}/trades${path}`, body ? { method: "POST", headers, body: JSON.stringify(body) } : { cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.error || "The trade server didn't answer. Try again.");
  return j;
}
export const listTrades = async () => (await api(`?u=${encodeURIComponent(profile().name)}`)).trades || [];

// ---- moving items in a save (inside update)
function addItems(q, side) {
  for (const id of side.rk || []) if (RACKET[id]) q.inv[id] = (q.inv[id] || 0) + 1;
  for (const id of side.sk || []) if (SKILL[id]) { q.skills = q.skills || {}; if (q.skills[id]) q.yen += 1500; else q.skills[id] = 1; }   // a duplicate technique pays Yen
}
function takeItems(q, side) {
  for (const id of side.rk || []) {
    q.inv[id] = (q.inv[id] || 0) - 1; if (q.inv[id] <= 0) delete q.inv[id];
    if (!q.inv[q.equipped]) { if (!Object.keys(q.inv).length) q.inv.practice = 1; q.equipped = Object.keys(q.inv)[0]; }
  }
  for (const id of side.sk || []) { if (q.skills) delete q.skills[id]; if (q.skill === id) q.skill = ""; }
}
function has(p, side) {
  const need = {}; for (const id of side.rk || []) need[id] = (need[id] || 0) + 1;
  for (const [id, n] of Object.entries(need)) if ((p.inv[id] || 0) < n) return false;
  return (side.sk || []).every((id) => (p.skills || {})[id]);
}
const chips = (s) => h("div", { class: "tr-items" },
  ...(s.rk || []).map((id) => RACKET[id] ? h("span", { class: "tr-it", style: `--rc:${RARITY[RACKET[id].rarity].color}` }, racketIcon(RACKET[id]), RACKET[id].name) : null),
  ...(s.sk || []).map((id) => SKILL[id] ? h("span", { class: "tr-it", style: `--rc:${RARITY[SKILL[id].rarity]?.color}` }, skillGlyph(id, 20), SKILL[id].name) : null),
  !(s.rk || []).length && !(s.sk || []).length ? h("span", { class: "muted" }, "nothing") : null);

export function openTrade(host, onChange) {
  let tab = "offers", trades = null, err = "", busy = false;
  let give = { rk: [], sk: [] }, want = { rk: [], sk: [] }, to = "";
  const body = h("div", { class: "trade" });
  const say = (t) => { err = t; draw(); };
  const load = () => listTrades().then((t) => { trades = t; err = ""; draw(); }).catch((e) => say(e.message));
  const run = async (fn) => { if (busy) return; busy = true; try { await fn(); } catch (e) { err = e.message; } busy = false; onChange?.(); await load(); };

  const act = (t, a) => run(async () => {
    const me = profile().name, k = await fkey();
    if (a === "accept") {
      if (!has(profile(), t.want)) throw new Error("You don't have everything they asked for any more.");
      await api(`/${t.id}`, { act: "accept", by: me });
      update((q) => { takeItems(q, t.want); addItems(q, t.give); });
      sfx.summon(3);
    } else if (a === "decline") await api(`/${t.id}`, { act: "decline", by: me });
    else if (a === "cancel") { await api(`/${t.id}`, { act: "cancel", k }); await api(`/${t.id}`, { act: "collect", k }); update((q) => addItems(q, t.give)); }
    else if (a === "collect") {
      const j = await api(`/${t.id}`, { act: "collect", k });
      update((q) => addItems(q, j.trade.got === "accepted" ? t.want : t.give));
      sfx.summon(2);
    }
  });
  const send = () => run(async () => {
    const p = profile(), name = to.trim();
    if (!name) throw new Error("Type the username of the player you want to trade with.");
    if (!give.rk.length && !give.sk.length) throw new Error("Pick at least one thing to offer.");
    if (!has(p, give)) throw new Error("You don't own everything you offered.");
    if (give.rk.length && Object.values(p.inv).reduce((a, b) => a + b, 0) <= give.rk.length) throw new Error("Keep at least one racket.");
    update((q) => takeItems(q, give));   // escrow
    try { await api("", { act: "new", from: p.name, fk: await fkey(), to: name, give, want }); }
    catch (e) { update((q) => addItems(q, give)); throw e; }
    give = { rk: [], sk: [] }; want = { rk: [], sk: [] }; tab = "offers"; sfx.summon(1);
  });

  const picker = (side, pool, kind, owned) => {
    const sel = side[kind];
    return h("div", { class: "tr-pick" }, ...pool.map((x) => {
      const n = sel.filter((y) => y === x.id).length, can = owned ? owned(x.id) > n : true;
      return h("button", { class: "tr-opt" + (n ? " on" : ""), style: `--rc:${RARITY[x.rarity]?.color}`, disabled: !n && (!can || side.rk.length + side.sk.length >= MAX_SIDE), title: x.name,
        onclick: () => { if (n) sel.splice(sel.indexOf(x.id), 1); else sel.push(x.id); sfx.ui(); draw(); } },
        kind === "rk" ? racketIcon(x) : skillGlyph(x.id, 24), h("small", {}, x.name), owned && kind === "rk" ? h("i", {}, "×" + owned(x.id)) : null, n ? h("b", {}, n > 1 ? "×" + n : "✓") : null);
    }));
  };
  function draw() {
    const p = profile();
    body.innerHTML = "";
    body.append(h("div", { class: "tabs" }, ...[["offers", "Offers"], ["new", "New offer"]].map(([id, n]) => h("button", { class: tab === id ? "on" : "", onclick: () => { tab = id; err = ""; sfx.ui(); draw(); } }, n))));
    if (err) body.append(h("div", { class: "tr-err" }, err));
    if (tab === "new") {
      const myRk = RACKETS.filter((r) => p.inv[r.id]), mySk = SKILLS.filter((s) => (p.skills || {})[s.id]);
      body.append(
        h("div", { class: "lbl" }, "Trade with"),
        h("input", { class: "tr-to", placeholder: "Their username", value: to, maxlength: 16, oninput: (e) => (to = e.target.value), onkeydown: (e) => e.stopPropagation() }),
        h("div", { class: "lbl" }, `You give (up to ${MAX_SIDE})`), picker(give, myRk, "rk", (id) => p.inv[id] || 0), picker(give, mySk, "sk", (id) => ((p.skills || {})[id] ? 1 : 0)),
        h("div", { class: "lbl" }, `You want (up to ${MAX_SIDE}, may be empty: a gift)`),
        h("details", {}, h("summary", {}, `Rackets (${want.rk.length})`), picker(want, RACKETS.filter((r) => r.id !== "practice" && (r.id !== "cupidium" || cupiLive())), "rk")),
        h("details", {}, h("summary", {}, `Techniques (${want.sk.length})`), picker(want, SKILLS, "sk")),
        h("div", { class: "row", style: "justify-content:flex-start" }, h("button", { class: "btn hot", disabled: busy, onclick: send }, "Send offer")),
        h("div", { class: "muted", style: "font-size:12px" }, "What you give leaves your collection now and comes back if they decline or you cancel."));
    } else {
      if (!trades) { body.append(h("div", { class: "muted" }, "Loading…")); return; }
      const me = p.name.toLowerCase(), inc = trades.filter((t) => t.to.toLowerCase() === me), out = trades.filter((t) => t.from.toLowerCase() === me);
      const card = (t, mine) => {
        const st = t.st, label = { open: mine ? "Waiting for them" : "New offer", accepted: "Accepted", declined: "Declined", cancelled: "Cancelled", done: t.got === "accepted" ? "Completed" : "Closed" }[st];
        const btns = mine
          ? st === "open" ? [h("button", { class: "btn sm", onclick: () => act(t, "cancel") }, "Cancel")] : ["accepted", "declined", "cancelled"].includes(st) ? [h("button", { class: "btn hot sm", onclick: () => act(t, "collect") }, st === "accepted" ? "Collect" : "Take back")] : []
          : st === "open" ? [h("button", { class: "btn hot sm", disabled: !has(p, t.want), title: has(p, t.want) ? "" : "You don't own what they asked for", onclick: () => act(t, "accept") }, "Accept"), h("button", { class: "btn sm", onclick: () => act(t, "decline") }, "Decline")] : [];
        return h("div", { class: "tr-card " + st },
          h("div", { class: "tr-head" }, h("b", {}, mine ? `To ${t.to}` : `From ${t.from}`), h("span", { class: "chip" }, label)),
          h("div", { class: "tr-sides" }, h("div", {}, h("small", {}, mine ? "You give" : "You get"), chips(t.give)), h("div", { class: "tr-arrow" }, "⇄"), h("div", {}, h("small", {}, mine ? "You get" : "You give"), chips(t.want))),
          btns.length ? h("div", { class: "row", style: "justify-content:flex-start" }, ...btns) : null);
      };
      body.append(h("div", { class: "lbl" }, "Offers to you"), ...(inc.length ? inc.map((t) => card(t, false)) : [h("div", { class: "muted" }, "No offers yet.")]),
        h("div", { class: "lbl", style: "margin-top:10px" }, "Your offers"), ...(out.length ? out.map((t) => card(t, true)) : [h("div", { class: "muted" }, "You haven't sent any. Make one under New offer.")]),
        h("div", { class: "row", style: "justify-content:flex-start" }, h("button", { class: "btn sm", onclick: () => { trades = null; draw(); load(); } }, "Refresh")));
    }
  }
  draw(); load();
  return panel(host, "Trade", null, body);
}
// for the title screen: open offers waiting for you
export async function tradeWaiting() { try { const me = profile().name.toLowerCase(); return (await listTrades()).filter((t) => (t.to.toLowerCase() === me && t.st === "open") || (t.from.toLowerCase() === me && ["accepted", "declined"].includes(t.st))).length; } catch { return 0; } }
