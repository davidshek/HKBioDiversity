/**
 * Zero-Service-Worker iPhone PWA & Web Version Freshness Service (v2.26.0)
 *
 * Fetches `./version.json?t=<timestamp>` with `cache: 'no-store'` on startup,
 * when returning from iOS background (`visibilitychange` / `pageshow`), or on
 * manual tap of the version badge. Reloads via `?v=<targetVersion>&t=<ts>`
 * using `window.location.replace`, preserving 100% of localStorage user data.
 */

export interface RemoteVersionInfo {
  version: string;
  buildDate?: string;
  buildTime?: string;
}

function parseSemverParts(raw: string): [number, number, number] {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = cleaned.split('.').map((p) => {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Compares two SemVer strings (e.g. "2.26.0" vs "2.25.0").
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function isNewerVersion(remote: string, current: string): boolean {
  if (!remote || !current) return false;
  return compareSemver(remote, current) > 0;
}

function versionManifestUrl(nowMs: number): string {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${cleanBase}version.json?t=${nowMs}`;
}

/**
 * Fetches the live deployed version manifest bypassing HTTP cache.
 * Returns null silently when offline or unreachable.
 */
export async function fetchRemoteAppVersion(
  nowMs: number = Date.now()
): Promise<RemoteVersionInfo | null> {
  try {
    const res = await fetch(versionManifestUrl(nowMs), {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<RemoteVersionInfo> | null;
    if (!data || typeof data.version !== 'string' || !data.version.trim()) {
      return null;
    }
    return {
      version: data.version.trim(),
      buildDate: typeof data.buildDate === 'string' ? data.buildDate : undefined,
      buildTime: typeof data.buildTime === 'string' ? data.buildTime : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Builds a cache-busted reload URL preserving pathname & hash while setting `?v=<version>&t=<ts>`.
 */
export function buildCacheBustedReloadUrl(
  currentHref: string,
  targetVersion: string,
  nowMs: number = Date.now()
): string {
  const url = new URL(currentHref);
  url.searchParams.set('v', targetVersion.replace(/^v/i, '').trim());
  url.searchParams.set('t', String(nowMs));
  return url.toString();
}

/**
 * Performs an in-place cache-busted reload preserving all localStorage data (notes, trips, vault key).
 */
export function reloadToVersion(targetVersion: string): void {
  if (typeof window === 'undefined') return;
  const nextUrl = buildCacheBustedReloadUrl(
    window.location.href,
    targetVersion,
    Date.now()
  );
  window.location.replace(nextUrl);
}
