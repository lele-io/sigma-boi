// Simulation modes (owner's ask, inspired by Wuthering Waves' endgame modes and AOT:R's mission modifiers). All offline vs bots /
// bosses; their state lives in profile.sim and resets with every Rally Pass season (weekKey = passKey):
//   Virtual Crisis    pick an opponent + stack modifiers (MODS): harder ones raise Yen / XP and the weekly Crisis score, easier ones
//                     lower them. Also on Play → Challenge.
//   Tactical Holograms  every boss at six difficulties (HOLO), first clear of each pays once (permanent).
//   Thousand Gates    a weekly roguelike run: 15 floors of short matches, pick 1 of 3 blessings after every floor, 2 lives.
//   Endstate Gauntlet  the bosses back to back, getting stronger every round; a racket / technique used in one round can't be
//                     used again in the same run. Weekly best + round rewards.
//   Wasteland Rush    2 minutes on the clock: score from points, hits, smashes, PERFECTs and the longest rally (rushScore).
//   Tactical Simulacra  six weekly objectives (SIMU pool), each a match with a goal.
//   Neon Jackpot      the pass event (themed after the current Rally Pass: Edgerunners = cyberpunk): daily tasks pay chips,
//                     chips spin Lollo-style wheels (WHEELS). Internally still "camp" / stamps.
// Hooks into the match: applyCfgMods (main.startMatch) turns a cfg into player multipliers (Player.mul), start score, pace,
// markers; simResult (main.endScreen) records the result and returns the end-screen box.
import { lazy, reloadIfNew } from "./lazy.js";
import { FLAGS } from "./flags.js";
import { h } from "./ui.js";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { PASS_THEMES, curTheme, state, grant, weekStart, dayKey, untilText, passKey, passEnd, rewardArt, rewardName, XP_PER_TIER, goldXp, PASS_XP_K } from "./pass.js";
import { BOSSES, BOSS_ORDER, bossDef, bossLive } from "./bosses.js";
import { RACKET, RARITY } from "./rackets.js";
import { SKILL, skillGlyph } from "./skills.js";
import { bossPic } from "./portrait.js";
import { racketIcon } from "./screens.js";
import { iconEl } from "./icons.js";
import { showRewards } from "./bossrewards.js";
import { usMap } from "./sbr/usmap.js";
import "./modes.css";
import "./simwu.css";

// every Simulation event resets with the Rally Pass season (owner: events are per battle pass, not weekly); the name stays
const weekKey = () => passKey();
const LEVELS = [["Normal", 0.3], ["Hard", 0.4], ["Expert", 0.85], ["Nightmare", 1]];
const nextLevel = (l) => (l < 0.3 ? 0.3 : l < 0.4 ? 0.4 : l < 0.85 ? 0.85 : 1);
const liveBosses = () => BOSS_ORDER.filter((id) => BOSSES[id] && bossLive(id) && !BOSSES[id].titans);
const mergeMul = (a, b) => { const o = { ...(a || {}) }; for (const k in b) o[k] = (o[k] || 1) * b[k]; return o; };
// pass XP outside matches (Simulation rewards)
function addXp(p, xp) { if (p.pass) p.pass.xp += goldXp(p, xp); }   // Gold track: +25% XP
function giveAll(p, r) { if (r.tok) state(); grant(p, r); if (r.xp) addXp(p, r.xp); }   // (grant pays tokens too)
const rwText = (r) => [rewardName(r), r.xp && `${r.xp} pass XP`, r.tok && `${r.tok} tokens`].filter(Boolean).join(" + ");

// ================================================================ Virtual Crisis modifiers
// k: reward change (+0.25 = +25% Yen / XP and 25 Crisis points; negative = easier, pays less)
export const MODS = [
  { id: "elite", name: "Elite Opponents", k: 0.25, text: "Bots play one tier harder." },
  { id: "jugger", name: "Juggernaut", k: 0.3, text: "Opponents run, reach and hit 15% harder." },
  { id: "heavy", name: "Heavy Feet", k: 0.2, text: "You run 15% slower." },
  { id: "short", name: "Short Arm", k: 0.2, text: "Your reach is 15% shorter." },
  { id: "sealed", name: "Sealed", k: 0.2, text: "No technique." },
  { id: "dormant", name: "Dormant", k: 0.15, text: "No awakening." },
  { id: "blind", name: "Blind Spot", k: 0.25, text: "No shuttle ground marker, no landing marker." },
  { id: "rapid", name: "Overclocked Court", k: 0.2, text: "The whole game runs 15% faster." },
  { id: "deficit", name: "Deficit", k: 0.3, text: "Opponents start with 4 points." },
  { id: "outnumbered", name: "Outnumbered", k: 0.4, text: "One more opponent on their side." },
  { id: "frenzy", name: "Frenzy", k: 0.2, text: "Enemy techniques recharge twice as fast." },
  { id: "feather", name: "Featherweight", k: -0.15, text: "You run 15% faster." },
  { id: "long", name: "Long Arm", k: -0.2, text: "20% more reach." },
  { id: "head", name: "Head Start", k: -0.2, text: "You start with 3 points." },
  { id: "slow", name: "Slow Court", k: -0.2, text: "The whole game runs 15% slower." },
  { id: "hawk", name: "Hawk Eye", k: -0.1, text: "See where every enemy shot lands." },
];
export const MOD = Object.fromEntries(MODS.map((m) => [m.id, m]));
export const crisisK = (mods) => Math.max(0.2, 1 + (mods || []).reduce((a, id) => a + (MOD[id]?.k || 0), 0));
export const crisisScore = (mods, foe) => Math.round(((mods || []).reduce((a, id) => a + Math.max(0, MOD[id]?.k || 0), 0) * 100) * (foe === "boss" ? 1.5 : 1));

// main.startMatch: cfg -> player multipliers etc. (mutates players + cfg)
export function applyCfgMods(players, cfg) {
  const me = players.find((q) => q.kind === "local"), foes = () => players.filter((q) => q.team !== (me?.team ?? 0));
  const mods = new Set(cfg.mods || []);
  let start = cfg.startScore ? [...cfg.startScore] : [0, 0];
  if (me) {
    if (cfg.myMul) me.mul = mergeMul(me.mul, cfg.myMul);
    if (cfg.startAwk) me.awk = cfg.startAwk;
  }
  if (cfg.foeMul) for (const q of foes()) q.mul = mergeMul(q.mul, cfg.foeMul);
  if (mods.has("outnumbered")) players.push({ ...players.find((q) => q.team === 1 && !q.boss && q.kind === "bot") || { team: 1, kind: "bot", racket: "storm", look: null },
    id: "bx" + players.length, name: "Reinforcement", team: 1, kind: "bot", level: Math.max(0.4, cfg.level ?? 0.4), boss: undefined, omni: undefined, skill: "" });
  if (mods.has("elite")) for (const q of foes()) if (q.kind === "bot" && !q.boss) q.level = nextLevel(q.level ?? 0.3);
  if (mods.has("jugger")) for (const q of foes()) q.mul = mergeMul(q.mul, { move: 1.15, reach: 1.15, shot: 1.15 });
  if (mods.has("frenzy")) for (const q of foes()) q.mul = mergeMul(q.mul, { cd: 0.5 });
  if (me) {
    if (mods.has("heavy")) me.mul = mergeMul(me.mul, { move: 0.85 });
    if (mods.has("short")) me.mul = mergeMul(me.mul, { reach: 0.85 });
    if (mods.has("feather")) me.mul = mergeMul(me.mul, { move: 1.15 });
    if (mods.has("long")) me.mul = mergeMul(me.mul, { reach: 1.2 });
    if (mods.has("sealed")) me.skill = "";
    if (mods.has("dormant")) me.noAwaken = true;
  }
  if (mods.has("deficit")) start[1] += 4;
  if (mods.has("head")) start[0] += 3;
  if (mods.has("blind")) cfg.noMarker = true;
  if (mods.has("hawk")) cfg.hawkEye = true;
  if (mods.has("rapid")) cfg.paceK = (cfg.paceK || 1) * 1.15;
  if (mods.has("slow")) cfg.paceK = (cfg.paceK || 1) * 0.85;
  if (start[0] || start[1]) cfg.startScore = start;
  if (mods.size) { cfg.rewardK = (cfg.rewardK || 1) * crisisK([...mods]); cfg.rewardLabel = `${mods.size} modifier${mods.size > 1 ? "s" : ""}`; }
}

// ================================================================ state
function sim(p) {
  const w = weekKey();
  p.sim = p.sim || {};
  const S = p.sim;
  S.holo = S.holo || {};
  if (!S.crisis || S.crisis.week !== w) S.crisis = { week: w, best: 0, got: [] };
  if (!S.gate || S.gate.week !== w) S.gate = { week: w, run: null, best: 0, got: [] };
  if (!S.end || S.end.week !== w) S.end = { week: w, run: null, best: 0, got: [] };
  if (S.end.run && S.end.run.idx == null) S.end.run = null;   // a run from the old one-boss-per-round gauntlet
  if (!S.rush || S.rush.week !== w) S.rush = { week: w, best: 0, got: [] };
  if (!S.tower || S.tower.week !== w) S.tower = { week: w, run: null, best: 0, got: [] };
  if (!S.moon || S.moon.week !== w) S.moon = { week: w, best: 0, got: [] };
  if (!S.sbr || S.sbr.week !== w) S.sbr = { week: w, best: Array(9).fill(0), gp: 0, got: [] }; while (S.sbr.best.length < 9) S.sbr.best.push(0);   // best = best place per stage (0 = not raced), gp = in the Grand Prix
  if (!S.dust || S.dust.week !== w) S.dust = { week: w, best: 0, got: [] };
  if (!S.simu || S.simu.week !== w) S.simu = { week: w, done: {}, got: {}, all: false };
  if (!S.camp || S.camp.week !== w) S.camp = { week: w, day: "", tasks: [], stamps: 1, wheel: 0, w: 0, taken: [], log: [] };
  const C = S.camp, d = dayKey();
  if (C.w == null) { C.w = 0; C.taken = []; }
  if (C.day !== d) { C.day = d; C.tasks = pickTasks(d); C.login = false; }
  return S;
}
export function simState() { let S; update((p) => { S = sim(p); }); return S; }

// ================================================================ Tactical Holograms: every boss at six difficulties
export const HOLO = [
  // (owner: "this is supposed to be hard": level I is the boss at full strength, first to 11; every level adds a big jump)
  { n: "I", level: 0.85, mul: 1, pts: 11, r: { yen: 500 } },
  { n: "II", level: 1, mul: 1.12, pts: 11, r: { yen: 800, spins: 1 } },
  { n: "III", level: 1, mul: 1.25, pts: 11, r: { yen: 1000, scrolls: 1 } },
  { n: "IV", level: 1, mul: 1.4, pts: 11, r: { yen: 1500, lucky: 1 } },
  { n: "V", level: 1, mul: 1.55, pts: 11, r: { yen: 2000, scrolls: 2 } },
  { n: "VI", level: 1, mul: 1.75, pts: 11, r: { lucky: 2, scrolls: 2, yen: 3000 } },
];
// level VI also pays a copy of the boss's signature weapon (a Fuse duplicate; refights pay shards, bossrewards.js)
// Synchronization (like WuWa's Tactical Hologram: Synchronization, owner's ask): clearing a difficulty on ANY boss opens that
// difficulty on every other boss, so you can start a new boss at the highest level you've beaten anywhere (+1 on its own track)
const holoTop = (S) => Math.max(-1, ...Object.values(S.holo || {}).map((v) => v ?? -1));
const holoOpen = (S, id) => Math.min(HOLO.length - 1, Math.max((S.holo[id] ?? -1) + 1, holoTop(S)));
const holoReward = (id, i) => (i === HOLO.length - 1 && BOSSES[id]?.racketReward && RACKET[BOSSES[id].racketReward] ? { ...HOLO[i].r, racket: BOSSES[id].racketReward } : HOLO[i].r);
const holoCfg = (id, i) => ({ type: "casual", size: 1, level: HOLO[i].level, boss: id, points: HOLO[i].pts, foeMul: { move: HOLO[i].mul, reach: HOLO[i].mul, shot: HOLO[i].mul, cd: 1 / HOLO[i].mul },
  sim: { mode: "holo", boss: id, lv: i }, rewardK: 1 + i * 0.15, rewardLabel: `Hologram ${HOLO[i].n}` });

// ================================================================ Thousand Gates: weekly roguelike run
export const GATE_FLOORS = 15;
// The boss floor's pick is rolled ONCE per run and kept on the run (`run.gb[floor]`): it used to re-roll on every call, so the
// "Next Gate" preview showed one boss and the match started another (owner, 2026-12-12).
const gateFoe = (f, run) => {   // floor 1..15: bots, a boss every 5th floor, everything scales up
  const bosses = liveBosses().filter((id) => id !== "founder");   // (owner, 2026-12-11) no Founding Titan in the Thousand Gates
  if (f % 5 === 0) {
    const gb = run ? (run.gb ||= {}) : {};
    if (!gb[f] || !bosses.includes(gb[f])) gb[f] = bosses[Math.min(bosses.length - 1, Math.floor((f / 5 - 1) * bosses.length / 3 + Math.random() * 3))];
    return { boss: gb[f], level: f >= 15 ? 1 : 0.85 };
  }
  return { level: f <= 2 ? 0.4 : f <= 6 ? 0.85 : 1 };   // owner: bots get harder floor by floor (Hard -> Expert -> Nightmare + growing stats)
};
export const BLESS = [
  { id: "soles", name: "Swift Soles", text: "+10% running speed", mul: { move: 1.1 } },
  { id: "reach", name: "Long Shadow", text: "+10% reach", mul: { reach: 1.1 } },
  { id: "power", name: "Heavy Hitter", text: "+8% shot speed", mul: { shot: 1.08 } },
  { id: "spring", name: "Spring Step", text: "+12% jump", mul: { jump: 1.12 } },
  { id: "charge", name: "Quick Charge", text: "Charge 15% faster", mul: { chargeTime: 0.85 } },
  { id: "coil", name: "Dash Coil", text: "Dash recharges 20% sooner", mul: { dashCd: 0.8 } },
  { id: "flow", name: "Technique Flow", text: "Technique recharges 20% sooner", mul: { cd: 0.8 } },
  { id: "awake", name: "Dream Spark", text: "Start every floor with +35% awakening" },
  { id: "lead", name: "Opening Gambit", text: "Start every floor 1 point ahead" },
  { id: "life", name: "Second Wind", text: "+1 life" },
  { id: "gold", name: "Gilded Dream", text: "+25% Yen from this run" },
  // more sigils (owner: WuWa-style variety): tiers (t 1 blue / 2 purple / 3 gold, gold ones are rarer in the offers), trade-offs,
  // hexes that weaken the gate's guardian (`foe` = multipliers on the foe), insight and tempo sigils that change the match itself
  { id: "gale", name: "Gale Stride", t: 2, text: "+15% running speed, dash recharges 10% sooner", mul: { move: 1.15, dashCd: 0.9 } },
  { id: "titanarm", name: "Titan's Arm", t: 2, text: "+15% reach, but 5% slower on your feet", mul: { reach: 1.15, move: 0.95 } },
  { id: "glass", name: "Glass Cannon", t: 2, text: "+16% shot speed, but 8% less reach", mul: { shot: 1.16, reach: 0.92 } },
  { id: "feather", name: "Featherfall", t: 1, text: "+20% jump and +5% speed", mul: { jump: 1.2, move: 1.05 } },
  { id: "core", name: "Overclocked Core", t: 2, text: "Technique recharges 30% sooner, but charging takes 10% longer", mul: { cd: 0.7, chargeTime: 1.1 } },
  { id: "harmony", name: "Resonant Harmony", t: 3, text: "+6% to every stat", mul: { move: 1.06, reach: 1.06, shot: 1.06, jump: 1.06, chargeTime: 0.94, dashCd: 0.94, cd: 0.94 } },
  { id: "keen", name: "Keen Edge", t: 1, text: "Charge 10% faster and +4% shot speed", mul: { chargeTime: 0.9, shot: 1.04 } },
  { id: "hexslow", name: "Hex of Lead", t: 2, text: "The guardian runs 8% slower", foe: { move: 0.92 } },
  { id: "hexdull", name: "Hex of Dulling", t: 2, text: "The guardian's shots fly 8% slower", foe: { shot: 0.92 } },
  { id: "hexshort", name: "Hex of the Short Arm", t: 2, text: "The guardian has 8% less reach", foe: { reach: 0.92 } },
  { id: "hexseal", name: "Seal of Silence", t: 3, text: "The guardian's technique recharges 40% slower and it runs 5% slower", foe: { cd: 1.4, move: 0.95 } },
  { id: "eye", name: "Hawk's Insight", t: 3, text: "See where every enemy shot lands, not just smashes" },
  { id: "tempo", name: "Slow Tempo", t: 1, text: "The whole match plays 8% slower: more time to read every shot" },
  { id: "burst", name: "Full Burst", t: 3, text: "Start every floor with a full awakening bar, but 5% slower", mul: { move: 0.95 } },
  { id: "spark2", name: "Kindled Spark", t: 1, text: "Start every floor with +20% awakening and +4% reach", mul: { reach: 1.04 } },
  { id: "gamble", name: "Gambler's Oath", t: 3, text: "+50% Yen from this run, but the guardian gets +5% to its stats", foe: { move: 1.05, reach: 1.05, shot: 1.05 } },
  { id: "ward", name: "Warding Charm", t: 2, text: "Start every floor 1 point ahead, but 4% less reach", mul: { reach: 0.96 } },
  { id: "phoenix", name: "Phoenix Feather", t: 3, text: "+1 life and +5% running speed", mul: { move: 1.05 } },
];
const BL = Object.fromEntries(BLESS.map((b) => [b.id, b]));
const GATE_RW = { 5: { scrolls: 1, yen: 800 }, 10: { lucky: 1, scrolls: 1 }, 15: { lucky: 2, scrolls: 2, yen: 2000 } };
function gateCfg(run) {
  const f = run.floor, foe = gateFoe(f, run), mul = {}, cnt = (id) => run.bless.filter((b) => b === id).length;
  for (const b of run.bless) if (BL[b]?.mul) Object.assign(mul, mergeMul(mul, BL[b].mul));
  // bots: +3% stats every floor from floor 2 (floor 14 = +39%). Bosses: the old +3% per floor past 5, and every boss except
  // Adam Smasher gets 6% on top (owner: bosses slightly harder, Adam Smasher stays as he was)
  const grow = foe.boss ? (1 + Math.max(0, f - 5) * 0.03) * (foe.boss === "ironclad" ? 1 : 1.06) : 1 + (f - 1) * 0.03;
  let fm = { move: grow, reach: grow, shot: grow };
  for (const b of run.bless) if (BL[b]?.foe) fm = mergeMul(fm, BL[b].foe);   // hexes (and the Gambler's Oath)
  const lead = cnt("lead") + cnt("ward");
  return { type: "casual", size: 1, level: foe.level, boss: foe.boss, points: 5, myMul: mul,
    startAwk: Math.min(1, cnt("awake") * 0.35 + cnt("spark2") * 0.2 + (cnt("burst") ? 1 : 0)), startScore: lead ? [lead, 0] : undefined,
    hawkEye: cnt("eye") > 0, paceK: cnt("tempo") ? Math.pow(0.92, cnt("tempo")) : undefined,
    foeMul: fm, sim: { mode: "gate", floor: f }, rewardK: 1 + cnt("gold") * 0.25 + cnt("gamble") * 0.5, rewardLabel: `Gate ${f}` };
}
// 3 different sigils; gold (t 3) ones turn up about half as often as the rest
const pick3 = () => {
  const out = [], pool = [...BLESS];
  while (out.length < 3 && pool.length) {
    const w = pool.map((b) => (b.t === 3 ? 0.5 : 1)), tot = w.reduce((a, x) => a + x, 0);
    let r = Math.random() * tot, i = 0; while ((r -= w[i]) > 0) i++;
    out.push(pool.splice(Math.min(i, pool.length - 1), 1)[0].id);
  }
  return out;
};

