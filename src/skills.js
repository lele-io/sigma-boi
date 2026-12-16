// Skills (player-facing: "Techniques"): anime-style powers, one equipped at a time, used with the Skill key (default Q).
// Summoned with Technique Scrolls in their own section of the Summon Altar. Sandevistan (id overclock) is Rally Pass exclusive (never in the pool).
// Names are the anime powers they're based on (owner's private game); effects are Rally Riot's own.
//   cd: cooldown (s)  dur: active time (s, 0 = instant / next shot)  arm: the effect waits for your next shot / jump
import { RARITY } from "./rackets.js";
import { profile } from "./save.js";
import { techArt } from "./techart.js";

export const SKILLS = [
  { id: "wind", name: "Eight Gates", rarity: "uncommon", cd: 16, dur: 4, color: "#9dffb0", text: "Force open your inner gate: your dash recharges at once and you run 25% faster for 4 s." },
  { id: "vision", name: "Metavision", rarity: "uncommon", cd: 20, dur: 8, color: "#ffe28a", text: "For 8 s you see where every enemy shot lands, swerves included." },
  { id: "blink", name: "Flash Step", rarity: "rare", cd: 9, dur: 0, color: "#a6c8ff", text: "Teleport 3.5 m the way you're moving." },
  { id: "wall", name: "Iron Wall", rarity: "rare", cd: 22, dur: 5, color: "#c9d3e0", text: "Your reach grows 50% for 5 s. Nothing gets past." },
  { id: "thunder", name: "Thunderclap and Flash", rarity: "rare", cd: 14, dur: 0, arm: true, color: "#ffe94d", fx: "bolt", text: "Your next shot cracks off 18% faster." },
  { id: "mirage", name: "Drive Shot", rarity: "epic", cd: 18, dur: 0, arm: true, color: "#ff9df5", text: "Your next shot always swerves away from the receiver." },
  { id: "meteor", name: "Fire Tornado", rarity: "epic", cd: 22, dur: 8, arm: true, color: "#ff7a3d", fx: "fire", text: "Jump 50% higher and your next smash flies 25% faster, trailing fire." },
  { id: "gravity", name: "Gravity Blade", rarity: "legendary", cd: 20, dur: 0, arm: true, color: "#b18cff", text: "Your next shot crawls over the net, then the ground pulls it straight down." },
  { id: "flow", name: "Flow", rarity: "legendary", cd: 28, dur: 6, color: "#5ce1ff", text: "6 s in the zone: +35% reach, charge twice as fast, every contact is PERFECT." },
  { id: "feather", name: "Setter Dump", rarity: "uncommon", cd: 12, dur: 0, arm: true, color: "#fff2c4", text: "Your next shot floats softly over the tape and drops just past the net." },
  { id: "bolt", name: "Godspeed", rarity: "rare", cd: 18, dur: 3.5, color: "#7ad7ff", fx: "bolt", text: "3.5 s of crackling footwork: dash almost nonstop, 30% further, 10% faster running." },
  { id: "phantom", name: "Phantom Shot", rarity: "epic", cd: 20, dur: 0, arm: true, color: "#c3a6ff", text: "Your next shot vanishes mid-flight for the other team: they only see it again near the end." },
  { id: "cyclone", name: "Tsubame Gaeshi", rarity: "epic", cd: 18, dur: 0, arm: true, color: "#57ffc8", text: "Your next shot spins like a storm: over twice the curve and 10% faster." },
  { id: "frost", name: "Ice World", rarity: "legendary", cd: 26, dur: 0, color: "#9ff3ff", fx: "frost", text: "Freeze the other team for 3 s: they run 45% slower, jump lower and their dash recharges half as fast." },
  { id: "splitter", name: "Getsuga Tensho", rarity: "legendary", cd: 24, dur: 0, arm: true, color: "#ffcf3d", fx: "bolt", text: "Your next hit is a smash from any height, 15% faster, and the sky splits open behind it." },
  // anime-inspired additions (original names): stretch arms, black-lightning hit, conqueror's aura, domain, anti-magic, demon form
  { id: "rubber", name: "Gomu Gomu no Pistol", rarity: "epic", cd: 20, dur: 3, color: "#ff5a4a", text: "Your arms stretch like rubber: double reach for 3 s." },
  { id: "spark", name: "Black Flash", rarity: "epic", cd: 18, dur: 0, arm: true, color: "#ff3355", fx: "bolt", text: "Your next hit lands in the perfect instant: always PERFECT and 30% faster, wrapped in black lightning." },
  { id: "demon", name: "Black Form", rarity: "epic", cd: 26, dur: 5, color: "#9a7bff", fx: "fire", text: "5 s in a black demon form: run 20% faster, jump higher, +15% reach and 10% harder shots." },
  { id: "haki", name: "Conqueror's Haki", rarity: "legendary", cd: 26, dur: 0, color: "#ffcc33", text: "Your will crushes the other team: they barely move for 1.2 s." },
  { id: "domain", name: "Domain Expansion", rarity: "legendary", cd: 30, dur: 0, color: "#5a3dff", text: "Trap the other team in your domain for 4 s: their reach shrinks 30% and their swings charge 60% slower." },
  { id: "anti", name: "Demon-Slayer Sword", rarity: "legendary", cd: 24, dur: 0, color: "#3a3a3a", text: "Cut through every technique: the other team's active and readied techniques end (an enemy Overclock too), and your team's debuffs are cleansed." },
  { id: "overclock", name: "Sandevistan", rarity: "mythical", cd: 30, dur: 3.5, color: "#3dff8a", pass: true, fx: "bolt",
    text: "Your nervous system redlines: everyone else slows to a crawl (online too) while you move at full speed, leaving a trail of afterimages." },
  // Rally Pass (Edgerunners season) exclusive: Lucy's netrunning
  { id: "quickhack", name: "Quickhack: Short Circuit", rarity: "mythical", cd: 22, dur: 0, color: "#00f0ff", pass: true, fx: "bolt",
    text: "Jack into the other team's cyberware: for 3 s they run 30% slower and reach 15% less, and their screen glitches." },
  { id: "berserk", name: "Berserk", rarity: "mythical", cd: 26, dur: 5, color: "#ff3b3b", pass: true, fx: "fire",
    text: "Maine's Berserk implant floods your body: for 5 s you hit 15% harder, reach 10% further, jump higher and shrug off debuffs." },
  // Attack on Titan: titan shifts + ODM gear (owner's ask)
  { id: "titan", name: "Attack Titan", rarity: "epic", cd: 26, dur: 6, color: "#ffb35a", fx: "bolt",
    text: "Bite your hand and shift: for 6 s you are a 15 m class titan (well, almost): +60% reach, higher jumps, 10% harder shots, 10% slower feet." },
  { id: "armored", name: "Armored Titan", rarity: "rare", cd: 22, dur: 5, color: "#e8dcc0",
    text: "Harden your skin for 5 s: +25% reach, 10% harder shots, and the other team's debuffs can't touch you (the ones on you wash off)." },
  { id: "colossal", name: "Colossal Titan", rarity: "legendary", cd: 26, dur: 0, color: "#ff6a3d", fx: "fire",
    text: "A blast of scalding steam: the other team is blown 3 m back from the net and scorched (35% slower for 2.5 s)." },
  { id: "odm", name: "ODM Gear", rarity: "uncommon", cd: 9, dur: 0, color: "#b8c4cc",
    text: "Fire your anchors and zip through the air to where the incoming shot will come down (or 6 m the way you're moving)." },
  // Black Clover: magic types (grimoire spells)
  { id: "flame", name: "Flame Magic: Leo Rugiens", rarity: "epic", cd: 16, dur: 0, arm: true, color: "#ff5a2a", fx: "fire", text: "Your next shot is a roaring lion of flame: 25% faster with a fire trail." },
  { id: "portal", name: "Spatial Magic", rarity: "rare", cd: 14, dur: 0, arm: true, color: "#c77dff", text: "Your next shot goes through a portal and comes out aimed at the back corner farthest from the receiver, 15% faster." },
  { id: "valkyrie", name: "Water Magic: Valkyrie Armor", rarity: "epic", cd: 24, dur: 6, color: "#5ad1ff", text: "Clad in armor of water for 6 s: +30% reach and 15% faster footwork." },
  { id: "zephyr", name: "Wind Magic: Spirit of Zephyr", rarity: "rare", cd: 20, dur: 5, color: "#7dffb0", fx: "bolt", text: "The wind spirit carries you for 5 s: 20% faster, higher jumps and your dash recharges twice as fast." },
  { id: "hollow", name: "Negative Hollow", rarity: "legendary", cd: 24, dur: 0, color: "#ff9ad5", fx: "ghost",
    text: "A negative ghost flies through the other team: they collapse on all fours in despair for 1.3 s (can't move, jump or dash, half reach), then drag themselves up 60% slower for 1.7 s more." },
  // Mahoraga (Endless only, owner's ask): the Dharma wheel. Never summoned (boss: "mahoraga" is not a real boss id: hidden unless owned)
  { id: "wheel", name: "Dharma Wheel", rarity: "legendary", boss: "mahoraga", cd: 18, dur: 4, color: "#f2d27a",
    text: "The wheel turns: for 4 s he reaches 20% further and moves 10% faster." },
  // One Piece: Zoro's Three Sword Style (owner's ask)
  { id: "asura", name: "Nine Sword Style: Asura", rarity: "legendary", cd: 24, dur: 6, color: "#5fd08a", fx: "bolt",
    text: "Three heads, six arms, nine swords: for 6 s you reach 40% further, your shots cut 12% faster and every contact is PERFECT." },
  { id: "thorns", name: "Plant Magic: Thorny Bind", rarity: "legendary", cd: 26, dur: 0, color: "#4fd06a", text: "Thorny vines bind the other team's feet for 3 s: 25% slower and they can barely dash." },
  // boss techniques (bosses.js): never summoned; beating the boss once gives you theirs (`boss` = the boss id)
  { id: "verdict", name: "Deadly Sentencing", rarity: "mythical", cd: 26, dur: 0, arm: true, color: "#e8c35a", boss: "higuruma",
    text: "Put the other team on trial: their techniques and Awakening are confiscated for 6 s and their reach shrinks 15%. Your next hit is the Executioner's Sword: a smash from any height, 20% faster." },
  { id: "bungee", name: "Bungee Gum", rarity: "mythical", cd: 15, dur: 0, arm: true, color: "#ff5fb4", boss: "hisoka",
    text: "Gum the other team's shoes (35% slower for 2.5 s) and stick gum to your next shot: it stretches one way, then snaps back across the court." },
  { id: "shrine", name: "Cleave & Dismantle", rarity: "mythical", cd: 22, dur: 0, color: "#c8102e", boss: "sukuna",
    text: "Invisible slashes cut the other team down for 4 s: 20% slower and 20% less reach." },
  { id: "hypnosis", name: "Kyoka Suigetsu", rarity: "mythical", cd: 15, dur: 0, arm: true, color: "#8a63e0", boss: "aizen",
    text: "Complete hypnosis: your next shot swerves to the far sideline and turns invisible to the other team for most of its flight." },
  { id: "deathbeam", name: "Death Beam", rarity: "mythical", cd: 9, dur: 0, arm: true, color: "#c77dff", boss: "frieza",
    text: "Your next shot is a Death Beam: 45% faster." },
  { id: "susanoo", name: "Susanoo", rarity: "mythical", cd: 22, dur: 6, color: "#6a3ad8", boss: "madara",
    text: "A giant spectral warrior swings for you for 6 s: +50% reach and 12% harder shots." },
  { id: "zawarudo", name: "The World", rarity: "mythical", cd: 20, dur: 0, color: "#ffd23d", boss: "dio",
    text: "ZA WARUDO! Time nearly stops for the other team: they crawl at 30% speed for 0.9 s." },
  { id: "compass", name: "Destructive Death: Compass Needle", rarity: "mythical", cd: 20, dur: 7, color: "#ff4a7a", boss: "akaza",
    text: "Senses every shot for 7 s: 25% faster, +20% reach and charges in half the time." },
  { id: "quake", name: "Gura Gura no Mi", rarity: "mythical", cd: 18, dur: 0, arm: true, color: "#cfe8ff", boss: "whitebeard",
    text: "Your next hit cracks the air like glass: time stops for a second while the crack spreads, then the other team is knocked off balance for 2 s (50% slower, can barely jump or dash) and the shot flies 15% faster." },
  { id: "decay", name: "Decay", rarity: "mythical", cd: 20, dur: 0, color: "#9aa3ad", boss: "shigaraki",
    text: "Everything he touches crumbles: the other team gets 25% less reach and 15% weaker shots for 4 s." },
  { id: "rumbling", name: "The Rumbling", rarity: "mythical", cd: 16, dur: 0, color: "#e8d8b8", boss: "founder",
    text: "The ground shakes under a million feet: the other team is trampled (40% slower, dash on a long cooldown) for 2.5 s." },
  // legacy boss techniques (their bosses were removed; kept so saves that own them still work)
  { id: "darkness", name: "Dark Magic: Dimension Slash", rarity: "mythical", cd: 15, dur: 0, arm: true, color: "#5b3a9e", boss: "yami",
    text: "Your next shot is cloaked in darkness: 15% faster and invisible to the other team for most of its flight." },
  { id: "infinity", name: "Infinity", rarity: "mythical", cd: 24, dur: 5, color: "#5ab8ff", boss: "gojo",
    text: "Limitless for 5 s: +60% reach, every contact is PERFECT and the shuttle never gets past you." },
];
// debuffs other players' skills put on you (not skills themselves): aura color + name
// fx: what it does, shown in the HUD debuff list (ui.debuffs) and the banner when it lands
export const DEBUFF = {
  frozen: { name: "Frozen", color: "#9ff3ff", dur: 3, fx: "45% slower, weaker jump, slow dash" },
  pressed: { name: "Overwhelmed", color: "#ffcc33", dur: 1.2, fx: "85% slower, weak jump, dash locked" },
  domain: { name: "Domain", color: "#5a3dff", dur: 4, fx: "30% less reach, slower charge" },
  burnout: { name: "Burnout", color: "#8a8a92", dur: 6, fx: "no technique, no awakening" },          // lost a domain clash: technique + awakening sealed
  quaked: { name: "Quaked", color: "#cfe8ff", dur: 2, fx: "50% slower, weak jump, slow dash" },            // Whitebeard: Gura Gura no Mi
  timestop: { name: "Time Stopped", color: "#ffd23d", dur: 0.9, fx: "70% slower, weak jump, slow dash" },  // DIO: The World
  decayed: { name: "Decayed", color: "#9aa3ad", dur: 4, fx: "25% less reach, weaker shots" },          // Shigaraki: Decay
  trampled: { name: "Trampled", color: "#e8d8b8", dur: 2.5, fx: "40% slower, slow dash" },      // Founding Titan: The Rumbling
  confiscated: { name: "Confiscated", color: "#e8c35a", dur: 6, fx: "no technique / awakening, 15% less reach" },   // Deadly Sentencing: no technique / awakening, -15% reach
  gummed: { name: "Gummed", color: "#ff5fb4", dur: 2.5, fx: "35% slower, slow dash" },
  scorched: { name: "Scorched", color: "#ff6a3d", dur: 2.5, fx: "35% slower" },
  rooted: { name: "Rooted", color: "#4fd06a", dur: 3, fx: "25% slower, dash locked" },            // Plant Magic: Thorny Bind
  negative: { name: "Negative", color: "#ff9ad5", dur: 3, fx: "collapse in despair (1.3 s: can't move), then 60% slower, no jump or dash" },   // Perona: Negative Hollow
  hacked: { name: "Short Circuit", color: "#00f0ff", dur: 3, fx: "30% slower, 15% less reach, glitched view" },   // Quickhack (Rally Pass)
  cleaved: { name: "Cleaved", color: "#c8102e", dur: 4, fx: "20% slower, 20% less reach" },          // Sukuna
  // awakening abilities (awabil.js, 2026-12-09 update): court zones and awakening effects
  dilated: { name: "Time Dilated", color: "#8a4dff", dur: 10, fx: "25% slower, shots 15% weaker, your returns bend toward the black hole" },   // Event Horizon R5 domain
  spent: { name: "Spent", color: "#6b5a85", dur: 3, fx: "30% slower (after Schwarzschild Throne)" },
  zslow: { name: "Bogged Down", color: "#b08a5a", dur: 0.2, fx: "40% slower (standing in a crater / tornado / decay)" },
  zcut: { name: "Slashed", color: "#ff1a3a", dur: 0.2, fx: "20% weaker shots, 15% slower (standing on a slash line)" },
  cracked: { name: "Cracked Racket", color: "#b0102a", dur: 10, fx: "10% weaker shots" },
  fainted: { name: "Fainted", color: "#ff1f3d", dur: 1.8, fx: "out cold: can't move" },
  iced: { name: "Ice Rink", color: "#bfefff", dur: 10, fx: "slippery floor: slow to start and stop" },
  // Cupidium racket (cupidracket.js)
  lovestruck: { name: "Lovestruck", color: "#ff4f93", dur: 2, fx: "your next hit flies 20% slower" },
  thorned: { name: "Thorned", color: "#e0203c", dur: 1, fx: "30% slower" },
  cubound: { name: "Rooted", color: "#ff2c4c", dur: 0.7, fx: "can't move, jump or dash; you can still swing" },
  rubbered: { name: "Rubber Court", color: "#ffffff", dur: 10, fx: "you bounce when you land" },
};
// which technique puts which debuff on the other team
export const DEBUFF_BY = { hollow: "negative", frost: "frozen", haki: "pressed", domain: "domain", verdict: "confiscated", bungee: "gummed", colossal: "scorched", thorns: "rooted", shrine: "cleaved", zawarudo: "timestop", decay: "decayed", rumbling: "trampled", quickhack: "hacked" };
// Awakenings: fill the Awakening bar (hits, PERFECTs, smashes, points, using your technique), then press the Awaken key
// (default G). For `dur` seconds your technique never runs out (timed buffs stay on, next-shot techniques re-arm after every
// shot, instant ones recharge every AWAKEN_INSTANT_CD s) plus the multipliers in `m`. Rarer techniques get longer, stronger
// ones; uncommon techniques have none (except odm). Keys = technique ids (never rename); `name` / `text` are display only.
export const AWAKEN_INSTANT_CD = 3;
export const AWAKEN = {
  // rare: 7 s, small extras
  blink: { name: "Bankai: Tensa Zangetsu", dur: 7, m: { move: 1.15 }, text: "Flash Step every 3 s and run 15% faster." },
  wall: { name: "Read Block", dur: 7, m: { reach: 1.15 }, text: "Iron Wall never drops, and 15% more reach on top." },
  thunder: { name: "Sixfold", dur: 7, m: { move: 1.15, dashCd: 0.6 }, text: "Every shot is Thunderclap and Flash, run 15% faster, dash sooner." },
  bolt: { name: "Whirlwind", dur: 7, m: { jump: 1.1, move: 1.05 }, text: "Nonstop Godspeed and higher jumps." },
  // the one uncommon technique with an awakening (owner: Levi's transformation needs one)
  odm: { name: "Humanity's Strongest", dur: 7, m: { move: 1.15, reach: 1.1 }, text: "ODM Gear every 3 s, run 15% faster, 10% more reach." },
  // epic: 10 s
  mirage: { name: "Drive Tiger Twin Shot", dur: 10, m: { shot: 1.08 }, text: "Every shot is a Drive Shot and 8% faster." },
  meteor: { name: "Explosion Storm", dur: 10, m: { shot: 1.08, jump: 1.08 }, text: "Fire Tornado on every smash, even higher jumps, harder shots." },
  phantom: { name: "Misdirection Overflow", dur: 10, m: { move: 1.12 }, text: "Every shot is a Phantom Shot and you move 12% faster." },
  cyclone: { name: "Triple Counter", dur: 10, m: { shot: 1.08, chargeTime: 0.75 }, text: "Every shot is a Tsubame Gaeshi, charges faster and flies harder." },
  rubber: { name: "Gear 5", dur: 10, m: { jump: 1.35, move: 1.15 }, text: "Double reach the whole time, bouncy giant jumps and 15% more speed." },
  spark: { name: "The Zone", dur: 10, m: { chargeTime: 0.6, move: 1.1 }, text: "Every hit is a Black Flash; you charge 40% faster and move 10% faster." },
  demon: { name: "Union Mode", dur: 10, m: { reach: 1.1, move: 1.1 }, text: "Black Form the whole time, with even more reach and speed." },
  // legendary: 12 s, big extras
  gravity: { name: "Meteor", dur: 12, m: { shot: 1.1, reach: 1.15 }, text: "Every shot is a Gravity Blade; +15% reach, 10% harder shots." },
  flow: { name: "Chemical Reaction", dur: 12, m: { move: 1.2, dashCd: 0.5 }, text: "Flow the whole time, 20% faster, dash twice as often." },
  frost: { name: "Heaven-Piercing Ice Wall", dur: 12, m: { reach: 1.15 }, text: "Ice World recharges every 3 s, +15% reach." },
  splitter: { name: "Mugetsu", dur: 12, m: { shot: 1.12, move: 1.12 }, text: "Every hit is a Getsuga Tensho smash; 12% faster and harder." },
  haki: { name: "Advanced Conqueror's Haki", dur: 12, m: { shot: 1.12, reach: 1.2 }, text: "Conqueror's Haki every 3 s; +20% reach, 12% harder shots." },
  domain: { name: "Unlimited Void", ref: 1.25, dur: 12, m: { reach: 1.25, move: 1.1 }, text: "Domain Expansion recharges every 3 s; +25% reach, 10% faster." },
  anti: { name: "Black Divider", dur: 12, m: { move: 1.2, reach: 1.15, shot: 1.1 }, text: "Demon-Slayer Sword every 3 s, plus a demon-powered body." },
  // mythical: Overclock's world-slow lasts the whole awakening
  // Attack on Titan
  armored: { name: "Full Hardening", dur: 7, m: { reach: 1.15 }, text: "Armored the whole time, with 15% more reach on top." },
  titan: { name: "The Rumbling", dur: 10, m: { move: 1.15, shot: 1.08 }, text: "Titan form the whole time; the ground shakes, you move 15% faster and hit harder." },
  colossal: { name: "Nuclear Transformation", dur: 12, m: { reach: 1.15, shot: 1.1 }, text: "Steam blast every 3 s, +15% reach, 10% harder shots." },
  // Black Clover
  portal: { name: "Spatial Magic: Dimension Rift", dur: 7, m: { move: 1.1 }, text: "Every shot goes through a portal, and you move 10% faster." },
  zephyr: { name: "Spirit Dive", dur: 7, m: { reach: 1.1 }, text: "The Spirit of Zephyr never leaves, plus 10% reach." },
  flame: { name: "Spirit of Salamander", dur: 10, m: { shot: 1.08, jump: 1.08 }, text: "Every shot is Leo Rugiens; harder shots and higher jumps." },
  valkyrie: { name: "Saint Valkyrie", dur: 10, m: { shot: 1.08 }, text: "Valkyrie Armor the whole time, and 8% harder shots." },
  wheel: { name: "Divine General Mahoraga", dur: 14, m: { reach: 1.1 }, text: "Domain: the wheel turns on every shot. 1 turn: your shots can't swerve. 2: your smashes slow down. 3: your technique is sealed. 8 (a full turn): he returns everything until it ends." },
  asura: { name: "King of Hell: Three Thousand Worlds", dur: 12, m: { reach: 1.15, shot: 1.08, move: 1.1 }, text: "Asura the whole time, with even more reach, speed and cutting power." },
  hollow: { name: "Ghost Princess", dur: 12, m: { reach: 1.15 }, text: "Negative Hollow recharges every 3 s, +15% reach, and four Mini Hollows fly around your court: a shot that gets past you is hit back by one of them (at most once a second), and Kumacy swats some too." },
  thorns: { name: "Spirit of Gaia", dur: 12, m: { reach: 1.15, move: 1.1 }, debuff: "rooted", text: "The other team stays rooted while it lasts; +15% reach, 10% faster." },
  // boss techniques: `debuff` = put on the other team when the awakening starts
  verdict: { name: "Death Penalty", ref: 1.2, dur: 12, m: { shot: 1.12, reach: 1.15 }, debuff: "confiscated", text: "Every hit is the Executioner's Sword; the other team stays confiscated while it lasts." },
  bungee: { name: "Elastic Love", dur: 12, m: { move: 1.15, reach: 1.15 }, text: "Every shot is stuck with Bungee Gum, and the gum keeps coming: Bungee Gum recharges every 3 s." },
  shrine: { name: "Malevolent Shrine", ref: 1.35, dur: 12, m: { shot: 1.12, reach: 1.15 }, debuff: "cleaved", text: "A domain of endless slashes: the other team stays cleaved the whole time; harder shots, more reach." },
  hypnosis: { name: "Complete Hypnosis", dur: 10, m: { move: 1.1 }, text: "Every shot is Kyoka Suigetsu; 10% faster." },
  deathbeam: { name: "Golden Frieza", dur: 10, m: { shot: 1.12, move: 1.12 }, text: "Every shot is a Death Beam; harder shots, faster feet." },
  susanoo: { name: "Perfect Susanoo", dur: 10, m: { reach: 1.1, shot: 1.05 }, text: "Susanoo the whole time, even bigger." },
  zawarudo: { name: "The World: Over Heaven", dur: 9, m: { move: 1.15 }, text: "Time stops again every 3 s; 15% faster." },
  compass: { name: "Destructive Death: Annihilation Type", dur: 10, m: { shot: 1.1 }, text: "Compass Needle the whole time, 10% harder shots." },
  quake: { name: "Island Shaker", ref: 1.25, dur: 10, m: { shot: 1.12, reach: 1.1 }, text: "Every hit cracks the air (shorter freezes); harder shots, more reach." },
  rumbling: { name: "Keep Moving Forward", dur: 12, m: { reach: 1.15 }, debuff: "trampled", text: "Twice the wall titans; the other team stays trampled the whole time." },
  decay: { name: "Catastrophe", dur: 10, m: { reach: 1.1 }, debuff: "decayed", text: "The court crumbles: the other team stays decayed the whole time." },
  darkness: { name: "Black Moon", dur: 10, m: { move: 1.12, shot: 1.08 }, text: "Every shot is a Dimension Slash; faster feet, harder shots." },
  infinity: { name: "Unlimited Void", ref: 1.35, dur: 12, m: { reach: 1.1, move: 1.1 }, debuff: "domain", text: "Infinity the whole time, and the other team is dropped into Unlimited Void (reach -30%, slow charge)." },
  quickhack: { name: "System Reset", ref: 1.2, dur: 10, m: { reach: 1.1, move: 1.1 }, debuff: "hacked", text: "Breach protocol on the whole net: the other team stays short-circuited for the whole awakening; you run and reach 10% further." },
  berserk: { name: "Cyberpsychosis", ref: 1.15, dur: 9, m: { shot: 1.12, reach: 1.1, move: 1.08 }, text: "Berserk the whole time and past the limit: harder shots, more reach, faster feet." },
  overclock: { name: "Cyberskeleton", dur: 9, m: { move: 1.2, reach: 1.3, chargeTime: 0.5, shot: 1.1 }, text: "The world stays slowed for 9 s while your cyberskeleton goes past its limits: more speed, reach and power." },
};
export const AWAKEN_COLOR = "#fff2b0";
export const SKILL = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const SKILL_RATES = { uncommon: 52, rare: 32, epic: 12, legendary: 4 };   // Technique Scroll odds (%)

