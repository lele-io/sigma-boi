// Race setup on the Steel Ball Run page: map cards (a drawing of each course), format, speed class, rivals, laps, rooms. Small on purpose: the race
// itself (Three.js world, sounds, horses) only downloads when a race starts.
import "./race.css";
import { h } from "../ui.js";
import { STAGES, SPEED, LEVELS, FORMATS, timeOf } from "./stages.js";
import { raceSet, setRaceSet, recOf } from "./store.js";

const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
// the course from above over the stage's own sky and ground colours
function art(S) {
  const P = S.pts, n = P.length, x = P.map((p) => p[0]), z = P.map((p) => -p[1]), x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z), k = Math.min(168 / (x1 - x0), 74 / (z1 - z0)), X = (i) => (100 + (x[(i + n) % n] - (x0 + x1) / 2) * k), Y = (i) => (47 + (z[(i + n) % n] - (z0 + z1) / 2) * k); let d = `M${X(0).toFixed(1)} ${Y(0).toFixed(1)}`;
  for (let i = 0; i < n; i++) d += `C${[X(i) + (X(i + 1) - X(i - 1)) / 6, Y(i) + (Y(i + 1) - Y(i - 1)) / 6, X(i + 1) - (X(i + 2) - X(i)) / 6, Y(i + 1) - (Y(i + 2) - Y(i)) / 6, X(i + 1), Y(i + 1)].map((v) => v.toFixed(1)).join(" ")}`;
  return `<svg viewBox="0 0 200 94" aria-hidden="true"><rect x="-300" width="800" height="94" fill="${S.sky.low}"/><path d="M-300 60Q-250 46 -200 60T-100 58T0 60T100 60T200 56T300 60T500 58V94H-300z" fill="${S.sky.gnd}"/><path d="${d}" fill="none" stroke="#1d1426" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff6e0" stroke-width="4.500" stroke-linejoin="round"/><circle cx="${X(0)}" cy="${Y(0)}" r="5" fill="#ff5a4a" stroke="#1d1426" stroke-width="2.500"/></svg>`;
}
// every choice says in one plain sentence what it does (owner 2026-12-16: "it doesn't even explain them")
const TYPES = { gp: "Ride laps around one map. First to finish wins.", full: "All nine maps in a row. Most points wins.", tt: "Ride alone and beat your own best time." };
const SPEEDS = ["Slowest horses. Easiest to steer.", "Normal speed. Good for most races.", "Fastest horses. Hard to steer in corners."];
const RIVAL = ["They ride slowly and make mistakes. Rewards ×0.8.", "A fair race. Normal rewards.", "They rarely make mistakes. Rewards ×1.25.", "The best riders there are. Rewards ×1.5."];
// "1 to 1.5 min": a range in half minutes, never an exact number
const half = (s) => Math.max(0.5, Math.round(s / 30) / 2), range = ([a, b]) => { const x = half(a), y = Math.max(x + 0.5, half(b)); return y <= 1 ? "Up to 1 min" : `${x} to ${y} min`; };
export function raceMenu(o) {
  const S = raceSet(), c = { stage: S.map, format: FORMATS.some((f) => f.id === S.format) ? S.format : "gp", cls: S.cls, level: S.level, laps: S.laps, bump: S.bump !== false }, el = h("div", { class: "rs" });
  const save = () => setRaceSet({ map: c.stage, format: c.format, cls: c.cls, level: c.level, laps: c.laps, bump: c.bump }), set = (k, v) => { c[k] = v; save(); draw(); };
  const opt = (name, k, list, hint) => h("div", { class: "rs-opt" }, h("b", {}, name), h("div", { class: "rs-seg" }, ...list.map(([v, n]) => h("button", { class: c[k] === v ? "on" : "", "aria-pressed": String(c[k] === v), onclick: () => set(k, v) }, n))), h("p", {}, hint));
  const draw = () => {
    const full = c.format === "full", best = recOf(c.stage, c.cls).lap, lap = timeOf(c.stage, c.cls), legs = STAGES.map((_, i) => timeOf(i, c.cls, true)), sum = legs.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]), tot = full ? `${Math.round(sum[0] / 60)} to ${Math.round(sum[1] / 60) + 2} min` : range([lap[0] * c.laps, lap[1] * c.laps]);
    const keep = el.parentElement?.scrollTop;
    el.replaceChildren(
      h("section", {}, h("h3", {}, "Race type"), h("div", { class: "rs-types" }, ...FORMATS.map((f) => h("button", { class: "rs-type" + (c.format === f.id ? " on" : ""), "aria-pressed": String(c.format === f.id), onclick: () => set("format", f.id) }, h("b", {}, f.name), h("span", {}, TYPES[f.id]))))),
      h("section", {}, h("h3", {}, full ? "The route" : "Map", h("small", {}, full ? "You ride all nine in this order." : "Pick one.")), h("div", { class: "rs-maps" }, ...STAGES.map((s, i) => { const b = h("button", { class: "rs-map" + (full ? " fix" : c.stage === i ? " on" : ""), title: s.text, onclick: () => !full && set("stage", i) }); b.innerHTML = art(s); b.append(h("div", {}, h("b", {}, `${i + 1}. ${s.name}`), h("small", {}, `${s.from} to ${s.to}`), h("span", {}, range(timeOf(i, c.cls, full)) + (full ? "" : " a lap")), h("small", {}, o.best[i] ? `Your best: ${o.ord(o.best[i])}` : "Not raced yet"))); if (o.got(i)) b.append(h("span", { class: "got" }, "Top 3")); return b; }))),
      h("section", { class: "rs-opts" }, opt("Horse speed", "cls", SPEED.map((s, i) => [i, s.name]), SPEEDS[c.cls]), c.format === "tt" ? null : opt("Rivals", "level", LEVELS.map((s, i) => [i, s.name]), RIVAL[c.level]), full ? null : opt("Laps", "laps", [1, 2, 3, 5].map((v) => [v, String(v)]), `One lap here: ${range(lap).toLowerCase()}.`), c.format === "tt" ? null : opt("Collisions", "bump", [[true, "On"], [false, "Off"]], c.bump ? "Riders bump and shove each other." : "Riders pass straight through each other.")),
      h("div", { class: "rs-go" }, h("div", { class: "rs-time" }, h("b", {}, tot), h("span", {}, full ? "for all nine maps" : c.laps === 1 ? "for 1 lap" : `for ${c.laps} laps`)), h("div", { class: "rs-sum" }, h("b", {}, full ? "Full Race" : `${FORMATS.find((f) => f.id === c.format).name} on ${STAGES[c.stage].name}`), h("span", {}, full ? `One map takes ${range([Math.min(...legs.map((q) => q[0])), Math.max(...legs.map((q) => q[1]))])}.` : `${best ? `Your record lap: ${fmt(best)}.` : "No record yet."}${c.format === "tt" ? " No rivals, no items." : ""}`)), h("button", { class: "btn start", onclick: () => o.start({ ...c }) }, "Start race"),
        h("div", { class: "rs-room" }, h("span", {}, "With friends:"), h("button", { class: "btn", onclick: o.room }, "Make a room"), o.code, h("button", { class: "btn", onclick: o.join }, "Join")))); if (keep) el.parentElement.scrollTop = keep;
  };
  draw(); return el;
}
