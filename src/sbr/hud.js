// Race HUD (F1 timing + kart item slot): place, laps, times, sector strip, gaps, minimap, dial with stamina / coins, drift meter, item slot.
// DOM text is only touched when it changes; the minimap and the dial needle are the only things drawn every frame.
import { h } from "../ui.js";
import { HALF, clamp } from "./track.js";
import { ITEMS, ICON } from "./items.js";
import { TIER } from "./juice.js";
import { COINS, DRIFT_T, DRAFT_T } from "./rider.js";

export const fmt = (s) => (s == null || !isFinite(s) ? "-:--.---" : `${Math.floor(s / 60)}:${(s % 60).toFixed(3).padStart(6, "0")}`);
export const ord = (n) => n + (["th", "st", "nd", "rd"][n % 10 > 3 || Math.floor(n / 10) % 10 === 1 ? 0 : n % 10]);
const A0 = -120, SW = 240, R = 78, CX = 100, CY = 96, MAX = 170, pt = (a, r) => [CX + Math.sin(a * Math.PI / 180) * r, CY - Math.cos(a * Math.PI / 180) * r].map((n) => n.toFixed(1)).join(" "), arc = (a, b, r) => `M${pt(a, r)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${pt(b, r)}`, LEN = R * SW * Math.PI / 180;
export const COL = (r, me) => (r === me ? "#ffd23d" : r.bot ? PAL[r.i % PAL.length] : "#7dff8a");
const PAL = ["#ff6a5a", "#5ab4ff", "#c98aff", "#ff9ad0", "#6ae0c8", "#f0a050", "#d8e060", "#9aa8ff", "#ff8a8a", "#8ad0a0", "#e0c0a0", "#b0b8c8"];

