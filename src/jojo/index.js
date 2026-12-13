// Turns the JoJo pass on: at boot if JOJO_START has passed, else by itself at that moment in an open tab (a toast says so; the Rally
// Pass page shows the new season the next time it opens).

import { ACTIONS, STAND_ACTIONS } from "../keybinds.js";
import { JOJO_START, jojoLive } from "./data.js";
import { installJojoContent } from "./techniques.js";
import { installStands } from "./stands.js";

let on = false;
export function jojoOn() {
  if (on) return; on = true;
  installJojoContent();
  installStands();
  for (const a of STAND_ACTIONS) if (!ACTIONS.some((b) => b[0] === a[0])) ACTIONS.splice(ACTIONS.findIndex((b) => b[0] === "cursor"), 0, a);
}
export function bootJojo(onStart) {
  if (jojoLive()) { jojoOn(); return; }
  const wait = () => {
    const ms = JOJO_START.getTime() - Date.now();
    if (ms <= 0) { jojoOn(); onStart?.(); return; }
    setTimeout(wait, Math.min(ms + 50, 6 * 3600e3));   // re-checked every few hours (setTimeout drifts on sleeping laptops)
  };
  wait();
  // a laptop that slept past midnight: check again whenever the tab comes back
  document.addEventListener("visibilitychange", () => { if (!on && !document.hidden && jojoLive()) { jojoOn(); onStart?.(); } });
}
