// Daily / weekly missions, the weekly Event and the Rally Pass (a free monthly battle pass). Everything lives in the local profile:
//   p.quests = { day, daily: [{ id, n, done, got }], week, weekly: [...] }   p.pass = { season, xp, claimed: [tier, ...], gold, claimedGold }
//   p.event  = { week, id, n: [progress per step], got: [claimed per step], fin }
// Missions are picked from POOL with a date-seeded RNG, so everyone gets the same ones on the same day. A finished mission (or event
// step) is claimed by hand for its XP + Yen; "Claim all" in the header takes every finished mission, event step and pass tier at once.
// Overclock (skills.js) is Rally Pass exclusive: the Free track's tier-30 reward.
import { devJwk } from "./devkey.js";
import { h } from "./ui.js";
import "./pass.css";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { iconEl } from "./icons.js";
import { item, yenAmt, ITEM_NAME } from "./tickets.js";
import { SKILL, skillGlyph } from "./skills.js";
import { RACKET } from "./rackets.js";
import { TRAILS, TITLES, giveCos } from "./cosmetics.js";
import { racketIcon } from "./screens.js";
import { JOJO_START, JOJO_FREE, JOJO_GOLD, STANDS, jojoForced, kitText } from "./jojo/data.js";

// Rally Pass seasons last 2 weeks (owner's poll result) and have 50 tiers; past tier 50 every XP_PER_TIER more XP is a repeatable
// bonus reward (bonusReward). Tiers can also be bought with weekly event tokens (tierPrice: gets dearer the higher you are).
export const TIERS = 50, XP_PER_TIER = 400, GOLD_PRICE = 10000, SEASON_WEEKS = 2;
// Gold track XP boost (owner 2026-12-14, like Roblox BedWars' premium pass): every pass XP you earn this season is worth GOLD_XP_K more
export const GOLD_XP_K = 1.25;
export const goldXp = (p, xp) => (p.pass?.gold ? Math.round(xp * GOLD_XP_K) : xp);
// tokens for the next tier (owner: 60 flat was too cheap): 108 for tier 1 .. 500 for tier 50, bonus rewards 520
export const tierPrice = (xp) => 100 + 8 * Math.min(TIERS + 2.5, Math.floor(xp / XP_PER_TIER) + 1);
// owner (2026-12-06): tiers 30 -> 50 in one day was far too fast. XP earned is cut to ~35% everywhere (matches, missions, event
// steps, Simulation rewards via PASS_XP_K); tier size and saved XP stay the same so nobody loses progress.
export const PASS_XP_K = 0.6;   // (then: "make it faster": 0.35 -> 0.6)
const DAILY = { n: 4, xp: 100, yen: 100 }, WEEKLY = { n: 5, xp: 380, yen: 300 };

// m = one finished match: { won, level (bots only), online, size, hits, smashes, longest, myPoints, margin, perfects, swerves, skills,
// dashes, boss, rarity (tier of the racket you used) }. ev = progress from outside matches (questEvent: summon / fuse / scroll).
export const COND = {
  play: { text: (n) => `Play ${n} matches`, inc: () => 1 },
  win: { text: (n) => `Win ${n} matches`, inc: (m) => (m.won ? 1 : 0) },
  hard: { text: (n) => `Win ${n} vs Hard bots or tougher`, inc: (m) => (m.won && m.level >= 0.4 ? 1 : 0) },
  expert: { text: (n) => `Win ${n} vs Expert bots or tougher`, inc: (m) => (m.won && m.level >= 0.85 ? 1 : 0) },
  nightmare: { text: (n) => n > 1 ? `Win ${n} matches on Nightmare` : "Win a match on Nightmare", inc: (m) => (m.won && m.level >= 0.95 ? 1 : 0) },
  boss: { text: (n) => n > 1 ? `Beat a boss ${n} times` : "Beat a boss (Play → Bosses)", inc: (m) => (m.won && m.boss ? 1 : 0) },
  smash: { text: (n) => `Land ${n} smashes`, inc: (m) => m.smashes },
  hits: { text: (n) => `Hit the shuttle ${n} times`, inc: (m) => m.hits },
  rally: { max: true, text: (n) => `Reach a ${n}-shot rally`, inc: (m) => m.longest },
  points: { text: (n) => `Score ${n} points`, inc: (m) => m.myPoints },
  crush: { text: (n) => n > 1 ? `Win by 7+ points ${n} times` : "Win a match by 7+ points", inc: (m) => (m.won && m.margin >= 7 ? 1 : 0) },
  flawless: { text: (n) => n > 1 ? `Win ${n} matches without dropping a point` : "Win a match without dropping a point", inc: (m) => (m.won && m.margin === m.myPoints ? 1 : 0) },
  team: { text: (n) => `Play ${n} 2v2 or 3v3 matches`, inc: (m) => (m.size > 1 ? 1 : 0) },
  friends: { text: (n) => `Play ${n} Party matches`, inc: (m) => (m.online ? 1 : 0) },
  perfect: { text: (n) => `Land ${n} PERFECT hits`, inc: (m) => m.perfects || 0 },
  swerve: { text: (n) => `Swerve ${n} shots`, inc: (m) => m.swerves || 0 },
  skill: { text: (n) => `Use your skill ${n} times`, inc: (m) => m.skills || 0 },
  dash: { text: (n) => `Dash ${n} times`, inc: (m) => m.dashes || 0 },
  epicwin: { text: (n) => `Win ${n} matches with an Epic or rarer racket`, inc: (m) => (m.won && m.rarity >= 3 ? 1 : 0) },
  summon: { ev: "summon", text: (n) => `Summon ${n} times`, inc: () => 0 },
  fuse: { ev: "fuse", text: (n) => n > 1 ? `Fuse rackets ${n} times` : "Fuse a racket", inc: () => 0 },
  scroll: { ev: "scroll", text: (n) => `Use ${n} Technique Scrolls`, inc: () => 0 },
};
// d / w = daily / weekly target (null: not offered in that list)
const POOL = [
  ["play", 3, 15], ["win", 2, 10], ["hard", 1, 5], ["expert", null, 3], ["smash", 6, 30], ["hits", 40, 250], ["rally", 12, 20],
  ["points", 25, 120], ["crush", 1, 4], ["team", 2, 8], ["friends", null, 3], ["perfect", 6, 40], ["swerve", 3, 20], ["skill", 3, 20],
  ["dash", 20, 120], ["epicwin", null, 4], ["boss", null, 1], ["flawless", null, 1], ["summon", 5, 30], ["fuse", null, 2], ["scroll", 1, 5],
].map(([c, d, w]) => ({ id: c, d, w }));
const BY_ID = Object.fromEntries(POOL.map((q) => [q.id, q]));

