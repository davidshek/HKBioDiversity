/**
 * Portable Extractor for Green Power "Butterfly Surveyor" Training Notes (2022, Lecture 1 & 2)
 *   - Reference/Butterfly surveyor 2022_Lecture 1_notes.pdf (19 pp.)
 *   - Reference/Butterfly surveyor 2022_Lecture 2_notes.pdf (21 pp.)
 *
 * Uses layout-aware 2-half + 2-subcolumn (Traits | Similar Species) geometry on landscape 842x595
 * pages so every single HK butterfly card is extracted cleanly without column bleed!
 *
 * Strictly relative paths from project root (zero hardcoded local paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const REF_DIR = path.join(PROJECT_ROOT, 'Reference');
const OUT_PATH = path.join(
  PROJECT_ROOT,
  'data-raw',
  'vault-source',
  'hk-butterfly-notes.json'
);

const LECTURE_FILES = [
  {
    part: 1,
    chapterId: 'gp-butterfly-lecture-1',
    title: '綠色力量「蝴蝶普查員」課堂訓練筆記（第一部份 · 生態、鳳蝶、斑蝶、眼蝶、環蝶、蛺蝶、珍蝶、喙蝶）',
    filePath: path.join(REF_DIR, 'Butterfly surveyor 2022_Lecture 1_notes.pdf'),
  },
  {
    part: 2,
    chapterId: 'gp-butterfly-lecture-2',
    title: '綠色力量「蝴蝶普查員」課堂訓練筆記（第二部份 · 蜆蝶、粉蝶、灰蝶、弄蝶）',
    filePath: path.join(REF_DIR, 'Butterfly surveyor 2022_Lecture 2_notes.pdf'),
  },
];

const TRADITIONAL_FAMILY_MAP = {
  鳳蝶科: 'Papilionidae',
  粉蝶科: 'Pieridae',
  斑蝶科: 'Nymphalidae',
  眼蝶科: 'Nymphalidae',
  環蝶科: 'Nymphalidae',
  蛺蝶科: 'Nymphalidae',
  珍蝶科: 'Nymphalidae',
  喙蝶科: 'Nymphalidae',
  蜆蝶科: 'Riodinidae',
  灰蝶科: 'Lycaenidae',
  弄蝶科: 'Hesperiidae',
};

function normalizeVariantChars(s) {
  return String(s || '')
    .replace(/鳯/g, '鳳')
    .replace(/綫/g, '線')
    .replace(/脉/g, '脈')
    .replace(/縁/g, '緣')
    .replace(/鈎/g, '鉤')
    .replace(/裏/g, '裡')
    .replace(/峽/g, '蛺')
    .replace(/挵/g, '弄');
}

function cleanCjkPdfText(raw) {
  let s = normalizeVariantChars(raw)
    .replace(/\u00a0/g, ' ')
    .replace(/©\s*Green\s*Power\s*[–-]\s*All\s*rights\s*reserved/gi, '')
    .replace(/\bP\.\s*\d+\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  for (let i = 0; i < 4; i++) {
    s = s
      .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2')
      .replace(/([\u4e00-\u9fff])\s+([，。、：；（）()「」])/g, '$1$2')
      .replace(/([，。、：；（）()「」])\s+([\u4e00-\u9fff])/g, '$1$2')
      .replace(/(\d)\s+(\d)/g, '$1$2')
      .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');
  }
  return s.trim();
}

function groupItemsToLines(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    let row = rows.find((r) => Math.abs(r.y - it.y) < 4.5);
    if (!row) {
      row = { y: it.y, items: [] };
      rows.push(row);
    }
    row.items.push(it);
  }
  rows.sort((a, b) => b.y - a.y);
  return rows
    .map((r) => {
      r.items.sort((a, b) => a.x - b.x);
      return {
        y: r.y,
        minX: r.items[0].x,
        text: cleanCjkPdfText(r.items.map((x) => x.str).join(' ')),
      };
    })
    .filter((l) => l.text.length > 0);
}

/**
 * Build Chinese butterfly name -> official scientific name lookup from HK Insects + HKBIH + TW Butterflies + CN Monographs.
 */
