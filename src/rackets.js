// Racket catalog, rarities and how the seven stats turn into gameplay numbers.
// Stats run 1..12. Rarer rackets get a bigger total budget. All names/art are original to Rally Riot.
// weight = Spin odds (%), lucky = Lucky Spin odds, daily = Daily Spin odds (Uncommon or better). Transcendent: 0.8% (1.6% on a
// Lucky Spin), the Wuthering Waves 5-star rate, and never from pity.
export const RARITIES = [
  { id: "common", name: "Common", color: "#b8c0cc", weight: 50.4, lucky: 0, daily: 0 },
  { id: "uncommon", name: "Uncommon", color: "#5be37d", weight: 27, lucky: 0, daily: 54 },
  { id: "rare", name: "Rare", color: "#4aa8ff", weight: 13, lucky: 50.4, daily: 28 },
  { id: "epic", name: "Epic", color: "#b45cff", weight: 5.5, lucky: 30, daily: 11 },
  { id: "legendary", name: "Legendary", color: "#ffc23d", weight: 2.1, lucky: 14, daily: 4 },
  { id: "mythical", name: "Mythical", color: "#ff3d6e", weight: 1.2, lucky: 4, daily: 2.2 },
  { id: "transcendent", name: "Transcendent", color: "#8ffcff", weight: 0.8, lucky: 1.6, daily: 0.8, prism: true },
  // (owner, 2026-12-11) one racket, Event Horizon: 1 in SINGULAR_ODDS on ANY racket summon (Spin, Lucky and Daily alike: no lucky
  // boost), never from pity. Not in the weighted tables (weights 0); summon() rolls it first.
  { id: "singular", name: "Singular", color: "#c77dff", weight: 0, lucky: 0, daily: 0, singular: true, odds: 137500 },
  // (owner, 2026-12-14) one racket, Cupidium: 1 in 1,562,500, rolled like the Singular one (any racket summon, no boost, no pity)
  { id: "cupidium", name: "Cupidium", color: "#ff5c9a", weight: 0, lucky: 0, daily: 0, singular: true, odds: 1562500 },
];
export const SINGULAR_ODDS = 137500, CUPIDIUM_ODDS = 1562500;
export const RARITY = Object.fromEntries(RARITIES.map((r, i) => [r.id, { ...r, tier: i }]));
export const STAT_KEYS = ["movement", "dash", "jump", "power", "speed", "reach", "spin"];
export const STAT_LABEL = { movement: "Movement", dash: "Dash", jump: "Jump", power: "Power", speed: "Speed", reach: "Reach", spin: "Spin" };

