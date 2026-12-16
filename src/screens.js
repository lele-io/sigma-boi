// Lobby menus (DOM). Each `open*` builds a panel into `host` and returns nothing; `close()` removes it.
import { BOSSES, BOSS_IDS, BOSS_ORDER, bossLive } from "./bosses.js";
import { bossClaimable, claimBoss, shardsOf, SHARDS_FOR, shardIcon } from "./bossrewards.js";
import { awakenBlock } from "./techguide.js";
import { h } from "./ui.js";
import { iconEl } from "./icons.js";
import { RACKETS, RACKET, RARITY, RARITIES, STAT_KEYS, STAT_LABEL, racketStats, jukeFor, summon, PITY, MAX_RANK, rankName, fuseBoost } from "./rackets.js";
import { profile, update } from "./save.js";
import { buySpins, PRICES } from "./economy.js";
import { formVariants } from "./bossmodel.js";
import { SKILLS, SKILL, SKILL_RATES, SKILL_DUPE_YEN, summonSkill, skillGlyph, techRarityColor } from "./skills.js";
import { item, yenAmt } from "./tickets.js";
import { questEvent, standArt } from "./pass.js";
import { STANDS, standMoves, standTech, equipSkill, jojoLive } from "./jojo/data.js";
import { TRAILS, TITLES, cos, titleCls } from "./cosmetics.js";
import { binds, keyName } from "./keybinds.js";
import { sfx } from "./sfx.js";
import { playHorizon } from "./horizonplay.js";
import { announcePull, pullsShown } from "./chat.js";
import { playCupidiumConvene } from "./cupidconvene.js";
import "./summon.css";
import { HAIR, OUTFIT, HAT, FACE, EYES, BROWS, MOUTH, BUILD, EYEWEAR, NECK, WRIST, SKIN_TONES, PALETTE, EYE_COLORS, DEFAULT_LOOK, normalizeLook, randomLook } from "./looks.js";

export function panel(host, title, onClose, ...body) {
  const close = () => { wrap.remove(); removeEventListener("keydown", esc); onClose && onClose(); };
  // Esc calls api.close, so a wrapper the Game installs (restore the title buttons) also runs; it used to call the raw close
  const esc = (e) => { if (e.code === "Escape") api.close(); };
  addEventListener("keydown", esc);
  const wrap = h("div", { class: "drawer" },
    h("div", { class: "card panel" },
      h("div", { class: "phead" }, h("h2", {}, title), h("button", { class: "x", onclick: () => { sfx.ui(); close(); } }, "✕")),
      h("div", { class: "pbody" }, ...body)));
  host.append(wrap);
  const api = { close, wrap, body: wrap.querySelector(".pbody") };
  return api;
}

// what a Stand does: one row per move, the key on the left (AUTO = happens by itself)
export function standMoveList(id) {
  const b = binds();
  return h("div", { class: "stmoves" }, ...standMoves(id, SKILL).map((m) => h("div", { class: "stmove" },
    m.act ? h("kbd", {}, keyName(b[m.act])) : h("span", { class: "stauto" }, "AUTO"),
    h("div", {}, h("div", { class: "stmh" }, h("b", {}, m.name), m.cd ? h("small", {}, m.act ? `${m.cd} s cooldown` : `once every ${m.cd} s`) : null), h("p", {}, m.text)))));
}

export const rarityBadge = (r) => h("span", { class: "rbadge" + (RARITY[r].prism ? " prism" : ""), style: `--rc:${RARITY[r].color}` }, RARITY[r].name);

export function statBars(id, compareTo, rank = 0, compareRank = 0) {
  const s = racketStats(id, rank), c = compareTo ? racketStats(compareTo, compareRank) : null;
  const J = jukeFor(id, rank);
  const juke = h("div", { class: "stat juke", title: "Chance a shot swerves late to the far sideline from the receiver (stays in the court)" },
    h("span", { class: "sl" }, "Swerve"), h("span", { class: "jk" }, `${Math.round(J.chance * 100)}% chance`));
  return h("div", { class: "stats" }, ...STAT_KEYS.map((k) => {
    const d = c ? s[k] - c[k] : 0;
    return h("div", { class: "stat" },
      h("span", { class: "sl" }, STAT_LABEL[k]),
      h("div", { class: "sb" }, h("i", { style: `width:${Math.min(1, s[k] / 12) * 100}%` + (s[k] > 14 ? ";background:#ff5c9a" : s[k] > 12 ? ";background:var(--sun)" : "") })),
      h("b", {}, s[k]),
      h("span", { class: "sd " + (d > 0 ? "up" : d < 0 ? "down" : "") }, d ? (d > 0 ? "+" : "") + d : ""));
  }), juke);
}

// a racket with a power per rank (Cupidium): what each rank adds; ranks you don't have yet are dimmed
export function powerList(r, rk = MAX_RANK) {
  const b = binds();
  return h("div", { class: "powers", style: `--rc:${RARITY[r.rarity].color}` }, ...r.powers.map(([n, name, text, bind]) =>
    h("div", { class: "pw" + (n > rk ? " off" : "") }, h("b", { class: "pwr" }, rankName(n)), h("div", {}, h("b", {}, name), bind ? h("kbd", {}, keyName(b[bind])) : null, h("p", {}, text)))));
}

