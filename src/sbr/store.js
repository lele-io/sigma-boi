// What races remember: settings (Settings → Racing), personal bests per map and speed class (both in the account save), and the Time Trial ghost
// (on this device only: a few KB per map).
import { profile, update } from "../save.js";
import { gfx } from "../gfx.js";

export const RACE_DEF = { gfx: 1, calm: false, sfx: 0.8, music: 0.6, crowd: 0.6, cam: 0, format: "gp", cls: 1, level: 1, laps: 3, map: 0, bump: true };
export const raceSet = () => ({ ...RACE_DEF, ...(gfx().low || gfx().perf ? { gfx: 0 } : {}), ...(profile().settings?.race || {}) });
export const setRaceSet = (o) => update((p) => { (p.settings ||= {}).race = { ...(p.settings.race || {}), ...o }; });
// p.races["<map>:<class>"] = { lap, rally, sec: [3] } in seconds
export const recOf = (map, cls) => profile().races?.[`${map}:${cls}`] || {};
export function saveRec(map, cls, o) {
  const was = recOf(map, cls), out = {}; update((p) => { const R = ((p.races ||= {})[`${map}:${cls}`] ||= {}); for (const k of ["lap", "rally"]) if (o[k] && !(R[k] <= o[k])) { R[k] = Math.round(o[k] * 1000) / 1000; out[k] = true; } if (o.sec) R.sec = [0, 1, 2].map((i) => Math.min(R.sec?.[i] ?? 1e9, o.sec[i] ?? 1e9)).map((v) => (v < 1e9 ? Math.round(v * 1000) / 1000 : undefined)); }); return { ...out, was };
}
const GK = (m, c) => `rallyriot.ghost.${m}.${c}`;
export function loadGhost(m, c) { try { return JSON.parse(localStorage.getItem(GK(m, c)) || "null"); } catch (e) { return null; } }
export function saveGhost(m, c, g) { try { localStorage.setItem(GK(m, c), JSON.stringify(g)); } catch (e) { /* storage full: no ghost next time */ } }
