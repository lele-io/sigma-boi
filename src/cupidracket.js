// The Cupidium racket's powers (owner's spec, 2026-12-14). Rank index = p.rank (0 = R1 .. 4 = R5); every power checks it.
//   (owner 2026-12-15: R1 and R4 swapped places: the roses come first, the hearts at R4)
//   R1 Rose Garden        every other smash plants a thorn rose at its landing spot.                       Full Bloom (active, `bloom`, F)
//   R2 Red String of Fate a string from the hand to where the opponents' shot will land; 25% faster toward it for 1 s
//   R3 Steal Your Heart   points won move ±0.5 of every stat (max 3 stacks); points lost give them back.   Thorned Kiss (active, `kiss`, E)
//   R4 Heart Containers   PERFECT hits fill hearts (max 3); a shot about to land in the holder's court that they can't reach breaks one and is
//                         fired back at the most open spot as a heart arrow. The player it is aimed at is Lovestruck until their next hit.
//   R5 Cupid's Arrow      PERFECT streak in one rally: 5 = next shot pink + faster, 10 = wings + no reach help for them, 20 = racket head ×3
// Who decides: the holder's client tags its own hits (hit `cu`), the host / offline decides the heart saves and where kiss roses grow, and
// everything countable (hearts, streak, smashes, stolen hearts) is counted from the hits and points on every client, so nobody has to
// send it. Slows and roots are applied by each client to its own player / the host's bots, like every other debuff.
// Clips: hits carry `cu`, the rest are ["cu", type, ...] events (see `replay`). Looks: cupidfx.js.
import * as THREE from "three";
import { RACKET } from "./rackets.js";
import { COURT } from "./shuttle.js";
import { CupidFx, BigHead } from "./cupidfx.js";
import { h } from "./ui.js";
import { sfx } from "./sfx.js";

export const CU = {
  HEARTS: 3, SAVE_POWER: 0.55, LOVE_T: 2, LOVE_K: 0.8,          // Heart Containers / Lovestruck
  STRING_T: 1, STRING_K: 1.25, STRING_COS: 0.5,                   // Red String: s, speed, cos 60°
  STEAL: 0.5, STEAL_MAX: 3,                                       // Steal Your Heart
  KISS_CD: 15, KISS_SLOW: 1, SLOW: 0.7,                           // Thorned Kiss; SLOW = speed on a rose / after a kiss
  ROSE_T: 5, ROSE_R: 0.8,                                         // thorn roses
  BLOOM_CD: 20, BLOOM_R: 1, ROOT_T: 0.7, RUSH_T: 3, RUSH_K: 1.15, // Full Bloom
  FIVE: 5, FIVE_K: 1.15, GOD: 10, ARROW: 20, BIG: 3, BIG_REACH: 1.4,              // Cupid's Arrow
};
// hit tags (bits of hit.cu)
const T_SAVE = 1, T_KISS = 2, T_FIVE = 4, T_GOD = 8, T_LOVE = 16;   // T_LOVE: hit by a Lovestruck player
const PINK = "#ff5c9a", RED = "#ff2c4c", GOLD = "#ffd25c";
const R2 = (n) => Math.round(n * 100) / 100;
export const isCupid = (p) => !!p && RACKET[p.racketId]?.perk?.id === "cupidium";

export class CupidPowers {
  constructor(m) { this.m = m; this.fx = null; this.st = new Map(); this.on = false; this.rush = new Map(); }
  // nothing is built unless someone in the match holds the racket
  fxOn() { return this.fx || (this.fx = new CupidFx(this.m.scene)); }
  S(p) { let s = this.st.get(p); if (!s) this.st.set(p, s = { hearts: 0, streak: 0, smash: 0, steal: [], kissAt: 0, bloomAt: 0, kiss: false, five: false, wings: false, big: 0 }); return s; }
  get holders() { return this.m.players.filter(isCupid); }
  mine(p) { return p === this.m.local || p.kind === "bot"; }
  debuff(q, id, dur) {
    const m = this.m; if (m.replay) return; if (q.buffs.armored || q.buffs.berserk) return;
    if (this.mine(q)) { const was = q.buffs[id] || 0; q.buffs[id] = Math.max(was, dur); if (!was) { q.refreshD(); if (q === m.local && dur > 0.3) m.ui?.debuffHit?.(id); } }
  }

