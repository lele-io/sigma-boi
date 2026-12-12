import { bossDef } from "./bosses.js";
import { simulate, solveShot, COURT } from "./shuttle.js";

// Difficulty tiers by skill level: Easy 0.2, Normal 0.3, Hard 0.4 (the earlier Normal), Expert 0.85 (the earlier Hard, made consistent:
// same speed and reactions, but steady placement, aim and drive power instead of random swings in quality — `steady`).
//   react: [base, slope] -> reaction delay = base - slope * level     smash: chance to smash a high ball (null = from level)
//   err: placement error scale   hunt: how hard it aims for open space (null = 0.4 + level)
//   shot / loft / pull: non-smash shot speed, chance of a lofted shot, pull of the aim toward the receiver
//   smashSpeed / smashPull: smash speed factor, smash aim pull toward the receiver   pace: whole-match shuttle pace   rackets: max rarity tier
//   net: 0..1 skill at shots that drop near the net (faster read, run, lower and closer pickup, less misjudging)
//   smashD: [reaction factor, chance] smash defense on that share of incoming smashes: faster reaction + swing assist + dash to it
//   (Normal..Nightmare; owner 2026-12-08: hardest bots couldn't return smashes, so Expert got it and every tier reads more of them)
//   smashMiss: chance a smash simply beats the bot (late read), so returns stay below 1 - smashMiss (Nightmare ≤ 80%, Expert 70%, Hard 65%, Normal 50%)
export const TIERS = {
  easy:   { net: 0, netMiss: 0.3, react: [0.42, 0.2], smash: 0.05, err: 1.1, hunt: 0.1, shot: 0.78, loft: 0.85, pull: 0.5, smashSpeed: 0.86, smashPull: 0.65, pace: 0.85, rackets: 1 },
  normal: { net: 0.35, netMiss: 0.14, react: [0.42, 0.2], smash: 0.2, err: 0.8, hunt: 0.25, shot: 0.82, loft: 0.75, pull: 0.35, smashSpeed: 0.91, smashPull: 0.4, pace: 0.93, rackets: 3, smashD: [0.4, 0.7], smashMiss: 0.5 },
  hard:   { net: 0.65, netMiss: 0.08, react: [0.42, 0.32], smash: 0.2, err: 0.5, hunt: null, shot: 0.86, loft: 0.6, pull: 0.2, smashSpeed: 0.91, smashPull: 0.4, pace: 1, rackets: 3, smashD: [0.35, 0.8], smashMiss: 0.35 },
  expert: { net: 0.85, netMiss: 0.04, react: [0.42, 0.32], smash: null, err: 0.35, hunt: null, shot: 1, loft: 0, pull: 0, smashSpeed: 0.96, smashPull: 0, pace: 1, rackets: 5, steady: true, smashD: [0.3, 0.85], smashMiss: 0.3 },
  // Nightmare (1.0): instant reactions, and every shot is aimed at the spot that is hardest to reach from where you are (hardestAim)
  // owner (2026-12-06): "11-2'd it". Nightmare now reads smashes (smashD, it had none), reacts faster, aims tighter and gets a
  // stat boost on enemy bots (NIGHTMARE_MUL, main.botPlayers)
  nightmare: { net: 1, netMiss: 0.01, react: [0.1, 0], smash: 0.8, err: 0.05, smashD: [0.2, 0.9], smashMiss: 0.2, hunt: null, shot: 1, loft: 0, pull: 0, smashSpeed: 1, smashPull: 0, pace: 1, rackets: 5, steady: true, hardest: true },
};
export const tierOf = (level) => (level < 0.25 ? "easy" : level < 0.35 ? "normal" : level < 0.7 ? "hard" : level < 0.95 ? "expert" : "nightmare");
export const tierFor = (level) => TIERS[tierOf(level)];

