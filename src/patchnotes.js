// Patch notes (owner, 2026-12-13: "patch notes for each session, like One in a Cupidium's update log"): one entry per day of work,
// not per push. Newest first. Title bar → Patch notes (red dot until you open the newest one; seen version in the account kv).
// Add today's entry at the top when a session ships something players can see. Sections hidden by `when` show up once it's true.
import { h } from "./ui.js";
import { acctGet, acctSet } from "./save.js";
import { jojoLive } from "./jojo/data.js";
import "./news.css";

// Oldest first: patch N = its place in this list (Patch 1 = the first day). Keep lines SHORT (owner: no essays).
const UPD = [
  { d: "Nov 23", t: "Rally Riot", s: { "New": ["1v1 vs bot, spin physics", "Rackets, summons, loadout", "2v2 / 3v3, online with friends"] } },
  { d: "Nov 24", s: { "New": ["Difficulty levels", "Rebindable keys", "Character creator"] } },
  { d: "Nov 25", s: { "New": ["Designer-toy characters", "Smash landing marker"], "Changed": ["Quicker dash"] } },
  { d: "Nov 28", t: "Swerve", s: { "New": ["Rare rackets can swerve shots"] } },
  { d: "Nov 29", s: { "New": ["Charge sparks, PERFECT hits, rally dings", "Pause vs bots"], "Changed": ["Steeper smashes, flat serves"] } },
  { d: "Nov 30", t: "Rally Pass", s: { "New": ["Rally Pass + missions", "Chat", "First-person camera"] } },
  { d: "Dec 1", s: { "New": ["Accounts"] } },
  { d: "Dec 2", t: "Techniques", s: { "New": ["Techniques + awakenings", "Fuse ranks", "Ironclad boss, Nightmare bots"], "Online": ["Spectate as a ghost", "Public parties"] } },
  { d: "Dec 3", t: "Bosses", s: { "New": ["Anime villain bosses", "Domains + domain clashes", "The Wall", "Replays"] } },
  { d: "Dec 4", t: "Simulation", s: { "New": ["Simulation modes", "Edgerunners pass", "Trading", "Toy UI"] } },
  { d: "Dec 5", s: { "New": ["Liberation cutscenes", "Arasaka Tower, Fly Me to the Moon", "Illustrated technique icons"] } },
  { d: "Dec 6", t: "Endless", s: { "New": ["Endless vs Mahoraga", "Perona, Zoro techniques", "Pass redo"], "Changed": ["Faster loading"] } },
  { d: "Dec 7", s: { "Changed": ["Net rules weaker", "Sandevistan lasts the whole awakening"], "Security": ["Trades need your account"] } },
  { d: "Dec 8", s: { "Changed": ["Bots return smashes better (never always)"] } },
  { d: "Dec 9", s: { "New": ["Awakening abilities + helpers (lion, Mikasa, Susanoo...)"], "Changed": ["Clash = key prompts"] } },
  { d: "Dec 10", s: { "New": ["Settings tabs, Ultra low graphics", "Zoro's Asura cutscene", "R twice = restart"], "Changed": ["Easier clash keys", "Clips follow your account"] } },
  { d: "Dec 11", t: "Event Horizon", s: { "New": ["Event Horizon (Singular racket)", "Sell R5 duplicates"], "Fixes": ["Less menu lag"] } },
  { d: "Dec 12", s: { "New": ["Event Horizon R2–R5 powers", "Racket vote"], "Changed": ["Shorter swing recovery", "Tilted pop-ups"] } },
  { d: "Dec 13", t: "Battle passes", s: {
    "New": ["Battle passes: replay old passes", "Patch notes"],
    "Changed": ["HUD: ability pills + Power/Dash row", "Clash: 1 random round (keys, mash, reaction, slice)"],
    "JoJo season": { when: jojoLive, l: ["JoJo Rally Pass", "Stands: Rush (Z), Duo (X), Guard", "Stands work online", "Edgerunners events gone till their season"] } } },
].map((u, i) => ({ ...u, n: i + 1 })).reverse();   // shown newest first
const KEY = "rallyriot.seenUpd";
const ver = () => "p" + UPD[0].n;
const live = () => UPD.map((u) => ({ ...u, s: Object.fromEntries(Object.entries(u.s).map(([k, v]) => [k, Array.isArray(v) ? v : v.when() ? v.l : null]).filter(([, l]) => l)) }));
export const updVersion = () => UPD[0].n;
export const updUnseen = () => acctGet(KEY, "") !== ver();
export function openUpdateLog(onSeen) {
  acctSet(KEY, ver()); onSeen?.();
  const esc = (e) => { if (e.code === "Escape") close(); };
  const close = () => { el.remove(); removeEventListener("keydown", esc, true); };
  addEventListener("keydown", esc, true);
  const el = h("div", { class: "newspop updpop", onclick: (e) => { if (e.target === el) close(); } },
    h("div", { class: "updbox" },
      h("div", { class: "updhead" }, h("b", {}, "PATCH NOTES"), h("button", { class: "newsx", "aria-label": "Close", onclick: close }, "✕")),
      h("div", { class: "updlist" }, ...live().map((u, i) => h("div", { class: "updv" },
        h("div", { class: "updtop" }, h("b", {}, `Patch ${u.n}${u.t ? " · " + u.t : ""}`, i === 0 ? h("span", { class: "updnew" }, "NEW") : null), h("small", {}, u.d)),
        ...Object.entries(u.s).flatMap(([k, l]) => [h("div", { class: "updh" }, k), h("ul", {}, ...l.map((x) => h("li", {}, x)))]))))));
  document.body.append(el);
}
