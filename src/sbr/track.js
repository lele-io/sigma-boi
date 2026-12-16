// The course of a stage as numbers: samples every ~2 m (position, direction, width, bank, surface), the land around it as a height grid, the
// racing line with corner speeds for the rivals, shortcuts, ramps. No drawing here (world.js draws it); physics and AI read it.
import * as THREE from "three";
import { STAGES } from "./stages.js";

export const SIZE = 1320, HALF = SIZE / 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = seed | 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
export const fbm = (x, y, o = 4) => { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; };
// ground of the racing surface: k = top speed kept, grip = how well the horse turns, snd = hoof sound. OFF = speed kept beside the track.
export const SURF = { dirt: { k: 1, grip: 1, snd: "dirt" }, sand: { k: 0.985, grip: 0.95, snd: "sand" }, grass: { k: 0.98, grip: 1, snd: "grass" }, snow: { k: 0.98, grip: 0.88, snd: "snow" },
  ice: { k: 1.02, grip: 0.7, snd: "ice" }, wood: { k: 1.01, grip: 1, snd: "wood" }, cobble: { k: 1, grip: 1.02, snd: "cobble" } };
const OFF = { sand: 0.6, grass: 0.68, dirt: 0.66, rock: 0.55, snow: 0.55, wheat: 0.64 };
export const inU = (u, a, b) => (a <= b ? u >= a && u <= b : u >= a || u <= b);
const _p = {};

