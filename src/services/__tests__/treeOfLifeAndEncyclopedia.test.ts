import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearApiCache } from '../cache';
import {
  exploreINatAreaObservations,
  fetchGenusHKSpeciesGallery,
  fetchSpeciesHKMapPoints,
  fetchTaiwanCommonName,
  fetchTaxonHKSpeciesGallery,
} from '../inaturalist';
import { importGbifCountryTaxonChecklist } from '../gbifRegionImporter';
import {
  deleteCustomRegionBatch,
  getAvailableRegions,
  loadCustomRegionBatches,
  upsertCustomRegionBatch,
} from '../regionRegistry';
import {
  clearTreeNavState,
  loadTreeNavState,
  saveTreeNavState,
} from '../treeNavigationStorage';
import { fetchTaxonAuthoritativeSummary } from '../taxonEncyclopedia';
import {
  deletePersonalTaxonNote,
  filterTaxonNotesByKeys,
  loadPersonalTaxonNotes,
  mergePersonalTaxonNotes,
  mergePersonalTaxonNotesWithStats,
  parseImportedTaxonNotesJson,
  savePersonalTaxonNotes,
  searchPersonalTaxonNotes,
  serializeTaxonNotesToJson,
  serializeTaxonNotesToMarkdown,
  upsertPersonalTaxonNote,
} from '../taxonNotesStorage';
import {
  buildINatSupplementarySpecies,
  buildPhylogeneticRankMaps,
  buildTreeOfLife,
  collectOfficialSpeciesForNode,
  searchTreeNodes,
} from '../treeOfLifeBuilder';
import type { OfficialChecklistSpecies } from '../../types/biodiversity';

const SAMPLE_SPECIES: OfficialChecklistSpecies[] = [
  {
    id: 'sp-1',
    scientificName: 'Papilio polytes',
    enName: 'Common Mormon',
    zhName: '玉帶鳳蝶',
    kingdom: 'Animalia',
    kingdomZh: '動物界',
    phylum: 'Arthropoda',
    phylumZh: '節肢動物門',
    className: 'Insecta',
    classZh: '昆蟲綱',
    order: 'Lepidoptera',
    orderZh: '鱗翅目',
    family: 'Papilionidae',
    familyZh: '鳳蝶科',
    genus: 'Papilio',
    genusZh: '鳳蝶屬',
    sourceKind: 'afcd_insects_2nd_ed',
  },
  {
    id: 'sp-2',
    scientificName: 'Papilio rarehk',
    enName: 'Rare HK Swallowtail',
    zhName: '罕見香港鳳蝶',
    kingdom: 'Animalia',
    kingdomZh: '動物界',
    phylum: 'Arthropoda',
    phylumZh: '節肢動物門',
    className: 'Insecta',
    classZh: '昆蟲綱',
    order: 'Lepidoptera',
    orderZh: '鱗翅目',
    family: 'Papilionidae',
    familyZh: '鳳蝶科',
    genus: 'Papilio',
    genusZh: '鳳蝶屬',
    sourceKind: 'afcd_insects_2nd_ed',
  },
  {
    id: 'sp-3',
    scientificName: 'Acanthus ilicifolius',
    enName: 'Holly Mangrove',
    zhName: '老鼠簕',
    kingdom: 'Plantae',
    kingdomZh: '植物界',
    phylum: 'Tracheophyta',
    phylumZh: '維管植物門',
    className: 'Magnoliopsida',
    classZh: '雙子葉植物',
    order: 'Lamiales',
    orderZh: '唇形目',
    family: 'Acanthaceae',
    familyZh: '爵床科',
    genus: 'Acanthus',
    genusZh: '老鼠簕屬',
    sourceKind: 'hkbih',
  },
];