  // ---------------------------------------------------------------- shaping a shot (match.computeShot0 / tryHit / reachFor)
  shotK(p) { return isCupid(p) && this.S(p).five && !this.saving ? CU.FIVE_K : 1; }
  // Lovestruck: that whole flight runs ×0.8 (like the Time Dilation Field). Scaling the launch speed instead did not work: the aim solver
  // made up for it on long shots.
  flightK() { return this.slow != null && this.slow === this.m.shuttle.hitId ? CU.LOVE_K : 1; }
  tag(p, hit) {   // the hitter's own client, right after computeShot
    if (hit.kind === "serve") return; if (p.buffs.lovestruck > 0) hit.cu = T_LOVE;
    if (!isCupid(p)) return; const s = this.S(p); let c = hit.cu || 0;
    if (s.kiss) c |= T_KISS; if (s.five) c |= T_FIVE; if ((p.rank | 0) >= 4 && hit.pf && s.streak + 1 === CU.GOD) c |= T_GOD;
    if (c) hit.cu = c;
  }
  noReachHelp() { return this.god != null && this.god === this.m.shuttle.hitId; }   // God of Cupidium's shot: no extra reach against it
  // Red String: faster while running toward the landing spot
  moveK(p, mx, mz) {
    const s = this.fx?.strings.get(p.id); if (!s || s.end != null || this.m.time - s.born > CU.STRING_T) return 1;
    const dx = s.x - p.pos.x, dz = s.z - p.pos.z, l = Math.hypot(dx, dz), n = Math.hypot(mx, mz);
    return l > 0.25 && n > 0.1 && (dx * mx + dz * mz) / (l * n) > CU.STRING_COS ? CU.STRING_K : 1;
  }

  // ---------------------------------------------------------------- R4: a heart breaks and fires the shot back (host / offline)
  save() {
    const m = this.m, sh = m.shuttle;
    if (m.state !== "rally" || !sh.flying || sh.netted || (m.net && !m.opts.isHost)) return false;
    if (!(sh.p[1] < 0.5 && sh.v[1] < 0) || Math.abs(sh.p[0]) > COURT.halfL + 0.05 || Math.abs(sh.p[2]) > COURT.halfW + 0.05) return false;
    const p = this.holders.find((q) => q.team !== sh.lastTeam && sh.p[0] * q.side > 0.3 && this.S(q).hearts > 0 && !this.canReach(q));
    if (!p) return false;
    sh.p[1] = 0.7; m.prevShuttle.set(...sh.p);
    const pw = p.swing.power; p.swing.power = CU.SAVE_POWER; this.saving = true; let hit;
    try { hit = m.computeShot(p, m.openSpot(p), false, 0.2); } finally { this.saving = false; p.swing.power = pw; }
    hit.base = sh.hitId; hit.pf = 0; hit.cu = T_SAVE;
    m.applyHit(hit); m.net?.send({ k: "hit", ...hit, rt: Math.round(m.net.rtt * 1000) / 1000 });
    return true;
  }
  // "can't reach it" = it is outside their reach, or they already swung and missed / are still recovering
  canReach(p) {
    const s = this.m.shuttle.p, c = p.hitCenter(), d = Math.hypot(s[0] - c.x, s[1] - c.y, s[2] - c.z);
    return d <= this.m.reachFor(p) && p.swing.st !== "recover" && !(p.swing.st === "swing" && p.swing.hit);
  }

