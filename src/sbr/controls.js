// Race controls: WASD (or your own move keys) + arrows, Space drift / trick, Shift or E item, C camera; touch buttons on phones and tablets.
// The mouse steers nothing; it is only locked (race.js) so the cursor stays out of the way.
import { binds, keyName } from "../keybinds.js";
import { typing } from "../input.js";
import { h } from "../ui.js";
import { clamp } from "./track.js";

export class Controls {
  constructor(onKey) {
    this.k = new Set(); this.edge = new Set(); const B = this.B = binds(); this.tilt = 0;
    this.dn = (e) => { if (typing(e) || e.ctrlKey || e.metaKey) return; if (/^Arrow|Space/.test(e.code)) e.preventDefault(); if (!e.repeat) { if (!this.k.has(e.code)) this.edge.add(e.code); onKey(e.code, e); } this.k.add(e.code); };
    this.up = (e) => this.k.delete(e.code); this.bl = () => this.k.clear(); addEventListener("keydown", this.dn); addEventListener("keyup", this.up); addEventListener("blur", this.bl);
    this.touch = matchMedia("(pointer: coarse)").matches; void B;
  }
  any(set, ...c) { return c.some((x) => set.has(x)); }
  // the drift key counts when it goes down between two frames, too
  read() {
    const B = this.B, k = this.k, e = this.edge, T = this.t || {}, r = this.any(k, B.right, "ArrowRight"), l = this.any(k, B.left, "ArrowLeft"), I = { steer: (r ? 1 : 0) - (l ? 1 : 0), gas: this.any(k, B.forward, "ArrowUp"), brake: this.any(k, B.back, "ArrowDown"), drift: this.any(k, "Space") || e.has("Space"), item: this.any(e, "ShiftLeft", "ShiftRight", "KeyE") };
    if (this.pad) { if (T.steer) I.steer = T.steer; I.gas = I.gas || !T.brake; I.brake = I.brake || !!T.brake; I.drift = I.drift || !!T.drift; I.item = I.item || !!T.itemE; T.itemE = false; } e.clear(); return I;
  }
  gasNow() { return this.any(this.k, this.B.forward, "ArrowUp") || !!(this.pad && this.t?.any); }
  // touch: steering slider under the left thumb, big drift + item buttons under the right; gas is automatic, brake is its own button
  buildPad() {
    const T = this.t = {}; this.pad = true; const knob = h("i"), zone = h("div", { class: "rx-stick" }, knob), btn = (c, t, on, off) => { const b = h("button", { class: "rx-tb " + c, "aria-label": t }, t); b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add("on"); T.any = true; on(); }); for (const n of ["pointerup", "pointercancel"]) b.addEventListener(n, () => { b.classList.remove("on"); off?.(); }); return b; };
    const mv = (e) => { const r = zone.getBoundingClientRect(), v = clamp((e.clientX - r.left - r.width / 2) / (r.width * 0.36), -1, 1); T.steer = Math.abs(v) < 0.08 ? 0 : v; knob.style.transform = `translateX(${v * r.width * 0.33}px)`; }; zone.addEventListener("pointerdown", (e) => { e.preventDefault(); zone.setPointerCapture(e.pointerId); T.any = T.held = true; mv(e); }); zone.addEventListener("pointermove", (e) => T.held && mv(e)); for (const n of ["pointerup", "pointercancel"]) zone.addEventListener(n, () => { T.held = false; T.steer = 0; T.any = false; knob.style.transform = ""; });
    return h("div", { class: "rx-pad" }, zone, btn("br", "Brake", () => (T.brake = true), () => (T.brake = false)), btn("it", "Item", () => (T.itemE = true)), btn("dr", "Drift", () => (T.drift = true), () => { T.drift = false; T.any = false; }));
  }
  get names() { const n = (c) => keyName?.(c) || c.replace(/^Key/, ""); return { gas: n(this.B.forward), brake: n(this.B.back), left: n(this.B.left), right: n(this.B.right), drift: "Space", item: "Shift", pause: n(this.B.pause), menu: n(this.B.menu) }; }
  dispose() { removeEventListener("keydown", this.dn); removeEventListener("keyup", this.up); removeEventListener("blur", this.bl); }
}
