// One-time "what's new" pop-up on the title screen (owner, 2026-12-11). Each NEWS id shows once per DEVICE (localStorage
// rallyriot.news = ids already seen, not the account; counted as soon as it is on screen, so a reload never brings it back). It sits under the account / name gates (z-index 70 < 80), so a new player sees it
// after signing in. Close with the button, the X, Esc or a click outside the card.
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { CUPIDIUM_ODDS } from "./rackets.js";
import "./news.css";

const KEY = "rallyriot.news";
// newest first; `when` = only once it is out; `after` = what closing it without "Try your luck" leads to (main.js: the tutorial spotlight)
const NEWS = [{
  id: "cupidium", after: true, cls: "pink",
  img: "ui/news/cupidium.jpg",
  tag: "New racket · Cupidium",
  title: "Cupidium",
  lines: [
    `1 in ${CUPIDIUM_ODDS.toLocaleString("en-US")} on any racket spin. No pity, no Lucky Spin boost.`,
    "17 in every stat, past the old limit of 14.",
    "A new power at every rank, from Heart Containers (R1) to Cupid's Arrow (R5).",
  ],
}];
const seen = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };

export function showNews(onSummon, onAfter) {
  const N = NEWS.find((n) => (!n.when || n.when()) && !seen().includes(n.id));
  if (!N || document.querySelector(".newspop, .spot")) return;
  try { localStorage.setItem(KEY, JSON.stringify([...seen(), N.id])); } catch (e) {}
  const close = (go) => { el.remove(); removeEventListener("keydown", esc, true); if (go !== true && N.after) onAfter?.(N.id); };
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