export function summonSkill() {
  let x = Math.random() * 100, rarity = "uncommon";
  for (const [r, w] of Object.entries(SKILL_RATES)) { x -= w; if (x <= 0) { rarity = r; break; } }
  const pool = SKILLS.filter((s) => s.rarity === rarity && !s.pass && !s.boss);
  return pool[Math.floor(Math.random() * pool.length)];
}
export const SKILL_DUPE_YEN = { uncommon: 60, rare: 150, epic: 400, legendary: 1000, mythical: 2000 };
export const skillColor = (id) => (SKILL[id] ? SKILL[id].color : "#fff");
export const skillRarityColor = (id) => (SKILL[id] ? RARITY[SKILL[id].rarity].color : "#fff");

// small emblem per skill (24px line art, currentColor)
const G = {
  ora: `<path d="M8 8a2 2 0 0 1 2-2h8a3 3 0 0 1 3 3v5a5 5 0 0 1-5 5h-4a4 4 0 0 1-4-4z"/><path d="M11.5 6v5M14.7 6v5M18 6v5M8 14h6"/><path d="M2 8h3M2 12h3M2 16h3"/>`,
  kcrimson: `<path d="M12 2c5 0 8 3 8 8 0 6-4 10-8 12-4-2-8-6-8-12 0-5 3-8 8-8z"/><path d="M6 12l4.5 1.500M18 12l-4.5 1.500M10 18h4"/><circle cx="12" cy="6.5" r="2.2"/>`,
  requiem: `<path d="M5 9L3 3l5 3 4-4 4 4 5-3-2 6"/><path d="M5 9v5c0 4 3 7 7 8 4-1 7-4 7-8V9"/><path d="M12 8v6M10 10l2-2.500L14 10M8 15l2 .7M16 15l-2 .7"/>`,
  sticky: `<path d="M3 8c6-1 9 1 11 4-2 3-5 5-11 4M14 12h7"/><path d="M5 6v3M8.5 6.500L8 9.500M5 18v-3M8.5 17.500L8 14.500M17 10.500v3M20 10.500v3"/><path d="M14 12l1 6"/>`,
  crazyd: `<path d="M7 4h10l4 6-9 11L3 10z"/><path d="M3 10h18M13 4l-2 6 2.5 4-1.5 7"/>`,
  hierophant: `<path d="M11 8l4-4 5 1 1 5-4 4-5-1zM4 8l2.5-2.500L9 6l.5 3L7 11.5 4.5 11zM13 18l2.5-2 3 .5.5 3-2.5 2-3-.5z"/><path d="M3 20l6-6"/>`,
  stonefree: `<path d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19"/><path d="M12 5l5 2 2 5-2 5-5 2-5-2-2-5 2-5z"/>`,
  btd: `<path d="M6 5l3 2.500h6L18 5l.5 7c0 4-3 7-6.5 7.500C8.5 19 5.5 16 5.5 12z"/><path d="M8.5 11.500l2 .7M15.5 11.500l-2 .7M10.5 15.500h3"/><path d="M2 12a10 10 0 0 0 10 10M2 12l-1 3M2 12l2.5 2"/>`,
  whitesnake: `<circle cx="11" cy="13" r="8.5"/><circle cx="11" cy="13" r="2.2"/><path d="M6 10.500A6 6 0 0 1 9 7.5"/><path d="M22 3l-6 3M22 8l-5 2"/>`,
  wind: `<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>`,
  vision: `<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2"/>`,
  blink: `<path d="M4 18l5-12M10 18l5-12"/><path d="M15 6h5l-2 4h3l-6 9 1-6h-3z" fill="currentColor" stroke="none"/>`,
  wall: `<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8 11h8M8 15h8M12 7v12"/>`,
  thunder: `<path d="M13 2L5 13h6l-2 9 9-12h-6z"/>`,
  mirage: `<path d="M5 19c0-8 4-14 14-14"/><path d="M5 19c3-1 6-4 7-8" stroke-dasharray="2 2.5"/><circle cx="19" cy="5" r="1.8" fill="currentColor"/>`,
  meteor: `<circle cx="15" cy="15" r="4"/><path d="M12 12L4 4M14.5 11L9 3M11 14.5L3 9"/>`,
  gravity: `<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><path d="M12 3v4M12 17v4M9 19l3 2 3-2"/>`,
  flow: `<path d="M3 12c3-6 6-6 9 0s6 6 9 0"/><path d="M3 17c3-6 6-6 9 0s6 6 9 0" opacity=".5"/><circle cx="12" cy="6" r="1.6" fill="currentColor"/>`,
  feather: `<path d="M20 4C11 4 6 9 5 19"/><path d="M20 4c0 8-5 12-12 12"/><path d="M9 12h5M7 15h4"/>`,
  bolt: `<path d="M3 18h5M2 14h4"/><path d="M14 2L8 12h5l-3 10 9-13h-6z"/>`,
  phantom: `<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z"/><circle cx="10" cy="10" r=".9" fill="currentColor"/><circle cx="14" cy="10" r=".9" fill="currentColor"/>`,
  cyclone: `<path d="M3 6h14a3 3 0 0 1 0 6H7"/><path d="M5 12h11a3 3 0 0 1 0 6H9"/><path d="M8 18h5"/>`,
  rubber: `<path d="M4 18c3 0 3-4 6-4s3 4 6 4"/><circle cx="19" cy="8" r="3"/><path d="M16 11l-3 3"/>`,
  spark: `<path d="M13 2L6 13h5l-2 9 9-12h-6z" fill="currentColor" stroke="none" opacity=".35"/><path d="M13 2L6 13h5l-2 9 9-12h-6z"/><path d="M3 5l2 1M21 19l-2-1"/>`,
  demon: `<path d="M6 4l2 5M18 4l-2 5"/><path d="M5 13a7 7 0 0 0 14 0c0-3-3-5-7-5s-7 2-7 5z"/><path d="M9 13l1.5 1M15 13l-1.5 1M10 18h4"/>`,
  haki: `<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5" stroke-dasharray="3 2"/><circle cx="12" cy="12" r="10" opacity=".5"/>`,
  domain: `<path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z"/><path d="M12 7a5 5 0 1 0 0 10"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>`,
  anti: `<path d="M5 19L19 5"/><path d="M14 4h6v6"/><path d="M4 12l3 3M9 4l3 3" opacity=".6"/><path d="M3 21l3-3"/>`,
  frost: `<path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10"/><path d="M9 4l3 2 3-2M9 20l3-2 3 2"/>`,
  splitter: `<path d="M12 2l1.5 7.5L20 6l-4.5 6L22 14l-7.5.5L16 22l-4-6-4 6 1.5-7.5L2 14l6.5-2L4 6l6.5 3.5z"/>`,
  titan: `<path d="M5 21v-6l-2-3 3-1 1-4 5-3 5 3 1 4 3 1-2 3v6"/><path d="M9 12l2 1M15 12l-2 1M10 17h4"/>`,
  armored: `<path d="M12 3l8 3-1 9-7 6-7-6-1-9z"/><path d="M8 8l4 2 4-2M8 13l4 2 4-2"/>`,
  colossal: `<path d="M7 20c-2-2-1-5 1-6-1-3 2-6 4-5 1-3 6-3 6 1 3 0 4 4 2 6 1 2 0 4-2 4z"/><path d="M10 14v2M14 13v3"/>`,
  odm: `<circle cx="12" cy="15" r="3"/><path d="M10 13L4 3M14 13l6-10"/><path d="M3 5l2-3M19 2l2 3"/><path d="M12 18v3"/>`,
  flame: `<path d="M12 21c-4 0-7-3-7-7 0-4 4-6 4-10 3 2 4 4 4 6 1-1 2-2 2-4 3 3 4 6 4 8 0 4-3 7-7 7z"/><path d="M12 21c-2 0-3-1.5-3-3.5 0-2 3-3.5 3-5.5 1 2 3 3.5 3 5.5S14 21 12 21z"/>`,
  portal: `<ellipse cx="8" cy="12" rx="3" ry="7"/><ellipse cx="17" cy="12" rx="3" ry="7"/><path d="M11 12h3M12.5 10.5L14 12l-1.5 1.5"/>`,
  valkyrie: `<path d="M12 3c3 2 6 2 7 2 0 8-3 13-7 16-4-3-7-8-7-16 1 0 4 0 7-2z"/><path d="M8 11c2 1 6 1 8 0M12 7v12"/>`,
  zephyr: `<path d="M3 8h9a3 3 0 1 0-3-3"/><path d="M3 12h14a3 3 0 1 1-3 3"/><path d="M3 16h6"/><path d="M19 4l1 2 2 .5-1.5 1.5.5 2-2-1-2 1 .5-2L16 6.5l2-.5z" fill="currentColor" stroke="none"/>`,
  wheel: `<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/>`,
  asura: `<path d="M4 20L16 4M8 20L20 4M12 21V3"/><path d="M14 6l3 1M6 6l3-1M10 18h4"/>`,
  hollow: `<path d="M5 20V11a7 7 0 0 1 14 0v9l-2.3-2-2.3 2-2.4-2-2.3 2-2.4-2z"/><path d="M9.5 11v1M14.5 11v1"/>`,
  thorns: `<path d="M4 20c4-2 6-6 8-16 2 10 4 14 8 16"/><path d="M8 13l-2-1M9 9l-2-2M16 13l2-1M15 9l2-2M12 16v3"/>`,
  shrine: `<path d="M3 9l9-5 9 5"/><path d="M5 9v11M19 9v11M5 13h14"/><path d="M8 20l8-8M10 20l6-6" opacity=".7"/>`,
  hypnosis: `<path d="M12 4v4M7 12a5 5 0 0 1 10 0"/><path d="M5 18c2-3 4-4 7-4s5 1 7 4"/><path d="M4 9l3 1M20 9l-3 1"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>`,
  deathbeam: `<path d="M3 21l7-7"/><circle cx="12" cy="12" r="2.5"/><path d="M14 10l7-7M18 3h3v3"/><path d="M6 12H3M12 6V3" opacity=".6"/>`,
  susanoo: `<path d="M12 3c-4 0-7 3-7 7v4l-2 4h18l-2-4v-4c0-4-3-7-7-7z"/><path d="M9 11h2M13 11h2M5 14l-3-2M19 14l3-2"/>`,
  zawarudo: `<circle cx="12" cy="13" r="8"/><path d="M12 13V8M12 13l3 2M9 2h6M12 2v3"/>`,
  compass: `<circle cx="12" cy="12" r="9"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><path d="M12 7l2 5-2 5-2-5z" fill="currentColor"/>`,
  quake: `<circle cx="12" cy="12" r="9"/><path d="M12 3l-1 5 3 3-3 3 2 7M3 12l5-1 3 1M21 12l-5 1-2-1M7 5l2 3M17 19l-2-3"/>`,
  rumbling: `<path d="M3 20h18"/><path d="M5 20l3-9 3 4 3-7 3 5 2-3 2 10"/><path d="M8 6c0-1 .5-2 1.5-2M14 3c1 0 1.5 1 1.5 2" opacity=".6"/>`,
  decay: `<path d="M8 21V11a2 2 0 0 1 4 0V9a2 2 0 0 1 4 0v4a2 2 0 0 1 4 0v4c0 2-2 4-5 4z"/><path d="M5 6l1 1M3 10h2M8 3l.5 1.5" stroke-dasharray="1 2"/>`,
  darkness: `<path d="M16 3a9 9 0 1 0 5 14A7 7 0 0 1 16 3z"/><path d="M4 20L20 4" stroke-dasharray="2 2"/>`,
  verdict: `<path d="M12 3v18M7 21h10"/><path d="M4 7h16"/><path d="M6 7l-3 6a3 3 0 0 0 6 0zM18 7l-3 6a3 3 0 0 0 6 0z"/>`,
  bungee: `<path d="M5 5c4 0 3 6 7 6s3-6 7-6"/><path d="M5 19c4 0 3-6 7-6s3 6 7 6" opacity=".6"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>`,
  infinity: `<path d="M12 12c-2-3-4-4.5-6-4.5a4.5 4.5 0 0 0 0 9c2 0 4-1.5 6-4.5s4-4.5 6-4.5a4.5 4.5 0 0 1 0 9c-2 0-4-1.5-6-4.5z"/>`,
  quickhack: `<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M8 20h8M12 16v4"/><path d="M8 9l2 2-2 2M12 13h4"/>`,
  berserk: `<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2 8 12.7 4 8.8l5.5-.8z"/><path d="M12 8v4M12 14v.5"/>`,
  overclock: `<circle cx="12" cy="12" r="8.5"/><path d="M12 6v6l4 2.5"/><path d="M2 12h2M20 12h2M12 2v1.5" /><path d="M5 5l1.3 1.3M17.7 17.7L19 19"/>`,
};
// UI color of a technique = its rarity (owner's ask); boss techniques have their own "Boss" red. (In matches the VFX keep `color`.)
export const BOSS_TECH_COLOR = "#ff3b2f";
export const techRarityColor = (id) => { const S = SKILL[id]; return !S ? "#fff" : S.boss ? BOSS_TECH_COLOR : (RARITY[S.rarity]?.color || S.color); };
// Settings → Technique icons: "art" (illustrated, techart.js, default) or "line" (the old glyphs). `line` forces the glyph
// (liberation.js recolors its stroke into a canvas emblem).
export const techIconMode = () => (profile()?.settings?.techIcons === "line" ? "line" : "art");
export function skillGlyph(id, size = 24, line = false) {
  const s = document.createElement("span");
  const art = !line && techIconMode() === "art" && techArt(id);
  s.className = "ico skglyph" + (art ? " art" : "") + (SKILL[id] && RARITY[SKILL[id].rarity]?.prism && !SKILL[id].boss ? " prism" : "");
  // owner (WuWa-style): the glyph keeps the technique's own color, the frame around it is the rarity color
  // (cut-ins / cutscenes drop the frame in CSS and keep --rr as their color)
  s.style.cssText = `width:${size}px;height:${size}px;color:${SKILL[id]?.color || techRarityColor(id)};--rr:${techRarityColor(id)}`;
  if (art) { s.innerHTML = art; return s; }
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${G[id] || ""}</svg>`;
  return s;
}
