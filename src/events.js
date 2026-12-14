// Events page (owner asked for Wuthering Waves-style events): a full-screen hub with a list of event banners on the left and
// the selected event on the right. Every event is something you DO, not just a progress bar:
//   Check-in      7-day sign-in (one claim per calendar day, the cycle restarts every Monday)
//   Court Trials  per-Rally-Pass-season challenge stages you play from here (special match setups and bosses), 1-3 stars each, star milestones
//   Weekly event  the rotating operation from pass.js (steps pay XP + Yen + tokens) + its token shop (weekly stock)
// State (profile): p.checkin = { week, n, last }   p.trials = { season, stars: {id: best}, got: [milestone idx] }
//                  p.event.tok (kept across weeks) / p.event.shop = { item id: bought } (stock resets with the weekly event, pass.js refresh)
import { h } from "./ui.js";
import "./events.css";
import { passEvents } from "./modes.js";
import { PASS_THEMES, curTheme } from "./pass.js";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { BOSSES } from "./bosses.js";
import { state, eventDef, claimSet, showClaimed, COND, STEP_RW, STEP_TOK, FIN_TOK, untilText, weekStart, dayKey, passKey, passEnd, grant, rewardArt, rewardName, buyTier, redoPass, redoArc, tierPrice, REDO_TOK, TIERS, tierOfXp, bonusOfXp } from "./pass.js";

// ---------------------------------------------------------------- check-in
export const CHECKIN = [{ yen: 300 }, { spins: 1 }, { yen: 500 }, { scrolls: 1 }, { dspins: 2 }, { yen: 800 }, { lucky: 1 }];
function checkin(p) {
  const wk = dayKey(weekStart());
  if (!p.checkin || p.checkin.week !== wk) p.checkin = { week: wk, n: 0, last: "" };
  return p.checkin;
}
const canCheckin = (p) => { const c = checkin(p); return c.last !== dayKey() && c.n < CHECKIN.length; };

// ---------------------------------------------------------------- court trials (match setups for main.startMatch)
// cfg: size, level, points, boss?, solo (you alone vs `size` bots)
// Owner: trial bots were too easy. Starts easy (Normal) and climbs every stage: tougher brains, more points, and from stage 3
// the bots / bosses get `k` stat boosts (move, reach, shot, technique cooldown) through foeMul (modes.applyCfgMods).
export const TRIALS = [
  { id: "t1", name: "Opening Statement", text: "1v1 against a Normal bot, first to 7. A warm-up.", cfg: { size: 1, level: 0.3, points: 7 } },
  { id: "t2", name: "Smash Gauntlet", text: "1v1 against an Expert bot, first to 7. It smashes almost everything.", cfg: { size: 1, level: 0.85, points: 7 } },
  { id: "t3", name: "Outnumbered", text: "You alone against two Expert bots (+5% stats), first to 7.", cfg: { size: 2, level: 0.85, points: 7, solo: true, k: 1.05 } },
  { id: "t4", name: "Iron Curtain", text: "Adam Smasher with a Nightmare brain (+10% stats), first to 9. Every shot is a smash.", cfg: { size: 1, boss: "ironclad", level: 1, points: 9, k: 1.1 } },
  { id: "t5", name: "Sticky Situation", text: "Hisoka with a Nightmare brain (+15% stats), first to 9. Watch the gum.", cfg: { size: 1, boss: "hisoka", level: 1, points: 9, k: 1.15 } },
  { id: "t6", name: "Trial by Verdict", text: "Higuruma with a Nightmare brain (+20% stats), first to 11. Use your technique before he confiscates it.", cfg: { size: 1, boss: "higuruma", level: 1, points: 11, k: 1.2 } },
  { id: "t7", name: "Nightmare Sprint", text: "1v1 against a Nightmare bot (+25% stats), first to 11.", cfg: { size: 1, level: 1, points: 11, k: 1.25 } },
  { id: "t8", name: "Know Your Place", text: "Sukuna with a Nightmare brain (+35% stats), first to 11. Good luck.", cfg: { size: 1, boss: "sukuna", level: 1, points: 11, k: 1.35 } },
];
export const TRIAL = Object.fromEntries(TRIALS.map((t) => [t.id, t]));
const MILESTONES = [[4, { yen: 800 }], [10, { scrolls: 2 }], [16, { lucky: 2 }], [24, { lucky: 3, scrolls: 3 }]];
const STAR_TOK = 10;   // every new star also pays event tokens
function trials(p) {
  const season = passKey();   // (owner 2026-12-14) resets with each Rally Pass season, not each month
  if (!p.trials || p.trials.season !== season) p.trials = { season, stars: {}, got: [] };
  return p.trials;
}
const totalStars = (t) => Object.values(t.stars).reduce((a, b) => a + b, 0);
const unlocked = (t, i) => i === 0 || (t.stars[TRIALS[i - 1].id] || 0) > 0;
// stars for a finished trial match: win, win by 4+, opponent held to 2 points or fewer
export function trialStars(r) {
  if (!r.won || r.aborted) return 0;
  const mine = r.myPoints ?? 0, theirs = (r.score?.[0] ?? 0) + (r.score?.[1] ?? 0) - mine;
  return 1 + (mine - theirs >= 4 ? 1 : 0) + (theirs <= 2 ? 1 : 0);
}
// main.endScreen: record a trial result. Returns { stars, best, fresh } (fresh = new stars earned)
export function recordTrial(id, r) {
  const st = trialStars(r); let out = { stars: st, best: st, fresh: 0 };
  update((p) => {
    const t = trials(p), old = t.stars[id] || 0;
    if (st > old) { t.stars[id] = st; out.fresh = st - old; state(); p.event.tok = (p.event.tok || 0) + out.fresh * STAR_TOK; }
    out.best = Math.max(old, st);
  });
  return out;
}
export const starText = (n, max = 3) => "★".repeat(n) + "☆".repeat(max - n);

