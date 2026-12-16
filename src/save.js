// Local profile (localStorage). Everything that persists between sessions lives here.
const KEY = "rallyriot.profile.v1";
const fresh = () => ({
  id: Math.random().toString(36).slice(2, 12),
  name: "Player" + Math.floor(1000 + Math.random() * 9000),
  yen: 0, spins: 3, lucky: 1,      // starter summons
  dspins: 0,                       // Daily Spins (the free daily summon: Uncommon or better)
  scrolls: 2,                      // Technique Scrolls (summon skills)
  inv: { practice: 1 }, equipped: "practice",
  ranks: {},                       // racket fuse ranks {id: 0..4} (R1..R5)
  skills: {}, skill: "",           // owned skills {id: count}, equipped skill id
  pity: 0,                         // summons since the last Legendary+
  codes: [],                       // redeemed codes
  rating: 1000, ranked: { w: 0, l: 0 },
  league: { season: 0, pts: 0, w: 0, l: 0 },
  stats: { matches: 0, wins: 0, smashes: 0 },   // + best (longest rally), perfects, swerves, skills, bossWins, nightmareWins
  settings: { bot: 0.5 },
});

let data = null;
export function profile() {
  if (data) return data;
  try { data = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch (e) { data = fresh(); }
  return data;
}
const listeners = [];
export function onSave(fn) { listeners.push(fn); }   // the account module uploads the profile after changes
export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} for (const f of listeners) try { f(); } catch (e) {} }
// an account login replaces the whole profile (this device keeps its own id)
const swaps = [];
export function onReplace(fn) { swaps.push(fn); }   // runs after the profile was swapped for the account's newer save (chat keeps its DMs in memory)
export function replaceProfile(obj, login = false) { const id = profile().id; data = { ...fresh(), ...obj, id }; try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} for (const f of swaps) try { f(login); } catch (e) {} return data; }
export function update(fn) { fn(profile()); save(); return data; }
// Account-wide key/value store (owner 2026-12-12: "everything should follow the account, not the device"): kept in the synced
// profile (`kv`), so votes, chat identity / DMs / mutes, seen news and clip dots move with the account. The first read of a key
// moves this device's old localStorage value into it.
export function acctGet(k, d) {
  const kv = profile().kv;
  if (kv && Object.prototype.hasOwnProperty.call(kv, k)) return kv[k];
  let v; try { const raw = localStorage.getItem(k); if (raw != null) { try { v = JSON.parse(raw); } catch (e) { v = raw; } } } catch (e) {}
  if (v === undefined) return d;
  update((q) => { (q.kv ||= {})[k] = v; });
  return v;
}
export function acctSet(k, v) { update((q) => { (q.kv ||= {})[k] = v; }); }
export function acctDel(k) { if (profile().kv && k in profile().kv) update((q) => { delete q.kv[k]; }); }
