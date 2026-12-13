// JoJo's Bizarre Adventure Rally Pass (owner, 2026-12-12): built in the lab first, now shipped with the game but switched off until
// JOJO_START (Monday 2026-12-14 00:00 local time = the first day of Rally Pass season S1486, when the Edgerunners pass ends).
// Before that nothing of it exists in the running game (no techniques / rackets / titles / trails / Stands / pass track); an open tab
// turns it on by itself at that moment (jojo/index.js). This file is plain data: dev.html imports it for the Stand model ids.
export const JOJO_START = new Date(2026, 11, 14, 0, 0, 0);
// dev only: localStorage "rallyriot.jojo" = "1" turns it on early (npm run dev), the lab page always has it on
export const jojoForced = () => { try { return !!globalThis.__RR_LAB || (!!import.meta.env?.DEV && localStorage.getItem("rallyriot.jojo") === "1"); } catch (e) { return false; } };
export const jojoLive = (now = Date.now()) => now >= JOJO_START.getTime() || jojoForced();

export const JOJO_SKILLS = [
  { id: "ora", name: "ORA Rush", rarity: "rare", cd: 14, dur: 0, arm: true, color: "#7a5cff", text: "Your next return is a barrage: 25% faster and it swerves away from the receiver." },
  { id: "kcrimson", name: "King Crimson", rarity: "epic", cd: 20, dur: 5, color: "#d9304a", text: "For 5 s, the next shot they hit at you skips 0.6 s of its flight: time is erased and only you saw where it goes." },
  { id: "requiem", name: "Gold Experience Requiem", rarity: "legendary", cd: 24, dur: 0, color: "#ffd23d", text: "Their next smash never reaches its end: it becomes a slow, floaty lob (8 s)." },
  { id: "sticky", name: "Sticky Fingers", rarity: "rare", cd: 14, dur: 0, arm: true, color: "#5aa8ff", text: "Your next shot zips into a zipper and pops out at the back corner farthest from the receiver, 15% faster." },
  { id: "crazyd", name: "Crazy Diamond", rarity: "epic", cd: 18, dur: 0, color: "#ff8ad8", text: "Restores your next shot that hits the net this rally: it's fixed and goes over." },
  { id: "hierophant", name: "Hierophant Green", rarity: "epic", cd: 18, dur: 0, arm: true, color: "#3dff8a", text: "Your next shot flies with 3 emerald copies: guess which one is real." },
  { id: "stonefree", name: "Stone Free", rarity: "rare", cd: 16, dur: 6, color: "#5ad1ff", text: "For 6 s a string web on your side catches one shot about to land and fires it back." },
  { id: "btd", name: "Bites the Dust", rarity: "legendary", cd: 999, dur: 20, color: "#ff5a8a", text: "Once a match: for 20 s, a point you lose is erased and played again." },
  { id: "whitesnake", name: "Whitesnake", rarity: "epic", cd: 22, dur: 0, color: "#e6e6ff", text: "Steal their technique disc: they can't use a technique or awaken for 4 s." },
].map((s) => ({ ...s, pass: true }));   // pass exclusives: never in the Technique Scroll pool
export const JOJO_AWAKEN = { whitesnake: { name: "Made in Heaven", dur: 9, m: {}, text: "Time accelerates: the shuttle and you run 1.5× faster, the other team doesn't keep up." } };
// [id, name, rarity, frame, accent, stats (movement dash jump power speed reach spin), blurb]
export const JOJO_RACKETS = [
  ["arrow", "Stand Arrow", "transcendent", "#e8c060", "#ff6a3d", [11, 10, 10, 10, 11, 10, 10], "The arrow chooses who is worthy."],
  ["stonemask", "Stone Mask", "mythical", "#b8a68a", "#c8102e", [9, 9, 10, 11, 9, 9, 9], "I reject my humanity."],
  ["roadroller", "Road Roller", "mythical", "#e8c832", "#3a3a3a", [7, 7, 9, 13, 9, 9, 8], "ROAD ROLLER DA!"],
  ["clackers", "Clacker Volley", "legendary", "#6b4a2f", "#ffd23d", [9, 9, 8, 9, 10, 8, 10], "Hamon flows through the steel balls."],
  ["chariot", "Silver Chariot", "legendary", "#d6dbe3", "#8fd3ff", [9, 10, 8, 8, 11, 9, 8], "A rapier that never misses its thrust."],
  ["zipper", "Zipper Frame", "epic", "#2c4f9a", "#ffd23d", [8, 9, 8, 8, 9, 8, 8], "Unzip the court."],
  ["disc", "Whitesnake Disc", "epic", "#e6e6ff", "#7a5cff", [8, 8, 8, 9, 8, 9, 8], "Memories and Stands, on a disc."],
  ["bomb", "Killer Queen", "legendary", "#ff8ad8", "#5a2a6a", [8, 8, 9, 10, 9, 8, 9], "Daisan no bakudan: Bites the Dust."],
];
export const JOJO_TITLES = { yare: ["Yare Yare Daze", "#7a5cff"], ora: ["ORA ORA ORA", "#5a8aff"], muda: ["MUDA MUDA MUDA", "#ffd23d"], nigerun: ["Nigerundayo!", "#ff9a3d"],
  arrive: ["Arrivederci", "#5aa8ff"], nextline: ["Your next line is…", "#3dff8a"], dream: ["I have a dream", "#ffd23d"], gogo: ["ゴゴゴゴ", "#c77dff"] };
