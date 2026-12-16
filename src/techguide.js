// Techniques guide: every technique and its awakening, with what they do (title screen → Techniques, and the pause screen).
import { h } from "./ui.js";
import { BOSSES, bossLive } from "./bosses.js";
import { SKILLS, AWAKEN, AWAKEN_INSTANT_CD, skillGlyph } from "./skills.js";
import { RARITY, RACKET } from "./rackets.js";
import { profile, acctGet, acctSet } from "./save.js";
import { powerList } from "./screens.js";
import { binds, keyName } from "./keybinds.js";
import { sfx } from "./sfx.js";

const STAT = { move: "speed", jump: "jump", reach: "reach", shot: "shot power", chargeTime: "charge time", dashCd: "dash cooldown" };
// the awakening box for a technique (guide cards + Loadout → Techniques detail)
export function awakenBlock(id) {
  const A = AWAKEN[id];
  return A ? h("div", { class: "tg-aw" },
    h("div", { class: "tg-awh" }, h("small", {}, "AWAKENING"), h("b", {}, A.name), h("span", {}, `${A.dur} s`)),
    h("div", { class: "tg-text" }, A.text),
    h("div", { class: "tg-stats" }, Object.entries(A.m).map(([k, v]) => h("span", {}, pct(k, v)))),
    h("div", { class: "tg-text muted", style: "font-size:12px" }, `Fill the awakening bar by hitting and winning points, then press ${keyName(binds().awaken)}.`))
    : h("div", { class: "tg-noaw" }, "No awakening (uncommon)");
}
const pct = (k, v) => `${STAT[k] || k} ${v >= 1 ? "+" : "−"}${Math.round(Math.abs(v - 1) * 100)}%`;
const ORDER = ["mythical", "legendary", "epic", "rare", "uncommon"];

// Racket powers: one page per racket with powers, each with its showcase video (recorded in the game, slow motion). A power's button jumps to
// its part of the video: `ch` = [name, start second], keep it in step with the cut. `v` = bump when a video is re-cut (browser caches).
const SHOWS = {
  cupidium: { v: 2, sub: "racket, a new power at every rank", ch: [["Rose Garden", 0], ["Full Bloom", 7], ["Red String of Fate", 13.2], ["Steal Your Heart", 17.6], ["Thorned Kiss", 21.8], ["Heart Containers", 28.2], ["Lovestruck", 37.4], ["5 in a row", 44.6], ["10 in a row", 49], ["20 in a row", 54.6]] },
  horizon: { v: 1, sub: "racket, new powers at every rank", ch: [["Black Hole", 0], ["Tidal Lock", 6.4], ["Photon Sphere", 14.4], ["Gravity Slingshot", 21.4], ["Time Dilation Field", 26.2], ["Mass", 33.2], ["Galactic Core", 38.8], ["Schwarzschild Throne", 45.2]] },
};
// Red dots (owner 2026-12-15): you own one of these rackets and haven't opened its page yet. Shown on Techniques (title screen), the Racket powers
// tab and the racket's button; gone once its page was opened, back with every new copy. Saved on the account as "id:copies owned when checked";
// the number follows the copies down (fused / sold / traded away), so the next copy counts as new again
const SEEN = "rallyriot.powersSeen";
const copies = (id) => profile().inv?.[id] || 0;
function seen() {   // ("id" without a number = saved by the first version: checked at today's count)
  const raw = String(acctGet(SEEN, "") || ""), m = {};
  for (const e of raw.split(",").filter(Boolean)) { const [id, n] = e.split(":"); m[id] = Math.min(n == null ? Infinity : +n || 0, copies(id)); }
  if (keep(m) !== raw) acctSet(SEEN, keep(m));
  return m;
}
const keep = (m) => Object.entries(m).map(([id, n]) => id + ":" + n).join(",");
const unseen = (id) => copies(id) > (seen()[id] || 0);
export const powersUnseen = () => Object.keys(SHOWS).filter(unseen).length > 0;
const dot = () => h("span", { class: "newdot", title: "New racket powers" });
let showId = "cupidium";
function racketPowers(redraw) {
  const isNew = unseen(showId);
  if (isNew) { acctSet(SEEN, keep({ ...seen(), [showId]: copies(showId) })); if (!powersUnseen()) document.querySelector(".ibtn.techs .newdot")?.remove(); }
  const R = RACKET[showId], S = SHOWS[showId], col = RARITY[R.rarity].color, base = import.meta.env.BASE_URL + "ui/showcase/" + showId;
  const v = h("video", { class: "tg-vid", src: `${base}.mp4?v=${S.v}`, poster: `${base}.jpg?v=${S.v}`, controls: true, playsinline: true, preload: "metadata" }); v.volume = 0.6;
  const chips = S.ch.map(([n, t]) => h("button", { onclick: () => { v.currentTime = t; v.play().catch(() => {}); } }, n));
  v.addEventListener("timeupdate", () => { const k = S.ch.findLastIndex(([, t]) => v.currentTime >= t - 0.05); chips.forEach((c, i) => c.classList.toggle("on", i === k && (v.currentTime > 0 || !v.paused))); });
  const pick = h("div", { class: "seg tg-pick" }, ...Object.keys(SHOWS).map((id) => h("button", { class: id === showId ? "on" : "", onclick: () => { if (id === showId) return; v.pause(); showId = id; sfx.ui(); redraw(); } }, RACKET[id].name, id === showId ? (isNew ? dot() : null) : unseen(id) ? dot() : null)));
  if (isNew) setTimeout(() => pick.querySelector(".on .newdot")?.remove(), 2500);   // the page that just opened: its dot stays long enough to be noticed
  return [pick, h("div", { class: "tg-show", style: `--sk:${col}` }, v, h("div", { class: "tg-chap" }, ...chips)),
    h("div", { class: "tg-card", style: `--sk:${col}` }, h("div", { class: "tg-head" }, h("div", { class: "tg-name" }, h("b", {}, R.name), h("small", {}, S.sub))), powerList(R))];
}