// weekly events (one per week, rotating): every step pays on its own, finishing all of them pays the finale
export const EVENTS = [
  { id: "iron", name: "Iron Incursion", color: "#ff4d4d", blurb: "A rogue enforcer unit has been sighted near the courts. Sharpen up.",
    steps: [["play", 5], ["smash", 25], ["hard", 3], ["perfect", 30], ["boss", 1]], fin: { lucky: 2, scrolls: 2 } },
  { id: "swerve", name: "Swerve Festival", color: "#ffb48f", blurb: "Bendy shots, big prizes. Make the shuttle dance.",
    steps: [["swerve", 15], ["win", 4], ["rally", 15], ["skill", 15], ["epicwin", 2]], fin: { lucky: 2, dspins: 2 } },
  { id: "storm", name: "Storm Cup", color: "#7fd8ff", blurb: "A week-long cup on the floating courts. Every win counts.",
    steps: [["win", 6], ["crush", 2], ["dash", 80], ["team", 3], ["expert", 2]], fin: { lucky: 2, spins: 5 } },
  { id: "arcana", name: "Arcana Week", color: "#b98cff", blurb: "The altar hums with old techniques. Summon, fuse, master.",
    steps: [["summon", 20], ["scroll", 3], ["skill", 25], ["fuse", 1], ["win", 5]], fin: { scrolls: 4, lucky: 1 } },
];
export const STEP_RW = { xp: 220, yen: 250 }, STEP_TOK = 40, FIN_TOK = 120;   // tokens: the Events page shop (events.js)

// ---- dates (local time)
const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const weekStart = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };   // Monday
export const seasonKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;   // monthly (Court Trials)
export const seasonName = (d = new Date()) => d.toLocaleString("en", { month: "long" });
// pass seasons: two-week blocks of Monday-starting weeks (everyone shares the same boundaries)
const passNo = (d = new Date()) => Math.floor(weekNo(d) / SEASON_WEEKS);
export const passKey = (d = new Date()) => "S" + passNo(d);
export function passEnd(d = new Date()) {
  const ws = weekStart(d), left = SEASON_WEEKS - (((weekNo(d) % SEASON_WEEKS) + SEASON_WEEKS) % SEASON_WEEKS);
  ws.setDate(ws.getDate() + 7 * left); return ws;
}
export function untilText(ms) {
  const hrs = Math.max(0, ms) / 3.6e6;
  return hrs >= 48 ? `${Math.floor(hrs / 24)}d` : hrs >= 1 ? `${Math.floor(hrs)}h` : `${Math.max(1, Math.ceil(hrs * 60))}m`;
}
const weekNo = (d = new Date()) => Math.floor((weekStart(d).getTime() + 4 * 864e5) / (7 * 864e5));

function pick(seedStr, key, count) {
  let s = 2166136261;
  for (const c of seedStr) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 >>> 0) / 4294967296);
  const pool = POOL.filter((q) => q[key] != null).map((q) => [rnd(), q]).sort((a, b) => a[0] - b[0]);
  return pool.slice(0, count).map(([, q]) => ({ id: q.id, n: 0, done: false, got: false }));
}
// an old save's finished missions were paid the moment they were done (got undefined)
const isGot = (c) => c.got !== false && c.done;
const ready = (c) => c.done && !isGot(c);

// pass tier rewards by season theme (themeOf): Edgerunners (cyberpunk exclusives on the milestone tiers) until JOJO_START, then
// the JoJo season (jojo/data.js JOJO_FREE / JOJO_GOLD: techniques, rackets, titles, trails and Stands). Other tiers: spins / Yen.
const CYBER_FREE = { [TIERS]: { racket: "monowire" }, 30: { skill: "overclock" }, 25: { racket: "gorilla" }, 15: { skill: "berserk" }, 35: { trail: "trauma" },
  5: { title: "choom" }, 40: { title: "edgerunner" }, 20: { trail: "nightcity" }, 45: { trail: "sandy" } };
const CYBER_GOLD = { [TIERS]: { title: "legend", lucky: 3, spins: 5, scrolls: 3 }, 45: { racket: "mantis" }, 30: { racket: "guts" }, 49: { trail: "moon" }, 48: { title: "moon" },
  40: { title: "psycho", lucky: 1 }, 20: { trail: "psycho" }, 12: { title: "gonk" }, 35: { skill: "quickhack" }, 25: { trail: "monowire" }, 15: { title: "netrunner" }, 8: { trail: "braindance" } };
export const PASS_THEMES = {
  cyber: { id: "cyber", name: "Edgerunners", cls: "cyber", free: CYBER_FREE, gold: CYBER_GOLD, blurb: "Night City's season: Sandevistan, Lucy's Monowire, Gorilla Arms, Mantis Blades." },
  jojo: { id: "jojo", name: "Bizarre Adventure", cls: "jojo", free: JOJO_FREE, gold: JOJO_GOLD, blurb: "JoJo's season: Stands, ORA Rush, King Crimson, Made in Heaven, the Stand Arrow." },
};
const jojoSeason = () => passNo(JOJO_START);
// which pass a season key ("S1486") belongs to
export const themeOf = (season) => { const n = +String(season || "").slice(1); return n >= jojoSeason() || (season === passKey() && jojoForced()) ? "jojo" : "cyber"; };
export const curTheme = () => themeOf(passKey());
// (owner 2026-12-15: more Yen, and some event tokens) every plain tier pays Yen on top; tokens sit on tiers 2, 7, 12 ... (free) and
// 4, 9, 14 ... (Gold): 250 + 400 a pass, well under the 1,000 a Redo costs. `tierReward0` / `goldReward0` = the rewards before that.
const plus = (r, yen, tok) => ({ ...r, ...(yen ? { yen: (r.yen || 0) + yen } : {}), ...(tok ? { tok } : {}) });
const extraFree = (t) => [150 + t * 10, t % 5 === 2 ? 25 : 0], extraGold = (t) => [300 + t * 20, t % 5 === 4 ? 40 : 0];
export const tierReward = (t, th = curTheme()) => plus(tierReward0(t, th), ...extraFree(t));
export const goldReward = (t, th = curTheme()) => plus(goldReward0(t, th), ...extraGold(t));
function tierReward0(t, th) {
  const r = PASS_THEMES[th].free[t]; if (r) return r;
  if (t % 10 === 0) return { lucky: 1, spins: 2 };
  if (t % 5 === 0) return { lucky: 1 };
  if (t % 4 === 0) return { scrolls: 1 };
  if (t % 3 === 0) return { spins: 1 };
  return { yen: 150 + t * 10 };
}
// Gold track (unlocked once per season with Yen, never real money): a bigger reward on every tier
function goldReward0(t, th) {
  const r = PASS_THEMES[th].gold[t]; if (r) return r;
  if (t % 10 === 0) return { lucky: 2, scrolls: 1 };
  if (t % 7 === 0) return { scrolls: 2 };
  if (t % 5 === 0) return { lucky: 1, spins: 1 };
  if (t % 3 === 0) return { dspins: 1, spins: 1 };
  if (t % 2 === 0) return { spins: 2 };
  return { yen: 300 + t * 15 };
}
// past the last tier: one of these every XP_PER_TIER XP, as many times as you like (k = 1, 2, ...)
export function bonusReward(k) {
  if (k % 10 === 0) return { lucky: 2, scrolls: 1 };
  if (k % 5 === 0) return { lucky: 1 };
  if (k % 3 === 0) return { scrolls: 1 };
  if (k % 2 === 0) return { spins: 1 };
  return { yen: 1000, tok: 10 };
}
const plural = (n, a) => `${n} ${a}${n > 1 ? "s" : ""}`;
export const rewardText = (r) => [r.stand && STANDS[r.stand]?.name + " (Stand)", r.racket && RACKET[r.racket]?.name, r.trail && TRAILS[r.trail]?.name + " trail", r.title && `"${TITLES[r.title]?.name}" title`, r.skill && SKILL[r.skill]?.name, r.yen && `¥${r.yen}`, r.tok && `${r.tok} tokens`, r.spins && plural(r.spins, "spin"), r.dspins && plural(r.dspins, "daily spin"),
  r.lucky && `${r.lucky} lucky`, r.scrolls && plural(r.scrolls, "scroll")].filter(Boolean).join(" + ");
