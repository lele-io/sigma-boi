// Leaderboards page (code: players): every account's public stats card (relay GET /board; each device uploads its card with its account save,
// account.js publicCard). Leaderboard tabs + search; click a row for that player's card.
import { SBR } from "./modes.js";
import { h } from "./ui.js";
import { panel, racketIcon, rarityBadge } from "./screens.js";
import { RELAY_URL } from "./net.js";
import { RACKET, RARITIES, rankName } from "./rackets.js";
import { SKILL, skillGlyph } from "./skills.js";
import { profile } from "./save.js";
import { sfx } from "./sfx.js";
import { acct } from "./account.js";
import { TITLES, titleCls, NAMED } from "./cosmetics.js";
// equipped title next to the name (owner 2026-12-12), in its own colour / animated look; nothing for no title
// no `ti` at all = the card came from a build before titles were sent (owner: Memehog's Lao Shi was missing): show their personal title
const tiOf = (e) => (e.ti !== undefined ? e.ti : (NAMED[String(e.n || "").trim().toLowerCase()] || [])[0]);
const plTitle = (e) => { const T = TITLES[tiOf(e)]; return T ? h("span", { class: "ptitle pl-ti" + titleCls(T), style: `--tc:${T.color}` }, T.name) : null; };

const rate = (e) => (e.m ? e.w / e.m : 0);
let raceMap = 0;
const lapTime = (ms) => `${Math.floor(ms / 60000)}:${(ms % 60000 / 1000).toFixed(3).padStart(6, "0")}`;
const BOARDS = [
  ["wins", "Wins", (e) => e.w || 0, (e) => String(e.w || 0)],
  ["rate", "Win rate", (e) => (e.m >= 5 ? rate(e) : -1), (e) => (e.m >= 5 ? Math.round(rate(e) * 100) + "%" : "—")],
  ["smash", "Smashes", (e) => e.sm || 0, (e) => (e.sm || 0).toLocaleString()],
  ["rally", "Best rally", (e) => e.br || 0, (e) => String(e.br || 0)],
  ["coll", "Collection", (e) => (e.c || 0) * 10 + (e.tr || 0), (e) => String(e.c || 0)],
  ["pass", "Pass tier", (e) => e.pt || 0, (e) => String(e.pt || 0)],
  ["wall", "The Wall", (e) => e.wl || 0, (e) => String(e.wl || 0)],   // best rally vs The Wall (replaced Adam Smasher wins)
  ["night", "Nightmare", (e) => e.nw || 0, (e) => String(e.nw || 0)],
  ["race", "Races", (e) => -(e["rl" + raceMap] || 1e9), (e) => (e["rl" + raceMap] ? lapTime(e["rl" + raceMap]) : "No lap yet")],   // best lap per Steel Ball Run map (Gallop class)
];
const ago = (t) => { const s = (Date.now() - (t || 0)) / 1000; return s < 3600 ? "online recently" : s < 86400 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " d ago"; };