export const JOJO_TRAILS = { emerald: ["Emerald Splash", "#3dff8a"], hamon: ["Hamon Ripple", "#ffd23d"], ladybug: ["Ladybug", "#ff3d5a"], kq: ["Killer Queen Spark", "#ff8ad8"], diamond: ["Crazy Diamond", "#ff9de6"], gogo: ["ゴゴゴ", "#9a5cff"] };

// Stands: you keep your technique AND fight with a Stand (Loadout → Stands). Four kinds of Stand power, and each Stand only gets the
// ones it has in the anime:
//   duo   - X: the Stand leaves you and plays on your side as a second player with its own ability (stamina; back inside you when it runs out)
//   guard - passive: the Stand jumps out and returns one smash per cooldown
//   rush  - Z: 3 s of barrage returns (ORA / MUDA / DORA / ARI...): every return 25% faster + the receiver is staggered
//   range - close-range Stands: +6% shot power and +5% reach; long-range ones get a court zone
// Models: `model` ids are uploaded on dev.html → Boss models (rips never go in the repo; local-bosses/<id>.glb in npm run dev).
export const STANDS = {
  star:       { name: "Star Platinum", user: "Jotaro", color: "#7a5cff", range: "close", model: "stand_star", cry: "ORA ORA ORA!", kit: ["rush", "guard", "range"],
                lore: "Close range, power A, precision A: the barrage and the guard that never lets Jotaro get hit." },
  world:      { name: "The World", user: "DIO", color: "#ffd23d", range: "close", cry: "MUDA MUDA MUDA!", model: "dio_stand", kit: ["rush", "guard", "range"],
                lore: "Close range: MUDA barrage, and it steps in front of DIO." },
  crazyd:     { name: "Crazy Diamond", user: "Josuke", color: "#ff8ad8", range: "close", model: "stand_crazyd", cry: "DORARARA!", kit: ["rush", "guard", "range"],
                lore: "Close range: DORA barrage; restores what breaks (its guard save comes back faster).", guardCd: 8 },
  gold:       { name: "Gold Experience", user: "Giorno", color: "#ffd23f", range: "close", model: "stand_gold", cry: "MUDA MUDA MUDA!", kit: ["rush", "duo", "range"],
                lore: "Gives life: a shot it touches becomes a creature that acts on its own (Duo: a frog / snake guards your court for 12 s). A creature's return overloads the receiver's senses: their body moves slowly for 0.6 s.",
                duoT: 12, duoAb: "life" },
  ger:        { name: "Gold Experience Requiem", user: "Giorno", color: "#ffe08a", range: "close", model: "stand_ger", cry: "MUDA MUDA MUDA!", kit: ["rush", "guard", "range"],
                lore: "Return to Zero: a smash at Giorno never reaches its end. Its guard sends it back as a soft, harmless lob.", guardSoft: true, guardCd: 7 },
  kcrimson:   { name: "King Crimson", user: "Diavolo", color: "#d9304a", range: "close", model: "stand_kcrimson", cry: "KING CRIMSON!", kit: ["guard", "range"],
                lore: "Epitaph sees the smash before it happens: a guard that reaches much farther. Not a barrage Stand.", guardR: 4.4 },
  sticky:     { name: "Sticky Fingers", user: "Bucciarati", color: "#5aa8ff", range: "close", model: "stand_sticky", cry: "ARI ARI ARI ARRIVEDERCI!", kit: ["rush", "range"],
                lore: "Close range ARI barrage. It zips, it doesn't stand guard." },
  chariot:    { name: "Silver Chariot", user: "Polnareff", color: "#d6dbe3", range: "close", model: "stand_chariot", cry: "HORAHORAHORA!", kit: ["rush", "duo", "range"],
                lore: "Armor off: the fastest rapier flurry (rush lasts 4.5 s). Duo: armor off, it darts out up to 4 m from Polnareff (short range, very fast, 6 s) and its rapier returns fly 15% faster.",
                rushT: 4.5, duoT: 6, duoMax: 4, duoSpeed: 9, duoAb: "rapier" },
  hiero:      { name: "Hierophant Green", user: "Kakyoin", color: "#3dff8a", range: "long", model: "stand_hiero", cry: "EMERALD SPLASH!", kit: ["duo", "range"],
                lore: "Long range: it plays far from Kakyoin (Duo) and spreads the 20 m Emerald Splash barrier over the net.", zone: "barrier", duoAb: "emerald" },
  stonefree:  { name: "Stone Free", user: "Jolyne", color: "#5ad1ff", range: "close", model: "stand_stonefree", cry: "ORA ORA ORA!", kit: ["duo", "guard", "range"],
                lore: "String Stand: Jolyne unravels it into string that travels far (Duo: its returns tie the receiver down), it guards her and spins a web over her back court.", zone: "web", duoAb: "string" },
  magician:   { name: "Magician's Red", user: "Avdol", color: "#ff5a2a", range: "close", cry: "CROSSFIRE HURRICANE!", model: "stand_magician", kit: ["guard", "range"],
                lore: "Red Bind catches a smash; the Flame Detector (a ring of flames over Avdol's whole court) burns back one low shot every 10 s.", zone: "flame" },
  kq:         { name: "Killer Queen", user: "Kira", color: "#ff8ad8", range: "auto", model: "stand_kq", cry: "SHEER HEART ATTACK!", kit: ["duo", "range"],
                lore: "Sheer Heart Attack is AUTOMATIC: Kira lets it go and it hunts the shuttle on its own. Its returns explode.", duoAb: "bomb", duoAuto: true, duoT: 14 },
  whitesnake: { name: "Whitesnake", user: "Pucci", color: "#e6e6ff", range: "long", model: "stand_whitesnake", cry: "WHITESNAKE!", kit: ["duo", "range"],
                lore: "Long range: it acts away from Pucci (Duo); every return it makes steals a disc (no technique for 2 s).", duoAb: "disc" },
};
const KIT_NAME = { duo: "Duo", guard: "Guard", rush: "Rush", range: "Range" };
export const kitText = (S) => S.kit.map((k) => k === "range" ? (S.range === "close" ? "Close range" : S.range === "auto" ? "Automatic" : "Long range") : KIT_NAME[k]).join(" · ");
// the Stand models dev.html can upload (relay /bmodel/<id>); dio_stand is DIO's boss Stand and already on the list
export const STAND_MODEL_IDS = [...new Set(Object.values(STANDS).map((S) => S.model).filter((id) => id.startsWith("stand_")))];

