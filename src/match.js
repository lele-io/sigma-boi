import * as THREE from "three";
import { getModel } from "./assets.js";
import { Player, TIER_COLORS, chargeTier } from "./player.js";
import { BotBrain, tierFor, wallStage } from "./bot.js";
import { FX, softGlow } from "./fx.js";
import { buildEnv } from "./env.js";
import { sfx } from "./sfx.js";
import { COURT, PHYS, step, solveShot, simulate, solveJuke, setCourtScale, releaseCourt } from "./shuttle.js";
import { buildCyberArena } from "./cyberarena.js";
import { buildBossArena } from "./bossarena.js";
import { startRumbling } from "./titans.js";
import { startDomain, DOMAIN_OF } from "./domain.js";
import { airCrack } from "./quakefx.js";
import { techGuide } from "./techguide.js";
import { RACKET } from "./rackets.js";
import { binds, keyName } from "./keybinds.js";
import { h } from "./ui.js";
import { typing } from "./input.js";
import { profile, update as saveUpdate } from "./save.js";
import { SKILL, DEBUFF, DEBUFF_BY, AWAKEN, AWAKEN_INSTANT_CD, AWAKEN_COLOR, skillGlyph } from "./skills.js";
import { Afterimages, SkillVFX } from "./skillfx.js";
import { bossDef, techK, ARENA_POOL } from "./bosses.js";
import { Recorder, ReplayDriver } from "./replay.js";
import { ClashPanels } from "./clashpanels.js";
import { buildMoonArena } from "./moonarena.js";
import { Liberation } from "./liberation.js";
import { Hollows } from "./hollow.js";
import { EndlessAdapter } from "./endless.js";
import { AwAbil, LN } from "./awabil.js";
import { upd } from "./flags.js";
import { rtBot, rtRefresh, rtRecord } from "./reactavg.js";
import { MassFX } from "./massfx.js";
import { HzFX } from "./hzfx.js";
import { startHorizonDomain } from "./horizondomain.js";
import { CupidPowers } from "./cupidracket.js";
const BOSS_AWK = 0.65;
const G0 = PHYS.g;   // normal shuttle gravity (Fly Me to the Moon lowers it for one match)   // owner: 1 was too often (2 by 2-4), 0.4 too rare; aim ~3-4 awakenings a game
const SWERVE_COLOR = "#fff0a8", SWERVE_TRAIL = "#ffc09a";   // pastel yellow puff, peach trail (text: yellow->peach gradient)
const keyNameOf = (a) => keyName(binds()[a]);

const TICK = 1 / 60;
const SMASH_DIVE = 60;   // m/s² extra downward pull on a smash once it's past the net
const QUAKE_STOP = 1.4;   // s (real time): Whitebeard's air crack puts the game in extreme slow motion while it spreads (0.5 s while he's awakened)
const QUAKE_SLOW = 0.04;  // sim speed during it (owner: "slow down by a million %", not a freeze)
const CLASH_READY = 2.6; // s (real time): the clash cutscene (two slanted panels, clashpanels.js) plays first and nobody's presses count yet
const CLASH = 10;        // s (real time): domain clash tug-of-war, played with key prompts (owner: precision, not mashing); ~11 prompts (was 6.5 s / ~5)
// Key prompts (owner's ref: AOTR's Female Titan tunnel QTE): a key letter appears in a small square, a bigger box shrinks onto it;
// press that key as the box closes. PERFECT / GOOD push your domain, a miss (wrong key, too early, too late) pushes nothing (owner).
const CL_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD"];
// owner (2026-12-10: "way too hard to win"): no timing any more. A key shows up, press it = full points (PERFECT, streak still counts);
// a wrong key = a miss; a prompt left alone for CL_WINDOW s runs out (miss). Your pace is yours: the faster you press, the more prompts.
const CL_WINDOW = 2;
const CL_PERFECT = 0.09, CL_GOOD = 0.22;   // s off the moment the box closes
const CL_PTS = { perfect: 3, good: 1.5, miss: 0 };
const clShrink = (t) => 0.62 - 0.17 * Math.min(1, Math.max(0, t) / CLASH);  // box closing time: faster as the clash goes on
const clGap = () => 0.2 + Math.random() * 0.15;                             // pause before the next prompt
// owner (2026-12-10: one early miss lost every clash vs hard bosses): the bar follows your RECENT prompts. Each prompt's points are added
// to a score that keeps CL_DECAY of itself first (~the last 3-4 prompts count), so a strong finish beats a bad start; the winner is
// decided on those recent scores. Humans also get a PERFECT streak: 2 in a row ×1.5, 3+ in a row ×2 (bots don't).
const CL_DECAY = 0.7;
const clStreakK = (n) => (n >= 3 ? 2 : n >= 2 ? 1.5 : 1);
// bots: one roll per prompt (same pace as yours): PERFECT 25% + 50%·level, GOOD 60% of the rest, else a miss
// (Easy ~1.6 points a prompt, Nightmare ~2.5; a human who perfects everything gets 3)
const clBotRoll = (lv) => { const r = Math.random(), pf = 0.25 + 0.5 * lv, gd = (1 - pf) * 0.6; return r < pf ? CL_PTS.perfect : r < pf + gd ? CL_PTS.good : 0; };
// One round, its mechanism rolled per clash (owner 2026-12-13, after Wayground's Tug of War mini-games): key prompts (above), button
// mash (Space / click), reaction time (press on GO, early = foul) or slice (move the mouse through the orbs, no click needed, fruit-ninja style; bombs
// cost points). The mode comes from both owners' ids + the clash count (same on every client); the host also sends it in "clp".
const SLICE_TRAIL = 0.3;   // s a cursor trail point stays (slice clash)
// slice clash shuttlecocks: positions / speeds in % of the screen per second, g = gravity. Plain projectile arcs (fruit-ninja style):
// thrown up at an angle from the bottom or from low on a side, they rise, peak and fall back out; the cork leads along the flight.
const SLICE_BOMBS = 2;   // guaranteed bombs per slice round (more can still come from the 15% roll)
const SLICE_MAX = 3;   // at most this many uncut shuttles on screen at once
const SLICE_PATTERNS = ["toss", "toss", "side"];
const rnd = (a, b) => a + Math.random() * (b - a), sgn = () => (Math.random() < 0.5 ? -1 : 1);
function sliceSpawn(pat) {
  if (pat === "side") {   // from low on the left / right edge, angled up and in
    const d = sgn(), y = rnd(68, 92), g = 75; return [{ x: 50 - d * 56, y, vx: d * rnd(22, 34), vy: -Math.sqrt(2 * g * (y - rnd(12, 32))), g }];   // peaks 12-32% from the top
  }
  // toss: up from the bottom at an angle, landing somewhere across the screen
  const x = rnd(12, 88), to = Math.max(8, Math.min(92, x + (x < 50 ? 1 : -1) * rnd(15, 50))), g = 80, vy = -Math.sqrt(2 * g * (110 - rnd(10, 30)));   // peaks 10-30% from the top
  const T = 2 * -vy / g + 0.2;   // about the time to fall back below the screen
  return [{ x, y: 110, vx: (to - x) / T, vy, g }];
}
const SHUTTLE_SVG = `<svg viewBox="0 0 100 100"><path class="sk" d="M16 6 L84 6 L64 62 L36 62 Z"/>
<path class="rib" d="M27 6 L42 62 M39 6 L47 62 M50 6 L50 62 M61 6 L53 62 M73 6 L58 62 M22 22 L78 22 M27 38 L73 38"/>
<rect class="band" x="34" y="58" width="32" height="7" rx="2"/><path class="cork" d="M35 64 L65 64 L65 72 A15 15 0 0 1 35 72 Z"/></svg>`;
const CL_MODES = ["keys", "mash", "react", "slice"];
const CLASH_AFTER = 2;   // s the game holds still after a clash, with the shuttle highlighted (renderPostClash)
const CL_DUR = { keys: CLASH, mash: 6, slice: 8 };   // react: 3 rounds (clashMode builds c.goAts)
const CL_REACT_N = 3, CL_REACT_LATE = 1.2, CL_REACT_GAP = 1.3;   // reaction rounds, "too slow" after GO, s from one GO to the next round's start
const CL_NAME = { keys: "Key prompts", mash: "Button mash", react: "Reaction time", slice: "Slice" };
const CL_TEXT = { keys: "PRESS THE KEY YOU SEE (W A S D)", mash: "MASH SPACE / CLICK!", react: "WAIT FOR GO… THEN PRESS SPACE / CLICK", slice: "SLICE THE SHUTTLES WITH YOUR MOUSE!" };
const clSeed = (a, b, n) => { let x = 7; for (const ch of `${a.id}|${b.id}|${n}`) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; return x; };
// bot reaction times: the average of every player's reaction presses ± 60 ms (reactavg.js; owner 2026-12-14: bots were too hard)
const CL_BAR_K = { react: 3 };   // react: the bar moves 3x per round won (1-0 = 60% of the way, 2-0 = all the way)
const clHit = (inp) => inp.pressed("Space") || inp.pressed("Mouse0");
const CLASH_HELP = 0.5;  // team clash: each teammate's points are worth half of the domain owner's
const BURNOUT = 6;       // s: losing a clash burns your technique out (sealed), like a JJK domain user after their domain
const CINE = 2.6;        // s (real time): awakening cutscene; the whole world nearly stops (online too, every client runs it)
const WARP = 0.3;        // Overclock: the world runs at 30% speed while the user runs (almost) in real time (3 sub-steps per tick)
const BOSS_INTRO = 6.2;  // s: Ironclad's entrance cutscene
const TITAN_SPEED = 0.7;  // and slower than a normal shot
const GHOST_CD = 1;       // Perona's Mini Hollows (ghostSave): one save per second (owner: 2.5 s, 1.5 s, "always", now 1 s)
const HORIZON_CD = 10;   // Event Horizon racket perk (horizonSave): one black-hole return per this many seconds (R1)
// owner, 2026-12-11/12: the cooldown shrinks with the fuse rank (R1..R5 = rank 0..4): 10 / 9 / 8 / 7 / 6.5 s
const HORIZON_CDS = [HORIZON_CD, 9, 8, 7, 6.5];
export const horizonCd = (rank) => HORIZON_CDS[Math.max(0, Math.min(4, rank | 0))];
// Tidal Lock (Event Horizon R2+): a smash leaves a gravity well where it will land; the opponents' next hit (while it lasts:
// the smash's flight + TIDAL_T) is dragged toward it: aimed TIDAL_PULL of the way to the well's line across the court and
// TIDAL_SHORT as deep. Made in applyHit on every client (deterministic), used up in computeShot by the hitter's client.
const TIDAL_T = 1.5, TIDAL_PULL = 0.5, TIDAL_SHORT = 0.72, TIDAL_FADE = 0.8;
// how long the well stays up after the smash lands, by fuse rank (index = p.rank, 0 = R1). The well stays for its whole time and
// drags EVERY opposing shot made while it is up, R2 included (owner); R3 / R4 / R5 last longer each
const TIDAL_TS = [TIDAL_T, TIDAL_T, 3, 4.5, 6];
export const tidalTime = (rank) => TIDAL_TS[Math.max(0, Math.min(TIDAL_TS.length - 1, rank | 0))];
// Photon Sphere (Event Horizon R3+, owner 2026-12-12): an opponent's smash that comes within PHOTON_R of the holder is caught in a half
// orbit around them (PHOTON_ORBIT s, the shuttle holds and circles) and slung back PHOTON_SPEED× faster at the most open spot of their
// court. PHOTON_N per rally (point), at least PHOTON_GAP s apart. Host / offline decides (photonSave); the hit carries `ps` (the orbit) so
// every client draws the same circle.
// Mass (Event Horizon R4+, owner 2026-12-12): every hit the holder makes in a rally adds a stack (max MASS_MAX, reset each point).
// A normal shot carrying n stacks gets n × MASS_DV m/s² of extra pull once past the net (the smash-dive mechanic, `dv`, so it stays
// deterministic online) and is re-solved with it, so it still lands where it was aimed, just plunging steeper and faster. Smashes
// / serves / special shots keep their own flight. Visuals: massfx.js (hit `ms` = stacks).
const MASS_DV = 1.5, MASS_MAX = 5;   // (1.8 -> 1.5: owner, 2026-12-12 "slightly nerf mass")
// Gravity Slingshot (Event Horizon R3+, bind `sling` E): for SLING_WIN s your reach grows SLING_REACH m (the shot is pulled to your
// racket) and the pulled return goes SLING_SPEED× faster; SLING_CD s cooldown. The hitter's own client decides (normal hit rules), the hit
// carries `gs` so every client draws the pull. Time Dilation Field (R4+, bind `dilate` F): for DIL_T s an opponent's shot on your side of the
// net steps DIL_K × as fast (stepShuttle; every client starts it from {k:"tdf"}, the next hit re-syncs the flight). DIL_CD s cooldown.
const SLING_CD = 12, SLING_WIN = 0.9, SLING_REACH = 1.5, SLING_SPEED = 1.1, DIL_CD = 18, DIL_T = 1.5, DIL_K = 0.6;
// owner 2026-12-12: Mass works on every OTHER hit of a rally (the holder's 2nd, 4th, 6th...); at R5 the hits in between are
// Galactic Core shots: +GC_STEP faster per hit you made this rally, max +GC_MAX (and the black hole on the racket grows with it)
const GC_STEP = 0.02, GC_MAX = 0.2;
// Event Horizon R5: DOMAIN EXPANSION · SCHWARZSCHILD THRONE (horizondomain.js). Bar fills from black-hole saves / photon catches / hits;
// THRONE_DUR s of rally time: black hole every THRONE_BH s, Photon Sphere unlimited (THRONE_PH s apart), foes `dilated` and their shots
// pulled THRONE_PULL toward the owner. Afterwards every Event Horizon perk is off THRONE_OFF s and the owner is `spent`.
const THRONE_CINE = 3.2, THRONE_DUR = 10, THRONE_BH = 2, THRONE_PH = 1, THRONE_PULL = 0.4, THRONE_OFF = 8;
const THRONE_FILL = { hz: 0.12, ps: 0.1, hit: 0.03 };   // (owner 2026-12-12: saves / catches were worth too much)
const PHOTON_R = 1.7, PHOTON_ORBIT = 0.4, PHOTON_SPEED = 1.3, PHOTON_N = 2, PHOTON_GAP = 3;
const KUMA_CD = 2.5;      // Kumacy (Perona's awakening) swats at most one shot per this many seconds     // Perona's Mini Hollows (ghostSave): one save per this many seconds
const TITAN_POWER = 0.3;  // wall titans' returns (titanSave): soft swats
const HEAT_R = 2.2;       // m: wall titan heat burst radius (tickHeat)
const CAMP_SPEED = 0.72;  // shot speed from inside CAMP_DIST
const NET_RULE_CHANCE = 0.5;  // owner: anti-net rules only apply on half the shots so the shuttle can actually go down near the net
const NET_RULE_K = 0.5;       // owner: ...and when they apply they are 50% weaker (slow-down, lob depth / height, clearance over a camper)
const CAMP_DIST = 2.2;  // m: an opponent closer than this to the net gets shots lofted over their reach (see computeShot)
const CROSSHAIR_Y = 0.18; // NDC height of the crosshair (CSS .crosshair top = 41%)
const SHUTTLE_SCALE = 3.75; // a bit larger than life so it reads at a distance
const HOMES = {
  1: [[5.2, 0]],
  2: [[6.2, -2.4], [6.2, 2.4]],
  3: [[6.8, -3], [6.8, 3], [3.2, 0]],
};

const opts_bossIntro = (m) => !!(m.opts.bossIntro && m.boss);

// opts: { teamSize, players:[{id,name,team,racket,kind:'local'|'bot'|'remote',level}], localId,
//         pointsToWin, net (online session or null), isHost, onEnd(result), ui }
export class Match {
  constructor(game, opts) {
    this.game = game; this.opts = opts; this.RAPIER = game.RAPIER; this.ui = opts.ui;
    this.scene = new THREE.Scene();
    this.world = new this.RAPIER.World({ x: 0, y: 0, z: 0 });
    this.net = opts.net || null;
    this.authority = !this.net || opts.isHost; // decides points
    this.spectate = !!opts.spectate;            // online ghost spectator: no player of our own, free-fly camera
    this.ghosts = new Map();                    // id -> other spectators' ghosts (everyone sees them)
    this.shErr = new THREE.Vector3();           // visual-only shuttle offset that eases out after a network correction
    this.stuckT = 0;                            // watchdog: how long the rally/point looks stuck (online)
    this.pointsToWin = opts.pointsToWin || 11;
    this.score = opts.startScore ? [...opts.startScore] : [0, 0];   // Simulation modes: head starts / deficits
    this.state = "intro"; this.stateT = 0; this.flightT = 0; this.time = 0;
    this.acc = 0; this.slowmo = 0; this.hitSeq = 0; this.hitstop = 0; this.fovKick = 0; this.ptStreak = { team: null, n: 0 };
    this.shuttle = { p: [0, 1.2, 0], v: [0, 0, 0], s: 0, t: 0, flying: false, lastTeam: null, lastHitter: null, hitId: 0, netted: false };
    this.prevShuttle = new THREE.Vector3();
    this.serveTeam = 0; this.serveIdx = [0, 0]; this.server = null;
    this.stats = { smashes: 0, hits: 0, longest: 0, rally: 0, perfects: 0, swerves: 0, skills: 0, dashes: 0 };
    this.warp = null; this.warpK = 0; this.afterimg = new Map();   // Overclock: {p, t real s}, green grade 0..1, player -> Afterimages
    this.courtK = opts.courtK || 1;   // > 1: a bigger court (3-4 players vs Ironclad)
    const bossOpt = (opts.players || []).find((q) => q.boss);
    if (bossOpt) this.courtK = Math.max(this.courtK, bossDef(bossOpt.boss).court || 1);   // Founding Titan: room for his titans
    setCourtScale(this.courtK, this);
    this.build();
    // replays (replay.js): every played match is recorded; opts.replay plays one back (all players are puppets)
    if (opts.replay) { this.replay = new ReplayDriver(this, opts.replay.clip, opts.replay.view); this.setReplayView(opts.replay.view); this.replay.seek(0); }
    else if (!this.spectate) this.rec = new Recorder(this);
  }

