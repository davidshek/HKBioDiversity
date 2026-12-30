/**
 * Ingests the 3 Chinese Waterbird Observation Handbooks (鳥類圖鑑繪畫學習小組, 83 pages total):
 *  1. 中国海鸟与游禽观察手册.pdf (28p)
 *  2. 中国涉禽观察手册.pdf (33p)
 *  3. 中国雁鸭观察手册.pdf (22p)
 *
 * Outputs (in gitignored data-raw/vault-source/):
 *  - cn-waterbirds-index.json
 *  - cn-waterbirds-plates.json
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const REF_DIR = path.join(PROJECT_ROOT, 'Reference');
const OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-waterbirds');
const PLATES_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-waterbirds-plates');
const OUT_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const cn2hk = OpenCC.Converter({ from: 'cn', to: 'hk' });

const VOLUMES = [
  {
    id: 'seabirds',
    titleZh: '《中國海鳥與游禽觀察手冊》',
    titleEn: 'Handbook to Sea Birds and Waterfowls of China',
    shortLabel: '海鳥與游禽 (28p)',
    pdfName: '中国海鸟与游禽观察手册.pdf (鸟类图鉴绘画学习小组) (Z-Library).pdf',
    pageCount: 28,
    plateStartPage: 7,
    defaultFamilies: ['Diomedeidae', 'Procellariidae', 'Hydrobatidae', 'Phaethontidae', 'Sulidae', 'Phalacrocoracidae', 'Fregatidae', 'Pelecanidae', 'Podicipedidae', 'Gaviidae', 'Alcidae', 'Stercorariidae', 'Laridae'],
  },
  {
    id: 'waders',
    titleZh: '《中國涉禽觀察手冊》',
    titleEn: 'Handbook to Wading Birds of China',
    shortLabel: '涉禽 (33p)',
    pdfName: '中国涉禽观察手册.pdf',
    pageCount: 33,
    plateStartPage: 7,
    defaultFamilies: ['Phoenicopteridae', 'Ciconiidae', 'Threskiornithidae', 'Ardeidae', 'Gruidae', 'Rallidae', 'Otididae', 'Recurvirostridae', 'Haematopodidae', 'Charadriidae', 'Scolopacidae', 'Jacanidae', 'Rostratulidae', 'Glareolidae', 'Burhinidae'],
  },
  {
    id: 'waterfowl',
    titleZh: '《中國雁鴨觀察手冊》',
    titleEn: 'Handbook to Anseriformes of China',
    shortLabel: '雁鴨 (22p)',
    pdfName: '中国雁鸭观察手册.pdf',
    pageCount: 22,
    plateStartPage: 5,
    defaultFamilies: ['Anatidae'],
  },
];

function fixBirdTerms(text) {
  return cn2hk(text)
    .replace(/鷿鷈/g, '鷿鷈')
    .replace(/䴉/g, '䴉')
    .replace(/鷗/g, '鷗')
    .replace(/鶴/g, '鶴')
    .replace(/鷸/g, '鷸')
    .replace(/鴴/g, '鴴')
    .replace(/鸌/g, '鸌')
    .replace(/鸕鶿/g, '鸕鶿')
    .replace(/鵜鶘/g, '鵜鶘');
}

async function loadBirdLexicon() {
  const bySci = new Map();
  const byZh = new Map();
  const hkSciSet = new Set();

  // 1. HK chordata + eBird HK
  try {
    const chordata = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'checklist-chordata.json'), 'utf8')
    );
    for (const sp of chordata.species || chordata || []) {
      if (sp.className !== 'Aves' || !sp.scientificName) continue;
      const sci = sp.scientificName.trim();
      const key = sci.toLowerCase();
      hkSciSet.add(key);
      const entry = {
        scientificName: sci,
        zhName: sp.zhName || '',
        enName: sp.enName || '',
        family: sp.family || '',
        familyZh: sp.familyZh || '',
        inHK: true,
      };
      bySci.set(key, entry);
      if (entry.zhName.length >= 2) {
        byZh.set(entry.zhName, entry);
      }
    }
  } catch {}

  try {
    const ebird = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'ebird-hk.json'), 'utf8')
    );
    for (const t of ebird.taxa || []) {
      if (!t.s) continue;
      const sci = t.s.trim();
      const key = sci.toLowerCase();
      hkSciSet.add(key);
      if (!bySci.has(key)) {
        const entry = {
          scientificName: sci,
          zhName: t.z || t.e || sci,
          enName: t.e || '',
          family: t.f || '',
          familyZh: t.fz || '',
          inHK: true,
        };
        bySci.set(key, entry);
        if (entry.zhName.length >= 2) byZh.set(entry.zhName, entry);
      }
    }
  } catch {}

  // 2. Chinese Bird Handbooks (#12 + #13) for Simplified & HK Traditional names
  try {
    const cnBirds = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'cn-birds-index.json'), 'utf8')
    );
    for (const sp of cnBirds.cnSpecies || []) {
      if (!sp.scientificName) continue;
      const sci = sp.scientificName.trim();
      const key = sci.toLowerCase();
      const existing = bySci.get(key);
      const entry = existing || {
        scientificName: sci,
        zhName: sp.zhName || sci,
        enName: sp.enName || '',
        family: sp.family || '',
        familyZh: sp.familyZh || '',
        inHK: hkSciSet.has(key) || Boolean(sp.inHK),
      };
      if (!entry.family && sp.family) entry.family = sp.family;
      if (!entry.familyZh && sp.familyZh) entry.familyZh = sp.familyZh;
      bySci.set(key, entry);
      if (
        sp.zhName &&
        sp.zhName.length >= 2 &&
        sp.zhName.length <= 7 &&
        /^[\u4e00-\u9fff]+$/.test(sp.zhName) &&
        !['東方', '西方', '北方', '南方', '普通', '中華', '白頭', '黑頭'].includes(sp.zhName) &&
        !/(的|則|發現|靜止|棲息|活動|樹林|濕地)/.test(sp.zhName)
      ) {
        byZh.set(sp.zhName, entry);
        byZh.set(cn2hk(sp.zhName), entry);
      }
    }
    for (const sp of cnBirds.hkscSpecies || []) {
      if (!sp.scientificName) continue;
      const sci = sp.scientificName.trim();
      const key = sci.toLowerCase();
      const existing = bySci.get(key);
      if (
        existing &&
        sp.zhName &&
        sp.zhName.length >= 2 &&
        sp.zhName.length <= 7 &&
        /^[\u4e00-\u9fff]+$/.test(sp.zhName) &&
        !['東方', '西方', '北方', '南方', '普通', '中華', '白頭', '黑頭'].includes(sp.zhName)
      ) {
        byZh.set(sp.zhName, existing);
        byZh.set(cn2hk(sp.zhName), existing);
      }
    }
  } catch {}

  // Also precompute spaceless scientific name index to catch OCR joins like "Dendrocygnajavanica"
  const bySciCompact = new Map();
  for (const [k, entry] of bySci.entries()) {
    const compact = k.replace(/\s+/g, '');
    if (compact.length >= 8) bySciCompact.set(compact, entry);
  }

  return { bySci, bySciCompact, byZh };
}

async function extractNativePdfText(pdfPath) {
  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const data = new Uint8Array(await fs.readFile(pdfPath));
    const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
    const map = new Map();
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const s = tc.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
      if (s.length > 20) map.set(p, s);
    }
    return map;
  } catch {
    return new Map();
  }
}

async function loadOcrPagesForVolume(volId) {
  const files = (await fs.readdir(OCR_DIR))
    .filter((f) => f.startsWith(`${volId}-c`) && f.endsWith('.json'))
    .sort();
  const pageMap = new Map();
  for (const f of files) {
    const parsed = JSON.parse(await fs.readFile(path.join(OCR_DIR, f), 'utf8'));
    for (const pg of parsed.pages || []) {
      pageMap.set(pg.page, pg.text || '');
    }
  }
  return pageMap;
}

function matchBirdsOnPage(rawCombined, hkText, lexicon, allowedFamilies) {
  const matchedBySci = new Map();
  const allowedSet = new Set(allowedFamilies.map((f) => f.toLowerCase()));

  // 1. Direct scientific name matches (normal or spaceless OCR join)
  const sciTokens = rawCombined.match(/[A-Z][a-z]{2,20}\s*[a-z]{3,22}/g) || [];
  for (const tok of sciTokens) {
    const clean = tok.replace(/\s+/g, ' ').trim().toLowerCase();
    const compact = clean.replace(/\s+/g, '');
    const hit = lexicon.bySci.get(clean) || lexicon.bySciCompact.get(compact);
    if (hit) {
      matchedBySci.set(hit.scientificName.toLowerCase(), hit);
    }
  }

  // 2. Chinese bird name matches (preferring birds in volume's target families to avoid false substring hits)
  const searchable = `${rawCombined}\n${hkText}`;
  for (const [zh, entry] of lexicon.byZh.entries()) {
    if (zh.length < 2) continue;
    // Skip ultra-generic 2-char names unless family matches volume
    if (zh.length === 2 && entry.family && !allowedSet.has(entry.family.toLowerCase())) {
      continue;
    }
    if (entry.family && !allowedSet.has(entry.family.toLowerCase())) {
      continue;
    }
    if (searchable.includes(zh)) {
      matchedBySci.set(entry.scientificName.toLowerCase(), entry);
    }
  }

  return Array.from(matchedBySci.values()).sort((a, b) =>
    a.scientificName.localeCompare(b.scientificName)
  );
}

async function main() {
  const lexicon = await loadBirdLexicon();
  console.log(
    `Loaded bird lexicon: ${lexicon.bySci.size} sci names, ${lexicon.byZh.size} zh names`
  );

  const allPages = [];
  const platesById = {};
  const bySci = {};
  const byFamily = {};
  const chapters = [];
  const matchedSpeciesSet = new Set();
  const hkMatchedSpeciesSet = new Set();

  for (const vol of VOLUMES) {
    const ocrMap = await loadOcrPagesForVolume(vol.id);
    const nativeMap =
      vol.id === 'seabirds'
        ? new Map()
        : await extractNativePdfText(path.join(REF_DIR, vol.pdfName));

    const chapterPages = [];
    const volSpeciesMap = new Map();

    for (let p = 1; p <= vol.pageCount; p++) {
      const plateId = `${vol.id}-p${String(p).padStart(2, '0')}`;
      const ocrRaw = ocrMap.get(p) || '';
      const nativeRaw = nativeMap.get(p) || '';
      const combinedRaw = [nativeRaw, ocrRaw].filter(Boolean).join('\n');
      const textZh = fixBirdTerms(combinedRaw)
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      // Only associate species on actual identification/index pages (skip cover/copyright/artist intro pages)
      const isIntroPage = p <= 4;
      const matches = isIntroPage
        ? []
        : matchBirdsOnPage(combinedRaw, textZh, lexicon, vol.defaultFamilies);

      const families = Array.from(
        new Set(matches.map((m) => m.family).filter(Boolean))
      );

      const isCleanBirdZh = (z) =>
        Boolean(z) &&
        z.length >= 2 &&
        z.length <= 7 &&
        /^[\u4e00-\u9fff]+$/.test(z) &&
        !/(的|則|發現|靜止|棲息|活動|樹林|濕地)/.test(z);

      const compactMatches = matches.map((m) => ({
        scientificName: m.scientificName,
        zhName: isCleanBirdZh(m.zhName) ? m.zhName : (m.enName || m.scientificName),
        family: m.family,
        inHK: m.inHK,
      }));

      let titleZh = `${vol.titleZh} 第 ${p} 頁`;
      if (p === 1) titleZh = `${vol.titleZh} 封面`;
      else if (textZh.includes('版權聲明') || textZh.includes('版权声明'))
        titleZh = '版權聲明與使用說明';
      else if (textZh.includes('羽區基本結構') || textZh.includes('初級飛羽'))
        titleZh = '羽區基本結構與標註說明';
      else if (textZh.includes('中英文名稱對照表'))
        titleZh = '中英文名稱對照表';
      else if (compactMatches.length > 0) {
        const preview = compactMatches
          .slice(0, 4)
          .map((m) => m.zhName)
          .join('・');
        titleZh =
          compactMatches.length > 4
            ? `${preview} 等 ${compactMatches.length} 種對比圖版`
            : `${preview} 辨識圖版`;
      }

      for (const m of compactMatches) {
        const k = m.scientificName.toLowerCase();
        matchedSpeciesSet.add(k);
        if (!volSpeciesMap.has(k)) {
          volSpeciesMap.set(k, { k, s: m.scientificName, z: m.zhName, g: m.family });
        }
        if (m.inHK) hkMatchedSpeciesSet.add(k);
        if (!bySci[k]) bySci[k] = [];
        if (!bySci[k].includes(plateId)) bySci[k].push(plateId);
        if (m.family) {
          const fk = m.family.toLowerCase();
          if (!byFamily[fk]) byFamily[fk] = [];
          if (!byFamily[fk].includes(plateId)) byFamily[fk].push(plateId);
        }
      }

      allPages.push({
        id: plateId,
        volumeId: vol.id,
        volumeZh: vol.titleZh,
        page: p,
        titleZh,
        ocrTextZh: textZh.slice(0, 2400),
        speciesMatches: compactMatches,
        families,
      });

      // Read compressed plate JPEG
      const jpgPath = path.join(PLATES_DIR, `${plateId}.jpg`);
      const jpgBuf = await fs.readFile(jpgPath);
      platesById[plateId] = `data:image/jpeg;base64,${jpgBuf.toString('base64')}`;

      chapterPages.push({
        p,
        text: `${titleZh}\n${textZh}`,
        mentions: compactMatches.map((m) => ({
          k: m.scientificName.toLowerCase(),
          s: m.scientificName,
          z: m.zhName,
          t: Array.from(new Set([m.zhName, m.scientificName].filter(Boolean))),
        })),
      });
    }

    const mentionedSpecies = Array.from(volSpeciesMap.values());
    chapters.push({
      id: `waterbirds-${vol.id}`,
      issueNum: VOLUMES.indexOf(vol) + 1,
      issueLabel: vol.shortLabel,
      dateLabel: `鳥類圖鑑繪畫學習小組 · ${mentionedSpecies.length} 種配對`,
      filename: vol.pdfName,
      highlightTitle: `${vol.titleZh}（全 ${vol.pageCount} 頁辨識對比圖冊）`,
      pageCount: vol.pageCount,
      mentionedSpeciesCount: mentionedSpecies.length,
      mentionedSpecies,
      pages: chapterPages,
    });
  }

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: '《中國水鳥觀察手冊三部曲》（海鳥與游禽・涉禽・雁鴨）',
    authors: '鳥類圖鑑繪畫學習小組',
    totalVolumes: VOLUMES.length,
    totalPlates: allPages.length,
    totalMatchedSpecies: matchedSpeciesSet.size,
    hkMatchedSpeciesCount: hkMatchedSpeciesSet.size,
    volumes: VOLUMES.map((v) => ({
      id: v.id,
      titleZh: v.titleZh,
      titleEn: v.titleEn,
      shortLabel: v.shortLabel,
      pageCount: v.pageCount,
    })),
    pages: allPages,
    bySci,
    byFamily,
    chapters,
  };

  const platesBundle = {
    generatedAt: new Date().toISOString(),
    totalPlates: Object.keys(platesById).length,
    platesById,
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(
    path.join(OUT_DIR, 'cn-waterbirds-index.json'),
    JSON.stringify(indexBundle),
    'utf8'
  );
  await fs.writeFile(
    path.join(OUT_DIR, 'cn-waterbirds-plates.json'),
    JSON.stringify(platesBundle),
    'utf8'
  );

  const idxStat = await fs.stat(path.join(OUT_DIR, 'cn-waterbirds-index.json'));
  const pltStat = await fs.stat(path.join(OUT_DIR, 'cn-waterbirds-plates.json'));
  console.log('=== Waterbirds Trilogy Ingest Complete ===');
  console.log(
    JSON.stringify(
      {
        totalPlates: allPages.length,
        totalMatchedSpecies: matchedSpeciesSet.size,
        hkMatchedSpeciesCount: hkMatchedSpeciesSet.size,
        familiesMapped: Object.keys(byFamily).length,
        indexKB: (idxStat.size / 1024).toFixed(1),
        platesMB: (pltStat.size / (1024 * 1024)).toFixed(2),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
