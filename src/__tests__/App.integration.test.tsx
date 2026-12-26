import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

describe('HK BioAtlas v2.4.0 Stealth Mode, Encrypted Vault, Custom Spots & Take Notes Integration', () => {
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
          speciesCount: 1,
          afcdMatchedCount: 1,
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
              similarSpeciesNames: [],
              traitsGeneral: [],
              traitsMale: ['合胸和腹部紅色'],
              traitsFemale: ['合胸和腹部黃褐色'],
              extraNotes: [],
              sourceUrl: 'https://www.hkdragonfly.com/demo-1',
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
        if (u.includes('observations/histogram')) {
          return {
            ok: true,
            json: async () => ({ results: { month_of_year: { '01': 10 } } }),
          };
        }
        if (u.includes('api.inaturalist.org/v1/observations')) {
          return { ok: true, json: async () => ({ total_results: 5, results: [] }) };
        }
        if (u.includes('api.gbif.org/v1/occurrence/search')) {
          return { ok: true, json: async () => ({ count: 12, facets: [] }) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );
  });

  it('starts in Simple Mode (v2.5.0) showing only Eco Map + Take Notes and hides all advanced bio modules', () => {
    render(<App />);
    expect(screen.getByTestId('app-version-badge')).toHaveTextContent('v2.5.0');
    expect(screen.getByTestId('bioatlas-dragonfly-logo')).toBeInTheDocument();
    expect(screen.getByTestId('full-viewport-map')).toBeInTheDocument();

    // Only Eco Map + Take Notes tabs exist when locked
    expect(screen.getByRole('button', { name: '生態地圖' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '隨手筆記' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '物種名錄與圖鑑' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '寄主生態與文獻' })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/快速搜尋精選物種/)).not.toBeInTheDocument();

    // Open spot list & select Mai Po -> shows basic permit info, NO featured species & NO iNat overlay
    fireEvent.click(screen.getByRole('button', { name: /開啟或收合香港生態景點清單/ }));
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
    fireEvent.click(screen.getByRole('button', { name: '加入地圖' }));

    expect(screen.getByLabelText('西貢秘境小溪 景點詳情')).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem('hk_bioatlas_custom_spots_v1') || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].zhName).toBe('西貢秘境小溪');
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

    // 2) Enter secret passphrase in Notes -> stealth unlock (does NOT save passphrase as note)
    const submitBtn = await screen.findByRole('button', { name: '儲存筆記' });
    fireEvent.change(screen.getByLabelText('筆記內容'), {
      target: { value: TEST_PASSPHRASE },
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '物種名錄與圖鑑' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '寄主生態與文獻' })).toBeInTheDocument();
    });
    // Passphrase was never persisted into saved notes
    expect(screen.queryByText(TEST_PASSPHRASE)).not.toBeInTheDocument();

    // 3) Verify decrypted Genus filter & Part II <-> Species Detail linkage work seamlessly
    fireEvent.click(screen.getByRole('button', { name: '物種名錄與圖鑑' }));
    await waitFor(() => {
      expect(screen.getByText(/全部動物界 \(10,996\)/)).toBeInTheDocument();
    });
    const genusSelect = screen.getByLabelText('屬 Genus 篩選') as HTMLSelectElement;
    expect(genusSelect.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('目 Order 篩選'), {
      target: { value: 'Lepidoptera' },
    });
    expect(genusSelect.disabled).toBe(false);
    fireEvent.change(genusSelect, { target: { value: 'Betaflora' } });
    expect(screen.getByText('次示例鳳蝶')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '寄主生態與文獻' }));
    await waitFor(() => {
      expect(screen.getByText('示例豆屬')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /查看 示例鳳蝶 物種詳情/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    // Close modal & verify HK Dragonfly VS section in Compare View
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    fireEvent.click(screen.getByRole('button', { name: '相似種對比' }));
    await waitFor(() => {
      expect(screen.getByText('示例紅蜻 vs 示例黃蜻')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '示例紅蜻' }));
    await waitFor(() => {
      expect(screen.getByLabelText('香港蜻蜓圖鑑檔案')).toBeInTheDocument();
      expect(screen.getByText('35-40 mm')).toBeInTheDocument();
      expect(screen.getByText('合胸和腹部紅色')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '關閉視窗' }));

    // Lock via header lock button -> returns immediately to Simple Mode
    fireEvent.click(screen.getByRole('button', { name: '鎖定並返回簡約模式' }));

    expect(screen.queryByRole('button', { name: '物種名錄與圖鑑' })).not.toBeInTheDocument();
    expect(localStorage.getItem('hk_bioatlas_vault_key_v1')).toBeNull();
  });
});
