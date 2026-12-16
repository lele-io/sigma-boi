// The nine stages of the Steel Ball Run (route and landmarks after the JoJo wiki's race page, landscapes after the real places).
// Every map is a closed course: a Grand Prix laps it, a Full Race leg (format "rally" inside the code) runs from the start line (u 0) to `goal`, so start and finish look like the
// two ends of that stage. u = fraction of the lap. pts: [x, z, height, half width]; the course is a smooth curve through them.
// surf: ground of the track by range; shape(h, x, z): hand-shaped land away from the track; mods: cliffs beside the track
//   { u: [a, b], side: -1 left | 1 right | 0 both, h: metres (+ wall, - drop), at: metres past the edge, run: how quickly it rises }
// cuts: shortcuts { a, b: u where it leaves / rejoins, mid: [[x, z]...] }; marks: landmarks (kit.js); scatter: [kind, count, limits]
const R = (a, b, t) => a + (b - a) * t, S = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, z, cx, cz, r, h) => { const d = Math.hypot(x - cx, z - cz) / r; return d < 1 ? h * (1 - d * d) ** 2 : 0; };
// a flat-topped mesa: steep sides, level top
const mesa = (x, z, cx, cz, r, h) => h * (1 - S(r * 0.72, r, Math.hypot(x - cx, z - cz) + Math.sin(Math.atan2(z - cz, x - cx) * 5 + cx) * r * 0.08));

