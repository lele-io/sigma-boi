// Which Event Horizon convene plays (screens.js reveal). "cine" = horizoncine.js (Singularity), "mosaic" = horizonmosaic.js (Silver Palace style),
// "classic" = convene.js, the first one, which also covers weak graphics settings and a failed download. The owner picks: change HZ_VERSION.
// localStorage "rallyriot.hz" overrides it on one device (for comparing them).
import { h } from "./ui.js";
import { playHorizonConvene } from "./convene.js";
import { profile } from "./save.js";
import { cupiLive } from "./release.js";
export const HZ_VERSION = "cine";

export async function playHorizon(opts) {
  const s = profile().settings || {}, v = localStorage.getItem("rallyriot.hz") || HZ_VERSION;
  if (!cupiLive() || v === "classic" || s.potato || s.perf || s.lowFx) return playHorizonConvene(opts);
  const black = h("div", { class: "hzc" }); document.body.append(black);   // it opens on black anyway: the models load behind it
  try {
    const K = v === "mosaic" ? (await import("./horizonmosaic.js")).HorizonMosaic : (await import("./horizoncine.js")).HorizonCine; await K.load();
    return await new Promise((res) => { new K({ ...opts, onDone: () => { opts?.onDone?.(); res(); } }); black.remove(); });
  } catch (e) { console.warn("Event Horizon convene", e); black.remove(); document.querySelectorAll(".hzc").forEach((x) => x.remove()); return playHorizonConvene(opts); }
}
