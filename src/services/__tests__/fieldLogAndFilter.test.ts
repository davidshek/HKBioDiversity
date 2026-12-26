import { describe, expect, it } from 'vitest';
import { ECO_SPOTS } from '../../data/ecoSpots';
import {
  DEFAULT_SPECIES_FILTER,
  filterEcoSpots,
  filterSpecies,
} from '../../data/searchAndFilter';
import {
  parseImportedJson,
  serializeObservationsToCsv,
  serializeObservationsToJson,
} from '../fieldLogStorage';
import { mapRawINatObservation } from '../inaturalist';
import { haversineDistanceKm } from '../../utils/geo';
import type { FieldObservation, Species } from '../../types/biodiversity';

const SYNTHETIC_SPECIES: Species[] = [
  {
    id: 'demo-bird',
    zhName: '示例水鳥',
    enName: 'Sample Wetland Bird',
    scientificName: 'Avis examplei',
    familyZh: '示例科',
    familyEn: 'Exampleidae',
    taxonGroup: 'birds',
    inatTaxonId: 1001,
    gbifTaxonKey: 2001,
    iucnStatus: 'VU',
    hkProtection: ['香港法例第170章《野生動物保護條例》'],
    localStatus: '冬候鳥',
    locationSensitivity: 'high',
    habitats: ['wetland'],
    activeMonths: [1, 2, 11, 12],
    activityPeriod: 'diurnal',
    sizeRange: '70 cm',
    diagnosticTraits: ['特徵一'],
    ecologyNotes: '濕地生境示例',
    seasonalNotes: '冬季為主',
    hotspotIds: ['mai-po'],
    similarSpecies: [],
    referencePhoto: {
      url: 'https://example.org/bird.jpg',
      attribution: 'CC',
      license: 'cc-by',
      sourceUrl: 'https://example.org/bird',
    },
    sources: [{ title: 'Ref', publisher: 'Test', url: 'https://example.org' }],
  },
  {
    id: 'demo-reptile',
    zhName: '示例林蛇',
    enName: 'Sample Forest Snake',
    scientificName: 'Serpens silva',
    familyZh: '蛇科',
    familyEn: 'Serpentidae',
    taxonGroup: 'reptiles',
    inatTaxonId: 1002,
    gbifTaxonKey: 2002,
    iucnStatus: 'LC',
    hkProtection: ['香港法例第170章《野生動物保護條例》'],
    localStatus: '留居',
    locationSensitivity: 'standard',
    habitats: ['forest'],
    activeMonths: [4, 5, 6, 7, 8],
    activityPeriod: 'nocturnal',
    sizeRange: '90 cm',
    diagnosticTraits: ['特徵二'],
    ecologyNotes: '林地生境示例',
    seasonalNotes: '夏季活躍',
    hotspotIds: ['tai-po-kau'],
    similarSpecies: [],
    referencePhoto: {
      url: 'https://example.org/reptile.jpg',
      attribution: 'CC',
      license: 'cc-by',
      sourceUrl: 'https://example.org/reptile',
    },
    sources: [{ title: 'Ref', publisher: 'Test', url: 'https://example.org' }],
  },
];