export class BotBrain {
  constructor(match, player, level = 0.5) {
    this.m = match; this.p = player; this.level = level;
    this.plan = null; this.replanT = 0; this.serveT = 0; this.held = 0; this.wantSmash = false;
    this.aim = [0, 0]; this.lastHitSeen = -1;
    // difficulty knobs. Easy (0.2) reacts late, moves at ~80% speed, rarely dashes or jumps, and almost never smashes.
    const T = (this.tier = tierFor(level));
    this.react = T.react[0] - T.react[1] * level;   // Easy 0.38 s, Normal 0.36 s, Hard 0.29 s, Expert 0.15 s
    this.speedMul = Math.min(1, 0.72 + 0.4 * level);
    this.smashOnly = !!(player.boss && bossDef(player.boss).smashOnly);
    this.wall = !!player.wall;   // The Wall: never smashes, instant reactions (match.wallSave catches whatever it still can't reach)
    if (this.wall) this.react = 0.05;
    this.smashChance = this.wall ? 0 : this.smashOnly ? 1 : T.smash ?? Math.min(0.92, level * 1.05);   // Easy 5%, Normal / Hard 20%, Expert ~90%, Ironclad always
    this.dashes = level >= 0.3;
  }

  think(dt) {
    const m = this.m, p = this.p, sh = m.shuttle;
    const inp = { mx: 0, mz: 0, jump: false, dash: false, swing: false, aim: this.aim, assist: !!this.vsSmash };
    const home = m.homeFor(p);
    let goal = { x: home[0] + (this.homeX || 0) * p.side, z: home[1] + (this.homeZ || 0) }, urgent = false;   // (Endless: homeX / homeZ fit your style)

    if (m.state === "serve") {
      if (m.server === p) {
        this.serveT += dt;
        if (this.serveT > 0.9 + Math.random() * 0.05) { this.pickAim(true); inp.swing = this.serveT < 0.97; if (this.serveT > 1.0) this.serveT = 0; }
        return inp;
      }
    } else this.serveT = 0;

    if (m.state === "rally" && sh.flying && sh.lastTeam !== p.team) {
      if (sh.hitId !== this.lastHitSeen) {
        // smash defense (tier.smashD): react faster to an incoming smash and let the swing fire when it reaches the racket
        this.vsSmash = m.lastHit?.kind === "smash" && !!this.tier.smashD && Math.random() < this.tier.smashD[1];   // only on some smashes
        this.lastHitSeen = sh.hitId; this.plan = null; this.replanT = this.react * (this.vsSmash ? this.tier.smashD[0] : 1); this.pickAim(false);
        // owner (2026-12-08): never a sure thing, at most ~80% of smashes come back: tier.smashMiss = chance to be beaten by one
        if (m.lastHit?.kind === "smash" && Math.random() < (this.tier.smashMiss ?? 0)) { this.vsSmash = false; this.replanT += 0.6; }
        // net shots (owner: harder bots return drops near the net more often): tier.net speeds the read and the run
        // owner: not a 100% guarantee: tier.netMiss = chance to misread a net drop (late read, no net skill on it)
        const nd = !this.wall && this.netDrop(), miss = nd && Math.random() < (this.tier.netMiss ?? 0.3);
        this.netK = nd && !miss ? this.tier.net || 0 : 0;
        this.replanT *= 1 - 0.5 * this.netK;
        this.netMissed = miss; if (miss) this.replanT += 0.45 + Math.random() * 0.35;   // read it late and run at it slowly
        this.smashRoll = Math.random() < this.smashChance; // decided once per incoming shot (was re-rolled every tick)
        this.techRoll = Math.random() < 0.5;   // bosses: use the technique on about half the incoming shots (when it's ready)
        this.power = this.level < 0.3 ? Math.random() * 0.35 : this.tier.steady ? 0.42 + 0.08 * Math.random() : 0.3 + 0.7 * Math.random() * this.level; // non-smash charge
      }
      // a juke fools the bot's prediction: it reacts to the swerve after (most of) its reaction delay
      if (sh.juked === sh.hitId && this.jukeSeen !== sh.hitId) { this.jukeSeen = sh.hitId; this.replanT = Math.max(this.replanT, this.react * 0.8); }
      this.replanT -= dt;
      if (this.replanT <= 0) { this.plan = this.intercept(); this.replanT = 0.12; }
      if (this.plan && this.amChaser()) {
        const pl = this.plan, f = p.facing;
        goal = { x: pl.x - f.x * 0.45 + f.z * 0.2, z: pl.z - f.z * 0.45 - f.x * 0.2 };
        const dist = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z), tLeft = pl.t - m.flightT;
        urgent = dist > p.d.move * Math.max(0.05, tLeft - 0.1);
        if (urgent && dist > (this.vsSmash ? 1.2 : 2.2) && p.dashCd <= 0 && (this.dashes || this.vsSmash || Math.random() < 0.01)) inp.dash = true;   // smash defense: dash for it
        // jump for high balls: take off so the apex lines up with contact
        const tUp = p.d.jump / 24;
        if (pl.y > 2.35 && p.onGround && tLeft < tUp + 0.05 && tLeft > tUp - 0.12 && dist < 1.6 && (this.smashRoll || this.level > 0.6)) inp.jump = true;
        // Nightmare: just before contact, re-aim at the hardest spot for the receiver as they stand now
        if (this.tier.hardest && tLeft < 0.32 && this.hardFor !== sh.hitId) { this.hardFor = sh.hitId; this.hardestAim(pl); }
        // The Wall from stage 1 (1500 shots): more and more of its returns go to the hardest spot (rolled once per shot)
        else if (this.wall && tLeft < 0.32 && this.hardFor !== sh.hitId) { this.hardFor = sh.hitId; if (Math.random() < Math.min(0.9, wallStage(this.m.stats.rally) * WALL_HARD)) this.hardestAim(pl); }
        // power swing: smash high balls (how often depends on skill), charge in advance
        this.wantSmash = ((pl.y > 2.1 || this.smashOnly) && this.smashRoll) || !!p.arm.verdict || !!p.arm.splitter;
        inp.maxPower = this.wall ? Math.min(0.45, this.power) : this.wantSmash ? 1 : this.power; // a bot that didn't plan a smash can't stumble into one by over-charging
        if (p.swing.st === "idle" || p.swing.st === "charge") {
          const chargeLead = this.wantSmash ? p.d.chargeTime * (0.6 + 0.4 * this.level) : 0.12 + p.d.chargeTime * (this.power || 0);
          if (this.netMissed ? tLeft < -0.14 : tLeft < chargeLead + 0.1) inp.swing = true;   // a misread net drop is swung at too late
          // release just before the shuttle's closest pass to the racket (the hit window lasts ~0.17 s)
          if (p.swing.st === "charge") {
            const ca = this.closest();
            if (ca.d < p.d.reach * 0.95 && ca.t < 0.07) inp.swing = false;
            if (ca.t > 0.5 && tLeft < -0.2) inp.swing = false;
          }
        }
      }
    } else { this.plan = null; this.wantSmash = false; }