async function buildHkButterflyLookup() {
  const zhToSci = new Map();
  const addEntry = (zh, sci, family) => {
    if (!zh || !sci) return;
    const cleanZh = normalizeVariantChars(zh)
      .replace(/[（(][^（）()]*[）)]/g, '')
      .replace(/\s+/g, '')
      .trim();
    if (!cleanZh || cleanZh.length < 2) return;
    if (!zhToSci.has(cleanZh)) {
      zhToSci.set(cleanZh, {
        scientificName: sci.trim(),
        zhName: cleanZh,
        family: family || '',
      });
    }
  };

  // Priority 1: HK official checklists (AFCD Insects + HKBIH + Curated)
  for (const fname of ['checklist-insects.json', 'hkbih-species.json']) {
    try {
      const arr = JSON.parse(
        await fs.readFile(
          path.join(PROJECT_ROOT, 'data-raw', 'vault-source', fname),
          'utf8'
        )
      );
      for (const r of arr) {
        if (r[5] !== 'Lepidoptera') continue;
        if (r[10] && r[1]) addEntry(r[10], r[1], r[7]);
      }
    } catch {
      // ignore
    }
  }

  try {
    const curated = JSON.parse(
      await fs.readFile(
        path.join(PROJECT_ROOT, 'data-raw', 'vault-source', 'curated-bundle.json'),
        'utf8'
      )
    );
    for (const sp of curated.speciesList || []) {
      if (sp.taxonGroup === 'insects') addEntry(sp.zhName, sp.scientificName, sp.familyEn);
    }
  } catch {
    // ignore
  }

  // Priority 2: TW Butterflies + CN Monographs (also capture aliases)
  try {
    const tw = JSON.parse(
      await fs.readFile(
        path.join(PROJECT_ROOT, 'data-raw', 'vault-source', 'tw-butterflies.json'),
        'utf8'
      )
    );
    for (const acc of Object.values(tw.speciesBySci || {})) {
      addEntry(acc.zhNameTw, acc.scientificName, acc.family);
      for (const alt of acc.altNamesTw || []) {
        addEntry(alt, acc.scientificName, acc.family);
      }
    }
  } catch {
    // ignore
  }

  try {
    const butt = JSON.parse(
      await fs.readFile(
        path.join(PROJECT_ROOT, 'data-raw', 'vault-source', 'cn-butterfly-monographs.json'),
        'utf8'
      )
    );
    for (const acc of butt.accounts || []) {
      addEntry(acc.zhName, acc.scientificName, acc.family);
    }
  } catch {
    // ignore
  }

  return zhToSci;
}

function resolveButterflySciName(rawName, zhToSci) {
  const norm = normalizeVariantChars(rawName)
    .replace(/[（(][^（）()]*[）)]/g, '')
    .replace(/\s+/g, '')
    .trim();
  if (!norm) return null;
  if (zhToSci.has(norm)) return zhToSci.get(norm);

  const variants = [
    norm.replace(/灰蝶$/, '小灰蝶'),
    norm.replace(/小灰蝶$/, '灰蝶'),
    norm.replace(/眼蝶$/, '蛇目蝶'),
    norm.replace(/弄蝶$/, '挵蝶'),
    norm.replace(/蛺蝶$/, '峽蝶'),
    norm.replace(/淡/, '淺'),
    norm.replace(/淺/, '淡'),
    norm.replace(/藍/, '青'),
    norm.replace(/青/, '藍'),
  ];
  for (const v of variants) {
    if (zhToSci.has(v)) return zhToSci.get(v);
  }
  return null;
}

/**
 * Parse one half of a landscape page (either Left x < 421 or Right x >= 421).
 * Inside each half:
 *   - Species rows have a "辨認特徵：" anchor on the left side of the half
 *   - Similar species ("相似種：") sit on the right sub-column (~190pt to the right of the half's left edge)
 */