export function techGuide(start) {
  const own = profile().skills || {}, eq = profile().skill, b = binds();
  let filter = start === "rackets" ? "rackets" : "all";
  showId = start === "rackets" ? "cupidium" : Object.keys(SHOWS).find(unseen) || showId;   // ("rackets" = the Cupidium spotlight sent you here)
  const intro = h("div", { class: "muted tg-intro" },
      `Use your equipped technique with ${keyName(b.skill)}. Hits, PERFECTs, smashes, points and using your technique fill the Awakening bar; when it's full press ${keyName(b.awaken)}. `,
      `While awake your technique never runs out (timed ones stay on, next-shot ones re-arm after every shot, instant ones recharge every ${AWAKEN_INSTANT_CD} s), plus the boosts listed. The awakening clock only runs during rallies.`);
  const list = h("div", { class: "tg-list" });
  const draw = () => {
    list.innerHTML = "";
    intro.hidden = filter === "rackets";
    if (filter === "rackets") { list.append(...racketPowers(() => { draw(); drawSeg(); })); return; }
    for (const r of ORDER) {
      const group = SKILLS.filter((s) => s.rarity === r && !(s.boss && (!BOSSES[s.boss] || !bossLive(s.boss)) && !own[s.id]) && (filter === "all" || (filter === "owned" ? own[s.id] : AWAKEN[s.id])));
      if (!group.length) continue;
      list.append(h("div", { class: "tg-rar", style: `color:${RARITY[r].color}` }, RARITY[r].name || r));
      for (const S of group) {
        const A = AWAKEN[S.id];
        list.append(h("div", { class: "tg-card" + (own[S.id] ? " own" : ""), style: `--sk:${S.color}` },
          h("div", { class: "tg-head" }, skillGlyph(S.id, 34),
            h("div", { class: "tg-name" }, h("b", {}, S.name),
              h("small", {}, [S.arm ? "next shot" : S.dur ? `${S.dur} s` : "instant", `${S.cd} s cooldown`, S.pass ? "Rally Pass" : null].filter(Boolean).join(" · "))),
            S.id === eq ? h("span", { class: "tg-tag eq" }, "EQUIPPED") : own[S.id] ? h("span", { class: "tg-tag" }, "OWNED") : null),
          h("div", { class: "tg-text" }, S.text),
          awakenBlock(S.id)));
      }
    }
  };
  const seg = h("div", { class: "seg tg-seg" });
  const drawSeg = () => { seg.innerHTML = ""; for (const [n, v] of [["All", "all"], ["Owned", "owned"], ["Has awakening", "aw"], ["Racket powers", "rackets"]]) seg.append(h("button", { class: filter === v ? "on" : "", onclick: () => { filter = v; draw(); drawSeg(); } }, n, v === "rackets" && powersUnseen() ? dot() : null)); };
  draw(); drawSeg();
  return h("div", { class: "col tg", style: "gap:10px" },
    intro,
    seg, list);
}
