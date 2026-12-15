// Techniques guide: every technique and its awakening, with what they do (title screen → Techniques, and the pause screen).
import { h } from "./ui.js";
import { cupiLive } from "./release.js";
import { BOSSES, bossLive } from "./bosses.js";
import { SKILLS, AWAKEN, AWAKEN_INSTANT_CD, skillGlyph } from "./skills.js";
import { RARITY, RACKET } from "./rackets.js";
import { profile } from "./save.js";
import { powerList } from "./screens.js";
import { binds, keyName } from "./keybinds.js";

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

// Racket powers: Cupidium's, with the showcase video (recorded in the game, slow motion); a power's button jumps to its part of the video
const CHAPTERS = [["Heart Containers", 0], ["Lovestruck", 9.2], ["Red String of Fate", 16.4], ["Steal Your Heart", 20.8], ["Thorned Kiss", 25], ["Rose Garden", 31.4], ["Full Bloom", 38.4], ["5 in a row", 44.6], ["10 in a row", 49], ["20 in a row", 54.6]];
function racketPowers() {
  const R = RACKET.cupidium, base = import.meta.env.BASE_URL + "ui/showcase/cupidium";
  const v = h("video", { class: "tg-vid", src: base + ".mp4", poster: base + ".jpg", controls: true, playsinline: true, preload: "metadata" }); v.volume = 0.6;
  const chips = CHAPTERS.map(([n, t]) => h("button", { onclick: () => { v.currentTime = t; v.play().catch(() => {}); } }, n));
  v.addEventListener("timeupdate", () => { const k = CHAPTERS.findLastIndex(([, t]) => v.currentTime >= t - 0.05); chips.forEach((c, i) => c.classList.toggle("on", i === k && (v.currentTime > 0 || !v.paused))); });
  return [h("div", { class: "tg-show" }, v, h("div", { class: "tg-chap" }, ...chips)),
    h("div", { class: "tg-card", style: `--sk:${RARITY.cupidium.color}` }, h("div", { class: "tg-head" }, h("div", { class: "tg-name" }, h("b", {}, R.name), h("small", {}, "racket, a new power at every rank"))), powerList(R))];
}

export function techGuide(start) {
  const own = profile().skills || {}, eq = profile().skill, b = binds();
  const rk = cupiLive() || (profile().inv || {}).cupidium;
  let filter = start === "rackets" && rk ? "rackets" : "all";
  const intro = h("div", { class: "muted tg-intro" },
      `Use your equipped technique with ${keyName(b.skill)}. Hits, PERFECTs, smashes, points and using your technique fill the Awakening bar; when it's full press ${keyName(b.awaken)}. `,
      `While awake your technique never runs out (timed ones stay on, next-shot ones re-arm after every shot, instant ones recharge every ${AWAKEN_INSTANT_CD} s), plus the boosts listed. The awakening clock only runs during rallies.`);
  const list = h("div", { class: "tg-list" });
  const draw = () => {
    list.innerHTML = "";
    intro.hidden = filter === "rackets";
    if (filter === "rackets") { list.append(...racketPowers()); return; }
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
  const drawSeg = () => { seg.innerHTML = ""; for (const [n, v] of [["All", "all"], ["Owned", "owned"], ["Has awakening", "aw"], ...(rk ? [["Racket powers", "rackets"]] : [])]) seg.append(h("button", { class: filter === v ? "on" : "", onclick: () => { filter = v; drawSeg(); draw(); } }, n)); };
  drawSeg(); draw();
  return h("div", { class: "col tg", style: "gap:10px" },
    intro,
    seg, list);
}
