// DM history check against a relay (default: wrangler dev): A messages B while B is offline and online, then both reconnect as "another
// device" (same key) and must get the whole conversation in `hi.dh`.   node tools/dm-test.mjs [ws url]
const U = (process.argv[2] || "ws://localhost:8787") + "/chat";
const key = (c) => c + Math.random().toString(36).slice(2).padEnd(14, "0").slice(0, 14) + Date.now().toString(36).padEnd(9, "0").slice(0, 9);
const open = (k, n) => new Promise((res, rej) => { const ws = new WebSocket(`${U}?k=${k}&n=${n}&d=test&dv=devtest01`), got = []; ws.onerror = () => rej(new Error("no connection")); ws.onmessage = (e) => { const m = JSON.parse(e.data); got.push(m); if (m.k === "hi") res({ ws, got, hi: m }); }; });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), kA = key("a"), kB = key("b");
let b = await open(kB, "Bee"); const bId = b.hi.me; b.ws.close(); await wait(200);
const a = await open(kA, "Ay"), dm = (s, to, x, mid) => s.ws.send(JSON.stringify({ k: "dm", to, x, mid }));
dm(a, bId, "while you were away", "m1"); await wait(300);
b = await open(kB, "Bee"); dm(b, a.hi.me, "back now", "m2"); await wait(200); dm(a, bId, "hi", "m3"); await wait(300);
a.ws.close(); b.ws.close(); await wait(200);
const a2 = await open(kA, "Ay"), b2 = await open(kB, "Bee"), show = (s) => s.hi.dh.map((d) => `${d.me ? ">" : "<"}${d.x}`).join(" | ");
console.log("A:", show(a2), "\nB:", show(b2), "\nnames:", a2.hi.dh.at(-1).pn, b2.hi.dh.at(-1).pn);
const ok = a2.hi.dh.length === 3 && b2.hi.dh.length === 3 && a2.hi.dh[0].p === bId && a2.hi.dh.map((d) => d.me).join("") === "101" && b2.hi.dh.map((d) => d.me).join("") === "010";
console.log(ok ? "OK" : "FAILED"); a2.ws.close(); b2.ws.close(); process.exit(ok ? 0 : 1);
