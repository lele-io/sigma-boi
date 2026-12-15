// The Cupidium release switch (owner, 2026-12-14: "a button on the dev page that pushes this update"). The code ships hidden: until dev.html →
// Updates → "Release" sets the relay flag `upd_cupi`, players can't roll / see the Cupidium racket, its news, patch notes and keys, and Event
// Horizon keeps its old convene. Unlike the other update switches this one is OFF unless the flag is true. `npm run dev` always has it on
// (localStorage "rallyriot.cupi" = "0" turns it off there); "1" = preview on this device only (button on dev.html).
// No imports: flags.js, rackets.js and keybinds.js all read it.
let flag = false;
const dev = import.meta.env?.DEV;
const local = () => { try { return localStorage.getItem("rallyriot.cupi"); } catch { return null; } };
export const setCupi = (v) => { flag = v === true; };
export const cupiLive = () => { const l = local(); return flag || l === "1" || (!!dev && l !== "0"); };