// [id, name, rarity, model, frame color, accent/fx color, stats m d j p s r sp, blurb]
const R = (id, name, rarity, model, frame, accent, st, blurb) => ({
  id, name, rarity, model, frame, accent, blurb,
  stats: Object.fromEntries(STAT_KEYS.map((k, i) => [k, st[i]])),
});
// Cupidium's powers, as the racket detail and the Techniques guide list them: [rank needed, name, what it does, key bind (actives)]
export const CUPID_POWERS = [
  [0, "Rose Garden", "Every second smash plants a thorn rose where it lands, for 5 s. Opponents within 0.8 m of it are 30% slower."],
  [0, "Full Bloom", "Every rose on the court bursts. Opponents within 1 m of one are rooted for 0.7 s (they can still swing). Your team runs 15% faster for 3 s. 20 s cooldown.", "bloom"],
  [1, "Red String of Fate", "Each time an opponent hits toward your side, a red string runs from your hand to where the shot will land. For 1 s you run 25% faster toward it."],
  [2, "Steal Your Heart", "Each point you win takes 0.5 of every stat from the player who lost it and gives it to you (3 stacks at most, ±1.5). Each point you lose gives one stack back. Resets every game."],
  [2, "Thorned Kiss", "Your next shot leaves a trail of rose petals. Whoever returns it is 30% slower for 1 s, and a thorn rose grows where they stood. 15 s cooldown.", "kiss"],
  [3, "Heart Containers", "Every PERFECT hit fills a heart (3 at most). When a shot is about to land in your court and you can't reach it, a heart breaks and the shuttle is fired back at the most open spot as a heart arrow. The player it flies at is Lovestruck for 2 s or until they hit: that hit is 20% slower."],
  [4, "Cupid's Arrow", "PERFECT hits in a row in one rally: 5 = your next shot is 15% faster; 10 = golden wings, and that shot ignores the extra reach opponents get against fast shots; 20 = an arrow from the sky makes your racket head giant (+40% reach) until the rally ends. Any other hit resets the streak."],
];
// Event Horizon's, same shape (numbers: match.js HORIZON_CDS, TIDAL_TS, PHOTON_*, SLING_*, DIL_*, MASS_*, GC_*, THRONE_*)
export const HORIZON_POWERS = [
  [0, "Black Hole", "A shot about to land in your court falls into a black hole and is fired straight back. Cooldown 10 s at R1, 9 s at R2, 8 s at R3, 7 s at R4, 6.5 s at R5."],
  [1, "Tidal Lock", "Your smashes leave a gravity well where they land. Every return your opponents hit while it is up is dragged short, toward the well. It lasts 1.5 s at R2, 3 s at R3, 4.5 s at R4, 6 s at R5."],
  [2, "Photon Sphere", "An opponent's smash that passes close to you is caught in a half orbit around you, then slung back 30% faster at the most open spot of their court. Twice per point, 3 s apart."],
  [2, "Gravity Slingshot", "For 0.9 s your reach grows by 1.5 m: the shot is pulled to your racket, and that return flies 10% faster. 12 s cooldown.", "sling"],
  [3, "Time Dilation Field", "For 1.5 s your opponents' shots move 40% slower while they are on your side of the net. 18 s cooldown.", "dilate"],
  [3, "Mass", "Every hit you make in a rally adds a stack (5 at most). Every other shot plunges harder past the net with each stack, and still lands where you aimed."],
  [4, "Galactic Core", "The shots between your Mass shots fly 2% faster for every hit you made this rally (20% at most). The black hole in your racket grows with it."],
  [4, "Schwarzschild Throne", "Domain expansion. Hits, black holes and photon catches fill it. For 10 s of rally time your black hole recharges in 2 s, Photon Sphere has no limit (1 s apart), and opponents are 25% slower with 15% weaker shots that bend toward you. Afterwards your Event Horizon powers are off for 8 s and you are 30% slower for 3 s.", "throne"],
];
export const RACKETS = [
  R("practice", "Practice Paddle", "common", "round", "#c9ced6", "#8fd3ff", [4, 4, 4, 4, 4, 4, 4], "Every legend starts somewhere."),
  R("birch", "Birchwood Basic", "common", "round", "#c79a62", "#ffe2a8", [5, 3, 4, 3, 5, 4, 3], "Light and honest."),
  R("rec", "Rec Center Classic", "common", "round", "#7f8aa3", "#ff9d5c", [3, 4, 3, 5, 3, 5, 4], "Smells like gym floor."),
  R("gale", "Gale Cutter", "uncommon", "round", "#7fe0c4", "#c4fff0", [7, 6, 4, 3, 6, 4, 4], "Built for chasing."),
  R("copper", "Copper Coil", "uncommon", "round", "#d07a43", "#ffb36b", [4, 4, 4, 5, 4, 5, 8], "Wound tight. Curves hard."),
  R("pebble", "Pebble Pounder", "uncommon", "round", "#8b8f99", "#e4e8f0", [4, 4, 5, 8, 3, 5, 5], "Small rock, big hit."),
  R("tide", "Tidebreaker", "rare", "blade", "#1f6fd1", "#5ff0ff", [5, 5, 5, 8, 5, 8, 4], "Rolls in like a wave."),
  R("frost", "Frostfang", "rare", "blade", "#bfe8ff", "#7fd6ff", [6, 6, 5, 5, 8, 4, 6], "Quick bite, cold finish."),
  R("thorn", "Thornwhip", "rare", "blade", "#2f8a3e", "#a6ff4d", [5, 5, 5, 5, 5, 7, 8], "Snaps sideways."),
  R("storm", "Stormcaller", "epic", "blade", "#3a3f9e", "#8a9bff", [6, 9, 6, 9, 6, 5, 5], "Dash in. Thunder down."),
  R("venom", "Venom Curl", "epic", "blade", "#3d1a52", "#b6ff3d", [6, 6, 6, 6, 7, 6, 9], "The shuttle never flies straight."),
  R("comet", "Comet Tail", "epic", "round", "#ff7a3d", "#ffd23d", [6, 6, 9, 8, 6, 6, 5], "Leave a streak in the sky."),
  R("solar", "Solar Verdict", "legendary", "wing", "#ffcf5c", "#fff1a8", [7, 7, 7, 10, 7, 8, 6], "Judgement from above."),
  R("abyss", "Abyssal Halo", "legendary", "wing", "#1b1d3a", "#6b5cff", [7, 7, 7, 7, 7, 9, 9], "Reaches what it shouldn't."),
  R("thunderhook", "Thunderhook", "legendary", "blade", "#f2e94e", "#4ef2ff", [9, 10, 7, 7, 9, 5, 5], "Blink and it's back."),
  R("starfall", "Starfall Requiem", "mythical", "wing", "#ffffff", "#ff5ce1", [8, 8, 10, 11, 8, 8, 6], "The sky falls with it."),
  R("eclipse", "Eclipse Monarch", "mythical", "wing", "#120a1f", "#ff3d3d", [8, 8, 8, 8, 9, 9, 10], "Bends light. Bends shuttles."),
  R("seraph", "Voidwing Seraph", "mythical", "wing", "#e8e2ff", "#5cfff0", [10, 10, 9, 8, 9, 8, 7], "Never touches the floor."),
  // a pickleball paddle: solid face, all spin and swerve, little power or reach (juke override below)
  R("pickle", "Dink Dynasty Paddle", "mythical", "paddle", "#2fd4a0", "#ffe14d", [8, 8, 7, 4, 10, 4, 12], "Solid face, sneaky wrist. Nothing flies straight."),
  // boss exclusive (never summoned, bots never get it): Adam Smasher's racket, yours after you beat him (bosses.js racketReward).
  // Mythical-level stats (below every Transcendent) plus a small passive `perk`.
  { ...R("edgerunner", "Edgerunner Chrome", "mythical", "wing", "#ffe600", "#00f0ff", [9, 9, 8, 10, 9, 8, 7], "Chrome, neon and a reflex chip. Stay preem, choom."),
    exclusive: "ironclad", perk: { id: "kiroshi", name: "Kiroshi Optics", text: "the landing marker shows for every enemy shot, not just smashes." } },
  // Whitebeard's bisento (not a racket at all): built in code (assets.makeBisento), yours after you beat him
  { ...R("murakumo", "Murakumogiri", "mythical", "bisento", "#2a2a30", "#ffcf5c", [10, 8, 9, 10, 8, 9, 6], "A bisento that shakes the sky. Swings like a racket, somehow."),
    exclusive: "whitebeard", perk: { id: "tremor", name: "Tremor", text: "your smashes shake the court: the other team is slowed for 0.6 s." } },
  // Higuruma's gavel (turns into the Executioner's Sword while its owner is awakened: `awakenModel`) and Sukuna's Kamutoke
  { ...R("gavel", "Judge's Gavel", "mythical", "gavel", "#6a3e22", "#e8c35a", [9, 8, 8, 10, 9, 9, 7], "Order in the court. Awakened, it becomes the Executioner's Sword."),
    exclusive: "higuruma", awakenModel: "execsword" },
  { ...R("kamutoke", "Kamutoke", "mythical", "kamutoke", "#1f1b24", "#e8c35a", [10, 9, 8, 10, 9, 8, 6], "The King of Curses' lightning. It hums before every swing."),
    exclusive: "sukuna" },
  // Madara's war fan, Aizen's zanpakuto, Hisoka's joker card (all built in code like the gavel)
  { ...R("gunbai", "Uchiha Gunbai", "mythical", "gunbai", "#7a1e1e", "#f2f0ec", [9, 9, 8, 9, 10, 9, 7], "The war fan that turns any jutsu right back at its owner."),
    exclusive: "madara" },
  { ...R("kyoka", "Kyoka Suigetsu", "mythical", "katana", "#2a2440", "#c9b8ff", [9, 10, 8, 9, 9, 8, 8], "Since when were you under the impression this was a racket?"),
    exclusive: "aizen" },
  { ...R("joker", "Joker's Card", "mythical", "card", "#f4f0ec", "#ff5fb4", [8, 9, 9, 8, 10, 8, 9], "A playing card thrown hard enough to cut steel."),
    exclusive: "hisoka" },
  // Rally Pass exclusives (Edgerunners season, owner's ask): Lucy's monowire (free track, last tier) and mantis blades (gold track).
  // Built in code (assets.makeMonowire / makeMantis). `exclusive: "pass"` = never summoned, never given to bots.
  { ...R("monowire", "Lucy's Monowire", "mythical", "monowire", "#1a1a24", "#ffa11f", [10, 9, 9, 9, 10, 10, 8], "Lucy's monowire: one glowing filament that whips out of the wrist. The shuttle never sees it coming."),
    exclusive: "pass", perk: { id: "lash", name: "Netrunner Lash", text: "+10% reach: the wire snaps out a little further than any racket." } },
  { ...R("mantis", "Mantis Blades", "mythical", "mantis", "#2a2a30", "#ff2d6e", [10, 10, 9, 10, 9, 8, 7], "Arm blades that fold out of the forearm. Cuts the air in half."),
    exclusive: "pass" },
  { ...R("gorilla", "Gorilla Arms", "mythical", "gorilla", "#3a3d46", "#ffb35a", [9, 10, 8, 9, 11, 7, 8], "Hydraulic knuckles. Punch the shuttle back across the net."),
    exclusive: "pass", perk: { id: "piston", name: "Hydraulic Punch", text: "Every shot leaves 4% faster." } },
  { ...R("guts", "Rebecca's Guts", "mythical", "guts", "#2bd6c9", "#ff4fa3", [10, 9, 10, 8, 10, 8, 9], "A shotgun that's mostly barrel. Little Becca says hi."),
    exclusive: "pass" },
  R("aurora", "Aurora Paradox", "transcendent", "wing", "#f4f0ff", "#8ffcff", [10, 10, 10, 11, 10, 10, 10], "Every color at once. Every answer at once."),
  R("genesis", "Genesis Prism", "transcendent", "wing", "#1a1030", "#ff9df5", [11, 11, 9, 10, 11, 9, 10], "The first light, split into a weapon."),
  // Penny Pincher (owner 2026-12-15): Transcendent, every stat 1 (+1 to EVERY stat per fuse rank, racketStats), but every match played
  // with it pays jackpotMult(rank) = 3x Yen at R1, +1x per rank (7x at R5) (economy.payout); bots never get it (randomRacket)
  { ...R("jackpot", "Penny Pincher", "transcendent", "wing", "#c9a227", "#fff1a8", [1, 1, 1, 1, 1, 1, 1], "Plays like a fly swatter. Pays like a slot machine."),
    perk: { id: "jackpot", name: "Jackpot", text: "3x Yen from every match you play with it, +1x per fuse rank (7x at R5). Each fuse rank also adds +1 to every stat." } },
  // Singular (1 in 137,500, see SINGULAR_ODDS): every stat at 14, the fused maximum (owner: "14 is the max"; Singular skips the 12 base cap) + its own perk (match.horizonSave)
  { ...R("horizon", "Event Horizon", "singular", "horizon", "#050208", "#c77dff", [14, 14, 14, 14, 14, 14, 14], "A racket with a black hole where the strings should be. Nothing that falls in comes back the same."),
    perk: { id: "horizon", name: "Event Horizon", text: "new powers at every rank, R1 to R5." }, powers: HORIZON_POWERS },
  // Cupidium (1 in 1,562,500, CUPIDIUM_ODDS): 17 in every stat, +0.5 per fuse rank (no 12 / 14 cap); powers per rank = cupidracket.js
  { ...R("cupidium", "Cupidium", "cupidium", "cupidium", "#ff5c9a", "#ff7cb5", [17, 17, 17, 17, 17, 17, 17], "A bow that only shoots hearts. Nothing it hits plays the same again."),
    perk: { id: "cupidium", name: "Cupidium", text: "a new power at every rank, R1 to R5." }, powers: CUPID_POWERS },
];
// Looks: frame family by rarity (blender/rackets.py), a second color and a paint pattern for the frame shader (assets.js).
// pattern: solid | gradient | stripes | carbon | flames | stars | split | rings
export const FAMILY_BY_RARITY = { common: "classic", uncommon: "aero", rare: "blade", epic: "storm", legendary: "seraph", mythical: "celestial", transcendent: "celestial", singular: "celestial", cupidium: "celestial" };
const PAINT = {
  horizon: ["#c77dff", "stars", "horizon"], cupidium: ["#ffd25c", "solid", "cupidium"],
  practice: ["#8a93a3", "rings"], birch: ["#8a5a32", "gradient"], rec: ["#ff9d5c", "stripes"],
  gale: ["#2f9e8a", "gradient"], copper: ["#7a3b1d", "rings"], pebble: ["#4a4f5a", "carbon"],
  jackpot: ["#fff1a8", "prism"], tide: ["#5ff0ff", "gradient"], frost: ["#ffffff", "stripes"], thorn: ["#a6ff4d", "carbon"],
  storm: ["#8a9bff", "flames"], venom: ["#b6ff3d", "stripes"], comet: ["#ffd23d", "flames"],
  solar: ["#fff1a8", "gradient"], abyss: ["#6b5cff", "stars"], thunderhook: ["#4ef2ff", "split", "storm"],
  starfall: ["#ff5ce1", "stars"], eclipse: ["#ff3d3d", "split"], seraph: ["#5cfff0", "gradient"],
  pickle: ["#ffe14d", "solid", "paddle"], edgerunner: ["#ff2d6e", "split"], murakumo: ["#c9ccd6", "solid", "bisento"], gavel: ["#3a2214", "solid", "gavel"], kamutoke: ["#c8102e", "solid", "kamutoke"], gunbai: ["#f2f0ec", "solid", "gunbai"], kyoka: ["#8a63e0", "solid", "katana"], joker: ["#1f1b24", "solid", "card"], monowire: ["#ffa11f", "solid", "monowire"], mantis: ["#ff2d6e", "solid", "mantis"], gorilla: ["#8a8f9a", "solid", "gorilla"], guts: ["#1a1a24", "solid", "guts"], aurora: ["#ff9df5", "prism"], genesis: ["#8ffcff", "prism", "seraph"],
};
for (const r of RACKETS) {
  const [frame2, pattern, fam] = PAINT[r.id] || ["#ffffff", "solid"];
  r.frame2 = frame2; r.pattern = pattern; r.model = fam || FAMILY_BY_RARITY[r.rarity];
}
export const RACKET = Object.fromEntries(RACKETS.map((r) => [r.id, r]));

