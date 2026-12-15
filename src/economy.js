import { item, yenAmt } from "./tickets.js";
// Yen and buying spins. Everything is stored in the local profile (save.js).
// (There is no separate Shop any more: spins are bought right in the Summon panel, see `buySpins`.)
import { h } from "./ui.js";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { recordMatch, passSummary } from "./pass.js";
import { RACKET, RARITY, jackpotMult } from "./rackets.js";
import { bossDef } from "./bosses.js";

export const PRICES = { spin: 250, spin10: 2250, lucky: 1200, scroll: 600, scroll10: 5400 };

// Bot difficulty multiplier for Yen (Easy / Normal / Hard / Expert / Nightmare = 0.2 / 0.3 / 0.4 / 0.85 / 1). Online matches pay ×1.5.
// Bosses pay their own multiplier (bosses.js `mult`).
export function difficultyMult(cfg) {
  if (cfg.type === "online") return { mult: 1.5, label: "Online" };
  if (cfg.wall) return { mult: 0.6, label: "The Wall" };   // practice: it never misses, it never smashes
  if (cfg.bosses?.length > 1) return { mult: Math.round(cfg.bosses.reduce((a, id) => a + bossDef(id).mult, 0) / cfg.bosses.length * 1.5 * 10) / 10, label: "Boss Brawl" };
  if (cfg.boss) { const B = bossDef(cfg.boss); return { mult: B.mult, label: B.name.charAt(0) + B.name.slice(1).toLowerCase() }; }
  const l = cfg.level ?? 0.3;
  if (l >= 0.95) return { mult: 5, label: "Nightmare" };
  if (l >= 0.85) return { mult: 2.5, label: "Expert" };
  if (l >= 0.4) return { mult: 1.6, label: "Hard" };
  if (l >= 0.3) return { mult: 1, label: "Normal" };
  return { mult: 0.6, label: "Easy" };
}

// every match pays, win or lose. Winning, and winning by more, is what pays: the score margin dominates and a
// shutout gets a bonus. Long rallies / smashes only add a little (they used to outweigh the margin, so a close
// 11-3 with long rallies paid more than an 11-0 against the same bot).
// owner (2026-12-06): "increase money earned": every match pays YEN_K x what it used to (The Wall too)
const YEN_K = 1.5;
// rackets that multiply the Yen of every match played with them (Penny Pincher: all stats 1, owner 2026-12-15)
export function payout(r, cfg) {
  const id = cfg.racket || profile().equipped, out = payoutBase(r, cfg);
  const k = id === "jackpot" ? jackpotMult((profile().ranks || {}).jackpot || 0) : 1;
  if (k === 1) return out;
  return { yen: out.yen * k, mult: Math.round(out.mult * k * 100) / 100, label: (out.mult !== 1 || out.label) ? `${out.label} · Jackpot` : "Jackpot" };
}
function payoutBase(r, cfg) {
  const mine = r.myPoints ?? 0, theirs = (r.score?.[0] ?? 0) + (r.score?.[1] ?? 0) - mine;
  let yen;
  if (cfg.wall) {   // The Wall: one rally; Yen grows faster the longer it lasts
    const n = r.stats.longest || 0;
    return { yen: Math.round((4 * n + 0.08 * n * n) * YEN_K), mult: 1, label: `${n}-shot rally` };
  }
  if (r.won) yen = 100 + Math.max(0, mine - theirs) * 12 + (theirs === 0 ? 60 : 0) + ((cfg.level ?? 0) >= 0.95 ? 200 : 0);   // Nightmare wins get a flat bonus on top
  else yen = 30 + mine * 5;
  yen += Math.min(10, r.stats.smashes) * 3 + Math.min(15, r.stats.longest);
  let { mult, label } = difficultyMult(cfg);
  // Virtual Crisis / Simulation modes (modes.js): modifier reward multiplier on top
  if (cfg.rewardK && cfg.rewardK !== 1) { mult = Math.round(mult * cfg.rewardK * 100) / 100; label += ` · ${cfg.rewardLabel || "modifiers"}`; }
  return { yen: Math.round(yen * mult * YEN_K), mult, label };
}

