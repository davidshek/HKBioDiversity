/**
 * Local Ingestion Script for #20–25:《臺灣蝶類誌》(Butterfly Fauna of Taiwan, Vol. I–V)
 * Authors: 徐堉峰 (Yu-Feng Hsu) et al., Forestry Bureau, Council of Agriculture, Taiwan (2018–2021)
 *
 * Reads:
 *   - Vol. 1: Reference/第一卷 鳳蝶科.pdf (native Unicode zh-Hant + EN)
 *   - Vol. 2: Reference/第二卷 粉蝶科.pdf (native Unicode zh-Hant + EN)
 *   - Vol. 3: data-raw/ocr-cache/tw-butt-v3/twv3-*.json (Apple Vision zh-Hant + EN OCR of 第三卷 弄蝶科.pdf)
 *   - Vol. 4: Reference/第四卷 灰蝶科.pdf (native Unicode zh-Hant + EN)
 *   - Vol. 5 Text: Reference/第五卷 蛺蝶科 解說篇.pdf (native Unicode zh-Hant + EN)
 *   - Vol. 5 Plates: Reference/第五卷 蛺蝶科 圖版篇.pdf (native Unicode specimen locality & host captions)
 *
 * Extracts:
 *   - Family & Genus bilingual taxonomic profiles (5 families + all Taiwan butterfly genera)
 *   - Complete species accounts (~400+ Taiwan & East Asian butterflies) with authoritative Taiwan Chinese names,
 *     larval host plants (zh-Hant + EN), Taiwan & global distributions, biology, variation, remarks, and Vol. 5
 *     specimen/reared host records.
 *   - Cross-checks Hong Kong Lepidoptera checklist to mark `inHK: true`.
 *   - Builds 6 Literature chapters (Vol. 1–5 text + Vol. 5 specimen plate index) with bidirectional species links.
 *   - Writes plaintext bundle to gitignored `data-raw/vault-source/tw-butterflies.json`.
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const REF_DIR = path.join(PROJECT_ROOT, 'Reference');
const V3_OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'tw-butt-v3');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const VOLUMES = [
  {
    vol: 1,
    family: 'Papilionidae',
    familyZh: '鳳蝶科',
    pdf: '第一卷 鳳蝶科.pdf',
    chapterId: 'twbutt-vol1-papilionidae',
    label: '第一卷 鳳蝶科 Papilionidae',
    year: '2018',
    mode: 'pdfjs',
    textStartPage: 16,
  },
  {
    vol: 2,
    family: 'Pieridae',
    familyZh: '粉蝶科',
    pdf: '第二卷 粉蝶科.pdf',
    chapterId: 'twbutt-vol2-pieridae',
    label: '第二卷 粉蝶科 Pieridae',
    year: '2018',
    mode: 'pdfjs',
    textStartPage: 16,
  },
  {
    vol: 3,
    family: 'Hesperiidae',
    familyZh: '弄蝶科',
    pdf: '第三卷 弄蝶科.pdf',
    chapterId: 'twbutt-vol3-hesperiidae',
    label: '第三卷 弄蝶科 Hesperiidae',
    year: '2019',
    mode: 'ocr_v3',
    textStartPage: 15,
  },
  {
    vol: 4,
    family: 'Lycaenidae',
    familyZh: '灰蝶科',
    pdf: '第四卷 灰蝶科.pdf',
    chapterId: 'twbutt-vol4-lycaenidae',
    label: '第四卷 灰蝶科 Lycaenidae',
    year: '2020',
    mode: 'pdfjs',
    textStartPage: 18,
  },
  {
    vol: 5,
    family: 'Nymphalidae',
    familyZh: '蛺蝶科',
    pdf: '第五卷 蛺蝶科 解說篇.pdf',
    chapterId: 'twbutt-vol5-nymphalidae',
    label: '第五卷 蛺蝶科 Nymphalidae（解說篇）',
    year: '2021',
    mode: 'pdfjs',
    textStartPage: 22,
  },
];

const VOL5_PLATES_PDF = '第五卷 蛺蝶科 圖版篇.pdf';

function cleanCjkSpacing(raw) {
  if (!raw) return '';
  let s = String(raw);
  // PDF text layers in Taiwan Fauna often insert spaces between CJK characters ("寄 主 植 物：")
  s = s.replace(/([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])\s+(?=[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])/g, '$1');
  s = s.replace(/([\u4e00-\u9fff])\s+([，。、；：！？（）「」『』])/g, '$1$2');
  s = s.replace(/([，。、；：！？（（「『])\s+([\u4e00-\u9fff])/g, '$1$2');
  s = s.replace(/\s{2,}/g, ' ').trim();
  return s;
}

function normBinomial(sci) {
  const parts = String(sci || '')
    .replace(/[()[\],.]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => /^[A-Za-z-]+$/.test(w));
  if (parts.length < 2) return '';
  return `${parts[0][0].toUpperCase()}${parts[0].slice(1).toLowerCase()} ${parts[1].toLowerCase()}`;
}

function buildHkButterflySet() {
  const hkSet = new Set();
  const insPath = path.join(VAULT_SRC_DIR, 'checklist-insects.json');
  if (fs.existsSync(insPath)) {
    const rows = JSON.parse(fs.readFileSync(insPath, 'utf8'));
    for (const r of rows) {
      if (r[5] === 'Lepidoptera') {
        const bin = normBinomial(r[1]);
        if (bin) hkSet.add(bin.toLowerCase());
      }
    }
  }
  const hkbihPath = path.join(VAULT_SRC_DIR, 'hkbih-species.json');
  if (fs.existsSync(hkbihPath)) {
    const d = JSON.parse(fs.readFileSync(hkbihPath, 'utf8'));
    for (const r of d.species || []) {
      const bin = normBinomial(r[1]);
      if (bin) hkSet.add(bin.toLowerCase());
    }
  }
  return hkSet;
}

async function extractPdfPagesNative(pdfFilename, startPage = 1) {
  const fullPath = path.join(REF_DIR, pdfFilename);
  const data = new Uint8Array(fs.readFileSync(fullPath));
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  const pages = [];
  for (let pn = startPage; pn <= doc.numPages; pn++) {
    const p = await doc.getPage(pn);
    const tc = await p.getTextContent();
    const rawText = tc.items.map((it) => it.str || '').join(' ');
    const text = cleanCjkSpacing(rawText);
    if (text.length > 0) {
      pages.push({ page: pn, text });
    }
  }
  return { totalPages: doc.numPages, pages };
}

function loadVol3OcrPages() {
  const files = fs
    .readdirSync(V3_OCR_DIR)
    .filter((f) => f.startsWith('twv3-') && f.endsWith('.json'))
    .sort();
  const pages = [];
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(V3_OCR_DIR, f), 'utf8'));
    for (const p of j.pages || []) {
      const text = cleanCjkSpacing((p.text || '').replace(/\n+/g, '\n'));
      if (text.length > 10) {
        pages.push({ page: p.page, text });
      }
    }
  }
  pages.sort((a, b) => a.page - b.page);
  return { totalPages: 381, pages };
}

/**
 * Parse a single volume's continuous text stream into Family profile, Genus profiles, and Species accounts.
 */
