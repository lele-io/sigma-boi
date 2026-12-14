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

// title screen (owner 2026-12-11): the community polls (POLLS) are off the public screen and only on dev.html; the title shows the
// racket ranking vote instead (RANK_POLL)
// (owner 2026-12-13) Stands poll: should Stands sit next to techniques or replace them? Plain two-option poll, results after voting.
export const STAND_POLL = { id: "stands-slot", q: "Stands (for JJBA)", cls: "stands", opts: [
  ["addition", "Stands should be an addition to techniques (you can equip both simultaneously)"],
  ["replace", "Stands should replace techniques (you can only have either a technique equipped or a stand equipped, never both at the same time)"],
  ["compromise", "Compromise? (Type here)"],   // (owner 2026-12-13) this option IS the text box (inlineIdea)
// (owner 2026-12-13) "Compromise?": picking it opens a text box; typed compromises show to everyone (voted or not), rated up / down (ideas system)
], ideasOn: "compromise", ideasAll: true, inlineIdea: true, ideasQ: "Compromises" };
export const pollCards = () => h("div", { class: "polls" }, voteCard(), pollCard(STAND_POLL));

// "PLEASE VOTE! URGENT (kinda)": players rank their top 5 of the ultra-rare racket ideas (owner 2026-12-12: was 1-9) by dragging names into numbered boxes, then answer
// "Any other ideas?" (+ where it would rank) and "Any questions?" ("no" counts). One form per voter id, sent to the relay
// (POST /poll/racket-vote {rank}); only dev.html reads it (Social → Poll → Racket vote).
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
const RANKS = 5;   // boxes to fill (top 5); the other ideas stay unranked
const isNo = (t) => /^\s*no\.?\s*$/i.test(t || "");
// owner 2026-12-12: just the gold "PLEASE VOTE!" line + "Submit a response"; once sent the card collapses to "Response submitted".
// (owner 2026-12-12, later) that line is a toggle: opening it shows "Edit your response?", which reopens the form filled in
// with the saved answers (sending again replaces the old response on the relay).
function voteCard() {
  const key = "rallyriot.poll." + RANK_POLL.id;
  const el = h("div", { class: "poll rvote" });
  let open = false;
  const draw = () => {
    el.innerHTML = "";
    if (store.get(key)) {
      el.classList.add("done"); el.classList.toggle("open", open);
      el.append(h("button", { class: "rv-done", title: open ? "Hide" : "Show", onclick: () => { open = !open; sfx.ui(); draw(); } },
        h("span", {}, "✓ Response submitted · thank you!"), h("i", { class: "rv-caret" }, open ? "▴" : "▾")));
      if (open) el.append(h("button", { class: "btn rv-edit", onclick: () => { sfx.ui(); openRankVote(() => { open = false; draw(); }); } }, "Edit your response?"));
      return;
    }
    el.append(h("div", { class: "rv-big" }, RANK_POLL.tag),
      h("button", { class: "btn hot rv-go", onclick: () => { sfx.ui(); openRankVote(() => draw()); } }, "Vote now"));
  };
  draw();
  return el;
}
// the ranking form (modal). Drag a name into a numbered box (a filled box swaps); tap a name then a box works too (touch).
export function openRankVote(onDone) {
  const key = "rallyriot.poll." + RANK_POLL.id;
  let saved = null; try { saved = JSON.parse(store.get(key) || "null"); } catch (e) {}
  const slots = Array(RANKS).fill(null);   // option id per box (index 0 = rank 1)
  if (saved?.order?.length) saved.order.slice(0, RANKS).forEach((id, i) => (slots[i] = id));
  const fav = { ...(saved?.names || {}) };   // option id -> index (0-2) of the favorite of its 3 names (dropdown beside it in its box)
  const label = Object.fromEntries(RANK_POLL.opts);
  let picked = null, busy = false, note = "";
  const ov = h("div", { class: "rv-ov" }), box = h("div", { class: "rv-box" });
  const other = h("textarea", { class: "rv-text", rows: 2, maxlength: 400, placeholder: "Type your idea, or \"no\"" });
  const q = h("textarea", { class: "rv-text", rows: 2, maxlength: 400, placeholder: "Type your question, or \"no\"" });
  const selA = h("select", { class: "rv-sel" }), selB = h("select", { class: "rv-sel" });
  for (const s of [selA, selB]) { s.append(h("option", { value: "" }, "_")); for (let i = 1; i <= RANKS; i++) s.append(h("option", { value: String(i) }, String(i))); }
  if (saved) { other.value = saved.other || ""; q.value = saved.q || ""; selA.value = String(saved.between?.[0] || ""); selB.value = String(saved.between?.[1] || ""); }
  for (const t of [other, q]) t.addEventListener("keydown", (e) => e.stopPropagation());
  const pool = h("div", { class: "rv-pool" }), grid = h("div", { class: "rv-slots" });
  const submit = h("button", { class: "btn hot rv-submit" }, "Submit");
  const foot = h("div", { class: "rv-note" });
  const noBtn = (t) => h("button", { class: "rv-no", onclick: () => { t.value = "no"; sfx.ui(); check(); } }, "No");
  const between = h("div", { class: "rv-between" }, "I rank this in between ranking ", selA, " and ", selB);
  const complete = () => slots.every(Boolean) && slots.every((id) => fav[id] >= 0) && other.value.trim() && q.value.trim() && (isNo(other.value) || (selA.value && selB.value));
  const check = () => {
    between.classList.toggle("off", isNo(other.value));
    submit.disabled = busy || !complete();
    foot.textContent = note || (complete() ? "All done: hit Submit." : !slots.every(Boolean) ? `Place your top ${RANKS} (${slots.filter(Boolean).length}/${RANKS})` : !slots.every((id) => fav[id] >= 0) ? "Pick your favorite name for each racket (dropdowns)." : "Fill in both questions (type or pick \"no\").");
  };
  const chip = (id, from) => {
    const c = h("div", { class: "rv-chip" + (picked === id ? " on" : ""), "data-id": id, title: label[id] }, label[id]);
    c.addEventListener("pointerdown", (e) => startDrag(e, id, from, c));
    return c;
  };
  const place = (id, to) => {   // to = box index; a filled box sends its name back where this one came from
    const from = slots.indexOf(id), had = slots[to];
    if (from >= 0) slots[from] = had;   // (from the pool: the old name just falls back into the pool)
    slots[to] = id; picked = null; sfx.ui(); draw();
  };
  const unplace = (id) => { const i = slots.indexOf(id); if (i >= 0) slots[i] = null; picked = null; draw(); };
  // pointer drag (mouse + touch): a ghost follows the pointer; dropping on a box places it, on the pool takes it out; a click
  // without moving picks the name (then click a box)
  let drag = null;
  function startDrag(e, id, from, el0) {
    e.preventDefault();
    const r = el0.getBoundingClientRect();
    drag = { id, from, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, ghost: null, w: r.width };
    const move = (ev) => {
      if (!drag.ghost && Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) > 6) {
        drag.ghost = el0.cloneNode(true); drag.ghost.classList.add("rv-ghost"); drag.ghost.style.width = drag.w + "px"; document.body.append(drag.ghost); el0.classList.add("rv-lift");
      }
      if (drag.ghost) {
        drag.ghost.style.left = ev.clientX - drag.dx + "px"; drag.ghost.style.top = ev.clientY - drag.dy + "px";
        for (const s of grid.children) s.classList.toggle("hov", inside(s, ev));
      }
    };
    const up = (ev) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up);
      const d = drag; drag = null;
      if (!d.ghost) { picked = picked === id ? null : id; sfx.ui(); draw(); return; }
      d.ghost.remove();
      const hit = [...grid.children].findIndex((s) => inside(s, ev));
      if (hit >= 0) place(id, hit); else if (inside(pool, ev) && from === "slot") unplace(id); else draw();
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  }
  // which of the racket's 3 names the player likes best
  const favSel = (id) => {
    const s = h("select", { class: "rv-fav" + (fav[id] >= 0 ? "" : " need"), title: "Your favorite of its 3 names", onclick: (e) => e.stopPropagation(), onpointerdown: (e) => e.stopPropagation() },
      h("option", { value: "" }, "Favorite name…"), ...label[id].split(" / ").map((n, k) => h("option", { value: String(k) }, n)));
    s.value = fav[id] >= 0 ? String(fav[id]) : "";
    s.onchange = () => { if (s.value === "") delete fav[id]; else fav[id] = +s.value; s.classList.toggle("need", s.value === ""); sfx.ui(); check(); };
    return s;
  };
  const inside = (n, ev) => { const r = n.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
  function draw() {
    pool.innerHTML = ""; grid.innerHTML = "";
    const left = RANK_POLL.opts.map(([id]) => id).filter((id) => !slots.includes(id));
    pool.append(...left.map((id) => chip(id, "pool")));
    if (!left.length) pool.append(h("div", { class: "rv-empty" }, "All placed! Drag one back here to take it out."));
    slots.forEach((id, i) => grid.append(h("div", { class: "rv-slot" + (id ? " full" : "") + (i < 3 ? " top" + (i + 1) : ""), onclick: () => { if (picked) place(picked, i); } },
      h("b", { class: "rv-n" }, String(i + 1)), id ? chip(id, "slot") : h("span", { class: "rv-hint" }, i === 0 ? "favorite" : i === RANKS - 1 ? "5th favorite" : picked ? "tap to place" : "drop here"),
      id ? favSel(id) : null)));
    check();
  }
  const close = () => { ov.remove(); removeEventListener("keydown", esc, true); };
  const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  addEventListener("keydown", esc, true);
  submit.onclick = async () => {
    if (!complete() || busy) return;
    busy = true; note = "Sending…"; check();
    const rank = { order: [...slots], names: Object.fromEntries(slots.map((id) => [id, fav[id]])), other: other.value.trim(), between: isNo(other.value) ? [] : [+selA.value, +selB.value], q: q.value.trim() };
    try {
      const r = await fetch(`${RELAY_URL}/poll/${RANK_POLL.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ voter: voterId(), name: profile().name, rank }) });
      if (!r.ok) throw new Error("relay " + r.status);
      store.set(key, JSON.stringify(rank)); sfx.summon?.(1);
      onDone?.();   // the title card collapses now (for good)
      box.innerHTML = ""; box.append(h("div", { class: "rv-thanks" }, h("b", {}, "THANK YOU!"), h("div", {}, "Your response was sent."), h("button", { class: "btn hot", onclick: close }, "Close")));
    } catch (e) { busy = false; note = "Couldn't reach the server, try again."; check(); note = ""; }
  };
  other.addEventListener("input", check); q.addEventListener("input", check); selA.onchange = check; selB.onchange = check;
  box.append(
    h("button", { class: "rv-x", title: "Close", onclick: close }, "×"),
    h("div", { class: "rv-tag" }, RANK_POLL.tag),
    h("div", { class: "rv-q" }, RANK_POLL.q),
    h("div", { class: "rv-cols" },
      h("div", { class: "rv-col" }, h("div", { class: "rv-lbl" }, "Racket ideas (drag your top 5 into the boxes)"), pool),
      h("div", { class: "rv-col" }, h("div", { class: "rv-lbl" }, "Your top 5 (1 = favorite) + your favorite name for each"), grid)),
    h("div", { class: "rv-field" }, h("div", { class: "rv-lbl" }, "Any other ideas?"), h("div", { class: "rv-row" }, other, noBtn(other)), between),
    h("div", { class: "rv-field" }, h("div", { class: "rv-lbl" }, "Any questions?"), h("div", { class: "rv-row" }, q, noBtn(q))),
    h("div", { class: "rv-end" }, foot, submit));
  ov.append(box); ov.addEventListener("pointerdown", (e) => { if (e.target === ov) close(); });
  document.body.append(ov);
  draw();
}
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
