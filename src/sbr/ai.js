// The rivals: they ride the racing line with the same physics as you, brake for corners, drift the long ones, pull out to pass, close the door,
// use ramps, coins, slipstream and items, and make small mistakes (more at easier levels). Light rubber-banding keeps the field together.
import { clamp, rng } from "./track.js";
import { angle } from "./rider.js";

export class Brain {
  constructor(race, r, level) {
    this.R = race; this.r = r; this.k = level; this.rnd = rng(r.i * 911 + 5 + (race.seed | 0)); this.lane = 0; this.want = (this.rnd() - 0.5) * 2.4; this.err = 0; this.errT = 2 + this.rnd() * 5; this.startAt = null; this.itemT = 0; this.style = this.rnd();
    this.v = race.lineV; this.mist = 0;
  }
  think(dt) {
    const { R, r, k } = this, T = R.T, top = R.top, s = r.surf.cut ? r.N.s : r.N.s, v = Math.max(8, r.sp), I = { steer: 0, gas: true, brake: false, drift: false, item: false };
    // mistakes: a late braking point or a wandering line now and then
    if ((this.errT -= dt) < 0) { this.errT = 3 + this.rnd() * 6; this.err = (this.rnd() - 0.5) * (1.06 - k) * 22; this.mist = this.rnd() < (1.02 - k) * 2.2 ? 1.1 : 0; }
    const look = 7 + v * 0.42, p = T.at(s + look), j = p.j, w = p.w - 1.7;
    // traffic: move beside somebody slower in front; leaders drift towards a chaser's side to defend
    let side = 0, near = 99; for (const o of R.riders) { if (o === r || o.dead || o.gone) continue; const dx = o.x - r.x, dz = o.z - r.z, al = dx * Math.sin(r.hd) + dz * Math.cos(r.hd), la = -dx * Math.cos(r.hd) + dz * Math.sin(r.hd); if (al > 0.5 && al < 5 + v * 0.32 && Math.abs(la) < 2.3 && o.sp < r.sp + 1.2 && al < near) { near = al; side = la > 0 ? -1 : 1; if (r.draft < 1.1 && al > 5 && o.sp > r.sp - 1) side *= 0.15; } else if (k > 0.97 && al < -2 && al > -11 && Math.abs(la) < 4 && o.sp > r.sp) this.want += clamp(la, -1, 1) * dt * 1.5; }
    const line = T.line[j]; let goal = line + this.want * 0.5 + this.err * 0.5; if (side) { this.dodge = side * 3.1; this.dodgeT = 0.5; } if (this.dodgeT > 0) { this.dodgeT -= dt; goal += this.dodge; } else if (Math.abs(this.want) > 1.6) this.want *= 0.99;
    // things worth a small detour: pads, ramps, crates, coins; things to ride around: dropped traps, thin ice
    let bd = 1e9; for (const g of R.goodies(s, 12, 62)) { const d = Math.abs(g.d - goal) + g.ds * 0.05 - g.v; if (Math.abs(g.d - line) < 4.8 && d < bd) { bd = d; this.good = g.d; } } if (bd < 4.5 && !side) goal += (this.good - goal) * 0.8;
    for (const b of R.bad(s, 30)) { const d = goal - b.d; if (Math.abs(d) < 2.4) goal = b.d + (d >= 0 ? 2.6 : -2.6); }
    this.lane += (clamp(goal, -w, w) - this.lane) * Math.min(1, dt * 2.4);
    const q = T.at(s + look, this.lane), a = angle(Math.atan2(q.x - r.x, q.z - r.z) - r.hd); I.steer = clamp(-a * 3.1, -1, 1);
    // corners: the line's speed profile, braking late by mistake sometimes
    const vt = this.v[T.at(s + v * 0.12).j] * (0.94 + k * 0.09) + this.mist * 5; if (r.sp > vt + 2.2) I.brake = true; else if (r.sp > vt) I.gas = false;
    // drifting: hold it through a bend that lasts
    const c0 = T.curv[T.at(s + v * 0.25).j], c1 = T.curv[T.at(s + v * 0.9).j]; if (r.drift) { const c = T.curv[T.at(s + 4).j]; I.drift = c * r.drift.dir > 0.0055 || (r.drift.tier < 1 && c0 * r.drift.dir > 0.004); if (a * -r.drift.dir < -0.55 || r.surf.off) I.drift = false; I.steer = clamp(-a * 3.4 - r.drift.dir * 0.35, -1, 1); I.brake = r.sp > vt * 1.22 + 2; I.gas = true; }
    else if (k > 0.9 && !r.air && !r.held && Math.abs(c0) > 0.0115 && c0 * c1 > 0 && Math.abs(c1) > 0.009 && r.sp > top * 0.55 && this.style < k * 0.95) { I.drift = true; I.steer = Math.sign(c0) * Math.max(0.3, Math.abs(I.steer)); }
    if (r.air > 0.16 && !r.small && !r.trick && !r.held && this.rnd() < dt * 9 * k) I.drift = true;
    // stuck against something: back off and turn
    if (r.sp < 4 && R.t > 3 && !r.spin && !r.dead) { this.stuck = (this.stuck || 0) + dt; if (this.stuck > 1.1) { I.gas = false; I.brake = true; I.steer *= -1; if (this.stuck > 2.6) { this.stuck = 0; r.respawn("stuck"); } } } else this.stuck = 0;
    // items: each one when it makes sense
    if (r.item && !r.roll) { this.itemT += dt; if (this.itemT > 1.2 + this.style * 2.5 && R.items.worth(r)) { I.item = true; this.itemT = 0.4; } } else this.itemT = 0;
    // light rubber band, measured from the nearest human
    const gap = R.humanGap(r); r.lv = k * (gap > 0 ? 1 - clamp((gap - 45) / 260, 0, 1) * 0.06 : 1 + clamp((-gap - 60) / 260, 0, 1) * 0.05);
    return I;
  }
}
