// Steel Ball Run: everything that shows how fast you are and that you are speeding up (owner 2026-12-15: "like driving empire or mario kart").
// Dial bottom left (needle, gait zones, chevrons that light up with the acceleration, red when slowing), streaks from the screen edges that
// grow with speed, dust from the hooves, and a kick (dust burst + streaks + camera) the moment a gallop gets going. `accel` is smoothed m/s².
import * as THREE from "three";
import { h } from "../ui.js";
import { fxK } from "../gfx.js";

const MAX = 25, A0 = -120, SWEEP = 240, R = 78, CX = 100, CY = 96;   // dial: m/s at full scale (90 km/h), angles in degrees, 0 = up
const ZONES = [[0, 8.5, "#cfd8dc", "Trot"], [8.5, 15.2, "#ffd23d", "Canter"], [15.2, MAX, "#ff6a2a", "Gallop"]];
const ang = (v) => A0 + SWEEP * Math.min(1, v / MAX);
const pt = (a, r) => [CX + Math.sin(a * Math.PI / 180) * r, CY - Math.cos(a * Math.PI / 180) * r].map((n) => n.toFixed(1)).join(" ");
const arc = (a, b, r) => `M${pt(a, r)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${pt(b, r)}`;
const LEN = R * SWEEP * Math.PI / 180, CHEV = 5, LINES = 70, DUST = 46;

