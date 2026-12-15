// Device gate: only approved devices (or devices holding the developer key) get into the game.
// The "not approved" page is put up first thing, before anything else loads, and only comes down once
// the developer's signed allow-list (relay /approved, signed with the dev key) names this device.
// Developer page (dev.html): paste a player's device code to admit them. Needs the dev key on this device (no passcode).
import { RELAY_URL } from "./net.js";
import { devJwk } from "./devkey.js";
import { SITES, thisSite, siteIsOff } from "./sites.js";
import "./gate.css";

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const DEV_PUB = { kty: "EC", crv: "P-256", x: "GUnin72STfQA7UfCbR1f-bZ0gl1gcSgVof-IPYYcPaA", y: "ONl_ZN4fD3L-iT8sF9MgFtwt0cOxWl1eo0MwQCMWR1Y" };
const te = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ub64 = (t) => { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---- this device's code (stays when the profile is replaced by an account login)
export function deviceId() {
  let id = store.get("rallyriot.device", "");
  if (!/^[a-z0-9]{12}$/.test(id)) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join(""); store.set("rallyriot.device", id); }
  return id;
}
export const deviceCode = (id) => String(id || "").toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
export const cleanId = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);

// ---- developer key (devkey.js: shared with the Cupidium dev page, same origin)
export const isDev = () => !!devJwk();
let pub = null;
async function verify(p, sig) {
  try { pub = pub || (await crypto.subtle.importKey("jwk", DEV_PUB, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]));
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, ub64(sig), te.encode(p)); } catch (e) { return false; }
}
// accept a signed list only if the dev key signed it and it is not older than what we have
let LIST = null;   // {at, mode, allow:[[id,label]]}; mode "all" = every device may play (dev.html → Access), "list" (default) = only `allow`
async function take(m) {
  if (!m || typeof m.p !== "string" || typeof m.sig !== "string" || !(await verify(m.p, m.sig))) return false;
  let q; try { q = JSON.parse(m.p); } catch (e) { return false; }
  if (q.t !== "gate" || !Array.isArray(q.allow)) return false;
  if (LIST && LIST.at > q.at) return true;
  LIST = { at: q.at, mode: q.mode === "all" ? "all" : "list", allow: q.allow }; store.set("rallyriot.gate", { p: m.p, sig: m.sig });
  return true;
}
const allowed = () => isDev() || (!!LIST && (LIST.mode === "all" || LIST.allow.some((a) => a[0] === deviceId())));
// a blocked device tells the relay it tried (POST /gate/knock): dev.html → Access lists it under "Recently seen, not allowed"
function knock() {
  let n = ""; try { const p = JSON.parse(localStorage.getItem("rallyriot.profile.v1") || "{}"); if (p.named) n = String(p.name || "").slice(0, 16); } catch (e) {}
  fetch(RELAY_URL + "/gate/knock", { method: "POST", body: JSON.stringify({ g: deviceId(), n }) }).catch(() => {});
}
async function fetchList() {
  try { const r = await fetch(RELAY_URL + "/approved", { cache: "no-store" }); if (!r.ok) return false; const j = await r.json(); return j && j.p ? take(j) : false; } catch (e) { return false; }
}

// The blocked pages (this one and the ban page in ban.js) show a full-screen image instead of the text when there is one:
// first the image uploaded on the dev page (relay GET /bimg), else public/blocked.png. The device code stays on top.
// (index.html puts up the same page before any JS loads when this device isn't on the cached allow-list.)
// the device code at the bottom of a blocked page
export const codePill = (code) => `<div class="wfid">${esc(code)}</div>`;
export function blockedImage(el) {
  const img = new Image();
  img.onload = () => { img.className = "bimg"; el.prepend(img); el.classList.add("hasimg"); };
  img.onerror = () => { if (img.dataset.tried) return; img.dataset.tried = "1"; img.src = import.meta.env.BASE_URL + "blocked.png"; };
  img.src = RELAY_URL + "/bimg?v=" + Date.now();
}

