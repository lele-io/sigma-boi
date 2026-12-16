// Custom Ironclad model: a .glb the owner uploads on dev.html (relay /bmodel). Preloaded at boot; when it's there, Ironclad's
// avatar is hidden and this model stands in for it (the racket stays on his hand).
//   - rigged with the game's skeleton (bones named like avatar.glb's "Rig": Hips, Spine, Chest, Neck, Head, ArmL/R, ForearmL/R,
//     HandL/R, LegL/R, ShinL/R, FootL/R): it animates, every bone copies Ironclad's pose each frame
//   - anything else: it moves, turns and jumps with him as one piece
// Scaled to the avatar's height (1.62 m, then ×1.7 like the default Ironclad), feet on the floor, facing +Z.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { RELAY_URL } from "./net.js";
import { toonRamp } from "./assets.js";
import { SKILL } from "./skills.js";
import { STAND_MODEL_IDS } from "./jojo/data.js";

// Per boss id. Shipped files in public/models (FILES: only freely licensed models, credited in CREDITS below and in CLAUDE.md);
// everything else is uploaded by the owner on dev.html (relay /bmodel/<id>, index /bmodels: models ripped from games never go
// in the repo). In `npm run dev` the gitignored local-bosses/<id>.glb files win, so they can be tried before uploading.
// "dio_stand" = The World, DIO's stand (attachStand).
const models = {};
const FILES = { hisoka: "boss_hisoka.glb", frieza: "boss_frieza.glb" };
const LOCAL = ["mahoraga", "kumacy", "ironclad", "higuruma", "hisoka", "sukuna", "aizen", "frieza", "madara", "dio", "dio_stand", "akaza", "whitebeard", "shigaraki", "founder", "wall_titan"];
// awakening forms tried in dev from local-bosses/aw_<technique id>.glb (filled by setFormIds, main.js passes the AWAKEN keys)
let AW_LOCAL = [];
// FORM_VARIANTS: techniques with several transformation looks ("aw_hollow", "aw_hollow_2", ...): the player picks one in Loadout
export const FORM_VARIANTS = [];   // (owner, 2026-12-06: Perona keeps only her look 2, now aw_hollow; the picker code stays for later)
export const setFormIds = (ids) => { AW_LOCAL = [...ids.map(formId), ...ids.map((k) => "aww_" + k), ...FORM_VARIANTS.flatMap((k) => [2, 3, 4, 5].map((n) => formId(k) + "_" + n)), "awt_quickhack", "perona_ghost", "kumacy", ...SWORD_IDS, ...AB_MODELS]; };
export const CREDITS = ["Hisoka model: \"Hisoka HxH\" by CriticalMammal (sketchfab.com/CriticalMammal), CC BY 4.0, rigged for the game",
  "Frieza model: \"Frieza\" by ChrisLee (sketchfab.com/chrisleeX), CC BY 4.0, rigged for the game",
  "Murakumogiri (Whitebeard's bisento): from \"One Piece - WhiteBeard\" by VorLucky (sketchfab.com/bladeeee), CC BY 4.0",
  "Founding Titan: \"Eren Founding Titan\" by self-study (Sketchfab), CC BY 4.0, reduced for the game",
  "Schwarzschild Throne galaxy: \"Our Milky Way galaxy\" by aditya299792 (Sketchfab), CC BY 4.0, point cloud reduced to 120k stars",
  "Awakening weapons: \"Zenitsu's Katana - demon slayer\" by htetwaiphyo5328, \"Attack on titan Odm Blade\" by AyazMousavi, \"Gryphon\" by DuduOliveira (Sketchfab), CC BY 4.0"];
