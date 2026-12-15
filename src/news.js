// One-time "what's new" pop-up on the title screen (owner, 2026-12-11). Each NEWS id shows once per browser (localStorage
// rallyriot.news = ids already seen). It sits under the account / name gates (z-index 70 < 80), so a new player sees it
// after signing in. Close with the button, the X, Esc or a click outside the card.
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { acctGet, acctSet } from "./save.js";
import { SINGULAR_ODDS, CUPIDIUM_ODDS } from "./rackets.js";
import { cupiLive } from "./release.js";
import "./news.css";

const KEY = "rallyriot.news";
// newest first; `when` = only once it is out; `after` = what closing it without "Try your luck" leads to (main.js: the tutorial spotlight)
const NEWS = [{
  id: "cupidium", when: cupiLive, after: true, cls: "pink",
  img: "ui/news/cupidium.jpg",
  tag: "New racket · Cupidium",
  title: "Cupidium",
  lines: [
    `1 in ${CUPIDIUM_ODDS.toLocaleString("en-US")} on any racket spin. No pity, no Lucky Spin boost.`,
    "17 in every stat, past the old limit of 14.",
    "A new power at every rank, from Heart Containers (R1) to Cupid's Arrow (R5).",
  ],
}, {
  id: "horizon",
  img: "ui/news/event_horizon.png",
  tag: "New racket · Singular",
  title: "Event Horizon",
  lines: [
    `1 in ${SINGULAR_ODDS.toLocaleString("en-US")} on any racket spin. No pity, no Lucky Spin boost.`,
    "Every stat at 14, the highest anything can go.",
    "Perk: once every 10 s, a shot about to land in your court falls into a black hole and gets fired straight back.",
  ],
}];
const seen = () => { const v = acctGet(KEY, []); return Array.isArray(v) ? v : []; };   // follows the account

export function showNews(onSummon, onAfter) {
  const N = NEWS.find((n) => (!n.when || n.when()) && !seen().includes(n.id));
  if (!N || document.querySelector(".newspop, .spot")) return;
  const close = (go) => { acctSet(KEY, [...seen(), N.id]); el.remove(); removeEventListener("keydown", esc, true); if (go !== true && N.after) onAfter?.(N.id); };
  const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  const el = h("div", { class: "newspop", onclick: (e) => { if (e.target === el) close(); } },
    h("div", { class: "newscard " + (N.cls || ""), style: `--img:url("${import.meta.env.BASE_URL + N.img}")` },
      h("button", { class: "newsx", "aria-label": "Close", onclick: close }, "✕"),
      h("div", { class: "newsbody" },
        h("div", { class: "newstag" }, N.tag),
        h("div", { class: "newstitle" }, N.title),
        h("ul", {}, ...N.lines.map((t) => h("li", {}, t))),
        h("div", { class: "newsbtns" },
          h("button", { class: "btn hot", onclick: () => { sfx.ui(); close(true); onSummon && onSummon(); } }, "Try your luck"),
          h("button", { class: "btn", onclick: () => { sfx.ui(); close(); } }, N.after ? "Not now" : "Got it")))));
  addEventListener("keydown", esc, true);
  document.body.append(el);
}
