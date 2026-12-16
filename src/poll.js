// Community polls on the title screen (POLLS). Votes live on the relay (Poll durable object), one per voter id; the id and this browser's
// own choice are kept in localStorage so the card remembers you voted. "Other" opens a text box: the typed answer goes to the
// relay too and only the developer reads it (dev.html → Poll answers, dev-signed POST /poll/<id>/answers).
import { RELAY_URL } from "./net.js";
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { profile, acctGet, acctSet } from "./save.js";

// (owner 2026-12-09) idea board like the old customization one. Older polls were removed on 2026-12-10 (owner: keep only the pass one);
// their votes stay on the relay but nothing lists them any more. dev.html → Social → Poll shows who rated each idea up / down.
// (owner 2026-12-11) second idea board "Ideas for new pass (<top pass-theme idea>)": its title follows the pass-theme idea with the
// best score right now (`titleFrom`). Both cards share the stack's height so neither needs scrolling to.
export const POLLS = [
  { id: "pass-theme", q: "Next pass theme?", ideas: true, opts: [] },
  { id: "pass-ideas", q: "Ideas for new pass", ideas: true, opts: [], titleFrom: "pass-theme" },
];
// top idea of each idea poll, for cards whose title follows another poll (titleFrom)
const tops = {}, topSubs = {};
function setTop(id, text) { if (tops[id] === text) return; tops[id] = text; (topSubs[id] || []).forEach((f) => f(text)); }
function onTop(id, f) { (topSubs[id] ||= []).push(f); if (tops[id] !== undefined) f(tops[id]); }

// votes follow the ACCOUNT (synced profile), not the device (owner 2026-12-12): values are kept as the strings this file always used
const store = {
  get(k) { const v = acctGet(k, null); return v == null ? null : typeof v === "string" ? v : JSON.stringify(v); },
  set(k, v) { acctSet(k, String(v)); },
};
function voterId() {
  let id = store.get("rallyriot.voter");
  if (!id) { id = "v" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); store.set("rallyriot.voter", id); }
  return id;
}

