import { binds, keyName } from "./keybinds.js";
import { SKILL, AWAKEN, DEBUFF } from "./skills.js";

// DOM overlay: match HUD (score, banners, charge/dash meters) and the simple screens.
const $ = (sel, el = document) => el.querySelector(sel);
export const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style") e.style.cssText = v;
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};

// Event Horizon dock tiles (see the .meters markup): ring = cooldown / charge (--f 0..1), icon, a big number while it waits, caption
const HZ_ICON = {
  horizon: '<circle cx="12" cy="12" r="4.6" fill="#0b0612" stroke="currentColor" stroke-width="2"/><ellipse cx="12" cy="12" rx="10.2" ry="3.4" fill="none" stroke="currentColor" stroke-width="1.8" transform="rotate(-18 12 12)"/>',
  tidal: '<path d="M12 12.2a1.6 1.6 0 1 1 1.6-1.6M13.6 10.6a3.6 3.6 0 1 1-3.6-3.6M10 7a5.8 5.8 0 1 1-5.8 5.8M4.2 12.8A8.2 8.2 0 0 1 12.4 4.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  photon: '<circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.4"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><circle cx="19.5" cy="12" r="2.2" fill="#fff"/>',
  mass: '<circle cx="12" cy="8.6" r="4.4" fill="currentColor"/><path d="M3.6 15.2q8.4 6.4 16.8 0M6.4 19.6q5.6 3.4 11.2 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  sling: '<path d="M4 18c3-9 9-12 15-12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15 3.6l4.4 2.4-2.6 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="5" cy="18" r="2.6" fill="currentColor"/>',
  dilate: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5-8 8.5s8 3.5 8 8.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M10 18.6h4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  hearts: '<path d="M12 20s-8-5-8-10.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.500C20 15 12 20 12 20z" fill="currentColor"/>',
  throne: '<path d="M4 18.5V8.6l4.2 3.6L12 5.2l3.8 7 4.2-3.6v9.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4 21h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
// an Event Horizon ability = a pill the size of the other meters (owner 2026-12-13: the square tiles were too big and in the way):
// fill = cooldown / time left (--f), small icon, name, state ("READY", seconds, charges), key if it has one
function hzTile(id, cap, key) {
  const ic = h("span", { class: "hzi" }); ic.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${HZ_ICON[id] || HZ_ICON.hearts}</svg>`;
  return h("div", { class: "meter hzt " + id }, h("i"), h("span", {}, ic, h("b", {}, cap), h("em", {}), key ? h("kbd", {}, key) : null));
}
const setF = (el, f) => el.style.setProperty("--f", Math.max(0, Math.min(1, f || 0)).toFixed(3));
const setT = (el, sel, v) => { const e = el.querySelector(sel); if (e.textContent !== v) e.textContent = v; };

export class MatchHUD {
  constructor(root, names, flip = false) {
    this.flip = flip; if (flip) names = [names[1], names[0]];
    this.root = h("div", { class: "hud" },
      h("div", { class: "scorebar" },
        h("div", { class: "team t0" }, h("span", { class: "tname" }, names[0]), h("b", { class: "s0" }, "0")),
        h("div", { class: "vs" }, "VS"),
        h("div", { class: "team t1" }, h("b", { class: "s1" }, "0"), h("span", { class: "tname" }, names[1]))),
      // The Wall (one rally): rally count + time instead of the score
      h("div", { class: "wallbar" },
        h("div", { class: "wb-c" }, h("b", { class: "wb-r" }, "0"), h("small", {}, "Rally")),
        h("div", { class: "wb-c" }, h("b", { class: "wb-t" }, "0:00"), h("small", {}, "Time"))),
      h("div", { class: "skvig" }),
      h("div", { class: "banner" }), h("div", { class: "pops" }), h("div", { class: "flash" }),
      h("div", { class: "rallychip" }, h("b", {}, "0"), h("span", {}, "rally")),
      h("div", { class: "servehint" }), h("div", { class: "crosshair" }), h("div", { class: "lockbadge" }, "Click to grab the camera"),
      h("div", { class: "dblist" }),
      // bottom HUD in three groups (owner 2026-12-12: "replace them so it's more organized"): moving (power, dash) | your technique
      // (technique, awakening) | the Event Horizon dock = square ability tiles with a cooldown ring (black hole, Tidal Lock, Photon,
      // Mass / Galactic Core) and the bigger Throne tile with its key
      // (owner 2026-12-13, with a mock-up: abilities in one row of pills, Power + Dash on their OWN row under it; Mass / Throne state
      // on the right): .meters is column-reverse = .mrow (Power, Dash) at the bottom, .mtop (technique, awakening, Event Horizon pills)
      // above it; .hzside = Mass / Core and Throne / Perks off, bottom right
      h("div", { class: "meters" },
        h("div", { class: "mrow" },
          h("div", { class: "mgrp move" },
            h("div", { class: "meter charge" }, h("i"), h("span", {}, "Power")),
            h("div", { class: "meter dash" }, h("i"), h("span", {}, "Dash", h("kbd", {}, keyName(binds().dash)))))),
        h("div", { class: "mtop" },
          h("div", { class: "mgrp tech" },
            h("div", { class: "meter skill", hidden: true }, h("i"), h("span", {}, h("em", {}), h("kbd", {}, keyName(binds().skill)))),
            h("div", { class: "meter awaken", hidden: true }, h("i"), h("span", {}, h("em", {}, "Awakening"), h("kbd", {}, keyName(binds().awaken))))),
          h("div", { class: "mgrp hzdock", hidden: true },
            hzTile("horizon", "Black hole"), hzTile("tidal", "Tidal Lock"), hzTile("photon", "Photon"), hzTile("sling", "Slingshot", keyName(binds().sling)),
            hzTile("dilate", "Dilation", keyName(binds().dilate))),
          // Cupidium racket (cupidracket.js)
          h("div", { class: "mgrp cudock", hidden: true },
            hzTile("hearts", "Hearts"), hzTile("kiss", "Thorned Kiss", keyName(binds().kiss)), hzTile("bloom", "Full Bloom", keyName(binds().bloom)), hzTile("streak", "Streak"), hzTile("steal", "Stolen hearts")))),
      h("div", { class: "hzside", hidden: true }, hzTile("mass", "Mass"), hzTile("throne", "Throne", keyName(binds().throne))),
      h("div", { class: "offarrow" }, h("span", { class: "tip" }), h("b", {})),
      h("div", { class: "keys" }, keyHint()));
    // leave-match button (click twice); the Game wires it up with onMenu()
    this.menuBtn = h("button", { class: "menubtn", title: "Back to the menu" }, "Menu");
    this.pauseBtn = h("button", { class: "menubtn pausebtn", title: "Pause" }, "Pause · " + keyName(binds().pause));
    this.root.append(this.menuBtn, this.pauseBtn);
    if (flip) this.root.classList.add("flip");
    root.append(this.root);
    this.bannerT = null;
  }
  score(s, serveTeam) {
    if (this.flip) { s = [s[1], s[0]]; serveTeam = serveTeam == null ? null : 1 - serveTeam; }
    $(".s0", this.root).textContent = s[0]; $(".s1", this.root).textContent = s[1];
    $(".t0", this.root).classList.toggle("serving", serveTeam === 0);
    $(".t1", this.root).classList.toggle("serving", serveTeam === 1);
  }
  banner(text, color, dur = 1.2, sub = "") {
    const b = $(".banner", this.root);
    b.innerHTML = ""; b.append(h("div", { class: "big", style: `color:${color}` }, text)); if (sub) b.append(h("div", { class: "sub" }, sub));
    b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove("show"), dur * 1000);
  }
  pop(text, color, small) {
    const p = h("div", { class: "pop" + (small ? " small" : ""), style: `color:${color};text-shadow:0 0 18px ${color}` }, text);
    this.addPop(p);
  }
  // design tip 8 (owner 2026-12-12): pops stack in one column and fade out TOGETHER (they used to pile on one spot and fade one
  // by one: "SMASH!" over "TIDAL LOCK!"). Each new pop restarts the group's clock; at most 3 at once (the oldest leaves).
  addPop(p) {
    const box = $(".pops", this.root); if (!box) return;
    box.classList.remove("out"); clearTimeout(this.popT); clearTimeout(this.popT2);
    // owner (2026-12-12): never the same angle twice; each pop lands at a random tilt / offset and shakes like a crit hit (CSS popshake)
    const rot = (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 11);
    p.style.setProperty("--rot", rot.toFixed(1) + "deg"); p.style.setProperty("--dx", ((Math.random() - 0.5) * 140).toFixed(0) + "px");
    p.style.setProperty("--sk", (0.8 + Math.random() * 0.5).toFixed(2));
    box.append(p); while (box.children.length > 3) box.firstChild.remove();
    this.popT = setTimeout(() => { box.classList.add("out"); this.popT2 = setTimeout(() => { box.replaceChildren(); box.classList.remove("out"); }, 280); }, 1100);
  }
  // pastel yellow -> peach gradient text (Swerve): an inked copy underneath, the gradient copy on top
  popGlow(text, glow) {
    const p = h("div", { class: "pop grad", style: `text-shadow:0 0 18px ${glow}` }, text, h("span", { class: "g" }, text));
    this.addPop(p);
  }
  // a pop in a skill's own color (white core, colored glow)
  // a debuff just landed on you: a big banner with what it does (stays ~2 s, owner: it used to flash by unreadably)
  debuffHit(k) {
    const D = DEBUFF[k]; if (!D) return;
    const old = $(".dbhit", this.root); if (old) old.remove();
    const el = h("div", { class: "dbhit", style: `--dc:${D.color}` }, h("b", {}, D.name.toUpperCase() + "!"), D.fx ? h("span", {}, D.fx) : null);
    this.root.append(el); setTimeout(() => el.remove(), 2200);
  }
  popGlowC(text, color) {
    const p = h("div", { class: "pop skillpop", style: `color:#fff;text-shadow:0 0 14px ${color},0 0 28px ${color}` }, text);
    this.addPop(p);
  }
  // restart a CSS animation class on an element
  replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  // the scoring team's number jumps (green for you, pink for them)
  bumpScore(team, mine) {
    if (this.flip) team = 1 - team;
    const b = $(".s" + team, this.root); b.style.setProperty("--bump", mine ? "#7dffb0" : "#ff7d9b"); this.replay(b, "bump");
  }
  // live rally counter: shows from 3 shots, bounces on every hit, heats up in color as the rally grows
  rally(n) {
    const c = this.chip || (this.chip = $(".rallychip", this.root));
    c.classList.toggle("show", n >= 3);
    if (n < 3) return;
    c.firstChild.textContent = n;
    c.style.setProperty("--heat", n >= 15 ? "#ff6bd5" : n >= 10 ? "#ffb347" : n >= 5 ? "#7fd8ff" : "#fbf6ea");
    c.firstChild.style.setProperty("--rot", ((Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 10)).toFixed(1) + "deg");   // random tilt each hit
    c.firstChild.style.setProperty("--sk", (0.6 + Math.min(1, n / 20) * 0.8).toFixed(2));                                        // shakes harder as it grows
    this.replay(c, "hop");
  }
  // The Wall: rally count + time replace the score (live matches and replays)
  wall(n, secs) {
    if (!this.wallOn) { this.wallOn = true; this.root.classList.add("wallmode"); }
    const r = String(n), s = Math.floor(secs);
    const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, rb = this.wbR || (this.wbR = $(".wb-r", this.root)), tb = this.wbT || (this.wbT = $(".wb-t", this.root));
    if (rb.textContent !== r) { rb.textContent = r; rb.classList.remove("bump"); void rb.offsetWidth; rb.classList.add("bump"); }
    if (tb.textContent !== t) tb.textContent = t;
  }
  // charge meter flashes the new tier's color
  chargeTier(t) {
    const m = $(".meter.charge", this.root); m.dataset.tier = t; this.replay(m, "tierup");
  }
  flash() { this.replay($(".flash", this.root), "go"); }
  // whose serve it is (owner: make it clearer): a big pill above the hint + a colored tag; match.js also floats an arrow over the server
  serve(mine, name, color = "#fff") {
    const s = $(".servehint", this.root);
    s.replaceChildren();
    if (mine || name) s.append(h("b", { class: "sv-tag" + (mine ? " mine" : ""), style: `--sv:${color}` }, mine ? "YOUR SERVE" : `${name} SERVES`),
      h("span", {}, mine ? "aim with the mouse and click" : "get ready to return"));
    s.style.opacity = mine || name ? 1 : 0;
  }
  hud(p, mt) {
    if (mt?.opts.oneRally) this.wall(mt.stats.longest > mt.stats.rally ? mt.stats.longest : mt.stats.rally, mt.wallT || 0);
    // colored vignette while your technique / awakening runs; it pulses through the last 3 s (awakening = a stronger, themed frame)
    {
      const v = this.vig || (this.vig = $(".skvig", this.root)), S = SKILL[p.skill];
      const aw = p.buffs.awaken > 0, left = aw ? p.buffs.awaken : S && S.dur && S.id !== "overclock" ? p.buffs[S.id] || 0 : 0;
      const on = !!S && left > 0, mode = on ? (aw ? "aw" : "sk") : "";
      if (v.dataset.m !== mode || (on && v.dataset.c !== S.color)) { v.dataset.m = mode; v.dataset.c = on ? S.color : ""; v.className = "skvig" + (on ? " on " + mode : ""); if (on) v.style.setProperty("--vc", S.color); }
      v.classList.toggle("ending", on && left <= 3);
    }
    // debuffs on you: one chip each (name, what it does, a draining timer) for as long as it lasts
    {
      const L = this.dbL || (this.dbL = $(".dblist", this.root)), max = this.dbMax || (this.dbMax = {});
      const on = Object.keys(DEBUFF).filter((k) => p.buffs[k] > 0), rob = mt?.cupid?.stolen(p) || 0, key = on.join() + (rob || "");
      for (const k of Object.keys(max)) if (!on.includes(k)) delete max[k];
      for (const k of on) max[k] = Math.max(max[k] || 0, p.buffs[k]);
      if (L.dataset.k !== key) {
        L.dataset.k = key; L.innerHTML = "";
        for (const k of on) L.append(h("div", { class: "dbchip", style: `--dc:${DEBUFF[k].color}`, "data-k": k },
          h("b", {}, DEBUFF[k].name), h("span", {}, DEBUFF[k].fx || ""), h("em", {}), h("i", {})));
        if (rob) {   // Cupidium: Steal Your Heart (no timer: until they lose a point)
          const ic = h("span", { class: "cu-crack" }); ic.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20.500s-8.500-5.200-8.500-11A4.500 4.500 0 0 1 12 7l-1.600 3.200 3 2.200-2.200 3z" fill="#ff5c9a"/><path d="M12.800 20s7.700-5 7.700-10.500A4.500 4.500 0 0 0 13.200 7l-1.200 3 3 2.400-2.400 3.200z" fill="#c22e68"/></svg>';
          L.append(h("div", { class: "dbchip robbed", style: "--dc:#ff5c9a" }, ic, h("b", {}, `−${rob}`), h("span", {}, "every stat")));
        }
      }
      for (const el of L.children) {
        if (!el.dataset.k) continue;
        const k = el.dataset.k, left = p.buffs[k] || 0;
        el.lastChild.style.width = Math.max(0, left / (max[k] || 1)) * 100 + "%";
        const t = left.toFixed(1) + "s"; if (el.children[2].textContent !== t) el.children[2].textContent = t;
      }
    }
    const ch = p.swing.st === "charge" ? p.swing.charge : 0;
    const c = $(".charge i", this.root); c.style.width = ch * 100 + "%"; c.classList.toggle("full", ch >= 1);
    if (!ch) delete c.parentNode.dataset.tier;
    const d = $(".dash i", this.root); d.style.width = (1 - p.dashCd / p.d.dashCd) * 100 + "%"; d.parentNode.classList.toggle("ready", p.dashCd <= 0);
    const S = SKILL[p.skill], m = this.skillM || (this.skillM = $(".meter.skill", this.root));
    m.hidden = !S;
    if (S) {
      if (m.dataset.id !== S.id) { m.dataset.id = S.id; m.querySelector("em").textContent = S.name; m.style.setProperty("--sk", S.color); }
      m.firstChild.style.width = (1 - p.skillCd / S.cd) * 100 + "%";
      m.classList.toggle("ready", p.skillCd <= 0); m.classList.toggle("active", !!(p.buffs[S.id] || p.buffs.awaken));
      m.classList.toggle("sealed", !!p.buffs.confiscated);
    }
    // Awakening bar: fills up, then glows; while awake it does NOT refill (match.gainAwk): it drains with the time left, a countdown
    const A = AWAKEN[p.skill], aw = this.awM || (this.awM = $(".meter.awaken", this.root));
    aw.hidden = !A;
    if (A) {
      const on = p.buffs.awaken > 0;
      aw.firstChild.style.width = Math.max(0, Math.min(1, on ? p.buffs.awaken / A.dur : p.awk)) * 100 + "%";
      aw.classList.toggle("ready", !on && p.awk >= 1); aw.classList.toggle("on", on); aw.classList.toggle("sealed", !on && !!p.buffs.confiscated);
      const t = on ? `${A.name} · ${Math.ceil(p.buffs.awaken)}s` : p.awk >= 1 ? "AWAKEN!" : "Awakening";
      if (aw.dataset.t !== t) { aw.dataset.t = t; aw.querySelector("em").textContent = t; }
    }
    this.horizonHud(p, mt); this.cupidHud(p, mt);
  }
  // Cupidium racket: numbers from match.cupid.info
  cupidHud(p, mt) {
    const I = mt?.cupid?.info(p), R = this.root, dock = this.cuDock || (this.cuDock = $(".cudock", R)), q = (c) => (this.cuq ||= {})[c] || (this.cuq[c] = $(".hzt." + c, R));
    dock.hidden = !I; if (!I) return;
    const he = q("hearts"), ki = q("kiss"), bl = q("bloom"), st = q("streak"), sl = q("steal"), secs = (n) => `${Math.ceil(n)}s`;
    he.hidden = I.hearts < 0; setF(he, Math.max(0, I.hearts) / 3); he.classList.toggle("ready", I.hearts >= 3); setT(he, "em", `${I.hearts}/3`);
    const act = (el, show, on, left, cd, word) => { el.hidden = !show; if (!show) return; setF(el, on ? 1 : 1 - left / cd); el.classList.toggle("ready", !on && left <= 0); el.classList.toggle("on", on); setT(el, "em", on ? word : left > 0 ? secs(left) : "READY"); };
    act(ki, I.kiss, I.kissOn, I.kissLeft, 15, "next shot"); act(bl, I.bloom, I.bloomOn, I.bloomLeft, 20, secs(I.bloomLeft));
    st.hidden = I.streak < 0; if (I.streak >= 0) { setT(st, "b", `Streak ${I.streak}`); setT(st, "em", I.next ? `${I.next[0] - I.streak} to ${I.next[1]}` : "CUPID'S ARROW"); setF(st, I.next ? I.streak / I.next[0] : 1); st.classList.toggle("on", !I.next); }
    sl.hidden = I.steal < 0; if (I.steal >= 0) { setT(sl, "em", I.steal ? `+${I.steal * 0.5} stats` : "0/3"); setF(sl, I.steal / 3); sl.classList.toggle("idle", !I.steal); }
  }
  // Event Horizon racket: black hole cooldown + Tidal Lock well (R2+); numbers come from match.horizonInfo
  horizonHud(p, mt) {
    const I = mt?.horizonInfo?.(p), R = this.root, q = (c) => (this.hzq ||= {})[c] || (this.hzq[c] = $(".hzt." + c, R));
    const dock = this.hzDock || (this.hzDock = $(".hzdock", R)), side = this.hzSide || (this.hzSide = $(".hzside", R));
    dock.hidden = !I; if (!I) { side.hidden = true; return; }
    const bh = q("horizon"), tw = q("tidal"), ph = q("photon"), ms = q("mass"), th = q("throne"), sl = q("sling"), dl = q("dilate");
    tw.hidden = !I.tidal; ph.hidden = !I.photon; ms.hidden = !(I.mass >= 0); th.hidden = !I.throne; sl.hidden = !I.sling; dl.hidden = !I.dil;
    side.hidden = ms.hidden && th.hidden;
    const secs = (n) => `${Math.ceil(n)}s`;
    const act = (el, on, left, cd) => { setF(el, on ? 1 : 1 - left / cd); el.classList.toggle("ready", !on && left <= 0); el.classList.toggle("on", on); setT(el, "em", on ? "ON" : left > 0 ? secs(left) : "READY"); };
    if (I.sling) act(sl, I.slOn, I.slLeft, I.slCd);
    if (I.dil) act(dl, I.dlOn, I.dlLeft, I.dlCd);
    // black hole: fills over the cooldown
    setF(bh, 1 - I.left / I.cd); bh.classList.toggle("ready", I.left <= 0); setT(bh, "em", I.left > 0 ? secs(I.left) : "READY");
    if (I.tidal) {   // Tidal Lock (R2+): idle until you smash; then the well's time left drains the fill
      const on = I.well > 0; setF(tw, on ? I.well / I.wellMax : 0); tw.classList.toggle("on", on); tw.classList.toggle("idle", !on);
      setT(tw, "b", on ? "Tidal Lock well" : "Tidal Lock"); setT(tw, "em", on ? I.well.toFixed(1) + "s" : "smash to set");
      tw.title = "Tidal Lock: your smash leaves a well that drags their returns";
    }
    if (I.photon) {   // Photon Sphere (R3+): charges left this rally, the gap between them on the fill
      const ready = I.phLeft > 0 && I.phWait <= 0, n = `${Math.max(0, I.phLeft)}/2`;
      setF(ph, I.phLeft <= 0 ? 0 : 1 - I.phWait / I.phGap); ph.classList.toggle("ready", ready); ph.classList.toggle("idle", I.phLeft <= 0);
      setT(ph, "em", I.phLeft <= 0 ? n : ready ? `READY · ${n}` : `${secs(I.phWait)} · ${n}`);
    }
    if (I.mass >= 0) {   // Mass (R4+) / Galactic Core (R5) take turns: the pill shows whichever your NEXT hit gets
      const core = !I.massNext && I.throne;
      ms.dataset.mode = core ? "core" : "mass"; setF(ms, core ? I.gcPct / 20 : I.mass / I.massMax); ms.classList.toggle("ready", !core && I.mass >= I.massMax);
      setT(ms, "b", core ? "Galactic Core" : "Mass"); setT(ms, "em", core ? (I.gcPct > 0 ? `+${I.gcPct}%` : "next hit") : I.mass >= I.massMax || I.massNext ? "next hit" : `×${I.mass}`);
    }
    if (I.throne) {   // Schwarzschild Throne (R5): fill, then the domain's time left, then the perks-off wait
      const on = I.thrT > 0, off = !on && I.off > 0, full = !on && !off && I.thr >= 1;
      setF(th, on ? I.thrT / I.thrDur : off ? 0 : I.thr); th.classList.toggle("ready", full); th.classList.toggle("on", on); th.classList.toggle("idle", off);
      setT(th, "b", off ? "Perks off" : "Throne"); setT(th, "em", on ? secs(I.thrT) : off ? secs(I.off) : full ? "READY" : `${Math.floor(I.thr * 100)}%`);
    }
  }
  // arrow at the screen edge pointing at an off-screen shuttle (x, y in NDC; angle in rad), with its height
  offscreen(show, x, y, ang, height) {
    const a = this.arrow || (this.arrow = $(".offarrow", this.root));
    a.classList.toggle("show", show);
    if (!show) return;
    a.style.left = (x * 0.5 + 0.5) * 100 + "%"; a.style.top = (-y * 0.5 + 0.5) * 100 + "%";
    a.firstChild.style.transform = `rotate(${-ang}rad)`;
    a.lastChild.textContent = height > 0.5 ? height.toFixed(0) + "m" : "";
  }
  onMenu(fn) {
    let armed = 0;
    const label = () => "Menu · " + keyName(binds().menu);
    this.menuBtn.textContent = label();
    this.menuBtn.onclick = (e) => {
      e.stopPropagation();
      if (armed) { clearTimeout(armed); fn(); return; }
      this.menuBtn.textContent = "Leave the match? Click again"; this.menuBtn.classList.add("armed");
      armed = setTimeout(() => { armed = 0; this.menuBtn.textContent = label(); this.menuBtn.classList.remove("armed"); }, 2500);
    };
  }
  lockState(on) { this.root.classList.toggle("unlocked", !on); }
  dispose() { this.root.remove(); }
}

function keyHint() {
  const b = binds(), mv = [b.forward, b.left, b.back, b.right].map(keyName);
  const wasd = mv.every((k) => k.length === 1) ? mv.join("") : mv.join(" ");
  return `${wasd} move · Mouse look + aim · ${keyName(b.swing)} swing (hold = power) · ${keyName(b.jump)} jump · ${keyName(b.dash)} dash · ${keyName(b.skill)} skill · ${keyName(b.awaken)} awaken · Wheel zoom · Hold ${keyName(b.cursor)} for cursor · ${keyName(b.menu)} menu`;
}
