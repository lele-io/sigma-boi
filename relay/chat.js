// Public chat + username registry for Rally Riot. Ported from cupidium-relay's Topic DO (same message protocol).
//   GET /chat?k=<secret>&n=<name>&d=<doing>  WebSocket for the public chat (everyone online, DMs). Hibernates when quiet.
//        Client -> relay: {k:"say",x,mid,re?:{mid,n,x},c?:"#rrggbb"} (re = reply quote, c = name color, ti = title id), {k:"del",mid} (delete your own),
//        {k:"devdel",p,sig} (developer deletes any: p = {act:"chatDel",mid,i,ts}), {k:"dm",to,x,mid}, {k:"st",d}
//        {k:"pull",r:"horizon"|"cupidium"} (pulled one of the two rarest rackets: posted to everyone as a say with `pull`, the relay writes the text)
//        Relay -> client: hi {me,on,h,dm}, on, off, st, say, del, dm, dmok, slow, bye (replaced by a newer tab)
//        hi also carries dh = your last DMs, sent and received, [{p: peer id, pn: peer name, me, x, t, mid, on}] (history on every device)
//   GET /names?n=<name> -> {taken, i}; POST /names {i, n} -> {ok} | {ok:false, taken:true}  (one device per username)
import { DurableObject } from "cloudflare:workers";

const enc = new TextEncoder();
// the sender's equipped title: only its id travels, each game looks up the text
const titleId = (v) => (typeof v === "string" && /^[a-z0-9_]{1,24}$/.test(v) ? v : "");
// strip control characters, cap length, and mask the worst words
const chatClean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const DM_KEEP = 300;   // DMs kept per player for their history
const PULLS = { horizon: "Event Horizon", cupidium: "Cupidium" };
const BAD_RE = /\b(f+u+c+k+\w*|motherf\w*|sh+i+t+(s|ty|ter|head)?|bullshit|b+i+t+c+h+\w*|c+u+n+t+s?|dick(s|head)?|pussy|pussies|ass(hole|holes|hat)|bastards?|sluts?|whores?|fag(s|got|gots)?|nigg\w*|retard(s|ed)?|cocks?|twats?|wank\w*|porn\w*|rape|kys)\b/gi;
const chatMask = (s) => s.replace(BAD_RE, (w) => w[0] + "*".repeat(w.length - 1));

// the developer's public key (same key as the Cupidium relay): only messages signed by the matching private key
// can delete other people's chat messages
const DEV_PUB = { kty: "EC", crv: "P-256", x: "GUnin72STfQA7UfCbR1f-bZ0gl1gcSgVof-IPYYcPaA", y: "ONl_ZN4fD3L-iT8sF9MgFtwt0cOxWl1eo0MwQCMWR1Y" };
let devKey = null;
const ub64 = (t) => { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); };
export async function devOk(p, sig) {
  try { devKey = devKey || (await crypto.subtle.importKey("jwk", DEV_PUB, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]));
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, devKey, ub64(sig), enc.encode(p)); } catch (e) { return false; }
}

// Worker-side routing for /chat and /names (returns null for other paths)
export async function chatRoute(req, env, url, parts, json) {
  if (parts[0] === "chat") {
    if ((req.headers.get("Upgrade") || "").toLowerCase() !== "websocket") return json({ error: "expected websocket" }, 426);
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(url.searchParams.get("k") || "")) return json({ error: "bad key" }, 400);
    return env.CHAT.get(env.CHAT.idFromName("__chat__")).fetch(new Request("https://do/chat" + url.search, req));
  }
  if (parts[0] === "names") {
    const reg = env.CHAT.get(env.CHAT.idFromName("__names__"));
    if (req.method === "GET") { const n = url.searchParams.get("n"); if (!n) return json({ error: "use /names?n=<name>" }, 400); return json(await reg.nameGet(n)); }
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const body = await req.text(); if (body.length > 4096) return json({ error: "too large" }, 413);
    let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
    if (!j || !/^[A-Za-z0-9_-]{4,40}$/.test(String(j.i || "")) || typeof j.n !== "string") return json({ error: "bad claim" }, 400);
    return json(await reg.nameClaim(String(j.i), j.n));
  }
  return null;
}

