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
      h("div", { class: "meters" },
        h("div", { class: "meter charge" }, h("i"), h("span", {}, "Power")),
        h("div", { class: "meter dash" }, h("i"), h("span", {}, "Dash", h("kbd", {}, keyName(binds().dash)))),
        h("div", { class: "meter skill", hidden: true }, h("i"), h("span", {}, h("em", {}), h("kbd", {}, keyName(binds().skill)))),
        h("div", { class: "meter awaken", hidden: true }, h("i"), h("span", {}, h("em", {}, "Awakening"), h("kbd", {}, keyName(binds().awaken)))),
        h("div", { class: "meter horizon", hidden: true }, h("i"), h("span", {}, h("em", {}, "Black hole"))),
        h("div", { class: "meter tidal", hidden: true }, h("i"), h("span", {}, h("em", {}, "Tidal Lock"))),
        h("div", { class: "meter photon", hidden: true }, h("i"), h("span", {}, h("em", {}, "Photon Sphere"))),
        h("div", { class: "meter mass", hidden: true }, h("i"), h("span", {}, h("em", {}, "Mass"))),
        h("div", { class: "meter throne", hidden: true }, h("i"), h("span", {}, h("em", {}, "Schwarzschild Throne")))),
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
      const on = Object.keys(DEBUFF).filter((k) => p.buffs[k] > 0), key = on.join();
      for (const k of Object.keys(max)) if (!on.includes(k)) delete max[k];
      for (const k of on) max[k] = Math.max(max[k] || 0, p.buffs[k]);
      if (L.dataset.k !== key) {
        L.dataset.k = key; L.innerHTML = "";
        for (const k of on) L.append(h("div", { class: "dbchip", style: `--dc:${DEBUFF[k].color}`, "data-k": k },
          h("b", {}, DEBUFF[k].name), h("span", {}, DEBUFF[k].fx || ""), h("em", {}), h("i", {})));
      }
      for (const el of L.children) {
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
    this.horizonHud(p, mt);
  }
  // Event Horizon racket: black hole cooldown + Tidal Lock well (R2+); numbers come from match.horizonInfo
  horizonHud(p, mt) {
    const I = mt?.horizonInfo?.(p), hm = this.hzM || (this.hzM = $(".meter.horizon", this.root)), tm = this.twM || (this.twM = $(".meter.tidal", this.root));
    const pm = this.phM || (this.phM = $(".meter.photon", this.root));
    hm.hidden = !I; tm.hidden = !I?.tidal; pm.hidden = !I?.photon;
    if (!I) return;
    hm.firstChild.style.width = (1 - I.left / I.cd) * 100 + "%"; hm.classList.toggle("ready", I.left <= 0);
    const t = I.left > 0 ? `Black hole · ${Math.ceil(I.left)}s` : "Black hole READY";
    if (hm.dataset.t !== t) { hm.dataset.t = t; hm.querySelector("em").textContent = t; }
    const mm = this.msM || (this.msM = $(".meter.mass", this.root));
    mm.hidden = !(I.mass >= 0);
    if (I.mass >= 0) {   // Mass (R4+): stacks this rally, as pips
      mm.firstChild.style.width = (I.mass / I.massMax) * 100 + "%"; mm.classList.toggle("ready", I.mass >= I.massMax);
      const v = I.massNext ? `Mass ${"●".repeat(I.mass)}${"○".repeat(I.massMax - I.mass)}` : I.gcPct > 0 ? `Galactic Core +${I.gcPct}%` : `Mass next hit`;
      if (mm.dataset.t !== v) { mm.dataset.t = v; mm.querySelector("em").textContent = v; }
    }
    const tm2 = this.thM || (this.thM = $(".meter.throne", this.root));
    tm2.hidden = !I.throne;
    if (I.throne) {   // Schwarzschild Throne (R5): fill bar, then the domain's time left, then the perks-off wait
      const on = I.thrT > 0, w = on ? I.thrT / I.thrDur : I.off > 0 ? 0 : I.thr;
      tm2.firstChild.style.width = w * 100 + "%"; tm2.classList.toggle("ready", !on && I.thr >= 1 && I.off <= 0); tm2.classList.toggle("on", on);
      const v = on ? `Throne · ${Math.ceil(I.thrT)}s` : I.off > 0 ? `Perks off · ${Math.ceil(I.off)}s` : I.thr >= 1 ? `THRONE READY · ${keyName(binds().throne)}` : `Throne ${Math.floor(I.thr * 100)}%`;
      if (tm2.dataset.t !== v) { tm2.dataset.t = v; tm2.querySelector("em").textContent = v; }
    }
    if (I.photon) {   // Photon Sphere (R3+): charges left this rally, and the wait between the two
      const ready = I.phLeft > 0 && I.phWait <= 0;
      pm.firstChild.style.width = (I.phLeft <= 0 ? 0 : 1 - I.phWait / I.phGap) * 100 + "%"; pm.classList.toggle("ready", ready);
      const v = I.phLeft <= 0 ? "Photon · used up" : I.phWait > 0 ? `Photon · ${Math.ceil(I.phWait)}s` : `Photon READY · ${I.phLeft}/2`;
      if (pm.dataset.t !== v) { pm.dataset.t = v; pm.querySelector("em").textContent = v; }
    }
    if (!I.tidal) return;
    const on = I.well > 0;
    tm.firstChild.style.width = (on ? I.well / I.wellMax : 0) * 100 + "%"; tm.classList.toggle("on", on);
    const u = on ? `Tidal Lock well · ${I.well.toFixed(1)}s` : "Tidal Lock · smash to set";
    if (tm.dataset.t !== u) { tm.dataset.t = u; tm.querySelector("em").textContent = u; }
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
