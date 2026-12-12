// Rally Riot relay — Cloudflare Worker + Durable Object, same pattern as cupidium-relay:
//   GET /ws/<room>?me=<id>   WebSocket room (hibernates when idle). Messages are JSON {to:"*"|id, ...};
//                            "*" (or no `to`) goes to everyone else in the room, an id goes to that member.
// Extras for the game:
//   - On connect the newcomer gets {k:"hello", members:[ids]} and the others get {k:"join", id}; on close {k:"leave", id}.
//   - Rooms named mm-<mode> are matchmaking queues: clients send {k:"queue", name, rating, racket};
//     the room answers {k:"match", room, host, size, players:[{id,name,racket,team}]} once a match is formed
//     (full lobby, or after a wait in team modes with bots filling the gaps).
//   GET /poll/<id> -> {counts: {option: n}}; POST /poll/<id> {voter, v, text?, name?} -> same (one vote per voter id, can change;
//   v = an option id [a-z0-9]{1,12}; v "other" may carry a typed answer, max 300 chars)
//   POST /poll/<id>/answers {p, sig} (dev-signed {t:"pollread", at, id}) -> {counts, answers: [{text, name, at}]} for dev.html
//   POST /poll/<id> {voter, name, rank: {order, other, between, q}} -> {ok}: ranking form, read back only in answers (ranks)
//   GET /chat, /names -> public chat + usernames (chat.js)
//   POST /gate, /gate/unlock, /gate/dev -> password gate + device bans (gate.js). Game sockets (/ws, /chat) and name
//   claims need the device id + gate token (?dv=&t=, or {i, t} in the /names body): banned or locked devices are refused.
//   GET/POST /approved (device allow-list), /acct/* (password accounts), GET /board (leaderboard), GET/POST /bimg (blocked-page image), GET/POST /bmodel (custom Ironclad model): store.js
//   GET/POST /parties -> public party list (parties.js)
//   GET /health -> ok
import { DurableObject } from "cloudflare:workers";
import { Chat, chatRoute, devOk } from "./chat.js";
import { Gate, gateRoute, gateAdmit } from "./gate.js";
import { Store, storeRoute } from "./store.js";
import { Parties, partiesRoute } from "./parties.js";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "*", "Access-Control-Expose-Headers": "x-acct-at, x-acct-rk" };
const ROOM_RE = /^[A-Za-z0-9_-]{1,64}$/, ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_MEMBERS = 24, MAX_MSG = 16384;
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { ...CORS, "content-type": "application/json" } });

