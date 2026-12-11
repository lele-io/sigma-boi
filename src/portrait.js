// Boss portraits (owner: the Simulation boss tiles should show the boss itself, not its technique glyph). Each boss is built
// once off-screen the same way the match builds it (avatar from its look + armor + scale, or its real model when one is loaded),
// lit like a character card (warm key, rim light in the boss color) and rendered by the game's own renderer into a render target.
// The pixels become a PNG data URL, cached per boss. bossPic() returns an element right away: the technique glyph until the
// portrait is ready, then the picture.
import * as THREE from "three";
import { makeAvatar } from "./assets.js";
import { armorUp } from "./skillfx.js";
import { attachBossModel, needModel } from "./bossmodel.js";
import { Rig, poseAthlete } from "./anim.js";
import { BOSSES } from "./bosses.js";
import { normalizeLook } from "./looks.js";
import { skillGlyph } from "./skills.js";
import { h } from "./ui.js";

let R = null, ready;
const rendererIn = new Promise((r) => (ready = r));
export const setPortraitRenderer = (r) => { R = r; ready(); };
const cache = new Map(), waiting = new Map();
const W = 384, H = 480;

function build(id) {
  const B = BOSSES[id] || {}, g = new THREE.Group();
  const av = makeAvatar(normalizeLook(B.look), new THREE.Color(B.color || "#ff4d6d"));
  if (B.armor) armorUp(av);
  g.add(av);
  // standing pose (arms down, like the title-screen avatar), and the real model follows it the way it does in a match
  const rig = new Rig(av), stub = { avatar: av, rig, hand: av.getObjectByName("HandR"), racketObj: null };
  const real = attachBossModel(stub, id, { still: B.still });
  if (real?.obj) g.userData.real = real.obj;
  poseAthlete(rig, { run: 0, phase: 0, air: false, dash: false, swing: "idle", charge: 0, armA: -0.55 });
  av.updateMatrixWorld(true);
  real?.sync?.(0);
  return g;
}

function render(id) {
  const B = BOSSES[id] || {};
  const scene = new THREE.Scene(), fig = build(id);
  scene.add(fig);
  scene.add(new THREE.HemisphereLight("#fff4e6", "#2a2238", 1.6));
  const key = new THREE.DirectionalLight("#fff0dc", 2.6); key.position.set(2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(B.color || "#9fd0ff", 3.2); rim.position.set(-3, 2, -3); scene.add(rim);
  fig.updateMatrixWorld(true);
  // frame on what is visible (the hidden base avatar must not count), posed (skinned) bounds: head at the top, down to mid-thigh,
  // centred on the visible model's own Head bone when it has one (a tail or a cape would pull a box centre off the body)
  const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  fig.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && shown(o) && !o.userData.outline) { tmp.setFromObject(o, true); if (!tmp.isEmpty()) box.union(tmp); } });
  if (box.isEmpty()) box.setFromObject(fig);
  const bc = box.getCenter(new THREE.Vector3()), hgt = box.max.y - box.min.y;
  let hb = null; (fig.userData.real || fig).traverse((o) => { if (!hb && o.isBone && /head/i.test(o.name) && shown(o.parent || o)) hb = o; });
  const hp = hb ? hb.getWorldPosition(new THREE.Vector3()) : bc;
  const top = box.max.y + hgt * 0.03, bottom = box.max.y - hgt * 0.6, mid = (top + bottom) / 2, span = top - bottom;
  const c = new THREE.Vector3((hp.x + bc.x) / 2, mid, (hp.z + bc.z) / 2);   // between the head and the body: hunched or tailed models stay in frame
  const cam = new THREE.PerspectiveCamera(28, W / H, 0.05, 100);
  const dist = (span * 0.56) / Math.tan(THREE.MathUtils.degToRad(14));
  cam.position.set(c.x + dist * 0.3, mid + span * 0.02, c.z + dist * 0.95); cam.lookAt(c.x, mid, c.z);
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevT = R.getRenderTarget(), prevC = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha(), prevSh = R.shadowMap.enabled;
  R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, cam);
  const px = new Uint8Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, px);
  R.setRenderTarget(prevT); R.setClearColor(prevC, prevA); R.shadowMap.enabled = prevSh;
  rt.dispose();
  scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); } });
  // flip rows (GL reads bottom-up) into a canvas
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL("image/png");
}

// the portrait as a data URL; waits for the renderer and loads this boss's model (bossmodel needModel), then draws on the next animation frame (between game frames)
export function bossPortrait(id) {
  if (cache.has(id)) return Promise.resolve(cache.get(id));
  if (waiting.has(id)) return waiting.get(id);
  const p = rendererIn.then(() => needModel(id)).then(() => new Promise((res) => requestAnimationFrame(() => {
    let url = null;
    try { if (R) url = render(id); } catch (e) { console.warn("portrait", id, e); }
    if (url) cache.set(id, url);
    waiting.delete(id); res(url);
  })));
  waiting.set(id, p);
  return p;
}

// an element for a boss tile: glyph first, swapped for the portrait when it is ready
export function bossPic(id, size = 56, cls = "") {
  const B = BOSSES[id] || {};
  const el = h("div", { class: "bpic " + cls, style: `--bc:${B.color || "#fff"}` });
  const glyph = skillGlyph(B.skill || "splitter", size);
  if (cache.has(id)) { el.append(h("img", { src: cache.get(id), alt: B.name || "" })); return el; }
  el.append(glyph);
  bossPortrait(id).then((url) => { if (!url) return; el.innerHTML = ""; el.append(h("img", { src: url, alt: B.name || "" })); });
  return el;
}