export class SpeedFx {
  constructor(race) {
    this.race = race; this.accel = 0; this.last = 0; this.kick = 0; this.fast = false; this.emit = 0;
    let ticks = "";
    for (let k = 0; k <= 90; k += 10) { const a = ang(k / 3.6), big = k % 30 === 0; ticks += `<path d="M${pt(a, R - 9)}L${pt(a, R - (big ? 18 : 13))}" class="${big ? "big" : ""}"/>`; if (big) { const [x, y] = pt(a, R - 28).split(" "); ticks += `<text x="${x}" y="${+y + 4}">${k}</text>`; } }
    this.dial = h("div", { class: "sbr-dial" });
    this.dial.innerHTML = `<svg viewBox="0 0 200 178"><circle cx="${CX}" cy="${CY}" r="${R + 3}" class="face"/><path d="${arc(A0, A0 + SWEEP, R)}" class="bed"/>${ZONES.map(([a, b, c]) => `<path d="${arc(ang(a) + 1, ang(b) - 1, R + 9)}" stroke="${c}" class="zone"/>`).join("")}
      <path d="${arc(A0, A0 + SWEEP, R)}" class="fill" stroke-dasharray="0 999"/><g class="ticks">${ticks}</g><g class="needle"><path d="M${CX - 4} ${CY}L${CX} ${CY - R + 12}L${CX + 4} ${CY}z"/><circle cx="${CX}" cy="${CY}" r="7"/></g>
      <text x="${CX}" y="138" class="num">0</text><text x="${CX}" y="153" class="unit">km/h</text></svg><div class="sbr-chev">${"<i></i>".repeat(CHEV)}</div><div class="sbr-gait"></div>`;
    const q = (s) => this.dial.querySelector(s);
    this.el = { fill: q(".fill"), needle: q(".needle"), num: q(".num"), gait: q(".sbr-gait"), chev: [...this.dial.querySelectorAll(".sbr-chev i")] };
    this.cv = h("canvas", { class: "sbr-lines" }); this.g = this.cv.getContext("2d");
    this.lines = Array.from({ length: LINES }, (_, i) => ({ a: (i + Math.random()) / LINES * Math.PI * 2, t: Math.random(), v: 0.8 + Math.random() * 0.9, w: 0.6 + Math.random() }));
    // dust pool
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(0.55, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.tex = new THREE.CanvasTexture(c); this.sand = new THREE.Color(race.T.S.trail).lerp(new THREE.Color("#fff1d8"), 0.45);
    this.dust = Array.from({ length: DUST }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; race.scene.add(s); return { s, t: 9, life: 1, v: new THREE.Vector3(), r: 1 }; });
    this.di = 0;
  }
  puff(r, size, up) {
    const d = this.dust[this.di = (this.di + 1) % DUST], T = this.race.T, wet = T.wet(r.x, r.z), side = Math.random() - 0.5, back = 0.9 + Math.random() * 0.8;
    const fx = Math.sin(r.hd), fz = Math.cos(r.hd), x = r.x - fx * back + fz * side * 1.1, z = r.z - fz * back - fx * side * 1.1;
    d.s.position.set(x, T.height(x, z) + 0.25, z); d.v.set(fx * r.sp * 0.25 + fz * side * 3, up * (0.6 + Math.random() * 0.8), fz * r.sp * 0.25 - fx * side * 3);
    d.t = 0; d.life = 0.5 + Math.random() * 0.35; d.r = size * (0.7 + Math.random() * 0.6); d.s.visible = true; d.s.material.color.copy(wet ? WATER : this.sand);
  }
  update(dt) {
    const me = this.race.me; if (!me || !(dt > 0)) return;
    const raw = (me.sp - this.last) / dt; this.last = me.sp; this.accel += (THREE.MathUtils.clamp(raw, -14, 8) - this.accel) * (1 - Math.exp(-dt * 9));
    const on = me.sp > 1, up = this.accel > 0.6, down = this.accel < -2.5, K = fxK();
    // the gallop kicks in: one burst
    const fast = me.sp > 15.2 && up; if (fast && !this.fast) { this.kick = 1; for (let i = 0; i < 10 * K; i++) this.puff(me, 0.85, 2.2); }
    this.fast = me.sp > 14.6 && (this.fast || fast); this.kick = Math.max(0, this.kick - dt * 1.6);
    // dial
    const E = this.el, z = ZONES.findIndex(([, b]) => me.sp < b), Z = ZONES[z < 0 ? 2 : z], f = Math.min(1, me.sp / MAX);
    E.needle.setAttribute("transform", `rotate(${(A0 + SWEEP * f + (me.sp > 18 ? Math.sin(this.race.t * 40) * 0.7 : 0)).toFixed(1)} ${CX} ${CY})`);
    E.fill.setAttribute("stroke-dasharray", `${(LEN * f).toFixed(1)} 999`); E.fill.setAttribute("stroke", Z[2]);
    const n = String(Math.round(me.sp * 3.6)); if (E.num.textContent !== n) E.num.textContent = n;
    const lit = up ? Math.min(CHEV, Math.ceil(this.accel / 1.1)) : down ? Math.min(CHEV, Math.ceil(-this.accel / 2.6)) : 0;
    E.chev.forEach((c, i) => (c.className = i < lit ? "on" : "")); this.dial.classList.toggle("down", down); this.dial.classList.toggle("up", up && on);
    const gait = me.spent ? "Spent" : me.air ? "Jump" : down ? "Slowing" : me.sp < 1 ? "Stopped" : me.sp < 5 ? "Walk" : Z[3]; if (E.gait.textContent !== gait) E.gait.textContent = gait;
    // dust: every horse near the camera, more at a gallop and while pushing off
    this.emit += dt * K;
    if (this.emit > 0.045) { this.emit = 0; for (const r of this.race.riders) { if (r.sp < 5 || r.air || r !== me && (Math.hypot(r.x - me.x, r.z - me.z) > 45 || Math.random() < 0.6)) continue;
      const push = r === me ? Math.max(0, this.accel) / 6 : 0; if (Math.random() < r.sp / 26 + push * 0.5) this.puff(r, 0.55 + r.sp / 30 + push * 0.5, 1); } }
    for (const d of this.dust) { if (d.t >= d.life) { d.s.visible = false; continue; } d.t += dt; const k = d.t / d.life; d.s.position.addScaledVector(d.v, dt); d.s.scale.setScalar(d.r * (0.6 + k * 1.8)); d.s.material.opacity = 0.5 * (1 - k); }
    this.draw(dt, K);
  }
  // streaks: none at a canter, light at a gallop, strong while speeding up and on the kick; they run outward from the middle
  draw(dt, K) {
    const me = this.race.me, w = this.cv.clientWidth >> 1, hh = this.cv.clientHeight >> 1, g = this.g;
    const want = Math.min(1, Math.max(0, (me.sp - 12) / 10) * 0.55 + Math.max(0, this.accel) / 6 * 0.4 * Math.min(1, me.sp / 6) + this.kick * 0.5); this.s = (this.s || 0) + (want - (this.s || 0)) * Math.min(1, dt * 8);
    if (this.s < 0.03) { if (this.drawn) { g.clearRect(0, 0, this.cv.width, this.cv.height); this.drawn = false; } return; }
    if (this.cv.width !== w || this.cv.height !== hh) { this.cv.width = w; this.cv.height = hh; }
    g.clearRect(0, 0, w, hh); this.drawn = true; g.lineCap = "round";
    const D = Math.hypot(w, hh) / 2, gold = this.fast || this.kick > 0, n = LINES * Math.max(0.4, K);
    for (let i = 0; i < n; i++) {
      const L = this.lines[i]; L.t += dt * L.v * (1 + this.s * 1.6); if (L.t > 1) { L.t = 0; L.a = Math.random() * Math.PI * 2; }
      const r0 = D * (0.5 + L.t * 0.5), len = D * (0.08 + 0.26 * this.s) * L.w, c = Math.cos(L.a), s = Math.sin(L.a);
      g.globalAlpha = Math.min(1, this.s * 1.35) * Math.sin(Math.PI * Math.min(1, L.t * 1.1)); g.strokeStyle = gold && i % 3 === 0 ? "#ffc93a" : "#fff"; g.lineWidth = L.w * (0.9 + this.s * 1.5);
      g.beginPath(); g.moveTo(w / 2 + c * r0, hh / 2 + s * r0); g.lineTo(w / 2 + c * (r0 + len), hh / 2 + s * (r0 + len)); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // camera: sits back and widens while you push, snaps forward as it settles
  get pull() { return THREE.MathUtils.clamp(this.accel / 6, -0.6, 1) * 1.1 + this.kick * 0.7; }
  get fov() { return Math.max(0, this.accel) / 6 * 4 + this.kick * 6; }
  dispose() { this.tex.dispose(); }
}
const WATER = new THREE.Color("#e8f7ff");
