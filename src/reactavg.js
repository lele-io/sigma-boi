// Reaction-time clash bots (owner 2026-12-14: "bots are too hard"): every valid reaction press players make is sent to the relay
// (/rt), which keeps the average over all players (one device = one vote). Bots react at that average ± RT_VAR (uniform), slower tiers
// a bit later still. Your own presses are also kept on this device (last 30), so the average works offline / before the relay answers.
import { RELAY_URL } from "./net.js";
import { profile } from "./save.js";

const KEY = "rallyriot.rt", RT_DEFAULT = 0.3, RT_VAR = 0.06;
const local = (() => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } })();
local.mine ||= [];
let fetched = false;
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(local)); } catch (e) {} };
const ok = (x) => typeof x === "number" && x >= 0.1 && x <= 1.2;

// the average players react at (s): the relay's all-player average, else your own presses, else 0.30
export function rtAvg() {
  if (ok(local.avg)) return local.avg;
  const m = local.mine.filter(ok); return m.length >= 3 ? m.reduce((t, x) => t + x, 0) / m.length : RT_DEFAULT;
}
export function rtRefresh() {
  if (fetched) return; fetched = true;
  fetch(RELAY_URL + "/rt", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && ok(j.avg)) { local.avg = j.avg; keep(); } }).catch(() => {});
}
// one clash's valid presses (seconds) from the local player
export function rtRecord(v) {
  v = (v || []).filter(ok); if (!v.length) return;
  local.mine = [...local.mine, ...v].slice(-30); keep();
  fetch(RELAY_URL + "/rt", { method: "POST", body: JSON.stringify({ i: profile().id, v }) }).then((r) => (r.ok ? r.json() : null))
    .then((j) => { if (j && ok(j.avg)) { local.avg = j.avg; keep(); } }).catch(() => {});
}
// a bot's reaction time: the players' average ± RT_VAR; lower tiers add up to +70 ms (Easy) on top, Nightmare (1.0) = the average
export function rtBot(lv) {
  return Math.max(0.12, rtAvg() + (1 - Math.min(1, lv)) * 0.0875 + (Math.random() * 2 - 1) * RT_VAR);
}
