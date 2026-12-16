// Which Event Horizon convene plays (screens.js reveal). "cine" = horizoncine.js (Singularity), "mosaic" = horizonmosaic.js (Silver Palace style).
// The old first convene (convene.js playHorizonConvene) never plays any more (owner 2026-12-15: "remove the entire old event horizon
// cutscene"), not on low graphics settings and not as a fallback. convene.js stays only because HzStage builds on HorizonConvene's name card.
// If the models fail to load twice, this resolves false and screens.js shows the normal reveal card instead.
// localStorage "rallyriot.hz" = "mosaic" picks the other new one on one device (for comparing them).
import { lazy } from "./lazy.js";
import { h } from "./ui.js";
export const HZ_VERSION = "cine";

export async function playHorizon(opts) {
  const v = localStorage.getItem("rallyriot.hz") === "mosaic" ? "mosaic" : HZ_VERSION;
  const black = h("div", { class: "hzc" }); document.body.append(black);   // it opens on black anyway: the models load behind it
  for (let tries = 0; tries < 2; tries++) {
    try {
      const K = v === "mosaic" ? (await lazy("hzMosaic")).HorizonMosaic : (await lazy("hzCine")).HorizonCine; await K.load();
      return await new Promise((res) => { new K({ ...opts, onDone: () => { opts?.onDone?.(); res(true); } }); black.remove(); });
    } catch (e) { console.warn("Event Horizon convene", e); }
  }
  black.remove(); document.querySelectorAll(".hzc").forEach((x) => x.remove());
  return false;
}