// the buy row inside the Summon panel. kind "racket": Spin / 10 spins / Lucky spin + the free Daily Spin ticket;
// kind "skill": Technique Scrolls.
export function buySpins(onBuy, kind = "racket") {
  const box = h("div", { class: "col", style: "gap:10px" });
  const draw = () => {
    const p = profile(), today = new Date().toISOString().slice(0, 10);
    box.innerHTML = "";
    const buy = (label, sub, cost, fn, icon) => h("button", { class: "btn shopitem", disabled: p.yen < cost, onclick: () => { update((q) => { q.yen -= cost; fn(q); }); sfx.summon(0); onBuy(); draw(); } },
      item(icon, 34, "si-item"), h("div", { class: "si-name" }, label), h("small", {}, sub), h("div", { class: "price" }, yenAmt(cost, 16)));
    // Buy max (owner's ask): as many as the Yen covers, in one go
    const withMax = (btn, cost, fn) => {
      const n = Math.floor(p.yen / cost);
      return h("div", { class: "shopcell" }, btn, h("button", { class: "btn sm shopmax", disabled: n < 2, title: n ? `${n} × for ${n * cost} Yen` : "",
        onclick: () => { update((q) => { const k = Math.floor(q.yen / cost); q.yen -= k * cost; for (let i = 0; i < k; i++) fn(q); }); sfx.summon(1); onBuy(); draw(); } },
        n >= 2 ? `Buy max ×${n}` : "Buy max"));
    };
    box.append(h("div", { class: "qhead" }, h("span", { class: "lbl" }, kind === "skill" ? "Buy scrolls" : "Buy spins"), h("span", { class: "chip yen" }, yenAmt(p.yen, 18))));
    if (kind === "skill") {
      box.append(h("div", { class: "shopgrid" },
        buy("Technique Scroll", "1 skill summon", PRICES.scroll, (q) => (q.scrolls = (q.scrolls || 0) + 1), "scroll"),
        buy("10 scrolls", "10% off", PRICES.scroll10, (q) => (q.scrolls = (q.scrolls || 0) + 10), "scroll")));
      return;
    }
    box.append(
      h("div", { class: "shopgrid" },
        buy("Spin", "1 summon", PRICES.spin, (q) => q.spins++, "spin"),
        withMax(buy("10 spins", "10% off", PRICES.spin10, (q) => (q.spins += 10), "spin"), PRICES.spin10, (q) => (q.spins += 10)),
        withMax(buy("Lucky spin", "Rare or better", PRICES.lucky, (q) => q.lucky++, "lucky"), PRICES.lucky, (q) => q.lucky++)),
      p.daily === today
        ? h("div", { class: "muted" }, "Daily Spin claimed · back tomorrow")
        : h("button", { class: "btn hot dailybtn", style: "align-self:flex-start", onclick: () => { update((q) => { q.daily = today; q.dspins = (q.dspins || 0) + 1; }); sfx.summon(1); onBuy(); draw(); } },
          item("daily", 26), "Claim free Daily Spin"));
  };
  draw();
  box.redraw = draw;
  return box;
}

export function matchRewards(r, cfg) {
  if (r.aborted) return null;
  const { yen, mult, label } = payout(r, cfg);
  update((p) => { p.yen += yen; });
  const mine = r.myPoints ?? 0, theirs = (r.score?.[0] ?? 0) + (r.score?.[1] ?? 0) - mine;
  const res = recordMatch({
    won: !!r.won, level: cfg.type === "online" ? null : cfg.wall ? 0.3 : cfg.level ?? 0.3, online: cfg.type === "online", size: cfg.size || 1,
    hits: r.stats.hits, smashes: r.stats.smashes, longest: r.stats.longest, myPoints: mine, margin: mine - theirs, wall: !!cfg.wall,
    perfects: r.stats.perfects || 0, swerves: r.stats.swerves || 0, skills: r.stats.skills || 0, dashes: r.stats.dashes || 0, boss: !!cfg.boss,
    rarity: RARITY[(RACKET[cfg.racket || profile().equipped] || RACKET.practice).rarity].tier, xpK: cfg.rewardK || 1,
  });
  const el = h("div", { class: "endreward" },
    h("div", {}, h("b", {}, "+", yenAmt(yen, 22)), "earned", mult !== 1 ? h("span", { class: "chip mult" }, `${label} ×${mult}`) : null),
    passSummary(res));
  el.yen = yen;   // (the Simulation end screen shows it as an item tile)
  return el;
}