// (animation clips ride on the wrapper's userData.clips: the lion's walk / pounce, Mikasa's flight - abmodels.js plays them)
const loadGlb = async (buf) => { const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf, ""); const w = prepare(g.scene); w.userData.clips = g.animations || []; return w; };
// Load speed (owner, 2026-12-06): the relay holds ~50 uploaded models (bosses + every awakening form / weapon) and boot used to
// download and parse ALL of them. Now boss models still preload in the background once the title is up (portraits, boss
// matches), but forms (aw_ / aww_ / awt_ / perona_ghost) only load when a match has a player with that technique (needForMatch).
// `src` = every model that can be loaded (id -> url); `models` = the ones that are in.
const src = new Map(), loading = new Map();
const isForm = (id) => /^(aw[wt]?|ab|sbr)_/.test(id) || id === "perona_ghost" || id === "kumacy";
const formIdsOf = (k) => [formId(k), ...(FORM_VARIANTS.includes(k) ? [2, 3, 4, 5].map((n) => formId(k) + "_" + n) : [])];
// a model that lives at a known url (extra pages register theirs before a match asks for it)
export const registerModel = (id, url) => { if (!src.has(id) && !models[id]) src.set(id, url); };
export function needModel(id) {
  if (models[id]) return Promise.resolve(models[id]);
  const url = src.get(id); if (!url) return Promise.resolve(null);
  if (!loading.has(id)) loading.set(id, fetch(url).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); })
    .then(loadGlb).then((m) => (models[id] = m)).catch((e) => { console.warn("model not loaded", id, e); return null; }));
  return loading.get(id);
}
// every model a match with these players may need: their techniques' transformations (+ looks 2..5), weapons, a boss
// technique's boss model, extras (Lucy's tablet, Perona's ghosts, DIO's stand, the Founder's wall titans)
// ab_*: awakening ability helpers (abmodels.js): Salamander's lion, Mikasa (both looks: the owner picks one), Susanoo, Killua's yo-yo
export const AB_MODELS = ["ab_lion", "ab_mikasa", "ab_susanoo", "ab_yoyo"];
const EXTRA = { quickhack: ["awt_quickhack"], hollow: ["perona_ghost", "kumacy"], asura: ["aww_asura_l", "aww_asura_m"],
  flame: ["ab_lion"], titan: ["ab_mikasa"], susanoo: ["ab_susanoo"], bolt: ["ab_yoyo"] }, BOSS_EXTRA = { dio: ["dio_stand"], founder: ["wall_titan"] };
