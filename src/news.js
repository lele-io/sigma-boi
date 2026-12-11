// One-time "what's new" pop-up on the title screen (owner, 2026-12-11). Each NEWS id shows once per browser (localStorage
// rallyriot.news = ids already seen). It sits under the account / name gates (z-index 70 < 80), so a new player sees it
// after signing in. Close with the button, the X, Esc or a click outside the card.
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { SINGULAR_ODDS } from "./rackets.js";
import "./news.css";

const KEY = "rallyriot.news";
const NEWS = {
  id: "horizon",
  img: "ui/news/event_horizon.png",
  tag: "New racket · Singular",
  title: "Event Horizon",
  lines: [
    `1 in ${SINGULAR_ODDS.toLocaleString("en-US")} on any racket spin. No pity, no Lucky Spin boost.`,
    "Every stat at 14, the highest anything can go.",
    "Perk: once every 10 s, a shot about to land in your court falls into a black hole and gets fired straight back.",
  ],
};
const seen = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return []; } };

export function showNews(onSummon) {
  if (seen().includes(NEWS.id) || document.querySelector(".newspop")) return;
  const close = () => { try { localStorage.setItem(KEY, JSON.stringify([...seen(), NEWS.id])); } catch (e) {} el.remove(); removeEventListener("keydown", esc, true); };
  const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  const el = h("div", { class: "newspop", onclick: (e) => { if (e.target === el) close(); } },
    h("div", { class: "newscard", style: `--img:url("${import.meta.env.BASE_URL + NEWS.img}")` },
      h("button", { class: "newsx", "aria-label": "Close", onclick: close }, "✕"),
      h("div", { class: "newsbody" },
        h("div", { class: "newstag" }, NEWS.tag),
        h("div", { class: "newstitle" }, NEWS.title),
        h("ul", {}, ...NEWS.lines.map((t) => h("li", {}, t))),
        h("div", { class: "newsbtns" },
          h("button", { class: "btn hot", onclick: () => { sfx.ui(); close(); onSummon && onSummon(); } }, "Try your luck"),
          h("button", { class: "btn", onclick: () => { sfx.ui(); close(); } }, "Got it")))));
  addEventListener("keydown", esc, true);
  document.body.append(el);
}
