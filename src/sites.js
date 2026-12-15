// The three places Rally Riot is served from (owner, 2026-12-11). Each copy of the repo builds with its own base path, so the base
// tells a build which site it is. dev.html → Access → Sites turns a site off (relay flag `site_<id>_off`); an off site shows a
// "not available here" page with links to the sites that are on. Holders of the dev key can open it anyway.
export const SITES = [
  { id: "main", base: "/", name: "235812.xyz", url: "https://235812.xyz/" },
  { id: "cupi", base: "/235812/", name: "cupidium.xyz/235812", url: "https://cupidium.xyz/235812/" },
  { id: "sigma", base: "/sigma-boi/", name: "sigma-boi", url: "https://lele-io.github.io/sigma-boi/" },
];
export const siteKey = (id) => "site_" + id + "_off";
export const thisSite = () => SITES.find((s) => s.base === import.meta.env.BASE_URL) || null;
export const siteIsOff = (s, f) => !!(s && f && f[siteKey(s.id)]);