// ---------------------------------------------------------------- shop (weekly stock, paid with the weekly event's tokens)
const SHOP = [
  { id: "yen", r: { yen: 500 }, cost: 20, stock: 5 },
  { id: "spin", r: { spins: 1 }, cost: 30, stock: 5 },
  { id: "dspin", r: { dspins: 1 }, cost: 25, stock: 3 },
  { id: "scroll", r: { scrolls: 1 }, cost: 60, stock: 2 },
  { id: "lucky", r: { lucky: 1 }, cost: 100, stock: 1 },
];

// everything claimable on the Events page (title-screen badge)
export function eventsClaimable() {
  const p = state(); let n = 0;
  update((q) => { checkin(q); trials(q); });
  if (canCheckin(p)) n++;
  const E = eventDef(p);
  E.steps.forEach(([, k], i) => p.event.n[i] >= k && !p.event.got[i] && n++);
  if (!p.event.fin && E.steps.every(([, k], i) => p.event.n[i] >= k)) n++;
  const t = p.trials, s = totalStars(t);
  MILESTONES.forEach(([need], i) => s >= need && !t.got.includes(i) && n++);
  return n;
}

// ---------------------------------------------------------------- page
export function openEvents(host, play, onChange, start) {
  let sel = start || "checkin", trialSel = null;
  const page = h("div", { class: "ppage evpage" });
  const close = () => { page.remove(); removeEventListener("keydown", esc); };
  const esc = (e) => { if (e.code === "Escape") api.close(); };
  addEventListener("keydown", esc);
  const api = { close, wrap: page, body: page };

  const draw = () => {
    const p = state();
    update((q) => { checkin(q); trials(q); });
    const now = new Date(), nextWeek = weekStart(now); nextWeek.setDate(nextWeek.getDate() + 7);
    const monthEnd = passEnd(now);   // the Rally Pass season's end (Court Trials reset with it)
    const E = eventDef(p), T = p.trials, stars = totalStars(T);
    const redraw = () => { onChange && onChange(); draw(); };
    const dots = {
      checkin: canCheckin(p) ? 1 : 0,
      trials: MILESTONES.filter(([need], i) => stars >= need && !T.got.includes(i)).length,
      op: E.steps.filter(([, k], i) => p.event.n[i] >= k && !p.event.got[i]).length + (!p.event.fin && E.steps.every(([, k], i) => p.event.n[i] >= k) ? 1 : 0),
      shop: 0,
    };
    // owner: a finished event says so
    const done = {
      checkin: p.checkin.n >= CHECKIN.length,
      trials: T.got.length >= MILESTONES.length && stars >= TRIALS.length * 3,
      op: !!p.event.fin && E.steps.every((_, i) => p.event.got[i]),
    };
    const NAV = [
      ["checkin", "Rally Check-in", "#7fd8ff", `Resets in ${untilText(nextWeek - now)}`, "7-day sign-in"],
      ["trials", "Court Trials", "#ff7a5c", `Ends in ${untilText(monthEnd - now)}`, `${stars} / ${TRIALS.length * 3} ★`],
      ["op", E.name, E.color, `Ends in ${untilText(nextWeek - now)}`, "Weekly operation"],
      ["shop", "Token Exchange", "#ffcf5c", `Restocks in ${untilText(nextWeek - now)}`, `${p.event.tok || 0} tokens`],
      ["passev", "Pass events", "#c77dff", "Past passes · reruns", `${passEvents().length} events`],
    ];
    const nav = h("div", { class: "ev-nav" }, ...NAV.map(([id, name, col, ends, sub]) =>
      h("button", { class: "ev-tab" + (sel === id ? " on" : "") + (done[id] ? " done" : ""), style: `--ec:${col}`, onclick: () => { sel = id; sfx.ui(); draw(); } },
        h("div", { class: "ev-tn" }, name), h("div", { class: "ev-ts" }, sub), h("div", { class: "ev-te" }, ends),
        done[id] ? h("span", { class: "ev-done" }, "✓ Completed") : null,
        dots[id] ? h("span", { class: "pp-dot" }, String(dots[id])) : null)));

    let main;
    if (sel === "checkin") {
      const c = p.checkin, can = canCheckin(p);
      main = h("div", { class: "ev-body", style: "--ec:#7fd8ff" },
        h("div", { class: "ev-hero" }, h("div", { class: "ev-tag" }, "Daily sign-in"), h("div", { class: "ev-name" }, "Rally Check-in"),
          h("div", { class: "muted" }, "Sign in once a day for seven days. The seventh day pays a Lucky Spin. The calendar restarts every Monday.")),
        h("div", { class: "ci-row" }, ...CHECKIN.map((r, i) => {
          const got = i < c.n, today = i === c.n && can;
          return h("button", { class: "ci-day" + (got ? " got" : "") + (today ? " today" : "") + (i === 6 ? " big" : ""), disabled: !today,
            onclick: () => { update((q) => { const cc = checkin(q); if (cc.last === dayKey() || cc.n >= CHECKIN.length) return; grant(q, CHECKIN[cc.n]); cc.n++; cc.last = dayKey(); }); sfx.summon(2); redraw(); } },
            h("div", { class: "ci-d" }, `Day ${i + 1}`), rewardArt(r, "ci-art", i === 6 ? 64 : 48), h("div", { class: "ci-n" }, rewardName(r)),
            got ? h("div", { class: "ci-ok" }, "✓ Signed") : today ? h("div", { class: "ci-go" }, "Sign in") : null);
        })),
        h("div", { class: "muted" }, can ? "Today's reward is ready." : c.n >= CHECKIN.length ? "All seven days signed this week. See you Monday." : "Signed in today. Come back tomorrow."));
    } else if (sel === "trials") {
      // WuWa-style stage select: a reward track on top, a row of stage nodes, and ONE detail card for the picked stage
      const st = (i) => T.stars[TRIALS[i].id] || 0;
      if (trialSel == null) { trialSel = TRIALS.findIndex((t, i) => unlocked(T, i) && !st(i)); if (trialSel < 0) trialSel = 0; }
      const tr = TRIALS[trialSel], open = unlocked(T, trialSel), got = st(trialSel), B = tr.cfg.boss ? BOSSES[tr.cfg.boss] : null;
      const maxStars = TRIALS.length * 3;
      const goals = [["Win the match", 1], ["Win by 4 points or more", 2], ["Hold them to 2 points or fewer", 3]];
      main = h("div", { class: "ev-body tr-page", style: "--ec:#ff7a5c" },
        h("div", { class: "tr-head" },
          h("div", {}, h("div", { class: "ev-tag" }, `Season challenge · ends in ${untilText(monthEnd - now)}`), h("div", { class: "ev-name" }, "Court Trials")),
          // star track: one bar, the four milestone rewards sit on it
          h("div", { class: "tr-track" },
            h("div", { class: "tr-bar" }, h("i", { style: `width:${Math.min(1, stars / maxStars) * 100}%` })),
            ...MILESTONES.map(([need, r], i) => {
              const gotM = T.got.includes(i), ok = stars >= need;
              return h("button", { class: "tr-node" + (gotM ? " got" : ok ? " ready" : ""), style: `left:${need / maxStars * 100}%`, title: rewardName(r), disabled: !ok || gotM,
                onclick: () => { update((q) => { const t = trials(q); if (totalStars(t) >= need && !t.got.includes(i)) { t.got.push(i); grant(q, r); } }); sfx.summon(2); redraw(); } },
                rewardArt(r, "tr-art", 30), h("small", {}, gotM ? "✓" : `${need}★`));
            }),
          ),
          h("div", { class: "tr-count" }, h("b", {}, String(stars)), ` / ${maxStars} ★`)),
        h("div", { class: "tr-nodes" }, ...TRIALS.map((t, i) => {
          const s = st(i), op = unlocked(T, i), Bi = t.cfg.boss ? BOSSES[t.cfg.boss] : null;
          return h("button", { class: "tr-stg" + (i === trialSel ? " sel" : "") + (!op ? " locked" : s === 3 ? " perfect" : s ? " cleared" : " todo"), style: Bi ? `--bc:${Bi.color}` : "",
            onclick: () => { trialSel = i; sfx.ui(); draw(); } },
            h("div", { class: "tr-n" }, String(i + 1).padStart(2, "0")),
            h("div", { class: "tr-s" }, ...(op ? [0, 1, 2].map((k) => h("span", { class: k < s ? "on" : "" }, k < s ? "★" : "☆")) : ["LOCKED"])),
            Bi ? h("div", { class: "tr-b" }, "BOSS") : null,
            s ? h("div", { class: "tr-clear" }, s === 3 ? "PERFECT" : "CLEARED") : op ? h("div", { class: "tr-new" }, "NEW") : null);
        })),
        h("div", { class: "tr-detail" + (got ? " done" : "") , style: B ? `--bc:${B.color}` : "" },
          h("div", { class: "tr-dl" },
            h("div", { class: "tr-dnum" }, `STAGE ${String(trialSel + 1).padStart(2, "0")}`, B ? h("span", { class: "tr-boss" }, "BOSS · " + B.name) : null),
            h("div", { class: "tr-dname" }, tr.name),
            h("div", { class: "muted" }, tr.text),
            h("div", { class: "tr-goals" }, ...goals.map(([g, n]) => h("div", { class: "tr-goal" + (got >= n ? " ok" : "") }, h("span", { class: "tr-star" }, got >= n ? "★" : "☆"), g)))),
          h("div", { class: "tr-dr" },
            h("div", { class: "tr-stat" }, got ? (got === 3 ? "Perfect clear" : "Cleared") : open ? "Not cleared yet" : "Clear the stage before it first"),
            h("button", { class: "btn big " + (B ? "bossbtn" : "hot"), disabled: !open, onclick: () => { sfx.ui(); api.close(); play(trialCfg(tr)); } }, !open ? "Locked" : got ? "Challenge again" : "Challenge"),
            h("div", { class: "muted", style: "font-size:12px" }, `Each new star: +${STAR_TOK} event tokens`))));
    } else if (sel === "passev") {
      // past passes' events, playable as reruns (this season's pass events are on the Simulation page, owner 2026-12-14)
      const L = passEvents(), cur = curTheme(), themes = [...new Set(L.map((e) => e.theme))];
      const play = (id) => { sfx.ui(); api.close(); window.__game?.openMenu?.("sim", id); };
      main = h("div", { class: "ev-body", style: "--ec:#c77dff" },
        h("div", { class: "ev-hero" }, h("div", { class: "ev-tag" }, "Rally Pass events"), h("div", { class: "ev-name" }, "Pass events"),
          h("div", { class: "muted" }, "Past Rally Passes' events, playable as reruns. This season's pass events are on the Simulation page.")),
        themes.length ? null : h("div", { class: "muted pe-none" }, "No past pass events yet."),
        ...themes.map((th) => {
          const evs = L.filter((e) => e.theme === th), T = PASS_THEMES[th];
          return h("div", { class: "pe-group" },
            h("div", { class: "pe-head" }, h("b", {}, T?.name || th), h("span", { class: "pe-when" + (th === cur ? " now" : "") }, th === cur ? "This season" : "Past pass · rerun")),
            evs.length ? h("div", { class: "pe-list" }, ...evs.map((e) => h("div", { class: "pe-card", style: `--pc:${e.color}` },
              (() => { const a = h("span", { class: "pe-art" }); a.innerHTML = `<svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${e.art}</svg>`; return a; })(),
              h("div", { class: "pe-txt" }, h("b", {}, e.name), h("p", {}, e.desc), h("small", {}, e.prog)),
              h("button", { class: "btn start pe-go", onclick: () => play(e.id) }, "Play"))))
              : h("div", { class: "muted pe-none" }, "This pass has no events yet."));
        }));
    } else if (sel === "op") {
      const all = E.steps.every(([, n], i) => p.event.n[i] >= n);
      const claim = (o) => { showClaimed(claimSet(o), "Events"); redraw(); };
      main = h("div", { class: "ev-body pp-event", style: `--ev:${E.color};--ec:${E.color}` },
        h("div", { class: "pp-evhead" },
          h("div", {}, h("div", { class: "pp-evtag" }, "Weekly operation"), h("div", { class: "pp-evname" }, E.name), h("div", { class: "muted" }, E.blurb),
            h("div", { class: "muted", style: "margin-top:6px;font-size:13px" }, `Every step pays ${STEP_RW.xp} pass XP, ¥${STEP_RW.yen} and ${STEP_TOK} tokens. The finale adds ${FIN_TOK} more tokens.`)),
          h("div", { class: "pp-evfin" + (p.event.fin ? " got" : all ? " ready" : "") },
            h("div", { class: "pp-evfl" }, "Finale reward"), rewardArt(E.fin, "pp-evico", 64), h("div", { class: "pp-evfn" }, rewardName(E.fin)),
            p.event.fin ? h("div", { class: "pp-myen" }, "Claimed") : all ? h("button", { class: "btn hot", onclick: () => claim({ fin: true }) }, "Claim") : h("div", { class: "muted" }, "Finish every step"))),
        h("div", { class: "pp-evsteps" }, ...E.steps.map(([cid, n], i) => {
          const v = p.event.n[i], done = v >= n, got = p.event.got[i];
          return h("div", { class: "pp-mis" + (got ? " done" : done ? " ready" : "") },
            h("div", { class: "pp-mxp" }, h("b", {}, String(STEP_TOK)), h("small", {}, "TOKENS")),
            h("div", { class: "pp-mtext" }, h("div", {}, `${i + 1}. ${COND[cid].text(n)}`), h("div", { class: "pp-mbar" }, h("i", { style: `width:${Math.min(1, v / n) * 100}%` }))),
            h("div", { class: "pp-mside" }, h("div", { class: "pp-mnum" }, `${v}/${n}`),
              done && !got ? h("button", { class: "btn hot pp-mclaim", onclick: () => claim({ ev: [i] }) }, "Claim") : h("div", { class: "pp-myen" }, got ? "Claimed" : `+¥${STEP_RW.yen}`)));
        })));
    } else {
      const tok = p.event.tok || 0, bought = p.event.shop || {};
      main = h("div", { class: "ev-body", style: "--ec:#ffcf5c" },
        h("div", { class: "ev-hero row2" },
          h("div", {}, h("div", { class: "ev-tag" }, "Event shop"), h("div", { class: "ev-name" }, "Token Exchange"),
            h("div", { class: "muted" }, "Spend the tokens from the weekly operation and Court Trial stars. Stock restocks with the weekly event; tokens are kept.")),
          h("div", { class: "tok-have" }, h("span", { class: "tok" }), h("b", {}, String(tok)), h("small", {}, "tokens"))),
        // Rally Pass items (owner: "add the pass token stuff in the token exchange page"): the same buyTier / redoPass as the Pass page
        (() => {
          const P = p.pass || { xp: 0 }, tier = tierOfXp(P.xp), maxed = tier >= TIERS, price = tierPrice(P.xp);
          const card = (art, name, sub, cost, can, go) => h("div", { class: "shop-it pass" },
            h("div", { class: "shop-art pass-art" }, art), h("div", { class: "shop-n" }, name), h("div", { class: "muted", style: "font-size:12px" }, sub),
            h("button", { class: "btn " + (can ? "hot" : ""), disabled: !can, onclick: go }, h("span", { class: "tok sm" }), ` ${cost}`));
          return h("div", {}, h("div", { class: "ev-tag", style: "margin:4px 0 8px" }, "Rally Pass"),
            h("div", { class: "shop-grid" },
              card("+1", maxed ? "Pass bonus reward" : "Pass tier", maxed ? `bonus ${bonusOfXp(P.xp) + 1}` : `tier ${tier} → ${tier + 1}`, price, tok >= price,
                () => { if (buyTier()) { sfx.summon(2); redraw(); } }),
              maxed ? card("↺", "Redo pass", "back to tier 0, earn every reward again" + (P.redo ? ` · done ${P.redo}×` : ""), REDO_TOK, tok >= REDO_TOK,
                () => { if (confirm(`Redo the Rally Pass for ${REDO_TOK} tokens? You go back to tier 0 and can earn every reward again.`) && redoPass()) { sfx.summon(3); redraw(); } }) : null,
              // past passes you unlocked (Battle passes) and maxed can be redone too (owner 2026-12-14)
              ...Object.entries(p.arc || {}).filter(([th, A]) => th !== curTheme() && tierOfXp(A.xp) >= TIERS).map(([th, A]) =>
                card("↺", `Redo ${PASS_THEMES[th]?.name || th} pass`, "past pass back to tier 0, earn every reward again" + (A.redo ? ` · done ${A.redo}×` : ""), REDO_TOK, tok >= REDO_TOK,
                  () => { if (confirm(`Redo the ${PASS_THEMES[th]?.name || th} pass for ${REDO_TOK} tokens? You go back to tier 0 and can earn every reward again.`) && redoArc(th)) { sfx.summon(3); redraw(); } }))),
            h("div", { class: "ev-tag", style: "margin:14px 0 8px" }, "This week's stock"));
        })(),
        h("div", { class: "shop-grid" }, ...SHOP.map((it) => {
          const left = it.stock - (bought[it.id] || 0), can = left > 0 && tok >= it.cost;
          return h("div", { class: "shop-it" + (left ? "" : " sold") },
            rewardArt(it.r, "shop-art", 56), h("div", { class: "shop-n" }, rewardName(it.r)), h("div", { class: "muted", style: "font-size:12px" }, `${left} / ${it.stock} left this week`),
            h("button", { class: "btn " + (can ? "hot" : ""), disabled: !can, onclick: () => {
              update((q) => { state(); const e = q.event, b = (e.shop = e.shop || {}); if ((e.tok || 0) >= it.cost && (b[it.id] || 0) < it.stock) { e.tok -= it.cost; b[it.id] = (b[it.id] || 0) + 1; grant(q, it.r); } });
              sfx.summon(1); redraw(); } }, h("span", { class: "tok sm" }), ` ${it.cost}`));
        })));
    }
    page.innerHTML = "";
    page.append(
      h("div", { class: "pp-head" },
        h("div", { class: "pp-title" }, h("div", { class: "pp-name" }, "Events"), h("div", { class: "pp-season" }, "Limited-time events · play, sign in, collect")),
        h("button", { class: "x", style: "margin-left:auto", onclick: () => { sfx.ui(); api.close(); } }, "✕")),
      h("div", { class: "ev-main" }, nav, main));
  };
  draw();
  host.append(page);
  return api;
}

// the match setup of a trial stage (main.startMatch)
export function trialCfg(tr) {
  const c = tr.cfg, B = c.boss ? BOSSES[c.boss] : null;
  const k = c.k || 1;
  return { type: "casual", size: c.size, level: c.level ?? B?.level, points: c.points, boss: c.boss, bossPick: !!c.boss, solo: !!c.solo, trial: tr.id, bossLevel: c.boss ? c.level : undefined,
    foeMul: k > 1 ? { move: k, reach: k, shot: k, cd: 1 / k } : undefined };
}
