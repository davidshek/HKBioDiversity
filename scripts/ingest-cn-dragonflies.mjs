/**
 * Local Ingestion Script for《中国蜻蜓大图鉴》(上、下册)
 * Dragonflies and Damselflies of China — Haomiao Zhang, Chongqing University Press (1,497 pages)
 *
 * Reads cached Apple Vision OCR chunks from gitignored `data-raw/ocr-cache/cn-atlases/cn-df-v1-*.json`
 * and `cn-df-v2-*.json`, applies OpenCC (cn -> hk) Traditional Chinese conversion + biological OCR
 * proofreading, cross-checks against HK 2021 Odonata & Vietnam 499 Odonata checklists,
 * renders key morphology / wing venation / genitalia / habitat overview plates, and writes plaintext
 * bundles to gitignored `data-raw/vault-source/cn-dragonflies-index.json` & `cn-dragonflies-plates.json`.
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const PDF_V1 = path.join(PROJECT_ROOT, 'Reference', '中国蜻蜓大图鉴 上 .pdf');
const OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-atlases');
const HELPER_BIN = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'ocr-pdf-helper');
const THUMB_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-dragonflies-plates');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const cnToHk = OpenCC.Converter({ from: 'cn', to: 'hk' });

// Authoritative 23+ Odonata families in China (suborder + HK Traditional Chinese family name)
const ODONATA_FAMILIES = new Map([
  // Anisoptera (8 families)
  ['Aeshnidae', { zh: '蜓科', suborder: 'Anisoptera', suborderZh: '差翅亞目' }],
  ['Gomphidae', { zh: '春蜓科', suborder: 'Anisoptera', suborderZh: '差翅亞目' }],
  ['Chlorogomphidae', { zh: '裂唇蜓科', suborder: 'Anisoptera', suborderZh: '差翅亞目' }],
  ['Cordulegastridae', { zh: '大蜓科', suborder: 'Anisoptera', suborderZh: '差翅亞目' }],
  ['Corduliidae', { zh: '偽蜻科', suborder: 'Anisoptera', suborderZh: '差翅亞目' }],
  ['Macromiidae', { zh: '大偽蜻科', suborder: 'Anisoptera', suborderZh: '差翅亞目' }],
  ['Synthemistidae', { zh: '綜偽蜻科', suborder: 'Anisoptera', suborderZh: '差翅亞目' }],
  ['Libellulidae', { zh: '蜻科', suborder: 'Anisoptera', suborderZh: '差翅亞目' }],
  // Anisozygoptera (1 family)
  ['Epiophlebiidae', { zh: '昔蜓科', suborder: 'Anisozygoptera', suborderZh: '間翅亞目' }],
  // Zygoptera (14 families)
  ['Calopterygidae', { zh: '色蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Chlorocyphidae', { zh: '鼻蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Devadattidae', { zh: '迪蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Euphaeidae', { zh: '溪蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Philogangidae', { zh: '大溪蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Pseudolestidae', { zh: '擬絲蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Lestoideidae', { zh: '擬絲蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Philosinidae', { zh: '黑山蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Megapodagrionidae', { zh: '山蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Rhipidolestidae', { zh: '扇山蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Calopterygoidea', { zh: '色蟌總科待定科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Argiolestidae', { zh: '畸山蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Pentaphlebiidae', { zh: '五脈蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Lestidae', { zh: '絲蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Synlestidae', { zh: '綜蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Perilestidae', { zh: '圍絲蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Coenagrionidae', { zh: '蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Platycnemididae', { zh: '扇蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Platystictidae', { zh: '扁蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
  ['Protoneuridae', { zh: '原蟌科', suborder: 'Zygoptera', suborderZh: '束翅亞目' }],
]);

const OVERVIEW_PLATES = [
  { pdfPage: 35, key: 'anisozygoptera-larva', titleZh: '間翅亞目代表與蜻蜓稚蟲形態', subtitleZh: '《中國蜻蜓大圖鑑》上冊 概述' },
  { pdfPage: 40, key: 'head-synthorax', titleZh: '蜻蜓頭部與合胸雙語解剖標註圖', subtitleZh: '異色頭蜓 Cephalaeschna discolor · 上冊概述' },
  { pdfPage: 41, key: 'thorax-legs-appendages', titleZh: '胸部側縫、步足、次生殖器與肛附器圖解', subtitleZh: '《中國蜻蜓大圖鑑》上冊 概述' },
  { pdfPage: 42, key: 'wing-venation', titleZh: '蜻蜓翅脈結構中英雙語標註圖', subtitleZh: 'Ax / Px / Pt / 三角室 / 臀圈 · 上冊概述' },
  { pdfPage: 43, key: 'venation-abbreviations', titleZh: '主要翅脈名稱及其縮寫對照表', subtitleZh: 'Costa / Sc / R / M / Arc / Pt · 上冊概述' },
  { pdfPage: 45, key: 'genitalia-ovipositor', titleZh: '雄性次生殖器與雌性產卵管結構圖解', subtitleZh: '神農金光偽蜻 Somatochlora shennong · 上冊概述' },
  { pdfPage: 48, key: 'emergence', titleZh: '蜻蜓羽化過程圖解', subtitleZh: '金翼裂唇蜓 Chlorogomphus auripennis · 上冊概述' },
  { pdfPage: 51, key: 'maturation-color', titleZh: '未熟期與成熟期體色變化對照', subtitleZh: '赤褐灰蜻 Orthetrum pruinosum · 上冊概述' },
  { pdfPage: 68, key: 'sexual-dimorphism', titleZh: '兩性異色圖解（曉褐蜻與網脈蜻）', subtitleZh: '《中國蜻蜓大圖鑑》上冊 概述' },
  { pdfPage: 69, key: 'polymorphism', titleZh: '蜻蜓多型現象（Polymorphism）圖解', subtitleZh: '《中國蜻蜓大圖鑑》上冊 概述' },
  { pdfPage: 71, key: 'habitat-forest-pool', titleZh: '典型生境：森林小型孤立水潭', subtitleZh: '多棘蜓屬與長腹扇蟌屬繁殖生境' },
  { pdfPage: 73, key: 'habitat-wetland', titleZh: '典型生境：雜草叢生濕地與森林池塘', subtitleZh: '《中國蜻蜓大圖鑑》上冊 概述' },
  { pdfPage: 74, key: 'habitat-seepage', titleZh: '典型生境：山林滲流地（Seepage）', subtitleZh: '亮翅色蟌、圓臀大蜓與扁蟌科核心生境' },
  { pdfPage: 76, key: 'habitat-stream', titleZh: '典型生境：林蔭溪流與開闊砂質溪流', subtitleZh: '春蜓科、裂唇蜓科與溪蟌科繁殖生境' },
  { pdfPage: 77, key: 'habitat-river', titleZh: '典型生境：中至大型河流', subtitleZh: '大偽蜻屬（Macromia）與印鼻蟌屬生境' },
];

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 99;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function resolveCanonicalFamily(rawLatin) {
  const cleaned = String(rawLatin || '')
    .replace(/[^A-Za-z]/g, '')
    .replace(/idac$|idaf$|idal$/i, 'idae');
  if (cleaned.length < 6) return null;
  const lower = cleaned.toLowerCase();
  for (const fam of ODONATA_FAMILIES.keys()) {
    if (fam.toLowerCase() === lower) return fam;
  }
  let best = null;
  let bestDist = 3;
  for (const fam of ODONATA_FAMILIES.keys()) {
    const d = levenshtein(lower, fam.toLowerCase());
    if (d < bestDist) {
      bestDist = d;
      best = fam;
    }
  }
  return best;
}

function fixDragonflyOcrSimplified(text) {
  return String(text || '')
    .replace(/[靖繁蛸蝟]蜓/g, '蜻蜓')
    .replace(/蜻[蜒蜓]/g, '蜻蜓')
    .replace(/春[蜒蜓]/g, '春蜓')
    .replace(/大[蜒蜓]/g, '大蜓')
    .replace(/头[蜒蜓]/g, '头蜓')
    .replace(/伪[靖蜻]/g, '伪蜻')
    .replace(/褐[靖蜻]/g, '褐蜻')
    .replace(/赤[靖蜻]/g, '赤蜻')
    .replace(/灰[靖蜻]/g, '灰蜻')
    .replace(/色[蟛媳𡟟蟪燃怒螺憋]/g, '色蟌')
    .replace(/溪[蟛媳𡟟蟪燃怒螺憋]/g, '溪蟌')
    .replace(/鼻[蟛媳𡟟蟪燃怒螺憋感]/g, '鼻蟌')
    .replace(/扇[蟛媳𡟟蟪燃怒螺憋]/g, '扇蟌')
    .replace(/扁[蟛媳𡟟蟪燃怒螺憋趣]/g, '扁蟌')
    .replace(/山[蟛媳𡟟蟪燃怒螺憋嫩]/g, '山蟌')
    .replace(/丝[蟛媳𡟟蟪燃怒螺憋]/g, '丝蟌')
    .replace(/黄[蟛媳𡟟蟪燃怒螺憋]/g, '黄蟌')
    .replace(/翅[患惩]/g, '翅痣')
    .replace(/雅虫/g, '稚虫')
    .replace(/马脉/g, '弓脉')
    .replace(/将圈|得圈/g, '臀圈')
    .replace(/将角/g, '臀角')
    .replace(/束翅亚目|東翅亚目/g, '束翅亚目')
    .replace(/何翅亚目/g, '间翅亚目')
    .replace(/产卵嚣/g, '产卵器')
    .replace(/前湿地|钓湿地/g, '的湿地')
    .replace(/钓溪流|前溪流/g, '的溪流')
    .replace(/钓分类|前分类/g, '的分类')
    .replace(/釣结前横脉|钓结前横脉/g, '的结前横脉')
    .replace(/［/g, '【')
    .replace(/］/g, '】')
    .replace(/\[形态特征\]/g, '【形态特征】')
    .replace(/\[长度\]/g, '【长度】')
    .replace(/\[栖息环境\]/g, '【栖息环境】')
    .replace(/\[分布\]/g, '【分布】')
    .replace(/\[飞行期\]/g, '【飞行期】');
}

function toHkClean(text) {
  const fixed = fixDragonflyOcrSimplified(text);
  return cnToHk(fixed)
    .replace(/分布/g, '分佈')
    .replace(/特征/g, '特徵')
    .replace(/鉴定/g, '鑑定')
    .replace(/栖息/g, '棲息')
    .replace(/复眼/g, '複眼')
    .replace(/翅痣/g, '翅痣')
    .replace(/稚虫/g, '稚蟲')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeBinomial(sci) {
  const cleaned = String(sci || '')
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/[^A-Za-z0-9.\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = cleaned.split(' ');
  if (parts.length >= 2) return `${parts[0]} ${parts[1]}`.toLowerCase();
  return cleaned.toLowerCase();
}

function loadKnownOdonataBackbone() {
  const hkSet = new Set();
  const vnSet = new Set();
  const canonicalBinomials = new Map();
  const canonicalGenera = new Set();

  // 1) HK 2021 Odonata from checklist-insects.json
  try {
    const insects = JSON.parse(
      fs.readFileSync(path.join(VAULT_SRC_DIR, 'checklist-insects.json'), 'utf8')
    );
    for (const r of insects) {
      if (r[5] !== 'Odonata') continue;
      const sci = String(r[1] || '').trim();
      if (!sci) continue;
      const bin = normalizeBinomial(sci);
      hkSet.add(sci.toLowerCase());
      hkSet.add(bin);
      canonicalBinomials.set(sci.toLowerCase(), sci);
      canonicalBinomials.set(bin, sci.split(' ').slice(0, 2).join(' '));
      canonicalGenera.add(sci.split(' ')[0]);
      for (const syn of r[13] || []) {
        const m = String(syn).match(/[A-Z][a-z]+\s+[a-z]+/);
        if (m) hkSet.add(m[0].toLowerCase());
      }
    }
  } catch {
    // optional
  }

  // 2) Vietnam 499 Odonata from vietnam-odonata.json
  try {
    const vn = JSON.parse(
      fs.readFileSync(path.join(VAULT_SRC_DIR, 'vietnam-odonata.json'), 'utf8')
    );
    for (const r of vn.species || []) {
      const sci = String(r[1] || '').trim();
      if (!sci) continue;
      const bin = normalizeBinomial(sci);
      vnSet.add(sci.toLowerCase());
      vnSet.add(bin);
      if (!canonicalBinomials.has(bin)) {
        canonicalBinomials.set(bin, sci.split(' ').slice(0, 2).join(' '));
      }
      canonicalGenera.add(sci.split(' ')[0]);
    }
  } catch {
    // optional
  }

  return { hkSet, vnSet, canonicalBinomials, canonicalGenera };
}

function cleanPageLines(rawText) {
  return String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      if (/^中国.{1,3}大图[鉴竖围團]$/i.test(l)) return false;
      if (/^DRAGONFL[ILT]ES\s+AND\s+DAMSELFLIES/i.test(l)) return false;
      if (/^(差翅|束翅|東翅|间翅|間翅)亚目$/i.test(l)) return false;
      if (/^SUBORDER\s+(ANISOPTERA|ZYGOPTERA|ANISOZYGOPTERA)/i.test(l)) return false;
      if (/^\d{1,4}$/.test(l)) return false;
      return true;
    });
}

function splitChineseAndEnglish(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const zhLines = [];
  const enLines = [];
  let inEn = false;
  for (const l of lines) {
    // Drop pure photo credit lines
    if (/(?:Photo by|male from|female from|mating pair from|male wings|female wings)/i.test(l) && l.length < 110) {
      continue;
    }
    if (/^[A-Za-z][A-Za-z\s,.;:'"()\-–0-9]{18,}$/.test(l) && !/[\u4e00-\u9fff]/.test(l)) {
      inEn = true;
      enLines.push(l);
    } else if (inEn && !/[\u4e00-\u9fff]{4,}/.test(l)) {
      enLines.push(l);
    } else {
      zhLines.push(l);
    }
  }
  return {
    zh: toHkClean(zhLines.join('')),
    en: enLines.join(' ').replace(/\s+/g, ' ').trim(),
  };
}

function main() {
  const v1Files = fs
    .readdirSync(OCR_DIR)
    .filter((f) => f.startsWith('cn-df-v1-') && f.endsWith('.json'))
    .sort();
  const v2Files = fs
    .readdirSync(OCR_DIR)
    .filter((f) => f.startsWith('cn-df-v2-') && f.endsWith('.json'))
    .sort();

  if (v1Files.length === 0 || v2Files.length === 0) {
    throw new Error('Missing cn-df-v1 or cn-df-v2 OCR chunks in data-raw/ocr-cache/cn-atlases/');
  }

  const v1Pages = [];
  for (const f of v1Files) {
    const j = JSON.parse(fs.readFileSync(path.join(OCR_DIR, f), 'utf8'));
    for (const pg of j.pages || []) v1Pages.push({ ...pg, volume: 1 });
  }
  v1Pages.sort((a, b) => a.page - b.page);

  const v2Pages = [];
  for (const f of v2Files) {
    const j = JSON.parse(fs.readFileSync(path.join(OCR_DIR, f), 'utf8'));
    for (const pg of j.pages || []) v2Pages.push({ ...pg, volume: 2 });
  }
  v2Pages.sort((a, b) => a.page - b.page);

  console.log(`Loaded Dragonfly OCR pages: Vol.1 = ${v1Pages.length}, Vol.2 = ${v2Pages.length}`);

  const { hkSet, vnSet, canonicalBinomials, canonicalGenera } = loadKnownOdonataBackbone();
  const aliasToSci = {};

  // Step 1: Parse Vol. 1 Chinese Checklist (p.91..128) & Vol. 2 Scientific Index (p.714..729)
  // to harvest authoritative genus/species whitelist + Syn. synonyms
  const checklistGenera = new Set(canonicalGenera);
  const checklistBinomials = new Map(canonicalBinomials);
  let lastChecklistSci = null;

  for (const pg of v1Pages) {
    if (pg.page < 91 || pg.page > 128) continue;
    const lines = pg.text.split(/\r?\n/);
    for (const raw of lines) {
      const l = raw.trim();
      const synM = l.match(/^Syn\.\s+([A-Z][a-z]{2,24}\s+[a-z]{3,24}(?:\s+[a-z]{3,24})?)/);
      if (synM && lastChecklistSci) {
        aliasToSci[normalizeBinomial(synM[1])] = normalizeBinomial(lastChecklistSci);
        continue;
      }
      const genM = l.match(/Genus\s+([A-Z][a-z]{2,24})/);
      if (genM) checklistGenera.add(genM[1]);

      const spM = l.match(/([\u4e00-\u9fff]{2,14})\s+([A-Z][a-z]{2,24}(?:\s*\([A-Z][a-z]+\))?\s+[a-z]{3,24}(?:\s+[a-z]{3,24})?)/);
      if (spM) {
        const cleanSci = spM[2].replace(/\s*\([A-Z][a-z]+\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
        const bin = normalizeBinomial(cleanSci);
        lastChecklistSci = cleanSci;
        if (!checklistBinomials.has(bin)) checklistBinomials.set(bin, cleanSci);
        checklistGenera.add(cleanSci.split(' ')[0]);
      }
    }
  }

  for (const pg of v2Pages) {
    if (pg.page < 712 || pg.page > 729) continue;
    const regex = /([A-Z][a-z]{2,24}\s+[a-z]{3,24}(?:\s+[a-z]{3,24})?)\s+[\u4e00-\u9fff]{2,14}\s*[/／]\s*\d{2,4}/g;
    let m;
    while ((m = regex.exec(pg.text)) !== null) {
      const bin = normalizeBinomial(m[1]);
      if (!checklistBinomials.has(bin)) checklistBinomials.set(bin, m[1]);
      checklistGenera.add(m[1].split(' ')[0]);
    }
  }
  console.log(`Harvested Odonata whitelist: ${checklistBinomials.size} taxa, ${checklistGenera.size} genera, ${Object.keys(aliasToSci).length} synonyms.`);

  function correctGenus(rawGenus) {
    const clean = String(rawGenus || '').replace(/[^A-Za-z]/g, '');
    if (clean.length < 3) return clean;
    for (const g of checklistGenera) {
      if (g.toLowerCase() === clean.toLowerCase()) return g;
    }
    let best = clean;
    let bestD = 3;
    for (const g of checklistGenera) {
      if (g[0].toLowerCase() !== clean[0].toLowerCase()) continue;
      const d = levenshtein(clean.toLowerCase(), g.toLowerCase());
      if (d < bestD) {
        bestD = d;
        best = g;
      }
    }
    return best;
  }

  function correctSpeciesName(rawSci) {
    const stripped = String(rawSci || '')
      .replace(/\s*\([A-Z][a-z]+\)\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const parts = stripped.split(' ');
    if (parts.length < 2) return null;
    const g = correctGenus(parts[0]);
    let rest = parts.slice(1).join(' ');
    if (/^sp\.?\s*\d*$/i.test(rest)) {
      rest = rest.replace(/^sp\.?\s*/i, 'sp.').replace(/sp\.(\d+)/, 'sp.$1');
      return `${g} ${rest}`;
    }
    const candidate = `${g} ${rest}`;
    const bin = normalizeBinomial(candidate);
    if (checklistBinomials.has(bin)) {
      const canonical = checklistBinomials.get(bin);
      // Preserve trinomial if present in candidate and matches canonical binomial
      if (parts.length >= 3 && canonical.split(' ').length === 2) {
        return `${canonical} ${parts[2].toLowerCase()}`;
      }
      return canonical;
    }
    // Levenshtein <= 1 against whitelist with matching genus
    const gLower = g.toLowerCase();
    for (const [k, v] of checklistBinomials.entries()) {
      if (!k.startsWith(gLower + ' ')) continue;
      if (levenshtein(bin, k) <= 1) return v;
    }
    return candidate;
  }

  // Step 2: Walk sequentially through Vol. 1 body (p.129..766) + Vol. 2 body (p.4..705)
  const bodyPages = [
    ...v1Pages.filter((p) => p.page >= 129 && p.page <= 766),
    ...v2Pages.filter((p) => p.page >= 4 && p.page <= 705),
  ];

  // Estimate book page number from printed footer or offset
  let v1Offset = 30; // verified: PDF p.134 = book p.104
  let v2Offset = -739; // Vol. 2 p.8 = Acisoma panorpoides (book p.~747)
  // Auto-calibrate v2Offset from any printed footer in Vol 2 p.5..40
  for (const pg of v2Pages) {
    if (pg.page >= 5 && pg.page <= 40) {
      const fm = pg.text.match(/OF\s+CHINA\s+(\d{3,4})\s+DRAGON/i);
      if (fm) {
        v2Offset = pg.page - Number(fm[1]);
        break;
      }
    }
  }

  function getBookPage(pg) {
    const fm = pg.text.match(/OF\s+CHINA\s+(\d{3,4})\s+DRAGON/i);
    if (fm) return Number(fm[1]);
    return pg.volume === 1
      ? Math.max(1, pg.page - v1Offset)
      : Math.max(700, pg.page - v2Offset);
  }

  const familiesByName = {};
  const generaByName = {};
  const speciesList = [];
  const bySci = {};
  const speciesByFamily = new Map();
  const genusSpeciesCounts = new Map();

  let currentFamily = 'Aeshnidae';
  let currentFamilyZh = '蜓科';
  let currentSuborder = 'Anisoptera';
  let currentSuborderZh = '差翅亞目';
  let currentGenus = '';
  let currentGenusZh = '';

  const normalizedPageAll = bodyPages.map((pg) => {
    const fixedText = fixDragonflyOcrSimplified(pg.text)
      .replace(/形志特征/g, '形态特征')
      .replace(/【\s*形\s*态\s*特\s*征\s*】/g, '【形态特征】')
      .replace(/【\s*长\s*度\s*】/g, '【长度】')
      .replace(/【\s*栖\s*息\s*环\s*境\s*】/g, '【栖息环境】')
      .replace(/【\s*分\s*布\s*】/g, '【分布】')
      .replace(/【\s*飞\s*行\s*期\s*】/g, '【飞行期】');
    return { pg, joined: cleanPageLines(fixedText).join('\n') };
  });

  const SP_HEADER_RE =
    /(?:^|\n)([\u3400-\u9fff\u{20000}-\u{2a6df}]{2,18}(?:待定种\d*)?)\s+([A-Z][a-zA-Z\-]{2,26}(?:\s*[（(][A-Z][a-zA-Z]+[）)])?\s+(?:sp\.?\s*\d*|[a-zI][a-zA-Z\-]{2,27}(?:\s+[a-z]{3,24})?))([^\n]*)/gu;

  for (let pi = 0; pi < normalizedPageAll.length; pi++) {
    const { pg, joined } = normalizedPageAll[pi];
    const bookPage = getBookPage(pg);

    // Detect Suborder transition
    if (/SUBORDER\s+ZYGOPTERA|束翅亚目/i.test(pg.text) && pg.text.length < 180) {
      currentSuborder = 'Zygoptera';
      currentSuborderZh = '束翅亞目';
    } else if (/SUBORDER\s+ANISOZYGOPTERA|间翅亚目/i.test(pg.text) && pg.text.length < 180) {
      currentSuborder = 'Anisozygoptera';
      currentSuborderZh = '間翅亞目';
    } else if (/SUBORDER\s+ANISOPTERA|差翅亚目/i.test(pg.text) && pg.text.length < 180) {
      currentSuborder = 'Anisoptera';
      currentSuborderZh = '差翅亞目';
    }

    // 1) Detect Family opener page: "<num>[./ ]*<中文科名> Family <LatinFamily>"
    const famMatch = joined.match(
      /(?:^|\n)(?:\d{1,2}[\s./]*)?([^\n]{1,14}科)\s+Family[\s"“]*([A-Za-z]{6,26})/
    );
    if (famMatch && !joined.includes('【形态特征】')) {
      const canonicalFam =
        /Calopterygoidea/i.test(famMatch[2])
          ? 'Calopterygoidea'
          : resolveCanonicalFamily(famMatch[2]);
      if (canonicalFam) {
        const meta = ODONATA_FAMILIES.get(canonicalFam);
        currentFamily = canonicalFam;
        currentFamilyZh = meta?.zh || toHkClean(famMatch[1]);
        if (meta) {
          currentSuborder = meta.suborder;
          currentSuborderZh = meta.suborderZh;
        }
        const rest = joined.slice(famMatch.index + famMatch[0].length).trim();
        const { zh, en } = splitChineseAndEnglish(rest);
        if (!familiesByName[canonicalFam.toLowerCase()]) {
          familiesByName[canonicalFam.toLowerCase()] = {
            rank: 'family',
            name: canonicalFam,
            zhName: currentFamilyZh,
            suborder: currentSuborder,
            suborderZh: currentSuborderZh,
            descriptionZh: zh,
            descriptionEn: en || undefined,
            volume: pg.volume,
            bookPage,
            pdfPage: pg.page,
          };
        }
        continue;
      }
    }

    // 2) Detect Genus opener section: "<中文属名> Genus <LatinGenus> <Author, Year>"
    const genMatch = joined.match(
      /(?:^|\n)([^\n]{1,10}属)\s+(?:Genus|Gienus)\s+([A-Z][a-zA-Z]{2,26})([^\n]*)/
    );
    if (genMatch && !joined.includes('【形态特征】')) {
      const gName = correctGenus(genMatch[2]);
      const gZh = toHkClean(genMatch[1].replace(/^[^\u4e00-\u9fff]+/, ''));
      const auth = genMatch[3].trim();
      currentGenus = gName;
      currentGenusZh = gZh;
      const rest = joined.slice(genMatch.index + genMatch[0].length).trim();
      const { zh, en } = splitChineseAndEnglish(rest);
      const gKey = gName.toLowerCase();
      if (!generaByName[gKey] && zh.length > 20) {
        generaByName[gKey] = {
          rank: 'genus',
          name: gName,
          zhName: gZh,
          authorYear: auth || undefined,
          suborder: currentSuborder,
          suborderZh: currentSuborderZh,
          family: currentFamily,
          familyZh: currentFamilyZh,
          descriptionZh: zh,
          descriptionEn: en || undefined,
          volume: pg.volume,
          bookPage,
          pdfPage: pg.page,
        };
      }
      continue;
    }

    // 3) Detect ALL Species entries on this page (supports 1 or 2 species per page!)
    if (!joined.includes('【形态特征】')) continue;

    const normalizedPage = joined;

    // Find every 【形态特征】 block and scan backward 1-5 lines (or previous page) for its species header
    const morphPositions = [];
    const morphRe = /【形态特征】/g;
    let mm;
    while ((mm = morphRe.exec(normalizedPage)) !== null) {
      morphPositions.push(mm.index);
    }

    for (let mi = 0; mi < morphPositions.length; mi++) {
      const mStart = morphPositions[mi];
      const prevBound = mi === 0 ? 0 : morphPositions[mi - 1] + 6;
      const nextBound =
        mi + 1 < morphPositions.length
          ? morphPositions[mi + 1]
          : normalizedPage.length;

      // Search preceding window for "<ChineseName> <Genus [(Subgenus)] species> [Author]"
      const beforeChunk = normalizedPage.slice(Math.max(prevBound, mStart - 520), mStart);
      let headerMatches = [...beforeChunk.matchAll(SP_HEADER_RE)];
      if (headerMatches.length === 0 && mi === 0 && pi > 0) {
        // Check tail of previous page if the species title sat on the facing left page
        const prevJoined = normalizedPageAll[pi - 1].joined;
        if (!prevJoined.includes('【形态特征】')) {
          headerMatches = [...prevJoined.slice(-600).matchAll(SP_HEADER_RE)];
        }
      }
      let spHeaderMatch = headerMatches[headerMatches.length - 1];
      let rawZhSimp = '';
      let rawSci = '';
      let rawAuth = '';
      if (spHeaderMatch) {
        rawZhSimp = spHeaderMatch[1].trim();
        rawSci = spHeaderMatch[2].replace(/[（(][A-Z][a-zA-Z]+[）)]/g, ' ').replace(/\s+/g, ' ').trim();
        rawAuth = spHeaderMatch[3].replace(/^\s*,?\s*/, '').trim();
      } else {
        // Fallback: OCR glued genus+epithet without space (e.g., "峻蜒 Aeshnajuncea")
        const glued = beforeChunk.match(/(?:^|\n)([\u3400-\u9fff]{2,14})\s+([A-Z][a-z]{6,32})([^\n]*)/);
        if (glued) {
          for (const g of checklistGenera) {
            if (glued[2].startsWith(g) && glued[2].length >= g.length + 3) {
              rawZhSimp = glued[1].trim();
              rawSci = `${g} ${glued[2].slice(g.length)}`;
              rawAuth = glued[3].trim();
              break;
            }
          }
        }
      }
      if (!rawSci) continue;
      // Fix OCR capital I at start of epithet (e.g. Iuteolatus -> luteolatus)
      rawSci = rawSci.replace(/^([A-Z][a-zA-Z\-]+)\s+I([a-z]{2,})/, '$1 l$2');
      const canonicalSci = correctSpeciesName(rawSci);
      if (!canonicalSci) continue;

      // Trim body right before the next species header (if another species starts on the same page)
      let bodyRaw = normalizedPage.slice(mStart, nextBound);
      if (mi + 1 < morphPositions.length) {
        const nextHdrIdx = bodyRaw.search(
          /\n[\u4e00-\u9fff]{2,16}(?:待定种\d*)?\s+[A-Z][a-zA-Z\-]{2,26}(?:\s*\([A-Z][a-z]+\))?\s+(?:sp\.?\s*\d*|[a-z]{3,28})/
        );
        if (nextHdrIdx > 20) bodyRaw = bodyRaw.slice(0, nextHdrIdx);
      }

      // Split English [Identification] block if present
      const enSplit = bodyRaw.split(/【\s*Identification\s*】|\[Identification\]/i);
      const zhBlock = enSplit[0].replace(/\s*\n+\s*/g, '');

      const morphM = zhBlock.match(/【形态特征】([\s\S]*?)(?=【长度】|【栖息环境】|【分布】|【飞行期】|$)/);
      const lenM = zhBlock.match(/【长度】([\s\S]*?)(?=【栖息环境】|【分布】|【飞行期】|$)/);
      const habM = zhBlock.match(/【栖息环境】([\s\S]*?)(?=【分布】|【飞行期】|$)/);
      const distM = zhBlock.match(/【分布】([\s\S]*?)(?=【飞行期】|$)/);
      const flM = zhBlock.match(/【飞行期】([\s\S]*?)$/);

      const cleanField = (s) =>
        toHkClean(
          String(s || '')
            .replace(/[\u4e00-\u9fff]{2,12}\s+(?:雄|雌|交尾|产卵|未熟)[，,].*$/, '')
            .replace(/[A-Z][a-z]+\s+[a-z]+,\s*(?:male|female|mating).*$/i, '')
        );

      const morphologyZh = cleanField(morphM?.[1]);
      const measurementsZh = cleanField(lenM?.[1]);
      const habitatZh = cleanField(habM?.[1]);
      const distributionZh = cleanField(distM?.[1]);
      const flightSeasonZh = cleanField(flM?.[1]);

      const identificationEn = enSplit[1]
        ? enSplit[1]
            .replace(/[\u4e00-\u9fff]{2,14}\s+(?:雄|雌|交尾|产卵|未熟)[，,][\s\S]*$/, '')
            .replace(/DRAGON[A-Z\s]{6,30}CHINA[\s\S]*$/i, '')
            .replace(/\n+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 1100)
        : undefined;

      const zhName = toHkClean(rawZhSimp);
      const genus = canonicalSci.split(' ')[0];
      const gProfile = generaByName[genus.toLowerCase()];
      const famName = gProfile?.family || currentFamily;
      const famZh = gProfile?.familyZh || currentFamilyZh;
      const subOrd = gProfile?.suborder || currentSuborder;
      const subOrdZh = gProfile?.suborderZh || currentSuborderZh;
      const genZh = gProfile?.zhName || (currentGenus === genus ? currentGenusZh : '');

      const normKey = canonicalSci.toLowerCase();
      const binKey = normalizeBinomial(canonicalSci);

      if (bySci[normKey] !== undefined) {
        continue;
      }

      const inHK =
        hkSet.has(normKey) ||
        hkSet.has(binKey) ||
        distributionZh.includes('香港');
      const inVN = vnSet.has(normKey) || vnSet.has(binKey);

      const chapterId = `cndf-${famName.toLowerCase()}`;
      const record = {
        id: `cndf-${speciesList.length + 1}`,
        scientificName: canonicalSci,
        authority: rawAuth && rawAuth.length <= 50 ? rawAuth : undefined,
        zhName,
        zhNameSimplified: rawZhSimp !== zhName ? rawZhSimp : undefined,
        suborder: subOrd,
        suborderZh: subOrdZh,
        family: famName,
        familyZh: famZh,
        genus,
        genusZh: genZh,
        morphologyZh,
        measurementsZh,
        habitatZh,
        distributionZh,
        flightSeasonZh,
        identificationEn,
        volume: pg.volume,
        bookPage,
        pdfPage: pg.page,
        chapterId,
        inHK: inHK || undefined,
        inVN: inVN || undefined,
      };

      const idx = speciesList.length;
      speciesList.push(record);
      bySci[normKey] = idx;
      if (!canonicalSci.includes('sp.') && bySci[binKey] === undefined) {
        bySci[binKey] = idx;
      }

      if (!speciesByFamily.has(famName)) speciesByFamily.set(famName, []);
      speciesByFamily.get(famName).push(record);

      const gStatKey = `${famName}::${genus}`;
      if (!genusSpeciesCounts.has(gStatKey)) {
        genusSpeciesCounts.set(gStatKey, {
          genus,
          genusZh: genZh,
          family: famName,
          familyZh: famZh,
          suborder: subOrd,
          suborderZh: subOrdZh,
          speciesCount: 0,
        });
      }
      genusSpeciesCounts.get(gStatKey).speciesCount += 1;
    }
  }

  const hkMatchedCount = speciesList.filter((s) => s.inHK).length;
  const vnMatchedCount = speciesList.filter((s) => s.inVN).length;
  console.log(
    `Extracted ${speciesList.length} Chinese dragonfly species across ${Object.keys(familiesByName).length} families and ${Object.keys(generaByName).length} genus accounts (${genusSpeciesCounts.size} genera with species).`
  );
  console.log(`HK matched: ${hkMatchedCount} | VN matched: ${vnMatchedCount}`);

  // Step 3: Render 15 high-value Overview Morphology / Wing Venation / Habitat plates from Vol. 1
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  const thumbJobs = OVERVIEW_PLATES.map((p) => ({
    id: p.key,
    pdf: PDF_V1,
    page: p.pdfPage,
    maxWidth: 780,
    quality: 0.62,
    out: path.join(THUMB_DIR, `${p.key}.jpg`),
  }));
  const thumbManifest = path.join(THUMB_DIR, 'thumb-jobs.json');
  fs.writeFileSync(thumbManifest, JSON.stringify(thumbJobs, null, 2));
  console.log(`Rendering ${thumbJobs.length} Chinese Dragonfly overview morphology plates...`);
  execFileSync(HELPER_BIN, ['--batch-thumbs', thumbManifest], { stdio: 'inherit' });

  const platesList = [];
  for (const p of OVERVIEW_PLATES) {
    const imgPath = path.join(THUMB_DIR, `${p.key}.jpg`);
    if (fs.existsSync(imgPath)) {
      const b64 = fs.readFileSync(imgPath).toString('base64');
      platesList.push({
        id: `cndf-plate-${p.key}`,
        key: p.key,
        titleZh: p.titleZh,
        subtitleZh: p.subtitleZh,
        bookPage: Math.max(1, p.pdfPage - v1Offset),
        pdfPage: p.pdfPage,
        dataUri: `data:image/jpeg;base64,${b64}`,
      });
    }
  }

  // Step 4: Build LiteratureView chapters (Overview + Family chapters)
  const chapters = [];
  const overviewPages = [];
  for (const pg of v1Pages) {
    if (pg.page < 33 || pg.page > 88) continue;
    const txt = toHkClean(cleanPageLines(pg.text).join('\n'));
    if (txt.length < 40) continue;
    overviewPages.push({ p: Math.max(1, pg.page - v1Offset), text: txt, mentions: [] });
  }
  if (overviewPages.length > 0) {
    chapters.push({
      id: 'cndf-overview',
      issueNum: 0,
      issueLabel: '總論：蜻蜓形態、生態與生境概述',
      dateLabel: '上冊概述',
      filename: '中国蜻蜓大图鉴 上 .pdf',
      highlightTitle: '蜻蜓三大亞目、頭胸腹與翅脈形態學、生活史、多型現象、生境與中國研究簡史',
      pageCount: overviewPages.length,
      mentionedSpeciesCount: 0,
      mentionedSpecies: [],
      pages: overviewPages,
    });
  }

  let chapNum = 1;
  for (const [famName, famSpecies] of speciesByFamily.entries()) {
    const famProfile = familiesByName[famName.toLowerCase()];
    const famZh = famProfile?.zhName || ODONATA_FAMILIES.get(famName)?.zh || famName;
    const pagesByBookPage = new Map();

    if (famProfile) {
      pagesByBookPage.set(famProfile.bookPage, {
        p: famProfile.bookPage,
        text: `${famZh} Family ${famName}\n\n${famProfile.descriptionZh}${
          famProfile.descriptionEn ? `\n\n${famProfile.descriptionEn}` : ''
        }`,
        mentions: [],
      });
    }

    for (const sp of famSpecies) {
      const entryText = [
        `${sp.zhName} ${sp.scientificName}${sp.authority ? ` ${sp.authority}` : ''}`,
        sp.morphologyZh ? `【形態特徵】${sp.morphologyZh}` : '',
        sp.measurementsZh ? `【長度】${sp.measurementsZh}` : '',
        sp.habitatZh ? `【棲息環境】${sp.habitatZh}` : '',
        sp.distributionZh ? `【分佈】${sp.distributionZh}` : '',
        sp.flightSeasonZh ? `【飛行期】${sp.flightSeasonZh}` : '',
        sp.identificationEn ? `[Identification] ${sp.identificationEn}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const mention = {
        k: sp.scientificName.toLowerCase(),
        s: sp.scientificName,
        z: sp.zhName,
        t: [sp.scientificName, sp.zhName].filter((x) => x && x.length >= 3),
      };

      if (!pagesByBookPage.has(sp.bookPage)) {
        pagesByBookPage.set(sp.bookPage, {
          p: sp.bookPage,
          text: entryText,
          mentions: [mention],
        });
      } else {
        const pgRec = pagesByBookPage.get(sp.bookPage);
        pgRec.text += `\n\n${entryText}`;
        pgRec.mentions.push(mention);
      }
    }

    const sortedPages = [...pagesByBookPage.values()].sort((a, b) => a.p - b.p);
    chapters.push({
      id: `cndf-${famName.toLowerCase()}`,
      issueNum: chapNum++,
      issueLabel: `${famZh} ${famName}`,
      dateLabel: `${famProfile?.volume === 2 ? '下冊' : '上冊'} · ${famSpecies.length} 種`,
      filename: famProfile?.volume === 2 ? '中国蜻蜓大图鉴 下.pdf' : '中国蜻蜓大图鉴 上 .pdf',
      highlightTitle: `收錄 ${famSpecies.length} 種中國蜻蜓中英雙語特徵、量度、生境與飛行期`,
      pageCount: sortedPages.length,
      mentionedSpeciesCount: famSpecies.length,
      mentionedSpecies: famSpecies.map((s) => ({
        k: s.scientificName.toLowerCase(),
        s: s.scientificName,
        z: s.zhName,
        g: famZh,
      })),
      pages: sortedPages,
    });
  }

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: '《中國蜻蜓大圖鑑》（上、下冊）',
    sourceTitleEn: 'Dragonflies and Damselflies of China',
    authors: '張浩淼（Haomiao Zhang）著',
    publisher: '重慶大學出版社',
    totalFamilies: speciesByFamily.size,
    totalGenera: genusSpeciesCounts.size,
    totalSpecies: speciesList.length,
    hkMatchedCount,
    vnMatchedCount,
    familiesByName,
    generaByName,
    generaList: [...genusSpeciesCounts.values()].sort((a, b) =>
      a.family === b.family
        ? a.genus.localeCompare(b.genus)
        : a.family.localeCompare(b.family)
    ),
    species: speciesList,
    bySci,
    aliasToSci,
    chapters,
  };

  const platesBundle = {
    generatedAt: new Date().toISOString(),
    totalPlates: platesList.length,
    plates: platesList,
  };

  fs.mkdirSync(VAULT_SRC_DIR, { recursive: true });
  const idxOut = path.join(VAULT_SRC_DIR, 'cn-dragonflies-index.json');
  const pltOut = path.join(VAULT_SRC_DIR, 'cn-dragonflies-plates.json');
  fs.writeFileSync(idxOut, JSON.stringify(indexBundle));
  fs.writeFileSync(pltOut, JSON.stringify(platesBundle));
  console.log(
    `Wrote cn-dragonflies-index.json (${(fs.statSync(idxOut).size / 1024 / 1024).toFixed(2)} MB) and cn-dragonflies-plates.json (${(fs.statSync(pltOut).size / 1024 / 1024).toFixed(2)} MB)`
  );
}

main();