export function grant(p, r) {
  p.yen += r.yen || 0; p.spins += r.spins || 0; p.lucky += r.lucky || 0;
  p.dspins = (p.dspins || 0) + (r.dspins || 0); p.scrolls = (p.scrolls || 0) + (r.scrolls || 0);
  if (r.tok && p.event) p.event.tok = (p.event.tok || 0) + r.tok;   // event tokens (Token Exchange)
  if (r.racket) { p.inv[r.racket] = (p.inv[r.racket] || 0) + 1; }   // a second copy is a fuse duplicate (Loadout → Fuse)
  if (r.trail && !giveCos(p, "trail", r.trail)) p.yen += 1000;
  if (r.title && !giveCos(p, "title", r.title)) p.yen += 500;
  if (r.skill) {
    p.skills = p.skills || {};
    if (p.skills[r.skill]) { p.yen += 2000; p.scrolls += 3; }   // already have it (an earlier season): Yen + scrolls instead
    else { p.skills[r.skill] = 1; if (!p.skill) p.skill = r.skill; }
  }
  if (r.stand) {   // JoJo season: a Stand (Loadout → Stands)
    p.stands = p.stands || {};
    if (p.stands[r.stand]) { p.yen += 2000; p.scrolls += 3; }
    else { p.stands[r.stand] = 1; if (!p.stand) p.stand = r.stand; }
  }
}
export const tierOfXp = (xp) => Math.min(TIERS, Math.floor(xp / XP_PER_TIER));
export const bonusOfXp = (xp) => Math.max(0, Math.floor(xp / XP_PER_TIER) - TIERS);   // bonus rewards reached past the last tier

// roll over days / weeks / seasons (mutates the profile; call inside update)
function refresh(p) {
  const day = dayKey(), week = dayKey(weekStart()), season = passKey();
  if (!p.quests) p.quests = {};
  const q = p.quests;
  if (q.day !== day) { q.day = day; q.daily = pick("d" + day, "d", DAILY.n); }
  if (q.week !== week) { q.week = week; q.weekly = pick("w" + week, "w", WEEKLY.n); }
  if (!p.event || p.event.week !== week) {
    const ev = EVENTS[((weekNo() % EVENTS.length) + EVENTS.length) % EVENTS.length];
    // tokens carry over to the next week (owner 2026-12-09: 940 saved for the pass redo were wiped); only the shop stock resets
    p.event = { week, id: ev.id, n: ev.steps.map(() => 0), got: ev.steps.map(() => false), fin: false, tok: (p.event && p.event.tok) || 0 };
  }
  // the old monthly season key ("2026-12") becomes the current two-week season: progress carries over (owner: don't reset)
  if (p.pass && /^\d{4}-\d{2}$/.test(p.pass.season || "")) p.pass.season = season;
  if (!p.pass || p.pass.season !== season) {
    // a new month: anything you reached but forgot to claim is paid out, then the pass starts over
    if (p.pass) {
      const top = tierOfXp(p.pass.xp), th = themeOf(p.pass.season);   // paid with the ENDED season's rewards
      // (an old monthly season: its tiers were laid out for 30, pay them with that season's table length)
      for (let t = 1; t <= top; t++) {
        if (!p.pass.claimed.includes(t)) grant(p, tierReward(t, th));
        if (p.pass.gold && !(p.pass.claimedGold || []).includes(t)) grant(p, goldReward(t, th));
      }
      for (let k = (p.pass.bonus || 0) + 1; k <= bonusOfXp(p.pass.xp); k++) grant(p, bonusReward(k));
      // where you left that pass: unlocking it later carries on from here
      if (th !== themeOf(season)) { p.arcSave = p.arcSave || {}; const o = p.arcSave[th]; p.arcSave[th] = { xp: Math.max(o?.xp || 0, Math.min(p.pass.xp, TIERS * XP_PER_TIER)), gold: !!p.pass.gold || !!o?.gold }; }
    }
    // (rest1 / v2 / v3 are one-time repairs of the Edgerunners pass: a fresh pass never needs them)
    p.pass = { season, xp: 0, claimed: [], gold: false, claimedGold: [], bonus: 0, rest1: 1, v2: 1, v3: 1, more1: 1 };
  }
  if (!p.pass.claimedGold) p.pass.claimedGold = [];
  // one-time repair: the update that moved the pass from monthly to two-week seasons started saves over (owner lost tier 30).
  // Anyone who owns Sandevistan (the old pass's tier 30, pass-only) but sits below tier 30 gets tier 30 back; tiers 1-30 count as
  // claimed (that reset already paid them), and the new Edgerunners rewards on those tiers are paid once (below + v2).
  if (!p.pass.rest1) {
    p.pass.rest1 = 1;
    if ((p.skills || {}).overclock && p.pass.xp < 30 * XP_PER_TIER) {
      p.pass.xp = 30 * XP_PER_TIER;
      for (let t = 1; t <= 30; t++) if (!p.pass.claimed.includes(t)) p.pass.claimed.push(t);
      grant(p, { trail: "nightcity" });
      if (p.pass.v2) for (const t of [5, 15, 25]) grant(p, tierReward(t, "cyber"));
    }
  }
  // more Edgerunners content mid-season: tiers already claimed whose reward changed pay the new reward once
  if (!p.pass.v2) {
    p.pass.v2 = 1;
    for (const t of [5, 15, 25, 35]) if (p.pass.claimed.includes(t)) grant(p, tierReward(t, "cyber"));
    for (const t of [12, 20, 30, 40, 48, 49]) if (p.pass.claimedGold.includes(t)) grant(p, goldReward(t, "cyber"));
  }
  // one-time repair (owner, 2026-12-11: a friend finished the pass with Gold and has no "Netrunner" title): tiers claimed before the
  // Edgerunners rewards went in (Gold 8 / 15 / 25 / 35 / 45 used to be spins or Yen; v2 above missed them) paid the old reward. Every
  // tier already claimed (all of them after a Redo) now gives its title / trail / technique / racket if the player doesn't own it.
  if (!p.pass.v3) {
    p.pass.v3 = 1;
    const P = p.pass, all = (P.redo || 0) > 0, own = (r) => (r.title ? !!p.cos?.titles?.[r.title] : r.trail ? !!p.cos?.trails?.[r.trail] : r.skill ? !!p.skills?.[r.skill] : r.racket ? (p.inv[r.racket] || 0) > 0 : true);
    const item = (r) => ({ title: r.title, trail: r.trail, skill: r.skill, racket: r.racket });
    for (let t = 1; t <= TIERS; t++) {
      if (all || P.claimed.includes(t)) { const r = tierReward(t, "cyber"); if (!own(r)) grant(p, item(r)); }
      if (P.gold && (all || P.claimedGold.includes(t))) { const r = goldReward(t, "cyber"); if (!own(r)) grant(p, item(r)); }
    }
  }
  if (p.pass.bonus == null) p.pass.bonus = 0;
  // one-time: tiers claimed before the Yen + token raise (2026-12-15) pay the difference; nobody's tier or claims change
  if (!p.pass.more1) {
    p.pass.more1 = 1;
    for (const t of p.pass.claimed) grant(p, plus({}, ...extraFree(t)));
    for (const t of p.pass.claimedGold) grant(p, plus({}, ...extraGold(t)));
  }
  // one-time repair (owner bought the Gold track, then lost it in the season reset / wipe): the owner's devices (they hold the dev
  // key) get the current season's Gold track back once
  if (!p.goldFix1 && devJwk()) { p.goldFix1 = 1; p.pass.gold = true; }
}
export function state() { update(refresh); return profile(); }
export const eventDef = (p) => EVENTS.find((e) => e.id === p.event.id) || EVENTS[0];

