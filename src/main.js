import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import "./style.css";
import { loadAssets } from "./assets.js";
import { mySkill } from "./jojo/data.js";
import { showNews } from "./news.js";
import { openUpdateLog, updVersion, updUnseen } from "./patchnotes.js";
import { Input } from "./input.js";
import { Match } from "./match.js";
import { Lobby } from "./lobby.js";
import { MatchHUD, h } from "./ui.js";
import { openLoadout, openSummon, openPlay, openCustomize, panel, racketIcon, rarityBadge } from "./screens.js";
import { normalizeLook, randomLook } from "./looks.js";
import { RACKET, randomRacket } from "./rackets.js";
import { profile, update } from "./save.js";
import { audioUnlock, sfx } from "./sfx.js";
import { privateTab, rematchBox } from "./online.js";
import { iconEl, icon2 } from "./icons.js";
import { tierFor, NIGHTMARE_MUL } from "./bot.js";
import { ACTIONS, binds, setBind, resetBinds, keyName } from "./keybinds.js";
import { matchRewards } from "./economy.js";
import { openPass, claimable } from "./pass.js";
import { bootJojo } from "./jojo/index.js";
import { initChat, chatVisible, chatInGame, setName } from "./chat.js";
import { gateBoot } from "./gate.js";
import { acct, sync, pull, onRemoteProfile, changePassword, logOut } from "./account.js";
import { openPlayers } from "./players.js";
import { AWAKEN as AWAKEN_FORMS } from "./skills.js";
import { preloadBossModel, CREDITS, setFormIds, needForMatch, bodyModelsFor, preloadBosses } from "./bossmodel.js";
import { setPortraitRenderer } from "./portrait.js";
import { bossClaimable, claimBoss, addShards, SHARDS_FOR, shardCard } from "./bossrewards.js";
import { techGuide, powersUnseen } from "./techguide.js";
import { preloadLazy, takeReopen } from "./lazy.js";
import { item } from "./tickets.js";
import { banGate } from "./ban.js";
import { loadFlags } from "./flags.js";
import { spotlight } from "./spotlight.js";
import { saveClip, loadClip, replayBar, replaysBody, newClips, markMineNew } from "./replay.js";
import { bossPlayer, bossDef, BOSS_IDS, bossLive } from "./bosses.js";
import { openEvents, eventsClaimable, recordTrial, TRIAL, starText } from "./events.js";
import { SKILL, skillGlyph } from "./skills.js";
import { gfx, pixelRatio, potatoScene, POTATO_FPS } from "./gfx.js";
import { raceSet, setRaceSet } from "./sbr/store.js";
import { trailColor, titleOf, grantNamed, titleCls, titlePopup } from "./cosmetics.js";
import { applyCfgMods, simResult, openSim, simClaimable, rewardTiles } from "./modes.js";
import { challengeTab } from "./challenge.js";
import { openTrade, tradeWaiting } from "./trade.js";

const BOT_NAMES = ["Shuttlebug", "Netrunner", "Lobzilla", "Dropkick", "Feathers", "Smashley", "Rallycat", "Birdie Sanders", "Topspinner", "Clearwater", "Backhand Bo", "Kit Kourt",
  "Drop Shot Dot", "Sir Smashalot", "Net Ninja", "Lobster", "Captain Clear", "Feather Fury", "Shuttle Puff", "Wristy", "Hairpin Hana",
  "Jump Smash Jo", "Corner Kid", "Sliceopath", "Spin Doctor", "Baseline Bea", "Rally Ricky", "Deuce Bigalow", "Ace Ventura", "Sweet Spot",
  "Bounce Castle", "Racket Rascal", "Flick Fox", "Mr. Lob", "Nettie", "Smash Bandicoot", "Courtney", "Lineout Lou", "Birdbrain",
  "Gutstring Gus", "Double Fault", "Drive Thru", "Sky Lift", "Grip Tape", "Pocket Rocket", "Feather Duster", "Cross Court Cass",
  "Sling Shot", "Volley Polly", "Dink Dynasty", "Overhead Ollie", "Swerve Sully", "Tiny Tornado", "Whiffy", "Shuttlecraft", "Kiwi Kick"];