export function needForMatch(players, cfg = {}) {
  const ids = new Set();
  const tech = (k) => { if (!k) return; for (const id of formIdsOf(k)) ids.add(id); ids.add("aww_" + k); for (const e of EXTRA[k] || []) ids.add(e); if (SKILL[k]?.boss) ids.add(SKILL[k].boss); };
  const boss = (b) => { if (!b) return; ids.add(b); for (const e of BOSS_EXTRA[b] || []) ids.add(e); };
  for (const q of players || []) { tech(q.skill); for (const k of q.omni || []) tech(k); boss(q.boss); if (q.model) ids.add(q.model); }
  boss(cfg.boss); for (const b of cfg.bosses || []) boss(b);
  for (const id of ids) needModel(id);
}
// Steel Ball Run horses + riders (src/sbr/models.js parses them itself: no 1.62 m fit)
export const SBR_MODEL_IDS = ["sbr_valkyrie", "sbr_slowdancer", "sbr_gyro", "sbr_johnny"];
export const modelUrl = (id) => indexIn.then(() => src.get(id) || null);
let indexDone, indexReady = false; const indexIn = new Promise((r) => (indexDone = r));   // the list of uploaded models is known
export async function preloadBossModel() {
  try { await loadIndex(); } finally { indexReady = true; indexDone(); }
}
async function loadIndex() {
  for (const [id, f] of Object.entries(FILES)) src.set(id, import.meta.env.BASE_URL + "models/" + f);
  const local = new Set();
  if (import.meta.env.DEV) {
    await Promise.all([...LOCAL, ...AW_LOCAL].map((id) => fetch("/local-bosses/" + id + ".glb").then((r) => {
      if (!r.ok || !(r.headers.get("content-type") || "").includes("gltf") && !(r.headers.get("content-type") || "").includes("octet")) return;
      return r.arrayBuffer().then(loadGlb).then((m) => { models[id] = m; local.add(id); });
    }).catch(() => {})));
  }
  let idx = null;
  try { const r = await fetch(RELAY_URL + "/bmodels", { cache: "no-store" }); if (r.ok) idx = await r.json(); } catch (e) { /* old relay: Ironclad only */ }
  if (!idx) {
    try { const r = await fetch(RELAY_URL + "/bmodel?info", { cache: "no-store" }); if (r.ok) idx = { ironclad: (await r.json()).at }; } catch (e) { idx = {}; }
  }
  for (const [id, at] of Object.entries(idx || {})) if (!local.has(id) && at) src.set(id, RELAY_URL + "/bmodel" + (id === "ironclad" ? "" : "/" + id) + "?v=" + at);   // ?v: cached for good
  // JoJo Stands (jojo/stands.js loads them when a match has one): in npm run dev the local-bosses/stand_*.glb files win, unparsed until needed
  if (import.meta.env.DEV) for (const id of [...STAND_MODEL_IDS, ...SBR_MODEL_IDS]) src.set(id, "/local-bosses/" + id + ".glb");
  // (owner: "the menu page is laggy"): boss models are NOT downloaded / parsed while the title is up any more (a dozen multi-MB
  // models decoded on the menu). A match waits for the ones it needs (`bodyModelsFor`, main.startMatch), portraits load their
  // boss on demand (portrait.js), and Party preloads them all (`preloadBosses`) since an online match can't wait at its start.
}
// every boss model, two at a time (Party: an online match starts for everyone at once, so they should be in before it does)
let bossQueue = null;
export function preloadBosses() {
  if (bossQueue) return bossQueue;
  return (bossQueue = indexIn.then(() => { const queue = [...src.keys()].filter((id) => !isForm(id) && !models[id]); return Promise.all([0, 1].map(async () => { while (queue.length) await needModel(queue.shift()); })); }));
}
// the body models (bosses, Mahoraga, DIO's stand, the wall titans) a match with these players needs before it starts;
// null when they are all in (or not uploaded), else a promise that settles once they are
export function bodyModelsFor(players, cfg = {}) {
  if (!indexReady) return indexIn.then(() => bodyModelsFor(players, cfg));   // Play pressed before the list came in
  const ids = new Set(), boss = (b) => { if (!b) return; ids.add(b); for (const e of BOSS_EXTRA[b] || []) ids.add(e); };
  for (const q of players || []) { boss(q.boss); if (q.model) ids.add(q.model); }
  boss(cfg.boss); for (const b of cfg.bosses || []) boss(b);
  if (cfg.endless) ids.add("mahoraga");
  const need = [...ids].filter((id) => !models[id] && src.has(id));
  return need.length ? Promise.all(need.map(needModel)) : null;
}
export const hasBossModel = (id = "ironclad") => !!models[id];
// a standalone copy of an uploaded model (the Founding Titan's "wall_titan" walkers, titans.js); null if there is none
export const bossModelClone = (id) => { if (!models[id]) return null; const c = cloneSkinned(models[id]); c.userData.clips = models[id].userData.clips; return c; };

function prepare(scene) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3());
  const k = size.y > 1e-4 ? 1.62 / size.y : 1;
  const wrap = new THREE.Group(); wrap.name = "CustomBoss";
  scene.scale.multiplyScalar(k);
  const c = box.getCenter(new THREE.Vector3());
  scene.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  wrap.add(scene);
  // toon look like everything else (keeps the model's colors and textures)
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    const conv = (m) => new THREE.MeshToonMaterial({ name: m.name, color: m.color ? m.color.clone() : new THREE.Color("#fff"), map: m.map || null, gradientMap: toonRamp(),
      emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0), emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity ?? 1,
      transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0, side: m.side });
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return wrap;
}