  build() {
    const s = this.scene, R = this.RAPIER, w = this.world;
    // Ironclad fights happen on a neon rooftop in a rainy megacity at night (cyberarena.js); everything else on the floating island
    const bp = this.opts.players.find((p) => p.boss);
    let ar = this.opts.arena || (bp && bossDef(bp.boss).arena);
    if (this.opts.gravK) { this.gravOwned = true; PHYS.g = G0 * this.opts.gravK; }   // Fly Me to the Moon: low gravity (offline only)
    if (ar === "random") ar = ARENA_POOL[Math.floor(Math.random() * ARENA_POOL.length)];   // The Ascendant
    if (ar === "cyber") this.env = buildCyberArena(s, this.courtK);
    else if (ar === "moon") this.env = buildMoonArena(s, this.courtK);
    else if (ar) this.env = buildBossArena(s, ar, this.courtK);   // every other boss has its own home map (bossarena.js)
    else { this.courtObj = getModel("court"); s.add(this.courtObj); this.env = buildEnv(s, { shadowSize: 14 }); }

    // static colliders: floor, arena walls, and an invisible divider so nobody crosses the net
    const fixed = (hx, hy, hz, x, y, z) => w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z));
    fixed(30, 0.5, 30, 0, -0.5, 0);
    fixed(0.5, 6, 30, COURT.arenaX + 0.3, 6, 0); fixed(0.5, 6, 30, -COURT.arenaX - 0.3, 6, 0);
    fixed(30, 6, 0.5, 0, 6, COURT.arenaZ - 0.2); fixed(30, 6, 0.5, 0, 6, -COURT.arenaZ + 0.2);
    fixed(0.12, 6, 30, 0, 6, 0);

    // shuttle + a white marker on the ground right below it (so you always know where it is)
    this.shuttleObj = getModel("shuttle"); this.shuttleObj.scale.setScalar(SHUTTLE_SCALE); s.add(this.shuttleObj);
    // shuttle halo: a dark ink ring + warm glow that always faces the camera, so the white shuttle stays readable on white /
    // bright backgrounds (Aizen's mirror domain, snow, clouds). Stronger while a bright domain is up (render).
    this.shHalo = shuttleHalo(); s.add(this.shHalo);
    this.blob = new THREE.Group();
    const bm = (op) => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: op, depthWrite: false, toneMapped: false });
    const bRing = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.34, 40), bm(0.95));
    const bDot = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), bm(0.95));
    const bFill = new THREE.Mesh(new THREE.CircleGeometry(0.26, 40), bm(0.18));
    for (const o of [bFill, bRing, bDot]) { o.rotation.x = -Math.PI / 2; o.renderOrder = 5; this.blob.add(o); }
    s.add(this.blob);
    // aim reticle on the far court
    this.reticle = new THREE.Group();
    const rm = new THREE.MeshBasicMaterial({ color: "#fff6e0", transparent: true, opacity: 0.95, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 32), rm); ring.rotation.x = -Math.PI / 2; this.reticle.add(ring);
    this.reticleCharge = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.7, 32, 1, 0, 0.01), new THREE.MeshBasicMaterial({ color: "#ffd23d", transparent: true, depthWrite: false }));
    this.reticleCharge.rotation.x = -Math.PI / 2; this.reticle.add(this.reticleCharge);
    this.reticle.position.y = 0.08; s.add(this.reticle);
    // landing marker: where an opponent's shot will come down (red for smashes), with a disc that fills as it lands
    this.landMark = new THREE.Group();
    const lm = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, toneMapped: false });
    this.landRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40), lm("#ffffff", 0.9));
    this.landFill = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), lm("#ffffff", 0.35));
    for (const o of [this.landRing, this.landFill]) { o.rotation.x = -Math.PI / 2; o.renderOrder = 6; this.landMark.add(o); }
    this.landMark.position.y = 0.075; this.landMark.visible = false; s.add(this.landMark);
    this.fx = new FX(s);
    this.massFx = new MassFX(s); this.hzFx = new HzFX(s); this.cupid = new CupidPowers(this);
    this.phShadow = upd("oth"); this.vfx = new SkillVFX(s, this.fx); this.hollows = new Hollows(this); this.ab = new AwAbil(this); if (this.opts.endless) this.endless = new EndlessAdapter(this);

    this.players = this.opts.players.map((pd, i) => new Player(this, { ...pd, slot: i }));
    this.wallGame = this.players.some((q) => q.wall);   // The Wall: net clips roll over (stepShuttle)
    this.local = this.players.find((p) => p.id === this.opts.localId) || null;
    this.brains = new Map();
    // (the skill level lives on the player *description*: Player doesn't keep it, so reading p.level here made every bot Normal)
    this.players.forEach((p, i) => { if (p.kind === "bot") this.brains.set(p, new BotBrain(this, p, this.opts.players[i].level ?? 0.5)); });
    this.viewSide = this.local ? this.local.side : -1;
    this.aim = [-this.viewSide * 6, 0];

    this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
    // orbit camera state: start behind our player looking at the net
    this.cam = { yaw: this.viewSide < 0 ? 0 : Math.PI, pitch: 0.3, dist: THREE.MathUtils.clamp(+profile().settings?.camDist || 9, 3, 30) }; this.shoulder = 0;   // zoom is remembered (owner 2026-12-12)
    this.camLook = new THREE.Vector3(this.viewSide * 5, 1.5, 0);
    this.camera.position.set(this.viewSide * 15, 6, 0); this.camera.lookAt(this.camLook);
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    // first-person option (Settings): the camera sits at your eyes, your own body is hidden except the racket
    this.firstPerson = !!this.local && profile().settings?.camera === "first";
    if (this.firstPerson) {
      const keep = new Set(); this.local.racketObj.traverse((o) => keep.add(o));
      this.local.avatar.traverse((o) => { if (o.isMesh && !keep.has(o)) o.visible = false; });
    }

    if (this.net) this.net.match = this;
    const inp = this.game.input;
    // losing the pointer lock without Alt (Esc, alt-tab) pauses a game vs bots, like most PC games
    inp.onLockChange = (on) => { this.ui?.lockState(on); if (!on && inp.wantLock && !inp.altHeld) this.setPaused(true); };
    this.onKeyDown = (e) => {
      if (this.replay && !e.repeat && !typing(e) && (e.code === "KeyK" || e.code === binds().pause)) { this.replay.paused = !this.replay.paused; return; }
      if (inp.capture || e.repeat || e.code !== binds().pause || typing(e)) return;
      if (this.paused) this.setPaused(false); else if (this.canPause()) this.setPaused(true);
      else if (this.net) this.ui?.pop("Can't pause an online match", "#ffd23d", true);
    };
    this.onHidden = () => { if (document.hidden) this.setPaused(true); };
    addEventListener("keydown", this.onKeyDown); document.addEventListener("visibilitychange", this.onHidden);
    const pb = this.ui?.pauseBtn;
    if (pb) { if (this.net || this.opts.replay) pb.remove(); else pb.onclick = (e) => { e.stopPropagation(); sfx.ui(); this.setPaused(true); }; }
    if (this.spectate) {
      // ghost camera: start high behind the near baseline, looking at the court
      this.ghostCam = { pos: new THREE.Vector3(0, 9, 19), yaw: -Math.PI / 2, pitch: 0.42 };
      this.ui?.root.classList.add("spectating");
      this.ui?.root.append(h("div", { class: "spectag" }, h("b", {}, "SPECTATING"),
        h("span", {}, "WASD move · ", keyNameOf("ghostUp"), " up · ", keyNameOf("ghostDown"), " down · ", keyNameOf("ghostFast"), " fast · hold ", keyNameOf("cursor"), " for the mouse · ", keyNameOf("menu"), " ×2 leave")));
      if (this.opts.replay) this.ui?.root.querySelector(".spectag")?.remove();
    }
    if (this.local || this.spectate && !this.opts.replay) inp.setWantLock(true);   // clips start with a free mouse (setReplayView locks for Ghost)
    this.ui?.lockState(inp.locked);
    this.resetPositions();
    this.boss = this.players.find((p) => p.boss) || null;
    // Founding Titan: wall titans march across his half (titans.js); anything that runs into one is sent back (titanSave)
    if (this.boss && bossDef(this.boss.boss).titans) this.rumbling = startRumbling(this.scene, this.boss.side);
    // a boss that never plays (Founding Titan, bosses.js `behind`): his player is an invisible stand-in that only serves
    if (this.boss && bossDef(this.boss.boss).behind) { this.boss.behind = true; this.boss.root.visible = false; this.serveTeam = 1 - this.boss.team; this.resetPositions(); }
    this.heatT = 6; this.heats = [];
    if (opts_bossIntro(this)) this.startBossIntro(); else this.setState("intro");
  }

  // ---------------------------------------------------------------- Ironclad's entrance (opts.bossIntro)
  startBossIntro() {
    this.setState("boss");
    const B = this.boss, D = bossDef(B?.boss);
    this.ui?.root.classList.add("cinema");
    this.bossEl = h("div", { class: "bossintro", style: `--bc:${D.color}` },
      h("div", { class: "bi-bar top" }), h("div", { class: "bi-bar bot" }),
      h("div", { class: "bi-tape t1" }, h("span", {}, D.tapes[0].repeat(8))),
      h("div", { class: "bi-tape t2" }, h("span", {}, D.tapes[1].repeat(8))),
      h("div", { class: "bi-name" }, h("div", { class: "bi-tag" }, D.tag), h("div", { class: "bi-big" }, B?.name || D.name), h("div", { class: "bi-sub" }, D.sub)),
      this.net ? null : h("div", { class: "bi-skip" }, "Click to skip"));
    this.ui?.root.append(this.bossEl);
    // (online it can't be skipped: every client plays the same intro, then serves together)
    if (!this.net) {
      this.bossSkip = (e) => { if (this.state === "boss" && this.stateT > 0.5) this.stateT = Math.max(this.stateT, BOSS_INTRO - 0.3); };
      addEventListener("mousedown", this.bossSkip); addEventListener("keydown", this.bossSkip);
    }
    sfx.alarm();
  }
  endBossIntro() {
    if (this.bossSkip) { removeEventListener("mousedown", this.bossSkip); removeEventListener("keydown", this.bossSkip); }
    this.bossEl?.remove(); this.bossEl = null; this.ui?.root.classList.remove("cinema");
    this.setState("intro");
  }

  // ---------------------------------------------------------------- flow
  homeFor(p) {
    const team = this.players.filter((q) => q.team === p.team);
    const size = Math.min(3, Math.max(1, team.length));
    const h = HOMES[size][team.indexOf(p) % HOMES[size].length], k = this.courtK;
    if (team.length >= 4) {   // 4 vs Ironclad: a 2x2 box
      const i = team.indexOf(p), q = [[6.6, -2.6], [6.6, 2.6], [3.2, -2.6], [3.2, 2.6]][i % 4];
      return [p.side * q[0] * k, q[1] * k * (p.side < 0 ? 1 : -1)];
    }
    return [p.side * h[0] * k, h[1] * k * (p.side < 0 ? 1 : -1)];
  }

  resetPositions() {
    const team = this.players.filter((q) => q.team === this.serveTeam);
    this.server = team[this.serveIdx[this.serveTeam] % team.length] || null;
    for (const p of this.players) {
      const h = this.homeFor(p);
      const k = this.courtK;
      if (p === this.server) p.place(p.side * 6.5 * k, this.serveZ());
      else if (p.behind) p.place(p.side * (COURT.halfL + 3), 0);   // Founding Titan's stand-in waits out of play
      else if (p.team === this.serveTeam && Math.hypot(h[0] - p.side * 6.5 * k, h[1] - this.serveZ()) < 2) p.place(p.side * 3.6 * k, -Math.sign(this.serveZ()) * 2.6 * k);
      else p.place(h[0], h[1]);
      p.locked = false;
      p.photonN = 0; p.photonAt = 0;   // Photon Sphere: uses per rally
      p.massN = 0; p.ehN = 0; p.gcPop = 0; p.slingT = 0; this.dilField = null;          // Mass: stacks per rally; ehN = Event Horizon holder hits this rally (Mass / Galactic Core take turns)
    }
    const sh = this.shuttle;
    sh.flying = false; sh.lastTeam = null; sh.lastHitter = null; sh.netted = false; sh.s = 0; sh.t = 0; sh.dv = 0;
    this.fx.clearTrail();
    this.stats.rally = 0;
  }

  serveZ() { return (this.score[this.serveTeam] % 2 ? -1.8 : 1.8) * this.courtK * (this.serveTeam === 0 ? 1 : -1); }

  setState(st, data) {
    this.state = st; this.stateT = 0;
    if (st === "serve") { this.resetPositions(); if (this.server) this.server.locked = true; this.ui?.serve(this.server === this.local, this.server?.name, this.server ? "#" + this.server.accent.getHexString() : "#fff"); }
    if (st === "intro") this.ui?.banner(this.opts.endless ? "ENDLESS" : "FIRST TO " + this.pointsToWin, "#fff", 1.4);
    this.ui?.score(this.score, this.serveTeam);
  }

  // ---------------------------------------------------------------- per-tick
  update(dt) {
    if (this.replay) return this.updateReplay(dt);
    this.endless?.init();   // Endless: start the bot where your last Endless game left it (endless.js)
    if (this.paused) { this.render(0, this.acc / TICK); return; }
    this.slowmo = Math.max(0, this.slowmo - dt);
    // Overclock (anyone's, online too): counted in real time; the world slows, the user keeps moving (see tick)
    // awakening cutscene: real-time clock; the world crawls while it plays
    if (this.cine) { this.cine.t += dt; this.game.input.endTick(); if (this.cine.t >= this.cine.dur) this.endCine(); }   // (paused: clicks during it don't queue up)
    if (this.thrCine) { this.thrCine.t += dt; this.game.input.endTick(); if (this.thrCine.t >= this.thrCine.dur) this.endThroneCine(); }
    // (an awakening Sandevistan's slow-down waits through the cutscene, serves and points like the awakening itself)
    const awPause = this.warpPaused();
    if (this.warp && !awPause) {
      this.warp.t -= dt; this.warp.age = (this.warp.age || 0) + dt;
      // an awakened Sandevistan's slow-down lasts exactly as long as the awakening (owner: it used to run out ~20 s early, because the
      // warp counted real time and the awakening slowed game time); it pauses whenever the awakening's clock pauses (serves, points, cutscenes)
      const q = this.warp.p;
      const over = this.warp.aw
        ? (q.kind === "remote" ? !(q.remoteBuffs || []).includes("awaken") && this.warp.age > 4 : !(q.buffs.awaken > 0))
        : this.warp.t <= 0 || this.state !== "rally" && this.state !== "serve";
      if (over) this.endWarp();
    }
    // hitstop: freeze the simulation for a few frames on contact so a hit "lands" (offline only, keeps online in sync)
    const stop = this.hitstop > 0; this.hitstop = Math.max(0, this.hitstop - dt);
    if (this.clash) this.tickClash(dt);
    this.quakeStop = Math.max(0, (this.quakeStop || 0) - dt);
    this.postClash = Math.max(0, (this.postClash || 0) - dt);
    // awakening cutscenes and domain clashes pause the game completely (owner); the cutscene / clash runs on real time
    const scale = this.cine || this.clash || this.thrCine || this.postClash > 0 ? 0 : this.quakeStop > 0 ? QUAKE_SLOW : stop ? 0 : this.warp && !awPause ? WARP : this.slowmo > 0 ? 0.35 : 1;
    this.acc += Math.min(dt, 0.1) * scale;
    while (this.acc >= TICK) { this.tick(TICK); this.acc -= TICK; }
    this.render(dt, this.acc / TICK);
    if (this.cine) this.renderCine(dt);
    else if (this.clash) this.renderClash(dt);
    else if (this.thrCine) this.renderThrone(dt);
    if (this.cracks?.length) this.cracks = this.cracks.filter((c) => c.update(dt, this.camera));
    this.renderPostClash(dt);
  }
  // after a domain clash the game holds still for CLASH_AFTER s and points out the shuttle (owner: you lost track of it)
  renderPostClash(dt) {
    const on = this.postClash > 0 && this.shuttleObj.visible;
    if (!this.pcBeam) {
      this.pcBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: "#ffe36b", transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
      this.scene.add(this.pcBeam);
    }
    this.pcBeam.visible = on; if (!on) { this.pcRingT = 0; return; }
    const sp = this.shuttleObj.position, h = Math.max(0.2, sp.y);
    this.pcBeam.scale.set(1, h, 1); this.pcBeam.position.set(sp.x, h / 2, sp.z);
    this.pcBeam.material.opacity = 0.5 + 0.4 * Math.sin(performance.now() / 90);
    this.shHalo.scale.setScalar(0.9 + 0.3 * Math.sin(performance.now() / 120));
    this.pcRingT = (this.pcRingT || 0) - dt;
    if (this.pcRingT <= 0) { this.pcRingT = 0.35; this.fx.ring(sp.clone(), "#ffe36b", 2.2, 0.5, false); this.fx.ring(new THREE.Vector3(sp.x, 0.08, sp.z), "#ffe36b", 1.6, 0.5); }
  }

  tick(dt) {
    this.time += dt; this.stateT += dt;
    if (this.rumbling) {
      this.rumbling.active = this.boss?.buffs.awaken || this.boss?.remoteBuffs?.includes("awaken") ? 10 : 9;
      this.rumbling.part = this.state === "boss";
      if (this.rumbling.part && !this.rumbling.parted) { this.rumbling.parted = true; for (const w of this.rumbling.walkers) w.z = (w.z >= 0 ? 1 : -1) * (COURT.halfW + 1.9); }
      this.rumbling.update(dt, () => this.fx.shake(0.12));
      this.tickHeat(dt);
    }
    if (this.opts.oneRally && this.state === "rally") this.wallT = (this.wallT || 0) + dt;   // The Wall: time in the rally (HUD)
    // play clock (Simulation modes): counts during serves and rallies; with opts.timeLimit the match ends at the first point after it
    if (this.state === "rally" || this.state === "serve") this.playT = (this.playT || 0) + dt;
    if (this.opts.timeLimit) this.tickClock();
    const input = this.game.input;
    if (this.state === "boss") { if (this.stateT > BOSS_INTRO) this.endBossIntro(); input.endTick(); return; }
    if (this.state === "intro" && this.stateT > 1.6) this.setState("serve");
    if (this.state === "point" && this.stateT > 1.8 && this.authority) {
      if (this.winner() != null) this.finish(); else { this.setState("serve"); this.net?.send({ k: "serve", serveTeam: this.serveTeam, serveIdx: this.serveIdx, score: this.score, hitId: this.shuttle.hitId }); }
    }

    // inputs
    for (const p of this.players) {
      let inp = null;
      if (p === this.local) inp = this.localInput(input);
      else if (p.kind === "bot") inp = this.brains.get(p).think(dt);
      else if (p.kind === "remote") { p.tickRemote(dt); if (this.warp?.p === p && !this.warpPaused()) { p.tickRemote(dt); p.tickRemote(dt); } }   // (their Overclock: real-time motion)
      // the awakening clock only runs during rallies (stalling a serve can't burn your opponent's awakening)
      const awLeft = p.buffs.awaken;
      p.tickBuffs(dt);
      if (awLeft && this.state !== "rally") { if (!p.buffs.awaken) { p.buffs.awaken = awLeft; p.refreshD(); } else p.buffs.awaken = awLeft; }
      if (p.buffs.awaken && (p === this.local || p.kind === "bot")) this.keepAwake(p);
      if (inp && inp.awaken) this.awaken(p);
      if (inp && inp.throne) this.throne(p);
      if (inp && inp.sling) this.sling(p);
      if (inp && inp.dilate) this.dilate(p);
      if (inp && inp.kiss) this.cupid.useKiss(p);
      if (inp && inp.bloom) this.cupid.useBloom(p);
      if (p.thrT > 0 && this.state === "rally") { p.thrT -= dt; if (p.thrT <= 0) this.throneEnds(p); }   // (rally time only, like awakenings)
      if (!(p.thrT > 0) && (p === this.local || p.kind === "bot") && this.throneFoe(p)) { const was = p.buffs.dilated; p.buffs.dilated = Math.max(was || 0, 0.3); if (!was) p.refreshD(); }   // dilated for as long as the throne stands (buffs tick between points too)
      if (p.thrOff > 0) p.thrOff -= dt;
      if (inp && inp.skill) this.useSkill(p);
      if (!inp) continue;
      if (this.warp && this.warp.p === p && !this.warpPaused()) {
        // Overclock: this player gets 3 sub-steps per (slowed) tick, so they move at ~real speed while everything else crawls
        const quiet = { ...inp, jump: false, dash: false, tap: false, skill: false };
        for (let k = 0; k < 3; k++) { p.update(dt, k ? quiet : inp); if (k < 2) this.world.step(); }
      } else p.update(dt, inp);
    }
    // (not once the match is over: a second leave used to drop you on the title with the result card still on its way)
    if ((this.local || this.spectate) && this.state !== "over" && input.actPressed("menu")) this.requestLeave();
    if (this.local && !this.net && !this.opts.replay && input.actPressed("restart")) this.requestRestart();   // (owner: R twice restarts, offline only)
    this.watchdog(dt);
    input.endTick();
    this.tickOdm(dt);
    this.cupid.tick();
    this.ab.tick(dt);   // awakening abilities (awabil.js): zones, owner timers, decoys
    this.world.step();

    // shuttle: hovering in the server's hand, or flying
    const sh = this.shuttle;
    this.prevShuttle.set(...sh.p);
    if (!sh.flying) {
      const sv = this.server || this.players[0], hc = sv.hitCenter();
      sh.p = [hc.x + sv.facing.x * 0.2, 1.15, hc.z + sv.facing.z * 0.2]; sh.v = [0, 0, 0];
    } else {
      this.flightT += dt;
      for (let i = 0; i < 2; i++) this.stepShuttle(PHYS.dt);
    }
    this.net?.tick?.(dt);
    this.rec?.tick(dt);
  }

  // replay playback: the driver poses every player and the shuttle from the recording; no physics, no rules
  updateReplay(dt) {
    const inp = this.game.input;
    this.time += dt;
    const rs = this.replay.paused ? 0 : this.replay.speed;
    this.replayT = (this.replayT || 0) + Math.min(dt, 0.1) * rs;   // clock() for render-time effects (Tidal Lock well)
    if (this.cine) { this.cine.t += dt * rs; if (this.cine.t >= this.cine.dur) this.endCine(); }
    if (this.thrCine) { this.thrCine.t += dt * rs; if (this.thrCine.t >= this.thrCine.dur) this.endThroneCine(); }
    if (this.clash && rs) this.tickClash(dt * rs);
    // the game is paused during cutscenes and clashes (nothing recorded): hold the recording while they play in real time
    this.replay.update(this.cine || this.clash || this.thrCine ? 0 : Math.min(dt, 0.1));
    this.rumbling?.update(dt * rs, () => {}, this.replay.rumble());   // recorded titans (older clips: they walk on their own, stopping when paused)
    if (inp.actPressed("menu")) this.requestLeave();
    inp.endTick();
    this.render(dt, 1);
    if (this.cine) this.renderCine(dt);
    else if (this.clash) this.renderClash(dt);
    else if (this.thrCine) this.renderThrone(dt);
  }
  setReplayView(v) {
    this.game.input.setWantLock(v === "ghost");
    if (v === "ghost" && this.ghostCam) { this.ghostCam.pos.copy(this.camera.position); }
  }

  stepShuttle(dt) {
    const sh = this.shuttle, px = sh.p[0], jt0 = sh.jt || 0, F = this.dilField;
    if (F && this.time < F.until && sh.p[0] * F.side > 0 && sh.lastTeam !== F.team) dt *= DIL_K;   // Time Dilation Field
    dt *= this.cupid.flightK();   // hit by a Lovestruck player
    if (sh.orb && sh.orb.id === sh.hitId && sh.hold > 0) this.photonOrbit(sh, dt);
    if (this.ab.flight(sh, dt)) return;   // The World hold / portal + freeze jumps (awabil.js)
    step(sh, dt);
    if (sh.j && jt0 <= sh.j.at && sh.jt > sh.j.at) this.onJuke();
    // net: tape catches anything crossing low
    const netH = this.ab.netH(sh);
    // The Wall (owner 2026-12-15): a net clip never ends the rally. Either side's shot rolls over the tape and drops just past
    // the net: the Wall dives for yours (wallSave), its own falls in your court like a net-cord drop.
    if (!sh.netted && this.wallGame && Math.sign(sh.p[0]) !== Math.sign(px) && sh.p[1] < netH && Math.abs(sh.p[2]) < COURT.halfW + 0.4) {
      const dir = px > 0 ? -1 : 1;
      const wallShot = this.players.some((q) => q.wall && q.team === sh.lastTeam);
      sh.p[0] = dir * 0.12; sh.p[1] = netH + 0.06;
      if (wallShot) {
        // the Wall never plays a net shot (owner 2026-12-15): its ball just clears the tape at full pace, no net-cord drop
        sh.v = [sh.v[0], Math.max(sh.v[1], 1.5), sh.v[2]];
      } else {
        sh.v = [dir * 2.2, 2.4, sh.v[2] * 0.3]; sh.s = 0; sh.t = 0; sh.dv = 0; sh.j = null;
        this.fx.emit(new THREE.Vector3(...sh.p), "#ffffff", 16, 2.5, 0.4);
        this.ui?.banner("NET CORD!", "#ffffff", 0.8);
      }
    }
    if (!sh.netted && Math.sign(sh.p[0]) !== Math.sign(px) && sh.p[1] < netH && Math.abs(sh.p[2]) < COURT.halfW + 0.4) {
      sh.netted = true; sh.p[0] = px > 0 ? 0.08 : -0.08;
      sh.v = [-sh.v[0] * 0.15, Math.min(0, sh.v[1]) * 0.2, sh.v[2] * 0.2]; sh.s = 0; sh.t = 0; sh.dv = 0; sh.j = null;
      this.fx.emit(new THREE.Vector3(...sh.p), "#ffffff", 16, 2.5, 0.4);
      this.ui?.banner("NET!", "#ffffff", 0.9);
    }
    if (this.wallSave() || this.titanSave() || this.kumaSave() || this.ghostSave() || this.photonSave() || this.horizonSave() || this.cupid.save() || this.ab.save()) return;
    const out = Math.abs(sh.p[0]) > COURT.arenaX || Math.abs(sh.p[2]) > COURT.arenaZ || sh.p[1] > COURT.ceiling;
    if (this.state !== "rally" || !this.authority) {
      // online clients don't score, but a dead shuttle (landed or out of the arena) must stop: nobody may hit it while
      // the host's point is on its way (that hit used to push this client's flight count ahead of the host's and
      // every later hit got ignored, freezing the game)
      if (sh.p[1] <= 0 || out) { sh.p[1] = Math.max(0, sh.p[1]); sh.v = [0, 0, 0]; sh.flying = false; }
      return;
    }
    if (sh.p[1] <= 0 || out) {
      sh.p[1] = Math.max(0, sh.p[1]);
      const [x, , z] = sh.p;
      const inside = !out && Math.abs(x) <= COURT.halfL + 0.05 && Math.abs(z) <= COURT.halfW + 0.05;
      let winner, reason;
      if (inside) { winner = x < 0 ? 1 : 0; reason = "in"; }
      else { winner = sh.lastTeam === 0 ? 1 : 0; reason = "out"; }
      if (sh.lastTeam == null) { winner = this.serveTeam === 0 ? 1 : 0; reason = "fault"; }
      sh.flying = false; sh.v = [0, 0, 0];
      this.awardPoint(winner, reason, [x, z]);
    }
  }

  awardPoint(team, reason, at) {
    if (this.state !== "rally") return;
    this.score[team]++;
    this.endless?.onPoint(team);   // Endless: the bot adapts (endless.js)
    if (team !== this.serveTeam) { this.serveTeam = team; } else this.serveIdx[team]++;
    // the Founding Titan never serves (owner: his titans just walk; you keep trying to get past them)
    if (this.boss?.behind && this.serveTeam === this.boss.team) { this.serveTeam = 1 - this.boss.team; this.serveIdx[this.serveTeam]++; }
    this.stats.longest = Math.max(this.stats.longest, this.stats.rally);
    const v = this.cupid.victim(team, reason, at);   // who lost it (Cupidium: Steal Your Heart)
    this.net?.send({ k: "point", team, reason, at, v, score: this.score, serveTeam: this.serveTeam, serveIdx: this.serveIdx, hitId: this.shuttle.hitId });
    this.onPoint(team, reason, at, v);
  }

  onPoint(team, reason, at, v) {
    this.state = "point"; this.stateT = 0;
    this.rec?.event("p", team, reason, v || 0); this.cupid.onPoint(team, v);
    this.shuttle.flying = false;
    const mine = this.local ? team === this.local.team : team === 0;
    for (const q of this.players) this.gainAwk(q, q.team === team ? 0.1 : 0.04);   // points (a little for the team that lost it, too)
    const where = at ? new THREE.Vector3(at[0], 0.05, at[1]) : new THREE.Vector3(...this.shuttle.p);
    if (this.skShot && this.skShot.id === this.shuttle.hitId) this.vfx.impact(where, this.skShot.S);
    this.skShot = null;
    this.fx.emit(where, reason === "in" ? "#ffe36b" : "#ff5c5c", 40, 5, 0.8, 3);
    this.fx.ring(where, reason === "in" ? "#ffe36b" : "#ff5c5c", 2.5);
    const label = reason === "in" ? "IN!" : reason === "out" ? "OUT!" : "FAULT!";
    const st = this.ptStreak; if (st.team === team) st.n++; else { st.team = team; st.n = 1; }
    if (this.local && team === this.local.team) this.stats.streak = Math.max(this.stats.streak || 0, st.n);
    const sub = (this.spectate ? `Point to ${this.opts.names?.[team] ?? (team ? "the right side" : "the left side")}` : mine ? "Point to you" : "Point to them") + (st.n >= 3 ? ` · ${st.n} in a row` : "") + (this.stats.rally >= 8 ? ` · ${this.stats.rally}-shot rally` : "");
    this.ui?.banner(label, mine ? "#7dffb0" : "#ff7d9b", 1.4, sub);
    this.ui?.score(this.score, this.serveTeam);
    this.ui?.bumpScore(team, mine);
    this.ui?.rally(0);
    sfx.point(mine); sfx.scoreTick(mine);
    // the scoring team hops (big, rubbery) and confetti pops over them; the other side slumps
    for (const p of this.players) p.kick(p.team === team ? -0.3 : 0.18);
    if (mine) for (const p of this.players) if (p.team === team) {
      for (const c of ["#ffe36b", "#7dffb0", "#ff8fc7", "#8fd8ff"]) this.fx.emit(p.pos.clone().setY(2.2), c, 14, 6, 1.1, 5, 7);
    }
    // match point sting (Mario Kart's final-lap jingle): whoever is one point from winning
    if (this.winner() == null) for (const t of [0, 1]) {
      this.score[t]++; const mp = this.winner() === t; this.score[t]--;
      if (mp) { setTimeout(() => { if (this.state === "point") { this.ui?.pop("MATCH POINT", t === (this.local?.team ?? 0) ? "#ffd23d" : "#ff7d9b"); sfx.matchPoint(); } }, 750); break; }
    }
  }

  tickClock() {
    const left = Math.max(0, this.opts.timeLimit - (this.playT || 0));
    if (!this.clockEl && this.ui?.root) { this.clockEl = h("div", { class: "simclock" }); this.ui.root.append(this.clockEl); }
    if (this.clockEl) { const s = Math.ceil(left); this.clockEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; this.clockEl.classList.toggle("low", left < 15); }
    if (left <= 0 && !this.timeUp) { this.timeUp = true; this.ui?.banner("TIME!", "#ffd23d", 1.4); }
    if (this.timeUp && this.authority && (this.state === "serve" || this.state === "point" && this.stateT > 1.2) && this.state !== "over") this.finish();
  }
  winner() {
    const [a, b] = this.score, cap = this.pointsToWin + 4;
    if (this.timeUp) return a > b ? 0 : b > a ? 1 : 1 - (this.local?.team ?? 0);   // time's up: the leader wins (a tie goes against you)
    if (this.opts.oneRally && a + b > 0) return a > b ? 0 : 1;   // The Wall: one rally, the match ends with it
    if (this.opts.endless) return this.endlessDone ? (a > b ? 0 : b > a ? 1 : 1 - (this.local?.team ?? 0)) : null;   // Endless: only when you leave
    if ((a >= this.pointsToWin && a - b >= 2) || a >= cap) return 0;
    if ((b >= this.pointsToWin && b - a >= 2) || b >= cap) return 1;
    return null;
  }

  finish() {
    this.state = "over"; this.stateT = 0;
    const w = this.winner();
    this.net?.send({ k: "over", winner: w, score: this.score });
    this.onOver(w);
  }

  onOver(w) {
    this.state = "over";
    this.game.input.setWantLock(false); // free the cursor for the end screen
    const won = this.local ? w === this.local.team : null;
    this.opts.onEnd?.({ won, winner: w, score: [...this.score], myPoints: this.local ? this.score[this.local.team] : 0, stats: { ...this.stats, dur: this.playT || 0, wallT: this.wallT || 0 }, adapts: this.endless?.adapts || 0 });
  }

  // ---------------------------------------------------------------- pause (offline only: online the others keep playing)
  canPause() { return !this.net && !this.replay && this.state !== "over"; }
  setPaused(on) {
    if (on === !!this.paused || (on && !this.canPause())) return;
    this.paused = on;
    const inp = this.game.input;
    inp.keys.clear(); inp.endTick(); inp.takeLook();
    const L = this.local;
    if (L && L.swing.st === "charge") { L.swing.st = "idle"; L.swing.t = 0; L.swing.charge = 0; }   // don't fire a stale charge on resume
    if (on) {
      inp.setWantLock(false);
      this.pauseEl = h("div", { class: "pausescreen" },
        h("div", { class: "pausecard" },
          h("div", { class: "ptitle" }, "PAUSED"),
          h("div", { class: "pscore" }, `${this.score[L?.team ?? 0]} – ${this.score[1 - (L?.team ?? 0)]}`),
          h("button", { class: "btn hot", onclick: () => { sfx.ui(); this.setPaused(false); } }, "Resume", h("small", {}, keyNameOf("pause"))),
          h("button", { class: "btn", onclick: () => { sfx.ui(); this.pauseEl.querySelector(".tg-wrap")?.toggleAttribute("hidden"); } }, "Techniques"),
          h("button", { class: "btn", onclick: () => { sfx.ui(); this.setPaused(false); this.game.quitMatch(); } }, "Leave match"),
          h("div", { class: "tg-wrap", hidden: true }, techGuide())));
      this.ui?.root.append(this.pauseEl);
    } else {
      this.pauseEl?.remove(); this.pauseEl = null;
      if (L && this.state !== "over") inp.setWantLock(true);
    }
  }

  // menu key: press once to arm, again within 2.5 s to leave (a stray keypress mid-rally doesn't end your match)
  requestLeave() {
    // (quit after this frame: we're inside tick(), and quitting frees the physics world we're still stepping)
    if (this.leaveArmedAt != null && this.time - this.leaveArmedAt < 2.5) { this.leaveArmedAt = null; setTimeout(() => this.game.quitMatch(), 0); return; }
    this.leaveArmedAt = this.time;
    this.ui?.pop("Press " + keyNameOf("menu") + " again to leave", "#ffd23d", true);
  }

  // restart key (owner): press twice within 2.5 s to start the same match again (offline only; the old one ends without rewards)
  requestRestart() {
    if (this.restartArmedAt != null && this.time - this.restartArmedAt < 2.5) { this.restartArmedAt = null; setTimeout(() => this.game.restartMatch(), 0); return; }
    this.restartArmedAt = this.time;
    this.ui?.pop("Press " + keyNameOf("restart") + " again to restart", "#ffd23d", true);
  }

  // ---------------------------------------------------------------- skills (skills.js)
  useSkill(p) {
    // awakening abilities (awabil.js): System Reset reroutes your shot in mid-air; Black Divider fires a stolen technique once
    if (this.ab.reroute(p)) return;
    if (p.stolen && this.ab.on && SKILL[p.stolen] && (this.state === "rally" || this.state === "serve")) {
      const own = p.skill, cd = p.skillCd; p.skill = p.stolen; p.stolen = null; p.skillCd = 0;
      this.useSkill(p); p.skill = own; p.skillCd = cd; return;
    }
    const S = SKILL[p.skill];
    if (!S || p.skillCd > 0 || (this.state !== "rally" && this.state !== "serve")) return;
    if (p.buffs.confiscated) { if (p === this.local) this.ui?.pop("Confiscated!", DEBUFF.confiscated.color, true); return; }   // Deadly Sentencing
    if (p.buffs.burnout) { if (p === this.local) this.ui?.pop("Burnt out!", DEBUFF.burnout.color, true); return; }             // lost a domain clash
    if (this.mahoN(p) >= 3) { if (p === this.local) this.ui?.pop("Mahoraga adapted to it!", "#f2d27a", true); return; }        // Mahoraga's domain
    const tk = techK(p, S.boss);   // boss techniques used by players: easier boss = slightly weaker
    p.skillCd = S.cd / tk * (p.mul?.cd ?? 1) * (p.omni ? 0.65 : 1);
    if (p === this.local) this.stats.skills++;
    this.gainAwk(p, 0.05);
    // gameplay on the player who used it (each client runs its own player; the host runs the bots)
    if (S.id === "overclock") p.buffs.overclock = 999;   // ends with the warp (real time)
    else if (S.id === "wind") { p.dashCd = 0; p.buffs.wind = S.dur; }
    else if (S.id === "odm") this.startOdm(p);
    else if (S.id === "armored") { for (const k in p.buffs) if (DEBUFF[k]) delete p.buffs[k]; p.buffs.armored = S.dur; }
    else if (S.id === "blink") {
      let dx = p.lastInput?.mx || 0, dz = p.lastInput?.mz || 0;
      if (Math.hypot(dx, dz) < 0.1) { dx = p.facing.x; dz = p.facing.z; }
      const l = Math.hypot(dx, dz) || 1;
      let x = p.pos.x + dx / l * 3.5, z = p.pos.z + dz / l * 3.5;
      x = p.side * THREE.MathUtils.clamp(x * p.side, 0.5, COURT.halfL + 2); z = THREE.MathUtils.clamp(z, -COURT.halfW - 1.5, COURT.halfW + 1.5);
      const from = p.pos.clone();
      const y = p.pos.y, sw = p.swing; p.place(x, z); p.pos.y = y; p.swing = sw;
      this.vfx.bolt(from.setY(1), p.pos.clone().setY(1), S.color, 0.25);
      this.fx.emit(p.pos.clone().setY(1), "#ffffff", 40, 5, 0.4);
    } else if (S.dur) p.buffs[S.id] = S.dur * tk;
    if (S.arm) p.arm[S.id] = true;
    p.refreshD();
    this.skillGoes(p, S);
    if (this.net && (p === this.local || p.kind === "bot")) this.net.send({ k: "sk", id: p.id, s: S.id });
    // The Ascendant (modes.js): wields every boss technique, one after another (keeps the current one while awakened)
    if (p.omni && !p.buffs.awaken) { const next = p.omni.filter((id) => id !== S.id); p.skill = next[Math.floor(Math.random() * next.length)] || p.skill; }
  }
  // ---------------------------------------------------------------- awakenings (skills.js AWAKEN)
  // BOSS_AWK (top of file): bosses fill their awakening bar at this fraction of the normal rate
  // ---- Mahoraga's domain (technique "wheel", Endless): while he is awakened the Dharma wheel turns one notch on every shot
  // (anyone's) and each notch takes something from his foes (mahoN): 1 no swerves, 2 slower smashes, 3 technique sealed,
  // 8 = a full turn: he returns every shot until the domain ends (wallSave)
  mahoN(p) { let n = -1; for (const q of this.players) if (q.skill === "wheel" && q.team !== p.team && q.buffs.awaken > 0) n = Math.max(n, q.wheelN || 0); return n; }
  wheelTurn() {
    for (const q of this.players) {
      if (q.skill !== "wheel" || !(q.buffs.awaken > 0) || (q.wheelN || 0) >= 8) continue;
      const n = q.wheelN = (q.wheelN || 0) + 1;
      const what = ["", "your swerve", "your smash", "your technique", "your pace", "your angles", "your reach", "your rhythm", "EVERYTHING"][n];
      if (this.endless) this.endless.adapt(what); else this.ui?.popGlowC?.("ADAPTED · " + what, "#f2d27a");
      this.scene.traverse((o) => { if (o.name === "DomWheel") { const s = o.getObjectByName("spin"); s.userData.goal = (s.userData.goal || 0) + Math.PI / 4; } });
      if (n === 8) { this.fx.shake(0.8); this.ui?.popGlowC?.("FULLY ADAPTED", "#ffffff"); }
    }
  }
  gainAwk(p, x) {
    if (!p || !AWAKEN[p.skill] || p.noAwaken || p.buffs.awaken || p.buffs.confiscated || p.buffs.burnout || !(p === this.local || p.kind === "bot")) return;
    if (p.boss) x *= BOSS_AWK;   // owner: bosses awakened far too often (Whitebeard twice by 2-4)
    const was = p.awk; p.awk = Math.min(1, p.awk + x);
    if (p === this.local && was < 1 && p.awk >= 1) { this.ui?.popGlowC?.("AWAKENING READY", AWAKEN_COLOR); sfx.ui(); }
  }
  awaken(p) {
    const A = AWAKEN[p.skill], S = SKILL[p.skill];
    if (!A || !S || p.awk < 1 || p.buffs.awaken || (this.state !== "rally" && this.state !== "serve")) return;
    if (p.buffs.confiscated) { if (p === this.local) this.ui?.pop("Confiscated!", DEBUFF.confiscated.color, true); return; }
    if (p.buffs.burnout) return;
    const cd0 = p.skillCd;
    p.awk = 0; p.buffs.awaken = A.dur; p.skillCd = 0;
    this.quietVfx = true; this.useSkill(p); this.quietVfx = false;   // the technique goes off at once (sent online as usual); its pillar waits for the cutscene's wide shot
    if (p.skill === "asura") p.skillCd = cd0;   // Zoro (owner): awakening doesn't touch the Q cooldown (ready stays ready, a running one keeps counting)
    p.buffs.awaken = A.dur; p.refreshD();
    this.awakenGoes(p);
    if (this.net && (p === this.local || p.kind === "bot")) this.net.send({ k: "aw", id: p.id, s: p.skill });
  }
  // while awake: the technique never runs out (on the clients that own the player)
  keepAwake(p) {
    const S = SKILL[p.skill]; if (!S) return;
    let ch = false;
    if (S.dur && S.id !== "overclock") { if (!p.buffs[S.id]) ch = true; p.buffs[S.id] = Math.max(p.buffs[S.id] || 0, 0.25); }
    if (S.arm && !p.arm[S.id]) p.arm[S.id] = true;
    if (!S.dur && !S.arm) p.skillCd = Math.min(p.skillCd, AWAKEN_INSTANT_CD);
    if (ch) p.refreshD();
  }
  // everyone sees it (also run for other clients' players on the "aw" message)
  awakenGoes(p) {
    const A = AWAKEN[p.skill], S = SKILL[p.skill]; if (!A || !S) return;
    const mine = p === this.local, base = p.pos.clone().setY(0.05);
    if (S.id === "wheel") { p.wheelN = 0; if (this.endless) { p.noAwaken = true; this.endless.nAdapt = 0; } }   // next domain needs 8 new adaptations
    this.rec?.event("aw", p.id, p.skill);          // replays: domains, clashes and cutscenes play back from this
    // the light pillar / sigil burst: on the cutscene's wide shot (up close it whited out the frame), at once in a clash
    const burst = () => { this.vfx.activate(p, S, mine); this.vfx.sigil(base, AWAKEN_COLOR, 6, 1.6, 2); this.vfx.pillar(base, AWAKEN_COLOR, 1.2, 14, 1.2);
      this.fx.ring(base, AWAKEN_COLOR, 11, 1); this.fx.emit(p.pos.clone().setY(1.2), AWAKEN_COLOR, 200, 12, 1.2, 3, 2); };
    this.fx.shake(mine ? 1 : 0.4); if (mine) this.fovKick = Math.max(this.fovKick, 16);
    if (S.id === "overclock" && !this.replay) this.warp = { p, t: A.dur, aw: true };   // the slow-down lasts the whole awakening
    // an enemy's domain is already up: DOMAIN CLASH instead of replacing it
    const D = this.domain;
    if (this.clash) { this.startCine(p, S, A); this.cine.burst = burst; }
    else if (D && !D.done && !D.ending && D.owner !== p && D.owner.team !== p.team && this.players.includes(D.owner)) { this.startClash(D.owner, p); this.clash.burst = burst; }
    else { this.startCine(p, S, A); this.cine.burst = burst; this.openDomain(p); }
    if (A.debuff && !p.behind && !this.replay) this.debuffFoes(p, A.debuff, A.dur + CINE * 0.03);   // (Founding Titan: his heat bursts are the only debuff)   // boss awakenings: the debuff lasts the whole awakening
    if (p !== this.local) p.buffs.awaken = A.dur;          // (aura on other clients until their next state update)
  }
  // awakening domain (domain.js): the arena turns into the technique's themed world until the awakening ends
  openDomain(p) {
    this.domain?.close();
    this.domain = this.makeDomain(p);
  }
  // ---------------------------------------------------------------- Event Horizon R5: Schwarzschild Throne
  hasThrone(p) { return !!p && (p.rank | 0) >= 4 && RACKET[p.racketId]?.perk?.id === "horizon"; }
  throne(p) {
    if (!this.hasThrone(p) || (p.thr || 0) < 1 || p.thrT > 0 || this.clash || this.cine || this.replay) return;
    if (this.state !== "rally" && this.state !== "serve") return;
    if (this.net && (p === this.local || p.kind === "bot")) this.net.send({ k: "thr", id: p.id });
    this.throneGoes(p);
  }
  hasSling(p) { return RACKET[p.racketId]?.perk?.id === "horizon" && (p.rank | 0) >= 2 && !(p.thrOff > 0); }
  hasDilate(p) { return RACKET[p.racketId]?.perk?.id === "horizon" && (p.rank | 0) >= 3 && !(p.thrOff > 0); }
  sling(p) {
    if (!this.hasSling(p) || this.time < (p.slingAt || 0) || this.state !== "rally" || this.cine || this.clash || this.replay) return;
    p.slingAt = this.time + SLING_CD;
    if (this.net && (p === this.local || p.kind === "bot")) this.net.send({ k: "gs", id: p.id });
    this.slingGoes(p);
  }
  slingGoes(p) {   // every client: the pull window + a gravity pulse around the racket
    p.slingT = this.time + SLING_WIN; p.slingAt = Math.max(p.slingAt || 0, this.time + SLING_CD - 0.5);
    const at = p.pos.clone().setY(p.pos.y + 1.1);
    this.fx.ring(at, "#c77dff", 2 * SLING_REACH + 1.5, 0.35, false); this.fx.ring(p.pos.clone().setY(0.06), "#c77dff", 2 * (p.d.reach + SLING_REACH), 0.5);
    if (this.shuttle.flying) this.vfx.bolt(at, new THREE.Vector3(...this.shuttle.p), "#d9a8ff", 0.3);
    sfx.dash();
  }
  dilate(p) {
    if (!this.hasDilate(p) || this.time < (p.dilAt || 0) || this.state !== "rally" || this.cine || this.clash || this.replay) return;
    p.dilAt = this.time + DIL_CD;
    if (this.net && (p === this.local || p.kind === "bot")) this.net.send({ k: "tdf", id: p.id });
    this.dilateGoes(p);
  }
  dilateGoes(p) {   // every client: opponents' shots on p's side step DIL_K × as fast for DIL_T s (stepShuttle)
    p.dilAt = Math.max(p.dilAt || 0, this.time + DIL_CD - 0.5);
    this.dilField = { team: p.team, side: p.side, until: this.time + DIL_T };
    this.hzFx.dilation(p.side, DIL_T, COURT);
    if (p.team === this.local?.team) this.ui?.popGlowC?.("TIME DILATION!", "#9fd8ff");
  }
  // every client (and clips): open the domain, start the clock, slow the foes
  throneGoes(p) {
    p.thr = 0; p.thrT = THRONE_DUR; p.thrOff = 0;
    this.rec?.event("thr", p.id);
    const D = this.domain;   // an enemy domain is swallowed (no clash: the black hole wins), an ally's makes way
    const N = startHorizonDomain(this.scene, (on, d) => this.hideArena(on, d), p.pos.x || 1);
    if (D && !D.done) { if (D.owner?.team !== p.team && D.swallow) { D.swallow(N.bh); this.fading = [...(this.fading || []), D]; this.thrSwallow = D; } else D.close(); this.domain = null; }
    N.owner = p; N.age = 0; this.domain = N;
    this.startThroneCine(p);
    const at = p.pos.clone().setY(1.2), mine = p === this.local;
    this.fx.shake(mine ? 1.2 : 0.6); if (mine) this.fovKick = Math.max(this.fovKick, 20);
    this.fx.ring(p.pos.clone().setY(0.1), "#c77dff", 14, 1); this.fx.emit(at, "#8a4dff", 160, 10, 1.2, 3, 2); this.fx.emit(at, "#ffd9a0", 60, 6, 0.8);
    this.vfx.bfx?.flash("#1a0630", 0.5, 0.7);
    this.ui?.popGlowC?.("DOMAIN EXPANSION · SCHWARZSCHILD THRONE", "#c9a2ff");
    sfx.hzThump?.();
    if (!this.replay) this.debuffFoes(p, "dilated", THRONE_DUR);
  }
  // opening cutscene (THRONE_CINE s, game paused like awakenings): close-up of the owner, the hole tearing open above, wide reveal
  startThroneCine(p) {
    this.endThroneCine();
    const el = this.ui?.root ? h("div", { class: "thrcine" }, h("i", { class: "tc-bar" }), h("i", { class: "tc-bar b" }),
      h("div", { class: "tc-title" }, h("small", {}, "DOMAIN EXPANSION"), h("b", {}, "Schwarzschild Throne"), h("em", {}, p.name))) : null;
    if (el) this.ui.root.append(el);
    this.thrCine = { p, t: 0, dur: THRONE_CINE, el, shot: -1 };
  }
  endThroneCine() { const C = this.thrCine; if (!C) return; this.thrCine = null; C.el?.remove(); this.fx.shake(0.9); this.ui?.flash(); }
  renderThrone(dt) {
    const C = this.thrCine, p = C.p, t = C.t, cam = this.camera, ox = -Math.sign(p.pos.x || 1), D = this.domain;
    const bh = D?.bh || new THREE.Vector3(0, 30, -60), head = p.pos.clone().setY(p.pos.y + 1.35);
    const shot = t < 1.1 ? 0 : t < 2.15 ? 1 : 2;
    if (shot === 0) {   // close, low, in front of the owner, pushing in while the sky darkens
      const k = t / 1.1, sz = p.pos.z > 0 ? -1 : 1, nx = Math.max(0.4, Math.abs(p.pos.x) - 1.1) * Math.sign(p.pos.x || 1);   // 3/4 front, never across the net
      cam.position.set(nx, p.pos.y + 0.8, p.pos.z + sz * (2.5 - 0.7 * k)); cam.lookAt(head);
    } else if (shot === 1) {   // from behind the owner looking up as the hole tears open
      const k = (t - 1.1) / 1.05, to = bh.clone().sub(head).setY(0).normalize();   // (flat: the camera stays above the floor)
      cam.position.copy(head).addScaledVector(to, -3 + k * 0.6).setY(Math.max(0.5, head.y - 0.55)); cam.lookAt(head.clone().lerp(bh, 0.2 + 0.45 * k));
    } else {   // wide: the whole court under the black hole
      const k = (t - 2.15) / (C.dur - 2.15);
      cam.position.set(-ox * 15 - ox * 3 * k, 5 + 2 * k, 12 - 2 * k); cam.lookAt(new THREE.Vector3(0, 3 + 4 * k, -6));
    }
    cam.fov = shot === 1 ? 70 : 55; cam.updateProjectionMatrix();
    const sk = this.fx.shakeAmt * 0.5; if (sk > 0.01) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk, 0));
    if (C.shot !== shot) { if (C.shot >= 0) { this.fx.shake(shot === 2 ? 0.8 : 0.4); sfx.boom?.(); } C.shot = shot; if (C.el) C.el.dataset.shot = String(shot); }
    this.shuttleObj.visible = false; this.blob.visible = false; this.reticle.visible = false; this.shHalo.visible = false;
  }
  throneEnds(p) {
    p.thrT = 0; p.thrOff = THRONE_OFF;
    if (p === this.local || p.kind === "bot") { p.buffs.spent = DEBUFF.spent.dur; p.refreshD(); }
    for (const q of this.players) if (q.team !== p.team && q.buffs.dilated) { delete q.buffs.dilated; q.refreshD(); }
  }
  // the throne owner whose domain bends p's shots (an active throne on the other team), or null
  throneFoe(p) { return this.players.find((q) => q.team !== p.team && q.thrT > 0) || null; }
  makeDomain(p) {
    const D = startDomain(this.scene, DOMAIN_OF[p.skill] || "void", 0, 0, (on, d) => this.hideArena(on, d), p.pos.x || 1);
    D.owner = p; D.age = 0; return D;
  }
  // hide the island / city (lights stay), keep only the court surface, lines, net and posts. Counts open domains
  // (two during a clash); fog / background follow the newest one and come back when the last one closes.
  hideArena(on, D) {
    const S = this.domShown || (this.domShown = new Set());
    if (on && !S.size) this.domSaved = { fog: this.scene.fog, bg: this.scene.background };
    if (on) S.add(D); else S.delete(D);
    const top = [...S].pop(), hid = !!top, keep = (o) => /^(Side|Lines|Net|Post|Court)/.test(o.name);
    for (const o of this.env.objs || []) if (!o.isLight && o !== this.env.court) o.visible = !hid;
    if (this.courtObj) for (const c of this.courtObj.children) if (!keep(c)) c.visible = !hid;
    if (top) { this.scene.fog = new THREE.Fog(top.fog, 30, 110); this.scene.background = new THREE.Color(top.fog); }
    else if (this.domSaved) { this.scene.fog = this.domSaved.fog; this.scene.background = this.domSaved.bg; this.domSaved = null; }
  }
  tickDomain(dt) {
    this.fading = (this.fading || []).filter((d) => { d.update(dt); return !d.done; });   // shattered clash losers
    const c = this.clash;
    if (c) { c.L.D.update(dt); c.R.D.update(dt); return; }
    if (this.domain || this.clash) this.scene.traverse((o) => { if (o.name === "spin" && o.parent?.name === "DomWheel") { const u = o.userData; o.rotation.z += ((u.goal || 0) - o.rotation.z) * Math.min(1, dt * 5); } });
    const D = this.domain; if (!D) return;
    D.age += dt; D.update(dt);
    const q = D.owner, awake = D.hz ? (this.replay ? D.age < THRONE_DUR + 1.5 : q.thrT > 0) : q.kind === "remote" ? (q.remoteBuffs || []).includes("awaken") || D.age < 4 : q.buffs.awaken > 0;
    if (!awake && D.age > 2 || !this.players.includes(q)) D.end();
    if (D.done) this.domain = null;
  }
  // ---------------------------------------------------------------- domain clash (JJS style)
  // Two enemy domains up at once: the arena splits at a glowing seam, both sides hit key prompts for CLASH s to push it.
  // Push = prompt points x refinement (AWAKEN[id].ref, bosses 1.2). Winner's domain fills the arena; loser's shatters and their
  // technique burns out (BURNOUT s, no technique / awakening). Too close (< 2%): both shatter. Online: the host counts
  // (clients send {k:"clm"} points n + prompts done d, host sends {k:"clp"} push and {k:"clr"} the result).
  startClash(a, b) {
    this.endCine();
    const Da = this.domain, Db = this.makeDomain(b);
    const [L, R] = a.team === 0 ? [{ p: a, D: Da }, { p: b, D: Db }] : [{ p: b, D: Db }, { p: a, D: Da }];   // L = team 0 (x < 0)
    L.D.split(-1, 0); R.D.split(1, 0);
    this.domain = null;
    const col = (q) => SKILL[q.skill]?.color || AWAKEN_COLOR, me = this.local, mine = me === a || me === b;
    // team clash: teammates of either domain owner get prompts too (help = HELP weight per point)
    const helper = !mine && me && (me.team === a.team || me.team === b.team) && !this.replay;
    let el = null;
    if (this.ui?.root) {
      const side = (s) => h("div", { class: "cl-side" }, h("small", {}, s.p.name), h("b", {}, AWAKEN[s.p.skill]?.name || "Domain"));
      el = h("div", { class: "clash" + (mine || helper ? " mine" : "") + (helper ? " helper" : ""), style: `--ca:${col(L.p)};--cb:${col(R.p)}` },
        h("div", { class: "cl-flash" }), h("div", { class: "cl-glow" }), h("div", { class: "cl-title" }, "DOMAIN CLASH"),
        h("div", { class: "cl-row" }, side(L), h("div", { class: "cl-vs" }, "VS"), side(R)),
        h("div", { class: "cl-bar" }, h("i", { class: "cl-a" }), h("span", { class: "cl-seam" })),
        h("div", { class: "cl-mash" }, mine ? "PRESS THE KEY YOU SEE (W A S D)" : helper ? `HELP ${(me.team === a.team ? a : b).name.toUpperCase()}! HIT THE KEYS!` : "CLASH!"), h("div", { class: "cl-time" }, h("i")),
        // the second domain gets its own announcement (it used to start the tug-of-war without warning): who, what, countdown
        // the cutscene's captions: each owner's name + domain at the foot of their panel, the countdown in the middle
        h("div", { class: "cl-intro" },
          ...[L, R].map((s, i) => h("div", { class: "cl-cap " + (i ? "r" : "l"), style: `--cc:${col(s.p)}` }, h("small", {}, `${s.p.name} · Domain Expansion`), h("b", {}, AWAKEN[s.p.skill]?.name || "Domain"))),
          h("div", { class: "cl-mid" }, h("b", {}, "DOMAIN CLASH"), h("span", { class: "cl-mode" }), h("span", { class: "cl-count" }, "GET READY"))));
      el.classList.add("ready");
      this.ui.root.append(el);
    }
    this.clash = { L, R, t: -CLASH_READY, P: 0, n: {}, d: {}, r: {}, st: {}, send: 0, el, end: false, tl: [], tlT: 0, mash: mine || helper, helper: helper ? (me.team === a.team ? a : b) : null, rx: {} };
    const seed = clSeed(L.p, R.p, this.clashN = (this.clashN || 0) + 1);
    this.clashMode(this.clash, this.authority && !this.replay ? CL_MODES[Math.floor(Math.random() * CL_MODES.length)] : CL_MODES[seed % CL_MODES.length], 1.3 + ((seed >>> 8) % 1000) / 1000 * 2.2);
    // replay: the recorded tug-of-war (push timeline + result) comes from the next "ce" event
    if (this.replay) { const ce = this.replay.clashAfter(); if (ce) { this.clash.tl = ce[3] || []; this.clash.w = ce[2]; } }
    sfx.boom(); this.fx.shake(1.2); this.ui?.flash();
  }
  // set (or, from the host, correct) the clash's mechanism: its length, the line under the bar, the intro caption
  clashMode(c, mode, goAt = c.goAt) {
    c.mode = mode; c.goAt = goAt; c.decay = mode === "keys" ? CL_DECAY : 1;
    c.dur = CL_DUR[mode];
    // reaction time = best of 3 rounds (owner 2026-12-13): each round goes to whoever reacts fastest (fewest ms; per team the fastest
    // member counts); pressing before GO or not at all in 1.2 s = no time = that round is lost (both = nobody's). More rounds wins; a tie
    // in rounds goes to the lower average time. 2 rounds up ends it early. Host / offline judges (clashJudge). The GO times all come
    // from goAt (host's "G"), so every client agrees: round 1 waits goAt, later rounds 1-2.8 s after the previous round ends.
    if (mode === "react") {
      rtRefresh();
      c.goAts = []; let s = 0;
      for (let i = 0; i < CL_REACT_N; i++) { const g = i ? s + 1 + ((goAt * (7.31 + i * 3.7)) % 1) * 1.8 : goAt; c.goAts.push(g); s = g + CL_REACT_GAP; }
      c.dur = s + 0.3;
    }
    if (!c.el) return;
    c.el.dataset.mode = mode;
    const t = c.el.querySelector(".cl-mash"); if (t) t.textContent = c.helper ? `HELP ${c.helper.name.toUpperCase()}! ${CL_TEXT[mode]}` : c.mash ? CL_TEXT[mode] : "CLASH!";
    const m = c.el.querySelector(".cl-mode"); if (m) m.textContent = mode === "react" ? `${CL_NAME[mode]} · best of ${CL_REACT_N}` : CL_NAME[mode];
  }
  // reaction rounds (host / offline): once a round's window closes, the fastest valid time per team wins it (+1 round to that owner)
  clashJudge(c, team) {
    c.judged ||= 0;
    while (c.judged < c.goAts.length && c.t >= c.goAts[c.judged] + CL_REACT_GAP - 0.05) {
      const i = c.judged++;
      const best = (s) => this.players.reduce((b, q) => { const v = team(q) === s ? c.rts?.[q.id]?.[i] : null; return typeof v === "number" && v < b ? v : b; }, Infinity);
      const a = best(c.L), b = best(c.R), w = a < b ? 0 : b < a ? 1 : -1;
      if (w >= 0) { const o = (w ? c.R : c.L).p; c.n[o.id] = (c.n[o.id] || 0) + 1; }
      (c.rw ||= []).push([a, b, w]);
      const won = [0, 1].map((k) => c.rw.filter((r) => r[2] === k).length);
      if (Math.max(...won) >= 2) c.dur = Math.min(c.dur, c.t + 1);   // best of 3 decided
    }
  }
  // react winner: more rounds, else the lower average of each side's valid round times ("" = nobody)
  clashReactWinner(c) {
    const rw = c.rw || [], won = [0, 1].map((k) => rw.filter((r) => r[2] === k).length);
    if (won[0] !== won[1]) return won[0] > won[1] ? c.L.p.id : c.R.p.id;
    const avg = (k) => { const v = rw.map((r) => r[k]).filter((x) => x !== Infinity); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : Infinity; };
    const a = avg(0), b = avg(1);
    return a < b ? c.L.p.id : b < a ? c.R.p.id : "";
  }
  clashRef(q) { return AWAKEN[q.skill]?.ref || (q.boss ? 1.2 : 1); }
  tickClash(dt) {
    const c = this.clash; c.t += dt;
    const inp = this.game.input, me = this.local;
    if (c.t < 0) {   // the announcement: presses don't count yet
      const cd = c.el?.querySelector(".cl-count"), n = Math.ceil(-c.t * 3 / CLASH_READY);
      if (cd && c.cd !== n) { c.cd = n; cd.textContent = "GET READY · " + n; }
      if (this.authority && this.net && !c.sentM) { c.sentM = true; this.net.send({ k: "clp", P: 0, M: c.mode, G: c.goAt }); }
      if (!this.replay) inp.endTick();
      return;
    }
    if (c.burst) { c.burst(); c.burst = null; }   // the second awakening's pillar, after the panels cutscene
    if (c.el?.classList.contains("ready")) { c.el.classList.remove("ready"); sfx.boom(); this.fx.shake(0.8); }
    let a = 0, b = 0;
    if (this.replay) {   // playback: the recorded push (10 samples a second)
      const tl = c.tl, i = Math.min(tl.length - 1, Math.floor(c.t * 10));
      if (i >= 0) c.P = tl[i] / 100;
    } else {
      // key prompts: everyone on either team (the domain owners count fully, teammates HELP each), bots on the host / offline
      const team = (q) => (q.team === c.L.p.team ? c.L : q.team === c.R.p.team ? c.R : null);
      if (me && team(me) && c.mash) { if (c.mode === "keys") this.clashKeys(c, inp); else this.clashPlay(c, inp, dt); }
      if (this.authority) for (const q of this.players) if (q.kind === "bot" && team(q) && !q.behind && c.mode !== "keys") this.clashBot(c, q, dt);
      if (this.authority) for (const q of this.players) if (q.kind === "bot" && team(q) && !q.behind && c.mode === "keys") {
        // same pace as a human's prompts: spawn, the box closes (clShrink), answer, gap; no prompt that can't finish in time
        const r = (c.bot ||= {})[q.id] ||= { spawn: 0.15 + Math.random() * 0.1, at: Infinity };
        if (r.at === Infinity && c.t >= r.spawn) r.at = r.spawn + clShrink(r.spawn) + CL_GOOD > c.dur ? -1 : r.spawn + clShrink(r.spawn);
        if (r.at < 0 || c.t < r.at) continue;
        r.spawn = c.t + clGap(); r.at = Infinity;
        let pts = clBotRoll(this.brains.get(q)?.level ?? 0.5);
        // Mahoraga adapts to your timing (owner's ask; was your clicks per second): he measures the other team's humans' points
        // per prompt in this clash and scores ~15% above or below it (coin flip per clash), starting from what he learned in
        // earlier clashes (endless.clashAcc). A matched clash (< 2% apart) shatters both domains.
        if (q.skill === "wheel") {
          const foes = this.players.filter((o) => o.team !== q.team && o.kind !== "bot");
          const done = foes.reduce((t, o) => t + (c.d[o.id] || 0), 0), acc = done ? foes.reduce((t, o) => t + (c.r[o.id] || 0), 0) / done : 0;   // raw points per prompt
          const learned = this.endless?.clashAcc || 0, seen = done >= 2 ? Math.max(acc, learned * 0.8) : learned;
          c.mahoK ||= 1 + (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.06);
          if (seen) pts = Math.min(CL_PTS.perfect, seen * c.mahoK);
          if (acc) c.mahoAcc = acc;
          if (!c.adaptedAcc && done >= 2) { c.adaptedAcc = true; this.endless ? this.endless.adapt("your timing") : this.ui?.popGlowC?.("ADAPTED · your timing", "#f2d27a"); }
        }
        this.clashAdd(c, q.id, pts);
      }
      if (this.authority && c.mode === "react") this.clashJudge(c, team);
      const pw = (s) => this.players.reduce((t, q) => t + (team(q) === s ? (c.n[q.id] || 0) * (q === s.p ? 1 : CLASH_HELP) : 0), 0) * (c.mode === "keys" ? this.clashRef(s.p) : 1);   // mash / react / slice: skill only (a boss's ×1.2 made a perfect slice run lose)
      a = pw(c.L); b = pw(c.R);
      if (this.authority) c.P += (Math.max(-1, Math.min(1, (a - b) / (a + b + 4) * (CL_BAR_K[c.mode] || 1))) - c.P) * Math.min(1, dt * 6);
      inp.endTick();   // the sim is paused (no ticks clear the presses): one key press = one answer
      c.tlT -= dt; if (c.tlT <= 0) { c.tlT += 0.1; c.tl.push(Math.round(c.P * 100)); }   // (replays)
    }
    // online: send my presses (client) / the push (host)
    c.send -= dt;
    if (this.net && c.send <= 0) {
      c.send = 0.1;
      if (!this.authority && me && c.mash) this.net.send({ k: "clm", id: me.id, n: c.n[me.id] || 0, r: c.r[me.id] || 0, d: c.d[me.id] || 0, rt: c.rts?.[me.id] });
      if (this.authority) this.net.send({ k: "clp", P: c.P, M: c.mode, G: c.goAt, W: c.rw?.map((r) => r.map((x) => (x === Infinity ? null : x))) });
    }
    const seam = c.P * 9 * this.courtK;
    c.L.D.split(-1, seam); c.R.D.split(1, seam);
    if (c.el) { c.el.style.setProperty("--p", ((c.P + 1) / 2 * 100).toFixed(1) + "%"); c.el.style.setProperty("--t", Math.max(0, 1 - c.t / c.dur)); }
    if (Math.random() < dt * 30) this.fx.emit(new THREE.Vector3(seam, 1 + Math.random() * 6, (Math.random() - 0.5) * 10), "#ffffff", 6, 6, 0.4, 2, 1);
    for (const s of [c.L, c.R]) if (!this.players.includes(s.p)) return this.endClash((s === c.L ? c.R : c.L).p.id);   // left the match
    if (this.replay) { if (c.t >= Math.max(1, c.tl.length / 10)) this.endClash(c.w ?? ""); return; }
    if (this.authority && c.t >= c.dur) {
      const w = c.mode === "react" ? this.clashReactWinner(c) : Math.abs(a - b) / (a + b + 1e-6) < 0.02 ? "" : a > b ? c.L.p.id : c.R.p.id;   // (6% was too wide for ~5 prompts: one GOOD tied)
      this.net?.send({ k: "clr", w });
      this.endClash(w);
    } else if (!this.authority && c.t >= c.dur + 2.5) this.endClash(c.P > 0.03 ? c.L.p.id : c.P < -0.03 ? c.R.p.id : "");   // host never answered
  }
  // the local player's key prompts (one at a time): a W / A / S / D square shows up, press that key (no timing)
  clashKeys(c, inp) {
    const me = this.local, K = c.key;
    if (!K) {
      if (c.t < (c.nextKey ?? 0.15) || c.t + 0.3 > c.dur) return;
      let code; do code = CL_KEYS[Math.floor(Math.random() * CL_KEYS.length)]; while (code === c.lastKey);
      c.lastKey = code;
      const left = Math.random() < 0.5, x = left ? 14 + Math.random() * 22 : 64 + Math.random() * 22, y = 40 + Math.random() * 26;
      const el = h("div", { class: "cl-key", style: `left:${x}%;top:${y}%;--s:0` }, h("i", { class: "cl-box" }), h("b", {}, code.slice(3)));
      c.el?.append(el);
      c.key = { code, at: c.t, el };
      return;
    }
    const right = inp.pressed(K.code), wrong = CL_KEYS.some((k) => k !== K.code && inp.pressed(k));
    if (!right && !wrong && c.t - K.at < CL_WINDOW) return;
    const res = right && !wrong ? "perfect" : "miss";
    c.st[me.id] = res === "perfect" ? (c.st[me.id] || 0) + 1 : 0;
    const sk = res === "perfect" ? clStreakK(c.st[me.id]) : 1;
    this.clashAdd(c, me.id, CL_PTS[res] * sk);
    K.el.classList.add(res);
    K.el.append(h("span", { class: "cl-res" }, res === "perfect" ? (sk > 1 ? `HIT ×${sk}` : "HIT") : "MISS"));
    setTimeout(() => K.el.remove(), 450);
    if (res !== "miss" && c.el) {
      c.el.classList.remove("hit", "pf", "gd"); void c.el.offsetWidth; c.el.classList.add("hit", "pf");
      sfx.perfect();
    }
    c.key = null; c.nextKey = c.t + 0.12 + Math.random() * 0.1;
  }
  // one prompt's points: raw total (Mahoraga reads it) + the recent-weighted score the bar and the result use
  clashAdd(c, id, pts) {
    c.r[id] = (c.r[id] || 0) + pts; c.n[id] = (c.n[id] || 0) * (c.decay ?? CL_DECAY) + pts; c.d[id] = (c.d[id] || 0) + 1;
  }
  // the local player in a mash / reaction / slice round
  clashPlay(c, inp, dt) {
    const me = this.local, el = c.el;
    const flash = () => { if (!el) return; el.classList.remove("hit", "pf"); void el.offsetWidth; el.classList.add("hit", "pf"); };
    if (c.mode === "mash") {
      if (clHit(inp) && c.t < c.dur) { this.clashAdd(c, me.id, 1); flash(); sfx.ui(); const t = el?.querySelector(".cl-mash"); if (t) t.textContent = `MASH! ×${c.r[me.id]}`; }
    } else if (c.mode === "react") {
      const R = c.goAts, i = R.findIndex((g) => c.t < g + CL_REACT_GAP); if (i < 0) return;
      const g = R[i], key = me.id + ":" + i;
      const go = el?.querySelector(".cl-go") || (el && el.appendChild(h("div", { class: "cl-go" })));
      const log = el?.querySelector(".cl-rlog") || (el && el.appendChild(h("div", { class: "cl-rlog" }, ...R.map((_, k) => h("span", {}, `R${k + 1} ·  —`)))));
      const note = (txt, bad) => { const s = log?.children[i]; if (s) { s.textContent = `R${i + 1} · ${txt}`; s.className = bad ? "bad" : "ok"; } };
      // judged rounds: "you 231 · them 265 ms", green = your side won it, red = lost, grey = nobody
      const mySide = me.team === c.L.p.team ? 0 : 1, ms = (v) => (v === Infinity || v == null ? "—" : Math.round(v * 1000));
      (c.rw || []).forEach((r, k) => { const sp = log?.children[k]; if (!sp || sp.dataset.j) return; sp.dataset.j = 1;
        sp.textContent = `R${k + 1} · you ${ms(r[mySide])} · them ${ms(r[1 - mySide])} ms`; sp.className = r[2] < 0 ? "" : r[2] === mySide ? "ok" : "bad"; });
      if (c.rr !== i) { c.rr = i; c.goShown = null; if (go) { go.className = "cl-go"; go.textContent = `ROUND ${i + 1}/${R.length} · WAIT…`; } }
      if (go && c.t >= g && !go.classList.contains("on") && !c.rx[key]) { go.classList.add("on"); go.textContent = "GO!"; sfx.boom(); c.goShown = c.t; }
      if (c.rx[key]) return;
      if (clHit(inp)) {
        const rt = c.t - (c.goShown ?? g), T = ((c.rts ||= {})[me.id] ||= []);
        if (rt < 0) { c.rx[key] = "early"; T[i] = "x"; note("EARLY", true); if (go) { go.className = "cl-go bad"; go.textContent = "TOO EARLY!"; } }
        else { c.rx[key] = rt; T[i] = +rt.toFixed(3); flash(); sfx.perfect(); note(`${Math.round(rt * 1000)} ms`); if (go) go.textContent = `${Math.round(rt * 1000)} ms`; }
      } else if (c.t > g + CL_REACT_LATE) { c.rx[key] = "late"; ((c.rts ||= {})[me.id] ||= [])[i] = "x"; note("SLOW", true); if (go) { go.className = "cl-go bad"; go.textContent = "TOO SLOW"; } }
    } else if (c.mode === "slice") this.clashSlice(c, dt);
  }
  // slice: orbs fly up from the bottom in arcs; the cursor cuts whatever it passes through (no button needed) (+1), bombs cost 2. The mouse is set free
  // for this round (pointer lock off) and locks again on the next click.
  clashSlice(c, dt) {
    // at least SLICE_BOMBS bombs a round (owner): two random moments; the first spawn after each one is a bomb unless one already came
    const S = c.sl ||= { orbs: [], next: 0.1, last: null, pts: [], bombs: 0, bt: Array.from({ length: SLICE_BOMBS }, () => rnd(0.4, c.dur - 2.6)).sort((x, y) => x - y) };
    if (!S.on) {
      S.on = true; this.game.input.setWantLock(false); this.plainView = true;   // no bloom / grade (main.js); CSS blurs the 3D canvas
      S.cv = h("canvas", { class: "cl-trail" }); c.el?.append(S.cv);
      S.move = (e) => {
        const cur = [e.clientX, e.clientY], last = S.last; S.last = cur;
        S.pts.push({ x: cur[0], y: cur[1], t: c.t });
        if (!last || !this.clash) return;
        for (const o of S.orbs) {
          if (o.cut) continue;
          const r = o.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = r.width / 2 + 6;
          const dx = cur[0] - last[0], dy = cur[1] - last[1], L2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((cx - last[0]) * dx + (cy - last[1]) * dy) / L2));
          if (Math.hypot(last[0] + dx * k - cx, last[1] + dy * k - cy) > rad) continue;
          o.cut = true; o.el.classList.add("cut");
          this.clashAdd(c, this.local.id, o.bomb ? -2 : 1);
          if (o.bomb) sfx.boom(); else { sfx.ui(); c.el?.classList.remove("hit"); void c.el?.offsetWidth; c.el?.classList.add("hit"); }
          setTimeout(() => o.el.remove(), 300);
        }
      };
      S.up = () => {};
      addEventListener("mousemove", S.move); addEventListener("mouseup", S.up);
    }
    const owed = S.bombs < S.bt.filter((t) => t <= c.t).length;   // a guaranteed bomb is due: it doesn't wait for room on screen
    if (!owed && c.t >= S.next && c.t < c.dur - 0.8 && S.orbs.filter((o) => !o.cut).length >= SLICE_MAX) S.next = c.t + 0.15;   // screen full: wait
    if (c.t >= S.next && c.t < c.dur - 0.8) {   // spawn one pattern (SLICE_PATTERNS): where it comes from + how it moves
      const pat = SLICE_PATTERNS[Math.floor(Math.random() * SLICE_PATTERNS.length)];
      S.next = c.t + (pat === "burst" ? 1 : 0.6) + Math.random() * 0.35;
      for (const o of sliceSpawn(pat)) {
        o.bomb = S.bombs < S.bt.filter((t) => t <= c.t).length || Math.random() < 0.15; o.t = 0;
        if (o.bomb) S.bombs++; else S.n = (S.n || 0) + 1;
        o.el = h("div", { class: "cl-orb" + (o.bomb ? " bomb" : "") }); o.el.innerHTML = SHUTTLE_SVG; o.sk = o.el.firstChild;
        c.el?.append(o.el); S.orbs.push(o);
      }
    }
    const W = c.el?.clientWidth || innerWidth, H = c.el?.clientHeight || innerHeight;
    for (const o of S.orbs) {
      o.t += dt; o.vy += o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt;
      o.el.style.left = o.x + "%"; o.el.style.top = o.y + "%";
      // cork first along the flight (the svg's cork points down = 90 deg)
      if (!o.cut) o.sk.style.transform = `rotate(${Math.atan2(o.vy * H, o.vx * W) * 180 / Math.PI - 90}deg)`;
    }
    S.orbs = S.orbs.filter((o) => {
      const out = o.t > 0.4 && (o.y > 118 && o.vy > 0 || o.y < -25 && o.vy < 0 || o.x < -25 && o.vx < 0 || o.x > 125 && o.vx > 0);
      if (out || o.t > 6) { o.el.remove(); return false; } return true;
    });
    this.sliceTrail(S, c.t);
  }
  // fading blade trail behind the cursor (points live SLICE_TRAIL s, the line thins and fades toward the tail)
  sliceTrail(S, now) {
    const cv = S.cv; if (!cv?.isConnected) return;
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, -r.left * dpr, -r.top * dpr); g.clearRect(r.left, r.top, r.width, r.height);
    S.pts = S.pts.filter((q) => now - q.t < SLICE_TRAIL);
    const P = S.pts; if (P.length < 2) return;
    g.lineCap = "round"; g.lineJoin = "round";
    for (let i = 1; i < P.length; i++) {
      const a = 1 - (now - P[i].t) / SLICE_TRAIL; if (a <= 0) continue;
      g.beginPath(); g.moveTo(P[i - 1].x, P[i - 1].y); g.lineTo(P[i].x, P[i].y);
      g.strokeStyle = `rgba(120,220,255,${0.35 * a})`; g.lineWidth = 2 + 12 * a; g.stroke();   // glow
      g.strokeStyle = `rgba(255,255,255,${0.95 * a})`; g.lineWidth = 1 + 4 * a; g.stroke();    // core
    }
  }
  clashSliceOff(c) {
    const S = c?.sl; if (!S?.on) return;
    removeEventListener("mousemove", S.move); removeEventListener("mouseup", S.up); this.plainView = false;
    if (this.local && !this.spectating) this.game.input.wantLock = true;   // the next click grabs the camera again
  }
  // bots in a mash / reaction / slice round (host / offline). Mahoraga matches the other team's humans ±15% (coin flip per clash).
  clashBot(c, q, dt) {
    const lv = this.brains.get(q)?.level ?? 0.5, B = (c.bot ||= {})[q.id] ||= { acc: 0 };
    const maho = q.skill === "wheel" && (c.mahoK ||= 1 + (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.06));
    const humans = maho ? this.players.filter((o) => o.team !== q.team && o.kind !== "bot") : [];
    const hr = humans.length ? humans.reduce((t, o) => t + (c.r[o.id] || 0), 0) / humans.length : 0;
    if (c.mode === "mash" || c.mode === "slice") {
      if (c.t >= c.dur) return;
      if (maho && c.t > 0.8) { const want = hr * c.mahoK, have = c.r[q.id] || 0; if (want - have >= 1) this.clashAdd(c, q.id, 1); return; }
      // slice: the bot gets the SAME shuttles you get (it used to slice at a flat rate, ~8 a round at Nightmare, more than the ~7 that
      // spawn) and cuts some of them (sp below), 0.3-1.1 s after they appear; a perfect run beats every bot
      const sp = 0.35 + 0.3 * lv;   // 35% (Easy) .. 65% (Nightmare) of the good shuttles: a perfect run wins, one bomb (-2) usually still does
      if (c.mode === "slice" && c.sl) {
        while ((B.seen || 0) < (c.sl.n || 0)) { B.seen = (B.seen || 0) + 1; if (Math.random() < sp) (B.q ||= []).push(c.t + 0.3 + Math.random() * 0.8); }
        if (B.q) B.q = B.q.filter((t) => (c.t >= t ? (this.clashAdd(c, q.id, 1), false) : true));
        return;
      }
      if (c.t >= c.dur - (c.mode === "slice" ? 0.8 : 0)) return;
      const rate = c.mode === "mash" ? 4 + 4.5 * lv : 1.1 * sp;   // presses / slices per second (slice with no local slicer: ~1.1 shuttles / s spawn) (Nightmare mashes 8.5/s, a fast human 8-10)
      B.acc += dt * rate * (0.6 + Math.random() * 0.8);
      while (B.acc >= 1) { B.acc--; this.clashAdd(c, q.id, c.mode === "slice" && Math.random() < 0.06 ? -2 : 1); }
    } else if (c.mode === "react") {
      const i = c.goAts.findIndex((g) => c.t < g + CL_REACT_GAP); if (i < 0) return;
      const r = (B.r ||= [])[i] ||= { rt: Math.random() < 0.05 * (1 - lv) ? -0.3 : maho ? Math.max(0.15, 0.27 / c.mahoK) : rtBot(lv) };   // (owner 2026-12-14: players' average ± 60 ms, reactavg.js)
      if (r.done) return;
      if (c.t >= c.goAts[i] + r.rt) { r.done = true; ((c.rts ||= {})[q.id] ||= [])[i] = r.rt < 0 ? "x" : +r.rt.toFixed(3); }
    }
  }
  endClash(w) {
    const c = this.clash; if (!c) return;
    this.clash = null; c.el?.remove(); this.clashSliceOff(c);
    if (c.mode === "react" && !this.replay && this.local && this.local.kind !== "bot") rtRecord((c.rts?.[this.local.id] || []).filter((x) => typeof x === "number"));   // players' reaction pool (reactavg.js)
    if (c.mahoAcc && this.endless) this.endless.learnAcc(c.mahoAcc);   // Mahoraga remembers your timing
    this.rec?.event("ce", w, c.tl);
    let won = null;
    for (const s of [c.L, c.R]) {
      if (s.p.id === w) { won = s; s.D.split(0, 0); this.domain = s.D; s.D.owner = s.p; s.D.age = 3; }
      else { const W = [c.L, c.R].find((q) => q.p.id === w)?.D;   // lost to Schwarzschild Throne: sucked into the black hole
        if (W?.hz && s.D.swallow) s.D.swallow(W.bh); else s.D.shatter(); this.fading = [...(this.fading || []), s.D]; this.burnout(s.p); }
    }
    this.fx.shake(1.4); this.ui?.flash(); sfx.boom();
    if (!this.replay) { this.postClash = CLASH_AFTER; this.ui?.popGlowC?.("FIND THE SHUTTLE!", "#ffe36b"); }
    const lost = won ? (won === c.L ? c.R : c.L).p : null;
    this.ui?.banner(won ? `${won.p.name.toUpperCase()}'S DOMAIN WINS` : "BOTH DOMAINS SHATTER", won ? SKILL[won.p.skill]?.color || "#fff" : "#fff", 1.6);
    if (lost === this.local || !won && (this.local === c.L.p || this.local === c.R.p)) this.ui?.popGlowC?.("BURNOUT: TECHNIQUE SEALED", DEBUFF.burnout.color);
  }
  // Whitebeard's air crack at `at` (the contact point): one flat crack hanging in the air (quakefx.js), slow motion,
  // then the quake knocks the other team off balance
  quakeCrack(p, at) {
    const stop = p?.buffs.awaken || (p?.remoteBuffs || []).includes("awaken") ? 0.5 : QUAKE_STOP;
    this.quakeStop = Math.max(this.quakeStop || 0, stop);
    (this.cracks ||= []).push(airCrack(this.scene, at, stop));
    this.fx.shake(1.8); this.ui?.flash(); sfx.boom();
    this.fx.emit(at, "#e8f4ff", 80, 10, 0.6, 3, 2);
    if (p) this.debuffFoes(p, "quaked");
  }
  // bosses that fight without a weapon (bosses.js `hands`): what their hit looks like at the contact point `at`
  handHit(p, at, h) {
    const smash = h.kind === "smash", hand = p.racketObj.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(...h.v).normalize();
    switch (p.hands) {
      case "chrome": {   // Adam Smasher: chrome fist, red-hot sparks; smashes fire the arm like a cannon
        this.fx.emit(at, "#ff2d3d", smash ? 60 : 26, smash ? 9 : 5, 0.45, 0, 4); this.fx.emit(at, "#d8dee8", 18, 6, 0.3, 0, 6);
        if (smash) { this.vfx.beam(hand, at.clone().addScaledVector(dir, 2.5), "#ff2d3d", 0.25); this.fx.ring(at, "#ff2d3d", 2.4, 0.35, false); this.fx.shake(0.5); }
        break;
      }
      case "sword": {   // Mahoraga (Endless): the Sword of Extermination cuts it back, a pale gold slash
        this.vfx.beam(hand, at, "#f2e2b0", smash ? 0.3 : 0.16); this.fx.emit(at, "#fff4d0", smash ? 50 : 20, smash ? 8 : 5, 0.35, 0, 2);
        if (smash) { this.fx.ring(at, "#f2e2b0", 2.6, 0.35, false); this.fx.shake(0.35); }
        break;
      }
      case "stand": {   // The World punches it: a rush of fist flashes around the contact point
        const fist = p.stand?.obj.getObjectByName("HandR")?.getWorldPosition(new THREE.Vector3()) || hand;
        for (let i = 0; i < (smash ? 7 : 4); i++) {
          const o = at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7));
          setTimeout(() => this.fx && this.fx.emit(o, i % 2 ? "#ffd23d" : "#ffffff", 10, 3, 0.25, 0, 0), i * 35);
        }
        this.fx.ring(at, "#ffd23d", smash ? 2.6 : 1.4, 0.3, false); this.fx.emit(fist, "#ffd23d", 10, 2, 0.3, 0, 0);
        if (smash || Math.random() < 0.25) this.ui?.popGlowC?.(smash ? "MUDA MUDA MUDA!" : "MUDA!", "#ffd23d");
        break;
      }
      case "compass": {   // Akaza: bare-handed strike, Destructive Death's snowflake compass flares under him
        this.vfx.sigil(p.pos.clone().setY(0.05), "#7ad0ff", smash ? 4 : 2.4, 0.6, 5);
        this.fx.emit(at, "#9fe2ff", smash ? 50 : 22, smash ? 8 : 5, 0.4, 0, 2); this.fx.emit(at, "#ff7fbf", 12, 4, 0.3, 0, 2);
        if (smash) { this.fx.ring(at, "#9fe2ff", 3, 0.4, false); this.ui?.popGlowC?.("DESTRUCTIVE DEATH", "#7ad0ff"); }
        break;
      }
      case "beam": {   // Frieza: a finger beam meets the shuttle
        this.vfx.beam(hand, at, "#c77dff", 0.22); this.fx.emit(at, "#e8c8ff", smash ? 40 : 16, 5, 0.35, 0, 2);
        if (smash) this.vfx.beam(at, at.clone().addScaledVector(dir, 4), "#c77dff", 0.3);
        break;
      }
      case "titan": {   // Founding Titan: a bony fist the size of a car
        this.fx.emit(at, "#e8d8b8", smash ? 60 : 26, smash ? 7 : 4, 0.6, -1, 3);
        if (smash) { this.fx.ring(p.pos.clone().setY(0.06), "#e8d8b8", 5, 0.6); this.fx.shake(0.4); }
        break;
      }
      case "decay": {   // Shigaraki: everything he touches turns to dust
        this.fx.emit(at, "#9aa3ad", smash ? 70 : 30, smash ? 6 : 3, 0.9, -1, 5); this.fx.emit(at, "#5a5048", 20, 2, 1, -1, 7);
        if (smash) this.fx.ring(p.pos.clone().setY(0.06), "#9aa3ad", 4, 0.6);
        break;
      }
    }
  }
  // lost a domain clash: awakening over, technique sealed for BURNOUT s (owner client applies it; others just drop the aura)
  burnout(q) {
    q.buffs.awaken = 0;
    if (this.warp?.p === q) this.endWarp();
    const S = SKILL[q.skill];
    if (q === this.local || q.kind === "bot") {
      q.awk = 0; if (S?.dur && S.id !== "overclock") delete q.buffs[S.id]; if (S?.arm) delete q.arm[S.id];
      q.buffs.burnout = BURNOUT; q.refreshD();
    }
    this.vfx.hitOn(q, DEBUFF.burnout.color);
  }
  // drawn by main.js after the normal frame: the clash cutscene's two panels (while the announcement runs)
  postRender(renderer) {
    const c = this.clash; if (!c || c.t >= 0 || !this.scene) return;
    this.panels ||= new ClashPanels();
    const col = (q) => SKILL[q.skill]?.color || AWAKEN_COLOR, t = c.t + CLASH_READY;
    this.shuttleObj.visible = false; this.blob.visible = false; this.reticle.visible = false; this.shHalo.visible = false;
    this.panels.draw(renderer, this.scene, c.L.p, c.R.p, col(c.L.p), col(c.R.p), t, t / CLASH_READY);
  }
  renderClash(dt) {
    const c = this.clash; if (!c) return;
    const seam = c.P * 9 * this.courtK, k = THREE.MathUtils.smoothstep(c.t, 0, 0.7);
    // side-on shot of the court: both domains, the seam in the middle of the frame (blends from the normal camera)
    const look = new THREE.Vector3(seam * 0.8, 2.6, 0), from = this.camera.position.clone().add(this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(10));
    this.camera.position.lerp(new THREE.Vector3(seam * 0.6, 4.5, 17 * this.courtK), k);
    this.camera.lookAt(from.lerp(look, k));
    if (this.camera.fov !== 50) { this.camera.fov = 50; this.camera.updateProjectionMatrix(); }
  }
  // awakening cutscene (domain-expansion style): letterbox, the world goes dark in the technique's color, a dome swells out
  // from the awakener while the camera pushes in on them, title card, white flash out. Real time; the sim crawls (×0.03).
  startCine(p, S, A) {
    this.endCine();
    const col = new THREE.Color(S.color), root = this.ui?.root;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    dome.position.copy(p.pos); shell.position.copy(p.pos); this.scene.add(dome, shell);
    let el = null;
    const lib = new Liberation(this, p, S);   // the technique's own choreography (liberation.js)
    if (root) {
      const mine = p === this.local;
      el = h("div", { class: "awcine" + (mine ? " mine" : ""), style: `--sk:${S.color};--cd:${lib.dur}s`, "data-shot": "0" },
        h("div", { class: "ac-dark" }), h("div", { class: "ac-bar top" }), h("div", { class: "ac-bar bot" }), h("div", { class: "ac-lines" }),
        h("div", { class: "ac-streaks" }), h("div", { class: "ac-cut" }),
        h("div", { class: "ac-title" }, h("small", {}, (mine ? "" : p.name + " · ") + "AWAKENING"), h("i", { class: "ac-rule" }), h("b", {}, A.name), h("em", {}, S.name)),
        skillGlyph(S.id, 160));
      root.append(el);
    }
    this.cine = { p, S, A, t: 0, dome, shell, el, lib, dur: lib.dur, revealAt: lib.reveal };
    sfx.skill(S.id); this.fx.shake(0.4);
  }
  // three hard-cut shots, like a gacha-game ultimate (WuWa liberations): each technique's choreography (liberation.js) drives the
  // camera, the body and its set pieces; a white cut flash between shots, the pillar burst on the third shot
  renderCine(dt) {
    const C = this.cine, p = C.p, t = C.t, D = C.dur;
    const grow = THREE.MathUtils.smoothstep(t, 0.35, 1.9);
    C.dome.scale.setScalar(0.5 + grow * 34); C.shell.scale.setScalar(0.5 + grow * 34);
    C.dome.material.opacity = t < D - 0.4 ? 0.35 * grow : 0.35 * Math.max(0, 1 - (t - D + 0.4) / 0.4);
    C.shell.material.opacity = 0;   // (the close shots sit right at its surface: a white disc filled the screen)
    const shot = C.lib.camera(t, this.camera);   // the technique's own camera (liberation.js)
    C.lib.tick(t, dt);
    const sk = this.fx.shakeAmt * 0.6; if (sk > 0.01) this.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk));
    C.dome.visible = this.camera.position.distanceTo(C.dome.position) < C.dome.scale.x - 0.3;   // seen from outside it is a glowing disc
    if (C.shot !== shot) {   // hard cut: white frame + a small shake
      if (C.shot != null) { this.fx.shake(shot === 2 ? 0.7 : 0.35); if (shot === 2) sfx.boom(); }
      C.shot = shot;
      if (C.el) { C.el.dataset.shot = String(shot); const cut = C.el.querySelector(".ac-cut"); cut?.classList.remove("go"); void cut?.offsetWidth; cut?.classList.add("go"); }
    }
    this.shuttleObj.visible = false; this.blob.visible = false; this.reticle.visible = false; this.shHalo.visible = false;   // a clean shot of the awakener
    if (t > D - 0.35 && !C.flash) { C.flash = true; this.ui?.flash(); this.fx.shake(0.8); }
  }
  endCine() {
    const C = this.cine; if (!C) return;
    this.cine = null;
    C.lib?.dispose();
    // the pillar burst goes off as the cutscene ends (on its wide shot the white pillar + bloom washed out the liberation)
    (C.burst || (() => this.vfx.activate(C.p, C.S, C.p === this.local)))();
    this.scene.remove(C.dome, C.shell); C.dome.geometry.dispose(); C.dome.material.dispose(); C.shell.geometry.dispose(); C.shell.material.dispose();
    C.el?.remove();
  }
  // what everyone sees / feels when a technique goes off (also run for other clients' players on the "sk" message)
  skillGoes(p, S) {
    const mine = p === this.local;
    const redHaki = S.id === "haki" && upd("oth");   // (its burst is red-black instead of the gold pillar: see hakiStorm)
    if (!this.quietVfx) this.vfx.activate(p, redHaki ? { ...S, color: "#e0102e" } : S, mine);
    sfx.skill(S.id); this.cutIn(p, S);
    if (mine) this.fovKick = Math.max(this.fovKick, S.id === "overclock" ? 14 : 7);
    // Overclock slows everyone but its user, online too (every client runs the same warp; the user keeps real-time motion)
    if (S.id === "overclock") this.warp = { p, t: S.dur };
    // Gura Gura no Mi (armed): a low rumble now, the real crack comes on the next hit (quakeCrack)
    if (S.id === "rumbling") { this.fx.shake(1.2); sfx.boom(); this.ui?.popGlowC?.("THE RUMBLING", S.color); }
    if (S.id === "hollow") { this.hollows.launch(p); if (this.local && this.local.team !== p.team) setTimeout(() => this.ui?.popGlowC?.("I'm so sorry I was even born…", "#ff9ad5"), 420); }
    if (S.id === "quake") { this.fx.shake(0.5); this.fx.ring(p.pos.clone().setY(0.06), "#e8f4ff", 5, 0.6); }
    // Conqueror's Haki (owner: the red-black lightning from Shanks' clip, no cutscene, but impossible to miss - like the quake's air
    // crack): black-red bolts crackle out across both courts, a dark shockwave, a red frame flash and a brief slow-motion beat
    if (S.id === "haki" && upd("oth") && !this.quietVfx) this.hakiStorm(p);
    // debuff techniques (Frost Lock, King's Pressure, Domain Expansion): each client applies it to its own player / the host's bots
    const db = DEBUFF_BY[S.id];
    if (db && !p.behind) this.debuffFoes(p, db, DEBUFF[db].dur * techK(p, S.boss));
    if (S.id === "odm" && p !== this.local && p.kind !== "bot") this.odmLines(p, p.pos.clone());   // (the owner already drew them)
    if (S.id === "titan") { const at = p.pos.clone().setY(0.1); this.fx.ring(at, S.color, 6, 0.6); this.fx.emit(at.setY(1.5), "#fff2c0", 120, 9, 0.8, 2, 4); this.fx.shake(mine ? 0.9 : 0.5); sfx.boom?.(); }
    // Colossal Titan: a steam blast shoves the other team back from the net (each client moves its own player / the host's bots)
    if (S.id === "colossal") {
      this.fx.emit(p.pos.clone().setY(2), "#ffffff", 160, 12, 1.2, 3, 3); this.fx.ring(p.pos.clone().setY(0.1), S.color, 9, 0.7); this.fx.shake(0.6);
      for (const q of this.players) if (q.team !== p.team && (q === this.local || q.kind === "bot") && !q.buffs.armored) {
        const x = q.side * THREE.MathUtils.clamp(q.pos.x * q.side + 3, 0.6, COURT.arenaX - 1), y = q.pos.y, sw = q.swing;
        q.place(x, q.pos.z); q.pos.y = y; q.swing = sw;
        this.fx.emit(q.pos.clone().setY(1), "#ffffff", 40, 5, 0.6, 1, 2);
      }
    }
    // Anti-Magic Slash: the other team's techniques end (an enemy Overclock too); your team's debuffs wash off
    if (S.id === "anti") {
      if (this.warp && this.warp.p.team !== p.team) this.endWarp();
      for (const q of this.players) {
        if (!(q === this.local || q.kind === "bot")) { if (q.team !== p.team) this.vfx.hitOn(q, "#ffffff"); continue; }
        if (q.team !== p.team) { for (const k in q.buffs) if (!DEBUFF[k]) delete q.buffs[k]; q.arm = {}; this.vfx.hitOn(q, "#ffffff"); }
        else for (const k in q.buffs) if (DEBUFF[k]) delete q.buffs[k];
        q.refreshD();
      }
      if (this.local && this.local.team !== p.team) this.ui?.popGlowC?.("CANCELLED!", "#ffffff");
    }
  }
  hakiStorm(p) {
    const B = this.vfx.bfx, at = p.pos.clone().setY(1.3);
    B.hakiStorm(at, 16, 13, 0.55);
    for (const q of this.players) if (q.team !== p.team) setTimeout(() => { this.vfx.bolt(at, q.pos.clone().setY(1.2), "#ff1f3d", 0.35); this.vfx.bolt(at, q.pos.clone().setY(1.2), "#14060a", 0.3); }, 120);
    B.shell(at, "#3a0010", 9, 0.6); B.shell(at, "#ff1f3d", 6, 0.45); B.groundRing(p.pos.clone(), "#ff1f3d", 10, 0.7); B.groundRing(p.pos.clone(), "#14060a", 7, 0.9);
    B.flash("#b0102a", 0.5, 0.5);
    this.fx.shake(1.1); sfx.boom?.();
    if (!this.replay) this.quakeStop = Math.max(this.quakeStop || 0, 0.35);   // (every client gets the "sk" message: same slow beat everywhere)
  }
  // put debuff `db` (skills.js DEBUFF) on p's opponents: each client applies it to its own player / the host's bots
  debuffFoes(p, db, dur = DEBUFF[db].dur) {
    for (const q of this.players) if (q.team !== p.team) {
      if (q.buffs.armored || q.buffs.berserk) { this.vfx.hitOn(q, q.buffs.berserk ? "#ff3b3b" : "#e8dcc0"); continue; }   // Armored Titan / Berserk: debuffs bounce off
      this.vfx.hitOn(q, DEBUFF[db].color);
      if (q === this.local || q.kind === "bot") { q.buffs[db] = Math.max(q.buffs[db] || 0, dur); q.refreshD(); }
      if (q === this.local) this.ui?.debuffHit?.(db);
    }
  }
  // anime cut-in: a slanted color band with the technique's emblem and name (big for you, small for others)
  cutIn(p, S, tag = "TECHNIQUE") {
    const root = this.ui?.root; if (!root) return;
    const mine = p === this.local, foe = this.local && p.team !== this.local.team;
    const el = h("div", { class: "skcut " + (mine ? "mine" : foe ? "foe" : "ally") + (S.name.length > 18 ? " long" : ""), style: `--sk:${S.color}` },
      h("div", { class: "sc-band" }), h("div", { class: "sc-lines" }), skillGlyph(S.id, mine ? 56 : 40),
      h("div", { class: "sc-text" }, h("small", {}, mine ? tag : p.name + (tag === "AWAKENING" ? " · AWAKENING" : "")), h("b", {}, S.name)));
    root.append(el); setTimeout(() => el.remove(), mine ? 1300 : 1700);
    if (mine) { const f = h("div", { class: "skflash", style: `--sk:${S.color}` }); root.append(f); setTimeout(() => f.remove(), 600); }
  }
  // an awakened Sandevistan waits (no slow-down, no extra speed) while the awakening's clock is paused
  warpPaused() { return !!(this.warp?.aw && (this.cine || this.clash || this.state !== "rally")); }
  endWarp() {
    const p = this.warp?.p; this.warp = null;
    if (p) { delete p.buffs.overclock; p.refreshD(); }
  }

  // ---------------------------------------------------------------- hits
  onSwing(p) { sfx.swing(); p.kick(-0.05 - 0.12 * p.swing.power); this.net && p === this.local && this.net.sendState?.(true); }
  // Mario Kart drift sparks: every charge tier gets its own color and burst (+ a meter flash for you)
  onChargeTier(p, tier) {
    const col = TIER_COLORS[tier], at = p.racketObj.getWorldPosition(new THREE.Vector3());
    this.fx.emit(at, col, 8 + tier * 6, 3 + tier, 0.35, 1, 4);
    if (tier === 3) this.fx.ring(at, col, 1.1, 0.25, false);
    if (p === this.local) this.ui?.chargeTier(tier);   // silent on purpose: a ding per tier got repetitive
  }
  onLand(p) { this.fx.emit(p.pos.clone().setY(0.1), "#fff6e0", 8, 2.2, 0.35, 0.6, 2); if (p === this.local) sfx.land(); }
  onDash(p) { sfx.dash(); if (p === this.local) this.stats.dashes++; if (p === this.local) this.fovKick = Math.max(this.fovKick, 4); this.fx.emit(p.pos.clone().setY(0.3), p.airDash ? "#9fe8ff" : "#ffffff", p.airDash ? 26 : 14, 3, 0.4, 0.5, 0); }
  onJump() { sfx.jump(); }

  tryHit(p) {
    const sh = this.shuttle;
    if (p !== this.local && p.kind !== "bot") return; // remote players report their own hits
    if (p.kind === "bot" && this.net && !this.opts.isHost) return; // host runs the bots
    const serving = this.state === "serve" && this.server === p && !sh.flying;
    if (p.behind && !serving) return;   // the Founding Titan never hits: only his wall titans send shots back
    if (!serving && (this.state !== "rally" || !sh.flying || sh.lastTeam === p.team)) return;
    const hc = p.hitCenter();
    // swept test: a fast shuttle moves ~0.5 m per tick, so check the whole path since last tick, not just where it is now
    const { d, at } = serving ? { d: 0, at: sh.p } : this.closestOnPath(hc);
    const reach = this.reachFor(p);
    if (!serving && d > reach) return;
    if (at[1] < 0.15) return;
    if (!serving && at[0] * p.side <= 0) return;   // only on your own side of the net (no reaching over it)
    p.swing.hit = true;
    if (!serving) sh.p = [...at];
    const aim = p === this.local ? this.aim : this.brains.get(p).aim;
    // Gravity Slingshot: a shot caught with the pulled reach is flung back faster (same trick as the Photon sling)
    const gs = !serving && (p.slingT || 0) > this.time && d > reach - SLING_REACH, A = p.arm, had = A.photon;
    if (gs) { p.slingT = 0; A.photon = SLING_SPEED * (had || 1); }
    const hit = this.computeShot(p, aim, serving, Math.min(1, d / p.d.reach));
    if (gs) { if (had) A.photon = had; else delete A.photon; hit.gs = 1; }
    this.cupid.tag(p, hit);
    hit.base = sh.hitId;
    this.applyHit(hit);
    this.net?.send({ k: "hit", ...hit, rt: Math.round(this.net.rtt * 1000) / 1000 });
  }

  // ODM Gear: two anchor lines shoot out and reel the player in a fast arc (0.32 s) to where the incoming shot comes down on
  // their side, or 6 m the way they're moving. Runs on the client that owns the player (match.tick: tickOdm)
  startOdm(p) {
    const sh = this.shuttle, ld = this.landing;
    let tx, tz;
    if (sh.flying && sh.lastTeam !== p.team && ld && ld.id === sh.hitId && ld.x * p.side > 0) { tx = ld.x + p.side * 0.6; tz = ld.z; }
    else {
      let dx = p.lastInput?.mx || 0, dz = p.lastInput?.mz || 0;
      if (Math.hypot(dx, dz) < 0.1) { dx = p.facing.x; dz = p.facing.z; }
      const l = Math.hypot(dx, dz) || 1; tx = p.pos.x + dx / l * 6; tz = p.pos.z + dz / l * 6;
    }
    tx = p.side * THREE.MathUtils.clamp(tx * p.side, 0.5, COURT.halfL + 2); tz = THREE.MathUtils.clamp(tz, -COURT.halfW - 1.5, COURT.halfW + 1.5);
    (this.odm || (this.odm = new Map())).set(p, { from: p.pos.clone(), to: new THREE.Vector3(tx, 0, tz), t: 0 });
    this.odmLines(p, new THREE.Vector3(tx, 0, tz));
  }
  odmLines(p, to) {
    const c = SKILL.odm.color, chest = p.pos.clone().setY(p.pos.y + 1.1);
    for (const s of [-1, 1]) {
      const anchor = to.clone().add(new THREE.Vector3(p.side * 2.5, 7 + Math.random() * 2, s * 2.5));
      this.vfx.bolt(chest, anchor, c, 0.4);
    }
    this.fx.emit(chest, "#e6eef2", 30, 4, 0.4, 0.5, 2); sfx.dash();
  }
  tickOdm(dt) {
    if (!this.odm?.size) return;
    for (const [p, o] of this.odm) {
      o.t += dt / 0.32;
      const k = Math.min(1, o.t), e = k * k * (3 - 2 * k);
      const y = Math.sin(Math.PI * k) * 2.2, sw = p.swing;
      p.place(o.from.x + (o.to.x - o.from.x) * e, o.from.z + (o.to.z - o.from.z) * e); p.pos.y = y; p.swing = sw;
      if (k >= 1) this.odm.delete(p);
    }
  }

  // The Wall: a shot it couldn't reach is about to land (or leave the arena) on its side -> it dives there and returns it anyway
  // The Rumbling: a shuttle flying into a wall titan on the boss's side bounces straight back as the boss's shot (host / offline)
  titanSave() {
    const sh = this.shuttle, B = this.boss;
    if (!this.rumbling || !B || this.state !== "rally" || !sh.flying || sh.netted || sh.lastTeam === B.team || (this.net && !this.opts.isHost)) return false;
    if (sh.p[0] * B.side < 0.5) return false;
    const w = this.rumbling.hitBy(sh.p);
    if (!w) return false;
    sh.p[1] = Math.max(1.2, Math.min(sh.p[1], 3.5));   // swatted from about hand height (from 10 m up they came down like smashes)
    sh.p[0] = B.side * Math.max(3, sh.p[0] * B.side);   // swatted from at least 3 m back (point-blank at the net landed in 0.3 s, unreturnable)
    this.prevShuttle.set(...sh.p);
    // titans swat blindly (owner: a human should still get 1-3 points): a random spot on the other half, not the hardest one
    const pw = B.swing.power; B.swing.power = TITAN_POWER;
    const aim = [-B.side * (2.5 + Math.random() * (COURT.halfL - 3.5)), (Math.random() * 2 - 1) * (COURT.halfW - 1.2)];
    const hit = this.computeShot(B, aim, false, 0.2);
    B.swing.power = pw;
    hit.base = sh.hitId;
    this.applyHit(hit);
    this.net?.send({ k: "hit", ...hit, rt: Math.round(this.net.rtt * 1000) / 1000 });
    const at = new THREE.Vector3(...sh.p);
    this.fx.emit(at, "#e8d8b8", 40, 6, 0.6, -1, 3); this.fx.shake(0.6); sfx.boom();
    this.ui?.popGlowC?.("SENT BACK!", "#e8d8b8");
    this.gainAwk(B, 0.06);
    return true;
  }

  // Wall titans give off scorching heat (the heat that burned Hange): every few seconds of a rally one titan flares up and a burst
  // of heat lands on a spot near a player on the other team; after a 1.1 s warning circle anyone still inside is scorched.
  // Host / offline picks the spot ({k:"ht"}); every client then plays it and scorches only its own player (and the host its bots).
  tickHeat(dt) {
    const B = this.boss;
    if (B && this.state === "rally" && (!this.net || this.opts.isHost)) {
      this.heatT -= dt * (B.buffs.awaken ? 1.6 : 1);
      if (this.heatT <= 0) {
        this.heatT = 5 + Math.random() * 3;
        const foes = this.players.filter((q) => q.team !== B.team);
        const q = foes[Math.floor(Math.random() * foes.length)];
        if (q) {
          const at = [q.pos.x + q.vel.x * 0.6 + (Math.random() - 0.5) * 1.6, q.pos.z + q.vel.z * 0.6 + (Math.random() - 0.5) * 1.6];
          this.heatBlast(at); this.net?.send({ k: "ht", at });
        }
      }
    }
    for (const H of this.heats) {
      H.t += dt;
      if (!H.boom && H.t > 1.1) {
        H.boom = true;
        const p = new THREE.Vector3(H.at[0], 0.2, H.at[1]);
        this.fx.emit(p, "#ff6a2a", 70, 7, 0.7, -2, 5); this.fx.emit(p, "#ffd27a", 40, 5, 0.5, -1, 3); this.fx.emit(p.setY(1.5), "#f2e8e0", 50, 3, 1.4, 4, 6);
        this.fx.ring(new THREE.Vector3(H.at[0], 0.06, H.at[1]), "#ff6a2a", HEAT_R * 2.2, 0.5); this.fx.shake(0.35); sfx.boom();
        for (const q of this.players) if (B && q.team !== B.team && Math.hypot(q.pos.x - H.at[0], q.pos.z - H.at[1]) < HEAT_R) {
          if (q.buffs.armored) continue;
          this.vfx.hitOn(q, DEBUFF.scorched.color);
          if (q === this.local || (q.kind === "bot" && (!this.net || this.opts.isHost))) { q.buffs.scorched = Math.max(q.buffs.scorched || 0, DEBUFF.scorched.dur); q.refreshD(); }
          if (q === this.local) this.ui?.debuffHit?.("scorched");
        }
      }
    }
    this.heats = this.heats.filter((H) => H.t < 1.4);
  }
  heatBlast(at) {
    this.heats.push({ at, t: 0 });
    const w = this.rumbling?.nearest(at[0], at[1]); if (w) w.hot = 1.2;
    this.fx.ring(new THREE.Vector3(at[0], 0.06, at[1]), "#ff6a2a", HEAT_R * 2, 1.1);
    this.fx.ring(new THREE.Vector3(at[0], 0.06, at[1]), "#ffd27a", HEAT_R * 1.2, 1.1);
    if (this.local && this.boss && this.local.team !== this.boss.team && Math.hypot(this.local.pos.x - at[0], this.local.pos.z - at[1]) < HEAT_R + 2) this.ui?.pop("HEAT! Get out of the circle", "#ff6a2a");
  }

  // Perona's Ghost Princess (awakened "hollow"): a Mini Hollow returns a shot that got past her (about to land in her court),
  // at most once every GHOST_CD s. Host / offline decides; the hit carries `gh` so every client draws the ghost (applyHit).
  ghostSave() {
    const sh = this.shuttle;
    if (this.state !== "rally" || !sh.flying || sh.netted || (this.net && !this.opts.isHost)) return false;
    if (!(sh.p[1] < 0.7 && sh.v[1] < 0)) return false;
    if (Math.abs(sh.p[0]) > COURT.halfL + 0.05 || Math.abs(sh.p[2]) > COURT.halfW + 0.05) return false;   // going out: let it
    const p = this.players.find((q) => q.skill === "hollow" && q.team !== sh.lastTeam && sh.p[0] * q.side > 0.3
      && (q.kind === "remote" ? (q.remoteBuffs || []).includes("awaken") : q.buffs.awaken > 0) && this.time >= (q.ghostAt || 0));
    if (!p) return false;
    p.ghostAt = this.time + GHOST_CD;
    sh.p[1] = 0.7; this.prevShuttle.set(...sh.p);
    const pw = p.swing.power; p.swing.power = 0.4;
    const aim = this.brains.get(p)?.aim || [-p.side * (3 + Math.random() * (COURT.halfL - 4)), (Math.random() * 2 - 1) * (COURT.halfW - 1.2)];
    const hit = this.computeShot(p, aim, false, 0.3);
    p.swing.power = pw;
    hit.base = sh.hitId; hit.gh = 1;
    this.applyHit(hit);
    this.net?.send({ k: "hit", ...hit, rt: Math.round(this.net.rtt * 1000) / 1000 });
    return true;
  }
  // Event Horizon (singular racket perk): a shot about to land inside its owner's court falls into a black hole and is fired back,
  // once per HORIZON_CD (host / offline; the hit carries hz so every client draws the black hole)
  // HUD numbers for an Event Horizon holder (ui.horizonHud): black hole cooldown left, and the Tidal Lock well's time left (R2+)
  horizonInfo(p) {
    if (!p || RACKET[p.racketId]?.perk?.id !== "horizon") return null;
    const cd = horizonCd(p.rank), left = Math.max(0, (p.horizonAt || 0) - this.time), W = this.tidal;
    const mine = W && W.team === p.team && this.time < W.until;
    return { cd, left, tidal: (p.rank | 0) >= 1, well: mine ? W.until - this.time : 0, wellMax: mine ? W.until - W.t0 : 1,
      mass: (p.rank | 0) >= 3 ? p.massN || 0 : -1, massMax: MASS_MAX, massNext: (p.ehN || 0) % 2 === 1, gcPct: Math.round((this.gcOf(p) - 1) * 100), off: Math.max(0, p.thrOff || 0),
      throne: (p.rank | 0) >= 4, thr: p.thr || 0, thrT: Math.max(0, p.thrT || 0), thrDur: THRONE_DUR,
      sling: (p.rank | 0) >= 2, slLeft: Math.max(0, (p.slingAt || 0) - this.time), slCd: SLING_CD, slOn: (p.slingT || 0) > this.time,
      dil: (p.rank | 0) >= 3, dlLeft: Math.max(0, (p.dilAt || 0) - this.time), dlCd: DIL_CD, dlOn: !!(this.dilField && this.dilField.team === p.team && this.time < this.dilField.until),
      photon: (p.rank | 0) >= 2, phLeft: PHOTON_N - (p.photonN || 0), phWait: Math.max(0, (p.photonAt || 0) - this.time), phGap: PHOTON_GAP };
  }
  // Photon Sphere (R3+): catch an opponent's smash passing close by, half-orbit it around you, sling it back faster at the open court
  photonSave() {
    const sh = this.shuttle, L = this.lastHit;
    if (this.state !== "rally" || !sh.flying || sh.netted || sh.hold > 0 || (this.net && !this.opts.isHost)) return false;
    if (!L || L.kind !== "smash" || L.team === undefined) return false;
    const p = this.players.find((q) => RACKET[q.racketId]?.perk?.id === "horizon" && (q.rank | 0) >= 2 && q.team !== sh.lastTeam
      && sh.p[0] * q.side > 0.3 && !(q.thrOff > 0) && (q.thrT > 0 || (q.photonN || 0) < PHOTON_N) && this.time >= (q.photonAt || 0)
      && sh.p[1] < 3.2 && Math.hypot(sh.p[0] - q.pos.x, sh.p[2] - q.pos.z) < PHOTON_R);
    if (!p) return false;
    p.photonN = (p.photonN || 0) + 1; p.photonAt = this.time + (p.thrT > 0 ? THRONE_PH : PHOTON_GAP);
    const R2 = (n) => Math.round(n * 1000) / 1000;
    const cx = p.pos.x, cz = p.pos.z, dx = sh.p[0] - cx, dz = sh.p[2] - cz, r = Math.max(0.9, Math.hypot(dx, dz)), a0 = Math.atan2(dz, dx);
    const d = dx * sh.v[2] - dz * sh.v[0] >= 0 ? 1 : -1, y0 = sh.p[1], a1 = a0 + d * Math.PI;
    // where the orbit lets go: the far side of the circle, kept on the holder's own side and inside the arena, at drive height
    const ex = THREE.MathUtils.clamp(cx + r * Math.cos(a1), p.side > 0 ? 0.5 : -COURT.arenaX + 0.5, p.side > 0 ? COURT.arenaX - 0.5 : -0.5);
    const ez = THREE.MathUtils.clamp(cz + r * Math.sin(a1), -COURT.arenaZ + 0.5, COURT.arenaZ - 0.5);
    sh.p = [ex, THREE.MathUtils.clamp(y0, 1, 2), ez]; this.prevShuttle.set(...sh.p);
    const A = p.arm, had = A.photon; A.photon = PHOTON_SPEED;
    const pw = p.swing.power; p.swing.power = 0.6;
    const hit = this.computeShot(p, this.openSpot(p), false, 0);
    p.swing.power = pw; if (had) A.photon = had; else delete A.photon;
    hit.base = sh.hitId; hit.ps = { c: [R2(cx), R2(cz)], r: R2(r), a0: R2(a0), d, y0: R2(y0) };
    this.applyHit(hit);
    this.net?.send({ k: "hit", ...hit, rt: Math.round(this.net.rtt * 1000) / 1000 });
    return true;
  }
  // Mass stacks the next shot of p carries (0 = no Mass: not Event Horizon R4+)
  massOf(p) { return (p.rank | 0) >= 3 && !(p.thrOff > 0) && (p.ehN || 0) % 2 === 1 && RACKET[p.racketId]?.perk?.id === "horizon" ? Math.min(MASS_MAX, (p.massN || 0) + 1) : 0; }
  // Galactic Core (R5): the shot speed multiplier of p's next hit (1 = none: not R5, or a Mass turn)
  gcOf(p) { return (p.rank | 0) >= 4 && !(p.thrOff > 0) && (p.ehN || 0) % 2 === 0 && RACKET[p.racketId]?.perk?.id === "horizon" ? 1 + Math.min(GC_MAX, GC_STEP * ((p.ehN || 0) + 1)) : 1; }
  // the spot on p's opponents' court farthest from every opponent (Photon Sphere's sling)
  openSpot(p) {
    const foes = this.players.filter((q) => q.team !== p.team && !q.behind), ox = -p.side;
    let best = [ox * (COURT.halfL - 1), 0], bd = -1;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const x = ox * (1.6 + (COURT.halfL - 2.3) * i / 4), z = (-COURT.halfW + 0.7) + (2 * COURT.halfW - 1.4) * j / 4;
      const dmin = foes.length ? Math.min(...foes.map((q) => Math.hypot(q.pos.x - x, q.pos.z - z))) : 0;
      if (dmin > bd) { bd = dmin; best = [x, z]; }
    }
    return best;
  }
  // while the orbit holds: move the shuttle round the circle (blended onto the release point so the flight starts exactly at h.p)
  photonOrbit(sh, dt) {
    const O = sh.orb, k = Math.min(1, 1 - (sh.hold - dt) / PHOTON_ORBIT);
    if (k >= 1) { sh.p = [...O.end]; return; }
    const arc = (t) => { const a = O.a0 + O.d * Math.PI * t; return [O.c[0] + O.r * Math.cos(a), O.y0 + (O.end[1] - O.y0) * t, O.c[1] + O.r * Math.sin(a)]; };
    const a = arc(k), e = arc(1);
    sh.p = a.map((v, i) => v + (O.end[i] - e[i]) * k);
  }
  horizonSave() {
    const sh = this.shuttle;
    if (this.state !== "rally" || !sh.flying || sh.netted || (this.net && !this.opts.isHost)) return false;
    if (!(sh.p[1] < 0.7 && sh.v[1] < 0)) return false;
    if (Math.abs(sh.p[0]) > COURT.halfL + 0.05 || Math.abs(sh.p[2]) > COURT.halfW + 0.05) return false;   // going out: let it
    const p = this.players.find((q) => RACKET[q.racketId]?.perk?.id === "horizon" && q.team !== sh.lastTeam && sh.p[0] * q.side > 0.3 && !(q.thrOff > 0) && this.time >= (q.horizonAt || 0));
    if (!p) return false;
    p.horizonAt = this.time + (p.thrT > 0 ? THRONE_BH : horizonCd(p.rank));
    sh.p[1] = 0.7; this.prevShuttle.set(...sh.p);
    const pw = p.swing.power; p.swing.power = 0.55;
    const aim = this.brains.get(p)?.aim || [-p.side * (3 + Math.random() * (COURT.halfL - 4)), (Math.random() * 2 - 1) * (COURT.halfW - 1.2)];
    const hit = this.computeShot(p, aim, false, 0.3);
    p.swing.power = pw;
    hit.base = sh.hitId; hit.hz = 1;
    this.applyHit(hit);
    this.net?.send({ k: "hit", ...hit, rt: Math.round(this.net.rtt * 1000) / 1000 });
    return true;
  }
  // Tidal Lock well (Event Horizon R2+): a swirling dark pool on the floor where the smash will land (render-time, follows this.time
  // so pausing freezes it); fades once the opponents' return used it or it ran out
  // game time for render-time effects: a replay's own clock (stops when the clip is paused, follows its speed), else match time
  clock() { return this.replay ? this.replayT || 0 : this.time; }
  tidalWell(p, L) {
    if (this.tidal?.g) this.scene.remove(this.tidal.g, this.tidal.teth);
    const g = new THREE.Group(); g.position.set(L.x, 0.035, L.z);
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.45, 48), mat(0x07020c, 0.85));
    const rim = new THREE.Mesh(new THREE.RingGeometry(1.38, 1.62, 56), mat(0xc77dff, 1)); rim.material.blending = THREE.AdditiveBlending;
    rim.material.color.multiplyScalar(2.4);   // past 1.0 (toneMapped off) so the bloom catches it
    // a faint violet column above it so it reads from the far end of the court
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, 3.2, 32, 1, true), mat(0x9a5cff, 0.22)); col.material.blending = THREE.AdditiveBlending; col.material.color.multiplyScalar(1.6); col.position.y = 1.6;
    const arms = new THREE.Group();
    for (let i = 0; i < 3; i++) {   // three spiral arms (thin rings cut into arcs) winding into the middle
      const a = new THREE.Mesh(new THREE.RingGeometry(0.3 + i * 0.32, 0.42 + i * 0.32, 32, 1, i * 2.1, 2.6), mat(i === 1 ? 0xffb36b : 0x9a5cff, 0.85));
      a.material.blending = THREE.AdditiveBlending; a.material.color.multiplyScalar(1.8); arms.add(a);
    }
    for (const o of [pool, rim, arms]) o.rotation.x = -Math.PI / 2;
    g.add(pool, rim, arms, col); this.scene.add(g);
    const dress = this.hzFx.wellDress(g);   // floor cracks, crescent slashes, rising rocks (hzfx.js)
    // tether: a violet beam from the well to the shuttle while the dragged return is in the air (owner: the well was gone too fast)
    const teth = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 1, 8, 1, true), mat(0xd9a8ff, 0)); teth.material.blending = THREE.AdditiveBlending;
    teth.material.color.multiplyScalar(2.2); teth.visible = false; this.scene.add(teth);
    const up = new THREE.Vector3(0, 1, 0), a0 = new THREE.Vector3(), a1 = new THREE.Vector3();
    const W = this.tidal = { team: p.team, x: L.x, z: L.z, until: this.clock() + L.t + tidalTime(p.rank), multi: true, g, teth, t0: this.clock() };
    pool.onBeforeRender = () => {
      // when it grabs a shot it flares (swells ×1.4, brighter column) and lingers TIDAL_FADE s; unused, it fades over 0.6 s
      const t = this.clock() - W.t0, now = this.clock(), u = W.grabAt != null ? now - W.grabAt : -1;
      // the grabbed shot is "held" while it flies toward the well owner's half (sign of travel; works in clips too, which have no hit ids)
      const sh = this.shuttle, own = -Math.sign(W.x) || 1, dx = sh.p[0] - (W.px ?? sh.p[0]); W.px = sh.p[0];
      if (W.hold) { if (sh.flying && u < 3 && (dx * own > 0 || u < 0.1)) W.holdEnd = now; else W.hold = false; }
      let gone;
      if (!W.multi && W.used) gone = W.hold ? 1 : Math.max(0, 1 - (now - (W.holdEnd ?? W.grabAt)) / TIDAL_FADE);   // R2: one grab, then fades
      else { const end = Math.max(W.until, W.hold ? now : W.holdEnd ?? 0); gone = now > end ? Math.max(0, 1 - (now - end) / 0.6) : 1; }   // R3+: stays its full time
      const tk = W.hold ? 1 : 0;
      teth.visible = tk > 0 && sh.flying;
      if (teth.visible) {
        a0.set(W.x, 0.1, W.z); a1.set(sh.p[0], sh.p[1], sh.p[2]); const len = a0.distanceTo(a1);
        teth.position.copy(a0).add(a1).multiplyScalar(0.5); teth.scale.set(1, Math.max(0.01, len), 1);
        teth.quaternion.setFromUnitVectors(up, a1.sub(a0).normalize()); teth.material.opacity = 0.75 + 0.25 * Math.sin(t * 30);
      }
      const flare = u >= 0 ? Math.max(0, 1 - u / 0.6) : 0;
      const k = Math.min(1, t / 0.2) * gone;
      g.scale.setScalar((0.4 + 0.6 * k) * (1 + 0.4 * flare)); arms.rotation.z = t * 4; rim.material.opacity = 0.9 * k * (0.75 + 0.25 * Math.sin(t * 12)); pool.material.opacity = 0.82 * k;
      for (const a of arms.children) a.material.opacity = 0.85 * k;
      dress(t, k, flare);
      col.material.opacity = (0.22 + 0.4 * flare) * k * (0.7 + 0.3 * Math.sin(t * 8)); col.rotation.y = t; col.scale.y = 1 + 1.2 * flare;
      if (k <= 0 && t > 0.25) { this.scene.remove(g, teth); g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); teth.geometry.dispose(); teth.material.dispose(); if (this.tidal === W) this.tidal = null; }
    };
    this.fx.ring(new THREE.Vector3(L.x, 0.05, L.z), "#c77dff", 3, 0.5);
  }
  // a small black hole at the catch point: dark core, purple accretion ring, swells then collapses (render-time animation)
  blackHole(at) {
    // anime-impact look (hzfx.js, owner's TikTok refs): speed lines rush in, dark cracked orb + lens ring, then it bursts
    this.hzFx.blackHole(at); this.fx.ring(at, "#c77dff", 3.2, 0.5);
  }
  // Kumacy (Perona's awakening, hollow.js): a shot coming down within reach of him is swatted back (host / offline)
  kumaSave() {
    const sh = this.shuttle;
    if (this.state !== "rally" || !sh.flying || sh.netted || (this.net && !this.opts.isHost)) return false;
    if (!(sh.p[1] < 1.3 && sh.v[1] < 0)) return false;
    for (const p of this.players) {
      if (p.skill !== "hollow" || p.team === sh.lastTeam || sh.p[0] * p.side <= 0.3 || this.time < (p.kumaAt || 0)) continue;
      const k = this.hollows.kumaPos(p); if (!k || Math.hypot(k.x - sh.p[0], k.z - sh.p[2]) > 1.3) continue;
      p.kumaAt = this.time + KUMA_CD;
      this.prevShuttle.set(...sh.p);
      const pw = p.swing.power; p.swing.power = 0.35;
      const aim = [-p.side * (3 + Math.random() * (COURT.halfL - 4)), (Math.random() * 2 - 1) * (COURT.halfW - 1.2)];
      const hit = this.computeShot(p, aim, false, 0.3);
      p.swing.power = pw;
      hit.base = sh.hitId; hit.km = 1;
      this.applyHit(hit);
      this.net?.send({ k: "hit", ...hit, rt: Math.round(this.net.rtt * 1000) / 1000 });
      return true;
    }
    return false;
  }
  wallSave() {
    const sh = this.shuttle;
    if (this.state !== "rally" || !sh.flying || sh.netted || (this.net && !this.opts.isHost)) return false;
    const low = sh.p[1] < 0.45 && sh.v[1] < 0;
    const edge = Math.abs(sh.p[0]) > COURT.arenaX - 0.6 || Math.abs(sh.p[2]) > COURT.arenaZ - 0.6 || sh.p[1] > COURT.ceiling - 0.5;
    if (!low && !edge) return false;
    let p = null, best = 1e9;
    // Endless (owner: "17-4 with Mahoraga"): `q.saveK` = chance he adapts to a shot that beat him and dives for it (rolled once per
    // flight; only shots landing in the court, never ones going out)
    const inCourt = Math.abs(sh.p[0]) <= COURT.halfL && Math.abs(sh.p[2]) <= COURT.halfW;
    const adapts = (q) => { const k = q.skill === "wheel" && q.buffs.awaken > 0 && (q.wheelN || 0) >= 8 ? 1 : q.saveK; if (!k || !low || !inCourt) return false; if (q.saveRoll?.id !== sh.hitId) q.saveRoll = { id: sh.hitId, ok: Math.random() < k }; return q.saveRoll.ok; };
    for (const q of this.players) if ((q.wall || adapts(q)) && q.kind === "bot" && q.team !== sh.lastTeam && sh.p[0] * q.side > (q.wall ? 0 : 0.3)) {   // The Wall also takes drops that land right behind the net
      const d = Math.hypot(q.pos.x - sh.p[0], q.pos.z - sh.p[2]); if (d < best) { best = d; p = q; }
    }
    if (!p) return false;
    const from = p.pos.clone().setY(0.3);
    const x = p.side * THREE.MathUtils.clamp((sh.p[0] + p.side * 0.5) * p.side, 0.6, COURT.arenaX - 1);
    const z = THREE.MathUtils.clamp(sh.p[2], -COURT.arenaZ + 1, COURT.arenaZ - 1);
    p.place(x, z); p.swing.st = "swing"; p.swing.t = 0; p.swing.hit = true; p.swing.power = 0.3;
    this.fx.emit(from, "#ffffff", 20, 3, 0.4, 0.5, 0); this.fx.emit(p.pos.clone().setY(0.4), "#ffffff", 24, 4, 0.4, 0.5, 0);
    sh.p[1] = Math.max(0.5, Math.min(sh.p[1], COURT.ceiling - 1));
    this.prevShuttle.set(...sh.p);
    const hit = this.computeShot(p, this.brains.get(p)?.aim || [-p.side * 6, 0], false, 0.3);
    hit.base = sh.hitId;
    this.applyHit(hit);
    this.net?.send({ k: "hit", ...hit, rt: Math.round(this.net.rtt * 1000) / 1000 });
    return true;
  }

  // effective reach: fast incoming shots (smashes) get a generous defensive reach so they can always be blocked back
  reachFor(p) {
    const v = this.shuttle.v, sp = Math.hypot(v[0], v[1], v[2]);
    return p.d.reach * (this.cupid.noReachHelp() ? 1 : 1 + 0.6 * THREE.MathUtils.clamp((sp - 11) / 10, 0, 1)) + ((p.slingT || 0) > this.time ? SLING_REACH : 0);
  }

  // closest point to `c` on the shuttle's path over the last tick
  closestOnPath(c) {
    const a = this.prevShuttle, b = this.shuttle.p;
    const ab = [b[0] - a.x, b[1] - a.y, b[2] - a.z], ac = [c.x - a.x, c.y - a.y, c.z - a.z];
    const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
    const t = l2 > 1e-9 ? THREE.MathUtils.clamp((ab[0] * ac[0] + ab[1] * ac[1] + ab[2] * ac[2]) / l2, 0, 1) : 1;
    const at = [a.x + ab[0] * t, a.y + ab[1] * t, a.z + ab[2] * t];
    return { d: Math.hypot(at[0] - c.x, at[1] - c.y, at[2] - c.z), at };
  }

  // is the shuttle (heading to this player's side) inside their racket's reach right now? (charge auto-release assist)
  shuttleAtRacket(p) {
    const sh = this.shuttle;
    if (this.state !== "rally" || !sh.flying || sh.lastTeam === p.team) return false;
    const c = this.closestOnPath(p.hitCenter());
    return c.at[0] * p.side > 0 && c.d <= this.reachFor(p) * 0.95;
  }

  // the shot + awakening abilities (awabil.js): Mugetsu solves it under a lower net, others reshape the hit
  computeShot(p, aim, serving, closeness) {
    const W = this.tidal;
    if (W && !serving && !W.used && p.team !== W.team && this.time < W.until && aim) {   // Tidal Lock: the well drags this return
      W.used = !W.multi; W.grabAt = this.clock(); W.hold = true; W.px = undefined;
      const wp = new THREE.Vector3(W.x, 0.3, W.z); this.fx.ring(wp, "#c77dff", 3.4, 0.45); // the well grabs the shot (anime burst, hzfx.js): the first grab bursts in full, later ones (R3+ wells drag every return) only a small pop
      if (!W.grabs) this.hzFx.impact(wp.clone().setY(0.8), 0.75); else this.hzFx.impact(wp.clone().setY(0.8), 0.42, { debris: false, crack: false, pillar: 0 });
      W.grabs = (W.grabs || 0) + 1;
      aim = [aim[0] * TIDAL_SHORT, aim[1] + (W.z - aim[1]) * TIDAL_PULL];
      if (W.team === this.local?.team) this.ui?.popGlowC?.("TIDAL LOCK!", "#c77dff");
    }
    const ln = !serving && this.ab.netCut(p), nh = COURT.netH;
    if (ln) COURT.netH = nh * LN;
    try { return this.ab.shot(p, this.computeShot0(p, aim, serving, closeness), serving); } finally { COURT.netH = nh; }
  }
  computeShot0(p, aim, serving, closeness) {
    const sh = this.shuttle, from = [...sh.p];
    const boss = !!p.boss && !!bossDef(p.boss).smashOnly && !serving, A = p.arm, flow = !!p.buffs.flow || !!p.buffs.infinity || !!p.buffs.asura;
    const c = serving ? 0 : boss ? 1 : p.swing.power;
    // Ironclad smashes everything; Meteor Drive lets a smash start a bit lower
    let smash = !serving && (boss || A.splitter || A.verdict || (c >= 0.5 && from[1] >= (A.meteor || A.splitter ? 1.9 : 2.15)));
    // touching the net: smashes almost never come off (a jammed swing becomes a normal shot)
    // near the net (owner: "hits near the net never smash and always go up slower and farther back"): inside CAMP_DIST a hit
    // is never a smash and becomes a slow, high lob to the back of the court (`netLob` below). Bosses keep their own rules.
    // (owner: back to this first version of the rule: only where the player stands counts, not the contact point)
    const camping = !serving && !boss && !p.boss && Math.abs(p.pos.x) < CAMP_DIST && Math.random() < NET_RULE_CHANCE;
    if (smash && camping && Math.random() < NET_RULE_K) { smash = false; if (p === this.local) this.ui?.pop("Too close to the net!", "#ffd23d", true); }
    if (p.wall) smash = false;   // The Wall never smashes
    if (flow) closeness = 0;   // Flow State: every contact is a sweet-spot hit
    const spark = !serving && A.spark;   // Black Spark: a perfect hit, 30% faster
    if (spark) { closeness = 0; delete A.spark; }
    let sk = null;             // which skill shaped this shot (for the effects)
    const ox = -p.side;
    // tidy the aim: keep it on the far court, then add a little error for edge-of-reach and dash hits
    let tx = THREE.MathUtils.clamp(aim[0] * ox, 0.9, COURT.halfL - 0.25) * ox;
    let tz = THREE.MathUtils.clamp(aim[1], -COURT.halfW + 0.25, COURT.halfW - 0.25);
    // (kept small: playtesters said aiming "only worked half the time" when this was 0.15 + 1.1·c² + 0.5 dash)
    // players (not bots) are much more accurate (owner: aiming at the lines "sometimes doesn't even go there"); swerves and
    // techniques that move the landing spot come after this and are unchanged
    const err = p.kind === "bot" ? 0.06 + 0.4 * closeness * closeness + (p.dashT > 0 ? 0.2 : 0) + (smash ? 0.15 : 0)
      : 0.03 + 0.12 * closeness * closeness + (p.dashT > 0 ? 0.06 : 0) + (smash ? 0.04 : 0);
    const a = Math.random() * Math.PI * 2, r = Math.random() * err;
    tx += Math.cos(a) * r; tz += Math.sin(a) * r;
    // Schwarzschild Throne: shots hit inside an enemy throne are bent toward its owner (sure-hit: the hole pulls everything in)
    const TF = !serving && this.throneFoe(p);
    if (TF) { tx += (TF.pos.x - tx) * THRONE_PULL; tz += (TF.pos.z - tz) * THRONE_PULL; tx = Math.sign(tx || ox) * Math.max(0.9, Math.abs(tx)); }
    const drop = c === 0 && Math.abs(tx) < 3.2 && !camping;
    // overall pace is ~10% slower than before, and a full smash tops out near 30 m/s (was ~40) so it can be returned
    let speed = 0.9 * p.d.shot * (1 + 0.62 * c) * (smash ? 1.06 : 1) * (drop ? 0.72 : 1) * (serving ? 0.9 : 1);
    // bot smashes are a touch slower than a player's (Easy 0.86, Normal 0.91, Hard 0.96) so they stay returnable
    if (smash && p.kind === "bot") speed *= tierFor(this.brains.get(p)?.level ?? 0.5).smashSpeed * (boss ? 0.94 : 1);
    if (camping && !smash) speed *= 1 - (1 - CAMP_SPEED) * NET_RULE_K;
    if (p.behind && !serving) speed *= TITAN_SPEED;   // wall titans' swats (titanSave)
    // The Wall starts gentle and speeds up as the rally grows (owner: a bit easier): 0.75 -> 1.15 over the first ~57 shots, then
    // keeps creeping up very slowly (owner: at a 500 rally it felt the same): +0.0005 per shot, so ~1.37 at 500, capped at 1.6
    // Stages (bot.js wallStage: 1500 / 2000 / 3000 / 4000 ...): each one lifts that cap by 0.15 (1.75, 1.9, 2.05 ... at most 2.6)
    if (p.wall) {
      const r = this.stats.rally, st = wallStage(r);
      speed *= Math.min(1.6 + 0.15 * st, 2.6, 0.75 + Math.min(r, 57) * 0.007 + Math.max(0, r - 57) * 0.0005);
      if (st > (this.wallStageShown || 0)) {   // announce each new stage once
        this.wallStageShown = st;
        this.ui?.banner("THE WALL GROWS STRONGER", "#ff9d5c", 2.2, `Stage ${st} · ${r} shots · faster returns, sharper aim`);
        this.fx.shake(0.4); sfx.smash?.();
      }
    }
    if (!serving && A.flame) { speed *= 1.25; sk = "flame"; delete A.flame; }   // Flame Magic: Leo Rugiens
    if (!serving && A.thunder) { speed *= 1.18; sk = "thunder"; delete A.thunder; }
    if (spark) { speed *= 1.3; sk = "spark"; }
    if (!serving && A.photon) speed *= A.photon;   // Photon Sphere sling (set and cleared by photonSave)
    const gc = serving || p.wall ? 1 : this.gcOf(p); if (gc > 1) speed *= gc; if (!serving) speed *= this.cupid.shotK(p);   // Galactic Core (R5, every other hit)
    if (smash && A.meteor) { speed *= 1.25; sk = "meteor"; delete A.meteor; delete p.buffs.meteor; p.refreshD(); }
    if (smash && A.splitter) { speed *= 1.15; sk = "splitter"; delete A.splitter; }
    if (smash && A.verdict) { speed *= 1.2; sk = "verdict"; delete A.verdict; }
    if (smash && this.mahoN(p) >= 2) speed *= 0.82;   // Mahoraga's domain: adapted to your smash   // Executioner's Sword (Deadly Sentencing)
    const cyc = !serving && A.cyclone;
    if (cyc) { speed *= 1.1; sk = sk || "cyclone"; delete A.cyclone; }
    let ph = !serving && A.phantom ? 1 : 0;   // Phantom Shot: vanishes mid-flight for the other team (render)
    if (ph) delete A.phantom;
    if (!serving && A.darkness) { delete A.darkness; ph = 1; speed *= 1.15; sk = sk || "darkness"; }   // (legacy) Dimension Slash
    if (!serving && A.quake) { delete A.quake; speed *= 1.15; sk = sk || "quake"; }                  // Whitebeard: the air cracks on contact
    if (!serving && A.deathbeam) { delete A.deathbeam; speed *= 1.45; sk = sk || "deathbeam"; }       // Frieza: Death Beam
    const hyp = !serving && !!A.hypnosis;                                                          // Aizen: forced swerve + hidden
    if (hyp) { delete A.hypnosis; ph = 1; sk = sk || "hypnosis"; }
    const lateral = tz - from[2];
    const sideSign = Math.sign(lateral * ox) || (Math.random() < 0.5 ? 1 : -1);
    let spin = serving ? 0 : -sideSign * p.d.spin * (0.35 + 0.65 * c) * Math.min(1, Math.abs(lateral) / 3 + 0.3) * (cyc ? 2.4 : 1);
    const top = smash ? 0.6 : 0;
    // a smash goes DOWN: the aim depth is squeezed to 2..5 m past the net, it never climbs, and once it crosses the
    // net it dives hard (SMASH_DIVE, deterministic so bots / online clients predict it) -> lands at a steep ~35-50° angle
    if (smash) tx = ox * (2 + (Math.abs(tx) - 0.9) / (COURT.halfL - 1.15) * 3);
    // Easy / Normal bots smash partly at the receiver (Hard still hunts the open corner)
    if (smash && p.kind === "bot") {
      const lv = this.brains.get(p)?.level ?? 0.5;
      const pull = tierFor(lv).smashPull;
      let near = null, nd = 1e9;
      for (const q of this.players) if (q.team !== p.team) { const d = Math.hypot(q.pos.x - tx, q.pos.z - tz); if (d < nd) { nd = d; near = q; } }
      if (near && pull) { tx += (near.pos.x - tx) * pull; tz += (near.pos.z - tz) * pull; tx = Math.sign(tx || ox) * Math.max(3, Math.abs(tx)); }
    }
    // Easy matches run at a slower pace for everyone (opts.pace), and Easy / Normal bots hit softer, higher, more central shots
    speed *= this.opts.pace ?? 1;
    if (!serving) speed *= this.ab.speedK(p);   // pierced by a Death Beam / Black Flash chain (awabil.js)
    let preferHigh = false;
    if (p.kind === "bot" && !smash && !serving) {
      const T = tierFor(this.brains.get(p)?.level ?? 0.5);
      if (T.shot < 1) {
        speed *= T.shot;
        preferHigh = Math.random() < T.loft;            // lofted shots hang in the air: time to get there
        let near = null, nd = 1e9;
        for (const q of this.players) if (q.team !== p.team) { const d = Math.hypot(q.pos.x - tx, q.pos.z - tz); if (d < nd) { nd = d; near = q; } }
        if (near) { tx += (near.pos.x - tx) * T.pull; tz += (near.pos.z - tz) * T.pull; tx = Math.sign(tx || ox) * Math.max(0.9, Math.abs(tx)); }
      }
    }
    // serves are flat drives (fixed pace, apex <= 2.5 m) so they pass the receiver below smash height (2.15 m);
    // they used to balloon up to ~4 m and hand the receiver a free smash
    if (serving) speed = 22 * (this.opts.pace ?? 1);
    // Spatial Magic: through a portal to the back corner farthest from the receiver
    if (!serving && !smash && A.portal) {
      delete A.portal; sk = sk || "portal"; speed *= 1.15;
      let rcv = null, rd = 1e9;
      for (const q of this.players) if (q.team !== p.team) { const dd = Math.hypot(q.pos.x - tx, q.pos.z - tz); if (dd < rd) { rd = dd; rcv = q; } }
      tx = ox * (COURT.halfL - 0.7); tz = (rcv && rcv.pos.z > 0 ? -1 : 1) * (COURT.halfW - 0.7);
      if (sk === "portal") this.vfx.sigil?.(new THREE.Vector3(...from), SKILL.portal.color, 1.2, 0.6, 0.6);
    }
    // Gravity Well: aimed just past the net, crawls over the tape, then dives
    // net lob: a slower, high arc that lands deep (the next-shot drop techniques stay armed for a later shot)
    const netLob = camping && !smash;   // a smash that got through the net rule stays a smash
    if (netLob) {
      const deepX = COURT.halfL - 0.9 - Math.random() * 1.1;
      tx = ox * (Math.abs(tx) + Math.max(0, deepX - Math.abs(tx)) * NET_RULE_K);   // only half of the push toward the back
      speed *= 1 - 0.2 * NET_RULE_K;   // was × 0.8; no forced high arc any more
    }
    const grav = !netLob && !serving && !smash && A.gravity;
    if (grav) { tx = ox * 1.5; sk = "gravity"; delete A.gravity; }
    // Feather Touch: a soft floater that drops just past the net
    const feather = !netLob && !serving && !smash && !grav && A.feather;
    if (feather) { tx = ox * 1.25; sk = sk || "feather"; delete A.feather; }
    let sol = solveShot(from, [tx, tz], grav ? speed * 0.7 : feather ? speed * 0.5 : speed, spin, top, grav ? { clear: 0.12, dive: 45 }
      : feather ? { clear: 0.15, preferHigh: true }
      : smash && from[1] < 2.15 ? { clear: 0.2, dive: SMASH_DIVE }   // a low smash (Ironclad / Meteor) may rise a little first
      : smash ? { clear: 0.1, maxApex: from[1] + 0.6, dive: SMASH_DIVE }
      : serving ? { clear: 0.2, maxApex: 2.5 } : { clear: 0.3, preferHigh });
    // a boosted drive (Death Beam etc.) can be too fast for the solver to land: if a shot aimed INSIDE the court would fly out,
    // take pace off until it lands in (owner: Frieza kept hitting it out of the court)
    if (!serving && !smash && !grav && !feather && Math.abs(tx) <= COURT.halfL && Math.abs(tz) <= COURT.halfW) {
      for (let k = 0; k < 4; k++) {
        const L = simulate({ p: [...from], v: sol.v, s: spin * Math.sqrt(sol.speedFrac || 1), t: top, dv: 0 }).land;
        if (Math.abs(L[0]) <= COURT.halfL - 0.1 && Math.abs(L[1]) <= COURT.halfW - 0.1) break;
        speed *= 0.85; sol = solveShot(from, [tx, tz], speed, spin, top, { clear: 0.3, preferHigh });
      }
    }
    // anti net-camping: the solver likes the flattest arc, which skims the tape right into a net camper's racket.
    // If an opponent stands within CAMP_DIST of the net, a normal shot instead crosses above their standing reach
    // and drops deep behind them (they have to turn and run, or time a jump). Falls back to the normal shot if no
    // such arc exists (MAX_APEX). Smashes and serves are unchanged.
    if (!smash && !serving && !grav && !feather && !netLob && Math.random() < NET_RULE_CHANCE) {
      let top2 = 0;
      for (const q of this.players) if (q.team !== p.team && Math.abs(q.pos.x) < CAMP_DIST && q.pos.x * ox > 0) top2 = Math.max(top2, 1.25 + q.d.reach);
      if (top2) {
        const deep = ox * (Math.abs(tx) + Math.max(0, COURT.halfL - 1.4 - Math.abs(tx)) * NET_RULE_K);
        // the 5 m apex cap makes exact deep lobs impossible from some spots: any arc that lands in the court well
        // behind the camper will do; try the shot's own pace first, then a bit harder
        for (const k of [1, 1.2, 1.4]) {
          const lob = solveShot(from, [deep, tz], speed * k, spin, 0, { clear: Math.max(0.3, (top2 - COURT.netH) * NET_RULE_K) });
          if (lob.err > 50) continue;
          const L = simulate({ p: [...from], v: lob.v, s: spin * Math.sqrt(lob.speedFrac || 1), t: 0, dv: 0 }).land;
          if (L[0] * ox >= CAMP_DIST + 2.3 * NET_RULE_K && Math.abs(L[0]) <= COURT.halfL - 0.1 && Math.abs(L[1]) <= COURT.halfW - 0.2) { sol = lob; tx = L[0]; break; }
        }
      }
    }
    // The Wall never gives a point away (owner 2026-12-09: "someone scored on the wall"): its own return could clip the net or
    // fly out (dive saves hit from 0.5 m up, sometimes from beside the court). Check the flight; if it doesn't land in the
    // far court, send a safe, high ball to the middle of it instead.
    if (p.wall) {
      const ok = (v, sf, sp) => { const r = simulate({ p: [...from], v, s: sp * Math.sqrt(sf || 1), t: top, dv: 0 });
        return !r.hitNet && r.land[0] * ox > 0.5 && Math.abs(r.land[0]) <= COURT.halfL - 0.3 && Math.abs(r.land[1]) <= COURT.halfW - 0.3; };
      if (!ok(sol.v, sol.speedFrac, spin)) {
        // tested on 3000 random dive saves (0.5 m up, anywhere on its side, incl. far outside the court): this always finds one
        let found = false;
        for (const sp of [spin, 0]) for (const d of [5, 4, 6, 3]) for (const k of [1, 0.8, 1.2, 0.65, 1.45, 1.75, 2.1, 2.5, 3]) for (const high of [true, false]) {
          if (found) break;
          const alt = solveShot(from, [ox * d, 0], speed * k, sp, top, { clear: 0.6, preferHigh: high });
          if (ok(alt.v, alt.speedFrac, sp)) { sol = alt; tx = ox * d; tz = 0; spin = sp; found = true; }
        }
      }
    }
    let dv = smash ? SMASH_DIVE : grav ? 45 : 0;
    // Gravity Blade (owner: "the ult can bring the birdie down on your own side"): from deep / low contacts the slow 0.7x solve
    // couldn't reach the net, so it fell on the hitter's side. Check the real flight; retry at full speed, else play a normal shot.
    if (grav) {
      const lands = (so, d) => { const L = simulate({ p: [...from], v: so.v, s: spin * Math.sqrt(so.speedFrac || 1), t: top, dv: d }); return !L.hitNet && L.land[0] * ox > 0.5; };
      if (!lands(sol, 45)) {
        const alt = solveShot(from, [tx, tz], speed, spin, top, { clear: 0.2, dive: 45 });
        if (lands(alt, 45)) sol = alt;
        else { tx = ox * Math.max(3, Math.abs(tx)); sol = solveShot(from, [tx, tz], speed, spin, top, { clear: 0.3, preferHigh }); dv = 0; }
      }
    }
    // Mass (R4+): re-solve the shot with the extra pull past the net, keep it only if it still lands on target
    const ms = !smash && !serving && !grav && !feather && !netLob && !p.wall ? this.massOf(p) : 0;
    if (ms) { const alt = solveShot(from, [tx, tz], speed, spin, top, { clear: 0.3, preferHigh, dive: ms * MASS_DV }); if (alt.err < 0.6) { sol = alt; dv = ms * MASS_DV; } }
    const s = spin * Math.sqrt(sol.speedFrac || 1);
    // swerve (code: juke, by racket rarity): sometimes the shot swerves (bending from the moment it's hit) AWAY from the receiver, always inside the court.
    // A roll that can't be used (no room on the open side, swerve won't fit) carries over to the next shot, so the
    // real rate matches the chance shown on the racket.
    let j = null;
    const J = p.juke;
    const bungee = !serving && A.bungee;   // Bungee Gum: a forced swerve that snaps back across the court (+ a gum tether, render)
    if (bungee) { delete A.bungee; sk = sk || "bungee"; }
    const mirage = (!serving && A.mirage) || bungee || hyp || this.ab.gust(p, serving);   // (Spirit Dive: a wind gust every other shot)
    if (A.mirage && !serving) { delete A.mirage; sk = sk || "mirage"; }
    if (!serving && J && sol.err < 50 && sol.time > 0.35 && !(this.mahoN(p) >= 1) && (p.swerveDue || mirage || Math.random() < J.chance)) {
      const land = sol.land[1], room = COURT.halfW - 0.45;
      // the receiver = the opponent closest to where the shot would land; swerve to the side of the court they're not on
      let rcv = null, rd = 1e9;
      for (const q of this.players) if (q.team !== p.team) { const dd = Math.hypot(q.pos.x - sol.land[0], q.pos.z - land); if (dd < rd) { rd = dd; rcv = q; } }
      const d = rcv ? (rcv.pos.z > land ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1);
      // head for the far sideline from the receiver (if they stand wide, the shot crosses the court to the other edge);
      // a swerve that won't fit waits for a later shot
      const goal = d * (room - 0.4 * Math.random()), shift = goal - land;
      for (const k of bungee ? [1.15, 1, 0.85] : [1, 0.85]) if (!j && d * shift * k >= 0.9 && Math.abs(land + shift * k) >= 2.2) j = solveJuke({ p: [...from], v: sol.v, s, t: top, dv }, sol.time, shift * k, J.late);
      p.swerveDue = !j && !mirage;
    }
    if (flow && !sk) sk = p.buffs.infinity ? "infinity" : p.buffs.asura ? "asura" : "flow";
    return { by: p.id, j, team: p.team, p: from, v: sol.v, s, t: top, dv, kind: smash ? "smash" : drop || grav || feather ? "drop" : c > 0.4 || sk === "thunder" ? "power" : serving ? "serve" : "hit", c, seq: ++this.hitSeq,
      pf: !serving && closeness < 0.55 ? 1 : 0, sk, ph, bg: bungee && j ? 1 : 0, ms: dv && ms ? ms : 0, gc: gc > 1 ? Math.round((gc - 1) * 100) : 0 };   // sweet-spot contact (it is also the most accurate one: err grows with closeness)
  }

  // the shuttle starts its swerve: a pastel-yellow puff + peach trail (its own colors, not the team's), and the landing marker moves
  onJuke() {
    const sh = this.shuttle, p = this.players.find((q) => q.id === sh.lastHitter);
    const col = SWERVE_COLOR, at = new THREE.Vector3(...sh.p);
    sh.juked = sh.hitId;
    this.fx.emit(at, col, 26, 5, 0.4); this.fx.ring(at, col, 1.2, 0.25, false); this.fx.setTrail(SWERVE_TRAIL, 1.2);
    sfx.dash();
    if (p === this.local) { this.ui?.popGlow("SWERVE!", SWERVE_TRAIL); this.stats.swerves++; }
    if (this.landing && this.landing.id === sh.hitId) {
      const sim = simulate(sh, 6);
      this.landing.x = sim.end.p[0]; this.landing.z = sim.end.p[2]; this.landing.t = this.flightT + sim.time; this.cupid.swerved();
    }
  }

  applyHit(h) {
    const sh = this.shuttle, p = this.players.find((q) => q.id === h.by);
    sh.p = [...h.p]; sh.v = [...h.v]; sh.s = h.s; sh.t = h.t; sh.dv = h.dv || 0; sh.j = h.j || null; sh.jt = 0;
    sh.flying = true; sh.lastTeam = h.team; sh.lastHitter = h.by; sh.netted = false;
    sh.hitId = (h.base ?? sh.hitId) + 1; this.lastHit = h; this.lastHitFlight = sh.hitId;
    p?.racketObj?.userData.onHit?.(p);   // weapon reacts to its own hit (Lucy's Monowire: Quickhack spark)
    this.rec?.event("h", h.by, h.kind, Math.round((h.c || 0) * 100) / 100, h.pf ? 1 : 0, h.hz ? 1 : 0, h.cu || 0);   // cu: Cupidium tags (cupidracket.js); hz: Event Horizon black hole (replays draw it)
    // Gura Gura no Mi: the air cracks like glass where it was hit and the game stops while the crack spreads (every client)
    if (h.sk === "quake") this.quakeCrack(p, new THREE.Vector3(...h.p));
    if (h.km && p) this.hollows.kumaHit(p, new THREE.Vector3(...h.p));
    if (h.gs && p) {   // Gravity Slingshot: the pull from the racket to where it caught the shot
      const at = new THREE.Vector3(...h.p); this.vfx.bolt(p.pos.clone().setY(p.pos.y + 1.1), at, "#d9a8ff", 0.35); this.hzFx.impact(at, 0.45, { debris: false, crack: false, pillar: 0 });
      if (p.team === this.local?.team) this.ui?.popGlowC?.("GRAVITY SLINGSHOT!", "#d9a8ff");
    }
    if (h.hz && p) { this.blackHole(new THREE.Vector3(...h.p)); if (p.team === this.local?.team) this.ui?.popGlowC?.("EVENT HORIZON!", "#c77dff"); }
    this.wheelTurn();
    if (h.gh && p) { this.hollows.dart(p, new THREE.Vector3(...h.p)); if (p.team === this.local?.team) this.ui?.popGlowC?.("MINI HOLLOW!", "#ff9ad5"); }
    // Murakumogiri's Tremor perk: smashes shake the court (each client slows its own player / the host's bots)
    if (p && h.kind === "smash" && RACKET[p.racketId]?.perk?.id === "tremor") { this.debuffFoes(p, "quaked", 0.6); this.fx.shake(0.6); }
    this.flightT = 0;
    // predict the landing spot (the flight model is deterministic) for the landing marker
    // without the juke: the marker is fooled too (Hawk Vision sees through it)
    const seeAll = !!this.local?.buffs.vision;
    const sim = simulate({ p: [...h.p], v: [...h.v], s: h.s, t: h.t, dv: h.dv || 0, j: seeAll ? h.j || null : null, jt: 0 }, 6);
    this.landing = { x: sim.end.p[0], z: sim.end.p[2], t: sim.time, smash: h.kind === "smash", team: h.team, id: sim.hitNet ? -1 : sh.hitId };
    this.endless?.onHit(h, this.landing);
    if (p && h.kind === "smash" && (p.rank | 0) >= 1 && !(p.thrOff > 0) && RACKET[p.racketId]?.perk?.id === "horizon" && !sim.hitNet) {
      this.tidalWell(p, this.landing);
      this.rec?.event("tw", p.id, Math.round(this.landing.x * 100) / 100, Math.round(this.landing.z * 100) / 100, Math.round(this.landing.t * 100) / 100);   // clips draw the well
    }
    this.ab.onHit(h, p);   // awakening abilities: helper returns, decoys, zones, teleports (awabil.js)
    // Mass stacks (R4+): every hit by the holder adds one (every client, so the HUD and the next shot agree)
    if (p && (p.rank | 0) >= 3 && RACKET[p.racketId]?.perk?.id === "horizon") {
      const was = p.massN || 0; p.massN = Math.min(MASS_MAX, was + 1); p.ehN = (p.ehN || 0) + 1;
      if (p === this.local && h.ms >= 2) this.ui?.popGlowC?.(`MASS ×${h.ms}`, "#b98cff");
      if (p === this.local && h.gc >= 10 && h.gc > (p.gcPop || 0) && h.gc % 10 === 0) { p.gcPop = h.gc; this.ui?.popGlowC?.(`GALACTIC CORE +${h.gc}%`, "#ffe2b0"); }   // once at +10% and +20% per rally
    }
    this.massFx.onHit(h, h.ms || 0, sh.hitId, new THREE.Vector3(...h.p));
    // Schwarzschild Throne bar (R5): black-hole saves, photon catches and plain hits fill it (every client, deterministic)
    if (this.hasThrone(p) && !(p.thrT > 0) && !(p.thrOff > 0) && !this.replay) {
      const was = p.thr || 0; p.thr = Math.min(1, was + (h.hz ? THRONE_FILL.hz : h.ps ? THRONE_FILL.ps : THRONE_FILL.hit));
      if (p === this.local && was < 1 && p.thr >= 1) { this.ui?.popGlowC?.("SCHWARZSCHILD THRONE READY · H", "#c9a2ff"); sfx.ui(); }
    }
    sh.orb = null;
    if (h.ps && p) {   // Photon Sphere: hold + circle first (stepShuttle → photonOrbit), then the slung flight
      sh.orb = { ...h.ps, end: [...h.p], id: sh.hitId }; sh.hold = PHOTON_ORBIT; sh.p = [h.ps.c[0] + h.ps.r * Math.cos(h.ps.a0), h.ps.y0, h.ps.c[1] + h.ps.r * Math.sin(h.ps.a0)];
      this.prevShuttle.set(...sh.p); this.landing.t += PHOTON_ORBIT;
      const at = new THREE.Vector3(h.ps.c[0], 1.2, h.ps.c[1]);
      this.fx.ring(at, "#ffe9a0", h.ps.r * 2.4, 0.5); this.fx.emit(at, "#ffe9a0", 26, 3, 0.5); this.fx.emit(at, "#c77dff", 16, 2, 0.5);
      if (p.team === this.local?.team) this.ui?.popGlowC?.("PHOTON SPHERE!", "#ffe9a0");
    }
    // Awakening bar: every hit fills it, PERFECTs and smashes more
    if (h.kind !== "serve") this.gainAwk(p, 0.06 + (h.pf ? 0.04 : 0) + (h.kind === "smash" ? 0.03 : 0));
    if (this.state === "serve") { this.state = "rally"; this.stateT = 0; this.ui?.serve(false); if (this.server) this.server.locked = false; }
    this.stats.rally++;
    if (p === this.local) { this.stats.hits++; if (h.kind === "smash") this.stats.smashes++; if (h.pf) this.stats.perfects++; }
    // a skill-shaped shot: it bursts off the racket, flies with a halo + spiral, and explodes where it lands (onPoint)
    this.skShot = null;
    for (const id of [h.sk, h.ph ? "phantom" : null]) if (id && SKILL[id]) {
      const S = SKILL[id];
      this.vfx.launch(new THREE.Vector3(...h.p), S);
      const quiet = id === "flow" || id === "infinity" || id === "asura";   // always-on buffs: no popup / halo on every single hit
      if (p === this.local && !quiet) this.ui?.popGlowC?.(S.name.toUpperCase(), S.color);
      if (!quiet && !this.skShot) this.skShot = { id: sh.hitId, S };
    }
    const at = new THREE.Vector3(...h.p), col = p ? "#" + p.accent.getHexString() : "#ffffff";
    if (p) p.swing.hit = true;
    if (p?.hands) this.handHit(p, new THREE.Vector3(...h.p), h);
    // the payoff scales with the charge tier you released at (like a mini-turbo's flame size)
    const tier = h.kind === "serve" ? 0 : chargeTier(h.c || 0), tcol = TIER_COLORS[tier], mine = p === this.local;
    if (p) p.kick(0.1 + tier * 0.05);
    if (tier) this.fx.emit(at, tcol, 10 + tier * 12, 4 + tier * 2, 0.4, 0, 2);
    if (!this.net) this.hitstop = h.kind === "smash" ? 0.07 : 0.015 + tier * 0.015;
    if (mine) this.fovKick = Math.max(this.fovKick, h.kind === "smash" ? 10 : tier * 1.5);
    if (h.kind === "smash") {
      this.fx.emit(at, col, 90, 11, 0.8, 0, 3); this.fx.emit(at, "#ffffff", 30, 6, 0.4);
      this.fx.ring(at, col, 4, 0.5, false); this.fx.ring(at, tcol, 2.6, 0.35, false); this.fx.shake(0.6); if (!this.net) this.slowmo = 0.14;
      this.fx.setTrail(h.sk === "meteor" ? "#ff7a3d" : col, h.sk === "meteor" ? 2 : 1.2); sfx.smash(); sfx.hit(1, tier);
      this.ui?.pop(p?.boss === "ironclad" ? "IRON SMASH!" : h.sk === "verdict" ? "EXECUTION!" : "SMASH!", p?.boss ? bossDef(p.boss).color : col);
      if (mine) this.ui?.flash();
      if (this.vfx.bx) { const B = this.vfx.bfx; B.crescent(at, new THREE.Vector3(...h.v), col, 3.2, 0.3, (Math.random() - 0.5) * 0.8); B.glints(at, col, 4, 1.4, 0.4); B.shell(at, tcol, 2.2, 0.3); }
    } else {
      const pw = h.kind === "power" ? 1 : 0;
      this.fx.emit(at, col, 22 + pw * 30, 4 + pw * 4, 0.45);
      if (pw) { this.fx.ring(at, col, 2.2, 0.35, false); this.fx.shake(0.2); }
      this.fx.setTrail(h.sk ? SKILL[h.sk]?.color || col : tier ? tcol : col, h.sk ? 1 : pw * 0.6 + tier * 0.15); sfx.hit(pw, tier);
      if (h.kind === "drop") this.ui?.pop("DROP", col, true);
    }
    // Rally Pass shuttle trail cosmetic (cosmetics.js): the hitter's own trail color, unless a technique colors the shot
    const trail = p && !h.sk && this.opts.players?.find((q) => q.id === p.id)?.trail;
    if (trail) this.fx.setTrail(trail, Math.max(this.fx.trailBoost, 0.9));
    if (h.ms) this.fx.setTrail("#7a3cff", 1 + h.ms * 0.2);   // Mass: heavy violet trail (massfx adds the dark smoke)
    if (h.gc) { this.fx.setTrail("#ffd08a", 1 + h.gc * 0.04); this.massFx.core(new THREE.Vector3(...h.p), h.gc); }   // Galactic Core: white-gold core trail
    this.cupid.onHit(h, p);
    if (h.pf) {
      this.fx.emit(at, "#fff3a8", 18, 3, 0.5, 1, 1); this.fx.ring(at, "#fff3a8", 1.6, 0.3, false);
      if (mine) { sfx.perfect(); if (h.kind !== "smash") this.ui?.pop("PERFECT!", "#fff3a8", true); }
    }
    // rally streak: each return rings one note higher (a coin streak); every 5 shots gets a fanfare
    const n = this.stats.rally;
    if (h.kind !== "serve") { sfx.rally(n); this.ui?.rally(n); }
    if (n >= 5 && n % (n > 20 ? 10 : 5) === 0) {
      sfx.milestone(); this.ui?.popGlow(`RALLY ×${n}!`, "#ffb48f");
      for (let k = -1; k <= 1; k += 2) this.fx.emit(new THREE.Vector3(0, COURT.netH + 0.6, k * COURT.halfW), "#ffe36b", 30, 6, 1, 4, 5);
    }
  }

  // ---------------------------------------------------------------- network
  onNet(m) {
    const sh = this.shuttle;
    if (m.k === "st") {
      const lag = this.net.lagFrom(m.rt);
      for (const s of m.list || []) { const p = this.players.find((q) => q.id === s.id); if (p && p.kind === "remote") p.setRemote(s, lag); }
    } else if (m.k === "ht") { if (this.rumbling) this.heatBlast(m.at);
    } else if (m.k === "sk") {
      const p = this.players.find((q) => q.id === m.id), S = SKILL[m.s];
      if (p && S && p !== this.local && p.kind !== "bot" && (this.state === "rally" || this.state === "serve")) this.skillGoes(p, S);
    } else if (m.k === "aw") {
      const p = this.players.find((q) => q.id === m.id);
      if (p && p !== this.local && p.kind !== "bot" && AWAKEN[m.s] && (this.state === "rally" || this.state === "serve")) { p.skill = m.s; this.awakenGoes(p); }
    } else if (m.k === "cu") { this.cupid.onNet(m);
    } else if (m.k === "gs" || m.k === "tdf") {
      const p = this.players.find((q) => q.id === m.id);
      if (p && p !== this.local && p.kind !== "bot" && this.state === "rally") m.k === "gs" ? this.slingGoes(p) : this.dilateGoes(p);
    } else if (m.k === "thr") {
      const p = this.players.find((q) => q.id === m.id);
      if (p && p !== this.local && p.kind !== "bot" && !(p.thrT > 0) && (this.state === "rally" || this.state === "serve")) this.throneGoes(p);
    } else if (m.k === "clm") {
      const c = this.clash;
      if (c && this.authority && c.mode === "react") { if (Array.isArray(m.rt)) (c.rts ||= {})[m.id] = m.rt; }   // react: only their times (rounds are judged here)
      else if (c && this.authority && (m.d || 0) >= (c.d[m.id] || 0)) { c.n[m.id] = m.n || 0; c.r[m.id] = m.r ?? m.n ?? 0; c.d[m.id] = m.d || 0; }   // n is recent-weighted (can go down): take the newest
    } else if (m.k === "clp") {
      if (this.clash && !this.authority) { this.clash.P = m.P; if (m.W) this.clash.rw = m.W.map((r) => [r[0] ?? Infinity, r[1] ?? Infinity, r[2]]); if (m.M && (m.M !== this.clash.mode || m.G !== this.clash.goAt) && this.clash.t < 0.3 && !this.clash.sl) this.clashMode(this.clash, m.M, m.G ?? this.clash.goAt); }
    } else if (m.k === "clr") {
      if (this.clash) this.endClash(m.w);
    } else if (m.k === "gh") {
      this.onGhost(m);
    } else if (m.k === "ab") {
      if (this.state === "rally" || this.state === "serve") this.ab.onNet(m);
    } else if (m.k === "hit") {
      if (this.state === "over" || this.state === "point") return;
      // two teammates can hit the same flight at once: everyone keeps the hit from the lower id
      const fresh = m.base === sh.hitId, clash = this.lastHit && m.base === this.lastHit.base && m.by < this.lastHit.by;
      // a serve always counts while we're waiting for it (re-syncs a flight count that drifted)
      const serve = m.kind === "serve" && this.state === "serve" && !sh.flying;
      if (!fresh && !clash && !serve) return;
      const before = this.shuttleObj.position.clone();
      this.applyHit(m);
      // catch up on the time the message spent in flight
      const ff = this.net.lagFrom(m.rt) * (this.warp && !this.warpPaused() ? WARP : 1) + 1 / 60;   // (inside an Overclock the world runs slower)
      for (let t = 0; t < ff; t += PHYS.dt) this.stepShuttle(PHYS.dt);
      this.flightT += ff;
      // ease the catch-up jump instead of teleporting (visual only)
      this.prevShuttle.set(...sh.p);
      const jump = before.sub(this.prevShuttle);
      this.shErr.copy(jump.length() < 6 ? jump : new THREE.Vector3());
    } else if (m.k === "point" && !this.authority) {
      this.score = m.score; this.serveTeam = m.serveTeam; this.serveIdx = m.serveIdx;
      if (m.hitId != null) { sh.hitId = m.hitId; this.lastHit = null; }
      this.state = "rally"; this.onPoint(m.team, m.reason, m.at, m.v);
    } else if (m.k === "serve" && !this.authority) {
      this.score = m.score; this.serveTeam = m.serveTeam; this.serveIdx = m.serveIdx;
      if (m.hitId != null) { sh.hitId = m.hitId; this.lastHit = null; }
      this.setState("serve");
    } else if (m.k === "over" && !this.authority) {
      this.score = m.score; this.onOver(m.winner);
    } else if (m.k === "sync?" && this.authority) {
      this.net.send({ k: "sync", s: this.syncState() }, m.from);
    } else if (m.k === "sync" && !this.authority) {
      this.applySync(m.s);
    } else if (m.k === "leave" || m.k === "closed") {
      const id = m.k === "closed" ? this.net.hostId : m.id;
      if (this.ghosts.has(id)) { this.dropGhost(id); return; }
      if (id === this.net.hostId && !this.authority) { this.game.input.setWantLock(false); this.ui?.banner("HOST LEFT", "#ff7d9b", 3); this.state = "over"; setTimeout(() => this.opts.onEnd?.({ won: null, aborted: true, score: [...this.score], stats: { ...this.stats } }), 1500); return; }
      const p = this.players.find((q) => q.id === id);
      if (p && p.kind === "remote" && this.authority) { p.kind = "bot"; p.name += " (bot)"; this.brains.set(p, new BotBrain(this, p, 0.4)); this.ui?.pop("A player left — a bot takes over", "#ffd23d", true); }
    }
  }

  // full snapshot from the host: used by spectators joining mid-match and by the stuck-game watchdog
  syncState() {
    const sh = this.shuttle;
    return {
      state: this.state, score: [...this.score], serveTeam: this.serveTeam, serveIdx: [...this.serveIdx], flightT: this.flightT,
      sh: { p: sh.p, v: sh.v, s: sh.s, t: sh.t, dv: sh.dv || 0, j: sh.j || null, jt: sh.jt || 0, flying: sh.flying, lastTeam: sh.lastTeam, lastHitter: sh.lastHitter, hitId: sh.hitId },
      rt: Math.round((this.net?.rtt || 0) * 1000) / 1000, cu: this.cupid.snap(),
    };
  }
  applySync(s) {
    if (!s || this.state === "over") return;
    this.score = s.score; this.serveTeam = s.serveTeam; this.serveIdx = s.serveIdx; this.lastHit = null; this.stuckT = 0; this.cupid.restore(s.cu);
    if (s.state === "serve" || s.state === "intro") { this.shuttle.hitId = s.sh.hitId; this.setState(s.state); return; }
    const sh = this.shuttle;
    Object.assign(sh, { ...s.sh, p: [...s.sh.p], v: [...s.sh.v], netted: false });
    this.flightT = s.flightT || 0;
    this.state = s.state === "point" ? "point" : "rally"; this.stateT = 0;
    this.ui?.serve(false); for (const p of this.players) p.locked = false;
    if (sh.flying) { const ff = this.net.lagFrom(s.rt); for (let t = 0; t < ff; t += PHYS.dt) this.stepShuttle(PHYS.dt); this.flightT += ff; }
    this.prevShuttle.set(...sh.p);
    this.ui?.score(this.score, this.serveTeam);
  }

  // online safety net: if the game looks frozen (a rally with no shuttle in the air, or a point that never moves on to
  // the next serve), clients ask the host for a full sync and the host settles a dead rally itself
  watchdog(dt) {
    if (!this.net || this.state === "over" || this.state === "intro") { this.stuckT = 0; return; }
    const sh = this.shuttle;
    const stuck = (this.state === "rally" && !sh.flying) || (this.state === "point" && !this.authority);
    this.stuckT = stuck ? this.stuckT + dt : 0;
    if (this.authority) {
      if (this.state === "rally" && this.stuckT > 2.5) { this.stuckT = 0; this.awardPoint(sh.lastTeam == null ? 1 - this.serveTeam : 1 - sh.lastTeam, "out", [sh.p[0], sh.p[2]]); }
    } else if (this.stuckT > (this.state === "point" ? 5 : 3)) {
      this.stuckT = 0; this.net.send({ k: "sync?", from: this.net.me }, this.net.hostId);
    }
  }

  // ---------------------------------------------------------------- spectator ghosts
  ghostState() { const g = this.ghostCam; return { id: this.net.me, n: this.opts.myName || "Ghost", p: [g.pos.x, g.pos.y, g.pos.z].map((v) => Math.round(v * 100) / 100), y: Math.round(g.yaw * 100) / 100 }; }
  onGhost(m) {
    if (!m.id || !Array.isArray(m.p)) return;
    let g = this.ghosts.get(m.id);
    if (!g) { g = { obj: makeGhost(String(m.n || "Ghost").slice(0, 16)), t: 0 }; g.obj.position.set(...m.p); this.scene.add(g.obj); this.ghosts.set(m.id, g); }
    g.target = new THREE.Vector3(...m.p); g.yaw = +m.y || 0; g.t = 0;
  }
  dropGhost(id) { const g = this.ghosts.get(id); if (!g) return; this.scene.remove(g.obj); g.obj.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); this.ghosts.delete(id); }
  renderGhosts(dt) {
    for (const [id, g] of this.ghosts) {
      g.t += dt;
      if (g.t > 5) { this.dropGhost(id); continue; }
      g.obj.position.lerp(g.target, 1 - Math.exp(-dt * 8));
      const body = g.obj.userData.body;
      body.position.y = Math.sin(this.time * 2.4 + id.length) * 0.12;
      const ty = -g.yaw + Math.PI / 2; body.rotation.y += Math.atan2(Math.sin(ty - body.rotation.y), Math.cos(ty - body.rotation.y)) * Math.min(1, dt * 8);
    }
  }
  // free-fly camera for spectators / replays: WASD along where you look (flat), ghostUp / ghostDown / ghostFast binds (Space / L-Shift / F)
  renderGhostCam(dt) {
    const c = this.ghostCam, inp = this.game.input, look = inp.takeLook();
    c.yaw += look.dx * 0.0035; c.pitch = THREE.MathUtils.clamp(c.pitch + look.dy * 0.0035, -1.45, 1.45);
    let fwd = 0, right = 0, up = 0;
    if (inp.act("forward")) fwd += 1; if (inp.act("back")) fwd -= 1;
    if (inp.act("right")) right += 1; if (inp.act("left")) right -= 1;
    if (inp.act("ghostUp")) up += 1; if (inp.act("ghostDown")) up -= 1;   // default Space / L-Shift (Settings → Controls)
    const sp = (inp.act("ghostFast") ? 22 : 9) * dt, fx = Math.cos(c.yaw), fz = Math.sin(c.yaw);
    const n = Math.hypot(fwd, right) || 1;
    c.pos.x += ((fx * fwd - fz * right) / n) * sp; c.pos.z += ((fz * fwd + fx * right) / n) * sp; c.pos.y += up * sp;
    c.pos.x = THREE.MathUtils.clamp(c.pos.x, -45, 45); c.pos.z = THREE.MathUtils.clamp(c.pos.z, -35, 35); c.pos.y = THREE.MathUtils.clamp(c.pos.y, 0.4, 30);
    const fov = 62; if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.camera.position.copy(c.pos);
    this.camera.lookAt(c.pos.clone().add(new THREE.Vector3(fx * Math.cos(c.pitch), -Math.sin(c.pitch), fz * Math.cos(c.pitch))));
  }

  // ---------------------------------------------------------------- local player controls
  localInput(input) {
    const s = this.viewSide;
    let fwd = 0, right = 0;
    if (input.act("forward")) fwd += 1; if (input.act("back")) fwd -= 1;
    if (input.act("right")) right += 1; if (input.act("left")) right -= 1;
    // camera-relative, like Roblox: W walks where the camera looks
    const fx = Math.cos(this.cam.yaw), fz = Math.sin(this.cam.yaw);
    const mx = fx * fwd - fz * right, mz = fz * fwd + fx * right;
    // aim: the crosshair (just above screen centre) projected onto the floor, clamped to the far court
    {
      this.ray.setFromCamera(new THREE.Vector2(0, CROSSHAIR_Y), this.camera);
      const hit = new THREE.Vector3();
      // first person, looking at or above the horizon: the crosshair never meets the floor, so aim deep along it
      if (!this.ray.ray.intersectPlane(this.plane, hit) && this.firstPerson) {
        const o = this.ray.ray.origin, d = this.ray.ray.direction.clone().setY(0).normalize(), backX = -s * (COURT.halfL - 0.25);
        const t = d.x * -s > 0.05 ? (backX - o.x) / d.x : 40;   // to the far back line along where you look
        hit.copy(o).addScaledVector(d, Math.max(0.1, t)).setY(0);
      }
      if (hit.lengthSq() > 0) {
        const ox = -s;
        this.aim = [THREE.MathUtils.clamp(hit.x * ox, 0.9, COURT.halfL - 0.25) * ox, THREE.MathUtils.clamp(hit.z, -COURT.halfW + 0.25, COURT.halfW - 0.25)];
      }
    }
    return {
      mx, mz, jump: input.act("jump") || input.actPressed("jump"),   // (owner: holding jump keeps jumping, again on every landing)
      dash: input.actPressed("dash"),
      swing: input.act("swing") || input.actPressed("swing"), tap: input.actPressed("swing"), assist: true, aim: this.aim, skill: input.actPressed("skill"), awaken: input.actPressed("awaken"), throne: input.actPressed("throne"), sling: input.actPressed("sling"), dilate: input.actPressed("dilate"), kiss: input.actPressed("kiss"), bloom: input.actPressed("bloom"),
      face: [fx, fz], // always face where the camera looks
    };
  }

  // ---------------------------------------------------------------- render
  render(dt, alpha) {
    softGlow(this.scene);   // every additive glow at GLOW_K (fx.js, owner: less white glow at all times)
    for (const p of this.players) p.render(dt, alpha);
    this.renderSkills(dt);
    // serve marker (owner: make it clear who serves): a bobbing arrow in the server's team color over their head while a serve waits
    {
      const S = this.state === "serve" && !this.cine ? this.server : null;
      if (S && !this.serveMark) {
        this.serveMark = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false, depthTest: false, transparent: true });
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 4), mat); cone.rotation.x = Math.PI; cone.renderOrder = 999;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 6, 40), mat); ring.rotation.x = Math.PI / 2; ring.position.y = -2.25; ring.renderOrder = 999;
        this.serveMark.add(cone, ring); this.serveMark.userData.mat = mat; this.scene.add(this.serveMark);
      }
      if (this.serveMark) {
        this.serveMark.visible = !!S;
        if (S) {
          this.serveMark.userData.mat.color.copy(S.accent);
          this.serveMark.position.set(S.pos.x, S.pos.y + 2.3 * (S.avatar?.scale.y || 1) + Math.sin(this.time * 5) * 0.12, S.pos.z);
          this.serveMark.rotation.y += dt * 2;
        }
      }
    }
    this.endless?.tick(dt); this.hollows.tick(dt); this.ab.render(dt);
    if (this.state === "boss") { this.renderBoss(dt); return; }
    const sh = this.shuttle;
    const sp = this.prevShuttle.clone().lerp(new THREE.Vector3(...sh.p), alpha).add(this.shErr);
    this.shErr.multiplyScalar(Math.exp(-dt * 14));
    this.shuttleObj.position.copy(sp);
    const v = new THREE.Vector3(...sh.v);
    if (v.lengthSq() > 0.5) this.shuttleObj.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize().negate()), 0.5);
    else this.shuttleObj.quaternion.slerp(new THREE.Quaternion(), 0.2);
    // Phantom Shot: gone for the other team through the middle of its flight
    const lh = this.lastHit, ld0 = this.landing;
    const fr = lh?.ph && sh.flying && ld0 ? this.flightT / Math.max(0.2, ld0.t) : 0;
    const hidden = fr > 0.18 && fr < 0.8 && !!this.local && this.local.team !== lh.team;
    if (hidden !== this.shHidden) { this.shHidden = hidden; this.fx.emit(sp, SKILL.phantom.color, 30, 3, 0.4); }
    this.shuttleObj.visible = !hidden;
    // Quickhack (Rally Pass technique): your view glitches while you're short-circuited
    const hkd = !!this.local?.buffs?.hacked; if (hkd !== this.hackedFx) { this.hackedFx = hkd; document.body.classList.toggle("hacked", hkd); }
    const bg = this.scene.background, bright = this.domShown?.size && bg?.isColor ? (bg.r * 0.3 + bg.g * 0.59 + bg.b * 0.11) > 0.45 : false;
    const hk = bright ? 1 : 0.85, hm = this.shHalo.material;
    this.bloomK = bright ? 0.14 : 0.22;   // owner: the bloom swallowed the white shuttle (main loop reads view.bloomK); 2026-12-10: less white glow overall
    this.shHalo.position.copy(sp); this.shHalo.visible = !hidden && this.state !== "boss";
    hm.opacity += (hk - hm.opacity) * Math.min(1, dt * 6); this.shHalo.scale.setScalar(bright ? 0.75 : 0.6);
    this.blob.position.set(sp.x, 0.07, sp.z);
    // (owner: Phantom Shot was too strong with nothing to read; with the update on, its shadow stays on the floor)
    this.blob.visible = (sh.flying || this.state === "serve") && (!hidden || this.phShadow) && !this.opts.noMarker;
    this.blob.scale.setScalar(1 + Math.min(sp.y, 8) * 0.05);
    this.fx.update(dt, sp, sh.flying && !hidden);
    this.massFx.update(dt, sp, sh, hidden); this.hzFx.update(this.clock()); this.cupid.render(dt, sp, this.camera);
    for (const q of this.players) { const u = q.racketObj?.userData; if (u) u.gc = (q.rank | 0) >= 4 && !(q.thrOff > 0) ? Math.min(1, (q.ehN || 0) / 10) : 0; }   // Galactic Core: racket's hole grows
    const sks = this.skShot, me = this.local, fp = this.firstPerson;
    this.vfx.update(dt, this.players.filter((q) => !(fp && q === me)),
      (q) => (q.kind === "remote" ? q.remoteBuffs || [] : Object.keys(q.buffs)),
      (q) => (q.kind === "remote" ? q.remoteArm || [] : Object.keys(q.arm).filter((k) => q.arm[k])),
      (b) => SKILL[b]?.color || DEBUFF[b]?.color || (b === "awaken" ? AWAKEN_COLOR : undefined),
      sks && sh.flying && sks.id === sh.hitId && !hidden ? { pos: sp, color: sks.S.color } : null);
    this.env.update(dt);
    this.tickDomain(dt);
    this.renderGhosts(dt);
    this.renderGum(sp, sh, hidden);

    // landing marker for shots coming at the local player's side
    {
      const Lp = this.local, ld = this.landing, show = !!(Lp && ld && (ld.smash || Lp.buffs.vision || RACKET[Lp.racketId]?.perk?.id === "kiroshi" || this.opts.hawkEye && !this.opts.noMarker) && sh.flying && this.state === "rally" && ld.team !== Lp.team && ld.id === sh.hitId);   // smashes only (all shots with Hawk Vision)
      this.landMark.visible = show && !this.opts.noMarker;
      if (show) {
        const left = Math.max(0, ld.t - this.flightT), k = 1 - left / Math.max(0.05, ld.t);
        this.landMark.position.x = ld.x; this.landMark.position.z = ld.z;
        const col = ld.smash ? "#ff4d6d" : "#fff4c8";
        this.landRing.material.color.set(col); this.landFill.material.color.set(col);
        this.landFill.scale.setScalar(Math.max(0.05, k));
        this.landMark.scale.setScalar(ld.smash ? 1.15 + Math.sin(this.time * 18) * 0.06 : 1);
      }
    }
    // reticle
    const L = this.local;
    this.reticle.visible = !!L && (this.state === "rally" || this.state === "serve");
    this.reticle.position.x = this.aim[0]; this.reticle.position.z = this.aim[1];
    if (L) {
      const ch = L.swing.st === "charge" ? L.swing.charge : 0;
      this.reticleCharge.geometry.dispose();
      this.reticleCharge.geometry = new THREE.RingGeometry(0.56, 0.7, 32, 1, Math.PI / 2, Math.max(0.01, ch * Math.PI * 2));
      this.reticleCharge.material.color.set(TIER_COLORS[chargeTier(ch)] === "#ffffff" ? "#ffd23d" : TIER_COLORS[chargeTier(ch)]);
      this.reticle.scale.setScalar(1 + Math.sin(this.time * 6) * 0.04);
      this.ui?.hud(L, this);
    }

    // third-person orbit camera (Roblox-style): right-drag to turn, wheel to zoom, follows your player
    if (this.replay?.view === "video") { this.replay.renderCam(dt); return this.offscreenArrow(sp, sh); }
    if (this.spectate) { this.renderGhostCam(dt); return this.offscreenArrow(sp, sh); }
    const c = this.cam, look = this.game.input.takeLook();
    c.yaw += look.dx * 0.0035;
    c.pitch = THREE.MathUtils.clamp(c.pitch + look.dy * 0.0035, this.firstPerson ? -1.3 : -0.1, this.firstPerson ? 1.35 : 1.2);
    if (this.firstPerson && L) { this.renderFirstPerson(dt, L); return this.offscreenArrow(sp, sh); }
    c.dist = THREE.MathUtils.clamp(c.dist * Math.pow(1.0012, look.wheel), 3, 30);
    if (look.wheel && !this.replay) {   // remember the zoom for every later match (saved 0.6 s after the wheel stops)
      clearTimeout(this.zoomSaveT);
      this.zoomSaveT = setTimeout(() => saveUpdate((q) => { (q.settings ||= {}).camDist = Math.round(c.dist * 100) / 100; }), 600);
    }
    const focus = L ? L.root.position : new THREE.Vector3(this.viewSide * 5, 0, 0);
    const tk = L?.titanK || 1;   // Attack Titan form: look from higher up so the bigger body doesn't block the court
    this.camLook.lerp(new THREE.Vector3(focus.x, focus.y + 1.5 * tk, focus.z), 1 - Math.exp(-dt * 12));
    const f = new THREE.Vector3(Math.cos(c.yaw), 0, Math.sin(c.yaw));
    // over-the-shoulder offset to the right (always-locked camera)
    this.shoulder += (1.2 - this.shoulder) * Math.min(1, dt * 10);
    const look2 = this.camLook.clone().add(new THREE.Vector3(-f.z, 0, f.x).multiplyScalar(this.shoulder));
    const pos = look2.clone().addScaledVector(f, -c.dist * Math.cos(c.pitch)).add(new THREE.Vector3(0, c.dist * Math.sin(c.pitch), 0));
    pos.y = Math.max(0.4, pos.y);
    // FOV punch (Mario Kart boost): kicks wide on smashes/dashes, eases back
    this.fovKick *= Math.exp(-dt * 6);
    const fov = 55 + this.fovKick;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    const sk = this.fx.shakeAmt;
    this.camera.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk));
    this.camera.lookAt(look2);
    this.offscreenArrow(sp, sh);
  }

  // Bungee Gum: a stretchy pink strand from the hitter's racket to the shuttle while the gummed shot flies
  renderGum(sp, sh, hidden) {
    const lh = this.lastHit, on = !!(lh?.bg && sh.flying && !hidden && this.lastHitFlight === sh.hitId);
    if (!on) { if (this.gum) this.gum.visible = false; return; }
    if (!this.gum) {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 16), 3));
      this.gum = new THREE.Line(g, new THREE.LineBasicMaterial({ color: SKILL.bungee.color, transparent: true, opacity: 0.9, toneMapped: false }));
      this.gum.frustumCulled = false; this.scene.add(this.gum);
    }
    const p = this.players.find((q) => q.id === lh.by); if (!p) { this.gum.visible = false; return; }
    const a = p.racketObj.getWorldPosition(new THREE.Vector3()), arr = this.gum.geometry.attributes.position.array;
    const sag = Math.min(2, a.distanceTo(sp) * 0.08) * (1 + 0.3 * Math.sin(this.time * 14));
    for (let i = 0; i < 16; i++) { const k = i / 15; arr[i * 3] = a.x + (sp.x - a.x) * k; arr[i * 3 + 1] = a.y + (sp.y - a.y) * k - Math.sin(k * Math.PI) * sag; arr[i * 3 + 2] = a.z + (sp.z - a.z) * k; }
    this.gum.geometry.attributes.position.needsUpdate = true; this.gum.visible = true;
  }

  // skill visuals: Overclock afterimages + green grade (auras / armed glows / skill shots: this.vfx, see render)
  renderSkills(dt) {
    for (const p of this.players) {
      const buffs = p.kind === "remote" ? p.remoteBuffs || [] : Object.keys(p.buffs);
      const oc = buffs.includes("overclock") || (this.warp?.p === p);
      let g = this.afterimg.get(p);
      if (oc && !g) this.afterimg.set(p, (g = new Afterimages(this.scene, p)));
      if (g) g.update(dt, oc && !(p === this.local && this.firstPerson));
    }
    if (this.boss?.armor?.visor) this.boss.armor.visor.material.color.setHSL(0.99, 1, 0.5 + 0.12 * Math.sin(this.time * 9));
    const want = this.local && this.local.buffs.overclock ? 1 : 0;
    this.warpK += (want - this.warpK) * Math.min(1, dt * 8);
    this.game.setWarp?.(this.warpK);
  }

  // Ironclad drops from the sky onto his side of the court; the camera watches from the net, then pushes in on the visor
  renderBoss(dt) {
    const B = this.boss, t = this.stateT, base = B.pos.clone(), bc = bossDef(B.boss).color;
    if (B.behind) {   // Founding Titan: no drop-in; the camera tilts up from the court past his marching titans to him
      if (t > 2.6 && !this.bossRoared) { this.bossRoared = true; sfx.growl(); this.bossEl?.classList.add("named"); this.fx.shake(0.8); }
      this.fx.update(dt, new THREE.Vector3(...this.shuttle.p), false);
      this.env.update(dt);
      const S = this.rumbling?.statueAt || new THREE.Vector3(B.side * 35, 16, 0), k = THREE.MathUtils.smoothstep(t, 0.2, 4.4);
      // rises above the 11 m titans so they never cover him (owner: they blocked the whole cutscene)
      // straight down the middle: the titans stand aside at both sidelines (titans.js `part`)
      this.camera.position.set(-B.side * (12 - 4 * k), 4 + 13 * k, 0);
      this.camera.lookAt(new THREE.Vector3(B.side * 6, 6, 0).lerp(S, k));
      if (this.camera.fov !== 50) { this.camera.fov = 50; this.camera.updateProjectionMatrix(); }
      return;
    }
    const fall = Math.max(0, 1.45 - t), y = fall > 0 ? Math.min(16, fall * fall * 7.5) : 0;
    B.root.position.set(base.x, y, base.z);
    if (fall <= 0 && !this.bossLanded) {
      this.bossLanded = true;
      const at = base.clone().setY(0.1);
      this.fx.emit(at, bc, 160, 10, 1, 2, 6); this.fx.emit(at, "#ffffff", 60, 6, 0.5); this.fx.emit(at, "#9aa3b0", 80, 5, 1.2, 3, 8);
      this.fx.ring(at, bc, 7, 0.8); this.fx.ring(at, "#ffffff", 4.5, 0.5); this.fx.shake(1.2);
      B.kick(0.35); sfx.boom(); this.ui?.flash();
    }
    if (t > 2.6 && !this.bossRoared) { this.bossRoared = true; sfx.growl(); this.bossEl?.classList.add("named"); }
    this.fx.update(dt, new THREE.Vector3(...this.shuttle.p), false);
    this.env.update(dt);
    // camera: low in front of him looking up at the drop, then a slow push toward the face
    const face = new THREE.Vector3(base.x, 2.7, base.z), toNet = Math.sign(-base.x) || -1;
    const k = THREE.MathUtils.smoothstep(t, 1.6, 4.6);
    // (both points stay on his side of the net, between him and the net)
    // (heights follow the boss's size: they range from 1x to 2x a normal player)
    const sc = B.avatar.scale.y / 1.7, d = Math.max(0.75, sc);
    const from = new THREE.Vector3(base.x + toNet * 4.4 * d, 0.7, base.z + 2.4 * d), to = new THREE.Vector3(base.x + toNet * 3.0 * d, 2.35 * sc, base.z + 0.6);
    const pos = from.lerp(to, k), look = new THREE.Vector3(base.x, THREE.MathUtils.lerp(Math.max(2 * sc, y * 0.8), 2.6 * sc, Math.min(1, t / 1.6)), base.z);
    const sk = this.fx.shakeAmt;
    this.camera.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk));
    this.camera.lookAt(look);
    if (this.camera.fov !== 50) { this.camera.fov = 50; this.camera.updateProjectionMatrix(); }
    B.facing.set(toNet, 0, 0); B.root.rotation.y = Math.atan2(toNet, 0);
    void face;
  }

  // first-person camera: at the eyes, looking along yaw / pitch (pitch > 0 looks down, like the orbit camera)
  renderFirstPerson(dt, L) {
    const c = this.cam, f = new THREE.Vector3(Math.cos(c.yaw), 0, Math.sin(c.yaw));
    const eye = L.root.position.clone().add(new THREE.Vector3(0, 1.45 * L.root.scale.y, 0)).addScaledVector(f, 0.12);
    const dir = f.clone().multiplyScalar(Math.cos(c.pitch)).setY(-Math.sin(c.pitch));
    this.fovKick *= Math.exp(-dt * 6);
    const fov = 70 + this.fovKick;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    const sk = this.fx.shakeAmt * 0.35;
    this.camera.position.copy(eye).add(new THREE.Vector3((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk));
    this.camera.lookAt(this.camera.position.clone().add(dir));
  }

  offscreenArrow(sp, sh) {
    // shuttle off-screen (very high lob, or behind you): point at it from the screen edge
    if (this.ui?.offscreen) {
      this.camera.updateMatrixWorld();
      const q = sp.clone().project(this.camera), behind = q.z > 1;
      const off = sh.flying && (behind || Math.abs(q.x) > 0.95 || Math.abs(q.y) > 0.92);
      let x = q.x, y = q.y; if (behind) { x = -x; y = -Math.abs(y) - 1; }
      const k = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.85, 1e-6);
      this.ui.offscreen(off, x / k, y / k, Math.atan2(y, x), sp.y);
    }
  }

  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  dispose() {
    this.massFx?.dispose(); this.hzFx?.dispose(); this.cupid?.dispose();
    this.panels?.dispose(); this.panels = null;
    this.endCine(); this.endThroneCine(); this.domain?.close();
    if (this.clash) { this.clash.el?.remove(); this.clash.L.D.close(); this.clash.R.D.close(); this.clash = null; }
    for (const d of this.fading || []) d.close();
    // R-R restart (Game.restartMatch): keep the mouse locked into the new match. Unlocking here made Chrome refuse the new
    // match's lock request (it blocks re-locking for ~1 s after an exit) and the cursor stayed free for good (owner, 2026-12-12)
    const inp = this.game.input; if (!this.game.restarting) inp.setWantLock(false); inp.onLockChange = null;
    document.body.classList.remove("hacked");
    removeEventListener("keydown", this.onKeyDown); document.removeEventListener("visibilitychange", this.onHidden);
    this.pauseEl?.remove();
    if (this.bossSkip) { removeEventListener("mousedown", this.bossSkip); removeEventListener("keydown", this.bossSkip); }
    this.bossEl?.remove(); this.game.setWarp?.(0);
    for (const g of this.afterimg.values()) g.dispose();
    this.vfx.dispose(); this.hollows.dispose(); this.ab.dispose();
    for (const p of this.players) p.dispose();
    for (const id of [...this.ghosts.keys()]) this.dropGhost(id);
    this.fx.dispose(); this.env.dispose(); this.rumbling?.dispose();
    releaseCourt(this); if (this.gravOwned) PHYS.g = G0;
    this.world.free();
    this.scene.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
  }
}