function parseVolumeData(volMeta, pages, hkSet) {
  // Strip pure specimen PLATE / genitalia caption pages at the end of Vols 1-4
  const prosePages = [];
  for (const pg of pages) {
    const head = pg.text.slice(0, 120);
    // Stop when reaching References / Literature Cited / Index at back of volume
    if (/^(?:\d+\s+)?(?:LITERATURE CITED|REFERENCES|參考文獻|中文索引|INDEX)\b/i.test(head) && pg.page > 80) {
      break;
    }
    // Skip pure plate-only pages (short caption < 120 chars with PLATE)
    if (pg.text.length < 140 && /\bPLATE\s+\d+\b/.test(pg.text)) continue;
    prosePages.push(pg);
  }

  // Track character offsets -> page number so every matched entity gets its exact page!
  const chunks = [];
  const pageMarkers = [];
  let offset = 0;
  for (const pg of prosePages) {
    pageMarkers.push({ offset, page: pg.page });
    // Strip running page header like "24 PAPILIONIDAE 鳳蝶科 BYASA 麝鳳蝶屬" at start of page
    const cleanedPg = pg.text
      .replace(/^\d{1,3}\s+(?:[A-Z]{3,20}\s+[\u4e00-\u9fff]{1,8}[科屬]\s*){1,2}/, '')
      .trim();
    const piece = cleanedPg + '\n';
    chunks.push(piece);
    offset += piece.length;
  }
  const fullStream = chunks.join('');

  function pageAtOffset(pos) {
    let lo = 0;
    let hi = pageMarkers.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (pageMarkers[mid].offset <= pos) lo = mid + 1;
      else hi = mid - 1;
    }
    return pageMarkers[Math.max(0, hi)]?.page || volMeta.textStartPage;
  }

  // 1) Extract Family intro
  let familyProfile = null;
  const famM = fullStream.match(
    new RegExp(`(?:Family\\s+)?${volMeta.family.toUpperCase()}[\\s\\S]{0,1800}?(?=Subfamily|Tribe|Genus\\s+[A-Z]|$)`, 'i')
  );
  if (famM) {
    const rawFam = famM[0].trim();
    const zhStart = rawFam.search(/[\u4e00-\u9fff]{4,}/);
    const enPart = zhStart > 20 ? rawFam.slice(0, zhStart).trim() : rawFam.slice(0, 800);
    const zhPart = zhStart >= 0 ? rawFam.slice(zhStart).trim() : '';
    familyProfile = {
      rank: 'family',
      name: volMeta.family,
      zhName: volMeta.familyZh,
      volume: volMeta.vol,
      family: volMeta.family,
      familyZh: volMeta.familyZh,
      ...(zhPart ? { descriptionZh: zhPart.slice(0, 900) } : {}),
      ...(enPart ? { descriptionEn: enPart.slice(0, 900) } : {}),
      bookPage: Math.max(1, pageAtOffset(famM.index) - 16),
      chapterId: volMeta.chapterId,
    };
  }

  // 2) Extract Genus profiles (`Genus <NAME> <Author> ... Type species: ...`)
  const genera = [];
  const genusRe =
    /\bGenus\s+([A-Z]{3,22})\s+([^\n]{0,80}?)(?=Type\s+species|描述|診斷|特徵|Diagnosis|\n)/g;
  const genusMatches = [];
  let gm;
  while ((gm = genusRe.exec(fullStream)) !== null) {
    const gRaw = gm[1];
    const gCanon = gRaw[0] + gRaw.slice(1).toLowerCase();
    genusMatches.push({ pos: gm.index, genus: gCanon, head: gm[0] });
  }

  // Collect genus zhName from running headers (`BYASA 麝鳳蝶屬`) across all pages
  const genusZhByLower = new Map();
  for (const pg of prosePages) {
    const hm = pg.text.match(/\b([A-Z]{3,22})\s+([\u4e00-\u9fff]{1,8}屬)\b/);
    if (hm) {
      genusZhByLower.set(hm[1].toLowerCase(), hm[2]);
    }
  }

  for (let i = 0; i < genusMatches.length; i++) {
    const cur = genusMatches[i];
    const nextPos = i + 1 < genusMatches.length ? genusMatches[i + 1].pos : fullStream.length;
    const slice = fullStream.slice(cur.pos, Math.min(nextPos, cur.pos + 2200));
    const tsM = slice.match(/Type\s+species\s*[:：]\s*([^.;\n]{4,100})/i);
    // Stop before first species account inside this genus
    const spBreak = slice.search(new RegExp(`\\b${cur.genus}\\s+[a-z]{3,20}\\s*[(\\[（A-Z][^\\n]{0,40}[（(][\\u4e00-\\u9fff]{2,12}`));
    const gBlock = spBreak > 40 ? slice.slice(0, spBreak) : slice.slice(0, 1200);
    const zhIdx = gBlock.search(/[\u4e00-\u9fff]{6,}/);
    const descEn = (zhIdx > 40 ? gBlock.slice(0, zhIdx) : gBlock).slice(0, 650).trim();
    const descZh = zhIdx >= 0 ? gBlock.slice(zhIdx).slice(0, 700).trim() : '';
    const gZh = genusZhByLower.get(cur.genus.toLowerCase()) || `${cur.genus} 屬`;
    genera.push({
      rank: 'genus',
      name: cur.genus,
      zhName: gZh,
      volume: volMeta.vol,
      family: volMeta.family,
      familyZh: volMeta.familyZh,
      ...(tsM ? { typeSpecies: tsM[1].trim() } : {}),
      ...(descZh ? { descriptionZh: descZh } : {}),
      ...(descEn ? { descriptionEn: descEn } : {}),
      bookPage: Math.max(1, pageAtOffset(cur.pos) - 16),
      chapterId: volMeta.chapterId,
    });
  }

  // 3) Extract Species accounts: `<Genus> [(Subgenus)] <epithet> [(Author, [Year])] (<TaiwanName>[/<Alt>...])`
  // Handles optional subgenus (e.g. Papilio (Menelaides) polytes), spaces inside parentheses, diacritics, and fullwidth （）［］
  const speciesRe =
    /(?:^|[\n。.\s])([A-Z][a-z]{2,20})(?:\s*[（(]\s*[A-Z][a-z]{2,20}\s*[）)])?\s+([a-z]{3,22})\s+([(\[（]?\s*[A-ZÀ-ÖØ-öø-ÿ][^\n()（）]{1,65}?\d{4}\s*[\]］）)]*(?:\s*[)）])?)\s*[（(]\s*([\u4e00-\u9fff／/、·\s]{2,55}?)\s*[）)]/g;

  const spHits = [];
  let sm;
  while ((sm = speciesRe.exec(fullStream)) !== null) {
    const genus = sm[1];
    const epithet = sm[2];
    const zhGroup = sm[4].trim();
    // Filter out non-butterfly plant/author citations or figure captions
    if (/^(?:Genus|Family|Subfamily|Tribe|Type|Plate|Figure|Fig|Distribution|Biology|Larval|Global|Male|Female|Adult|Description)$/i.test(genus)) {
      continue;
    }
    if (!/[蝶弄灰粉鳳蛺眼斑環蜆珍喙絹]/.test(zhGroup)) continue;
    spHits.push({
      pos: sm.index,
      bodyStart: sm.index + sm[0].length,
      sci: `${genus} ${epithet}`,
      genus,
      authority: sm[3].trim(),
      zhGroup,
    });
  }

  const speciesList = [];
  const seenInVol = new Set();

  for (let i = 0; i < spHits.length; i++) {
    const h = spHits[i];
    const nextPos = i + 1 < spHits.length ? spHits[i + 1].pos : fullStream.length;
    const body = fullStream.slice(h.bodyStart, Math.min(nextPos, h.bodyStart + 16000));

    // Confirm this is a real species account (not a passing synonym/citation):
    // must contain Distribution / 臺灣分布 / 寄主植物 / Description / 生物學
    if (!/(?:臺灣分布|臺灣分佈|世界分布|寄主植物|生物學|Larval\s+Host|Distribution\s+in\s+Taiwan|Biology\.)/i.test(body)) {
      continue;
    }

    const sciKey = h.sci.toLowerCase();
    if (seenInVol.has(sciKey)) continue;
    seenInVol.add(sciKey);

    const names = h.zhGroup
      .split(/[／/、]+/)
      .map((x) => x.trim())
      .filter((x) => x.length >= 2);
    const zhNameTw = names[0] || h.zhGroup;
    const altNamesTw = names.slice(1);

    const extractZhField = (labelPattern, stopPattern) => {
      const re = new RegExp(`(?:${labelPattern})[：:]\\s*([\\s\\S]*?)(?=(?:${stopPattern})[：:]|Genus\\s+[A-Z]|\\n[A-Z][a-z]+\\s+[a-z]+\\s+[(\\[]?[A-Z]|$)`);
      const m = body.match(re);
      return m ? m[1].replace(/\s+/g, ' ').trim() : '';
    };

    const stopAll = '世界分[布佈]|臺灣分[布佈]|台灣分[布佈]|寄主植物|幼蟲寄主|生物學|變異|註記|備註|雄交尾器|雌交尾器|描述';
    const globalDistZh = extractZhField('世界分[布佈]', stopAll).slice(0, 450);
    const taiwanDistZh = extractZhField('臺[灣湾]分[布佈]|台灣分[布佈]', stopAll).slice(0, 450);
    const hostPlantsZh = extractZhField('寄主植物|幼蟲寄主', stopAll).slice(0, 600);
    const biologyZh = extractZhField('生物學', stopAll).slice(0, 600);
    const variationZh = extractZhField('變異', stopAll).slice(0, 400);
    const remarksZh = extractZhField('註記|備註', stopAll).slice(0, 500);

    const hostEnM = body.match(/Larval\s+Host\s+plant\(s\)\.\s*([\s\S]*?)(?=Biology\.|Remarks\.|Variation\.|雄交尾器|世界分[布佈]|$)/i);
    const hostPlantsEn = hostEnM ? hostEnM[1].replace(/\s+/g, ' ').trim().slice(0, 500) : '';

    const bookPage = Math.max(1, pageAtOffset(h.pos) - 16);
    speciesList.push({
      id: `twbutt-v${volMeta.vol}-${speciesList.length + 1}`,
      scientificName: h.sci,
      authority: h.authority,
      zhNameTw,
      ...(altNamesTw.length > 0 ? { altNamesTw } : {}),
      volume: volMeta.vol,
      family: volMeta.family,
      familyZh: volMeta.familyZh,
      genus: h.genus,
      genusZh: genusZhByLower.get(h.genus.toLowerCase()) || '',
      ...(globalDistZh ? { globalDistZh } : {}),
      ...(taiwanDistZh ? { taiwanDistZh } : {}),
      ...(hostPlantsZh ? { hostPlantsZh } : {}),
      ...(hostPlantsEn ? { hostPlantsEn } : {}),
      ...(biologyZh ? { biologyZh } : {}),
      ...(variationZh ? { variationZh } : {}),
      ...(remarksZh ? { remarksZh } : {}),
      bookPage,
      chapterId: volMeta.chapterId,
      ...(hkSet.has(sciKey) ? { inHK: true } : {}),
    });
  }

  // Build concise Literature chapter for this volume (1 summary page per ~5 species so mobile stays snappy & searchable!)
  const chapPages = [];
  const PAGE_GROUP = 6;
  for (let i = 0; i < speciesList.length; i += PAGE_GROUP) {
    const slice = speciesList.slice(i, i + PAGE_GROUP);
    const lines = [];
    const mentions = [];
    for (const sp of slice) {
      const alt = sp.altNamesTw?.length ? `（別名：${sp.altNamesTw.join('／')}）` : '';
      lines.push(`【${sp.zhNameTw}${alt}】 ${sp.scientificName} ${sp.authority || ''}（P.${sp.bookPage}）`);
      if (sp.taiwanDistZh) lines.push(`臺灣分布：${sp.taiwanDistZh}`);
      if (sp.globalDistZh) lines.push(`世界分布：${sp.globalDistZh}`);
      if (sp.hostPlantsZh) lines.push(`寄主植物：${sp.hostPlantsZh}`);
      else if (sp.hostPlantsEn) lines.push(`Host plants: ${sp.hostPlantsEn}`);
      if (sp.biologyZh) lines.push(`生物學：${sp.biologyZh}`);
      if (sp.remarksZh) lines.push(`註記：${sp.remarksZh}`);
      lines.push('');
      mentions.push({
        k: sp.scientificName.toLowerCase(),
        s: sp.scientificName,
        z: sp.zhNameTw,
        t: [sp.scientificName, sp.zhNameTw],
      });
    }
    chapPages.push({
      p: slice[0].bookPage || i + 1,
      text: lines.join('\n').trim(),
      mentions,
    });
  }

  const chapter = {
    id: volMeta.chapterId,
    issueNumber: volMeta.vol,
    issueLabel: volMeta.label,
    dateLabel: `${volMeta.year} · ${speciesList.length} 種`,
    filename: volMeta.pdf,
    highlightTitle: `《臺灣蝶類誌》${volMeta.label}（徐堉峰等著 · 共收錄 ${speciesList.length} 種）`,
    pageCount: chapPages.length,
    mentionedSpeciesCount: speciesList.length,
    mentionedSpecies: speciesList.map((s) => ({
      k: s.scientificName.toLowerCase(),
      s: s.scientificName,
      z: s.zhNameTw,
    })),
    pages: chapPages,
  };

  return { familyProfile, genera, speciesList, chapter };
}