export class Track {
  constructor(i) {
    const S = this.S = STAGES[i]; this.i = i;
    const curve = new THREE.CatmullRomCurve3(S.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), true, "centripetal"); curve.arcLengthDivisions = 1600;
    const L = this.L = curve.getLength(), n = this.n = Math.round(L / 2), ds = this.ds = L / n, F = () => new Float32Array(n);
    Object.assign(this, { x: F(), z: F(), y: F(), tx: F(), tz: F(), w: F(), bank: F(), curv: F(), line: F(), surf: new Array(n), bridge: new Uint8Array(n) });
    const K = S.pts.length, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let j = 0; j < n; j++) {
      const t = curve.getUtoTmapping(j / n), p = curve.getPoint(t), f = t * K, k = Math.floor(f) % K, g = f - Math.floor(f), P = (o) => S.pts[(k + o + K) % K];
      this.x[j] = p.x; this.z[j] = p.z; this.y[j] = cr(P(-1)[2], P(0)[2], P(1)[2], P(2)[2], g); this.w[j] = P(0)[3] + (P(1)[3] - P(0)[3]) * g;
      const u = j / n; this.surf[j] = "dirt"; for (const [a, b, s] of S.surf) if (inU(u, a, b)) this.surf[j] = s;
      for (const [a, b] of S.bridges || []) if (inU(u, a, b)) this.bridge[j] = 1;
    }
    for (let j = 0; j < n; j++) { const a = (j + n - 1) % n, b = (j + 1) % n, dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], d = Math.hypot(dx, dz); this.tx[j] = dx / d; this.tz[j] = dz / d; }
    this.smooth(this.y, 6, 3);
    // rolling crests and dips on top of the drawn heights (not in town, on bridges or on ice)
    for (let j = 0; j < n; j++) { const s = j * ds, f = /cobble|ice|wood/.test(this.surf[j]) ? 0 : 1; this.y[j] += f * (Math.sin(s / 17 + i) * 0.35 + Math.sin(s / 43 + i * 2) * 0.9); }
    this.smooth(this.y, 3, 2);
    // the right-hand side of the direction of travel is (-tz, tx); curv > 0 = turns right
    for (let j = 0; j < n; j++) { const a = (j + n - 3) % n, b = (j + 3) % n; this.curv[j] = (this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b]) / (6 * ds); }
    this.smooth(this.curv, 3, 2);
    for (let j = 0; j < n; j++) this.bank[j] = this.bridge[j] || /cobble|ice/.test(this.surf[j]) ? 0 : clamp(-this.curv[j] * 7, -0.17, 0.17);   // corners lean inwards
    this.smooth(this.bank, 6, 2);
    this.ramps = (S.ramps || []).map(([u, d, w]) => {   // snapped to the straightest spot within 45 m, so nobody lands in a wall
      const r = Math.round(45 / ds), j0 = Math.round(u * n); let best = 1e9, bj = j0;
      for (let k = -r; k <= r; k += 2) { let c = Math.abs(k) * 0.00002; for (let q = 0; q < 18; q++) c += Math.abs(this.curv[(j0 + k + q + n) % n]); if (c < best) { best = c; bj = j0 + k; } }
      return { s: ((bj + n) % n) * ds, d, w, len: 11, h: 2.3 };
    });
    this.cuts = (S.cuts || []).map((c) => this.buildCut(c));
    this.goal = S.goal; this.racingLine(); this.buildLand();
  }
  smooth(a, r, times) { const n = this.n; for (let t = 0; t < times; t++) { const c = a.slice(); for (let j = 0; j < n; j++) { let s = 0; for (let k = -r; k <= r; k++) s += c[(j + k + n) % n]; a[j] = s / (2 * r + 1); } } }
  // a point beside the track: s metres along, d metres to the right
  at(s, d = 0, out = {}) {
    const n = this.n, f = ((s / this.ds) % n + n) % n, j = Math.floor(f) % n, k = (j + 1) % n, t = f - Math.floor(f), m = (a) => a[j] + (a[k] - a[j]) * t, tx = m(this.tx), tz = m(this.tz);
    out.x = m(this.x) - tz * d; out.z = m(this.z) + tx * d; out.y = m(this.y) + m(this.bank) * d; out.tx = tx; out.tz = tz; out.w = m(this.w); out.j = j; return out;
  }
  buildCut(c) {
    const A = this.at(c.a * this.L), B = this.at(c.b * this.L), p = [[A.x, A.z], ...c.mid, [B.x, B.z]], P = [];
    const cv = new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(q[0], 0, q[1])), false, "centripetal"), len = cv.getLength(), m = Math.round(len / 3);
    for (let i = 0; i <= m; i++) { const v = cv.getPointAt(i / m), t = cv.getTangentAt(i / m), k = i / m; P.push({ x: v.x, z: v.z, tx: t.x, tz: t.z, y: A.y + (B.y - A.y) * k + Math.sin(k * Math.PI * 3) * 0.8 }); }
    const xs = P.map((q) => q.x), zs = P.map((q) => q.z), box = [Math.min(...xs) - 12, Math.max(...xs) + 12, Math.min(...zs) - 12, Math.max(...zs) + 12];
    return { ...c, s0: c.a * this.L, s1: c.b * this.L, P, len, w: 4, box };
  }
  // elastic-band racing line: every point slides towards the middle of its neighbours, kept inside the track; then each corner's curvature on it
  racingLine() {
    const n = this.n, o = this.line, st = 4, X = (j, d) => this.x[j] - this.tz[j] * d, Z = (j, d) => this.z[j] + this.tx[j] * d;
    for (let it = 0; it < 260; it++) for (let j = 0; j < n; j++) {
      const a = (j + n - st) % n, b = (j + st) % n, mx = (X(a, o[a]) + X(b, o[b])) / 2, mz = (Z(a, o[a]) + Z(b, o[b])) / 2, want = (mx - this.x[j]) * -this.tz[j] + (mz - this.z[j]) * this.tx[j], lim = this.w[j] - 2.6;
      o[j] += (clamp(want, -lim, lim) - o[j]) * 0.5;
    }
    const cv = this.lineCurv = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const a = (j + n - 4) % n, b = (j + 4) % n, x0 = X(a, o[a]), z0 = Z(a, o[a]), x1 = X(j, o[j]), z1 = Z(j, o[j]), x2 = X(b, o[b]), z2 = Z(b, o[b]), d = Math.atan2(z2 - z1, x2 - x1) - Math.atan2(z1 - z0, x1 - x0);
      cv[j] = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / Math.max(1, Math.hypot(x1 - x0, z1 - z0));
    }
    this.smooth(cv, 2, 1);
  }
  // corner speeds for a top speed (rate = turn rate a horse manages there), with the braking distance worked backwards
  speeds(top, rate, brake) {
    const n = this.n, v = new Float32Array(n);
    for (let j = 0; j < n; j++) v[j] = Math.min(top * 1.35, rate * SURF[this.surf[j]].grip / Math.max(0.0001, this.lineCurv[j]));
    for (let t = 0; t < 2; t++) for (let j = n - 1; j >= 0; j--) { const b = v[(j + 1) % n]; v[j] = Math.min(v[j], Math.sqrt(b * b + 2 * brake * this.ds)); }
    return v;
  }
  // nearest place on the track; hint = last sample index (searches around it, far off = the whole course)
  nearest(x, z, hint = -1) {
    const n = this.n; let best = 1e9, bj = 0;
    const scan = (a, b) => { for (let k = a; k <= b; k++) { const j = (k + n) % n, d = (this.x[j] - x) ** 2 + (this.z[j] - z) ** 2; if (d < best) { best = d; bj = j; } } };
    if (hint >= 0) { scan(hint - 30, hint + 30); if (best > 3600) scan(0, n - 1); } else scan(0, n - 1);
    const dx = x - this.x[bj], dz = z - this.z[bj], al = clamp(dx * this.tx[bj] + dz * this.tz[bj], -this.ds, this.ds);
    return { j: bj, s: ((bj * this.ds + al) + this.L) % this.L, d: dx * -this.tz[bj] + dz * this.tx[bj], dist: Math.sqrt(best) };
  }
  // the shortcut under (x, z), if any. No check against the nearest track sample: a shortcut that passes close to another stretch of the course
  // (Michigan) used to stop counting there and kill the rider for being "out", again after every respawn (owner 2026-12-16: infinite death loop)
  nearCut(x, z, s, r2 = 64) {
    for (const c of this.cuts) { const B = c.box; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; const q = this.cutAt(c, x, z); if (q.dist * q.dist < r2) return q; }
    return null;
  }
  cutAt(c, x, z) { let best = 1e9, bi = 0; c.P.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bi = i; } }); return { c, i: bi, k: bi / (c.P.length - 1), dist: Math.sqrt(best) }; }
  // ---- the land: heights on a 3 m grid. Near the track it follows the track (slightly sunk under it: the track is its own mesh), further out
  // noise + the stage's own shape; `mods` raise walls / cut cliffs beside the track
  buildLand() {
    const S = this.S, G = this.G = 441, C = this.C = SIZE / (G - 1), N = G * G, el = new Float32Array(N), wt = new Float32Array(N), nd = new Float32Array(N).fill(1e9), nj = new Int32Array(N).fill(-1), sd = new Float32Array(N), H = this.H = new Float32Array(N);
    for (let j = 0; j < this.n; j++) {
      const x = this.x[j], z = this.z[j], y = this.y[j], Rr = 92, r = Math.ceil(Rr / C), ci = Math.round((x + HALF) / C), cj = Math.round((z + HALF) / C);
      for (let b = Math.max(0, cj - r); b <= Math.min(G - 1, cj + r); b++) for (let a = Math.max(0, ci - r); a <= Math.min(G - 1, ci + r); a++) {
        const k = b * G + a, px = a * C - HALF - x, pz = b * C - HALF - z, d2 = px * px + pz * pz; if (d2 > Rr * Rr) continue;
        const lat = px * -this.tz[j] + pz * this.tx[j], w = 1 / (d2 * d2 + 40); if (d2 < nd[k]) { nd[k] = d2; nj[k] = j; sd[k] = lat; }
        el[k] += (y + this.bank[j] * clamp(lat, -14, 14)) * w; wt[k] += w;
      }
    }
    const f = S.freq;
    for (let b = 0; b < G; b++) for (let a = 0; a < G; a++) {
      const k = b * G + a, x = a * C - HALF, z = b * C - HALF; let nat = (fbm(x * f + 31 * this.i, z * f + 7, 5) - 0.42) * S.amp * 2.4;
      if (S.ridge) { const r = 1 - Math.abs(2 * fbm(x * f * 0.8 + 50, z * f * 0.8, 4) - 1); nat += (r * r - 0.4) * S.amp * 1.5; }
      const has = wt[k] > 0, e = has ? el[k] / wt[k] : 0, d = has ? Math.sqrt(nd[k]) : 99, j = nj[k], u = j / this.n;
      nat = has ? (e + nat * sm(10, 90, d) * 0.8) * (1 - sm(38, 90, d)) + (nat + 6) * sm(38, 90, d) : nat + 6;
      if (S.shape) nat = S.shape(nat, x, z);
      let h = nat;
      if (has) {
        const w = this.w[j], dd = Math.max(d, Math.abs(sd[k]));
        if (!this.bridge[j]) {
          h = e + (nat - e) * sm(w + 5, w + 34, dd);
          for (const m of S.mods) {
            if (!inU(u, m.u[0], m.u[1]) || (m.side && Math.sign(sd[k]) !== m.side)) continue;
            const fade = sm(0, 0.018, Math.min(u - m.u[0], m.u[1] - u)); h += m.h * fade * sm(w + m.at, w + m.at + m.run, dd) * (m.h > 0 ? 0.75 + 0.5 * noise(x * 0.05, z * 0.05) : 1);
          }
          if (dd < w + 3) h -= 0.3;
        } else {   // under a bridge: the land meets the deck at both ends and stays well below it in between
          const g = sm(3, 22, this.bridgeEnd(u) * this.L), lo = Math.min(nat, e - 7);
          h = dd < w + 14 ? (e - 0.5) * (1 - g) + lo * g : nat;
        }
      }
      H[k] = h;
    }
    // shortcuts: a narrow path pressed into the land (cutD = distance to the nearest one, for the ground paint)
    const cd = this.cutD = new Float32Array(N).fill(99);
    const cells = (p, r, fn) => { const ci = Math.round((p.x + HALF) / C), cj = Math.round((p.z + HALF) / C); for (let b = cj - r; b <= cj + r; b++) for (let a = ci - r; a <= ci + r; a++) { const k = b * G + a; if (H[k] !== undefined) fn(k, Math.hypot(a * C - HALF - p.x, b * C - HALF - p.z)); } };
    for (const c of this.cuts) for (const p of c.P) cells(p, 5, (k, d) => {
      cd[k] = Math.min(cd[k], d); const j = nj[k], dt = j >= 0 ? Math.sqrt(nd[k]) : 99;
      if (d < 12) H[k] += (p.y - H[k]) * 0.34 * (1 - sm(4, 12, d)) * (j < 0 ? 1 : sm(this.w[j] + 2, this.w[j] + 9, dt));
    });
    this.nd = nd.map((v) => Math.sqrt(v)); this.nj = nj; this.sd = sd;
    for (const c of this.cuts) for (const p of c.P) p.y = this.land(p.x, p.z);
  }
  bridgeEnd(u) { for (const [a, b] of this.S.bridges || []) if (inU(u, a, b)) return Math.min(Math.abs(u - a), Math.abs(b - u)); return 0; }
  land(x, z) {
    const G = this.G, f = clamp((x + HALF) / this.C, 0, G - 1.001), g = clamp((z + HALF) / this.C, 0, G - 1.001), a = Math.floor(f), b = Math.floor(g), u = f - a, v = g - b, H = this.H, k = b * G + a;
    // same diagonal as the drawn triangles
    return u + v < 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + G] - H[k]) * v : H[k + G + 1] + (H[k + G] - H[k + G + 1]) * (1 - u) + (H[k + 1] - H[k + G + 1]) * (1 - v);
  }
  // height the hooves stand on; N = nearest()
  height(x, z, N) {
    const l = this.land(x, z), e = Math.abs(N.d) - this.w[N.j]; if (e > 2.5) return l;
    const y = this.at(N.s, N.d, _p).y - (e > 0 ? e * 0.16 : 0) + this.rampAt(N.s, N.d);
    return this.bridge[N.j] ? (e > 0.6 ? l : y) : Math.max(l, y);
  }
  rampAt(s, d) { for (const r of this.ramps) { const a = (s - r.s + this.L) % this.L; if (a < r.len && Math.abs(d - r.d) < r.w) { const k = a / r.len; return r.h * k * k * (1.6 - 0.6 * k); } } return 0; }
  surface(x, z, N) {
    const e = Math.abs(N.d) - this.w[N.j]; if (e < 1) return { name: this.surf[N.j], ...SURF[this.surf[N.j]], off: 0 };
    const c = this.nearCut(x, z, N.s); if (c && c.dist < 5.5) return { name: "dirt", k: 0.86, grip: 0.95, snd: /snow/.test(this.S.tex[0]) ? "snow" : "dirt", off: 1, cut: c };
    if (this.S.ice && this.land(x, z) < 1.2) return { name: "ice", k: 0.8, grip: 0.6, snd: "ice", off: 1 };
    const t = this.S.tex[0]; return { name: t, k: OFF[t] || 0.62, grip: 0.9, snd: /snow|sand/.test(t) ? t : "grass", off: 1 };
  }
}