// Balance patch: the meta shifts between updates. Applied on top of base stats (see CLAUDE.md).
// To shift the meta in an update: bump `version`, write player-facing notes, and nudge stats in `adjust`.
export const PATCH = {
  version: "1.1",
  notes: [
    "Gale Cutter: Movement +1 — chasers rejoice.",
    "Thunderhook: Dash −1 — still fast, slightly less everywhere at once.",
    "Venom Curl: Spin +1, Reach +1 — curve shots back on top.",
    "Starfall Requiem: Power −1 — smashes were ending rallies too fast.",
  ],
  adjust: { gale: { movement: 1 }, thunderhook: { dash: -1 }, venom: { spin: 1, reach: 1 }, starfall: { power: -1 } },
};

// Swerve (code name: juke): a chance that a hit swerves as it crosses the net, away from the receiver (still in the court).
// Rarer rackets juke more often, farther, snappier and sooner (harder to cut off with a volley).  late = share of the flight (from the hit) before the swerve starts
export const JUKE = {
  common:    { chance: 0.10, dist: 1.2, late: 0.06 },
  uncommon:  { chance: 0.15, dist: 1.6, late: 0.05 },
  rare:      { chance: 0.21, dist: 2.0, late: 0.04 },
  epic:      { chance: 0.28, dist: 2.5, late: 0.03 },
  legendary: { chance: 0.36, dist: 3.0, late: 0.02 },
  mythical:  { chance: 0.45, dist: 3.5, late: 0 },
  transcendent: { chance: 0.5, dist: 3.5, late: 0 },
  singular: { chance: 0.55, dist: 3.5, late: 0 },
  cupidium: { chance: 0.55, dist: 3.5, late: 0 },
};
const JUKE_OVERRIDE = { pickle: { chance: 0.72, dist: 3.5, late: 0 } };   // the paddle swerves most shots
// rank = fuse rank (0 = R1 .. 4 = R5): every rank adds +3% swerve chance
export const jukeFor = (id, rank = 0) => {
  const r = RACKET[id] || RACKET.practice, J = JUKE_OVERRIDE[r.id] || JUKE[r.rarity];
  if (r.id === "pickle" && rank >= MAX_RANK) return { ...J, chance: 1 };   // owner 2026-12-15: an R5 paddle swerves every shot
  return rank ? { ...J, chance: Math.min(0.9, J.chance + (isBossWeapon(r) ? 0.05 : 0.03) * rank) } : J;   // boss weapons +5% / rank
};
// a boss's own weapon (exclusive to a boss id; Rally Pass items are exclusive "pass")
export const isBossWeapon = (r) => !!r?.exclusive && r.exclusive !== "pass";