// everything that can be claimed right now
function openList(p) {
  const tier = tierOfXp(p.pass.xp), o = { free: [], gold: [], daily: [], weekly: [], ev: [], fin: false, bonus: Math.max(0, bonusOfXp(p.pass.xp) - p.pass.bonus) };
  for (let t = 1; t <= tier; t++) { if (!p.pass.claimed.includes(t)) o.free.push(t); if (p.pass.gold && !p.pass.claimedGold.includes(t)) o.gold.push(t); }
  p.quests.daily.forEach((c, i) => ready(c) && o.daily.push(i));
  p.quests.weekly.forEach((c, i) => ready(c) && o.weekly.push(i));
  const E = eventDef(p);
  E.steps.forEach(([, n], i) => p.event.n[i] >= n && !p.event.got[i] && o.ev.push(i));
  o.fin = !p.event.fin && E.steps.every(([, n], i) => p.event.n[i] >= n);
  o.count = o.free.length + o.gold.length + o.daily.length + o.weekly.length + o.bonus;   // the event steps live on the Events page
  o.evCount = o.ev.length + (o.fin ? 1 : 0);
  return o;
}
// for the menu badge
export function claimable() { const p = state(); return openList(p).count + Object.keys(p.arc || {}).reduce((n, th) => n + (th === curTheme() ? 0 : arcOpen(p, th).count), 0); }

// progress for one condition id `c` by amount `v` on all missions + the event (inside update). Returns texts of newly finished ones.
function bump(p, test) {
  const done = [];
  const step = (list, key) => {
    for (const c of list) {
      if (c.done) continue;
      const def = BY_ID[c.id], C = COND[c.id]; if (!def || !C) continue;
      const v = test(c.id, C) || 0; if (!v) continue;
      c.n = C.max ? Math.max(c.n, v) : c.n + v;
      if (c.n >= def[key]) { c.n = def[key]; c.done = true; c.got = false; done.push(C.text(def[key])); }
    }
  };
  step(p.quests.daily, "d"); step(p.quests.weekly, "w");
  const E = eventDef(p);
  E.steps.forEach(([cid, n], i) => {
    if (p.event.n[i] >= n) return;
    const C = COND[cid], v = test(cid, C) || 0; if (!v) return;
    p.event.n[i] = Math.min(n, C.max ? Math.max(p.event.n[i], v) : p.event.n[i] + v);
    if (p.event.n[i] >= n) done.push(`${E.name}: ${C.text(n)}`);
  });
  return done;
}

// progress from outside matches (summon / fuse / scroll). Returns the texts of missions it finished.
export function questEvent(type, n = 1) {
  let done = [];
  update((p) => { refresh(p); done = bump(p, (id, C) => (C.ev === type ? n : 0)); });
  return done;
}

// a finished match: XP for the pass + mission progress. Returns what happened, for the end screen.
export function recordMatch(m) {
  const out = { xp: 0, done: [], tierFrom: 0, tierTo: 0 };
  update((p) => {
    refresh(p);
    out.tierFrom = tierOfXp(p.pass.xp);
    out.xp = 60 + (m.won ? 50 : 0) + (m.level >= 0.95 ? 100 : m.level >= 0.85 ? 60 : m.level >= 0.4 ? 30 : 0) + (m.online ? 40 : 0) + (m.boss ? 80 : 0);
    // play XP (owner, 2026-12-11: "a 2600-shot rally on The Wall gave ~800k Yen and only 36 XP"): The Wall pays 0.5 per shot of the
    // rally (2600 -> +1300 before PASS_XP_K, ~2 tiers); every other match pays 1 per hit you made (max 250) + 4 per point you won
    out.xp += m.wall ? Math.round((m.longest || 0) * 0.5) : Math.min(250, m.hits || 0) + (m.myPoints || 0) * 4;
    out.xp = Math.round(out.xp * Math.max(0.2, m.xpK || 1) * PASS_XP_K);   // Virtual Crisis modifiers scale XP like Yen
    out.xp = goldXp(p, out.xp);   // Gold track: +25% XP
    out.done = bump(p, (id, C) => (C.ev ? 0 : C.inc(m)));
    p.pass.xp += out.xp;   // no cap: XP past the last tier earns bonus rewards
    const A = arcPlaying(p); if (A) A.xp = Math.min(TIERS * XP_PER_TIER, A.xp + out.xp);   // and the old pass you unlocked (Battle passes)
    out.tierTo = tierOfXp(p.pass.xp);
  });
  return out;
}

