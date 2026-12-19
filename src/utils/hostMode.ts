// Host-level separation keeping adslivetv.xyz / www.adslivetv.xyz strictly frontend-only.
// Isolated Admin, Administrator, Manager & Operations portals run on app.adslivetv.xyz (or local/VPS IP).

const FRONTEND_ONLY_HOSTS = new Set(["adslivetv.xyz", "www.adslivetv.xyz"]);

const RESTRICTED_ROUTE_PATTERN =
  /^\/(admin|admin-panel|administrator|administrator-panel|manager|manager-panel|operations|adsgamon-operations|moviehub-admin|adsmoviehub-admin|hearmusic-admin|adshearmusic-admin|games-admin|adsgamon-games-admin|multiplayer-admin|adsgamon-multiplayer-admin|casino-admin|adsgamon-casino-admin)(\/|$)/i;

export function isPublicFrontendOnlyHost(hostname?: string): boolean {
  const host = String(
    hostname ?? (typeof window !== "undefined" ? window.location.hostname : "")
  )
    .trim()
    .toLowerCase();
  if (!host) return false;
  if (FRONTEND_ONLY_HOSTS.has(host)) return true;
  if (import.meta.env.VITE_PUBLIC_FRONTEND_ONLY === "true") return true;
  return false;
}

export function isRestrictedBackendPath(pathname: string): boolean {
  return RESTRICTED_ROUTE_PATTERN.test(String(pathname || "").trim());
}