// ---- fusing (like syntonizing in Wuthering Waves): feed a duplicate into a racket to raise its rank R1 -> R5.
// Every rank adds +1 to the racket's two best stats (can go past 12, up to 14) and +3% swerve. (owner, 2026-12-11: "never leave
// specific stats unchanged") Every rank ALSO lifts the other five stats in turn, worst first: R2 +1 to the weakest, R3 the next,
// R4 the next, R5 the last two, so by R5 every stat has gone up.
export const MAX_RANK = 4;
export const rankName = (n) => "R" + (1 + (n || 0));
const byBest = (r) => [...STAT_KEYS].sort((a, b) => r.stats[b] - r.stats[a] || STAT_KEYS.indexOf(a) - STAT_KEYS.indexOf(b));
export function fuseBoost(id) { return byBest(RACKET[id] || RACKET.practice).slice(0, 2); }
// the other five stats, weakest first, and which of them a rank has lifted (rank 1 -> 1 stat ... rank 4 -> all 5)
const OTHER_BY_RANK = [0, 1, 2, 3, 5];
export function fuseOthers(id, rank) { return byBest(RACKET[id] || RACKET.practice).slice(2).reverse().slice(0, OTHER_BY_RANK[rank] || 0); }
export const jackpotMult = (rank = 0) => 3 + Math.max(0, Math.min(MAX_RANK, rank | 0));   // Penny Pincher Yen multiplier: 3x at R1 .. 7x at R5
export function racketStats(id, rank = 0) {
  const r = RACKET[id] || RACKET.practice;
  const adj = PATCH.adjust[r.id] || {};
  const s = {};
  if (r.id === "jackpot") { for (const k of STAT_KEYS) s[k] = 1 + Math.max(0, Math.min(MAX_RANK, rank | 0)); return s; }   // Penny Pincher: 1 .. 5 everywhere
  if (r.rarity === "cupidium") { for (const k of STAT_KEYS) s[k] = r.stats[k] + 0.5 * Math.max(0, Math.min(MAX_RANK, rank | 0)); return s; }   // 17 .. 19 everywhere, its own cap
  const cap = RARITY[r.rarity]?.singular ? 14 : 12;
  for (const k of STAT_KEYS) s[k] = Math.max(1, Math.min(cap, r.stats[k] + (adj[k] || 0)));
  rank = Math.max(0, Math.min(MAX_RANK, rank | 0));
  if (rank) for (const k of fuseBoost(id)) s[k] = Math.min(14, s[k] + rank);
  if (rank && isBossWeapon(r)) {
    // boss weapons (owner: much harder to get than a Transcendent): every rank lifts EVERY other stat (+1 per rank), so a fully
    // fused boss weapon still ends above a fully fused Transcendent
    const top = fuseBoost(id); for (const k of STAT_KEYS) if (!top.includes(k)) s[k] = Math.min(14, s[k] + rank);
  } else if (rank) for (const k of fuseOthers(id, rank)) s[k] = Math.min(14, s[k] + 1);
  return s;
}