describe('Tree of Life Builder, Personal Taxon Notes & Authoritative Lookup', () => {
  beforeEach(() => {
    localStorage.clear();
    clearApiCache();
    vi.restoreAllMocks();
  });

  it('builds complete multi-kingdom Tree of Life preserving every genus & species and supports cross-rank search', () => {
    const idx = buildTreeOfLife(SAMPLE_SPECIES);
    expect(idx.totalSpecies).toBe(3);
    expect(idx.totalGenera).toBe(2);
    expect(idx.rootKeys).toEqual(['kingdom:Animalia', 'kingdom:Plantae']);

    const papilio = idx.byKey['genus:Papilio'];
    expect(papilio).toBeDefined();
    expect(papilio.speciesCount).toBe(2);
    expect(papilio.species.map((s) => s.scientificName)).toEqual([
      'Papilio polytes',
      'Papilio rarehk',
    ]);
    expect(papilio.ancestorKeys).toEqual([
      'kingdom:Animalia',
      'phylum:Arthropoda',
      'class:Insecta',
      'order:Lepidoptera',
      'family:Papilionidae',
    ]);

    const hits = searchTreeNodes(idx, '節肢動物');
    expect(hits[0]?.key).toBe('phylum:Arthropoda');
    const genusHits = searchTreeNodes(idx, 'papilio');
    expect(genusHits[0]?.key).toBe('genus:Papilio');
  });

  it('persists personal taxon notes & dichotomous keys with JSON and Markdown backup round-trip', () => {
    let notes = loadPersonalTaxonNotes();
    notes = upsertPersonalTaxonNote(notes, {
      nodeKey: 'family:Papilionidae',
      rank: 'family',
      scientificName: 'Papilionidae',
      zhName: '鳳蝶科',
      summary: '大型色彩鮮艷日行性蝴蝶，多數具尾突。',
      diagnosticTraits: ['前足發達', '幼蟲具臭角'],
      references: 'AFCD《香港昆蟲名錄》',
      keys: [
        {
          id: 'k-1',
          title: '香港鳳蝶屬檢索示例',
          source: '野外筆記',
          couplets: [
            {
              number: 1,
              leadA: {
                label: '1a',
                description: '後翅具白色橫帶',
                resultTaxon: '玉帶鳳蝶 Papilio polytes',
              },
              leadB: {
                label: '1b',
                description: '後翅無白色橫帶',
                resultTaxon: '其他鳳蝶',
              },
            },
          ],
          updatedAt: '2026-12-28T09:00:00.000Z',
        },
      ],
    });
    savePersonalTaxonNotes(notes);

    const reloaded = loadPersonalTaxonNotes();
    expect(reloaded['family:Papilionidae']?.diagnosticTraits).toEqual([
      '前足發達',
      '幼蟲具臭角',
    ]);
    expect(reloaded['family:Papilionidae']?.keys).toHaveLength(1);

    const json = serializeTaxonNotesToJson(reloaded);
    const parsed = parseImportedTaxonNotesJson(json);
    const merged = mergePersonalTaxonNotes({}, parsed);
    expect(merged['family:Papilionidae']?.zhName).toBe('鳳蝶科');

    const md = serializeTaxonNotesToMarkdown(merged);
    expect(md).toContain('# 香港生態誌 — 生命樹分類筆記與檢索表');
    expect(md).toContain('鳳蝶科 Papilionidae');
    expect(md).toContain('1a. 後翅具白色橫帶');

    const deleted = deletePersonalTaxonNote(merged, 'family:Papilionidae');
    expect(deleted['family:Papilionidae']).toBeUndefined();
  });

  it('fetches zh-HK Wikipedia authoritative taxon summary with en.wikipedia fallback and zero fabrication', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes('zh.wikipedia.org') && u.includes('Arthropoda')) {
          return {
            ok: true,
            json: async () => ({
              query: {
                pages: [
                  {
                    pageid: 101,
                    title: '節肢動物',
                    extract: '節肢動物是動物界最大嘅門。',
                    fullurl: 'https://zh.wikipedia.org/wiki/%E7%AF%80%E8%82%A2%E5%8B%95%E7%89%A9',
                  },
                ],
              },
            }),
          };
        }
        if (u.includes('zh.wikipedia.org') && u.includes('RareGenusX')) {
          return {
            ok: true,
            json: async () => ({ query: { pages: [{ missing: true }] } }),
          };
        }
        if (u.includes('en.wikipedia.org') && u.includes('RareGenusX')) {
          return {
            ok: true,
            json: async () => ({
              query: {
                pages: [
                  {
                    pageid: 202,
                    title: 'RareGenusX',
                    extract: 'RareGenusX is a genus of Asian insects.',
                    fullurl: 'https://en.wikipedia.org/wiki/RareGenusX',
                  },
                ],
              },
            }),
          };
        }
        return { ok: true, json: async () => ({ query: { pages: [{ missing: true }] } }) };
      })
    );

    const zhRes = await fetchTaxonAuthoritativeSummary('Arthropoda', '節肢動物門');
    expect(zhRes?.language).toBe('zh-HK');
    expect(zhRes?.extract).toContain('節肢動物');
    expect(zhRes?.url).toContain('zh.wikipedia.org/zh-hk/');

    const enRes = await fetchTaxonAuthoritativeSummary('RareGenusX');
    expect(enRes?.language).toBe('en');
    expect(enRes?.extract).toContain('RareGenusX');

    const missingRes = await fetchTaxonAuthoritativeSummary('NonexistentTaxonZzz');
    expect(missingRes).toBeNull();
  });

  it('disambiguates homonym genera by kingdom and fetches iNaturalist HK species gallery cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes('/v1/taxa?q=Homonymus')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                { id: 100, name: 'Homonymus', rank: 'genus', iconic_taxon_name: 'Plantae' },
                { id: 200, name: 'Homonymus', rank: 'genus', iconic_taxon_name: 'Insecta' },
              ],
            }),
          };
        }
        if (u.includes('species_counts') && u.includes('taxon_id=200')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 1,
              results: [
                {
                  count: 15,
                  taxon: {
                    id: 201,
                    name: 'Homonymus hongkongensis',
                    preferred_common_name: '香港同屬示例種',
                    default_photo: {
                      medium_url: 'https://example.org/hk.jpg',
                      attribution: '(c) Test',
                      license_code: 'cc-by',
                    },
                  },
                },
              ],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    const gallery = await fetchGenusHKSpeciesGallery('Homonymus', 'Animalia');
    expect(gallery.genusInatTaxonId).toBe(200);
    expect(gallery.species).toHaveLength(1);
    expect(gallery.species[0].hkObsCount).toBe(15);
    expect(gallery.species[0].photoUrl).toBe('https://example.org/hk.jpg');
  });

  it('collects all official species under Order/Family nodes and supports Month + Spot Radius iNat filtering & Species HK map points', async () => {
    const idx = buildTreeOfLife(SAMPLE_SPECIES);
    const familySpecies = collectOfficialSpeciesForNode(
      idx,
      'family:Papilionidae'
    );
    expect(familySpecies.map((s) => s.scientificName)).toEqual([
      'Papilio polytes',
      'Papilio rarehk',
    ]);

    const seenUrls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        seenUrls.push(u);
        if (u.includes('/v1/taxa?q=Papilionidae&rank=family')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                { id: 47223, name: 'Papilionidae', rank: 'family', iconic_taxon_name: 'Insecta' },
              ],
            }),
          };
        }
        if (u.includes('/v1/observations/species_counts') && u.includes('taxon_id=47223')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 1,
              results: [
                {
                  count: 18,
                  taxon: {
                    id: 51588,
                    name: 'Papilio polytes',
                    preferred_common_name: '玉帶鳳蝶',
                    default_photo: {
                      medium_url: 'https://example.org/polytes.jpg',
                      attribution: '(c) HK',
                      license_code: 'cc-by',
                    },
                  },
                },
              ],
            }),
          };
        }
        if (u.includes('/v1/observations?') && u.includes('taxon_id=51588')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 2,
              results: [
                {
                  id: 10001,
                  observed_on: '2026-05-12',
                  place_guess: 'Tai Po Kau, Hong Kong',
                  obscured: false,
                  geojson: { type: 'Point', coordinates: [114.18, 22.43] },
                  uri: 'https://www.inaturalist.org/observations/10001',
                  user: { name: 'HK Observer' },
                  taxon: { name: 'Papilio polytes', preferred_common_name: '玉帶鳳蝶' },
                },
                {
                  id: 10002,
                  observed_on: '2026-05-10',
                  place_guess: 'Hong Kong (Obscured)',
                  obscured: true,
                  geojson: { type: 'Point', coordinates: [114.15, 22.38] },
                  uri: 'https://www.inaturalist.org/observations/10002',
                  user: { name: 'HK Observer 2' },
                  taxon: { name: 'Papilio polytes', preferred_common_name: '玉帶鳳蝶' },
                },
              ],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    const famGallery = await fetchTaxonHKSpeciesGallery({
      taxonName: 'Papilionidae',
      rank: 'family',
      kingdom: 'Animalia',
      month: 5,
      lat: 22.4333,
      lng: 114.1783,
      radiusKm: 3,
      placeLabel: '大埔滘自然護理區 (3 km)',
    });
    expect(famGallery.inatTaxonId).toBe(47223);
    expect(famGallery.species).toHaveLength(1);
    expect(
      seenUrls.some(
        (u) => u.includes('month=5') && u.includes('lat=22.43330') && u.includes('radius=3')
      )
    ).toBe(true);

    const mapPts = await fetchSpeciesHKMapPoints({
      scientificName: 'Papilio polytes',
      inatTaxonId: 51588,
      month: 5,
    });
    expect(mapPts.totalResults).toBe(2);
    expect(mapPts.observations).toHaveLength(2);
    expect(mapPts.observations[0].coordinates).toEqual([22.43, 114.18]);
    expect(mapPts.observations[1].obscured).toBe(true);
  });

  it('persists Tree of Life browsing state cleanly and supports iNat map area + month + taxon exploration', async () => {
    saveTreeNavState({
      selectedKey: 'family:Papilionidae',
      expandedSidebarKeys: ['kingdom:Animalia', 'phylum:Arthropoda'],
      taxonVisualMode: true,
      galleryMonth: 5,
      galleryPlaceId: 'tai-po-kau',
      galleryRadiusKm: 5,
      galleryFilter: 'matched_st',
      gallerySort: 'obs_desc',
    });
    const restored = loadTreeNavState();
    expect(restored.selectedKey).toBe('family:Papilionidae');
    expect(restored.taxonVisualMode).toBe(true);
    expect(restored.galleryMonth).toBe(5);
    expect(restored.galleryPlaceId).toBe('tai-po-kau');

    clearTreeNavState();
    expect(loadTreeNavState().selectedKey).toBeNull();

    const called: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        called.push(u);
        if (u.includes('/v1/taxa?q=Odonata&rank=order')) {
          return {
            ok: true,
            json: async () => ({
              results: [
                { id: 47792, name: 'Odonata', rank: 'order', iconic_taxon_name: 'Insecta' },
              ],
            }),
          };
        }
        if (u.includes('/v1/observations/species_counts')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 1,
              results: [
                {
                  count: 14,
                  taxon: {
                    id: 60001,
                    name: 'Trithemis aurora',
                    preferred_common_name: '曉褐蜻',
                    default_photo: {
                      medium_url: 'https://example.org/aurora.jpg',
                      attribution: '(c) HK',
                      license_code: 'cc-by',
                    },
                  },
                },
              ],
            }),
          };
        }
        if (u.includes('/v1/observations?')) {
          return {
            ok: true,
            json: async () => ({
              total_results: 1,
              results: [
                {
                  id: 80001,
                  observed_on: '2026-05-15',
                  place_guess: 'Tai Po Kau',
                  obscured: false,
                  geojson: { type: 'Point', coordinates: [114.18, 22.43] },
                  uri: 'https://www.inaturalist.org/observations/80001',
                  user: { name: 'HK Odonata' },
                  taxon: { name: 'Trithemis aurora', preferred_common_name: '曉褐蜻' },
                },
              ],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    const explore = await exploreINatAreaObservations({
      center: { lat: 22.4333, lng: 114.1783, radiusKm: 3 },
      month: 5,
      taxon: { scientificName: 'Odonata', rank: 'order', kingdom: 'Animalia' },
    });
    expect(explore.resolvedTaxonId).toBe(47792);
    expect(explore.observations).toHaveLength(1);
    expect(explore.species).toHaveLength(1);
    expect(explore.species[0].commonName).toBe('曉褐蜻');
    expect(
      called.some(
        (u) =>
          u.includes('taxon_id=47792') &&
          u.includes('month=5') &&
          u.includes('radius=3')
      )
    ).toBe(true);
  });

  it('prevents homonym genus/family key collisions across kingdoms and families while ordering children phylogenetically', () => {
    const species: OfficialChecklistSpecies[] = [
      // Homonym genus Pieris in Animalia (Pieridae) AND Plantae (Ericaceae)
      {
        id: 'col-1',
        scientificName: 'Pieris canidia',
        enName: 'Indian Cabbage White',
        zhName: '東方菜粉蝶',
        kingdom: 'Animalia',
        kingdomZh: '動物界',
        phylum: 'Arthropoda',
        phylumZh: '節肢動物門',
        className: 'Insecta',
        classZh: '昆蟲綱',
        order: 'Lepidoptera',
        orderZh: '鱗翅目',
        family: 'Pieridae',
        familyZh: '粉蝶科',
        subfamily: 'Pierinae',
        subfamilyZh: '粉蝶亞科',
        genus: 'Pieris',
        genusZh: '粉蝶屬',
        pdfPage: 620,
        sourceKind: 'afcd_insects_2nd_ed',
      },
      {
        id: 'col-2',
        scientificName: 'Pieris swinhoei',
        enName: 'Swinhoe Pieris',
        zhName: '馬醉木',
        kingdom: 'Plantae',
        kingdomZh: '植物界',
        phylum: 'Tracheophyta',
        phylumZh: '維管植物門',
        className: 'Magnoliopsida',
        classZh: '雙子葉植物',
        order: 'Ericales',
        orderZh: '杜鵑花目',
        family: 'Ericaceae',
        familyZh: '杜鵑花科',
        genus: 'Pieris',
        genusZh: '馬醉木屬',
        sourceKind: 'hkbih',
      },
      // Basal insect order Odonata must sort before derived Lepidoptera in phylogenetic order
      {
        id: 'col-3',
        scientificName: 'Orthetrum sabina sabina',
        enName: 'Green Skimmer',
        zhName: '狹腹灰蜻',
        kingdom: 'Animalia',
        kingdomZh: '動物界',
        phylum: 'Arthropoda',
        phylumZh: '節肢動物門',
        className: 'Insecta',
        classZh: '昆蟲綱',
        order: 'Odonata',
        orderZh: '蜻蛉目',
        family: 'Libellulidae',
        familyZh: '蜻科',
        subfamily: 'Libellulinae',
        subfamilyZh: '蜻亞科',
        genus: 'Orthetrum',
        genusZh: '灰蜻屬',
        pdfPage: 756,
        sourceKind: 'afcd_insects_2nd_ed',
      },
      {
        id: 'col-4',
        scientificName: 'Zyxomma petiolatum',
        enName: 'Dingy Dusk-hawker',
        zhName: '細腹綠眼蜻',
        kingdom: 'Animalia',
        kingdomZh: '動物界',
        phylum: 'Arthropoda',
        phylumZh: '節肢動物門',
        className: 'Insecta',
        classZh: '昆蟲綱',
        order: 'Odonata',
        orderZh: '蜻蛉目',
        family: 'Libellulidae',
        familyZh: '蜻科',
        subfamily: 'Zyxommatinae',
        subfamilyZh: '黃尾蜻亞科',
        genus: 'Zyxomma',
        genusZh: '黃尾蜻屬',
        pdfPage: 760,
        sourceKind: 'afcd_insects_2nd_ed',
      },
      {
        id: 'col-5',
        scientificName: 'Lyriothemis elegantissima',
        enName: 'Forest Chaser',
        zhName: '華麗寬腹蜻',
        kingdom: 'Animalia',
        kingdomZh: '動物界',
        phylum: 'Arthropoda',
        phylumZh: '節肢動物門',
        className: 'Insecta',
        classZh: '昆蟲綱',
        order: 'Odonata',
        orderZh: '蜻蛉目',
        family: 'Libellulidae',
        familyZh: '蜻科',
        subfamily: 'Libellulinae',
        subfamilyZh: '蜻亞科',
        genus: 'Lyriothemis',
        genusZh: '寬腹蜻屬',
        pdfPage: 757,
        sourceKind: 'afcd_insects_2nd_ed',
      },
      // Birds ordered by Clements/eBird taxonOrder
      {
        id: 'col-6',
        scientificName: 'Passer montanus',
        enName: 'Eurasian Tree Sparrow',
        zhName: '樹麻雀',
        kingdom: 'Animalia',
        kingdomZh: '動物界',
        phylum: 'Chordata',
        phylumZh: '脊索動物門',
        className: 'Aves',
        classZh: '鳥綱',
        order: 'Passeriformes',
        orderZh: '雀形目',
        family: 'Passeridae',
        familyZh: '雀科',
        genus: 'Passer',
        genusZh: '麻雀屬',
        sourceKind: 'afcd_csv',
      },
      {
        id: 'col-7',
        scientificName: 'Anas zonorhyncha',
        enName: 'Eastern Spot-billed Duck',
        zhName: '斑嘴鴨',
        kingdom: 'Animalia',
        kingdomZh: '動物界',
        phylum: 'Chordata',
        phylumZh: '脊索動物門',
        className: 'Aves',
        classZh: '鳥綱',
        order: 'Anseriformes',
        orderZh: '雁形目',
        family: 'Anatidae',
        familyZh: '鴨科',
        genus: 'Anas',
        genusZh: '鴨屬',
        sourceKind: 'afcd_csv',
      },
    ];

    const idx = buildTreeOfLife(species, {
      ebirdOrderBySci: {
        'anas zonorhyncha': 500,
        'passer montanus': 30000,
      },
    });

    // Both Pieridae AND Ericaceae MUST contain their own distinct Pieris genus node!
    const pieridaeKids = idx.byKey['family:Pieridae'].childrenKeys;
    const ericaceaeKids = idx.byKey['family:Ericaceae'].childrenKeys;
    expect(pieridaeKids).toHaveLength(1);
    expect(ericaceaeKids).toHaveLength(1);
    expect(pieridaeKids[0]).not.toBe(ericaceaeKids[0]);
    expect(idx.byKey[pieridaeKids[0]].speciesCount).toBe(1);
    expect(idx.byKey[ericaceaeKids[0]].speciesCount).toBe(1);
    expect(idx.totalGenera).toBe(7);

    // Phylogenetic order: Odonata (basal Palaeoptera) comes before Lepidoptera (Holometabola)
    expect(idx.byKey['class:Insecta'].childrenKeys).toEqual([
      'order:Odonata',
      'order:Lepidoptera',
    ]);

    // Subfamily phylogenetic clustering inside Libellulidae: both Libellulinae genera precede Zyxommatinae
    expect(idx.byKey['family:Libellulidae'].childrenKeys).toEqual([
      'genus:Orthetrum',
      'genus:Lyriothemis',
      'genus:Zyxomma',
    ]);
    expect(idx.byKey['genus:Orthetrum'].subcladeZh).toBe('蜻亞科');

    // Birds ordered by Clements/eBird taxonOrder: Anseriformes before Passeriformes
    expect(idx.byKey['class:Aves'].childrenKeys).toEqual([
      'order:Anseriformes',
      'order:Passeriformes',
    ]);

    // collectOfficialSpeciesForNode traverses in strict phylogenetic pre-order (Libellulinae before Zyxommatinae)
    const libSpecies = collectOfficialSpeciesForNode(idx, 'family:Libellulidae');
    expect(libSpecies.map((s) => s.genus)).toEqual([
      'Orthetrum',
      'Lyriothemis',
      'Zyxomma',
    ]);

    // Shared phylogenetic rank maps order basal Odonata before Lepidoptera and expose genus indices
    const phyloMaps = buildPhylogeneticRankMaps(idx);
    expect(phyloMaps.speciesOrderById.get('col-3')!).toBeLessThan(
      phyloMaps.speciesOrderById.get('col-1')!
    );
    expect(phyloMaps.genusOrderByName.get('orthetrum')!).toBeLessThan(
      phyloMaps.genusOrderByName.get('zyxomma')!
    );

    // Supplementary iNat species inherits full ancestor taxonomy for SpeciesDetailModal
    const supp = buildINatSupplementarySpecies({
      inat: {
        inatTaxonId: 999001,
        scientificName: 'Orthetrum glaucum',
        commonName: '黑尾灰蜻',
        hkObsCount: 5,
        photoUrl: null,
        photoAttribution: '(c) HK',
        photoLicense: 'cc-by',
        inatUrl: 'https://www.inaturalist.org/taxa/999001',
      },
      treeIndex: idx,
      contextNode: idx.byKey['family:Libellulidae'],
    });
    expect(supp.sourceKind).toBe('inat_hk');
    expect(supp.order).toBe('Odonata');
    expect(supp.family).toBe('Libellulidae');
    expect(supp.genus).toBe('Orthetrum');
    expect(supp.genusZh).toBe('灰蜻屬');
    expect(supp.inatTaxonId).toBe(999001);
  });

  it('refuses silent fallback to all organisms when an explicit taxon filter fails to resolve on iNaturalist', async () => {
    const called: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        called.push(u);
        return { ok: true, json: async () => ({ results: [] }) };
      })
    );

    const res = await exploreINatAreaObservations({
      center: { lat: 22.4333, lng: 114.1783, radiusKm: 3 },
      month: 'all',
      taxon: {
        scientificName: 'Nonexistentgenusxyz',
        rank: 'genus',
        kingdom: 'Animalia',
      },
    });
    expect(res.taxonUnresolved).toBe(true);
    expect(res.resolvedTaxonId).toBeNull();
    expect(res.observations).toHaveLength(0);
    expect(res.species).toHaveLength(0);
    // Must NEVER issue an unfiltered /observations or /species_counts query!
    expect(called.some((u) => u.includes('/observations'))).toBe(false);
  });

  it('fetches authoritative Taiwan Chinese common name (locale=zh-TW, preferred_place_id=7887) and imports country checklists from GBIF', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes('locale=zh-TW') && u.includes('preferred_place_id=7887')) {
          return {
            ok: true,
            json: async () => ({
              results: [{ name: 'Trithemis festiva', preferred_common_name: '樂仙蜻蜓' }],
            }),
          };
        }
        if (u.includes('api.gbif.org/v1/species/match')) {
          return {
            ok: true,
            json: async () => ({
              matchType: 'EXACT',
              usageKey: 789,
              scientificName: 'Odonata',
              canonicalName: 'Odonata',
              rank: 'ORDER',
              kingdom: 'Animalia',
              phylum: 'Arthropoda',
              class: 'Insecta',
              order: 'Odonata',
            }),
          };
        }
        if (u.includes('api.gbif.org/v1/occurrence/search')) {
          return {
            ok: true,
            json: async () => ({
              count: 420,
              facets: [
                {
                  field: 'SPECIES_KEY',
                  counts: [{ name: '1428645', count: 120 }],
                },
              ],
            }),
          };
        }
        if (u.includes('api.gbif.org/v1/species/1428645')) {
          return {
            ok: true,
            json: async () => ({
              key: 1428645,
              canonicalName: 'Orthetrum sabina',
              authorship: '(Drury, 1773)',
              kingdom: 'Animalia',
              phylum: 'Arthropoda',
              class: 'Insecta',
              order: 'Odonata',
              family: 'Libellulidae',
              genus: 'Orthetrum',
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    const tw = await fetchTaiwanCommonName('Trithemis festiva', 114476);
    expect(tw).toEqual({ name: '樂仙蜻蜓', source: 'iNaturalist (zh-TW)' });

    const batch = await importGbifCountryTaxonChecklist({
      countryCode: 'TW',
      taxonName: 'Odonata',
      rank: 'ORDER',
      maxSpecies: 50,
    });
    expect(batch.countryCode).toBe('TW');
    expect(batch.inatPlaceId).toBe(7887);
    expect(batch.species).toHaveLength(1);
    expect(batch.species[0].scientificName).toBe('Orthetrum sabina');
    expect(batch.species[0].sourceKind).toBe('gbif_country');

    const saved = upsertCustomRegionBatch([], batch);
    expect(loadCustomRegionBatches()).toHaveLength(1);
    expect(getAvailableRegions(saved).map((r) => r.code)).toEqual(['HK', 'VN', 'TW']);

    const afterDelete = deleteCustomRegionBatch(saved, batch.id);
    expect(afterDelete).toHaveLength(0);
    expect(getAvailableRegions(afterDelete).map((r) => r.code)).toEqual(['HK', 'VN']);
  });

  it('supports Taxon Notes full-text search, partial-key export filtering, and 3-mode multi-file merge', () => {
    let notes = upsertPersonalTaxonNote({}, {
      nodeKey: 'family:Gomphidae',
      rank: 'family',
      scientificName: 'Gomphidae',
      zhName: '春蜓科',
      summary: '複眼分離、腹部末端常膨大',
      diagnosticTraits: ['後翅翅三角橫長'],
      references: '《中國春蜓分類》',
      keys: [
        {
          id: 'k-1',
          title: '分屬檢索表',
          updatedAt: '2026-12-30T10:00:00.000Z',
          couplets: [
            {
              number: 1,
              leadA: { label: '1a', description: '翅三角有橫脈', nextCouplet: 2 },
              leadB: { label: '1b', description: '翅三角無橫脈', resultTaxon: 'Genus B' },
            },
          ],
        },
      ],
    });
    notes = upsertPersonalTaxonNote(notes, {
      nodeKey: 'genus:Papilio',
      rank: 'genus',
      scientificName: 'Papilio',
      zhName: '鳳蝶屬',
      summary: '多具尾突，幼蟲食芸香科',
      diagnosticTraits: ['後翅常有紅斑'],
      references: '《臺灣蝶類誌》',
    });

    // Full-text search across zhName, summary, diagnosticTraits, references & rank filter
    expect(searchPersonalTaxonNotes(notes, '芸香科')).toHaveLength(1);
    expect(searchPersonalTaxonNotes(notes, '芸香科')[0].nodeKey).toBe('genus:Papilio');
    expect(searchPersonalTaxonNotes(notes, '春蜓', 'family')).toHaveLength(1);
    expect(searchPersonalTaxonNotes(notes, '春蜓', 'genus')).toHaveLength(0);

    // Partial selection filter for export
    const subset = filterTaxonNotesByKeys(notes, ['family:Gomphidae']);
    expect(Object.keys(subset)).toEqual(['family:Gomphidae']);

    // Multi-file merge: smart_merge combines distinct paragraphs, traits & references
    const incomingBatch = {
      'family:Gomphidae': {
        nodeKey: 'family:Gomphidae',
        rank: 'family' as const,
        scientificName: 'Gomphidae',
        zhName: '春蜓科',
        summary: '常停棲於溪邊石面或岸邊葉片',
        diagnosticTraits: ['後翅翅三角橫長', '雄蟲肛附器發達'],
        references: '《中國春蜓分類》\nWilson 1995',
        updatedAt: '2026-12-30T18:00:00.000Z',
      },
      'order:Odonata': {
        nodeKey: 'order:Odonata',
        rank: 'order' as const,
        scientificName: 'Odonata',
        zhName: '蜻蛉目',
        summary: '水生稚蟲，具可伸縮下唇',
        diagnosticTraits: ['具翅痣'],
        references: '',
        updatedAt: '2026-12-30T18:00:00.000Z',
      },
    };

    const smart = mergePersonalTaxonNotesWithStats(notes, incomingBatch, 'smart_merge');
    expect(smart.addedCount).toBe(1);
    expect(smart.mergedCount).toBe(1);
    expect(smart.skippedCount).toBe(0);
    expect(smart.map['family:Gomphidae'].summary).toContain('複眼分離');
    expect(smart.map['family:Gomphidae'].summary).toContain('常停棲於溪邊石面');
    expect(smart.map['family:Gomphidae'].diagnosticTraits).toEqual([
      '後翅翅三角橫長',
      '雄蟲肛附器發達',
    ]);
    expect(smart.map['family:Gomphidae'].references).toContain('Wilson 1995');

    // only_new preserves existing Gomphidae untouched and only adds Odonata
    const onlyNew = mergePersonalTaxonNotesWithStats(notes, incomingBatch, 'only_new');
    expect(onlyNew.addedCount).toBe(1);
    expect(onlyNew.mergedCount).toBe(0);
    expect(onlyNew.skippedCount).toBe(1);
    expect(onlyNew.map['family:Gomphidae'].summary).toBe('複眼分離、腹部末端常膨大');

    // prefer_newer overwrites Gomphidae if incoming timestamp is newer
    const preferNewer = mergePersonalTaxonNotesWithStats(
      {
        ...notes,
        'family:Gomphidae': {
          ...notes['family:Gomphidae'],
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
      incomingBatch,
      'prefer_newer'
    );
    expect(preferNewer.addedCount).toBe(1);
    expect(preferNewer.mergedCount).toBe(1);
    expect(preferNewer.map['family:Gomphidae'].summary).toBe('常停棲於溪邊石面或岸邊葉片');
  });
});