let iconSeq = 0;
export function racketIcon(r, owned = true) {
  // a tiny SVG of the racket: its frame family shape, frame -> second-color gradient, accent glow details, taped grip
  const id = "rg" + (++iconSeq), A = r.accent, F = r.frame, F2 = r.frame2 || r.frame;
  const head = {
    classic: `<rect x="8" y="5" width="24" height="30" rx="10" ry="12"/>`,
    aero: `<path d="M20 4 C34 4 34 18 31 26 C29 32 24 36 20 36 C16 36 11 32 9 26 C6 18 6 4 20 4 Z"/>`,
    blade: `<polygon points="20,3 33,11 33,27 20,37 7,27 7,11"/>`,
    storm: `<ellipse cx="20" cy="20" rx="12" ry="15"/>`,
    seraph: `<ellipse cx="20" cy="20" rx="12.5" ry="15.5"/>`,
    celestial: `<circle cx="20" cy="20" r="13"/>`,
    paddle: `<rect x="7" y="4" width="26" height="31" rx="9" fill="url(#${id})" fill-opacity=".9"/>`,
    monowire: `<rect x="15" y="31" width="8" height="7" rx="2" fill="#c9ccd6"/><path d="M19 31 C10 25 30 20 18 13 C8 8 28 6 24 2" stroke="${A}" stroke-width="1.6"/><path d="M19 31 C10 25 30 20 18 13 C8 8 28 6 24 2" stroke="${A}" stroke-opacity=".35" stroke-width="4.5"/>`,
    gorilla: `<rect x="9" y="12" width="22" height="20" rx="6" fill="${F}"/><path d="M11 14h18M11 19h18" stroke="${A}" stroke-width="2"/><rect x="13" y="30" width="14" height="7" rx="2" fill="#8a8f9a"/>`,
    guts: `<rect x="17" y="2" width="9" height="24" rx="2" fill="${F}"/><rect x="15" y="24" width="12" height="7" rx="2" fill="${A}"/><path d="M18 30 L14 38 L20 38 L22 31 Z" fill="#2a2a30"/>`,
    mantis: `<path d="M18 36 C24 24 26 12 14 2 C22 8 30 20 22 36 Z" fill="#d8dce6"/><path d="M22 36 C30 20 22 8 14 2" stroke="${A}" stroke-width="1.4"/>`,
  }[r.model] || `<ellipse cx="20" cy="20" rx="12" ry="15"/>`;
  const extra = {
    blade: `<path d="M33 11 L41 2 L35 14 Z M7 11 L-1 2 L5 14 Z" fill="${A}"/>`,
    storm: `<path d="M32 16 l5 -3 l-1 4 l5 -2 M8 16 l-5 -3 l1 4 l-5 -2" stroke="${A}" stroke-width="1.6" fill="none"/>`,
    seraph: `<path d="M8 22 L-3 8 L1 16 L-4 14 L3 26 Z M32 22 L43 8 L39 16 L44 14 L37 26 Z" fill="${F2}" stroke="${A}" stroke-width=".7"/><circle cx="20" cy="20" r="18" fill="none" stroke="${A}" stroke-width=".8"/>`,
    celestial: `<path d="M6 8 A17 17 0 0 0 10 34 A14 14 0 0 1 6 8 Z" fill="${F2}"/><path d="M20 -1 l1.5 3.5 l3.5 1.5 l-3.5 1.5 l-1.5 3.5 l-1.5 -3.5 l-3.5 -1.5 l3.5 -1.5 Z" fill="${A}"/><ellipse cx="20" cy="20" rx="20" ry="6" fill="none" stroke="${A}" stroke-width=".7" transform="rotate(-25 20 20)"/>`,
  }[r.model] || "";
  let svg = `<svg viewBox="-5 -3 50 67" width="40" height="54"><defs><linearGradient id="${id}" x1="0" y1="1" x2="0.3" y2="0"><stop offset="0" stop-color="${F}"/><stop offset="1" stop-color="${F2}"/></linearGradient></defs>
    ${extra}<g fill="none" stroke="url(#${id})" stroke-width="3.6">${head}</g>
    <path d="M14 13h12M12.5 19h15M13 25h14M15 31h10M16 8v26M20 6v29M24 8v26" stroke="#fff" stroke-opacity=".45" stroke-width=".8"/>
    <rect x="18.6" y="36" width="2.8" height="9" fill="${F}"/><circle cx="20" cy="38" r="2.2" fill="${A}"/>
    <rect x="17.3" y="45" width="5.4" height="15" rx="2" fill="#222"/><path d="M17.3 48l5.4 -2M17.3 52l5.4 -2M17.3 56l5.4 -2" stroke="${A}" stroke-width="1.2"/></svg>`;
  // Lucy's Monowire: no racket at all (owner: no strings, no handle): a glowing point at the hand and the wire looping out of it
  if (r.model === "monowire") svg = `<svg viewBox="-5 -3 50 67" width="40" height="54">
    <path d="M20 52 C4 44 6 30 18 30 C30 30 34 18 22 14 C10 10 12 2 30 0" fill="none" stroke="#ffc84a" stroke-opacity=".4" stroke-width="4"/>
    <path d="M20 52 C4 44 6 30 18 30 C30 30 34 18 22 14 C10 10 12 2 30 0" fill="none" stroke="#fffbe6" stroke-width="1.3"/>
    <circle cx="20" cy="52" r="5" fill="#ffc84a" fill-opacity=".35"/><circle cx="20" cy="52" r="2.4" fill="#fffbe6"/></svg>`;
  // Event Horizon draws its own icon (no strings / standard handle): black hole head, accretion disk, crescent guards, banded grip
  if (r.model === "horizon") svg = `<svg viewBox="-5 -3 50 67" width="40" height="54">
    <ellipse cx="20" cy="18" rx="23" ry="5" fill="#ff9a4a" fill-opacity=".35" transform="rotate(-10 20 18)"/>
    <circle cx="20" cy="18" r="14.5" fill="none" stroke="#ffb35a" stroke-opacity=".55" stroke-width="3"/>
    <circle cx="20" cy="18" r="10" fill="#000"/><circle cx="20" cy="18" r="10.4" fill="none" stroke="#fff4e0" stroke-width="1.1"/>
    <ellipse cx="20" cy="18" rx="21" ry="3" fill="none" stroke="#ffd59a" stroke-width="1.6" transform="rotate(-10 20 18)"/>
    <path d="M6.5 12 A15 15 0 0 1 33.5 12" stroke="${F}" stroke-width="3.6" fill="none"/><path d="M5 12.5 A16.5 16.5 0 0 1 35 12.5" stroke="${A}" stroke-width="1" fill="none"/>
    <path d="M6.5 24 A15 15 0 0 0 33.5 24" stroke="${F}" stroke-width="3.6" fill="none"/><path d="M5 23.5 A16.5 16.5 0 0 0 35 23.5" stroke="${A}" stroke-width="1" fill="none"/>
    <path d="M20 0 l2 3 l-2 3 l-2 -3 Z" fill="${A}"/><circle cx="37" cy="8" r="1.1" fill="#e8d0ff"/><circle cx="4" cy="29" r="1" fill="${A}"/>
    <ellipse cx="20" cy="36" rx="3.2" ry="1" fill="none" stroke="${A}" stroke-width=".8"/><ellipse cx="20" cy="38.5" rx="2.4" ry=".8" fill="none" stroke="${A}" stroke-width=".8"/>
    <rect x="17.6" y="41" width="4.8" height="16" rx="2" fill="#120a1c"/><path d="M17.6 44h4.8M17.6 48h4.8M17.6 52h4.8" stroke="${A}" stroke-width="1.1"/>
    <circle cx="20" cy="59.5" r="2.4" fill="#000"/><ellipse cx="20" cy="59.5" rx="3.8" ry="1.4" fill="none" stroke="${A}" stroke-width=".8"/></svg>`;
  // One in a Cupidium: cupid's bow on a red handle, heart-tipped arrow through it
  if (r.model === "cupidium") svg = `<svg viewBox="-5 -3 50 67" width="40" height="54">
    <path d="M27 2 C33 1 34 8 28 9 C20 10 12 14 10 20 C12 26 20 30 28 31 C33 32 31 38 26 36" fill="none" stroke="#ea7fb4" stroke-width="4" stroke-linecap="round"/>
    <path d="M27 8 L36 20 L27 32" fill="none" stroke="#ffc4de" stroke-width="1"/><path d="M4 20H40" stroke="#ffd25c" stroke-width="2"/><path d="M34 20l6-5M38 20l6-5M34 20l6 5M38 20l6 5" stroke="#ffd1e6" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M-3 20C1 14 4 12 6.5 13.5C9 15 8.5 18.5 6.5 20C8.5 21.5 9 25 6.5 26.5C4 28 1 26 -3 20Z" fill="#e0345a" stroke="#fff" stroke-width="1"/>
    <path d="M20 17C18 13 23 11 24 14C25 11 30 13 28 17L24 22Z" fill="#ff4f93" stroke="#fff" stroke-width=".9"/>
    <rect x="20" y="38" width="8" height="17" rx="2.5" fill="#e23a66"/><rect x="20" y="51" width="8" height="5" fill="#b321b0"/><path d="M19.5 44h9M19.5 56h9" stroke="#ffd25c" stroke-width="2"/>
    <circle cx="20" cy="36" r="3.4" fill="#fff"/><circle cx="25" cy="35" r="4" fill="#fff"/><circle cx="29" cy="37" r="3" fill="#fff"/><path d="M24 57C20 60 20 63.5 22.5 63.5C23.5 63.5 24 62.5 24 62C24 62.5 24.5 63.5 25.5 63.5C28 63.5 28 60 24 57Z" fill="#e0345a" stroke="#ffd25c" stroke-width="1.2"/></svg>`;
  const e = h("div", { class: "ricon" + (owned ? "" : " locked") + (r.pattern === "prism" ? " prism" : "") });
  if (r.model === "gavel") {
    e.innerHTML = `<svg viewBox="-5 -3 50 67" width="40" height="54"><rect x="6" y="4" width="28" height="14" rx="5" fill="${F2}" stroke="${A}" stroke-width="1.2"/><path d="M13 4v14M27 4v14" stroke="${A}" stroke-width="1.6"/><rect x="18" y="18" width="4" height="40" rx="2" fill="${F}"/><circle cx="20" cy="59" r="2.6" fill="${F}"/></svg>`;
    return e;
  }
  if (r.model === "kamutoke") {
    e.innerHTML = `<svg viewBox="-5 -3 50 67" width="40" height="54"><g fill="none" stroke="${A}" stroke-width="2"><path d="M20 12V2M20 12Q11 7 14 0M20 12Q29 7 26 0M20 50v10M20 50Q11 55 14 62M20 50Q29 55 26 62"/></g><rect x="18" y="12" width="4" height="38" fill="${F}"/><rect x="17" y="26" width="6" height="10" fill="${F2}"/><circle cx="20" cy="12" r="3" fill="${A}"/><circle cx="20" cy="50" r="3" fill="${A}"/></svg>`;
    return e;
  }
  if (r.model === "gunbai") {
    e.innerHTML = `<svg viewBox="-5 -3 50 67" width="40" height="54"><path d="M4 22 A16 16 0 0 1 36 22 Z" fill="${F}"/><path d="M4 22 A16 16 0 0 0 36 22 Z" fill="${F2}"/><circle cx="20" cy="22" r="16" fill="none" stroke="#2a2626" stroke-width="2"/><rect x="18" y="38" width="4" height="20" rx="2" fill="#3a2418"/><circle cx="20" cy="60" r="2.6" fill="${A}"/></svg>`;
    return e;
  }
  if (r.model === "katana") {
    e.innerHTML = `<svg viewBox="-5 -3 50 67" width="40" height="54"><path d="M19 42 Q18 18 24 0 L26 1 Q21 20 22 42 Z" fill="#e8ecf4" stroke="${A}" stroke-width=".8"/><ellipse cx="20.5" cy="43" rx="6" ry="1.8" fill="#c9a24a"/><rect x="19" y="45" width="3" height="15" rx="1.2" fill="${F}"/><path d="M19 48l3 -1M19 52l3 -1M19 56l3 -1" stroke="${A}" stroke-width="1"/></svg>`;
    return e;
  }
  if (r.model === "card") {
    e.innerHTML = `<svg viewBox="-5 -3 50 67" width="40" height="54"><g transform="rotate(8 20 28)"><rect x="6" y="4" width="28" height="40" rx="3" fill="#f8f4ee" stroke="${A}" stroke-width="2"/><text x="20" y="31" font-size="18" text-anchor="middle" fill="${A}">♦</text><text x="11" y="13" font-size="8" fill="#1f1b24">♠</text></g></svg>`;
    return e;
  }
  if (r.model === "bisento") {   // Whitebeard's polearm: pole + golden collar + curved blade
    e.innerHTML = `<svg viewBox="-5 -3 50 67" width="40" height="54"><path d="M18 2 L18 22 L26 22 Q32 10 18 2 Z" fill="${F2}" stroke="#fff" stroke-width=".8"/><rect x="17" y="22" width="4" height="4" fill="${A}"/><rect x="18" y="26" width="2" height="34" fill="${F}"/><circle cx="19" cy="61" r="1.8" fill="${A}"/></svg>`;
    return e;
  }
  e.innerHTML = r.model === "paddle" ? svg.replace(/<path d="M14 13h12[^>]*\/>/, `<circle cx="14" cy="14" r="1.3" fill="${A}"/><circle cx="20" cy="22" r="1.3" fill="${A}"/><circle cx="26" cy="14" r="1.3" fill="${A}"/><path d="M10 30h20" stroke="${A}" stroke-width="1.4"/>`) : svg; return e;
}

// ---------------------------------------------------------------- loadout
// Three sections: Rackets (equip, and a separate Fuse button like Wuthering Waves' Syntonize), Techniques (equip a skill) and
// Trails (the shuttle trail your shots leave; owner moved it here from Customize).
const fuseCost = (id) => { const r = RACKET[id]; return 100 * (RARITY[r.rarity].tier + 1) * (1 + (profile().ranks?.[id] || 0)); };
// Selling (owner, 2026-12-11): copies of a racket that is already R5 have no use, so they sell for a share of a Spin's price
// (PRICES.spin) by rarity. Only copies beyond the one you keep, and only for R5 rackets.
export const SELL_PCT = { common: 0.04, uncommon: 0.08, rare: 0.16, epic: 0.3, legendary: 0.6, mythical: 1, transcendent: 2, singular: 4, cupidium: 8 };
export const sellPrice = (id) => Math.round(PRICES.spin * (SELL_PCT[RACKET[id]?.rarity] || 0));
export const spareCopies = (id, q = profile()) => ((q.ranks?.[id] || 0) >= MAX_RANK ? Math.max(0, (q.inv[id] || 0) - 1) : 0);
function sellSpares(ids) {
  let yen = 0, n = 0;
  update((q) => { for (const id of ids) { const k = spareCopies(id, q); if (!k) continue; q.inv[id] -= k; q.yen += k * sellPrice(id); yen += k * sellPrice(id); n += k; } });
  return { yen, n };
}
export function openLoadout(host, lobby, onChange) {
  // double-click a card to equip it (Roblox BedWars kits). The grid redraws on every click, so the browser's dblclick never lands on
  // the same element: two clicks on the same card within 0.4 s count instead.
  let lastTap = { k: null, t: 0 };
  const tap2 = (k) => { const t = performance.now(), hit = lastTap.k === k && t - lastTap.t < 400; lastTap = hit ? { k: null, t: 0 } : { k, t }; if (hit) onChange && onChange(); return hit; };
  const p = profile();
  let sel = p.equipped, section = "rackets", fusing = false, skSel = p.skill || Object.keys(p.skills || {})[0] || null, stSel = p.stand || Object.keys(p.stands || {})[0] || "star", trSel = cos().trail || "", tiSel = cos().title || "";
  const detail = h("div", { class: "detail" });
  const grid = h("div", { class: "rgrid" });
  const bar = h("div", { class: "tabs" });
  const rank = (id) => profile().ranks?.[id] || 0;
  let sellArm = 0, sold = "";   // "Sell duplicates" needs a second click within 4 s
  const drawBar = () => {
    bar.innerHTML = "";
    for (const [k, n] of [["rackets", "Rackets"], ["skills", "Techniques"], ...(jojoLive() ? [["stands", "Stands"]] : []), ["trails", "Trails"], ["titles", "Titles"]])
      bar.append(h("button", { class: section === k ? "on" : "", onclick: () => { section = k; fusing = false; sfx.ui(); draw(); } }, n));
    if (section !== "rackets") return;
    const ids = RACKETS.map((r) => r.id).filter((id) => spareCopies(id) > 0);
    const n = ids.reduce((a, id) => a + spareCopies(id), 0), yen = ids.reduce((a, id) => a + spareCopies(id) * sellPrice(id), 0), armed = Date.now() < sellArm;
    bar.append(h("button", { class: "sellbtn" + (armed ? " armed" : ""), disabled: !n || null, title: "Sells the extra copies of rackets that are already R5 (you keep one of each)",
      onclick: () => {
        if (!armed) { sellArm = Date.now() + 4000; sfx.ui(); drawBar(); setTimeout(() => { if (Date.now() >= sellArm) drawBar(); }, 4100); return; }
        sellArm = 0; const r = sellSpares(ids); sold = `Sold ${r.n} for ¥${r.yen.toLocaleString("en-US")}`; sfx.summon(1); onChange && onChange(); draw();
      } }, !n ? sold || "No R5 duplicates to sell" : armed ? `Sell ${n} for ¥${yen.toLocaleString("en-US")}? Click again` : `Sell R5 duplicates (${n}) · ¥${yen.toLocaleString("en-US")}`));
  };
  // small headings between what you spin for, pass exclusives and boss rewards (owner, 2026-12-15); `of(x)` = 0 / 1 / 2
  const sections = (items, of, card) => ["From spins", "Rally Pass", "Bosses"].forEach((t, i) => {
    const cards = items.filter((x) => of(x) === i).map(card).filter(Boolean);
    if (cards.length) grid.append(h("div", { class: "rsec" }, i === 0 && section === "skills" ? "From scrolls" : t), ...cards);
  });
  const drawGrid = () => {
    grid.innerHTML = "";
    if (section === "stands") {   // JoJo pass Stands (jojo/data.js): owned ones equip on top of your technique (a `tech` one replaces it)
      const own = profile().stands || {};
      for (const [id, S] of Object.entries(STANDS))
        grid.append(h("button", { class: "rcard stcard" + (own[id] ? "" : " locked") + (id === stSel ? " sel" : "") + (id === profile().stand ? " eq" : ""), style: `--rc:${S.color}`,
          onclick: () => { stSel = id; if (tap2("st" + id) && own[id]) update((q) => (q.stand = id)); sfx.ui(); draw(); } }, standArt(id, "", 52), h("div", { class: "rn" }, S.name), S.tech ? h("div", { class: "sttag" }, "Replaces technique") : null, own[id] ? null : h("div", { class: "cnt" }, "PASS")));
      return;
    }
    if (section === "titles") {
      const c = cos();
      for (const [id, T] of [["", { name: "No title", color: "#9a93a8" }], ...Object.entries(TITLES)]) {
        const own = !id || !!c.titles[id];
        if (T.personal && !own) continue;   // someone's personal title: only its owner sees it
        grid.append(h("button", { class: "rcard ticard" + (own ? "" : " locked") + (id === tiSel ? " sel" : "") + (id === (c.title || "") ? " eq" : ""), style: `--tc:${T.color}`,
          onclick: () => { tiSel = id; if (tap2("ti" + id) && own) update((q) => { q.cos = { ...cos(q), title: id }; }); sfx.ui(); draw(); } }, h("span", { class: "ttart" + titleCls(T) }, T.name), own ? null : h("div", { class: "cnt" }, "PASS")));
      }
      return;
    }
    if (section === "trails") {
      const c = cos();
      for (const [id, T] of [["", { name: "Default", color: "#ffb347" }], ...Object.entries(TRAILS)]) {
        const own = !id || !!c.trails[id];
        grid.append(h("button", { class: "rcard trcard" + (own ? "" : " locked") + (id === trSel ? " sel" : "") + (id === (c.trail || "") ? " eq" : ""), style: `--rc:${T.color}`,
          onclick: () => { trSel = id; if (tap2("tr" + id) && own) update((q) => { q.cos = { ...cos(q), trail: id }; }); sfx.ui(); draw(); } }, h("i", { class: "trsw" }), h("div", { class: "rn" }, T.name), own ? null : h("div", { class: "cnt" }, "PASS")));
      }
      return;
    }
    if (section === "skills") {
      const own = profile().skills || {};
      // rarest first, like the Techniques guide (owner: order them by rarity); catalog order inside a rarity
      sections([...SKILLS].sort((a, b) => RARITY[b.rarity].tier - RARITY[a.rarity].tier), (sk) => (sk.pass ? 1 : sk.boss ? 2 : 0), (sk) => {
        const n = own[sk.id] || 0;
        if (sk.boss && (!BOSSES[sk.boss] || !bossLive(sk.boss)) && !n) return null;   // legacy boss technique (its boss is gone or switched off)
        return h("button", {
          class: "rcard skcard" + (n ? "" : " locked") + (sk.id === skSel ? " sel" : "") + (sk.id === profile().skill && !standTech(profile()) ? " eq" : ""), style: `--rc:${techRarityColor(sk.id)}`,
          onclick: () => { if (!n) return; skSel = sk.id; if (tap2("sk" + sk.id)) update((q) => equipSkill(q, sk.id)); sfx.ui(); draw(); },
        }, skillGlyph(sk.id, 52), h("div", { class: "rn" }, n ? sk.name : "???"), sk.pass ? h("div", { class: "cnt" }, "PASS") : sk.boss ? h("div", { class: "cnt" }, "BOSS") : null);
      });
      return;
    }
    sections(RACKETS, (r) => (r.exclusive === "pass" ? 1 : r.exclusive ? 2 : 0), (r) => {
      const n = p.inv[r.id] || 0, rk = rank(r.id);
      return h("button", {
        class: "rcard" + (n ? "" : " locked") + (r.id === sel ? " sel" : "") + (r.id === p.equipped ? " eq" : "") + (RARITY[r.rarity].prism ? " prism" : ""), style: `--rc:${RARITY[r.rarity].color}`,
        onclick: () => { if (!n) return; sel = r.id; fusing = false; if (tap2("r" + r.id)) update((q) => (q.equipped = r.id)); sfx.ui(); lobby.setRacket(sel); draw(); },
      }, racketIcon(r, !!n), h("div", { class: "rn" }, n ? r.name : "???"), r.exclusive && !n ? h("div", { class: "cnt" }, r.exclusive === "pass" ? "PASS" : "BOSS") : RARITY[r.rarity].singular && !n ? h("div", { class: "cnt" }, "1/" + RARITY[r.rarity].odds.toLocaleString("en-US")) : null, n > 1 ? h("div", { class: "cnt" }, "×" + n) : null, n && rk ? h("div", { class: "rank" }, rankName(rk)) : null);
    });
  };
  const drawSkill = () => {
    const sk = SKILL[skSel];
    if (!sk) { detail.append(h("div", { class: "muted" }, "No techniques yet. Summon them with Technique Scrolls in the Summon Altar (Techniques section). " + SKILL.overclock.name + " comes from the Rally Pass.")); return; }
    const tst = standTech(profile()) && profile().stand, eq = profile().skill === sk.id && !tst;
    detail.append(
      h("div", { class: "dhead" }, h("div", { class: "row", style: "gap:12px;justify-content:flex-start" }, skillGlyph(sk.id, 44),
        h("div", {}, h("div", { class: "dname", style: `color:${techRarityColor(sk.id)}` }, sk.name), rarityBadge(sk.rarity), sk.pass ? h("span", { class: "chip", style: "margin-left:6px" }, "Pass exclusive") : null)),
        eq ? h("button", { class: "btn", onclick: () => { update((q) => (q.skill = "")); sfx.ui(); draw(); } }, "Unequip")
          : h("button", { class: "btn hot", onclick: () => { update((q) => equipSkill(q, sk.id)); sfx.ui(); onChange && onChange(); draw(); } }, "Equip")),
      tst ? h("div", { class: "stnote" }, `${STANDS[tst].name} is using your technique slot. Equipping a technique puts it away.`) : "",   // ("" not null: append(null) prints "null")
      h("div", { class: "muted", style: "margin:8px 0" }, sk.text),
      h("div", { class: "row", style: "justify-content:flex-start;gap:8px" }, h("span", { class: "chip" }, `Cooldown ${sk.cd} s`), sk.dur ? h("span", { class: "chip" }, `Lasts ${sk.dur} s`) : null,
        h("span", { class: "chip" }, `Key: ${keyName(binds().skill)}`)),
      ...[awakenBlock(sk.id), formPicker(sk.id)].filter(Boolean));   // owner: awakening shown where you pick the technique (append(null) printed "null")
  };
  // several transformation models for one technique (owner: Perona): pick which one you turn into (profile.formVar, sent online as fv)
  const formPicker = (id) => {
    const ids = formVariants(id); if (ids.length < 2) return null;
    const cur = Math.min((profile().formVar || {})[id] | 0, ids.length - 1);
    return h("div", { class: "col", style: "gap:6px;margin-top:12px" }, h("div", { class: "lbl" }, "Transformation look"),
      h("div", { class: "seg" }, ...ids.map((_, i) => h("button", { class: i === cur ? "on" : "", onclick: () => { update((q) => { q.formVar = q.formVar || {}; q.formVar[id] = i; }); sfx.ui(); draw(); } }, `Look ${i + 1}`))),
      h("div", { class: "muted", style: "font-size:13px" }, "The model you turn into when you awaken. Everyone in the match sees the one you pick."));
  };
  const drawFuse = () => {
    const r = RACKET[sel], rk = rank(sel), n = p.inv[sel] || 0, cost = fuseCost(sel), max = rk >= MAX_RANK;
    const cur = racketStats(sel, rk), nxt = racketStats(sel, Math.min(MAX_RANK, rk + 1)), boost = fuseBoost(sel);
    const ok = !max && n >= 2 && profile().yen >= cost;
    detail.append(
      h("div", { class: "dhead" }, h("div", {}, h("div", { class: "dname" }, "Fuse"), h("div", { class: "muted", style: "font-size:13px" }, "Feed a duplicate into this racket to raise its rank.")),
        h("button", { class: "btn", onclick: () => { fusing = false; sfx.ui(); draw(); } }, "Back")),
      h("div", { class: "fuse" },
        h("div", { class: "fuse-side" }, racketIcon(r), h("b", {}, rankName(rk))),
        h("div", { class: "fuse-arrow" }, "➜"),
        h("div", { class: "fuse-side next" }, racketIcon(r), h("b", {}, max ? "MAX" : rankName(rk + 1)))),
      h("div", { class: "fuse-pips" }, ...Array.from({ length: MAX_RANK + 1 }, (_, i) => h("i", { class: i <= rk ? "on" : "" }))),
      max ? h("div", { class: "col", style: "gap:8px" }, h("div", { class: "muted" }, "This racket is at its highest rank (R5)."),
          spareCopies(sel) ? h("button", { class: "btn hot", onclick: () => { const q = sellSpares([sel]); sold = `Sold ${q.n} for ¥${q.yen.toLocaleString("en-US")}`; sfx.summon(1); onChange && onChange(); draw(); } },
            `Sell ${spareCopies(sel)} duplicate${spareCopies(sel) > 1 ? "s" : ""} for ¥${(spareCopies(sel) * sellPrice(sel)).toLocaleString("en-US")}`)
            : h("div", { class: "muted", style: "font-size:13px" }, `Extra copies sell for ¥${sellPrice(sel).toLocaleString("en-US")} each.`))
        : h("div", { class: "col", style: "gap:6px" },
          ...STAT_KEYS.filter((k) => nxt[k] !== cur[k] || boost.includes(k)).map((k) => h("div", { class: "fuse-row" }, h("span", {}, STAT_LABEL[k]), h("b", {}, `${cur[k]} ➜ `, h("span", { class: "up" }, String(nxt[k]))))),
          h("div", { class: "fuse-row" }, h("span", {}, "Swerve"), h("b", {}, `${Math.round(jukeFor(sel, rk).chance * 100)}% ➜ `, h("span", { class: "up" }, `${Math.round(jukeFor(sel, rk + 1).chance * 100)}%`))),
          h("div", { class: "fuse-row cost" }, h("span", {}, "Needs"), h("b", {}, `1 duplicate (you have ${Math.max(0, n - 1)}) + `, yenAmt(cost, 16))),
          h("button", { class: "btn hot", disabled: !ok, onclick: () => {
            update((q) => { q.inv[sel]--; q.yen -= cost; q.ranks = q.ranks || {}; q.ranks[sel] = (q.ranks[sel] || 0) + 1; });
            questEvent("fuse", 1); sfx.summon(3); onChange && onChange(); draw();
          } }, n < 2 ? "Needs a duplicate" : "Fuse")));
  };
  const drawDetail = () => {
    detail.innerHTML = "";
    if (section === "stands") {
      const S = STANDS[stSel], own = !!profile().stands?.[stSel], eq = profile().stand === stSel, k = binds();
      detail.append(
        h("div", { class: "dhead" }, h("div", { class: "row", style: "gap:12px;justify-content:flex-start" }, standArt(stSel, "", 44),
          h("div", {}, h("div", { class: "dname", style: `color:${S.color}` }, S.name), h("span", { class: "chip" }, S.user + "'s Stand"))),
          eq ? h("button", { class: "btn", onclick: () => { update((q) => (q.stand = null)); sfx.ui(); draw(); } }, "Unequip")
            : h("button", { class: "btn hot", disabled: !own, onclick: () => { update((q) => (q.stand = stSel)); sfx.ui(); onChange && onChange(); draw(); } }, own ? "Equip" : "Locked")),
        own ? "" : h("div", { class: "stnote" }, "Unlock it in the Bizarre Adventure Rally Pass."),
        standMoveList(stSel),
        h("div", { class: "stnote" + (S.tech ? " warn" : "") }, S.tech ? "Replaces your technique: you play with the Stand's own one instead." : "You keep your technique."));
      return;
    }
    if (section === "skills") return drawSkill();
    if (section === "titles") {
      const c = cos(), T = TITLES[tiSel] || { name: "No title", color: "#9a93a8" }, own = !tiSel || !!c.titles[tiSel], eq = (c.title || "") === tiSel;
      detail.append(
        h("div", { class: "dhead" }, h("div", {}, h("div", { class: "dname" + titleCls(T), style: `color:${T.color}` }, T.name), h("span", { class: "chip" }, "Name title")),
          eq ? h("span", { class: "chip" }, "Equipped") : h("button", { class: "btn hot", disabled: !own, onclick: () => { update((q) => { q.cos = { ...cos(q), title: tiSel }; }); sfx.ui(); onChange && onChange(); draw(); } }, own ? "Equip" : "Locked")),
        h("div", { class: "muted", style: "margin:8px 0" }, "Shown under your name on your player card and on your in-match name tag."),
        own ? "" : h("div", { class: "muted", style: "font-size:13px" }, "Unlock it in the Rally Pass (Edgerunners season)."));
      return;
    }
    if (section === "trails") {
      const c = cos(), T = TRAILS[trSel] || { name: "Default", color: "#ffb347", text: "The standard shuttle trail." }, own = !trSel || !!c.trails[trSel], eq = (c.trail || "") === trSel;
      detail.append(
        h("div", { class: "dhead" }, h("div", {}, h("div", { class: "dname", style: `color:${T.color}` }, T.name), h("span", { class: "chip" }, "Shuttle trail")),
          eq ? h("span", { class: "chip" }, "Equipped") : h("button", { class: "btn hot", disabled: !own, onclick: () => { update((q) => { q.cos = { ...cos(q), trail: trSel }; }); sfx.ui(); onChange && onChange(); draw(); } }, own ? "Equip" : "Locked")),
        h("div", { class: "trprev", style: `--rc:${T.color}` }, h("i"), h("b")),
        h("div", { class: "muted", style: "margin:8px 0" }, T.text || ""),
        own ? "" : h("div", { class: "muted", style: "font-size:13px" }, "Unlock it in the Rally Pass (Edgerunners season)."));
      return;
    }
    if (fusing) return drawFuse();
    const r = RACKET[sel], rk = rank(sel);
    detail.append(
      h("div", { class: "dhead" }, h("div", {}, h("div", { class: "dname", style: `color:${RARITY[r.rarity].color}` }, r.name), rarityBadge(r.rarity), h("span", { class: "chip rankchip" }, rankName(rk))),
        h("div", { class: "row", style: "gap:8px" },
          h("button", { class: "btn cool", onclick: () => { fusing = true; sfx.ui(); draw(); } }, "Fuse"),
          sel === p.equipped ? h("span", { class: "chip" }, "Equipped") : h("button", { class: "btn hot", onclick: () => { update((q) => (q.equipped = sel)); sfx.ui(); onChange && onChange(); draw(); } }, "Equip"))),
      h("div", { class: "muted", style: "margin:4px 0 10px;" }, r.blurb),
      r.perk ? h("div", { class: "perk" }, h("b", {}, r.perk.name), " · ", r.perk.text) : "",   // ("" not null: append(null) prints "null")
      r.powers ? powerList(r, rk) : "",
      statBars(sel, sel === p.equipped ? null : p.equipped, rk, rank(p.equipped)));
    if (sel !== p.equipped) detail.append(h("div", { class: "muted", style: "font-size:12px;margin-top:6px" }, "Green/red numbers compare with your equipped racket."));
  };
  const draw = () => { drawBar(); drawGrid(); drawDetail(); };
  const owned = RACKETS.filter((r) => p.inv[r.id]).length;
  draw();
  return panel(host, `Loadout · ${owned}/${RACKETS.length} collected`, () => lobby.setRacket(profile().equipped), bar, h("div", { class: "loadout" }, detail, grid));
}

// ---------------------------------------------------------------- summon
// Full-screen summon page (owner: the old panel, organized, whole screen). Header: title, Rackets / Techniques tabs, what you
// own. Left: one card per ticket kind (what it is, how many you have, ×1 / ×10 / all). Right: the pity bar, the ticket shop and
// the drop rates. Rackets play the shrine cutscene (lobby.playSummon), techniques the scroll reveal.
const KINDS = {
  spin: { key: "spins", label: "Spin", item: "spin", lucky: false, text: "The standard racket summon. Any rarity." },
  lucky: { key: "lucky", label: "Lucky Spin", item: "lucky", lucky: true, text: "Always Rare or better." },
  daily: { key: "dspins", label: "Daily Spin", item: "daily", lucky: "daily", text: "Free from the daily claim. Always Uncommon or better." },
};
const rcol = (rar) => RARITY[rar].color;
export function openSummon(host, lobby, hud) {
  let section = "rackets";
  // a note that stays until its Dismiss button is pressed on this device (owner, 2026-12-15)
  const wrap = h("div", { class: "smpage" });
  const esc = (e) => { if (e.code === "Escape" && wrap.isConnected && wrap.style.display !== "none") api.close(); };
  const close = () => { wrap.remove(); removeEventListener("keydown", esc); };
  addEventListener("keydown", esc);
  const api = { close, wrap, body: wrap };
  const draw = () => {
    const p = profile();
    wrap.innerHTML = "";
    const have = (k) => (k === "scroll" ? p.scrolls || 0 : p[KINDS[k].key] || 0);
    const pullBtn = (k, n, label, cls = "") => {
      const hv = have(k), use = n === "all" ? hv : n;
      return h("button", { class: "sm-pull " + cls, disabled: !use || hv < use, onclick: () => (k === "scroll" ? goSkill(use) : go(k, use)) },
        h("b", {}, label), h("small", {}, n === "all" ? (hv ? `uses ${hv}` : "none left") : `uses ${n}`));
    };
    const ticket = (k, name, text, icon, btns) => h("div", { class: "sm-card" },
      h("div", { class: "sm-ic" }, item(icon, 56)),
      h("div", { class: "sm-mid" }, h("div", { class: "sm-name" }, name), h("div", { class: "sm-text" }, text),
        h("div", { class: "sm-have" }, "You have ", h("b", {}, String(have(k))))),
      h("div", { class: "sm-btns" }, ...btns));
    const cards = section === "skills"
      ? [ticket("scroll", "Technique Scroll", "Teaches a random technique. Duplicates turn into Yen.", "scroll", [pullBtn("scroll", 1, "×1"), pullBtn("scroll", 10, "×10"), pullBtn("scroll", "all", "All", "all")])]
      : [ticket("spin", "Spin", KINDS.spin.text, "spin", [pullBtn("spin", 1, "×1"), pullBtn("spin", 10, "×10"), pullBtn("spin", "all", "All", "all")]),
        ticket("lucky", "Lucky Spin", KINDS.lucky.text, "lucky", [pullBtn("lucky", 1, "×1"), pullBtn("lucky", 10, "×10"), pullBtn("lucky", "all", "All", "all")]),
        ticket("daily", "Daily Spin", KINDS.daily.text, "daily", [pullBtn("daily", 1, "×1"), pullBtn("daily", "all", "All", "all")])];
    // odds: the pity bar and the rate table side by side with what you can win
    const rates = section === "skills"
      ? h("table", { class: "sm-rates" }, h("tr", {}, h("th", {}, "Rarity"), h("th", {}, "Scroll")),
        ...Object.entries(SKILL_RATES).map(([r, w]) => h("tr", {}, h("td", {}, h("i", { style: `background:${rcol(r)}` }), RARITY[r].name), h("td", {}, w + "%"))))
      : h("table", { class: "sm-rates" }, h("tr", {}, h("th", {}, "Rarity"), h("th", {}, "Spin"), h("th", {}, "Lucky"), h("th", {}, "Daily")),
        ...RARITIES.map((r) => { if (r.singular) return h("tr", {}, h("td", {}, h("i", { style: `background:${r.color}` }), r.name), h("td", { colspan: 3 }, `1 in ${r.odds.toLocaleString("en-US")} (every spin, no pity)`));
          const t = (k) => RARITIES.reduce((a, x) => a + x[k], 0), pc = (k) => (r[k] ? (r[k] / t(k) * 100).toFixed(1) + "%" : "—");
          return h("tr", {}, h("td", {}, h("i", { style: `background:${r.color}` }), r.name), h("td", {}, pc("weight")), h("td", {}, pc("lucky")), h("td", {}, pc("daily"))); }));
    const pity = section === "skills" ? null : h("div", { class: "sm-pity" },
      h("div", { class: "sm-ph" }, h("span", {}, "Legendary guarantee"), h("b", {}, `${p.pity} / ${PITY}`)),
      h("div", { class: "sm-bar" }, h("i", { style: `width:${Math.min(100, p.pity / PITY * 100)}%` })),
      h("div", { class: "sm-note" }, `A Legendary racket or better within ${PITY - p.pity} more racket summons. Transcendent (0.8%) never comes from pity.`),
      h("div", { class: "sm-ph sm-count" }, h("span", {}, "Racket spins"), h("b", {}, (p.spinCount || 0).toLocaleString("en-US"))));
    const shop = buySpins(() => { draw(); hud && hud(); }, section === "skills" ? "skill" : "racket");
    const tab = (k, n) => h("button", { class: section === k ? "on" : "", onclick: () => { section = k; sfx.ui(); draw(); } }, n);
    const cnt = (icon, n, title) => h("span", { class: "sm-cnt", title }, item(icon, 24), h("b", {}, n));
    wrap.append(
      h("div", { class: "sm-head" },
        h("div", { class: "sm-title" }, iconEl("w_summon"), h("span", {}, "Summon")),
        h("div", { class: "sm-tabs" }, tab("rackets", "Rackets"), tab("skills", "Techniques")),
        h("div", { class: "sm-wallet" }, cnt("yen", p.yen.toLocaleString(), "Yen"), cnt("spin", p.spins || 0, "Spins"), cnt("lucky", p.lucky || 0, "Lucky Spins"),
          cnt("daily", p.dspins || 0, "Daily Spins"), cnt("scroll", p.scrolls || 0, "Technique Scrolls")),
        h("button", { class: "sm-x", title: "Close (Esc)", onclick: () => { sfx.ui(); api.close(); } }, "✕")),
      h("div", { class: "sm-body" },
        h("div", { class: "sm-col" }, h("div", { class: "sm-sec" }, section === "skills" ? "Technique summon" : "Racket summon"), ...cards,
          section === "skills" ? h("div", { class: "sm-note" }, SKILL.overclock.name + " is not in the pool: it is the Rally Pass's tier-30 reward. Equip techniques in the Loadout and use them with ", h("b", {}, keyName(binds().skill)), ".") : null),
        h("div", { class: "sm-col side" },
          pity,
          h("div", { class: "sm-box" }, h("div", { class: "sm-sec" }, "Get tickets"), shop),
          h("div", { class: "sm-box" }, h("div", { class: "sm-sec" }, "Drop rates"), rates))));
  };
  draw();
  host.append(wrap);

  function go(kind, n) {
    const K = KINDS[kind], results = [];
    update((p) => {
      p[K.key] = (p[K.key] || 0) - n;
      for (let i = 0; i < n; i++) {
        const r = summon(K.lucky, p.pity);
        p.spinCount = (p.spinCount || 0) + 1;   // racket spin counter (owner, 2026-12-11: starts at 0 for everyone on that day)
        if (r.id !== "cupidium") p.pity = RARITY[r.rarity].tier >= 4 ? 0 : p.pity + 1;   // Cupidium and pity never touch (owner, 2026-12-15): pity can't give it, pulling it keeps your count
        const isNew = !p.inv[r.id];
        p.inv[r.id] = (p.inv[r.id] || 0) + 1;
        // duplicates refund some Yen (and can be fused in the Loadout)
        const refund = isNew ? 0 : ([20, 40, 80, 160, 400, 1000, 2000, 4000][RARITY[r.rarity].tier] || 0);
        p.yen += refund;
        results.push({ r, isNew, refund });
      }
    });
    for (const x of results) if (RARITY[x.r.rarity].singular) announcePull(x.r.id);   // public chat tells everyone, once the cutscene is over
    questEvent("summon", n);
    hud && hud();
    wrap.style.display = "none";
    reveal(host, lobby, results, () => { pullsShown(); wrap.style.display = ""; lobby.endSummon(); draw(); hud && hud(); });
  }
  function goSkill(n) {
    const results = [];
    update((p) => {
      p.scrolls -= n; p.skills = p.skills || {};
      for (let i = 0; i < n; i++) {
        const sk = summonSkill(), isNew = !p.skills[sk.id];
        p.skills[sk.id] = (p.skills[sk.id] || 0) + 1;
        const refund = isNew ? 0 : SKILL_DUPE_YEN[sk.rarity];
        p.yen += refund;
        if (!p.skill) p.skill = sk.id;
        results.push({ sk, isNew, refund });
      }
    });
    questEvent("scroll", n);
    hud && hud();
    wrap.style.display = "none";
    revealSkills(host, results, () => { wrap.style.display = ""; draw(); hud && hud(); });
  }
  return api;
}

// the summary grid: identical rackets grouped (a Spin all can be hundreds), rarest first
function summaryGrid(results) {
  const by = new Map();
  for (const x of results) { const g = by.get(x.r.id) || { r: x.r, n: 0, isNew: false, refund: 0 }; g.n++; g.isNew ||= x.isNew; g.refund += x.refund; by.set(x.r.id, g); }
  const list = [...by.values()].sort((a, b) => RARITY[b.r.rarity].tier - RARITY[a.r.rarity].tier || b.n - a.n);
  const yen = results.reduce((a, x) => a + x.refund, 0);
  return [h("div", { class: "rgrid sumgrid" }, ...list.map(({ r, n, isNew }) => h("div", { class: "rcard" + (RARITY[r.rarity].prism ? " prism" : ""), style: `--rc:${RARITY[r.rarity].color}` },
    racketIcon(r), h("div", { class: "rn" }, r.name), n > 1 ? h("div", { class: "cnt" }, "×" + n) : null, isNew ? h("div", { class: "new" }, "New") : null))),
    yen ? h("div", { class: "muted", style: "margin-top:8px" }, "Duplicates: +", yenAmt(yen, 16)) : null];
}

function reveal(host, lobby, results, done) {
  let i = 0;
  const box = h("div", { class: "reveal" }); host.append(box); host.classList.add("cine");
  // Esc presses Skip all (owner, 2026-12-15); a single pull has no Skip all, so it skips the animation, and on the last card it
  // presses Continue / Done. Capture phase: the title screen's own Esc must not see it. A big-pull cutscene has no button: it plays on.
  const esc = (e) => {
    if (e.code !== "Escape") return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    const b = ["skipall", "skipanim", "go"].map((c) => box.querySelector("button." + c)).find(Boolean); b?.click();
  };
  addEventListener("keydown", esc, true);
  const finish = () => { removeEventListener("keydown", esc, true); box.remove(); host.classList.remove("cine"); done(); };
  // Singular / Cupidium pulls get their own convene (convene.js Event Horizon, cupidconvene.js One in a Cupidium) and it is never skipped (owner 2026-12-11: "if you press
  // 'skip all' then u still see the entire animation"): Skip all / the big-batch summary first play every one not shown yet
  const shownHz = new Set();
  const hzCard = (x) => ({ name: x.r.name.toUpperCase(), stats: statBars(x.r.id), badge: rarityBadge(x.r.rarity), sub: `${x.r.id === "cupidium" ? "Cupidium · " : ""}1 in ${RARITY[x.r.rarity].odds.toLocaleString("en-US")}`,
    status: x.isNew ? h("div", { class: "new big" }, "New racket") : h("div", { class: "muted" }, `Duplicate · +${x.refund} Yen · can be fused`) });
  const convene = (x) => { shownHz.add(x); lobby.endSummon(); box.innerHTML = ""; return (x.r.id === "cupidium" ? playCupidiumConvene : playHorizon)({ look: profile().look, racketId: x.r.id, card: hzCard(x) }); };
  const convenes = async () => { for (const x of results) if (RARITY[x.r.rarity].singular && !shownHz.has(x)) await convene(x); };
  const summary = async () => {
    await convenes();
    box.innerHTML = "";
    box.append(h("div", { class: "card", style: "max-width:680px;max-height:calc(100vh - 48px);overflow:auto" }, h("h2", {}, `Summon results · ${results.length}`),
      ...summaryGrid(results),
      h("div", { class: "row", style: "margin-top:12px" }, h("button", { class: "btn hot go", onclick: finish }, "Done"))));
  };
  // a big batch (Spin all): one cutscene for the best pull, then the summary
  if (results.length > 10) {
    const best = results.reduce((a, x) => (RARITY[x.r.rarity].tier > RARITY[a.r.rarity].tier ? x : a), results[0]);
    if (RARITY[best.r.rarity].singular) { summary(); return; }
    box.append(h("div", { class: "row", style: "position:absolute;bottom:24px;left:0;right:0" }, h("button", { class: "btn hot skipanim", onclick: () => { sfx.ui(); lobby.skipSummon(); } }, "Skip animation")));
    lobby.playSummon(best.r, () => { sfx.summon(RARITY[best.r.rarity].tier); lobby.endSummon(); summary(); });
    return;
  }
  const next = () => {
    if (i >= results.length) return results.length > 1 ? summary() : finish();
    const x = results[i++], { r, isNew, refund } = x;
    // a cutscene that could not load (false) falls back to the normal reveal card for this pull (shownHz already has it)
    if (RARITY[r.rarity].singular && !shownHz.has(x)) { convene(x).then((ok) => { if (ok === false) i--; next(); }); return; }
    box.innerHTML = "";
    const skip = results.length > 1 ? h("button", { class: "btn skipall", onclick: () => { lobby.endSummon(); summary(); } }, "Skip all") : null;
    const skipAnim = h("button", { class: "btn hot skipanim", onclick: () => { sfx.ui(); lobby.skipSummon(); } }, "Skip animation");
    box.append(h("div", { class: "row", style: "position:absolute;bottom:24px;left:0;right:0" }, skipAnim, skip));
    lobby.playSummon(r, () => {
      sfx.summon(RARITY[r.rarity].tier);
      box.innerHTML = "";
      box.append(h("div", { class: "revealcard" + (RARITY[r.rarity].prism ? " prism" : ""), style: `--rc:${RARITY[r.rarity].color}` },
        rarityBadge(r.rarity),
        h("div", { class: "dname" }, r.name), isNew ? h("div", { class: "new big" }, "New racket") : h("div", { class: "muted" }, `Duplicate · +${refund} Yen · can be fused`),
        statBars(r.id),
        h("div", { class: "row", style: "margin-top:12px" },
          h("button", { class: "btn hot go", onclick: next }, i < results.length ? `Next ${i}/${results.length}` : "Continue"),
          skip && i < results.length ? h("button", { class: "btn skipall", onclick: () => { lobby.endSummon(); summary(); } }, "Skip all") : null)));
    });
  };
  next();
}

// skill reveal: scroll cards flip open one by one (no 3D cutscene)
function revealSkills(host, results, done) {
  const box = h("div", { class: "reveal skreveal" }); host.append(box); host.classList.add("cine");
  const esc = (e) => { if (e.code !== "Escape") return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) finish(); };   // Esc = Done
  addEventListener("keydown", esc, true);
  const finish = () => { removeEventListener("keydown", esc, true); box.remove(); host.classList.remove("cine"); done(); };
  const by = new Map();
  for (const x of results) { const g = by.get(x.sk.id) || { ...x, n: 0, refund: 0 }; g.n++; g.refund += x.refund; g.isNew ||= x.isNew; by.set(x.sk.id, g); }
  const list = [...by.values()].sort((a, b) => RARITY[b.sk.rarity].tier - RARITY[a.sk.rarity].tier);
  const best = RARITY[list[0].sk.rarity].tier;
  sfx.summon(best);
  box.append(h("div", { class: "card", style: "max-width:720px" }, h("h2", {}, results.length > 1 ? `Techniques learned · ${results.length}` : "Technique learned"),
    h("div", { class: "skgrid" }, ...list.map((g, k) => h("div", { class: "skcardr", style: `--rc:${RARITY[g.sk.rarity].color};animation-delay:${k * 0.12}s` },
      skillGlyph(g.sk.id, 56), h("div", { class: "skn" }, g.sk.name), rarityBadge(g.sk.rarity),
      h("div", { class: "skd" }, g.sk.text), g.isNew ? h("div", { class: "new" }, "New") : h("div", { class: "muted", style: "font-size:12px" }, `Duplicate · +¥${g.refund}`), g.n > 1 ? h("div", { class: "cnt" }, "×" + g.n) : null))),
    h("div", { class: "row", style: "margin-top:14px" }, h("button", { class: "btn hot", onclick: finish }, "Done"))));
}