    // Event Horizon R5: open Schwarzschild Throne as soon as it is full, while a shot comes at us
    if ((p.thr || 0) >= 1 && !(p.thrT > 0) && m.state === "rally" && sh.flying && sh.lastTeam !== p.team) inp.throne = true;
    // techniques (bosses): fire it while a shot comes at us (next-shot ones then shape the return), awaken as soon as the bar is full
    if (p.skill && m.state === "rally" && !p.buffs.confiscated) {
      if (p.awk >= 1 && !p.buffs.awaken && sh.flying && sh.lastTeam !== p.team) inp.awaken = true;
      else if (this.techRoll && !p.behind && p.skillCd <= 0 && sh.flying && sh.lastTeam !== p.team && m.flightT > 0.15) { inp.skill = true; this.techRoll = false; }
    }

    // drift a little toward the shuttle's side when idle, like a real player covering
    if (!this.plan || !this.amChaser()) { goal.z += (sh.p[2] - goal.z) * 0.25; }
    const dx = goal.x - p.pos.x, dz = goal.z - p.pos.z, dl = Math.hypot(dx, dz);
    if (dl > 0.15) { const s = Math.min(1, dl / 0.6); inp.mx = (dx / dl) * s; inp.mz = (dz / dl) * s; }
    if (!urgent && !this.plan) { inp.mx *= 0.7; inp.mz *= 0.7; }
    const spd = (this.plan && this.netK ? this.speedMul + (1 - this.speedMul) * this.netK : this.speedMul) * (this.netMissed ? 0.8 : 1);
    inp.mx *= spd; inp.mz *= spd;
    if (p.behind) { inp.mx = inp.mz = 0; inp.jump = inp.dash = inp.swing = false; }   // Founding Titan: watches from behind his titans
    return inp;
  }

  // closest approach of the shuttle to my racket over the next half second (assuming I keep moving as now)
  closest() {
    const sh = this.m.shuttle, p = this.p, hc = p.hitCenter();
    const vx = p.pos.x - p.prevPos.x, vz = p.pos.z - p.prevPos.z; // per tick
    let best = { d: 1e9, t: 0 }, n = 0;
    simulate({ p: [...sh.p], v: [...sh.v], s: sh.s, t: sh.t, dv: sh.dv || 0 }, 0.5, (st, t) => {
      const k = t * 60;
      const d = Math.hypot(st.p[0] - (hc.x + vx * k), st.p[1] - hc.y, st.p[2] - (hc.z + vz * k));
      if (d < best.d) best = { d, t };
    });
    const d0 = Math.hypot(sh.p[0] - hc.x, sh.p[1] - hc.y, sh.p[2] - hc.z);
    if (d0 <= best.d) best = { d: d0, t: 0 };
    return best;
  }

  amChaser() {
    // of my team, chase only if I'm the closest to the planned contact point
    const pl = this.plan; if (!pl) return false;
    const me = Math.hypot(pl.x - this.p.pos.x, pl.z - this.p.pos.z);
    for (const q of this.m.players) if (q !== this.p && q.team === this.p.team) {
      const d = Math.hypot(pl.x - q.pos.x, pl.z - q.pos.z);
      if (d < me - 0.4) return false;
    }
    return true;
  }

  // does the incoming shot come down on my side within 3.2 m of the net?
  netDrop() {
    const sh = this.m.shuttle, r = simulate({ p: [...sh.p], v: [...sh.v], s: sh.s, t: sh.t, dv: sh.dv || 0 }, 4);
    return !r.hitNet && Math.sign(r.land[0]) === this.p.side && Math.abs(r.land[0]) < 3.2;
  }

  // earliest point on the predicted flight we can get to in time
  intercept() {
    const m = this.m, p = this.p, sh = m.shuttle;
    const maxH = 1.25 + p.d.reach * 0.85 + (p.d.jump * p.d.jump) / 48 * 0.9;
    let best = null, last = null, n = 0;
    simulate({ p: [...sh.p], v: [...sh.v], s: sh.s, t: sh.t, dv: sh.dv || 0 }, 4, (st, t) => {
      if (best || n++ % 3) return;
      const [x, y, z] = st.p;
      const nk = this.netK || 0;   // net-shot skill: take it closer to the net and lower
      if (Math.sign(x) !== p.side || Math.abs(x) < 0.4 - 0.2 * nk) return;
      if (y < 0.35 - 0.18 * nk) return;
      last = { x, y, z, t: m.flightT + t };
      if (y > maxH) return;
      const travel = Math.max(0, Math.hypot(x - p.pos.x, z - p.pos.z) - p.d.reach * 0.6);
      const need = travel / (p.d.move + (p.dashCd <= 0 ? 3 : 0)) + 0.05;
      if (need <= t) best = { x, y, z, t: m.flightT + t };
    });
    let pl = best || last;
    if (!pl) return null;
    // weaker bots misjudge a bit
    const err = (1 - this.level) * this.tier.err * (1 - 0.8 * (this.netK || 0));
    return { ...pl, x: pl.x + (Math.random() - 0.5) * err, z: pl.z + (Math.random() - 0.5) * err };
  }

  // hardest spot to return: score a grid of targets by how much time the best-placed opponent would have to spare
  // (a quick estimate), then fly the 4 worst-for-them shots for real and keep the one with the least spare time
  hardestAim(pl) {
    const m = this.m, p = this.p, ox = -p.side, L = COURT.halfL, W = COURT.halfW;
    const opp = m.players.filter((q) => q.team !== p.team); if (!opp.length) return;
    const from = [pl.x, pl.y, pl.z], speed = 0.9 * p.d.shot * (1 + 0.62 * (this.wantSmash ? 1 : this.power || 0.5));
    const pred = opp.map((q) => ({ q, x: q.pos.x + q.vel.x * 0.25, z: q.pos.z + q.vel.z * 0.25 }));
    const cands = [];
    for (const d of [1.3, 2.6, 4, 5.5, 7, L - 0.5]) for (const z of [-W + 0.5, -3, -1.5, 0, 1.5, 3, W - 0.5]) {
      const x = ox * d, D = Math.hypot(x - from[0], z - from[2]), estT = 0.3 + D / (0.55 * speed);
      let slack = -1e9;
      for (const o of pred) slack = Math.max(slack, estT - Math.max(0, Math.hypot(o.x - x, o.z - z) - o.q.d.reach * 0.8) / o.q.d.move);
      cands.push({ x, z, slack });
    }
    cands.sort((a, b) => a.slack - b.slack);
    let best = null;
    for (const c of cands.slice(0, 4)) {
      const sol = solveShot(from, [c.x, c.z], speed, 0, 0, { clear: 0.3 });
      if (sol.err > 1.2) continue;
      let slack = -1e9;
      for (const o of pred) {
        const maxH = 1.25 + o.q.d.reach * 0.85 + (o.q.d.jump * o.q.d.jump) / 48 * 0.9;
        let s = -1e9, n = 0;
        simulate({ p: [...from], v: sol.v, s: 0, t: 0, dv: 0 }, 4, (st, t) => {
          if (n++ % 3) return;
          const [x, y, z] = st.p;
          if (Math.sign(x) !== o.q.side || y < 0.35 || y > maxH) return;
          s = Math.max(s, t - Math.max(0, Math.hypot(x - o.x, z - o.z) - o.q.d.reach * 0.8) / (o.q.d.move + (o.q.dashCd <= 0 ? 3 : 0)));
        });
        slack = Math.max(slack, s);
      }
      if (!best || slack < best.slack) best = { x: c.x, z: c.z, slack };
    }
    best = best || cands[0];
    this.aim = [best.x, best.z];
  }

  pickAim(serve) {
    const opp = this.m.players.filter((q) => q.team !== this.p.team);
    const ox = -this.p.side, L = COURT.halfL, W = COURT.halfW;
    let best = null;
    for (let i = 0; i < 14; i++) {
      const depth = serve ? 5 + Math.random() * 3.2 : 1.6 + Math.random() * (L - 2.1);
      const x = ox * depth, z = (Math.random() * 2 - 1) * (W - 0.6);
      let dmin = 99; for (const q of opp) dmin = Math.min(dmin, Math.hypot(q.pos.x - x, q.pos.z - z));
      const score = dmin * (this.tier.hunt ?? 0.4 + this.level) + Math.random() * (this.tier.steady ? 1.0 : 2.5); // Easy / Normal barely hunt open space; Expert picks steadily
      if (!best || score > best.s) best = { x, z, s: score };
    }
    const e = (1 - this.level) * 1.4; // sloppy bots sometimes hit long or wide
    this.aim = [best.x + ox * (Math.random() - 0.3) * e, best.z + (Math.random() - 0.5) * e];
  }
}
// The Wall's stages (owner, 2026-12-11: "at 1500 it gets stronger, at 2000 even stronger, then every 1k"): 0 below 1500 shots,
// 1 from 1500, 2 from 2000, 3 from 3000, 4 from 4000 ... Each stage raises its speed cap (match.computeShot) and how often it
// aims at the hardest spot for you (WALL_HARD per stage, like Nightmare's re-aim)
export const wallStage = (r) => (r < 1500 ? 0 : r < 2000 ? 1 : 2 + Math.floor((r - 2000) / 1000));
const WALL_HARD = 0.3;
// enemy Nightmare bots play with these stat multipliers (main.botPlayers)
export const NIGHTMARE_MUL = { move: 1.12, reach: 1.1, shot: 1.06, dashCd: 0.85 };
