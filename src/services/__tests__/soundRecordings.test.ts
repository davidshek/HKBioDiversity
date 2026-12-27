import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearXenoCantoApiKey,
  fetchAnimalSoundsForSpecies,
  fetchINatSoundRecordings,
  fetchXenoCantoRecordings,
  getXenoCantoSpeciesExploreUrl,
  isVocalSpeciesTaxon,
  loadXenoCantoApiKey,
  saveXenoCantoApiKey,
  XC_API_KEY_STORAGE_KEY,
} from '../soundRecordings';
import { clearApiCache } from '../cache';

describe('Dual-Source Animal Sound Recordings (Xeno-canto API v3 + iNaturalist)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    clearApiCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('identifies vocal animal groups accurately while excluding silent taxa', () => {
    expect(isVocalSpeciesTaxon({ className: 'Aves' })).toBe(true);
    expect(isVocalSpeciesTaxon({ taxonGroup: 'birds' })).toBe(true);
    expect(isVocalSpeciesTaxon({ className: 'Amphibia' })).toBe(true);
    expect(isVocalSpeciesTaxon({ order: 'Orthoptera', className: 'Insecta' })).toBe(true);
    expect(isVocalSpeciesTaxon({ family: 'Cicadidae', order: 'Hemiptera', className: 'Insecta' })).toBe(true);
    expect(isVocalSpeciesTaxon({ className: 'Mammalia', order: 'Chiroptera' })).toBe(true);

    // Non-vocal taxa must stay cleanly hidden
    expect(isVocalSpeciesTaxon({ kingdom: 'Plantae', className: 'Magnoliopsida' })).toBe(false);
    expect(isVocalSpeciesTaxon({ kingdom: 'Fungi' })).toBe(false);
    expect(isVocalSpeciesTaxon({ kingdom: 'Algae' })).toBe(false);
    expect(isVocalSpeciesTaxon({ order: 'Odonata', className: 'Insecta' })).toBe(false);
    expect(isVocalSpeciesTaxon({ order: 'Araneae', className: 'Arachnida' })).toBe(false);
    expect(isVocalSpeciesTaxon({ className: 'Anthozoa' })).toBe(false);
    expect(isVocalSpeciesTaxon({ className: 'Reptilia' })).toBe(false);
    expect(isVocalSpeciesTaxon({ className: 'Actinopterygii' })).toBe(false);
  });

  it('persists and clears personal Xeno-canto API key in localStorage only', () => {
    expect(loadXenoCantoApiKey()).toBe('');
    saveXenoCantoApiKey('  sample-xc-key-123  ');
    expect(loadXenoCantoApiKey()).toBe('sample-xc-key-123');
    expect(localStorage.getItem(XC_API_KEY_STORAGE_KEY)).toBe('sample-xc-key-123');

    clearXenoCantoApiKey();
    expect(loadXenoCantoApiKey()).toBe('');
    expect(getXenoCantoSpeciesExploreUrl('Avis spoonbillia subsp')).toBe(
      'https://xeno-canto.org/explore?query=Avis%20spoonbillia'
    );
  });

  it('fetches Xeno-canto API v3 recordings, prioritizes Hong Kong & Quality A, and normalizes https sonograms', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        expect(url).toContain('https://xeno-canto.org/api/3/recordings');
        expect(url).toContain('key=test-xc-key');
        return {
          ok: true,
          json: async () => ({
            numRecordings: '2',
            recordings: [
              {
                id: '100',
                cnt: 'Japan',
                loc: 'Tokyo',
                rec: 'Recordist JP',
                type: 'call',
                q: 'A',
                length: '0:15',
                date: '2025-04-01',
                file: 'https://xeno-canto.org/100/download',
                url: '//xeno-canto.org/100',
                lic: '//creativecommons.org/licenses/by-nc-sa/4.0/',
                sono: { med: '//xeno-canto.org/sounds/uploaded/100-med.png' },
              },
              {
                id: '200',
                cnt: 'Hong Kong',
                loc: 'Mai Po Nature Reserve',
                rec: 'Recordist HK',
                type: 'song',
                q: 'B',
                length: '0:28',
                date: '2026-01-10',
                file: 'https://xeno-canto.org/200/download',
                url: '//xeno-canto.org/200',
                lic: '//creativecommons.org/licenses/by/4.0/',
                sono: { med: '//xeno-canto.org/sounds/uploaded/200-med.png' },
              },
            ],
          }),
        };
      })
    );

    const recs = await fetchXenoCantoRecordings('Avis spoonbillia', 'test-xc-key', 4);
    expect(recs).toHaveLength(2);
    // Hong Kong recording sorted first
    expect(recs[0].id).toBe('xc-200');
    expect(recs[0].isHongKong).toBe(true);
    expect(recs[0].sonogramUrl).toBe('https://xeno-canto.org/sounds/uploaded/200-med.png');
    expect(recs[0].pageUrl).toBe('https://xeno-canto.org/200');
    expect(recs[0].license).toBe('CC BY/4.0');
  });

  it('fetches iNaturalist sounds with Hong Kong priority and global fallback, and degrades gracefully on XC error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('xeno-canto.org/api/3/recordings')) {
          return {
            ok: false,
            status: 401,
            json: async () => ({ error: 'client_error', message: 'Invalid key' }),
          };
        }
        if (url.includes('place_id=7613') && url.includes('sounds=true')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                {
                  id: 501,
                  observed_on: '2026-03-11',
                  place_guess: 'Tai Po Kau, Hong Kong',
                  uri: 'https://www.inaturalist.org/observations/501',
                  sounds: [
                    {
                      id: 901,
                      file_url: 'https://static.inaturalist.org/sounds/901.mp3',
                      attribution: '(c) HK Observer',
                      license_code: 'cc-by',
                      hidden: false,
                    },
                  ],
                },
              ],
            }),
          };
        }
        if (url.includes('sounds=true')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                {
                  id: 502,
                  observed_on: '2025-12-01',
                  place_guess: 'Taipei, Taiwan',
                  uri: 'https://www.inaturalist.org/observations/502',
                  sounds: [
                    {
                      id: 902,
                      file_url: 'https://static.inaturalist.org/sounds/902.mp3',
                      attribution: '(c) TW Observer',
                      license_code: 'cc-by-nc',
                      hidden: false,
                    },
                  ],
                },
              ],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    const inatOnly = await fetchINatSoundRecordings(1001, 4);
    expect(inatOnly).toHaveLength(2);
    expect(inatOnly[0].isHongKong).toBe(true);
    expect(inatOnly[1].isHongKong).toBe(false);

    const combined = await fetchAnimalSoundsForSpecies({
      scientificName: 'Avis spoonbillia',
      inatTaxonId: 1001,
      xcApiKey: 'bad-key',
    });
    expect(combined.xcStatus).toBe('error');
    expect(combined.xcError).toContain('Invalid key');
    expect(combined.recordings).toHaveLength(2);
  });
});