describe('Species & Spot Search and Filtering', () => {
  it('supports Traditional Chinese, English, and Latin scientific name search', () => {
    const byZh = filterSpecies(SYNTHETIC_SPECIES, {
      ...DEFAULT_SPECIES_FILTER,
      query: '示例水鳥',
    });
    expect(byZh.map((s) => s.id)).toEqual(['demo-bird']);

    const byEn = filterSpecies(SYNTHETIC_SPECIES, {
      ...DEFAULT_SPECIES_FILTER,
      query: 'Forest Snake',
    });
    expect(byEn.map((s) => s.id)).toEqual(['demo-reptile']);

    const bySci = filterSpecies(SYNTHETIC_SPECIES, {
      ...DEFAULT_SPECIES_FILTER,
      query: 'Avis examplei',
    });
    expect(bySci.map((s) => s.id)).toEqual(['demo-bird']);
  });

  it('filters multi-dimensionally by taxon, legal protection, month, and spot', () => {
    const cap170Reptiles = filterSpecies(SYNTHETIC_SPECIES, {
      ...DEFAULT_SPECIES_FILTER,
      taxonGroup: 'reptiles',
      protectedCap170Only: true,
    });
    expect(cap170Reptiles.map((s) => s.id)).toEqual(['demo-reptile']);

    const winterMaiPoBirds = filterSpecies(SYNTHETIC_SPECIES, {
      ...DEFAULT_SPECIES_FILTER,
      taxonGroup: 'birds',
      month: 1,
      spotId: 'mai-po',
    });
    expect(winterMaiPoBirds.map((s) => s.id)).toEqual(['demo-bird']);
  });

  it('filters eco-spots by region and habitat', () => {
    const hkiSpots = filterEcoSpots(ECO_SPOTS, { region: 'HKI' });
    expect(hkiSpots.map((s) => s.id).sort()).toEqual([
      'lung-fu-shan',
      'tai-tam',
    ]);

    const mangroveSpots = filterEcoSpots(ECO_SPOTS, { habitat: 'mangrove' });
    expect(mangroveSpots.some((s) => s.id === 'ting-kok')).toBe(true);
    expect(mangroveSpots.some((s) => s.id === 'mai-po')).toBe(true);
  });
});

describe('Field Log CSV/JSON Serialization & Parsing', () => {
  const sampleLogs: FieldObservation[] = [
    {
      id: 'obs_1',
      speciesId: 'demo-bird',
      speciesName: '示例水鳥',
      scientificName: 'Avis examplei',
      spotId: 'mai-po',
      locationName: '米埔自然保護區',
      observedDate: '2026-12-20',
      timeOfDay: 'diurnal',
      count: 3,
      coordinates: [22.49132, 114.03621],
      notes: '魚塘觀察，"3隻成體"',
      createdAt: '2026-12-20T12:00:00.000Z',
    },
  ];

  it('serializes CSV with UTF-8 BOM and proper RFC 4180 quote escaping', () => {
    const csv = serializeObservationsToCsv(sampleLogs);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('示例水鳥');
    expect(csv).toContain('"魚塘觀察，""3隻成體"""');
  });

  it('roundtrips JSON export and import and rejects malformed payloads', () => {
    const json = serializeObservationsToJson(sampleLogs);
    const parsed = parseImportedJson(json);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].speciesName).toBe('示例水鳥');
    expect(parsed[0].count).toBe(3);

    expect(() => parseImportedJson('{"observations": []}')).toThrow();
    expect(() => parseImportedJson('not json')).toThrow();
  });
});

describe('iNaturalist Adapter & Geo Utilities', () => {
  it('maps GeoJSON [lng, lat] to [lat, lng] and preserves obscured flag', () => {
    const mapped = mapRawINatObservation({
      id: 999999,
      observed_on: '2026-11-12',
      place_guess: 'Tai Po, Hong Kong',
      obscured: true,
      geojson: { type: 'Point', coordinates: [114.179, 22.42] },
      user: { login: 'hk_naturalist', name: 'HK Naturalist' },
      taxon: { name: 'Taxon examplei', preferred_common_name: 'Example Species' },
      photos: [
        {
          url: 'https://example.org/photos/123/square.jpg',
          attribution: '(c) Test',
          license_code: 'cc-by-nc',
        },
      ],
    });

    expect(mapped.coordinates).toEqual([22.42, 114.179]);
    expect(mapped.obscured).toBe(true);
    expect(mapped.photoUrl).toBe('https://example.org/photos/123/medium.jpg');
    expect(mapped.uri).toBe('https://www.inaturalist.org/observations/999999');
  });

  it('computes accurate Haversine distance between Mai Po and Tai Po Kau', () => {
    const maiPo = ECO_SPOTS.find((s) => s.id === 'mai-po')!;
    const taiPoKau = ECO_SPOTS.find((s) => s.id === 'tai-po-kau')!;
    const km = haversineDistanceKm(maiPo.coordinates, taiPoKau.coordinates);
    expect(km).toBeGreaterThan(14);
    expect(km).toBeLessThan(19);
  });
});