// rate limits per IP (wrangler.jsonc ratelimits): a bot hammering the relay gets 429s; real players never come close.
// Fails open (binding missing in an old deploy / local dev, or an error) so it can't lock players out.
const under = async (b, key) => { try { return !b || (await b.limit({ key })).success; } catch (e) { return true; } };
// dev.html → Game switches → Rate limiting (flag rl_off): limits off. Read at most every 30 s per worker instance.
let RL_SW = { off: false, t: 0 };
export const rlSwitch = (off) => { RL_SW = { off: !!off, t: Date.now() }; };   // store.js calls it when /flags changes
async function rlOff(env) {
  if (Date.now() - RL_SW.t < 30e3) return RL_SW.off;
  RL_SW.t = Date.now();
  try { RL_SW.off = !!(await env.STORE.get(env.STORE.idFromName("__flags__")).flagsGet()).rl_off; } catch (e) {}
  return RL_SW.off;
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const rip = req.headers.get("CF-Connecting-IP") || "";
    if (rip && !(await rlOff(env)) && (!(await under(env.RL_ALL, rip)) || (req.method === "POST" && !(await under(env.RL_WRITE, rip)))))
      return json({ error: "too many requests, slow down" }, 429);
    const url = new URL(req.url), parts = url.pathname.split("/").filter(Boolean);
    if (!parts.length || parts[0] === "health") return new Response("rally riot relay ok", { headers: CORS });
    if (parts[0] === "ws") {
      const room = parts[1] || "", me = url.searchParams.get("me") || "";
      if (!ROOM_RE.test(room) || !ID_RE.test(me)) return json({ error: "bad room" }, 400);
      if ((req.headers.get("Upgrade") || "").toLowerCase() !== "websocket") return json({ error: "expected websocket" }, 426);
      if (!(await gateAdmit(env, req, url.searchParams.get("dv"), url.searchParams.get("t")))) return json({ error: "locked" }, 403);
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(req);
    }
    if (parts[0] === "poll") {
      const id = parts[1] || "";
      if (!ROOM_RE.test(id)) return json({ error: "bad poll" }, 400);
      let fwd = req;
      if (parts[2] === "answers") {   // the typed answers are for the developer only
        if (req.method !== "POST") return json({ error: "method" }, 405);
        let j; try { j = await req.json(); } catch (e) { return json({ error: "bad json" }, 400); }
        if (!j || typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
        let p; try { p = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
        if (p.t !== "pollread" || p.id !== id || Math.abs(Date.now() - p.at) > 10 * 60e3) return json({ error: "bad payload" }, 400);
        fwd = typeof p.del === "string" ? new Request("https://poll/ideadel", { method: "POST", body: JSON.stringify({ id: p.del }) }) : new Request("https://poll/answers", { method: "GET" });
      } else if (parts[2]) return json({ error: "not found" }, 404);
      const res = await env.POLL.get(env.POLL.idFromName(id)).fetch(fwd);
      return new Response(res.body, { status: res.status, headers: { ...CORS, "content-type": "application/json" } });
    }
    const party = await partiesRoute(req, env, parts, json, (d, t) => gateAdmit(env, req, d, t));   // /parties (parties.js)
    if (party) return party;
    const gate = await gateRoute(req, env, parts, json);   // /gate (gate.js)
    if (gate) return gate;
    if (parts[0] === "chat" && !(await gateAdmit(env, req, url.searchParams.get("dv"), url.searchParams.get("t")))) return json({ error: "locked" }, 403);
    if (parts[0] === "names" && req.method === "POST") {
      let j = null; try { j = await req.clone().json(); } catch (e) {}
      if (!(await gateAdmit(env, req, String(j?.i || ""), String(j?.t || "")))) return json({ error: "locked" }, 403);
    }
    const chat = await chatRoute(req, env, url, parts, json);   // /chat (public chat WebSocket) and /names (chat.js)
    if (chat) return chat;
    const st = await storeRoute(req, env, url, parts, json, CORS);   // /approved and /acct (store.js)
    if (st) return st;
    return json({ error: "not found" }, 404);
  },
};
export { Chat, Gate, Store, Parties };

// poll: counts per option + each voter's current choice (re-voting moves the vote instead of adding one) + typed "other" answers
// (one per voter, "t:<voter>" = {text, name, at}). Old yes/no polls stored "yes"/"no" keys: they are folded into the counts map.
const OPT_RE = /^[a-z0-9]{1,12}$/;
export class Poll extends DurableObject {
  async fetch(req) {
    const st = this.ctx.storage;
    const counts = async () => {
      const c = (await st.get("c")) || {};
      for (const k of ["yes", "no"]) { const n = await st.get(k); if (n) c[k] = Math.max(c[k] || 0, n); }
      return c;
    };
    // "ideas" polls (owner: "ideas for character customization?"): anyone types an idea (max 3 per voter), it shows on the card
    // for everyone to rate up / down ("i:<id>" = {id, text, name, by, at, up, down}, "r:<id>:<voter>" = 1 | -1)
    const ideas = async () => [...(await st.list({ prefix: "i:" })).values()].map(({ by, ...x }) => x);
    if (new URL(req.url).pathname === "/ideadel") {   // dev-signed (route above)
      const { id } = await req.json(); await st.delete("i:" + id);
      return json({ ok: true, ideas: await ideas() });
    }
    if (new URL(req.url).pathname === "/answers") {   // only reached through the dev-signed route above
      const list = [...(await st.list({ prefix: "t:" })).values()].sort((a, b) => b.at - a.at);
      const voters = [...(await st.list({ prefix: "n:" })).values()].sort((a, b) => b.at - a.at);   // who voted what
      // who rated each idea up / down: "r:<idea>:<voter>" + the rater's name ("w:<voter>", sent with every rating since
      // 2026-12-10; older ratings fall back to the name on that voter's own ideas / vote, else "anonymous")
      const allIdeas = [...(await st.list({ prefix: "i:" })).values()], nm = new Map();
      for (const [k, x] of await st.list({ prefix: "n:" })) if (x.name) nm.set(k.slice(2), x.name);
      for (const x of allIdeas) if (x.by && x.name && !nm.has(x.by)) nm.set(x.by, x.name);
      for (const [k, n] of await st.list({ prefix: "w:" })) if (n) nm.set(k.slice(2), n);
      const raters = [];
      for (const [k, r] of await st.list({ prefix: "r:" })) {
        const [, idea, voter] = k.split(":");
        raters.push({ idea, r: r === 1 ? 1 : -1, name: nm.get(voter) || "" });
      }
      // ranking polls ("racket-vote"): each voter's full form, "k:<voter>" (newest first)
      const ranks = [...(await st.list({ prefix: "k:" })).values()].sort((a, b) => b.at - a.at);
      return json({ counts: await counts(), answers: list, voters, raters, ideas: allIdeas, ranks });
    }
    if (req.method === "POST") {
      let body; try { body = await req.json(); } catch (e) { return json({ error: "bad json" }, 400); }
      const voter = String(body?.voter || ""), v = String(body?.v || "");
      if (!ID_RE.test(voter)) return json({ error: "bad vote" }, 400);
      if (typeof body.idea === "string") {   // a new idea
        const text = body.idea.replace(/\s+/g, " ").trim().slice(0, 140);
        if (!text) return json({ error: "empty" }, 400);
        const all = await ideas(), mineN = [...(await st.list({ prefix: "i:" })).values()].filter((x) => x.by === voter).length;
        if (mineN >= 3) return json({ error: "max 3 ideas each", ideas: all }, 429);
        if (all.length >= 300) return json({ error: "full", ideas: all }, 429);
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        await st.put("i:" + id, { id, text, name: String(body.name || "").slice(0, 20), by: voter, at: Date.now(), up: 0, down: 0 });
        return json({ counts: await counts(), ideas: await ideas() });
      }
      // ranking form (owner 2026-12-11, "PLEASE VOTE! URGENT (kinda)"): {rank: {order: [top 5 option ids (was all 9 before 2026-12-12), favorite first], other,
      // between: [a, b] (where the typed idea would rank, 1-5; was 1-9), q}}. One per voter (sending again replaces it). Only the dev reads it.
      if (body.rank && typeof body.rank === "object") {
        const R = body.rank, order = Array.isArray(R.order) ? R.order.map(String).filter((x) => OPT_RE.test(x)).slice(0, 12) : [];
        const other = String(R.other || "").replace(/\s+/g, " ").trim().slice(0, 400), q = String(R.q || "").replace(/\s+/g, " ").trim().slice(0, 400);
        const between = Array.isArray(R.between) ? R.between.slice(0, 2).map((n) => Math.max(0, Math.min(10, n | 0))) : [];
        if (order.length < 2 || new Set(order).size !== order.length || !other || !q) return json({ error: "incomplete" }, 400);
        const name = String(body.name || "").slice(0, 20), prev = await st.get("k:" + voter);
        const names = {};   // option id -> favorite of its 3 names (0-2)
        if (R.names && typeof R.names === "object") for (const id of order) { const k = R.names[id]; if (k === 0 || k === 1 || k === 2) names[id] = k; }
        await st.put("k:" + voter, { name, order, names, other, between, q, at: Date.now(), first: prev?.first || Date.now() });
        return json({ ok: true });
      }
      if (typeof body.rate === "string") {   // rate an idea: r = 1 (like) / -1 (dislike) / 0 (clear)
        const it = await st.get("i:" + body.rate); if (!it) return json({ error: "gone", ideas: await ideas() }, 404);
        const rk = "r:" + body.rate + ":" + voter, prev = (await st.get(rk)) || 0, r = [1, -1, 0].includes(body.r) ? body.r : 0;
        if (prev === 1) it.up--; else if (prev === -1) it.down--;
        if (r === 1) it.up++; else if (r === -1) it.down++;
        it.up = Math.max(0, it.up); it.down = Math.max(0, it.down);
        await st.put("i:" + body.rate, it); if (r) await st.put(rk, r); else await st.delete(rk);
        const rn = String(body.name || "").slice(0, 20); if (rn) await st.put("w:" + voter, rn);   // dev.html shows who rated what
        return json({ counts: await counts(), ideas: await ideas() });
      }
      if (!OPT_RE.test(v)) return json({ error: "bad vote" }, 400);
      const prev = await st.get("v:" + voter), c = await counts();
      if (prev !== v) {
        if (prev && c[prev]) c[prev] = Math.max(0, c[prev] - 1);
        c[v] = (c[v] || 0) + 1;
        await st.put({ c, ["v:" + voter]: v });
      }
      await st.put("n:" + voter, { v, name: String(body.name || "").slice(0, 20), at: Date.now() });
      const text = typeof body.text === "string" ? body.text.trim().slice(0, 300) : "";
      if (v === "other" && text) await st.put("t:" + voter, { text, name: String(body.name || "").slice(0, 20), at: Date.now() });
      else if (v !== "other") await st.delete("t:" + voter);
    }
    return json({ counts: await counts(), ideas: await ideas() });
  }
}

// matchmaking: mm-<size> (casual) or mm-r<size> (ranked). Team modes start after QUEUE_WAIT with whoever is there.
const QUEUE_WAIT = 12000;

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); } catch (e) {}
  }

  async fetch(req) {
    const url = new URL(req.url), me = url.searchParams.get("me") || "x";
    const room = url.pathname.split("/").filter(Boolean)[1] || "";
    if (this.ctx.getWebSockets().length >= MAX_MEMBERS) return new Response("room full", { status: 429 });
    // a reconnect with the same id replaces the old socket
    for (const old of this.ctx.getWebSockets(me)) { try { old.close(4000, "replaced"); } catch (e) {} }
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [me]);
    server.serializeAttachment({ me, room, at: Date.now() });
    const members = this.ctx.getWebSockets().map((s) => s.deserializeAttachment()?.me).filter((id) => id && id !== me);
    server.send(JSON.stringify({ k: "hello", me, members }));
    this.broadcast({ k: "join", id: me }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  broadcast(obj, except) {
    const s = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) if (ws !== except) { try { ws.send(s); } catch (e) {} }
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== "string" || msg.length > MAX_MSG) return;
    let m; try { m = JSON.parse(msg); } catch (e) { return; }
    const att = ws.deserializeAttachment() || {};
    if (att.room && att.room.startsWith("mm-") && m.k === "queue") {
      att.q = { name: String(m.name || "Player").slice(0, 16), rating: +m.rating || 1000, racket: String(m.racket || "practice").slice(0, 24), t: Date.now() };
      ws.serializeAttachment(att);
      await this.tryMatch(att.room);
      return;
    }
    if (att.room && att.room.startsWith("mm-")) return; // queues don't relay chatter
    const to = m.to;
    const targets = to === "*" || to == null ? this.ctx.getWebSockets() : this.ctx.getWebSockets(String(to));
    for (const s of targets) if (s !== ws) { try { s.send(msg); } catch (e) {} }
  }

  async tryMatch(room) {
    const ranked = room.startsWith("mm-r"), size = Math.max(1, Math.min(3, parseInt(room.replace(/\D/g, "")) || 1));
    const need = size * 2, now = Date.now();
    let waiting = this.ctx.getWebSockets().map((ws) => ({ ws, a: ws.deserializeAttachment() })).filter((x) => x.a && x.a.q);
    waiting.sort((x, y) => x.a.q.t - y.a.q.t);
    while (waiting.length >= 2) {
      let group;
      if (waiting.length >= need) group = waiting.slice(0, need);
      else if (size > 1 && now - waiting[0].a.q.t >= QUEUE_WAIT) group = waiting.slice(0, need);
      else break;
      if (ranked) group.sort((x, y) => y.a.q.rating - x.a.q.rating);
      // snake draft by rating so teams are even; casual just alternates
      const players = group.map((x, i) => ({ id: x.a.me, name: x.a.q.name, racket: x.a.q.racket, rating: x.a.q.rating, team: [0, 1, 1, 0, 0, 1][i] }));
      const game = "g-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
      const msg = JSON.stringify({ k: "match", room: game, host: players[0].id, size, ranked, players });
      for (const x of group) { try { x.ws.send(msg); x.a.q = null; x.ws.serializeAttachment(x.a); x.ws.close(1000, "matched"); } catch (e) {} }
      waiting = waiting.slice(group.length);
    }
    if (waiting.length) await this.ctx.storage.setAlarm(Date.now() + 2000);
  }

  async alarm() {
    const rooms = new Set(this.ctx.getWebSockets().map((ws) => ws.deserializeAttachment()?.room).filter(Boolean));
    for (const r of rooms) if (r.startsWith("mm-")) await this.tryMatch(r);
  }

  async webSocketClose(ws, code) {
    const att = ws.deserializeAttachment() || {};
    this.broadcast({ k: "leave", id: att.me }, ws);
    try { ws.close(code === 1005 ? 1000 : code, "bye"); } catch (e) {}
  }
  async webSocketError(ws) { try { ws.close(1011, "error"); } catch (e) {} }
}
