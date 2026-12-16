// Patch notes (owner, 2026-12-13: "patch notes for each session, like One in a Cupidium's update log"): one entry per day of work,
// not per push. Newest first. Title bar → Patch notes (red dot until you open the newest one; seen version in the account kv).
// Add today's entry at the top when a session ships something players can see. Sections hidden by `when` show up once it's true.
import { h } from "./ui.js";
import { acctGet, acctSet } from "./save.js";
import { jojoLive } from "./jojo/data.js";
import "./news.css";

// Oldest first: patch N = its place in this list (Patch 1 = the first day).
// t = title (list row), s = short lines (owner: no essays; the "At a glance" box), x = the detail shown in the side panel when a patch is
// picked (owner 2026-12-13, after WuWa's news page: list on the left, the picked patch in detail on the right). Player-facing only:
// NEVER dev.html / dev page changes. A section `{ when, l }` (in s or x) shows only once when() is true.
const UPD = [
  { d: "Nov 23", t: "Rally Riot", c: "#ff8a3d", s: { "New": ["1v1 vs bot, spin physics", "Rackets, summons, loadout", "2v2 / 3v3, online with friends"] },
    x: { "New": ["The first version: 1v1 against a bot, with a shuttle that flies with real drag and spin", "18 rackets in 6 rarities with their own stats; summon them with Spins and pick one in the Loadout",
      "2v2 and 3v3 against bots, and online play with friends through party codes", "Yen from every match, spent on Spins"] } },
  { d: "Nov 24", t: "Difficulty & characters", c: "#7fd8ff", s: { "New": ["Difficulty levels", "Rebindable keys", "Character creator"] },
    x: { "Gameplay": ["Real difficulty levels for bots", "Tap to swing, and smashes you can actually return", "Every key can be rebound", "Rematch button after online matches"],
      "Characters": ["Character creator with faces, sports outfits and accessories, fully animated"] } },
  { d: "Nov 25", t: "Designer toys", c: "#ffcf5c", s: { "New": ["Designer-toy characters", "Smash landing marker"], "Changed": ["Quicker dash"] },
    x: { "Look": ["Characters rebuilt as designer-toy figures", "Every racket remodelled", "Clubhouse-style menus"], "Gameplay": ["Easy, Normal, Hard and Expert bots", "A red ring shows where an enemy smash will land", "Dash is quicker"] } },
  { d: "Nov 28", t: "Swerve", c: "#5dff7a", s: { "New": ["Rare rackets can swerve shots"] },
    x: { "New": ["Rarer rackets sometimes swerve a shot: it curves smoothly toward the sideline farthest from the receiver", "Fusing a racket raises its swerve chance"] } },
  { d: "Nov 29", t: "Game feel", c: "#ff6b9a", s: { "New": ["Charge sparks, PERFECT hits, rally dings", "Pause vs bots"], "Changed": ["Steeper smashes, flat serves"] },
    x: { "Feel": ["Charge tiers spark from the racket", "Hitstop and a camera punch on big hits", "PERFECT hits on the sweet spot", "Rally streak dings that climb, and point celebrations"],
      "Gameplay": ["Smashes come down steeper", "Serves are flat drives", "Pause when you play against bots", "Skip the summon animation"] } },
  { d: "Nov 30", t: "Rally Pass", c: "#ffd84a", s: { "New": ["Rally Pass + missions", "Chat", "First-person camera"] },
    x: { "New": ["Daily and weekly missions", "The Rally Pass: a free track and a Gold track, claimed by hand", "Usernames, public chat, and in-game chat with /", "First-person camera (Settings)"],
      "Gameplay": ["Yen scales with difficulty and the score", "Camping at the net no longer works"] } },
  { d: "Dec 1", t: "Accounts", c: "#7fd8ff", s: { "New": ["Accounts"] },
    x: { "New": ["Accounts with a password keep your progress on any device", "Change your username from the top bar"] } },
  { d: "Dec 2", t: "Techniques", c: "#c77dff", s: { "New": ["Techniques + awakenings", "Fuse ranks", "Ironclad boss, Nightmare bots"], "Online": ["Spectate as a ghost", "Public parties"] },
    x: { "New": ["Techniques (summoned with Technique Scrolls, Q) and awakenings (G) with their own cutscenes", "Fuse duplicates into ranks R1–R5",
      "The Transcendent rarity and the pickleball paddle", "Ironclad, the first boss, and Nightmare bots", "A guide to every technique"],
      "Online": ["Smoother sync", "Spectate a party as a flying ghost", "A public party list"], "Other": ["Faster loading"] } },
  { d: "Dec 3", t: "Bosses & domains", c: "#ff4d4d", s: { "New": ["Anime villain bosses", "Domains + domain clashes", "The Wall", "Replays"] },
    x: { "New": ["Anime villain bosses, each with a home map, model, weapon and first-win rewards", "Awakenings open a domain; two enemy domains at once start a domain clash",
      "Events page: check-in and Court Trials", "The Wall: one endless rally", "Attack on Titan and Black Clover techniques", "Match replays"],
      "Other": ["Debuffs show as chips with a timer", "The Founding Titan joke boss"] } },
  { d: "Dec 4", t: "Simulation", c: "#5ad1ff", s: { "New": ["Simulation modes", "Edgerunners pass", "Trading", "Toy UI"] },
    x: { "New": ["The Simulation page: Virtual Crisis, Tactical Holograms, Thousand Gates, Endstate Matrix, Wasteland Rush, Tactical Simulacra and the Stamp Campaign",
      "The Edgerunners Rally Pass", "Trading rackets and techniques", "Challenge tab and Boss Brawl", "Team domain clashes"],
      "Look": ["Toy UI skin", "New font", "Boss portraits", "The shuttle stays readable under glow"] } },
  { d: "Dec 5", t: "Liberations", c: "#ff8a3d", s: { "New": ["Liberation cutscenes", "Arasaka Tower, Fly Me to the Moon", "Illustrated technique icons"] },
    x: { "Awakenings": ["Wuthering Waves-style liberation cutscenes: 10 choreographies with their own camera work, set pieces and transformation weapons"],
      "Simulation": ["Animated key art and a centre piece for every mode", "Edgerunners events: Arasaka Tower and Fly Me to the Moon", "Finished events say Completed"],
      "Other": ["Illustrated technique icons", "Trails and titles in the Loadout", "Bots handle net drops by difficulty", "Menus fit short windows"] } },
  { d: "Dec 6", t: "Endless & Mahoraga", c: "#f2d27a", s: { "New": ["Endless vs Mahoraga", "Perona, Zoro techniques", "Pass redo"], "Changed": ["Faster loading"] },
    x: { "New": ["Endless mode against Mahoraga: he adapts to your score and your style, turns his wheel and opens his own domain", "Perona's Negative Hollow and Zoro's Nine Sword Style: Asura"],
      "Rally Pass": ["Redo the pass for tokens at tier 50", "Buy tiers in the Token Exchange", "Pass XP retuned"],
      "Other": ["Tactical Holograms Synchronization: a difficulty cleared on one boss opens on all", "Every match pays 1.5× Yen", "Faster loading", "Idea board poll"] } },
  { d: "Dec 7", t: "Net rules", c: "#7fd8ff", s: { "Changed": ["Net rules weaker", "Sandevistan lasts the whole awakening"], "Security": ["Trades need your account"] },
    x: { "Gameplay": ["Net rules apply half the time and are 50% weaker, so the shuttle can go down near the net", "Sandevistan's slow-down lasts the whole awakening"],
      "Security": ["Trades need your account", "Passwords need 8 characters"] } },
  { d: "Dec 8", t: "Smarter bots", c: "#5dff7a", s: { "Changed": ["Bots return smashes better (never always)"] },
    x: { "Bots": ["Bots return smashes better, but never every time (Nightmare at most 80%)"] } },
  { d: "Dec 9", t: "Awakening abilities", c: "#ffcf5c", s: { "New": ["Awakening abilities + helpers (lion, Mikasa, Susanoo...)"], "Changed": ["Clash = key prompts"] },
    x: { "Awakenings": ["Every awakening gets its own ability, with Blox Fruits-style effects", "Helpers with real models: Salamander's lion, Mikasa, Susanoo, Killua's yo-yo, Liebe"],
      "Domain clash": ["Key prompts instead of mashing"], "Other": ["Virtual Crisis Threat Gauge", "Event tokens carry over between weeks", "The Wall's returns always land in"] } },
  { d: "Dec 10", t: "Settings & Zoro", c: "#5dff7a", s: { "New": ["Settings tabs, Ultra low graphics", "Zoro's Asura cutscene", "R twice = restart"], "Changed": ["Easier clash keys", "Clips follow your account"] },
    x: { "Domain clash": ["Press the W / A / S / D key shown, no timing; PERFECT streaks (×1.5, ×2) let you come back"],
      "Settings": ["Settings in tabs (Graphics, Camera, Controls, Interface, Account)", "Ultra low graphics for weak computers"],
      "Zoro": ["His awakening turns him into Asura, with a Purgatory Onigiri cutscene"],
      "Other": ["Log in / Create account page on your first visit", "Clips follow your account to any device", "Endless has its own run-over card; press R twice to restart vs bots", "Quicker end screens"],
      "Fixes": ["Negative Hollow no longer freezes the screen", "Whitebeard's sea doesn't rise while paused"] } },
  { d: "Dec 11", t: "Event Horizon", c: "#b48cff", s: { "New": ["Event Horizon (Singular racket)", "Sell R5 duplicates"], "Fixes": ["Less menu lag"] },
    x: { "New": ["Event Horizon: a Singular racket (1 in 137,500 on any spin) with every stat at 14 and a black hole that fires shots back", "Sell duplicates of R5 rackets in the Loadout"],
      "Gameplay": ["Fusing lifts every stat by R5", "Domain clash keys are bigger and easier to read", "Zoro's own Purgatory domain"],
      "Fixes": ["Less menu lag", "Thousand Gates never sends the Founding Titan", "Pass titles / trails / techniques missing from early claims are given back"] } },
  { d: "Dec 12", t: "Event Horizon ranks", c: "#b48cff", s: { "New": ["Event Horizon R2–R5 powers", "Racket vote"], "Changed": ["Shorter swing recovery", "Tilted pop-ups"] },
    x: { "Event Horizon": ["Every fuse rank adds a power: Tidal Lock (R2), Photon Sphere and Gravity Slingshot (R3), Time Dilation Field and Mass (R4), Galactic Core and the Schwarzschild Throne domain expansion (R5)",
      "Its own summon cutscene, and anime-style black hole and Tidal Lock effects"],
      "Gameplay": ["Holding jump keeps jumping", "Swing recovery is ~15% shorter", "Gravity Blade no longer drops the shuttle on your own side", "The Wall gets stronger at 1,500 and 2,000 shots, then every 1,000"],
      "Simulation": ["Results show Back · Next · Again; Next only goes to the next level, objective, leg or floor of the same mode", "Back on a hologram result returns to that boss"],
      "Look": ["Pop-ups (SMASH, SWERVE, RALLY...) land at a tilt and shake like crits", "Lucy's Monowire is orange-gold", "The leaderboard shows equipped titles"],
      "Other": ["Racket ranking vote on the title screen", "Camera zoom is remembered", "Votes, chat and seen pop-ups follow your account", "More pass XP from play", "Buy max for 10 spins / Lucky spins", "Clips show the Founding Titan's wall titans in sync"] } },
  { d: "Dec 13", t: "Battle passes", c: "#c77dff",
    s: { "New": ["Battle passes: replay old passes", "Patch notes", "Events → Pass events", "Stands poll"],
      "Changed": ["HUD: ability pills + Power/Dash row", "Clash: 1 random round", "Party loadout + Ready", "Fairer clash minigames", "Lucy's Monowire rework"],
      "JoJo season": { when: jojoLive, l: ["Pick your Stand in the party lobby", "JoJo Rally Pass", "Stands: Rush (Z), Duo (X), Guard", "Stands work online"] } },
    x: { "Rally Pass": ["Battle passes (Pass page): every season's pass in one place. After a season ends you can unlock its pass for 1,200 event tokens and keep playing it",
        "Your match XP also goes to the old pass you pick, and if you played that season you carry on from your tier"],
      "JoJo season": { when: jojoLive, l: ["The JoJo's Bizarre Adventure Rally Pass: Stands, ORA Rush, King Crimson, Gold Experience Requiem, Bites the Dust, Made in Heaven and more",
        "Stands (Loadout → Stands) fight next to you on top of your technique: Rush (Z), Duo (X) and an automatic Guard; each Stand only has the powers it has in the anime",
        "Stands work online: everyone sees your Stand and it saves shots in parties", "8 JoJo rackets up to the Stand Arrow, plus titles and shuttle trails"] },
      "Domain clash": ["A clash is now one round, and its game is picked at random: key prompts, button mash (Space / click), reaction time (press on GO; too early scores nothing) or slice (move your mouse through the shuttlecocks, no click needed, your cursor leaves a fading blade trail; shuttles are thrown up in arcs from the bottom and the sides; avoid the bombs)",
        "There are 4 clash games, and each one has the same 25% chance every clash (fully random)",
        "Slice: bots slice the same shuttlecocks you get and miss some, so cutting every shuttle without a bomb beats any bot",
        "Reaction time is best of 3 rounds: whoever reacts fastest (fewest ms) wins the round, and 2 rounds wins the clash (a tie in rounds goes to the faster average). Chips under GO show your time and theirs for every round",
        "Pressing before GO (or not pressing within 1.2 s) loses that round",
        "Slice: every round has at least 2 bombs (sometimes more)",
        "Reaction time bots react like people: about 265 ms on Nightmare (the average human) up to about 390 ms on Easy. Your time counts from when GO appears",
        "Slice: the 3D scene behind the shuttlecocks is blurred and darkened, with no glow, so every shuttle is easy to see. Bots cut 35% (Easy) to 65% (Nightmare) of the shuttles",
        "In mash, reaction and slice rounds a boss's domain no longer gets a bonus: only your skill counts. Nightmare bots mash a bit slower (8.5 presses a second)"],
      "Events": ["New Pass events tab on the Events page: every themed pass's events, this season's first; past passes' events stay playable as reruns", "Arasaka Tower and Fly Me to the Moon moved there from Simulation"],
      "Lucy's Monowire": ["No handle any more: a thin yellow-white wire leaves her hand from a glowing point", "It hangs in long loose loops, lashes out straight on every swing and snaps back",
        "While you're awakened a second wire comes out of your other hand", "With Quickhack equipped, a cyan hack spark runs down the wire on every hit"],
      "HUD": ["Technique, awakening and Event Horizon abilities sit in one row of small pills (READY or the seconds left), with Power and Dash on their own row under it",
        "Mass / Galactic Core and the Throne sit bottom right"],
      "Parties": ["Pick your racket and technique right in the party lobby (the same icon cards as the Loadout), and everyone can see what the others bring",
        "An ended party disappears from Active parties right away (it used to linger for up to a minute and a half)",
        "Closing the Party panel without pressing Leave now leaves the party too (empty parties used to stay listed)",
        "Ready button: the host can only start once everyone is Ready (changing your racket or technique un-readies you)"],
      "Other": ["Patch notes (this page)", "A new poll: should Stands be an addition to techniques or replace them?"] } },
  { d: "Dec 14", t: "Pass events in Simulation", c: "#ffcf5c", s: { "Changed": ["This pass's events are in Simulation", "Easier reaction clashes", "Court Trials reset each season", "Gold track: +25% XP, ¥10,000"], "New": ["Redo past passes"] },
    x: { "Simulation": ["This season's Rally Pass events now sit at the top of the Simulation page", "Events → Pass events only holds past passes' events (reruns)"],
      "Rally Pass": ["Past passes you unlocked can be redone at tier 50 for 1,000 tokens, like the current pass (Pass page or Token Exchange)",
        "Unlocking the Gold track now also gives +25% pass XP for the rest of the season (matches, missions, event steps, Simulation rewards)",
        "The Gold track now costs ¥10,000"],
      "Domain clash": ["Reaction time clashes are easier: bots now react at the average of every player's real reaction times, give or take 60 ms (Easy bots a bit slower)"],
      "Events": ["Court Trials now reset with each Rally Pass season instead of each month, and they were reset for this season"] } },
  { d: "Dec 15", t: "Cupidium", c: "#ff7cb5", s: { "New": ["Penny Pincher: 3x Yen racket", "Faster swing recovery", "Cupidium racket: 1 in 1,562,500", "Ability showcase video", "New Event Horizon cutscene", "Big pulls show in chat", "Loadout sections", "Titles show in chat", "One-click pass switching", "More Yen + tokens in the Rally Pass", "DMs on all your devices"], "Fixed": ["Flow icon is a soccer ball", "Court Trials rewards can be claimed", "Cutscenes on any graphics setting", "Smaller big-pull card in matches", "Close button for the in-match chat", "No more To Be Continued screen", "Pause after a domain clash shows the shuttle", "The Wall: net clips roll over", "The Wall never plays net shots", "Chat stays closed between matches", "DMs button in the in-match chat", "The Wall result shows the rally time", "Stand HUD shows passive cooldowns", "Awakening keeps your Q cooldown", "Double-click to equip in the Loadout"] },
    x: { "Cupidium": ["New racket, 1 in 1,562,500 on any racket summon, 17 in every stat, with its own cutscene",
        "R1 Rose Garden and Full Bloom (F): smashes plant thorn roses, then you burst them", "R2 Red String of Fate: shows where your next shot comes from, and you run there faster",
        "R3 Steal Your Heart (win points, take stats) and Thorned Kiss (E)", "R4 Heart Containers: PERFECT hits fill hearts; a heart returns a shot you can't reach and makes a rival Lovestruck (R1 and R4 swapped places)", "R5 Cupid's Arrow: streaks of 5, 10 and 20 PERFECTs"],
      "Summons": ["Event Horizon has a new, longer cutscene", "Pulling Event Horizon or Cupidium posts a big message in public chat"],
      "Loadout": ["Rackets and techniques are split into sections: spins, Rally Pass, bosses"],
      "Chat": ["Your equipped title shows next to your name in chat", "During a match the big-pull card in the chat log is smaller", "The in-match chat log has a close button (hold Alt to free the cursor and click it); it stays closed in later matches until you open it again", "A DMs button next to it opens your DMs"],
      "Rackets": ["Faster swing recovery: every racket is ready to swing again about a third sooner", "New Transcendent racket: Penny Pincher. Every stat is 1, but every match you play with it pays 3x Yen. Each fuse rank adds +1 to every stat and +1x Yen (7x at R5)", "Dink Dynasty Paddle at R5: 100% swerve chance"],
      "Fixes": ["Court Trials: the star milestone rewards (like the Lucky Spins) could not be claimed; the reward track is back and every milestone claims",
        "The old Event Horizon cutscene is gone: the new one (and Cupidium's) plays on every graphics setting, Ultra low included", "While a big-pull cutscene plays, the title screen behind it stops drawing, so the cutscene runs smoother"],
      "Techniques": ["Flow's icon is now a soccer ball", "Watch every Cupidium and Event Horizon power in slow motion: Techniques → Racket powers", "Own Cupidium or Event Horizon? A red dot on Techniques leads you to its powers until you have opened them; it comes back with every new copy"],
      "Stands": { when: jojoLive, l: ["Partners got a big upgrade: faster, longer reach, out for longer, back sooner, and they hit harder", "The World, King Crimson, Gold Experience Requiem and Whitesnake now replace your technique with their own, which recharges 25% faster. Every other Stand still sits next to your technique",
        "King Crimson: erasing time now also puts you where the shot comes down", "New awakenings: Epitaph (King Crimson) and Return to Zero (Requiem)", "Requiem and Whitesnake now work on the other team in online matches", "Stand pages list every move: the key, what it does and its cooldown"] },
      "JoJo techniques": { when: jojoLive, l: ["All nine JoJo Rally Pass techniques have their own icons"] },
      "JoJo events (Simulation)": { when: jojoLive, l: ["Steel Ball Run is a full racing mode now: nine stages from San Diego to New York against eleven riders", "Grand Prix laps, the nine-stage Full Race, and Time Trials against your own ghost, at three speeds and four rival levels", "Hold Space to drift for blue, orange and pink boosts; rocket starts, slipstream slingshots, ramp tricks, coins and item crates", "Podium, TV replay, personal records and a Races leaderboard; race volume and graphics are in Settings, Racing", "The mouse locks by itself when a race starts", "The race map is now drawn like the one in the manga, and the setup page explains every choice and shows how long a race takes", "Races run much faster on every graphics setting, and the replay cameras always have a clear view", "Races pay Yen and pass XP by place, plus extra for the fastest lap and a clean race; the first top 3 on each stage pays much more than before", "Steel Ball Run: one press of Q throws one Steel Ball (it kept throwing by itself after the first press), and the race now tells you what slowed you down: who hit you, or a log you tripped on", "Steel Ball Run: like in the anime, only Gyro throws Steel Balls now; the other rivals just ride", "Steel Ball Run: \"Click to lock the mouse\" works, and the mouse locks again by itself after Resume", "Steel Ball Run: logs now lie across the trail, where you trip on them (they were drawn turned sideways)", "Steel Ball Run: new speedometer with arrows that light up while you speed up, plus speed lines, hoof dust and a kick when you start to gallop", "\"The race could not load\" no longer happens when the game updates while you have it open", "Steel Ball Run: horse races across three stages, or all three as a Grand Prix. Gallop, jump logs, throw Steel Balls; top 3 pays", "Race friends: make a room on the Steel Ball Run page and share its code (for fun, no rewards)",
        "Stardust Crusade: beat Hol Horse, N'Doul and Vanilla Ice, then DIO in Cairo"] },
      "Rally Pass": ["Switch between passes with one click at the top of the Pass page", "More Yen on every tier, and event tokens on some tiers. Tiers you already claimed pay the difference by themselves"],
      "Quality of life": ["DMs show up on every device you log in to", "Esc presses Skip all while you summon"] } },
  { d: "Dec 16", t: "Steel Ball Run fixes", c: "#ffd23d", when: jojoLive, s: { "New": ["Collisions on / off setting", "Shove other riders", "Comeback items", "Grid from your last finish"], "Fixed": ["Shortcut death loop", "Riding through New York buildings", "Clearer hit messages"] },
    x: { "Racing": ["Collisions setting on the race setup page, in race rooms (the host picks) and in the pause menu. Off = riders pass through each other",
        "With collisions on, riding into another rider shoves them the way you were going",
        "Items are stronger the further back you are: longer carrot boosts and Spirit Gallops, longer storms, and hits that spin the rider longer and knock off more coins",
        "Your finishing place in the last race is your spot on the next starting grid (winner on pole), also between Full Race stages and in race rooms"],
      "Fixes": ["A shortcut in Michigan stopped counting halfway and dropped you back before it, over and over. Shortcuts keep counting until their far end, and a fall on one puts you back on it",
        "The grey New York buildings no longer stand on the course, and the ones beside it are solid",
        "Hit messages say what happened: \"Gyro spiked you!\", \"Hot Pants hit you with a Steel Ball!\", \"You trampled Sandman!\""] } },
].map((u, i) => ({ ...u, n: i + 1 })).reverse();   // shown newest first
const KEY = "rallyriot.seenUpd", VIEWED = "rallyriot.viewedUpd";
// the newest patch's id = number + how many lines it has (owner: lines added to today's patch later must light the red dot again)
const lines = (u) => Object.values(u.x).reduce((t, l) => t + l.length, 0) + Object.values(u.s).reduce((t, l) => t + l.length, 0);
const ver = () => { const u = live()[0]; return "p" + u.n + "." + lines(u); };
const vid = (u) => u.n + "." + lines(u);
const sect = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, Array.isArray(v) ? v : v.when() ? v.l : null]).filter(([, l]) => l));
const live = () => UPD.filter((u) => !u.when || u.when()).map((u) => ({ ...u, s: sect(u.s), x: sect(u.x || u.s) }));
export const updVersion = () => live()[0].n;
export const updUnseen = () => acctGet(KEY, "") !== ver();
// WuWa news page style (owner's ref): list of patches on the left (tag pill, title, date; the picked one has a gold underline),
// the picked patch in detail on the right (banner + "At a glance" + every section in full)
export function openUpdateLog(onSeen) {
  acctSet(KEY, ver()); onSeen?.();
  const esc = (e) => { if (e.code === "Escape") close(); };
  // NEW badge (owner): only on a patch you haven't finished viewing; leaving it (another patch or closing) marks it viewed
  const viewed = new Set(String(acctGet(VIEWED, "") || "").split(",").filter(Boolean));
  const leave = () => { const n = L[pick] && vid(L[pick]); if (n && !viewed.has(n)) { viewed.add(n); acctSet(VIEWED, [...viewed].join(",")); } };
  const close = () => { leave(); el.remove(); removeEventListener("keydown", esc, true); };
  addEventListener("keydown", esc, true);
  const L = live();
  let pick = 0;
  const list = h("div", { class: "pn-list" }), side = h("div", { class: "pn-side" });
  const draw = () => {
    list.innerHTML = "";
    list.append(...L.map((u, i) => h("button", { class: "pn-row" + (i === pick ? " on" : ""), onclick: () => { if (i !== pick) leave(); pick = i; draw(); } },
      h("span", { class: "pn-tag" }, `Patch ${u.n}`), h("b", {}, u.t || "Update", i === 0 && !viewed.has(vid(u)) ? h("span", { class: "updnew" }, "NEW") : null), h("small", {}, u.d))));
    const u = L[pick];
    side.innerHTML = "";
    side.style.setProperty("--pc", u.c || "#ffd98a");
    side.append(
      h("div", { class: "pn-banner" }, h("small", {}, `Patch ${u.n} · ${u.d}, 2026`), h("b", {}, u.t || "Update")),
      h("div", { class: "pn-glance" }, h("div", { class: "updh" }, "At a glance"),
        h("div", { class: "pn-chips" }, ...Object.values(u.s).flat().map((x) => h("span", {}, x)))),
      ...Object.entries(u.x).flatMap(([k, l]) => [h("div", { class: "updh" }, k), h("ul", {}, ...l.map((x) => h("li", {}, x)))]));
    side.scrollTop = 0;
  };
  const el = h("div", { class: "newspop updpop", onclick: (e) => { if (e.target === el) close(); } },
    h("div", { class: "pnbox" },
      h("div", { class: "updhead" }, h("b", {}, "PATCH NOTES"), h("button", { class: "newsx", "aria-label": "Close", onclick: close }, "✕")),
      h("div", { class: "pn-main" }, list, side)));
  draw();
  document.body.append(el);
}