  // ---------------------------------------------------------------- every hit, on every client (and in clips, with a short `h`)
  onHit(h, p) {
    if (!this.on && !this.holders.length) return; this.on = true;
    const m = this.m, cu = h.cu || 0, live = !m.replay, at = new THREE.Vector3(...h.p), L = live ? m.landing : null;
    const fx = this.fxOn(); this.plantDue(); this.slow = cu & T_LOVE ? m.shuttle.hitId : null; if (this.slow != null && L) L.t /= CU.LOVE_K;
    if (fx.arrow && !(cu & T_SAVE)) { fx.showArrow(null, false); fx.hearts.burst(at, 10, { speed: 3, size: 0.1, life: 0.8 }); }   // back to a shuttle
    for (const s of fx.strings.values()) s.end ??= m.clock();
    if (p?.buffs.lovestruck) { delete p.buffs.lovestruck; p.refreshD(); }   // (its slower shot was already worked out)
    // a kissed shot comes back: the one who returned it is pricked and a rose grows under them
    const K = this.kiss; this.kiss = null;
    if (K && p && p.team !== K.team && live) { this.debuff(p, "thorned", CU.KISS_SLOW); m.ui?.popGlowC?.("THORNED KISS!", RED); if (m.authority) this.growKiss(K, p.pos.x, p.pos.z); }
    this.trail = cu & T_KISS ? "kiss" : cu & T_FIVE ? "five" : cu & T_GOD ? "god" : null;
    this.god = cu & T_GOD ? m.shuttle.hitId : null;
    if (isCupid(p)) {
      const s = this.S(p), r = p.rank | 0;
      if (cu & T_SAVE) {
        s.hearts = Math.max(0, s.hearts - 1); fx.showArrow(p.racketObj, true); fx.flash(at, 2.6, "#ff9fc4", 0.26); fx.wave(at.x, at.z, 2.6, 0.5, PINK); fx.hearts.burst(at, 18, { speed: 4.5, size: 0.13, life: 1.1 });
        if (p.team === m.local?.team) m.ui?.popGlowC?.("HEART CONTAINER!", PINK); sfx.cupSave?.();
        if (L) { let q = null, bd = 1e9; for (const o of m.players) if (o.team !== p.team && !o.behind) { const d = Math.hypot(o.pos.x - L.x, o.pos.z - L.z); if (d < bd) { bd = d; q = o; } } if (q) this.debuff(q, "lovestruck", CU.LOVE_T); }
      } else if (h.kind !== "serve") {
        s.five = false; if (cu & T_KISS) { s.kiss = false; this.kiss = { team: p.team, by: p.id }; }
        if (h.pf) {
          if (r >= 3 && s.hearts < CU.HEARTS) { s.hearts++; if (p === m.local) sfx.cupFill?.(s.hearts); }
          s.streak++; if (r >= 4) this.milestone(p, s, at);
        } else s.streak = 0;
        if (h.kind === "smash" && ++s.smash % 2 === 0 && L && L.id !== -1) this.due = { by: p.id, L };   // the rose comes up when the smash gets there
      }
    }
    // Red String: the opponents hit toward a holder's side
    if (L && L.id !== -1 && p) for (const q of this.holders) if ((q.rank | 0) >= 1 && q.team !== p.team && L.x * q.side > 0) this.tie(q, L.x, L.z);
    if (this.trail) m.fx.setTrail({ kiss: RED, five: "#ff4fa0", god: GOLD }[this.trail], 1.1, this.trail === "kiss" ? 0.35 : 0.6);
  }
  milestone(p, s, at) {
    const m = this.m, fx = this.fx, say = (t, c) => m.ui?.popGlowC?.(t, c);
    if (s.streak === CU.FIVE) { s.five = true; say("ONE IN A CUPIDIUM!", PINK); fx.hearts.burst(at, 20, { speed: 4, size: 0.14, life: 1.2 }); sfx.cupLift?.(); }
    else if (s.streak === CU.GOD) { s.wings = true; say("GOD OF CUPIDIUM!", GOLD); sfx.cupPetals?.(); fx.wave(p.pos.x, p.pos.z, 4, 0.7, GOLD); m.fx.shake(0.3); }
    else if (s.streak === CU.ARROW) {
      say("CUPID'S ARROW!", "#ff8fc0"); sfx.cupWhoosh?.(0.9); s.big = 1; s.grow = null;
      fx.skyArrow(p.racketObj, () => { s.grow = m.clock(); m.fx.shake(1); sfx.cupBurst?.(); if (p === m.local) m.fovKick = Math.max(m.fovKick || 0, 14); });
      p.cuBig = CU.BIG_REACH; p.refreshD();
    }
  }
  tie(q, x, z) {
    const m = this.m, hand = new THREE.Vector3(); this.m.rec?.event("cu", "s", q.id, R2(x), R2(z));
    this.fxOn().string(q.id, { x, z, t0: m.clock(), born: m.time, hand: () => (q.hand ? q.hand.getWorldPosition(hand) : hand.copy(q.pos).setY(1)) });
  }
  swerved() {   // the shot swerved: the string follows the new landing spot (match.onJuke)
    const L = this.m.landing; if (!L || !this.fx) return;
    for (const [id, s] of this.fx.strings) if (s.end == null) { s.x = L.x; s.z = L.z; this.m.rec?.event("cu", "m", id, R2(L.x), R2(L.z)); }
  }

