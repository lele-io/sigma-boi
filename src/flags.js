// Game switches set on dev.html (relay GET /flags, dev-signed POST). Cached in localStorage so the menus are right before the
// fetch returns; applied to the boss list (bosses.js BOSS_OFF) and the UI style. `founder` = Founding Titan on (default off, no switch
// on dev.html any more), `toyui` = the sprite-sheet UI skin.
import { RELAY_URL } from "./net.js";
import { BOSS_OFF } from "./bosses.js";
import { setCupi } from "./release.js";

const KEY = "rallyriot.flags";
// live switches read by game code; awforms = awakening transformations (aw_<technique> models), on unless dev.html turns them off
// simart = Simulation key art images (modes.js keyArt), on unless dev.html turns them off
export const FLAGS = { awforms: true, simart: true, upd_aw: true, upd_aw_vfx: true, upd_aw_dom: true, upd_aw_oth: true };
// Update switches (dev.html → Updates; relay keys are [a-z_] only): `upd_aw` = the 2026-12-09 "awakening abilities" update as a
// whole, with sub-switches upd_aw_vfx (Blox Fruits-style VFX + Race V4 awakening look), upd_aw_dom (awakening abilities + their
// cutscene set pieces), upd_aw_oth (the rest: Conqueror's Haki Q storm, Phantom Shot shadow). Off = the game as it was before
// that update. All on unless dev.html turns them off. upd("vfx") / upd("dom") / upd("oth").
export const upd = (k) => FLAGS.upd_aw && FLAGS["upd_aw_" + k];
export const UPDATES = [{ id: "upd_aw", name: "Awakening abilities update (2026-12-09)", subs: [["upd_aw_vfx", "VFX", "Blox Fruits-style bursts / slashes / rings, Race V4 awakening look (white flash, glow outline, light ribbons, pulsing vignette)"], ["upd_aw_dom", "Domain stuff", "every awakening's new ability (helpers, court effects, shot tricks) + its cutscene set piece"], ["upd_aw_oth", "Other stuff", "Conqueror's Haki Q: red-black lightning storm; Phantom Shot: its shadow stays visible"]] }];
const OPTIONAL = ["founder"];   // bosses that are off unless their flag is true
function apply(f) {
  for (const id of OPTIONAL) { if (f && f[id]) BOSS_OFF.delete(id); else BOSS_OFF.add(id); }
  // UI style (dev.html → Game switches): toyui = the sprite-sheet look (style.css "skin-toy"), else the classic buttons
  document.documentElement.classList.toggle("skin-toy", !!(f && f.toyui));
  FLAGS.awforms = !(f && f.awforms === false);
  FLAGS.simart = !(f && f.simart === false);
  FLAGS.ts_off = !!(f && f.ts_off);   // dev.html → Game switches → Bot check (Turnstile on account creation) off
  setCupi(!!(f && f.upd_cupi));   // release.js: off until the owner presses Release on dev.html
  for (const k of ["upd_aw", "upd_aw_vfx", "upd_aw_dom", "upd_aw_oth"]) FLAGS[k] = !(f && f[k] === false);
}
try { apply(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* bad cache: defaults */ }
export async function loadFlags() {
  try {
    const r = await fetch(RELAY_URL + "/flags", { cache: "no-store" });
    if (!r.ok) return;
    const f = await r.json();
    localStorage.setItem(KEY, JSON.stringify(f)); apply(f);
  } catch (e) { /* relay down: keep the cached switches */ }
}
