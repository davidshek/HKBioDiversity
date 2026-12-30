import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCacheBustedReloadUrl,
  compareSemver,
  fetchRemoteAppVersion,
  isNewerVersion,
} from '../appVersionCheck';

describe('appVersionCheck (iPhone PWA zero-SW freshness service)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('compares SemVer strings accurately across minor/patch boundaries', () => {
    expect(compareSemver('2.26.0', '2.25.0')).toBeGreaterThan(0);
    expect(compareSemver('2.10.0', '2.9.9')).toBeGreaterThan(0);
    expect(compareSemver('v2.26.0', '2.26.0')).toBe(0);
    expect(compareSemver('2.25.0', '2.26.0')).toBeLessThan(0);

    expect(isNewerVersion('2.27.0', '2.26.0')).toBe(true);
    expect(isNewerVersion('2.26.1', '2.26.0')).toBe(true);
    expect(isNewerVersion('2.26.0', '2.26.0')).toBe(false);
    expect(isNewerVersion('2.25.0', '2.26.0')).toBe(false);
  });

  it('fetches version.json with cache: no-store and timestamp query, and fails silently when offline', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        version: '2.27.0',
        buildDate: '2026-12-31',
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchRemoteAppVersion(1798629999000);
    expect(res).toEqual({
      version: '2.27.0',
      buildDate: '2026-12-31',
      buildTime: undefined,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toContain('version.json?t=1798629999000');
    expect(calledInit.cache).toBe('no-store');

    // Offline / network failure returns null silently
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    expect(await fetchRemoteAppVersion(1798630000000)).toBeNull();
  });

  it('builds cache-busted reload URL preserving path and hash while setting ?v and ?t', () => {
    const out = buildCacheBustedReloadUrl(
      'https://davidshek.github.io/HKBioDiversity/?v=2.25.0#tree',
      'v2.27.0',
      1798630123456
    );
    expect(out).toBe(
      'https://davidshek.github.io/HKBioDiversity/?v=2.27.0&t=1798630123456#tree'
    );
  });
});
