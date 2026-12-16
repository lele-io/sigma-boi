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
  { id: "kcrimson", name: "King Crimson", rarity: "epic", cd: 20, dur: 5, color: "#d9304a", text: "For 5 s: the next shot they hit at you has 0.6 s of its flight erased, and you are already standing where it comes down." },
  { id: "requiem", name: "Gold Experience Requiem", rarity: "legendary", cd: 24, dur: 0, color: "#ffd23d", text: "Their next smash never reaches its end: it becomes a slow, floaty lob (8 s)." },
  { id: "sticky", name: "Sticky Fingers", rarity: "rare", cd: 14, dur: 0, arm: true, color: "#5aa8ff", text: "Your next shot zips into a zipper and pops out at the back corner farthest from the receiver, 15% faster." },
  { id: "crazyd", name: "Crazy Diamond", rarity: "epic", cd: 18, dur: 0, color: "#ff8ad8", text: "Restores your next shot that hits the net this rally: it's fixed and goes over." },
  { id: "hierophant", name: "Hierophant Green", rarity: "epic", cd: 18, dur: 0, arm: true, color: "#3dff8a", text: "Your next shot flies with 3 emerald copies: guess which one is real." },
  { id: "stonefree", name: "Stone Free", rarity: "rare", cd: 16, dur: 6, color: "#5ad1ff", text: "For 6 s a string web on your side catches one shot about to land and fires it back." },
  { id: "btd", name: "Bites the Dust", rarity: "legendary", cd: 999, dur: 20, color: "#ff5a8a", text: "Once a match: for 20 s, a point you lose is erased and played again." },
  { id: "whitesnake", name: "Whitesnake", rarity: "epic", cd: 22, dur: 0, color: "#e6e6ff", text: "Steal their technique disc: they can't use a technique or awaken for 4 s." },
].map((s) => ({ ...s, pass: true }));   // pass exclusives: never in the Technique Scroll pool
export const JOJO_AWAKEN = {
  kcrimson: { name: "Epitaph", dur: 9, m: { move: 1.1, reach: 1.15 }, text: "You see every shot before it happens: each one they hit at you has its time erased, and you are already there." },
  requiem: { name: "Return to Zero", dur: 10, m: { move: 1.15, shot: 1.1 }, text: "Requiem is ready again every 3 s: their smashes never arrive. 15% faster, 10% more power." },
  whitesnake: { name: "Made in Heaven", dur: 9, m: {}, text: "Time accelerates: the shuttle and you run 1.5× faster, the other team doesn't keep up." } };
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

