// Public party list (Play with Friends → Active parties). One Durable Object "__parties__" keeps the list in its storage:
//   GET  /parties                          -> {parties:[{code, host, size, players, specs, status, score, at}]}
//   POST /parties {code, host, size, players, specs, status, score, dv, t}   (the host re-posts every ~15 s while public)
//   POST /parties {code, dv, t, gone:true}  -> removes it (host left, or switched the party to private)
// Entries expire after TTL without a refresh, so a crashed host's party disappears on its own. Private parties are never
// posted, so they never show up here (they're still joinable by code).
import { DurableObject } from "cloudflare:workers";

const TTL = 40000, MAX = 200, CODE_RE = /^[A-Z0-9]{5}$/;
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").slice(0, n);

export class Parties extends DurableObject {
  // stored (not just in memory): an idle Durable Object gets evicted between requests and would forget the list
  async all() {
    const now = Date.now(), out = [], dead = [];
    for (const [k, v] of await this.ctx.storage.list({ prefix: "p:" })) (now - v.at > TTL ? dead.push(k) : out.push(v));
    if (dead.length) await this.ctx.storage.delete(dead);
    return out;
  }
  async fetch(req) {
    if (req.method === "POST") {
      let b; try { b = await req.json(); } catch (e) { return Response.json({ error: "bad json" }, { status: 400 }); }
      const code = String(b?.code || "");
      if (!CODE_RE.test(code)) return Response.json({ error: "bad code" }, { status: 400 });
      if (b.gone) { await this.ctx.storage.delete("p:" + code); return Response.json({ ok: true }); }
      if (!(await this.ctx.storage.get("p:" + code)) && (await this.all()).length >= MAX) return Response.json({ error: "full" }, { status: 429 });
      const st = b.status === "playing" ? "playing" : "lobby";
      await this.ctx.storage.put("p:" + code, {
        code, host: clean(b.host, 20) || "Player", size: Math.max(1, Math.min(3, +b.size || 1)),
        players: Math.max(0, Math.min(6, +b.players || 0)), specs: Math.max(0, Math.min(24, +b.specs || 0)), status: st,
        score: Array.isArray(b.score) ? [+b.score[0] || 0, +b.score[1] || 0] : null, at: Date.now(),
      });
      return Response.json({ ok: true });
    }
    const parties = (await this.all()).sort((a, b) => (a.status === b.status ? b.at - a.at : a.status === "lobby" ? -1 : 1));
    return Response.json({ parties });
  }
}

export async function partiesRoute(req, env, parts, json, admit) {
  if (parts[0] !== "parties") return null;
  if (req.method === "POST") {
    let j = null; try { j = await req.clone().json(); } catch (e) {}
    if (!(await admit(String(j?.dv || ""), String(j?.t || "")))) return json({ error: "locked" }, 403);
  }
  const res = await env.PARTIES.get(env.PARTIES.idFromName("__parties__")).fetch(req);
  return json(await res.json(), res.status);
}
