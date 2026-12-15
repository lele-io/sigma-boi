// Techniques guide: every technique and its awakening, with what they do (title screen → Techniques, and the pause screen).
import { h } from "./ui.js";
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

export function techGuide() {
  const own = profile().skills || {}, eq = profile().skill, b = binds();
  let filter = "all";
  const list = h("div", { class: "tg-list" });
  const draw = () => {
    list.innerHTML = "";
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
  const drawSeg = () => { seg.innerHTML = ""; for (const [n, v] of [["All", "all"], ["Owned", "owned"], ["Has awakening", "aw"]]) seg.append(h("button", { class: filter === v ? "on" : "", onclick: () => { filter = v; drawSeg(); draw(); } }, n)); };
  drawSeg(); draw();
  return h("div", { class: "col tg", style: "gap:10px" },
    h("div", { class: "muted tg-intro" },
      `Use your equipped technique with ${keyName(b.skill)}. Hits, PERFECTs, smashes, points and using your technique fill the Awakening bar; when it's full press ${keyName(b.awaken)}. `,
      `While awake your technique never runs out (timed ones stay on, next-shot ones re-arm after every shot, instant ones recharge every ${AWAKEN_INSTANT_CD} s), plus the boosts listed. The awakening clock only runs during rallies.`),
    seg, list,
    h("div", { class: "tg-rar", style: `color:${RARITY.cupidium.color}` }, "Racket powers"),
    h("div", { class: "tg-card", style: `--sk:${RARITY.cupidium.color}` }, h("div", { class: "tg-head" }, h("div", { class: "tg-name" }, h("b", {}, RACKET.cupidium.name), h("small", {}, "racket, a new power at every rank"))), powerList(RACKET.cupidium)));
}