// "__chat__" object: each socket is tagged with the player's chat id (a hash of their secret key, so only the device
// holding the key gets that id's DMs); its attachment holds {chat, i, n, d, tk (recent send times), st (last status change)}.
// The last 60 public messages are kept; DMs to someone offline wait up to 24 h (30 per person).
// "__names__" object: { "lowercase name": [deviceId, "Display Name", firstClaimed] }
export class Chat extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); } catch (e) {}
  }
  att(ws) { try { return ws.deserializeAttachment(); } catch (e) { return null; } }
  async fetch(req) { return this.chatAccept(req); }

  async nameLoad() { if (!this.names) this.names = (await this.ctx.storage.get("names")) || {}; }
  nameKey(n) { return String(n || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16); }
  async nameGet(n) { await this.nameLoad(); const r = this.names[this.nameKey(n)]; return { taken: !!r, i: r ? r[0] : null }; }
  async nameClaim(i, n) {
    await this.nameLoad(); const k = this.nameKey(n); if (!k) return { ok: false, error: "empty" };
    const cur = this.names[k]; if (cur && cur[0] !== i) return { ok: false, taken: true };
    // a device holds one name: switching names frees the old one (but keeps when the device first showed up)
    let first = Date.now();
    for (const [kk, v] of Object.entries(this.names)) if (v[0] === i && kk !== k) { first = Math.min(first, v[2] || first); delete this.names[kk]; }
    this.names[k] = [i, String(n).trim().slice(0, 16), cur ? cur[2] : first];
    await this.ctx.storage.put("names", this.names); return { ok: true };
  }
  // for the dev page (gate.js "list"): every username with its device and when that device first took a name
  async nameList() { await this.nameLoad(); return Object.values(this.names).map(([i, n, t]) => ({ i, n, t: t || 0 })); }

  // an account login on a new device moves the name there (the password already proved it is theirs)
  async nameTake(i, n) {
    await this.nameLoad(); const k = this.nameKey(n); if (!k) return { ok: false };
    const cur = this.names[k]; if (cur && cur[0] === i) return { ok: true };
    for (const [kk, v] of Object.entries(this.names)) if (v[0] === i && kk !== k) delete this.names[kk];
    this.names[k] = [i, String((cur && cur[1]) || n).trim().slice(0, 16), (cur && cur[2]) || Date.now()];
    await this.ctx.storage.put("names", this.names); return { ok: true };
  }

  async chatLoad() { if (!this.ch) this.ch = (await this.ctx.storage.get("chatH")) || []; }
  chatSend(s, o) { try { s.send(typeof o === "string" ? o : JSON.stringify(o)); } catch (e) {} }
  chatAll(o, skip) { const b = JSON.stringify(o); for (const s of this.ctx.getWebSockets()) if (s !== skip) this.chatSend(s, b); }
  chatOnline(skip) { const on = {}; for (const s of this.ctx.getWebSockets()) { if (s === skip) continue; const a = this.att(s); if (a && a.i) on[a.i] = { i: a.i, n: a.n, d: a.d || "" }; } return Object.values(on); }
  async chatAccept(req) {
    if ((req.headers.get("Upgrade") || "").toLowerCase() !== "websocket") return new Response("expected websocket", { status: 426 });
    const url = new URL(req.url), k = url.searchParams.get("k") || "";
    if (this.ctx.getWebSockets().length >= 400) return new Response("chat full", { status: 429 });
    const i = [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("rallychat:" + k)))].slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("");
    const n = chatClean(url.searchParams.get("n"), 16) || "Player", d = chatClean(url.searchParams.get("d"), 40);
    // one connection per player: a newer tab replaces the older one (code 4000 tells it not to reconnect)
    for (const s of this.ctx.getWebSockets(i)) { try { s.serializeAttachment({ ...this.att(s), i: null }); this.chatSend(s, { k: "bye" }); s.close(4000, "replaced"); } catch (e) {} }
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [i]); server.serializeAttachment({ chat: 1, i, n, d, tk: [], st: 0 });
    await this.chatLoad();
    let dm = (await this.ctx.storage.get("dm:" + i)) || [];
    if (dm.length) { await this.ctx.storage.delete("dm:" + i); dm = dm.filter((m) => Date.now() - m.t < 864e5); }
    this.chatSend(server, { k: "hi", me: i, on: this.chatOnline(), h: this.ch.slice(-50), dm, dh: (await this.ctx.storage.get("dmh:" + i)) || [] });
    this.chatAll({ k: "on", i, n, d }, server);
    return new Response(null, { status: 101, webSocket: client });
  }
  async dmKeep(i, d) { const l = (await this.ctx.storage.get("dmh:" + i)) || []; l.push(d); await this.ctx.storage.put("dmh:" + i, l.slice(-DM_KEEP)); }
  // an offline receiver's name: from the last message between the two ("" = the client keeps the name it has)
  async dmName(i, to) { const l = (await this.ctx.storage.get("dmh:" + i)) || []; for (let k = l.length - 1; k >= 0; k--) if (l[k].p === to && l[k].pn) return l[k].pn; return ""; }
  chatGone(ws) {
    const a = this.att(ws); if (!a || !a.chat || !a.i) return;
    if (!this.ctx.getWebSockets(a.i).some((s) => s !== ws && this.att(s)?.i === a.i)) this.chatAll({ k: "off", i: a.i }, ws);
  }
  async webSocketClose(ws, code) { try { ws.close(code === 1005 ? 1000 : code, "bye"); } catch (e) {} this.chatGone(ws); }
  async webSocketError(ws) { try { ws.close(1011, "error"); } catch (e) {} this.chatGone(ws); }
  async webSocketMessage(ws, msg) {
    const a = this.att(ws);
    if (!a || !a.chat || typeof msg !== "string" || msg.length > 2000 || !a.i) return;
    let m; try { m = JSON.parse(msg); } catch (e) { return; }
    const now = Date.now();
    if (m.k === "st") {  // status ("in the menu", "playing vs bots"); at most every 20 s
      if (now - (a.st || 0) < 20e3) return;
      a.st = now; a.d = chatClean(m.d, 40); ws.serializeAttachment(a);
      this.chatAll({ k: "st", i: a.i, d: a.d }, ws); return;
    }
    if (m.k === "del") {  // delete your own public message (from the saved history too)
      const mid = chatClean(m.mid, 12); if (!mid) return;
      await this.chatLoad(); const n = this.ch.length; this.ch = this.ch.filter((o) => !(o.mid === mid && o.i === a.i));
      if (this.ch.length !== n) await this.ctx.storage.put("chatH", this.ch);
      this.chatAll({ k: "del", i: a.i, mid }); return;
    }
    if (m.k === "devdel") {  // the developer removes anyone's public message (signed with the dev key, fresh within 10 min)
      if (typeof m.p !== "string" || typeof m.sig !== "string" || !(await devOk(m.p, m.sig))) return;
      let p; try { p = JSON.parse(m.p); } catch (e) { return; }
      if (p.act !== "chatDel" || Math.abs(now - (+p.ts || 0)) > 10 * 60e3) return;
      const mid = chatClean(p.mid, 12), who = String(p.i || ""); if (!mid) return;
      await this.chatLoad(); const n = this.ch.length; this.ch = this.ch.filter((o) => !(o.mid === mid && o.i === who));
      if (this.ch.length !== n) await this.ctx.storage.put("chatH", this.ch);
      this.chatAll({ k: "del", i: who, mid }); return;
    }
    if (m.k === "pull") {  // a big pull: `x` is for old tabs, new ones draw a card from `pull`. One per racket every 30 s per player
      const r = String(m.r || ""); if (!Object.hasOwn(PULLS, r) || now - (a.pl?.[r] || 0) < 30e3) return;
      a.pl = { ...a.pl, [r]: now }; ws.serializeAttachment(a);
      const out = { i: a.i, n: a.n, x: `pulled ${PULLS[r]}!`, t: now, mid: crypto.randomUUID().slice(0, 8), pull: r };
      if (titleId(m.ti)) out.ti = m.ti;
      await this.chatLoad(); this.ch.push(out); if (this.ch.length > 60) this.ch = this.ch.slice(-60);
      await this.ctx.storage.put("chatH", this.ch);
      this.chatAll({ k: "say", ...out }); return;
    }
    if (m.k !== "say" && m.k !== "dm") return;
    a.tk = (a.tk || []).filter((t) => now - t < 15e3);
    if (a.tk.length >= 6) { this.chatSend(ws, { k: "slow", mid: chatClean(m.mid, 12) }); return; }  // max 6 messages per 15 s
    a.tk.push(now); ws.serializeAttachment(a);
    const x = chatMask(chatClean(m.x, 200)); if (!x) return;
    const out = { i: a.i, n: a.n, x, t: now, mid: chatClean(m.mid, 12) || crypto.randomUUID().slice(0, 8) };
    if (typeof m.c === "string" && /^#[0-9a-fA-F]{6}$/.test(m.c)) out.c = m.c.toLowerCase();   // the sender's chosen name color (owner 2026-12-12)
    if (titleId(m.ti)) out.ti = m.ti;
    if (m.k === "say") {
      // a reply carries a short quote of the message it answers
      if (m.re && typeof m.re === "object") { const rm = chatClean(m.re.mid, 12), rn = chatClean(m.re.n, 16), rx = chatMask(chatClean(m.re.x, 60)); if (rm) out.re = { mid: rm, n: rn, x: rx }; }
      await this.chatLoad(); this.ch.push(out); if (this.ch.length > 60) this.ch = this.ch.slice(-60);
      await this.ctx.storage.put("chatH", this.ch);
      this.chatAll({ k: "say", ...out }); return;  // the sender gets it too (confirms it went out, masked)
    }
    const to = String(m.to || ""); if (!/^[0-9a-f]{12}$/.test(to) || to === a.i) return;
    const socks = this.ctx.getWebSockets(to).filter((s) => this.att(s)?.i === to);
    if (socks.length) for (const s of socks) this.chatSend(s, { k: "dm", ...out });
    else { const key = "dm:" + to, box = ((await this.ctx.storage.get(key)) || []).filter((d) => now - d.t < 864e5); box.push(out); await this.ctx.storage.put(key, box.slice(-30)); }
    // both sides keep it (the newest DM_KEEP each), so any device of either player shows the whole conversation
    const pn = this.att(socks[0])?.n || (await this.dmName(a.i, to));
    const rec = { x, t: now, mid: out.mid, on: socks.length > 0 };
    await this.dmKeep(a.i, { p: to, pn, me: 1, ...rec }); await this.dmKeep(to, { p: a.i, pn: a.n, me: 0, ...rec });
    this.chatSend(ws, { k: "dmok", to, on: socks.length > 0, ...out });
  }
}