// put the model on a player (Ironclad); returns { sync() } to call after the pose each frame, or null.
// Retargeting: the model's skeleton may have other rest axes / rest pose (T-pose, 3ds Max Biped, ...). Each matched bone takes
// the source bone's rotation change from ITS rest pose, in avatar space, after first turning the model's rest bone so it points
// the same way as the game's (so a T-posed model follows an A-posed rig). Unmatched bones ride along with their parents.
const BONES = ["Hips", "Spine", "Chest", "Neck", "Head", "ArmL", "ForearmL", "HandL", "ArmR", "ForearmR", "HandR", "LegL", "ShinL", "FootL", "LegR", "ShinR", "FootR"];
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
// opts.still: bone names that keep the game's rest pose instead of following (DIO stands with his arms down: his stand swings)
export function attachBossModel(player, id = "ironclad", opts = {}) {
  const model = models[id];
  if (!model) return null;
  const av = player.avatar, keep = new Set();
  player.racketObj?.traverse((o) => keep.add(o));
  av.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && !keep.has(o)) o.visible = false; });
  const m = cloneSkinned(model);
  av.add(m);
  return retarget(player, m, opts, true);
}

// awakening transformation (owner's ask): a model uploaded as "aw_<technique id>" (dev.html → Boss models, or local-bosses/ in dev)
// replaces the player's avatar while that technique is awakened. attachForm puts it on and remembers what it hid; detach() undoes it.
export const formId = (skill) => "aw_" + skill;
// every transformation look loaded for a technique (variant 0 = "aw_<id>", then "aw_<id>_2" ...)
// looks that exist (loaded or loadable: the Loadout picker shows them before a match has loaded them)
export const formVariants = (skill) => formIdsOf(skill).filter((id) => models[id] || src.has(id));
// the model a player turns into: their chosen look, else (owner) a boss technique turns you into that boss (its uploaded model)
export function formFor(skill, v = 0, bossOf = null) {
  const ids = formVariants(skill);
  if (ids.length) { const id = ids[Math.max(0, Math.min(v | 0, ids.length - 1))]; if (models[id]) return id; needModel(id); needModel("aww_" + skill); return null; }   // not in yet: load it, a later frame tries again
  if (bossOf && !models[bossOf]) needModel(bossOf);
  return bossOf && models[bossOf] ? bossOf : null;
}
// Zoro's Three Sword Style (owner: "make him use swords instead of rackets"): Enma in the right hand (the racket's place),
// Sandai Kitetsu in the left, Wado Ichimonji held in the mouth. Shown for the Asura technique and while transformed.
const SWORD_IDS = ["aww_asura", "aww_asura_l", "aww_asura_m"];
const swordOf = (id) => { if (!models[id]) { needModel(id); return null; }
  const inner = cloneSkinned(models[id]); inner.children[0].position.set(0, 0, 0); inner.children[0].scale.setScalar(1);
  const g = new THREE.Group(); g.add(inner); return g; };