// warm painterly grade: slight vignette, lifted shadows toward violet, gentle saturation
// uWarp (0..1): Overclock — acid-green tint, chromatic split toward the edges, faint scanlines
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uWarp: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uWarp; uniform float uTime; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      if (uWarp > 0.001) {
        vec2 dd = (vUv - 0.5) * 0.012 * uWarp;
        c.r = texture2D(tDiffuse, vUv + dd).r; c.b = texture2D(tDiffuse, vUv - dd).b;
      }
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, 1.22);
      c.rgb = (c.rgb - 0.5) * 1.08 + 0.5;
      c.rgb += vec3(0.035, 0.015, 0.06) * (1.0 - l);
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - dot(d, d) * 0.55;
      if (uWarp > 0.001) {
        float g = dot(c.rgb, vec3(0.3, 0.59, 0.11));
        c.rgb = mix(c.rgb, c.rgb * vec3(0.58, 1.1, 0.66) + vec3(0.0, 0.06, 0.02), 0.85 * uWarp);
        c.rgb = mix(c.rgb, vec3(g * 0.45, g * 1.2, g * 0.55), 0.3 * uWarp);
        c.rgb *= 1.0 - uWarp * 0.06 * step(0.5, fract(vUv.y * 240.0 + uTime * 2.0));
        c.rgb *= 1.0 - dot(d, d) * 0.9 * uWarp;
      }
      gl_FragColor = c;
    }`,
};


// full-screen menu pages: the title island behind them is not drawn while one is open (Game.frame)
const COVER_MENUS = new Set(["sim", "pass", "events", "summon", "loadout"]), LOBBY_FPS = 60;

class Game {
  ready = new Promise((r) => (this.readyNow = r));   // resolves when the title screen is up (core models in)
  async start() {
    const canvas = document.getElementById("c");
    // the GPU can drop the WebGL context (driver reset, out of video memory). Without handling it the canvas just went blank
    // (the beige page background: "my whole screen turned white") and stayed that way, and after a GPU crash Chrome blocks 3D
    // for the site for a few minutes, so reloading didn't help either. Now: a message, and a reload once the GPU is back.
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.gpuLost(); });
    canvas.addEventListener("webglcontextrestored", () => location.reload());
    try { this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !gfx().perf }); }
    catch (e) { gpuBlocked(); throw e; }
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = !gfx().low;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.ui = document.getElementById("ui");
    this.input = new Input(canvas);
    addEventListener("pointerdown", audioUnlock);
    addEventListener("keydown", audioUnlock);

    const bar = document.querySelector("#loading .bar i");
    // physics (wasm) and the models load at the same time
    // physics (Rapier, 4.3 MB of wasm) is only needed in a match: it loads in the background while the title is up
    // (load speed: it used to be a static import, so nothing ran until it had downloaded); startMatch waits for it if needed
    this.physics = import("@dimforge/rapier3d-compat").then(async (mod) => { const R = mod.default; await R.init(); this.RAPIER = R; return R; });
    this.physics.catch((e) => console.error("physics failed to load", e));
    await loadAssets((f) => (bar.style.width = f * 100 + "%"));
    document.getElementById("loading").classList.add("done");
    this.readyNow();

    addEventListener("resize", () => this.resize());
    // menus fit the window (owner: pages were cut off on short laptop screens): --fit scales every menu page (.fitpage) down to 0.6
    const fit = () => document.documentElement.style.setProperty("--fit", String(Math.max(0.6, Math.min(1, innerHeight / 860, innerWidth / 1440))));
    fit(); addEventListener("resize", fit);
    this.view = null;
    this.last = performance.now();
    window.__game = this; // handy for testing in the console
    // closing the tab mid-match (e.g. Ctrl + W while holding W) asks first; built game only (dev reloads must not stop on it)
    if (import.meta.env.PROD) addEventListener("beforeunload", (e) => {
      const m = this.view; if (m?.local && !m.replay && m.state && m.state !== "over") { e.preventDefault(); e.returnValue = ""; }
    });
    this.goTitle();
    // dev.html "Watch" links: ?replay=<id>
    const rp = new URLSearchParams(location.search).get("replay");
    if (rp) this.watchReplay(rp, "video").catch((e) => this.toast(e.message));
    // public chat (ported from One in a Cupidium) + the username prompt on first launch
    initChat({ toast: (t) => this.toast(t), onName: () => this.drawTopbar(), doing: () => !this.lobby && this.matchCfg ? (this.matchCfg.type === "online" ? "playing with friends" : "playing vs bots") : "in the menu" });
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  equipped() { return profile().equipped; }
  look() { return normalizeLook(profile().look); }

  setView(view) {
    if (this.view && this.view !== view) this.view.dispose();   // (same view = Settings changed the graphics: rebuild the passes only)
    this.view = view;
    this.applyGfx();
    // the title island's shadows only update every few frames (frame()); matches update them every frame
    this.renderer.shadowMap.autoUpdate = !(view instanceof Lobby); this.renderer.shadowMap.needsUpdate = true;
    const g = gfx();
    this.composer?.dispose?.(); this.composer = null; this.grade = null;
    // Performance mode: no post-processing at all (the renderer tone-maps straight to the screen)
    if (!g.perf) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(view.scene, view.camera));
      this.bloom = null;
      if (!g.low) {
        this.composer.addPass((this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.4, 0.45, 1.15)));
        const bs = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (w, h) => bs(Math.max(1, w >> 1), Math.max(1, h >> 1));   // load / speed: bloom at half resolution
      }
      this.composer.addPass((this.grade = new ShaderPass(GradeShader)));
      this.composer.addPass(new OutputPass());
    }
    this.resize();
  }
  // Settings → graphics: resolution + shadows (materials recompile when shadows switch)
  applyGfx() {
    const g = gfx(), R = this.renderer, sh = !g.low;
    R.setPixelRatio(Math.min(pixelRatio(), this.view?.maxPR ?? 9));   // (races have their own graphics setting)
    if (R.shadowMap.enabled !== sh) { R.shadowMap.enabled = sh; this.view?.scene?.traverse((o) => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; }); }
  }
  gpuLost() {
    if (document.getElementById("gpulost")) return;
    document.body.append(h("div", { id: "gpulost", class: "gpulost" }, h("b", {}, "Graphics reset"),
      h("span", {}, "Your graphics card dropped the game's 3D view (usually out of video memory). It will come back by itself; if it doesn't, reload in a minute. Settings → Low graphics / Performance mode helps on this PC."),
      h("button", { class: "btn", onclick: () => location.reload() }, "Reload now")));
  }

  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer?.setSize(innerWidth, innerHeight);
    this.view?.resize(innerWidth, innerHeight);
  }

  frame(t) {
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    if (this.grade) this.grade.uniforms.uTime.value = t / 1000;
    // a view can turn the glow down (bloomK: the summon reveal, bright domains) so the racket / the shuttle stay readable
    if (!this.view) return;
    // a full-screen convene (Event Horizon Singularity / Cupidium, overlay `.hzc`) covers the island and has its own renderer: the title
    // island is neither updated nor drawn while it plays, so the GPU / CPU only work on the cutscene (owner 2026-12-15: no lag, same quality)
    if (this.view === this.lobby && document.querySelector(".hzc")) return;
    this.view.update(dt);
    // Ultra low (gfx.js): draw at most POTATO_FPS times a second (the game still updates every frame) and keep scenery hidden
    if (gfx().potato) {
      if (t - (this.potT || 0) > 1000) { this.potT = t; potatoScene(this.view.scene); }
      if (t - (this.drawT || 0) < 1000 / POTATO_FPS - 2) return;
      this.drawT = t;
    } else if (this.potT) { this.potT = 0; potatoScene(this.view.scene); }   // just turned off: show it all again
    // title screen (owner: "the menu page is laggy"): a full-screen menu page covers the 3D island, so it isn't drawn at all
    // (the last picture stays on the canvas); otherwise the island is drawn at most LOBBY_FPS times a second (high-refresh
    // screens drew bloom + shadows 120-144x a second for a slowly breathing character) and its shadows update every 3rd draw
    if (this.view === this.lobby) {
      if (this.menu && COVER_MENUS.has(this.menuId) && !this.lobby.summonSeq && !this.ui.classList.contains("cine")) return;
      if (t - (this.lobbyT || 0) < 1000 / LOBBY_FPS - 2) return;
      this.lobbyT = t;
      if ((this.lobbyDraws = (this.lobbyDraws || 0) + 1) % 3 === 0) this.renderer.shadowMap.needsUpdate = true;
    }
    // plainView (the slice clash round): no bloom, no colour grade / vignette, so the shuttlecocks on top read clearly
    if (this.bloom) { this.bloom.strength = this.view.plainView ? 0 : this.view.bloomK ?? 0.4; this.bloom.enabled = this.bloom.strength > 0; }
    if (this.grade) this.grade.enabled = !this.view.plainView;
    if (this.composer) this.composer.render(); else this.renderer.render(this.view.scene, this.view.camera);
    this.view.postRender?.(this.renderer);
  }

  setWarp(k) { if (this.grade) this.grade.uniforms.uWarp.value = k; }

  clearUI() { this.ui.innerHTML = ""; this.ui.classList.remove("cine", "panel-open", "ending"); }

  toast(text) {
    const t = h("div", { class: "toast" }, text); document.body.append(t);
    setTimeout(() => t.classList.add("out"), 4500); setTimeout(() => t.remove(), 5000);
  }

  // ---------------------------------------------------------------- title screen
  goTitle() {
    this.pendingClip = null;   // an unsaved replay is dropped once you leave the end screen
    this.clearUI(); this.menu = null; chatVisible(true); chatInGame(false);
    const lobby = new Lobby(this);
    this.lobby = lobby;
    this.setView(lobby);
    this.topbar = h("div", { class: "topbar" });
    // TOY_IC: the toy skin's icon for each button (dev.html → Game switches → UI style; CSS shows one of the two icons)
    const TOY_IC = { play: "t_play", holo: "t_globe", friends: "t_party", pass: "t_ticket", clover: "t_cal", summon: "t_sparkle", w_pass: "t_ticket", w_events: "t_cal", w_summon: "t_sparkle", w_loadout: "t_rackets", loadout: "t_rackets", social: "t_chat" };
    const big = (cls, ic, label, id) => h("button", { class: "tbtn " + cls, onclick: () => { sfx.ui(); this.toggleMenu(id); } }, h("span", { class: "tin" }, ...icon2(ic, TOY_IC[ic] || ic), h("span", { class: "tl" }, label)));
    const small = (cls, ic, label, id) => h("button", { class: "sbtn " + cls, title: label, "aria-label": label, onclick: () => { sfx.ui(); this.toggleMenu(id); } }, h("span", { class: "tin" }, ...icon2(ic, TOY_IC[ic] || ic), h("span", { class: "tl" }, label)));
    // layout (owner: 7 bottom buttons + 5 above was too many): three big buttons on the left (Play, Simulation, Party),
    // five in the bottom bar (Pass, Events, Summon, Loadout, Social ▸ Leaderboards / Clips / Trade), and the help /
    // techniques / settings / customize shortcuts as small icon buttons on the player card (drawTopbar)
    const socialMenu = h("div", { class: "popmenu", hidden: true },
      small("players", "players", "Leaderboards", "players"),
      (this.clipsBtn = small("replays", "replay", "Clips", "replays")),
      (this.tradeBtn = small("trade", "trade", "Trade", "trade")));
    const socialBtn = (this.socialBtn = h("button", { class: "sbtn social", title: "Social", "aria-label": "Social", onclick: (e) => { e.stopPropagation(); sfx.ui(); socialMenu.hidden = !socialMenu.hidden; } }, h("span", { class: "tin" }, ...icon2("w_social", "t_chat"), h("span", { class: "tl" }, "Social"))));
    const closePop = () => (socialMenu.hidden = true);
    socialMenu.addEventListener("click", closePop);
    this.ui.addEventListener("click", (e) => { if (!socialBtn.contains(e.target)) closePop(); });
    this.ui.append(
      this.topbar,
      h("div", { class: "title" },
        h("div", { class: "logo big" }, h("span", { class: "l1" }, "RALLY"), h("span", { class: "l2" }, "RIOT")),
        h("div", { class: "tbtns" },
          big("go", "play", "Play", "play"),
          h("div", { class: "tbrow" },
            (this.simBtn = big("sim", "holo", "SIMULATION", "sim")),
            big("friends", "friends", "PARTY", "friends")))),
      h("div", { class: "bottombar" },
        (this.passBtn = small("pass", "w_pass", "Pass", "pass")),
        (this.eventsBtn = small("events", "w_events", "Events", "events")),
        small("summon", "w_summon", "Summon", "summon"),
        small("loadout", "w_loadout", "Loadout", "loadout"),
        h("div", { class: "popwrap" }, socialBtn, socialMenu)));
    this.drawTopbar();
    // one-time "what's new" pop-up (news.js); "Not now" on Cupidium's leads to the spotlight on the Techniques button (its showcase video)
    const news = () => { if (this.lobby !== lobby || this.menu) return; showNews(() => this.toggleMenu("summon"), () => this.showcaseTip()); };
    news();
    // glowing red dot on Clips when someone posted a new clip (cleared when the Clips page opens)
    const lob = lobby, poll = () => {
      if (this.lobby !== lob) return clearInterval(this.clipPoll);
      Promise.all([newClips(), tradeWaiting()]).then(([clips, trades]) => { if (this.lobby !== lob) return; this.clipDot(clips, clips || trades > 0); this.tradeDot(trades); });
    };
    clearInterval(this.clipPoll); this.clipPoll = setInterval(poll, 90e3);
    (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(poll, { timeout: 4000 });   // (load speed: after the title is up)
  }
  // the dark screen with one circled button: where the Cupidium showcase lives
  showcaseTip() {
    spotlight({ find: () => this.topbar?.querySelector(".ibtn.techs"), title: "See what Cupidium can do", text: "Every power in slow motion is in here. Press the button to watch.", onGo: () => this.openMenu("techs", "rackets") });
  }
  tradeDot(n) { const b = this.tradeBtn; if (!b) return; b.querySelector(".badge")?.remove(); if (n) b.append(h("span", { class: "badge" }, String(n))); }
  clipDot(on, social = on) {
    for (const [b, v] of [[this.clipsBtn, on], [this.socialBtn, social]]) { if (!b) continue; b.querySelector(".newdot")?.remove(); if (v) b.append(h("span", { class: "newdot", title: "Something new" })); }
  }

  drawTopbar() {
    const newTitles = grantNamed(profile());   // personal titles (cosmetics.js NAMED): saved + synced to the account, with a pop-up
    if (newTitles.length) { update(() => {}); for (const id of newTitles) titlePopup(id, profile().name); }
    // red dot on the Pass button while a pass tier is waiting to be claimed
    if (this.passBtn) { const n = claimable(); this.passBtn.querySelector(".badge")?.remove(); if (n) this.passBtn.append(h("span", { class: "badge" }, String(n))); }
    if (this.simBtn) { const n = simClaimable(); this.simBtn.querySelector(".badge")?.remove(); if (n) this.simBtn.append(h("span", { class: "badge" }, String(n))); }
    if (this.eventsBtn) { const n = eventsClaimable(); this.eventsBtn.querySelector(".badge")?.remove(); if (n) this.eventsBtn.append(h("span", { class: "badge" }, String(n))); }
    if (!this.topbar) return;
    const p = profile(), r = RACKET[p.equipped];
    const name = h("input", { class: "name", value: p.name, maxlength: 16, title: "Your name — click to change",
      // names are unique (relay /names): a taken one is refused and the old name comes back
      onchange: async (e) => {
        const v = e.target.value.trim().slice(0, 16);
        let r = "same";
        if (v && v !== p.name) {
          r = await setName(v);
          if (r === "needpw") { const pw = prompt("Password (needed to change your username):"); r = pw ? await setName(v, pw) : "same"; }
        }
        if (r === "taken") this.toast("Someone else is already called " + v + ".");
        else if (r === "short") this.toast("Names need at least 2 letters.");
        else if (r.startsWith("err:")) this.toast(r.slice(4));
        else if (r === "ok") this.toast("Username changed to " + v + ".");
        e.target.value = profile().name;
      } });
    this.topbar.innerHTML = "";
    // one player card: you, your racket, then your currencies
    const ib = (ic, t, title, id) => h("button", { class: "ibtn " + id, title, onclick: () => { sfx.ui(); this.toggleMenu(id); } }, ...icon2(ic, t), h("span", {}, title));
    this.topbar.append(h("div", { class: "quick" }, ib("custom", "t_brush", "Customize", "customize"), ib("book", "t_bolt", "Techniques", "techs"), ib("help", "t_help", "How to play", "howto"), ib("gear", "t_gear", "Settings", "controls")));
    // Patch notes (patchnotes.js): opens as a pop-up, red dot until the newest entry was seen
    const ul = h("button", { class: "ibtn", title: "Patch notes · Patch " + updVersion(), onclick: () => { sfx.ui(); openUpdateLog(() => ul.querySelector(".newdot")?.remove()); } }, ...icon2("log", "t_log"), h("span", {}, "Patch notes"));
    if (powersUnseen()) this.topbar.querySelector(".ibtn.techs")?.append(h("span", { class: "newdot", title: "New racket powers" }));
    if (updUnseen()) ul.append(h("span", { class: "newdot", title: "New update" }));
    this.topbar.querySelector(".quick").prepend(ul);
    this.topbar.append(h("div", { class: "pcard" },
      h("div", { class: "me" }, racketIcon(r), h("div", {}, name, titleOf() ? h("div", { class: "ptitle" + titleCls(titleOf()), style: `--tc:${titleOf().color}` }, titleOf().name) : null, h("div", { class: "eqr" }, r.name, rarityBadge(r.rarity)))),
      h("div", { class: "wallet" },
        h("span", { class: "cur yen", title: "Yen Crystals" }, item("yen", 20), h("b", {}, p.yen.toLocaleString())),
        h("span", { class: "cur spin", title: "Spins" }, item("spin", 20), h("b", {}, p.spins)),
        h("span", { class: "cur lucky", title: "Lucky Spins" }, item("lucky", 20), h("b", {}, p.lucky)),
        h("span", { class: "cur daily", title: "Daily Spins" }, item("daily", 20), h("b", {}, p.dspins || 0)),
        h("span", { class: "cur scroll", title: "Technique Scrolls" }, item("scroll", 20), h("b", {}, p.scrolls || 0)))));
  }

  // title buttons toggle: pressing the button of the menu that's already open closes it (owner: like other games)
  toggleMenu(id) { if (this.menu && this.menuId === id) this.menu.close(); else this.openMenu(id); }
  openMenu(id, sub) {
    if (this.menu) this.menu.close();
    const L = this.lobby; if (!L) return;
    L.menuOpen = true; this.ui.classList.add("panel-open");
    let pn;
    if (id === "loadout") pn = openLoadout(this.ui, L, () => this.drawTopbar());
    else if (id === "summon") pn = openSummon(this.ui, L, () => this.drawTopbar());
    else if (id === "play") pn = openPlay(this.ui, (cfg) => { pn.close(); this.startMatch(cfg); }, [["Challenge", challengeTab((cfg) => { pn.close(); this.startMatch(cfg); })]]);
    else if (id === "friends") { pn = panel(this.ui, "Party", null, privateTab(this)); preloadBosses(); }   // online boss matches can't wait at the start
    else if (id === "players") pn = openPlayers(this.ui);
    else if (id === "replays") pn = panel(this.ui, "Clips", null, replaysBody(this));
    else if (id === "sim") pn = openSim(this.ui, (cfg) => { pn.close(); this.startMatch(cfg); }, () => this.drawTopbar(), sub);
    else if (id === "trade") pn = openTrade(this.ui, () => this.drawTopbar());
    else if (id === "pass") pn = openPass(this.ui, () => this.drawTopbar());
    else if (id === "events") pn = openEvents(this.ui, (cfg) => { pn.close(); this.startMatch(cfg); }, () => this.drawTopbar(), sub);
    else if (id === "howto") pn = panel(this.ui, "How to play", null, howTo());
    else if (id === "techs") pn = panel(this.ui, "Techniques & Awakenings", null, techGuide(sub));
    else if (id === "customize") pn = openCustomize(this.ui, L, () => {});
    else if (id === "controls") pn = panel(this.ui, "Settings", () => { this.input.capture = null; }, settings(this.input));
    pn.wrap.classList.add("panel-" + id, "fitpage");
    const c = pn.close;
    pn.close = () => { c(); L.menuOpen = false; this.ui.classList.remove("panel-open"); if (this.menu === pn) this.menu = null; };
    const xb = pn.wrap.querySelector(".x"); if (xb) xb.onclick = () => { sfx.ui(); pn.close(); };   // (Simulation has its own Back / Close)
    this.menu = pn; this.menuId = id;
  }

  // ---------------------------------------------------------------- matches
  botPlayers(size, level, myTeamBots, wall = false) {
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const tier = tierFor(level).rackets;
    const out = [];
    for (let i = 0; i < myTeamBots; i++) out.push({ id: "bt" + i, name: names.pop(), team: 0, racket: randomRacket(tier), kind: "bot", level, look: randomLook() });
    for (let i = 0; i < size; i++) out.push({ id: "bo" + i, name: wall ? (size > 1 ? `The Wall ${i + 1}` : "The Wall") : names.pop(), team: 1, racket: randomRacket(tier), kind: "bot", level, look: randomLook(), wall, mul: level >= 0.95 && !wall ? { ...NIGHTMARE_MUL } : undefined });
    return out;
  }
  // bosses (bosses.js): Adam Smasher, Higuruma, Hisoka, Gojo
  bossPlayer(id = "boss", bossId = "ironclad") { return bossPlayer(bossId, id); }

  startMatch(cfg) {
    // physics still loading (it loads after the title shows): start once it is in
    if (!this.RAPIER) { this.toast("Loading…"); this.physics.then(() => this.startMatch(cfg)); return null; }
    const p = profile();
    // a small chance that Ironclad crashes a casual match vs bots (with an entrance cutscene); "Play again" starts from the plain setup
    // (`rolled`: decided once, also when this call comes back after the boss models below have loaded)
    const base = cfg.base || cfg;
    if (cfg.rolled) { /* already decided */ }
    else if (cfg.type === "casual" && !cfg.boss && !cfg.players && !cfg.trial && !cfg.wall && !cfg.endless && cfg.sim?.mode !== "gate" && Math.random() < 0.04) { const live = BOSS_IDS.filter(bossLive); cfg = { ...cfg, boss: live[Math.floor(Math.random() * live.length)], bossSurprise: true, base, rolled: true }; }
    else cfg = { ...cfg, base, rolled: true };
    // boss models load per match now (not on the title screen: menu lag); offline matches wait for theirs (cached after the first time)
    const bodies = cfg.type === "online" ? null : bodyModelsFor(cfg.players, cfg);
    if (bodies) {
      if (this.loadingMatch) return null;
      this.loadingMatch = true; this.toast("Loading…");
      Promise.race([bodies, new Promise((r) => setTimeout(r, 20000))]).finally(() => { this.loadingMatch = false; this.startMatch(cfg); });
      return null;
    }
    this.pendingClip = null;
    this.clearUI(); this.lobby = null; this.menu = null; this.topbar = null; this.passBtn = null; this.eventsBtn = null; chatVisible(false);
    // in-game chat (press / to type); typing releases the game's held keys so your player stops
    chatInGame(true, { onTyping: (on) => { if (on) { this.input.keys.clear(); this.input.mouse.down = false; } } });
    // (Simulation modes may pick the racket / technique for this match: cfg.racket / cfg.skill; "" = no technique)
    const myRk = cfg.racket || p.equipped, mySk = cfg.skill != null ? cfg.skill : mySkill(p);   // (a technique Stand brings its own)
    const players = cfg.players || [{ id: "me", name: p.name, team: 0, racket: myRk, rank: (p.ranks || {})[myRk] || 0, skill: mySk, kind: "local", look: this.look(), trail: trailColor(), fv: (p.formVar || {})[mySk] | 0 },
      ...this.botPlayers(cfg.size, cfg.level, cfg.solo ? 0 : cfg.size - 1, !!cfg.wall)];
    if (cfg.boss && !cfg.players && !cfg.bosses) { const k = players.findIndex((q) => q.team === 1); players[k] = this.bossPlayer(players[k].id, cfg.boss); if (cfg.bossLevel != null) players[k].level = cfg.bossLevel; }   // bossLevel: a tougher brain (Court Trials)
    // Boss Brawl: every enemy seat is a boss (cfg.bosses)
    if (cfg.bosses && !cfg.players) cfg.bosses.forEach((b, i) => { const ks = players.map((q, j) => (q.team === 1 ? j : -1)).filter((j) => j >= 0); if (ks[i] != null) players[ks[i]] = this.bossPlayer(players[ks[i]].id, b); });
    if (!cfg.players) applyCfgMods(players, cfg);   // Virtual Crisis modifiers + Simulation buffs / boss scaling (modes.js)
    // Endless (owner): the bot is Mahoraga, its uploaded model ("mahoraga", dev.html → Boss models) at 2.2x like the bosses
    if (cfg.endless && !cfg.players) { const k = players.findIndex((q) => q.team === 1); if (k >= 0) players[k] = { ...players[k], name: "Mahoraga", model: "mahoraga", size: 2.2, hands: "sword", skill: "wheel", noAwaken: true }; }   // his own sword (part of the model), no racket
    if (cfg.foeName) { const f = players.find((q) => q.team === 1 && !q.boss); if (f) f.name = cfg.foeName; }   // Stardust Crusade fights (modes.js)
    needForMatch(players, cfg);   // uploaded transformation / weapon models this match may need start loading now (bossmodel.js)
    const names = cfg.names || (cfg.size === 1 ? [p.name, players[1].name] : ["Your team", "Rivals"]);
    const localTeam = players.find((q) => q.id === (cfg.localId || "me"))?.team || 0;
    const hud = new MatchHUD(this.ui, names, localTeam === 1);
    const m = new Match(this, {
      teamSize: cfg.size, localId: cfg.localId || "me", pointsToWin: cfg.points || (cfg.size === 1 ? 11 : 15), ui: hud, players,
      net: cfg.net, isHost: cfg.isHost, spectate: !!cfg.spectate, names, myName: p.name, pace: (cfg.net || cfg.level == null ? 1 : tierFor(cfg.level).pace) * (cfg.paceK || 1),   // Easy / Normal: the whole game is a bit slower
      bossIntro: !!cfg.boss || !!cfg.bosses, courtK: cfg.courtK || 1, oneRally: !!cfg.wall, endless: !!cfg.endless,
      timeLimit: cfg.timeLimit || 0, startScore: cfg.startScore, noMarker: !!cfg.noMarker, hawkEye: !!cfg.hawkEye, paceK: cfg.paceK,
      arena: cfg.arena, gravK: cfg.gravK,   // pass events (modes.js): force an arena ("cyber" / "moon"), scale the shuttle's gravity
      // the recording waits in memory for the end screen's "Save replay?" (No = dropped)
      onEnd: (r) => { this.pendingClip = !r.aborted && m.rec?.frames.length ? m.rec.pack(cfg, names).catch(() => null) : null; setTimeout(() => this.endScreen(r, cfg), cfg.endless ? 0 : 450); },   // owner: the result comes up quicker (was 1.2 s)
    });
    const d = m.dispose.bind(m); m.dispose = () => { hud.dispose(); d(); };
    this.matchCfg = cfg;
    hud.onMenu(() => this.quitMatch());
    // Endless: a clear way out (owner: "add a quit button to endless"); ends the run with its result screen
    if (cfg.endless) hud.root.append(h("button", { class: "endquit", onclick: (e) => { e.currentTarget.blur(); this.quitMatch(); } }, "End run"));
    this.setView(m);
    return m;
  }

  // leave a match early (menu key / HUD button): no rewards; online, this closes our connection like the end screen does
  quitMatch() {
    // Endless never ends by itself: leaving ends it with the normal result screen (score so far, rewards)
    if (this.matchCfg?.endless && this.view?.state && this.view.state !== "over" && this.view.state !== "intro") { this.view.endlessDone = true; this.view.finish(); return; }
    const cfg = this.matchCfg; this.matchCfg = null;
    if (this.view?.state) this.view.state = "over";
    cfg?.net?.close?.();
    this.goTitle();
    if (cfg?.trial) this.openMenu("events", "trials");
    else if (cfg?.sim) this.openMenu("sim", cfg.sim.mode);
  }

  // R twice in a match vs bots (match.requestRestart): the same setup again, no result screen / rewards for the one you left
  restartMatch() {
    const cfg = this.matchCfg; if (!cfg || cfg.net || cfg.type === "online" || cfg.spectate) return;
    if (this.view?.state) this.view.state = "over";
    this.restarting = true; this.startMatch(cfg.base || cfg);
    setTimeout(() => (this.restarting = false), 1500);
  }

  endScreen(r, cfg) {
    if (this.restarting) return;   // (the match you restarted out of ends without a result screen)
    // already back on the title (Endless: leaving finishes the run, its results come up over the menu): "Close" just shuts this card
    const onTitle = !!this.lobby && this.view === this.lobby;
    const won = r.won;
    this.input.setWantLock(false);   // owner: the result screen frees the mouse by itself (no Alt / Esc needed to click its buttons)
    if (cfg.spectate) return this.spectateEnd(r, cfg);
    const shardRes = [];
    if (!r.aborted) update((q) => {
      const st = q.stats; if (!cfg.wall) { st.matches++; if (won) st.wins++; } st.smashes += r.stats.smashes;   // The Wall can't be beaten: it never counts toward matches / win rate (owner)
      st.best = Math.max(st.best || 0, r.stats.longest); st.perfects = (st.perfects || 0) + (r.stats.perfects || 0); st.swerves = (st.swerves || 0) + (r.stats.swerves || 0);
      st.skills = (st.skills || 0) + (r.stats.skills || 0);
      if (cfg.wall) st.wallBest = Math.max(st.wallBest || 0, r.stats.longest || 0);
      if (cfg.endless) st.endlessBest = Math.max(st.endlessBest || 0, r.myPoints || 0);
      if (won && cfg.boss) {
        st.bossWins = (st.bossWins || 0) + 1; q.bossBeat = q.bossBeat || {};
        for (const b of cfg.bosses || [cfg.boss]) {
          const again = (q.bossBeat[b] || 0) > 0; q.bossBeat[b] = (q.bossBeat[b] || 0) + 1;
          const s = again && addShards(q, b); if (s) shardRes.push(s);   // refights: weapon shards toward a duplicate (Fuse)
        }
      }
      if (won && (cfg.level ?? 0) >= 0.95 && cfg.type !== "online") st.nightmareWins = (st.nightmareWins || 0) + 1;
    });
    const reward = matchRewards(r, cfg);
    // first win over a boss: its rewards (technique, weapon, Yen, scrolls) wait to be claimed (bossrewards.js; also Play → Bosses)
    let techWon = null, trialRes = null, wallRes = null;
    if (won && !r.aborted && cfg.boss && bossClaimable(cfg.boss)) {
      const btn = h("button", { class: "btn hot claimbtn", onclick: () => { sfx.ui(); claimBoss(cfg.boss, () => box.remove()); } }, "Claim rewards");
      const box = h("div", { class: "techwon firstclear", style: `--sk:${bossDef(cfg.boss).color}` }, h("div", {}, h("small", {}, "First clear!"), h("b", {}, bossDef(cfg.boss).name + " defeated"), h("span", { class: "muted" }, "Technique, weapon, Yen and scrolls")), btn);
      techWon = box;
    }
    if (cfg.wall && !r.aborted) wallRes = h("div", { class: "trialres" }, `Best: ${profile().stats.wallBest || 0} shots`);
    if (cfg.trial && TRIAL[cfg.trial]) {
      const t = recordTrial(cfg.trial, r);
      trialRes = h("div", { class: "trialres" }, `Court Trial · ${TRIAL[cfg.trial].name}`, h("span", { class: "tr-stars" }, starText(t.stars)),
        t.fresh ? h("div", { class: "muted", style: "font:700 13px 'RR Body'" }, `+${t.fresh} new star${t.fresh > 1 ? "s" : ""} (best ${starText(t.best)})`) : null);
    }
    const racketWon = shardRes.length ? h("div", { class: "shardres" }, ...shardRes.map((s) => shardCard(s))) : null;   // owner: make the drop noticeable
    const simRes = simResult(r, cfg);   // Simulation modes / Stamp Campaign / Virtual Crisis (modes.js)
    const clipBox = this.pendingClip ? this.clipPrompt() : null;
    chatVisible(true); chatInGame(false);
    this.ui.classList.add("ending");   // the match HUD fades out behind the result
    const stat = (label, v) => h("div", {}, h("span", {}, label), h("b", {}, String(v)));
    // Simulation matches: a "Challenge Complete" result (owner's WuWa reference): emblem, title band, item tiles, two white pills
    if (cfg.sim && !r.aborted) {
      const back = () => { this.goTitle(); this.openMenu("sim", cfg.sim.mode === "holo" ? "holo:" + cfg.sim.boss : cfg.sim.mode); };
      const run = ["gate", "end", "tower"].includes(cfg.sim.mode), list = [...(reward?.yen ? [{ yen: reward.yen }] : []), ...(simRes?.rewards || [])];
      const pill = (t, fn, sub) => h("div", { class: "we-act" }, h("button", { class: "wu-pill", onclick: () => { sfx.ui(); fn(); } }, t), sub ? h("small", {}, sub) : null);
      this.ui.append(h("div", { class: "screen end wuend" + (won ? "" : " fail") },
        h("div", { class: "we-emb" }), h("div", { class: "we-band" }, h("b", {}, won ? "Challenge Complete" : "Challenge Failed")), h("i", { class: "we-line" }),
        h("div", { class: "we-score" }, `${r.score[0]} – ${r.score[1]}`),
        list.length ? rewardTiles(list) : h("div", { class: "we-none" }, "No rewards this time"),
        simRes?.lines?.length ? h("div", { class: "we-lines" }, ...simRes.lines.map((t) => h("div", {}, t))) : null,
        racketWon, clipBox,
        // owner (2026-12-12): Back · Next · Again, left to right, on every Simulation result (Next replaced Exit)
        h("div", { class: "we-btns" }, pill("Back", back, "To the Simulation page"),
          simRes?.next ? pill("Next", () => this.startMatch(simRes.next), { holo: "Next hologram level", simu: "Next objective", moon: "Next leg", dust: "Next fight" }[cfg.sim.mode] || "Next challenge")
            : run && (cfg.sim.mode !== "tower" || towerLive()) && simLive(cfg.sim.mode) ? pill("Next", back, cfg.sim.mode === "tower" ? "Install chrome, then go up" : "Next stage of the run")
            // owner: Next only when there is a next level / objective / leg / floor in the same mode (never to another mode)
            : null,
          !run ? pill("Again", () => this.startMatch(cfg.base || cfg), "Same challenge again") : null)));
      return;
    }
    // Endless (Mahoraga): its own result card (owner: the shared one said "Defeat" / "Menu" after you had already chosen to leave)
    if (cfg.endless && !r.aborted) {
      const st = profile().stats, pts = r.myPoints || 0, best = st.endlessBest || 0;
      this.ui.append(h("div", { class: "screen dim end" },
        h("div", { class: "card endrun" },
          h("div", { class: "big" }, "Run over"),
          h("div", { class: "final" }, String(pts), h("small", {}, pts === 1 ? "point scored" : "points scored")),
          h("div", { class: "muted er-sub" }, pts >= best && pts > 0 ? "New best!" : `Best: ${best}`),
          h("div", { class: "endstats" }, stat("Score", `${r.score[0]} – ${r.score[1]}`), stat("Adaptations", r.adapts || 0), stat("Longest rally", r.stats.longest)),
          reward, clipBox,
          h("div", { class: "row" },
            h("button", { class: "btn start", onclick: (e) => { e.currentTarget.closest(".screen.end")?.remove(); this.startMatch(cfg.base || cfg); } }, "New run"),
            h("button", { class: "btn", onclick: (e) => { e.currentTarget.closest(".screen.end")?.remove(); if (!onTitle) this.goTitle(); } }, onTitle ? "Close" : "Menu")))));
      return;
    }
    this.ui.append(h("div", { class: "screen dim end" },
      h("div", { class: "card" },
        h("div", { class: "big " + (r.aborted ? "" : won ? "win" : "lose") }, r.aborted ? "Match ended" : cfg.wall ? "Rally over" : won ? "Victory" : "Defeat"),
        // The Wall: the score is always 0 – 1, so the rally length takes its place (owner)
        cfg.wall && !r.aborted ? h("div", { class: "final" }, String(r.stats.longest || 0), h("small", {}, "shot rally"))
          : h("div", { class: "final" }, `${r.score[0]} – ${r.score[1]}`),
        cfg.wall ? h("div", { class: "endstats" }, stat("Hits", r.stats.hits), stat("Time", (() => { const s = Math.floor(r.stats.wallT || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; })()), stat("Longest rally", r.stats.longest))
          : h("div", { class: "endstats" }, stat("Hits", r.stats.hits), stat("Smashes", r.stats.smashes), stat("Longest rally", r.stats.longest)),
        wallRes, reward, techWon, racketWon, trialRes, simRes, clipBox,
        cfg.type === "online" && !r.aborted ? rematchBox(this, cfg) : null,
        h("div", { class: "row" },
          cfg.sim && ["gate", "end"].includes(cfg.sim.mode) ? h("button", { class: "btn start", onclick: () => { this.goTitle(); this.openMenu("sim", cfg.sim.mode); } }, "Continue run")
            : cfg.sim ? h("button", { class: "btn hot", onclick: () => { this.goTitle(); this.openMenu("sim", cfg.sim.mode); } }, "Back to Simulation")
            : cfg.type === "casual" ? h("button", { class: "btn start", onclick: () => this.startMatch(cfg.base || cfg) }, "Play again") : null,
          // a Court Trial goes back to the Trials list (Events page), not the bare title screen
          onTitle ? h("button", { class: "btn", onclick: (e) => e.currentTarget.closest(".screen.end")?.remove() }, "Close")
            : h("button", { class: "btn", onclick: () => { cfg.net?.close?.(); this.goTitle(); if (cfg.trial) this.openMenu("events", "trials"); } }, cfg.trial ? "Back to Trials" : "Menu")))));
  }

  // end screen: keep this match as a replay? Save uploads it (unposted, Replays → My replays); No throws it away
  clipPrompt() {
    const pending = this.pendingClip;
    const msg = h("span", {}, "Save this match as a clip?");
    const yes = h("button", { class: "btn sm hot", onclick: async () => {
      sfx.ui(); yes.disabled = no.disabled = true; msg.textContent = "Saving…";
      try {
        const rec = await pending; if (!rec) throw new Error("Nothing was recorded");
        await saveClip(rec); this.pendingClip = null; markMineNew();   // red dot on Social / Clips until you look
        msg.textContent = "Saved! Find it in Clips → My clips."; yes.remove(); no.remove();
      } catch (e) { msg.textContent = e.message; yes.disabled = no.disabled = false; }
    } }, "Save clip");
    const no = h("button", { class: "btn sm", onclick: () => { sfx.ui(); this.pendingClip = null; box.remove(); } }, "No");
    const box = h("div", { class: "clipask" }, msg, h("div", { class: "row" }, yes, no));
    return box;
  }

  // play a saved replay (replay.js): a Match whose players are puppets fed from the recording
  async watchReplay(id, view = "video") {
    const clip = typeof id === "object" ? id : await loadClip(id);
    await this.physics; needForMatch(clip.players || [], {});   // (an unpacked clip object plays without the relay: tests)
    // body models (bosses, the Founding Titan's wall titans, Mahoraga) must be in BEFORE the Match is built, like startMatch does,
    // or the clip falls back to the built-in stand-ins
    const bodies = bodyModelsFor(clip.players || [], { endless: clip.endless });
    if (bodies) { this.toast("Loading…"); await Promise.race([bodies, new Promise((r) => setTimeout(r, 20000))]); }
    this.menu?.close();
    this.clearUI(); this.lobby = null; this.menu = null; this.topbar = null; this.passBtn = null; this.eventsBtn = null; this.pendingClip = null; chatVisible(false);
    const hud = new MatchHUD(this.ui, clip.names, false);
    const m = new Match(this, {
      teamSize: clip.size, localId: null, pointsToWin: clip.points, ui: hud, players: clip.players.map((pd) => ({ ...pd, kind: "remote" })),
      spectate: true, names: clip.names, myName: profile().name, pace: 1, bossIntro: false, courtK: clip.courtK || 1, oneRally: !!clip.oneRally, arena: clip.arena, endless: !!clip.endless,
      replay: { clip, view }, onEnd: () => {},
    });
    const d = m.dispose.bind(m); m.dispose = () => { hud.dispose(); d(); };
    this.matchCfg = null;
    hud.onMenu(() => this.goTitle());
    this.setView(m);
    this.ui.append(replayBar(m, () => this.goTitle()));
    return m;
  }

  // spectators get no rewards: just the result, and they follow the host into a rematch
  spectateEnd(r, cfg) {
    chatVisible(true); chatInGame(false);
    this.ui.classList.add("ending");
    const names = cfg.names || ["Left", "Right"];
    const title = r.aborted ? "Match ended" : r.winner != null ? `${names[r.winner]} win${names[r.winner].endsWith("s") ? "" : "s"}` : "Match over";
    this.ui.append(h("div", { class: "screen dim end" },
      h("div", { class: "card" },
        h("div", { class: "big" }, title),
        h("div", { class: "final" }, `${r.score[0]} – ${r.score[1]}`),
        h("div", { class: "muted" }, "You were spectating."),
        !r.aborted ? rematchBox(this, cfg) : null,
        h("div", { class: "row" }, h("button", { class: "btn", onclick: () => { cfg.net?.close?.(); this.goTitle(); } }, "Menu")))));
  }
}

// Arasaka Tower: is a run still going (the end screen offers "Next floor")?
const towerLive = () => !!profile().sim?.tower?.run;
const simLive = (mode) => !!profile().sim?.[mode]?.run;   // gate / end / tower: the run goes on

// WebGL could not start: after a GPU crash Chrome blocks 3D for a site for a few minutes. Say so, and retry by itself.
function gpuBlocked() {
  document.getElementById("loading")?.classList.add("done");
  document.body.append(h("div", { class: "gpulost" }, h("b", {}, "3D graphics are paused"),
    h("span", {}, "Your browser turned off 3D for this page after a graphics crash. It usually comes back within a few minutes (restarting the browser fixes it at once). Retrying every 20 seconds…"),
    h("button", { class: "btn", onclick: () => location.reload() }, "Retry now")));
  setTimeout(() => location.reload(), 20000);
}

// bottom-left title buttons: icon only (default) or icon + name (Settings → Button labels)
function applyBarLabels() { document.documentElement.classList.toggle("bar-labels", !!profile().settings.barLabels); }
applyBarLabels();

// game settings (saved in profile.settings), in tabs (owner): Graphics / Camera / Controls / Interface / Racing / Account
const SET_TABS = [["graphics", "Graphics"], ["camera", "Camera"], ["controls", "Controls"], ["interface", "Interface"], ["racing", "Racing"], ["account", "Account"]];
let setTab = "graphics";
function settings(input) {
  const box = h("div", { class: "col", style: "gap:8px" });
  const draw = () => {
    input.capture = null;   // leaving the Controls tab mid-rebind
    if (!SET_TABS.some(([id]) => id === setTab) || (setTab === "account" && !acct())) setTab = "graphics";
    const cur = profile().settings.camera === "first" ? "first" : "third";
    box.innerHTML = "";
    const seg = h("div", { class: "seg" }, ...[["Third person", "third"], ["First person", "first"]].map(([n, v]) =>
      h("button", { class: cur === v ? "on" : "", onclick: () => { update((q) => (q.settings.camera = v)); sfx.ui(); draw(); } }, n)));
    const g = gfx();
    const toggle = (key, on, label, text) => h("div", { class: "col", style: "gap:6px;margin-top:10px" }, h("div", { class: "lbl" }, label),
      h("div", { class: "seg" }, ...[["Off", false], ["On", true]].map(([n, v]) => h("button", { class: on === v ? "on" : "", onclick: () => {
        update((q) => (q.settings[key] = v)); sfx.ui(); window.__game?.setView?.(window.__game.view); draw(); } }, n))),
      h("div", { class: "muted", style: "font-size:13px" }, text));
    const tabs = h("div", { class: "seg settabs" }, ...SET_TABS.filter(([id]) => id !== "account" || acct()).map(([id, n]) =>
      h("button", { class: setTab === id ? "on" : "", onclick: () => { setTab = id; sfx.ui(); draw(); } }, n)));
    const page = {
      graphics: () => [
        toggle("potato", g.potato, "Ultra low (for weak Chromebooks)", "The lightest the game can run: half resolution, no outlines, no sky / clouds / scenery, almost no particles, drawn at 30 frames a second. Includes Performance mode and Low graphics. Applies fully after a reload."),
        toggle("perf", g.perf, "Performance mode", "Renders at a lower resolution with no post-processing and no anti-aliasing (applies fully after a reload). Use it if the game stutters."),
        toggle("lowFx", g.low, "Low graphics & VFX", "No glow (bloom) or shadows, about a third of the particles in hits, techniques, domains and the sky.")],
      camera: () => [h("div", { class: "lbl" }, "Camera view"), seg,
        h("div", { class: "muted", style: "font-size:13px" }, cur === "first" ? "You see the court through your own eyes; look up and down to aim deep or short." : "The camera follows behind your player (mouse wheel zooms).")],
      controls: () => [controls(input)],
      interface: () => [
      h("div", { class: "lbl" }, "Button labels"),
      h("div", { class: "seg" }, ...[["Off", false], ["On", true]].map(([n, v]) => h("button", {
        class: !!profile().settings.barLabels === v ? "on" : "", onclick: () => { update((q) => (q.settings.barLabels = v)); applyBarLabels(); sfx.ui(); draw(); } }, n))),
      h("div", { class: "muted", style: "font-size:13px" }, "Shows the names (Pass, Events, Summon, Loadout, Social) under the icons on the bottom-left buttons of the title screen."),
      h("div", { class: "lbl", style: "margin-top:10px" }, "Technique icons"),
      h("div", { class: "seg" }, ...[["Illustrated", "art"], ["Classic", "line"]].map(([n, v]) => h("button", {
        class: (profile().settings.techIcons === "line" ? "line" : "art") === v ? "on" : "", onclick: () => { update((q) => (q.settings.techIcons = v)); sfx.ui(); draw(); } }, n))),
      h("div", { class: "muted", style: "font-size:13px" }, "Illustrated shows what each technique is (the fruit, the implant, the blade); Classic uses the simple line symbols.")],
      racing: () => {
        const R = raceSet(), set = (o) => { setRaceSet(o); sfx.ui(); draw(); };
        const pick = (k, list) => h("div", { class: "seg" }, ...list.map(([n, v]) => h("button", { class: R[k] === v ? "on" : "", onclick: () => set({ [k]: v }) }, n)));
        const vol = (k, n) => h("label", { class: "racevol" }, h("span", {}, n), h("input", { type: "range", min: 0, max: 100, value: Math.round(R[k] * 100), oninput: (e) => setRaceSet({ [k]: e.target.value / 100 }) }));
        return [h("div", { class: "lbl" }, "Race graphics"), pick("gfx", [["Low", 0], ["Medium", 1], ["High", 2]]), h("div", { class: "muted", style: "font-size:13px" }, "Low has no shadows, less scenery and a shorter view. High draws further and sharper. Applies to the next race."),
          h("div", { class: "lbl", style: "margin-top:10px" }, "Screen shake and flashes"), pick("calm", [["Full", false], ["Reduced", true]]),
          h("div", { class: "lbl", style: "margin-top:10px" }, "Race volume"), vol("sfx", "Effects"), vol("music", "Music"), vol("crowd", "Crowd")];
      },
      account: () => [accountBox(draw)],
    }[setTab]();
    box.append(tabs, ...page.filter(Boolean));
  };
  draw();
  return box;
}

// account: who you are logged in as, save now, change password, log out
function accountBox(redraw) {
  const a = acct(); if (!a) return null;
  const note = h("div", { class: "muted", style: "font-size:13px" },
    a.err ? "Last save failed: " + a.err : a.at ? "Last saved " + new Date(a.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + ". Progress saves to your account automatically." : "Saving…");
  const say = (t) => (note.textContent = t);
  return h("div", { class: "col", style: "gap:8px;margin-top:14px" },
    h("div", { class: "lbl" }, "Account"), h("div", {}, "Logged in as ", h("b", {}, a.u)), note,
    h("div", { class: "seg" },
      h("button", { onclick: async () => { say("Saving…"); const ok = await sync(true); sfx.ui(); redraw(); if (!ok) say("Couldn't save. Try again later."); } }, "Save now"),
      h("button", { onclick: async () => {
        const o = prompt("Current password:"); if (!o) return;
        const n = prompt("New password (at least 6 characters):"); if (!n) return;
        if (prompt("Type the new password again:") !== n) return say("They didn't match.");
        say("Working…"); try { await changePassword(o, n); say("Password changed."); } catch (e) { say(e.message); }
      } }, "Change password"),
      h("button", { onclick: () => { if (confirm("Log out? You'll need your password to get back in.")) logOut(); } }, "Log out")));
}

// rebind screen: click a key box, then press any key or mouse button (Esc cancels)
function controls(input) {
  const grid = h("div", { class: "binds" });
  let waiting = null;
  const draw = () => {
    grid.innerHTML = "";
    const b = binds();
    for (const [a, label] of ACTIONS) {
      const cap = h("button", { class: "keycap" + (waiting === a ? " wait" : "") }, waiting === a ? "PRESS A KEY…" : keyName(b[a]));
      cap.onclick = (e) => { e.stopPropagation(); sfx.ui(); listen(a); };
      grid.append(h("span", {}, label), cap);
    }
  };
  const listen = (a) => {
    waiting = a; draw();
    // wait a moment so the click that opened this doesn't bind itself
    setTimeout(() => {
      input.capture = (code) => {
        input.capture = null; waiting = null;
        if (code !== "Escape") { if (setBind(a, code) === false) window.__game?.toast("Ctrl can't be used: Ctrl + W closes the tab."); else sfx.ui(); }
        draw();
      };
    }, 60);
  };
  draw();
  return h("div", { class: "col", style: "gap:12px" },
    h("div", { class: "muted" }, "Click a box, then press a key or mouse button. Esc cancels. Taken keys swap."),
    grid,
    h("div", { class: "row", style: "justify-content:flex-start" }, h("button", { class: "btn", onclick: () => { resetBinds(); sfx.ui(); draw(); } }, "Reset to defaults")),
    h("div", { class: "muted", style: "font-size:12px" }, "Mouse look and wheel zoom are fixed."));
}

function howTo() {
  const k = (keys, text) => h("div", { class: "howrow" }, h("span", { class: "keycap" }, keys), h("span", {}, text));
  const b = binds(), n = keyName;
  return h("div", { class: "col", style: "gap:10px" },
    h("div", { class: "lbl" }, "Controls (change them under Settings on the title screen)"),
    k([b.forward, b.left, b.back, b.right].map(n).join(" "), "Move (relative to the camera)"), k(n(b.jump), "Jump"),
    k(n(b.swing), "Swing — tap to hit, hold to charge a power swing (it swings by itself when the shuttle reaches you)"),
    k(n(b.dash), "Dash — a bit farther in mid-air"), k(n(b.skill), "Use your equipped skill (Loadout → Techniques)"), k(n(b.awaken), "Awakening, when its bar is full (title screen → Techniques lists them all)"), k("MOUSE", "Look around — the crosshair aims; the ring on the far court is where your shot lands"),
    k("HOLD " + n(b.cursor), "Free your mouse cursor (let go to lock the camera again)"), k("WHEEL", "Zoom in / out"),
    h("div", { class: "lbl", style: "margin-top:8px" }, "Tips"),
    h("ul", { class: "notes" },
      h("li", {}, "Stand near the middle of your half so you can reach anything."),
      h("li", {}, "The white circle on the ground is right under the shuttle."),
      h("li", {}, "Dash to get to the shuttle in time."),
      h("li", {}, "Jump and charge a power swing on high shuttles for a SMASH."),
      h("li", {}, "Tap-swing short to the net for a soft drop shot."),
      h("li", {}, "In 2v2 / 3v3, spread out with your team to cover the whole court."),
      h("li", {}, "Rarer rackets have better stats; Spin bends the shuttle in mid-air.")),
    h("div", { class: "lbl", style: "margin-top:8px" }, "Credits"),
    h("ul", { class: "notes" }, ...CREDITS.map((c) => h("li", {}, c))));
}

// the approval gate comes first (gate.js): nothing else loads until this device is approved; then the ban check (ban.js)
// then, with an account, the newest save from the relay (another device may have saved since this one last ran)
loadFlags();
gateBoot().then(banGate).then(() => Promise.race([pull(), new Promise((r) => setTimeout(r, 5000))])).then(() => {
  applyBarLabels();   // the pulled save may carry a different setting
  // JoJo pass: on now if its season started (before the Game reads techniques / rackets), else it switches itself on at JOJO_START
  bootJojo(() => { g.toast("The JoJo's Bizarre Adventure Rally Pass has started! Open the Pass."); g.drawTopbar?.(); });
  const g = new Game();
  // boss models (shipped + uploaded); boss portraits (portrait.js) are drawn only once they are in
  setFormIds(Object.keys(AWAKEN_FORMS));   // awakening transformations (aw_<technique>.glb in local-bosses/ while developing)
  // (started once the title is up so they don't compete with the core models; forms / weapons load per match: needForMatch)
  g.ready.then(() => { const o = takeReopen(); if (o && g.lobby) g.openMenu(...o); setTimeout(preloadLazy, 3000); });   // (lazy.js: deploys must not break open tabs)
  g.ready.then(() => preloadBossModel()).catch(() => {}).finally(() => setPortraitRenderer(g.renderer));
  // a save from another device replaced this one mid-session: show it (in a match: after it ends)
  onRemoteProfile(() => { applyBarLabels(); g.toast("Loaded newer progress saved on another device."); if (g.lobby) g.goTitle(); });
  g.start();
});