/**
 * Parse Vol. 5 Plates (`第五卷 蛺蝶科 圖版篇.pdf`) specimen locality & reared host-plant index
 */
async function parseVol5PlateCaptions(speciesBySci) {
  const { pages } = await extractPdfPagesNative(VOL5_PLATES_PDF, 10);
  const captionPages = pages.filter((p) => /\d+\.\s+[A-Z][a-z]+\s+[a-z]+/.test(p.text));
  const matchedRecords = new Map(); // sciLower -> string[]

  const capRe =
    /(\d{1,4})\.\s+([A-Z][a-z]{2,20})\s+([a-z]{3,22})(?:\s+[a-z]{3,22})?\s+(?:\([^)]+\)|[A-Z][A-Za-z.\s,&'’-]{2,40}\d{4})\s+([\u4e00-\u9fff]{2,12})\s*([♂♀][^]*?)(?=\d{1,4}\.\s+[A-Z][a-z]+\s+[a-z]+|$)/g;

  const litPages = [];
  for (const pg of captionPages) {
    const pageMentions = [];
    let cm;
    capRe.lastIndex = 0;
    while ((cm = capRe.exec(pg.text)) !== null) {
      const bin = `${cm[2]} ${cm[3]}`;
      const key = bin.toLowerCase();
      const zh = cm[4].trim();
      const detail = cm[5].replace(/\s+/g, ' ').trim().slice(0, 180);
      if (!matchedRecords.has(key)) matchedRecords.set(key, []);
      if (matchedRecords.get(key).length < 3) {
        matchedRecords.get(key).push(`${zh} ${detail}`);
      }
      if (!pageMentions.some((m) => m.k === key)) {
        pageMentions.push({ k: key, s: bin, z: zh, t: [bin, zh] });
      }
    }
    if (pageMentions.length > 0) {
      litPages.push({
        p: pg.page,
        text: pg.text.slice(0, 2600),
        mentions: pageMentions,
      });
    }
  }

  let attachedCount = 0;
  for (const [sciKey, recs] of matchedRecords.entries()) {
    const sp = speciesBySci.get(sciKey);
    if (sp) {
      sp.specimenRecordsZh = recs.join('；').slice(0, 420);
      attachedCount++;
    }
  }

  const mMap = new Map();
  for (const pg of litPages) {
    for (const m of pg.mentions) {
      if (!mMap.has(m.k)) mMap.set(m.k, { k: m.k, s: m.s, z: m.z });
    }
  }
  const mentioned = [...mMap.values()];

  const plateChapter = {
    id: 'twbutt-vol5-plates-index',
    issueNumber: 6,
    issueLabel: '第五卷 蛺蝶科 圖版標本產地與飼養寄主索引',
    dateLabel: `2021 · ${litPages.length} 頁`,
    filename: VOL5_PLATES_PDF,
    highlightTitle: '《臺灣蝶類誌》第五卷圖版篇全部標本採集產地、海拔與幼蟲飼養寄主紀錄',
    pageCount: litPages.length,
    mentionedSpeciesCount: mentioned.length,
    mentionedSpecies: mentioned,
    pages: litPages,
  };

  return { attachedCount, plateChapter };
}

async function main() {
  const hkSet = buildHkButterflySet();
  console.log(`Loaded ${hkSet.size} HK Lepidoptera scientific names for cross-matching.`);

  const familiesByName = {};
  const generaByName = {};
  const allSpecies = [];
  const bySci = {};
  const speciesBySci = new Map();
  const chapters = [];

  for (const v of VOLUMES) {
    const loaded =
      v.mode === 'ocr_v3'
        ? loadVol3OcrPages()
        : await extractPdfPagesNative(v.pdf, v.textStartPage);

    const parsed = parseVolumeData(v, loaded.pages, hkSet);
    if (parsed.familyProfile) {
      familiesByName[v.family.toLowerCase()] = parsed.familyProfile;
    }
    for (const g of parsed.genera) {
      const gk = g.name.toLowerCase();
      if (!generaByName[gk]) generaByName[gk] = g;
    }
    for (const sp of parsed.speciesList) {
      const k = sp.scientificName.toLowerCase();
      if (!(k in bySci)) {
        bySci[k] = allSpecies.length;
        allSpecies.push(sp);
        speciesBySci.set(k, sp);
      }
    }
    chapters.push(parsed.chapter);
    console.log(
      `Vol. ${v.vol} (${v.familyZh} ${v.family}): ${parsed.speciesList.length} species, ${parsed.genera.length} genera`
    );
  }

  // Attach Vol. 5 Plates specimen & reared host-plant records
  const { attachedCount, plateChapter } = await parseVol5PlateCaptions(speciesBySci);
  if (plateChapter.pageCount > 0) chapters.push(plateChapter);
  console.log(`Vol. 5 Plates Index: attached specimen/rearing records to ${attachedCount} Nymphalidae species.`);

  // Build generaList for Tree of Life injection
  const genusCounts = new Map();
  for (const sp of allSpecies) {
    const gk = sp.genus.toLowerCase();
    if (!genusCounts.has(gk)) {
      genusCounts.set(gk, {
        genus: sp.genus,
        genusZh: sp.genusZh || generaByName[gk]?.zhName || '',
        family: sp.family,
        familyZh: sp.familyZh,
        speciesCount: 0,
      });
    }
    genusCounts.get(gk).speciesCount++;
  }
  const generaList = [...genusCounts.values()].sort((a, b) =>
    a.genus.localeCompare(b.genus)
  );

  const hkMatchedCount = allSpecies.filter((s) => s.inHK).length;
  const bundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: '《臺灣蝶類誌》（第一至五卷）',
    sourceTitleEn: 'Butterfly Fauna of Taiwan (Vol. I–V)',
    authors: '徐堉峰、黃嘉龍、梁家源、黃智偉、沈宗諭 著',
    publisher: '行政院農業委員會林務局（2018–2021）',
    totalVolumes: 5,
    totalFamilies: Object.keys(familiesByName).length,
    totalGenera: generaList.length,
    totalSpecies: allSpecies.length,
    hkMatchedCount,
    familiesByName,
    generaByName,
    generaList,
    species: allSpecies,
    bySci,
    chapters,
  };

  fs.mkdirSync(VAULT_SRC_DIR, { recursive: true });
  const outPath = path.join(VAULT_SRC_DIR, 'tw-butterflies.json');
  fs.writeFileSync(outPath, JSON.stringify(bundle));
  const mb = (fs.statSync(outPath).size / 1024 / 1024).toFixed(2);

  console.log(`\n=== Books #20–25《臺灣蝶類誌》Vol. 1–5 Ingestion Complete ===`);
  console.log(`Families: ${bundle.totalFamilies} | Genera: ${bundle.totalGenera} | Species: ${bundle.totalSpecies} (${hkMatchedCount} HK matched)`);
  console.log(`Literature Chapters: ${chapters.length}`);
  console.log(`Plaintext bundle size: ${mb} MB -> ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