// root: the avatar or a form model (bones named like the Rig); hides the racket meshes while they're out. Returns { sync(), detach() }
export function attachSwords(player, root, withRight = true) {
  const r = player.racketObj, handR = root.getObjectByName("HandR"), handL = root.getObjectByName("HandL"), head = root.getObjectByName("Head");
  const R = withRight && handR ? swordOf("aww_asura") : null, L = handL ? swordOf("aww_asura_l") : null, M = head ? swordOf("aww_asura_m") : null;
  if (!R && !L && !M) return null;
  const hid = [];
  if (R) { r?.traverse((o) => { if (o.isMesh && o.visible) { hid.push(o); o.visible = false; } }); R.rotation.set(-Math.PI / 2, 0, 0); R.translateY(-0.09); handR.add(R); }
  if (L) { L.rotation.set(-Math.PI / 2, 0, 0); L.translateY(-0.09); handL.add(L); }
  // in the mouth: blade out to his left, grip between the teeth (bone space: +Y up the head, +Z forward, +X = his left)
  if (M) { M.rotation.set(0, 0, -Math.PI / 2); head.add(M); }
  const ws = new THREE.Vector3(), ws2 = new THREE.Vector3();
  return {
    sync() {
      // 1 m swords whatever the bone's world scale (form models are scaled by prepare + the avatar)
      for (const [w, b] of [[R, handR], [L, handL], [M, head]]) if (w) { b.getWorldScale(ws); player.avatar.getWorldScale(ws2); w.scale.setScalar(ws2.y / ws.y); }
      if (M) { const k = M.scale.x; M.position.set(-0.2 * k, 0.05 * k, 0.17 * k); }
    },
    detach() { for (const w of [R, L, M]) w?.parent?.remove(w); for (const o of hid) o.visible = true; },
  };
}
// The character's signature weapon ("aww_<technique id>", exported by boss_prep.bm_weapon in real metres: pommel at the origin,
// blade up +Y) replaces the racket's look while transformed; the racket stays (hidden) for the hit maths.
export function attachForm(player, id, weaponId) {
  if (!models[id]) return null;
  const shown = [], racketPos = player.racketObj?.position.clone();
  player.avatar.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && o.visible) shown.push(o); });
  const R = attachBossModel(player, id);
  if (!R) return null;
  let wpn = null; const hid = [];
  const r = player.racketObj;
  const sw = weaponId === "aww_asura" ? attachSwords(player, R.obj, false) : null;
  if (sw) { r?.traverse((o) => { if (o.isMesh && o.visible) { hid.push(o); o.visible = false; } }); }
  if (weaponId && models[weaponId] && r && player.hand && !r.userData.keepInForm) {   // (Lucy's Monowire stays: keepInForm)
    const inner = cloneSkinned(models[weaponId]);
    inner.children[0].position.set(0, 0, 0); inner.children[0].scale.setScalar(1);   // undo prepare(): keep the file's metres + pivot
    wpn = new THREE.Group(); wpn.add(inner);
    // held like a sword: the grip crosses the fist, blade up (same as the katana / bisento mounts), gripped 9 cm up the handle
    wpn.rotation.set(-Math.PI / 2, 0, 0); wpn.position.set(0, 0.02, 0); wpn.translateY(-0.09);
    wpn.userData.base = wpn.position.clone();
    r.traverse((o) => { if (o.isMesh && o.visible) { hid.push(o); o.visible = false; } });
    player.hand.add(wpn);
  }
  const rb = r?.userData.base || new THREE.Vector3();
  return {
    obj: R.obj,
    sync() {
      R.sync(); sw?.sync();
      // follow the racket's offset to the model's hand (retarget moves the racket there)
      if (wpn && player.racketObj) wpn.position.copy(wpn.userData.base).add(player.racketObj.position).sub(rb);
    },
    detach() {
      R.obj.parent?.remove(R.obj);
      for (const o of shown) o.visible = true;
      if (wpn) wpn.parent?.remove(wpn); sw?.detach();
      for (const o of hid) o.visible = true;
      if (racketPos && player.racketObj) player.racketObj.position.copy(racketPos);
    },
  };
}

// DIO's stand: The World floats behind his shoulder and copies the swing pose; while he swings it lunges out in front of him
// and throws the punch (racket contact point), with a fast rush jitter while charging. Returns { obj, sync(dt) } or null.
export function attachStand(player, id) {
  const model = models[id];
  if (!model) return null;
  const av = player.avatar, m = cloneSkinned(model);
  m.scale.multiplyScalar(1.12);
  m.traverse((o) => { if (o.isMesh) { o.castShadow = false; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const x of ms) { x.emissive = new THREE.Color("#ffcf40"); x.emissiveIntensity = 0.25; } } });
  av.add(m);
  const R = retarget(player, m, {}, false);
  if (!R.rigged) { av.remove(m); return null; }
  const tgt = new THREE.Vector3();
  let t = 0, out = 0;
  return {
    obj: m,
    sync(dt) {
      t += dt;
      const st = player.swing?.st, hitting = st === "charge" || st === "swing";
      out += ((hitting ? 1 : 0) - out) * Math.min(1, (hitting ? 16 : 5) * dt);
      const rush = st === "charge" ? Math.sin(t * 70) * 0.06 : 0;
      tgt.set(-0.42 + 0.3 * out, 0.15 - 0.05 * out + Math.sin(t * 2.2) * 0.04 * (1 - out), -0.45 + (0.95 + rush) * out);
      m.position.copy(tgt);
      R.sync();
    },
  };
}