// claim a set (missing parts = nothing): { free, gold, daily, weekly, ev, fin }
// returns what was given (list of reward objects; missions / steps add { xp, yen, tok }) for the "Items Obtained" pop-up
export function claimSet(o) {
  const got = [];
  const give = (q, r) => { got.push(r); grant(q, r); };
  update((q) => {
    refresh(q);
    for (const t of o.free || []) if (!q.pass.claimed.includes(t)) { q.pass.claimed.push(t); give(q, tierReward(t)); }
    for (const t of o.gold || []) if (q.pass.gold && !q.pass.claimedGold.includes(t)) { q.pass.claimedGold.push(t); give(q, goldReward(t)); }
    let xp = 0;
    for (const [list, idx, rw] of [[q.quests.daily, o.daily, DAILY], [q.quests.weekly, o.weekly, WEEKLY]])
      for (const i of idx || []) { const c = list[i]; if (c && ready(c)) { c.got = true; xp += rw.xp; q.yen += rw.yen; got.push({ yen: rw.yen }); } }
    const E = eventDef(q);
    for (const i of o.ev || []) if (q.event.n[i] >= E.steps[i][1] && !q.event.got[i]) { q.event.got[i] = true; xp += STEP_RW.xp; q.yen += STEP_RW.yen; q.event.tok = (q.event.tok || 0) + STEP_TOK; got.push({ yen: STEP_RW.yen, tok: STEP_TOK }); }
    if (o.fin && !q.event.fin && E.steps.every(([, n], i) => q.event.n[i] >= n)) { q.event.fin = true; give(q, E.fin); q.event.tok = (q.event.tok || 0) + FIN_TOK; got.push({ tok: FIN_TOK }); }
    xp = goldXp(q, xp); q.pass.xp += xp; if (xp) got.push({ xp });   // Gold track: +25% XP
    if (o.bonus) { const top = bonusOfXp(q.pass.xp); for (let k = q.pass.bonus + 1; k <= top; k++) give(q, bonusReward(k)); q.pass.bonus = top; }
  });
  return got;
}
// WuWa-style "Items Obtained" pop-up for claimed rewards: numbers added up, each racket / technique / cosmetic its own tile
export function showClaimed(got, sub = "Rally Pass") {
  if (!got || !got.length) return;
  import("./modes.js").then(({ rewardPop }) => import("./bossrewards.js").then(({ showRewards }) => {
    const sum = {}, items = [];
    for (const g of got) for (const [k, v] of Object.entries(g)) { if (typeof v === "number") sum[k] = (sum[k] || 0) + v; else if (v) items.push({ [k]: v }); }
    const list = [...items.flatMap((x) => rewardPop(x)), ...rewardPop(sum)];
    if (list.length) showRewards(list, sub);
    window.__game?.drawTopbar?.();
  }));
}
// buy pass tiers with the weekly event's tokens (tierPrice): fills up to the next tier boundary
export function buyTier() {
  let ok = false;
  update((q) => {
    refresh(q);
    const tok = (q.event && q.event.tok) || 0, cost = tierPrice(q.pass.xp); if (tok < cost) return;
    q.event.tok = tok - cost;
    q.pass.xp = (Math.floor(q.pass.xp / XP_PER_TIER) + 1) * XP_PER_TIER; ok = true;
  });
  return ok;
}
// Redo the pass (owner's ask): at tier 50, pay REDO_TOK event tokens to start this season's pass over at tier 0 and earn every
// reward again. Anything not claimed yet is paid first; Gold stays unlocked; the one-time repair flags are kept.
export const REDO_TOK = 1000;
export function redoPass() {
  let ok = false;
  update((q) => {
    refresh(q);
    const P = q.pass, tok = (q.event && q.event.tok) || 0;
    if (tierOfXp(P.xp) < TIERS || tok < REDO_TOK) return;
    q.event.tok = tok - REDO_TOK;
    for (let t = 1; t <= TIERS; t++) {
      if (!P.claimed.includes(t)) grant(q, tierReward(t));
      if (P.gold && !P.claimedGold.includes(t)) grant(q, goldReward(t));
    }
    for (let k = (P.bonus || 0) + 1; k <= bonusOfXp(P.xp); k++) grant(q, bonusReward(k));
    P.xp = 0; P.claimed = []; P.claimedGold = []; P.bonus = 0; P.redo = (P.redo || 0) + 1; ok = true;
  });
  return ok;
}
// ---------------------------------------------------------------- past passes (owner, after Tower Defense X's battle pass archive)
// The switcher on the Pass page lists every season's pass. An ended one can be unlocked for ARC_PRICE event tokens and played again: match XP
// goes to the current pass AND the unlocked old pass you picked (p.arcOn), up to its tier 50 (no bonus rewards). If you played that
// season, you carry on from where you were (p.arcSave, written at the rollover). p.arc[theme] = { xp, claimed, claimedGold, gold }.
export const ARC_PRICE = 1200;
export const passList = () => {
  const cur = curTheme(), now = Date.now(), live = now >= JOJO_START.getTime() || jojoForced();
  return [
    live ? { th: "jojo", start: JOJO_START, end: cur === "jojo" ? passEnd() : null } : null,
    { th: "cyber", start: null, end: cur === "cyber" ? passEnd() : JOJO_START },
  ].filter(Boolean).map((x) => ({ ...x, ...PASS_THEMES[x.th], active: x.th === cur }));
};
export function arcPlaying(p) { const A = p.arc?.[p.arcOn]; return A && p.arcOn !== curTheme() ? A : null; }
export function unlockArc(th) {
  let ok = false;
  update((q) => {
    refresh(q);
    const tok = (q.event && q.event.tok) || 0;
    if (th === curTheme() || q.arc?.[th] || tok < ARC_PRICE || !PASS_THEMES[th]) return;
    q.event.tok = tok - ARC_PRICE;
    const sv = q.arcSave?.[th], top = sv ? tierOfXp(sv.xp) : 0, done = Array.from({ length: top }, (_, i) => i + 1);   // those tiers were paid at the rollover
    q.arc = q.arc || {}; q.arc[th] = { xp: sv?.xp || 0, claimed: done, claimedGold: sv?.gold ? [...done] : [], gold: !!sv?.gold };
    q.arcOn = th; ok = true;
  });
  return ok;
}
export const playArc = (th) => update((q) => { q.arcOn = th; });
export function arcGold(th) { let ok = false; update((q) => { const A = q.arc?.[th]; if (!A || A.gold || q.yen < GOLD_PRICE) return; q.yen -= GOLD_PRICE; A.gold = true; ok = true; }); return ok; }
// what an unlocked old pass has to claim
function arcOpen(p, th) {
  const A = p.arc?.[th], o = { free: [], gold: [], count: 0 }; if (!A) return o;
  for (let t = 1; t <= tierOfXp(A.xp); t++) { if (!A.claimed.includes(t)) o.free.push(t); if (A.gold && !A.claimedGold.includes(t)) o.gold.push(t); }
  o.count = o.free.length + o.gold.length; return o;
}
// Redo a past pass you unlocked (owner 2026-12-14): same rules as redoPass, on p.arc[th] (unclaimed tiers paid first, Gold stays)
export function redoArc(th) {
  let ok = false;
  update((q) => {
    refresh(q);
    const A = q.arc?.[th], tok = (q.event && q.event.tok) || 0;
    if (!A || th === curTheme() || tierOfXp(A.xp) < TIERS || tok < REDO_TOK) return;
    q.event.tok = tok - REDO_TOK;
    for (let t = 1; t <= TIERS; t++) {
      if (!A.claimed.includes(t)) grant(q, tierReward(t, th));
      if (A.gold && !A.claimedGold.includes(t)) grant(q, goldReward(t, th));
    }
    A.xp = 0; A.claimed = []; A.claimedGold = []; A.redo = (A.redo || 0) + 1; ok = true;
  });
  return ok;
}
export function claimArc(th, o) {
  const got = [];
  update((q) => {
    const A = q.arc?.[th]; if (!A) return; const top = tierOfXp(A.xp);
    for (const t of o.free || []) if (t <= top && !A.claimed.includes(t)) { A.claimed.push(t); const r = tierReward(t, th); got.push(r); grant(q, r); }
    for (const t of o.gold || []) if (t <= top && A.gold && !A.claimedGold.includes(t)) { A.claimedGold.push(t); const r = goldReward(t, th); got.push(r); grant(q, r); }
  });
  return got;
}

export function claimAll() { const o = openList(state()); o.ev = []; o.fin = false; if (o.count) showClaimed(claimSet(o)); return o.count; }
export function eventClaimable() { return openList(state()).evCount; }

