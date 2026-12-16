// Code that loads on demand. A deploy deletes the old build's files, so a tab opened before it got a 404 here ("The race could not load", owner
// 2026-12-15). Two answers: fetch these small files right after the title is up (a later deploy can't hurt them any more), and if one is gone
// anyway, reload into the new version and reopen the page the player was on.
const LAZY = { sbr: () => import("./sbr/play.js"), sbrMenu: () => import("./sbr/menu.js"), hzCine: () => import("./horizoncine.js"), hzMosaic: () => import("./horizonmosaic.js") };
const REOPEN = "rallyriot.reopen";
export const lazy = (k) => LAZY[k]();
export function preloadLazy() { for (const k in LAZY) LAZY[k]().catch(() => {}); }

// is the site serving another build than the one this tab runs?
async function newBuild() {
  const src = document.querySelector('script[type="module"][src]')?.getAttribute("src"); if (!src || !import.meta.env.PROD) return false;
  const r = await fetch(location.pathname, { cache: "no-store" }); return r.ok && !(await r.text()).includes(src);
}
// true = a newer version is up and the page is reloading into it (`open` = [menu, sub] to open again afterwards)
export async function reloadIfNew(open) {
  try { if (!(await newBuild())) return false; sessionStorage.setItem(REOPEN, JSON.stringify(open)); } catch (e) { return false; }
  setTimeout(() => location.reload(), 900); return true;
}
export function takeReopen() { try { const o = JSON.parse(sessionStorage.getItem(REOPEN)); sessionStorage.removeItem(REOPEN); return o; } catch (e) { return null; } }