  // ---------------------------------------------------------------- roses
  plant(by, x, z, life, age = 0) {
    const p = this.m.players.find((q) => q.id === by); if (!p) return;
    this.m.rec?.event("cu", "r", by, R2(x), R2(z), R2(life)); this.fxOn().plant({ x, z, life, by, team: p.team, t0: this.m.clock() - age }); if (!age) sfx.cupThorn?.();
  }
  // Rose Garden: plant the waiting rose at the smash's landing spot (swerve included), when it lands or is returned
  plantDue() {
    const D = this.due; this.due = null; if (!D || this.m.replay) return; const { x, z } = D.L;
    if (Math.abs(x) <= COURT.halfL && Math.abs(z) <= COURT.halfW) this.plant(D.by, x, z, CU.ROSE_T);
  }
  growKiss(K, x, z) { this.plant(K.by, x, z, CU.ROSE_T); if (this.m.net) this.m.net.send({ k: "cu", a: "r", id: K.by, x: R2(x), z: R2(z) }); }
  // ---------------------------------------------------------------- actives
  canKiss(p) { return isCupid(p) && (p.rank | 0) >= 2; }
  canBloom(p) { return isCupid(p); }
  busy() { const m = this.m; return m.cine || m.clash || m.thrCine || m.replay; }
  useKiss(p) {
    const m = this.m, s = this.S(p); if (!this.canKiss(p) || m.time < s.kissAt || this.busy() || (m.state !== "rally" && m.state !== "serve")) return;
    s.kissAt = m.time + CU.KISS_CD; m.net?.send({ k: "cu", a: "k", id: p.id }); this.kissGoes(p);
  }
  kissGoes(p) {
    const s = this.S(p), fx = this.fxOn(), at = p.racketObj.localToWorld(new THREE.Vector3(0, 0.5, 0)); this.m.rec?.event("cu", "k", p.id);
    s.kiss = true; fx.petals.burst(at, 22, { speed: 3, size: 0.12, life: 1.2 }); fx.flash(at, 1.3, "#ff6f8a", 0.2); sfx.cupString?.(); if (p === this.m.local) this.m.ui?.popGlowC?.("NEXT SHOT: THORNED KISS", RED);
  }
  useBloom(p) {
    const m = this.m, s = this.S(p); if (!this.canBloom(p) || m.time < s.bloomAt || this.busy() || m.state !== "rally") return;
    s.bloomAt = m.time + CU.BLOOM_CD; m.net?.send({ k: "cu", a: "b", id: p.id }); this.bloomGoes(p);
  }
  bloomGoes(p) {
    const m = this.m, fx = this.fxOn(), now = m.clock(); m.rec?.event("cu", "b", p.id); let n = 0;
    for (const r of fx.roses) if (r.team === p.team && r.tb == null && r.t < r.life) {
      r.bloom(now); n++;
      for (const q of m.players) if (q.team !== p.team && Math.hypot(q.pos.x - r.x, q.pos.z - r.z) <= CU.BLOOM_R) { this.debuff(q, "cubound", CU.ROOT_T); fx.petals.burst(q.pos.clone().setY(0.6), 12, { speed: 3, size: 0.12 }); }
    }
    for (const q of m.players) if (q.team === p.team) { this.rush.set(q, now + CU.RUSH_T); fx.wave(q.pos.x, q.pos.z, 2.4, 0.6, "#ff6f9a"); if (!m.replay && this.mine(q)) { q.buffs.bloomrush = CU.RUSH_T; q.refreshD(); } }
    m.ui?.popGlowC?.("FULL BLOOM!", RED); if (n) m.fx.shake(0.5 + 0.15 * Math.min(3, n)); sfx.cupBloom?.(n);
  }

