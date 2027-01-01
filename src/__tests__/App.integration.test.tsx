import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import {
  bytesToBase64,
  deriveVaultKeyFromPassphrase,
  encryptVaultEnvelope,
  lockVault,
} from '../services/vaultCrypto';
import { clearOfficialChecklistCache } from '../services/officialChecklist';
import type {
  CuratedVaultBundle,
  EncryptedVaultEnvelope,
} from '../types/biodiversity';

// Lightweight Leaflet mock for jsdom environment
vi.mock('leaflet', () => {
  const createChainable = () => {
    const obj: Record<string, unknown> = {};
    obj.addTo = vi.fn(() => obj);
    obj.clearLayers = vi.fn(() => obj);
    obj.bindTooltip = vi.fn(() => obj);
    obj.bindPopup = vi.fn(() => obj);
    obj.on = vi.fn(() => obj);
    obj.off = vi.fn(() => obj);
    obj.remove = vi.fn();
    obj.removeLayer = vi.fn();
    obj.flyTo = vi.fn();
    obj.fitBounds = vi.fn();
    obj.getBounds = vi.fn(() => ({
      getNorthEast: () => ({ lat: 22.52, lng: 114.35 }),
      getSouthWest: () => ({ lat: 22.2, lng: 113.88 }),
    }));
    obj.getZoom = vi.fn(() => 11);
    obj.invalidateSize = vi.fn();
    return obj;
  };
  return {
    default: {
      map: vi.fn(() => createChainable()),
      tileLayer: vi.fn(() => createChainable()),
      layerGroup: vi.fn(() => createChainable()),
      divIcon: vi.fn(() => ({})),
      marker: vi.fn(() => createChainable()),
      circleMarker: vi.fn(() => createChainable()),
      control: {
        zoom: vi.fn(() => createChainable()),
      },
    },
  };
});

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = MockResizeObserver;

const TEST_PASSPHRASE = 'test-vault-passphrase';

const MOCK_CURATED_BUNDLE: CuratedVaultBundle = {
  speciesList: [
    {
      id: 'demo-bird',
      zhName: '示例琵鷺',
      enName: 'Sample Spoonbill',
      scientificName: 'Avis spoonbillia',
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
      sizeRange: '74 cm',
      diagnosticTraits: ['測試辨識特徵'],
      ecologyNotes: '測試生態說明',
      seasonalNotes: '冬季觀察',
      hotspotIds: ['mai-po'],
      similarSpecies: [],
      referencePhoto: {
        url: 'https://example.org/bird.jpg',
        attribution: '(c) Test',
        license: 'cc-by',
        sourceUrl: 'https://example.org/bird',
      },
      sources: [{ title: 'Ref', publisher: 'AFCD', url: 'https://www.afcd.gov.hk/' }],
    },
    {
      id: 'demo-butterfly',
      zhName: '示例鳳蝶',
      enName: 'Sample Birdwing',
      scientificName: 'Papiliona alpha',
      familyZh: '鳳蝶科',
      familyEn: 'Papilionidae',
      taxonGroup: 'insects',
      inatTaxonId: 1002,
      gbifTaxonKey: 2002,
      iucnStatus: 'LC',
      hkProtection: ['香港法例第170章《野生動物保護條例》'],
      localStatus: '常見',
      locationSensitivity: 'standard',
      habitats: ['forest'],
      activeMonths: [4, 5, 6, 7],
      activityPeriod: 'diurnal',
      sizeRange: '12 cm',
      diagnosticTraits: ['測試蝶翼特徵'],
      ecologyNotes: '測試蝴蝶生態',
      seasonalNotes: '春夏活躍',
      hotspotIds: ['tai-po-kau'],
      similarSpecies: [],
      referencePhoto: {
        url: 'https://example.org/butterfly.jpg',
        attribution: '(c) Test',
        license: 'cc-by',
        sourceUrl: 'https://example.org/butterfly',
      },
      sources: [{ title: 'Ref', publisher: 'AFCD', url: 'https://www.afcd.gov.hk/' }],
    },
  ],
  classicComparisonPairs: [
    {
      id: 'demo-pair',
      title: '示例水鳥 vs 示例鳳蝶',
      subtitle: '測試對比組',
      leftId: 'demo-bird',
      rightId: 'demo-butterfly',
    },
  ],
  curatedAliases: {},
  spotEnrichments: {
    'mai-po': {
      ecologicalHighlights: '已解密之米埔進階生態亮點',
      featuredSpeciesIds: ['demo-bird'],
    },
  },
};

const MOCK_TAXONOMY_INDEX = {
  generatedAt: '2026-12-26T08:00:00.000Z',
  sources: {
    biodiversityCsv: {
      title: 'AFCD CSV',
      url: 'https://data.gov.hk/',
      csvUrl: 'https://www.afcd.gov.hk/',
      chordataCount: 922,
      csvInsectEnrichedCount: 336,
    },
    insectsPdf: {
      title: 'AFCD Insects 2nd Ed.',
      isbn: '978-988-70800-0-8',
      url: 'https://www.afcd.gov.hk/',
      speciesCount: 10074,
      synonymsCount: 36654,
      part2Counts: { plant: 39579, stored: 1187, enemies: 3932, vertebrates: 794 },
      referencesCount: 1400,
    },
  },
  totalAnimaliaSpecies: 10996,
  taxonomyTree: [
    {
      name: 'Arthropoda',
      zh: '節肢動物門',
      count: 10074,
      classes: [
        {
          name: 'Insecta',
          zh: '昆蟲綱',
          count: 10000,
          orders: [
            {
              name: 'Lepidoptera',
              zh: '鱗翅目',
              count: 2500,
              families: [{ name: 'Papilionidae', zh: '鳳蝶科', count: 22 }],
            },
            {
              name: 'Odonata',
              zh: '蜻蛉目',
              count: 149,
              families: [{ name: 'Libellulidae', zh: '蜻科', count: 50 }],
            },
          ],
        },
      ],
    },
  ],
};

let encryptedMocks: Record<string, EncryptedVaultEnvelope> = {};