// Stands (Loadout → Stands). Each one only has the moves it has in the anime (`kit`):
//   rush  - Z: 3 s of barrage returns      guard - returns a smash by itself      zone - returns a low shot by itself in one court area
//   duo   - X: the Stand leaves you and plays next to you as a partner            range "close" - passive power + reach
//   tech  - the Stand takes the technique slot (owner 2026-12-15, a select few whose power IS the user's whole fight): Q uses the
//           Stand's own technique, recharging 25% faster; your normal technique stays home. Every other Stand is on top of it.
// What players read is standMoves() below, built from these same numbers.
// Models: `model` ids are uploaded on dev.html → Boss models (rips never go in the repo; local-bosses/<id>.glb in npm run dev).
export const ST = { GUARD_CD: 10, GUARD_R: 3.2, RUSH_CD: 16, RUSH_T: 3, DUO_CD: 16, DUO_T: 12, DUO_SPEED: 9, DUO_R: 2, DUO_POWER: 0.7, TECH_CD: 0.75 };
export const ZONE_CD = { barrier: 8, web: 12, flame: 10 };
export const ZONE_NAME = { barrier: "Emerald barrier", web: "String web", flame: "Flame Detector" };
export const STANDS = {
  star:       { name: "Star Platinum", user: "Jotaro", color: "#7a5cff", range: "close", model: "stand_star", cry: "ORA ORA ORA!", kit: ["rush", "guard", "range"] },
  world:      { name: "The World", user: "DIO", color: "#ffd23d", range: "close", cry: "MUDA MUDA MUDA!", model: "dio_stand", kit: ["rush", "guard", "range"], tech: "zawarudo" },
  crazyd:     { name: "Crazy Diamond", user: "Josuke", color: "#ff8ad8", range: "close", model: "stand_crazyd", cry: "DORARARA!", kit: ["rush", "guard", "range"], guardCd: 8 },
  gold:       { name: "Gold Experience", user: "Giorno", color: "#ffd23f", range: "close", model: "stand_gold", cry: "MUDA MUDA MUDA!", kit: ["rush", "duo", "range"], duoT: 14, duoAb: "life" },
  ger:        { name: "Gold Experience Requiem", user: "Giorno", color: "#ffe08a", range: "close", model: "stand_ger", cry: "MUDA MUDA MUDA!", kit: ["rush", "guard", "range"], guardSoft: true, guardCd: 7, tech: "requiem" },
  kcrimson:   { name: "King Crimson", user: "Diavolo", color: "#d9304a", range: "close", model: "stand_kcrimson", cry: "KING CRIMSON!", kit: ["guard", "range"], guardR: 4.4, tech: "kcrimson" },
  sticky:     { name: "Sticky Fingers", user: "Bucciarati", color: "#5aa8ff", range: "close", model: "stand_sticky", cry: "ARI ARI ARI ARRIVEDERCI!", kit: ["rush", "range"] },
  chariot:    { name: "Silver Chariot", user: "Polnareff", color: "#d6dbe3", range: "close", model: "stand_chariot", cry: "HORAHORAHORA!", kit: ["rush", "duo", "range"], rushT: 4.5, duoT: 8, duoMax: 5.5, duoSpeed: 12, duoAb: "rapier" },
  hiero:      { name: "Hierophant Green", user: "Kakyoin", color: "#3dff8a", range: "long", model: "stand_hiero", cry: "EMERALD SPLASH!", kit: ["duo", "range"], zone: "barrier", duoAb: "emerald" },
  stonefree:  { name: "Stone Free", user: "Jolyne", color: "#5ad1ff", range: "close", model: "stand_stonefree", cry: "ORA ORA ORA!", kit: ["duo", "guard", "range"], zone: "web", duoAb: "string" },
  magician:   { name: "Magician's Red", user: "Avdol", color: "#ff5a2a", range: "close", cry: "CROSSFIRE HURRICANE!", model: "stand_magician", kit: ["guard", "range"], zone: "flame" },
  kq:         { name: "Killer Queen", user: "Kira", color: "#ff8ad8", range: "auto", model: "stand_kq", cry: "SHEER HEART ATTACK!", kit: ["duo", "range"], duoAb: "bomb", duoAuto: true, duoT: 14, duoSpeed: 8.5 },
  whitesnake: { name: "Whitesnake", user: "Pucci", color: "#e6e6ff", range: "long", model: "stand_whitesnake", cry: "WHITESNAKE!", kit: ["duo", "range"], duoAb: "disc", tech: "whitesnake" },
};
const KIT_NAME = { rush: "Barrage", duo: "Partner", guard: "Smash guard" };
export const kitText = (S) => [S.tech && "Own technique", ...S.kit.map((k) => KIT_NAME[k]), S.zone && ZONE_NAME[S.zone]].filter(Boolean).join(" · ");
const DUO_TEXT = { life: "Its returns slow the receiver for 0.6 s.", rapier: "It stays close to you, but is the fastest partner and hits harder.", emerald: "", string: "Its returns tie the receiver down for 0.6 s.",
  bomb: "It chases every shot on its own, and its returns explode: the receiver is slowed for 0.4 s.", disc: "Its returns block the receiver's technique for 2 s." };
const ZONE_TEXT = { barrier: "Returns a low shot right as it crosses the net.", web: "Returns a shot about to land at the back of your court.", flame: "Returns a low shot about to land anywhere in your court." };
// what a Stand does, one plain line per move: [{ act, name, text, cd }]; act = the keybind that fires it, "" = happens by itself
export function standMoves(id, skill) {
  const S = STANDS[id], o = []; if (!S) return o;
  const K = S.tech && skill?.[S.tech];
  if (K) o.push({ act: "skill", name: K.name, text: K.text, cd: Math.round(K.cd * ST.TECH_CD), tech: true });
  if (S.kit.includes("rush")) o.push({ act: "standRush", name: KIT_NAME.rush, text: `For ${S.rushT || ST.RUSH_T} s, every shot you hit is 25% faster and stuns the receiver for a moment.`, cd: ST.RUSH_CD });
  if (S.kit.includes("duo")) o.push({ act: "standDuo", name: KIT_NAME.duo, text: `Your Stand steps out for up to ${S.duoT || ST.DUO_T} s and returns the shots you don't reach (each return uses 1 s). ${DUO_TEXT[S.duoAb] || ""}`.trim(), cd: ST.DUO_CD });
  if (S.kit.includes("guard")) o.push({ act: "", name: KIT_NAME.guard, text: `Returns a smash that comes down within ${S.guardR || ST.GUARD_R} m of you${S.guardSoft ? ", as a soft lob" : ""}.`, cd: S.guardCd || ST.GUARD_CD });
  if (S.zone) o.push({ act: "", name: ZONE_NAME[S.zone], text: ZONE_TEXT[S.zone], cd: ZONE_CD[S.zone] });
  if (S.range === "close") o.push({ act: "", name: "Close range", text: "6% more shot power, 5% more reach. Always on.", cd: 0 });
  return o;
}
// the technique an equipped Stand forces on you ("" = it leaves the slot alone), and the technique you really play with
export const standTech = (p) => (jojoLive() && p.stand && p.stands?.[p.stand] && STANDS[p.stand]?.tech) || "";
export const mySkill = (p) => standTech(p) || p.skill || "";
// picking a technique puts a technique Stand away (they share the slot)
export const equipSkill = (p, id) => { p.skill = id; if (id && standTech(p)) p.stand = null; };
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