// ================================================================ Endstate Matrix (like WuWa's Matrix): a weekly rotation of
// MATRIX_N bosses. A round = all of them back to back; every round they come back stronger (×MATRIX_STEP stats per round, a
// Nightmare brain from round 3). A racket / technique used in a fight is locked until the round ends. One loss ends the run.
// Weekly best = bosses beaten in one run.
const endBosses = () => liveBosses().filter((id) => !BOSSES[id].behind);
export const MATRIX_N = 5, MATRIX_ROUNDS = 6, MATRIX_STEP = 0.15;   // +15% stats per round (owner: bigger jumps)
export function matrixWeek() {
  const rnd = seeded("matrix" + weekKey()), pool = endBosses();
  const pick = pool.map((id) => [rnd(), id]).sort((a, b) => a[0] - b[0]).slice(0, Math.min(MATRIX_N, pool.length)).map(([, id]) => id);
  return pick.sort((a, b) => BOSS_ORDER.indexOf(a) - BOSS_ORDER.indexOf(b));   // easiest first inside a round
}
export const matK = (round) => 1 + (round - 1) * MATRIX_STEP;
const END_RW = { 5: { scrolls: 1, yen: 800 }, 10: { lucky: 1, yen: 1000 }, 15: { lucky: 1, scrolls: 2 }, 20: { lucky: 2 }, 30: { lucky: 3, scrolls: 3 } };
// what the Endstate Matrix accepts (owner): Legendary, Mythical, Transcendent, or a boss item (boss weapons / boss techniques)
const MATRIX_MIN = 4;   // RARITY tier of Legendary
export const matrixRacket = (k) => { const r = RACKET[k]; return !!r && (RARITY[r.rarity].tier >= MATRIX_MIN || (r.exclusive && r.exclusive !== "pass")); };
export const matrixSkill = (k) => { const S = SKILL[k]; return !!S && (RARITY[S.rarity].tier >= MATRIX_MIN || !!S.boss); };
function endCfg(run, racket, skill) {
  const list = matrixWeek(), id = list[run.idx], k = matK(run.round);
  return { type: "casual", size: 1, level: run.round >= 2 ? 1 : BOSSES[id].level, boss: id, points: 7, racket, skill, foeMul: { move: k, reach: k, shot: k, cd: 1 / k },
    sim: { mode: "end", round: run.round, idx: run.idx, racket, skill }, rewardK: k, rewardLabel: `Matrix ${run.round}-${run.idx + 1}` };
}

// ================================================================ Wasteland Rush: score attack on the clock
export const RUSH_T = 120;
const RUSH_RW = [[1500, { yen: 600 }], [3000, { spins: 2 }], [5000, { scrolls: 1, yen: 800 }], [7500, { lucky: 1 }], [10000, { lucky: 1, scrolls: 2 }]];
const RUSH_K = { 0.4: 1, 0.85: 1.5, 1: 2 };
export function rushScore(r, level) {
  const s = r.stats || {}, mine = r.myPoints ?? 0, theirs = (r.score?.[0] ?? 0) + (r.score?.[1] ?? 0) - mine;
  const raw = mine * 120 + (s.hits || 0) * 6 + (s.smashes || 0) * 35 + (s.perfects || 0) * 25 + (s.longest || 0) * 15 + (s.swerves || 0) * 10 - theirs * 40;
  return Math.max(0, Math.round(raw * (RUSH_K[level] || 1)));
}

// ================================================================ Tactical Simulacra: weekly objectives
const SIMU_POOL = [
  { id: "perf", text: "Win vs a Hard bot with 6+ PERFECT hits", cfg: { size: 1, level: 0.4 }, ok: (r) => r.won && r.stats.perfects >= 6 },
  { id: "notech", text: "Beat an Expert bot without using your technique", cfg: { size: 1, level: 0.85 }, ok: (r) => r.won && !r.stats.skills },
  { id: "smash", text: "Land 8 smashes in a win vs a Normal bot", cfg: { size: 1, level: 0.3 }, ok: (r) => r.won && r.stats.smashes >= 8 },
  { id: "fast", text: "Beat a Hard bot in under 3 minutes of play", cfg: { size: 1, level: 0.4 }, ok: (r) => r.won && r.stats.dur <= 180 },
  { id: "rally", text: "Reach a 20-shot rally vs The Wall", cfg: { size: 1, level: 0.85, wall: true }, ok: (r) => (r.stats.longest || 0) >= 20 },
  { id: "frieza", text: "Beat Frieza conceding 5 points or fewer", cfg: { size: 1, level: 1, boss: "frieza" }, ok: (r) => r.won && (r.score[1] <= 5) },
  { id: "team", text: "Win a 2v2 vs Expert bots", cfg: { size: 2, level: 0.85 }, ok: (r) => r.won },
  { id: "night5", text: "Beat a Nightmare bot, first to 5", cfg: { size: 1, level: 1, points: 5 }, ok: (r) => r.won },
  { id: "swerve", text: "Swerve 5 shots in a win vs a Hard bot", cfg: { size: 1, level: 0.4 }, ok: (r) => r.won && r.stats.swerves >= 5 },
  { id: "streak", text: "Score 6 points in a row vs an Expert bot", cfg: { size: 1, level: 0.85 }, ok: (r) => (r.stats.streak || 0) >= 6 },
  { id: "nodash", text: "Beat a Normal bot without dashing", cfg: { size: 1, level: 0.3 }, ok: (r) => r.won && !r.stats.dashes },
  { id: "heavy", text: "Beat Dio with Heavy Feet on", cfg: { size: 1, level: 0.85, boss: "dio", mods: ["heavy"] }, ok: (r) => r.won },
  { id: "blind", text: "Beat an Expert bot with Blind Spot on", cfg: { size: 1, level: 0.85, mods: ["blind"] }, ok: (r) => r.won },
  { id: "shut", text: "Win vs a Hard bot conceding 2 points or fewer", cfg: { size: 1, level: 0.4 }, ok: (r) => r.won && r.score[1] <= 2 },
];
const SIMU_RW = { yen: 400, xp: 90, tok: 15 }, SIMU_ALL = { lucky: 1, scrolls: 1 };
function seeded(seed) { let s = 2166136261; for (const c of seed) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 >>> 0) / 4294967296); }
export function simuWeek() { const rnd = seeded("simu" + weekKey()); return SIMU_POOL.map((o) => [rnd(), o]).sort((a, b) => a[0] - b[0]).slice(0, 6).map(([, o]) => o).filter((o) => !o.cfg.boss || bossLive(o.cfg.boss)); }

// ================================================================ Stamp Campaign (daily tasks -> stamps -> prize wheel)
const TASKS = [
  { id: "play2", text: "Play 2 matches", n: 2, st: 1, inc: () => 1 },
  { id: "win1", text: "Win a match", n: 1, st: 1, inc: (r) => (r.won ? 1 : 0) },
  { id: "smash6", text: "Land 6 smashes", n: 6, st: 1, inc: (r) => r.stats.smashes || 0 },
  { id: "perf5", text: "Land 5 PERFECT hits", n: 5, st: 1, inc: (r) => r.stats.perfects || 0 },
  { id: "sim1", text: "Play a Simulation mode", n: 1, st: 2, inc: (r, cfg) => (cfg.sim || cfg.mods?.length ? 1 : 0) },
  { id: "boss1", text: "Beat a boss", n: 1, st: 2, inc: (r, cfg) => (r.won && (cfg.boss || cfg.bosses) ? 1 : 0) },
  { id: "rally15", text: "Reach a 15-shot rally", n: 15, st: 1, max: true, inc: (r) => r.stats.longest || 0 },
  { id: "tech3", text: "Use your technique 3 times", n: 3, st: 1, inc: (r) => r.stats.skills || 0 },
];
const TK = Object.fromEntries(TASKS.map((t) => [t.id, t]));
function pickTasks(d) { const rnd = seeded("camp" + d); return TASKS.map((t) => [rnd(), t]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, t]) => ({ id: t.id, n: 0, done: false, got: false })); }
// Lollo Campaign wheels (WuWa): every chip spins the current wheel; a prize you land on is greyed out and can't come up again.
// Slot 0 is the wheel's GRAND prize: landing on it pays it plus every prize still on the wheel and unlocks the next wheel.
// After the last wheel the Encore wheel (ENCORE, weighted, nothing greys out) takes the leftover chips.
export const WHEELS = [
  [{ lucky: 3 }, { yen: 300 }, { yen: 500 }, { spins: 1 }, { xp: 120 }, { tok: 20 }, { dspins: 1 }, { yen: 800 }],
  [{ lucky: 4 }, { yen: 600 }, { spins: 1 }, { spins: 2 }, { xp: 180 }, { tok: 30 }, { scrolls: 1 }, { yen: 1000 }],
  [{ lucky: 5, scrolls: 1 }, { yen: 800 }, { spins: 2 }, { scrolls: 1 }, { xp: 240 }, { tok: 40 }, { dspins: 2 }, { yen: 1500 }],
  [{ lucky: 6, scrolls: 1 }, { yen: 1000 }, { spins: 3 }, { scrolls: 1 }, { xp: 300 }, { tok: 50 }, { lucky: 1 }, { yen: 2000 }],
  [{ lucky: 8, scrolls: 3 }, { yen: 1500 }, { spins: 3 }, { scrolls: 2 }, { xp: 360 }, { tok: 60 }, { lucky: 1 }, { yen: 3000 }],
];
const GRAND_W = 0.5;   // the grand slot's weight (every other slot = 1): ~7% on a full wheel, certain once it is the last one
export const ENCORE = [
  [22, { yen: 300 }], [14, { yen: 800 }], [5, { yen: 2000 }], [16, { spins: 1 }], [6, { spins: 3 }], [8, { dspins: 1 }],
  [10, { xp: 180 }], [8, { tok: 30 }], [6, { scrolls: 1 }], [4, { lucky: 1 }], [1, { lucky: 3 }],
];
// the Stamp Campaign is a regular event (owner); the Rally Pass season's own events are PASS_EVENTS (Edgerunners)
export const CAMP = { name: "Stamp Campaign", color: "#ffb347", cur: "stamps", one: "stamp" };
export const PASS_EVENT = { get season() { return PASS_THEMES[curTheme()]?.name || "Rally Pass"; } };
function campSpin(p) {
  const C = sim(p).camp;
  if (C.w >= WHEELS.length) {
    const tot = ENCORE.reduce((a, [w]) => a + w, 0); let x = Math.random() * tot, i = 0;
    for (; i < ENCORE.length - 1; i++) { x -= ENCORE[i][0]; if (x <= 0) break; }
    giveAll(p, ENCORE[i][1]); return { i, slots: ENCORE.map(([, g]) => g), got: [ENCORE[i][1]] };
  }
  const W = WHEELS[C.w], free = W.map((_, i) => i).filter((i) => !C.taken.includes(i)), wt = (i) => (i === 0 ? GRAND_W : 1);
  let x = Math.random() * free.reduce((a, i) => a + wt(i), 0), i = free[free.length - 1];
  for (const j of free) { x -= wt(j); if (x <= 0) { i = j; break; } }
  if (i === 0) { const got = free.map((j) => W[j]); got.forEach((g) => giveAll(p, g)); C.w++; C.taken = []; return { i, slots: W, got, grand: true }; }
  giveAll(p, W[i]); C.taken.push(i); return { i, slots: W, got: [W[i]] };
}

// ================================================================ Edgerunners pass events (owner: games made of the anime's own
// stuff, not a recolor). Both reset with the pass (S.tower / S.moon keyed by weekKey).
// ARASAKA TOWER: David's last gig. Climb TOWER floors on the neon rooftop (arena "cyber"); before each floor install 1 of 3
// chrome implants (CHROME: stat boosts) that each cost Humanity. Humanity 0 = CYBERPSYCHOSIS: a big power spike, but the run
// ends after the next floor (like David). One life (a Trauma Team card adds one). Floor 8 = Adam Smasher.
export const TOWER = [   // owner: supposed to be hard (Expert from the lobby, Nightmare + stat boosts from 4F)
  { name: "Arasaka Lobby", foe: "Arasaka security", level: 0.85, pts: 7 },
  { name: "Security Floor", foe: "Arasaka security", level: 0.85, pts: 7, k: 1.05 },
  { name: "Militech Ambush", foe: "Militech squad (2 on 1)", level: 0.85, pts: 7, mods: ["outnumbered"] },
  { name: "Faraday's Double-Cross", foe: "Faraday's fixer crew", level: 1, pts: 7, k: 1.05 },
  { name: "MaxTac Response", foe: "MaxTac squad (2 on 1)", level: 1, pts: 7, mods: ["outnumbered"] },
  { name: "Arasaka Elite", foe: "Arasaka elite guard", level: 1, pts: 9, k: 1.12 },
  { name: "Smasher's Floor", foe: "Arasaka cyber-soldiers", level: 1, pts: 9, k: 1.2 },
  { name: "Adam Smasher", foe: "Adam Smasher", boss: "ironclad", level: 1, pts: 9, k: 1.1 },
];
export const CHROME = [
  { id: "sandy", name: "Sandevistan", hum: 25, text: "Run 12% faster, technique recharges 20% sooner", mul: { move: 1.12, cd: 0.8 } },
  { id: "gorilla", name: "Gorilla Arms", hum: 15, text: "Shots 12% harder (Maine's arms)", mul: { shot: 1.12 } },
  { id: "kiroshi", name: "Kiroshi Optics", hum: 10, text: "See where every enemy shot lands", hawk: true },
  { id: "mantis", name: "Mantis Blades", hum: 15, text: "10% more reach", mul: { reach: 1.1 } },
  { id: "mono", name: "Monowire", hum: 15, text: "8% more reach, charge 10% faster (Lucy's wire)", mul: { reach: 1.08, chargeTime: 0.9 } },
  { id: "camo", name: "Optical Camo", hum: 15, text: "Opponents' reach -8% (they lose track of you)", foe: { reach: 0.92 } },
  { id: "skel", name: "Cyberskeleton", hum: 40, text: "+10% speed, reach and shot power (David's last chrome)", mul: { move: 1.1, reach: 1.1, shot: 1.1 } },
  { id: "spring", name: "Reinforced Tendons", hum: 10, text: "Jump 15% higher", mul: { jump: 1.15 } },
  { id: "trauma", name: "Trauma Team Card", hum: 0, text: "Platinum cover: one extra life" },
  { id: "ripper", name: "Ripperdoc Tune-up", hum: -20, text: "Gain back 20 Humanity (no chrome)" },
];
const CH = Object.fromEntries(CHROME.map((c) => [c.id, c]));
// line glyphs for the chrome cards (24×24, stroked)
const CHROME_ART = {
  sandy: `<circle cx="13" cy="12" r="6"/><path d="M13 8.5V12l2.5 1.5M2 9h4M3 12h3M2 15h4"/>`,
  gorilla: `<path d="M6 10V7a2 2 0 0 1 4 0v3M10 9V6a2 2 0 0 1 4 0v4M14 9.5V7a2 2 0 0 1 4 0v6a6 6 0 0 1-6 6H10a5 5 0 0 1-5-5v-2a2 2 0 0 1 4 0"/>`,
  kiroshi: `<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M12 9v6M9 12h6" opacity=".6"/>`,
  mantis: `<path d="M5 20l3-3M8 17L20 3c0 6-3 11-9 15z"/>`,
  mono: `<path d="M4 20c4 0 4-6 8-6s4 6 8 6M12 14V4"/><circle cx="12" cy="4" r="1.5"/>`,
  camo: `<circle cx="12" cy="6" r="3" stroke-dasharray="2 2"/><path d="M6 21v-5a6 6 0 0 1 12 0v5" stroke-dasharray="2 2"/>`,
  skel: `<path d="M12 2v20M8 5h8M7 9h10M8 13h8M9 17h6"/>`,
  spring: `<path d="M7 3h10M7 21h10M8 6l8 2-8 2 8 2-8 2 8 2-8 2"/>`,
  trauma: `<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 7v10M7 12h10"/>`,
  ripper: `<path d="M4 20L16 8l3 3L7 23M16 8l3-5 2 2-5 3"/>`,
};
const TOWER_RW = { 1: { yen: 400, tok: 20 }, 2: { yen: 500, tok: 20 }, 3: { spins: 2, tok: 30 }, 4: { scrolls: 1, tok: 30 }, 5: { lucky: 1, tok: 40 },
  6: { scrolls: 2, tok: 40 }, 7: { lucky: 2, tok: 50 }, 8: { lucky: 4, scrolls: 2, tok: 120, yen: 3000 } };
const chromeOffer = (run) => { const pool = CHROME.filter((c) => c.id !== "ripper" || run.hum < 100).filter((c) => c.id !== "trauma" || !run.chrome.includes("trauma")); return [...pool].sort(() => Math.random() - 0.5).slice(0, 3).map((c) => c.id); };
function towerCfg(run) {
  const F = TOWER[run.floor - 1], my = {}, foe = { move: F.k || 1, reach: F.k || 1, shot: F.k || 1 };
  for (const id of run.chrome) { const c = CH[id]; if (c?.mul) Object.assign(my, mergeMul(my, c.mul)); if (c?.foe) Object.assign(foe, mergeMul(foe, c.foe)); }
  if (run.psycho) Object.assign(my, mergeMul(my, { move: 1.15, reach: 1.15, shot: 1.15, cd: 0.7 }));
  return { type: "casual", size: 1, level: F.level, boss: F.boss, points: F.pts, myMul: my, foeMul: foe, mods: F.mods, hawkEye: run.chrome.includes("kiroshi"), arena: "cyber",
    sim: { mode: "tower", floor: run.floor }, rewardLabel: `Arasaka Tower ${run.floor}F` };
}
// FLY ME TO THE MOON: Lucy dreamed of the moon and David promised to take her. Five legs from Night City up to the lunar surface;
// each leg's shuttle gravity is lower (MOON[i].g → cfg.gravK → PHYS.g), the last three are played on the moon (moonarena.js).
export const MOON = [   // owner: events are supposed to be hard -> every leg is a Nightmare bot, boosted more each leg (k = move / reach / shot)
  { name: "Night City", text: "Leave the city behind", g: 1, arena: "cyber", level: 1, k: 1.1, pts: 7 },
  { name: "Launch Pad", text: "Booster ignition", g: 0.85, arena: "cyber", level: 1, k: 1.2, pts: 7 },
  { name: "Low Orbit", text: "Weightless rallies", g: 0.7, arena: "moon", level: 1, k: 1.3, pts: 7 },
  { name: "Lunar Surface", text: "One-sixth gravity, nearly", g: 0.55, arena: "moon", level: 1, k: 1.4, pts: 7 },
  { name: "Lucy's Moon", text: "The promise, kept", g: 0.45, arena: "moon", level: 1, k: 1.55, pts: 11 },
];
const MOON_RW = [{ yen: 600, tok: 30 }, { spins: 2, tok: 40 }, { scrolls: 2, tok: 50 }, { lucky: 2, tok: 60 }, { lucky: 4, scrolls: 2, tok: 150 }];
const moonCfg = (i) => ({ type: "casual", size: 1, level: MOON[i].level, points: MOON[i].pts, arena: MOON[i].arena, gravK: MOON[i].g,
  foeMul: { move: MOON[i].k, reach: MOON[i].k, shot: MOON[i].k },
  sim: { mode: "moon", leg: i }, rewardLabel: `To the Moon: ${MOON[i].name}` });