export class Hud {
  constructor(race) {
    const G = this.R = race, T = G.T; let ticks = ""; for (let k = 0; k <= MAX; k += 10) { const a = A0 + SW * k / MAX, big = k % 50 === 0; ticks += `<path d="M${pt(a, R - 9)}L${pt(a, R - (big ? 19 : 13))}" class="${big ? "big" : ""}"/>`; if (big) { const [x, y] = pt(a, R - 30).split(" "); ticks += `<text x="${x}" y="${+y + 4}">${k}</text>`; } }
    const q = (s) => this.el.querySelector(s), keys = G.keyNames;
    this.el = h("div", { class: "rx-hud" }, h("div", { class: "rx-tl" }, h("div", { class: "rx-pos" }, h("i", {}, "P"), h("b", {}, "-"), h("span", {}, "/" + G.riders.length)), h("div", { class: "rx-times" }, h("div", { class: "rx-lap" }, h("b", {}, ""), h("span", {}, "")), h("div", { class: "rx-cur" }, "0:00.000"), h("div", { class: "rx-best" }, ""), h("div", { class: "rx-sec" }, h("i", {}, "S1"), h("i", {}, "S2"), h("i", {}, "S3")), h("div", { class: "rx-pen", hidden: true }, ""))),
      h("div", { class: "rx-item" + (G.useItems ? "" : " off") }, h("div", { class: "rx-slot" }), h("kbd", {}, keys.item)), h("div", { class: "rx-tr" }, h("canvas", { class: "rx-map", width: 380, height: 380 }), h("div", { class: "rx-gaps" }, h("div", { class: "a" }), h("div", { class: "m" }), h("div", { class: "b" }))),
      h("div", { class: "rx-bl" }, this.dial = h("div", { class: "rx-dial" }), h("div", { class: "rx-side" }, h("div", { class: "rx-coins" + (G.useItems ? "" : " off") }, h("u"), h("b", {}, "0"), h("span", {}, "/10")), h("div", { class: "rx-st" }, h("span", {}, "Stamina"), h("div", {}, h("i"))))),
      h("div", { class: "rx-bc" }, h("div", { class: "rx-drift" }, ...DRIFT_T.map((t, i) => h("i", { style: `--c:${TIER[i]}` }, h("s")))), h("div", { class: "rx-draft" }, h("span", {}, "Slipstream"), h("div", {}, h("i")))), h("div", { class: "rx-keys" }, ...G.help.map(([k, t]) => h("span", {}, h("kbd", {}, k), t))),
      h("div", { class: "rx-wrong", hidden: true }, "WRONG WAY"), h("div", { class: "rx-warn", hidden: true }, h("span"), h("b", {}, "Behind you")), h("div", { class: "rx-count" }));
    this.dial.innerHTML = `<svg viewBox="0 0 200 172"><circle cx="${CX}" cy="${CY}" r="${R + 3}" class="face"/><path d="${arc(A0, A0 + SW, R)}" class="bed"/><path d="${arc(A0, A0 + SW, R)}" class="fill" stroke-dasharray="0 999"/><g class="ticks">${ticks}</g><g class="needle"><path d="M${CX - 4} ${CY}L${CX} ${CY - R + 12}L${CX + 4} ${CY}z"/><circle cx="${CX}" cy="${CY}" r="7"/></g><text x="${CX}" y="139" class="num">0</text><text x="${CX}" y="155" class="unit">km/h</text></svg><div class="rx-chev">${"<i></i>".repeat(5)}</div>`;
    this.q = { pos: q(".rx-pos"), posN: q(".rx-pos b"), lap: q(".rx-lap b"), lapN: q(".rx-lap span"), cur: q(".rx-cur"), best: q(".rx-best"), sec: [...this.el.querySelectorAll(".rx-sec i")], pen: q(".rx-pen"), item: q(".rx-item"), slot: q(".rx-slot"), gA: q(".rx-gaps .a"), gM: q(".rx-gaps .m"), gB: q(".rx-gaps .b"), fill: q(".fill"), needle: q(".needle"), num: q(".num"), chev: [...this.el.querySelectorAll(".rx-chev i")], coins: q(".rx-coins"), coinN: q(".rx-coins b"), st: q(".rx-st"), stI: q(".rx-st i"), drift: [...this.el.querySelectorAll(".rx-drift i")], driftB: q(".rx-drift"), draft: q(".rx-draft"), draftI: q(".rx-draft i"), wrong: q(".rx-wrong"), warn: q(".rx-warn"), count: q(".rx-count"), keys: q(".rx-keys") };
    this.map = q(".rx-map").getContext("2d"); this.drawBg(T); this.last = 0; this.acc = 0; this.memo = {};
  }
  set(el, k, v) { if (this.memo[k] !== v) { this.memo[k] = v; el.textContent = v; return true; } return false; }
  drawBg(T) {
    const c = this.bg = document.createElement("canvas"); c.width = c.height = 380; const g = c.getContext("2d"); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let j = 0; j < T.n; j++) { x0 = Math.min(x0, T.x[j]); x1 = Math.max(x1, T.x[j]); z0 = Math.min(z0, T.z[j]); z1 = Math.max(z1, T.z[j]); } const k = 320 / Math.max(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.P = (x, z) => [190 + (x - cx) * k, 190 - (z - cz) * k];
    const rally = this.R.o.format === "rally", path = (a, b) => { g.beginPath(); for (let j = a; j <= b; j += 2) { const [x, y] = this.P(T.x[j % T.n], T.z[j % T.n]); j === a ? g.moveTo(x, y) : g.lineTo(x, y); } if (!rally && b >= T.n - 1) g.closePath(); g.stroke(); }, end = rally ? Math.round(T.goal * T.n) : T.n; g.lineJoin = g.lineCap = "round";
    g.lineWidth = 19; g.strokeStyle = "rgba(20,14,28,.82)"; path(0, end); g.lineWidth = 10; g.strokeStyle = "#f6efe0"; path(0, end); g.lineWidth = 4; g.setLineDash([2, 9]); g.strokeStyle = "#ff8fc8"; for (const c2 of T.cuts) { g.beginPath(); c2.P.forEach((p, i) => { const [x, y] = this.P(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); } g.setLineDash([]);
    const mark = (u, col) => { const p = T.at(u * T.L), a = this.P(p.x - p.tz * 13 / k, p.z + p.tx * 13 / k), b = this.P(p.x + p.tz * 13 / k, p.z - p.tx * 13 / k); g.lineWidth = 5; g.strokeStyle = col; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }; mark(0, "#ff5a4a"); if (rally) mark(T.goal, "#4ab0ff"); void HALF;
  }
  drawMap() {
    const g = this.map, G = this.R; g.clearRect(0, 0, 380, 380); g.drawImage(this.bg, 0, 0); const dot = (r, s) => { const [x, y] = this.P(r.x, r.z); g.beginPath(); g.arc(x, y, s + 3, 0, 7); g.fillStyle = "#1d1426"; g.fill(); g.beginPath(); g.arc(x, y, s, 0, 7); g.fillStyle = COL(r, G.me); g.fill(); }; for (const r of G.riders) if (r !== G.me && !r.gone) dot(r, 6.5); if (G.me) { const [x, y] = this.P(G.me.x, G.me.z), a = G.me.hd; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -17); g.lineTo(11, 11); g.lineTo(0, 5); g.lineTo(-11, 11); g.closePath(); g.lineWidth = 5; g.strokeStyle = "#1d1426"; g.stroke(); g.fillStyle = "#ffd23d"; g.fill(); g.restore(); } if (G.ghost?.on) { const [x, y] = this.P(G.ghost.x, G.ghost.z); g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = "#bfe6ff"; g.fill(); g.globalAlpha = 1; }
  }
  bump(el) { el.classList.remove("bump"); el.offsetWidth; el.classList.add("bump"); }
  sector(i, kind, text) { const e = this.q.sec[i]; e.className = kind; e.textContent = text; this.bump(e); }
  clearSectors() { this.q.sec.forEach((e, i) => { e.className = ""; e.textContent = "S" + (i + 1); }); }
  warn(it) { const w = this.q.warn; w.firstChild.innerHTML = ICON[it]; w.hidden = false; clearTimeout(this.wt); this.wt = setTimeout(() => { w.hidden = true; }, 1800); }
  count(text, cls) { const c = this.q.count; c.textContent = text; c.className = "rx-count " + (cls || ""); if (text) this.bump(c); }
  update(dt, t) {
    const G = this.R, me = G.me, Q = this.q; if (!me) return; const pos = G.place(me); if (this.set(Q.posN, "pos", String(pos)) && this.memo.seen) { Q.pos.classList.toggle("up", pos < this.pos); Q.pos.classList.toggle("dn", pos > this.pos); this.bump(Q.pos); } this.pos = pos; this.memo.seen = 1; if (this.memo.lead !== (pos === 1)) Q.pos.classList.toggle("lead", (this.memo.lead = pos === 1));
    const rally = G.o.format === "rally"; this.set(Q.lap, "lap", rally ? `${clamp(Math.round(me.prog / G.total * 100), 0, 100)}%` : `LAP ${clamp(me.lap, 1, G.laps)}/${G.laps}`); if (!G.over) this.set(Q.lapN, "lapn", rally ? `to ${G.T.S.to}` : G.T.S.name); this.set(Q.cur, "cur", fmt(Math.max(0, me.done ? me.t : rally ? G.t : G.t - me.lapAt)).slice(0, -1)); this.set(Q.best, "best", me.bestLap ? "Best " + fmt(me.bestLap) : G.record ? "Record " + fmt(G.record) : "");
    if (me.pen > 0) { Q.pen.hidden = false; this.set(Q.pen, "pen", `+${me.pen.toFixed(1)} s penalty`); }
    // gaps: seconds at the chaser's pace
    const O = G.order, i = O.indexOf(me), gap = (a, b) => Math.abs(a.prog - b.prog) / Math.max(10, b.sp), row = (r, g) => (r ? `${G.place(r)}  ${r.name}   ${g}` : ""); if ((this.gt = (this.gt || 0) - dt) < 0) { this.gt = 0.25; const a = O[i - 1], b = O[i + 1]; this.set(Q.gA, "ga", row(a, a?.done ? "Finished" : a ? "+" + gap(a, me).toFixed(1) : "")); this.set(Q.gM, "gm", row(me, me.done ? "Finished" : "")); this.set(Q.gB, "gb", row(b, b ? "-" + gap(me, b).toFixed(1) : "")); }
    // dial
    const kmh = Math.abs(me.sp) * 3.6, f = Math.min(1, kmh / MAX), raw = dt > 0 ? (me.sp - this.last) / dt : 0; this.last = me.sp; this.acc += (clamp(raw, -14, 10) - this.acc) * (1 - Math.exp(-dt * 9)); Q.needle.setAttribute("transform", `rotate(${(A0 + SW * f + (me.boost ? Math.sin(t * 40) * 1.2 : 0)).toFixed(1)} ${CX} ${CY})`); Q.fill.setAttribute("stroke-dasharray", `${(LEN * f).toFixed(1)} 999`); Q.fill.setAttribute("stroke", me.boost ? "#ff9a2e" : f > 0.6 ? "#ffd23d" : "#8fd8ff"); this.set(Q.num, "num", String(Math.round(kmh)));
    const up = this.acc > 0.6, dn = this.acc < -2.5, lit = up ? Math.ceil(this.acc / 1.5) : dn ? Math.ceil(-this.acc / 2.6) : 0, key = `${lit}${dn}`; if (this.memo.chev !== key) { this.memo.chev = key; Q.chev.forEach((c, n) => (c.className = n < lit ? "on" : "")); this.dial.classList.toggle("down", dn); }
    if (this.set(Q.coinN, "coins", String(me.coins))) { this.bump(Q.coins); Q.coins.classList.toggle("max", me.coins >= COINS); }
    const st = Math.round(me.st * 100); if (this.memo.st !== st) { this.memo.st = st; Q.stI.style.width = st + "%"; Q.st.classList.toggle("low", me.st < 0.25); } if (this.memo.pit !== me.pit) { this.memo.pit = me.pit; Q.st.classList.toggle("pit", !!me.pit); }
    const D = me.drift; Q.driftB.classList.toggle("on", !!D); if (D) Q.drift.forEach((e, n) => { const a = n ? DRIFT_T[n - 1] : 0; e.firstChild.style.width = clamp((D.t - a) / (DRIFT_T[n] - a), 0, 1) * 100 + "%"; }); Q.draft.classList.toggle("on", me.draft > 0.1 && !D); Q.draft.classList.toggle("full", me.draft >= DRAFT_T); if (me.draft > 0.1) Q.draftI.style.width = me.draft / DRAFT_T * 100 + "%";
    // item slot: the reel while it rolls, then the item
    const ks = Object.keys(ITEMS), show = me.roll > 0 ? ks[Math.floor(me.roll * 11) % ks.length] : me.item, sk = `${show}${me.roll > 0}${me.count}`; if (this.memo.item !== sk) { this.memo.item = sk; Q.slot.innerHTML = show ? ICON[show === "carrot3" && me.roll <= 0 && me.count < 3 ? "carrot" : show] : ""; Q.item.classList.toggle("roll", me.roll > 0); Q.item.classList.toggle("has", !!show && me.roll <= 0); if (show && me.roll <= 0) { Q.slot.append(h("em", {}, me.item === "carrot3" ? `${me.count}×` : "")); this.bump(Q.item); } }
    const wrong = me.wrong > 0.7 && !me.done; if (Q.wrong.hidden === wrong) Q.wrong.hidden = !wrong; if (!this.memo.keys && t > 14) { this.memo.keys = 1; Q.keys.classList.add("gone"); } this.drawMap();
  }
  dispose() { clearTimeout(this.wt); this.el.remove(); }
}
