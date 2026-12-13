// Update log (owner, 2026-12-13: "patch notes for each session, like One in a Cupidium's update log"): one entry per day of work,
// not per push. Newest first. Title bar → Update log (red dot until you open the newest one; seen version in the account kv).
// Add today's entry at the top when a session ships something players can see. Sections hidden by `when` show up once it's true.
import { h } from "./ui.js";
import { acctGet, acctSet } from "./save.js";
import { jojoLive } from "./jojo/data.js";
import "./news.css";

const UPD = [
  { v: "1.18", d: "Dec 13, 2026", t: "Battle passes", s: {
    "HUD": ["Abilities sit in one row of pills (technique, awakening, Event Horizon), with Power and Dash on their own row under it",
      "Event Horizon is no longer a big box in the way: small pills that say READY or the seconds left; Mass / Galactic Core and the Throne sit bottom right"],
    "Rally Pass": ["Battle passes (on the Pass page): every season's pass in one place. When a season ends you can unlock its pass for 1,200 event tokens and keep playing it; your match XP goes to it too, and if you played that season you carry on from your tier"],
    "JoJo season": { when: jojoLive, l: ["The JoJo's Bizarre Adventure Rally Pass is here: Stands, ORA Rush, King Crimson, Gold Experience Requiem, Bites the Dust, Made in Heaven and more",
      "Stands (Loadout → Stands) fight next to you on top of your technique: Rush (Z), Duo (X) and an automatic Guard, each Stand with only the powers it has in the anime",
      "8 JoJo rackets (up to the Stand Arrow), titles and shuttle trails"] },
    "New": ["Update log: this page"] } },
  { v: "1.17", d: "Dec 12, 2026", t: "Event Horizon ranks", s: {
    "Event Horizon": ["Every fuse rank adds a power: Tidal Lock (R2), Photon Sphere and Gravity Slingshot (R3), Time Dilation Field and Mass (R4), Galactic Core and the Schwarzschild Throne domain expansion (R5)",
      "Its own summon cutscene, and anime-style black hole and Tidal Lock effects"],
    "Gameplay": ["Holding jump keeps jumping", "Swing recovery is ~15% shorter", "Gravity Blade no longer drops the shuttle on your own side", "The Wall gets stronger at 1,500 and 2,000 shots, then every 1,000"],
    "Simulation": ["Results show Back · Next · Again; Next only goes to the next level, objective, leg or floor of the same mode", "Back on a hologram result returns to that boss"],
    "Look": ["Pop-ups (SMASH, SWERVE, RALLY...) land at a tilt and shake like crits", "Lucy's Monowire is orange-gold like in the anime", "The leaderboard shows equipped titles"],
    "Other": ["Racket ranking vote on the title screen", "Camera zoom is remembered", "Votes, chat and seen pop-ups follow your account", "More pass XP from play", "Buy max for 10 spins / Lucky spins", "Clips show the Founding Titan's wall titans in sync"] } },
  { v: "1.16", d: "Dec 11, 2026", t: "Event Horizon", s: {
    "New": ["Event Horizon: a Singular racket (1 in 137,500 on any spin) with every stat at 14 and a black hole that fires shots back", "Sell duplicates of R5 rackets in Loadout"],
    "Gameplay": ["Fusing lifts every stat by R5", "Domain clash keys are bigger and easier to read", "Zoro's own Purgatory domain"],
    "Fixes": ["Less menu lag", "Thousand Gates never sends the Founding Titan", "Pass titles / trails / techniques missing from early claims are given back"] } },
  { v: "1.15", d: "Dec 10, 2026", s: {
    "Domain clash": ["Press the W / A / S / D key shown, no timing; PERFECT streaks (×1.5, ×2) let you come back"],
    "Settings": ["Settings in tabs (Graphics, Camera, Controls, Interface, Account)", "Ultra low graphics for weak computers"],
    "Zoro": ["His awakening turns him into Asura, with a Purgatory Onigiri cutscene"],
    "Other": ["Log in / Create account page on your first visit", "Clips follow your account to any device", "Endless has its own run-over card; press R twice to restart vs bots", "Quicker end screens"],
    "Fixes": ["Negative Hollow no longer freezes the screen", "Whitebeard's sea doesn't rise while paused"] } },
  { v: "1.14", d: "Dec 9, 2026", s: {
    "Domain clash": ["Key prompts instead of mashing"],
    "Awakenings": ["Awakening abilities with Blox Fruits-style effects", "Helpers with real models: Salamander's lion, Mikasa, Susanoo, Killua's yo-yo, Liebe"],
    "Other": ["Virtual Crisis Threat Gauge", "Event tokens carry over between weeks", "The Wall's returns always land in"] } },
  { v: "1.13", d: "Dec 8, 2026", s: { "Bots": ["Bots return smashes better, but never every time (Nightmare at most 80%)"] } },
  { v: "1.12", d: "Dec 7, 2026", s: {
    "Gameplay": ["Net rules apply half the time and are 50% weaker, so the shuttle can go down near the net", "Sandevistan's slow-down lasts the whole awakening"],
    "Security": ["Trades need your account", "Passwords need 8 characters"] } },
  { v: "1.11", d: "Dec 6, 2026", t: "Endless & Mahoraga", s: {
    "New": ["Endless mode vs Mahoraga: he adapts to your score and style, turns his wheel and opens his own domain", "Perona's Negative Hollow and Zoro's Nine Sword Style: Asura"],
    "Rally Pass": ["Redo the pass for tokens at tier 50", "Buy tiers in the Token Exchange", "Pass XP retuned"],
    "Other": ["Tactical Holograms Synchronization: a difficulty cleared on one boss opens on all", "Every match pays 1.5× Yen", "Faster loading", "Idea board poll"] } },
  { v: "1.10", d: "Dec 5, 2026", s: {
    "Awakenings": ["Wuthering Waves-style liberations: 10 choreographies with their own camera, set pieces and transformation weapons"],
    "Simulation": ["Animated key art, centre pieces (stopwatch, flip cards, boss grid, door path, hologram ring)", "Edgerunners events: Arasaka Tower and Fly Me to the Moon", "Finished events say Completed"],
    "Other": ["Illustrated technique icons", "Trails and titles in Loadout", "Bots handle net drops by difficulty", "Menus fit short windows"] } },
  { v: "1.9", d: "Dec 4, 2026", t: "Simulation", s: {
    "New": ["Simulation page: Virtual Crisis, Tactical Holograms, Thousand Gates, Endstate Matrix, Wasteland Rush, Tactical Simulacra, Stamp Campaign",
      "Edgerunners Rally Pass", "Trading", "Challenge tab and Boss Brawl", "Team domain clashes"],
    "Look": ["Toy UI skin", "New font", "Boss portraits", "The shuttle stays readable under glow"] } },
  { v: "1.8", d: "Dec 3, 2026", t: "Bosses & domains", s: {
    "New": ["Anime villain bosses with their own maps, models, weapons and first-win rewards", "Awakening domains and domain clashes", "Events page (check-in, Court Trials)",
      "The Wall", "Attack on Titan and Black Clover techniques", "Match replays"],
    "Other": ["Debuffs show as chips with a timer", "The Founding Titan joke boss"] } },
  { v: "1.7", d: "Dec 2, 2026", t: "Techniques", s: {
    "New": ["Techniques (Technique Scrolls) and awakenings (G) with cutscenes", "Fuse ranks, the Transcendent rarity, the pickleball paddle", "Ironclad boss and Nightmare bots", "Techniques guide"],
    "Online": ["Smoother sync, spectate as a ghost, public party list"], "Other": ["Faster loading"] } },
  { v: "1.6", d: "Dec 1, 2026", s: { "Accounts": ["Accounts with a password save your progress", "Change your username from the top bar"] } },
  { v: "1.5", d: "Nov 30, 2026", t: "Rally Pass", s: {
    "New": ["Daily and weekly missions and the Rally Pass (Free + Gold track)", "Usernames, public chat and in-game chat (/)", "First-person camera"],
    "Gameplay": ["Yen scales with difficulty and score", "No more camping at the net"] } },
  { v: "1.4", d: "Nov 29, 2026", s: { "Feel": ["Charge sparks, hitstop, PERFECT hits, rally streak dings, point celebrations"], "Gameplay": ["Steeper smashes, flat serves, pause vs bots, skip the summon animation"] } },
  { v: "1.3", d: "Nov 28, 2026", t: "Swerve", s: { "New": ["Rarer rackets sometimes swerve a shot toward the far sideline in a smooth curve"] } },
  { v: "1.2", d: "Nov 25, 2026", s: { "Look": ["Designer-toy characters", "Racket revamp", "Clubhouse-style menus"], "Gameplay": ["Easy, Normal, Hard and Expert bots", "Landing marker for smashes", "Quicker dash"] } },
  { v: "1.1", d: "Nov 24, 2026", s: { "Gameplay": ["Real difficulty levels, tap swings, returnable smashes, rebindable keys, rematch"], "Characters": ["Character creator with faces, sports outfits and accessories, fully animated"] } },
  { v: "1.0", d: "Nov 23, 2026", t: "Rally Riot", s: { "New": ["The first version: 1v1 vs a bot with spin shuttle physics", "Rackets with stats, summoning and loadout", "2v2 / 3v3 vs bots and online play with friends", "Yen and spins"] } },
];
const KEY = "rallyriot.seenUpd";
const live = () => UPD.map((u) => ({ ...u, s: Object.fromEntries(Object.entries(u.s).map(([k, v]) => [k, Array.isArray(v) ? v : v.when() ? v.l : null]).filter(([, l]) => l)) }));
export const updVersion = () => UPD[0].v;
export const updUnseen = () => acctGet(KEY, "") !== UPD[0].v;
export function openUpdateLog(onSeen) {
  acctSet(KEY, UPD[0].v); onSeen?.();
  const esc = (e) => { if (e.code === "Escape") close(); };
  const close = () => { el.remove(); removeEventListener("keydown", esc, true); };
  addEventListener("keydown", esc, true);
  const el = h("div", { class: "newspop updpop", onclick: (e) => { if (e.target === el) close(); } },
    h("div", { class: "updbox" },
      h("div", { class: "updhead" }, h("b", {}, "UPDATE LOG"), h("button", { class: "newsx", "aria-label": "Close", onclick: close }, "✕")),
      h("div", { class: "updlist" }, ...live().map((u, i) => h("div", { class: "updv" },
        h("div", { class: "updtop" }, h("b", {}, `v${u.v}${u.t ? " · " + u.t : ""}`, i === 0 ? h("span", { class: "updnew" }, "NEW") : null), h("small", {}, u.d)),
        ...Object.entries(u.s).flatMap(([k, l]) => [h("div", { class: "updh" }, k), h("ul", {}, ...l.map((x) => h("li", {}, x)))]))))));
  document.body.append(el);
}