// ---------------------------------------------------------------- Rally Pass page
// A full-screen season page in the style of gacha-game passes: big showcase of the selected reward on the left,
// season header with the tier badge + XP bar + Claim all on top, Rewards / Missions / Event tabs, and a two-row reward track
// (Free above, Gold below) with the next milestone (every 10 tiers) pinned at its right end.
const DESC = {
  racket: (r) => (RACKET[r.racket]?.blurb || "") + " Pass exclusive weapon." + (RACKET[r.racket]?.perk ? ` Perk: ${RACKET[r.racket].perk.text}` : ""),
  trail: (r) => (TRAILS[r.trail]?.text || "") + " Pick it in Loadout → Trails.",
  title: (r) => `A name title shown under your name. Pick it in Loadout → Titles.`,
  skill: (r) => SKILL[r.skill]?.text + " Pass exclusive.",
  stand: (r) => { const S = STANDS[r.stand]; return `${S?.user}'s Stand: ${kitText(S)}. ${S?.tech ? "It replaces your technique with its own." : "You keep your technique."} Equip it in Loadout → Stands.`; },
  lucky: () => "A Lucky Spin summons a racket that is always Rare or better.",
  scrolls: () => "Technique Scrolls summon anime-style skills in the Summon Altar's Techniques section.",
  dspins: () => "A Daily Spin summons a racket that is always Uncommon or better.",
  spins: () => "Summons a racket at the Summon Altar.",
  yen: () => "Yen Crystals buy spins and scrolls at the Summon Altar.",
};
const mainKind = (r) => (r.stand ? "stand" : r.racket ? "racket" : r.skill ? "skill" : r.trail ? "trail" : r.title ? "title" : r.lucky ? "lucky" : r.scrolls ? "scrolls" : r.dspins ? "dspins" : r.spins ? "spins" : "yen");
export function rewardName(r) {
  const parts = [];
  if (r.stand) parts.push(STANDS[r.stand]?.name + " (Stand)");
  if (r.racket) parts.push(RACKET[r.racket]?.name);
  if (r.trail) parts.push(TRAILS[r.trail]?.name + " (shuttle trail)");
  if (r.title) parts.push(`"${TITLES[r.title]?.name}" (title)`);
  if (r.skill) parts.push(SKILL[r.skill]?.name + " (technique)");
  if (r.lucky) parts.push(`Lucky Spin ×${r.lucky}`);
  if (r.scrolls) parts.push(`Technique Scroll ×${r.scrolls}`);
  if (r.dspins) parts.push(`Daily Spin ×${r.dspins}`);
  if (r.spins) parts.push(`Spin ×${r.spins}`);
  if (r.yen) parts.push(`¥${r.yen.toLocaleString()}`);
  if (r.tok) parts.push(`${r.tok} event tokens`);
  return parts.join(" + ");
}
// a Stand's card art: its colour, a menacing ゴ and the Stand's initials (until the Stands get portraits)
export function standArt(id, cls = "", size = 44) {
  const S = STANDS[id] || { name: "?", color: "#c77dff" }, ini = S.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 3);
  return h("span", { class: cls + " stdart", style: `--sc:${S.color};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.34)}px` }, h("i", {}, "ゴ"), h("b", {}, ini));
}
const KIND_ITEM = { lucky: "lucky", scrolls: "scroll", dspins: "daily", spins: "spin", yen: "yen" };
export function rewardArt(r, cls, size) {
  const k = mainKind(r);
  if (k === "skill") { const e = h("span", { class: cls + " skart" }); e.append(skillGlyph(r.skill, size)); return e; }
  if (k === "stand") return standArt(r.stand, cls, size);
  if (k === "racket") { const e = h("span", { class: cls + " rkart" }); const ic = racketIcon(RACKET[r.racket]); ic.style.transform = `scale(${size / 54})`; e.append(ic); return e; }
  if (k === "trail") { const c = TRAILS[r.trail]?.color || "#fff"; const e = h("span", { class: cls + " trart", style: `--tc:${c};width:${size}px;height:${size}px` }); e.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}"><path d="M3 18 C9 16 13 10 19 5" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".45"/><path d="M5 17 C10 15 14 10 19 5" stroke="${c}" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="19" cy="5" r="2.6" fill="#fff"/></svg>`; return e; }
  if (k === "title") { const T = TITLES[r.title] || {}; return h("span", { class: cls + " ttart", style: `--tc:${T.color};font-size:${Math.max(10, size / 5)}px` }, T.name || "Title"); }
  const e = h("span", { class: cls }); e.append(item(KIND_ITEM[k], size)); return e;
}
// what a technique / racket / trail / title card says under its art (it used to say "Skill" for all of them)
// big reward names: the exclusive alone ("Star Platinum"), what the tier pays on top goes in a small line
const headName = (r) => (rewardNum(r) ? rewardName(r) : cardName(r));
const plusText = (r) => (rewardNum(r) ? "" : [r.yen && `¥${r.yen.toLocaleString()}`, r.tok && `${r.tok} event tokens`].filter(Boolean).map((x) => "+ " + x).join("  "));
const cardName = (r) => (r.stand ? STANDS[r.stand]?.name : r.skill ? SKILL[r.skill]?.name : r.racket ? RACKET[r.racket]?.name : r.trail ? (TRAILS[r.trail]?.name || "") + " trail" : r.title ? "Title" : "") || "Reward";
const rewardNum = (r) => (r.stand || r.skill || r.racket || r.trail || r.title ? "" : r.yen && !r.spins && !r.lucky && !r.scrolls && !r.dspins ? r.yen.toLocaleString() : "×" + (r.lucky || r.scrolls || r.dspins || r.spins));

