// Accounts: a username + personal password keeps the whole profile on the relay (same protocol as One in a Cupidium's accounts).
// The password never leaves the device: it is stretched with PBKDF2 and only that key is sent (the relay stores a salted hash of it).
// Creating the account uploads the current profile (so earlier progress is kept); after that every change is uploaded.
import { h } from "./ui.js";
import { profile, update, onSave, replaceProfile } from "./save.js";
import { RELAY_URL } from "./net.js";
import { deviceId } from "./gate.js";
import { sfx } from "./sfx.js";
import { RACKET, RARITY } from "./rackets.js";
import { tsOn, tsWidget } from "./turnstile.js";
import { mySkill } from "./jojo/data.js";


const KEY = "rallyriot.acct";
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const norm = (u) => String(u || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16);
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
export const acct = () => store.get(KEY, null);
export const hasAccount = () => !!acct();

async function stretch(u, pw) {
  const te = new TextEncoder(), raw = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 200000, salt: te.encode("rallyriot-acct:" + norm(u)) }, raw, 256));
}
const hdr = (u, k, extra) => ({ "x-acct-u": encodeURIComponent(u), "x-acct-k": k, ...extra });
async function err(r) { const j = await r.json().catch(() => ({})); return new Error(j.error || "HTTP " + r.status); }
async function pack() {
  const txt = JSON.stringify({ v: 1, at: Date.now(), p: profile() });
  return await new Response(new Blob([txt]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
}

// best race laps for the leaderboards: rl0..rl8 = ms per map at Gallop, the default speed class (src/sbr/store.js keeps p.races)
const raceCard = (p) => Object.fromEntries(Array.from({ length: 9 }, (_, i) => ["rl" + i, Math.round((p.races?.[`${i}:1`]?.lap || 0) * 1000)]).filter(([, v]) => v));
// public stats card for the leaderboard (sent with every save, relay store.js cleanPub)
export function publicCard(p = profile()) {
  const inv = p.inv || {}, st = p.stats || {};
  let tr = 0; for (const id in inv) if (inv[id] && RACKET[id]) tr = Math.max(tr, RARITY[RACKET[id].rarity].tier);
  return { w: st.wins || 0, m: st.matches || 0, sm: st.smashes || 0, br: st.best || 0, c: Object.keys(inv).filter((k) => inv[k] && RACKET[k]).length,
    rk: p.equipped || "practice", rr: (p.ranks || {})[p.equipped] || 0, tr, pt: Math.floor(((p.pass && p.pass.xp) || 0) / 400), sk: mySkill(p),
    bw: st.bossWins || 0, nw: st.nightmareWins || 0, pf: st.perfects || 0, sw: st.swerves || 0, wl: st.wallBest || 0, ...raceCard(p), ti: (p.cos && p.cos.title) || "" };
}
const pubHdr = () => encodeURIComponent(JSON.stringify(publicCard()));

// ---- keeping the save up to date: a few seconds after a change, when the tab hides, and every 5 minutes.
// Every save carries the relay's version of the save this device last saw (sv): if another device saved since, the relay
// refuses (409) and this device takes the newer save instead of overwriting it (that used to lose rackets pulled elsewhere).
let rev = 0, synced = 0, timer = null, busy = false, pulled = false;   // never upload before we've seen the relay's save once
let onRemote = null;   // main.js: the profile was replaced by a newer save from another device
export function onRemoteProfile(fn) { onRemote = fn; }
const setAcct = (patch) => { const a = acct(); if (a) store.set(KEY, { ...a, ...patch }); };
// the developer set a new password for this account: the relay hands back the new key (x-acct-rk) so this signed-in device
// adopts it and keeps playing instead of being logged out. Later requests use the new key.
function rekey(r) { try { const nk = r.headers.get("x-acct-rk"); if (nk && /^[0-9a-f]{64}$/.test(nk)) setAcct({ k: nk }); } catch (e) {} }
async function unpack(r) {
  const j = JSON.parse(await new Response((await r.blob()).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  if (!j || j.v !== 1 || !j.p) throw new Error("that save looks broken");
  return j.p;
}
// fetch the account's save if it changed since we last saw it; true = the local profile was replaced
export async function pull() {
  const a = acct(); if (!a) return false;
  try {
    const r = await fetch(RELAY_URL + "/acct/load", { headers: hdr(a.u, a.k, a.sv ? { "x-acct-since": String(a.sv) } : {}), cache: "no-store" });
    if (r.status === 204 || r.status === 404) { rekey(r); pulled = true; return false; }
    if (!r.ok) return false;
    rekey(r);
    const at = +r.headers.get("x-acct-at") || 0;
    let p = await unpack(r);
    // first pull since saves were versioned: this device may hold rackets a stale device overwrote on the relay, so merge
    if (!a.sv) p = mergeOld(p, profile());
    replaceProfile({ ...p, name: a.u, named: true });
    setAcct({ sv: at, at: Date.now(), err: "" }); synced = rev; pulled = true;
    if (!a.sv) { rev++; clearTimeout(timer); timer = setTimeout(() => sync(), 3000); }   // upload the merged save
    return a.sv ? true : "first";   // "first": the one-time merge after the update, not another device
  } catch (e) { return false; }
}
function mergeOld(srv, loc) {
  const out = { ...srv, inv: { ...(srv.inv || {}) }, ranks: { ...(srv.ranks || {}) }, skills: { ...(srv.skills || {}) }, stats: { ...(srv.stats || {}) } };
  for (const [k, n] of Object.entries(loc.inv || {})) out.inv[k] = Math.max(out.inv[k] || 0, n || 0);
  for (const [k, n] of Object.entries(loc.ranks || {})) out.ranks[k] = Math.max(out.ranks[k] || 0, n || 0);
  for (const [k, n] of Object.entries(loc.skills || {})) out.skills[k] = Math.max(out.skills[k] || 0, n || 0);
  for (const k of ["yen", "spins", "lucky", "dspins", "scrolls"]) out[k] = Math.max(srv[k] || 0, loc[k] || 0);
  for (const [k, n] of Object.entries(loc.stats || {})) if (typeof n === "number") out.stats[k] = Math.max(out.stats[k] || 0, n);
  if (loc.pass && srv.pass && loc.pass.season === srv.pass.season && loc.pass.xp > srv.pass.xp) out.pass = loc.pass;
  return out;
}
export async function sync(force, keepalive) {
  let a = acct(); if (!a || busy || (rev === synced && !force)) return false;
  if (!pulled) { const ch = await pull(); if (ch === true) { onRemote && onRemote(); return false; } if (!pulled) return false; a = acct(); }
  busy = true; const mine = rev;
  try {
    const body = await pack();
    const r = await fetch(RELAY_URL + "/acct/save", { method: "POST", headers: hdr(a.u, a.k, { "x-acct-pub": pubHdr(), ...(a.sv ? { "x-acct-base": String(a.sv) } : {}) }), body, keepalive: !!keepalive && body.byteLength < 60000 });
    if (r.status === 409) {   // another device saved newer progress: take it
      busy = false;
      if (await pull()) { onRemote && onRemote(); return false; }   // (409: the relay has a newer save)
      throw new Error("another device saved newer progress");
    }
    if (!r.ok) throw await err(r);
    rekey(r);
    const at = +r.headers.get("x-acct-at") || (await r.json().catch(() => ({}))).at || 0;
    synced = mine; setAcct({ sv: at || a.sv, at: Date.now(), err: "" }); return true;
  } catch (e) { setAcct({ err: String(e.message || e).slice(0, 80) }); return false; }
  finally { busy = false; if (rev !== synced) { clearTimeout(timer); timer = setTimeout(() => sync(), 8000); } }
}
onSave(() => { if (!acct()) return; rev++; clearTimeout(timer); timer = setTimeout(() => sync(), 8000); });
setInterval(() => { if (acct() && !document.hidden) sync(); }, 5 * 60e3);
document.addEventListener("visibilitychange", () => { if (document.hidden) sync(false, true); else if (acct()) pull().then((ch) => ch === true && onRemote && onRemote()); });
addEventListener("pagehide", () => sync(false, true));

// ---- the create / log in screen. Mandatory: there is no way past it without an account.
export function accountGate(done, why) {
  if (document.getElementById("acctGate")) return;
  const named = !!profile().named;
  let mode = why ? "in" : "pick";   // first visit: one page with just Log in / Create account (owner)
  const card = h("div", { class: "card ag-card" });
  const root = h("div", { id: "acctGate" }, card);
  const draw = () => {
    if (mode === "pick") {
      const pick = (m) => h("button", { class: "btn " + (m === "new" ? "hot" : ""), style: "font-size:20px;padding:12px 34px;width:100%", onclick: () => { mode = m; draw(); } }, m === "new" ? "Create account" : "Log in");
      card.innerHTML = "";
      card.append(h("div", { class: "logo" }, h("span", { class: "l1" }, "RALLY"), h("span", { class: "l2" }, "RIOT")),
        h("div", { class: "ng-q" }, "Welcome!"),
        h("div", { class: "muted", style: "font-size:12.5px" }, "New here? Create an account. Played before on another device? Log in to get your progress back."),
        pick("in"), pick("new"));
      return;
    }
    const mk = mode === "new";
    const u = h("input", { id: "agU", maxlength: 16, placeholder: "username", autocomplete: "username", spellcheck: "false", value: mk && named ? profile().name : "" });
    const p = h("input", { id: "agP", type: "password", maxlength: 64, placeholder: mk ? "pick a password" : "password", autocomplete: mk ? "new-password" : "current-password" });
    const p2 = mk ? h("input", { id: "agP2", type: "password", maxlength: 64, placeholder: "type it again", autocomplete: "new-password" }) : null;
    const msg = h("div", { class: "ng-err" }, why || "");
    const ts = mk && tsOn() ? tsWidget((c) => { msg.textContent = `Bot check failed (code ${c}). Reload and try again; on a school device it may be blocked.`; }) : null;   // bot check (turnstile.js), only when a site key is configured
    const go = h("button", { class: "btn hot", style: "font-size:20px;padding:12px 34px" }, mk ? "Create account" : "Log in");
    const sw = h("a", { href: "#", class: "ag-sw", onclick: (e) => { e.preventDefault(); mode = mk ? "in" : "new"; why = ""; draw(); } }, mk ? "I already have an account" : "Make a new account");
    card.innerHTML = "";
    card.append(...[
      h("div", { class: "logo" }, h("span", { class: "l1" }, "RALLY"), h("span", { class: "l2" }, "RIOT")),
      h("div", { class: "ng-q" }, mk ? "Create your account" : "Log in"),
      h("div", { class: "muted", style: "font-size:12.5px" }, mk
        ? "Your username shows in chat and online matches. Your password saves all your progress (what you have now and everything after) so you can get it back on any device. Write it down: it can't be reset."
        : "This replaces the progress on this device with your saved progress."),
      u, p, p2, ts && ts.el, msg, go, sw].filter(Boolean));
    let working = false;
    const bad = (t) => { msg.textContent = t; go.classList.remove("shake"); void go.offsetWidth; go.classList.add("shake"); };
    const submit = async () => {
      if (working) return;
      const name = u.value.trim().slice(0, 16), pw = p.value;
      if (norm(name).length < 2) return bad("Username needs at least 2 letters.");
      if (mk) { if (pw.length < 8) return bad("Use at least 8 characters for the password."); if (pw !== p2.value) return bad("The two passwords don't match."); }
      else if (!pw) return bad("Type your password.");
      if (ts && !ts.token()) return bad("Wait for the bot check to finish.");
      working = true; go.disabled = true; msg.textContent = mk ? "Creating…" : "Logging in…";
      try {
        const k = await stretch(name, pw);
        if (mk) {
          update((q) => { q.name = name; q.named = true; });
          const r = await fetch(RELAY_URL + "/acct/new", { method: "POST", headers: hdr(name, k, { "x-acct-i": profile().id, "x-acct-pub": pubHdr(), ...(ts ? { "x-ts": ts.token() } : {}) }), body: await pack() });
          if (!r.ok) throw await err(r);
          store.set(KEY, { u: name, k, at: Date.now(), sv: +r.headers.get("x-acct-at") || 0 }); pulled = true;
          root.remove(); sfx.ui(); done && done(true);
        } else {
          const r = await fetch(RELAY_URL + "/acct/load", { headers: hdr(name, k, { "x-acct-i": profile().id }) });
          if (!r.ok) throw await err(r);
          const sv = +r.headers.get("x-acct-at") || 0;
          replaceProfile({ ...(await unpack(r)), name, named: true }, true);
          store.set(KEY, { u: name, k, at: Date.now(), sv });
          msg.textContent = "Logged in! Loading…"; setTimeout(() => location.reload(), 500);
        }
      } catch (e) { working = false; go.disabled = false; ts?.reset(); bad(String(e.message || e)); }
    };
    go.onclick = submit;
    for (const i of [u, p, p2].filter(Boolean)) { i.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") submit(); }); i.addEventListener("keyup", (e) => e.stopPropagation()); }
    setTimeout(() => (mk && named ? p : u).focus(), 50);
  };
  draw();
  document.body.append(root);
}

// settings helpers (title screen): save now / change password / log out
export async function changePassword(oldPw, newPw) {
  const a = acct(); if (!a) throw new Error("no account");
  if (newPw.length < 8) throw new Error("Use at least 8 characters.");
  const ok = await stretch(a.u, oldPw); if (ok !== a.k) throw new Error("current password is wrong");
  const nk = await stretch(a.u, newPw), r = await fetch(RELAY_URL + "/acct/pw", { method: "POST", headers: hdr(a.u, ok, { "x-acct-nk": nk }) });
  if (!r.ok) throw await err(r);
  store.set(KEY, { ...a, k: nk });
}
// new username (needs the password: the key is derived from it and the name). Throws with a readable message.
export async function renameAccount(newName, pw) {
  const a = acct(); if (!a) throw new Error("no account");
  newName = String(newName || "").trim().slice(0, 16);
  if (norm(newName).length < 2) throw new Error("Names need at least 2 letters.");
  const ok = await stretch(a.u, pw); if (ok !== a.k) throw new Error("wrong password");
  await sync(true);
  const nk = await stretch(newName, pw);
  const r = await fetch(RELAY_URL + "/acct/rename", { method: "POST", headers: hdr(a.u, ok, { "x-acct-nu": encodeURIComponent(newName), "x-acct-nk": nk, "x-acct-i": profile().id }) });
  if (!r.ok) throw await err(r);
  store.set(KEY, { ...acct(), u: newName, k: nk, at: Date.now() });
  update((q) => { q.name = newName; q.named = true; });
}
// the account's username belongs to whichever device is logged in: take it back for this device (a new site address = a new
// device id, so the name was still held by the old one and the game asked for a new username). /acct/load moves it.
// account headers for other relay calls (clips: your clips follow your account, not the device)
export const acctHeaders = () => { const a = acct(); return a ? hdr(a.u, a.k) : {}; };
export async function reclaimName() {
  const a = acct(); if (!a) return false;
  try { const r = await fetch(RELAY_URL + "/acct/load", { headers: hdr(a.u, a.k, { "x-acct-i": profile().id }), cache: "no-store" }); return r.ok; } catch (e) { return false; }
}
export function logOut() { store.set(KEY, null); try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); }