describe('HK BioAtlas v2.13.0 Tree Persistence, Official HK Backbone + iNat Aux Split & Map iNat Explorer Integration', () => {
  beforeAll(async () => {
    const salt = bytesToBase64(globalThis.crypto.getRandomValues(new Uint8Array(16)));
    const key = await deriveVaultKeyFromPassphrase(TEST_PASSPHRASE, salt, 5000);
    encryptedMocks = {
      'vault-curated.enc.json': await encryptVaultEnvelope(MOCK_CURATED_BUNDLE, key, salt, 5000),
      'vault-taxonomy-index.enc.json': await encryptVaultEnvelope(MOCK_TAXONOMY_INDEX, key, salt, 5000),
      'vault-chordata.enc.json': await encryptVaultEnvelope(
        [
          [
            'ch-1',
            'Avis spoonbillia',
            'Sample Spoonbill',
            '示例琵鷺',
            'Chordata',
            '脊索動物門',
            'Aves',
            '鳥綱',
            'Pelecaniformes',
            '鵜形目',
            'Exampleidae',
            '示例科',
            'Birds',
            '鳥類',
            'Avis',
            '示例屬',
          ],
        ],
        key,
        salt,
        5000
      ),
      'vault-insects.enc.json': await encryptVaultEnvelope(
        [
          [
            'in-1',
            'Papiliona alpha',
            '(Author, 1900)',
            'Insecta',
            '昆蟲綱',
            'Lepidoptera',
            '鱗翅目',
            'Papilionidae',
            '鳳蝶科',
            'Papilioninae',
            '示例鳳蝶',
            'Sample Birdwing',
            650,
            [],
            'AFCD',
            '鳳蝶亞科',
            'Papiliona',
            '示例鳳蝶屬',
            'Glossata',
            '有喙亞目',
            'Papilionoidea',
            '鳳蝶總科',
          ],
          [
            'in-1b',
            'Papiliona nophoto',
            'Author, 1910',
            'Insecta',
            '昆蟲綱',
            'Lepidoptera',
            '鱗翅目',
            'Papilionidae',
            '鳳蝶科',
            'Papilioninae',
            '示例無圖鳳蝶',
            'Unpictured Birdwing',
            652,
            [],
            'AFCD',
            '鳳蝶亞科',
            'Papiliona',
            '示例鳳蝶屬',
            'Glossata',
            '有喙亞目',
            'Papilionoidea',
            '鳳蝶總科',
          ],
          [
            'in-2',
            'Betaflora gamma',
            'Author, 1920',
            'Insecta',
            '昆蟲綱',
            'Lepidoptera',
            '鱗翅目',
            'Papilionidae',
            '鳳蝶科',
            'Papilioninae',
            '次示例鳳蝶',
            'Second Butterfly',
            655,
            [],
            'AFCD',
            '鳳蝶亞科',
            'Betaflora',
            '次示例屬',
            'Glossata',
            '有喙亞目',
            'Papilionoidea',
            '鳳蝶總科',
          ],
          [
            'in-3',
            'Odonata examplei',
            'Author, 1950',
            'Insecta',
            '昆蟲綱',
            'Odonata',
            '蜻蛉目',
            'Libellulidae',
            '蜻科',
            '',
            '示例紅蜻',
            'Sample Skimmer',
            200,
            [],
            'AFCD',
            '',
            'Odonata',
            '示例蜻屬',
            'Anisoptera',
            '差翅亞目',
            'Libelluloidea',
            '蜻總科',
          ],
          [
            'in-4',
            'Odonata solitaria',
            'Author, 1960',
            'Insecta',
            '昆蟲綱',
            'Odonata',
            '蜻蛉目',
            'Libellulidae',
            '蜻科',
            '',
            '示例孤獨蜻',
            'Solitary Skimmer',
            205,
            [],
            'AFCD',
            '',
            'Odonata',
            '示例蜻屬',
            'Anisoptera',
            '差翅亞目',
            'Libelluloidea',
            '蜻總科',
          ],
        ],
        key,
        salt,
        5000
      ),
      'vault-hosts-plant.enc.json': await encryptVaultEnvelope(
        [
          [
            'Hostflora sp.',
            'Fabaceae',
            '',
            'LEPI',
            'Papilionidae',
            'Papiliona alpha',
            'Sample Birdwing',
            984,
            '示例鳳蝶',
            '豆科',
            '鳳蝶科',
            'Papiliona',
            '示例鳳蝶屬',
            'Fabales',
            '豆目',
            'Hostflora',
            '示例豆屬',
            '示例豆屬',
          ],
        ],
        key,
        salt,
        5000
      ),
      'vault-hosts-other.enc.json': await encryptVaultEnvelope(
        { stored: [], enemies: [], vertebrates: [] },
        key,
        salt,
        5000
      ),
      'vault-references.enc.json': await encryptVaultEnvelope(
        [[1, 'Sample Reference (2025).', 2626]],
        key,
        salt,
        5000
      ),
      'vault-dragonflies.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-26T10:00:00.000Z',
          sourceTitle: '香港蜻蜓（HK Dragonfly）',
          sourceSiteUrl: 'https://www.hkdragonfly.com/',
          copyright: '© 2019 by Ernest Chiu, Tom Li & Nelson Wan (hkdragonfly.com)',
          speciesCount: 2,
          afcdMatchedCount: 2,
          comparisonsCount: 1,
          species: [
            {
              id: 'hkdf-demo-1',
              zhName: '示例紅蜻',
              scientificName: 'Odonata examplei',
              afcdSpeciesId: 'in-3',
              family: 'Libellulidae',
              familyZh: '蜻科',
              genus: 'Odonata',
              genusZh: '示例蜻屬',
              habitat: '沼澤、池塘',
              bodyLength: '35-40 mm',
              hkDistribution: '全港廣泛分佈',
              flightSeason: '三至十一月',
              similarSpeciesNames: ['示例黃蜻'],
              traitsGeneral: [],
              traitsMale: ['合胸和腹部紅色'],
              traitsFemale: ['合胸和腹部黃褐色'],
              extraNotes: [],
              sourceUrl: 'https://www.hkdragonfly.com/demo-1',
            },
            {
              id: 'hkdf-demo-2',
              zhName: '示例孤獨蜻',
              scientificName: 'Odonata solitaria',
              afcdSpeciesId: 'in-4',
              family: 'Libellulidae',
              familyZh: '蜻科',
              genus: 'Odonata',
              genusZh: '示例蜻屬',
              habitat: '山澗',
              bodyLength: '42 mm',
              hkDistribution: '局部區域',
              flightSeason: '五至九月',
              similarSpeciesNames: [],
              traitsGeneral: ['翅透明無斑'],
              traitsMale: [],
              traitsFemale: [],
              extraNotes: [],
              sourceUrl: 'https://www.hkdragonfly.com/demo-2',
            },
          ],
          comparisons: [
            {
              id: 'hkdf-vs-demo',
              title: '示例紅蜻 vs 示例黃蜻',
              sourceUrl: 'https://www.hkdragonfly.com/demo-vs',
              entries: [
                {
                  zhName: '示例紅蜻',
                  scientificName: 'Odonata examplei',
                  afcdSpeciesId: 'in-3',
                  traits: ['翅基部具紅斑'],
                },
                {
                  zhName: '示例黃蜻',
                  traits: ['翅全透明無斑'],
                },
              ],
            },
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-hkbih-species.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-26T13:20:00.000Z',
          sourceTitle: '漁農自然護理署 香港生物多樣性資訊站（HKBIH）',
          sourceSiteUrl: 'https://bih.gov.hk/tc/species-database/index.html',
          totalHkbihSpecies: 2,
          matchedExistingCount: 0,
          addedSpeciesCount: 2,
          kingdomAddedCounts: { Animalia: 1, Plantae: 1, Algae: 0, Fungi: 0 },
          groupStats: [],
          species: [
            [
              'hkbih-9001',
              'Araneus samplei',
              'Author, 1969',
              '示例園蛛',
              'Sample Orb-weaver',
              'Animalia',
              '動物界',
              'Arthropoda',
              '節肢動物門',
              'Arachnida',
              '蛛形綱',
              'Araneae',
              '蜘蛛目',
              'Araneidae',
              '園蛛科',
              'Araneus',
              '園蛛屬',
              9001,
              17,
              '蜘蛛',
              '',
              '',
              '原生',
              0,
            ],
            [
              'hkbih-9002',
              'Flora samplei',
              'L.',
              '示例山花',
              'Sample Wildflower',
              'Plantae',
              '植物界',
              'Tracheophyta',
              '維管植物門',
              'Magnoliopsida',
              '雙子葉植物',
              'Angiosperms (dicotyledons)',
              '被子植物 (雙子葉植物)',
              'Acanthaceae',
              '爵床科',
              'Flora',
              '示例花屬',
              9002,
              8,
              '植物',
              '',
              '被子植物 (雙子葉植物)',
              '原生',
              1,
            ],
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-hkbih-profiles.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-26T13:20:00.000Z',
          sourceTitle: '漁農自然護理署 香港生物多樣性資訊站（HKBIH）',
          sourceSiteUrl: 'https://bih.gov.hk/tc/species-database/index.html',
          copyright: '© 香港特別行政區政府 漁農自然護理署（HKBIH · bih.gov.hk）',
          totalProfiles: 2,
          byId: {
            '9001': {
              id: 9001,
              u: 'https://bih.gov.hk/tc/species-database/species-information/index.html?id=9001',
              g: 17,
              gz: '蜘蛛',
              dt: '示例蜘蛛形態描述：腹部綠色呈菱形。',
              dp: '示例研究員',
            },
            '9002': {
              id: 9002,
              u: 'https://bih.gov.hk/tc/species-database/species-information/index.html?id=9002',
              g: 8,
              gz: '植物',
              pt: '被子植物 (雙子葉植物)',
              nat: '原生',
              c96: 1,
              fl: '4月、5月、6月',
              fr: '7月、8月',
              dt: '示例原生受保護植物描述。',
              dp: '香港植物標本室',
            },
          },
          bySci: {
            'araneus samplei': 9001,
            'flora samplei': 9002,
          },
        },
        key,
        salt,
        5000
      ),
      'vault-literature-index.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-26T22:50:00.000Z',
          sourceTitle: '漁農自然護理署《香港物種探索》（第 1–28 期）',
          totalIssues: 1,
          totalPages: 2,
          totalChars: 300,
          linkedSpeciesCount: 1,
          totalExcerpts: 1,
          issues: [
            {
              id: 'issue-28',
              issueNum: 28,
              issueLabel: '第 28 期（Issue No. 28）',
              dateLabel: 'March 2026',
              filename: 'hkbonewsletter_IssueNo28.pdf',
              highlightTitle: 'Sample Feature Article',
              pageCount: 2,
              mentionedSpeciesCount: 1,
            },
          ],
          bySpecies: {
            'flora samplei': {
              totalMentions: 1,
              excerpts: [
                {
                  issueId: 'issue-28',
                  issueNum: 28,
                  issueLabel: '第 28 期（Issue No. 28）',
                  dateLabel: 'March 2026',
                  page: 2,
                  matchedTerm: 'Flora samplei',
                  categories: ['辨識特徵', '生境生態'],
                  snippet:
                    'Diagnostic markings of Flora samplei include bright petals in stream-side habitats.',
                },
              ],
              occurrences: [['issue-28', 28, 2]],
            },
          },
        },
        key,
        salt,
        5000
      ),
      'vault-literature-full.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-26T22:50:00.000Z',
          sourceTitle: '漁農自然護理署《香港物種探索》（第 1–28 期）',
          totalIssues: 1,
          totalPages: 2,
          linkedSpeciesCount: 1,
          issues: [
            {
              id: 'issue-28',
              issueNum: 28,
              issueLabel: '第 28 期（Issue No. 28）',
              dateLabel: 'March 2026',
              filename: 'hkbonewsletter_IssueNo28.pdf',
              highlightTitle: 'Sample Feature Article',
              pageCount: 2,
              mentionedSpeciesCount: 1,
              mentionedSpecies: [
                {
                  k: 'flora samplei',
                  s: 'Flora samplei',
                  z: '示例山花',
                  g: '植物',
                },
              ],
              pages: [
                {
                  p: 1,
                  text: 'Cover of Issue 28 Hong Kong Biodiversity.',
                  mentions: [],
                },
                {
                  p: 2,
                  text: 'Diagnostic markings of Flora samplei include bright petals in stream-side habitats.',
                  mentions: [
                    {
                      k: 'flora samplei',
                      s: 'Flora samplei',
                      z: '示例山花',
                      t: ['Flora samplei'],
                    },
                  ],
                },
              ],
            },
          ],
          supplementaryTables: [],
          supplementaryFigures: [],
        },
        key,
        salt,
        5000
      ),
      'vault-ebird.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-28T03:00:00.000Z',
          sourceTitle: 'eBird (Cornell Lab of Ornithology) — Hong Kong (Region: HK)',
          sourceUrl: 'https://ebird.org/region/HK',
          apiDocsUrl: 'https://documenter.getpostman.com/view/664302/S1ENwy59',
          recentWindowDays: 14,
          stats: {
            hkSpplistCount: 2,
            matchedExistingBirds: 1,
            addedBirdsCount: 1,
            hotspotsCount: 1,
            recentSightingsCount: 2,
            notableSightingsCount: 1,
            notableSpeciesCount: 1,
            hasApiKeyData: true,
          },
          ebdMeta: {
            filename: 'ebd_HK_sample.txt',
            totalCompleteChecklists: 1200,
            speciesWithFreqCount: 1,
          },
          bySci: {
            'avis spoonbillia': {
              c: 'demospo1',
              zh: '示例琵鷺',
              en: 'Sample Spoonbill',
              o: 'Pelecaniformes',
              f: 'Exampleidae',
              to: 7588,
              hk: 1,
              mf: [12, 10, 5, 0, 0, 0, 0, 0, 0, 2, 8, 15],
            },
            'vagranta rarei': {
              c: 'demovag1',
              zh: '示例迷鳥',
              en: 'Sample Vagrant',
              o: 'Anseriformes',
              f: 'Anatidae',
              to: 123,
              hk: 1,
            },
          },
          addedBirds: [
            [
              'ebird-demovag1',
              'Vagranta rarei',
              'Sample Vagrant',
              '示例迷鳥',
              'eBird (zh_HK)',
              'Anseriformes',
              '雁形目',
              'Anatidae',
              '鴨科',
              'Vagranta',
              '',
              'demovag1',
              123,
            ],
          ],
          hotspots: [
            {
              locId: 'L999999',
              locName: 'Mai Po eBird Hotspot 米埔觀鳥熱點',
              lat: 22.49,
              lng: 114.04,
              latestObsDt: '2026-12-27 09:00',
              numSpeciesAllTime: 455,
              numChecklistsAllTime: 5000,
            },
          ],
          recentSightings: [
            {
              speciesCode: 'demospo1',
              sciName: 'Avis spoonbillia',
              comNameZh: '示例琵鷺',
              comNameEn: 'Sample Spoonbill',
              locId: 'L999999',
              locName: 'Mai Po eBird Hotspot 米埔觀鳥熱點',
              obsDt: '2026-12-27 09:00',
              howMany: 3,
              lat: 22.49,
              lng: 114.04,
              subId: 'S999001',
              isNotable: false,
              obsValid: true,
              obsReviewed: false,
              locationPrivate: false,
            },
            {
              speciesCode: 'demovag1',
              sciName: 'Vagranta rarei',
              comNameZh: '示例迷鳥',
              comNameEn: 'Sample Vagrant',
              locId: 'L999999',
              locName: 'Mai Po eBird Hotspot 米埔觀鳥熱點',
              obsDt: '2026-12-27 08:30',
              howMany: 1,
              lat: 22.49,
              lng: 114.04,
              subId: 'S999002',
              isNotable: true,
              obsValid: true,
              obsReviewed: false,
              locationPrivate: false,
              userDisplayName: 'Test HK Birder',
            },
          ],
          notableSightings: [
            {
              speciesCode: 'demovag1',
              sciName: 'Vagranta rarei',
              comNameZh: '示例迷鳥',
              comNameEn: 'Sample Vagrant',
              locId: 'L999999',
              locName: 'Mai Po eBird Hotspot 米埔觀鳥熱點',
              obsDt: '2026-12-27 08:30',
              howMany: 1,
              lat: 22.49,
              lng: 114.04,
              subId: 'S999002',
              isNotable: true,
              obsValid: true,
              obsReviewed: false,
              locationPrivate: false,
              userDisplayName: 'Test HK Birder',
            },
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-vn-odonata.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T02:00:00.000Z',
          regionCode: 'VN',
          regionZh: '越南',
          regionEn: 'Vietnam',
          inatPlaceId: 6847,
          sourceTitle: 'Checklist of Vietnam Odonata (2026)',
          totalSpecies: 1,
          species: [
            [
              'vn-odo-1',
              'Devadatta cyanocephala',
              'Hämäläinen, Sasamoto & Karube, 2006',
              '藍頭迪蟌',
              'Vietnam Odonata Checklist',
              '藍頭迪蟌TW',
              'Blue-headed Devadatta',
              'Zygoptera',
              '均翅亞目',
              'Devadattidae',
              '迪蟌科',
              'Devadatta',
              '迪蟌屬',
              'LC',
              '',
              'Hue (Bach Ma), Da Nang (Ba Na)',
              '',
              1,
              0,
              149358,
              1,
              [],
            ],
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-sssi.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T03:00:00.000Z',
          sourceTitle: '香港具特殊科學價值地點登記冊（規劃署）',
          sourceAuthority: 'Planning Department (PlanD)',
          totalActiveCount: 1,
          deletedCodes: [],
          sites: [
            {
              code: '59',
              zhName: '沙羅洞',
              enName: 'Sha Lo Tung',
              region: 'NT',
              districtZh: '大埔／新界東北',
              designatedDate: '16.1.1997',
              areaHa: 22.05,
              coordinates: [22.47838, 114.182723],
              coordSource: 'OpenStreetMap SSSI Boundary Center (way/931372063)',
              primaryHabitat: 'stream',
              summaryZh: '規劃署編號第 59 號具特殊科學價值地點（SSSI）。',
              summaryEn:
                'Important habitats of an extremely diverse community of dragonflies.',
              ecologicalFeaturesZh: ['法定登記面積：約 22.05 公頃'],
              ecologicalFeaturesEn: [],
              mentionedSpecies: [],
              linkedEcoSpotIds: ['sha-lo-tung'],
              sourceFilename: '59_沙羅洞_16.1.1997.pdf',
              hasBoundaryMap: false,
            },
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-dragonfly-books-index.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T03:00:00.000Z',
          books: [],
          matchedSpeciesCount: 0,
          bySci: {},
          aliasToCanonical: {},
          keysByNodeKey: {},
          anatomyDiagrams: [],
        },
        key,
        salt,
        5000
      ),
      'vault-jidf-index.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T04:00:00.000Z',
          sourceTitle: 'IDF Report 30 & 31 (Reels 2019–2020)',
          authors: 'Graham T. Reels',
          totalSites: 1,
          compositeRankings: [],
          sites: [
            {
              siteNumber: 29,
              siteCode: 'WKT',
              enName: 'Wu Kau Tang',
              zhName: '烏蛟騰',
              districtZh: '大埔／新界東北',
              region: 'NT',
              coordinates: [22.5078, 114.2367],
              elevationM: 60,
              surveyDates: ['2017-06-10'],
              gpsRaw: '22.5078°N, 114.2367°E',
              primaryHabitat: 'stream',
              speciesRichness: 54,
              conservationRank: 4,
              conservationScore: 42,
              isNewKeySite: true,
              summaryEn: 'Streams and marshes in north-eastern NT.',
              recordedSpecies: [
                {
                  k: 'odonata examplei',
                  s: 'Odonata examplei',
                  z: '示例紅蜻',
                  g: '蜻蛉目',
                },
              ],
              pdfPage: 16,
            },
          ],
          matchedSpeciesCount: 1,
          bySci: {
            'odonata examplei': {
              canonicalSciName: 'Odonata examplei',
              bookSciName: 'Odonata examplei',
              zhName: '示例紅蜻',
              redList: 'LC',
              conservationStatus: 'Locally threatened',
              notesEn: 'Test Reels 2019 local conservation summary.',
              recordedSiteNumbers: [29],
              table2Page: 25,
            },
          },
          aliasToCanonical: {},
        },
        key,
        salt,
        5000
      ),
      'vault-spiders-index.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T04:00:00.000Z',
          sourceTitle: 'Spider Families of the World (2007)',
          authors: 'R. Jocqué & A.S. Dippenaar-Schoeman',
          publisher: 'Royal Museum for Central Africa',
          totalFamilies: 1,
          familiesList: [
            {
              family: 'Liphistiidae',
              zhName: '節板蛛科',
              enName: 'Segmented trapdoor spiders',
              clade: 'Mesothelae（中紡亞目）',
            },
          ],
          byFamily: {
            liphistiidae: {
              family: 'Liphistiidae',
              zhName: '節板蛛科',
              enName: 'Segmented trapdoor spiders',
              authorYear: 'Thorell, 1869',
              typeGenus: 'Liphistius',
              generaSummary: '5 genera',
              clade: 'Mesothelae（中紡亞目）',
              diagnosticCharacters: 'Segmented abdomen with anterior spinnerets.',
              descriptiveSections: [],
              distribution: 'East and Southeast Asia.',
              lifestyle: 'Burrowing trapdoor spiders.',
              bookPage: 162,
              pdfPage: 162,
              hasPlate: false,
            },
          },
          keys: [
            {
              id: 'spiders-2007-key-webs',
              bookId: 'spiders-2007',
              nodeKey: 'order:araneae',
              title: '蜘蛛網檢索表（Key to Spider Webs）',
              source: 'Jocqué & Dippenaar-Schoeman (2007), p.309',
              couplets: [
                {
                  number: 1,
                  leadA: {
                    label: '1a',
                    description: 'Orb web',
                    resultTaxon: 'Araneidae',
                  },
                  leadB: {
                    label: '1b',
                    description: 'Burrow with trapdoor',
                    resultTaxon: 'Liphistiidae',
                  },
                },
              ],
            },
          ],
          glossary: [
            {
              term: 'cribellum',
              definition: 'Sieve-like silk-producing plate in front of spinnerets.',
            },
          ],
          phylogenyClades: [],
          morphologyDiagrams: [],
        },
        key,
        salt,
        5000
      ),
      'vault-cn-spiders-index.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T08:00:00.000Z',
          sourceTitle: '《中國蜘蛛生態大圖鑑》',
          sourceTitleEn: 'Chinese Spiders Illustrated',
          authors: '張志升、王露雨',
          publisher: '重慶大學出版社',
          totalFamilies: 1,
          totalSpecies: 1,
          hkMatchedCount: 0,
          familiesByName: {
            agelenidae: {
              family: 'Agelenidae',
              zhName: '漏斗蛛科',
              bookPage: 25,
              pdfPage: 43,
              descriptionZh: '漏斗蛛科多於落葉與灌叢結漏斗狀網。',
              speciesCount: 1,
              hasPlate: false,
            },
          },
          generaList: [
            {
              genus: 'Draconarius',
              genusZh: '龍隙蛛屬',
              family: 'Agelenidae',
              familyZh: '漏斗蛛科',
              speciesCount: 1,
            },
          ],
          species: [
            {
              id: 'cnsp-test-1',
              scientificName: 'Draconarius exiguus',
              zhName: '小腔龍隙蛛',
              family: 'Agelenidae',
              familyZh: '漏斗蛛科',
              genus: 'Draconarius',
              genusZh: '龍隙蛛屬',
              diagnosisZh: '雄蛛體長 4–6 mm，腹部具人字形斑紋。',
              habitsZh: '於落葉層結漏斗網。',
              distributionZh: '重慶、貴州。',
              bookPage: 32,
              pdfPage: 50,
              chapterId: 'cnsp-agelenidae',
            },
          ],
          bySci: { 'draconarius exiguus': 0 },
          chapters: [],
        },
        key,
        salt,
        5000
      ),
      'vault-cn-dragonflies-index.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T08:00:00.000Z',
          sourceTitle: '《中國蜻蜓大圖鑑》',
          sourceTitleEn: 'Dragonflies and Damselflies of China',
          authors: '張浩淼',
          publisher: '重慶大學出版社',
          totalFamilies: 1,
          totalGenera: 1,
          totalSpecies: 1,
          hkMatchedCount: 1,
          vnMatchedCount: 0,
          familiesByName: {},
          generaByName: {},
          generaList: [
            {
              genus: 'Hylaeothemis',
              genusZh: '沼蜻屬',
              family: 'Libellulidae',
              familyZh: '蜻科',
              suborder: 'Anisoptera',
              suborderZh: '差翅亞目',
              speciesCount: 1,
            },
          ],
          species: [
            {
              id: 'cndf-test-1',
              scientificName: 'Hylaeothemis clementia',
              zhName: '沼蜻',
              suborder: 'Anisoptera',
              suborderZh: '差翅亞目',
              family: 'Libellulidae',
              familyZh: '蜻科',
              genus: 'Hylaeothemis',
              genusZh: '沼蜻屬',
              morphologyZh: '體黑色具黃斑。',
              measurementsZh: '體長 32 mm。',
              habitatZh: '熱帶雨林小型池塘。',
              distributionZh: '雲南、海南。',
              flightSeasonZh: '5–8 月。',
              volume: 2,
              bookPage: 780,
              pdfPage: 50,
              chapterId: 'cndf-libellulidae',
            },
          ],
          bySci: { 'hylaeothemis clementia': 0 },
          aliasToSci: {},
          chapters: [
            {
              id: 'cndf-libellulidae',
              issueNumber: 1,
              issueLabel: '蜻科 Libellulidae',
              dateLabel: '下冊 P.780',
              filename: '中国蜻蜓大图鉴 下.pdf',
              highlightTitle: '蜻科中國蜻蜓分種記述',
              pageCount: 1,
              mentionedSpeciesCount: 1,
              mentionedSpecies: [
                {
                  k: 'hylaeothemis clementia',
                  s: 'Hylaeothemis clementia',
                  z: '沼蜻',
                },
              ],
              pages: [
                {
                  p: 1,
                  text: '沼蜻 Hylaeothemis clementia 體黑色具黃斑，棲息於熱帶雨林小型池塘。',
                  mentions: [
                    {
                      k: 'hylaeothemis clementia',
                      s: 'Hylaeothemis clementia',
                      z: '沼蜻',
                      t: ['Hylaeothemis clementia', '沼蜻'],
                    },
                  ],
                },
              ],
            },
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-cn-birds-index.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T14:00:00.000Z',
          hkscMeta: {
            sourceTitle: '《中國香港及華南鳥類野外手冊》',
            authors: '尹璉、費嘉倫、林超英',
            publisher: '香港觀鳥會',
            totalSpecies: 1,
          },
          cnMeta: {
            sourceTitle: '《中國鳥類觀察手冊》',
            authors: '劉陽、陳水華',
            publisher: '湖南科學技術出版社',
            totalFamilies: 1,
            totalGenera: 1,
            totalSpecies: 1,
            hkMatchedCount: 1,
          },
          hkscSpecies: [
            {
              id: 'hksc-demo-1',
              scientificName: 'Avis spoonbillia',
              zhName: '示例琵鷺',
              enName: 'Sample Spoonbill',
              observationNotesZh: '嘴呈匙狀，冬季常見於米埔泥灘。',
              statusZh: '香港冬候鳥。',
              distributionZh: '香港及華南沿海。',
              bookPage: 62,
              pdfPage: 62,
              chapterId: 'hksc-ch-1',
            },
          ],
          hkscBySci: { 'avis spoonbillia': 0 },
          hkscFamiliesByName: {
            exampleidae: [
              {
                family: 'Exampleidae',
                bookFamilyRaw: 'Exampleidae',
                zhName: '示例科',
                enName: 'SPOONBILLS',
                descriptionZh: '中至大型涉水鳥類，具匙狀長嘴。',
                bookPage: 62,
                pdfPage: 75,
                chapterId: 'hksc-ch-1',
              },
            ],
          },
          cnSpecies: [
            {
              id: 'cnbird-demo-1',
              scientificName: 'Avis spoonbillia',
              zhName: '示例琵鷺',
              enName: 'Sample Spoonbill',
              order: 'Pelecaniformes',
              orderZh: '鵜形目',
              family: 'Exampleidae',
              familyZh: '示例科',
              genus: 'Avis',
              lengthCm: '74cm',
              wingspanCm: '115cm',
              habitatZh: '紅樹林及河口濕地。',
              habitsZh: '涉水左右掃動覓食。',
              distributionZh: '華東及華南越冬。',
              voiceZh: '通常安靜。',
              bookPage: 168,
              pdfPage: 168,
              chapterId: 'cnbird-ch-1',
              inHK: true,
            },
          ],
          cnBySci: { 'avis spoonbillia': 0 },
          cnOrdersByName: {
            pelecaniformes: {
              rank: 'order',
              name: 'Pelecaniformes',
              zhName: '鵜形目',
              descriptionZh: '中到大型涉禽與游禽。',
              statsNoteZh: '全世界共 5 科 36 屬 118 種。',
              bookPage: 96,
              pdfPage: 97,
              chapterId: 'cnbird-ch-1',
            },
          },
          cnFamiliesByName: {},
          cnGeneraList: [],
          hkscChapters: [
            {
              id: 'hksc-ch-1',
              issueNumber: 1,
              issueLabel: '香港觀鳥去處與物種記述',
              dateLabel: 'P.62',
              filename: '中国香港及华南鸟类野外手册.pdf',
              highlightTitle: '示例琵鷺野外辨識要點',
              pageCount: 1,
              mentionedSpeciesCount: 1,
              mentionedSpecies: [
                { k: 'avis spoonbillia', s: 'Avis spoonbillia', z: '示例琵鷺' },
              ],
              pages: [
                {
                  p: 1,
                  text: '示例琵鷺 Avis spoonbillia 觀察要點：嘴呈匙狀。',
                  mentions: [],
                },
              ],
            },
          ],
          cnChapters: [
            {
              id: 'cnbird-ch-1',
              issueNumber: 1,
              issueLabel: '鵜形目 Pelecaniformes',
              dateLabel: 'P.168',
              filename: '中国鸟类观察手册.pdf',
              highlightTitle: '中國鳥類觀察手冊測試章節',
              pageCount: 1,
              mentionedSpeciesCount: 1,
              mentionedSpecies: [
                { k: 'avis spoonbillia', s: 'Avis spoonbillia', z: '示例琵鷺' },
              ],
              pages: [
                {
                  p: 1,
                  text: '示例琵鷺 Avis spoonbillia 體長 74cm，棲息於紅樹林濕地。',
                  mentions: [],
                },
              ],
            },
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-cn-butterflies-index.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T14:00:00.000Z',
          sourceTitle: '《中國蝴蝶分類與鑑定》',
          sourceTitleEn: 'Classification and Identification of Chinese Butterflies',
          authors: '周堯',
          publisher: '河南科學技術出版社',
          totalFamilies: 1,
          totalGenera: 1,
          totalKeys: 1,
          familiesByName: {
            papilionidae: {
              family: 'Papilionidae',
              modernFamily: 'Papilionidae',
              zhName: '鳳蝶科',
              descriptionZh: '中至大型蝶類，前足脛節具前脛突。',
              bookPage: 96,
              pdfPage: 104,
              genusCount: 1,
              hasVenationPlate: false,
            },
          },
          generaByName: {
            papiliona: {
              genus: 'Papiliona',
              zhName: '示例鳳蝶屬',
              typeSpecies: 'Papiliona alpha',
              traditionalFamily: 'Papilionidae',
              traditionalFamilyZh: '鳳蝶科',
              modernFamily: 'Papilionidae',
              modernFamilyZh: '鳳蝶科',
              diagnosisZh: '前翅 R4 與 R5 共柄，後翅具尾突。',
              hostPlantsZh: '芸香科與馬兜鈴科。',
              bookPage: 108,
              pdfPage: 116,
              chapterId: 'cnbutt-papilionidae',
            },
          },
          generaList: [
            {
              genus: 'Papiliona',
              genusZh: '示例鳳蝶屬',
              family: 'Papilionidae',
              familyZh: '鳳蝶科',
            },
          ],
          keysByNodeKey: {
            'family:papilionidae': [
              {
                id: 'key-cnbutt-papilionidae',
                nodeKey: 'family:papilionidae',
                rank: 'family',
                taxonSciName: 'Papilionidae',
                taxonZhName: '鳳蝶科',
                bookId: 'cn-butterflies-1998',
                bookPage: 98,
                title: '鳳蝶科分屬檢索表（周堯）',
                source: '《中國蝴蝶分類與鑑定》P.98',
                updatedAt: '2026-12-29T14:00:00Z',
                couplets: [
                  {
                    number: 1,
                    leadA: {
                      label: '1a',
                      description: '前翅 R4 與 R5 共柄',
                      resultTaxon: 'Papiliona',
                    },
                    leadB: {
                      label: '1b',
                      description: '前翅 R4 與 R5 分離',
                      resultTaxon: 'Betaflora',
                    },
                  },
                ],
              },
            ],
          },
          chapters: [
            {
              id: 'cnbutt-papilionidae',
              issueNumber: 1,
              issueLabel: '鳳蝶科 Papilionidae',
              dateLabel: 'P.96',
              filename: '中国蝴蝶分类与鉴定.pdf',
              highlightTitle: '鳳蝶科分屬檢索表與形態記述',
              pageCount: 1,
              mentionedSpeciesCount: 0,
              mentionedSpecies: [],
              pages: [
                {
                  p: 1,
                  text: '鳳蝶科 Papilionidae 中至大型蝶類，前翅 R4 與 R5 共柄。',
                  mentions: [],
                },
              ],
            },
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-collins-birds.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T16:00:00.000Z',
          sourceTitle: 'Collins Birds of the World',
          publisher: 'William Collins',
          totalFamilies: 1,
          totalSpecies: 1,
          hkMatchedCount: 1,
          familiesList: [
            {
              family: 'Exampleidae',
              enName: 'Sample Spoonbills',
              zhName: '示例科',
              order: 'Pelecaniformes',
              orderZh: '鵜形目',
              speciesCount: 1,
              firstPlate: 42,
              firstPdfPage: 120,
              chapterId: 'collins-pelecaniformes',
            },
          ],
          familiesByName: {
            exampleidae: {
              family: 'Exampleidae',
              enName: 'Sample Spoonbills',
              zhName: '示例科',
              order: 'Pelecaniformes',
              orderZh: '鵜形目',
              speciesCount: 1,
              firstPlate: 42,
              firstPdfPage: 120,
              chapterId: 'collins-pelecaniformes',
            },
          },
          species: [
            {
              id: 'collins-demo-1',
              scientificName: 'Avis spoonbillia',
              enName: 'Sample Spoonbill',
              family: 'Exampleidae',
              familyZh: '示例科',
              order: 'Pelecaniformes',
              orderZh: '鵜形目',
              genus: 'Avis',
              sizeCm: '74cm',
              notesEn: 'Distinctive spatulate bill; wades in shallow mudflats.',
              voiceEn: 'Usually silent.',
              habitatEn: 'Coastal estuaries and marshes.',
              distributionEn: 'East Asia.',
              plateNumber: 42,
              pdfPage: 120,
              chapterId: 'collins-pelecaniformes',
              inHK: true,
            },
          ],
          bySci: { 'avis spoonbillia': 0 },
          chapters: [
            {
              id: 'collins-pelecaniformes',
              issueNumber: 1,
              issueLabel: '鵜形目 Pelecaniformes',
              dateLabel: '1 頁',
              filename: 'Collins Birds of the World.pdf',
              highlightTitle: 'Collins Birds of the World — Pelecaniformes',
              pageCount: 1,
              mentionedSpeciesCount: 1,
              mentionedSpecies: [
                { k: 'avis spoonbillia', s: 'Avis spoonbillia', z: 'Sample Spoonbill' },
              ],
              pages: [
                {
                  p: 120,
                  text: '1 SAMPLE SPOONBILL Avis spoonbillia 74cm Distinctive spatulate bill.',
                  mentions: [],
                },
              ],
            },
          ],
        },
        key,
        salt,
        5000
      ),
      'vault-tw-butterflies.enc.json': await encryptVaultEnvelope(
        {
          generatedAt: '2026-12-29T16:00:00.000Z',
          sourceTitle: '《臺灣蝶類誌》（第一至五卷）',
          sourceTitleEn: 'Butterfly Fauna of Taiwan (Vol. I–V)',
          authors: '徐堉峰等著',
          publisher: '行政院農業委員會林務局',
          totalVolumes: 5,
          totalFamilies: 1,
          totalGenera: 1,
          totalSpecies: 1,
          hkMatchedCount: 1,
          familiesByName: {
            papilionidae: {
              rank: 'family',
              name: 'Papilionidae',
              zhName: '鳳蝶科',
              volume: 1,
              family: 'Papilionidae',
              familyZh: '鳳蝶科',
              descriptionZh: '鳳蝶科全球約 550 至 600 種，色澤鮮豔。',
              bookPage: 1,
              chapterId: 'twbutt-vol1-papilionidae',
            },
          },
          generaByName: {},
          generaList: [
            {
              genus: 'Papiliona',
              genusZh: '示例鳳蝶屬',
              family: 'Papilionidae',
              familyZh: '鳳蝶科',
              speciesCount: 1,
            },
          ],
          species: [
            {
              id: 'twbutt-demo-1',
              scientificName: 'Papiliona alpha',
              zhNameTw: '臺灣權威示例鳳蝶',
              volume: 1,
              family: 'Papilionidae',
              familyZh: '鳳蝶科',
              genus: 'Papiliona',
              hostPlantsZh: '馬兜鈴科與芸香科多種植物。',
              taiwanDistZh: '全島低中海拔林緣普遍分布。',
              biologyZh: '一年多世代，以蛹越冬。',
              bookPage: 25,
              chapterId: 'twbutt-vol1-papilionidae',
              inHK: true,
            },
          ],
          bySci: { 'papiliona alpha': 0 },
          chapters: [
            {
              id: 'twbutt-vol1-papilionidae',
              issueNumber: 1,
              issueLabel: '第一卷 鳳蝶科 Papilionidae',
              dateLabel: '2018 · 1 種',
              filename: '第一卷 鳳蝶科.pdf',
              highlightTitle: '《臺灣蝶類誌》第一卷 鳳蝶科',
              pageCount: 1,
              mentionedSpeciesCount: 1,
              mentionedSpecies: [
                { k: 'papiliona alpha', s: 'Papiliona alpha', z: '臺灣權威示例鳳蝶' },
              ],
              pages: [
                {
                  p: 25,
                  text: '臺灣權威示例鳳蝶 Papiliona alpha 寄主植物：馬兜鈴科與芸香科多種植物。',
                  mentions: [],
                },
              ],
            },
          ],
        },
        key,
        salt,
        5000
      ),
    };
  });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    lockVault();
    clearOfficialChecklistCache();
    document.documentElement.classList.remove('dark');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        for (const [name, env] of Object.entries(encryptedMocks)) {
          if (u.includes(`data/${name}`)) {
            return { ok: true, json: async () => env };
          }
        }
        if (u.includes('zh.wikipedia.org/w/api.php')) {
          return {
            ok: true,
            json: async () => ({
              query: {
                pages: [
                  {
                    pageid: 501,
                    title: '示例鳳蝶屬',
                    extract: '示例鳳蝶屬是鳳蝶科下具代表性之分類群（維基百科測試摘錄）。',
                    fullurl: 'https://zh.wikipedia.org/wiki/Papiliona',
                  },
                ],
              },
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/taxa') && u.includes('rank=order')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                {
                  id: 47157,
                  name: 'Lepidoptera',
                  rank: 'order',
                  iconic_taxon_name: 'Insecta',
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/observations/species_counts') && u.includes('taxon_id=47157')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 1,
              results: [
                {
                  count: 19,
                  taxon: {
                    id: 77710,
                    name: 'Papiliona alpha',
                    preferred_common_name: '示例鳳蝶',
                    default_photo: {
                      medium_url: 'https://example.org/papiliona-alpha.jpg',
                      attribution: '(c) Test HK Butterflies',
                      license_code: 'cc-by',
                    },
                  },
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/taxa') && u.includes('rank=family')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                {
                  id: 77700,
                  name: 'Papilionidae',
                  rank: 'family',
                  iconic_taxon_name: 'Insecta',
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/observations/species_counts') && u.includes('taxon_id=77700')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 1,
              results: [
                {
                  count: 25,
                  taxon: {
                    id: 77710,
                    name: 'Papiliona alpha',
                    preferred_common_name: '示例鳳蝶',
                    default_photo: {
                      medium_url: 'https://example.org/papiliona-alpha.jpg',
                      attribution: '(c) Test HK Butterflies',
                      license_code: 'cc-by',
                    },
                  },
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/taxa') && u.includes('rank=genus')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                {
                  id: 77701,
                  name: 'Papiliona',
                  rank: 'genus',
                  iconic_taxon_name: 'Insecta',
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/observations/species_counts') && u.includes('taxon_id=77701')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 2,
              results: [
                {
                  count: 42,
                  taxon: {
                    id: 77710,
                    name: 'Papiliona alpha',
                    preferred_common_name: '示例鳳蝶',
                    default_photo: {
                      medium_url: 'https://example.org/papiliona-alpha.jpg',
                      attribution: '(c) Test HK Butterflies',
                      license_code: 'cc-by',
                    },
                  },
                },
                {
                  count: 3,
                  taxon: {
                    id: 77711,
                    name: 'Papiliona extrahk',
                    preferred_common_name: '香港額外鳳蝶',
                    default_photo: {
                      medium_url: 'https://example.org/papiliona-extra.jpg',
                      attribution: '(c) Test Extra',
                      license_code: 'cc-by-nc',
                    },
                  },
                },
              ],
            }),
          };
        }
        if (u.includes('observations/histogram')) {
          return {
            ok: true,
            json: async () => ({ results: { month_of_year: { '01': 10 } } }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/observations') && u.includes('sounds=true')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 1,
              results: [
                {
                  id: 8801,
                  observed_on: '2026-02-15',
                  place_guess: 'Mai Po, Hong Kong',
                  uri: 'https://www.inaturalist.org/observations/8801',
                  sounds: [
                    {
                      id: 7701,
                      file_url: 'https://static.inaturalist.org/sounds/7701.mp3',
                      attribution: '(c) Test HK Audio',
                      license_code: 'cc-by',
                      hidden: false,
                    },
                  ],
                },
              ],
            }),
          };
        }
        if (u.includes('xeno-canto.org/api/3/recordings')) {
          return {
            ok: true,
            json: async () => ({
              numRecordings: '1',
              recordings: [
                {
                  id: '9911',
                  cnt: 'Hong Kong',
                  loc: 'Mai Po',
                  rec: 'XC HK Recordist',
                  type: 'call',
                  q: 'A',
                  length: '0:18',
                  date: '2026-01-20',
                  file: 'https://xeno-canto.org/9911/download',
                  url: '//xeno-canto.org/9911',
                  lic: '//creativecommons.org/licenses/by/4.0/',
                  sono: { med: '//xeno-canto.org/sounds/uploaded/9911-med.png' },
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/observations') && u.includes('verifiable=true') && u.includes('taxon_id=')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 2,
              results: [
                {
                  id: 90101,
                  observed_on: '2026-05-12',
                  place_guess: 'Tai Po Kau',
                  obscured: false,
                  geojson: { type: 'Point', coordinates: [114.18, 22.43] },
                  uri: 'https://www.inaturalist.org/observations/90101',
                  user: { name: 'Test Birder' },
                  taxon: { name: 'Papiliona alpha', preferred_common_name: '示例鳳蝶' },
                },
                {
                  id: 90102,
                  observed_on: '2026-05-11',
                  place_guess: 'Hong Kong',
                  obscured: true,
                  geojson: { type: 'Point', coordinates: [114.15, 22.38] },
                  uri: 'https://www.inaturalist.org/observations/90102',
                  user: { name: 'Test Observer' },
                  taxon: { name: 'Papiliona alpha', preferred_common_name: '示例鳳蝶' },
                },
              ],
            }),
          };
        }
        if (u.includes('locale=zh-TW') && u.includes('preferred_place_id=7887')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                {
                  name: 'Papiliona alpha',
                  preferred_common_name: '台灣示例鳳蝶',
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/taxa') && u.includes('Devadatta')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                {
                  id: 149358,
                  name: 'Devadatta cyanocephala',
                  rank: 'species',
                  iconic_taxon_name: 'Insecta',
                  preferred_common_name: '藍頭迪蟌',
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/taxa') && u.includes('Papiliona')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                {
                  id: 77710,
                  name: 'Papiliona alpha',
                  rank: 'species',
                  iconic_taxon_name: 'Insecta',
                  preferred_common_name: '示例鳳蝶',
                },
              ],
            }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/observations')) {
          return { ok: true, json: async () => ({ total_results: 5, results: [] }) };
        }
        if (u.includes('version.json')) {
          return {
            ok: true,
            json: async () => ({
              version: '2.28.1',
              buildDate: '2027-01-02',
            }),
          };
        }
        if (u.includes('api.gbif.org/v1/occurrence/search')) {
          return { ok: true, json: async () => ({ count: 12, facets: [] }) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );
  });

  it('starts in Simple Mode (v2.28.1) showing only Eco Map + Take Notes and hides all advanced bio modules, SSSI register & Reels survey sites', async () => {
    render(<App />);
    const verBadge = screen.getByTestId('app-version-badge');
    expect(verBadge).toHaveTextContent('v2.28.1');
    fireEvent.click(verBadge);
    await waitFor(() => {
      expect(screen.getByText('已是最新版本 v2.28.1')).toBeInTheDocument();
    });
    expect(screen.getByTestId('bioatlas-dragonfly-logo')).toBeInTheDocument();
    expect(screen.getByTestId('full-viewport-map')).toBeInTheDocument();

    // Only Eco Map + Take Notes tabs exist when locked; Tree of Life, SSSI & eBird Hotspots stay hidden
    expect(screen.getByRole('button', { name: '生態地圖' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '隨手筆記' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '物種名錄與圖鑑' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '生命樹' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '寄主生態與文獻' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /切換 eBird 香港觀鳥熱點圖層/ })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/快速搜尋精選物種/)).not.toBeInTheDocument();

    // Open spot list & select Mai Po -> shows basic permit info, NO SSSI tab, NO Reels filter, NO featured species & NO iNat overlay
    fireEvent.click(screen.getByRole('button', { name: /開啟或收合香港生態景點清單/ }));
    expect(screen.queryByRole('tab', { name: /SSSI/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reels 2020 蜻蜓調查點/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/烏蛟騰/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /米埔自然保護區/ }));
    expect(screen.getByText(/進入許可證須知/)).toBeInTheDocument();
    expect(screen.queryByText(/此景點代表物種/)).not.toBeInTheDocument();
    expect(screen.queryByText(/疊加 iNat 附近觀察/)).not.toBeInTheDocument();
  });

  it('allows adding a Custom Eco-Spot on the map and persists it in localStorage', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '新增自訂生態景點' }));

    fireEvent.change(screen.getByLabelText('景點名稱（必填）'), {
      target: { value: '西貢秘境小溪' },
    });
    fireEvent.change(screen.getByLabelText('緯度'), {
      target: { value: '22.38123' },
    });
    fireEvent.change(screen.getByLabelText('經度'), {
      target: { value: '114.27456' },
    });
    // Select Summer-Spring shortcut months (4-9)
    fireEvent.click(screen.getByRole('button', { name: '春夏(4-9)' }));
    fireEvent.click(screen.getByRole('button', { name: '加入地圖' }));

    expect(screen.getByLabelText('西貢秘境小溪 景點詳情')).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem('hk_bioatlas_custom_spots_v1') || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].zhName).toBe('西貢秘境小溪');
    expect(stored[0].bestMonths).toEqual([4, 5, 6, 7, 8, 9]);
  });

  it('saves normal notes, stealth-unlocks encrypted bio vault via Notes passphrase, unlocks all modules, and locks cleanly', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '隨手筆記' }));

    // 1) Normal note saves cleanly
    fireEvent.change(screen.getByLabelText('筆記標題（選填）'), {
      target: { value: '行山裝備' },
    });
    fireEvent.change(screen.getByLabelText('筆記內容'), {
      target: { value: '記得帶頭燈同雨衣' },
    });
    fireEvent.click(screen.getByRole('button', { name: '儲存筆記' }));

    await waitFor(() => {
      expect(screen.getByText('記得帶頭燈同雨衣')).toBeInTheDocument();
    });

    // 2) Enter secret passphrase in Notes -> stealth unlock & auto-switch to Species Guide (1st tab!)
    const submitBtn = await screen.findByRole('button', { name: '儲存筆記' });
    fireEvent.change(screen.getByLabelText('筆記內容'), {
      target: { value: TEST_PASSPHRASE },
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      const nav = screen.getByRole('navigation', { name: '主導覽選單' });
      const navBtns = within(nav).getAllByRole('button');
      expect(navBtns[0]).toHaveTextContent('物種名錄與圖鑑');
      expect(navBtns[1]).toHaveTextContent('生命樹');
      const litIdx = navBtns.findIndex((b) => b.textContent?.trim() === '文獻');
      const ecoIdx = navBtns.findIndex((b) => b.textContent?.trim() === '寄主生態與文獻');
      expect(litIdx).toBeGreaterThan(-1);
      expect(litIdx).toBe(ecoIdx - 1);
      expect(screen.getByRole('button', { name: '寄主生態與文獻' })).toBeInTheDocument();
      // Automatically landed on Multi-Kingdom Species Guide & Checklist without extra click
      expect(screen.getByRole('group', { name: '生物界別切換' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /植物界 \(1\)/ })).toBeInTheDocument();
    });
    // Passphrase was never persisted into saved notes
    expect(screen.queryByText(TEST_PASSPHRASE)).not.toBeInTheDocument();

    // 2b) Switch to Plantae kingdom -> open HKBIH plant -> verify HKBIH official profile + Literature ID Excerpt + Jump to Literature!
    fireEvent.click(screen.getByRole('button', { name: /植物界 \(1\)/ }));
    const plantCard = await screen.findByText('示例山花');
    fireEvent.click(plantCard);
    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByLabelText('香港生物多樣性資訊站官方檔案')).toBeInTheDocument();
      expect(within(dialog).getByText('香港法例第 96 章保護')).toBeInTheDocument();
      expect(within(dialog).getByText('4月、5月、6月')).toBeInTheDocument();
      expect(within(dialog).getByText('示例原生受保護植物描述。')).toBeInTheDocument();
      expect(within(dialog).getByText(/植物界 Plantae 專屬拍攝清單/)).toBeInTheDocument();
      // Literature bidirectional ID excerpt is present; Plantae is non-vocal so NO sound player renders
      expect(within(dialog).getByLabelText('香港物種探索文獻與辨識摘錄')).toBeInTheDocument();
      expect(within(dialog).queryByLabelText(/動物叫聲與聲譜/)).not.toBeInTheDocument();
      expect(within(dialog).getByText('辨識特徵')).toBeInTheDocument();
      expect(
        within(dialog).getByRole('button', { name: /前往文獻閱讀全文（P\.2）/ })
      ).toBeInTheDocument();
    });

    // Click jump-to-literature -> closes modal and opens Issue 28 Page 2 in Literature tab with inline clickable species link
    fireEvent.click(
      screen.getByRole('button', { name: /前往文獻閱讀全文（P\.2）/ })
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(
        screen.getByLabelText('第 28 期（Issue No. 28） 第 2 頁全文')
      ).toBeInTheDocument();
    });
    // Click the inline linked species name inside the Literature article -> re-opens SpeciesDetailModal!
    const litArticle = screen.getByLabelText('第 28 期（Issue No. 28） 第 2 頁全文');
    fireEvent.click(within(litArticle).getByRole('button', { name: 'Flora samplei' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    // Verify LiteratureView 5-taxon-group switcher & v2.27.0 HKU Odonata Larvae collection (蜻蜓 8)
    fireEvent.click(screen.getByRole('tab', { name: '蜻蜓 (8)' }));
    expect(
      screen.getByRole('tab', { name: 'HKU 香港蜻蜓稚蟲圖鑑' })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '爬行類 (1)' }));
    expect(
      screen.getByRole('tab', { name: /HKU 香港爬行動物圖鑑/ })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '蜻蜓 (8)' }));
    fireEvent.click(screen.getByRole('tab', { name: '《中國蜻蜓大圖鑑》上・下冊' }));
    await waitFor(() => {
      expect(
        screen.queryByText(/正在按需解密並載入專著全文文獻庫/)
      ).not.toBeInTheDocument();
      expect(screen.getByText(/熱帶雨林小型池塘/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('tab', { name: '鳥類 (6)' }));
    expect(
      screen.queryByRole('tab', { name: /中國水鳥觀察手冊三部曲/ })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Bird Families (Winkler 2015)' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Bird Families (Elphick 2014)' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Bird Identification (Beaman & Madge)' })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '《中國鳥類觀察手冊》' }));
    await waitFor(() => {
      expect(
        screen.queryByText(/正在按需解密並載入專著全文文獻庫/)
      ).not.toBeInTheDocument();
      expect(screen.getByText(/體長 74cm/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Collins Birds of the World' }));
    await waitFor(() => {
      expect(
        screen.queryByText(/正在按需解密並載入專著全文文獻庫/)
      ).not.toBeInTheDocument();
      expect(screen.getByText(/Distinctive spatulate bill/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('tab', { name: '蝴蝶 (5)' }));
    expect(
      screen.getByRole('tab', { name: '綠色力量蝴蝶普查員筆記 (2022)' })
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByText(/正在按需解密並載入專著全文文獻庫/)
      ).not.toBeInTheDocument();
      expect(screen.getByText(/前翅 R4 與 R5 共柄/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('tab', { name: '《臺灣蝶類誌》全五卷' }));
    await waitFor(() => {
      expect(
        screen.queryByText(/正在按需解密並載入專著全文文獻庫/)
      ).not.toBeInTheDocument();
      expect(screen.getByText(/馬兜鈴科與芸香科多種植物/)).toBeInTheDocument();
    });

    // Return to Species Guide -> expand 14-day eBird sightings drawer & open rare notable bird!
    fireEvent.click(screen.getByRole('button', { name: '物種名錄與圖鑑' }));
    await waitFor(() => {
      expect(screen.getByLabelText('香港近 14 日 eBird 鳥訊與罕鳥')).toBeInTheDocument();
    });
    const ebirdDrawer = screen.getByLabelText('香港近 14 日 eBird 鳥訊與罕鳥');
    fireEvent.click(within(ebirdDrawer).getByRole('button', { name: /香港近 14 日 eBird 鳥訊與罕鳥/ }));
    const notableBirdBtn = await within(ebirdDrawer).findByRole('button', {
      name: /示例迷鳥/,
    });
    fireEvent.click(notableBirdBtn);
    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      const ebCard = within(dialog).getByLabelText('eBird 香港官方檔案與近 14 日鳥訊');
      expect(ebCard).toBeInTheDocument();
      expect(within(ebCard).getByText('code: demovag1')).toBeInTheDocument();
      expect(within(ebCard).getByRole('link', { name: /eBird 香港專頁/ })).toBeInTheDocument();
      expect(within(ebCard).getByRole('link', { name: /香港全年 Bar Chart/ })).toBeInTheDocument();
      expect(within(ebCard).getByRole('link', { name: /Macaulay Library/ })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    // Animalia kingdom -> verify vocal bird loads BOTH eBird HK profile (with EBD monthly freq) AND iNat + Xeno-canto audio!
    fireEvent.click(screen.getByRole('button', { name: /動物界/ }));
    const birdCard = await screen.findByText('示例琵鷺');
    fireEvent.click(birdCard);
    await waitFor(
      () => {
        const dialog = screen.getByRole('dialog');
        const audioSection = within(dialog).getByLabelText('示例琵鷺 動物叫聲與聲譜');
        expect(audioSection).toBeInTheDocument();
        expect(within(audioSection).getByText(/野外觀察倫理守則/)).toBeInTheDocument();
        expect(within(audioSection).getByText(/Test HK Audio/)).toBeInTheDocument();
        const ebCard = within(dialog).getByLabelText('eBird 香港官方檔案與近 14 日鳥訊');
        expect(within(ebCard).getByText('code: demospo1')).toBeInTheDocument();
        expect(within(ebCard).getByText(/eBird 香港 1–12 月清單出現頻率/)).toBeInTheDocument();
        // Also verifies Books #12, #13 & #11 Collins triple bird handbook cards!
        expect(within(dialog).getByLabelText('中國香港及華南鳥類野外手冊檔案')).toBeInTheDocument();
        expect(within(dialog).getByLabelText('中國鳥類觀察手冊檔案')).toBeInTheDocument();
        expect(within(dialog).getByLabelText('Collins 世界鳥類檔案')).toBeInTheDocument();
      },
      { timeout: 3500 }
    );
    // Set personal localStorage Xeno-canto API key -> loads XC recording & sonogram!
    fireEvent.click(screen.getByRole('button', { name: '設定 XC 免費 Key' }));
    fireEvent.change(screen.getByLabelText('Xeno-canto API v3 Key'), {
      target: { value: 'demo-local-xc-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: '儲存並載入' }));
    await waitFor(
      () => {
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText(/XC HK Recordist/)).toBeInTheDocument();
        expect(within(dialog).getByAltText(/聲譜圖 Sonogram/)).toBeInTheDocument();
      },
      { timeout: 3500 }
    );
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    // 3) Expand collapsible Advanced Filters -> test Suborder, Subfamily & Genus cascading filters
    fireEvent.click(screen.getByRole('button', { name: /進階篩選/ }));
    const genusSelect = screen.getByLabelText('屬 Genus 篩選') as HTMLSelectElement;
    expect(genusSelect.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('目 Order 篩選'), {
      target: { value: 'Lepidoptera' },
    });
    fireEvent.change(screen.getByLabelText('亞目 Suborder 篩選'), {
      target: { value: 'Glossata' },
    });
    fireEvent.change(screen.getByLabelText('亞科 Subfamily 篩選'), {
      target: { value: 'Papilioninae' },
    });
    expect(genusSelect.disabled).toBe(false);
    fireEvent.change(genusSelect, { target: { value: 'Betaflora' } });
    expect(screen.getByText('次示例鳳蝶')).toBeInTheDocument();

    // 4) Open species detail modal -> add personal Tag + Order-specific Photo Progress -> verify on card & filter!
    fireEvent.click(screen.getByText('次示例鳳蝶'));
    const lepiDialog = await screen.findByRole('dialog');
    expect(within(lepiDialog).getByText(/鱗翅目 Lepidoptera 專屬拍攝清單/)).toBeInTheDocument();
    fireEvent.click(within(lepiDialog).getByRole('button', { name: '#見過' }));
    fireEvent.change(within(lepiDialog).getByLabelText('新增自訂物種標籤'), {
      target: { value: '沙羅洞首拍' },
    });
    fireEvent.click(within(lepiDialog).getByRole('button', { name: '加入' }));
    fireEvent.click(within(lepiDialog).getByRole('button', { name: '翅面（展翅）' }));
    expect(within(lepiDialog).getByText(/1\/6/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    // Verify card displays Tag + Photo Progress badge and Tag/Photo filters find it
    await waitFor(() => {
      expect(screen.getByText('#見過')).toBeInTheDocument();
      expect(screen.getByText('#沙羅洞首拍')).toBeInTheDocument();
      expect(screen.getByText('1/6')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('個人 Tag 篩選'), {
      target: { value: '沙羅洞首拍' },
    });
    fireEvent.change(screen.getByLabelText('拍攝記錄進度篩選'), {
      target: { value: 'started' },
    });
    expect(screen.getByText('次示例鳳蝶')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '寄主生態與文獻' }));
    await waitFor(() => {
      expect(screen.getByText('示例豆屬')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /查看 示例鳳蝶 物種詳情/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    // Close modal & verify unified preset grid in Compare View (curated + HK Dragonfly VS)
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    fireEvent.click(screen.getByRole('button', { name: '相似種對比' }));
    const vsPresetBtn = await screen.findByRole('button', {
      name: /示例紅蜻 vs 示例黃蜻/,
    });
    expect(vsPresetBtn).toBeInTheDocument();

    // Clicking the dragonfly VS preset focuses ONLY that dragonfly VS comparison card
    fireEvent.click(vsPresetBtn);
    await waitFor(() => {
      expect(screen.getByLabelText('香港蜻蜓易混淆種對比焦點')).toBeInTheDocument();
      expect(screen.getByText('翅基部具紅斑')).toBeInTheDocument();
      expect(screen.queryByText('生態與分類規格總覽對照')).not.toBeInTheDocument();
    });

    // Clicking species name inside the focused VS stage opens SpeciesDetailModal
    fireEvent.click(screen.getByRole('button', { name: '示例紅蜻' }));
    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByLabelText('香港蜻蜓圖鑑檔案')).toBeInTheDocument();
      expect(within(dialog).getByText('35-40 mm')).toBeInTheDocument();
      expect(within(dialog).getByText('合胸和腹部紅色')).toBeInTheDocument();
      // Shows compact jump link to Compare View instead of inline bulky VS card
      expect(
        within(dialog).getByRole('button', {
          name: /前往相似種對比：示例紅蜻 vs 示例黃蜻/,
        })
      ).toBeInTheDocument();
      expect(within(dialog).queryByText('相關相似種比較（vs）')).not.toBeInTheDocument();
    });

    // Clicking the jump link closes modal and returns to Compare View with that VS pair focused
    fireEvent.click(
      screen.getByRole('button', { name: /前往相似種對比：示例紅蜻 vs 示例黃蜻/ })
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByLabelText('香港蜻蜓易混淆種對比焦點')).toBeInTheDocument();
    });

    // Verify a dragonfly with NO similar species & NO VS comparison hides similar-species block entirely
    fireEvent.click(screen.getByRole('button', { name: '物種名錄與圖鑑' }));
    await waitFor(() => {
      expect(screen.getByRole('group', { name: '生物界別切換' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /進階篩選/ }));
    await waitFor(() => {
      expect(screen.getByRole('option', { name: /蜻蛉目/ })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('目 Order 篩選'), {
      target: { value: 'Odonata' },
    });
    const solitaryCard = await screen.findByText('示例孤獨蜻');
    fireEvent.click(solitaryCard);
    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByLabelText('香港蜻蜓圖鑑檔案')).toBeInTheDocument();
      expect(within(dialog).getByText('42 mm')).toBeInTheDocument();
      expect(within(dialog).queryByText(/相似物種/)).not.toBeInTheDocument();
      expect(within(dialog).queryByText(/前往相似種對比/)).not.toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    // Verify new Tree of Life tab: Class-level visual gallery toggle + 1-click hide/show non-HK study genera!
    fireEvent.click(screen.getByRole('button', { name: '生命樹' }));
    const treeSearch = await screen.findByLabelText('搜尋生命樹分類節點');
    // 1) Class level (Insecta) now supports 1-click toggle to Hong Kong Visual Field-Guide!
    fireEvent.change(treeSearch, { target: { value: 'Insecta' } });
    fireEvent.click(await screen.findByRole('button', { name: /昆蟲綱/ }));
    expect(
      screen.getByRole('button', { name: '切換成香港圖鑑（圖示）' })
    ).toBeInTheDocument();

    // 2) Family Libellulidae includes China Dragonfly Atlas non-HK genus (沼蜻屬 Hylaeothemis) with 1-click hide/show toggle!
    fireEvent.change(treeSearch, { target: { value: 'Libellulidae' } });
    fireEvent.click(await screen.findByRole('button', { name: /蜻科/ }));
    const childListSection = screen.getByLabelText('下層分類節點清單');
    expect(within(childListSection).getByText('沼蜻屬')).toBeInTheDocument();
    const hideStudyBtn = within(childListSection).getByRole('button', {
      name: /只看香港（收埋 \d+ 個非香港類群）/,
    });
    fireEvent.click(hideStudyBtn);
    expect(within(childListSection).queryByText('沼蜻屬')).not.toBeInTheDocument();
    fireEvent.click(
      within(childListSection).getByRole('button', { name: /已收埋 \d+ 個非香港類群/ })
    );
    expect(within(childListSection).getByText('沼蜻屬')).toBeInTheDocument();

    // 2b) Jump to Bird Family Exampleidae -> verify #12 family overview & #11 Collins family card render on TreeOfLife!
    fireEvent.change(treeSearch, { target: { value: 'Exampleidae' } });
    fireEvent.click(await screen.findByRole('button', { name: /示例科/ }));
    expect(
      screen.getByLabelText('中國香港及華南鳥類野外手冊科級記述')
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Collins 世界鳥類科級檔案')).toBeInTheDocument();

    // 3) Jump to Family Papilionidae -> verify #17 butterfly dichotomous key + #20-25 Taiwan Butterflies family card + 1-click toggle Visual Photo Mode!
    fireEvent.change(treeSearch, { target: { value: 'Papilionidae' } });
    fireEvent.click(await screen.findByRole('button', { name: /鳳蝶科/ }));
    expect(
      screen.getByText(/《中國蝴蝶分類與鑑定》（周堯）內建檢索表/)
    ).toBeInTheDocument();
    expect(screen.getByLabelText('臺灣蝶類誌科屬檔案')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '切換成香港圖鑑（圖示）' }));
    await waitFor(
      () => {
        const famGallery = screen.getByLabelText('Papilionidae 香港實拍圖鑑');
        expect(within(famGallery).getByText('示例鳳蝶')).toBeInTheDocument();
        expect(within(famGallery).getByText('示例無圖鳳蝶')).toBeInTheDocument();
      },
      { timeout: 3500 }
    );
    // Apply Month (5月) + Location (大埔滘) spatio-temporal filter
    fireEvent.change(screen.getByLabelText('按出現月份篩選'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('按香港地點篩選'), {
      target: { value: 'tai-po-kau' },
    });
    await waitFor(() => {
      expect(screen.getByText(/5月 · 大埔滘自然護理區/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '重設時空篩選' }));

    // Now jump to Genus Papiliona -> Wikipedia summary, personal note, AND complete Genus HK Field-Guide
    fireEvent.change(treeSearch, { target: { value: 'Papiliona' } });
    const papilionaBtns = await screen.findAllByRole('button', { name: /示例鳳蝶屬/ });
    fireEvent.click(papilionaBtns[0]);

    await waitFor(
      () => {
        expect(
          screen.getByText(/示例鳳蝶屬是鳳蝶科下具代表性之分類群/)
        ).toBeInTheDocument();
        const gallery = screen.getByLabelText('Papiliona 香港實拍圖鑑');
        expect(within(gallery).getByText('示例鳳蝶')).toBeInTheDocument();
        expect(within(gallery).getByText('示例無圖鳳蝶')).toBeInTheDocument();
        expect(within(gallery).getByText('暫無 iNaturalist 實拍圖片')).toBeInTheDocument();
        // Out-of-checklist iNat observation is unified in the same grid with a crisp "iNat" Tag!
        expect(within(gallery).getByText('香港額外鳳蝶')).toBeInTheDocument();
        expect(within(gallery).getAllByText('iNat').length).toBeGreaterThanOrEqual(1);
        expect(
          within(gallery).queryByLabelText('iNaturalist 香港輔助補償紀錄')
        ).not.toBeInTheDocument();
      },
      { timeout: 6000 }
    );

    // Save personal taxon note on this Genus
    fireEvent.click(screen.getByRole('button', { name: '新增分類筆記' }));
    fireEvent.change(screen.getByLabelText('分類總述／權威描述摘錄'), {
      target: { value: '個人野外記錄：後翅常有尾突。' },
    });
    fireEvent.click(screen.getByRole('button', { name: '儲存分類筆記' }));
    expect(screen.getByText('個人野外記錄：後翅常有尾突。')).toBeInTheDocument();

    // Clicking the UN-pictured official species in Genus Gallery still opens SpeciesDetailModal!
    const genusGallery = screen.getByLabelText('Papiliona 香港實拍圖鑑');
    fireEvent.click(within(genusGallery).getByText('示例無圖鳳蝶'));
    const unpicDialog = await screen.findByRole('dialog');
    expect(within(unpicDialog).getByRole('button', { name: '於地圖顯示香港記錄位置' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    // Clicking an "iNat" supplementary species card in Tree of Life also opens full SpeciesDetailModal!
    fireEvent.click(within(genusGallery).getByText('香港額外鳳蝶'));
    const inatDialog = await screen.findByRole('dialog');
    expect(within(inatDialog).getByText('iNat 香港補充紀錄')).toBeInTheDocument();
    expect(within(inatDialog).getByText('Papiliona extrahk')).toBeInTheDocument();
    expect(within(inatDialog).getByText('台灣名')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    // Verify top Region Switcher: switch to Vietnam (VN) -> displays Vietnam Odonata with IUCN & Central VN distribution!
    fireEvent.change(screen.getByLabelText('切換探索國家或地區'), {
      target: { value: 'VN' },
    });
    fireEvent.click(screen.getByRole('button', { name: '物種名錄與圖鑑' }));
    await waitFor(() => {
      expect(screen.getByText('藍頭迪蟌')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('藍頭迪蟌'));
    const vnDialog = await screen.findByRole('dialog');
    expect(within(vnDialog).getByText(/IUCN LC/)).toBeInTheDocument();
    expect(within(vnDialog).getByText(/Hue \(Bach Ma\)/)).toBeInTheDocument();
    expect(within(vnDialog).getByText('藍頭迪蟌TW')).toBeInTheDocument();
    // Verify Vietnam region-aware labels (zero hardcoded HK/7613/country=HK leak!)
    expect(within(vnDialog).getByText(/place_id=6847/)).toBeInTheDocument();
    expect(within(vnDialog).getByText(/country=VN/)).toBeInTheDocument();
    await waitFor(
      () => {
        expect(within(vnDialog).getByText(/越南全年季節分佈/)).toBeInTheDocument();
      },
      { timeout: 4000 }
    );
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));
    // Switch back to Hong Kong (HK) and return to Tree of Life
    fireEvent.change(screen.getByLabelText('切換探索國家或地區'), {
      target: { value: 'HK' },
    });
    fireEvent.click(screen.getByRole('button', { name: '生命樹' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Papiliona 香港實拍圖鑑')).toBeInTheDocument();
    });

    // 1-click "地圖" button directly on Tree of Life card -> jumps to Eco Map & plots HK recorded locations!
    const restoredGenusGallery = screen.getByLabelText('Papiliona 香港實拍圖鑑');
    fireEvent.click(
      within(restoredGenusGallery).getByRole('button', {
        name: '於地圖顯示 示例鳳蝶 香港記錄位置',
      })
    );
    await waitFor(
      () => {
        const distBar = screen.getByRole('region', {
          name: '物種香港記錄分佈圖層控制條',
        });
        expect(within(distBar).getByText('示例鳳蝶')).toBeInTheDocument();
        expect(within(distBar).getByText(/已標繪 iNat/)).toBeInTheDocument();
        expect(within(distBar).getByText(/含保育模糊點位/)).toBeInTheDocument();
      },
      { timeout: 10000 }
    );
    fireEvent.click(screen.getByRole('button', { name: '清除物種分佈圖層' }));
    expect(
      screen.queryByRole('region', { name: '物種香港記錄分佈圖層控制條' })
    ).not.toBeInTheDocument();

    // Verify Tree of Life remembers exact browsing rank (示例鳳蝶屬) when navigating back from Eco Map!
    fireEvent.click(screen.getByRole('button', { name: '生命樹' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Papiliona 香港實拍圖鑑')).toBeInTheDocument();
    });

    // Switch back to Eco Map -> open Spot List drawer -> test 3rd tab 'iNat 探索' (Month + Spot + Tree of Life Filter)!
    fireEvent.click(screen.getByRole('button', { name: '生態地圖' }));
    expect(
      screen.queryByRole('button', { name: '切換 eBird 香港觀鳥熱點圖層' })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /開啟或收合香港生態景點清單/ }));
    fireEvent.click(await screen.findByRole('tab', { name: /iNat 探索/ }));
    fireEvent.change(screen.getByLabelText('地圖探索地點選擇'), {
      target: { value: 'tai-po-kau' },
    });
    fireEvent.change(screen.getByLabelText('地圖探索出現月份'), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: '蝶／蛾' }));
    fireEvent.click(screen.getByRole('button', { name: '搜尋並顯示於地圖' }));
    await waitFor(
      () => {
        const expBar = screen.getByRole('region', {
          name: 'iNaturalist 地圖探索結果控制條',
        });
        expect(within(expBar).getByText(/大埔滘自然護理區/)).toBeInTheDocument();
        expect(within(expBar).getByText(/鱗翅目/)).toBeInTheDocument();
      },
      { timeout: 6000 }
    );
    fireEvent.click(screen.getByRole('button', { name: '清除地圖探索圖層' }));

    // Also test eBird Hotspots 2nd tab inside Spot List drawer
    const ebirdTab = await screen.findByRole('tab', { name: /eBird 熱點/ });
    fireEvent.click(ebirdTab);
    const mapDotsToggle = screen.getByRole('button', {
      name: '喺地圖顯示 eBird 熱點藍點',
    });
    expect(mapDotsToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(mapDotsToggle);
    expect(mapDotsToggle).toHaveAttribute('aria-pressed', 'true');
    // Select eBird hotspot from left Spot List drawer -> opens floating eBird hotspot detail sheet
    fireEvent.click(screen.getByRole('button', { name: /Mai Po eBird Hotspot/ }));
    expect(
      screen.getByLabelText('Mai Po eBird Hotspot 米埔觀鳥熱點 eBird 熱點詳情')
    ).toBeInTheDocument();

    // Also verify unlocked Reels (2020) Dragonfly Survey Site filter & merged site in Eco Spots drawer
    if (!screen.queryByRole('tab', { name: /SSSI/ })) {
      fireEvent.click(
        screen.getByRole('button', { name: /開啟或收合香港生態景點清單/ })
      );
    }
    fireEvent.click(await screen.findByRole('tab', { name: /精選/ }));
    expect(
      screen.getByRole('button', { name: /Reels 2020 蜻蜓調查點/ })
    ).toBeInTheDocument();
    expect(screen.getByText(/烏蛟騰/)).toBeInTheDocument();

    // Also test unlocked SSSI Register tab inside Spot List drawer -> opens SSSI detail sheet
    fireEvent.click(await screen.findByRole('tab', { name: /SSSI/ }));
    fireEvent.click(screen.getByRole('button', { name: /沙羅洞/ }));
    expect(
      screen.getByLabelText('SSSI #59 沙羅洞 登記冊詳情')
    ).toBeInTheDocument();

    // v2.22.0: Verify Notes Import button is always available even with 0 notes
    fireEvent.click(screen.getByRole('button', { name: '隨手筆記' }));
    expect(screen.getByRole('button', { name: /匯入整合/ })).toBeInTheDocument();

    // v2.22.0: Open a curated species via quick search -> auto-logged into Recently Viewed + 1-tap inline Field Trip quick-add!
    const quickSearchInput = screen.getByLabelText('全域中英學名快速搜尋');
    fireEvent.focus(quickSearchInput);
    fireEvent.change(quickSearchInput, { target: { value: '示例琵鷺' } });
    fireEvent.click(await screen.findByRole('button', { name: /示例琵鷺/ }));

    const spDialog = await screen.findByRole('dialog', {
      name: /示例琵鷺 物種詳細檔案/,
    });
    // v2.24.0: Verify all-section collapse/expand controls exist and toggle cleanly
    const expandAllBtn = within(spDialog).getByRole('button', { name: '全部展開' });
    const collapseAllBtn = within(spDialog).getByRole('button', { name: '全部收合' });
    const overviewSection = within(spDialog).getByLabelText('參考實拍相片與基本檔案');
    const overviewToggle = within(overviewSection).getByRole('button', {
      name: /參考實拍相片與基本檔案/,
    });
    expect(overviewToggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(collapseAllBtn);
    expect(overviewToggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandAllBtn);
    expect(overviewToggle).toHaveAttribute('aria-expanded', 'true');

    // Open inline quick-trip panel without closing modal, create 八仙嶺 trip, and add species
    fireEvent.click(
      within(spDialog).getByRole('button', { name: /加入野外鑑定行程清單/ })
    );
    const tripTitleInput = within(spDialog).getByPlaceholderText(/行程名稱/);
    fireEvent.change(tripTitleInput, { target: { value: '八仙嶺考察' } });
    fireEvent.click(within(spDialog).getByRole('button', { name: '建立並加入' }));

    await waitFor(() => {
      expect(
        within(spDialog).getByRole('button', { name: /已在進行中行程 八仙嶺考察/ })
      ).toBeInTheDocument();
    });
    fireEvent.click(within(spDialog).getByRole('button', { name: '關閉視窗' }));

    // Verify Field Log defaults to Field Trips tab showing 八仙嶺考察 & species
    fireEvent.click(screen.getByRole('button', { name: '觀察日誌' }));
    expect(screen.getByRole('tab', { name: /野外行程清單/ })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getAllByText(/八仙嶺考察/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /匯出本行程 JSON/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /匯出本行程 CSV/ })).toBeInTheDocument();

    // Verify Recently Viewed & Quick Review header button + Flashcard mode
    fireEvent.click(
      screen.getByRole('button', { name: /最近瀏覽物種與快速溫習/ })
    );
    const recentDialog = await screen.findByRole('dialog', {
      name: '近期瀏覽物種與快速溫習',
    });
    expect(within(recentDialog).getByText('示例琵鷺')).toBeInTheDocument();
    fireEvent.click(
      within(recentDialog).getByRole('button', { name: '快速翻睇溫習' })
    );
    fireEvent.click(
      within(recentDialog).getByRole('button', { name: '點擊顯示答案' })
    );
    expect(within(recentDialog).getByText('示例琵鷺')).toBeInTheDocument();
    fireEvent.click(
      within(recentDialog).getByRole('button', { name: '關閉近期瀏覽視窗' })
    );

    // v2.27.0: Verify Row-2 Bilingual Natural History Dictionary & Morphology Modal opens cleanly
    fireEvent.click(screen.getByTestId('open-glossary-btn'));
    const glossaryDialog = await screen.findByRole('dialog', {
      name: '中英自然專有名詞詞典與各部位形態形容詞總覽',
    });
    const glossSearch = within(glossaryDialog).getByLabelText('搜尋中英專有名詞');
    fireEvent.change(glossSearch, { target: { value: 'Labium' } });
    expect(within(glossaryDialog).getByText(/下唇面罩/)).toBeInTheDocument();
    fireEvent.click(within(glossaryDialog).getByRole('button', { name: '關閉詞典視窗' }));

    // Lock via header lock button -> returns immediately to Simple Mode and clears Tree persistence!
    fireEvent.click(screen.getByRole('button', { name: '鎖定並返回簡約模式' }));

    expect(screen.queryByRole('button', { name: '物種名錄與圖鑑' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '生命樹' })).not.toBeInTheDocument();
    expect(localStorage.getItem('hk_bioatlas_vault_key_v1')).toBeNull();
    expect(localStorage.getItem('hk_bioatlas_tree_nav_v2')).toBeNull();
    expect(localStorage.getItem('hk_bioatlas_tree_nav_v1')).toBeNull();
  }, 30000);
});