async function call(P, body) {
  const r = await fetch(`${RELAY_URL}/poll/${P.id}`, body
    ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  if (!r.ok) throw new Error("poll " + r.status);
  return (await r.json()).counts || {};
}
// ideas poll: same endpoint, the reply carries the idea list
async function callIdeas(P, body) {
  const r = await fetch(`${RELAY_URL}/poll/${P.id}`, body
    ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.ideas) throw new Error(j.error || "poll " + r.status);
  return { ideas: j.ideas || [], error: r.ok ? "" : j.error || "" };
}
// idea list + input (likes / dislikes); used by the idea-board poll and by the "Like what?" box
function ideasBlock(P, placeholder, tag) {
  const rk = "rallyriot.poll." + P.id + ".rated";
  let ideas = null, note = "", busy = false;
  const rated = (() => { try { return JSON.parse(store.get(rk) || "{}"); } catch (e) { return {}; } })();
  const el = h("div", { class: "pideas" });
  const inp = h("input", { class: "ptext", maxlength: 140, placeholder });
  const send = async () => {
    const t = inp.value.trim(); if (!t || busy) return;
    busy = true; sfx.ui();
    try { const r = await callIdeas(P, { voter: voterId(), idea: t, name: profile().name }); ideas = r.ideas; note = r.error || "Sent!"; if (!r.error) inp.value = ""; } catch (e) { note = "Couldn't reach the server"; }
    busy = false; draw();
  };
  inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") send(); });
  el.submit = (t) => { inp.value = t; return send(); };   // for a text box that lives outside this block (inlineIdea poll option)
  const rate = async (id, r) => {
    if (busy) return;
    const now = rated[id] === r ? 0 : r; rated[id] = now; store.set(rk, JSON.stringify(rated)); sfx.ui();
    busy = true; draw();
    try { ideas = (await callIdeas(P, { voter: voterId(), rate: id, r: now, name: profile().name })).ideas; } catch (e) { note = "Couldn't reach the server"; }
    busy = false; draw();
  };
  const list = h("div", { class: "plist" }), foot = h("div", { class: "pfoot" });
  const draw = () => {
    list.innerHTML = "";
    const sorted = (ideas || []).slice().sort((a, b) => (b.up - b.down) - (a.up - a.down) || b.at - a.at);
    if (ideas) setTop(P.id, sorted[0] ? sorted[0].text : "");
    if (!ideas) list.append(h("div", { class: "pfoot" }, "Loading…"));
    else if (!sorted.length) list.append(h("div", { class: "pfoot" }, "Nothing yet. Be the first!"));
    for (const it of sorted) list.append(h("div", { class: "pidea" },
      h("div", { class: "pi-t" }, it.text, h("small", {}, it.name ? " · " + it.name : "")),
      h("div", { class: "pi-v" },
        h("button", { class: "pv up" + (rated[it.id] === 1 ? " on" : ""), title: "I like it", onclick: () => rate(it.id, 1) }, "▲ " + it.up),
        h("button", { class: "pv down" + (rated[it.id] === -1 ? " on" : ""), title: "Not for me", onclick: () => rate(it.id, -1) }, "▼ " + it.down))));
    foot.textContent = note;
  };
  if (tag) el.append(h("div", { class: "pq" }, tag));
  el.append(h("div", { class: "pother" }, inp, h("button", { class: "psend", onclick: send }, "Send")), list, foot);
  draw();
  callIdeas(P).then((r) => { ideas = r.ideas; draw(); }).catch(() => { note = "Couldn't reach the server"; ideas = []; draw(); });
  return el;
}
function ideasCard(P) {
  const q = h("div", { class: "pq" }, P.q);
  if (P.titleFrom) onTop(P.titleFrom, (t) => { q.textContent = t ? `${P.q} (${t})` : P.q; });
  return h("div", { class: "poll ideas" }, h("div", { class: "ptag" }, "Community poll"), q,
    ideasBlock(P, "Type an idea… (Enter to send)"));
}

// title screen (owner 2026-12-11): the community polls (POLLS) are off the public screen and only on dev.html
// (owner 2026-12-15: the Stands poll is over and off the title screen; dev.html still shows its answers)
// (owner 2026-12-13) Stands poll: should Stands sit next to techniques or replace them? Plain two-option poll, results after voting.
export const STAND_POLL = { id: "stands-slot", q: "Stands (for JJBA)", cls: "stands", opts: [
  ["addition", "Stands should be an addition to techniques (you can equip both simultaneously)"],
  ["replace", "Stands should replace techniques (you can only have either a technique equipped or a stand equipped, never both at the same time)"],
  ["compromise", "Compromise? (Type here)"],   // (owner 2026-12-13) this option IS the text box (inlineIdea)
// (owner 2026-12-13) "Compromise?": picking it opens a text box; typed compromises show to everyone (voted or not), rated up / down (ideas system)
], ideasOn: "compromise", ideasAll: true, inlineIdea: true, ideasQ: "Compromises" };

// the racket ranking vote: over and off the title screen (owner, 2026-12-15: Cupidium is out). Its answers are still read on dev.html (Social → Poll).
export const RANK_POLL = {
  id: "racket-vote", tag: "PLEASE VOTE! URGENT (kinda)",
  q: "rank these racket ideas in order of your favorite ones. one of these rackets will eventually become the rarest racket with the same rarity as golden miku (1/1,562,500).",
  opts: [
    ["supernova", "Supernova / Requiem of a Dying Star / Last Light's Encore"],
    ["leviathan", "Leviathan / Abyssal Hymn / Leviathan's Lullaby"],
    ["storm", "Stormcaller / Stormbearer's Oath / Thousandfold Thunder"],
    ["zero", "Absolute Zero / Frozen Second / Rime-Bound Stillness"],
    ["magma", "Magma Heart / Emberforged Heart / Molten Requiem"],
    ["sovereign", "The Sovereign / Sovereign's Verdict / Crown of Unspoken Law"],
    ["phoenix", "Phoenix / Ashborn Aria / Phoenix's Second Dawn"],
    ["clock", "Grand Clockwork / Twelfth Chime / Midnight Clockwork"],
    ["cupidium", "Cupidium / Heartstring's Pledge / Cupid's Arrow"],
  ],
};
export function pollCard(P = POLLS[0]) {
  if (P.ideas) return ideasCard(P);
  const key = "rallyriot.poll." + P.id;
  let mine = store.get(key), counts = null, busy = false, failed = false, typing = false, sent = store.get(key + ".text") || "", extra = null;
  if (P.inlineIdea && mine === P.ideasOn) mine = null;   // a "compromise" vote from before it stopped being a vote: you haven't voted yet
  const el = h("div", { class: "poll" + (P.ideasOn ? " ideas" : "") + (P.cls ? " " + P.cls : "") });
  // inlineIdea: the P.ideasOn option is itself a text box; Enter votes for it and posts the typed idea. Built once (kept across redraws).
  let ibox = null;
  if (P.inlineIdea) {
    const label = (P.opts.find(([v]) => v === P.ideasOn) || [])[1] || "Type here";
    ibox = h("input", { class: "popt-in", maxlength: 140, placeholder: label });
    ibox.addEventListener("keydown", async (e) => {
      e.stopPropagation(); if (e.key !== "Enter") return;
      const t = ibox.value.trim(); if (!t) return;
      extra ||= ideasBlock(P, "", P.ideasQ);
      await extra.submit(t); ibox.value = "";
    });
  }
  const draw = () => {
    el.innerHTML = "";
    // inlineIdea (owner 2026-12-13): the typed-compromise row is NOT a vote: it has no % and is left out of the total
    const voteOpts = ibox ? P.opts.filter(([v]) => v !== P.ideasOn) : P.opts;
    const total = counts ? voteOpts.reduce((a, [v]) => a + (counts[v] || 0), 0) : 0;
    const pct = (n) => (total ? Math.round(((n || 0) / total) * 100) : 0);
    const opt = ([v, label]) => ibox && v === P.ideasOn
      ? h("label", { class: "popt typed" }, ibox)
      : h("button", {
      class: "popt" + (mine === v ? " on" : ""), disabled: busy || null,
      onclick: () => (v === "other" ? ((typing = true), draw()) : vote(v)),
    }, h("i", { style: `width:${mine && counts ? pct(counts[v]) : 0}%` }), h("span", {}, label), mine && counts ? h("b", {}, pct(counts[v]) + "%") : null);
    const box = typing ? (() => {
      const inp = h("input", { class: "ptext", maxlength: 300, placeholder: "Type your answer…", value: sent });
      const send = () => { const t = inp.value.trim(); if (!t) return; typing = false; vote("other", t); };
      inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") send(); if (e.key === "Escape") { typing = false; draw(); } });
      setTimeout(() => inp.focus(), 0);
      return h("div", { class: "pother" }, inp, h("button", { class: "psend", onclick: send }, "Send"));
    })() : null;
    el.append(...[
      h("div", { class: "ptag" }, "Community poll"),
      h("div", { class: "pq" }, P.q),
      h("div", { class: "popts" }, ...voteOpts.map(opt), ...(ibox ? [opt([P.ideasOn])] : [])),
      box,
      // "Like what?" (optional): only after picking P.ideasOn; built once so its list / typed text survive redraws
      // ideasAll (owner 2026-12-13): the list shows to everyone, voted or not; the text box only after picking P.ideasOn
      P.ideasOn && (mine === P.ideasOn || P.ideasAll) ? (() => { extra ||= ideasBlock(P, "Type it here… (Enter to send)", P.ideasQ); extra.classList.toggle("noinput", !!P.inlineIdea || mine !== P.ideasOn); return extra; })() : null,
      h("div", { class: "pfoot" }, failed ? "Couldn't reach the server" : mine === "other" && sent ? "Answer sent · tap Other to change it" : mine ? `${total} vote${total === 1 ? "" : "s"} · tap to change` : "Vote to see results")].filter(Boolean));   // (append(null) would print "null")
  };
  const vote = async (v, text = "") => {
    if (busy) return;
    sfx.ui(); busy = true; mine = v; store.set(key, v);
    if (v === "other") { sent = text; store.set(key + ".text", text); }
    draw();
    try { counts = await call(P, { voter: voterId(), v, text, name: profile().name }); failed = false; } catch (e) { failed = true; }
    busy = false; draw();
  };
  draw();
  call(P).then((c) => { counts = c; draw(); }).catch(() => {});
  return el;
}