// a spectator's ghost: a soft glowing sheet with a wavy hem, two eyes and a name tag (fades in, always faces its camera yaw)
function makeGhost(name) {
  const g = new THREE.Group(), body = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: "#e8f3ff", transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
  const pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.42 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * (1 + 0.15 * t), 0.75 - t * 1.3)); }
  const sheet = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mat);
  const pos = sheet.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < -0.4) { const a = Math.atan2(pos.getZ(i), pos.getX(i)); pos.setY(i, y + Math.sin(a * 6) * 0.07); } }
  pos.needsUpdate = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat); head.position.y = 0.75;
  const eyeM = new THREE.MeshBasicMaterial({ color: "#1b2240" });
  for (const x of [-0.14, 0.14]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), eyeM); e.scale.set(1, 1.5, 0.6); e.position.set(x, 0.86, 0.38); body.add(e); }
  body.add(sheet, head); g.add(body); g.userData.body = body;
  // name tag
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
  const cx = cv.getContext("2d"); cx.font = "bold 34px 'RR Display', sans-serif"; cx.textAlign = "center"; cx.textBaseline = "middle";
  cx.lineWidth = 6; cx.strokeStyle = "rgba(20,24,50,0.8)"; cx.strokeText(name, 128, 32); cx.fillStyle = "#e8f3ff"; cx.fillText(name, 128, 32);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false }));
  tag.scale.set(1.6, 0.4, 1); tag.position.y = 1.55; g.add(tag);
  g.renderOrder = 7;
  return g;
}

// camera-facing halo for the shuttle: dark outline ring (reads on bright backgrounds) + warm orange glow (reads on dark ones)
function shuttleHalo() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  gr.addColorStop(0, "rgba(255,170,60,0.0)"); gr.addColorStop(0.32, "rgba(255,150,40,0.55)"); gr.addColorStop(0.62, "rgba(255,110,30,0.25)"); gr.addColorStop(1, "rgba(255,110,30,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.lineWidth = 7; g.strokeStyle = "rgba(20,12,30,0.95)"; g.beginPath(); g.arc(64, 64, 30, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3; g.strokeStyle = "rgba(255,200,90,1)"; g.beginPath(); g.arc(64, 64, 25, 0, Math.PI * 2); g.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, fog: false }));
  sp.renderOrder = 6; sp.scale.setScalar(0.6);
  return sp;
}
