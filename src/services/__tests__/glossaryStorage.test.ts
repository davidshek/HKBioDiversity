import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { BUILTIN_BIO_GLOSSARY } from '../../data/bioGlossary';
import {
  addCustomGlossaryTerm,
  buildGlossaryExportJson,
  buildSpiderBookGlossaryTerms,
  importAndMergeCustomGlossaryJson,
  loadCustomGlossaryTerms,
  removeCustomGlossaryTerm,
  searchBioGlossary,
} from '../glossaryStorage';
import { extractMorphologyMatrixFromTexts } from '../morphologyMatrix';
import { findHkuLarvaAccountForSpecies } from '../officialChecklist';
import type {
  HkuOdonataLarvaeIndexBundle,
  SpiderBooksIndexBundle,
} from '../../types/biodiversity';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../../..');

describe('Bilingual Natural History Glossary & Comparative Morphology Engine (v2.27.0)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('provides verified sourced bilingual CN/EN glossary terms with bidirectional search', () => {
    expect(BUILTIN_BIO_GLOSSARY.length).toBeGreaterThanOrEqual(65);
    for (const term of BUILTIN_BIO_GLOSSARY) {
      expect(term.source.trim().length).toBeGreaterThan(2);
      expect(term.en.trim().length).toBeGreaterThan(1);
      expect(term.zh.trim().length).toBeGreaterThan(1);
    }

    const labiumHits = searchBioGlossary(BUILTIN_BIO_GLOSSARY, 'labium', 'odonata');
    expect(labiumHits.some((t) => t.zh.includes('下唇面罩'))).toBe(true);

    const zhHits = searchBioGlossary(BUILTIN_BIO_GLOSSARY, '眉紋', 'birds');
    expect(zhHits.some((t) => t.en.toLowerCase().includes('supercilium'))).toBe(true);

    const cribHits = searchBioGlossary(BUILTIN_BIO_GLOSSARY, '篩器', 'spiders');
    expect(cribHits.some((t) => t.en.toLowerCase().includes('cribellum'))).toBe(true);
  });

  it('merges custom glossary terms cleanly with deduplicated JSON export/import and Spider glossary adaptation', () => {
    const afterAdd = addCustomGlossaryTerm({
      en: 'Epiproct',
      zh: '上肛板',
      category: 'odonata',
      partGroup: '稚蟲尾端',
      definitionZh: '差翅亞目稚蟲肛錐背面中央板片。',
      source: 'HKU Odonata Larvae Pictorial Guide',
    });
    expect(afterAdd).toHaveLength(1);
    expect(loadCustomGlossaryTerms()).toHaveLength(1);

    const exported = buildGlossaryExportJson(afterAdd);
    const dupMerge = importAndMergeCustomGlossaryJson(exported);
    expect(dupMerge.added).toBe(0);
    expect(dupMerge.skipped).toBe(1);

    const secondImport = importAndMergeCustomGlossaryJson(
      JSON.stringify([
        {
          en: 'Paraproct',
          zh: '側肛板',
          category: 'odonata',
          definitionZh: '肛錐兩側成對尖刺結構。',
          source: 'HKU Odonata Larvae Guide',
        },
      ])
    );
    expect(secondImport.added).toBe(1);
    expect(loadCustomGlossaryTerms()).toHaveLength(2);

    const afterRemove = removeCustomGlossaryTerm(afterAdd[0].id);
    expect(afterRemove).toHaveLength(1);

    const mockSpiderBundle = {
      glossary: [
        { term: 'Carapace', definition: 'Duplicate of builtin should be skipped' },
        { term: 'Calamistrum comb', definition: 'Row of curved bristles on metatarsus IV' },
      ],
    } as unknown as SpiderBooksIndexBundle;
    const adapted = buildSpiderBookGlossaryTerms(mockSpiderBundle);
    expect(adapted).toHaveLength(1);
    expect(adapted[0].en).toBe('Calamistrum comb');
  });

  it('extracts data-driven anatomical part descriptors with real verbatim snippets and zero fabricated counts', () => {
    const birdMatrix = extractMorphologyMatrixFromTexts('birds', [
      {
        taxonName: 'Accipitridae',
        taxonNameZh: '鷹科',
        rank: 'family',
        sourceLabel: 'Winkler (2015)',
        text: 'Diurnal raptors with strongly hooked bill, powerful talons, and broad, rounded or slotted wings.',
      },
      {
        taxonName: 'Recurvirostridae',
        taxonNameZh: '反嘴鷸科',
        rank: 'family',
        sourceLabel: 'HKSC (2006)',
        text: '優雅涉禽，跗蹠甚長，嘴細長且明顯上翹（upcurved bill）。',
      },
    ]);

    const billPart = birdMatrix.find((p) => p.id === 'bird-bill');
    expect(billPart).toBeDefined();
    expect(billPart!.descriptors.find((d) => d.id === 'b-hooked')?.count).toBe(1);
    expect(billPart!.descriptors.find((d) => d.id === 'b-upcurved')?.count).toBe(1);
    expect(billPart!.descriptors.find((d) => d.id === 'b-serrated')?.count).toBe(0);
    expect(
      billPart!.descriptors.find((d) => d.id === 'b-hooked')?.examples[0].taxonName
    ).toBe('Accipitridae');

    const odoMatrix = extractMorphologyMatrixFromTexts('odonata', [
      {
        taxonName: 'Orthetrum glaucum',
        taxonNameZh: '黑尾灰蜻',
        rank: 'species',
        sourceLabel: 'HKU Odonata Larvae Guide',
        text: 'Spoon-shaped labium with premental setae and lateral spines on S8-S9.',
      },
    ]);
    const labiumPart = odoMatrix.find((p) => p.id === 'odo-larval-labium');
    expect(labiumPart?.descriptors.find((d) => d.id === 'ol-spoon')?.count).toBe(1);
    expect(labiumPart?.descriptors.find((d) => d.id === 'ol-setae')?.count).toBe(1);
  });

  it('matches HKU Odonata Larvae accounts by canonical name or historical synonym', () => {
    const mockHku: HkuOdonataLarvaeIndexBundle = {
      generatedAt: '2026-12-30T00:00:00Z',
      sourceTitle: 'HKU Odonata Larvae',
      sourceOrg: 'HKU SBS',
      sourceUrl: 'https://www.biosch.hku.hk/ecology/staffhp/dd/macroinvertebrates/Odonata/odonata.html',
      copyrightNotice: 'Copyright reserved',
      overviewIntroEn: 'Intro',
      gillsOverviewEn: 'Gills',
      idFeaturesGuide: ['Check labium'],
      referencesText: 'Refs',
      totalSpecies: 1,
      matchedHkCount: 1,
      totalOverviewPlates: 13,
      totalSpeciesPhotos: 5,
      overviewPlates: [],
      accounts: [
        {
          id: 'hku-odo-1',
          hkuSciName: 'Rhinocypha perforata',
          scientificName: 'Aristocypha perforata',
          zhName: '三斑鼻蟌',
          enName: 'Common Blue Jewel',
          suborder: 'Zygoptera',
          family: 'Chlorocyphidae',
          sourceUrl: 'https://www.biosch.hku.hk/',
          habitatEn: 'Forest streams',
          appearanceEn: 'Long triquetral caudal gills.',
          remarksEn: '',
          photos: [],
        },
      ],
      bySci: {
        'aristocypha perforata': 'hku-odo-1',
        'rhinocypha perforata': 'hku-odo-1',
      },
      byFamily: { chlorocyphidae: ['hku-odo-1'] },
      chapters: [],
    };

    expect(findHkuLarvaAccountForSpecies(mockHku, 'Aristocypha perforata')?.id).toBe(
      'hku-odo-1'
    );
    expect(
      findHkuLarvaAccountForSpecies(mockHku, 'Unknown sp.', ['Rhinocypha perforata'])
        ?.id
    ).toBe('hku-odo-1');
  });

  it('verifies local cleaned 1984 Odonata & Butterfly dichotomous keys have zero broken leads and Aciagrion routing', () => {
    const odoPath = path.join(
      PROJECT_ROOT,
      'data-raw',
      'vault-source',
      'cn-odonata-classics.json'
    );
    const buttPath = path.join(
      PROJECT_ROOT,
      'data-raw',
      'vault-source',
      'cn-butterfly-monographs.json'
    );
    if (!fs.existsSync(odoPath) || !fs.existsSync(buttPath)) return;

    const odo = JSON.parse(fs.readFileSync(odoPath, 'utf8'));
    const butt = JSON.parse(fs.readFileSync(buttPath, 'utf8'));

    for (const bundle of [odo, butt]) {
      for (const k of bundle.keys) {
        expect(k.couplets.length).toBeGreaterThanOrEqual(2);
        for (const c of k.couplets) {
          expect(c.leadA.trim().length).toBeGreaterThanOrEqual(3);
          expect(c.leadB.trim().length).toBeGreaterThanOrEqual(3);
          expect(/^[●•·・\.\s]+$/.test(c.leadA)).toBe(false);
          expect(/^[●•·・\.\s]+$/.test(c.leadB)).toBe(false);
        }
      }
    }

    const aciagrionKey = odo.keys.find((k: { titleZh: string }) =>
      k.titleZh.includes('狹翅蟌屬')
    );
    expect(aciagrionKey).toBeDefined();
    expect(aciagrionKey.targetRank).toBe('genus');
    expect(aciagrionKey.targetName).toBe('Aciagrion');
    expect(aciagrionKey.couplets[0].resultA).toContain('森狹翅蟌');
    expect(aciagrionKey.couplets[1].resultA).toContain('hisopa');
    expect(aciagrionKey.couplets[1].resultB).toContain('olympicum');

    const zygopteraKey = odo.keys.find((k: { titleZh: string }) =>
      k.titleZh.includes('束翅亞目分科檢索')
    );
    expect(zygopteraKey).toBeDefined();
    expect(zygopteraKey.targetRank).toBe('order');
    expect(zygopteraKey.targetName).toBe('Odonata');
  });
});
