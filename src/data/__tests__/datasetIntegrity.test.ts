import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ECO_SPOTS } from '../ecoSpots';
import type { CuratedVaultBundle } from '../../types/biodiversity';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../../..');
const LOCAL_VAULT_BUNDLE = path.join(
  PROJECT_ROOT,
  'data-raw',
  'vault-source',
  'curated-bundle.json'
);

describe('HK BioAtlas Dataset Integrity & Citation Compliance', () => {
  it('contains 14 HK baseline eco-spots with unique IDs and zero unencrypted species links in public file', () => {
    expect(ECO_SPOTS.length).toBe(14);
    const spotIds = new Set(ECO_SPOTS.map((s) => s.id));
    expect(spotIds.size).toBe(ECO_SPOTS.length);

    for (const spot of ECO_SPOTS) {
      expect(spot.featuredSpeciesIds).toEqual([]);
    }
  });

  it('verifies every eco-spot lies inside Hong Kong WGS84 bounds and has https citations', () => {
    for (const spot of ECO_SPOTS) {
      const [lat, lng] = spot.coordinates;
      expect(lat, `${spot.id} lat`).toBeGreaterThanOrEqual(22.14);
      expect(lat, `${spot.id} lat`).toBeLessThanOrEqual(22.57);
      expect(lng, `${spot.id} lng`).toBeGreaterThanOrEqual(113.8);
      expect(lng, `${spot.id} lng`).toBeLessThanOrEqual(114.46);

      expect(spot.sources.length, `${spot.id} sources`).toBeGreaterThan(0);
      for (const src of spot.sources) {
        expect(src.title.trim().length).toBeGreaterThan(0);
        expect(src.publisher.trim().length).toBeGreaterThan(0);
        expect(src.url).toMatch(/^https:\/\//);
      }
    }
  });

  it('validates local plaintext curated vault source when present (28 species, symmetry, IUCN protection)', () => {
    if (!fs.existsSync(LOCAL_VAULT_BUNDLE)) return; // Expected in public CI (plaintext is gitignored)

    const bundle = JSON.parse(
      fs.readFileSync(LOCAL_VAULT_BUNDLE, 'utf8')
    ) as CuratedVaultBundle;

    expect(bundle.speciesList.length).toBe(28);
    const taxa = new Set(bundle.speciesList.map((s) => s.taxonGroup));
    expect(taxa).toEqual(
      new Set(['birds', 'amphibians', 'reptiles', 'insects', 'mammals'])
    );

    const spotIds = new Set(ECO_SPOTS.map((s) => s.id));
    const speciesMap = new Map(bundle.speciesList.map((s) => [s.id, s]));
    expect(speciesMap.size).toBe(bundle.speciesList.length);

    for (const sp of bundle.speciesList) {
      expect(Number.isInteger(sp.inatTaxonId) && sp.inatTaxonId > 0).toBe(true);
      expect(Number.isInteger(sp.gbifTaxonKey) && sp.gbifTaxonKey > 0).toBe(true);
      expect(sp.referencePhoto.url).toMatch(/^https:\/\//);
      expect(sp.sources.length).toBeGreaterThan(0);
      if (sp.iucnStatus === 'CR' || sp.iucnStatus === 'EN') {
        expect(sp.locationSensitivity).toBe('high');
      }
      for (const spotId of sp.hotspotIds) {
        expect(spotIds.has(spotId)).toBe(true);
        expect(bundle.spotEnrichments[spotId]?.featuredSpeciesIds).toContain(sp.id);
      }
    }

    expect(bundle.classicComparisonPairs.length).toBeGreaterThanOrEqual(6);
    for (const pair of bundle.classicComparisonPairs) {
      expect(speciesMap.has(pair.leftId)).toBe(true);
      expect(speciesMap.has(pair.rightId)).toBe(true);
    }
  });
});