// JoJo pass events (built in the lab first, in the game since 2026-12-15).
// STEEL BALL RUN: horse races over nine stages of America (src/sbr/): Grand Prix laps, Rally Stages, the nine-stage Full Race, Time Trials.
export const SBR = [["San Diego Beach", "Sand, surf and the first 15 km"], ["Arizona Desert", "Mesas, cacti and twisters"], ["Rocky Mountains", "Switchbacks, cliffs and snow"], ["Great Plains", "Wheat, crests and flat-out straights"], ["Illinois Skyline", "Lakefront, farms and cobbled streets"], ["Michigan Lakeline", "Ice that cracks, forest trails"], ["Philadelphia Triangle", "Old town corners and covered bridges"], ["Both Sides Now", "Cliffs and breaking waves"], ["Manhattan Rhapsody", "Over the bridge to the last church"]].map(([name, text]) => ({ name, text }));
// SBR_RW[i]: what it takes (SBR_GOAL) and what it pays, once a season. Order matters (saved in S.sbr.got): 0-2 stages 1-3, 3 / 4 = the Full Race
// top 3 / win (they were the old three-stage Grand Prix), 5-10 stages 4-9. sbrIx = reward index of a stage.
const SBR_RW = [{ yen: 2000, tok: 60 }, { spins: 5, tok: 80 }, { scrolls: 4, tok: 100 }, { lucky: 5, scrolls: 3, tok: 200 }, { lucky: 8, scrolls: 5, tok: 400 }, { yen: 2500, tok: 80 }, { spins: 5, tok: 80 }, { scrolls: 3, tok: 100 }, { yen: 3000, tok: 100 }, { spins: 6, tok: 100 }, { lucky: 3, tok: 150 }];
const sbrIx = (stage) => (stage < 3 ? stage : stage + 2), SBR_STAGE = (i) => (i < 3 ? i : i > 4 ? i - 2 : -1);
const SBR_GOAL = SBR_RW.map((_, i) => (i === 3 ? "Finish top 3 in the Full Race" : i === 4 ? "Win the Full Race" : `Finish top 3: ${SBR[SBR_STAGE(i)].name}`));
// a finished offline race (sbr/play.js). Pass XP: place + win + fastest lap + clean race, scaled by length and difficulty. Returns { xp, from, give }
export function raceResult({ stage, full, place, of = 12, level = 1, format, laps = 3, fastest, clean, record }) {
  const won = []; let xp = 0, from = 0;
  update((p) => {
    state(); from = p.pass.xp; const R = sim(p).sbr, give = (g) => { giveAll(p, g); won.push(g); }, goal = (i, ok) => { if (ok && !R.got.includes(i)) { R.got.push(i); give(SBR_RW[i]); } };
    if (full) { R.gp = R.gp ? Math.min(R.gp, place) : place; goal(3, place <= 3); goal(4, place === 1); return; }
    const len = format === "rally" ? 0.9 : Math.min(5, laps) / 3, lv = [0.8, 1, 1.25, 1.5][level] || 1;
    if (format === "tt") xp = 50 * len + (record ? 35 : 0); else { R.best[stage] = R.best[stage] ? Math.min(R.best[stage], place) : place; give({ yen: Math.round((300 + 75 * Math.max(0, of - place)) * len * lv / 10) * 10 }); goal(sbrIx(stage), place <= 3); xp = (85 + 15 * Math.max(0, of - place) + (place === 1 ? 85 : 0)) * len * lv + (fastest ? 40 : 0) + (clean ? 35 : 0) + (record ? 35 : 0); }
    addXp(p, Math.round(xp * PASS_XP_K));
  });
  return { xp: Math.max(0, profile().pass.xp - from), from, give: won.flatMap((g) => splitRw(g).map((x) => itemTile(x))) };
}
// STARDUST CRUSADE: the road to Cairo, four fights in order, DIO last (k = the opponent's move / reach / shot).
export const DUST = [
  { name: "Hol Horse", text: "The gunslinger with the Emperor", level: 0.85, k: 1.05, pts: 7 },
  { name: "N'Doul", text: "The blind assassin of the desert", level: 1, k: 1.15, pts: 7 },
  { name: "Vanilla Ice", text: "The void that erases everything", level: 1, k: 1.3, pts: 9 },
  { name: "DIO", text: "The World, in Cairo at night", boss: "dio", level: 1, k: 1.15, pts: 11 },
];
const DUST_RW = [{ yen: 600, tok: 30 }, { spins: 2, tok: 40 }, { scrolls: 2, tok: 60 }, { lucky: 4, scrolls: 2, tok: 150 }];
const dustCfg = (i) => { const D = DUST[i]; return { type: "casual", size: 1, level: D.level, points: D.pts, arena: "cairo", ...(D.boss ? { boss: D.boss, bossLevel: D.level } : { foeName: D.name }),
  foeMul: { move: D.k, reach: D.k, shot: D.k }, sim: { mode: "dust", fight: i }, rewardLabel: `Stardust Crusade: ${D.name}` }; };

// ================================================================ results (main.endScreen)
export function simResult(r, cfg) {
  if (r.aborted) return null;
  const lines = [], objs = []; let rw = null, next = null;
  const giveAll = (p, g) => { giveAllReal(p, g); objs.push(g); };   // (the end screen shows these as item tiles)
  update((p) => {
    const S = sim(p);
    // Stamp Campaign tasks count every finished match
    for (const t of S.camp.tasks) {
      if (t.done) continue; const T = TK[t.id]; if (!T) continue;
      const v = T.inc(r, cfg) || 0; if (!v) continue;
      t.n = T.max ? Math.max(t.n, v) : t.n + v; if (t.n >= T.n) { t.n = T.n; t.done = true; lines.push(`Stamp task done: ${T.text}`); }
    }
    if (cfg.mods?.length && r.won && cfg.crisis) {
      const sc = crisisScore(cfg.mods, cfg.boss ? "boss" : "bot");
      if (sc > S.crisis.best) { S.crisis.best = sc; lines.push(`New Crisis score: ${sc}`); }
    }
    const M = cfg.sim; if (!M) return;
    if (M.mode === "holo" && r.won) {
      const had = S.holo[M.boss] ?? -1;
      if (M.lv + 1 < HOLO.length) next = holoCfg(M.boss, M.lv + 1);   // end screen "Next": the next hologram level
      if (M.lv > had) { S.holo[M.boss] = M.lv; for (let i = had + 1; i <= M.lv; i++) giveAll(p, holoReward(M.boss, i)); rw = Array.from({ length: M.lv - had }, (_, k) => rwText(holoReward(M.boss, had + 1 + k))).join(", "); lines.push(`Hologram ${HOLO[M.lv].n} cleared!`); }
    }
    if (M.mode === "gate" && S.gate.run) {
      const run = S.gate.run;
      if (r.won) {
        lines.push(`Gate ${run.floor} cleared`);
        if (run.floor > S.gate.best) { S.gate.best = run.floor; const g = { yen: Math.round(120 * run.floor * (1 + run.bless.filter((b) => b === "gold").length * 0.25 + run.bless.filter((b) => b === "gamble").length * 0.5)) }; giveAll(p, g); rw = rwText(g); if (GATE_RW[run.floor] && !S.gate.got.includes(run.floor)) { S.gate.got.push(run.floor); giveAll(p, GATE_RW[run.floor]); rw += " + " + rwText(GATE_RW[run.floor]); } }
        if (run.floor >= GATE_FLOORS) { lines.push("All gates cleared!"); S.gate.run = null; } else { run.floor++; run.offer = pick3(); run.picked = false; }
      } else { run.lives--; lines.push(run.lives > 0 ? `Lost a life (${run.lives} left)` : "Out of lives: the run is over"); if (run.lives <= 0) S.gate.run = null; }
    }
    if (M.mode === "end" && S.end.run) {
      const run = S.end.run, n = matrixWeek().length;
      run.used.rk.push(M.racket); if (M.skill) run.used.sk.push(M.skill);
      if (r.won) {
        const cleared = (run.round - 1) * n + run.idx + 1;
        lines.push(`Matrix ${run.round}-${run.idx + 1} cleared`);
        if (cleared > S.end.best) {
          S.end.best = cleared; const g = { yen: 120 * run.round, tok: 10 }; giveAll(p, g); rw = rwText(g);
          if (END_RW[cleared] && !S.end.got.includes(cleared)) { S.end.got.push(cleared); giveAll(p, END_RW[cleared]); rw += " + " + rwText(END_RW[cleared]); }
        }
        run.idx++;
        if (run.idx >= n) {
          if (run.round >= MATRIX_ROUNDS) { lines.push("The Matrix is complete!"); S.end.run = null; }
          else { lines.push(`Round ${run.round} complete: the bosses return stronger (×${matK(run.round + 1).toFixed(2)})`); run.round++; run.idx = 0; run.used = { rk: [], sk: [] }; }
        }
      } else { lines.push(`The run ends at ${run.round}-${run.idx + 1} (${(run.round - 1) * n + run.idx} bosses beaten)`); S.end.run = null; }
    }
    if (M.mode === "tower" && S.tower.run) {
      const run = S.tower.run, F = TOWER[run.floor - 1];
      if (r.won) {
        lines.push(`${F.name} cleared (${run.floor}F)`);
        if (run.floor > S.tower.best) { S.tower.best = run.floor; }
        if (TOWER_RW[run.floor] && !S.tower.got.includes(run.floor)) { S.tower.got.push(run.floor); giveAll(p, TOWER_RW[run.floor]); rw = rwText(TOWER_RW[run.floor]); }
        if (run.floor >= TOWER.length) { lines.push("Adam Smasher is down. You made it out of Arasaka Tower."); S.tower.run = null; }
        else if (run.psycho) { lines.push("Cyberpsychosis: your chrome burns you out. The run ends here."); S.tower.run = null; }
        else { run.floor++; run.offer = chromeOffer(run); run.picked = false; }
      } else {
        run.lives--;
        if (run.lives > 0) { lines.push("Trauma Team pulls you out: one more try"); run.chrome = run.chrome.filter((c) => c !== "trauma"); }
        else { lines.push(`Flatlined on ${run.floor}F. The gig is over.`); S.tower.run = null; }
      }
    }
    if (M.mode === "moon" && r.won) {
      lines.push(`${MOON[M.leg].name} cleared`);
      if (M.leg + 1 > S.moon.best) { S.moon.best = M.leg + 1; }
      if (!S.moon.got.includes(M.leg)) { S.moon.got.push(M.leg); giveAll(p, MOON_RW[M.leg]); rw = rwText(MOON_RW[M.leg]); }
      if (M.leg === MOON.length - 1) lines.push("You made it to the moon.");
      else next = moonCfg(M.leg + 1);   // end screen "Next" button: straight into the next leg (owner's ask)
    }
    if (M.mode === "dust" && r.won) {
      lines.push(`${DUST[M.fight].name} defeated`);
      S.dust.best = Math.max(S.dust.best, M.fight + 1);
      if (!S.dust.got.includes(M.fight)) { S.dust.got.push(M.fight); giveAll(p, DUST_RW[M.fight]); rw = rwText(DUST_RW[M.fight]); }
      if (M.fight === DUST.length - 1) lines.push("The long journey from Japan is over.");
      else next = dustCfg(M.fight + 1);
    }
    if (M.mode === "rush") {
      const sc = rushScore(r, cfg.level);
      lines.push(`Rush score: ${sc.toLocaleString()}`);
      if (sc > S.rush.best) { S.rush.best = sc; lines.push("New season best!"); }
      const got = []; RUSH_RW.forEach(([need, g], i) => { if (sc >= need && !S.rush.got.includes(i)) { S.rush.got.push(i); giveAll(p, g); got.push(rwText(g)); } });
      if (got.length) rw = got.join(", ");
    }
    if (M.mode === "simu") {
      const O = SIMU_POOL.find((o) => o.id === M.id);
      if (O && O.ok({ ...r, stats: { ...r.stats } }) && !S.simu.done[O.id]) { S.simu.done[O.id] = 1; lines.push("Objective complete!"); }
      else if (O && !S.simu.done[O.id]) lines.push("Objective not met: try again");
      const wk = simuWeek(), at = wk.findIndex((o) => o.id === M.id);   // "Next": the next objective not done yet
      for (let k = 1; k <= wk.length && !next; k++) { const o = wk[(at + k) % wk.length]; if (o.id !== M.id && !S.simu.done[o.id]) next = { type: "casual", ...o.cfg, sim: { mode: "simu", id: o.id } }; }
    }
  });
  if (!lines.length && !rw && !next) return null;
  const el = h("div", { class: "simres" }, ...lines.map((t) => h("div", {}, t)), rw ? h("div", { class: "simrw" }, "Rewards: ", h("b", {}, rw)) : null,
    cfg.sim ? h("div", { class: "muted", style: "font:700 12px 'RR Body'" }, "Continue on the Simulation page.") : null);
  el.rewards = objs; el.lines = lines; el.next = next;
  return el;
}
// item tiles for a list of reward objects (same kinds added up): the "Challenge Complete" end screen
export function rewardTiles(list) {
  const sum = {};
  for (const g of list) for (const [k, v] of Object.entries(g)) { if (!RW_COL[k]) continue; if (typeof v === "number") sum[k] = (sum[k] || 0) + v; else sum[k] = v; }
  return h("div", { class: "wu-its" }, ...splitRw(sum).map((x) => itemTile(x)));
}
// the same rewards for the "Items Obtained" pop-up (bossrewards.showRewards)
export function rewardPop(g) {
  return splitRw(g).map((x) => { const k = Object.keys(x)[0], v = x[k];
    return { color: RW_COL[k], icon: () => (k === "xp" ? h("span", { class: "wu-txt" }, "XP") : k === "tok" ? tokEl(60) : rewardArt(x, "", 64)),
      count: typeof v === "number" ? v : 0, name: k === "xp" ? "Pass XP" : k === "tok" ? "Event tokens" : rewardName(x), sub: "" }; });
}

const giveAllReal = (p, g) => giveAll(p, g);
// is there anything to claim on the Simulation page (title-screen badge)
export function simClaimable() {
  const S = simState(); let n = 0;
  const C = S.camp; n += C.tasks.filter((t) => t.done && !t.got).length + (C.login ? 0 : 1);
  for (const o of simuWeek()) if (S.simu.done[o.id] && !S.simu.got[o.id]) n++;
  return n;
}

// ================================================================ page (title screen → SIMULATION)
// Built after the owner's Wuthering Waves screenshots: a top bar (icon + title on the left, info + close on the right), a
// category rail on the far left, pill tabs for the modes, full-bleed key art, and a right column with the big title, tag chips,
// a gold "Remaining" pill, the description, progress rows, "Rewards Preview" item tiles and one white pill button.
// Proceed opens the mode's own screen: hologram difficulty column (I-VI), the Matrix board, a tower-style stage list (Rush),
// sigil cards (Gates), task rows (Simulacra), and reward lists ("Reach 1,500 points in ..." rows with Ongoing / Claimed).
// Key art: public/ui/sim/<mode>.jpg if it exists (owner can drop generated art there), else a procedural backdrop.
// the Simulation mode after this one (end screen "Next" when a mode has no next stage of its own)
export const nextSimMode = (mode) => { const ids = order(); return ids[(ids.indexOf(mode) + 1) % ids.length]; };
const NAV = {   // one list, no Featured / Recurring / Permanent split (owner); tags[0] = the glyph on the tab
  tower: { name: "Arasaka Tower", color: "#ff2d55", tags: ["Combat"], pass: true, theme: "cyber" },
  moon: { name: "Fly Me to the Moon", color: "#bcd0ff", tags: ["Leisure"], pass: true, theme: "cyber" },
  sbr: { name: "Steel Ball Run", color: "#ffc24a", tags: ["Leisure"], pass: true, theme: "jojo" },
  dust: { name: "Stardust Crusade", color: "#c58bff", tags: ["Combat"], pass: true, theme: "jojo" },
  camp: { name: CAMP.name, color: CAMP.color, tags: ["Leisure"] },
  rush: { name: "Wasteland Rush", color: "#ff7a45", tags: ["Combat"] },
  simu: { name: "Tactical Simulacra", color: "#7dffb0", tags: ["Training"] },
  end: { name: "Endstate Matrix", color: "#b18cff", tags: ["Combat"] },
  gate: { name: "Thousand Gates", color: "#6fb6ff", tags: ["Strategy"] },
  holo: { name: "Tactical Holograms", color: "#5ce1ff", tags: ["Combat"], keep: true },
  crisis: { name: "Virtual Crisis", color: "#ff4d6d", tags: ["Modifiers"] },
};
const ALL_ORDER = ["sbr", "dust", "tower", "moon", "camp", "rush", "simu", "end", "gate", "holo", "crisis"];
// pass events (NAV `pass` + `theme`): THIS season's are in the Simulation list (owner 2026-12-14: JoJo pass events go in Simulation,
// not Events); past passes' events are reruns in Events → Pass events (opening one goes straight to its stage, Back returns to Events)
const navOn = (m) => !NAV[m].pass || NAV[m].theme === curTheme();
// Events → Pass events: past passes' events only (reruns); the current season's are on the Simulation page
export function passEvents() {
  const S = simState(), cur = curTheme();
  const prog = { tower: `Highest floor ${S.tower.best}/${TOWER.length}`, moon: `Legs cleared ${S.moon.best}/${MOON.length}`,
    sbr: `Stages with a top 3: ${S.sbr.best.filter((b) => b && b <= 3).length}/9`, dust: `Fights won ${S.dust.best}/${DUST.length}` };
  return ALL_ORDER.filter((m) => NAV[m].pass).map((id) => ({ id, theme: NAV[id].theme, name: NAV[id].name, color: NAV[id].color, now: NAV[id].theme === cur,
    art: ART[id], desc: PASS_DESC[id], prog: prog[id] || "" })).filter((e) => !e.now);
}
const PASS_DESC = { tower: "Climb 8 floors of Arasaka Tower to Adam Smasher. Pick chrome before every floor; it costs Humanity. One life.",
  moon: "Five legs from Night City to the moon. Lower gravity every leg, Nightmare bots all the way.",
  sbr: "Horse racing across America: nine stages with drifts, items and shortcuts, against rivals or friends.", dust: "Four fights on the road to Cairo. DIO waits at the end." };
