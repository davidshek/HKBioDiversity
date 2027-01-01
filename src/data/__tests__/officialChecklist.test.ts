import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  findBeamanMadgeBirdAccount,
  findBeamanMadgeBirdFamily,
  findButterflyMonographAccounts,
  findButterflyMonographKeys,
  findCnBirdAccount,
  findCnBirdFamilyOverview,
  findCnBirdOrderOverview,
  findCnButterflyGenusProfile,
  findCnDragonflyAccount,
  findCnSpiderAccount,
  findCollinsBirdAccount,
  findDragonflyBookAccount,
  findElphickBirdFamily,
  findHkButterflyNoteAccounts,
  findHkButterflyNoteFamilies,
  findHkscBirdAccount,
  findHkscBirdFamilyProfiles,
  findOdonataClassicAccounts,
  findOdonataClassicKeys,
  findReelsAssessmentForSpecies,
  findTwButterflyAccount,
  findWinklerBirdFamily,
  matchCuratedSpeciesId,
  resolveOfficialInsectForHostRow,
  setCuratedSpeciesIndex,
} from '../../services/officialChecklist';
import { buildTreeOfLife } from '../../services/treeOfLifeBuilder';
import type {
  CnBirdsIndexBundle,
  CnButterfliesIndexBundle,
  CnButterflyMonographsBundle,
  CnDragonfliesIndexBundle,
  CnOdonataClassicsBundle,
  CnSpidersIndexBundle,
  CollinsBirdsBundle,
  DragonflyBooksIndexBundle,
  HkButterflyNotesBundle,
  HostRelationRecord,
  JidfDragonflyIndexBundle,
  OfficialChecklistSpecies,
  TwButterfliesBundle,
  WorldBirdMonographsBundle,
} from '../../types/biodiversity';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../../..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
const LOCAL_VAULT_SRC = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');
const LOCAL_EXPORTS_DIR = path.join(PROJECT_ROOT, 'exports');

function findFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFilesRecursive(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe('AFCD Official Checklists, Encrypted Vaults & Export Hygiene', () => {
  it('guarantees zero CSV or PDF files inside public/ so local exports and raw PDFs are never published to GitHub Pages', () => {
    const publicFiles = findFilesRecursive(PUBLIC_DIR);
    const csvOrPdfFiles = publicFiles.filter((f) => {
      const lower = f.toLowerCase();
      return lower.endsWith('.csv') || lower.endsWith('.pdf');
    });
    expect(csvOrPdfFiles).toEqual([]);
  });

  it('ships bespoke Dragonfly Compass Badge SVG, iOS apple-touch-icon, and PWA manifest in public/', () => {
    expect(fs.existsSync(path.join(PUBLIC_DIR, 'favicon.svg'))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, 'icon-192.png'))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, 'icon-512.png'))).toBe(true);
    const manifestPath = path.join(PUBLIC_DIR, 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    expect(manifest.name).toContain('香港生態誌');
  });

  it('validates local plaintext vault-source counts, trinomials, and Chinese enrichment when present locally', () => {
    if (!fs.existsSync(LOCAL_VAULT_SRC)) return; // Expected in public CI (plaintext is gitignored)

    const idx = JSON.parse(
      fs.readFileSync(path.join(LOCAL_VAULT_SRC, 'taxonomy-index.json'), 'utf8')
    );
    expect(idx.sources.biodiversityCsv.chordataCount).toBe(922);
    expect(idx.sources.insectsPdf.speciesCount).toBeGreaterThan(10000);
    expect(idx.sources.insectsPdf.part2Counts.plant).toBeGreaterThan(35000);

    const cjkRe = /[\u4e00-\u9fff]/;
    const insectsRaw = JSON.parse(
      fs.readFileSync(path.join(LOCAL_VAULT_SRC, 'checklist-insects.json'), 'utf8')
    ) as Array<unknown[]>;
    const trinomials = insectsRaw.filter((r) => {
      const sci = String(r[1]);
      return sci.split(' ').length >= 3 && !sci.includes('sp.');
    });
    expect(trinomials.length).toBeGreaterThanOrEqual(700);
    expect(insectsRaw.filter((r) => cjkRe.test(String(r[8] || ''))).length).toBeGreaterThanOrEqual(8000);

    const plantHostsRaw = JSON.parse(
      fs.readFileSync(path.join(LOCAL_VAULT_SRC, 'insect-hosts-plant.json'), 'utf8')
    ) as Array<unknown[]>;
    expect(plantHostsRaw.filter((r) => cjkRe.test(String(r[14] || ''))).length).toBeGreaterThanOrEqual(30000);
    expect(plantHostsRaw.filter((r) => cjkRe.test(String(r[16] || ''))).length).toBeGreaterThanOrEqual(25000);
  });

  it('validates all 8 local UTF-8 BOM CSV exports when present in gitignored exports/', () => {
    if (!fs.existsSync(LOCAL_EXPORTS_DIR)) return;

    const expectedFiles = [
      'afcd_biodiversity_chordata.csv',
      'afcd_insects_2nd_ed_taxonomic_list.csv',
      'afcd_insects_2nd_ed_synonyms.csv',
      'afcd_insects_2nd_ed_part2_plant_hosts.csv',
      'afcd_insects_2nd_ed_part2_stored_products.csv',
      'afcd_insects_2nd_ed_part2_natural_enemies.csv',
      'afcd_insects_2nd_ed_part2_vertebrate_parasites.csv',
      'afcd_insects_2nd_ed_references.csv',
      'hkdragonfly_species_guide.csv',
      'ebird_hk_hotspots.csv',
      'ebird_hk_species_codes.csv',
      'vietnam_odonata_checklist.csv',
    ];

    for (const file of expectedFiles) {
      const fullPath = path.join(LOCAL_EXPORTS_DIR, file);
      expect(fs.existsSync(fullPath), `${file} exists locally`).toBe(true);
      const content = fs.readFileSync(fullPath, 'utf8');
      expect(content.startsWith('\uFEFF'), `${file} has UTF-8 BOM`).toBe(true);
      const lines = content.split('\r\n');
      expect(lines.length).toBeGreaterThan(100);
      if (file === 'afcd_insects_2nd_ed_part2_plant_hosts.csv') {
        expect(lines[0]).toContain('host_order_zh');
        expect(lines[0]).toContain('host_genus_zh');
        expect(lines[0]).toContain('host_common_name_zh');
      }
    }
  });

  it('resolves curated aliases dynamically and maps Part II host rows with Part II fallback support', () => {
    setCuratedSpeciesIndex([], { 'sampleus alpha': 'sample-alpha' });
    expect(matchCuratedSpeciesId('Sampleus alpha subsp.')).toBe('sample-alpha');

    const sampleInsects: OfficialChecklistSpecies[] = [
      {
        id: 'ins-1',
        scientificName: 'Sampleus alpha beta',
        enName: 'Sample Moth',
        zhName: '示例蛾',
        phylum: 'Arthropoda',
        phylumZh: '節肢動物門',
        className: 'Insecta',
        classZh: '昆蟲綱',
        order: 'Lepidoptera',
        orderZh: '鱗翅目',
        family: 'Sampleidae',
        familyZh: '示例科',
        genus: 'Sampleus',
        genusZh: '示例屬',
        sourceKind: 'afcd_insects_2nd_ed',
        pdfPage: 100,
      },
    ];

    const matchedRow: HostRelationRecord = {
      category: 'plant',
      hostName: 'Flora sp.',
      hostFamily: 'Floraceae',
      hostFamilyZh: '示例植物科',
      hostCommonName: '',
      orderCode: 'LEPI',
      insectFamily: 'Sampleidae',
      insectFamilyZh: '示例科',
      insectGenus: 'Sampleus',
      insectGenusZh: '示例屬',
      insectScientificName: 'Sampleus alpha',
      insectCommonName: 'Sample Moth',
      insectZhName: '示例蛾',
      pdfPage: 1001,
    };
    expect(resolveOfficialInsectForHostRow(matchedRow, sampleInsects).id).toBe('ins-1');

    const unmatchedRow: HostRelationRecord = {
      category: 'plant',
      hostName: 'Flora sp.',
      hostFamily: 'Floraceae',
      hostCommonName: '',
      orderCode: 'HEMI',
      insectFamily: 'Otheridae',
      insectScientificName: 'Otherus sp.',
      insectCommonName: '',
      pdfPage: 1002,
    };
    const fb = resolveOfficialInsectForHostRow(unmatchedRow, sampleInsects);
    expect(fb.isPart2Fallback).toBe(true);
    expect(fb.order).toBe('Hemiptera');
    expect(fb.orderZh).toBe('半翅目');
    expect(fb.genus).toBe('Otherus');
  });

  it('enforces path portability and secret hygiene: zero hardcoded /Users/ paths or API tokens in scripts/', () => {
    const scriptsDir = path.join(PROJECT_ROOT, 'scripts');
    const files = fs.readdirSync(scriptsDir);
    for (const file of files) {
      const content = fs.readFileSync(path.join(scriptsDir, file), 'utf8');
      expect(content, `scripts/${file} must not hardcode /Users/ path`).not.toMatch(
        /\/Users\/[a-zA-Z0-9_-]+\//
      );
      expect(
        content,
        `scripts/${file} must not hardcode UUID API keys`
      ).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    }

    // Verify all 45 encrypted vaults exist and reuse a single consistent salt (zero re-unlock on update)
    const encFiles = fs
      .readdirSync(path.join(PUBLIC_DIR, 'data'))
      .filter((f) => f.startsWith('vault-') && f.endsWith('.enc.json'));
    expect(encFiles.length).toBe(45);
    expect(encFiles).toContain('vault-vn-odonata.enc.json');
    expect(encFiles).toContain('vault-sssi.enc.json');
    expect(encFiles).toContain('vault-sssi-maps.enc.json');
    expect(encFiles).toContain('vault-dragonfly-books-index.enc.json');
    expect(encFiles).toContain('vault-dragonfly-books-full.enc.json');
    expect(encFiles).toContain('vault-jidf-index.enc.json');
    expect(encFiles).toContain('vault-jidf-full.enc.json');
    expect(encFiles).toContain('vault-jidf-tables.enc.json');
    expect(encFiles).toContain('vault-spiders-index.enc.json');
    expect(encFiles).toContain('vault-spiders-plates.enc.json');
    expect(encFiles).toContain('vault-cn-spiders-index.enc.json');
    expect(encFiles).toContain('vault-cn-spiders-plates.enc.json');
    expect(encFiles).toContain('vault-cn-dragonflies-index.enc.json');
    expect(encFiles).toContain('vault-cn-dragonflies-plates.enc.json');
    expect(encFiles).toContain('vault-cn-birds-index.enc.json');
    expect(encFiles).toContain('vault-cn-birds-plates.enc.json');
    expect(encFiles).toContain('vault-cn-butterflies-index.enc.json');
    expect(encFiles).toContain('vault-cn-butterflies-plates.enc.json');
    expect(encFiles).toContain('vault-collins-birds.enc.json');
    expect(encFiles).toContain('vault-tw-butterflies.enc.json');
    expect(encFiles).toContain('vault-cn-odonata-classics.enc.json');
    expect(encFiles).toContain('vault-cn-butterfly-monographs.enc.json');
    expect(encFiles).toContain('vault-world-bird-monographs.enc.json');
    expect(encFiles).toContain('vault-hk-butterfly-notes.enc.json');
    expect(encFiles).toContain('vault-hku-odonata-larvae-index.enc.json');
    expect(encFiles).toContain('vault-hku-odonata-larvae-plates.enc.json');
    expect(encFiles).toContain('vault-hku-odonata-larvae-anisoptera-photos.enc.json');
    expect(encFiles).toContain('vault-hku-odonata-larvae-zygoptera-photos.enc.json');
    expect(encFiles).toContain('vault-hku-reptiles-index.enc.json');
    expect(encFiles).toContain('vault-hku-reptiles-snakes-photos.enc.json');
    expect(encFiles).toContain('vault-hku-reptiles-lizards-photos.enc.json');
    expect(encFiles).toContain('vault-hku-reptiles-turtles-photos.enc.json');
    expect(encFiles).not.toContain('vault-cn-waterbirds-index.enc.json');
    expect(encFiles).not.toContain('vault-cn-waterbirds-plates.enc.json');
    const salts = new Set(
      encFiles.map((f) => {
        const parsed = JSON.parse(
          fs.readFileSync(path.join(PUBLIC_DIR, 'data', f), 'utf8')
        );
        return parsed.salt;
      })
    );
    expect(salts.size).toBe(1);
  });

  it('resolves 1995 & 2004 dragonfly monograph accounts via canonical 2021 names and historical synonyms', () => {
    const mockBundle: DragonflyBooksIndexBundle = {
      generatedAt: '2026-12-29T00:00:00Z',
      books: [],
      matchedSpeciesCount: 1,
      bySci: {
        'heliocypha perforata': {
          canonicalSciName: 'Heliocypha perforata',
          zhName: '三斑鼻蟌',
          enName: 'Common Blue Jewel',
          family: 'Chlorocyphidae',
          genus: 'Heliocypha',
          book2004: {
            bookSciName: 'Rhinocypha perforata perforata',
            page: 50,
            chapterId: 'df2004-zygoptera',
            summaryZh: '常見溪流豆娘',
          },
        },
      },
      aliasToCanonical: {
        'rhinocypha perforata': 'heliocypha perforata',
        'rhinocypha perforata perforata': 'heliocypha perforata',
      },
      keysByNodeKey: {},
      anatomyDiagrams: [],
    };

    expect(
      findDragonflyBookAccount(mockBundle, 'Heliocypha perforata')?.book2004
        ?.page
    ).toBe(50);
    expect(
      findDragonflyBookAccount(mockBundle, 'Rhinocypha perforata perforata')
        ?.canonicalSciName
    ).toBe('Heliocypha perforata');
    expect(
      findDragonflyBookAccount(mockBundle, 'Unknown taxon', [
        '舊學名（香港蜻蜓書 AFCD 2011）：Rhinocypha perforata perforata',
      ])?.canonicalSciName
    ).toBe('Heliocypha perforata');
  });

  it('resolves Reels (2019/2020) IDF dragonfly assessments and injects World Spider Families into Tree of Life', () => {
    const mockJidf: JidfDragonflyIndexBundle = {
      generatedAt: '2026-12-29T04:00:00Z',
      sourceTitle: 'IDF Report 30 & 31',
      authors: 'Graham T. Reels',
      totalSites: 0,
      compositeRankings: [],
      sites: [],
      matchedSpeciesCount: 1,
      bySci: {
        'macromia berube': {
          canonicalSciName: 'Macromia berube',
          bookSciName: 'Macromia berube',
          zhName: '伯魯貝大蜻',
          redList: 'LC',
          conservationStatus: 'Locally threatened',
          notesEn: 'Recorded only at Tai Po Kau and Wu Kau Tang.',
          recordedSiteNumbers: [24, 29],
          table2Page: 37,
        },
      },
      aliasToCanonical: {
        'macromia urania': 'macromia berube',
      },
    };

    expect(
      findReelsAssessmentForSpecies(mockJidf, 'Macromia berube')?.table2Page
    ).toBe(37);
    expect(
      findReelsAssessmentForSpecies(mockJidf, 'Macromia urania')
        ?.canonicalSciName
    ).toBe('Macromia berube');

    const extraSpiders = [
      {
        family: 'Liphistiidae',
        zhName: '節板蛛科',
        enName: 'Segmented trapdoor spiders',
        clade: 'Mesothelae（中紡亞目）',
      },
      {
        family: 'Araneidae',
        zhName: '園蛛科',
        enName: 'Orb-web spiders',
        clade: 'Araneomorphae（新蛛亞目）',
      },
    ];

    const tree = buildTreeOfLife([], {
      extraSpiderFamilies: extraSpiders,
      extraCnSpiderGenera: [
        {
          genus: 'Draconarius',
          genusZh: '龍隙蛛屬',
          family: 'Agelenidae',
          familyZh: '漏斗蛛科',
          speciesCount: 5,
        },
      ],
      extraCnDragonflyGenera: [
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
      extraCnBirdGenera: [
        {
          genus: 'Tetraophasis',
          family: 'Phasianidae',
          familyZh: '雉科',
          order: 'Galliformes',
          orderZh: '雞形目',
          speciesCount: 2,
        },
      ],
      extraCnButterflyGenera: [
        {
          genus: 'Teinopalpus',
          genusZh: '喙鳳蝶屬',
          family: 'Papilionidae',
          familyZh: '鳳蝶科',
        },
      ],
      extraCollinsBirdFamilies: [
        {
          family: 'Spheniscidae',
          zhName: '企鵝科',
          enName: 'Penguins',
          order: 'Sphenisciformes',
          orderZh: '企鵝目',
          speciesCount: 18,
        },
      ],
      extraTwButterflyGenera: [
        {
          genus: 'Agehana',
          genusZh: '寬尾鳳蝶屬',
          family: 'Papilionidae',
          familyZh: '鳳蝶科',
          speciesCount: 1,
        },
      ],
    });
    const araneae = tree.byKey['order:Araneae'];
    expect(araneae).toBeDefined();
    expect(araneae.childrenKeys).toContain('family:Liphistiidae');
    expect(araneae.childrenKeys).toContain('family:Araneidae');
    expect(tree.byKey['family:Liphistiidae'].isStudyReferenceOnly).toBe(true);
    expect(tree.byKey['family:Liphistiidae'].zhName).toBe('節板蛛科');
    expect(tree.byKey['genus:Draconarius'].isStudyReferenceOnly).toBe(true);
    expect(tree.byKey['genus:Draconarius'].speciesCount).toBe(0);
    expect(tree.byKey['genus:Draconarius'].cnStudySpeciesCount).toBe(5);
    expect(tree.byKey['genus:Hylaeothemis'].isStudyReferenceOnly).toBe(true);
    expect(tree.byKey['genus:Hylaeothemis'].cnStudySpeciesCount).toBe(1);
    expect(tree.byKey['genus:Tetraophasis'].isStudyReferenceOnly).toBe(true);
    expect(tree.byKey['genus:Tetraophasis'].studySourceTag).toBe('中國鳥類手冊');
    expect(tree.byKey['genus:Teinopalpus'].isStudyReferenceOnly).toBe(true);
    expect(tree.byKey['genus:Teinopalpus'].studySourceTag).toBe('中國蝴蝶分類');
    expect(tree.byKey['family:Spheniscidae'].isStudyReferenceOnly).toBe(true);
    expect(tree.byKey['family:Spheniscidae'].studySourceTag).toBe('世界鳥科');
    expect(tree.byKey['genus:Agehana'].isStudyReferenceOnly).toBe(true);
    expect(tree.byKey['genus:Agehana'].studySourceTag).toBe('臺灣蝶類誌');

    const mockCnSpiders: CnSpidersIndexBundle = {
      generatedAt: '2026-12-29T08:00:00Z',
      sourceTitle: '《中國蜘蛛生態大圖鑑》',
      sourceTitleEn: 'Chinese Spiders Illustrated',
      authors: '張志升、王露雨',
      publisher: '重慶大學出版社',
      totalFamilies: 1,
      totalSpecies: 1,
      hkMatchedCount: 0,
      familiesByName: {},
      generaList: [],
      species: [
        {
          id: 'cnsp-1',
          scientificName: 'Draconarius exiguus',
          zhName: '小腔龍隙蛛',
          family: 'Agelenidae',
          familyZh: '漏斗蛛科',
          genus: 'Draconarius',
          diagnosisZh: '雄蛛體長 4–6 mm。',
          habitsZh: '落葉層結漏斗網。',
          distributionZh: '重慶。',
          bookPage: 32,
          pdfPage: 50,
          chapterId: 'cnsp-agelenidae',
        },
      ],
      bySci: { 'draconarius exiguus': 0 },
      chapters: [],
    };
    expect(
      findCnSpiderAccount(mockCnSpiders, 'Draconarius exiguus')?.zhName
    ).toBe('小腔龍隙蛛');

    const mockCnDf: CnDragonfliesIndexBundle = {
      generatedAt: '2026-12-29T08:00:00Z',
      sourceTitle: '《中國蜻蜓大圖鑑》',
      sourceTitleEn: 'Dragonflies and Damselflies of China',
      authors: '張浩淼',
      publisher: '重慶大學出版社',
      totalFamilies: 1,
      totalGenera: 1,
      totalSpecies: 1,
      hkMatchedCount: 1,
      vnMatchedCount: 1,
      familiesByName: {},
      generaByName: {},
      generaList: [],
      species: [
        {
          id: 'cndf-1',
          scientificName: 'Acisoma panorpoides',
          zhName: '錐腹蜻',
          suborder: 'Anisoptera',
          suborderZh: '差翅亞目',
          family: 'Libellulidae',
          familyZh: '蜻科',
          genus: 'Acisoma',
          genusZh: '錐腹蜻屬',
          morphologyZh: '雄性複眼藍色。',
          measurementsZh: '體長 25–28 mm。',
          habitatZh: '沼澤、池塘。',
          distributionZh: '中國南方；亞洲廣布。',
          flightSeasonZh: '全年可見。',
          volume: 2,
          bookPage: 747,
          pdfPage: 8,
          chapterId: 'cndf-libellulidae',
          inHK: true,
        },
      ],
      bySci: { 'acisoma panorpoides': 0 },
      aliasToSci: {},
      chapters: [],
    };
    expect(
      findCnDragonflyAccount(mockCnDf, 'Acisoma panorpoides')?.measurementsZh
    ).toContain('25–28 mm');

    const mockCnBirds: CnBirdsIndexBundle = {
      generatedAt: '2026-12-29T14:00:00Z',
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
          id: 'hksc-1',
          scientificName: 'Platalea minor',
          zhName: '黑臉琵鷺',
          enName: 'Black-faced Spoonbill',
          observationNotesZh: '體型大、黑臉白羽、匙狀黑嘴。',
          statusZh: '香港米埔重要冬候鳥。',
          distributionZh: '華南沿海濕地。',
          bookPage: 62,
          pdfPage: 62,
          chapterId: 'hksc-species-1',
        },
      ],
      hkscBySci: { 'platalea minor': 0 },
      hkscFamiliesByName: {
        gaviidae: [
          {
            family: 'Gaviidae',
            bookFamilyRaw: 'Gaviidae',
            zhName: '潛鳥科',
            enName: 'LOONS',
            descriptionZh: '體型大，主要吃魚，用腳推動游泳及潛水。',
            bookPage: 28,
            pdfPage: 41,
            chapterId: 'hksc-sp-nonpasserine-1',
          },
        ],
      },
      cnSpecies: [
        {
          id: 'cnbird-1',
          scientificName: 'Platalea minor',
          zhName: '黑臉琵鷺',
          enName: 'Black-faced Spoonbill',
          order: 'Pelecaniformes',
          orderZh: '鵜形目',
          family: 'Threskiornithidae',
          familyZh: '䴉科',
          genus: 'Platalea',
          lengthCm: '60-78cm',
          wingspanCm: '110-120cm',
          habitatZh: '沿海灘塗與河口濕地。',
          habitsZh: '成群於淺水區左右掃動覓食。',
          distributionZh: '東部沿海遷徙及華南越冬。',
          voiceZh: '通常安靜。',
          bookPage: 168,
          pdfPage: 168,
          chapterId: 'cnbird-pelecaniformes',
          inHK: true,
        },
      ],
      cnBySci: { 'platalea minor': 0 },
      cnOrdersByName: {
        anseriformes: {
          rank: 'order',
          name: 'Anseriformes',
          zhName: '雁形目',
          descriptionZh: '大中型游禽，全球廣佈。',
          statsNoteZh: '全世界共 3 科 56 屬 178 種。',
          bookPage: 30,
          pdfPage: 31,
          chapterId: 'cnbird-anseriformes',
        },
      },
      cnFamiliesByName: {
        phylloscopidae: {
          rank: 'family',
          name: 'Phylloscopidae',
          zhName: '柳鶯科',
          descriptionZh: '小型食蟲鳴禽。',
          bookPage: 384,
          pdfPage: 385,
          chapterId: 'cnbird-passeriformes',
        },
      },
      cnGeneraList: [],
      hkscChapters: [],
      cnChapters: [],
    };
    expect(findHkscBirdAccount(mockCnBirds, 'Platalea minor')?.zhName).toBe(
      '黑臉琵鷺'
    );
    expect(findCnBirdAccount(mockCnBirds, 'Platalea minor')?.lengthCm).toBe(
      '60-78cm'
    );
    expect(findHkscBirdFamilyProfiles(mockCnBirds, 'Gaviidae')[0]?.zhName).toBe(
      '潛鳥科'
    );
    expect(findCnBirdOrderOverview(mockCnBirds, 'Anseriformes')?.zhName).toBe(
      '雁形目'
    );
    expect(
      findCnBirdFamilyOverview(mockCnBirds, 'Phylloscopidae')?.zhName
    ).toBe('柳鶯科');

    const mockCollins: CollinsBirdsBundle = {
      generatedAt: '2026-12-29T16:00:00Z',
      sourceTitle: 'Collins Birds of the World',
      publisher: 'William Collins',
      totalFamilies: 1,
      totalSpecies: 1,
      hkMatchedCount: 0,
      familiesList: [],
      familiesByName: {},
      species: [
        {
          id: 'collins-1',
          scientificName: 'Aptenodytes forsteri',
          enName: 'Emperor Penguin',
          family: 'Spheniscidae',
          familyZh: '企鵝科',
          order: 'Sphenisciformes',
          orderZh: '企鵝目',
          genus: 'Aptenodytes',
          sizeCm: '120cm',
          notesEn: 'Largest penguin.',
          distributionEn: 'Southern Ocean.',
          pdfPage: 80,
          chapterId: 'collins-sphenisciformes',
        },
      ],
      bySci: { 'aptenodytes forsteri': 0 },
      chapters: [],
    };
    expect(
      findCollinsBirdAccount(mockCollins, 'Aptenodytes forsteri')?.enName
    ).toBe('Emperor Penguin');

    const mockTwButt: TwButterfliesBundle = {
      generatedAt: '2026-12-29T16:00:00Z',
      sourceTitle: '《臺灣蝶類誌》',
      sourceTitleEn: 'Butterfly Fauna of Taiwan',
      authors: '徐堉峰等',
      publisher: '農委會林務局',
      totalVolumes: 5,
      totalFamilies: 5,
      totalGenera: 1,
      totalSpecies: 1,
      hkMatchedCount: 1,
      familiesByName: {},
      generaByName: {},
      generaList: [],
      species: [
        {
          id: 'twbutt-v1-1',
          scientificName: 'Papilio polytes',
          zhNameTw: '玉帶鳳蝶',
          volume: 1,
          family: 'Papilionidae',
          familyZh: '鳳蝶科',
          genus: 'Papilio',
          hostPlantsZh: '芸香科：柑橘屬植物。',
          bookPage: 97,
          chapterId: 'twbutt-vol1-papilionidae',
          inHK: true,
        },
      ],
      bySci: { 'papilio polytes': 0 },
      chapters: [],
    };
    expect(findTwButterflyAccount(mockTwButt, 'Papilio polytes')?.zhNameTw).toBe(
      '玉帶鳳蝶'
    );

    const mockCnButt: CnButterfliesIndexBundle = {
      generatedAt: '2026-12-29T14:00:00Z',
      sourceTitle: '《中國蝴蝶分類與鑑定》',
      sourceTitleEn: 'Classification and Identification of Chinese Butterflies',
      authors: '周堯',
      publisher: '河南科學技術出版社',
      totalFamilies: 1,
      totalGenera: 1,
      totalKeys: 0,
      familiesByName: {},
      generaByName: {
        teinopalpus: {
          genus: 'Teinopalpus',
          zhName: '喙鳳蝶屬',
          typeSpecies: 'Teinopalpus imperialis',
          traditionalFamily: 'Papilionidae',
          traditionalFamilyZh: '鳳蝶科',
          modernFamily: 'Papilionidae',
          modernFamilyZh: '鳳蝶科',
          diagnosisZh: '下唇鬚極長突出似喙。',
          hostPlantsZh: '木蘭科植物。',
          bookPage: 112,
          pdfPage: 120,
          chapterId: 'cnbutt-papilionidae',
        },
      },
      generaList: [],
      keysByNodeKey: {},
      chapters: [],
    };
    expect(
      findCnButterflyGenusProfile(mockCnButt, 'Teinopalpus')?.zhName
    ).toBe('喙鳳蝶屬');
  });

  it('resolves v2.25.0 World Bird Monographs, HK Butterfly Surveyor Notes, Odonata Classics & Butterfly Monographs accounts and keys', () => {
    const mockBirdMono: WorldBirdMonographsBundle = {
      generatedAt: '2026-12-30T00:00:00Z',
      books: {
        winkler: { title: 'Bird Families of the World', authors: 'Winkler et al.', publisher: 'Lynx', totalOrders: 16, totalFamilies: 200 },
        elphick: { title: 'The Handbook of Bird Families', authors: 'Elphick', publisher: 'NHM', totalOrders: 36, totalFamilies: 234 },
        beamanMadge: { title: 'The Handbook of Bird Identification', authors: 'Beaman & Madge', publisher: 'Helm', totalFamilies: 74, totalSpecies: 846, hkMatchedSpecies: 200 },
      },
      familyAliases: { phylloscopidae: ['sylviidae'] },
      winklerOrdersByName: {},
      winklerFamiliesByName: {
        gaviidae: {
          family: 'Gaviidae',
          enName: 'Loons',
          bookPage: 161,
          pdfPage: 167,
          chapterId: 'winkler-part-1',
          relatedFamilies: 'Spheniscidae',
          similarBirds: 'Podicipedidae',
          description: 'Large foot-propelled diving birds.',
          habitat: 'Open lakes and coastal waters.',
          food: 'Fish.',
          breeding: 'Monogamous.',
          conservation: 'Least Concern.',
          relationships: 'Gaviidae is sister to penguins and tubenoses.',
        },
      },
      elphickOrdersByName: {},
      elphickFamiliesByName: {
        sylviidae: {
          family: 'Sylviidae',
          bookPage: 340,
          endPage: 344,
          chapterId: 'elphick-passeriformes-5',
          summary: 'Old World warblers family narrative.',
        },
      },
      bmFamiliesByName: {
        gaviidae: {
          family: 'Gaviidae',
          enName: 'Divers',
          speciesCountNote: '4 species',
          chapterId: 'bm-gaviidae',
          overview: 'Complete pre-breeding moult.',
          keyFeatures: 'Head shape • Bill shape',
        },
      },
      bmSpeciesBySci: {
        'gavia stellata': {
          scientificName: 'Gavia stellata',
          enName: 'Red-throated Diver',
          family: 'Gaviidae',
          chapterId: 'bm-gaviidae',
          measurements: 'L 53-69 cm',
          identification: 'Slim upturned bill.',
          sexAge: 'Juvenile duller.',
          voice: 'Rapid cackle.',
          statusHabitat: 'Coastal waters.',
          variation: '',
          notes: '',
        },
      },
      chapters: [],
    };
    expect(findWinklerBirdFamily(mockBirdMono, 'Gaviidae')?.enName).toBe('Loons');
    expect(findElphickBirdFamily(mockBirdMono, 'Phylloscopidae')?.family).toBe('Sylviidae');
    expect(findBeamanMadgeBirdFamily(mockBirdMono, 'Gaviidae')?.keyFeatures).toContain('Bill shape');
    expect(findBeamanMadgeBirdAccount(mockBirdMono, 'Gavia stellata')?.enName).toBe('Red-throated Diver');

    const mockGpNotes: HkButterflyNotesBundle = {
      generatedAt: '2026-12-30T00:00:00Z',
      sourceTitle: '綠色力量蝴蝶普查員筆記',
      publisher: 'Green Power',
      totalAccounts: 1,
      uniqueSpeciesCount: 1,
      matchedAccountsCount: 1,
      totalSimilarComparisons: 1,
      matchedSimilarComparisons: 1,
      familiesByModern: {
        papilionidae: [
          {
            traditionalFamilyZh: '鳳蝶科',
            modernFamily: 'Papilionidae',
            lecturePart: 1,
            chapterId: 'gp-butterfly-lecture-1',
            page: 4,
            traits: ['體型大，後翅常有翅尾'],
          },
        ],
      },
      speciesBySci: {
        'papilio agenor agenor': [
          {
            id: 'gp-1',
            zhName: '美鳳蝶',
            formNote: '雄性',
            scientificName: 'Papilio agenor agenor',
            traditionalFamilyZh: '鳳蝶科',
            family: 'Papilionidae',
            lecturePart: 1,
            chapterId: 'gp-butterfly-lecture-1',
            page: 4,
            diagnosticBullets: ['翅底基部有紅斑'],
            similarSpecies: [
              { zhName: '藍鳳蝶', scientificName: 'Papilio protenor protenor', differenceZh: '翅底基部無紅斑' },
            ],
          },
        ],
      },
      speciesByZh: {},
      chapters: [],
    };
    expect(findHkButterflyNoteFamilies(mockGpNotes, 'Papilionidae')).toHaveLength(1);
    expect(findHkButterflyNoteAccounts(mockGpNotes, 'Papilio agenor')[0]?.zhName).toBe('美鳳蝶');

    const mockOdo: CnOdonataClassicsBundle = {
      generatedAt: '2026-12-30T00:00:00Z',
      books: [],
      totalSpeciesEntries: 1,
      uniqueSpeciesCount: 1,
      hkMatchedCount: 1,
      vnMatchedCount: 0,
      totalKeys: 1,
      accounts: [
        {
          id: 'gomphidae-leptogomphus-elegans',
          bookId: 'gomphidae',
          bookTitleZh: '《中國春蜓分類》',
          scientificName: 'Leptogomphus elegans',
          zhName: '香港纖春蜓',
          family: 'Gomphidae',
          familyZh: '春蜓科',
          genus: 'Leptogomphus',
          descriptionZh: '春蜓科纖春蜓屬特徵記述。',
          bookPage: 306,
          chapterId: 'gomphidae-ch-07',
          inHK: true,
        },
      ],
      bySci: { 'leptogomphus elegans': [0] },
      keys: [
        {
          id: 'gomphidae-key-1',
          bookId: 'gomphidae',
          bookTitleZh: '《中國春蜓分類》',
          targetRank: 'family',
          targetName: 'Gomphidae',
          titleZh: '春蜓科分屬檢索表',
          couplets: [
            {
              number: '1',
              leadA: '三角室具橫脈',
              resultA: '2',
              leadB: '三角室無橫脈',
              resultB: 'Leptogomphus',
            },
          ],
          bookPage: 60,
          chapterId: 'gomphidae-ch-02',
        },
      ],
      keysByTarget: { 'family:gomphidae': [0] },
      chapters: [],
    };
    expect(findOdonataClassicAccounts(mockOdo, 'Leptogomphus elegans')).toHaveLength(1);
    expect(findOdonataClassicKeys(mockOdo, 'family', 'Gomphidae')).toHaveLength(1);

    const mockButt: CnButterflyMonographsBundle = {
      generatedAt: '2026-12-30T00:00:00Z',
      books: [],
      totalSpeciesEntries: 1,
      uniqueSpeciesCount: 1,
      hkMatchedCount: 1,
      totalKeys: 1,
      accounts: [
        {
          id: 'huidie-curetis-acuta',
          bookId: 'huidie',
          bookTitleZh: '《中國灰蝶志》',
          scientificName: 'Curetis acuta',
          zhName: '銀灰蝶',
          family: 'Lycaenidae',
          familyZh: '灰蝶科',
          genus: 'Curetis',
          descriptionZh: '翅背面黑褐色具大塊橙紅斑。',
          hostPlantsZh: '豆科水黃皮屬植物。',
          bookPage: 88,
          chapterId: 'huidie-ch-02',
          inHK: true,
        },
      ],
      bySci: { 'curetis acuta': [0] },
      keys: [
        {
          id: 'huidie-key-1',
          bookId: 'huidie',
          bookTitleZh: '《中國灰蝶志》',
          targetRank: 'family',
          targetName: 'Lycaenidae',
          titleZh: '灰蝶科亞科檢索表',
          couplets: [
            {
              number: '1',
              leadA: '翅反面銀白色',
              resultA: '銀灰蝶亞科 Curetinae',
              leadB: '翅反面非純銀白',
              resultB: '2',
            },
          ],
          bookPage: 30,
          chapterId: 'huidie-ch-01',
        },
      ],
      keysByTarget: { 'family:lycaenidae': [0] },
      chapters: [],
    };
    expect(findButterflyMonographAccounts(mockButt, 'Curetis acuta')[0]?.hostPlantsZh).toContain('水黃皮');
    expect(findButterflyMonographKeys(mockButt, 'family', 'Lycaenidae')).toHaveLength(1);
  });
});
