// Tutorial spotlight (owner, 2026-12-14): the screen goes dark except for one circled button; pressing it does what the button does.
// spotlight({ find: () => element, title, text, onGo }) : `find` is asked again every frame (the title's top bar redraws itself).
// Esc, "Skip" or a click on the dark part closes it.
import { h } from "./ui.js";
import { sfx } from "./sfx.js";

export function spotlight({ find, title, text, onGo }) {
  if (!find() || document.querySelector(".spot")) return;
  const hole = h("button", { class: "spot-hole", "aria-label": title, onclick: (e) => { e.stopPropagation(); sfx.ui(); close(); onGo(); } });
  const tip = h("div", { class: "spot-tip" }, h("b", {}, title), h("span", {}, text), h("button", { class: "btn sm", onclick: () => { sfx.ui(); close(); } }, "Skip"));
  const el = h("div", { class: "spot", onclick: (e) => { if (e.target === el) close(); } }, hole, tip);
  const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  let raf = 0;
  const close = () => { cancelAnimationFrame(raf); el.remove(); removeEventListener("keydown", esc, true); };
  const place = () => {
    const t = find(); if (!t?.isConnected) return close();
    const r = t.getBoundingClientRect(), wd = r.width + 28, d = Math.min(r.height + 22, (r.top + r.height / 2) * 2 - 6), x = r.left + r.width / 2, y = r.top + r.height / 2;
    hole.style.cssText = `left:${x - wd / 2}px;top:${y - d / 2}px;width:${wd}px;height:${d}px`;
    const w = tip.offsetWidth, tx = Math.max(14, Math.min(innerWidth - w - 14, x - w / 2)), below = y + d / 2 + 18 + tip.offsetHeight < innerHeight;
    tip.style.left = tx + "px"; tip.style.top = (below ? y + d / 2 + 18 : y - d / 2 - 18 - tip.offsetHeight) + "px"; tip.classList.toggle("up", !below); tip.style.setProperty("--ax", x - tx + "px");
    raf = requestAnimationFrame(place);
  };
  document.body.append(el); addEventListener("keydown", esc, true); place(); hole.focus({ preventScroll: true });
}
