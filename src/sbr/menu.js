// Race setup on the Steel Ball Run page: map cards (a drawing of each course), format, speed class, rivals, laps, rooms. Small on purpose: the race
// itself (Three.js world, sounds, horses) only downloads when a race starts.
import "./race.css";
import { h } from "../ui.js";
import { STAGES, SPEED, LEVELS, FORMATS } from "./stages.js";
import { raceSet, setRaceSet, recOf } from "./store.js";

const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
// the course from above over the stage's own sky and ground colours
function art(S) {
  const P = S.pts, n = P.length, x = P.map((p) => p[0]), z = P.map((p) => -p[1]), x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z), k = Math.min(168 / (x1 - x0), 74 / (z1 - z0)), X = (i) => (100 + (x[(i + n) % n] - (x0 + x1) / 2) * k), Y = (i) => (47 + (z[(i + n) % n] - (z0 + z1) / 2) * k); let d = `M${X(0).toFixed(1)} ${Y(0).toFixed(1)}`;
  for (let i = 0; i < n; i++) d += `C${[X(i) + (X(i + 1) - X(i - 1)) / 6, Y(i) + (Y(i + 1) - Y(i - 1)) / 6, X(i + 1) - (X(i + 2) - X(i)) / 6, Y(i + 1) - (Y(i + 2) - Y(i)) / 6, X(i + 1), Y(i + 1)].map((v) => v.toFixed(1)).join(" ")}`;
  return `<svg viewBox="0 0 200 94" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="94" fill="${S.sky.low}"/><path d="M0 60Q50 46 100 60T200 56V94H0z" fill="${S.sky.gnd}"/><path d="${d}" fill="none" stroke="#1d1426" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff6e0" stroke-width="4.500" stroke-linejoin="round"/><circle cx="${X(0)}" cy="${Y(0)}" r="5" fill="#ff5a4a" stroke="#1d1426" stroke-width="2.500"/></svg>`;
}
export function raceMenu(o) {
  const S = raceSet(), c = { stage: S.map, format: S.format, cls: S.cls, level: S.level, laps: S.laps }, el = h("div", { class: "rs" });
  const save = () => setRaceSet({ map: c.stage, format: c.format, cls: c.cls, level: c.level, laps: c.laps }), opt = (name, k, list) => h("div", { class: "rs-opt" }, h("span", {}, name), h("div", { class: "rs-seg" }, ...list.map(([v, n]) => h("button", { class: c[k] === v ? "on" : "", "aria-pressed": String(c[k] === v), onclick: () => { c[k] = v; save(); draw(); } }, n))));
  const draw = () => {
    const F = FORMATS.find((f) => f.id === c.format), full = c.format === "full", rec = recOf(c.stage, c.cls), best = c.format === "rally" ? rec.rally : rec.lap; el.classList.toggle("full", full);
    el.replaceChildren(
      h("div", { class: "rs-opts" }, opt("Race", "format", FORMATS.map((f) => [f.id, f.name])), opt("Speed", "cls", SPEED.map((s, i) => [i, s.name])), c.format === "tt" ? null : opt("Rivals", "level", LEVELS.map((s, i) => [i, s.name])), full || c.format === "rally" ? null : opt("Laps", "laps", [1, 2, 3, 5].map((n) => [n, String(n)]))),
      h("div", { class: "rs-go" }, h("button", { class: "btn start", onclick: () => o.start({ ...c }) }, full ? "Start the Full Race" : "Start race"), h("p", {}, full ? F.text + "." : `${STAGES[c.stage].name}, ${F.text[0].toLowerCase() + F.text.slice(1)}.${best ? ` Your record: ${fmt(best)}` : ""}`),
        h("div", { class: "rs-room" }, h("button", { class: "btn", onclick: o.room }, "Race friends"), o.code, h("button", { class: "btn", onclick: o.join }, "Join"))),
      h("div", { class: "rs-maps" }, ...STAGES.map((s, i) => { const b = h("button", { class: "rs-map" + (!full && c.stage === i ? " on" : ""), onclick: () => { c.stage = i; if (full) c.format = "gp"; save(); draw(); } }); b.innerHTML = art(s); b.append(h("div", {}, h("small", {}, s.no), h("b", {}, s.name), h("small", {}, o.best[i] ? `Best: ${o.ord(o.best[i])}` : "Not raced"))); if (o.got(i)) b.append(h("span", { class: "got" }, "Top 3")); return b; })));
  };
  draw(); return el;
}