  // ---------------------------------------------------------------- points: Steal Your Heart + the end of the rally's streak powers
  // who lost the point (host / offline decides, sent with the point): the one whose shot failed, else whoever stood nearest to where it landed
  victim(team, reason, at) {
    const m = this.m, lose = m.players.filter((q) => q.team !== team && !q.behind); if (!lose.length || !this.holders.length) return null;
    const last = m.players.find((q) => q.id === m.shuttle.lastHitter); if (last && last.team !== team && reason !== "in") return last.id;
    const x = at?.[0] ?? m.shuttle.p[0], z = at?.[1] ?? m.shuttle.p[2]; return lose.sort((a, b) => Math.hypot(a.pos.x - x, a.pos.z - z) - Math.hypot(b.pos.x - x, b.pos.z - z))[0].id;
  }
  onPoint(team, vid) {
    const m = this.m; if (!this.holders.length) return; this.on = true; this.plantDue();
    for (const p of this.holders) {
      const s = this.S(p); if ((p.rank | 0) < 2) continue; const v = m.players.find((q) => q.id === vid);
      if (p.team === team && v && s.steal.length < CU.STEAL_MAX) {
        s.steal.push(v.id); p.addStats(CU.STEAL); v.addStats(-CU.STEAL); this.fly(v, p);
        if (p === m.local || v === m.local) m.ui?.popGlowC?.(p === m.local ? `HEART STOLEN ×${s.steal.length}` : "YOUR HEART WAS STOLEN", PINK);
      } else if (p.team !== team && s.steal.length) { const id = s.steal.pop(), q = m.players.find((o) => o.id === id); p.addStats(-CU.STEAL); if (q) { q.addStats(CU.STEAL); this.fly(p, q); } }
    }
    this.endRally();
  }
  fly(a, b) { const fx = this.fxOn(), p = a.pos.clone().setY(1.2), d = b.pos.clone().setY(1.2).sub(p); for (let i = 0; i < 12; i++) fx.hearts.add({ p: p.clone().addScaledVector(d, i * 0.02), v: d.clone().multiplyScalar(1.5 + i * 0.05).add(new THREE.Vector3((Math.random() - 0.5) * 2, 1.8 + Math.random(), (Math.random() - 0.5) * 2)), life: 0.95, size: i ? 0.09 : 0.24, hot: 0.4 }); }
  stolen(p) { let n = 0; for (const s of this.st.values()) for (const id of s.steal) if (id === p.id) n++; return n * CU.STEAL; }
  endRally() {
    for (const [p, s] of this.st) { s.streak = 0; s.five = false; s.wings = false; if (s.big) { s.big = 0; s.shrink = this.m.clock(); p.cuBig = 0; p.refreshD(); } }
    this.kiss = null; this.god = null; this.slow = null; this.trail = null;
    if (this.fx) { this.fx.showArrow(null, false); for (const s of this.fx.strings.values()) s.end ??= this.m.clock(); }
    for (const p of this.m.players) if (p.buffs.lovestruck) { delete p.buffs.lovestruck; p.refreshD(); }
  }

