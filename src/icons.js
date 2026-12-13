// One line-icon set for the whole UI: 24px grid, 1.75 stroke, currentColor (takes the text color it sits in).
import { h } from "./ui.js";

const S = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  play: `<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>`,
  friends: S(`<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.4-3.4 2.7-5.3 5.5-5.3s5.1 1.9 5.5 5.3"/><circle cx="16.8" cy="9.5" r="2.5"/><path d="M15.6 14.1c2.6.1 4.4 1.8 4.9 4.9"/>`),
  pass: S(`<path d="M4 7.5a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 7.5v2a2.5 2.5 0 0 0 0 5v2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2a2.5 2.5 0 0 0 0-5z"/><path d="M12 9.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z"/>`),
  lock: S(`<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>`),
  shop: S(`<path d="M5.5 8.5h13l-1 11h-11z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>`),
  summon: S(`<circle cx="12" cy="11" r="6.5"/><circle cx="12" cy="11" r="2.6"/><path d="M6.5 20.5h11"/><path d="M9 20.5l1-3M15 20.5l-1-3"/>`),          // the shrine portal
  loadout: S(`<ellipse cx="9.5" cy="8.5" rx="5" ry="6" transform="rotate(-35 9.5 8.5)"/><path d="M6.8 5.7l5.4 5.4M5.3 8.6l4.4 4.4M9.4 4.3l4.4 4.4"/><path d="M13.6 13.4l6 6"/>`),   // racket
  custom: S(`<path d="M8.5 4.5l-4.5 2.5 1.6 4 2.4-1v10h8V10l2.4 1 1.6-4-4.5-2.5c-.4 1.6-1.8 2.6-3.5 2.6s-3.1-1-3.5-2.6z"/>`),   // shirt
  log: S(`<path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14.5 3v4.5H19M8.5 11h7M8.5 14.5h7M8.5 18h4.5"/>`),
  help: S(`<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1.9-1.1 1.7v.4"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/>`),
  keyboard: S(`<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 9.5h.01M9.3 9.5h.01M12.6 9.5h.01M15.9 9.5h.01M18 9.5h.01M6 12.5h.01M18 12.5h.01M8.5 15h7"/><path d="M9.3 12.5h5.3"/>`),
  shuttle: S(`<circle cx="12" cy="18" r="2.6"/><path d="M9.6 16.8L6 5.5h12l-3.6 11.3"/><path d="M10 5.5l1 11M14 5.5l-1 11"/>`),
  shuttles: S(`<circle cx="9" cy="18" r="2.2"/><path d="M7 17L4 7.5h10L11 17"/><path d="M15.5 16.5l3-9.5"/><circle cx="17.2" cy="18" r="1.8"/><path d="M14 7.5h6.5"/>`),
  replay: S(`<circle cx="12" cy="12" r="8.5"/><path d="M10 8.8v6.4l5.2-3.2z" fill="currentColor"/><path d="M3.5 12H2M22 12h-1.5"/>`),
  players: S(`<path d="M4 20V12h4v8M10 20V6h4v14M16 20v-5h4v5"/><path d="M3 20h18"/><path d="M12 2.5l.8 1.6 1.7.2-1.25 1.2.3 1.7-1.55-.8-1.55.8.3-1.7L9.5 4.3l1.7-.2z" fill="currentColor" stroke="none"/>`),
  clover: S(`<path d="M12 12c-2.8-.2-4.6-1.7-4.6-3.6A2.4 2.4 0 0 1 12 7.1a2.4 2.4 0 0 1 4.6 1.3c0 1.9-1.8 3.4-4.6 3.6z"/><path d="M12 12c-2.8.2-4.6 1.7-4.6 3.6A2.4 2.4 0 0 0 12 16.9a2.4 2.4 0 0 0 4.6-1.3c0-1.9-1.8-3.4-4.6-3.6z"/><path d="M12 12l2.5 8.5"/>`),
  gear: S(`<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.3"/>`),
  book: S(`<path d="M4 5.5c2.7-1 5.3-1 8 .7 2.7-1.7 5.3-1.7 8-.7v13c-2.7-1-5.3-1-8 .7-2.7-1.7-5.3-1.7-8-.7z"/><path d="M12 6.2v13"/>`),
  social: S(`<circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M8.2 11l7.6-3.8M8.2 13l7.6 3.8"/>`),
  trade: S(`<path d="M4 8.5h14l-3.5-3.5"/><path d="M20 15.5H6l3.5 3.5"/>`),
  holo: S(`<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>`),
};
// Toy UI skin (dev.html → Game switches → UI style "Toy", owner's sprite sheet): chunky filled icons, shown instead of the
// line icons when <html> has .skin-toy (both are in the markup; CSS picks one).
const F = (d) => `<svg viewBox="0 0 24 24" fill="currentColor" stroke="none">${d}</svg>`;
const T = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
Object.assign(ICONS, {
  t_play: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="currentColor" opacity=".28"/><circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.6 7.4v9.2l7.3-4.6z" fill="currentColor"/></svg>`,
  t_party: F(`<circle cx="12" cy="7.2" r="3.6"/><path d="M5.6 20.5c0-4.3 2.9-7 6.4-7s6.4 2.7 6.4 7z"/><circle cx="4.8" cy="9.6" r="2.6"/><path d="M.4 19.4c0-3.2 1.9-5.3 4.4-5.3.9 0 1.7.2 2.4.7-1.3 1.3-2.1 2.9-2.4 4.6z"/><circle cx="19.2" cy="9.6" r="2.6"/><path d="M23.6 19.4c0-3.2-1.9-5.3-4.4-5.3-.9 0-1.7.2-2.4.7 1.3 1.3 2.1 2.9 2.4 4.6z"/>`),
  t_globe: T(`<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5"/><path d="M2.5 12h19M4 7h16M4 17h16"/>`),
  t_cal: T(`<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M12 11.6l1.1 2.2 2.4.3-1.8 1.6.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.6 2.4-.3z" fill="currentColor" stroke-width="1"/>`),
  t_ticket: F(`<path d="M2.5 7.5A1.5 1.5 0 0 1 4 6h16a1.5 1.5 0 0 1 1.5 1.5v2.2a2.4 2.4 0 0 0 0 4.6v2.2A1.5 1.5 0 0 1 20 18H4a1.5 1.5 0 0 1-1.5-1.5v-2.2a2.4 2.4 0 0 0 0-4.6z" transform="rotate(-18 12 12)"/><path d="M10 7.6l1 9" stroke="#0004" stroke-width="1.3" stroke-dasharray="1.6 1.6" transform="rotate(-18 12 12)"/>`),
  t_sparkle: F(`<path d="M11 2.5c.6 4.6 2.4 6.6 7 7.4-4.6.8-6.4 2.8-7 7.6-.6-4.8-2.4-6.8-7-7.6 4.6-.8 6.4-2.8 7-7.4z"/><path d="M18.5 14.5c.3 2 1 2.8 3 3.1-2 .3-2.7 1.1-3 3.2-.3-2.1-1-2.9-3-3.2 2-.3 2.7-1.1 3-3.1z"/>`),
  t_rackets: T(`<ellipse cx="7.6" cy="7.4" rx="4.2" ry="5" transform="rotate(-40 7.6 7.4)"/><path d="M10.4 10.6l9.6 10M5.4 5.4l4.4 4.4M8.6 4.6L5 8.2"/><ellipse cx="16.4" cy="7.4" rx="4.2" ry="5" transform="rotate(40 16.4 7.4)"/><path d="M13.6 10.6L4 20.6M18.6 5.4l-4.4 4.4M15.4 4.6L19 8.2"/>`),
  t_chat: F(`<path d="M4 4h16a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 20 18h-9l-5 4v-4H4a2.5 2.5 0 0 1-2.5-2.5v-9A2.5 2.5 0 0 1 4 4z"/><circle cx="7.5" cy="11" r="1.5" fill="#0005"/><circle cx="12" cy="11" r="1.5" fill="#0005"/><circle cx="16.5" cy="11" r="1.5" fill="#0005"/>`),
  t_brush: F(`<path d="M20.6 2.6c.8.8-6.8 10.2-8.4 11.6l-2.4-2.4C11.2 10.2 19.8 1.8 20.6 2.6z"/><path d="M8.6 13c1.6 0 3 1.3 3 3 0 3.2-3.6 5.4-8.6 5 1.8-1.3 1.6-3.2 2.2-4.6.6-1.5 1.8-3.4 3.4-3.4z"/>`),
  t_bolt: F(`<path d="M13.6 1.8L4.8 13.4h6l-1.6 8.8 9-12h-6.1z"/>`),
  t_log: F(`<path fill-rule="evenodd" d="M6 2.5h9.5L20 7v13a1.6 1.6 0 0 1-1.6 1.6H6A1.6 1.6 0 0 1 4.4 20V4.1A1.6 1.6 0 0 1 6 2.5zm2 7.2v2h8v-2zm0 3.8v2h8v-2zm0 3.8v2h5.5v-2zM14.8 3.6V8h4.1z"/>`),
  t_help: F(`<path d="M12 2.2a7 7 0 0 1 7 6.6c0 3-2 4.3-3.4 5.2-1.1.7-1.4 1.1-1.4 2.2v.6H9.6v-.8c0-2.5 1.3-3.6 2.7-4.5 1.1-.7 1.8-1.2 1.8-2.4a2.1 2.1 0 0 0-4.2-.1H5.2A6.8 6.8 0 0 1 12 2.2z"/><circle cx="11.9" cy="20.2" r="2.1"/>`),
  t_gear: F(`<path fill-rule="evenodd" d="M10.3 1.8h3.4l.5 2.8 1.8.8 2.4-1.6 2.4 2.4-1.6 2.4.8 1.8 2.8.5v3.4l-2.8.5-.8 1.8 1.6 2.4-2.4 2.4-2.4-1.6-1.8.8-.5 2.8h-3.4l-.5-2.8-1.8-.8-2.4 1.6-2.4-2.4 1.6-2.4-.8-1.8-2.8-.5v-3.4l2.8-.5.8-1.8-1.6-2.4 2.4-2.4 2.4 1.6 1.8-.8zM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"/>`),
  t_skull: F(`<path fill-rule="evenodd" d="M12 4.5c4.4 0 7.5 3 7.5 7 0 2.4-1.1 4.2-2.6 5.2v2.6c0 .9-.7 1.6-1.6 1.6H8.7c-.9 0-1.6-.7-1.6-1.6v-2.6c-1.5-1-2.6-2.8-2.6-5.2 0-4 3.1-7 7.5-7zm-3.3 6.3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6.6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 15l-1.2 2.2h2.4z"/><path d="M4.6 7.6C2.4 6.6 1.6 4.2 2 1.8c1 1.8 2.6 2.8 4.6 3.1zM19.4 7.6c2.2-1 3-3.4 2.6-5.8-1 1.8-2.6 2.8-4.6 3.1z"/>`),
  t_gift: F(`<path d="M3 9h18v3.6H3zM4.4 13.8h15.2V21H4.4z"/><path d="M12 9c-1-3.2-4.6-5.4-5.8-3.6C5.2 7 8 8.6 12 9zm0 0c1-3.2 4.6-5.4 5.8-3.6C18.8 7 16 8.6 12 9z"/><path d="M10.7 9h2.6v12h-2.6z" fill="#0003"/>`),
});
// Menu icons drawn after the owner's gacha-UI refs (images 63/64: cream, filled, a few cut-outs). Original shapes, same motifs:
// Events = pennant + sparkles, Store = cart with a sparkle, Pass = turntable (the "podcast" pass), Summon = compass star.
const W = (d) => `<svg viewBox="0 0 24 24" fill="currentColor" stroke="none">${d}</svg>`;
Object.assign(ICONS, {
  w_events: W(`<path fill-rule="evenodd" d="M8.4 9.2L20.4 7.6l-2.3 5.6 2.7 6.4-11.6 1.6zM11 11.6l1.5-.2 1.9 8.1-1.5.2zM14.6 11.1l1.5-.2 1.9 8.1-1.5.2z"/><rect x="5.6" y="8.6" width="1.8" height="14" rx=".9"/><path d="M5 1.2c.4 2.5 1.3 3.4 3.6 3.8-2.3.4-3.2 1.3-3.6 3.8-.4-2.5-1.3-3.4-3.6-3.8 2.3-.4 3.2-1.3 3.6-3.8z"/><path d="M11 1.4c.2 1.3.7 1.8 1.9 2-1.2.2-1.7.7-1.9 2-.2-1.3-.7-1.8-1.9-2 1.2-.2 1.7-.7 1.9-2z"/>`),
  w_shop: W(`<path fill-rule="evenodd" d="M3 9.2h15.4l-1.8 6.6H5.2zM6.6 10.8l.5 3.4h1.3l-.4-3.4zM10.4 10.8v3.4h1.4v-3.4zM14.6 10.8l-.6 3.4h1.3l.7-3.4z"/><path d="M18.4 9.2l1.6-4.6h2.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><rect x="4.4" y="16.6" width="13.4" height="1.8" rx=".9"/><circle cx="7.4" cy="20.6" r="1.7"/><circle cx="15" cy="20.6" r="1.7"/><path d="M10.7 1.2c.4 2.4 1.2 3.3 3.5 3.6-2.3.4-3.1 1.3-3.5 3.7-.4-2.4-1.2-3.3-3.5-3.7 2.3-.3 3.1-1.2 3.5-3.6z"/>`),
  w_pass: W(`<rect x="2.6" y="2.8" width="18.8" height="17" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path fill-rule="evenodd" d="M10.8 4.8a6.6 6.6 0 1 1 0 13.2 6.6 6.6 0 0 1 0-13.2zm0 1.7a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8zm0 1.4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/><circle cx="10.8" cy="11.4" r=".6"/><path d="M18.6 6v8.4l-3.3 3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18.6" cy="5.6" r="1.5"/><rect x="4" y="21.4" width="16" height="1.2" rx=".6"/>`),
  w_loadout: W(`<path fill-rule="evenodd" d="M9.6 1.6c3.7 0 6.4 2.5 6.4 5.9 0 2.6-1.6 4.7-4 5.6l-.7 2.6-1.8-.5.6-2c-.2 0-.3 0-.5 0-3.6 0-6.4-2.6-6.4-5.9 0-3.3 2.8-5.7 6.4-5.7zm0 1.9c-2.5 0-4.5 1.7-4.5 3.9s2 4 4.5 4 4.5-1.8 4.5-4-2-3.9-4.5-3.9z"/><path d="M6.6 5.2l5.8 4.6M5.6 7.6l4.6 3.6M8.4 3.9l5 4M12.6 4.4L6.4 10.4M14.2 6.4L9 11.4M10.6 3.6L5.4 8.4" fill="none" stroke="currentColor" stroke-width=".9"/><path d="M9.4 14.8l2.4.7-2.2 7.4-2.4-.7z"/>`),
  w_social: W(`<circle cx="8.6" cy="7.6" r="3.6"/><path d="M1.8 20.4c0-4.4 3-7.2 6.8-7.2s6.8 2.8 6.8 7.2z"/><circle cx="17" cy="8.8" r="2.9"/><path d="M16.9 20.4c0-2.6-.7-4.8-2-6.4.9-.4 1.6-.5 2.4-.5 3 0 5 2.4 5 6.9z"/>`),
  w_summon: W(`<circle cx="12" cy="12" r="7.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path fill-rule="evenodd" d="M12 .8l2.4 8.8 8.8 2.4-8.8 2.4-2.4 8.8-2.4-8.8L.8 12l8.8-2.4zM12 9.3L9.3 12l2.7 2.7 2.7-2.7z"/><path d="M17.6 4.6l1.8 0 0 1.8zM6.4 4.6l-1.8 0 0 1.8zM17.6 19.4l1.8 0 0-1.8zM6.4 19.4l-1.8 0 0-1.8z"/>`),
});
export const iconEl = (k, cls = "") => { const s = h("span", { class: "ico " + cls }); s.innerHTML = ICONS[k] || ""; return s; };
// both icon sets in one button: the line icon (classic skin) and the toy icon (skin-toy)
export const icon2 = (k, t) => [iconEl(k, "ic-classic"), iconEl(t, "ic-toy")];
