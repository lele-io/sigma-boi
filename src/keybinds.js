// Rebindable controls. A bind is a KeyboardEvent.code ("KeyW", "Space", "ShiftLeft") or a mouse button ("Mouse0" = left,
// "Mouse1" = middle, "Mouse2" = right). Saved in profile.settings.keys; Input reads them live, so changes apply at once.
import { profile, update } from "./save.js";

export const ACTIONS = [
  ["forward", "Move forward"], ["back", "Move back"], ["left", "Move left"], ["right", "Move right"],
  ["swing", "Swing (hold = power)"], ["jump", "Jump"], ["dash", "Dash"], ["skill", "Use skill"], ["awaken", "Awakening (when the bar is full)"], ["sling", "Gravity Slingshot (Event Horizon R3+)"], ["dilate", "Time Dilation Field (Event Horizon R4+)"], ["throne", "Schwarzschild Throne (Event Horizon R5, when full)"], ["cursor", "Hold to free the cursor"], ["menu", "Back to menu (press twice)"], ["restart", "Restart the match (press twice, vs bots)"], ["pause", "Pause (vs bots)"], ["chat", "Chat (type a message)"],
  ["kiss", "Thorned Kiss (Cupidium R3+)"], ["bloom", "Full Bloom (Cupidium R4+)"],
  ["ghostUp", "Ghost camera: up (spectate / replay)"], ["ghostDown", "Ghost camera: down"], ["ghostFast", "Ghost camera: fast"],
];
export const DEFAULT_BINDS = { forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", swing: "Mouse0", jump: "Space", dash: "ShiftLeft", skill: "KeyQ", awaken: "KeyG", throne: "KeyH", sling: "KeyE", dilate: "KeyF", kiss: "KeyE", bloom: "KeyF", standRush: "KeyZ", standDuo: "KeyX", cursor: "AltLeft", restart: "KeyR", menu: "KeyM", pause: "KeyP", chat: "Slash", ghostUp: "Space", ghostDown: "ShiftLeft", ghostFast: "KeyF" };
// JoJo pass Stands (jojo/index.js adds them to ACTIONS when the JoJo season starts)
export const STAND_ACTIONS = [["standRush", "Stand Rush (JoJo pass)"], ["standDuo", "Stand Duo (JoJo pass)"]];
// Ctrl can't be bound: Ctrl + W (held while moving) closes the tab and pages can't stop it. Saved Ctrl binds fall back to the default.
const NO_BIND = new Set(["ControlLeft", "ControlRight", "MetaLeft", "MetaRight"]);

export function binds() {
  const k = { ...(profile().settings?.keys || {}) };
  for (const a in k) if (NO_BIND.has(k[a])) delete k[a];
  return { ...DEFAULT_BINDS, ...k };
}

// set one action; whatever action used that key before gets this action's old key (a swap, so nothing is left unbound)
export function setBind(action, code) {
  if (NO_BIND.has(code)) return false;   // see NO_BIND
  const cur = binds();
  const old = cur[action];
  // (ghost camera binds are their own group: they share keys with jump / dash on purpose, so no swap across groups)
  // (Event Horizon's and Cupidium's actives share E / F by default: only one racket is in your hand, so those never swap with each other)
  const set = (a) => (a.startsWith("ghost") ? "ghost" : /^(sling|dilate|throne)$/.test(a) ? "hz" : /^(kiss|bloom)$/.test(a) ? "cu" : "");
  for (const a of Object.keys(cur)) if (a !== action && cur[a] === code && (set(a) === set(action) || (set(a) !== "ghost" && set(action) !== "ghost" && !(set(a) && set(action))))) cur[a] = old;
  cur[action] = code;
  update((p) => { p.settings = { ...(p.settings || {}), keys: cur }; });
}
export function resetBinds() { update((p) => { p.settings = { ...(p.settings || {}), keys: { ...DEFAULT_BINDS } }; }); }

const NAMES = { Slash: "/", Mouse0: "LEFT CLICK", Mouse1: "MIDDLE CLICK", Mouse2: "RIGHT CLICK", Mouse3: "MOUSE 4", Mouse4: "MOUSE 5", Space: "SPACE",
  ShiftLeft: "L-SHIFT", ShiftRight: "R-SHIFT", ControlLeft: "L-CTRL", ControlRight: "R-CTRL", AltLeft: "L-ALT", AltRight: "R-ALT",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Tab: "TAB", CapsLock: "CAPS", Enter: "ENTER", Backquote: "`" };
export function keyName(code) {
  if (!code) return "—";
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "NUM " + code.slice(6);
  return code.replace(/([a-z])([A-Z])/g, "$1 $2").toUpperCase();
}