// ---------------------------------------------------------------- play
export function openPlay(host, start, extraTabs = []) {
  const p = profile();
  let size = 1, level = p.settings.bot ?? 0.3;
  if (level === 0.5) level = 0.3;   // an old saved Normal (0.5) -> today's Normal; 0.4 is now Hard, 0.85 Expert
  const seg = (opts, get, set) => {
    const s = h("div", { class: "seg" });
    const draw = () => { s.innerHTML = ""; for (const [n, v] of opts) s.append(h("button", { class: get() === v ? "on" : "", onclick: () => { set(v); sfx.ui(); draw(); } }, n)); };
    draw(); return s;
  };
  const note = h("div", { class: "muted", style: "font-size:13px;max-width:44ch" });
  const drawNote = () => (note.textContent = level >= 0.95 ? "Nightmare: every shot goes to the hardest spot to return from where you stand. Pays ×5 Yen (+¥200 per win)." : "");
  const casual = h("div", { class: "col", style: "align-items:flex-start;gap:12px" },
    h("div", { class: "lbl" }, "Mode"), seg([["1v1", 1], ["2v2", 2], ["3v3", 3]], () => size, (v) => (size = v)),
    h("div", { class: "lbl" }, "Bot skill"), seg([["Easy", 0.2], ["Normal", 0.3], ["Hard", 0.4], ["Expert", 0.85], ["Nightmare", 1]], () => level, (v) => { level = v; update((q) => (q.settings.bot = v)); drawNote(); }),
    note,
    h("div", { class: "row", style: "justify-content:flex-start;margin-top:6px" },
      h("button", { class: "btn start", style: "font-size:20px;padding:14px 34px", onclick: () => start({ type: "casual", size, level }) }, "Start"),
    ),
    // special modes (owner: "make the wall and endless buttons more noticeable"): two big colored cards with their best score
    h("div", { class: "lbl", style: "margin-top:10px" }, "Special modes"),
    h("div", { class: "modecards" },
      h("button", { class: "modecard wall", onclick: () => start({ type: "casual", size, level: 0.85, wall: true }) },
        h("div", { class: "mc-ico" }, "🧱"), h("div", { class: "mc-t" }, "vs The Wall"), h("div", { class: "mc-s" }, "One rally. It never misses. How long can you last?"),
        h("div", { class: "mc-best" }, `Best: ${p.stats.wallBest || 0} shots`)),
      h("button", { class: "modecard endless", onclick: () => start({ type: "casual", size: 1, level: 0.4, points: 9999, endless: true }) },
        h("div", { class: "mc-ico" }, "∞"), h("div", { class: "mc-t" }, "Endless"), h("div", { class: "mc-s" }, "Never ends. Mahoraga adapts to you until it's even. Menu to stop."),
        h("div", { class: "mc-best" }, `Best: ${p.stats.endlessBest || 0} points`))));
  drawNote();
  // ---- Bosses: special bots with their own technique, entrance and awakening (bosses.js). Beat one once to get its technique.
  const beat = p.bossBeat || {}, own = p.skills || {};
  // listed easiest to hardest (BOSS_ORDER, from the balance runs); a first clear leaves a Claim button for the rewards (bossrewards.js)
  const order = [...BOSS_ORDER, ...BOSS_IDS.filter((id) => !BOSS_ORDER.includes(id))].filter(bossLive);
  const bossList = h("div", { class: "bossgrid" });
  const bosses = h("div", { class: "col", style: "gap:8px;align-items:stretch" },
    h("div", { class: "bossorder" }, h("b", {}, "Easiest"), h("i"), h("span", {}, "ordered from easiest to hardest"), h("i"), h("b", {}, "Hardest")), bossList);
  const drawBosses = () => { bossList.innerHTML = ""; bossList.append(...order.map((id, rank) => {
    const B = BOSSES[id], S = SKILL[B.skill], n = beat[id] || 0, own = profile().skills || {}, claim = bossClaimable(id);
    // compact card: emblem, name, one line of facts (tier · Yen · reward), Fight. The blurb is the hover tooltip.
    const rw = S ? S.name : B.racketReward ? RACKET[B.racketReward]?.name : "";
    // owned = the technique, or (bosses without one, like Adam Smasher) the signature weapon, or the rewards were claimed
    const got = !claim && (S ? !!own[S.id] : B.racketReward ? !!(profile().inv || {})[B.racketReward] || !!(profile().bossClaimed || {})[id] : false);
    return h("div", { class: "bosscard" + (claim ? " claim" : ""), style: `--bc:${B.color}`, title: B.blurb },
      h("div", { class: "bk-emb" }, skillGlyph(S ? S.id : "splitter", 30), h("span", { class: "bk-rank" }, String(rank + 1))),
      h("div", { class: "bk-mid" },
        h("div", { class: "bk-name" + (B.name.length > 12 ? " long" : "") }, B.name, n ? h("span", { class: "bk-won" }, "✓") : null),
        h("div", { class: "bk-facts" }, `¥×${B.mult}`, B.racketReward && (profile().inv || {})[B.racketReward] ? h("span", { class: "bk-shards", title: `${B.name} Shards: every win against ${B.name} has a chance to drop one. ${SHARDS_FOR} make a duplicate ${RACKET[B.racketReward]?.name} (Fuse). Tactical Holograms VI gives one too.` }, " · ", shardIcon(id, 18), ` ${shardsOf(id)}/${SHARDS_FOR} shards`) : null),
        rw ? h("div", { class: "bk-rw" + (got ? " got" : "") }, (claim ? "★ Rewards ready: " : got ? "✓ " : "🔒 ") + rw) : null),
      claim ? h("button", { class: "btn hot bossbtn claimbtn", onclick: () => { sfx.ui(); claimBoss(id, drawBosses); } }, "Claim")
        : h("button", { class: "btn bossbtn", onclick: () => start({ type: "casual", size: 1, level: B.level, boss: id, bossPick: true }) }, "Fight"));
  })); };
  drawBosses();
  const tabs = [["Casual", casual], ["Bosses", bosses], ...extraTabs];
  const body = h("div", {});
  const bar = h("div", { class: "tabs" });
  const show = (k) => { body.innerHTML = ""; body.append(tabs[k][1]); bar.querySelectorAll("button").forEach((b, j) => b.classList.toggle("on", j === k)); };
  tabs.forEach(([n], k) => bar.append(h("button", { onclick: () => { sfx.ui(); show(k); } }, n)));
  const pn = panel(host, "Play", null, bar, body);
  show(0);
  return pn;
}