export function openPass(host, onChange) {
  let tab = 0, sel = null, view = null;   // sel = { t, gold }: the reward shown in the showcase; view = the past pass on screen (null = this season's)
  const page = h("div", { class: "ppage" });
  const close = () => { page.remove(); removeEventListener("keydown", esc); };
  const esc = (e) => { if (e.code !== "Escape") return; api.close(); };
  addEventListener("keydown", esc);
  const api = { close, wrap: page, body: page };

  const draw = () => {
    const p = state(), now = new Date();
    if (view === curTheme()) view = null;
    const locked = !!view && !p.arc?.[view];   // a past pass you haven't unlocked: you can look through it, starting from the tier you reached
    const preview = () => { const sv = p.arcSave?.[view], got = Array.from({ length: sv ? tierOfXp(sv.xp) : 0 }, (_, i) => i + 1); return { xp: sv?.xp || 0, claimed: got, claimedGold: sv?.gold ? got : [], gold: !!sv?.gold }; };
    const th = view || curTheme(), T = PASS_THEMES[th], P = !view ? p.pass : locked ? preview() : p.arc[view];
    const tierReward_ = (t) => tierReward(t, th), goldReward_ = (t) => goldReward(t, th);
    page.className = "ppage " + T.cls + (view ? " arcview" : "");
    const xp = P.xp, tier = tierOfXp(xp), maxed = tier >= TIERS && !view, gold = !!P.gold;
    const end = passEnd(now), bonus = bonusOfXp(xp), tok = (p.event && p.event.tok) || 0;
    if (!sel) sel = { t: TIERS, gold: false };
    const scroll = page.querySelector(".pp-track")?.scrollLeft;
    page.innerHTML = "";

    const redraw = () => { onChange && onChange(); draw(); };
    const claim = (o) => { showClaimed(view ? claimArc(view, o) : claimSet(o), "Rally Pass · " + T.name); redraw(); };
    const buyGold = () => { if (profile().yen < GOLD_PRICE) return; if (view) arcGold(view); else update((q) => { q.yen -= GOLD_PRICE; q.pass.gold = true; }); sfx.summon(3); redraw(); };
    const status = (t, isGold) => {
      const got = (isGold ? P.claimedGold : P.claimed).includes(t);
      return got ? "got" : isGold && !gold ? "lockd" : t <= tier ? "ready" : "future";
    };
    const open = view ? { ...arcOpen(p, view), daily: [], weekly: [], ev: [], fin: false, bonus: 0 } : openList(p);

    // ---- header
    const head = h("div", { class: "pp-head" },
      h("div", { class: "pp-title" }, h("div", { class: "pp-name", "data-t": "RALLY PASS" }, "RALLY PASS"), h("div", { class: "pp-season" }, h("b", {}, "// " + T.name.toUpperCase()), view ? " · past pass" : ` · season ends in ${untilText(end - now)}`)),
      h("div", { class: "pp-tabs" }, ...(view ? ["Rewards"] : ["Rewards", "Missions"]).map((n, k) => {
        const dot = k === 1 ? open.daily.length + open.weekly.length : open.free.length + open.gold.length;
        return h("button", { class: k === tab ? "on" : "", onclick: () => { tab = k; sfx.ui(); draw(); } }, n, dot ? h("span", { class: "pp-dot" }, String(dot)) : null);
      })),
      h("div", { class: "pp-lvl" },
        h("button", { class: "btn hot pp-claimall", disabled: !open.count, onclick: () => { claim({ ...open, ev: [], fin: false }); } }, open.count ? `Claim all (${open.count})` : "Nothing to claim"),
        view ? null : h("button", { class: "btn pp-buytier", disabled: tok < tierPrice(xp), title: "Buy one tier with the weekly event's tokens (Events page)",
          onclick: () => { if (buyTier()) { sfx.summon(2); redraw(); } } }, h("div", {}, maxed ? "Buy bonus" : "Buy tier", " · ", h("span", { class: "tok sm" }), ` ${tierPrice(xp)}`), h("small", {}, `${tok} tokens`)),
        maxed && !view ? h("button", { class: "btn pp-buytier", disabled: tok < REDO_TOK, title: "Start the pass over at tier 0 and earn every reward again (unclaimed rewards are paid first, Gold stays unlocked)",
          onclick: () => { if (confirm(`Redo the Rally Pass for ${REDO_TOK} tokens? You go back to tier 0 and can earn every reward again.`) && redoPass()) { sfx.summon(3); redraw(); } } },
          h("div", {}, "Redo pass · ", h("span", { class: "tok sm" }), ` ${REDO_TOK}`), h("small", {}, (state().pass.redo ? `done ${state().pass.redo}× · ` : "") + `${tok} tokens`)) : null,
        view && !locked && tier >= TIERS ? h("button", { class: "btn pp-buytier", disabled: tok < REDO_TOK, title: "Start this past pass over at tier 0 and earn every reward again (unclaimed rewards are paid first, Gold stays unlocked)",
          onclick: () => { if (confirm(`Redo the ${T.name} pass for ${REDO_TOK} tokens? You go back to tier 0 and can earn every reward again.`) && redoArc(view)) { sfx.summon(3); redraw(); } } },
          h("div", {}, "Redo pass · ", h("span", { class: "tok sm" }), ` ${REDO_TOK}`), h("small", {}, (P.redo ? `done ${P.redo}× · ` : "") + `${tok} tokens`)) : null,
        h("div", { class: "pp-badge" }, h("b", {}, String(tier))),
        h("div", { class: "pp-xp" },
          h("div", { class: "pp-xpt" }, h("span", {}, maxed ? `Bonus ${bonus + 1}` : "Tier"), h("span", {}, `${xp % XP_PER_TIER} / ${XP_PER_TIER} XP`)),
          h("div", { class: "pp-bar" }, h("i", { style: `width:${(xp % XP_PER_TIER) / XP_PER_TIER * 100}%` })))),
      h("button", { class: "x", onclick: () => { sfx.ui(); api.close(); } }, "✕"));

    let main;
    if (tab === 0) {
      // ---- showcase (selected reward)
      const sr = sel.gold ? goldReward_(sel.t) : tierReward_(sel.t), st = status(sel.t, sel.gold);
      const show = h("div", { class: "pp-show " + mainKind(sr) },
        h("div", { class: "pp-art" }, h("div", { class: "pp-halo" }), rewardArt(sr, "pp-artico", 170)),
        h("div", { class: "pp-tag" + (sel.gold ? " gold" : "") }, sel.gold ? "Gold track" : "Free track", h("span", {}, `Tier ${sel.t}`), sr.skill || sr.stand ? h("span", { class: "pp-excl" }, "Exclusive") : null),
        h("div", { class: "pp-iname" }, headName(sr)), plusText(sr) ? h("div", { class: "pp-iplus" }, plusText(sr)) : null,
        h("div", { class: "pp-idesc" }, DESC[mainKind(sr)](sr)),
        st === "ready" ? h("button", { class: "btn hot", onclick: () => claim(sel.gold ? { gold: [sel.t] } : { free: [sel.t] }) }, "Claim")
          : h("div", { class: "pp-state" }, st === "got" ? "Claimed" : st === "lockd" ? "Unlock the Gold track to claim" : `Reach tier ${sel.t}`));

      // ---- track
      const card = (t, isGold) => {
        const r = isGold ? goldReward_(t) : tierReward_(t), stt = status(t, isGold);
        const on = sel.t === t && sel.gold === isGold;
        return h("button", {
          class: `pp-card ${stt} ${mainKind(r) === "title" ? "titlerw" : mainKind(r)}` + (isGold ? " g" : "") + (on ? " sel" : ""), title: rewardName(r),
          onclick: () => { sfx.ui(); sel = { t, gold: isGold }; if (stt === "ready") claim(isGold ? { gold: [t] } : { free: [t] }); else draw(); },
        }, rewardArt(r, "pp-cico", 44), rewardNum(r) ? h("div", { class: "pp-cnum" }, rewardNum(r)) : h("div", { class: "pp-cname" }, cardName(r)),
          r.tok || (r.yen && mainKind(r) !== "yen") ? h("div", { class: "pp-cplus" }, mainKind(r) !== "yen" ? `+¥${r.yen.toLocaleString()}` : "", r.tok ? h("span", {}, h("span", { class: "tok sm" }), ` ${r.tok}`) : null) : null,
          stt === "got" ? h("div", { class: "pp-ok" }, "✓") : stt === "lockd" ? h("div", { class: "pp-lock" }, iconEl("lock")) : null);
      };
      const cols = h("div", { class: "pp-cols" });
      for (let t = 1; t <= TIERS; t++)
        cols.append(h("div", { class: "pp-col" + (t <= tier ? " done" : "") + (t === tier + 1 ? " next" : "") + (t % 10 === 0 || ["racket", "skill", "trail", "title", "stand"].includes(mainKind(tierReward_(t))) ? " mile" : "") },
          h("div", { class: "pp-tn" }, String(t)), card(t, false), card(t, true)));
      const track = h("div", { class: "pp-track" }, cols);
      track.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { track.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
      requestAnimationFrame(() => {
        if (scroll != null) track.scrollLeft = scroll;
        else { const c = cols.children[Math.max(0, tier - 2)]; if (c) track.scrollLeft = c.getBoundingClientRect().left - cols.getBoundingClientRect().left - 12; }
      });
      // pinned at the end of the track: the season's exclusive weapon (Lucy's monowire), then the repeatable bonus rewards
      const mr = tierReward_(TIERS), bonusReady = view ? 0 : Math.max(0, bonus - p.pass.bonus), nb = bonusReward(p.pass.bonus + 1);
      const pin = h("div", { class: "pp-pins" },
        h("button", { class: "pp-pin racket", onclick: () => { sfx.ui(); sel = { t: TIERS, gold: false }; draw(); } },
          h("div", { class: "pp-pink" }, `Tier ${TIERS} · exclusive`), rewardArt(mr, "pp-pico", 72), h("div", { class: "pp-pinn" }, headName(mr))),
        view ? null : h("button", { class: "pp-pin bonus" + (bonusReady ? " ready" : ""), title: "Past tier " + TIERS + ": a bonus reward every " + XP_PER_TIER + " XP, forever",
          onclick: () => { sfx.ui(); if (bonusReady) claim({ bonus: bonusReady }); } },
          h("div", { class: "pp-pink" }, bonusReady ? `${bonusReady} bonus ready!` : `Bonus ${p.pass.bonus + 1} · repeats`), rewardArt(nb, "pp-pico", 46),
          h("div", { class: "pp-pinn" }, bonusReady ? "Claim" : maxed ? `${XP_PER_TIER - (xp % XP_PER_TIER)} XP to go` : `After tier ${TIERS}`)));

      main = h("div", { class: "pp-main" }, show,
        h("div", { class: "pp-right" },
          h("div", { class: "pp-goldbox" + (gold ? " on" : "") },
            h("div", {}, h("div", { class: "pp-gname" }, gold ? "Gold track unlocked" : "Gold track"),
              h("div", { class: "pp-gsub" }, gold ? (view ? "Every tier of this pass pays a second, bigger reward." : `Every tier pays a second, bigger reward this season · +${Math.round((GOLD_XP_K - 1) * 100)}% pass XP.`) : `A second, bigger reward on every tier and +${Math.round((GOLD_XP_K - 1) * 100)}% pass XP for the season. Paid for with Yen.`)),
            gold || locked ? null : h("button", { class: "btn gold", disabled: p.yen < GOLD_PRICE, onclick: buyGold }, h("div", {}, "Unlock · ", yenAmt(GOLD_PRICE, 16)), h("small", {}, `you have ¥${p.yen.toLocaleString()}`))),
          h("div", { class: "pp-trackrow" },
            h("div", { class: "pp-rows" }, h("div", { class: "pp-rl tn" }), h("div", { class: "pp-rl" }, "Free"), h("div", { class: "pp-rl g" }, "Gold")),
            track, pin),
          h("div", { class: "pp-foot" },
            view ? h("span", { class: "muted" }, locked ? "A past pass you haven't unlocked. Unlock it to earn its rewards; you carry on from the tier you reached that season."
              : arcPlaying(p) === P ? `A past pass: every match's XP also goes here, up to tier ${TIERS}. Missions and bought tiers only count for this season's pass.` : "A past pass. Press Earn XP here to send your match XP to it too.") : h("span", { class: "muted" }, `Play matches, finish missions and the weekly event (Events page) for XP, or buy tiers with event tokens. A new pass starts every ${SEASON_WEEKS} weeks; unclaimed rewards are paid out then. Past tier ${TIERS}, every ${XP_PER_TIER} XP pays a bonus reward.`))));
    } else if (tab === 1) {
      // ---- missions
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const nextWeek = weekStart(now); nextWeek.setDate(nextWeek.getDate() + 7);
      const list = (title, items, key, rw, endsAt) => h("div", { class: "pp-mcol" },
        h("div", { class: "pp-mhead" }, h("span", {}, title), h("span", { class: "muted" }, `Resets in ${untilText(endsAt - Date.now())}`)),
        ...items.map((c, i) => {
          const def = BY_ID[c.id], C = COND[c.id]; if (!def || !C) return null;
          const target = def[key], got = isGot(c);
          return h("div", { class: "pp-mis" + (got ? " done" : ready(c) ? " ready" : "") },
            h("div", { class: "pp-mxp" }, h("b", {}, String(rw.xp)), h("small", {}, "XP")),
            h("div", { class: "pp-mtext" }, h("div", {}, C.text(target)),
              h("div", { class: "pp-mbar" }, h("i", { style: `width:${Math.min(1, c.n / target) * 100}%` }))),
            h("div", { class: "pp-mside" }, h("div", { class: "pp-mnum" }, `${c.n}/${target}`),
              ready(c) ? h("button", { class: "btn hot pp-mclaim", onclick: () => claim({ [key === "d" ? "daily" : "weekly"]: [i] }) }, "Claim")
                : h("div", { class: "pp-myen" }, got ? "Claimed" : `+¥${rw.yen}`)));
        }));
      main = h("div", { class: "pp-missions" },
        list("Daily missions", p.quests.daily, "d", DAILY, tomorrow),
        list("Weekly missions", p.quests.weekly, "w", WEEKLY, nextWeek),
        h("div", { class: "muted pp-mnote" }, "Claim finished missions for XP and Yen (or use Claim all). Every match also gives XP: more for wins, harder bots, Party matches and bosses. The weekly event is on the Events page."));
    }
    page.append(head, switcher(p), main);
  };
  // every season's pass one click away (owner 2026-12-15: switching was too many clicks); a past pass's own buttons sit at the right end
  const go = (th) => { sfx.ui(); if (th !== (view || curTheme())) { view = th === curTheme() ? null : th; sel = null; tab = view ? 0 : tab; page.querySelector(".pp-track")?.remove(); } draw(); };
  const switcher = (p) => {
    const tok = (p.event && p.event.tok) || 0, when = (d) => d.toLocaleDateString("en", { month: "short", day: "numeric" });
    const chip = (x) => {
      const A = p.arc?.[x.th], own = x.active || !!A, on = x.th === (view || curTheme()), sv = p.arcSave?.[x.th];
      const n = x.active ? openList(p).count : arcOpen(p, x.th).count, t = tierOfXp(x.active ? p.pass.xp : A?.xp ?? sv?.xp ?? 0);
      return h("button", { class: "pp-sw " + x.cls + (on ? " on" : ""), "aria-pressed": String(on), title: x.active ? `Ends ${when(x.end)}` : `Ended ${when(x.end)}`, onclick: () => go(x.th) },
        h("b", {}, x.name), h("small", {}, `${x.active ? "This season" : own ? "Past pass" : "Locked"} · tier ${t}${!x.active && p.arcOn === x.th && A ? " · earning XP" : ""}`),
        n ? h("span", { class: "pp-dot" }, String(n)) : null);
    };
    const x = view && PASS_THEMES[view], own = view && p.arc?.[view];
    const act = !view ? null : !own
      ? h("button", { class: "btn gold pp-buytier", disabled: tok < ARC_PRICE, onclick: () => { if (confirm(`Unlock the ${x.name} pass for ${ARC_PRICE} event tokens?`) && unlockArc(view)) { sfx.summon(3); redrawAll(); } } },
          h("div", {}, "Unlock · ", h("span", { class: "tok sm" }), ` ${ARC_PRICE}`), h("small", {}, `${tok} tokens`))
      : p.arcOn === view ? h("span", { class: "pp-swon" }, "✓ Match XP goes here too")
      : h("button", { class: "btn hot", onclick: () => { playArc(view); sfx.ui(); redrawAll(); } }, "Earn XP here");
    return h("div", { class: "pp-switch" }, ...passList().map(chip), act);
  };
  const redrawAll = () => { onChange && onChange(); draw(); };
  draw();
  host.append(page);
  return api;
}

// end-screen summary of recordMatch's result
export function passSummary(res) {
  if (!res) return null;
  return h("div", { class: "endpass" },
    h("div", {}, h("b", {}, `+${res.xp} XP`), res.tierTo > res.tierFrom ? ` · Rally Pass tier ${res.tierTo}!` : " Rally Pass"),
    ...res.done.map((t) => h("div", { class: "endquest" }, "Mission done: ", h("b", {}, t))),
    res.done.length ? h("div", { class: "endquest" }, "Claim it in the Rally Pass.") : null);
}
