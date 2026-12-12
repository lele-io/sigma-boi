// Cosmetics (Rally Pass, Edgerunners season): shuttle trails (your shots leave this color) and name titles (shown under your
// name on the player card and the in-match name tags). Owned in p.cos = { trails: {id: 1}, titles: {id: 1}, trail, title }.
// Picked in Loadout → Trails / Titles. Ids are save keys (never rename).
import { profile } from "./save.js";

export const TRAILS = {
  nightcity: { name: "Night City Neon", color: "#fcee0a", text: "Your shots leave a yellow neon streak." },
  monowire: { name: "Monowire Arc", color: "#00f0ff", text: "Your shots leave Lucy's cyan wire glow." },
  sandy: { name: "Sandevistan Ghost", color: "#3dff8a", text: "Your shots leave a green afterimage trail." },
  braindance: { name: "Braindance", color: "#ff2d6e", text: "Your shots leave a hot pink recording trail." },
  trauma: { name: "Trauma Team", color: "#7fd8ff", text: "Your shots leave a clinical blue-white streak. Platinum coverage." },
  psycho: { name: "Cyberpsycho", color: "#ff1f3d", text: "Your shots leave a red glitching streak." },
  moon: { name: "To the Moon", color: "#e8ecff", text: "Your shots leave a pale moonlight trail." },
};
export const TITLES = {
  edgerunner: { name: "Edgerunner", color: "#fcee0a" },
  netrunner: { name: "Netrunner", color: "#00f0ff" },
  legend: { name: "Night City Legend", color: "#ff2d6e" },
  choom: { name: "Preem Choom", color: "#3dff8a" },
  psycho: { name: "Cyberpsycho", color: "#ff1f3d" },
  gonk: { name: "Gonk Survivor", color: "#ffb35a" },
  moon: { name: "See You on the Moon", color: "#e8ecff" },
  // personal titles (owner gives them to one player by name, `NAMED`): never in the Pass, hidden in the Loadout unless owned.
  // fx = animated look (style.css `.tfx-<fx>`) instead of one flat color
  laoshi: { name: "Lao Shi", color: "#ffd36b", fx: "laoshi", personal: true },
};
// username (lower case) -> personal titles that account gets (owner, 2026-12-11: Memehog = "Lao Shi")
const NAMED = { memehog: ["laoshi"] };
// gives a player their personal titles (called when the top bar draws: after boot, logins and renames); true if something new
export function grantNamed(p) {
  const ids = NAMED[String(p.name || "").trim().toLowerCase()] || [];
  let got = false;
  for (const id of ids) if (!p.cos?.titles?.[id]) { giveCos(p, "title", id); if (p.cos.title !== id) p.cos.title = id; got = true; }
  return got;
}
// class + style for a title chip: flashy titles get their fx class
export const titleCls = (T) => (T?.fx ? " tfx-" + T.fx : "");
export const cos = (p = profile()) => p.cos || { trails: {}, titles: {}, trail: "", title: "" };
export function giveCos(p, kind, id) {
  p.cos = p.cos || { trails: {}, titles: {}, trail: "", title: "" };
  const set = kind === "trail" ? p.cos.trails : p.cos.titles;
  const had = !!set[id]; set[id] = 1;
  if (kind === "trail" && !p.cos.trail) p.cos.trail = id;
  if (kind === "title" && !p.cos.title) p.cos.title = id;
  return !had;
}
export const trailColor = (p = profile()) => TRAILS[cos(p).trail]?.color || null;
export const titleOf = (p = profile()) => TITLES[cos(p).title] || null;