// ---- summoning. Lucky spins use the `lucky` table (Rare or better only: no Commons or Uncommons). Pity: 40 summons without a
// Legendary or better guarantees one.
export const PITY = 40;
// kind: false/"spin" = Spin, true/"lucky" = Lucky Spin, "daily" = Daily Spin. Pity never gives a Transcendent.
export function rollRarity(lucky, pity) {
  if (pity >= PITY - 1) return Math.random() < 0.8 ? "legendary" : "mythical";
  const key = lucky === "daily" ? "daily" : lucky === true || lucky === "lucky" ? "lucky" : "weight";
  const total = RARITIES.reduce((a, r) => a + r[key], 0);
  let x = Math.random() * total;
  for (const r of RARITIES) { if (!r[key]) continue; x -= r[key]; if (x <= 0) return r.id; }
  return key === "lucky" ? "rare" : key === "daily" ? "uncommon" : "common";
}
export function summon(lucky, pity) {
  if (Math.random() < 1 / CUPIDIUM_ODDS) return RACKET.cupidium;
  if (Math.random() < 1 / SINGULAR_ODDS) return RACKET.horizon;   // same odds on every spin kind, pity ignored
  const rarity = rollRarity(lucky, pity);
  const pool = RACKETS.filter((r) => r.rarity === rarity && !r.exclusive);
  return pool[Math.floor(Math.random() * pool.length)];
}
export const statTotal = (id, rank = 0) => Object.values(racketStats(id, rank)).reduce((a, b) => a + b, 0);
export function randomRacket(maxTier) {
  const pool = RACKETS.filter((r) => RARITY[r.rarity].tier <= Math.min(5, maxTier) && !r.exclusive && r.id !== "jackpot");
  return pool[Math.floor(Math.random() * pool.length)].id;
}

// stats -> physics numbers used by Player / Match
export function derive(stats) {   // (floors: past 14 the time formulas would reach zero; Cupidium goes up to 19, 20.5 with three stolen hearts)
  return {
    move: 5.0 + 0.33 * stats.movement,            // m/s
    dashSpeed: 12 + 1.1 * stats.dash,             // m/s during a dash
    dashCd: Math.max(0.15, 0.95 - 0.045 * stats.dash),            // s (was 1.7 - 0.08: too slow to recover from a cross-court shot)
    jump: 6.4 + 0.36 * stats.jump,                // m/s take-off
    shot: 16.5 + 0.75 * stats.power,              // m/s base shot speed
    chargeTime: Math.max(0.15, 0.95 - 0.045 * stats.speed),       // s to full charge
    recover: Math.max(0.04, 0.24 - 0.0125 * stats.speed),         // s after a swing (owner 2026-12-15: ~1/3 shorter, was 0.36 - 0.019; before that 0.42 - 0.022)
    reach: 1.45 + 0.1 * stats.reach,              // m from the hit centre (bigger hit area: playtesters found it too small)
    spin: 0.32 * stats.spin,                      // sidespin at full charge
  };
}
