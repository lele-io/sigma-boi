# Rally Riot — notes for Claude
Chaotic badminton × tennis browser game (1v1 / 2v2 / 3v3). Three.js + Rapier (compat build) + Vite.
Repo `lele-io/antigua-and-barbuda` (renamed from rally-riot) → GitHub Pages via `.github/workflows/pages.yml` (base path = `/<repo name>/`, from `GITHUB_REPOSITORY` in `vite.config.js`).
Online relay: `relay/` (Cloudflare Worker + Durable Object, same pattern as `lele-io/cupidium-relay`, but a separate worker).
Do NOT modify `lele-io/cupidium-relay` or `lele-io/one-in-a-cupidium`.

## Commands
- `npm run dev` (port 5173) · `npm run build` · `node tools/tune.mjs` (shot solver sanity check)
- `node tools/juke-scan.mjs [n]` (juke swerves per rarity: built rate, shift accuracy, out count must be 0)
- `node tools/apex-scan.mjs` (random shots: apex heights, smash flight times, solve cost; nothing may exceed `MAX_APEX` 7.5 m)
- Models: run `blender/build_models.py` inside Blender (MCP `execute_blender_code`):
  `exec(open(r"C:/games/racket-game/blender/build_models.py").read()); build_all()` → writes `public/models/*.glb`.
  Builds each model in a scratch scene and deletes it; never touches the user's own scene.
  Style: DESIGNER TOY (owner's pick: vinyl-figure look, ~2.5 heads, 1.62 m). `blender/avatar_toy.py` overrides avatar_rig's
  proportions/body/bones/shoes and the hair builder (sculpted chunk hair); garments are fitted radially to the toy body profile.
  Characters: `blender/avatar_rig.py` builds ONE `avatar.glb` = armature "Rig" (Hips Spine Chest Neck Head, Arm/Forearm/Hand,
  Leg/Shin/Foot + L/R) + skinned anime-proportion body + every part variant named `<slot>_<id>__<piece>` (base pieces `base__*`).
  Part shapes come from the v3 builders in `blender/avatar.py` (loft_profile, make_hair_lock, skin_limb...), warped onto the new
  proportions (head warp / garment warp) and skinned (Head-rigid, Hips-rigid skirts, or weights copied from the body).
  `preview_rig(outfit=..., hair=..., ...)` builds one look into scene "rig_preview". Game: `makeAvatar` clones with
  SkeletonUtils and drops unchosen slots; `anim.js` Rig.set(bone, x, y, z) = model-axis rotations; `poseAthlete` = run/charge/
  swing/jump/dash pose. Racket mounts on the HandR bone (`mountRacket` in player.js). Body zones Sleeve/Sleeve2/Legs/Legs2/
  Undershirt are colored per outfit via `OUTFIT_FIT` (looks.js).
  Title island lives in `blender/lobby.py` (overrides build_lobby; keeps `Crystal` + `Portal` material at the shrine (0, 7, 3.2)).
  All blender scripts are exec'd into ONE namespace: never reuse a global name across files (lobby.py's practice-court
  `COURT_L/W` once overwrote build_models' 18×10 game court → tiny court; now `LOBBY_COURT_*`). Rebuild one model: `build_court()`.

## Code map (src/)
- `shuttle.js` pure flight model (gravity, quadratic drag, sidespin/topspin Magnus) + `solveShot` (aims a shot at a court
  point; flattest arc that clears the net, softens speed if needed; spin is pre-compensated). Deterministic → shared by bot/net.
- `rackets.js` catalog (18 original rackets, 6 rarities), `PATCH` balance tweaks, `derive(stats)` → gameplay numbers.
  Looks: family by rarity (`FAMILY_BY_RARITY`: classic/aero/blade/storm/seraph/celestial = `public/models/racket_<family>.glb`,
  built by `blender/rackets.py`) + `PAINT` (second color + frame pattern, painted by the shader in `assets.paintFrame`).
- Art style (owner asked: Zelda × Wuthering Waves × Silksong, indie): toon shading (all glTF materials → MeshToonMaterial
  with a 4-band ramp in assets.js), inverted-hull ink outlines (`outlineMaterial`), runtime palette overrides (`recolor`),
  warm grade + vignette pass. UI: chunky slanted Roblox-style buttons (Lilita One) + ink/gold filigree panels.
- Controls are rebindable (`keybinds.js`, saved in `profile.settings.keys`; title screen → Controls). Input reads actions via
  `input.act(a)` / `input.actPressed(a)`; mouse buttons are "Mouse0/1/2". Defaults: WASD (camera-relative), mouse look (always-locked camera via pointer lock, like Wuthering Waves; HOLD Alt frees the
  cursor, click re-locks; falls back to normal clicks if lock is refused), crosshair aim (`CROSSHAIR_Y` in match.js must match
  CSS `.crosshair` top), click swing/hold charge (charges whenever held and the racket is ready), Space jump, Shift dash, wheel zoom.
- Customization: `looks.js` (options/palettes/`normalizeLook`/`randomLook`), `assets.makeAvatar(look, teamColor)` clones the base
  avatar.glb + parts from avatar_parts.glb (slots above) and recolors materials Skin/Hair/Eye/
  Outfit1/Outfit2/HatMain/HatBand/Legs/Legs2/Sleeve/Sleeve2/Cuff/Team. Team color also shows as a floor ring under each player. Saved as `profile.look`; sent in online room "hi"/roster. Bots get random looks.
  No named presets of other studios' characters (owner can build look-alikes from generic parts).
- `player.js` kinematic capsule + Rapier character controller (visuals: rigged avatar posed by anim.js); swing state idle→charge→swing(0.17s window)→recover; a tap is
  edge-detected and buffered 0.3 s through the recovery; holding auto-releases when the shuttle reaches the racket
  (`match.shuttleAtRacket`). Dash (air dash ×1.12); arm animation by rotating `ArmR` (racket parented to `HandR`), legs pivot at the hip.
- `match.js` Rapier world, serve/rally/point/over flow, rally scoring to 11 (win by 2, cap +4), hit → `computeShot` → `applyHit`.
  Hits use a swept test over the last tick (`closestOnPath`) and `reachFor` (+45% reach vs fast shots, so smashes are returnable).
  Bot skill comes from `opts.players[i].level` (Player itself doesn't store it). White ring under the shuttle; HUD arrow when off-screen.
  Landing marker: `applyHit` simulates the flight (deterministic) into `this.landing`; shown only for opponents' SMASHES (red ring).
  Bots: five tiers in `bot.js` TIERS (Easy 0.2 / Normal 0.3 / Hard 0.4 / Expert 0.85 / Nightmare 1, `tierOf(level)`): reaction, smash chance,
  placement error, space hunting, softer/lofted/receiver-pulled shots, smash speed + aim, match pace, racket rarity. Expert is
  `steady` (less random aim / drive power). Saved 0.5 maps to Normal 0.3.
  Team 0 plays x<0, team 1 x>0; the orbit camera starts behind the local player facing the net.
  `authority` (offline or host) decides points; `net` hooks send hit/point/serve/over.
- `lobby.js` title-screen backdrop (Lobby view): shrine island, your avatar posing on the right, summon cutscene
  (`playSummon`/`endSummon`). `screens.js` DOM panels: loadout, summon (+reveal), play vs bots.
- `env.js` shared golden-hour world: gradient sky shader, painted cloud sprites (+ sea of clouds below), backdrop.glb
  silhouettes/islets, warm sun + cool fill, motes and petals.
- `save.js` localStorage profile (`rallyriot.profile.v1`): yen, spins, lucky, inv, equipped, pity, codes, rating, league, stats.
- `main.js` Game: renderer + bloom + grade pass, views (Lobby | Match), title screen (PLAY, PARTY, How to
  play; bottom SHOP / SUMMON / LOADOUT), `startMatch(cfg)`, end screen.
- `bot.js` predicts flight, picks reachable intercept, jumps/charges for smashes, releases at closest approach, aims away from opponents.
- `fx.js` additive particles, shuttle trail, rings, shake. `sfx.js` synthesized WebAudio. `ui.js` HUD + `h()` DOM helper.
- Juice (Mario Kart-inspired, feedback only, no gameplay change): charge tiers 0.33/0.66/1 (`chargeTier`, `TIER_COLORS`
  blue/orange/pink in player.js) spark from the racket + meter flash (`onChargeTier`, no sound: owner found it repetitive) and scale the hit payoff; hitstop
  (`match.hitstop`, offline only) + FOV punch (`fovKick`); squash & stretch (`Player.kick`); `pf` = sweet-spot hit → PERFECT;
  rally counter + pentatonic dings climbing per shot, fanfare every 5 (every 10 after 20); score bump, confetti,
  "N in a row", MATCH POINT sting.
- Playtest fixes: smashes aim 2..5 m past the net and get `dv` = `SMASH_DIVE` (60 m/s² extra fall once past the net,
  part of the flight state like spin, so it is deterministic: hits carry `dv`, bots simulate it) → ~40-50° descent.
  Serves are flat drives (22 m/s, apex ≤ 2.5 m) so they pass the receiver below smash height. Hits only count on your
  own side (`at[0] * p.side > 0`). Reach = 1.45 + 0.1·stat. Aim error is small (0.06 + 0.4·closeness² +0.2 dash).
  Anti net-camping (`CAMP_DIST` 2.2 m, computeShot): if an opponent stands that close to the net, normal shots (not
  smashes/serves) are re-solved to cross above that player's standing reach (1.25 + reach) and land deep behind them.
  Camping inside `CAMP_DIST` (but past `NET_TOUCH`): smash only `CAMP_SMASH` 30% of the time and every shot × `CAMP_SPEED` 0.72 (hold-at-the-net
  auto-return used to beat Nightmare 10-12; now 0-11). Owner rejected a net-touch fault rule. Instead: a player touching the net (`NET_TOUCH` 1 m) only smashes `NET_SMASH` (8%) of the time.
  Pause (vs bots only): P / HUD button / losing pointer lock / tab hidden → `match.setPaused`. Summon: "Skip animation"
  (`lobby.skipSummon`). Title-screen community poll (`poll.js`, relay `Poll` DO: GET/POST /poll/<id>).
- `gate.js` device gate (runs FIRST: `gateBoot()` in main.js; the "This page isn't available / DEVICE_NOT_APPROVED" page is up before anything loads and only
  comes down for approved devices). Allow-list = dev-signed `{t:"gate",at,allow:[[id,label]]}` on the relay (`GET/POST /approved`, `relay/store.js`), cached in
  `rallyriot.gate`, signature re-checked on load. Fail closed (no list / relay down = blocked). Dev key (`otc.devKey`, shared with Cupidium's dev page, same origin)
  always passes. Device code = `rallyriot.device` (12 chars, shown as XXXX-XXXX-XXXX, survives account logins). `npm run dev` skips the gate.
  Approving devices happens on `dev.html` (see Device bans); needs the dev key on that browser, no passcode.
- `account.js` mandatory account (replaced the first-launch username prompt): username + personal password, PBKDF2 key only (salt `rallyriot-acct:<name>`), relay
  `/acct/{ping,new,save,load,pw,rename}` in `relay/store.js` (DO `Store`, migration v5; 8 bad tries = 15 min lock). Create uploads the current profile; autosave 8 s after any
  `save()` (`onSave` hook in save.js), on tab hide and every 5 min. Log in replaces the profile (`replaceProfile`, keeps this device's `profile.id`) and moves the
  name to this device (`nameTake` in chat.js). Renaming in the top bar asks for the password and moves the account (`/acct/rename`, `renameAccount`; key is salted with the name, so it is re-derived). Settings → Account: save now / change password / log out.
- `net.js` `connect(room, me)` + `Session` (the Match's `net`): 30 Hz player states carrying the sender's rtt (`rt`); `lagFrom(rt)`
  ≈ one-way delay ((sender rtt + my rtt) / 4; host rtt = clients' average) drives remote dead reckoning (`Player.setRemote(st, lag)`,
  gravity on jumps, snap if > 4 m off) and hit fast-forward; `Match.shErr` eases the shuttle's catch-up jump. Ping/pong RTT to host. Relay URL from
  `VITE_RELAY_URL` (`.env.production`), defaults to `http://localhost:8787` in dev.
- Parties (owner's ask): Play with Friends shows **Active parties** (public ones; relay `relay/parties.js`, DO `Parties` "__parties__",
  stored with a 90 s TTL, `GET/POST /parties`, POST gated like /names). Create party has a Public / Private toggle (also in the lobby);
  the host re-posts every 15 s and posts `gone` on leave / private / pagehide. `makeParty` (one per room connection, survives rematches)
  also answers anyone who joins mid-match with `{k:"spec", start, s: syncState()}`.
  Spectators = flying ghosts (`Match.spectate`, no local player, `renderGhostCam`: WASD flat along the view, E up, Q down, dash = fast,
  menu ×2 leaves); they send `{k:"gh"}` at 10 Hz and everyone renders `makeGhost` (translucent sheet + name tag). Spectators get no
  rewards (`Game.spectateEnd`) and follow the host into rematches. A party holds 6 players; extra joiners spectate.
- Online freeze fix (hit out of bounds in a party): a client could hit a shuttle the host had already scored, pushing its flight count
  (`hitId`) ahead so every later hit was ignored. Now clients stop a shuttle that leaves the arena, `point`/`serve` carry the host's
  `hitId`, a serve hit always counts while waiting for it, and `Match.watchdog` asks the host for a `sync` if a rally/point looks stuck
  (host settles a rally with no shuttle in the air after 2.5 s).
- Party lobby loadout (owner 2026-12-13): `room()` shows Racket / Technique / Stand (Stand tab only when `jojoLive` + owned) icon-card tabs
  (`.plgrid` of Loadout `.rcard`s: racketIcon / skillGlyph / standArt, owned only, rarest first; `update` profile.equipped / skill / stand) + Ready; `hi` carries `ready` and is re-sent on every change (changing gear un-readies); member rows show gear + READY; host Start
  is disabled (and `go()` refuses) until every member is ready. Spectators have no loadout row.
  Party listing: the host's room `conn.close` is wrapped to post `gone` (match / end-screen exits never told the list); relay TTL 40 s. The lobby panel leaving the DOM before a match starts (X / Esc /
  another menu) = Leave (`room()` 1 s watcher, `begun` set in begin / watch): the host used to keep re-listing an empty party forever.
- `online.js` Play with Friends = parties (`p-<CODE>`, the room doubles as the game room). Host sends
  `{k:"start", roster}`; bots fill empty seats and run on the host. Sync model: each client owns its player;
  hits are events (`base` = flight number; clash → lower id wins) and every client re-simulates the deterministic shuttle,
  fast-forwarding by ~RTT; host alone awards points/serves/game over. Host leaving ends the match; a leaving client becomes a bot.
  End screen: REMATCH (host) re-sends `start` on the same connection; others "ask for rematch" (`k:"again"`). `conn` dispatches
  to a copy of its handler set (a Session created inside a handler must not receive the message that created it).
  (Quick match/ranked were removed at the owner's request; the relay still supports `mm-*` queues but nothing uses them.)
- `chat.js` public chat ported from One in a Cupidium (same protocol; relay side = `relay/chat.js`, DO class `Chat`,
  objects `__chat__` and `__names__`): Chat button bottom right (title / end screen), tabs Public / Online / DMs, replies,
  in-game Roblox-style log at the top left (`chatInGame`; the `chat` bind, default "/", opens the input; typing clears held
  game keys; Enter sends, Esc / empty Enter returns to the game), delete own, developer delete (signed with the Cupidium dev key `otc.devKey`, same GitHub Pages origin), mute, 6 msgs / 15 s,
  word mask. Connected only while visible + active (15 min idle). First launch shows `nameGate` (username, unique via
  `/names`, keyed by `profile.id`; `profile.named`); renaming in the top bar goes through `setName` too.
- Blocked pages (approval + ban) show `public/blocked.png` full-screen if that file exists (`blockedImage` in gate.js; device code + Reload stay on top). Owner swaps it by hand.
- Device bans: `ban.js` (client, runs after the approval gate: `gateBoot().then(banGate)` in main.js) POSTs /gate `{d: profile.id, n}`; banned → `#gateBlock`
  (DEVICE_NOT_ALLOWED), re-checks every 3 min while visible. Relay `relay/gate.js`, DO `Gate` ("__gate__"): device records (name, IP, seen), device + IP bans;
  /chat and POST /names carry `dv` (+ empty `t`, `gateQuery()`) and banned devices are refused. The old password feature is no longer used by the client
  (no password UI). The relay ignores any stored password: `check`/`admit` only look at bans (a leftover password used to
  lock everyone out of chat and online play). `setpw`/`unlock` still exist but do nothing useful.
  Dev page `dev.html` + `src/dev.js` (second Vite entry, `lele-io.github.io/antigua-and-barbuda/dev.html`): Approved devices (paste a device code → Admit → Save and apply),
  Usernames (Joined today), devices, ban (optionally their IP) / unban. Signed with the dev key (`devkey.js`, shared with chat devdel).
- `economy.js` Yen payouts (`payout`, every match pays): win 100 + 12/point margin + 60 shutout (loss 30 + 5/point), small
  smash/rally bonus, × difficulty (`difficultyMult`: Easy 0.6 / Normal 1 / Hard 1.6 / Expert 2.5 / online 1.5). No Shop
  panel any more: `buySpins` (Spin ¥250, ×10 ¥2250, Lucky ¥1200, daily free Spin) sits inside the Summon panel.
  Lucky spins are Rare or better (common/uncommon `lucky` weight 0).
- `pass.js` daily (3) / weekly (3) challenges from `POOL` (date-seeded picks) + Rally Pass: free monthly battle pass,
  30 tiers × 400 XP, Free `tierReward` + Gold `goldReward` track (Gold unlocked per season for ¥4000 Yen, never real money),
  claimed by hand. UI = full-screen page (`openPass`, styles in `pass.css`, owner asked for a gacha-game season-pass look):
  showcase of the selected reward left, tier badge + XP top right, Rewards / Missions tabs, horizontal two-row track with
  the next milestone pinned at its end. "Pass" button on the title screen, red badge = claimable.
  `recordMatch` (called from `matchRewards`) adds match XP + challenge progress; unclaimed tiers pay out at season rollover.
- Camera setting (title → Settings, `profile.settings.camera` = "third" | "first"): first person = `Match.firstPerson`,
  camera at the eyes (`renderFirstPerson`), own avatar hidden except the racket, aim falls back to the far back line when
  the crosshair is above the horizon.
- Swerve (player-facing name; code still says juke: `JUKE` in rackets.js, by rarity): chance a hit swerves sideways, starting right at the hit
  to land at the far sideline from the receiver (opponent nearest the landing; crosses the whole court if needed, `dist` is unused now), ending ≥2.2 m off centre; can't = carry the roll to the next shot (`p.swerveDue`). Smooth curve: sine-eased push from the hit (`late` × flight, ≥0.03 s) over 80% of the flight, refused if shift > `SWERVE_SPEED` (8 m) per second left. Own colors: `SWERVE_COLOR`/`SWERVE_TRAIL` (match.js), gradient text via `ui.popGlow`. `computeShot` rolls it, `solveJuke` (shuttle.js) solves the push; hit carries `j:{at,dur,a}`, shuttle
  state `j`/`jt` so it stays deterministic online. Bots and the smash marker predict WITHOUT it (fooled) until `onJuke` fires.
- Skills / Techniques (`skills.js` defs + `skillGlyph`, effects in `match.useSkill`/`computeShot`, buffs in `player.refreshD`/`tickBuffs`, `skill` bind = Q):
  summoned with Technique Scrolls (Summon → Techniques, `SKILL_RATES`), equipped in Loadout → Techniques (`profile.skill`). 22 techniques (named after the real anime powers at the owner's request: private game; ids are save keys, never rename; `name`/`text` are display only). Debuff techniques use `DEBUFF_BY` (frost→frozen, haki→pressed, domain→domain), `vfx.hitOn`; `anti` ends enemy buffs/arms/warp and cleanses allies; `spark` = perfect +30% shot; next-shot
  ones (`arm`) are shaped in `computeShot` (splitter/cyclone/feather/gravity/thunder/meteor/mirage, `ph` = Phantom Shot hides the shuttle for the
  other team in `render`). Using one sends `{k:"sk"}` so every client runs `skillGoes` (VFX, cut-in, Overclock warp, Frost Lock debuff `frozen`
  on its own player / the host's bots, `DEBUFF` in skills.js). netState `sk` = buffs + "+armed". Overclock (original name, owner asked for a
  sandevistan) is Rally Pass exclusive (free tier 30): `match.warp` slows EVERY client's sim ×0.3 (online too) while its owner gets 3 sub-steps
  (3 `tickRemote`s on other clients), green grade (`uWarp`) + `Afterimages`. VFX: `SkillVFX` (skillfx.js: canvas-texture sigils, light pillars,
  lightning tubes, auras, armed racket glow, skill-shot halo + landing impact) + DOM cut-in `.skcut` (`match.cutIn`).
- Awakenings (`AWAKEN` in skills.js, keyed by technique id; bind `awaken` default G): `p.awk` 0..1 fills from hits (+0.06, PERFECT +0.04,
  smash +0.03), points (+0.1 won / +0.04 lost), using the technique (+0.05) (`match.gainAwk`, owner client only). Full → `match.awaken`: fires the
  technique (the Q cooldown is restored afterwards: awakening never resets or starts it, owner 2026-12-15), `buffs.awaken` = dur (rare 7 / epic 10 / legendary 12 / Sandevistan 9 s, uncommon none; the clock only runs in rallies, `match.tick`); `keepAwake` keeps timed buffs on, re-arms
  next-shot ones, caps instant cooldowns at `AWAKEN_INSTANT_CD` 3 s; `AWAKEN[id].m` multiplies stats in `refreshD`. Overclock's warp lasts the whole
  awakening. Online `{k:"aw"}` → `awakenGoes` → `startCine`: 2.6 s domain-expansion-style cutscene (`CINE`, sim ×0.03 on every
  client, camera push-in `renderCine`, color dome, DOM `.awcine`). HUD `.meter.awaken`.
- Techniques guide (`techguide.js` `techGuide()`): every technique + awakening with boosts; title screen "Techniques" (menu id `techs`) and
  the pause screen's Techniques button. Awakening cutscenes play for everyone in the match, spectators included.
- Fuse (Loadout → Fuse): 1 duplicate + Yen (`fuseCost`) → rank R1..R5 (`profile.ranks`, `MAX_RANK` 4); +1 to the racket's top-2 stats per rank
  (`racketStats(id, rank)`, cap 14) and +3% swerve (`jukeFor`). Rank is sent online (`rr`).
- Rarities: 7th tier Transcendent (0.8% spin / 1.6% lucky / 0.8% daily, never from pity, prism look: PAINT pattern "prism" + `.prism` CSS).
  Ticket kinds: Spin / Lucky (Rare+) / Daily Spin (`dspins`, Uncommon+, from the daily claim) / Technique Scroll (`scrolls`). Physical currency art
  = `tickets.js` `item(kind)` (Yen Crystal etc.). Pickleball paddle `pickle` is built in code (`makePaddle` in assets.js, `model: "paddle"`).
- IRONCLAD (original boss, owner asked for an "only smashes" bot): `cfg.boss`, `bossPlayer` in main.js, 4% surprise in casual matches; armor =
  `armorUp` (skillfx.js), scale 1.7, always smashes; entrance cutscene = `match.startBossIntro`/`renderBoss` (DOM `.bossintro`, unskippable
  online). Pays ×3. Name: `bossPlayer` in main.js. Party mode "vs Ironclad" (online.js `mode`): up to 3 humans on team 0 vs the boss bot (host
  runs it; roster entries carry `boss`/`level`). Custom model: dev.html "Ironclad model" uploads a .glb to relay `/bmodel` (12 MB);
  `bossmodel.js` preloads it at boot and `attachBossModel` hides the avatar (racket stays); bones named like the Rig copy the pose each frame.
  Ironclad arena = `cyberarena.js` `buildCyberArena` (rainy neon rooftop city at night, original signs only; used instead of
  buildEnv + island court when the boss has `arena: "cyber"` (Ironclad only); colors kept muted at the owner's ask). Party vs Ironclad takes up to 4
  humans; 3 / 4 players get `courtK` 1.2 / 1.35 (online.js `courtFor`): `setCourtScale` (shuttle.js) scales COURT x/z, homes,
  serve spots, court model; Ironclad's move/dash/reach scale with it; `releaseCourt` on dispose. Ironclad ignores the net-touch rule.
  Custom model retargeting (`bossmodel.js`): bones named like the Rig follow by world-space rotation delta from rest + a rest
  direction fix (so T-pose / 3ds Max Biped rigs work); racket moves to the model's HandR. Ripped game assets stay OUT of the repo.
  Nightmare difficulty (level 1, `TIERS.nightmare`): `hardestAim` picks the spot hardest to reach from the receiver; pays ×5.
- Bosses (`bosses.js` BOSSES, ids = save/net keys): ironclad (Adam Smasher, smashOnly, cyber arena, armor), higuruma (`verdict`
  Deadly Sentencing: debuff `confiscated` = no technique/awakening + reach -15%, arms Executioner's Sword = smash from any height),
  hisoka (`bungee` Bungee Gum: debuff `gummed` + forced swerve shot, hit `bg` → pink tether `match.renderGum`), gojo (`infinity`,
  Nightmare brain, awakening Unlimited Void puts `domain` on foes via `AWAKEN[id].debuff`). Boss techniques have `boss:` in SKILLS
  (never summoned); first win vs that boss unlocks it (main.endScreen, `profile.bossBeat`). Bots with a `skill` (bosses) use it on
  ~half the incoming shots and awaken when full (bot.js). Play panel → Bosses tab; party "vs Boss" has a boss picker; casual
  surprise picks a random boss. Intro texts/colors per boss (`tag`/`sub`/`tapes`/`color`, CSS `--bc`).
- Events page (`events.js`/`events.css`, title bottom bar "Events", badge `eventsClaimable`): Rally Check-in (7 days, weekly),
  Court Trials (8 stages via `trialCfg` → startMatch `trial`/`solo`, 1-3 stars `trialStars`, monthly, star milestones, new stars pay
  tokens), the weekly operation (moved out of the Pass page; steps pay `STEP_TOK` tokens) and Token Exchange (weekly stock, `p.event.tok/shop`).
- The Wall looks like a stone wall (`stoneWall` in player.js: brick body on the Chest bone + stone limbs on the arm / leg bones,
  avatar meshes and racket hidden), player-sized, animated by the normal bot poses.
- The Wall (Play → Casual "vs The Wall", `cfg.wall` → bots get `wall`): ONE rally (`opts.oneRally` → `winner()`), the score is the
  rally length (`stats.wallBest`), Yen = 4n + 0.08n² (`payout`). Never smashes (power ≤ 0.45, `computeShot`), speeds up with the
  rally (0.75 → 1.15×, owner: a bit easier), never misses: `match.wallSave` (stepShuttle, offline / host) dives to any shot about to land / leave on its side.
- Boss roster = villains the heroes fight (owner: not protagonist-side, many series): ironclad, higuruma, hisoka, sukuna (`shrine` → `cleaved`),
  aizen (`hypnosis` = forced swerve + hidden), frieza (`deathbeam` +35% speed), madara (`susanoo` buff), dio (`zawarudo` → `timestop` 0.9 s: 30% move / 50% jump, not a freeze; a full freeze was a free point),
  akaza (`compass` buff), shigaraki (`decay` → `decayed`). gojo/yami/luffy/asta were removed; their techniques (`infinity`, `darkness`)
  stay as legacy save keys, hidden in Loadout / guide unless owned. Trial t8 = Sukuna.
- Awakening domains (`domain.js`, owner's ask): `match.openDomain` on every awakening → `startDomain` grows a themed world (sky dome shader,
  floor, fog, particles; `THEME`, technique → theme in `DOMAIN_OF`) and `hideArena` hides env objs (`env.objs`, lights stay) + island court
  props (keeps Side/Lines/Net/Post/Court*; counts open domains, fog follows the newest). `tickDomain` closes it when the owner's awakening ends.
- Domain clash (JJS style): awakening while an enemy domain is up → `startClash` (no cutscene): both domes split at a seam (`D.split(keep, seamX)`,
  team 0 keeps x < seam), sim ×0.03, DOM `.clash` tug bar, side camera (`renderClash`), mash swing / jump for `CLASH` 3.6 s real time.
  Push = presses × `AWAKEN[id].ref` (bosses 1.2 default); bots mash 4 + 5·level/s. Host / offline decides: clients send `clm` counts, host
  sends `clp` push + `clr` winner id ("" = both shatter if < 6% apart). Winner's domain fills the arena; loser's `shatter()`s and gets
  `burnout` (BURNOUT 6 s: no technique / awakening; JJK burnt-out technique). 3rd awakening during a clash = cutscene only.
  The clash opens with `CLASH_READY` 1.8 s: the second domain's name is announced (`.cl-intro`, countdown, `.clash.ready`) and presses
  don't count yet (c.t starts negative). Player aim error is ~1/3 of the bots' (computeShot `err`, `p.kind !== "bot"`).
- Whitebeard's `quake` is a next-shot technique: the armed hit calls `match.quakeCrack` on every client (applyHit, `h.sk`): air-crack
  billboards (`quakefx.js`, canvas fracture textures) + screen crack `.qcrack`, sim frozen ×0.02 for `QUAKE_STOP` 1 s (0.4 s while awake),
  then `quaked` on foes. Clash hides the in-game chat (`body:has(.clash)`). The Wall HUD: `.wallbar` rally + time (`match.wallT`) replaces the
  score. Bosses tab = compact one-line cards (blurb = tooltip).
- Replays (`replay.js`, owner's ask): `Recorder` (Match.rec, every non-spectator match) snapshots 20/s of game time (players pos/facing/swing/
  dash/charge, shuttle, state, score; column deltas) + events (`h` hit, `p` point, `b` buff list). The end screen asks "Save replay?"
  (`Game.clipPrompt`): Save → gzip → relay `POST /clips` (Store DO "__clips__", unposted, 30 per owner = profile.id); No / leaving drops it
  (`pendingClip`). Title bottom bar → Replays (`replaysBody`): Posted / My replays (Post, Unpost, Delete). `Game.watchReplay(id, view)` =
  Match with `opts.replay` (`ReplayDriver`: all players kind "remote" posed via setRemote, no physics/rules, `updateReplay`), view
  "ghost" (spectator free cam) or "video" (`renderCam` side broadcast camera), control bar `replayBar` (K pause, speed, scrub).
  Cards have one Watch button (Ghost is the toggle inside the replay bar). Ghost camera binds `ghostUp`/`ghostDown`/`ghostFast` (Space /
  L-Shift / F, own swap group in setBind since they share keys with jump/dash). Ctrl / Meta can never be bound (`NO_BIND`, keybinds.js: Ctrl+W closed the tab); the built game asks before unloading mid-match.
  dev.html → Replays lists every clip (Watch = `?replay=<id>`, Delete dev-signed `{t:"clipdel"}`). No privacy notes (owner: 5 friends).
- dev.html is split into categories (`CATS` in dev.js: Game / Replays / Players / Access / Assets / Dev key, sidebar, remembered in `rallyriot.devcat`).
- Title-screen poll (`poll.js` `POLL`, card `.poll` right side, glowing border `pollglow`): options + "Other" with a typed answer. Relay Poll DO keeps a counts map,
  one vote per voter, typed answers `t:<voter>`; dev.html "Poll answers" reads them via dev-signed `POST /poll/<id>/answers`
  (`{t:"pollread",at,id}`). Current poll: `awaken-char` (awakenings turn you into the character? Yes / No), back on the title screen. The relay also stores
  `n:<voter>` = {v, name, at} per vote; `/answers` returns `voters` → dev.html Poll answers lists who picked each option.
- Real boss models (`bossmodel.js`): `models[id]`; Ironclad from the relay upload, others shipped in `public/models` (`FILES`, ONLY freely
  licensed ones, credited in `CREDITS` = How to play → Credits). Hisoka = Sketchfab "Hisoka HxH" by CriticalMammal (CC BY 4.0), rigged in
  Blender (scene "hisoka_import": Rig bones placed by hand, auto weights, outline weights via Data Transfer; Hair/Character outline hulls
  dropped: they streaked in game), meshopt + 1k JPEG → `boss_hisoka.glb` 1.9 MB. Player: `attachBossModel(this, boss)` for any boss.
- Boss models from downloads (owner's files, mostly game rips): rigged with `blender/boss_prep.py` (bm_rig: rebuilds the mesh on a
  fresh game-named skeleton; rigged sources merge weights by bone ancestry, unrigged get `bm_prox_weights`), exported to gitignored
  `local-bosses/<id>.glb` (dev server loads these first) and uploaded by the owner on dev.html → Boss models (relay `/bmodel/<id>`,
  index `GET /bmodels`; ironclad keeps the old `/bmodel` slot). Never commit them. DIO's stand = model id `dio_stand` (`attachStand`:
  floats behind him, lunges forward and copies the swing; DIO's arms are `still`).
- Weaponless bosses (`hands` in bosses.js; racket stays, invisible, for hit maths): ironclad chrome fists, dio stand, akaza compass,
  frieza finger beam, shigaraki decay; `match.handHit` draws their hits. Signature weapons built in assets.js: gunbai (Madara),
  katana Kyoka Suigetsu (Aizen), joker card (Hisoka), plus gavel / kamutoke / bisento; all exclusive + `racketReward`.
- Domain set pieces: `domainprops.js` `buildProps(theme, ownerX)` (procedural: Malevolent Shrine on skulls, courtroom + Judgeman,
  DIO clocks + road roller, Akaza compass floor, Namek + Frieza's ship, Susanoo + meteor, Marineford, ruined city, Las Noches,
  Infinite Void galaxy, AoT Wall...). Centerpiece sits behind the domain owner; props rise with the dome, split in clashes.
- Boss weapons built in assets.js: `gavel` (Higuruma; `awakenModel: "execsword"` → Player swaps the mesh while awakened, `attachRacket(model)`),
  `kamutoke` (Sukuna), `bisento` (Whitebeard). All exclusive + `racketReward`. Air crack = slow motion `QUAKE_SLOW` 0.04 for 1.4 s, not a freeze.
- Whitebeard boss (`quake` → `quaked`, domain theme "quake"); his weapon Murakumogiri (`murakumo`, model "bisento" built by
  `assets.makeBisento`, custom racketIcon) is his `racketReward`; perk `tremor`: smashes put `quaked` 0.6 s on foes (applyHit).
  Adam Smasher: scale 2.0, racket `edgerunner` (rackets.js `exclusive: "ironclad"`, never summoned / given to bots, `racketReward`
  on first win; `perk` kiroshi = landing marker for every enemy shot). Boss intro camera scales with the boss size.
- Black Clover techniques: `flame`, `portal` (back corner away from the receiver), `valkyrie`, `zephyr`, `thorns` (→ `rooted`).
- Debuffs on you: HUD `.dblist` chips (name, `DEBUFF[k].fx` effect text, draining timer) + `ui.debuffHit` 2 s banner when one lands.
- HUD `.skvig`: colored vignette while your timed technique / awakening runs (awakening = heavier frame + slow-turning light band),
  pulses in the last 3 s (ui.hud). Long technique names: `.skcut.long`.
- Court Trials page = star track + 8 stage nodes (todo dashed + NEW, cleared filled + CLEARED, perfect gold) + one detail card;
  a trial's end-screen "Back to Trials" / quitting returns to Events → Trials (`openMenu("events", "trials")`).
- Attack on Titan techniques (summon pool): `titan` (avatar grows to 1.9× via `Player.titanK`, camera looks from higher), `armored`
  (debuff immunity in `debuffFoes` + cleanse), `colossal` (steam: foes pushed 3 m back + `scorched`), `odm` (ODM Gear: `startOdm` /
  `tickOdm` = 0.32 s grapple arc to the incoming shot's landing spot, anchor lines via `vfx.bolt`).
- Own technique cut-in is a compact band on the left edge (`.skcut.mine`), not across the middle (it covered player + shuttle).
- Leaderboards page (`players.js`, menu id "players"): boards include "The Wall" (`wl` = stats.wallBest; replaced Adam Smasher wins). Relay `GET /board`; each account save uploads its `publicCard` (`x-acct-pub`, `Store.boardPut`).
- Account sync is VERSIONED (fixes rackets missing on another device): saves carry `x-acct-at`; upload sends `x-acct-base` (409 if another device
  saved since → pull + `onRemoteProfile` toast); boot + tab-visible pull with `x-acct-since` (204 = unchanged). A device never uploads before it
  has pulled once. First pull after the update merges local+remote (max) once (`mergeOld`).
- Blocked-page image: dev.html → "Blocked page image" card uploads it to the relay (`POST /bimg`, dev-signed `{t:"bimg",at,h,ct}`, ≤4 MB);
  `blockedImage` (gate.js) tries `RELAY/bimg` first, then `public/blocked.png`. No Reload button. index.html has an inline script + CSS copy
  of #gateBlock that shows the blocked page BEFORE the bundle loads when the device isn't on the cached allow-list (`rallyriot.gate`, or no
  dev key) or is remembered as banned (`rallyriot.banned`, set by ban.js); gate.js reuses that element. Uses %MODE%/%BASE_URL%/%VITE_RELAY_URL%.
- Pass: Claim all in the header (every claim shows the "Items Obtained" pop-up: `claimSet` returns what it gave → `showClaimed`), missions/event steps claimed by hand, weekly Event tab (`EVENTS` in pass.js), `questEvent(type)` for summon/fuse/scroll.
- Meta shifts: edit `PATCH` in rackets.js (version, notes, per-racket stat `adjust`).
- Load speed: models are exported meshopt-compressed (`export_meshopt_compression_enable` in build_models.py / avatar_rig.py; 11 MB → 4.4 MB),
  so every GLTFLoader needs `.setMeshoptDecoder(MeshoptDecoder)` (assets.js, bossmodel.js). Rapier + models load in parallel (main.js);
  vite.config.js splits `three` and `rapier` (4.3 MB, base64 wasm) into their own chunks so deploys don't re-download them.
- Blender mesh cut-outs use `cut_verts` (world-space, origin-independent) — local v.co checks silently failed before.
- Boss home maps (`bossarena.js` `buildBossArena(scene, id, k)`, picked by `arena:` in bosses.js; same shape as cyberarena): colony (Higuruma),
  heavens (Hisoka), shibuya (Sukuna), karakura (Aizen), conquest (Frieza, red planet; Namek is his DOMAIN), valley (Madara), cairo (DIO),
  train (Akaza), mobydick (Whitebeard), kamino (Shigaraki). Owner rule: a boss's map must never be the same place as its awakening domain.
  Props come from `kit` exported by domainprops.js. Air crack (quakefx.js) is ONE flat 2D crack plane (white lines + dark edge, no glow,
  no dome) that faces the camera once and then stays fixed (owner's Marineford refs); the old DOM `.qcrack` overlay is no longer used.
- Weapons from real models: `weapon_bisento.glb` (Whitebeard's Murakumogiri cut from VorLucky's CC BY model, credited) loads with the
  core models; `toToon` keeps texture maps. Weapon `userData.grip` (hold up the shaft) + `userData.rot` (shaft across the fist, blade up)
  are applied by `mountRacket`; bossmodel's hand-follow uses `userData.base`.
- Boss balance check (owner's ask): bot-vs-boss sim in the browser (challenger = BotBrain on the local player, render off,
  `m.update(1/30)` loop, challenger's technique removed: Sandevistan skews it). All bosses beat Nightmare; Frieza level 1 is the easiest.
- Play → Bosses lists `BOSS_ORDER` (bosses.js) easiest → hardest with a labelled strip + rank chips. First win = rewards CLAIMABLE
  (`bossrewards.js`: technique, racketReward, ¥300×mult, 1-2 Technique Scrolls; `profile.bossClaimed`; old saves that already own the
  technique count as claimed): Claim button on the card / end screen → `showRewards` full-screen "REWARDS OBTAINED" reveal (`.rwpop`).
  `techK(p, boss)`: a boss technique in a player's hands scales ×0.9 (easiest boss) .. ×1 (hardest): durations × k, cooldown ÷ k.
- Game switches: relay `GET/POST /flags` (store.js, DO "__flags__", dev-signed `{t:"flags",at,flags}`), dev.html "Game switches" card,
  client `flags.js` (`loadFlags` at boot, cached in `rallyriot.flags`) → `BOSS_OFF` / `bossLive` (bosses.js) hide a boss from Play →
  Bosses, party boss picker, casual surprises, and its technique from Loadout / guide unless owned. Founding Titan is OFF (owner pulled it;
  flag `founder`; its dev.html switch was removed). Flag `toyui` = UI style switch (dev.html → Game switches: Classic / Toy).
- Founding Titan (`founder`, joke boss, hardest; owner's ask): `titans: true` → `startRumbling` (titans.js): 10 wall titans (9 on duty, all 10
  while he's awake) walk back and forth INSIDE his half (turn at the sidelines); a shuttle within `TITAN_R` 3 m (`LOW_R` 5.4 m below 3 m
  height) of one is sent back as his shot (`match.titanSave`, host / offline): swatted from ≥ 3 m back and ≤ 3.5 m high, at a RANDOM
  spot, power `TITAN_POWER` 0.3, speed × `TITAN_SPEED` 0.7 (point-blank swats at the net were unreturnable). Tuned so a human-like bot
  (0.22-0.34 s reactions, aim error, legendary R1 + Sandevistan) scores 0-3 a match; the perfect Nightmare bot can win. `behind: true`: Eren never hits (`tryHit`, bot.js), his
  player is an invisible stand-in and never serves (you serve every point, `awardPoint`); the visible Eren is a giant statue hanging behind the arena (public/models/
  founding_titan.glb, self-study CC BY, credited; or an uploaded `founder` model), boss intro: titans step aside to the sidelines
  (`rumbling.part`) and the camera rises straight down the middle to him. `court: 1.3` → courtK.
  Heat (Hange): `tickHeat` every 5-8 s puts a warning circle (`HEAT_R` 2.2 m) by a foe, 1.1 s later anyone inside is `scorched`
  (online `{k:"ht"}`) = his ONLY debuff (he never uses `rumbling`, his awakening only brings all titans + faster heat; `rumbling` → `trampled`
  still works for players who own it); domain "paths" (tree of light); arena "rumble" (broken Wall).
  Wall titans: `bossModelClone("wall_titan")` (rigged with game bone names → legs/arms swung by `rigBones`), else primitives. The
  Colossal Titan rip used for it lives in local-bosses/wall_titan.glb (owner uploads it on dev.html, never commit).
- computeShot: a shot aimed inside the court that would land out (too fast for the solver, e.g. Death Beam) is re-solved slower.
- Loadout → Techniques: sorted rarest first; the detail shows the awakening (`awakenBlock` from techguide.js).
- Boss models: Frieza ships (`boss_frieza.glb`, ChrisLee, CC BY 4.0, credited); Aizen / Sukuna (game rips) are local-bosses only.
- Model material names the code relies on: avatar `Team` (+ customization names above); racket `Frame`, `Accent`, `Grip`, `Strings`; lobby `Portal`, `Crystal`.

- Graphics settings (`gfx.js`): `profile.settings.lowFx` (particle counts × `fxK()` 0.35, no bloom) and `perf` (Performance mode: render scale
  `RENDER_SCALE` 0.7, no antialias, no shadows, no post-processing composer). `Game.applyGfx` on setView. WebGL context loss → `gpuLost` overlay
  (auto reload on restore); renderer creation failure (Chrome blocks 3D for a few minutes after a GPU reset) → `gpuBlocked` overlay, retries every 20 s.
  The white-screen-after-awakening bug was GPU memory: domainprops canvas textures were never disposed (now in `dispose()`).
- Shuttle halo (`shuttleHalo` in match.js): dark ring + orange glow sprite, stronger in bright domains (Aizen's white one).
- Net rule (replaced NET_TOUCH / NET_SMASH / CAMP_SMASH): a non-boss player inside `CAMP_DIST` 2.2 m of the net never smashes; the shot becomes
  a slow high lob deep into the far court ("Too close to the net!"). Bosses keep their own rules.
- Input: `typing(e)` (input.js) = a text field focused or the chat hud typing → every hotkey and game key is ignored.
- Title layout v2: big Play + SIMULATION / PARTY row; bottom bar Pass / Events / Summon / Loadout / Social (popup: Leaderboards, Clips, Trade);
  top-right icon buttons Customize / Techniques / How to play / Settings. Replays are called **Clips** in the UI (code ids still "replays").
  Red `.newdot` on Clips / Social when a clip was posted since `rallyriot.clipsSeen` (`newClips`, relay sets `pAt` on post) or a trade waits.
- Rally Pass = Cyberpunk-themed (`.ppage.cyber`), 50 tiers, 2-week seasons (`passKey` = "S" + floor(week/2); `seasonKey` stays monthly for
  trials), bonus rewards every `XP_PER_TIER` past tier 50 (`bonusReward`), `buyTier` costs `tierPrice(xp)` tokens (100 + 8·next tier, owner: 60 was too cheap).
  Old monthly `p.pass.season` keys are migrated to the current two-week key (progress kept). `p.pass.v2` pays changed tiers already claimed once.
  More Edgerunners content: Gorilla Arms (`gorilla`, free 25, perk `piston`), Rebecca's Guts (`guts`, gold 30), technique `berserk` (free 15,
  debuff immune like armored), trails trauma/psycho/moon, titles choom/gonk/psycho/moon. Pass exclusives: Lucy's
  Monowire (`monowire`, `makeMonowire`: a real wire, not a racket: vertex-shader-bent tube animated by `userData.anim(dt, swing)` which
  Player calls every frame; perk `lash` reach ×1.1), Mantis Blades (`mantis`), technique `quickhack` (debuff `hacked`: move ×0.7,
  reach ×0.85, screen glitch `body.hacked`; domain "cyber"), trails + titles in `cosmetics.js` (`p.cos`, Loadout → Trails / Titles; trail color is
  sent online as `trail`). Aizen's katana: `userData.rot`/`grip` = held like a sword.
- `Player` opts `mul` (stat multipliers applied last in `refreshD`), `omni` (technique list: rotates after each use, cd ×0.65), `awk` (start
  awakening), `noAwaken`. Match opts `timeLimit` (`tickClock`, `.simclock`, leader wins at time), `startScore`, `noMarker`, `hawkEye`, `paceK`.
- The Ascendant (`BOSSES.omni`, `special`: not in BOSS_IDS, Play → Challenge): every boss technique incl. `rumbling` (no titans), random arena
  (`ARENA_POOL`), rewards = 3 Lucky + Yen/scrolls (no technique). Boss Brawl (`cfg.bosses`, 2-3 bosses, `solo`: you alone vs all of them, owner's rule).
- Simulation page (`modes.js`, title SIMULATION, `profile.sim`, weekly via `weekStart`): Virtual Crisis (`MODS` AOT:R-style modifiers →
  `applyCfgMods` sets mul / start score / pace / markers + `cfg.rewardK`, which scales Yen and pass XP), Tactical Holograms (`HOLO` six levels
  per boss, first clears pay; VI also gives the boss's weapon via `holoReward`), Thousand Gates (15-floor weekly roguelike, `BLESS` 1-of-3 after each floor, 2 lives),
  Endstate Matrix (WuWa Matrix: weekly seeded rotation `matrixWeek` of `MATRIX_N` 5 bosses = one round, `MATRIX_ROUNDS` 6, ×`matK` (+8%/round),
  Nightmare brain from round 3, racket/technique locked until the round ends, one loss ends the run; best = bosses beaten), Wasteland Rush
  (120 s, `rushScore`), Tactical Simulacra (6 seeded weekly objectives from `SIMU_POOL`), Stamp Campaign (Lollo-style spinning prize wheel
  `campBody`: conic-gradient disc, result rolled first then the disc spins to it; tasks on the side).
  Page layout = WuWa-style (`.simpage.ws` in modes.css): hub of tall cards (`NAV`, `ART`), detail = info/rewards left (`hero` → `.sd-left`), mode
  right; draw() keeps scroll positions (picking a modifier used to jump to the top). `simResult` records
  results on the end screen. Play → Challenge tab = `challenge.js`.
- Trading (`trade.js`, relay `/trades` in store.js, DO "__trades__"): offer up to 4 rackets / techniques for up to 4 of theirs (or a gift).
  Offered items leave the sender's save at once (escrow); the receiver accepts / declines by username; the sender collects (what they asked
  for, or their items back) with `fk` = sha256 of their profile id. The relay only tracks state: items move in the clients' saves.
  Trade actions (new/accept/decline/cancel/collect) require the actor's account auth (x-acct-u + x-acct-k, verified relay-side); `from`
  is forced to the authed username, so trades can't be forged or hijacked by username alone.

## Gotchas
- `Element.append(null)` inserts the text "null" — only `h()` filters nulls.
- Editing files while Playwright runs triggers a Vite full reload mid-test; wait for `__game.lobby` again.

## Relay (relay/)
`cd relay && npx wrangler dev --port 8787` for local play; `npx wrangler deploy` (needs `wrangler login`). Worker
`rally-riot-relay`, DO class `Room`. `node tools/relay-test.mjs [url]` checks hello/join/leave, fan-out and matchmaking.

## Testing
Playwright MCP against `npm run dev`. `window.__game.view` is the current Match. Two-client online test: `browser_run_code_unsafe` with `page.context().newPage()`, drive each
local player with `m.localInput = () => brain.think(1/60)`. Bot-vs-bot check: swap the local player
for a `BotBrain` (see git history / CLAUDE notes) and log `applyHit`/`onPoint`. Look at screenshots before calling UI done.

## Progress
- [x] Phase 1 — offline 1v1 vs bot: movement, jump, swing, charge, dash, shuttle physics with spin, scoring, FX.
- [x] Phase 2 — racket stats system + lobby hub: 18 rackets/6 rarities, summon (spin, ×10, lucky, pity 40), loadout
  with stat compare, 1v1/2v2/3v3 vs bots (bots get random rackets by skill tier).
- [x] Phase 3 — online via Cloudflare Durable Object relay (tested locally with wrangler dev: 1v1 quick match in sync,
  2v2 private room with bots). Relay deployed and verified with tools/relay-test.mjs.
- [x] Phase 4 — Yen + shop + spins. (Ranked, leagues, codes and quick match were built, then removed on request.)
- [x] Phase 5 — Techniques + Overclock, fuse ranks, Transcendent rarity, paddle, Ironclad boss, Nightmare, Players page, pass events, synced saves.
- [x] Art pass: floating-ruins court, shrine title screen, hooded avatar (Blender v2 builders), toon + outlines, sky/clouds.

## Next / ideas
- Relay deployed: https://rally-riot-relay.jacob-liulele.workers.dev (set in `.env.production`). Auto-deploys on push to main when `relay/` changes (`.github/workflows/relay.yml`, repo secret `CLOUDFLARE_API_TOKEN`); manual: `cd relay && npx wrangler deploy`.
- Profiles/ratings are local only; a server-side leaderboard would need a DO keyed by player.

## Later additions
- Replays now carry awakenings / domains / clashes: `rec.event("aw", id, skill)` (awakenGoes) and `("ce", winner, push timeline 10/s)`
  (endClash). Playback: ReplayDriver.event "aw" → `m.awakenGoes`; a clash takes its result from `clashAfter()`; `updateReplay` holds the
  recording (×0.03) while a cutscene / clash runs in real time; seek drops them.
- Team domain clash: everyone on either domain owner's team mashes (`tickClash`), teammates count `CLASH_HELP` 0.5 each and get a
  "HELP <name>! MASH!" prompt (`.clash.helper`); clients send `clm` for themselves, host sums per team; bots on both teams mash.
- Shards: `shardIcon(id)` crystal in the boss color (AOT:R-style), end screen shows `shardCard` (glowing card + progress bar fill).
- Boss weapon duplicates: each refight win has `SHARD_CHANCE` 50% to drop 1 shard (`addShards`, bossrewards.js, `p.shards[boss]`), `SHARDS_FOR` 20 → +1 copy;
  shown on Play → Bosses cards and the end screen; Tactical Holograms VI gives a copy.
- Start buttons = `.btn.start` (bright yellow, owner: make start buttons pop).
- Toy UI skin (owner's sprite sheet): `<html class="skin-toy">` from flag `toyui` (flags.js; index.html applies the cached flag before load).
  Buttons rebuilt in CSS (style.css "TOY UI skin": `--b` base / `--l` lip / `--t` text, palette vars --amaranth etc.), icons = icons.js `t_*`
  (`icon2(classic, toy)` puts both in the markup), logo = public/ui/logo.png (cropped from the sheet, `--ui-logo`). Boss Fight = skull mask,
  claim/gold = gift mask.
- Awakening cutscenes and domain clashes PAUSE the game (sim scale 0; replays hold too); clash presses are cleared every frame (1 click = 1 press),
  bot mash rate `clashRate(level)` (match.js). Net rule = its first version (owner reverted the later tightening): standing inside CAMP_DIST only, net lob ×0.8 (× CAMP_SPEED).
  Tactical Holograms I = ×1 stats first to 11, up to ×1.75 at VI; Matrix +15%/round, Nightmare from round 2.
- Simulation pages explain every number: `milestones()` track (reward per threshold, your best, Claimed/Reached), `rules()` table, `optcard`s,
  sticky `footer()` with a big "Start challenge".
- Title buttons toggle (`Game.toggleMenu`: pressing the open menu's button closes it).
- Pass repair `p.pass.rest1`: a save that owns Sandevistan but sits below tier 30 is put back at tier 30 (an old open tab reset the pass on deploy).
- WuWa-style screens (owner's screenshots): Simulation page (`simwu.css`), sim end screen `.screen.end.wuend` "Challenge Complete" (main.endScreen,
  `rewardTiles` from modes.js), reward pop-up = "Items Obtained" (`showRewards`), domain clash intro = `ClashPanels` (clashpanels.js, two slanted
  duotone live close-ups drawn in `Match.postRender`), awakening cutscene = three hard-cut shots (burst deferred to the wide shot, `quietVfx`).
- Menu icons `w_events` / `w_shop` / `w_pass` / `w_summon` (icons.js, filled cream, after the owner's refs 63/64): title bottom bar + summon page.
- Summon page (`openSummon`, `summon.css`; owner scrapped the banner-style page): full-screen `.sm`, Rackets / Techniques tabs, left = one
  card per ticket kind (×1 / ×10 / All), right = pity bar, drop rates, `buySpins` shop. Rackets play the shrine portal
  cutscene (`lobby.playSummon`, toned down: `bloomK` 0.12 while it runs, dim portal behind the revealed racket), techniques `revealSkills`.
  Right column order: pity, Get tickets, Drop rates. Views may set `bloomK` (bloom strength, main loop).
- Font (owner: easier on the eye): Outfit (OFL, `src/fonts/outfit.woff2`, bundled) as two @font-face families at the top of style.css:
  'RR Body' (variable 300-900, replaced Nunito) and 'RR Display' (pinned to 700, replaced Lilita One). The logo keeps Lilita One.
- Title bottom bar (classic skin) = icon-only square buttons, label as tooltip (`w_*` filled icons incl. `w_loadout` / `w_social`).
- Shigaraki's arena has no overhead power lines (owner: they crossed the camera). Hisoka's awakening is "Elastic Love" (was Texture Surprise).
- Boss portraits (`portrait.js`, owner: Simulation boss tiles show the boss itself): `bossPic(id, size, cls)` = glyph until ready, then a
  PNG rendered once per boss by the game renderer into a render target (avatar + armor, real model via `attachBossModel` on a stub, posed
  with `poseAthlete`). Waits for `setPortraitRenderer` (main.js, after `preloadBossModel` finished; it now awaits the shipped models too).
  Used on Tactical Holograms (list + detail), Matrix board, gate enemy.
- Technique UI color = rarity (`techRarityColor`, skills.js; boss techniques `BOSS_TECH_COLOR` red, Transcendent glyphs cycle hue); match VFX keep `color`.
- Loadout is full screen (`.drawer.panel-loadout`: grid left, detail pinned right). Double-click a card = equip (`tap2` in openLoadout: two clicks on the same card within 0.4 s, since draw() rebuilds the grid; rackets, techniques, Stands, titles, trails).
- Shuttle readability (owner: bloom hid the white shuttle + white trail): trail = one solid-color camera-facing ribbon that tapers to the tail (fx.js `onBeforeRender`; owner: no dark rims / dots),
  `setTrail` forces colors vivid (grey/white → orange); match `bloomK` 0.3 (0.18 in bright domains), halo opacity 0.85.
- Liberations (`liberation.js`, replaced awpose.js; owner: "they all pan from the body to the head"): every technique plays one of 10
  choreographies (`LIB_OF`: slam / iaido / gaze / beam / ascend / giant / roar / dash / joy / frost) = `ACT` full-body keyframes + root
  motion (leap, flash step, levitate, dash), `CAM` three hard-cut shots in the awakener's frame, set pieces in `tick` (spirit giant =
  translucent avatar clone, beam, ice spikes, slash planes, rocks + floor crack, emblem from the technique glyph). `Match.startCine` makes
  it (`cine.lib`, `cine.dur`, `cine.revealAt` = first cut, when the aw_ form appears); the pillar burst fires at `endCine`; the buff
  aura is hidden during the owner's cutscene. CSS `.awcine` timings use `--cd`. Test it by stepping `m.update` by hand (the Playwright
  window's rAF is throttled to ~2 fps).
- The one-time "put requests on the doc" notice (docnote.js) was removed (owner, 2026-12-10).
- Bosses fill the awakening bar at `BOSS_AWK` 0.65× (match.js gainAwk; ~3-4 awakenings a game).
- Bots: `tier.net` (bot.js) = skill at drops near the net (`netDrop`: faster read + run, lower / closer pickup, less error); `tier.netMiss`
  = chance to misread one (late read, slower run, swings late): returns ~65 / 77 / 80 / 85% Normal..Nightmare (owner: never a 100% guarantee).
  Clash: bots mash in bursts (`c.rate`, 0.45-1.55× `clashRate` every 0.25-0.9 s).
- Simulation key art is animated like WuWa Convene banners (modes.js keyArt + simwu.css: breathing zoom, mouse parallax, focal glow `FOCUS`, crop anchor `IPOS`, sheen, motes); optional `<mode>_fg.webp|png` cut-out (hovers, more parallax) + `<mode>_bg.jpg` plate with the character painted out (`tools/simart-cut.py`: rembg isnet-anime + racket shapes, run in a venv with rembg[cpu] + opencv), and `<mode>.mp4` loop. Virtual Crisis = owner's image, layered. The Simulation page has no category rail: all modes in one list with Featured / Recurring / Permanent labels.
- Simulation key art: `public/ui/sim/{rush,simu,gate}.jpg` (ForgeGUI) + `{crisis,holo,end}.jpg` (renders from the game itself: `.playwright-mcp/keyart.js` places players / camera, hides UI + auras); camp uses line art. Flag `simart`
  (dev.html → Game switches → Simulation key art) turns the images off. Menus scale to fit (`--fit` zoom on `.fitpage`, main.js);
  on the Simulation page the chat button sits bottom left (chat.css `body:has(.panel-sim)`).
- Transformation weapons: `aww_<technique>` models (boss_prep `bm_weapon`: pommel at origin, blade +Y, real metres) replace the racket's
  look while transformed (`attachForm(player, id, weaponId)`; racket hidden, kept for hit maths). Flag `awforms` (dev.html → Game
  switches → Awakening transformations, `FLAGS.awforms` in flags.js, on unless set false) turns transformations off.
  Files in local-bosses/: aw_{rubber,thunder,domain,spark,odm,titan,colossal,haki,frost,blink,splitter,demon,anti,overclock,quickhack,berserk,zephyr,flow,phantom,
  armored,flame,portal,valkyrie,hollow,hollow_2,hollow_3}.glb + aww_{blink,splitter,demon,anti,thunder,odm,haki,frost,quickhack,hollow}.glb + awt_quickhack.glb (owner uploads them on dev.html → Boss models; never commit).
  boss_prep: `bm_prenorm` / `bm_est_joints` (unrigged models), `bm_fill_unweighted`, `ref=` meshes for height, a missing arm mirrors.
  The MCP add-on's Sketchfab switch is per scene: `bm_scene` copies it to the scratch scenes.
  odm got an awakening (Humanity's Strongest) so Levi can appear; the other uncommon techniques still have none.
- Awakening variety (owner: like WuWa liberations; superseded by liberation.js): `awpose.js` signature poses (archetypes joy/sky/draw/flex/point/cross/sprint/float/mask,
  `POSE_OF` technique → archetype), blended in by Player.render while `match.cine.p === this`. Transformations: a model uploaded as
  `aw_<technique id>` (dev.html → Boss models, relay ids now `[a-z0-9_]{2,32}`; or local-bosses/aw_<id>.glb in dev, `setFormIds`) replaces the
  avatar while awakened (`attachForm` / `detach` in bossmodel.js, `Player.awForm`). Rig them with blender/boss_prep.py like boss models.
- Simulation events reset with the Rally Pass season (modes.js `weekKey` = `passKey`; seeded rotations too; Remaining = `passEnd`). No Featured /
  Recurring / Permanent split: one tab list. Stamp Campaign (`CAMP`, a regular event again, cream Lollo look) follows the
  Lollo Campaign rules (`WHEELS`, `campSpin`): won slots grey out, slot 0 = GRAND (weight `GRAND_W`) pays itself + everything
  left and unlocks the next wheel; after the last, the weighted `ENCORE` wheel. Pointer highlight = SVG wedge one slice wide (`wedge`), the
  wheel always rests with a slice centred in it. Event tokens use `tokEl` (hex coin) instead of "TOK" text.
- Technique icons (`skillGlyph`): glyph in the technique's own `color`, framed by a rounded badge in the rarity color (`--rr` = techRarityColor);
  cut-ins / cutscenes drop the frame (style.css). Shuttle trails moved from Customize to Loadout → Trails. The Wall clips: meta `rally`
  (hit count) → the clip card shows "N-shot rally" instead of 0 – 1 (relay cleanClip keeps `rally`). Wall replays: the HUD shows rally count + rally
  time (`ReplayDriver` hit / rally frames → `MatchHUD.wall`) instead of the score.
- Hard bots have `smashD` too (they returned ~17% of smashes near the net; now ~58%, Normal ~45%).
- Simulation centre pieces (`centerOf` in modes.js, styles at the end of simwu.css, page class `.cw` dims the key art): Rush stopwatch
  (reward marks around the dial, needle = season best), Simulacra flip cards (+ bonus card), Matrix boss × round grid (beaten stamped,
  current pulses), Gates 15-door winding path (boss every 5th, sigils on doors), Holograms 3D turning ring (`holoSpin`, front one opens
  its levels), Crisis Threat Gauge (dial of the current mix's Crisis score, zones Calm / Alert / Danger / Catastrophe, gold tick = season best; replaced the Crisis Roll slot machine at the owner's ask).
- Edgerunners pass events (modes.js, top of the Simulation list, NAV `pass: true`, state `S.tower` / `S.moon`, reset with the pass):
  Arasaka Tower (`TOWER` 8 floors on the cyber arena, Adam Smasher on 8F; before each floor pick 1 of 3 `CHROME` implants = stat
  multipliers costing Humanity; 0 Humanity = cyberpsycho +15% but the run ends after that floor; 1 life, Trauma Team card +1;
  `towerCfg`, `TOWER_RW`, centre piece = tower + Humanity gauge) and Fly Me to the Moon (`MOON` 5 legs, `cfg.gravK` scales `PHYS.g`
  for that match (match.build sets, dispose restores G0; offline only), last 3 legs on `moonarena.js` `buildMoonArena` (opts.arena "moon"),
  centre piece = Earth to moon route). Moon legs are all Nightmare bots with `foeMul` ×`MOON[i].k` 1.1 → 1.55 (owner: events must be hard);
  winning a leg shows a "Next" pill on the end screen (`simResult` → `el.next` = next leg's cfg). Match opts `arena` forces an arena for any match.
- Simulation hub to mode screen = zoom transition (`zoomInto` in modes.js; `open()` centre-piece clicks and Proceed): the hub dives toward the
  click point (`.wu.zoomout`, ring `.wu-zring`) for 0.42 s, then `.wu-stage.zin` grows out of the same point (simwu.css, end of file).
- Technique icons (owner: "show what they are"): `techart.js` `ART` = full-color 64×64 SVG drawings (Gum-Gum fruit, Sandevistan spine,
  Zangetsu, gavel...), no gradient ids. Settings → Technique icons: Illustrated (default) / Classic (`profile.settings.techIcons` = "line"
  → the old `G` glyphs). `skillGlyph(id, size, line)`: liberation.js passes `line` (it recolors the stroke into a canvas emblem).
- Bot net drops: `netMiss` was the reason bots "couldn't return a slow serve" (a misread = late read + slow run + late swing = lost
  point). Now 0.3 / 0.14 / 0.08 / 0.04 / 0.02 (Easy..Nightmare); with 0 every tier returns soft drops 0.2-3 m from the net.
- Arasaka Tower is hard (owner): Expert from 1F, Nightmare + `k` stat boosts from 4F, 7-9 points; end screen "Next floor" while the run
  lives (`towerLive` in main.js → back to the chrome pick).
- Finished events say so (owner): Simulation tab label "✓ Completed" + check, info column `.wu-donebar` "Event completed" (`doneAll` in
  modes.js draw: tower / moon / end = every reward row got; simu / holo / gate / rush own rules); Events page tabs `.ev-done` (check-in day 7,
  all trial stars + milestones, operation finale + steps).
- Edgerunners domains are separate (owner): overclock = "cyber" (green neon city), quickhack = "netspace" (Lucy: cyberspace grid, wireframe
  moon, data cubes, hex ICE walls, `bits` particles), berserk = "rage" (Maine: red wrecked block, crushed cars, burning barrels, HUD rings).
- Stamp Campaign: the Spin button sits under the wheel (`.wl-spin`), not at the bottom of the info column (was off-screen).
- Transformations added 2026-12-06: quickhack = Lucy (WuWa collab model, gun / tablet dropped), berserk = Maine (low poly, outline hulls
  dropped), zephyr = Yuno (untextured source: flat colors painted in Blender, the one wing mirrored, spirit bird + floor grimoire dropped),
  flow = Isagi, phantom = Kuroko (unrigged FBX: prenorm + est_joints + prox weights). Rigged sources: joints taken from the source bones'
  posed heads (weight boundaries failed on Lucy). Rejected downloads: aotwa Armored Titan (rip is mangled at the neck in every pose),
  killua.glb (static jump-pose sculpt), the chibi "Gouenji" (fused figurine on a base).
- 2026-12-06 batch: community poll card removed from the title screen (poll.js / dev.html card stay). Perona technique `hollow` (Negative Hollow,
  legendary, summonable): debuff `negative` (1.5 s: move ×0.4, jump ×0.25, dash cd ×8, charge ×2) + "I'm so sorry I was even born…" for the hit
  player; ghosts drawn by `hollow.js` (`Hollows`: big ghost through foes, 3 Mini Hollows orbit her while awakened). Awakening Ghost Princess:
  `match.ghostSave` (host / offline) returns a shot about to land in her court once per `GHOST_CD` 2.5 s (hit carries `gh` → `hollows.dart`).
  Domain "thriller" (`thrillerBark` in domainprops). Transformation looks: `FORM_VARIANTS` (bossmodel.js) = aw_<id>, aw_<id>_2.. ; picked in
  Loadout → Techniques ("Transformation look", `profile.formVar[id]`, sent online as `fv`, Player `formVar`). `formFor`: a boss technique with
  no aw_ model turns its owner into that boss's model. Lucy: gun = aww_quickhack, tablet = awt_quickhack floats in front of her in her
  liberation (liberation.js tick). Perona models: game rips (one with umbrella → aww_hollow). Noelle came as .psk: read with a tiny PSK
  parser (scratch script, no addon), all Finral / Noelle textures hooked by hand (T_*.png).
- Fuse: boss weapons (`isBossWeapon`: exclusive to a boss id) also raise their other stats (+round(0.65·rank)) and swerve +5% / rank, so R5
  boss weapons (~83 stat points, 65%) sit just above R5 Transcendents (~78, 62%) (owner: they're harder to get).
- Court Trials ramp (owner: too easy): Normal → Expert → 2×Expert → bosses with Nightmare brains (`bossLevel`, main.startMatch) and `k`
  foeMul 1.05 → 1.35, points 7 → 11. Thousand Gates boss floors weaken the boss (×0.8 / 0.88 / 0.95) instead of growing it.
  Sigils: 29 (`BLESS`), tiers `t` 1-3 (blue / purple / gold frame `SIGIL_TIER`, gold half as likely in `pick3`), new kinds: Hex (`foe` muls on
  the guardian), Insight (hawkEye), Tempo (paceK), Gamble, Resonance. Bot names: 57 (`BOT_NAMES`).
- Pass XP cut (owner, 2026-12-06: tiers 30 -> 50 in a day): match XP × `PASS_XP_K` 0.35 (recordMatch), daily missions 60 / weekly 220,
  event steps 120, Simulation XP rewards ~35% (numbers in modes.js tables). `XP_PER_TIER` 400 and saved `p.pass.xp` untouched (no progress lost).
- 2026-12-06 batch 2: Rally Pass redo (`redoPass`, `REDO_TOK` 1000 tokens at tier 50: pays unclaimed, resets tiers, keeps Gold); match XP
  `PASS_XP_K` 0.6, daily 100 / weekly 380 / event steps 220. Thousand Gates: floor bots ramp (0.4 → 0.85 → 1), bosses ×1.06 except
  ironclad (owner never asked to weaken them). Perona `GHOST_CD` 1 s; Mini Hollows = model `perona_ghost` (her pack's ghost head + a
  tail, local-bosses, upload it) with a sprite fallback. Colossal awakening grows to 2.4×. Endless mode (`endless.js` `EndlessAdapter`,
  Play → Casual next to The Wall, `cfg.endless`): never ends (Menu ends it with results, `stats.endlessBest`), the bot steps level/stats
  per point toward even (step grows with the score gap; stats climb from a 3-point lead, move ≤1.5 reach ≤1.4 shot ≤1.35) and fits your style (smash defence, net cover, home depth / side via `B.homeX`/`homeZ`). Serve: `.sv-tag` pill +
  floating arrow/ring `match.serveMark` over the server. Nightmare: `smashD`, react 0.1, err 0.05 + `NIGHTMARE_MUL` stats on enemy bots.
  aw_bolt (Killua) / aw_meteor (Gouenji): arms cut off the body (bridge faces removed, arm verts 100% arm bones) so they can move.
- Load speed (2026-12-06): Rapier is a dynamic import started at boot (`Game.physics`, sets `game.RAPIER`); the title no longer waits for
  it, `startMatch` / online `begin`/`watch` / `watchReplay` wait if it isn't in yet. Uploaded models: `preloadBossModel` (after `Game.ready`
  = title up) only fills `src` (id -> url) and preloads BOSS models 2 at a time; forms (aw_ / aww_ / awt_ / perona_ghost) load per match
  (`needForMatch(players, cfg)` in startMatch, `needModel(id)`; `formFor` returns null and triggers the load until it's in;
  `formVariants` lists loadable ids so the Loadout look picker works before loading). Hollow minis swap sprite -> model when it arrives.
  No Blender rebuild was involved (court still 18 x 10).
- Perona ghosts (owner refs: anime Hollows): `hollow.js` builds them in code, see-through (opacity ~0.6, depthWrite off): Negative Hollow =
  head + long tapering curled body + two long ear-like arms + tongue (`taperTube`), Mini Hollow = head + 4 tentacle legs; head = her
  `perona_ghost` model (tail mesh hidden) or a painted-face sphere. Perona keeps ONE transformation (owner: "keep only look 2"): old look 2
  is now aw_hollow (local-bosses/_old has looks 1 and 3), `FORM_VARIANTS` = [] (picker code kept).
- Endless = Mahoraga (owner): enemy bot gets `model: "mahoraga"`, `size` 2.2, `hands: "sword"` (Player opts; his sword is in the model,
  `handHit` case "sword"). Model local-bosses/mahoraga.glb (Sketchfab "JJK MAHORAGA V3" repost, rip: never commit; a stretched back-of-head
  fin was cut) with node `DharmaWheel` bone-parented to Head: `EndlessAdapter.adapt` turns it 1/8 (quaternion about its local Y) + "ADAPTED ·
  <what>" each point you win. Endless remembers its strength in `profile.endless` {lv, k} (starts 75% of the way there); steps grow with
  the gap; HUD `.endquit` "End run". Play → Casual special modes = `.modecard` cards.
- Perona: `perona_ghost` = her pack's ghost posed in Blender (curled tail, arms up), 1 m, used whole (see-through); 4 Mini Hollows roam her
  half (random goals) and face where they fly. Kumacy (`kumacy` model, pack bear) walks her half while she is awakened (`Hollows.kuma*`),
  drifts toward `m.landing`, and `match.kumaSave` (host / offline, `KUMA_CD` 2.5 s, 1.3 m) swats shots back (hit `km`).
- Title poll is an idea board (`POLL.ideas`, id "custom-ideas"): relay Poll DO `i:<id>` ideas (max 3 per voter, 140 chars) with up/down
  rates `r:<id>:<voter>`; GET returns `ideas`; dev.html Poll answers lists them with Delete (dev-signed `{t:"pollread", del}`).
- Negative Hollow debuff `negative` is 3 s (owner: "barely does anything"): first `NEG_SLUMP` 1.3 s the victim collapses on all fours
  (player.js: move ×0.05, no jump, reach ×0.5; pose via Rig.set + bob, gloom particles), then 60% slower for the rest.
- Zoro technique `asura` (Nine Sword Style: Asura, legendary, summonable): 6 s buff (player.js reach ×1.4, shot ×1.12; computeShot treats it
  like Flow = every contact PERFECT, quiet halo); awakening "King of Hell: Three Thousand Worlds"; liberation iaido, domain storm.
- Endless: Mahoraga's `recover` mul = max(0.35, 0.8/k²) (fast returns used to land during his swing recovery).
- Token Exchange (events.js) has a "Rally Pass" row: buy a pass tier (`buyTier`, `tierPrice`) and, at tier 50, Redo pass (`redoPass`, `REDO_TOK`).
- Zoro (local-bosses, game rips, never commit): aw_asura (Bounty Rush FBX, rigged from its CH_* bones' posed heads) + swords from the
  fan-art pack: aww_asura (Enma, right hand), aww_asura_l (Sandai Kitetsu, left), aww_asura_m (Wado Ichimonji, mouth). `attachSwords`
  (bossmodel.js) mounts them on any Rig-named root (avatar during the Asura buff = `Player.swords`, the form while awakened).
- Tactical Holograms Synchronization: `holoOpen` (modes.js) = max(own cleared + 1, highest difficulty cleared on any boss).
- Endless catch-up: `q.saveK` (endless.apply, 15% per point of your lead past 3, max 85%) lets Mahoraga dive like The Wall
  (`match.wallSave`, rolled once per flight, only shots landing in the court).
- Mahoraga's domain (Endless): his technique `wheel` (Dharma Wheel, `boss: "mahoraga"` = never summoned), awakening "Divine General
  Mahoraga" unlocks after 8 adapts (one full wheel turn) (endless.js `nAdapt`, `noAwaken` until then). While awake `match.wheelTurn` (applyHit) turns the
  wheel one notch per shot (head wheel + domain `DomWheel`/`spin`), `mahoN(p)`: 1 no swerves, 2 smashes ×0.82, 3 technique sealed,
  8 = returns every in-court shot (wallSave). Domain theme "mahoraga" (domainprops `dharmaWheel`: giant wheel, shadow pools, stone teeth).
- Mahoraga in domain clashes (match.tickClash, `q.skill === "wheel"`): mashes 0.8-0.86x or 1.14-1.2x (coin flip per clash, `c.mahoK`; closer = tie) the other team's humans' average cps (cap `MAHO_CPS` 11; 1.12x was unbeatable) (from 0.6 s in),
  steadier bursts, starts from `endless.clashCps` (learned per clash, `learnCps` in endClash, saved in profile.endless.cps); "ADAPTED · your mashing".
- Net rules at 50% (owner, 2026-12-07: "the birdie never goes down"): `NET_RULE_CHANCE` 0.5 (match.js) = each shot rolls whether the
  near-net rule (no smash + slow deep lob inside CAMP_DIST) applies, and separately whether shots get lofted over a net camper.
  When they apply they are 50% weaker (`NET_RULE_K` 0.5): half the slow-down (×0.86, lob ×0.9), lob pushed only halfway to the back with no
  forced high arc, half the clearance over the camper's reach and half the required depth behind them.
  Smashing near the net: when the rule applies, the smash is still blocked only `NET_RULE_K` (50%) of the time; a smash that gets
  through is a normal smash (no lob, no slow-down). Net: ~75% of near-net smashes go through.
- Sandevistan awakening (owner, 2026-12-07: "the speediness doesn't take effect anymore"): the warp counted real time but the awakening
  counts slowed game time, so the slow-down ran out ~20 s early. Now an awakened warp (`warp.aw`) has no timer: it ends when the awakening
  ends (remote owner: `remoteBuffs` loses "awaken", after 4 s grace) and `warpPaused()` (cutscene / clash / not rally) pauses BOTH the
  slow-down and the 3 sub-steps, exactly when the awakening clock pauses. ~30 real s of slow-down per awakening. Don't shorten the awakening.
- Domain clash = KEY PROMPTS, not mashing (owner, after AOTR's Female Titan tunnel QTE): `match.clashKeys` shows one prompt at a time
  (`.cl-key`: key letter from `CL_KEYS` W A S D Q E F in a square, a bigger box shrinks onto it over `clShrink` 0.8 -> 0.55 s);
  PERFECT (±`CL_PERFECT` 0.09 s) 3 points + green flash `.clash.pf`, GOOD (±0.22) 1.5, a miss / wrong key = 0 (owner: no push back).
  `CLASH` 6.5 s (~5 prompts). Bots roll per prompt at the same pace (`clBotRoll`: PERFECT 25% + 50%·level). Tie band 2%.
  Online `clm` carries points `n` + prompts done `d`. Mahoraga matches your points per prompt ±15% (`endless.clashAcc`, saved `profile.endless.acc`).
- Awakening abilities update (2026-12-09, owner: "techniques should do more than +10%", awakenings only, compromises): `awabil.js` `AwAbil`
  (`match.ab`). Savers (host / offline, hit tag `as` + `ax`, `SAVE` table cd/reach): blink afterimages, wall Read Block (stuffs low shots at the
  net), thunder flash-step power shot, bolt yo-yo, titan Mikasa, armored, flame lion, asura 3 illusions, thorns vine patches, demon Liebe
  (smashes / technique shots), susanoo. Shot tricks inside the hit (deterministic): portal / zawarudo `tp` {at, p, v, hold} (`ab.flight` in
  stepShuttle; `aimSameSide` solves same-side flights), splitter `ln` (net × `LN` 0.62 for that flight, computeShot solves under it), cyclone
  skimmer every 2nd shot, deathbeam `pc` (next return ×0.68), spark Black Flash chain (+4%/link, 3 max), mirage decoy `dc`, zephyr forced swerve
  every 2nd shot, quickhack Q reroute (`qh`, once per flight). Zones (`ab.zones`, sim clock; debuffs zslow / zcut in DEBUFF): gravity craters,
  meteor smash tornado (pull `pullV`), decay patches, shrine slash lines. Owner events `{k:"ab", id, a, d}`: valkyrie wave (5 s), berserk
  shoulder check (dash near the net), anti steal (`p.stolen` fires once via useSkill, victim cd 7 s). Whole-awakening effects (`KEEP` top-ups):
  frost `iced` (player acc 11), rubber `rubbered` (bounce on hard landings) + `XM` dashSpeed, haki `cracked` (+ weak bots `fainted`),
  domain / infinity `voidFlood` (star overlay, HUD hidden 3.6 s), flow path preview for the owner. Cutscene set pieces: `Liberation.extra`.
- Blox Fruits / Race V4 VFX (`bfx.js` `BFX` = `vfx.bfx`): layered bursts (dark under-tone normal-blended), crescents, shockwave shells,
  ground rings, glints, `flash`, `hakiStorm`, `v4` (white flash -> outline shell + ribbons + ring, driven by `ab.renderV4`) + `.v4vig`.
  Dark colors are drawn with normal blending in skillfx/bfx (additive black is invisible). Conqueror's Haki Q (`match.hakiStorm`): red
  activation, red-black bolts to every foe, shells, red flash, `quakeStop` 0.35 s. Phantom Shot: shadow stays visible (`phShadow`).
- Update switches (`flags.js` `upd(k)`, `UPDATES`; relay flag keys are [a-z_] only): `upd_aw` + `upd_aw_vfx` / `upd_aw_dom` / `upd_aw_oth`,
  dev.html → Updates tab. Off = the game before this update (every new code path checks its switch).
- Awakening helper models (2026-12-09, `abmodels.js`): owner's downloads cut / posed in Blender into gitignored `local-bosses/ab_*.glb` (upload on
  dev.html -> Boss models; ids in `AB_MODELS`, bossmodel.js, loaded per match via `EXTRA`): `ab_lion` (Salamander lion, faces +X, glows orange),
  `ab_mikasa` (AoT 4 rig posed mid-flight + ODM blades from aww_odm) / `ab_mikasa_2` (MLBB, standing; leaned forward in flight) - picked by
  `localStorage rallyriot.mikasa` ("2" = MLBB) until the owner chooses, `ab_susanoo` (cut from a Madara + Susanoo pack, arms bent down by hand,
  4.2 m, drawn as a purple glow), `ab_yoyo` (from a Killua figure, faces repainted purple + gold hexagram after the owner's reference).
  `prop(id)` undoes bossmodel's 1.62 m fit (real metres). Liebe = `makeLiebe()`: the game avatar dressed as him + our own horns / bat wings /
  trident tail (`public/models/liebe_parts.glb`, shipped). Helper animations run on `AwAbil.anim` (render dt), not rAF / setTimeout.
- Showcase video tooling: `.playwright-mcp/vidrec.js` stops the animation loop and steps `Game.frame` at 30 fps (CSS animations advanced by
  hand), screenshots every frame into `.playwright-mcp/vid/`, then ffmpeg. Segments come from `window.__queue`.
- 2026-12-10 awakening helper pass (owner feedback on the showcase video): Mikasa = AoT 4 model only (`ab_mikasa`, MLBB look dropped), now
  rigged + animated (glTF clips "fly" / "strike", modelled thunder spears on her wrists); she circles your back court on two ODM wires for the
  WHOLE awakening (`AwAbil.mikasa`), pre-dives toward `m.landing` when a shot falls out of your reach, then a save = dive + thunder-spear blast.
  Lion (`ab_lion`) rigged in Blender (distance weights, auto weights failed) with "walk" / "pounce" clips; prowls 7.5 m/s, `SAVE.flame` low 2.6 /
  r 1.9 / cd 2.2 (it never got shots before: the awakener always reached them first). Clips: `loadGlb` keeps `gltf.animations` on
  `userData.clips`; `prop()` adds `play(name, once)` / `tick(dt)` / `hasClip`. Liebe = `public/models/liebe.glb` modelled from scratch (blender
  scene "liebe2": skin-modifier body, spiky white hair, horns, red eyes, grin, tail, tattered shorts; game bone names, posed by Rig);
  liebe_parts.glb removed. Mugetsu (`splitter`): the real Net mesh drops to `netH*LN` + red ghost of the cut part (`AwAbil.netDrop`, undone in
  `clear` via `s.undo`; NOT `netCut`, that is a method). Zoro illusions patrol their lane and dash to landings in it (I.x / I.z move).
  Yuno (local-bosses/aw_zephyr.glb) repainted per region (tan cape, navy fur, red vest, white sleeves/pants, brown boots) + his left half
  luminous green (wind form), crown glows; uncolored original in local-bosses/_old. Less glow everywhere: `softGlow(scene)` (fx.js) patches
  every additive material to draw at `GLOW_K` 0.6, bloom 0.22 / 0.14, BFX DOM flashes × GLOW_K.
- Clash comeback pass (owner, 2026-12-10: "one early miss vs a hard boss = clash lost"): `CLASH` 10 s (~11 prompts, `clShrink` 0.62 -> 0.45,
  `clGap` 0.2-0.35); scores are recent-weighted (`clashAdd`: n = n·`CL_DECAY` 0.7 + pts; raw totals in `c.r` for Mahoraga); humans get a
  PERFECT streak (`clStreakK`: 2 in a row ×1.5, 3+ ×2; bots none). `clm` carries n (recent), r (raw), d. Sim vs Nightmare boss (ref 1.2):
  80% perfects wins 82% (was 28%), still 79% after two early misses.
- Clash made easier (owner, 2026-12-10: "way too hard to win"): prompts are W / A / S / D only and have NO timing (`clashKeys`): a key square
  shows up, pressing it = PERFECT points (streak ×1.5 / ×2 still applies), a wrong key or `CL_WINDOW` 2 s without a press = miss; next prompt
  0.12-0.22 s later, so your pace is yours. Bots keep their old pace / rolls (`clBotRoll`, `clShrink`, `clGap`).
- 2026-12-10 dev.html: Access card has a mode switch like Cupidium's ("Every device can play" = signed list `mode: "all"`, honored by gate.js
  `allowed()` and the index.html inline gate; "Only allowed devices" = `mode: "list"`, also old lists without a mode) + "Recently seen, not
  allowed": blocked devices POST `/gate/knock {g: device code, n}` (Gate DO `k:<code>`, max 200, dev list returns `knocks`, act `knockclear`).
  New Social tab (sub-pages Poll / Clips / Usernames, `SOCIAL` in dev.js; Replays tab removed). Polls: only `POLLS` (pass-theme) remain,
  PAST_POLLS gone; ratings send `name` → relay `w:<voter>`, `/answers` returns `raters` [{idea, r, name}] → Poll page lists who rated up / down.
- Bot defenses (2026-12-10, owner): relay per-IP limits via Workers Rate Limiting bindings `RL_ALL` 600/min + `RL_WRITE` 120 POST/min
  (wrangler.jsonc `ratelimits`, `under()` in relay/index.js, fails open). Turnstile on account creation: client `turnstile.js` (on when
  `VITE_TURNSTILE_SITEKEY` is set), relay checks header `x-ts` only when secret `TURNSTILE_SECRET` exists (store.js `turnstileOk`).
  `public/robots.txt` + noindex meta. Cupidium got the same (cupidium-relay 1200 / 600 per min; index.html `TS_KEY`, owner allowed it).
- Settings are tabs (main.js `SET_TABS`: Graphics / Camera / Controls / Interface / Account). Graphics → "Ultra low" (`settings.potato`, gfx.js):
  implies perf + lowFx, pixel ratio × `POTATO_SCALE` 0.5, `fxK` 0.12, `potatoScene` (run ~1/s from Game.frame) hides outlines,
  `userData.decor` objects (env sky / backdrop / clouds, boss arena prop group) and all THREE.Points; drawing capped at `POTATO_FPS` 30.
- Boss arena water bobs around `userData.y0` (it used to `+=` per frame and rose without limit while the sim was paused).
- 2026-12-10: Zoro's awakening has NO clones any more (owner: "he only transforms into Asura"): `awabil` asura = one big green
  apparition of him (`s.big`, ghostOf ×1.9) + saves shots near him (`SAVE.asura` r 2.6, low 2.4, cd 4, like Susanoo); liberation
  = the apparition rises behind him + three stacked crescents. The Wall: speed 0.75 → 1.15 over 57 shots, then +0.0005 per shot (cap 1.6).
- Zoro's awakening cutscene = own choreography `onigiri` (liberation.js), shot for shot after the ep. 934 clip (owner sent it via YouTube
  "[4K] Zoro Vs Killer - Purgatory Onigiri"): back view in a purple aura pillar with the scythe in his teeth (his form's Wado
  `bm_aww_asura_m` + the racket are hidden for it), extreme face close-up (`headPos()` = the aw_ form's Head, camera built in camera()
  for shot 1) with a purple wash + glowing eye, launch into the sky as a red streak, side shot in flight, landing skid on a magenta
  trail while the X cuts burst and white shockwave arches rise (shot 4 aimed at the real midpoint), then Asura. Dash runs along ±z.
- First visit (no account): `accountGate` opens on a chooser page (Log in / Create account), then the form (owner, 2026-12-10). Cupidium's nameGate does the same.
- Clips follow the ACCOUNT (owner lost his clips after the address change = new profile id): signed-in requests to /clips carry x-acct-u/k; the relay stores `ou` on upload and `clipAcctMine` (store.js) treats a clip as yours if `ou` matches, or (older clips) its `by` name is your account name.
- End screens (owner, 2026-12-10): result card comes up 0.45 s after the match (was 1.2 s). The Wall's card shows the rally length (`N` shot rally) instead of 0 – 1, and Time (`stats.wallT`, from onOver) instead of Smashes.
  Endless has its own card (`.endrun`: points scored, best, score, adaptations = `EndlessAdapter.adapts`, New run / Menu), shown at once when you leave; the menu key is ignored once
  a match is over (a second M used to drop you on the title with the result card still coming). Restart bind `restart` (R, press twice, offline only: `match.requestRestart` -> `Game.restartMatch`).
- 2026-12-11 batch:
  - Clips: `Recorder.pack` also keeps players' model/size/hands/fv/trail/omni + clip `arena`/`endless`; `watchReplay` awaits
    `bodyModelsFor` (20 s race) before building the Match, so boss .glb / wall_titan / Mahoraga show in clips (old clips without the fields
    still play). Rumbling titans tick with `dt * rs` in `updateReplay` (pause / speed apply). Hit event `h` has a 6th field = hz → replay
    draws `m.blackHole`.
  - Personal titles (`cosmetics.js` `NAMED` username → title ids, granted in `drawTopbar` via `grantNamed`): Memehog = "Lao Shi"
    (`fx: "laoshi"` → `.tfx-laoshi` animated gold/rose/jade gradient text + border). `personal` titles are hidden in the Loadout unless owned.
  - Event Horizon fuse ranks: black hole cooldown `horizonCd(rank)` = 10 / 9 / 8 / 7 / 6.5 s (R1..R5). R2+ Tidal Lock: a smash by a
    horizon racket at rank ≥ 1 calls `tidalWell` (swirling floor well at the predicted landing, lasts flight + TIDAL_T 1.5 s); the
    opponents' next `computeShot` is pulled (aim depth ×TIDAL_SHORT 0.72, sideways 50% toward the well), "TIDAL LOCK!". Every client makes it
    in applyHit (deterministic). R3/R4/R5 ideas are not built (see the owner's next-session list). Clips: event `tw` (by, x, z, flight t)
    → replay calls `tidalWell`; the opponents' next `h` uses it up. The well animates on `clock()` (replay clock `replayT` in clips).
    Tidal Lock and the black hole work together on the same racket (separate triggers: your smash vs a shot landing in your court).
  - Event Horizon convene (`convene.js` `HorizonConvene` / `playHorizonConvene`): own WebGL renderer + bloom on a fixed overlay, timeline `T`
    (1.6 s silent black → violet streak + stars → court of light → golden orrery rings with shuttles → black hole opens, swallows all →
    eclipse with the racket outline + 3 heartbeats → white flash → racket hero → name card: letters orbit in, last N stretches + snaps with
    `sfx.hzThump`, stats redshifted/wobbling then normal). Driven by `this.t` only (`manual: true` + `step(dt)` for recording). Sounds
    `sfx.hz*`. screens.js `reveal`: singular pulls play it instead of the shrine cutscene and it is never skipped (Skip all / big batches
    play every unseen one first).
  - Title poll: community POLLS are dev-only now (dev.html → Social → Poll still lists them). Title shows the racket ranking vote
    (`poll.js` `RANK_POLL` id "racket-vote", `voteCard` + modal `openRankVote`: pointer-drag names into boxes 1-9 (tap-to-place fallback),
    "Any other ideas?" + "I rank this in between ranking _ and _", "Any questions?", "No" buttons; Submit only when complete). Relay Poll DO
    `body.rank` → `k:<voter>`, returned only in the dev-signed answers (`ranks`). dev.html `rankVoteCard`: average ranks, submitters, click =
    full form.
  - Pass XP from play (`recordMatch`): The Wall +0.5 per shot of the rally; other matches +1 per hit (max 250) + 4 per point won (before
    PASS_XP_K 0.6).
  - The Wall stages (`bot.js` `wallStage`: 1500 / 2000 / then every +1000): each lifts the speed cap +0.15 (from 1.6, max 2.6) and adds 30%
    chance per stage (max 90%) the return goes to `hardestAim`; banner "THE WALL GROWS STRONGER" once per stage.
  - Title popup for personal titles: `grantNamed` returns new ids → `titlePopup(id, name)` (cosmetics.js, `.tpop*` CSS: rays, title in its fx
    style, "Nice!"). Shown once, when the title is first granted.
  - Racket vote rework (owner): card = gold "PLEASE VOTE! URGENT (kinda)" + "Submit a response"; after submitting the card collapses to
    "✓ Response submitted" for good (no button). Chips show all 3 names on one line; each filled box has a "Favorite name…" dropdown
    (`.rv-fav`, required to submit), sent as `names` (relay validates 0-2 per id), dev.html shows per-name counts + ★ in the detail.
  - Tidal Lock well is bigger (r 1.45) with a faint violet column + burst when it grabs a shot (also in clips); on a grab it flares
    (×1.4, column shoots up), stays up while the dragged return flies toward the owner's half (sign of travel, works in clips) with a
    violet tether well → shuttle, then fades `TIDAL_FADE` 0.8 s (owner: it vanished too fast). Well + black hole use HDR colors (×1.6-2.6,
    toneMapped off) so the bloom catches them; black hole lasts 1.2 s (owner's number).
  - Tidal Lock by rank (`tidalTime`, TIDAL_TS by p.rank): R2 1.5 s, R3 3 s, R4 4.5 s, R5 6 s; the well stays its whole time and drags
    EVERY opposing shot while up, R2 included (`W.multi` always true, `W.grabAt`).
  - HUD (bottom meter row, never over the court): `.meter.horizon` "Black hole · Ns" / "READY" and `.meter.tidal` "Tidal Lock well · Ns" /
    "smash to set" (ui.horizonHud ← `match.horizonInfo(p)`).
  - Recording: headless Chrome with the real GPU (`--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`) records ~10× faster than
    swiftshader. ALWAYS stub `requestPointerLock` in recorders (Chrome on Windows traps the owner's real mouse otherwise).
  - Convene name card: the racket's sway fades out and it turns a slow full 360° every 8 s while the card is up.
- 2026-12-12 (owner: "everything should follow the account, not the device"): `save.js` `acctGet/acctSet/acctDel` keep values in the synced
  profile (`profile.kv`), migrating the old localStorage key on first read. Used for votes (poll.js), chat key / DMs / mutes (chat.js), seen news,
  clip dots. Chat: messages under your account name count as yours on any device; name color picker in the chat header (`settings.chatColor`),
  sent as `c` with every "say" (relay validates `#rrggbb`).
- Event Horizon R4 Mass (`massOf`, `MASS_DV`, `massfx.js` MassFX: dark galaxy-smoke trail with stars, net ripple, impact crater + debris) and R5
  Domain Expansion Schwarzschild Throne (`horizondomain.js` startHorizonDomain, same API as startDomain + `hz`): bar `p.thr` (black hole +0.3,
  photon +0.25, hit +0.03, applyHit), bind `throne` H, bots open it when full; `{k:"thr"}` / clip event "thr" → `throneGoes`. 10 s rally time
  (`p.thrT`): black hole cd 2 s, Photon unlimited 1 s apart, foes `dilated` + their aims pulled 40% toward the owner; an enemy domain shatters
  (no clash). After: `thrOff` 8 s perks off + `spent` 3 s. Galaxy = `public/models/galaxy.bin` (int16 xyz + rgb, 120k points, CC BY credited).
- 2026-12-12 batch 2: Mass works on every OTHER holder hit (`p.ehN` parity, `massOf`); R5 Galactic Core on the hits between (`gcOf`: +2%
  speed per holder hit this rally, max +20%, hit `gc`, gold core VFX `MassFX.core`, racket hole swells via `racketObj.userData.gc`).
  Throne bar: black hole +0.12, photon +0.1, hit +0.03. Throne black hole hangs over the court's -z side with a long disc (both ends see it),
  opening cutscene `thrCine` (THRONE_CINE 3.2 s, pauses the game like awakenings, `renderThrone`, `.thrcine` title card), an enemy
  domain (or a clash loser vs the Throne) is `swallow()`ed into the hole (domain.js). HUD meters v2 (`--mc` accent per meter, end of
  style.css), pops stack + fade as a group (`ui.addPop`). Design tips done: og tags + public/og.jpg, nowrap buttons, eased fades,
  slashed-zero codes, own leaderboard row juts out, Event Horizon colour tokens, focus-visible rings, no text < 12 px, 100svh, warm /
  tinted shadows. Speed: bloom at half resolution, relay + font preconnect, badge polls after the title (requestIdleCallback).
  The Wall rally pace (bot test, 2026-12-12): ~0.34 s of play per shot (both sides counted), ~0.37 s with hitstop.
- 2026-12-12 batch 3: Event Horizon R1 black hole + R2 Tidal Lock VFX redone after the owner's Roblox "Claude VFX" TikToks (`hzfx.js` `HzFX` =
  `match.hzFx`, ticked with `clock()` in render): speed lines in -> dark cracked orb + lens crescents -> `impact` (ink-outlined starburst
  spikes, crescent slashes, flash, thin pillar, debris cubes, glowing floor crack). Tidal well dressing (`wellDress`: floor cracks, floor
  crescents, rising rocks); first grab per well = full burst, later grabs a small pop. Bottom HUD = three groups (`.mgrp` move / tech /
  `.hzdock`): Event Horizon abilities are square tiles (`hzTile`, cooldown ring `--f`, icon, number, caption; Throne tile bigger + key).
- 2026-12-12 batch 4: Event Horizon actives: Gravity Slingshot (R3+, bind `sling` E, `SLING_*`: 0.9 s +1.5 m reach via `reachFor`, the pulled
  hit carries `gs`, ×1.1 speed, 12 s cd, net `{k:"gs"}`) and Time Dilation Field (R4+, bind `dilate` F, `DIL_*`: 1.5 s, opponents' shots on
  your side step ×0.6 in `stepShuttle` via `match.dilField`, 18 s cd, net `{k:"tdf"}`, clock-dial VFX `hzFx.dilation`). Bots don't use them.
  Mass `MASS_DV` 1.8 -> 1.5. Leaderboard shows the equipped title (`publicCard.ti`, relay BOARD_KEYS `ti`, players.js `plTitle`).
- 2026-12-12 batch 5: clips record the Founding Titan's wall titans (Recorder adds rumbling clock, active count, each walker's z / dir after the
  shuttle columns; clip `rum` = walker count; `ReplayDriver.rumble()` → `rumbling.update(dt, cb, ext)` places them) so replays match the match
  (they used to walk on their own clock from the start positions). Summon → Get tickets: "Buy max ×N" under 10 spins and Lucky spin (`withMax`).
- 2026-12-12 batch 6: bottom HUD = `.meters` column-reverse: Event Horizon dock on top, `.mrow` (Power / Dash + technique) under it; serve hint
  moves above the dock; meters hidden in clips (`!important`, the replay bar sits there). The Wall never counts toward matches / wins (win rate).
- 2026-12-12 batch 7: leaderboard own row juts LEFT (margin, not translateX: it cut the right column off); Gravity Blade checks its real
  flight (deep / soft contacts fell on your own side: retry full speed, else a normal shot); pops get a random tilt / offset + crit shake
  (ui.addPop `--rot/--dx/--sk`, CSS popshake; rally chip too); swing recovery `recover` 0.24 - 0.0125·speed, min 0.04 (owner 2026-12-15; was 0.36 - 0.019, before that 0.42 - 0.022);
  Simulation results = Back · Next · Again (`simResult` next: holo next level, simu next open objective, moon next leg; runs → their page;
  Next only to a next level / objective / leg / floor of the same mode, never to another mode). Back on a hologram result reopens that boss (`openSim` start "holo:<boss>"). Lucy's Monowire is orange-gold (#ffa11f, wire + Monowire Arc trail). Shipped + local-bosses GLB textures re-encoded to WebP at the same size (headless Chrome encoder, scratch script).
- JoJo pass (2026-12-13, owner: "still cyberpunk after the push, JJBA on Monday 00:00"): `src/jojo/` (data.js = content + `JOJO_START`
  2026-12-14 00:00 local = season S1486, `jojoLive()`; techniques.js `installJojoContent` + match patches; stands.js `installStands`; index.js
  `bootJojo` in main.js installs it at boot if live, else a timer / tab-visible check switches it on and toasts). Before that nothing JoJo exists
  in the running game. Dev preview: localStorage `rallyriot.jojo` = "1" (npm run dev only); lab.html always on (`__RR_LAB`).
  pass.js: `PASS_THEMES` (cyber / jojo: free / gold tables), `themeOf(season)`, `tierReward(t, th)` / `goldReward(t, th)` (rollover pays the ENDED
  season's theme; old Edgerunners repairs use "cyber"; a fresh pass carries rest1/v2/v3 so they never re-run). Reward kind `stand`
  (`p.stands`, `p.stand`; `standArt`). Loadout → Stands tab (only when live). Binds standRush Z / standDuo X (ACTIONS gets them when live).
  Stand models: ids `STAND_MODEL_IDS` (stand_*; The World = dio_stand) are on dev.html → Boss models now; npm run dev reads local-bosses/stand_*.glb.
  Stands online (2026-12-13): roster `stand` (online.js `myStand`, only if owned + live); Rush / Duo starts `{k:"stand", id, a}`; host runs every
  Stand's saves (hit carries `st` via `ab.fire(..., extra)`, clients draw `standFx`), sends Duo stamina `a:"sta"` and its end `a:"end"`.
  Stand HUD (`.st-hud`) has a cooldown row per zone passive (`ZONE_NAME`: Magician's Red Flame Detector, Emerald barrier, String web) and Guard shows seconds left; clients start
  `zoneAt` / `guardAt` themselves when a host save (`h.st` zone / guard) arrives.
- Battle passes archive (TDX style, pass page "Battle passes": Active / All): ended passes unlock for `ARC_PRICE` 1200 event tokens (`unlockArc`),
  carry on from `p.arcSave[theme]` (written at the rollover); `p.arc[theme]` {xp, claimed, claimedGold, gold}; match XP also goes to `p.arcOn`
  (capped at tier 50, no bonus); `claimArc`, `arcGold`. No Gift button yet.
- Bottom HUD v3 (owner's mock-up, 2026-12-13): `.meters` column-reverse = `.mrow` (Power, Dash only) under `.mtop` (technique, awakening,
  Event Horizon pills `.hzdock`); `hzTile` is now a `.meter.hzt` pill (fill = --f, name + state "READY" / seconds); Mass / Core + Throne /
  Perks off live in `.hzside` bottom right (above the rows under 1360 px wide). Serve hint / debuff chips sit higher when `.mtop` shows.
- Patch notes (`patchnotes.js` `UPD`, oldest first, "Patch N" = place in the list; per patch `t` title, `c` banner color, `s` SHORT lines
  ("At a glance" chips), `x` detailed sections; popup = WuWa news layout: list left, picked patch in detail right, owner: one entry per session / day like Cupidium's, not per push): title top bar "Patch notes" (red dot
  until the newest patch is seen, account kv `rallyriot.seenUpd`). ADD AN ENTRY AT THE TOP each session that ships player-visible changes.
  A section `{ when, l }` shows only once `when()` is true (the JoJo lines wait for `jojoLive`). NEVER list dev.html / dev page changes
  in the patch notes (owner, 2026-12-13): player-facing changes only.
- Domain clash = ONE round, mechanism rolled per clash (owner 2026-12-13, Wayground Tug of War): `CL_MODES` keys (the old prompts, 10 s) /
  mash (Space / click, 6 s) / react (press on GO, early = 0, points `clReact`) / slice (hold click + swipe orbs, bombs -2, 8 s; pointer lock
  off for the round). Mode = `clSeed(L, R, clashN)` (same on every client), host also sends it in `clp` (M, G). Bots: `clashBot`.
  Fairness pass (owner 2026-12-13): offline / host rolls the mode 25% each, pure Math.random (owner: no bag / patterns; clients take
  `clp` M, also sent during the ready phase); slice bots cut 40-75% of the SAME spawned shuttles (`c.sl.n`); react bots `clBotRt` (human-like,
  265-390 ms mean); boss `clashRef` applies to keys only; rt counts from when GO is drawn (`c.goShown`).
  React = best of `CL_REACT_N` 3 rounds (`c.goAts` derived from goAt, so host "G" syncs them): NO points, fewest ms wins the round
  (`c.rts[id][i]` = rt or "x" early/late; clients send `rt` in clm; host `clashJudge` -> `c.rw` [L best, R best, winner], +1 to the owner's
  c.n, sent as clp `W`); winner `clashReactWinner` (rounds, then lower average); 2 up ends it; no guess floor (owner). Chips `.cl-rlog`.
  Slice: `SLICE_BOMBS` 2 guaranteed (`S.bt` random moments, an owed bomb skips the SLICE_MAX wait) + the 15% roll.
  Patch notes red dot = newest patch number + its line count (lines added to the same day's patch light it again). Slice: `match.plainView` (main.js: bloom + grade off) + CSS blur on #c;
  bots cut 35-65%. Test: drive `m.tickClash` by hand with `g.view = null` (sim 216 ms: wins 8/8 vs Nightmare Sukuna, 273 ms loses).
- Pass events (`NAV[m].pass` + `theme`, modes.js) are NOT in the Simulation list any more: Events → "Pass events" tab (events.js `passev`,
  `passEvents()`): grouped by pass theme, this season first, past passes' events playable as reruns; Play = `openMenu("sim", id)` straight
  into the stage; Back from it returns to Events → Pass events.
- Title polls: (racket vote removed 2026-12-15, answers still on dev.html) `STAND_POLL` ("stands-slot": addition vs replace techniques), plain option poll (also on dev.html → Poll).
- Lucy's Monowire v2 (owner 2026-12-13, after the anime key art): no cuff / emitter, glowing point at the hand, yellow-white core + halo
  (#fffbe6 / #ffc84a; UI + trail keep #ffa11f), 2.6 m wire in loose loops that droop toward the real floor (`uDown`), swing = lashes out
  straight (uLen 1.3) and snaps back; awakened holder = second strand on HandL (the form's HandL when transformed; `keepInForm` skips the
  aww_ weapon swap); Quickhack equipped = cyan spark down the wire on each hit (`userData.onHit`, called from match.applyHit). Icon: own SVG.
- Cupidium (2026-12-14): racket `cupidium`, own rarity "Cupidium" (`singular: true`, `odds` on the rarity; `CUPIDIUM_ODDS` 1,562,500, rolled before Event Horizon in `summon`), 17 in every
  stat at R1, +0.5 per rank. Model `racket_cupidium.glb` from `blender/racket_cupidium.py` (run in its OWN namespace): the arrow is its own object `Arrow`; root userData = bow anchors `bowTop` /
  `bowBottom` / `nock` / `arrowTail` / `arrowTip` (game axes) and `gripAt` (makeRacket renames the model's `grip`: mountRacket reads `userData.grip` as a number, an array made the racket NaN).
  - Powers: `cupidracket.js` `CupidPowers` = `match.cupid` (rules, numbers in `CU`, rank gates by `p.rank` 0..4), `cupidfx.js` (visuals), models `cupid_fx.glb` from `blender/cupid_fx.py` (its own namespace).
    R1 Rose Garden + Full Bloom (bind F), R2 Red String, R3 Steal Your Heart + Thorned Kiss (bind E), R4 Heart Containers (R1 / R4 swapped 2026-12-15, owner), R5 streaks 5 / 10 / 20 (20 = head looks `BIG` 3x, reach only ×`BIG_REACH` 1.4: owner found x3 reach way too strong). Hits carry `cu` = bits T_SAVE / T_KISS / T_FIVE / T_GOD / T_LOVE.
    Lovestruck slows the FLIGHT (`flightK` in `stepShuttle`, ×0.8), not the launch speed: `solveShot` picks another arc for a slower launch, which made long shots faster.
    Roses / vines: UV-driven vertex shader (grow along the vine, bud to bloom, wither), timed on `clock()` so clips scrub. `fx.setTrail(color, boost, thin)`: `thin` = width by camera distance.
  - Convene `cupidconvene.js` (timeline `T`): slow plain heart in the dark, silhouette archer (`dress()`: black shape + pink contour until the end), the arrow flies a real arch past the moon (`flightPos`, `ARCH`),
    bursts into the giant heart, which shrinks onto the racket's biggest heart (`HEART` = its place on the model, `heartState`) while the racket grows outward from it (`revealMat`, radius `uR`). Card says CUPIDIUM only.
- Event Horizon convenes (2026-12-14): `horizonplay.js` `playHorizon` picks by `HZ_VERSION`: "cine" (`horizoncine.js`, ruins + court + ray-marched hole), "mosaic" (`horizonmosaic.js`, painted, after Silver Palace's
  loading screen) (owner 2026-12-15: the old first convene `playHorizonConvene` in convene.js NEVER plays, not on any graphics setting, not as a fallback; convene.js stays because HzStage extends HorizonConvene for the name card). If the models fail twice `playHorizon` resolves false and screens.js shows the normal reveal card. localStorage `rallyriot.hz` = "mosaic" picks mosaic on one device. While any `.hzc` overlay is up (both convenes), `Game.frame` skips the lobby's update + draw. Shared stage `hzstage.js`: `makeHole` (full-screen ray march,
  units = hole radius, `uMass` grows it, `uReach` / `uDisk` the disc), `track` camera keys, last pass `grade` (radial blur, Kuwahara brush filter when `static paint`). Both reuse HorizonConvene's name card through `this.T`.
  Models + nebula: `blender/horizon_cine.py`, run HEADLESS (`blender -b --factory-startup -P blender/horizon_cine.py -- models sky`). Tile / moon vertex colours are masks (r, g = paint B, C; b = AO).
- Big pulls (2026-12-15): `announcePull` / `pullsShown` (chat.js, called by screens.js) send `{k:"pull", r}` after the cutscene; the relay writes the message (say + `pull`), drawn as a big gold / pink `.chpull` card in chat and the in-game log; Chat button glows.
- Chat titles (2026-12-15): messages carry `ti` (equipped title id, relay `titleId`), drawn by `titleChip` in chat.js (wraps, never cut off; personal titles only on their `NAMED` owner).
- News pop-ups: `NEWS` in news.js is a list (newest first, `when`, `after`), shown once per DEVICE (localStorage, owner 2026-12-15), counted when it appears. Cupidium's "Not now" → `Game.showcaseTip` → `spotlight()` (spotlight.js: dark screen, one circled button) on Techniques → `openMenu("techs", "rackets")`
  = Racket powers tab: `SHOWS` in techguide.js, one page per racket (cupidium, horizon) with `public/ui/showcase/<id>.mp4` / `.jpg`; `ch` = start second of each power, bump `v` when a video is re-cut. Red dots (`powersUnseen`, account kv `rallyriot.powersSeen`) on Techniques / Racket powers / the racket's button until an owner opens that racket's page; back with every new copy (stored as `id:copies`).
- `lazy.js`: every on-demand import goes through `lazy(key)` (preloaded 3 s after the title): a deploy deletes the old chunks, so old tabs got 404s. Failed load + new build online = auto reload back to the same page (`reloadIfNew`).
  The recorder lives in `C:\games\rally-riot-previews\showcase-recorder` (rec.cjs + a scene file per racket, aud.cjs, build.sh): own hidden muted Chrome, steps the real match in slow motion, then renders the game sounds offline.
- The O's of EVENT HORIZON on the name card are black holes (`holeO` in convene.js, colors `--o1` / `--o2`, all three convenes).
- dev.html → Spins (2026-12-15): give / remove tickets + Transactions log with Undo (also logs racket gives). Relay `/grant` `spins` / `spinundo` / `grants`, log in Store DO "__grants__"; `editSave` rewrites the account save only if the player did not save meanwhile. (The Summon page "psst" note was removed, owner 2026-12-15.)
- Penny Pincher (`jackpot`, TRANSCENDENT, every stat 1, owner 2026-12-15): each fuse rank = +1 to EVERY stat (racketStats special case, 1..5); perk Jackpot = every match played with it pays `jackpotMult(rank)` = 3x at R1 +1x per rank (7x at R5) (economy.js `payout` wraps `payoutBase`; The Wall too). Summonable; `randomRacket` never gives it to bots. Dink Dynasty Paddle at R5 (rank 4) = 100% swerve chance (`jukeFor`).
- In-match chat log has a close button (`.chg-x`, toggles `#chatHud.closed`, remembered in account kv `rallyriot.chatClosed`; typing still opens the input) + a DMs button (`show("dms")`, exits pointer lock). JoJo's "To Be Continued" lost-point screen was removed (owner 2026-12-15).
- After a domain clash the game holds still `CLASH_AFTER` 2 s (`match.postClash`, sim scale 0, not in replays) while `renderPostClash` points out the shuttle (yellow beam from the floor + pulsing rings, "FIND THE SHUTTLE!").
- The Wall + the net (owner 2026-12-15): in a Wall match (`match.wallGame`) a shot that clips the net never ends the rally: stepShuttle rolls it over the tape (net cord, ~2 m past the net); the Wall dives for yours (wallSave), its own just clears the tape at full pace (no net-cord drop: owner 2026-12-15 "the wall can't do nets").
- 2026-12-15 batch (Stands, pass, DMs):
  - Stands: numbers `ST` / `ZONE_CD` + player texts `standMoves(id, SKILL)` live in `src/jojo/data.js`. `tech` Stands (world, ger, kcrimson, whitesnake) TAKE the technique slot: always read the
    equipped technique through `mySkill(p)` and equip through `equipSkill(p, id)`, never `p.skill` directly (p.skill = the remembered normal one). A mode that forces a technique (cfg.skill) sends such a Stand home.
    Partner (code: duo) goes to every landing spot; measured vs an Expert bot with the user frozen: 55-75% of shots returned before, 85-100% after. Stands poll is off the title.
  - King Crimson stops the skip at 1.2 m height and moves the holder to the landing. Foe debuffs of requiem / whitesnake are in a `skillGoes` wrapper (runs on every client).
  - Pass: `.pp-switch` chips (one per `passList()` entry) replaced the Battle passes overlay; a locked past pass opens as a preview. `tierReward` / `goldReward` = old tables + `extraFree` / `extraGold` (Yen + `tok`); `p.pass.more1` paid the difference once.
  - DMs: the relay keeps `dmh:<chat id>` (last 300, sent + received) and sends it as `hi.dh`; chat.js merges by `mid` and re-merges on `onReplace` (save.js). Test: `node tools/dm-test.mjs [ws url]`.
  - Esc in `reveal()` = Skip all, else Skip animation, else Continue / Done. Summon page root class is `.smpage` (`.sm` used to restyle every small token icon).
  - Browser tests: FIRST call = context init script that blocks `requestPointerLock` and mutes WebAudio (an `evaluate` stub dies on reload and traps the owner's mouse).
- JoJo pass events on the Simulation page (2026-12-15, from the lab; modes.js `theme: "jojo"`, state `S.sbr` / `S.dust`, reset with the pass):
  - Steel Ball Run (`sbr`): horse races in `src/sbr/` (race.js = a Game view, terrain.js, horse.js, models.js, sbr.css), loaded on demand by
    `play.js` (`raceOffline(stages)`, `raceRoom(code)` = relay room `sbr-<CODE>`, no rewards). Places go to `sbrResult` (modes.js): `SBR_RW` once a
    season (top 3 per stage, Grand Prix top 3, Grand Prix win) + 125-275 Yen per finished race; a DNF pays nothing. Remote riders need `net.age` 0.
  - Stardust Crusade (`dust`): `DUST` four fights in order in the Cairo arena, `foeName` names the bot, DIO last (`bossLevel` 1).
  - Horse / rider models (`SBR_MODEL_IDS` in bossmodel.js: sbr_valkyrie, sbr_slowdancer, sbr_gyro, sbr_johnny) are game rips: local-bosses only, the owner
    uploads them on dev.html → Boss models. Until then every client draws the built-in low-poly horse and avatar riders.
  - `grant` (pass.js) pays event tokens itself: never add `r.tok` again next to it (Simulation rewards paid double for a few hours).
- A new technique needs BOTH icons: `ART` (techart.js, illustrated) and `G` (skills.js, line glyph: Classic setting + liberation emblem); the nine JoJo ones were added 2026-12-15.
- Steel Ball Run bots: only Gyro throws Steel Balls (owner, like the anime); players keep theirs. A Game view must call `input.endTick()` every update, or one key press repeats forever.
- Race HUD (`src/sbr/speedfx.js`, 2026-12-15): dial with acceleration chevrons, speed streaks (2D canvas), hoof dust, gallop kick (camera `pull` / `fov`). Full-screen layers added straight to `#ui` need
  `#ui > .x { pointer-events: none }` (style.css `#ui > *` is auto), or they eat the click that locks the mouse. `Input.lock` retries for ~1.8 s because Chrome refuses right after Esc.
- Steel Ball Run racing mode (2026-12-15, `src/sbr/`, replaced the old 3-stage race): `race.js` SbrRace (view: clock, laps / sectors, order, cameras, net, `ev` = every
  event -> sound + juice + horse clip), `rider.js` physics (drift tiers, boost, draft, air tricks, respawn), `ai.js` rivals, `items.js` coins / crates / items (only Gyro throws
  balls, owner's rule), `track.js` + `stages.js` 9 courses (data only: add one by adding an entry), `world.js` + `kit.js` landscape (built in steps), `mount.js` horse + rider
  visuals (clips from `public/models/sbr_horse_anims.glb` retargeted onto whichever horse is loaded), `show.js` podium / results / replay / ghost, `store.js` settings + records
  (`p.races["map:class"]`), `juice.js`, `audio.js` (own AudioContext, all synthesized), `hud.js`, `controls.js` (keys + touch), `menu.js` setup page (small chunk), `play.js` starts races and rooms.
  Blender: `blender/sbr_anims.py`, `blender/sbr_props.py` -> `public/models/sbr_*.glb`, sources in `art-src/` (never the ripped horse meshes). Rewards / pass XP: `raceResult` in modes.js.
  Online rooms: every client simulates its own rider, host runs the rivals, start waits for everyone's `rdy`. Commits for this mode carry no AI trailer (owner).
  2026-12-16: race types are Grand Prix / Full Race / Time Trial (owner removed Rally Stage; format "rally" still runs the Full Race legs inside the code). The setup page (`menu.js`)
  explains every choice in one sentence and shows time RANGES (`timeOf` in stages.js, owner's ask). Route map on the Simulation page = `usmap.js` (manga style). The mouse locks on Start,
  Esc = pause, freed for menus / podium. Riders are merged into two meshes (`mergeAvatar` in horse.js: ~70 skinned pieces each with a skeleton took 11 of 14 ms a frame); outline pieces are
  told apart by `side === BackSide`. Replay TV cameras stand on the track edge (`Finale.spot`). Test without a browser window of the owner's: frozen copy of the worktree on its own port.
  2026-12-16 batch 2: shortcuts never gate on the nearest track sample (`nearCut` = any cut whose `box` holds the point; Michigan's first cut passes another stretch
  and killed you "out" there, then every respawn was `lost` = infinite death loop); a rider stays on a cut (`cutOn`, 9 m, k 0.04..0.96) across track it crosses; respawn
  sets `prog` to the spot it drops you (`safe` on track, `safeP` on a cut unless you fell again within 4 s). Items carry `pw` (0 leader .. 1 last, `Items.power`, sent in
  `use`): carrot / Spirit Gallop / storm / hit spin + coins scale with it (`Rider.hit(kind, from, pw)`). Hit words name the item (`GOT` / `GAVE` in race.js). Setting
  `bump` (raceSet, setup page, room host, pause menu offline): off = no contacts except Spirit Gallop trampling; on = `contacts` also shoves the rammed rider along the
  closing line. Grid = last race's finishing order (play.js `lastOrder` / room `order`, filled by `o.onRows` in race.dispose; bots matched by name). New York `skyline`
  blocks on the course / a cut are left out (`MARKS.skyline({ keep })`), the rest within 60 m are solid. With no horse models uploaded `Mount` throws (no "Body"): local tests
  need `|| horse` patched in temporarily.