export const STAGES = [
  { id: "beach", name: "San Diego Beach", no: "1st Stage", from: "San Diego Beach", to: "Santa Maria Novella Church", km: "15 km", text: "Sand, surf and a sprint to the old mission church", bpm: 132, key: 0,
    sky: { top: "#1666d6", mid: "#58b0f4", low: "#d9f0fb", sun: [-0.5, 0.62, 0.35], sunC: "#fff0cf", sunK: 2.5, amb: "#bfe0ff", gnd: "#d9b884", ambK: 1.25, fog: "#cfe6f2", near: 260, far: 1150, cloud: "puffy" },
    tex: ["sand", "grass", "rock", "dirt"], col: ["#efd6a0", "#a9b85c", "#b98d5f", "#d7aa6e"], amp: 13, freq: 0.0062, sea: 0,
    pts: [[-300, -300, 3, 11], [-304, -120, 3, 11], [-300, 60, 3.4, 10.5], [-282, 210, 4, 9], [-215, 305, 9, 8], [-110, 318, 14, 7.5], [-35, 262, 19, 7.5], [-10, 170, 27, 7], [62, 108, 35, 7], [160, 140, 38, 7], [222, 225, 34, 7.5], [318, 232, 26, 8], [366, 140, 20, 8], [332, 34, 17, 7.5], [246, -22, 19, 7], [212, -112, 15, 7.5], [272, -202, 11, 8], [262, -306, 9, 8.5], [150, -350, 8, 9], [20, -338, 7, 9.5], [-110, -360, 5, 9.5], [-225, -385, 3.5, 10]],
    goal: 0.86, surf: [[0, 0.235, "sand"], [0.235, 0.275, "wood"], [0.275, 0.9, "dirt"], [0.9, 1, "sand"]], bridges: [[0.24, 0.272]],
    shape(h, x, z) { h = h * S(-300, -150, x) + S(-60, 300, x) * 14; h += bump(x, z, 85, 215, 100, 46) + mesa(x, z, 410, 360, 120, 60); const c = -352 + Math.sin(z * 0.011) * 14; return R(h, -14, S(c + 26, c - 50, x)); },
    mods: [{ u: [0.345, 0.47], side: 1, h: 16, at: 7, run: 16 }, { u: [0.345, 0.47], side: -1, h: -13, at: 6, run: 22 }],
    cuts: [{ a: 0.53, b: 0.655, mid: [[306, 150], [262, 66]] }],
    ramps: [[0.315, 0, 5], [0.6, -2, 4.5], [0.745, 0, 6]], pads: [[0.1, 4], [0.18, -4], [0.5, 0], [0.8, 3]], boxes: [0.135, 0.33, 0.56, 0.78], water: [0.69, 1],
    stands: [[0.965, 0.045, -1]], crowd: [[0.83, 0.9], [0.43, 0.46]], flags: [0.02, 0.06, 0.88],
    marks: [["hotel", -190, -265, -1.57], ["pier", -372, 40, 1.57], ["ship", -560, 150, 0.5], ["ship", -640, -120, 1.1], ["ship", -600, 330, 0.2], ["balloon", -180, 60, 60], ["balloon", -90, -240, 85], ["balloon", 150, 320, 95], ["church", "goal", 1, 34], ["barn", 330, -120, 0.5], ["windmill", 180, -230, 0], ["train", -120, -120, 0.2]],
    scatter: [["palm", 150, { near: 5, far: 55, x: [-400, -90] }], ["bush", 420, { near: 3, far: 90 }], ["rock", 260, { near: 4, far: 110 }], ["oak", 170, { near: 10, far: 130, x: [-120, 460] }], ["grass", 2600, { near: 1.5, far: 40, x: [-250, 460] }]], weather: "sand" },

  { id: "desert", name: "Arizona Desert", no: "2nd Stage", from: "Santa Maria Novella Church", to: "Monument Valley", km: "1,200 km", text: "Mesas, red canyons and the natural arch", bpm: 138, key: 3,
    sky: { top: "#1264c8", mid: "#4ea9ee", low: "#f6dfc0", sun: [0.45, 0.6, -0.4], sunC: "#ffe6b8", sunK: 2.7, amb: "#b9d4ff", gnd: "#d0774a", ambK: 1.1, fog: "#ecc9a0", near: 240, far: 1150, cloud: "streak" },
    tex: ["sand", "dirt", "strata", "dirt"], col: ["#e0915a", "#cc7340", "#c4643c", "#e8b07a"], amp: 10, freq: 0.0055,
    pts: [[-60, -372, 6, 9], [100, -380, 5, 9], [246, -340, 6, 8.5], [345, -240, 12, 8], [352, -110, 18, 7.5], [270, -30, 14, 7], [150, -42, 6, 6.5], [40, -86, 2, 6], [-60, -44, 2, 6], [-72, 60, 6, 6.5], [10, 136, 14, 7], [140, 140, 24, 7.5], [270, 110, 33, 7.5], [362, 180, 36, 7.5], [345, 295, 30, 8], [225, 350, 20, 8.5], [80, 318, 12, 9], [-70, 338, 9, 9], [-215, 330, 10, 8.5], [-325, 255, 14, 8], [-340, 120, 10, 8], [-275, 10, 7, 8], [-300, -110, 9, 8], [-345, -230, 8, 8.5], [-285, -340, 7, 9], [-180, -385, 6, 9]],
    goal: 0.82, surf: [[0, 1, "dirt"], [0.3, 0.42, "sand"]],
    shape(h, x, z) { return h + mesa(x, z, 130, -210, 78, 95) + mesa(x, z, -150, -190, 70, 78) + mesa(x, z, 175, 232, 52, 62) + mesa(x, z, -190, 170, 66, 105) + mesa(x, z, 470, 40, 80, 120) + mesa(x, z, -470, 60, 90, 110) + mesa(x, z, -60, 490, 100, 90) + mesa(x, z, 430, -440, 110, 100) + mesa(x, z, -460, -420, 90, 85); },
    mods: [{ u: [0.215, 0.36], side: 0, h: 30, at: 5, run: 12 }, { u: [0.44, 0.585], side: 1, h: -24, at: 6, run: 18 }],
    cuts: [{ a: 0.497, b: 0.585, mid: [[300, 240], [240, 296]] }, { a: 0.862, b: 0.95, mid: [[-272, -180], [-246, -290]] }],
    ramps: [[0.13, 0, 6], [0.405, 0, 5], [0.59, -1, 6], [0.83, 2, 5]], pads: [[0.04, 3], [0.2, 0], [0.5, 0], [0.7, -4], [0.95, 3]], boxes: [0.09, 0.28, 0.47, 0.66, 0.88], water: [0.74, -1],
    stands: [[0.8, 0.835, 1]], crowd: [[0.97, 0.03], [0.79, 0.85]], flags: [0.01, 0.82],
    marks: [["arch", 0.3, 0, 0], ["arch", 0.645, 0, 0], ["butte", 60, 470, 60], ["butte", -420, 330, 70], ["butte", 480, 300, 64], ["butte", 20, -520, 75], ["butte", -560, -150, 80], ["wagon", 0.755, -1, 12], ["balloon", 60, -300, 90], ["balloon", -260, 300, 80], ["tents", 0.76, -1, 22]],
    scatter: [["cactus", 320, { near: 4, far: 120 }], ["bush", 420, { near: 3, far: 100 }], ["rock", 520, { near: 3.5, far: 120 }], ["stump", 40, { near: 5, far: 60 }], ["grass", 900, { near: 2, far: 45, dry: 1 }]], weather: "sand", tumble: 1, heat: 1 },

  { id: "rockies", name: "Rocky Mountains", no: "3rd Stage", from: "Monument Valley", to: "Cañon City", km: "510 km", text: "Moonlit switchbacks over the snow line", bpm: 126, key: 5,
    sky: { top: "#0d1048", mid: "#3a3a9c", low: "#c58ad0", sun: [-0.4, 0.55, -0.5], sunC: "#cfd6ff", sunK: 2.3, amb: "#8f9cff", gnd: "#4c4478", ambK: 1.55, fog: "#7d74b8", near: 130, far: 900, cloud: "night", stars: 1 },
    tex: ["grass", "snow", "rock", "dirt"], col: ["#5d7f6c", "#e6ecff", "#8a86ac", "#a8977f"], amp: 34, freq: 0.0068, ridge: 1, snow: 44,
    pts: [[-330, -330, 8, 8.5], [-180, -352, 10, 8.5], [-20, -340, 16, 8], [130, -352, 24, 7.5], [262, -318, 32, 7], [300, -240, 39, 6.5], [230, -196, 45, 6.5], [110, -212, 51, 6.5], [-10, -204, 57, 6.5], [-62, -150, 62, 6.5], [-10, -104, 67, 6.5], [110, -100, 73, 6.5], [230, -90, 79, 6.5], [292, -30, 84, 6.5], [262, 50, 86, 7], [160, 86, 82, 7], [50, 60, 76, 7], [-60, 48, 68, 7], [-140, 100, 58, 7], [-112, 186, 48, 7], [0, 216, 42, 7], [120, 232, 36, 7.5], [205, 300, 27, 8], [130, 372, 18, 8], [-30, 372, 12, 8.5], [-190, 362, 8, 8.5], [-315, 290, 6, 8.5], [-345, 160, 6, 8.5], [-330, 20, 7, 8], [-352, -120, 8, 8], [-372, -240, 8, 8.5]],
    goal: 0.83, sea: 1.5, surf: [[0, 0.215, "dirt"], [0.215, 0.56, "snow"], [0.56, 1, "dirt"]],
    shape(h, x, z) { h += bump(x, z, 110, 0, 330, 34) + bump(x, z, 460, -60, 260, 150) + bump(x, z, 60, 560, 300, 150) + bump(x, z, 0, -580, 300, 140) + bump(x, z, -600, -40, 260, 130); const l = Math.hypot((x + 215) / 78, (z - 262) / 60); return l < 1.6 ? R(h, -5, S(1.35, 0.85, l)) : h; },
    mods: [{ u: [0.255, 0.345], side: 1, h: -14, at: 5, run: 16 }, { u: [0.365, 0.5], side: 1, h: -22, at: 5, run: 16 }, { u: [0.37, 0.5], side: -1, h: 16, at: 6, run: 14 }, { u: [0.53, 0.66], side: 1, h: -16, at: 6, run: 18 }],
    cuts: [{ a: 0.528, b: 0.588, mid: [[-84, 130]] }],
    ramps: [[0.1, 0, 5], [0.52, 0, 6], [0.605, 0, 6], [0.715, 0, 6]], pads: [[0.06, 3], [0.22, 0], [0.4, -2], [0.7, 0], [0.93, 2]], boxes: [0.08, 0.24, 0.42, 0.62, 0.9], water: [0.95, 1],
    stands: [[0.815, 0.85, -1]], crowd: [[0.98, 0.03], [0.81, 0.86]], flags: [0.015, 0.83],
    marks: [["village", 0.565, -1, 30], ["village", 0.86, -1, 34], ["spire", -190, -60, 60], ["spire", 405, 150, 80], ["tents", 0.97, 1, 20], ["balloon", -250, -160, 80]],
    scatter: [["pine", 1050, { near: 5, far: 150, max: 72 }], ["snowpine", 420, { near: 5, far: 140, min: 40 }], ["rock", 420, { near: 4, far: 120 }], ["dead", 70, { near: 6, far: 70 }], ["grass", 900, { near: 1.5, far: 34, max: 40 }]], weather: "snow" },

  { id: "plains", name: "Great Plains", no: "4th Stage", from: "Cañon City", to: "Kansas City", km: "1,250 km", text: "Endless wheat, long drafting straights and a tornado", bpm: 144, key: 2,
    sky: { top: "#2a63b8", mid: "#8cb9dc", low: "#fbe3ab", sun: [0.6, 0.42, 0.3], sunC: "#ffe3a0", sunK: 2.6, amb: "#cfdcf2", gnd: "#c69a45", ambK: 1.2, fog: "#ead9a8", near: 260, far: 1200, cloud: "storm" },
    tex: ["wheat", "grass", "rock", "dirt"], col: ["#e2b84c", "#b9b154", "#b2976a", "#c99a5e"], amp: 15, freq: 0.0048,
    pts: [[-400, -260, 9, 10], [-230, -300, 12, 10], [-40, -318, 8, 10], [150, -300, 14, 10], [320, -262, 9, 10], [412, -160, 8, 9], [372, -50, 13, 8.5], [250, -28, 18, 8.5], [130, -90, 13, 8.5], [10, -100, 9, 8.5], [-70, -10, 13, 8.5], [10, 78, 18, 8.5], [160, 92, 11, 9], [310, 104, 9, 9], [402, 200, 12, 9], [350, 310, 9, 9.5], [190, 344, 14, 10], [10, 332, 8, 10], [-180, 345, 13, 10], [-340, 300, 10, 9.5], [-408, 190, 12, 9], [-330, 92, 16, 8.5], [-215, 40, 11, 8.5], [-240, -70, 9, 8.5], [-370, -110, 10, 9]],
    goal: 0.79, surf: [[0, 0.3, "dirt"], [0.3, 0.42, "grass"], [0.42, 1, "dirt"]],
    shape(h, x, z) { return h + bump(x, z, 0, 600, 360, 40) + bump(x, z, -620, 0, 300, 40); },
    mods: [], cuts: [{ a: 0.362, b: 0.455, mid: [[8, -36], [14, 26]] }, { a: 0.922, b: 0.987, mid: [[-304, -164]] }],
    ramps: [[0.07, 0, 6], [0.165, -3, 6], [0.455, 0, 6], [0.64, 0, 7], [0.69, 4, 5]], pads: [[0.03, -4], [0.13, 4], [0.49, 0], [0.6, -4], [0.73, 4]], boxes: [0.1, 0.31, 0.5, 0.67, 0.89], water: [0.54, 1],
    stands: [[0.775, 0.81, 1]], crowd: [[0.98, 0.03], [0.77, 0.82]], flags: [0.01, 0.79],
    marks: [["sign", 0.35, 1, 12], ["barn", 250, -180, 0.4], ["barn", -130, 180, 1.4], ["barn", 250, 220, 2.2], ["windmill", 300, -170, 0], ["windmill", -60, 200, 1], ["windmill", 100, 210, 2], ["windmill", -300, -190, 1], ["windmill", -160, -160, 0.4], ["windmill", 60, -200, 1.2], ["balloon", 100, -180, 80], ["wagon", 0.55, 1, 14], ["train", 60, 440, 0.06]],
    fences: [[0.02, 0.2], [0.47, 0.6], [0.61, 0.76]], scatter: [["wheat", 5200, { near: 1.2, far: 60 }], ["bush", 180, { near: 5, far: 110 }], ["oak", 120, { near: 14, far: 150 }], ["rock", 140, { near: 4, far: 100 }], ["hay", 90, { near: 4, far: 60 }]], weather: "leaf", tornado: [[-60, -190], [190, 20], [60, 220], [-140, 130]] },

  { id: "chicago", name: "Illinois Skyline", no: "5th Stage", from: "Kansas City", to: "Chicago", km: "780 km", text: "Over the Mississippi into Chicago's brick corners", bpm: 140, key: 7,
    sky: { top: "#5a4fa2", mid: "#f08a5a", low: "#ffd98c", sun: [-0.7, 0.3, 0.2], sunC: "#ffc98a", sunK: 2.6, amb: "#c9b4e8", gnd: "#8a6a5c", ambK: 1.25, fog: "#eeb07c", near: 170, far: 900, cloud: "sunset" },
    tex: ["grass", "dirt", "rock", "dirt"], col: ["#9aa04e", "#b08a56", "#8d7a68", "#b98f62"], amp: 7, freq: 0.006, sea: 1,
    pts: [[-380, -250, 8, 9], [-290, -330, 9, 9], [-130, -345, 8, 9], [20, -330, 7, 8.5], [110, -250, 7, 8], [90, -130, 8, 8], [130, -20, 8, 8], [250, 0, 8, 8], [262, 14, 8, 8], [270, 120, 8, 8], [262, 136, 8, 8], [150, 142, 8, 8], [136, 156, 8, 8], [136, 250, 8, 8], [150, 266, 8, 8], [290, 272, 8, 8], [304, 288, 8, 8], [300, 372, 8, 8], [284, 386, 8, 8], [60, 384, 8, 9], [-90, 380, 8, 9], [-110, 364, 8, 8.5], [-114, 250, 8, 8], [-130, 232, 8, 8], [-250, 228, 9, 8], [-345, 180, 9, 8.5], [-330, 70, 8, 8], [-260, -20, 8, 8], [-300, -120, 8, 8.5]],
    goal: 0.662, surf: [[0, 0.2, "dirt"], [0.2, 0.24, "wood"], [0.24, 0.31, "dirt"], [0.31, 0.83, "cobble"], [0.83, 1, "dirt"]], bridges: [[0.203, 0.236]],
    shape(h, x, z) { const r = -195 + Math.sin(x * 0.01) * 16; return R(h, -7, S(44, 24, Math.abs(z - r)) * S(-70, 20, x)); },
    mods: [], cuts: [{ a: 0.493, b: 0.584, mid: [[238, 326]] }],
    ramps: [[0.12, 0, 6], [0.295, 0, 5], [0.93, 0, 6]], pads: [[0.07, 3], [0.22, 0], [0.39, 0], [0.6, 4], [0.612, -4], [0.97, 0]], boxes: [0.09, 0.29, 0.45, 0.6, 0.86], water: [0.93, -1],
    city: [[0.32, 0.625, "brick"], [0.69, 0.8, "brick"]], lamps: [[0.31, 0.83]], stands: [[0.632, 0.68, -1], [0.632, 0.68, 1]], crowd: [[0.34, 0.37], [0.58, 0.68], [0.98, 0.02]], flags: [0.01, 0.58, 0.61, 0.64, 0.662],
    marks: [["steamer", 170, -190, 0.2], ["barn", -260, -420, 0.3], ["barn", -420, 60, 1], ["windmill", -190, -250, 0], ["skyline", 430, 180, 0], ["tower", 200, 205, 0], ["balloon", 0, 120, 100], ["balloon", 230, 330, 120]],
    fences: [[0.01, 0.14], [0.88, 0.98]], scatter: [["wheat", 1500, { near: 1.5, far: 40, x: [-460, 0], z: [-460, 60] }], ["oak", 230, { near: 8, far: 130 }], ["bush", 240, { near: 4, far: 90 }], ["grass", 1400, { near: 1.5, far: 36 }]], weather: "leaf" },

  { id: "michigan", name: "Michigan Lakeline", no: "6th Stage", from: "Chicago", to: "Mackinaw City", km: "690 km", text: "Birch forest, deep snow and the frozen strait", bpm: 128, key: 9,
    sky: { top: "#5a93cf", mid: "#a9cdea", low: "#eef6fc", sun: [0.4, 0.4, 0.5], sunC: "#fff6e8", sunK: 2.1, amb: "#cfe2ff", gnd: "#c3d2ee", ambK: 1.55, fog: "#dbe9f6", near: 110, far: 720, cloud: "soft" },
    tex: ["snow", "snow", "rock", "snow"], col: ["#f3f7ff", "#dfe9fb", "#8d8799", "#d5e0f4"], amp: 14, freq: 0.0075, sea: 0.2, ice: 1,
    pts: [[-310, -345, 8, 8.5], [-170, -350, 11, 8.5], [-30, -318, 16, 8], [40, -220, 20, 7.5], [-20, -130, 24, 7], [-140, -140, 20, 7], [-240, -90, 16, 7], [-250, 20, 20, 7], [-150, 60, 25, 7], [-40, 20, 22, 7], [60, 50, 15, 7.5], [120, 150, 7, 8], [130, 250, 1.4, 10], [210, 335, 0.8, 13], [330, 345, 0.8, 13], [410, 250, 0.8, 13], [395, 110, 0.8, 13], [345, -10, 1.4, 11], [330, -110, 6, 8.5], [370, -220, 8, 8.5], [300, -330, 8, 8.5], [180, -390, 9, 8.5], [40, -430, 9, 8.5], [-130, -450, 8, 8.5], [-290, -448, 8, 8.5], [-385, -436, 8, 8.5], [-412, -396, 8, 8.5], [-385, -356, 8, 8.5]],
    goal: 0.775, surf: [[0, 0.437, "snow"], [0.437, 0.632, "ice"], [0.632, 1, "snow"]],
    shape(h, x, z) { const l = Math.hypot((x - 290) / 250, (z - 190) / 215); h += 4; return l < 1.25 ? R(h, 0.1, S(1.18, 0.95, l)) : h; },
    mods: [{ u: [0.23, 0.34], side: 1, h: -10, at: 6, run: 16 }], cuts: [{ a: 0.163, b: 0.283, mid: [[-100, -64], [-150, -4]] }, { a: 0.45, b: 0.602, mid: [[256, 236], [334, 150]] }],
    ramps: [[0.06, 0, 6], [0.39, 0, 6], [0.64, 0, 6], [0.87, 0, 6]], pads: [[0.03, 0], [0.31, 0], [0.48, 4], [0.575, -5], [0.82, 0]], boxes: [0.08, 0.26, 0.41, 0.57, 0.83], water: [0.94, -1], cracks: [[0.47, 0.6]],
    stands: [[0.765, 0.79, -1]], crowd: [[0.98, 0.02], [0.75, 0.8]], flags: [0.01, 0.775],
    marks: [["gianttree", 0.215, 1, 24], ["cabins", 0.765, 1, 22], ["cabins", 0.735, -1, 20], ["cabins", 0.81, 1, 20], ["steamer", 480, 330, 2.2], ["spire", 560, 60, 40]],
    scatter: [["birch", 1500, { near: 4, far: 140 }], ["snowpine", 520, { near: 6, far: 150 }], ["dead", 160, { near: 4, far: 80 }], ["snowrock", 260, { near: 3.5, far: 110 }]], weather: "snow", fences: [[0.8, 0.95]] },

  { id: "philly", name: "Philadelphia Triangle", no: "7th Stage", from: "Mackinaw City", to: "Philadelphia", km: "1,300 km", text: "Country lanes, the harbor and City Hall under the flags", bpm: 142, key: 4,
    sky: { top: "#0f6fd8", mid: "#5fb9f2", low: "#e6f4f4", sun: [0.35, 0.68, 0.4], sunC: "#fff2d2", sunK: 2.5, amb: "#c9e2ff", gnd: "#bfa984", ambK: 1.25, fog: "#d6e6ee", near: 200, far: 950, cloud: "puffy" },
    tex: ["grass", "dirt", "rock", "dirt"], col: ["#8fb355", "#bd9a66", "#a89880", "#cfae7c"], amp: 9, freq: 0.006, sea: 0,
    pts: [[-370, 250, 10, 9], [-390, 100, 12, 9], [-340, -40, 15, 8.5], [-230, -70, 19, 8], [-180, -170, 15, 8], [-260, -270, 10, 8.5], [-180, -365, 7, 9], [-30, -372, 5, 9], [90, -368, 5, 9], [250, -366, 5, 9], [330, -364, 5, 9], [346, -348, 5, 9], [348, -230, 5, 9], [336, -216, 5, 8.5], [220, -212, 5, 8.5], [206, -198, 5, 8.5], [204, -90, 6, 8.5], [218, -74, 6, 8.5], [330, -70, 6, 9], [346, -54, 6, 9.5], [346, 120, 6, 10], [344, 246, 6, 10], [328, 262, 6, 9], [180, 266, 6, 9], [60, 270, 6, 9], [44, 284, 6, 8.5], [30, 372, 7, 8.5], [-60, 395, 8, 8.5], [-200, 385, 9, 9], [-320, 345, 9, 9]],
    goal: 0.692, surf: [[0, 0.27, "dirt"], [0.27, 0.85, "cobble"], [0.85, 1, "dirt"]],
    shape(h, x, z) { return R(h, -9, S(-400, -440, z) * S(-120, -40, x)); },
    mods: [{ u: [0.135, 0.2], side: -1, h: -9, at: 6, run: 18 }], cuts: [{ a: 0.1, b: 0.185, mid: [[-286, -100], [-238, -148]] }],
    ramps: [[0.06, 0, 6], [0.15, 0, 6], [0.245, 0, 6], [0.91, 0, 6]], pads: [[0.03, 3], [0.33, 0], [0.4, 3], [0.64, 4], [0.65, -4], [0.95, 0]], boxes: [0.09, 0.25, 0.42, 0.57, 0.8], water: [0.3, 1],
    city: [[0.435, 0.605, "stone"], [0.725, 0.845, "brick"], [0.29, 0.425, "brick", 1]], lamps: [[0.27, 0.85]], stands: [[0.63, 0.705, 1], [0.63, 0.705, -1]], crowd: [[0.6, 0.72], [0.45, 0.465], [0.98, 0.02]], flags: [0.01, 0.625, 0.642, 0.66, 0.678, 0.692], rail: [[0.28, 0.42, -1]],
    marks: [["cityhall", 348, 345, 3.14], ["steamer", 120, -440, 0.1], ["ship", 300, -500, 0.6], ["ship", -20, -520, 0.2], ["balloon", 250, 60, 130], ["balloon", 120, -120, 110], ["balloon", -100, 150, 90], ["church", 270, 20, 0], ["barn", -300, 180, 0.6], ["windmill", -260, 60, 0.4]],
    fences: [[0.01, 0.12], [0.9, 0.99]], scatter: [["oak", 330, { near: 7, far: 130 }], ["bush", 300, { near: 4, far: 90 }], ["grass", 2000, { near: 1.5, far: 36 }], ["rock", 90, { near: 5, far: 90 }]], weather: "confetti" },

  { id: "jersey", name: "Both Sides Now", no: "8th Stage", from: "Philadelphia", to: "Union Beach, New Jersey", km: "140 km", text: "Sunset fields where the sea stands up in spirals", bpm: 136, key: 10,
    sky: { top: "#7a2a1e", mid: "#e8641e", low: "#ffc24e", sun: [0.75, 0.22, -0.2], sunC: "#ffbf70", sunK: 2.8, amb: "#ffb48a", gnd: "#6c6a3c", ambK: 1.3, fog: "#f0954a", near: 180, far: 950, cloud: "ember" },
    tex: ["grass", "dirt", "rock", "dirt"], col: ["#a8a45a", "#a77a48", "#8a6a58", "#b98655"], amp: 14, freq: 0.0058, sea: 0,
    pts: [[-380, 60, 12, 9], [-390, -90, 15, 9], [-320, -210, 12, 8.5], [-200, -240, 9, 8.5], [-120, -330, 12, 8.5], [10, -370, 15, 8.5], [120, -300, 12, 8], [90, -190, 16, 8], [-20, -140, 20, 7.5], [-60, -40, 16, 7.5], [40, 20, 11, 8], [160, -40, 8, 8], [270, -130, 5, 8.5], [370, -90, 3.2, 9], [385, 50, 3, 9.5], [350, 190, 3, 9.5], [250, 270, 3.2, 9], [130, 240, 6, 8.5], [30, 160, 10, 8], [-80, 130, 14, 8], [-150, 210, 11, 8], [-120, 320, 8, 8.5], [-230, 380, 9, 8.5], [-350, 310, 11, 8.5], [-340, 190, 12, 9]],
    goal: 0.676, surf: [[0, 0.5, "dirt"], [0.5, 0.63, "sand"], [0.63, 1, "dirt"]],
    shape(h, x, z) { const c = 415 + Math.sin(z * 0.013) * 12; return R(h * R(1, 0.35, S(200, 360, x)), -9, S(c - 14, c + 22, x)); },
    mods: [{ u: [0.245, 0.36], side: 1, h: -12, at: 6, run: 18 }], cuts: [{ a: 0.215, b: 0.31, mid: [[42, -290], [34, -222]] }, { a: 0.722, b: 0.828, mid: [[-20, 205], [-92, 252]] }],
    ramps: [[0.06, 0, 6], [0.18, 0, 6], [0.43, 0, 6], [0.71, 0, 6], [0.98, 0, 6]], pads: [[0.03, 0], [0.24, 0], [0.46, 0], [0.55, 4], [0.58, -4], [0.93, 2]], boxes: [0.1, 0.27, 0.45, 0.63, 0.87], water: [0.04, -1],
    stands: [[0.655, 0.695, -1]], crowd: [[0.98, 0.02], [0.65, 0.7]], flags: [0.01, 0.676], waves: [0.48, 0.64],
    marks: [["train", -250, -60, 1.4], ["njsign", 0.15, 1, 12], ["barn", -230, 90, 0.4], ["windmill", 200, 100, 0.5], ["steamer", 500, 200, 1.4], ["ship", 560, -120, 0.4], ["beam", 455, 60, 0], ["beam", 490, -40, 0], ["beam", 470, 180, 0], ["balloon", -100, -100, 90]],
    fences: [[0.02, 0.15], [0.84, 0.98]], scatter: [["dead", 420, { near: 5, far: 120 }], ["oak", 120, { near: 10, far: 130, x: [-460, 200] }], ["bush", 360, { near: 3, far: 90 }], ["grass", 2800, { near: 1.5, far: 42 }], ["rock", 170, { near: 4, far: 100 }]], weather: "ember" },

  { id: "newyork", name: "Manhattan Rhapsody", no: "Final Stage", from: "Union Beach", to: "Trinity Church, Manhattan", km: "13 km", text: "Across the Brooklyn Bridge to the church in Manhattan", bpm: 150, key: 0,
    sky: { top: "#1a63cf", mid: "#6bbcf0", low: "#ffe9c2", sun: [-0.6, 0.45, -0.35], sunC: "#ffeec4", sunK: 2.6, amb: "#c6dfff", gnd: "#a69a8c", ambK: 1.3, fog: "#d6e4ec", near: 220, far: 1050, cloud: "puffy" },
    tex: ["grass", "dirt", "rock", "sand"], col: ["#8bab58", "#b9996c", "#9a948c", "#e6cd98"], amp: 5, freq: 0.006, sea: 0,
    pts: [[300, 350, 3.5, 10], [180, 366, 4, 10], [40, 360, 5, 9.5], [-70, 300, 6, 9], [-60, 200, 7, 9], [40, 160, 7, 9], [150, 176, 7, 9], [250, 160, 8, 9], [266, 142, 9, 9], [268, 90, 14, 9.5], [262, 0, 22, 9.5], [256, -90, 22, 9.5], [252, -180, 14, 9.5], [250, -232, 8, 9], [236, -250, 7, 9], [110, -254, 7, 9], [94, -268, 7, 9], [92, -372, 7, 9], [76, -388, 7, 9], [-90, -390, 7, 10], [-230, -388, 7, 10], [-250, -372, 7, 9], [-254, -270, 7, 9], [-270, -252, 7, 9], [-360, -250, 6, 9], [-385, -225, 6, 9], [-390, -80, 12, 9], [-392, 60, 12, 9], [-380, 190, 6, 9], [-320, 300, 5, 9], [-230, 400, 5, 9], [-70, 432, 4, 9.5], [130, 442, 3.6, 10], [300, 440, 3.4, 10], [372, 424, 3.4, 10], [394, 388, 3.4, 10], [366, 356, 3.4, 10]],
    goal: 0.496, surf: [[0, 0.12, "sand"], [0.12, 0.254, "cobble"], [0.254, 0.332, "wood"], [0.332, 0.6, "cobble"], [0.6, 0.69, "wood"], [0.69, 0.9, "dirt"], [0.9, 1, "sand"]], bridges: [[0.258, 0.326], [0.614, 0.682]],
    shape(h, x, z) { const r = -40 + Math.sin(x * 0.006) * 14; let k = S(120, 96, Math.abs(z - r)); k = Math.max(k, S(478, 500, z) * S(-60, 80, x), S(430, 470, x)); return R(h, -12, k); },
    mods: [], cuts: [{ a: 0.05, b: 0.158, mid: [[62, 292], [18, 232]] }],
    ramps: [[0.08, 0, 6], [0.285, 0, 5], [0.645, 0, 6], [0.83, 0, 6]], pads: [[0.03, 4], [0.21, 0], [0.265, -4], [0.31, 4], [0.445, 4], [0.455, -4], [0.75, 0], [0.9, 0]], boxes: [0.06, 0.19, 0.3, 0.41, 0.57, 0.73, 0.87], water: [0.92, 1],
    city: [[0.145, 0.24, "brick"], [0.343, 0.435, "stone"], [0.516, 0.596, "stone"]], lamps: [[0.12, 0.25], [0.335, 0.6]], stands: [[0.446, 0.505, -1], [0.446, 0.49, 1]], crowd: [[0.42, 0.51], [0.262, 0.322], [0.98, 0.02]], flags: [0.01, 0.44, 0.46, 0.48, 0.496],
    marks: [["brooklyn", 0.258, 0.326, 0], ["church", "goal", 1, 36], ["liberty", 40, -30, 0], ["steamer", 150, -60, 1.2], ["steamer", 400, 520, 0.2], ["ship", -120, -20, 0.6], ["ship", 520, 120, 0.4], ["skyline", -60, -520, 1.57], ["skyline", 330, -420, 1.2], ["balloon", 200, -20, 70], ["balloon", 330, -60, 95], ["balloon", 120, 60, 100], ["balloon", -50, -300, 120], ["wheelride", 200, 260, 0.4]],
    scatter: [["oak", 220, { near: 7, far: 110 }], ["bush", 220, { near: 4, far: 80 }], ["grass", 1500, { near: 1.5, far: 36, x: [-460, 120] }]], weather: "confetti" },
];
export const SPEED = [{ id: "trot", name: "Trot", top: 28 }, { id: "gallop", name: "Gallop", top: 34 }, { id: "stampede", name: "Stampede", top: 40 }];
export const LEVELS = [{ id: "easy", name: "Easy", k: 0.9 }, { id: "normal", name: "Normal", k: 0.96 }, { id: "hard", name: "Hard", k: 1 }, { id: "legend", name: "Legend", k: 1.035 }];
export const FORMATS = [{ id: "gp", name: "Grand Prix", text: "Laps of one map" }, { id: "full", name: "Full Race", text: "All nine stages, points added up" }, { id: "tt", name: "Time Trial", text: "Alone against your ghost, no items" }];
// stage points: the manga's own table
export const STAGE_PTS = [100, 50, 40, 35, 30, 25, 20, 15, 13, 12, 11, 10];

// seconds of a clean ride at Gallop: [one lap, the Full Race leg]; the setup page turns them into a range
const PACE = [[70, 60], [91, 75], [94, 81], [94, 75], [75, 50], [91, 71], [79, 55], [83, 57], [95, 48]];
export const timeOf = (stage, cls, leg) => { const t = PACE[stage][leg ? 1 : 0] * 34 / SPEED[cls].top; return [t, t * 1.35]; };
STAGES.forEach((s, i) => { s.song ??= i; });   // which tune (audio.js)