// the JoJo season's pass track (reward objects as pass.js grants them; tiers not listed get the usual spins / Yen)
export const JOJO_FREE = { 5: { title: "jj_yare" }, 8: { stand: "sticky" }, 10: { skill: "ora" }, 13: { trail: "jj_hamon" }, 15: { racket: "zipper" }, 18: { stand: "magician" },
  20: { title: "jj_arrive" }, 23: { stand: "hiero" }, 25: { skill: "sticky" }, 28: { trail: "jj_ladybug" }, 30: { stand: "crazyd" }, 33: { skill: "stonefree" },
  35: { title: "jj_nigerun" }, 38: { stand: "stonefree" }, 40: { racket: "clackers" }, 43: { stand: "chariot" }, 45: { stand: "gold" }, 50: { stand: "star" } };
export const JOJO_GOLD = { 3: { title: "jj_muda" }, 6: { skill: "hierophant" }, 9: { trail: "jj_emerald" }, 12: { racket: "disc" }, 15: { skill: "crazyd" }, 18: { title: "jj_nextline" },
  21: { skill: "kcrimson" }, 24: { racket: "chariot" }, 26: { stand: "kq" }, 27: { trail: "jj_kq" }, 29: { stand: "whitesnake" }, 30: { skill: "whitesnake" }, 32: { stand: "kcrimson" },
  33: { racket: "bomb" }, 36: { title: "jj_dream" }, 38: { trail: "jj_diamond" }, 40: { skill: "requiem" }, 41: { stand: "ger" }, 42: { racket: "stonemask" }, 44: { title: "jj_gogo" },
  46: { stand: "world" }, 47: { racket: "roadroller" }, 48: { trail: "jj_gogo" }, 49: { skill: "btd" }, 50: { racket: "arrow", lucky: 3, spins: 5, scrolls: 3 } };
