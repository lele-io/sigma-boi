// Illustrated technique icons (owner's ask: each icon shows what the technique IS, e.g. Gomu Gomu = the Gum-Gum fruit,
// Sandevistan = the spine implant). Full-color toon drawings, 64×64 viewBox, ink outlines. No gradients / ids, so the
// same icon can sit in the page many times. Settings → Technique icons switches back to the line glyphs (skills.js `G`).
const K = "#16121c";                                   // ink outline
const o = (w = 2) => `stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const swirl = (cx, cy, r, c) => `<path d="M${cx - r} ${cy}a${r} ${r} 0 1 1 ${r} ${r}a${r * .55} ${r * .55} 0 1 1 ${r * .55}-${r * .55}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`;
const bolt = (d, c, w = 0) => `<path d="${d}" fill="${c}" ${w ? o(w) : ""}/>`;
const ball = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${o()}/>`;

export const ART = {
  // ---- JoJo Rally Pass (2026-12-15)
  // ORA Rush: Star Platinum's studded purple fist, with more fists and speed lines behind it
  ora: `<path d="M2 14h14M2 24h9M2 42h9M2 52h14M62 8L50 14M62 56l-12-6" stroke="#c9b8ff" stroke-width="2.6" stroke-linecap="round"/>
    <rect x="36" y="5" width="20" height="18" rx="6" fill="#5a3fc0" ${o()}/><path d="M41 6v8M46 6v8M51 6v8" stroke="${K}" stroke-width="1.6"/><rect x="38" y="43" width="19" height="17" rx="6" fill="#5a3fc0" ${o()}/><path d="M43 44v8M48 44v8M53 44v8" stroke="${K}" stroke-width="1.6"/>
    <path d="M13 27c0-5 3-8 7-8h20c5 0 8 3 8 8v11c0 7-5 11-11 11H24c-7 0-11-4-11-11z" fill="#9a7bff" ${o(2.4)}/><path d="M21.5 20v12M30.5 20v12M39.5 20v12" stroke="${K}" stroke-width="2" stroke-linecap="round"/>
    <path d="M14 36c5-4 14-5 21-3 4 1 4 7 0 7H25" fill="#b8a0ff" ${o()}/><circle cx="17.5" cy="25" r="2.5" fill="#ffd75a" ${o(1.2)}/><circle cx="26" cy="25" r="2.5" fill="#ffd75a" ${o(1.2)}/><circle cx="35" cy="25" r="2.5" fill="#ffd75a" ${o(1.2)}/><circle cx="43.8" cy="25" r="2.5" fill="#ffd75a" ${o(1.2)}/>`,
  // King Crimson: the crimson face behind its white lattice, with Epitaph's little face on the forehead
  kcrimson: `<path d="M32 4c14 0 22 9 22 23 0 8-2 15-6 21l-8 11H24l-8-11c-4-6-6-13-6-21C10 13 18 4 32 4z" fill="#d9304a" ${o(2.4)}/>
    <path d="M16 13l34 33M48 13L14 46M32 25v34M12 32h10M42 32h10" stroke="#ffe6e2" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M22 13c0-5 4-7 10-7s10 2 10 7c0 7-5 13-10 13S22 20 22 13z" fill="#ff7a86" ${o()}/><path d="M26 13l4 2M38 13l-4 2M29 20.500h6" stroke="${K}" stroke-width="2" stroke-linecap="round"/>
    <path d="M14 33l13 4-2 5c-6 1-10-3-11-9zM50 33l-13 4 2 5c6 1 10-3 11-9z" fill="#b8ff9a" ${o()}/><circle cx="22" cy="38.5" r="1.8" fill="${K}"/><circle cx="42" cy="38.5" r="1.8" fill="${K}"/><path d="M24 51c4-3 12-3 16 0l-3 4H27z" fill="#5a0c1c" ${o(1.8)}/>`,
  // Gold Experience Requiem: the golden crowned head with the Stand Arrow set in its brow
  requiem: `<path d="M12 24L6 8l12 7 4-12 10 9 10-9 4 12 12-7-6 16z" fill="#ffd23d" ${o(2.2)}/><path d="M12 24c0-6 8-11 20-11s20 5 20 11v13c0 12-9 22-20 24-11-2-20-12-20-24z" fill="#ffe9a8" ${o(2.4)}/>
    <path d="M12 26c6 2 9 8 9 15 0 6 2 11 5 15-8-3-14-10-14-19zM52 26c-6 2-9 8-9 15 0 6-2 11-5 15 8-3 14-10 14-19z" fill="#ffc21f" ${o(1.8)}/>
    <path d="M32 11l7 11-4.5-1.500V31L32 34l-2.5-3V20.500L25 22z" fill="#fff6d8" ${o(1.8)}/><path d="M18 36l10 3-1 4c-5 1-8-2-9-7zM46 36l-10 3 1 4c5 1 8-2 9-7z" fill="#a04aff" ${o(1.8)}/><path d="M28 52h8" stroke="${K}" stroke-width="2.2" stroke-linecap="round"/>`,
  // Sticky Fingers: a zipper opening a hole into the dark, the gold pull tab at its end
  sticky: `<rect x="4" y="9" width="56" height="46" rx="9" fill="#3f8ae8"/><path d="M13 9h38a9 9 0 0 1 9 9H4a9 9 0 0 1 9-9zM4 46h56a9 9 0 0 1-9 9H13a9 9 0 0 1-9-9z" fill="#7fc0ff"/><rect x="4" y="9" width="56" height="46" rx="9" fill="none" ${o()}/>
    <path d="M4 22c14-4 26 0 34 10-8 10-20 14-34 10z" fill="#1a1030" ${o()}/><circle cx="13" cy="30" r="1.4" fill="#c9b8ff"/><circle cx="21" cy="36" r="1.2" fill="#c9b8ff"/><circle cx="24" cy="29" r="1" fill="#fff"/>
    <path d="M6 20.500l2 4M13 19.500l1 4.500M20 20.500l-.5 4.500M27 23l-1.5 4M33 27l-3 3.500M6 43.500l2-4M13 44.500l1-4.500M20 43.500l-.5-4.500M27 41l-1.5-4M33 37l-3-3.5" stroke="#ffe08a" stroke-width="3" stroke-linecap="round"/>
    <path d="M42 29v6M47 29v6M52 29v6M57 29v6" stroke="#ffe08a" stroke-width="3" stroke-linecap="round"/><rect x="33" y="26" width="10" height="12" rx="3" fill="#ffc21f" ${o()}/><path d="M36 37h6l3 14c.5 5-12.5 5-12 0z" fill="#ffd75a" ${o()}/><circle cx="39" cy="48" r="2.2" fill="#3f8ae8" ${o(1.5)}/>`,
  // Crazy Diamond: a broken pink diamond whose pieces fly back into place
  crazyd: `<path d="M20 12h26l12 15-25 31L8 27z" fill="#ff8ad8" ${o(2.4)}/><path d="M20 12l-12 15h14zM46 12l12 15H44z" fill="#ffb8ea" ${o(1.6)}/><path d="M20 12h26l-2 15H22z" fill="#ffd6f4" ${o(1.6)}/><path d="M22 27h22L33 58z" fill="#ff6ac8" ${o(1.6)}/>
    <path d="M38 12l-5 8 6 7-7 9 5 8-4 14" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M38 12l-5 8 6 7-7 9 5 8-4 14" fill="none" stroke="#7a1f5c" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M2 44l8-3 1 8zM54 44l8 2-6 6zM55 6l6 3-5 5zM6 8l6-2-1 7z" fill="#ffb8ea" ${o(1.6)}/><path d="M14 46l5-3M51 43l-5-3" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
  // Hierophant Green: Emerald Splash, a volley of cut emeralds
  hierophant: `<path d="M4 60L22 42M2 42l12-9M22 62l9-12" stroke="#9affc4" stroke-width="3" stroke-linecap="round" opacity=".85"/>
    <path d="M28 26l14-14 14 2 2 14-14 14-14-2z" fill="#1fc86a" ${o(2.4)}/><path d="M34 27l10-10 8 1 1 8-10 10-8-1z" fill="#8affba" ${o(1.4)}/><path d="M28 26l6 1M42 12l2 5M56 14l-4 4M58 28l-5-2M44 42l-1-6M30 40l5-5" stroke="${K}" stroke-width="1.4"/><path d="M38 27l7-7" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M8 20l7-7 8 1 1 8-7 7-8-1z" fill="#1fc86a" ${o()}/><path d="M12 21l4-4 4 .5.5 4-4 4-4-.5z" fill="#8affba"/><path d="M36 51l6-6 7 1 1 7-6 6-7-1z" fill="#1fc86a" ${o()}/><path d="M40 51.500l3-3 3.5.5.5 3.5-3 3-3.5-.5z" fill="#8affba"/>`,
  // Stone Free: her string woven into a web that holds the shuttle
  stonefree: `<path d="M6 8l52 48M58 8L6 56M32 2v60M2 32h60" stroke="#5ad1ff" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M32 7l18 7 8 18-8 18-18 7-18-7-8-18 8-18zM32 17l11 4 4 11-4 11-11 4-11-4-4-11 4-11z" fill="none" stroke="#9be6ff" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M27 36L13 20l8-1 1-8 8 5 7-5 1 8 8 1-9 16z" transform="rotate(38 32 34)" fill="#f7f8ff" ${o(2.2)}/><path d="M28.5 35L21 19M32 35V16M35.5 35L38 19" transform="rotate(38 32 34)" stroke="#9fb0c8" stroke-width="1.8"/>
    <path d="M25.5 36h13v3a6.5 7 0 0 1-13 0z" transform="rotate(38 32 34)" fill="#e8c98a" ${o(2.2)}/><path d="M26 37.500h12" transform="rotate(38 32 34)" stroke="#2f9ad8" stroke-width="2.6"/>`,
  // Bites the Dust: Killer Queen's pink cat face inside a clock running backwards
  btd: `<circle cx="32" cy="33" r="27" fill="#3a1030" ${o()}/><path d="M32 9a24 24 0 1 1-20 11" fill="none" stroke="#ffd75a" stroke-width="3.4" stroke-linecap="round"/><path d="M8 13l3 12 10-6z" fill="#ffd75a" ${o(1.6)}/>
    <path d="M17 12l10 7h10l10-7 1 18c0 12-7 20-16 21-9-1-16-9-16-21z" fill="#ff9fc8" ${o(2.4)}/><path d="M20 18l5 4-5 4zM44 18l-5 4 5 4z" fill="#c83a7a"/>
    <path d="M20 31l10 2-1 5c-5 1-8-2-9-7zM44 31l-10 2 1 5c5 1 8-2 9-7z" fill="#fff8d8" ${o(1.8)}/><path d="M26 32.800v4.500M38 32.800v4.5" stroke="${K}" stroke-width="2"/><path d="M27 44h10M29.5 42.500v3M34.5 42.500v3" stroke="${K}" stroke-width="1.8" stroke-linecap="round"/>`,
  // Whitesnake: the stolen technique disc, pulled out by two white fingers
  whitesnake: `<circle cx="28" cy="34" r="25" fill="#dfe3f5" ${o(2.4)}/><path d="M28 34L12 15a25 25 0 0 1 13-6zM28 34l16 19a25 25 0 0 1-13 6z" fill="#b8a0ff"/><path d="M28 34L6 24a25 25 0 0 1 6-9zM28 34l22 10a25 25 0 0 1-6 9z" fill="#8fe6ff"/><path d="M28 34L25 9h7zM28 34l3 25h-7z" fill="#ffb8ea"/>
    <circle cx="28" cy="34" r="25" fill="none" ${o(2.4)}/><circle cx="28" cy="34" r="9" fill="#fff" ${o(1.8)}/><circle cx="28" cy="34" r="3.6" fill="${K}"/>
    <path d="M57 7l-13 8c-5 3-2 10 3 8l13-5c5-3 2-13-3-11z" fill="#f4f4ff" ${o()}/><path d="M59 21l-15 6c-5 2-3 9 2 8l14-3c5-2 4-12-1-11z" fill="#f4f4ff" ${o()}/><path d="M52 10.500l3.5 8.500M53 24l2 8.5" stroke="#7a5cff" stroke-width="2.6"/>`,
  // Eight Gates: the inner gate forced open, green power pouring out
  wind: `<path d="M8 56V20l24-12 24 12v36z" fill="#3a2a22" ${o()}/><path d="M14 56V24h36v32" fill="#7dffa0"/><path d="M14 56V24l12 4v28z" fill="#8a5a3a" ${o()}/><path d="M50 56V24l-12 4v28z" fill="#8a5a3a" ${o()}/>
    <path d="M32 50c-3-6 3-9 0-15M27 46c-2-4 2-6 0-10M37 46c2-4-2-6 0-10" fill="none" stroke="#eafff0" stroke-width="2" stroke-linecap="round"/><circle cx="32" cy="16" r="3" fill="#ffd75a" ${o(1.5)}/>`,
  // Metavision: an eye that reads the whole field
  vision: `<path d="M4 32s11-16 28-16 28 16 28 16-11 16-28 16S4 32 4 32z" fill="#f4f0e6" ${o()}/><circle cx="32" cy="32" r="11" fill="#2d6bff" ${o()}/><circle cx="32" cy="32" r="6.5" fill="#ffe24a"/><circle cx="32" cy="32" r="3" fill="${K}"/>
    <path d="M10 32h8M46 32h8M32 8v6M32 50v6M14 14l5 5M50 14l-5 5" stroke="#ffe24a" stroke-width="2" stroke-linecap="round"/><circle cx="29" cy="29" r="1.6" fill="#fff"/>`,
  // Flash Step: a straw sandal leaving afterimages
  blink: `<path d="M4 40h14M2 47h12M6 54h10" stroke="#a6c8ff" stroke-width="3" stroke-linecap="round" opacity=".8"/><path d="M22 46c0-12 10-24 22-26 10-1 16 6 14 14-2 9-14 16-26 18-6 1-10-1-10-6z" fill="#e3c07a" ${o()}/>
    <path d="M28 44c6-1 18-6 24-14M27 38c6-1 15-5 20-12" fill="none" stroke="#a5824a" stroke-width="1.8"/><path d="M40 24c-2 6-4 10-10 14M48 25c-6 6-10 9-18 12" fill="none" stroke="#c0392b" stroke-width="3" stroke-linecap="round"/>`,
  // Iron Wall: two blocking hands above the net
  wall: `<path d="M2 48h60" stroke="#fff" stroke-width="3"/><path d="M4 50h56v10H4z" fill="none" stroke="#c9d3e0" stroke-width="1.2" stroke-dasharray="3 2"/>
    <path d="M12 48V22c0-3 4-3 4 0v-6c0-3 4-3 4 0v-2c0-3 4-3 4 0v4c0-3 4-3 4 0v14l2-3c2-2 5 0 3 3l-5 16z" fill="#ffd2b0" ${o()}/>
    <path d="M36 48l-5-16c-2-3 1-5 3-3l2 3V18c0-3 4-3 4 0v-4c0-3 4-3 4 0v2c0-3 4-3 4 0v6c0-3 4-3 4 0v26z" fill="#ffd2b0" ${o()}/>`,
  // Thunderclap and Flash: a katana in its scabbard, a yellow bolt and the triangle-pattern haori
  thunder: `<path d="M4 64L20 44h40v20z" fill="#ffcf3a"/><path d="M8 64l6-8 6 8zM20 64l6-8 6 8zM32 64l6-8 6 8zM44 64l6-8 6 8zM26 56l6-8 6 8zM38 56l6-8 6 8z" fill="#fff8d8" ${o(1.2)}/>
    <path d="M8 42L50 8" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M8 42L50 8" stroke="#3a2a6a" stroke-width="4" stroke-linecap="round"/><path d="M14 33l7 8" stroke="#ffd75a" stroke-width="4" stroke-linecap="round"/>
    ${bolt("M40 2L28 22h9l-6 16 16-22h-9l6-14z", "#ffe94d", 1.6)}`,
  // Drive Shot: a football curving away
  mirage: `<path d="M6 58c6-30 22-44 42-44" fill="none" stroke="#ff9df5" stroke-width="3" stroke-dasharray="5 4" stroke-linecap="round"/>${ball(46, 18, 13, "#fff")}
    <path d="M46 12l5 4-2 6h-6l-2-6zM46 12V5M51 16l7-2M49 22l4 6M43 22l-4 6M41 16l-7-2" fill="${K}" stroke="${K}" stroke-width="1.6" stroke-linejoin="round"/>`,
  // Fire Tornado: a football wrapped in a spiral of flame
  meteor: `<path d="M8 60c2-14 10-16 8-28 8 6 6 14 12 14-2-8 4-14 2-24 10 8 14 18 12 30 4-4 4-10 4-14 8 8 10 18 4 24z" fill="#ff7a3d" ${o()}/><path d="M18 58c0-8 6-8 6-16 4 6 2 10 6 10 0-4 4-8 4-14 6 6 8 12 6 20z" fill="#ffd34a"/>
    ${ball(36, 46, 10, "#fff")}<path d="M36 41l4 3-1.5 4.5h-5L32 44z" fill="${K}"/>`,
  // Gravity Blade: a shuttlecock yanked down through purple rings of gravity
  gravity: `<ellipse cx="32" cy="50" rx="24" ry="7" fill="none" stroke="#b18cff" stroke-width="3"/><ellipse cx="32" cy="50" rx="14" ry="4" fill="#5a3d9e" opacity=".8"/>
    <path d="M22 8l10 26 10-26z" fill="#fff" ${o()}/><path d="M27 8l5 26M37 8l-5 26" stroke="#c9b8f0" stroke-width="1.4"/><circle cx="32" cy="37" r="5" fill="#b18cff" ${o()}/><path d="M32 43v6M28 46l4 4 4-4" fill="none" stroke="#b18cff" stroke-width="2.5" stroke-linecap="round"/>`,
  // Flow (Blue Lock, Isagi): a soccer ball with the zone's cyan light streaming off it
  flow: `<path d="M2 20c10 2 14 6 18 10M2 32h16M2 44c10-2 14-6 18-10" fill="none" stroke="#5ce1ff" stroke-width="3" stroke-linecap="round"/>${ball(40, 32, 18, "#fff")}
    <path d="M40 24l7.6 5.5-2.9 9h-9.4l-2.9-9zM34 15l6 3.6 6-3.6-6-1zM56 24.500l-1.6 6.8 3.5 4.2.1-5zM50.5 46.500l-.7-6.5-6.5 9.3 3.2-.6zM29.5 46.500l.7-6.5 6.5 9.3-3.2-.6zM24 24.500l1.6 6.8-3.5 4.2-.1-5z" fill="${K}"/><path d="M40 24v-6M47.6 29.500l6.8 1.600M44.7 38.500l4.6 2.800M35.3 38.500l-4.6 2.800M32.4 29.500l-6.8 1.6" stroke="${K}" stroke-width="1.8"/>`,
  // Setter Dump: a volleyball tipped over the tape
  feather: `<path d="M2 46h60" stroke="#fff" stroke-width="3"/><path d="M4 48h56v14H4z" fill="none" stroke="#8a93a0" stroke-width="1.2" stroke-dasharray="3 3"/>${ball(34, 24, 15, "#ffe14a")}
    <path d="M22 16c8 2 16 8 18 22M34 9c-2 8 2 18 13 21M20 30c6-2 14 0 20 8" fill="none" stroke="#2d5bd8" stroke-width="3.5"/>${ball(34, 24, 15, "none")}<path d="M54 40c2-4 2-8 0-12" fill="none" stroke="#fff2c4" stroke-width="2.4" stroke-linecap="round"/>`,
  // Godspeed: a yo-yo crackling with blue lightning
  bolt: `<path d="M32 2v18" stroke="#dfe8ff" stroke-width="2"/>${ball(32, 38, 20, "#4a5a78")}<circle cx="32" cy="38" r="12" fill="#9fb4d8" ${o()}/><circle cx="32" cy="38" r="4" fill="#4a5a78" ${o(1.5)}/>
    <path d="M6 10l8 9-5 2 8 9M58 12l-7 8 5 2-8 10M8 54l8-4-2-4 8-2" fill="none" stroke="#7ad7ff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`,
  // Phantom Shot: a basketball fading out mid-flight
  phantom: `<circle cx="20" cy="40" r="14" fill="#ff8a2a" opacity=".25"/><circle cx="20" cy="40" r="14" fill="none" stroke="#c3a6ff" stroke-width="2" stroke-dasharray="3 3"/>
    ${ball(42, 24, 16, "#ff8a2a")}<path d="M26 24h32M42 8v32M30 13c5 6 5 16 0 22M54 13c-5 6-5 16 0 22" fill="none" stroke="${K}" stroke-width="2"/>
    <path d="M26 24a16 16 0 0 0 16 16V8a16 16 0 0 0-16 16z" fill="#1b1830" opacity=".55"/>`,
  // Tsubame Gaeshi: a tennis ball and the swallow it turns into
  cyclone: `${ball(22, 42, 14, "#d8f24a")}<path d="M10 34c8 4 16 4 24 0M10 50c8-4 16-4 24 0" fill="none" stroke="#fff" stroke-width="2.4"/>
    <path d="M30 22c6-10 16-14 30-14-6 4-10 8-12 12 4 0 8 2 10 4-8 0-14 2-18 6-2-4-6-6-10-8z" fill="#1d2440" ${o(1.6)}/><path d="M42 26c-2-2-6-3-10-4" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M28 28c4-4 6-2 6-2" fill="none" stroke="#57ffc8" stroke-width="2"/>`,
  // Ice World: a jagged cluster of ice crystals
  frost: `<path d="M32 4l8 22-8 34-8-34z" fill="#bff6ff" ${o()}/><path d="M32 4l8 22-8 34z" fill="#6fd8f0"/><path d="M14 22l10 10-2 26-10-22z" fill="#bff6ff" ${o()}/><path d="M50 22l-10 10 2 26 10-22z" fill="#6fd8f0" ${o()}/>
    <path d="M4 58h56" stroke="#9ff3ff" stroke-width="3" stroke-linecap="round"/><path d="M29 14l3-4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
  // Getsuga Tensho: the cleaver blade and the crescent moon fang it fires
  splitter: `<path d="M58 6C66 30 50 52 22 58c18-12 28-30 28-50z" fill="#7ad0ff" opacity=".9" ${o(1.6)}/>
    <path d="M10 56L34 10l8 4-22 46z" fill="#e6ecf2" ${o()}/><path d="M34 10l8 4" stroke="${K}" stroke-width="2"/><path d="M8 60l4-8 6 3-4 8z" fill="${K}"/><path d="M17 52l6 3" stroke="#d8d8d8" stroke-width="2"/>`,
  // Gomu Gomu no Pistol: the Gum-Gum fruit (purple, swirled, curly stem)
  rubber: `<path d="M32 14c14 0 24 9 24 22S46 58 32 58 8 49 8 36s10-22 24-22z" fill="#8a3ec4" ${o()}/>
    ${swirl(20, 30, 5, "#e0b4ff")}${swirl(36, 26, 5, "#e0b4ff")}${swirl(44, 42, 5, "#e0b4ff")}${swirl(24, 46, 5, "#e0b4ff")}
    <path d="M32 14c0-6 4-8 8-8s4 4 1 5-3-2-1-3" fill="none" stroke="#3a8a3a" stroke-width="3" stroke-linecap="round"/><path d="M30 14c-6-6-14-4-16 0 6 2 12 2 16 0z" fill="#4fb84f" ${o(1.6)}/>`,
  // Black Flash: a fist landing in black lightning with red sparks
  spark: `<path d="M4 18l14 8-6 4 16 8-4 4 14 6M60 10L44 22l6 4-14 10M58 58L42 44l-2 6-8-8" fill="none" stroke="#ff3355" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M4 18l14 8-6 4 16 8-4 4 14 6M60 10L44 22l6 4-14 10M58 58L42 44l-2 6-8-8" fill="none" stroke="${K}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M22 30h18c4 0 6 3 6 6v6c0 4-3 6-6 6H26c-4 0-6-2-6-6v-8c0-2 1-4 2-4z" fill="#ffd2b0" ${o()}/><path d="M26 30v8M32 30v8M38 30v8" stroke="${K}" stroke-width="1.6"/>`,
  // Black Form: the black five-leaf grimoire
  demon: `<path d="M12 8h36c3 0 4 2 4 4v44c0 2-1 4-4 4H12z" fill="#1d1a24" ${o()}/><path d="M12 8v52" stroke="#5a4e6e" stroke-width="4"/>
    <g fill="#2e2a3c" stroke="#9a7bff" stroke-width="1.6"><circle cx="32" cy="24" r="5"/><circle cx="41" cy="31" r="5"/><circle cx="37" cy="41" r="5"/><circle cx="27" cy="41" r="5"/><circle cx="23" cy="31" r="5"/></g>
    <path d="M32 33v16" stroke="#9a7bff" stroke-width="2"/><path d="M16 12l4 4M46 12l-4 4M16 56l4-4M46 56l-4-4" stroke="#c9b8ff" stroke-width="1.5"/>`,
  // Conqueror's Haki: a straw hat in a storm of black-and-red lightning
  haki: `<path d="M6 10l10 8-4 4 10 6M58 8l-10 10 4 3-10 7M4 54l12-6-2-4 10-2M60 52l-12-6 2-4-10-2" fill="none" stroke="#e8282e" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M6 10l10 8-4 4 10 6M58 8l-10 10 4 3-10 7M4 54l12-6-2-4 10-2M60 52l-12-6 2-4-10-2" fill="none" stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <ellipse cx="32" cy="38" rx="24" ry="8" fill="#f2cf6a" ${o()}/><path d="M18 36c0-10 6-16 14-16s14 6 14 16c-6 3-22 3-28 0z" fill="#f2cf6a" ${o()}/><path d="M18 34c8 3 20 3 28 0l-.5-4c-8 3-19 3-27 0z" fill="#d8262e" ${o(1.4)}/>`,
  // Domain Expansion: the hand sign (crossed fingers) against a void
  domain: `<circle cx="32" cy="32" r="28" fill="#140a3a" ${o()}/><circle cx="32" cy="32" r="22" fill="none" stroke="#5a3dff" stroke-width="2" stroke-dasharray="2 4"/>
    <path d="M24 60V40c0-3 2-5 5-5h8c3 0 5 2 5 5v20" fill="#ffd2b0" ${o()}/><path d="M28 36L36 10c1-3 5-2 4 1l-6 25" fill="#ffd2b0" ${o()}/><path d="M36 36L26 12c-1-3 3-4 4-1l8 25" fill="#ffd2b0" ${o()}/>
    <circle cx="14" cy="20" r="1.4" fill="#fff"/><circle cx="50" cy="16" r="1" fill="#fff"/><circle cx="52" cy="44" r="1.4" fill="#fff"/>`,
  // Demon-Slayer Sword: the huge, rusty black greatsword
  anti: `<path d="M44 4l14 2-30 38-8-8z" fill="#2a2a30" ${o()}/><path d="M44 4l14 2-26 33" fill="none" stroke="#5c5c66" stroke-width="2"/><path d="M40 20l3 2M34 28l2 3M48 10l2 2" stroke="#8a4a2a" stroke-width="2.4"/>
    <path d="M14 34l16 16-4 4-16-16z" fill="#5a4630" ${o()}/><path d="M18 46L6 58" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M18 46L6 58" stroke="#8a2a2a" stroke-width="4" stroke-linecap="round"/>`,
  // Sandevistan: the spine-mounted implant, its vertebrae lit green
  overclock: `<path d="M32 4v56" stroke="#3a4048" stroke-width="6" stroke-linecap="round"/>
    ${[8, 17, 26, 35, 44].map((y) => `<path d="M20 ${y}h24l-3 6H23z" fill="#4c5560" ${o(1.6)}/><path d="M24 ${y + 3}h16" stroke="#3dff8a" stroke-width="2.4" stroke-linecap="round"/>`).join("")}
    <path d="M24 53h16l-4 8h-8z" fill="#4c5560" ${o(1.6)}/><path d="M14 14v34M50 14v34" stroke="#3dff8a" stroke-width="1.6" stroke-dasharray="2 3" opacity=".7"/>`,
  // Quickhack: a cyberdeck chip spitting a short circuit
  quickhack: `<rect x="12" y="16" width="40" height="32" rx="4" fill="#0f2a34" ${o()}/><rect x="20" y="24" width="24" height="16" fill="#00f0ff" opacity=".25" stroke="#00f0ff" stroke-width="1.6"/>
    <path d="M18 16v-6M26 16v-6M34 16v-6M42 16v-6M18 48v6M26 48v6M34 48v6M42 48v6M12 24H6M12 32H6M12 40H6M52 24h6M52 32h6M52 40h6" stroke="#8adfe8" stroke-width="2"/>
    ${bolt("M34 22l-8 10h6l-4 8 10-11h-6z", "#00f0ff", 1.2)}`,
  // Berserk: a combat implant chip with a red skull
  berserk: `<path d="M10 14l6-6h32l6 6v36l-6 6H16l-6-6z" fill="#2a1416" ${o()}/><path d="M32 18c8 0 12 5 12 11 0 4-2 6-4 7v5H24v-5c-2-1-4-3-4-7 0-6 4-11 12-11z" fill="#ff3b3b" ${o(1.6)}/>
    <circle cx="27" cy="29" r="3" fill="${K}"/><circle cx="37" cy="29" r="3" fill="${K}"/><path d="M28 41v-4M32 41v-4M36 41v-4" stroke="${K}" stroke-width="1.4"/><path d="M4 22h6M4 42h6M54 22h6M54 42h6" stroke="#ff3b3b" stroke-width="2.4"/>`,
  // Attack Titan: the titan's face, long hair and lipless grin
  titan: `<path d="M14 26c0-12 8-20 18-20s18 8 18 20v12c0 10-8 20-18 20S14 48 14 38z" fill="#e8a882" ${o()}/><path d="M12 32c0-18 8-28 20-28s20 10 20 28l-4-12-6-6-10-2-10 2-6 6z" fill="#3a2a1e" ${o(1.6)}/>
    <path d="M20 30l8 2M44 30l-8 2" stroke="${K}" stroke-width="2.4"/><circle cx="25" cy="34" r="2.2" fill="#3fbf6a"/><circle cx="39" cy="34" r="2.2" fill="#3fbf6a"/>
    <path d="M18 44h28v6H18z" fill="#fff" ${o(1.6)}/><path d="M22 44v6M26 44v6M30 44v6M34 44v6M38 44v6M42 44v6" stroke="${K}" stroke-width="1"/>`,
  // Armored Titan: the hardened plates of its face
  armored: `<path d="M14 22c0-10 8-18 18-18s18 8 18 18v18c0 12-8 20-18 20S14 52 14 40z" fill="#e8dcc0" ${o()}/>
    <path d="M14 30h36M32 4v26M20 30l-2 18M44 30l2 18M22 48h20" stroke="#8a7a5a" stroke-width="2"/><path d="M20 26l9 2M44 26l-9 2" stroke="${K}" stroke-width="2.6"/><circle cx="26" cy="23" r="2" fill="#ff6a3d"/><circle cx="38" cy="23" r="2" fill="#ff6a3d"/>
    <path d="M24 40h16v6H24z" fill="#5a4a3a" ${o(1.4)}/>`,
  // Colossal Titan: the skinless face in a cloud of steam
  colossal: `<path d="M4 20c4-8 12-8 14-4 2-8 12-10 14-4M44 10c6-4 14 0 14 8M2 44c2 6 8 8 12 6" fill="none" stroke="#e8e4e0" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M18 26c0-10 6-16 14-16s14 6 14 16v14c0 10-6 18-14 18s-14-8-14-18z" fill="#d84a3a" ${o()}/><path d="M24 22v10M28 18v12M36 18v12M40 22v10M22 40c2 6 6 8 10 8s8-2 10-8" fill="none" stroke="#8a1e1a" stroke-width="1.6"/>
    <circle cx="26" cy="32" r="2.4" fill="#fff4c0" ${o(1)}/><circle cx="38" cy="32" r="2.4" fill="#fff4c0" ${o(1)}/><path d="M24 42h16v4H24z" fill="#fff" ${o(1.2)}/>`,
  // ODM Gear: the gas canisters and grip, anchors firing out
  odm: `<path d="M18 30L4 4M46 30L60 4" stroke="#9aa6b0" stroke-width="1.6"/><path d="M2 2l4 0 0 4M62 2l-4 0 0 4" fill="none" stroke="${K}" stroke-width="2"/>
    <rect x="6" y="34" width="16" height="22" rx="7" fill="#9aa6b0" ${o()}/><rect x="42" y="34" width="16" height="22" rx="7" fill="#9aa6b0" ${o()}/>
    <rect x="22" y="28" width="20" height="10" rx="3" fill="#5a4630" ${o()}/><circle cx="32" cy="33" r="3" fill="#ffd75a" ${o(1.2)}/><path d="M28 38l-2 20 6-4 6 4-2-20" fill="#cfd6dc" ${o(1.6)}/>`,
  // Leo Rugiens: a lion's head made of fire
  flame: `<path d="M32 4c4 6 10 4 12 0 2 6 8 8 12 6-2 6 2 10 6 12-6 2-6 8-4 12-6 0-8 6-8 10-6-2-10 2-12 6-2-4-6-8-12-6 0-4-2-10-8-10 2-4 2-10-4-12 4-2 8-6 6-12 4 2 10 0 12-6z" fill="#ff5a2a" ${o()}/>
    <circle cx="32" cy="30" r="13" fill="#ffd34a" ${o(1.6)}/><path d="M26 27l3 1M38 27l-3 1" stroke="${K}" stroke-width="2.4"/><path d="M29 34h6l-3 3z" fill="${K}"/><path d="M28 39c2 2 6 2 8 0" fill="none" stroke="${K}" stroke-width="1.6"/>`,
  // Spatial Magic: two linked portals
  portal: `<ellipse cx="16" cy="32" rx="10" ry="22" fill="#2a1240" stroke="#c77dff" stroke-width="3.5"/><ellipse cx="48" cy="32" rx="10" ry="22" fill="#2a1240" stroke="#c77dff" stroke-width="3.5"/>
    <ellipse cx="16" cy="32" rx="5" ry="14" fill="#7a3ac4" opacity=".7"/><ellipse cx="48" cy="32" rx="5" ry="14" fill="#7a3ac4" opacity=".7"/><path d="M20 32h22M36 26l6 6-6 6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Valkyrie Armor: a winged helm of water
  valkyrie: `<path d="M18 30C6 26 2 16 4 8c6 6 12 8 16 14zM46 30c12-4 16-14 14-22-6 6-12 8-16 14z" fill="#bfefff" ${o(1.6)}/>
    <path d="M32 10c10 0 16 8 16 18v14c0 8-6 16-16 18-10-2-16-10-16-18V28c0-10 6-18 16-18z" fill="#5ad1ff" ${o()}/><path d="M22 32h20v6H22z" fill="#0f3a5a"/><path d="M32 12v18" stroke="#e8f9ff" stroke-width="2.4"/><path d="M24 46c4 4 12 4 16 0" fill="none" stroke="#e8f9ff" stroke-width="1.8"/>`,
  // Spirit of Zephyr: the little wind spirit (a green bird of air)
  zephyr: `<path d="M2 50h20M6 58h22M2 42h12" stroke="#7dffb0" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
    <path d="M22 40c0-12 10-20 22-18 6 1 10 6 10 6l8 2-8 4c0 10-8 18-20 18-8 0-12-4-12-12z" fill="#7dffb0" ${o()}/><path d="M28 36c6-4 14-14 6-26-4 10-10 14-18 16z" fill="#c8ffd8" ${o(1.6)}/><circle cx="48" cy="28" r="2" fill="${K}"/>`,
  // Thorny Bind: thorny vines curling up
  // Mahoraga's Dharma wheel: eight handles around a gold ring
  wheel: `<circle cx="32" cy="32" r="17" fill="none" stroke="${K}" stroke-width="8"/><circle cx="32" cy="32" r="17" fill="none" stroke="#f2d27a" stroke-width="5"/>
    <path d="M32 4v56M4 32h56M12 12l40 40M52 12L12 52" stroke="${K}" stroke-width="5" stroke-linecap="round"/><path d="M32 4v56M4 32h56M12 12l40 40M52 12L12 52" stroke="#e0c070" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="32" cy="32" r="6" fill="#f2d27a" ${o()}/>`,
  // Zoro: three katana crossed (white Wado Ichimonji, black Shusui, red Sandai Kitetsu)
  asura: `<path d="M8 56L54 10" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M8 56L54 10" stroke="#f4f4f4" stroke-width="4" stroke-linecap="round"/>
    <path d="M10 10l46 46" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M10 10l46 46" stroke="#2a2a32" stroke-width="4" stroke-linecap="round"/>
    <path d="M32 4v56" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M32 4v56" stroke="#d8343a" stroke-width="4" stroke-linecap="round"/>
    <circle cx="32" cy="32" r="7" fill="#5fd08a" ${o()}/>`,
  hollow: `<path d="M14 56V30a18 18 0 0 1 36 0v26l-6-5-6 5-6-5-6 5-6-5z" fill="#fff4fb" stroke="${K}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="25" cy="31" rx="3" ry="4.5" fill="${K}"/><ellipse cx="39" cy="31" rx="3" ry="4.5" fill="${K}"/><path d="M28 40q4 5 8 0z" fill="#ff6aa8" stroke="${K}" stroke-width="2"/><circle cx="20" cy="38" r="3" fill="#ffb3d9"/><circle cx="44" cy="38" r="3" fill="#ffb3d9"/><path d="M44 12l10-6 4 8-10 4z" fill="#ff9ad5" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/><path d="M52 10v18" stroke="${K}" stroke-width="2.5"/>`,
  thorns: `<path d="M8 60c4-14 18-14 18-30 0-10-8-14-6-22M56 60c-4-14-18-14-18-30 0-10 8-14 6-22M32 60V30" fill="none" stroke="#2f7a3a" stroke-width="5" stroke-linecap="round"/>
    <path d="M8 60c4-14 18-14 18-30 0-10-8-14-6-22M56 60c-4-14-18-14-18-30 0-10 8-14 6-22M32 60V30" fill="none" stroke="#4fd06a" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M14 46l-5-2M24 36l5-3M20 18l-5 1M50 46l5-2M40 36l-5-3M44 18l5 1M32 44l-5-3M32 36l5-3" stroke="#d8f0a0" stroke-width="2.2" stroke-linecap="round"/><circle cx="32" cy="27" r="4" fill="#ff5a8a" ${o(1.4)}/>`,
  // Deadly Sentencing: the judge's gavel
  verdict: `<path d="M8 58h30" stroke="#8a5a2a" stroke-width="5" stroke-linecap="round"/><path d="M12 52h22v6H12z" fill="#a8743a" ${o(1.6)}/>
    <path d="M36 30L56 52" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M36 30L56 52" stroke="#c48a4a" stroke-width="4" stroke-linecap="round"/>
    <path d="M20 22L36 6l12 12-16 16z" fill="#c48a4a" ${o()}/><path d="M24 18l14 14M32 10l14 14" stroke="#e8c35a" stroke-width="2.6"/>`,
  // Bungee Gum: a playing card on a stretched strand of pink gum
  bungee: `<path d="M6 54c10-4 14-22 24-26s20-2 28-14" fill="none" stroke="#ff5fb4" stroke-width="5" stroke-linecap="round"/><path d="M6 54c10-4 14-22 24-26s20-2 28-14" fill="none" stroke="#ffc0e0" stroke-width="2" stroke-linecap="round"/>
    <rect x="34" y="30" width="22" height="30" rx="3" fill="#fff" ${o()} transform="rotate(12 45 45)"/><path d="M45 38c-3-4-8 0-4 4l4 5 4-5c4-4-1-8-4-4z" fill="#e8283c" transform="rotate(12 45 45)"/>`,
  // Cleave & Dismantle: red slashes torn across the air
  shrine: `<path d="M4 18l9-4 9 4M42 18l9-4 9 4" fill="none" stroke="${K}" stroke-width="2"/><path d="M8 56L56 8M16 60L60 16M4 46L46 4" stroke="${K}" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M8 56L56 8M16 60L60 16M4 46L46 4" stroke="#c8102e" stroke-width="3.5" stroke-linecap="round"/><path d="M6 10l40 44" stroke="#ff8a9a" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  // Kyoka Suigetsu: the katana with a purple guard and petals of illusion
  hypnosis: `<path d="M50 6L16 46" stroke="${K}" stroke-width="6" stroke-linecap="round"/><path d="M50 6L16 46" stroke="#e8ecf2" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="16" cy="46" rx="7" ry="3.5" fill="#8a63e0" ${o(1.6)} transform="rotate(50 16 46)"/><path d="M14 48L4 60" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M14 48L4 60" stroke="#e8e0ff" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="2 2"/>
    <circle cx="44" cy="40" r="3" fill="#c9b0ff"/><circle cx="52" cy="50" r="2.4" fill="#c9b0ff"/><circle cx="36" cy="54" r="2" fill="#c9b0ff"/><circle cx="56" cy="34" r="1.6" fill="#c9b0ff"/>`,
  // Death Beam: a pointing finger and its thin purple beam
  deathbeam: `<path d="M30 30L62 4" stroke="#c77dff" stroke-width="4" stroke-linecap="round"/><path d="M30 30L62 4" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><circle cx="30" cy="30" r="5" fill="#f0d8ff"/>
    <path d="M6 54c0-8 6-14 12-16l10-8c2-2 5 0 3 3l-8 8 6 2c2 1 2 4 0 5l-4 1 2 4c0 2-2 4-4 4H12c-4 0-6-1-6-3z" fill="#f2f0ff" ${o()}/><path d="M10 46c3-1 6-1 8 0" fill="none" stroke="#7a3ac4" stroke-width="2"/>`,
  // Susanoo: the purple spectral armored warrior
  susanoo: `<path d="M8 62c0-14 10-22 24-22s24 8 24 22" fill="#6a3ad8" opacity=".85" ${o()}/>
    <path d="M18 24c0-10 6-18 14-18s14 8 14 18v10c0 6-6 10-14 10s-14-4-14-10z" fill="#8a5af0" ${o()}/><path d="M32 6v-4M14 22l-8-10 12 4M50 22l8-10-12 4" fill="#8a5af0" ${o(1.6)}/>
    <path d="M22 26l7 2M42 26l-7 2" stroke="#fff" stroke-width="2.6"/><path d="M24 36h16" stroke="#3a1a7a" stroke-width="2.4"/><path d="M18 46v16M46 46v16M24 50h16" stroke="#3a1a7a" stroke-width="1.8"/>`,
  // The World: a pocket watch frozen still, knives hanging in the air
  zawarudo: `<circle cx="28" cy="38" r="20" fill="#ffd23d" ${o()}/><circle cx="28" cy="38" r="15" fill="#fffbe8" ${o(1.6)}/><path d="M28 38v-10M28 38l7 4" stroke="${K}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M24 14h8v4h-8z" fill="#ffd23d" ${o(1.6)}/><path d="M28 10v4" stroke="${K}" stroke-width="2"/>
    <path d="M48 6l4 14-4 2-4-2z" fill="#dfe6ee" ${o(1.4)}/><path d="M48 22v6" stroke="#ffd23d" stroke-width="3"/><path d="M58 14l2 12-3 1-3-1z" fill="#dfe6ee" ${o(1.2)}/><path d="M57 27v4" stroke="#ffd23d" stroke-width="2.4"/>`,
  // Destructive Death: Compass Needle: the snowflake compass on the ground
  compass: `<circle cx="32" cy="32" r="28" fill="#1a2a4a" ${o()}/><circle cx="32" cy="32" r="22" fill="none" stroke="#8ad8ff" stroke-width="1.4"/>
    ${[0, 30, 60, 90, 120, 150].map((a) => `<path d="M32 8v48M30 14l2 3 2-3M30 50l2-3 2 3" stroke="#bfefff" stroke-width="2" fill="none" transform="rotate(${a} 32 32)"/>`).join("")}<circle cx="32" cy="32" r="5" fill="#ff4a7a" ${o(1.4)}/>`,
  // Gura Gura no Mi: the pale, swirled Tremor-Tremor fruit with a crack running through the air
  quake: `<path d="M32 16c13 0 22 8 22 20S45 58 32 58 10 48 10 36s9-20 22-20z" fill="#e8f2ff" ${o()}/>
    ${swirl(22, 32, 5, "#8aa8d0")}${swirl(38, 28, 5, "#8aa8d0")}${swirl(42, 44, 5, "#8aa8d0")}${swirl(24, 46, 5, "#8aa8d0")}
    <path d="M32 16c0-5 3-8 7-8" fill="none" stroke="#3a8a3a" stroke-width="3" stroke-linecap="round"/><path d="M4 6l8 6-2 6 8 4M60 4l-6 8 4 4-6 6" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`,
  // Decay: a hand crumbling to dust
  decay: `<path d="M14 60V36c0-3 4-3 4 0V22c0-3 5-3 5 0v12-16c0-3 5-3 5 0v16-12c0-3 5-3 5 0v18l3-6c2-3 6-1 4 2l-6 14c-2 6-6 10-12 10z" fill="#b8c0c8" ${o()}/>
    <path d="M20 40l4 4-2 4M28 34l2 6M34 46l-4 2" fill="none" stroke="#5a626c" stroke-width="1.6"/><circle cx="46" cy="20" r="2" fill="#9aa3ad"/><circle cx="52" cy="28" r="1.6" fill="#9aa3ad"/><circle cx="44" cy="10" r="1.4" fill="#9aa3ad"/><circle cx="56" cy="16" r="1.2" fill="#9aa3ad"/>`,
  // The Rumbling: wall titans marching over the horizon
  rumbling: `<path d="M0 54h64v10H0z" fill="#8a6a4a"/><path d="M0 54h64" stroke="${K}" stroke-width="2"/>
    ${[[10, 1], [32, 1.2], [54, 1]].map(([x, s]) => `<g transform="translate(${x} 54) scale(${s})"><path d="M-6 0v-14l-3-10c0-6 3-10 9-10s9 4 9 10l-3 10V0" fill="#d8735a" ${o(1.6)}/><circle cx="0" cy="-40" r="6" fill="#d8735a" ${o(1.6)}/><path d="M-3 -40h2M1 -40h2" stroke="#fff4c0" stroke-width="1.6"/></g>`).join("")}
    <path d="M4 60l4-2M20 62l6-3M44 61l5-2" stroke="#5a4a3a" stroke-width="1.6"/>`,
  // Dimension Slash: a black moon split by a dark slash
  darkness: `<circle cx="32" cy="32" r="22" fill="#1a1028" ${o()}/><path d="M32 10a22 22 0 0 1 0 44 16 16 0 0 0 0-44z" fill="#5b3a9e"/>
    <path d="M6 58L58 6" stroke="#0a0610" stroke-width="7" stroke-linecap="round"/><path d="M6 58L58 6" stroke="#9a7bff" stroke-width="2" stroke-linecap="round"/>`,
  // Infinity: the six eyes, blue and limitless
  infinity: `<path d="M6 32s10-14 26-14 26 14 26 14-10 14-26 14S6 32 6 32z" fill="#f4f8ff" ${o()}/><circle cx="32" cy="32" r="11" fill="#5ab8ff" ${o()}/><circle cx="32" cy="32" r="6" fill="#bfe6ff"/><circle cx="32" cy="32" r="2.5" fill="#1a3a8a"/>
    <path d="M8 20l6 4M56 20l-6 4M14 12l4 6M50 12l-4 6M32 4v8" stroke="#f4f8ff" stroke-width="3" stroke-linecap="round"/><path d="M8 20l6 4M56 20l-6 4M14 12l4 6M50 12l-4 6M32 4v8" stroke="${K}" stroke-width="1" stroke-linecap="round" opacity=".4"/>`,
};

export function techArt(id) {
  return ART[id] ? `<svg viewBox="0 0 64 64">${ART[id]}</svg>` : null;
}