  // ---------------------------------------------------------------- every tick / frame
  tick() {
    if (this.due && (this.m.flightT >= this.due.L.t - 0.02 || !this.m.shuttle.flying)) this.plantDue();
    const R = this.fx?.roses; if (!R?.length || this.m.replay) return;
    for (const r of R) if (r.open) for (const q of this.m.players) if (q.team !== r.team && this.mine(q) && q.pos.y < 0.4 && Math.hypot(q.pos.x - r.x, q.pos.z - r.z) <= CU.ROSE_R) this.debuff(q, "thorned", 0.15);
  }
  render(dt, sp, cam) {
    const m = this.m, now = m.clock(); this.overlay();
    if (!this.on) { if (!this.holders.length) return; this.on = true; }
    const fx = this.fxOn(), d = Math.max(0, Math.min(0.1, now - (this.was ?? now))); this.was = now;
    if (m.replay && m.state === "serve" && this.lastState !== "serve") this.endRally(); this.lastState = m.state;
    const wear = []; for (const p of m.players) { const c = isCupid(p); if (!c && !fx.worn.has(p)) continue; const s = this.S(p), hide = m.firstPerson && p === m.local; wear.push([p, { hearts: c && !hide ? s.hearts : 0, steal: c ? s.steal.length : 0, wings: c && s.wings && !hide }]); if (c) this.head(p, s, now); }
    const sh = m.shuttle, v = new THREE.Vector3(...sh.v);
    if (fx.arrow) { if (!sh.flying) fx.showArrow(null, false); else { m.shuttleObj.visible = false; fx.moveArrow(sp, v, d); m.shHalo.visible = false; m.fx.setTrail("#ff3f86", 0.9, 0.5); } }
    if (this.trail && sh.flying && d) {
      this.acc = (this.acc || 0) + d * (this.trail === "kiss" ? 120 : 45); const set = this.trail === "kiss" ? fx.petals : this.trail === "god" ? fx.gold : fx.hearts;
      while (this.acc > 1) { this.acc--; set.add({ p: sp.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25)), v: v.clone().multiplyScalar(0.12), life: 0.9 + Math.random() * 0.6, size: this.trail === "kiss" ? 0.13 : 0.09, hot: 0.5 }); }
    }
    for (const [q, end] of this.rush) { if (now > end || now < end - CU.RUSH_T - 1) { this.rush.delete(q); continue; } if (d && Math.random() < d * 26) fx.petals.add({ p: q.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.1 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6)), v: new THREE.Vector3(0, 0.6, 0), life: 0.9, size: 0.10, hot: 0.4 }); }
    for (const p of this.holders) if (this.S(p).kiss && d && Math.random() < d * 18) fx.petals.add({ p: p.racketObj.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.3 + Math.random() * 0.4, 0)), v: new THREE.Vector3(0, -0.2, 0), life: 0.9, size: 0.08, hot: 0.6 });
    fx.update(d, now, cam, wear);
  }
  // the racket head at ×3 while Cupid's Arrow lasts; the arrow on the racket is gone while it flies
  head(p, s, now) {
    const o = p.racketObj, a = o?.getObjectByName("Arrow"); if (a) a.visible = !(this.fx.arrow && this.m.lastHit?.by === p.id) || !!this.m.replay;
    const k = s.big ? (s.grow != null ? Math.min(1, (now - s.grow) / 0.35) : 0) : s.shrink != null ? Math.max(0, 1 - (now - s.shrink) / 0.4) : 0;
    if (k > 0 && (!s.bh || s.bh.obj !== o)) { s.bh?.dispose(); s.bh = new BigHead(o, CU.BIG); s.bh.obj = o; }
    if (s.bh) { if (k > 0) s.bh.set(s.big ? 1 + 1.9 * (k - 1) ** 3 + 0.9 * (k - 1) ** 2 : k); else if (!s.big) { s.bh.dispose(); s.bh = null; s.shrink = null; } }
  }
  // Lovestruck: only the robbed player's own screen turns pink (CSS .cu-love)
  overlay() {
    const L = this.m.local, on = L?.buffs.lovestruck > 0; if (!on && !this.love) return;
    if (!this.love) { this.love = h("div", { class: "cu-love" }); this.m.ui?.root.prepend(this.love); void this.love.offsetWidth; } this.love.classList.toggle("on", !!on);
  }

  // ---------------------------------------------------------------- HUD numbers (ui.cupidHud)
  info(p) {
    if (!isCupid(p)) return null; const s = this.S(p), r = p.rank | 0, t = this.m.time;
    const next = s.streak < CU.FIVE ? [CU.FIVE, "One in a Cupidium"] : s.streak < CU.GOD ? [CU.GOD, "God"] : s.streak < CU.ARROW ? [CU.ARROW, "Arrow"] : null;
    return { hearts: r >= 3 ? s.hearts : -1, kiss: r >= 2, kissOn: s.kiss, kissLeft: Math.max(0, s.kissAt - t), bloom: true, bloomOn: p.buffs.bloomrush > 0, bloomLeft: Math.max(0, s.bloomAt - t),
      streak: r >= 4 ? s.streak : -1, next, steal: r >= 2 ? s.steal.length : -1 };
  }
  // late spectators / the stuck-game watchdog get the counts with the host's snapshot
  snap() { return this.on ? [...this.st].map(([p, s]) => [p.id, s.hearts, s.smash, s.streak, s.steal, s.wings ? 1 : 0]) : null; }
  restore(l) {
    if (!Array.isArray(l)) return;
    for (const p of this.m.players) p.addStats(-(p.statOff || 0));
    for (const [id, hearts, smash, streak, steal, wings] of l) {
      const p = this.m.players.find((q) => q.id === id); if (!isCupid(p)) continue; Object.assign(this.S(p), { hearts, smash, streak, steal: [...steal], wings: !!wings });
      for (const v of steal) { p.addStats(CU.STEAL); this.m.players.find((q) => q.id === v)?.addStats(-CU.STEAL); }
    }
  }
  // ---------------------------------------------------------------- network + clips
  onNet(m) {
    const p = this.m.players.find((q) => q.id === m.id); if (!isCupid(p) || this.m.state === "over") return;
    if (m.a === "r") { if (!this.m.authority) this.plant(p.id, +m.x || 0, +m.z || 0, CU.ROSE_T); return; }
    if (p === this.m.local || p.kind === "bot") return; if (m.a === "k") this.kissGoes(p); else if (m.a === "b") this.bloomGoes(p);
  }
  replay(e, age = 0) {   // [frame, "cu", type, ...]
    const [, , a, id, x, z, life] = e, p = this.m.players.find((q) => q.id === id); if (!p) return;
    if (a === "r") this.plant(id, x, z, life, age); else if (a === "k") this.kissGoes(p); else if (a === "b") this.bloomGoes(p);
    else if (a === "s") this.tie(p, x, z); else if (a === "m") { const s = this.fx?.strings.get(id); if (s) { s.x = x; s.z = z; } }
  }
  // scrubbing a clip: count everything again up to frame `f`, then put back the roses that are still alive
  seek(ev, f, hz) {
    if (!this.holders.length) return; const m = this.m, ui = m.ui; m.ui = null;
    for (const [p, s] of this.st) { s.bh?.dispose(); p.cuBig = 0; } this.st.clear(); this.fx?.clear(); for (const p of m.players) p.addStats(-(p.statOff || 0));
    for (const e of ev) {
      if (e[0] > f) break; const p = m.players.find((q) => q.id === e[2]);
      if (e[1] === "h" && isCupid(p)) { const s = this.S(p), cu = e[7] || 0; if (cu & T_SAVE) s.hearts = Math.max(0, s.hearts - 1); else if (e[3] !== "serve") { if (e[5]) { if ((p.rank | 0) >= 3) s.hearts = Math.min(CU.HEARTS, s.hearts + 1); s.streak++; } else s.streak = 0; if (!e[5]) continue; s.wings = (p.rank | 0) >= 4 && (s.wings || s.streak >= CU.GOD); if ((p.rank | 0) >= 4 && s.streak >= CU.ARROW) { s.big = 1; s.grow = -9; } } }
      else if (e[1] === "p") { for (const q of this.holders) { const s = this.S(q); s.streak = 0; s.wings = false; s.big = 0; if ((q.rank | 0) < 2) continue; const v = m.players.find((o) => o.id === e[4]); if (q.team === e[2] && v && s.steal.length < CU.STEAL_MAX) s.steal.push(v.id); else if (q.team !== e[2]) s.steal.pop(); } }
      else if (e[1] === "cu" && e[2] === "r" && (f - e[0]) / hz < e[6]) this.replay(e, (f - e[0]) / hz + 1e-3);
    }
    const last = ev.filter((e) => e[1] === "h" && e[0] <= f).pop(), by = last && (last[7] || 0) & T_SAVE && m.players.find((q) => q.id === last[2]);
    if (by && !ev.some((e) => e[1] === "p" && e[0] >= last[0] && e[0] <= f)) this.fxOn().showArrow(by.racketObj, true);   // landed in the middle of a heart arrow's flight
    m.ui = ui;
  }
  dispose() { for (const s of this.st.values()) s.bh?.dispose(); this.fx?.dispose(); this.love?.remove(); }
}