// ---- the "not approved" page
function block(msg) {
  if (CLOSED) return;   // the site-off page stays up
  let el = document.getElementById("gateBlock");
  if (!el) {
    el = document.createElement("div"); el.id = "gateBlock";
    const host = location.host || "this site", url = (location.origin !== "null" ? location.origin : "") + location.pathname;
    el.innerHTML = `<div class="nx"><svg class="nxico" viewBox="0 0 16 16" width="44" height="44" shape-rendering="crispEdges" aria-hidden="true"><path fill="#5f6368" d="M5 2h6v1H5zM4 3h1v4H4zM11 3h1v4h-1zM3 7h10v1H3zM3 8h1v6H3zM12 8h1v6h-1zM3 14h10v1H3zM7 9h2v3H7z"/></svg>
      <h1>This page isn’t available</h1>
      <p>This device hasn’t been approved to open <span class="nxurl">${esc(url || host)}</span></p>
      <p>If you should have access, send the site owner the device code below.</p>
      <p class="nxcode">DEVICE_NOT_APPROVED</p>
      <p class="nxmsg" id="gbMsg"></p></div>${codePill(deviceCode(deviceId()))}`;
    document.body.classList.add("gated"); document.body.append(el); blockedImage(el);
  }
  const m = el.querySelector("#gbMsg"); if (msg && m) m.textContent = msg;
}
// ---- site switch (dev.html → Access → Sites): this site is turned off → a "not available here" page with links to the sites that are on.
// It is final for this page load: the access check answering later must not take it down (unblock / block check CLOSED).
// Devices with the dev key see it too, with an "Open anyway" button (they used to go straight in, so a site that was off looked on).
let CLOSED = false;
const PASS = "rallyriot.siteopen";   // sessionStorage: "Open anyway" was pressed in this tab
const devPass = () => { try { return isDev() && sessionStorage.getItem(PASS) === "1"; } catch (e) { return false; } };
function closed() {
  if (CLOSED) return;
  CLOSED = true;
  try { window.__game?.renderer?.setAnimationLoop(null); } catch (e) {}
  document.getElementById("gateBlock")?.remove();
  const el = document.createElement("div"); el.id = "gateBlock";
  const on = SITES.filter((x) => x !== thisSite() && !siteIsOff(x, FL));
  el.innerHTML = `<div class="nx"><svg class="nxico" viewBox="0 0 16 16" width="44" height="44" shape-rendering="crispEdges" aria-hidden="true"><path fill="#5f6368" d="M5 2h6v1H5zM4 3h1v4H4zM11 3h1v4h-1zM3 7h10v1H3zM3 8h1v6H3zM12 8h1v6h-1zM3 14h10v1H3zM7 9h2v3H7z"/></svg>
    <h1>This page isn’t available</h1>
    <p>Rally Riot isn’t played on <span class="nxurl">${esc(location.host + location.pathname)}</span> any more.</p>
    ${on.length ? `<p>Play here instead:</p>${on.map((x) => `<p><a class="nxbtn" href="${esc(x.url)}">${esc(x.name)}</a></p>`).join("")}` : "<p>The game is closed right now. Check back later.</p>"}
    ${isDev() ? `<p>This site is switched off for players. This device has the dev key, so it can still go in.</p><p><button class="nxbtn" id="gbDev">Open anyway</button></p>` : ""}
    <p class="nxcode">SITE_CLOSED</p></div>`;
  document.body.classList.add("gated"); document.body.append(el);
  el.querySelector("#gbDev")?.addEventListener("click", () => { try { sessionStorage.setItem(PASS, "1"); } catch (e) {} location.reload(); });
}
let FL = store.get("rallyriot.flags", null);   // game switches as last seen (flags.js caches them under the same key)
const fetchFlags = () => fetch(RELAY_URL + "/flags", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((f) => { if (f) store.set("rallyriot.flags", f); return f; }).catch(() => null);
const siteOff = () => !devPass() && siteIsOff(thisSite(), FL);
// tabs that were already open when the site was turned off: re-check every 3 minutes (visible tabs, never in the middle of a match)
function watchSite() {
  setInterval(async () => {
    if (CLOSED || document.hidden) return;
    const f = await fetchFlags(); if (f) FL = f;
    const g = window.__game;
    if (siteOff() && (!g || g.view === g.lobby)) closed();
  }, 3 * 60e3);
}

const unblock = () => { if (CLOSED) return; document.getElementById("gateBlock")?.remove(); document.body.classList.remove("gated"); };

// Resolves once this device is approved. The blocked page is already on screen by then and never goes away otherwise.
export function gateBoot() {
  if (import.meta.env.DEV) return Promise.resolve();   // local dev server: no gate
  block();
  return new Promise(async (done) => {
    // site switch first: no cached switches yet = wait for them; else use the cache and re-check in the background
    const fresh = fetchFlags();
    if (!FL) FL = (await fresh) || {};
    else fresh.then((f) => { if (f) { FL = f; if (siteOff()) closed(); } });
    if (siteOff()) { closed(); fresh.then((f) => { if (f && !siteIsOff(thisSite(), f)) location.reload(); }); return; }   // never resolves: the game doesn't start
    watchSite();
    const cached = store.get("rallyriot.gate", null);
    if (cached) await take(cached);
    if (CLOSED) return;
    if (allowed()) { unblock(); done(); fetchList().then(() => { if (!allowed()) { block("Your access was removed."); setTimeout(() => location.reload(), 1500); } }); return; }
    const ok = await fetchList();
    if (CLOSED) return;
    if (allowed()) { unblock(); done(); return; }
    block(ok ? "" : "Couldn't reach the server.");
    knock(); let k = 0;
    setInterval(async () => { await fetchList(); if (allowed()) location.reload(); else if (++k % 10 === 0) knock(); }, 60e3);   // approved while waiting: come in
  });
}

// for dev.js: the current signed list (fetched fresh) and a way to publish a new one
export async function approvedList() { await fetchList(); return LIST ? { at: LIST.at, mode: LIST.mode, allow: LIST.allow.map((a) => a.slice()) } : { at: 0, mode: "list", allow: [] }; }