// ---------------------------------------------------------------- customize (character look)

export function openCustomize(host, lobby, onChange) {
  let look = normalizeLook(profile().look);
  const body = h("div", { class: "col", style: "gap:14px" });
  const commit = () => { update((p) => (p.look = { ...look })); lobby.setLook(look); onChange && onChange(); };
  const chips = (list, key) => h("div", { class: "chipsel" }, ...list.map(([id, label]) =>
    h("button", { class: "opt" + (look[key] === id ? " on" : ""), onclick: () => { look[key] = id; sfx.ui(); commit(); draw(); } }, label)));
  const swatches = (key, colors) => {
    const custom = h("input", { type: "color", value: look[key], title: "Any color", oninput: (e) => { look[key] = e.target.value; commit(); } });
    custom.addEventListener("change", draw);
    return h("div", { class: "swatches" }, ...colors.map((c) =>
      h("button", { class: "sw" + (look[key].toLowerCase() === c ? " on" : ""), style: `background:${c}`, title: c, onclick: () => { look[key] = c; sfx.ui(); commit(); draw(); } })), h("label", { class: "sw custom", title: "Pick any color" }, custom));
  };
  const row = (label, ...kids) => h("div", { class: "col", style: "gap:6px" }, h("div", { class: "lbl" }, label), ...kids);
  // categories like a character creator: body, face, hair, clothes, then Roblox-style accessory slots that all stack
  const tabs = {
    Body: () => [row("Skin tone", swatches("skin", SKIN_TONES)), row("Build", chips(BUILD, "build"))],
    Face: () => [row("Eyes", chips(EYES, "eyeStyle")), row("Eye color", swatches("eyes", EYE_COLORS)), row("Brows", chips(BROWS, "brows")),
      row("Mouth", chips(MOUTH, "mouth")), row("Face detail", chips(FACE, "face"))],
    Hair: () => [row("Style", chips(HAIR, "hair")), row("Hair color", swatches("hairColor", PALETTE))],
    Outfit: () => [row("Outfit", chips(OUTFIT, "outfit")), row("Main color", swatches("c1", PALETTE)), row("Trim / shorts color", swatches("c2", PALETTE))],
    Accessories: () => [row("Head", chips(HAT, "hat")), row("Eyewear", chips(EYEWEAR, "eyewear")), row("Neck", chips(NECK, "neck")), row("Wrists", chips(WRIST, "wrist")),
      row("Accessory color", swatches("hatColor", PALETTE)), row("Accent color", swatches("hatBand", PALETTE))],
  };
  let tab = "Body";
  const bar = h("div", { class: "tabs" });
  function draw() {
    bar.innerHTML = "";
    for (const t of Object.keys(tabs)) bar.append(h("button", { class: t === tab ? "on" : "", onclick: () => { tab = t; sfx.ui(); draw(); } }, t));
    body.innerHTML = "";
    body.append(...tabs[tab]());
  }
  draw();
  const tools = h("div", { class: "row", style: "justify-content:flex-start;margin-top:14px" },
    h("button", { class: "btn cool", onclick: () => { look = normalizeLook(randomLook()); sfx.summon(1); commit(); draw(); } }, "Randomize"),
    h("button", { class: "btn", onclick: () => { look = { ...DEFAULT_LOOK }; sfx.ui(); commit(); draw(); } }, "Reset"));
  lobby.closeup = true;
  const pn = panel(host, "Customize", () => { lobby.closeup = false; }, bar, body, tools,
    h("div", { class: "muted", style: "font-size:12px;margin-top:10px" }, "Your look is saved automatically and shows up in online matches too. The Team Scarf and the ring under your feet show your team color."));
  return pn;
}