const order = () => ALL_ORDER.filter(navOn);
// filled cream glyphs (24×24), drawn for this game in the spirit of the owner's reference icons
const G = {
  featured: `<path d="M10.5 2.5l1.6 5 5.2.2-4.1 3.2 1.4 5-4.1-2.9-4.3 2.9 1.5-5-4.2-3.2 5.3-.2z"/><path d="M18.5 13.5l.8 2.3 2.4.1-1.9 1.5.7 2.3-2-1.4-2 1.4.7-2.3-1.9-1.5 2.4-.1z"/>`,
  recurring: `<path d="M4 3l9 9-1.6 1.6L2.4 4.6V3zM20 3v1.6l-5 5L13.4 8 18.4 3zM5.8 14.8l3.4 3.4-2.1 2.1-1.2-1.2-2 2-1.2-1.2 2-2-1.2-1.2z"/><circle cx="17" cy="17" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M17 14.6V17l1.6 1.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
  permanent: `<path d="M12 2.5l9.5 17H2.5zm0 5.2L7 17h10z"/><path d="M12 11l2.6 4.6H9.4z"/>`,
  info: `<circle cx="12" cy="12" r="10"/><path d="M12 10.2v7" stroke="#0b0d12" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="6.8" r="1.5" fill="#0b0d12"/>`,
  close: `<path d="M3 3l7.6 9L3 21l9-7.6 9 7.6-7.6-9L21 3l-9 7.6z"/><circle cx="12" cy="12" r="1.3" fill="#0b0d12"/>`,
  back: `<path d="M15.5 4.5L4 12l11.5 7.5-2-7.5z"/><path d="M19 9.2l.7 2 2.1.8-2.1.8-.7 2-.7-2-2.1-.8 2.1-.8z"/>`,
  clock: `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.2 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  Featured: `<circle cx="12" cy="13" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8.5v4.8l3 1.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M9 2.5h6"/>`,
  Weekly: `<rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2"/>`,
  Recurring: `<path d="M5 12a7 7 0 0 1 12-4.9M19 12a7 7 0 0 1-12 4.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M17.5 3v4.5H13M6.5 21v-4.5H11" fill="none" stroke="currentColor" stroke-width="2"/>`,
  Permanent: `<path d="M12 2.5l8 3v6.2c0 4.7-3.4 8.2-8 9.8-4.6-1.6-8-5.1-8-9.8V5.5z"/>`,
  Combat: `<path d="M4 3l9.5 9.5-1.4 1.4L2.6 4.4V3zM20 3v1.4l-9.5 9.5-1.4-1.4L18.6 3z"/><path d="M4.5 15.5l4 4-1.5 1.5-1.2-1.2L4 21.6 2.4 20l1.8-1.8L3 17zM19.5 15.5l-4 4 1.5 1.5 1.2-1.2 1.8 1.8 1.6-1.6-1.8-1.8L21 17z"/>`,
  Leisure: `<path d="M12 2.5l2.5 6.7 7 .3-5.5 4.5 1.9 6.9L12 17l-5.9 3.9 1.9-6.9-5.5-4.5 7-.3z"/>`,
  Training: `<path d="M6 3h9l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12l2 2 4-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  Strategy: `<path d="M12 2.5l3 5.5 6 1-4.3 4.3 1 6.2L12 16.6l-5.7 2.9 1-6.2L3 9l6-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`,
  Modifiers: `<path d="M4 7h10M18 7h2M4 17h2M10 17h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="7" r="2.4"/><circle cx="8" cy="17" r="2.4"/>`,
  crest: `<path d="M12 2.5l10 17.5H2zm0 6L7.4 17h9.2z"/><path d="M12 12.2l1.9 3.3h-3.8z"/>`,
  heart: `<path d="M12 20.5S3 15 3 8.8A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 9 2.4C21 15 12 20.5 12 20.5z"/>`,
  check: `<path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  pin: `<path d="M12 2.5a6.5 6.5 0 0 1 6.5 6.5c0 4.8-6.5 12.5-6.5 12.5S5.5 13.8 5.5 9A6.5 6.5 0 0 1 12 2.5zm0 3.8a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z"/>`,
  rewards: `<path d="M12 2.5l2.3 5.6 6 .5-4.6 3.9 1.4 5.9L12 15.2l-5.1 3.2 1.4-5.9-4.6-3.9 6-.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="11.4" r="2.2"/>`,
  chip: `<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2.5v3M12 2.5v3M15 2.5v3M9 18.5v3M12 18.5v3M15 18.5v3M2.5 9h3M2.5 12h3M2.5 15h3M18.5 9h3M18.5 12h3M18.5 15h3" stroke="currentColor" stroke-width="1.6"/><rect x="9.5" y="9.5" width="5" height="5" rx="1" fill="#0b0d12"/>`,
  sg_gale: `<path d="M3 8h11a3 3 0 1 0-3-3h2a1 1 0 1 1 1 1H3zM3 12h15a3 3 0 1 1-3 3h2a1 1 0 1 0-1-1H3zM3 16h7v2H3z"/>`,
  sg_arm: `<path d="M5 20l3-9 4-3 3 1 3-4 2 1-2 5-4 1-3 3-2 5z"/>`,
  sg_glass: `<path d="M12 2l6 7-6 13L6 9z" fill-opacity=".85"/><path d="M12 2v20M6 9h12" stroke="#0b0d12" stroke-width="1.2" fill="none"/>`,
  sg_feather: `<path d="M20 3C11 4 6 9 5 17l-2 4 1.4.7L6 19c8-1 13-6 14-16zM8 16l7-7" fill-rule="evenodd"/>`,
  sg_harmony: `<circle cx="12" cy="12" r="3"/><path d="M12 2l2 6h-4zM12 22l-2-6h4zM2 12l6-2v4zM22 12l-6 2v-4z"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/>`,
  sg_blade: `<path d="M4 20l2-2 9-12 5-3-3 5-12 9zM4 20l-1 1M6 14l4 4" stroke="currentColor" stroke-width="1.5"/>`,
  sg_hex: `<path d="M12 2l8.7 5v10L12 22l-8.7-5V7z" fill-opacity=".9"/><path d="M8 9l8 6M16 9l-8 6" stroke="#0b0d12" stroke-width="2"/>`,
  sg_seal: `<circle cx="12" cy="12" r="9"/><path d="M7 12h10M12 7v10" stroke="#0b0d12" stroke-width="2.2"/><circle cx="12" cy="12" r="5" fill="none" stroke="#0b0d12" stroke-width="1.5"/>`,
  sg_eye: `<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3.5" fill="#0b0d12"/><circle cx="13.2" cy="10.8" r="1.1"/>`,
  sg_burst: `<path d="M12 1l2.4 6.3L21 5l-3.2 5.6L23 13l-6 1.3 2 6.7-6-3.6L9.5 23l-1-6.4L2 18.5l3.6-5.5L1 9.6l6.5-.8L6 2.5l5 4z"/>`,
  sg_spark: `<path d="M13 2L5 14h6l-2 8 10-13h-6z"/>`,
  sg_dice: `<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.6" fill="#0b0d12"/><circle cx="16" cy="16" r="1.6" fill="#0b0d12"/><circle cx="12" cy="12" r="1.6" fill="#0b0d12"/><circle cx="16" cy="8" r="1.6" fill="#0b0d12"/><circle cx="8" cy="16" r="1.6" fill="#0b0d12"/>`,
  sg_ward: `<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M8 12l3 3 5-6" stroke="#0b0d12" stroke-width="2" fill="none"/>`,
  sg_phoenix: `<path d="M12 21c-3-2-4-5-3-8-3 1-5 0-7-3 4 0 6-1 8-4 0 3 1 4 2 5 1-1 2-2 2-5 2 3 4 4 8 4-2 3-4 4-7 3 1 3 0 6-3 8z"/>`,
  stamp: `<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><path d="M7 15h10" stroke="#0b0d12" stroke-width="1.6"/>`,
};
// event token: a hex coin with a star (was the text "TOK")
const tokEl = (size = 24) => { const e = h("span", { class: "wu-tok" }); e.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}"><path d="M12 1.6l9 5.2v10.4l-9 5.2-9-5.2V6.8z" fill="#ff9a3d" stroke="#8a4308" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 5l6 3.5v7L12 19l-6-3.5v-7z" fill="#ffc46b"/><path d="M12 7.4l1.35 3.05 3.3.3-2.5 2.2.75 3.25L12 14.5l-2.9 1.7.75-3.25-2.5-2.2 3.3-.3z" fill="#8a4308"/></svg>`; return e; };
const gEl = (k, size = 24, cls = "") => { const e = h("span", { class: "wu-g " + cls }); e.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor">${G[k] || ""}</svg>`; return e; };
// big line art (24×24, stroked) for each mode: the backdrop when there is no key-art image
const ART = {
  tower: `<path d="M8 22V6l4-4 4 4v16"/><path d="M8 22h8M10 9h4M10 12h4M10 15h4M10 18h4"/><path d="M5 22V12h3M19 22V14h-3"/>`,
  moon: `<path d="M15 3a8.5 8.5 0 1 0 6 12.5A7 7 0 0 1 15 3z"/><circle cx="10" cy="14" r="1.2"/><circle cx="13" cy="9" r=".8"/><path d="M3 21c3-1 5-4 6-7"/>`,
  sbr: `<path d="M7 3c-3 4-4 9-2.5 13.5L7 21M17 3c3 4 4 9 2.5 13.5L17 21"/><path d="M7 3h2.5c-2 4-2.5 8-1.5 12l1.5 4.5L7 21M17 3h-2.5c2 4 2.5 8 1.5 12l-1.5 4.5L17 21"/><path d="M6 8h.8M5.800 12h.8M6.600 16h.8M17.200 8h.8M17.400 12h.8M16.600 16h.8"/>`,
  dust: `<path d="M12 2l2.200 6.800H21l-5.600 4.200 2.100 7L12 15.900 6.500 20l2.100-7L3 8.800h6.800z"/><path d="M12 6.500v6M9.500 11l2.5 1.5 2.5-1.5" opacity=".5"/>`,
  crisis: `<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 7v6M12 16v.5"/><path d="M3 7l9 5 9-5" opacity=".4"/>`,
  holo: `<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/><circle cx="12" cy="12" r="2"/>`,
  gate: `<path d="M5 21V9a7 7 0 0 1 14 0v12"/><path d="M9 21v-9a3 3 0 0 1 6 0v9"/><path d="M3 21h18"/>`,
  end: `<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><path d="M10 6.5h4M6.5 10v4M17.5 10v4M10 17.5h4"/>`,
  rush: `<circle cx="12" cy="13" r="8"/><path d="M12 13V8.5M12 13l3.5 2M9 2h6M12 2v3M19 5l1.5-1.5"/>`,
  simu: `<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l1.5 1.5L12 7M8 13l1.5 1.5L12 12M8 18h.5M14 8h3M14 13h3M14 18h3"/>`,
  camp: `<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/><circle cx="12" cy="12" r="2.5"/>`,
};
// Animated like WuWa Convene banners (owner's ask): the image breathes (slow zoom + drift), follows the mouse a little (parallax),
// a light sheen sweeps across now and then, glowing motes rise and a soft light pulses at the focal point (`FOCUS`).
// Optional extra files in public/ui/sim/: <mode>_fg.webp|png = transparent cut-out of the character (hovers + moves more than the
// backdrop = real depth; tools/simart-cut.py makes it), <mode>_bg.jpg = the backdrop with the character painted out, <mode>.mp4 = a short seamless loop (image-to-video) that plays over the still.
const ART_OK = {};   // file url → true (exists) / false (missing) / null (checking)
const IPOS = { crisis: "50% 12%" };   // image crop anchor (keeps the racket in frame)
const FOCUS = { tower: "50% 45%", moon: "55% 40%", crisis: "50% 36%", holo: "62% 45%", end: "58% 42%", gate: "55% 38%", rush: "52% 45%", simu: "56% 42%", camp: "55% 45%" };
function probe(url, kind, done, fail) {
  if (ART_OK[url]) return done();
  if (ART_OK[url] === false) return fail && fail();
  const waiting = (probe.q[url] ||= []); waiting.push([done, fail]);
  if (ART_OK[url] === null) return;
  ART_OK[url] = null;
  const ok = () => { ART_OK[url] = true; probe.q[url].splice(0).forEach((f) => f[0]()); }, bad = () => { ART_OK[url] = false; probe.q[url].splice(0).forEach((f) => f[1] && f[1]()); };
  if (kind === "video") { const v = document.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = ok; v.onerror = bad; v.src = url; }
  else { const im = new Image(); im.onload = ok; im.onerror = bad; im.src = url; }
}
probe.q = {};
let parallaxOn = false;
function parallax() {
  if (parallaxOn) return; parallaxOn = true;
  addEventListener("mousemove", (e) => {
    const bg = document.querySelectorAll(".wu-bg.img"); if (!bg.length) return;
    const x = (e.clientX / innerWidth - 0.5) * 2, y = (e.clientY / innerHeight - 0.5) * 2;
    bg.forEach((b) => { b.style.setProperty("--mx", x.toFixed(3)); b.style.setProperty("--my", y.toFixed(3)); });
  }, { passive: true });
}
function keyArt(id, dim) {
  const motes = h("div", { class: "wu-motes" }, ...Array.from({ length: 16 }, () => h("i", { style: `left:${(Math.random() * 100).toFixed(1)}%;--s:${(2 + Math.random() * 4).toFixed(1)}px;--d:${(9 + Math.random() * 10).toFixed(1)}s;--w:${(-Math.random() * 18).toFixed(1)}s;--x:${(Math.random() * 60 - 30).toFixed(0)}px` })));
  const el = h("div", { class: "wu-bg" + (dim ? " dim" : ""), style: `--ec:${NAV[id].color};--focus:${FOCUS[id] || "56% 42%"};--ipos:${IPOS[id] || "center"}`, "data-a": id },
    h("div", { class: "wu-bgart" }), h("div", { class: "wu-img" }), h("div", { class: "wu-glow" }), h("div", { class: "wu-sheen" }), motes, h("div", { class: "wu-dust" }));
  el.firstChild.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=".35" stroke-linecap="round" stroke-linejoin="round">${ART[id]}</svg>`;
  if (!FLAGS.simart) return el;   // dev.html → Game switches → Simulation key art
  const base = `${import.meta.env.BASE_URL}ui/sim/${id}`;
  const img = el.querySelector(".wu-img");
  probe(base + ".jpg", "img", () => { if (!img.style.backgroundImage) img.style.backgroundImage = `url("${base}.jpg")`; el.classList.add("img"); parallax(); });
  // depth: a cut-out character (_fg.webp / _fg.png) over the backdrop with the character painted out (_bg.jpg, optional)
  const addFg = (src) => {
    const put = (plate) => { if (plate) img.style.backgroundImage = `url("${plate}")`; img.append(h("img", { class: "wu-fg", src, alt: "" })); el.classList.add("fg"); };
    probe(base + "_bg.jpg", "img", () => put(base + "_bg.jpg"), () => put(null));
  };
  probe(base + "_fg.webp", "img", () => addFg(base + "_fg.webp"), () => probe(base + "_fg.png", "img", () => addFg(base + "_fg.png")));
  probe(base + ".mp4", "video", () => {
    const v = h("video", { class: "wu-vid", src: base + ".mp4", muted: true, loop: true, autoplay: true, playsinline: true });
    v.muted = true; v.addEventListener("playing", () => v.classList.add("on"), { once: true });
    img.append(v); v.play().catch(() => {});
  });
  return el;
}
// item tiles (WuWa: square art, count bottom-right, rarity-colored underline; a check over claimed ones)
const RW_COL = { stand: "#c77dff", racket: "#ffd166", weapon: "#ff6b6b", skill: "#c18bff", trail: "#5ce1ff", title: "#ff8fc7", lucky: "#f5c542", scrolls: "#b27cff", dspins: "#5cc8ff", spins: "#5c9dff", yen: "#e8b35a", xp: "#7dffb0", tok: "#ff9a3d" };
const splitRw = (r) => Object.keys(RW_COL).filter((k) => r[k]).map((k) => ({ [k]: r[k] }));
function itemTile(r, got) {
  const k = Object.keys(r)[0], v = r[k];
  const art = k === "xp" ? h("span", { class: "wu-txt" }, "XP") : k === "tok" ? tokEl(38) : k === "weapon" ? h("span", { class: "wu-txt wpn" }, "◆") : rewardArt(r, "wu-art", 40);
  const n = typeof v === "number" && k !== "weapon" ? v.toLocaleString() : "";
  const name = k === "xp" ? `${v} pass XP` : k === "tok" ? `${v} event tokens` : k === "weapon" ? "The boss's signature weapon" : rewardName(r);
  return h("div", { class: "wu-it" + (got ? " got" : ""), style: `--rc:${RW_COL[k]}`, title: name }, art, n ? h("b", {}, n) : null, got ? gEl("check", 34, "wu-chk") : null);
}
const ord_ = (n) => n + (["th", "st", "nd", "rd"][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10]);
const tilesOf = (r, got) => h("div", { class: "wu-its" }, ...splitRw(r).map((x) => itemTile(x, got)));
const PREVIEW = {
  tower: { lucky: 7, scrolls: 5, tok: 350 }, moon: { lucky: 6, scrolls: 4, tok: 330 },
  sbr: { lucky: 16, scrolls: 15, spins: 16, yen: 7500, tok: 1450 }, dust: { lucky: 4, scrolls: 4, spins: 2, yen: 600, tok: 280 },
  crisis: { yen: 500, xp: 90 }, holo: { lucky: 2, scrolls: 2, yen: 3000, weapon: 1 }, gate: { lucky: 2, scrolls: 2, yen: 2000 },
  end: { lucky: 3, scrolls: 3, yen: 1000, tok: 10 }, rush: { lucky: 1, scrolls: 2, spins: 2, yen: 800 }, simu: { lucky: 1, scrolls: 1, tok: 15, xp: 90 },
  camp: { lucky: 3, spins: 3, yen: 2000, scrolls: 1 },
};
let wheelRot = 0;   // the prize wheel's angle (deg) survives redraws
const pill = (text, onclick, cls = "", dis = false) => h("button", { class: "wu-pill " + cls, disabled: dis, onclick }, text);
const darkPill = (text, onclick, dis = false) => h("button", { class: "wu-dpill", disabled: dis, onclick }, text);
const sec = (t, right) => h("div", { class: "wu-sec" }, h("span", {}, t), right || null);
const grade = (k) => (k <= 0 ? "D" : k < 0.2 ? "C" : k < 0.4 ? "B" : k < 0.6 ? "A" : k < 0.85 ? "S" : "SS");
const SIGIL_TAG = { soles: ["Movement", "#4f7dff"], reach: ["Reach", "#3fbf8f"], power: ["Power", "#e8553f"], spring: ["Movement", "#4f7dff"], charge: ["Power", "#e8553f"],
  coil: ["Movement", "#4f7dff"], flow: ["Technique", "#9b5cff"], awake: ["Awakening", "#d9a400"], lead: ["Score", "#e8553f"], life: ["Survival", "#3fbf8f"], gold: ["Reward", "#d9a400"],
  gale: ["Movement", "#4f7dff"], titanarm: ["Reach", "#3fbf8f"], glass: ["Power", "#e8553f"], feather: ["Movement", "#4f7dff"], core: ["Technique", "#9b5cff"],
  harmony: ["Resonance", "#ffd54a"], keen: ["Power", "#e8553f"], hexslow: ["Hex", "#c2185b"], hexdull: ["Hex", "#c2185b"], hexshort: ["Hex", "#c2185b"],
  hexseal: ["Hex", "#c2185b"], eye: ["Insight", "#29b6f6"], tempo: ["Tempo", "#29b6f6"], burst: ["Awakening", "#d9a400"], spark2: ["Awakening", "#d9a400"],
  gamble: ["Gamble", "#ff8f00"], ward: ["Score", "#e8553f"], phoenix: ["Survival", "#3fbf8f"] };
// sigil tier frame (WuWa-style blue / purple / gold); the old sigils without `t` count as tier 1
const SIGIL_TIER = ["#5aa0ff", "#5aa0ff", "#b07bff", "#ffc83d"];
const SIGIL_ART = { soles: "Featured", reach: "Strategy", power: "Combat", spring: "Leisure", charge: "rewards", coil: "Recurring", flow: "Modifiers", awake: "featured", lead: "crest", life: "heart", gold: "Permanent",
  gale: "sg_gale", titanarm: "sg_arm", glass: "sg_glass", feather: "sg_feather", core: "chip", harmony: "sg_harmony", keen: "sg_blade",
  hexslow: "sg_hex", hexdull: "sg_hex", hexshort: "sg_hex", hexseal: "sg_seal", eye: "sg_eye", tempo: "clock", burst: "sg_burst", spark2: "sg_spark",
  gamble: "sg_dice", ward: "sg_ward", phoenix: "sg_phoenix" };

export function openSim(host, play, onChange, start) {
  // "holo:<boss>" opens Tactical Holograms on that boss (owner: Back on a hologram result returns to the boss you were doing)
  let startBoss = null; if (typeof start === "string" && start.startsWith("holo:")) { startBoss = start.slice(5); start = "holo"; }
  const passEv = !!(start && NAV[start]?.pass && !navOn(start));   // a past pass's rerun, opened from Events → Pass events
  let sel = start && NAV[start] && (navOn(start) || passEv) ? start : order()[0], stage = !!start && start === sel && start !== "camp", holoBoss = startBoss && BOSSES[startBoss] ? startBoss : null, holoLv = holoBoss ? holoOpen(sim(profile()), holoBoss) : null, rwGroup = null;
  let endPick = { rk: null, sk: "" }, sigil = null, modal = null;
  let crisis = { foe: "bot", level: 0.85, boss: liveBosses()[0], mods: [] }, rushLv = 0.4, spinMsg = "", spinning = false;
  const page = h("div", { class: "wu" });
  const back = () => {
    sfx.ui();
    if (modal) modal = null;
    else if (rwGroup != null) rwGroup = null;
    else if (sel === "holo" && holoBoss) holoBoss = null;
    else if (stage && passEv && NAV[sel]?.pass) { api.close(); setTimeout(() => window.__game?.openMenu?.("events", "passev"), 0); return; }   // (after this Escape: the title would close it again)
    else if (stage) stage = false;
    else return api.close();
    draw();
  };
  const esc = (e) => { if (e.code === "Escape") back(); };
  const close = () => { page.remove(); removeEventListener("keydown", esc); };
  addEventListener("keydown", esc);
  const api = { close, wrap: page, body: page };
  const go = (cfg) => { sfx.ui(); play({ type: "casual", ...cfg }); };
  const pickMode = (id) => { if (spinning) return; sel = id; stage = false; holoBoss = null; rwGroup = null; sfx.ui(); draw(); };

  const draw = () => {
    const keep = [...page.querySelectorAll("*")].filter((e) => e.scrollTop || e.scrollLeft).map((e) => [e.className, e.scrollTop, e.scrollLeft]);
    const S = simState(), p = profile(), now = new Date();
    const redraw = () => { onChange && onChange(); draw(); };
    const remain = untilText(passEnd(now) - now);
    const N = NAV[sel];
    page.innerHTML = "";
    page.style.setProperty("--ec", N.color);
    const top = (icon, title, sub, right) => h("div", { class: "wu-top" },
      h("div", { class: "wu-tl" }, gEl(icon, 34), h("div", {}, h("b", {}, title), sub ? h("small", {}, sub) : null)),
      h("div", { class: "wu-tr" }, ...right));
    const iBtn = h("button", { class: "wu-ib", title: "How it works", onclick: () => { sfx.ui(); modal = "info"; draw(); } }, gEl("info", 34));
    const xBtn = h("button", { class: "wu-ib", title: "Close", onclick: () => { sfx.ui(); api.close(); } }, gEl("close", 34));
    const bBtn = h("button", { class: "wu-ib", title: "Back", onclick: back }, gEl("back", 34));
    const groups = rewardGroups(S);

    if (!stage) {
      // ---------------- event shell: rail · tabs · key art · info column
      const dots = { camp: S.camp.tasks.filter((t) => t.done && !t.got).length + (S.camp.login ? 0 : 1), simu: simuWeek().filter((o) => S.simu.done[o.id] && !S.simu.got[o.id]).length };
      // owner: a finished event says so: every reward row claimed (or the mode's own finish line)
      const doneAll = { simu: S.simu.all, holo: liveBosses().every((id) => (S.holo[id] ?? -1) >= HOLO.length - 1), gate: S.gate.best >= GATE_FLOORS, rush: S.rush.got.length >= RUSH_RW.length };
      for (const m of ["tower", "moon", "sbr", "dust", "end"]) if (groups[m]) doneAll[m] = groups[m].every((g) => g.rows.every((r) => r.got));
      // every mode on one list (owner: no category rail, no Featured / Recurring labels)
      const tabs = h("div", { class: "wu-tabs" }, ...order().map((m) => [
        h("button", { class: "wu-tab" + (m === sel ? " on" : "") + (NAV[m].pass ? " pass" : "") + (doneAll[m] ? " done" : ""), style: `--tc:${NAV[m].color}`, onclick: () => pickMode(m) },
          h("span", { class: "wu-tab-art" }, (() => { const e = h("span"); e.innerHTML = `<svg viewBox="0 0 24 24" width="54" height="54" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${ART[m]}</svg>`; return e; })()),
          doneAll[m] ? h("small", { class: "wu-tab-done" }, "✓ Completed") : NAV[m].pass ? h("small", { class: "wu-tab-pass" }, "Pass event") : gEl(NAV[m].tags[0], 22, "wu-tab-ic"), h("b", {}, NAV[m].name),
          doneAll[m] ? gEl("check", 22, "wu-tab-ok") : null, dots[m] ? h("i", { class: "wu-dot" }) : null)]).flat());
      const info = infoOf(sel, S, p);
      const right = h("div", { class: "wu-info" },
        h("div", { class: "wu-title" }, N.name),
        h("div", { class: "wu-tags" }, ...(N.pass ? [`${PASS_EVENT.season} pass event`] : N.tags).map((t, i) => [i ? h("i") : null, h("span", {}, G[t] ? gEl(t, 20) : null, t)]).flat()),
        doneAll[sel] ? h("div", { class: "wu-donebar" }, gEl("check", 24), h("b", {}, "Event completed"), h("span", {}, "Every reward is claimed. You can still play it.")) : null,
        h("div", { class: "wu-remain" }, h("i"), N.keep ? "Progress is permanent" : `Resets with the pass: ${remain}`),
        h("div", { class: "wu-desc" }, info.desc),
        ...(info.extra || []),
        info.rows?.length ? h("div", { class: "wu-rows" }, ...info.rows.map(([a, b]) => h("div", { class: "wu-row" }, h("span", {}, a), h("b", {}, b)))) : null,
        h("div", { class: "wu-rp" }, info.rpTitle || "Rewards Preview"), info.rp || tilesOf(PREVIEW[sel]),
        info.btn);
      page.append(keyArt(sel), top("featured", "Simulation", `Rally Pass season: ${remain} left`, [sel === "camp" ? h("div", { class: "wu-cap" }, gEl("stamp", 26), h("b", {}, String(S.camp.stamps)), h("small", {}, CAMP.cur)) : null, iBtn, xBtn]),
        tabs, sel === "camp" ? campWheel(S, redraw) : centerOf(sel, S), right);
      page.classList.toggle("cw", sel !== "camp");
    } else {
      page.classList.remove("cw");
      // ---------------- the mode's own screen
      page.append(keyArt(sel, true));
      const st = stageOf(sel, S, p, redraw, groups);
      page.append(top(st.icon || "permanent", st.title, st.sub, [...(st.right || []), iBtn, bBtn]), h("div", { class: "wu-stage " + sel }, st.body));
    }
    if (modal === "info") page.append(infoModal(sel));
    else if (modal === "quit") page.append(quitModal(S, redraw));
    else if (modal === "quitTower") page.append(h("div", { class: "wu-modal-bg", onclick: (e) => { if (e.target === e.currentTarget) back(); } }, h("div", { class: "wu-modal" },
      h("div", { class: "wu-mh" }, h("b", {}, "Abandon the gig?"), h("button", { class: "wu-mx-x", onclick: back }, gEl("close", 28))),
      h("p", {}, "The run ends here. Floor rewards you already got stay yours."),
      h("div", { class: "wu-btns" }, pill("Keep going", back, "ghost"), pill("Abandon", () => { update((q) => { sim(q).tower.run = null; }); modal = null; sfx.ui(); redraw(); })))));
    restore();
    function restore() { for (const [cls, t, l] of keep) { const e = [...page.querySelectorAll("*")].find((x) => x.className === cls); if (e) { e.scrollTop = t; e.scrollLeft = l; } } }
  };

  // ---- the info column of each mode (main view)
  const infoOf = (id, S, p) => {
    const proceed = (label = "Proceed") => { const b = pill(label, () => {}); b.onclick = (e) => { sfx.ui(); const c = page.querySelector(".wu-center"); const r = c?.getBoundingClientRect();
      zoomInto(r ? { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 } : e, () => { stage = true; }); }; return b; };
    if (id === "tower") { const run = S.tower.run; return { desc: `David's last gig. Climb ${TOWER.length} floors of Arasaka Tower, with Adam Smasher at the top. Before every floor, install 1 of 3 pieces of chrome; each one costs Humanity. At 0 Humanity you go cyberpsycho: a huge power spike, but the run ends after that floor. One life.`,
      rows: [["Highest floor", `${S.tower.best}/${TOWER.length}`], ["Current run", run ? `${run.floor}F · Humanity ${Math.max(0, run.hum)}` : "Not started"]], btn: proceed(run ? "Continue" : "Proceed") }; }
    if (id === "moon") return { desc: "Lucy always wanted to go to the moon. Five legs from Night City to the lunar surface; every leg the shuttle gets lighter and floats longer. Win a leg to unlock the next.",
      rows: [["Legs cleared", `${S.moon.best}/${MOON.length}`], ["Gravity on the next leg", `${Math.round(MOON[Math.min(S.moon.best, MOON.length - 1)].g * 100)}%`]], btn: proceed() };
    if (id === "sbr") return { desc: "The race across America. Nine stages from San Diego to New York against eleven riders: drift for boosts, ride in their slipstream, take the shortcuts and open supply crates. The Full Race is all nine in a row, and the most points wins.",
      rows: [["Best Full Race place", S.sbr.gp ? ord_(S.sbr.gp) : "Not raced"], ["Rewards claimed", `${S.sbr.got.length}/${SBR_RW.length}`]], btn: proceed() };
    if (id === "dust") return { desc: "The road from Japan to Egypt. Three of DIO's assassins stand in the way, then DIO himself waits in Cairo. Win a fight to unlock the next.",
      rows: [["Fights won", `${S.dust.best}/${DUST.length}`], ["Next opponent", DUST[Math.min(S.dust.best, DUST.length - 1)].name]], btn: proceed() };
    if (id === "rush") return { desc: `A ${RUSH_T / 60}-minute match against a bot. Every point, hit, smash, PERFECT and swerve scores; points you lose cost score. Reach score goals for rewards (once per pass season).`,
      rows: [["Season best score", `${S.rush.best.toLocaleString()} pts`], ["Score rewards claimed", `${S.rush.got.length}/${RUSH_RW.length}`]], btn: proceed() };
    if (id === "simu") { const list = simuWeek(); return { desc: "Six training simulations, each a match with a goal. Every one pays Yen, pass XP and tokens; finish all six for a bonus.",
      rows: [["Objectives complete", `${list.filter((o) => S.simu.done[o.id]).length}/${list.length}`], ["All-six bonus", S.simu.all ? "Claimed" : "Not yet"]], btn: proceed() }; }
    if (id === "end") { const n = matrixWeek().length, run = S.end.run; return { desc: `This season's rotation of ${n} bosses. Beat them all to clear a round; then they return ${Math.round(MATRIX_STEP * 100)}% stronger with Nightmare brains. Only Legendary or rarer (or boss) rackets and techniques, a technique is required, and each one you use is locked until the round ends. One loss ends the run.`,
      rows: [["Best run", `${S.end.best}/${n * MATRIX_ROUNDS} bosses`], ["Current run", run ? `Round ${run.round} · boss ${run.idx + 1}/${n}` : "Not started"]], btn: proceed(run ? "Continue" : "Proceed") }; }
    if (id === "gate") { const run = S.gate.run; return { desc: `Fifteen gates, one run. Each gate is a short match (first to 5); a boss guards every fifth. Before each gate, pick 1 of 3 sigils that last the whole run. Losing a gate costs a life.`,
      rows: [["Best gate", `${S.gate.best}/${GATE_FLOORS}`], ["Current run", run ? `Gate ${run.floor} · ${run.lives} ${run.lives === 1 ? "life" : "lives"}` : "Not started"]], btn: proceed(run ? "Continue" : "Proceed") }; }
    if (id === "holo") { const done = liveBosses().reduce((a, b) => a + (S.holo[b] ?? -1) + 1, 0); return { desc: "Every boss as a hologram at six difficulties. Level I is the boss at full strength; each level makes it faster, longer-reaching and harder-hitting. Every first clear pays once; Level VI also gives a copy of the boss's weapon.",
      rows: [["Levels cleared", `${done}/${liveBosses().length * HOLO.length}`]], btn: proceed() }; }
    if (id === "crisis") return { desc: "Pick an opponent and stack modifiers. Harder modifiers raise the Yen and pass XP you earn and your Crisis score; easier ones lower them.",
      rows: [["Season best Crisis score", String(S.crisis.best)]], btn: proceed() };
    // camp: the tasks live in the info column (Lollo campaign)
    const Cm = S.camp;
    const task = (done, got, text, act) => h("div", { class: "wu-task" + (got ? " got" : "") }, h("i", { class: "wu-tk" + (got ? " on" : "") }, got ? gEl("check", 16) : null), h("span", {}, text), act || null);
    const claim = (fn) => h("button", { class: "wu-claim", onclick: (e) => { e.stopPropagation(); fn(); } }, "Claim");
    const extra = [sec(`Get ${CAMP.cur}`, h("small", {}, "New tasks every day")), h("div", { class: "wu-tasks" },
      task(Cm.login, Cm.login, `Log in today: 1 ${CAMP.one}`, Cm.login ? null : claim(() => { update((q) => { const c = sim(q).camp; if (!c.login) { c.login = true; c.stamps++; } }); sfx.summon(1); onChange?.(); draw(); })),
      ...Cm.tasks.map((t) => { const T = TK[t.id]; return task(t.done, t.got, `${T.text} (${t.n}/${T.n}): ${T.st} ${T.st > 1 ? CAMP.cur : CAMP.one}`,
        t.done && !t.got ? claim(() => { update((q) => { const x = sim(q).camp.tasks.find((y) => y.id === t.id); if (x && x.done && !x.got) { x.got = true; sim(q).camp.stamps += T.st; } }); sfx.summon(1); onChange?.(); draw(); }) : null); }))];
    const enc = Cm.w >= WHEELS.length, grand = enc ? null : WHEELS[Cm.w][0];
    return { desc: `Every ${CAMP.one} spins the wheel once, and a prize you win is greyed out. Land on the GRAND prize to win it plus everything left on the wheel, then move on to the next wheel (${WHEELS.length} in all). Resets with the next Rally Pass.`,
      extra, rows: [["Wheel", enc ? "Encore (all wheels cleared)" : `${Cm.w + 1}/${WHEELS.length}`], ["Prizes left on this wheel", enc ? "Endless" : String(8 - Cm.taken.length)]],
      rpTitle: enc ? "Encore wheel" : "Grand prize", rp: enc ? null : tilesOf(grand),
      btn: null };   // the Spin button sits under the wheel (owner: it was off-screen at the bottom of this column)
  };

  // ---- Stamp Campaign wheel (Lollo style: prize ring around a dark lens, pointer on the right; won prizes greyed out)
  let disc = null, msgEl = null;
  const slotArt = (g, size) => { const k = Object.keys(g)[0]; return k === "xp" ? h("span", { class: "wu-txt" }, "XP") : k === "tok" ? tokEl(size) : rewardArt(g, "wl-art", size); };
  // the highlight under the pointer: an annular wedge exactly one slice wide (owner: the old rounded box didn't match the slice)
  const wedge = (seg) => { const a = (seg / 2) * Math.PI / 180, R = 103, r = 40, c = Math.cos(a), s = Math.sin(a), f = (v) => v.toFixed(2);
    const e = h("div", { class: "wl-sel" }); e.innerHTML = `<svg viewBox="-106 -106 212 212"><path d="M${f(r * c)} ${f(-r * s)}L${f(R * c)} ${f(-R * s)}A${R} ${R} 0 0 1 ${f(R * c)} ${f(R * s)}L${f(r * c)} ${f(r * s)}A${r} ${r} 0 0 0 ${f(r * c)} ${f(-r * s)}Z"/></svg>`; return e; };
  const campWheel = (S) => {
    const Cm = S.camp, enc = Cm.w >= WHEELS.length, slots = enc ? ENCORE.map(([, g]) => g) : WHEELS[Cm.w], taken = enc ? [] : Cm.taken;
    const n = slots.length, seg = 360 / n, home = 90 - seg / 2;
    if (!spinning) wheelRot = Math.round((wheelRot - home) / seg) * seg + home;   // a slice always sits exactly in the pointer wedge
    const col = (i) => (taken.includes(i) ? "#8d877c" : !enc && i === 0 ? "#f7dc93" : i % 2 ? "#e6dfd2" : "#ece6db");
    const ring = slots.map((_, i) => `${col(i)} ${i * seg}deg ${(i + 1) * seg - 0.6}deg, #b8b0a2 ${(i + 1) * seg - 0.6}deg ${(i + 1) * seg}deg`).join(", ");
    const band = slots.map((g, i) => { const k = Object.keys(g)[0]; return `${taken.includes(i) ? "#6d685f" : !enc && i === 0 ? "#e0a020" : RW_COL[k] || "#999"} ${i * seg + 1}deg ${(i + 1) * seg - 1}deg, transparent ${(i + 1) * seg - 1}deg ${(i + 1) * seg + 1}deg`; }).join(", ");
    disc = h("div", { class: "wl-disc", style: `background:conic-gradient(${ring});transform:rotate(${wheelRot}deg)` },
      h("div", { class: "wl-band", style: `background:conic-gradient(${band})` }),
      ...slots.map((g, i) => { const k = Object.keys(g)[0], v = g[k], many = Object.keys(g).length > 1;
        return h("div", { class: "wl-lab" + (taken.includes(i) ? " taken" : "") + (!enc && i === 0 ? " grand" : ""), style: `transform:rotate(${(i + 0.5) * seg}deg)`, title: rwText(g) },
          h("div", { class: "wl-in" }, !enc && i === 0 ? h("i", { class: "wl-gtag" }, "GRAND") : null, slotArt(g, enc ? 30 : 38),
            h("b", {}, typeof v === "number" ? v.toLocaleString() + (many ? " +" : "") : ""), taken.includes(i) ? gEl("check", 26, "wl-chk") : null)); }));
    msgEl = h("div", { class: "wl-msg" + (spinMsg ? " on" : "") }, spinMsg || (enc ? "Encore wheel: every wheel is cleared" : `Wheel ${Cm.w + 1} of ${WHEELS.length}`));
    return h("div", { class: "wu-center" }, h("div", { class: "wl-wheel" + (enc ? " enc" : "") }, h("div", { class: "wl-frame" }), disc, wedge(seg),
      h("div", { class: "wl-lens" }, gEl("stamp", 58), h("b", {}, String(Cm.stamps)), h("small", {}, CAMP.cur)),
      h("div", { class: "wl-ptr" }, h("i"), h("i"))),
      enc ? null : h("div", { class: "wl-steps" }, ...WHEELS.map((_, k) => h("i", { class: k < Cm.w ? "done" : k === Cm.w ? "on" : "" }))), msgEl,
      h("div", { class: "wl-spin" }, pill(spinning ? "Spinning…" : Cm.stamps ? `Spin the wheel (1 ${CAMP.one})` : `No ${CAMP.cur}: finish a task`, () => spin(), "", spinning || Cm.stamps < 1)));
  };
  const spin = () => {
    if (spinning) return;
    let res = null; update((q) => { const c = sim(q).camp; if (c.stamps < 1) return; c.stamps--; res = campSpin(q); c.lastSpin = res.i; c.wheel++; });
    if (!res) return;
    const seg = 360 / res.slots.length, i = res.i;
    spinning = true; spinMsg = ""; sfx.ui();
    const want = 90 - (i + 0.5) * seg;   // the prize stops centred in the pointer wedge on the right
    const from = wheelRot; wheelRot = from + 360 * 6 + ((((want - from) % 360) + 360) % 360);
    const d = disc;
    page.querySelector(".wu-info .wu-pill")?.setAttribute("disabled", "");
    if (msgEl) msgEl.textContent = "Spinning…";
    requestAnimationFrame(() => { d.style.transition = "transform 4.2s cubic-bezier(.12,.72,.08,1)"; d.style.transform = `rotate(${wheelRot}deg)`; });
    let last = 0; const t0 = performance.now(), tick = () => { const k = Math.min(1, (performance.now() - t0) / 4200), e = 1 - Math.pow(1 - k, 3.2), a = (from + (wheelRot - from) * e) / seg | 0; if (a !== last) { last = a; sfx.wheelTick(); } if (k < 1 && page.isConnected) requestAnimationFrame(tick); }; tick();
    setTimeout(() => {
      spinning = false;
      if (res.grand) {
        spinMsg = `GRAND PRIZE! Wheel cleared${res.slots === WHEELS[WHEELS.length - 1] ? ": that was the last wheel" : ": on to the next wheel"}`;
        const sum = {}; for (const g of res.got) for (const [k, v] of Object.entries(g)) sum[k] = (sum[k] || 0) + v;
        if (page.isConnected) { onChange?.(); draw(); }
        showRewards(rewardPop(sum), "Grand prize: the whole wheel is yours");
        return;
      }
      spinMsg = "You won " + rwText(res.got[0]) + "!"; sfx.summon(1); if (page.isConnected) { onChange?.(); draw(); }
    }, 4400);
  };

  // ---- centre pieces (owner: something to look at / play with instead of only key art, like the Stamp Campaign wheel)
  // clicking a centre piece zooms INTO the spot you clicked (owner: not just a popup): the hub dives toward the point with a
  // flash ring there, then the mode's screen grows out of that same point (zoomInto / .wu-stage.zin, simwu.css)
  const open = (fn) => (e) => { e?.stopPropagation?.(); sfx.ui(); zoomInto(e, () => { fn && fn(); stage = true; }); };
  let zooming = false;
  const zoomInto = (e, then) => {
    if (zooming) return;
    const x = e?.clientX ?? innerWidth / 2, y = e?.clientY ?? innerHeight / 2, R = page.getBoundingClientRect(), k = page.getBoundingClientRect().width / page.offsetWidth || 1;
    const px = (x - R.left) / k, py = (y - R.top) / k;   // page coordinates (the page may be zoomed by --fit)
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { then(); draw(); return; }
    zooming = true;
    page.style.setProperty("--zx", px + "px"); page.style.setProperty("--zy", py + "px");
    page.classList.add("zoomout");
    page.append(h("i", { class: "wu-zring", style: `left:${px}px;top:${py}px` }));
    setTimeout(() => {
      then(); page.classList.remove("zoomout"); draw(); zooming = false;
      const st = page.querySelector(".wu-stage");
      if (st) { const b = st.getBoundingClientRect(); st.style.transformOrigin = `${(x - b.left) / k}px ${(y - b.top) / k}px`; st.classList.add("zin"); }
      page.classList.add("zinpage"); setTimeout(() => page.classList.remove("zinpage"), 600);
    }, 420);
  };
  const centerOf = (id, S) => {
    const box = (cls, ...kids) => h("div", { class: "wu-center cw-" + cls }, ...kids);
    if (id === "tower") {   // the tower: floors stacked bottom to top, your Humanity draining on the side
      const run = S.tower.run, at = run ? run.floor : S.tower.best + 1;
      const fl = [...TOWER].map((F, k) => h("div", { class: "tw-fl" + (k + 1 < at ? " done" : "") + (k + 1 === at ? " cur" : "") + (F.boss ? " boss" : ""), onclick: open() }, h("b", {}, `${k + 1}F`), h("span", {}, F.name), F.boss ? bossPic(F.boss, 26) : null)).reverse();
      const hum = run ? run.hum : 100;
      return box("tower", h("div", { class: "tw-wrap" }, h("div", { class: "tw-tower" }, h("i", { class: "tw-spire" }), ...fl),
        h("div", { class: "tw-side" }, h("div", { class: "tw-humv" + (hum <= 0 ? " psy" : "") }, h("i", { style: `height:${Math.max(0, hum)}%` })), h("b", {}, hum <= 0 ? "PSYCHO" : String(hum)), h("small", {}, "Humanity"))),
        h("div", { class: "wl-msg" }, run ? `On ${run.floor}F · ${run.chrome.length} chrome installed` : S.tower.best >= TOWER.length ? "You beat Adam Smasher this season" : "Start the gig"));
    }
    if (id === "moon") {   // the trip: Earth bottom left, the moon top right, five stops on a dotted arc
      const pts = [[12, 82], [28, 60], [47, 42], [66, 30], [78, 18]];
      return box("moon", h("div", { class: "mn-map", onclick: open() }, h("i", { class: "mn-earth" }), h("i", { class: "mn-moon" }),
        (() => { const e = h("div", { class: "mn-arc" }); e.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M12 82 Q 40 30 86 16" fill="none" stroke="rgba(188,208,255,.5)" stroke-width=".6" stroke-dasharray="1.5 1.5"/></svg>`; return e; })(),
        ...MOON.map((L, i) => h("div", { class: "mn-stop" + (i < S.moon.best ? " done" : "") + (i === S.moon.best ? " cur" : ""), style: `left:${pts[i][0]}%;top:${pts[i][1]}%` }, h("b", {}, String(i + 1)), h("small", {}, L.name), h("em", {}, `${Math.round(L.g * 100)}% g`)))),
        h("div", { class: "wl-msg" }, S.moon.best >= MOON.length ? "You made it to the moon" : `Next stop: ${MOON[S.moon.best].name}`));
    }
    if (id === "sbr" || id === "dust") {   // the route: stops along the trail (races: your best place; crusade: the fights won)
      const race = id === "sbr", pts = [[14, 24], [38, 44], [62, 52], [84, 74]];
      const stops = race ? SBR.map((s, i) => ({ n: s.name, e: S.sbr.best[i] ? `Best: ${ord_(S.sbr.best[i])}` : "", done: S.sbr.got.includes(sbrIx(i)), cur: !S.sbr.got.includes(sbrIx(i)) }))
        : DUST.map((d, i) => ({ n: d.name, e: `First to ${d.pts}`, done: i < S.dust.best, cur: i === S.dust.best, boss: d.boss }));
      if (race) { const m = h("div", { class: "mn-map rt-sbr", onclick: open() }); m.innerHTML = usMap(stops); return box(id, m, h("div", { class: "wl-msg" }, S.sbr.gp === 1 ? "You won the Steel Ball Run" : "Pick a stage or ride the Full Race")); }
      return box(id, h("div", { class: "mn-map rt-" + id, onclick: open() },
        (() => { const e = h("div", { class: "mn-arc" }); e.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${pts.map((q) => q.join(",")).join(" ")}" fill="none" stroke="#ffe2a0" stroke-opacity=".7" stroke-width=".9" stroke-dasharray="2 1.6"/></svg>`; return e; })(),
        ...stops.map((s, i) => h("div", { class: "mn-stop" + (s.done ? " done" : "") + (s.cur ? " cur" : ""), style: `left:${pts[i][0]}%;top:${pts[i][1]}%` }, s.boss ? bossPic(s.boss, 44) : h("b", {}, String(i + 1)), h("small", {}, s.n), h("em", {}, s.e)))),
        h("div", { class: "wl-msg" }, S.dust.best >= DUST.length ? "DIO is defeated" : `Next: ${DUST[S.dust.best].name}`));
    }
    if (id === "rush") {   // a stopwatch: reward marks around the dial, the needle at your season best
      const MAX = RUSH_RW[RUSH_RW.length - 1][0], ang = (v) => -135 + 270 * Math.min(1, v / MAX), best = S.rush.best;
      const dial = h("div", { class: "rd-dial" }, h("i", { class: "rd-crown" }), h("i", { class: "rd-arc", style: `--a:${(ang(best) + 135) / 270}` }),
        ...RUSH_RW.map(([need, g], i) => h("div", { class: "rd-mark" + (S.rush.got.includes(i) ? " got" : best >= need ? " got" : ""), style: `transform:rotate(${ang(need)}deg)`, title: `${need.toLocaleString()} pts: ${rwText(g)}` },
          h("div", { class: "rd-tip", style: `transform:rotate(${-ang(need)}deg)` }, splitRw(g).slice(0, 1).map((x) => itemTile(x, S.rush.got.includes(i)))[0], h("small", {}, need >= 1000 ? need / 1000 + "k" : need)))),
        h("i", { class: "rd-needle", style: `transform:rotate(${ang(best)}deg)` }),
        h("div", { class: "rd-face" }, h("b", {}, best.toLocaleString()), h("small", {}, "season best"), h("em", {}, `${RUSH_T / 60}:00`)));
      return box("rush", dial, h("div", { class: "wl-msg" }, best ? `Next: ${(RUSH_RW.find(([n]) => n > best)?.[0] || MAX).toLocaleString()} pts` : "Set a score to start the clock"));
    }
    if (id === "simu") {   // six objective cards that flip face up when cleared, a bonus card in the middle
      const list = simuWeek(), done = list.filter((o) => S.simu.done[o.id]).length;
      const card = (o, i) => h("button", { class: "fc" + (S.simu.done[o.id] ? " up" : ""), style: `--d:${i * 0.06}s`, onclick: open() },
        h("div", { class: "fc-in" }, h("div", { class: "fc-back" }, h("b", {}, String(i + 1)), h("small", {}, o.text)), h("div", { class: "fc-front" }, gEl("check", 40), h("small", {}, o.text))));
      return box("simu", h("div", { class: "fc-grid" }, ...list.slice(0, 3).map(card), h("div", { class: "fc-bonus" + (done >= list.length ? " up" : "") }, gEl("rewards", 36), h("b", {}, `${done}/${list.length}`), h("small", {}, S.simu.all ? "Bonus claimed" : "All six: bonus")), ...list.slice(3).map((o, i) => card(o, i + 3))),
        h("div", { class: "wl-msg" }, `${done} of ${list.length} cleared`));
    }
    if (id === "end") {   // the season's bosses × rounds: beaten ones stamped, the current fight pulsing
      const bs = matrixWeek(), n = bs.length, run = S.end.run, cur = run ? (run.round - 1) * n + run.idx : -1;
      const rows = Array.from({ length: MATRIX_ROUNDS }, (_, r) => h("div", { class: "mx-row" }, h("span", { class: "mx-r" }, `R${r + 1}`, h("small", {}, `×${matK(r + 1).toFixed(2)}`)),
        ...bs.map((b, i) => { const k = r * n + i; return h("div", { class: "mx-cell" + (k < S.end.best ? " beat" : "") + (k === cur ? " cur" : ""), title: `${BOSSES[b].name} · round ${r + 1}` }, bossPic(b, 34), k < S.end.best ? h("i", { class: "mx-stamp" }, "✕") : null); })));
      return box("end", h("div", { class: "mx-board", onclick: open() }, ...rows), h("div", { class: "wl-msg" }, run ? `Run in progress: round ${run.round}, boss ${run.idx + 1}` : `Best run: ${S.end.best} bosses`));
    }
    if (id === "gate") {   // a winding path of 15 doors; cleared ones stand open, a boss guards every fifth
      const run = S.gate.run, best = S.gate.best;
      const doors = Array.from({ length: GATE_FLOORS }, (_, k) => { const f = k + 1, sig = run && run.bless[k - 1];
        return h("div", { class: "gt-door" + (f <= best ? " open" : "") + (run && run.floor === f ? " cur" : "") + (f % 5 === 0 ? " boss" : ""), style: `--x:${k % 5};--y:${Math.floor(k / 5)}` },
          h("i", { class: "gt-arch" }), h("b", {}, f % 5 === 0 ? "☠" : String(f)), sig ? h("span", { class: "gt-sig", title: BL[sig]?.name }, gEl(SIGIL_ART[sig], 16)) : null); });
      return box("gate", h("div", { class: "gt-path", onclick: open() }, ...doors), h("div", { class: "wl-msg" }, run ? `Gate ${run.floor} · ${run.lives} ${run.lives === 1 ? "life" : "lives"} left` : `Best: gate ${best} of ${GATE_FLOORS}`));
    }
    if (id === "holo") {   // a turning ring of boss holograms, I-VI pips under each; the front one opens its levels
      const ids = liveBosses(); holoSpin = ((holoSpin % ids.length) + ids.length) % ids.length;
      const step = 360 / ids.length;
      const ring = h("div", { class: "hr-ring", style: `--rot:${-holoSpin * step}deg` }, ...ids.map((b, i) => { const lv = (S.holo[b] ?? -1) + 1;
        return h("div", { class: "hr-item" + (i === holoSpin ? " front" : ""), style: `--a:${i * step}deg`, onclick: (e) => { e.stopPropagation(); if (i === holoSpin) open(() => { holoBoss = b; })(); else { holoSpin = i; sfx.ui(); draw(); } } },
          h("div", { class: "hr-holo" }, bossPic(b, 64)), h("div", { class: "hr-pips" }, ...HOLO.map((_, k) => h("i", { class: k < lv ? "on" : "" }))), h("small", {}, BOSSES[b].name)); }));
      const arrow = (d, t) => h("button", { class: "hr-arr", onclick: () => { holoSpin += d; sfx.ui(); draw(); } }, t);
      return box("holo", h("div", { class: "hr-stage" }, ring), h("div", { class: "hr-ctl" }, arrow(-1, "‹"), h("b", {}, BOSSES[ids[holoSpin]].name), arrow(1, "›")),
        h("div", { class: "wl-msg" }, "Click the front hologram to pick a level"));
    }
    if (id === "crisis") {   // Threat Gauge (owner: the Crisis Roll slot machine is gone): your current mix's Crisis score on a dial,
      // danger zones, a gold tick at the season best, the active modifiers underneath; click to set it up
      const MAX = 450, sc = crisisScore(crisis.mods, crisis.foe), best = S.crisis.best;
      const ZONES = [[0, 60, "CALM", "#5fd08a"], [60, 150, "ALERT", "#ffd23d"], [150, 280, "DANGER", "#ff8a3d"], [280, MAX, "CATASTROPHE", "#ff2d55"]];
      const ang = (v) => -90 + Math.min(1, v / MAX) * 180, pt = (v, r) => { const a = (ang(v) - 90) * Math.PI / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
      const arc = (a, b, r) => { const [x0, y0] = pt(a, r), [x1, y1] = pt(b, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
      const zone = ZONES.find(([a, b]) => sc >= a && sc < b) || ZONES[ZONES.length - 1];
      const [bx0, by0] = pt(best, 70), [bx1, by1] = pt(best, 96);
      const svg = `<svg viewBox="0 0 200 112" class="tg-dial">${ZONES.map(([a, b, , c]) => `<path d="${arc(a, b, 84)}" stroke="${c}" stroke-width="20" fill="none" opacity="${c === zone[3] ? 1 : .35}"/>`).join("")}
        ${best ? `<line x1="${bx0.toFixed(1)}" y1="${by0.toFixed(1)}" x2="${bx1.toFixed(1)}" y2="${by1.toFixed(1)}" stroke="#ffd86b" stroke-width="4"/>` : ""}
        <g class="tg-needle" style="transform:rotate(${ang(sc).toFixed(1)}deg)"><path d="M97 100L100 26L103 100Z" fill="#fff"/></g><circle cx="100" cy="100" r="9" fill="#fff"/></svg>`;
      const dial = h("div", { class: "tg-wrap", onclick: open(), title: "Set up Virtual Crisis" });
      dial.innerHTML = svg;
      dial.append(h("div", { class: "tg-read", style: `--zc:${zone[3]}` }, h("b", {}, String(sc)), h("span", {}, zone[2]), h("small", {}, `rewards ×${crisisK(crisis.mods).toFixed(2)}${best ? ` · best ${best}` : ""}`)));
      const chips = crisis.mods.length ? crisis.mods.filter((m) => MOD[m]).map((m) => h("span", { class: "tg-chip" + (MOD[m].k < 0 ? " easy" : "") }, MOD[m].name, h("em", {}, `${MOD[m].k > 0 ? "+" : ""}${Math.round(MOD[m].k * 100)}%`)))
        : [h("span", { class: "tg-none" }, "No modifiers yet")];
      return box("crisis", dial, h("div", { class: "tg-chips" }, ...chips), h("div", { class: "wl-msg" }, "Stack harder modifiers to push the needle. Click the gauge to set up your run"));
    }
    return null;
  };
  let holoSpin = 0;

  // ---- reward lists (WuWa "Stage Rewards": category cards left, "Reach N ..." rows right)
  const rewardGroups = (S) => {
    const row = (text, cur, need, r, got) => ({ text, prog: `${Math.min(cur, need).toLocaleString()}/${need.toLocaleString()}`, r, got });
    return {
      tower: [{ name: "Arasaka Tower", rows: Object.entries(TOWER_RW).map(([f, g]) => row(`Clear floor ${f} (${TOWER[f - 1].name})`, S.tower.best, +f, g, S.tower.got.includes(+f))) }],
      moon: [{ name: "Fly Me to the Moon", rows: MOON.map((L, i) => row(`Clear ${L.name}`, S.moon.best, i + 1, MOON_RW[i], S.moon.got.includes(i))) }],
      sbr: [{ name: "Steel Ball Run", rows: SBR_RW.map((g, i) => { const b = SBR_STAGE(i) >= 0 ? S.sbr.best[SBR_STAGE(i)] : S.sbr.gp; return { text: SBR_GOAL[i], prog: b ? `Best: ${ord_(b)}` : "Not raced", r: g, got: S.sbr.got.includes(i) }; }) }],
      dust: [{ name: "Stardust Crusade", rows: DUST.map((d, i) => row(`Beat ${d.name}`, S.dust.best, i + 1, DUST_RW[i], S.dust.got.includes(i))) }],
      rush: [{ name: "Wasteland Rush", rows: RUSH_RW.map(([need, g], i) => row(`Reach ${need.toLocaleString()} points in Wasteland Rush`, S.rush.best, need, g, S.rush.got.includes(i))) }],
      end: [{ name: "Endstate Matrix", rows: Object.entries(END_RW).map(([f, g]) => row(`Beat ${f} bosses in one Matrix run`, S.end.best, +f, g, S.end.got.includes(+f))) }],
      gate: [{ name: "Thousand Gates", rows: Object.entries(GATE_RW).map(([f, g]) => row(`Clear gate ${f} in one run`, S.gate.best, +f, g, S.gate.got.includes(+f))) }],
      holo: liveBosses().map((id) => ({ name: BOSSES[id].name, rows: HOLO.map((L, i) => row(`Clear ${BOSSES[id].name} Hologram ${L.n}`, (S.holo[id] ?? -1) + 1, i + 1, holoReward(id, i), (S.holo[id] ?? -1) >= i)) })),
    };
  };
  const rewardsView = (list) => {
    const gi = Math.min(rwGroup || 0, list.length - 1), G0 = list[gi];
    return h("div", { class: "wu-rwv" },
      h("div", { class: "wu-rwcats" }, ...list.map((g, i) => h("button", { class: "wu-rwcat" + (i === gi ? " on" : ""), onclick: () => { rwGroup = i; sfx.ui(); draw(); } },
        h("b", {}, g.name), h("span", {}, `${g.rows.filter((r) => r.got).length}/${g.rows.length}`), g.rows.every((r) => r.got) ? gEl("check", 26, "wu-ok") : null))),
      h("div", { class: "wu-rwrows" }, ...G0.rows.map((r) => h("div", { class: "wu-rwrow" + (r.got ? " got" : "") },
        h("div", { class: "wu-rwt" }, gEl("crest", 22), h("div", {}, h("b", {}, r.text), h("span", {}, r.prog))),
        tilesOf(r.r), h("div", { class: "wu-rwst" }, r.got ? [gEl("check", 22), " Claimed"] : "Ongoing")))));
  };
  const rwBtn = (list) => h("button", { class: "wu-roundbtn", onclick: () => { rwGroup = 0; sfx.ui(); draw(); } }, gEl("rewards", 30), h("span", {}, "Rewards"),
    h("small", {}, `${list.reduce((a, g) => a + g.rows.filter((r) => r.got).length, 0)}/${list.reduce((a, g) => a + g.rows.length, 0)}`));

  // ---- each mode's own screen
  const stageOf = (id, S, p, redraw, groups) => {
    if (rwGroup != null && groups[id]) return { icon: "rewards", title: `${NAV[id].name}: Rewards`, sub: "Claimed automatically when you reach them", body: rewardsView(groups[id]) };
    if (id === "holo") return holoStage(S);
    if (id === "tower") return towerStage(S);
    if (id === "moon") return moonStage(S);
    if (id === "sbr") return sbrStage(S);
    if (id === "dust") return dustStage(S);
    if (id === "end") return endStage(S, p);
    if (id === "rush") return rushStage(S);
    if (id === "gate") return gateStage(S);
    if (id === "simu") return simuStage(S, redraw);
    return { icon: "permanent", title: "Virtual Crisis", sub: "Modifiers", body: crisisBody(crisis, S, go, draw) };
  };

  const holoStage = (S) => {
    const ids = liveBosses();
    if (!holoBoss) {   // boss list (Path of Growth style rows)
      return { icon: "permanent", title: "Tactical Holograms", sub: "Choose a boss", right: [rwBtn(rewardGroups(S).holo)], body: h("div", { class: "wu-list" },
        ...ids.map((id) => { const B = BOSSES[id], lv = S.holo[id] ?? -1, next = Math.min(lv + 1, HOLO.length - 1), all = lv >= HOLO.length - 1;
          return h("div", { class: "wu-lrow", style: `--bc:${B.color}` },
            h("div", { class: "wu-por" }, bossPic(id, 56)),
            h("div", { class: "wu-lname" }, h("b", {}, `Tactical Hologram: ${B.name}`), h("span", {}, `Current difficulty: ${lv + 1}/${HOLO.length}`)),
            tilesOf(holoReward(id, next), all),
            darkPill(all ? "Replay" : "Challenge", () => { holoBoss = id; holoLv = holoOpen(S, id); sfx.ui(); draw(); })); })) };
    }
    const B = BOSSES[holoBoss], lv = S.holo[holoBoss] ?? -1, i = holoLv ?? 0, L = HOLO[i], done = i <= lv, top = holoOpen(S, holoBoss), open = i <= top, SK = SKILL[B.skill];
    const nums = h("div", { class: "wu-nums" }, ...HOLO.map((X, k) => h("button", { class: "wu-num" + (k === i ? " on" : "") + (k <= lv ? " done" : "") + (k > top ? " lock" : ""),
      onclick: () => { holoLv = k; sfx.ui(); draw(); } }, h("b", {}, X.n), k <= lv ? gEl("check", 30, "wu-numok") : null)));
    return { icon: "permanent", title: `Tactical Hologram: ${B.name}`, sub: `Difficulty ${L.n}`, right: [rwBtn(rewardGroups(S).holo)], body: h("div", { class: "wu-holo", style: `--bc:${B.color}` }, nums,
      h("div", { class: "wu-emb" }, h("div", { class: "wu-emb-ring" }), bossPic(holoBoss, 220, "big")),
      h("div", { class: "wu-hside" },
        h("div", { class: "wu-hname" }, B.name), h("div", { class: "wu-hlv" }, `Difficulty ${L.n} · stats ×${L.mul.toFixed(2)} · ${L.level >= 1 ? "Nightmare" : "Expert"} brain · first to ${L.pts}`),
        h("div", { class: "wu-mech" }, h("div", { class: "wu-mech-h" }, gEl("info", 26), "Special Mechanism"),
          h("p", {}, h("b", {}, `[${SK?.name || "Technique"}]: `), SK?.text || ""),
          h("p", {}, h("b", {}, "[Hologram]: "), L.mul > 1 ? `Moves, reaches and hits ×${L.mul.toFixed(2)}; its technique recharges ${Math.round((1 - 1 / L.mul) * 100)}% faster.` : "The boss at its normal strength.")),
        h("div", { class: "wu-rec" }, done ? "Cleared" : "No challenge record", h("span", {}, "›")),
        sec("First-Clear Rewards"), tilesOf(holoReward(holoBoss, i), done),
        !open ? h("div", { class: "wu-warn" }, `Clear Difficulty ${HOLO[i - 1].n} on this boss, or Difficulty ${HOLO[i].n} on any boss, first`) : null,
        h("button", { class: "wu-orn", disabled: !open, onclick: () => go(holoCfg(holoBoss, i)) }, done ? "Challenge Again" : "Challenge"))) };
  };

  const endStage = (S, p) => {
    const run = S.end.run, list = matrixWeek(), n = list.length, total = n * MATRIX_ROUNDS;
    const thr = Object.keys(END_RW).map(Number), next = thr.find((t) => t > S.end.best) || thr[thr.length - 1];
    const curR = run ? run.round : 1, curI = run ? run.idx : 0;
    const left = h("div", { class: "wu-mxl" },
      h("div", { class: "wu-grade" }, h("b", {}, grade(S.end.best / total))),
      h("div", { class: "wu-tp" }, h("small", {}, "Best run (bosses beaten)"), h("b", {}, String(S.end.best))),
      h("div", { class: "wu-nl" }, h("div", {}, h("span", {}, "Next reward"), h("span", {}, `${next} bosses`)), h("div", { class: "wu-bar" }, h("i", { style: `width:${Math.min(100, S.end.best / next * 100)}%` }))),
      h("div", { class: "wu-cp" }, h("small", {}, "Current progress"), h("b", {}, gEl("pin", 24), run ? `Round ${run.round}` : "Not started")),
      h("div", { class: "wu-ports" }, ...list.map((id, i) => h("div", { class: "wu-port" + (run && i < curI ? " done" : "") + (run && i === curI ? " cur" : ""), style: `--bc:${BOSSES[id].color}`, title: BOSSES[id].name },
        bossPic(id, 40), h("small", {}, BOSSES[id].name)))));
    const rounds = h("div", { class: "wu-rounds" }, ...Array.from({ length: MATRIX_ROUNDS }, (_, r) => {
      const R = r + 1, beaten = run ? (R < run.round ? n : R === run.round ? run.idx : 0) : Math.max(0, Math.min(n, S.end.best - r * n));
      return h("div", { class: "wu-round" + (run && R === run.round ? " cur" : "") },
        h("b", { class: "wu-rn" }, String(R).padStart(2, "0")),
        h("div", { class: "wu-rinfo" }, h("b", {}, `Round ${R}`), h("span", {}, `Stats ×${matK(R).toFixed(2)} · ${R >= 2 ? "Nightmare" : "normal"} brains`)),
        h("div", { class: "wu-rprog" }, gEl("Combat", 18), `${beaten}/${n}`));
    }));
    let pick = null, btns;
    if (run) {
      const inv = p.inv || {}, own = p.skills || {};
      // (owner) only Legendary / Mythical / Transcendent or boss items, and a technique is required: the pool runs out
      const rks = Object.keys(inv).filter((k) => inv[k] && matrixRacket(k) && !run.used.rk.includes(k)).sort((a, b) => RARITY[RACKET[b].rarity].tier - RARITY[RACKET[a].rarity].tier);
      const sks = Object.keys(own).filter((k) => own[k] && matrixSkill(k) && !run.used.sk.includes(k)).sort((a, b) => RARITY[SKILL[b].rarity].tier - RARITY[SKILL[a].rarity].tier);
      if (!rks.includes(endPick.rk)) endPick.rk = rks[0] || null;
      if (!sks.includes(endPick.sk)) endPick.sk = sks[0] || null;
      const out = !rks.length || !sks.length;
      const B = BOSSES[list[run.idx]];
      pick = h("div", { class: "wu-mxpick" }, sec(`Next: ${B.name} · Round ${run.round}`, h("small", {}, "Used rackets / techniques unlock next round")),
        h("div", { class: "wu-picks" }, ...rks.slice(0, 40).map((k) => h("button", { class: "wu-pk" + (endPick.rk === k ? " on" : ""), title: RACKET[k].name, onclick: () => { endPick.rk = k; sfx.ui(); draw(); } }, racketIcon(RACKET[k])))),
        out ? h("div", { class: "wu-muted" }, `No ${!rks.length ? "rackets" : "techniques"} left that the Matrix accepts (Legendary or rarer, or boss items). End the run to bank your best.`) : "",
        h("div", { class: "wu-picks" },
          ...sks.map((k) => h("button", { class: "wu-pk" + (endPick.sk === k ? " on" : ""), title: SKILL[k].name, onclick: () => { endPick.sk = k; sfx.ui(); draw(); } }, skillGlyph(k, 30)))));
      btns = [pill("End Run", () => { if (confirm("End this Matrix run?")) { update((q) => { sim(q).end.run = null; }); draw(); } }, "ghost"), out ? "" : pill("Start Challenge", () => go(endCfg(run, endPick.rk, endPick.sk)))];
    } else btns = [pill("Start Challenge", () => { update((q) => { sim(q).end.run = { round: 1, idx: 0, used: { rk: [], sk: [] } }; }); endPick = { rk: null, sk: "" }; sfx.summon(1); draw(); })];
    return { icon: "recurring", title: "Endstate Matrix", sub: `${n}-boss rotation · ${MATRIX_ROUNDS} rounds`, right: [rwBtn(rewardGroups(S).end)],
      body: h("div", { class: "wu-mx" }, left, h("div", { class: "wu-mxr" }, sec("Rounds", h("small", {}, `Remaining: ${untilText(weekEnd() - new Date())}`)), rounds, pick, h("div", { class: "wu-btns" }, ...btns))) };
  };

  const rushStage = (S) => {
    const LV = [["Hard bot", 0.4, 1], ["Expert bot", 0.85, 1.5], ["Nightmare bot", 1, 2]], goals = [1500, 5000, 10000];
    const cur = LV.find((l) => l[1] === rushLv);
    const stages = h("div", { class: "wu-tower" }, ...LV.map(([nm, v, k], i) => h("button", { class: "wu-tst" + (v === rushLv ? " on" : ""), onclick: () => { rushLv = v; sfx.ui(); draw(); } },
      h("b", { class: "wu-tn" }, String(i + 1)), h("div", { class: "wu-crests" }, ...goals.map((g) => gEl("crest", 30, S.rush.best >= g * k / 2 ? "lit" : ""))),
      h("div", { class: "wu-tinfo" }, h("b", {}, nm), h("span", {}, `Score ×${k}`)))));
    const line = (a, b, neg) => h("div", { class: "wu-eff" }, gEl("Combat", 22), h("span", {}, a), h("b", { class: neg ? "neg" : "" }, b));
    return { icon: "featured", title: "Wasteland Rush", sub: "Score attack", right: [rwBtn(rewardGroups(S).rush)], body: h("div", { class: "wu-tw" }, stages,
      h("div", { class: "wu-twr" },
        sec("Scoring", h("small", {}, `Everything × ${cur[2]} (opponent)`)),
        h("div", { class: "wu-effs" }, line("Point you win", "+120"), line("Smash", "+35"), line("PERFECT hit", "+25"), line("Swerve", "+10"), line("Hit", "+6"), line("Longest rally", "+15 per shot"), line("Point you lose", "−40", true)),
        sec("Challenge Goals", h("small", {}, "Reach in one match (season best counts)")),
        h("div", { class: "wu-goals" }, ...RUSH_RW.map(([need], i) => h("div", { class: "wu-goal" + (S.rush.got.includes(i) ? " ok" : "") }, gEl("crest", 22), `Reach ${need.toLocaleString()} points`, S.rush.got.includes(i) ? gEl("check", 18) : null))),
        sec("Opponent"), h("div", { class: "wu-enemy" }, h("div", { class: "wu-por" }, gEl("Combat", 40)), h("div", {}, h("b", {}, cur[0]), h("span", {}, `${RUSH_T / 60}-minute match · your best ${S.rush.best.toLocaleString()} pts`))),
        h("div", { class: "wu-btns" }, pill("Start Challenge", () => go({ size: 1, level: rushLv, points: 99, timeLimit: RUSH_T, sim: { mode: "rush" } }))))) };
  };

  const towerStage = (S) => {
    const run = S.tower.run;
    const humBar = (hum) => h("div", { class: "tw-hum" + (hum <= 0 ? " psy" : "") }, h("span", {}, hum <= 0 ? "CYBERPSYCHOSIS" : "Humanity"), h("div", {}, h("i", { style: `width:${Math.max(0, Math.min(100, hum))}%` })), h("b", {}, String(Math.max(0, hum))));
    if (run && !run.picked) {
      return { icon: "Combat", title: "Install Chrome", sub: `Arasaka Tower ${run.floor}F · ${TOWER[run.floor - 1].name}`, body: h("div", { class: "wu-sigils-wrap" }, humBar(run.hum),
        h("div", { class: "wu-sigils" }, ...run.offer.map((id) => { const c = CH[id]; return h("button", { class: "wu-sigil tw-chrome" + (sigil === id ? " on" : ""), onclick: () => { sigil = id; sfx.ui(); draw(); } },
          h("div", { class: "wu-sg-top" }, (() => { const e = h("div", { class: "wu-sg-emb tw-emb" }); e.innerHTML = `<svg viewBox="0 0 24 24" width="78" height="78" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${CHROME_ART[id] || ""}</svg>`; return e; })()),
          h("div", { class: "wu-sg-ban" }, c.name), h("div", { class: "wu-sg-text" }, c.text + "."),
          h("div", { class: "wu-sg-tag", style: `--tg:${c.hum > 0 ? "#ff2d55" : "#3fbf8f"}` }, c.hum > 0 ? `-${c.hum} Humanity` : c.hum < 0 ? `+${-c.hum} Humanity` : "No Humanity cost")); })),
        h("div", { class: "wu-btns" }, pill("Install and go up", () => { const id = sigil; if (!id) return; update((q) => { const T = sim(q).tower.run; if (!T || T.picked) return; const c = CH[id];
          if (id !== "ripper") T.chrome.push(id); if (id === "trauma") T.lives++; T.hum = Math.min(100, T.hum - c.hum); if (T.hum <= 0) T.psycho = true; T.picked = true; }); sigil = null; sfx.summon(2); draw(); }, "", !sigil))) };
    }
    const floors = h("div", { class: "wu-gtrack tw-track" }, ...TOWER.map((F, k) => { const f = k + 1, cur = run && run.floor === f, done = run ? f < run.floor : f <= S.tower.best;
      return h("div", { class: "wu-gf" + (F.boss ? " boss" : "") + (cur ? " cur" : "") + (done ? " done" : "") }, h("b", {}, f + "F"), h("small", {}, F.name)); }));
    const F = run ? TOWER[run.floor - 1] : null;
    return { icon: "Combat", title: "Arasaka Tower", sub: run ? `${run.floor}F · ${F.name}` : "One run at a time", right: [rwBtn(rewardGroups(S).tower)], body: h("div", { class: "wu-gate" }, floors,
      h("div", { class: "wu-gside" },
        run ? humBar(run.hum) : null,
        sec("Installed chrome"), h("div", { class: "wu-aids" }, ...(run && run.chrome.length ? run.chrome.map((c) => h("span", { class: "wu-aid", style: "--tg:#ff2d55" }, CH[c].name)) : [h("span", { class: "wu-muted" }, "None yet")])),
        sec("Lives"), h("div", { class: "wu-lives" }, ...(run ? Array.from({ length: run.lives }, () => gEl("heart", 28)) : [h("span", { class: "wu-muted" }, "1 (a Trauma Team card adds one)")])),
        run ? [sec("Next floor"), h("div", { class: "wu-enemy" }, h("div", { class: "wu-por" }, F.boss ? bossPic(F.boss, 44) : gEl("Combat", 40)),
          h("div", {}, h("b", {}, F.foe), h("span", {}, `First to ${F.pts}${run.psycho ? " · CYBERPSYCHO: last floor of the run" : ""}`)))] : [],
        h("div", { class: "wu-btns" }, run ? pill("Quit", () => { modal = "quitTower"; sfx.ui(); draw(); }, "ghost") : null,
          pill(run ? `Go up to ${run.floor}F` : S.tower.best ? "Start a New Run" : "Start the gig", () => {
            if (!run) { update((q) => { const R = { floor: 1, lives: 1, hum: 100, psycho: false, chrome: [], picked: false }; R.offer = chromeOffer(R); sim(q).tower.run = R; }); sigil = null; sfx.summon(1); draw(); return; }
            go(towerCfg(run));
          })))) };
  };
  const moonStage = (S) => {
    const next = Math.min(S.moon.best, MOON.length - 1);
    return { icon: "Leisure", title: "Fly Me to the Moon", sub: `${S.moon.best}/${MOON.length} legs`, right: [rwBtn(rewardGroups(S).moon)], body: h("div", { class: "wu-tlist" },
      ...MOON.map((L, i) => { const done = i < S.moon.best, open = i <= S.moon.best;
        return h("div", { class: "wu-trow" }, h("div", { class: "wu-tt" }, h("b", {}, `${i + 1}. ${L.name}: ${L.text}`),
            h("span", {}, `Gravity ${Math.round(L.g * 100)}% · ${L.arena === "moon" ? "on the moon" : "Night City"} · first to ${L.pts} · ${LEVELS.find(([, l]) => l === L.level)?.[0]} bot ×${L.k}`)),
          tilesOf(MOON_RW[i], S.moon.got.includes(i)),
          h("div", { class: "wu-tact" }, open ? (done ? darkPill("Replay", () => go(moonCfg(i))) : h("button", { class: "wu-ypill", onclick: () => go(moonCfg(i)) }, i === next ? "Launch" : "Play")) : h("span", { class: "wu-on" }, "Locked"))); })) };
  };
  const sbrStage = (S) => {
    const race = async (fn) => {
      sfx.ui(); const say = (t) => window.__game?.toast?.(t); let mod;
      try { mod = await lazy("sbr"); } catch (e) { return say(await reloadIfNew(["sim", "sbr"]) ? "The game was updated. Reloading..." : "The race could not load. Check your connection."); }
      try { await fn(mod); } catch (e) { console.error("race", e); say("The race could not start. Try again."); }
    };
    const code = h("input", { class: "sbr-code", placeholder: "CODE", maxlength: 4, "aria-label": "Room code", autocomplete: "off", spellcheck: "false" });
    const join = () => { const c = code.value.trim().toUpperCase(); if (c.length === 4) race((m) => m.raceRoom(c)); else code.focus(); };
    code.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") join(); });
    const body = h("div", {}, h("p", {}, "Saddling up…")); lazy("sbrMenu").then((m) => body.replaceChildren(m.raceMenu({ best: S.sbr.best, got: (i) => S.sbr.got.includes(sbrIx(i)), ord: ord_, start: (c) => race((q) => q.raceOffline(c)), room: () => race((q) => q.raceRoom()), code, join }))).catch(() => body.replaceChildren(h("p", {}, "The races could not load. Check your connection and open this page again.")));
    return { icon: "Leisure", title: "Steel Ball Run", sub: "12 riders, 9 stages", right: [rwBtn(rewardGroups(S).sbr)], body };
  };
  const dustStage = (S) => {
    const next = Math.min(S.dust.best, DUST.length - 1);
    return { icon: "Combat", title: "Stardust Crusade", sub: `${S.dust.best}/${DUST.length} fights won`, right: [rwBtn(rewardGroups(S).dust)], body: h("div", { class: "wu-tlist" },
      ...DUST.map((D, i) => { const done = i < S.dust.best, can = i <= S.dust.best;
        return h("div", { class: "wu-trow" }, h("div", { class: "wu-tt" }, h("b", {}, `${i + 1}. ${D.name}`), h("span", {}, `${D.text} · first to ${D.pts} · ${D.boss ? "boss" : LEVELS.find(([, l]) => l === D.level)?.[0] + " bot"} ×${D.k}`)),
          tilesOf(DUST_RW[i], S.dust.got.includes(i)),
          h("div", { class: "wu-tact" }, can ? (done ? darkPill("Replay", () => go(dustCfg(i))) : h("button", { class: "wu-ypill", onclick: () => go(dustCfg(i)) }, "Fight")) : h("span", { class: "wu-on" }, "Locked"))); })) };
  };
  const gateStage = (S) => {
    const run = S.gate.run;
    const track = h("div", { class: "wu-gtrack" }, ...Array.from({ length: GATE_FLOORS }, (_, k) => {
      const f = k + 1, cur = run && run.floor === f, done = run ? f < run.floor : f <= S.gate.best;
      return h("div", { class: "wu-gf" + (f % 5 === 0 ? " boss" : "") + (cur ? " cur" : "") + (done ? " done" : "") }, h("b", {}, String(f).padStart(2, "0")), f % 5 === 0 ? h("small", {}, "Boss") : null);
    }));
    const blessings = h("div", { class: "wu-aids" }, ...(run && run.bless.length ? run.bless.map((b) => h("span", { class: "wu-aid", style: `--tg:${SIGIL_TAG[b][1]}` }, gEl(SIGIL_ART[b], 18), BL[b].name)) : [h("span", { class: "wu-muted" }, "No sigils yet")]));
    if (run && !run.picked) {   // choose a sigil (3 cards)
      return { icon: "recurring", title: "Select Sigil", sub: `Gate ${run.floor} of ${GATE_FLOORS}`, body: h("div", { class: "wu-sigils-wrap" },
        h("div", { class: "wu-sigils" }, ...run.offer.map((id) => h("button", { class: "wu-sigil" + (sigil === id ? " on" : "") + " t" + (BL[id].t || 1), style: `--st:${SIGIL_TIER[BL[id].t || 1]}`, onclick: () => { sigil = id; sfx.ui(); draw(); } },
          h("div", { class: "wu-sg-top" }, h("div", { class: "wu-sg-emb" }, gEl(SIGIL_ART[id], 84))),
          h("div", { class: "wu-sg-ban" }, BL[id].name), h("div", { class: "wu-sg-text" }, BL[id].text + "."),
          h("div", { class: "wu-sg-tag", style: `--tg:${SIGIL_TAG[id][1]}` }, SIGIL_TAG[id][0])))),
        h("div", { class: "wu-btns" }, pill("Enter Challenge", () => { const id = sigil; if (!id) return; update((q) => { const R = sim(q).gate.run; if (!R || R.picked) return; R.bless.push(id); if (id === "life" || id === "phoenix") R.lives++; R.picked = true; }); sigil = null; sfx.summon(2); draw(); }, "", !sigil))) };
    }
    const foe = run ? gateCfg(run) : null;
    return { icon: "recurring", title: "Thousand Gates", sub: run ? `Gate ${run.floor} of ${GATE_FLOORS}` : "One run per season", right: [rwBtn(rewardGroups(S).gate)], body: h("div", { class: "wu-gate" },
      track,
      h("div", { class: "wu-gside" },
        sec("Current Sigils", run ? h("small", {}, "Last the whole run") : null), blessings,
        sec("Lives"), h("div", { class: "wu-lives" }, ...(run ? Array.from({ length: run.lives }, () => gEl("heart", 28)) : [h("span", { class: "wu-muted" }, "2 at the start of a run")])),
        run ? [sec("Next Gate"), h("div", { class: "wu-enemy" }, h("div", { class: "wu-por" }, foe.boss ? bossPic(foe.boss, 44) : gEl("Combat", 40)),
          h("div", {}, h("b", {}, foe.boss ? BOSSES[foe.boss].name : `${LEVELS.find(([, l]) => l === foe.level)?.[0]} bot`), h("span", {}, "First to 5 · opponents grow stronger every gate")))] : [],
        h("div", { class: "wu-btns" }, run ? pill("Quit", () => { modal = "quit"; sfx.ui(); draw(); }, "ghost") : null,
          pill(run ? `Enter Gate ${run.floor}` : S.gate.best ? "Start a New Run" : "Start", () => {
            if (!run) { update((q) => { sim(q).gate.run = { floor: 1, lives: 2, bless: [], offer: pick3(), picked: false }; }); sigil = null; sfx.summon(1); draw(); return; }
            update((q) => { const R = sim(q).gate.run; if (R) R.picked = true; }); go(gateCfg(run));
          })))) };
  };
  const quitModal = (S) => {
    const run = S.gate.run;
    return h("div", { class: "wu-modal-bg" }, h("div", { class: "wu-modal" },
      h("div", { class: "wu-mh" }, h("b", {}, "Quit Current Challenge"), h("button", { class: "wu-mx-x", onclick: back }, gEl("close", 28))),
      h("div", { class: "wu-big" }, h("span", {}, String(run ? run.floor - 1 : 0)), `/${GATE_FLOORS}`),
      h("p", {}, "Run not complete. End it now? (Gates already cleared keep their rewards.)"),
      h("div", { class: "wu-mbtns" }, darkPill("End and Finalize", () => { update((q) => { sim(q).gate.run = null; }); modal = null; sfx.ui(); draw(); }), darkPill("Leave for Now", back))));
  };

  const simuStage = (S, redraw) => {
    const list = simuWeek(), all = list.every((o) => S.simu.done[o.id]);
    const row = (text, prog, r, act) => h("div", { class: "wu-trow" }, h("div", { class: "wu-tt" }, h("b", {}, text), h("span", {}, prog)), tilesOf(r), h("div", { class: "wu-tact" }, act));
    return { icon: "featured", title: "Tactical Simulacra", sub: "Season objectives", body: h("div", { class: "wu-tlist" },
      ...list.map((o) => { const done = S.simu.done[o.id], got = S.simu.got[o.id];
        return row(o.text, done ? "1/1" : "0/1", SIMU_RW, got ? h("span", { class: "wu-claimed" }, gEl("check", 20), "Claimed")
          : done ? h("button", { class: "wu-ypill", onclick: () => { update((q) => { const s = sim(q).simu; if (s.done[o.id] && !s.got[o.id]) { s.got[o.id] = 1; giveAll(q, SIMU_RW); } }); redraw(); showRewards(rewardPop(SIMU_RW), o.text); } }, "Claim")
          : darkPill("Proceed", () => go({ ...o.cfg, sim: { mode: "simu", id: o.id } }))); }),
      row("Complete all six objectives", `${list.filter((o) => S.simu.done[o.id]).length}/${list.length}`, SIMU_ALL,
        S.simu.all ? h("span", { class: "wu-claimed" }, gEl("check", 20), "Claimed") : all ? h("button", { class: "wu-ypill", onclick: () => { update((q) => { const s = sim(q).simu; if (!s.all) { s.all = true; giveAll(q, SIMU_ALL); } }); redraw(); showRewards(rewardPop(SIMU_ALL), "All six objectives"); } }, "Claim") : h("span", { class: "wu-on" }, "Ongoing"))) };
  };

  const infoModal = (id) => {
    const T = {
      tower: [`${TOWER.length} floors, one run. Floors 3 and 5 are 2-on-1; floor ${TOWER.length} is Adam Smasher.`, "Before every floor, pick 1 of 3 chrome implants. They stack for the whole run and each one costs Humanity.", "At 0 Humanity you go cyberpsycho: +15% to everything and faster techniques, but the run ends after that floor.", "One life. A Trauma Team card gives one more. Floor rewards pay once per pass season."],
      moon: ["Five legs, in order. Win a leg to unlock the next; replay any time.", "Each leg lowers the shuttle's gravity (100% down to 45%): high shots hang in the air much longer.", "Every leg is a Nightmare bot with boosted speed, reach and shot power (×1.1 up to ×1.55).", "The last three legs are played on the moon. Every first clear pays once per pass season."],
      sbr: ["Hold Space in a turn to drift. The sparks go blue, orange, then pink: let go for a bigger boost each time. Steering into the turn charges it faster.", "Press gas right as GO appears for a rocket start. Press Space in the air for a trick and a boost when you land.", "Ride behind somebody to charge a slingshot. Coins raise your top speed (up to 10); a hit drops some. Crates hold items: Shift or E uses yours.", "Water lanes refill stamina but slow you down. Cutting corners adds a time penalty; the marked shortcuts are fair.", "Pass XP goes by place, with extra for the fastest lap, a clean race and a new record. The listed rewards pay once per pass season, in any race but Time Trials."],
      dust: ["Four fights, in order. Win one to unlock the next; replay any time.", "Every opponent has boosted speed, reach and shot power (the × on their row).", "First wins pay once per pass season."],
      camp: [`Log in and finish the daily tasks to earn ${CAMP.cur}.`, `Each ${CAMP.one} spins the wheel once. A prize you win is greyed out and can't come up again.`, `Every wheel has one GRAND prize: land on it to win it plus everything left on that wheel, then the next wheel unlocks (${WHEELS.length} wheels). After the last one, an Encore wheel takes leftover ${CAMP.cur}.`, `Everything resets with the next Rally Pass season.`],
      rush: [`A ${RUSH_T / 60}-minute match; your score comes from what you do (see Scoring).`, "A harder opponent multiplies the whole score (×1 / ×1.5 / ×2).", "Score rewards are claimed automatically when your season best reaches them."],
      simu: ["Six objectives per pass season, each a match with a goal.", "Proceed starts the match; meet the goal, then Claim the reward here.", "Finish all six for a bonus."],
      end: [`Beat all ${matrixWeek().length} bosses of this season's rotation to clear a round.`, `Every round they come back ${Math.round(MATRIX_STEP * 100)}% stronger (Nightmare brains from round 2).`, "Only Legendary, Mythical, Transcendent or boss rackets and techniques are allowed, and every fight needs a technique.", "Every racket / technique you use is locked until the round ends. One loss ends the run."],
      gate: [`${GATE_FLOORS} gates in one run: each is a first-to-5 match, a boss on every fifth.`, "Before each gate, pick 1 of 3 sigils (they last the whole run).", "Lose a gate and you lose a life; 0 lives ends the run."],
      holo: ["Six difficulties per boss; clear one to unlock the next.", "Synchronization: clearing a difficulty on any boss unlocks that difficulty for every boss (clearing a higher one also counts the lower ones as cleared).", "Each difficulty multiplies the boss's speed, reach and shot power.", "First clears pay once; Difficulty VI adds a copy of the boss's weapon."],
      crisis: ["Pick a bot or boss and stack modifiers.", "Harder modifiers add their % to your Yen / pass XP and to the Crisis score (if you win).", "Easier modifiers take their % off."],
    }[id];
    return h("div", { class: "wu-modal-bg", onclick: (e) => { if (e.target === e.currentTarget) back(); } }, h("div", { class: "wu-modal" },
      h("div", { class: "wu-mh" }, h("b", {}, NAV[id].name), h("button", { class: "wu-mx-x", onclick: back }, gEl("close", 28))),
      h("ul", { class: "wu-rules" }, ...T.map((t) => h("li", {}, t)))));
  };

  draw();
  host.append(page);
  return api;
}
const weekEnd = () => passEnd();

// Virtual Crisis builder (used on the Simulation page and Play → Challenge)
export function crisisBody(st, S, go, redraw, hero) {
  const mods = new Set(st.mods), k = crisisK(st.mods), sc = crisisScore(st.mods, st.foe);
  const toggle = (id) => { if (mods.has(id)) mods.delete(id); else mods.add(id); st.mods = [...mods]; sfx.ui(); redraw(); };
  const card = (m) => h("button", { class: "mod" + (mods.has(m.id) ? " on" : "") + (m.k < 0 ? " easy" : ""), onclick: () => toggle(m.id) },
    h("div", { class: "mod-k" }, (m.k > 0 ? "+" : "") + Math.round(m.k * 100) + "%"), h("b", {}, m.name), h("span", {}, m.text));
  const foeSeg = h("div", { class: "seg" }, ...[["Bot", "bot"], ["Boss", "boss"]].map(([n, v]) => h("button", { class: st.foe === v ? "on" : "", onclick: () => { st.foe = v; redraw(); } }, n)));
  const pickFoe = st.foe === "bot"
    ? h("div", { class: "seg" }, ...LEVELS.map(([n, v]) => h("button", { class: st.level === v ? "on" : "", onclick: () => { st.level = v; redraw(); } }, n)))
    : h("div", { class: "seg wrap" }, ...liveBosses().map((id) => h("button", { class: st.boss === id ? "on" : "", onclick: () => { st.boss = id; redraw(); } }, BOSSES[id].name)));
  const start = () => go(st.foe === "boss" ? { size: 1, level: BOSSES[st.boss].level, boss: st.boss, mods: [...mods], crisis: true } : { size: 1, level: st.level, mods: [...mods], crisis: true });
  const top = h("div", { class: "crisis-sum" },
    h("div", {}, h("small", {}, "Yen & pass XP"), h("b", { class: k >= 1 ? "up" : "down" }, `×${k.toFixed(2)}`), h("em", {}, "what this match pays")),
    h("div", {}, h("small", {}, "Crisis score"), h("b", {}, String(sc)), h("em", {}, `% of hard modifiers on${st.foe === "boss" ? " × 1.5 (boss)" : ""}; counts if you win`)),
    S ? h("div", {}, h("small", {}, "Season best"), h("b", {}, String(S.crisis.best)), h("em", {}, "highest Crisis score you won with")) : null,
    h("button", { class: "btn start big", onclick: start }, "Start challenge"));
  return h("div", { class: "ev-body" },
    hero ? hero("#ff4d6d", "Modifiers", "Virtual Crisis", "Pick an opponent and stack modifiers. Harder ones raise the Yen and pass XP you earn (and your Crisis score when you win); easier ones lower them.") : null,
    h("div", { class: "lbl" }, "1 · Opponent"), h("div", { class: "row", style: "justify-content:flex-start;gap:12px;flex-wrap:wrap" }, foeSeg, pickFoe), top,
    h("div", { class: "lbl" }, "Harder modifiers · the % is added to your Yen / XP and to your Crisis score"), h("div", { class: "modgrid" }, ...MODS.filter((m) => m.k > 0).map(card)),
    h("div", { class: "lbl" }, "Easier modifiers · the % is taken off your Yen / XP"), h("div", { class: "modgrid" }, ...MODS.filter((m) => m.k < 0).map(card)));
}