function retarget(player, m, opts, moveRacket) {
  const av = player.avatar, still = new Set(opts.still || []);
  av.updateMatrixWorld(true);
  // the avatar's own bones (not the ones of a custom model / stand also parented to it)
  const src = {}, walk = (o) => { if (o.name === "CustomBoss") return; if (o.isBone) src[o.name] = o; for (const c of o.children) walk(c); };
  walk(av);
  const avQi = () => av.getWorldQuaternion(new THREE.Quaternion()).invert();
  const rel = (o, inv) => inv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
  const pos = (o) => av.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const inv0 = avQi(), dst = {};
  m.traverse((o) => { if (o.isBone && src[o.name] && BONES.includes(o.name)) dst[o.name] = o; });
  const names = Object.keys(dst), rigged = names.length >= 6;
  if (!rigged) return { obj: m, rigged, sync() {} };
  // rest data (the avatar is still in its rest pose here)
  const info = new Map();
  const firstChild = (b, map) => { let f = null; b.traverse((o) => { if (!f && o !== b && o.isBone && map[o.name] && BONES.includes(o.name)) f = o; }); return f; };
  for (const n of names) {
    const s = src[n], d = dst[n], sq0 = rel(s, inv0), dq0 = rel(d, inv0);
    const sc = firstChild(s, dst), dc = sc && dst[sc.name];
    let fix = new THREE.Quaternion();
    if (sc && dc && n !== "Hips") {
      const sd = pos(sc).sub(pos(s)).normalize(), dd = pos(dc).sub(pos(d)).normalize();
      if (sd.lengthSq() > 0.5 && dd.lengthSq() > 0.5) fix.setFromUnitVectors(dd, sd);
    }
    info.set(d, { s, sq0i: sq0.invert(), base: fix.multiply(dq0), still: still.has(n) });
  }
  // the model's static (non-bone) parents never move relative to the avatar
  const bones = []; m.traverse((o) => { if (o.isBone) bones.push(o); });
  const staticRel = new Map(); for (const b of bones) if (!b.parent.isBone) staticRel.set(b.parent, rel(b.parent, inv0));
  const cur = new Map();
  // the racket goes to the model's right hand (keeps the game hand's angle)
  const hand = player.hand, mHand = dst.HandR, rBase = new THREE.Vector3(0, 0.02, 0);
  return {
    obj: m, rigged,
    sync() {
      av.updateMatrixWorld(true);
      const inv = avQi();
      for (const b of bones) {
        const pq = b.parent.isBone ? cur.get(b.parent) : staticRel.get(b.parent);
        const I = info.get(b);
        if (I) {
          if (I.still) _q.copy(I.base);                                        // keeps the game's rest pose
          else _q.copy(rel(I.s, inv)).multiply(I.sq0i).multiply(I.base);       // world target
          b.quaternion.copy(_q2.copy(pq).invert().multiply(_q));
          cur.set(b, _q.clone());
        } else cur.set(b, pq.clone().multiply(b.quaternion));
      }
      if (moveRacket && mHand && hand && player.racketObj) {
        m.updateMatrixWorld(true);
        player.racketObj.position.copy(player.racketObj.userData.base || rBase).add(hand.worldToLocal(mHand.getWorldPosition(_v)));
      }
    },
  };
}