function parseHalfSpeciesCards(halfItems, halfOriginX, part, page, curTradFamily, curModernFamily, zhToSci) {
  // Detect split between traits sub-column and similar-species sub-column dynamically
  const simAnchors = halfItems.filter((it) => it.str.includes('相似種'));
  const simSplitX =
    simAnchors.length > 0
      ? Math.min(...simAnchors.map((a) => a.x)) - 10
      : halfOriginX + 205;

  const leftItems = halfItems.filter((it) => it.x < simSplitX);
  const rightItems = halfItems.filter((it) => it.x >= simSplitX);

  const leftLines = groupItemsToLines(leftItems);
  const rightLines = groupItemsToLines(rightItems);

  // Find every "辨認特徵：" line index in leftLines
  const traitAnchorIdxs = [];
  for (let i = 0; i < leftLines.length; i++) {
    if (leftLines[i].text.includes('辨認特徵')) {
      traitAnchorIdxs.push(i);
    }
  }
  if (traitAnchorIdxs.length === 0) return [];

  const cards = [];
  for (let k = 0; k < traitAnchorIdxs.length; k++) {
    const anchorIdx = traitAnchorIdxs[k];
    const anchorY = leftLines[anchorIdx].y;
    const prevAnchorIdx = k > 0 ? traitAnchorIdxs[k - 1] : -1;
    const nextAnchorIdx =
      k + 1 < traitAnchorIdxs.length ? traitAnchorIdxs[k + 1] : leftLines.length;

    // Heading is the line immediately above "辨認特徵：" (within ~30pt vertically)
    let rawHeading = '';
    let topY = anchorY + 22;
    if (anchorIdx > 0 && anchorIdx - 1 > prevAnchorIdx) {
      const cand = leftLines[anchorIdx - 1];
      if (cand.y - anchorY <= 36 && !/^2\.\d+/.test(cand.text)) {
        rawHeading = cand.text;
        topY = cand.y + 8;
      }
    }
    if (!rawHeading) {
      // Sometimes species name is on the same line right before "辨認特徵："
      const before = leftLines[anchorIdx].text.split('辨認特徵')[0].trim();
      if (before) rawHeading = before;
    }

    rawHeading = rawHeading
      .replace(/^.*?[：:]\s*/, '')
      .replace(/^[•\-\d.\s]+/, '')
      .trim();
    if (!rawHeading || rawHeading.length > 36) continue;

    // Bottom Y boundary for this species card is just above the NEXT species heading
    const nextHeadingIdx =
      k + 1 < traitAnchorIdxs.length ? traitAnchorIdxs[k + 1] - 1 : leftLines.length;
    const bottomY =
      nextHeadingIdx < leftLines.length ? leftLines[nextHeadingIdx].y + 8 : 0;

    // Extract base Chinese name & optional form/sex in parentheses e.g. "美鳳蝶(雌性)"
    const formMatch = rawHeading.match(/^([\u4e00-\u9fff]+)\s*[（(]([^（）()]+)[）)]$/);
    const baseZhName = formMatch
      ? formMatch[1].trim()
      : rawHeading.replace(/[（(].*$/, '').trim();
    const formNote = formMatch ? formMatch[2].trim() : '';
    if (!baseZhName || baseZhName.length < 2 || baseZhName.length > 14) continue;

    // Collect trait lines from anchorIdx down to nextHeadingIdx - 1
    const traitLines = [];
    const inlineAfter = leftLines[anchorIdx].text
      .replace(/^.*辨認特徵[：:]?\s*/, '')
      .trim();
    if (inlineAfter) traitLines.push(inlineAfter);
    for (let li = anchorIdx + 1; li < nextHeadingIdx; li++) {
      if (/^2\.\d+\s*[\u4e00-\u9fff]+科/.test(leftLines[li].text)) break;
      traitLines.push(leftLines[li].text);
    }

    const traitJoined = traitLines.join(' ').trim();
    const bullets = traitJoined
      .split(/(?:^|\s)(?=\d+\.\s*)/)
      .map((b) => b.replace(/^\d+\.\s*/, '').trim())
      .filter((b) => b.length >= 2);

    // Collect right-column Similar Species lines falling in [bottomY, topY]
    const simBandLines = rightLines
      .filter((rl) => rl.y <= topY && rl.y > bottomY)
      .map((rl) => rl.text);

    const similarSpecies = [];
    const simJoined = simBandLines
      .join('\n')
      .replace(/相似種[：:]?/g, '')
      .replace(/[•▪]/g, '\n• ')
      .trim();
    if (simJoined && !/^[-–—\s]+$/.test(simJoined)) {
      const simItems = simJoined
        .split(/\n?•\s*/)
        .map((s) => s.replace(/\n+/g, '').replace(/^[-–—\s]+/, '').trim())
        .filter((s) => s.length >= 2 && !/^[-–—]+$/.test(s));
      for (const item of simItems) {
        const sm = item.match(/^([\u4e00-\u9fff]{2,12})\s*(.*)$/);
        if (!sm) continue;
        const simZh = sm[1].trim();
        const simDiff = sm[2]
          .trim()
          .replace(/^[（(](.*)[）)]$/, '$1')
          .trim();
        const resolvedSim = resolveButterflySciName(simZh, zhToSci);
        similarSpecies.push({
          zhName: simZh,
          scientificName: resolvedSim?.scientificName || '',
          differenceZh: simDiff,
        });
      }
    }

    const resolved = resolveButterflySciName(baseZhName, zhToSci);
    cards.push({
      id: `gp-p${part}-pg${page}-${halfOriginX > 200 ? 'r' : 'l'}-${cards.length + 1}`,
      zhName: baseZhName,
      formNote,
      scientificName: resolved?.scientificName || '',
      traditionalFamilyZh: curTradFamily,
      family: resolved?.family || curModernFamily,
      lecturePart: part,
      chapterId: part === 1 ? 'gp-butterfly-lecture-1' : 'gp-butterfly-lecture-2',
      page,
      diagnosticBullets: bullets.length > 0 ? bullets : [traitJoined].filter(Boolean),
      similarSpecies,
    });
  }
  return cards;
}

async function main() {
  const zhToSci = await buildHkButterflyLookup();
  console.log(`Loaded ${zhToSci.size} HK/TW/CN butterfly Chinese->Scientific name mappings.`);

  const familiesByModern = {};
  const allAccounts = [];
  const chapters = [];

  let curTradFamily = '';
  let curModernFamily = '';

  for (const lec of LECTURE_FILES) {
    const data = new Uint8Array(await fs.readFile(lec.filePath));
    const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
    const chPages = [];

    for (let pn = 1; pn <= doc.numPages; pn++) {
      const page = await doc.getPage(pn);
      const vp = page.getViewport({ scale: 1 });
      const midX = vp.width / 2;
      const tc = await page.getTextContent();
      const rawItems = tc.items
        .map((it) => ({
          x: it.transform[4],
          y: it.transform[5],
          str: String(it.str || ''),
        }))
        .filter((it) => it.str.trim());

      const leftHalf = rawItems.filter((it) => it.x < midX);
      const rightHalf = rawItems.filter((it) => it.x >= midX);

      // Process left half then right half in natural reading order
      const readableParts = [];
      for (const [halfIdx, halfItems] of [
        [0, leftHalf],
        [1, rightHalf],
      ]) {
        const lines = groupItemsToLines(halfItems);
        const halfText = lines.map((l) => l.text).join('\n');
        if (halfText) readableParts.push(halfText);

        // Detect family section header e.g. "2.1 鳳蝶科"
        const famMatches = [
          ...halfText.matchAll(/2\.(\d{1,2})\s*([\u4e00-\u9fff]{2,5}科)/g),
        ];
        for (const fm of famMatches) {
          const tradFam = fm[2];
          const modernFam = TRADITIONAL_FAMILY_MAP[tradFam];
          if (!modernFam) continue;
          curTradFamily = tradFam;
          curModernFamily = modernFam;

          const afterIdx = fm.index + fm[0].length;
          const tail = halfText.slice(afterIdx);
          const stopIdx = tail.search(/辨認特徵|2\.\d+\s*[\u4e00-\u9fff]+科/);
          const famBody = (stopIdx > 0 ? tail.slice(0, stopIdx) : tail).trim();
          const traits = famBody
            .split(/[•▪]\s*/)
            .map((t) => t.replace(/\n+/g, ' ').trim())
            .filter((t) => t.length >= 4 && !/^[A-Za-z0-9\s.-]+$/.test(t))
            .map((t) =>
              t
                .replace(/\s+[\u4e00-\u9fff]{2,10}(?:[（(][^（）()]+[）)])?$/, '')
                .trim()
            )
            .filter(Boolean);

          const modKey = modernFam.toLowerCase();
          if (!familiesByModern[modKey]) familiesByModern[modKey] = [];
          if (
            !familiesByModern[modKey].some(
              (x) => x.traditionalFamilyZh === tradFam
            )
          ) {
            familiesByModern[modKey].push({
              traditionalFamilyZh: tradFam,
              modernFamily: modernFam,
              lecturePart: lec.part,
              chapterId: lec.chapterId,
              page: pn,
              traits: traits.slice(0, 12),
            });
          }
        }

        const cards = parseHalfSpeciesCards(
          halfItems,
          halfIdx === 0 ? 0 : midX,
          lec.part,
          pn,
          curTradFamily,
          curModernFamily,
          zhToSci
        );
        allAccounts.push(...cards);
      }

      chPages.push({
        page: pn,
        title: `第 ${lec.part} 部份 · P.${pn}`,
        text: readableParts.join('\n\n'),
      });
    }

    chapters.push({
      id: lec.chapterId,
      bookId: 'gp-butterfly-notes',
      title: lec.title,
      startPage: 1,
      pages: chPages,
    });
  }

  const speciesBySci = {};
  const speciesByZh = {};
  let matchedSciCount = 0;
  let totalSimilarLinks = 0;
  let matchedSimilarLinks = 0;

  for (const acc of allAccounts) {
    if (acc.scientificName) {
      matchedSciCount++;
      const k = acc.scientificName.toLowerCase();
      if (!speciesBySci[k]) speciesBySci[k] = [];
      speciesBySci[k].push(acc);
    }
    const zk = normalizeVariantChars(acc.zhName);
    if (!speciesByZh[zk]) speciesByZh[zk] = [];
    speciesByZh[zk].push(acc);

    for (const sim of acc.similarSpecies) {
      totalSimilarLinks++;
      if (sim.scientificName) matchedSimilarLinks++;
    }
  }

  const bundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: '綠色力量「蝴蝶普查員」計劃課堂訓練筆記（2022 · 第一及二部份）',
    publisher: '綠色力量 Green Power',
    totalAccounts: allAccounts.length,
    uniqueSpeciesCount: Object.keys(speciesBySci).length,
    matchedAccountsCount: matchedSciCount,
    totalSimilarComparisons: totalSimilarLinks,
    matchedSimilarComparisons: matchedSimilarLinks,
    familiesByModern,
    speciesBySci,
    speciesByZh,
    chapters,
  };

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(bundle), 'utf8');
  const st = await fs.stat(OUT_PATH);
  console.log(
    `\nDONE! Wrote ${OUT_PATH} (${(st.size / 1024).toFixed(1)} KB) — ${allAccounts.length} accounts (${matchedSciCount} matched to sciName, ${Object.keys(speciesBySci).length} unique HK species), ${Object.keys(familiesByModern).length} modern families, ${matchedSimilarLinks}/${totalSimilarLinks} similar-species links matched.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