export function openPlayers(host) {
  let list = null, err = "", board = "wins", q = "", sel = null;
  const body = h("div", { class: "col", style: "gap:12px" });
  const me = (acct()?.u || profile().name || "").toLowerCase();
  const draw = () => {
    body.innerHTML = "";
    const tabs = h("div", { class: "tabs" }, ...BOARDS.map(([k, n]) => h("button", { class: k === board ? "on" : "", onclick: () => { board = k; sfx.ui(); draw(); } }, n)));
    const search = h("input", { class: "pl-search", placeholder: "Search a player", value: q, spellcheck: "false" });
    search.oninput = () => { q = search.value; const pos = search.selectionStart; draw(); const s2 = body.querySelector(".pl-search"); s2.focus(); s2.setSelectionRange(pos, pos); };
    search.addEventListener("keydown", (e) => e.stopPropagation());
    body.append(tabs, search);
    if (board === "race") body.append(h("div", { class: "tabs" }, ...SBR.map((m, i) => h("button", { class: i === raceMap ? "on" : "", onclick: () => { raceMap = i; sfx.ui(); draw(); } }, m.name))), h("div", { class: "muted" }, "Best lap at the Gallop speed"));
    if (sel) body.append(card(sel));
    if (!list) { body.append(h("div", { class: "muted" }, err || "Loading players…")); return; }
    const B = BOARDS.find((b) => b[0] === board);
    const rows = list.filter((e) => !q || String(e.n || "").toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => B[2](b) - B[2](a) || (b.w || 0) - (a.w || 0));
    if (!rows.length) { body.append(h("div", { class: "muted" }, list.length ? "Nobody by that name." : "No players yet. Stats show up once a player with an account saves.")); return; }
    body.append(h("div", { class: "pl-list" }, ...rows.slice(0, 150).map((e, i) => {
      const r = RACKET[e.rk] || RACKET.practice, mine = String(e.n || "").toLowerCase() === me;
      return h("button", { class: "pl-row" + (mine ? " me" : "") + (sel === e ? " sel" : ""), onclick: () => { sel = sel === e ? null : e; sfx.ui(); draw(); } },
        h("span", { class: "pl-rank" + (i < 3 ? " top" + i : "") }, String(i + 1)),
        racketIcon(r),
        h("span", { class: "pl-name" }, h("span", { class: "pl-nl" }, h("b", {}, e.n || "?"), plTitle(e)), h("small", {}, `${e.w || 0}W · ${e.m || 0} played`)),
        e.sk && SKILL[e.sk] ? skillGlyph(e.sk, 20) : h("span", {}),
        h("span", { class: "pl-val" }, B[3](e)));
    })));
  };
  const card = (e) => {
    const r = RACKET[e.rk] || RACKET.practice, tr = RARITIES[e.tr || 0];
    const st = (l, v) => h("div", { class: "pl-st" }, h("span", {}, l), h("b", {}, String(v)));
    return h("div", { class: "pl-card" },
      h("div", { class: "row", style: "justify-content:space-between;align-items:center" },
        h("div", {}, h("div", { class: "dname" }, e.n, " ", plTitle(e)), h("div", { class: "muted", style: "font-size:12px" }, "Last save " + ago(e.t))),
        h("button", { class: "x", onclick: () => { sel = null; draw(); } }, "✕")),
      h("div", { class: "pl-eq" }, racketIcon(r), h("div", {}, h("div", {}, h("b", {}, r.name), " ", h("span", { class: "chip" }, rankName(e.rr || 0))), rarityBadge(r.rarity)),
        e.sk && SKILL[e.sk] ? h("div", { class: "pl-sk" }, skillGlyph(e.sk, 28), h("span", {}, SKILL[e.sk].name)) : null),
      h("div", { class: "pl-grid" },
        st("Matches", e.m || 0), st("Wins", e.w || 0), st("Win rate", e.m ? Math.round(rate(e) * 100) + "%" : "—"), st("Smashes", (e.sm || 0).toLocaleString()),
        st("Best rally", e.br || 0), st("PERFECT hits", (e.pf || 0).toLocaleString()), st("Swerves", (e.sw || 0).toLocaleString()), st("Rackets", `${e.c || 0}/${Object.keys(RACKET).length}`),
        st("Rarest", tr ? tr.name : "—"), st("Pass tier", e.pt || 0), st("Bosses beaten", e.bw || 0), st("Nightmare wins", e.nw || 0)));
  };
  draw();
  fetch(RELAY_URL + "/board", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
    .then((j) => { list = Array.isArray(j.list) ? j.list : []; draw(); })
    .catch(() => { err = "Couldn't reach the server. Try again in a bit."; draw(); });
  return panel(host, "Leaderboards", null, h("div", { class: "muted", style: "font-size:13px;margin-bottom:4px" }, "Everyone with an account. Stats update when a player's progress saves."), body);
}
