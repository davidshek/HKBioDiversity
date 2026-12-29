/**
 * Local Ingestion Script for《中国蝴蝶分类与鉴定》(周尧著, 河南科学技术出版社)
 * Classification and Identification of Chinese Butterflies (1998)
 *
 * Reads cached Apple Vision OCR chunks from gitignored `data-raw/ocr-cache/cn-bb/cn-butt-*.json`,
 * applies OpenCC (cn -> hk) Traditional Chinese conversion + butterfly entomology OCR proofing,
 * maps Zhou Yao's 12 traditional families cleanly to modern 6 butterfly families (Papilionidae,
 * Pieridae, Nymphalidae, Riodinidae, Lycaenidae, Hesperiidae), extracts family/genus taxonomic
 * accounts (type species, wing venation, male genitalia, host plants), builds structured
 * interactive Dichotomous Keys (`BuiltinDichotomousKey`) attached to Tree of Life nodes,
 * renders overview anatomy + 12-family representative wing-venation line-drawing plates,
 * and writes plaintext bundles to gitignored `data-raw/vault-source/cn-butterflies-index.json`
 * and `data-raw/vault-source/cn-butterflies-plates.json`.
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

const PDF_PATH = path.join(PROJECT_ROOT, 'Reference', '中国蝴蝶分类与鉴定.pdf');
const OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-bb');
const HELPER_BIN = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'ocr-pdf-helper');
const THUMB_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-butterflies-plates');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const cnToHk = OpenCC.Converter({ from: 'cn', to: 'hk' });

// Zhou Yao's 12 traditional butterfly families -> exact PDF page ranges & modern 6-family mapping
const TRADITIONAL_FAMILIES = [
  {
    num: 1,
    family: 'Papilionidae',
    zhName: '鳳蝶科',
    modernFamily: 'Papilionidae',
    modernFamilyZh: '鳳蝶科',
    startPdf: 27,
    endPdf: 45,
    venationPdf: 31,
    venationTitle: '鳳蝶科代表翅脈線描圖版（麝鳳蝶 Byasa alcinous）',
  },
  {
    num: 2,
    family: 'Parnassiidae',
    zhName: '絹蝶科',
    modernFamily: 'Papilionidae',
    modernFamilyZh: '鳳蝶科',
    startPdf: 46,
    endPdf: 49,
    venationPdf: 48,
    venationTitle: '絹蝶科代表翅脈線描圖版（絹蝶屬 Parnassius）',
  },
  {
    num: 3,
    family: 'Pieridae',
    zhName: '粉蝶科',
    modernFamily: 'Pieridae',
    modernFamilyZh: '粉蝶科',
    startPdf: 50,
    endPdf: 70,
    venationPdf: 65,
    venationTitle: '粉蝶科代表翅脈線描圖版（雲粉蝶 Pontia daplidice）',
  },
  {
    num: 4,
    family: 'Danaidae',
    zhName: '斑蝶科',
    modernFamily: 'Nymphalidae',
    modernFamilyZh: '蛺蝶科',
    startPdf: 71,
    endPdf: 78,
    venationPdf: 75,
    venationTitle: '斑蝶科代表翅脈線描圖版（擬旖斑蝶 Ideopsis vulgaris）',
  },
  {
    num: 5,
    family: 'Amathusiidae',
    zhName: '環蝶科',
    modernFamily: 'Nymphalidae',
    modernFamilyZh: '蛺蝶科',
    startPdf: 79,
    endPdf: 85,
    venationPdf: 82,
    venationTitle: '環蝶科代表翅脈與外生殖器線描圖版',
  },
  {
    num: 6,
    family: 'Satyridae',
    zhName: '眼蝶科',
    modernFamily: 'Nymphalidae',
    modernFamilyZh: '蛺蝶科',
    startPdf: 86,
    endPdf: 126,
    venationPdf: 104,
    venationTitle: '眼蝶科代表翅脈與外生殖器線描圖版（鳳眼蝶 Neorina patria）',
  },
  {
    num: 7,
    family: 'Nymphalidae',
    zhName: '蛺蝶科',
    modernFamily: 'Nymphalidae',
    modernFamilyZh: '蛺蝶科',
    startPdf: 127,
    endPdf: 198,
    venationPdf: 135,
    venationTitle: '蛺蝶科代表翅脈線描圖版',
  },
  {
    num: 8,
    family: 'Acraeidae',
    zhName: '珍蝶科',
    modernFamily: 'Nymphalidae',
    modernFamilyZh: '蛺蝶科',
    startPdf: 199,
    endPdf: 200,
    venationPdf: 200,
    venationTitle: '珍蝶科代表翅脈與外生殖器線描圖版（苧麻珍蝶 Acraea issoria）',
  },
  {
    num: 9,
    family: 'Libytheidae',
    zhName: '喙蝶科',
    modernFamily: 'Nymphalidae',
    modernFamilyZh: '蛺蝶科',
    startPdf: 201,
    endPdf: 202,
    venationPdf: 202,
    venationTitle: '喙蝶科代表翅脈線描圖版（朴喙蝶 Libythea celtis）',
  },
  {
    num: 10,
    family: 'Riodinidae',
    zhName: '蜆蝶科',
    modernFamily: 'Riodinidae',
    modernFamilyZh: '蜆蝶科',
    startPdf: 203,
    endPdf: 210,
    venationPdf: 204,
    venationTitle: '蜆蝶科代表翅脈與外生殖器線描圖版（第一小蜆蝶 Polycaena princeps）',
  },
  {
    num: 11,
    family: 'Lycaenidae',
    zhName: '灰蝶科',
    modernFamily: 'Lycaenidae',
    modernFamilyZh: '灰蝶科',
    startPdf: 211,
    endPdf: 289,
    venationPdf: 224,
    venationTitle: '灰蝶科代表翅脈與外生殖器線描圖版（線灰蝶 Thecla betulae）',
  },
  {
    num: 12,
    family: 'Hesperiidae',
    zhName: '弄蝶科',
    modernFamily: 'Hesperiidae',
    modernFamilyZh: '弄蝶科',
    startPdf: 290,
    endPdf: 355,
    venationPdf: 293,
    venationTitle: '弄蝶科代表翅脈線描圖版（無趾弄蝶 Hasora anura）',
  },
];

const OVERVIEW_PLATES = [
  {
    pdfPage: 12,
    key: 'overview-venation',
    titleZh: '圖 1 蝴蝶翅脈脈相模式圖（康尼脈序 vs 數字脈序對照）',
    subtitleZh: '《中國蝴蝶分類與鑑定》總論說明（Comstock-Needham System）',
  },
  {
    pdfPage: 13,
    key: 'overview-pattern-genitalia',
    titleZh: '圖 2 蝴蝶翅面圖紋模式圖 ＆ 圖 3 雄性外生殖器模式圖',
    subtitleZh: '《中國蝴蝶分類與鑑定》總論說明（背兜／鉤突／顎突／瓣片／陽莖）',
  },
];

function proofZh(raw) {
  if (!raw) return '';
  let s = cnToHk(String(raw));
  s = s
    .replace(/風蝶/g, '鳳蝶')
    .replace(/蜆辣|蝦蝶|蝸蝶|蜿蝶|曳蝶/g, '蜆蝶')
    .replace(/峽蝶|鐵蝶|狹蝶/g, '蛺蝶')
    .replace(/弄辣|弄煤/g, '弄蝶')
    .replace(/灰辣|灰煤|灰螺/g, '灰蝶')
    .replace(/粉辣|粉煤/g, '粉蝶')
    .replace(/眼辣|眼菜/g, '眼蝶')
    .replace(/環辣|環螺/g, '環蝶')
    .replace(/斑辣/g, '斑蝶')
    .replace(/絹辣/g, '絹蝶')
    .replace(/雄佳外生殖器|雄性外生殖囂|雄性外生殖醬|雄性外生殖8/g, '雄性外生殖器')
    .replace(/翅脈脈相園|翅脈脈相岡|翅脈脈相圖/g, '翅脈脈相圖')
    .replace(/無鱗|少鱗/g, (m) => m)
    .replace(/發香鱗/g, '發香鱗')
    .replace(/陽基/g, '陽莖')
    .replace(/青突|養突|褒突|耄突/g, '囊突')
    .replace(/蘋突|顎突/g, '顎突')
    .replace(/背憲/g, '背兜')
    .replace(/抱髓|抱嚣|抱醬/g, '抱器')
    .replace(/下唇鬚/g, '下唇鬚')
    .replace(/中室端脈/g, '中室端脈')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return s;
}

function cleanLatinWord(w) {
  return String(w || '')
    .replace(/[^A-Za-z-]/g, '')
    .trim();
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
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

function getFamilyForPdfPage(pdfPage) {
  return (
    TRADITIONAL_FAMILIES.find((f) => pdfPage >= f.startPdf && pdfPage <= f.endPdf) ||
    null
  );
}

// Strip figure-caption clutter when reading continuous prose
function cleanProseLines(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    // Skip running page headers / footers & bare venation labels
    if (/^中国蝴蝶分类与鉴定$/.test(l)) continue;
    if (/^\d{1,3}$/.test(l)) continue;
    if (/^(?:Sc\+R[1-5]?|R[1-5]?|M[1-3]?|Cu[1-2y]?|Rs|2A|3A|1A|A|h|dc|ldc|mdc|udc|Cuz|Cuy|Sc|R|M)[,，。：:;]?$/i.test(l)) {
      continue;
    }
    if (/^[｜|].*[科亚族属]$/.test(l) && l.includes('・')) continue;
    if (/^[\u4e00-\u9fff]+科[・•·][\u4e00-\u9fff]+[亚族属]/.test(l)) continue;
    out.push(l);
  }
  return out;
}

/**
 * Parse a Chinese dichotomous key block (`1a ... / 1b ...`) into structured DichotomousKeyCouplet[].
 */
function parseDichotomousKeyLines(lines) {
  const rawLeads = [];
  // Match lead start: "1a ...", "1b ...", OCR typos like "la", "16", "Ib", "3h", "Sb", "46"
  const leadRe =
    /^(?:(\d{1,2})([ab6h])|(l|I)([ab])|(S)([ab]))[\s.、:：]+(.+)$/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(leadRe);
    if (m) {
      let num = 0;
      let side = 'a';
      let body = '';
      if (m[1]) {
        num = Number(m[1]);
        side = m[2] === 'a' ? 'a' : 'b';
        body = m[7];
      } else if (m[3]) {
        num = 1;
        side = m[4].toLowerCase() === 'a' ? 'a' : 'b';
        body = m[7];
      } else if (m[5]) {
        num = 5;
        side = m[6].toLowerCase() === 'a' ? 'a' : 'b';
        body = m[7];
      }
      if (num >= 1 && num <= 80) {
        rawLeads.push({ num, side, text: body.trim() });
        continue;
      }
    }
    // Continuation of previous lead
    if (rawLeads.length > 0 && !/^图\d+-/.test(line) && !/^\[|^〔/.test(line)) {
      rawLeads[rawLeads.length - 1].text += ' ' + line;
    }
  }

  // Group into couplets by number
  const byNum = new Map();
  for (const lead of rawLeads) {
    if (!byNum.has(lead.num)) byNum.set(lead.num, {});
    const slot = byNum.get(lead.num);
    if (lead.side === 'a' && !slot.a) slot.a = lead.text;
    else if (lead.side === 'b' && !slot.b) slot.b = lead.text;
  }

  function splitTarget(rawBody) {
    let cleaned = rawBody.replace(/[⋯…·•]{2,}/g, ' ··· ').replace(/\s+/g, ' ').trim();
    // Case 1: Ends with a next couplet integer (e.g. "··· 2" or " 3")
    const numTail = cleaned.match(/^(.*?)(?:···|\s+)\s*(\d{1,2})\s*$/);
    if (numTail && Number(numTail[2]) >= 2 && Number(numTail[2]) <= 80 && numTail[1].length >= 3) {
      return {
        description: proofZh(numTail[1].replace(/[·•⋯….\s]+$/, '')),
        nextCouplet: Number(numTail[2]),
      };
    }
    // Case 2: Ends with a taxon name (Chinese + optional Latin Genus/Species)
    const taxonTail = cleaned.match(
      /^(.*?)(?:···|[•·⋯…]+|\s{2,}|\s+)([\u4e00-\u9fff]{2,10}(?:亚科|族|属|群|蝶|弄蝶|灰蝶|粉蝶|凤蝶|蛱蝶|眼蝶|斑蝶|环蝶|蚬蝶|珍蝶|喙蝶|绢蝶)(?:\s+[A-Z][A-Za-z.\s()-]{2,40})?)$/
    );
    if (taxonTail && taxonTail[1].trim().length >= 3) {
      return {
        description: proofZh(taxonTail[1].replace(/[·•⋯….\s]+$/, '')),
        resultTaxon: proofZh(taxonTail[2].trim()),
      };
    }
    // Case 3: Latin binomial/genus at end
    const latinTail = cleaned.match(
      /^(.*?)\s+([\u4e00-\u9fff]{2,10}\s+[A-Z][a-z]+(?:\s+[a-z]+)?(?:\s*\([^)]+\))?)\s*$/
    );
    if (latinTail && latinTail[1].trim().length >= 3) {
      return {
        description: proofZh(latinTail[1].replace(/[·•⋯….\s]+$/, '')),
        resultTaxon: proofZh(latinTail[2].trim()),
      };
    }
    return {
      description: proofZh(cleaned),
    };
  }

  const couplets = [];
  const nums = [...byNum.keys()].sort((a, b) => a - b);
  for (const num of nums) {
    const pair = byNum.get(num);
    if (!pair.a || !pair.b) continue;
    const a = splitTarget(pair.a);
    const b = splitTarget(pair.b);
    if (!a.description || !b.description) continue;
    couplets.push({
      number: num,
      leadA: {
        label: `${num}a`,
        description: a.description,
        ...(a.nextCouplet ? { nextCouplet: a.nextCouplet } : {}),
        ...(a.resultTaxon ? { resultTaxon: a.resultTaxon } : {}),
      },
      leadB: {
        label: `${num}b`,
        description: b.description,
        ...(b.nextCouplet ? { nextCouplet: b.nextCouplet } : {}),
        ...(b.resultTaxon ? { resultTaxon: b.resultTaxon } : {}),
      },
    });
  }
  return couplets;
}

function renderPlates() {
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  const plateDefs = [
    ...OVERVIEW_PLATES.map((p) => ({
      id: `cnbutt-plt-${p.key}`,
      key: p.key,
      pdfPage: p.pdfPage,
      bookPage: p.pdfPage > 26 ? p.pdfPage - 26 : p.pdfPage,
      titleZh: p.titleZh,
      subtitleZh: p.subtitleZh,
      familyKey: null,
    })),
    ...TRADITIONAL_FAMILIES.map((f) => ({
      id: `cnbutt-plt-${f.family.toLowerCase()}`,
      key: f.family.toLowerCase(),
      pdfPage: f.venationPdf,
      bookPage: f.venationPdf - 26,
      titleZh: f.venationTitle,
      subtitleZh: `《中國蝴蝶分類與鑑定》${f.zhName} ${f.family}（現代歸入${f.modernFamilyZh} · P.${f.venationPdf - 26}）`,
      familyKey: f.family.toLowerCase(),
      modernFamilyKey: f.modernFamily.toLowerCase(),
    })),
  ];

  const jobs = plateDefs.map((d) => ({
    id: d.id,
    pdf: PDF_PATH,
    page: d.pdfPage,
    out: path.join(THUMB_DIR, `${d.id}.jpg`),
    maxWidth: 860,
    quality: 0.58,
  }));

  const jobsPath = path.join(THUMB_DIR, 'thumb-jobs.json');
  fs.writeFileSync(jobsPath, JSON.stringify(jobs, null, 2));
  execFileSync(HELPER_BIN, ['--batch-thumbs', jobsPath], { stdio: 'inherit' });

  const plates = [];
  const byFamily = {};
  for (const d of plateDefs) {
    const imgPath = path.join(THUMB_DIR, `${d.id}.jpg`);
    if (!fs.existsSync(imgPath)) continue;
    const b64 = fs.readFileSync(imgPath).toString('base64');
    const item = {
      id: d.id,
      key: d.key,
      titleZh: d.titleZh,
      subtitleZh: d.subtitleZh,
      bookPage: d.bookPage,
      pdfPage: d.pdfPage,
      dataUri: `data:image/jpeg;base64,${b64}`,
    };
    plates.push(item);
    if (d.familyKey) {
      byFamily[d.familyKey] = item;
      if (d.modernFamilyKey && !byFamily[d.modernFamilyKey]) {
        byFamily[d.modernFamilyKey] = item;
      }
    }
  }
  return { plates, byFamily };
}

function main() {
  const files = fs
    .readdirSync(OCR_DIR)
    .filter((f) => f.startsWith('cn-butt-') && f.endsWith('.json'))
    .sort();
  if (files.length === 0) {
    throw new Error(`No cn-butt-*.json OCR files found in ${OCR_DIR}`);
  }

  const allPages = [];
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(OCR_DIR, f), 'utf8'));
    allPages.push(...(j.pages || []));
  }
  allPages.sort((a, b) => a.page - b.page);
  console.log(`Loaded ${allPages.length} OCR pages for Book #17.`);

  // Load HK official Lepidoptera genera to help resolve OCR typos & build mentions
  const hkInsectsPath = path.join(VAULT_SRC_DIR, 'checklist-insects.json');
  const hkButterfliesByGenus = new Map();
  if (fs.existsSync(hkInsectsPath)) {
    const insects = JSON.parse(fs.readFileSync(hkInsectsPath, 'utf8'));
    const buttFams = new Set([
      'papilionidae',
      'pieridae',
      'nymphalidae',
      'riodinidae',
      'lycaenidae',
      'hesperiidae',
    ]);
    for (const row of insects) {
      const fam = String(row[7] || '').toLowerCase();
      if (!buttFams.has(fam)) continue;
      const genus = String(row[16] || String(row[1] || '').split(/\s+/)[0] || '').trim();
      if (!genus) continue;
      const gl = genus.toLowerCase();
      if (!hkButterfliesByGenus.has(gl)) hkButterfliesByGenus.set(gl, []);
      hkButterfliesByGenus.get(gl).push({
        sci: String(row[1] || ''),
        zh: String(row[10] || ''),
        genus,
        genusZh: String(row[17] || ''),
        family: String(row[7] || ''),
      });
    }
  }

  // 1) Parse Family descriptions, Genus accounts, and Dichotomous Keys per traditional family
  const familiesByName = {};
  const generaByName = {};
  const keysByNodeKey = {};
  const seenKeyIds = new Set();

  function addKeyToNode(nodeKey, keyObj) {
    const k = nodeKey.toLowerCase();
    if (!keysByNodeKey[k]) keysByNodeKey[k] = [];
    if (!keysByNodeKey[k].some((x) => x.id === keyObj.id)) {
      keysByNodeKey[k].push(keyObj);
    }
  }

  let totalKeys = 0;

  for (const fam of TRADITIONAL_FAMILIES) {
    const famPages = allPages.filter(
      (p) => p.page >= fam.startPdf && p.page <= fam.endPdf
    );

    // Combine prose lines with page markers
    const taggedLines = [];
    for (const p of famPages) {
      const lines = cleanProseLines(p.text);
      for (const l of lines) {
        taggedLines.push({ pdfPage: p.page, text: l });
      }
    }

    // Extract family intro description (between family start and first key or genus)
    const introParts = [];
    for (const item of taggedLines.slice(0, 60)) {
      if (
        /检索|分属|分亚科|分族/.test(item.text) ||
        /^[\u4e00-\u9fff]{1,8}属\s+[A-Z][a-z]+/.test(item.text)
      ) {
        break;
      }
      if (/^[一二三四五六七八九十]+、|^[A-Z]{5,}$/.test(item.text)) continue;
      introParts.push(item.text);
    }
    const famDescZh = proofZh(introParts.join('').slice(0, 900));

    // Extract Genus blocks & Dichotomous Keys across this family
    let currentSubfamilyZh = '';
    let currentTribeZh = '';
    let currentGenus = null;
    let currentGenusLines = [];

    function flushGenus() {
      if (!currentGenus) return;
      const body = currentGenusLines.join('\n');
      const flat = body.replace(/\n+/g, '');
      const typeMatch = body.match(/模式种[：:]\s*([^\n]+)/);
      const genMatch = flat.match(/(雄性?外生殖[器嚣酱8]?[^。]*。)/);
      const hostMatch = flat.match(/(寄主[^。]*。)/);
      const countMatch = flat.match(/((?:全世界|中国)已知[^。]*。)/);

      // Extract clean diagnosis (strip key lines, type species, brackets)
      const diagLines = currentGenusLines.filter(
        (l) =>
          !/^模式种[：:]/.test(l) &&
          !/^中国.{1,16}检索/.test(l) &&
          !/^(?:\d{1,2}|l|I|S)[ab6h][\s.、:：]/.test(l) &&
          !/^图\d+-/.test(l) &&
          !/^\[|^〔/.test(l)
      );
      const diagnosisZh = proofZh(diagLines.join('').slice(0, 750));
      const gKey = currentGenus.genus.toLowerCase();
      if (
        !generaByName[gKey] ||
        diagnosisZh.length > (generaByName[gKey].diagnosisZh || '').length
      ) {
        generaByName[gKey] = {
          genus: currentGenus.genus,
          zhName: proofZh(currentGenus.zhName),
          ...(currentGenus.authorYear ? { authorYear: currentGenus.authorYear } : {}),
          ...(typeMatch ? { typeSpecies: typeMatch[1].trim().slice(0, 90) } : {}),
          traditionalFamily: fam.family,
          traditionalFamilyZh: fam.zhName,
          modernFamily: fam.modernFamily,
          modernFamilyZh: fam.modernFamilyZh,
          ...(currentSubfamilyZh ? { subfamilyZh: proofZh(currentSubfamilyZh) } : {}),
          ...(currentTribeZh ? { tribeZh: proofZh(currentTribeZh) } : {}),
          diagnosisZh,
          ...(genMatch ? { genitaliaZh: proofZh(genMatch[1]) } : {}),
          ...(hostMatch ? { hostPlantsZh: proofZh(hostMatch[1]) } : {}),
          ...(countMatch ? { speciesCountNote: proofZh(countMatch[1]) } : {}),
          bookPage: currentGenus.pdfPage - 26,
          pdfPage: currentGenus.pdfPage,
          chapterId: `cnbutt-${fam.family.toLowerCase()}`,
        };
      }
      currentGenus = null;
      currentGenusLines = [];
    }

    // Track keys inside this family
    let activeKey = null;
    function flushKey() {
      if (!activeKey) return;
      const couplets = parseDichotomousKeyLines(activeKey.lines);
      if (couplets.length >= 1) {
        const keyId = `key-cnbutt-${fam.family.toLowerCase()}-${activeKey.pdfPage}-${seenKeyIds.size + 1}`;
        seenKeyIds.add(keyId);
        const titleZh = proofZh(activeKey.title);
        const isGenusKey = Boolean(activeKey.genusTarget) && /分种检索/.test(activeKey.title);
        const nodeKey = isGenusKey
          ? `genus:${activeKey.genusTarget.toLowerCase()}`
          : `family:${fam.modernFamily.toLowerCase()}`;
        const keyObj = {
          id: keyId,
          nodeKey,
          rank: isGenusKey ? 'genus' : 'family',
          taxonSciName: isGenusKey ? activeKey.genusTarget : fam.modernFamily,
          taxonZhName: isGenusKey ? proofZh(activeKey.genusZhTarget || '') : fam.modernFamilyZh,
          bookId: 'cn-butterflies-1998',
          bookPage: activeKey.pdfPage - 26,
          title:
            fam.family !== fam.modernFamily && !isGenusKey
              ? `${titleZh}（原歸${fam.zhName}）`
              : titleZh,
          source: `周堯《中國蝴蝶分類與鑑定》P.${activeKey.pdfPage - 26}`,
          couplets,
          updatedAt: '2026-12-29T14:00:00Z',
        };
        addKeyToNode(nodeKey, keyObj);
        // Also attach traditional family keys under the traditional family name if different
        if (!isGenusKey && fam.family !== fam.modernFamily) {
          addKeyToNode(`family:${fam.family.toLowerCase()}`, keyObj);
        }
        totalKeys++;
      }
      activeKey = null;
    }

    const genusHeaderRe =
      /^([\u4e00-\u9fff]{1,8}[属瓜展])\s+([A-Z][a-z]{2,24})(?:\s+([A-Z][A-Za-z.\s,&()-]{2,40},?\s*\d{4})|\s+([A-Z][A-Za-z.\s,&-]{2,30}))?$/;
    const keyHeaderRe = /^(?:附[：:]\s*)?(中国.{2,24}检索表?)$/;

    for (const item of taggedLines) {
      const line = item.text;

      // Subfamily / Tribe headings
      if (/^[\u4e00-\u9fff]{2,8}亚科$/.test(line)) {
        flushKey();
        currentSubfamilyZh = line;
        continue;
      }
      if (/^[\u4e00-\u9fff]{2,8}族$/.test(line)) {
        flushKey();
        currentTribeZh = line;
        continue;
      }

      // Dichotomous key heading
      const km = line.match(keyHeaderRe);
      if (km) {
        flushKey();
        activeKey = {
          title: km[1],
          pdfPage: item.pdfPage,
          genusTarget: currentGenus?.genus || null,
          genusZhTarget: currentGenus?.zhName || null,
          lines: [],
        };
        continue;
      }

      // Genus heading
      const gm = line.match(genusHeaderRe);
      if (gm && !/模式种|异名|彩图|检索/.test(line)) {
        let gLat = cleanLatinWord(gm[2]);
        if (gLat.length >= 3 && /^[A-Z][a-z]+$/.test(gLat)) {
          // Fuzzy-correct 1-2 char OCR genus typos against HK official butterfly genera
          const glLower = gLat.toLowerCase();
          if (!hkButterfliesByGenus.has(glLower) && gLat.length >= 5) {
            let bestG = null;
            let bestD = 2;
            for (const [hkGl, list] of hkButterfliesByGenus.entries()) {
              if (hkGl[0] !== glLower[0]) continue;
              const d = levenshtein(glLower, hkGl);
              if (d < bestD || (d === 1 && bestD === 2)) {
                bestD = d;
                bestG = list[0].genus;
              }
            }
            if (bestG) gLat = bestG;
          }
          flushKey();
          flushGenus();
          const zhFixed = gm[1].replace(/[瓜展]$/, '属');
          currentGenus = {
            zhName: zhFixed,
            genus: gLat,
            authorYear: (gm[3] || gm[4] || '').trim(),
            pdfPage: item.pdfPage,
          };
          continue;
        }
      }

      if (activeKey) {
        // Stop collecting key if we hit prose footnote / figure block that clearly ends key
        if (/^\[|^〔|^\*/.test(line) && activeKey.lines.length >= 2) {
          flushKey();
        } else {
          activeKey.lines.push(line);
        }
      }

      if (currentGenus) {
        currentGenusLines.push(line);
      }
    }
    flushKey();
    flushGenus();

    const famGeneraCount = Object.values(generaByName).filter(
      (g) => g.traditionalFamily === fam.family
    ).length;

    const famProfile = {
      family: fam.family,
      modernFamily: fam.modernFamily,
      zhName: fam.zhName,
      descriptionZh: famDescZh,
      bookPage: fam.startPdf - 26,
      pdfPage: fam.startPdf,
      genusCount: famGeneraCount,
      hasVenationPlate: true,
    };
    familiesByName[fam.family.toLowerCase()] = famProfile;
  }

  // Enrich modern Nymphalidae & Papilionidae summaries to mention merged traditional families
  if (familiesByName['nymphalidae']) {
    const mergedCount = Object.values(generaByName).filter(
      (g) => g.modernFamily === 'Nymphalidae'
    ).length;
    familiesByName['nymphalidae'].genusCount = mergedCount;
    familiesByName['nymphalidae'].descriptionZh =
      `【現代分類合併收錄周堯書中斑蝶科、環蝶科、眼蝶科、蛺蝶科、珍蝶科及喙蝶科，共 ${mergedCount} 屬】\n` +
      familiesByName['nymphalidae'].descriptionZh;
  }
  if (familiesByName['papilionidae']) {
    const mergedCount = Object.values(generaByName).filter(
      (g) => g.modernFamily === 'Papilionidae'
    ).length;
    familiesByName['papilionidae'].genusCount = mergedCount;
    familiesByName['papilionidae'].descriptionZh =
      `【現代分類合併收錄周堯書中鳳蝶科與絹蝶科，共 ${mergedCount} 屬】\n` +
      familiesByName['papilionidae'].descriptionZh;
  }

  // Add top-level Order:Lepidoptera butterfly 12-family guide key
  const lepiFamilyKey = {
    id: 'key-cnbutt-order-lepidoptera-families',
    nodeKey: 'order:lepidoptera',
    rank: 'order',
    taxonSciName: 'Lepidoptera',
    taxonZhName: '鱗翅目（蝶類 6 大現代科 / 傳統 12 科）',
    bookId: 'cn-butterflies-1998',
    bookPage: 1,
    title: '中國蝴蝶 6 大現代科（傳統 12 科）總覽檢索表（依《中國蝴蝶分類與鑑定》）',
    source: '周堯《中國蝴蝶分類與鑑定》各科總論綜合',
    updatedAt: '2026-12-29T14:00:00Z',
    couplets: [
      {
        number: 1,
        leadA: {
          label: '1a',
          description: '觸角基部遠離，末端多呈鉤狀；前翅所有脈紋均直接從中室分出（無分叉）',
          resultTaxon: '弄蝶科 Hesperiidae',
        },
        leadB: {
          label: '1b',
          description: '觸角基部接近，末端呈棒狀或錘狀；前翅部分 R 脈具分叉',
          nextCouplet: 2,
        },
      },
      {
        number: 2,
        leadA: {
          label: '2a',
          description: '前足發育正常具爪，雌雄 6 足均可行走',
          nextCouplet: 3,
        },
        leadB: {
          label: '2b',
          description: '前足不同程度退化（至少雄蝶前足縮短無爪，不行走）',
          nextCouplet: 4,
        },
      },
      {
        number: 3,
        leadA: {
          label: '3a',
          description: '前足脛節具明顯前脛突；後翅僅有 1 條臀脈（2A），內緣常向內凹或具褶',
          resultTaxon: '鳳蝶科 Papilionidae（含絹蝶科）',
        },
        leadB: {
          label: '3b',
          description: '前足脛節無前脛突；後翅具 2 條臀脈（2A、3A）；爪分叉成兩半',
          resultTaxon: '粉蝶科 Pieridae',
        },
      },
      {
        number: 4,
        leadA: {
          label: '4a',
          description: '雌雄前足皆顯著退化縮短成刷狀、貼於胸前（僅用中後足站立）；中大型蝶類',
          resultTaxon: '蛺蝶科 Nymphalidae（含斑蝶／環蝶／眼蝶／珍蝶／喙蝶）',
        },
        leadB: {
          label: '4b',
          description: '雄蝶前足退化（或部分退化），雌蝶前足發育正常可行走；多為小型蝶類',
          nextCouplet: 5,
        },
      },
      {
        number: 5,
        leadA: {
          label: '5a',
          description: '後翅前緣具肩脈（h），觸角基部不侵入複眼邊緣凹刻；雄蝶前足極度退化無爪',
          resultTaxon: '蜆蝶科 Riodinidae',
        },
        leadB: {
          label: '5b',
          description: '後翅無肩脈，複眼內側緣緊貼觸角基部常有凹刻與白環；小型具金屬光澤或尾突',
          resultTaxon: '灰蝶科 Lycaenidae',
        },
      },
    ],
  };
  addKeyToNode('order:lepidoptera', lepiFamilyKey);
  totalKeys++;

  // Build generaList for Tree of Life injection
  const generaList = Object.values(generaByName)
    .map((g) => ({
      genus: g.genus,
      genusZh: g.zhName,
      family: g.modernFamily,
      familyZh: g.modernFamilyZh,
    }))
    .sort((a, b) => a.genus.localeCompare(b.genus));

  // Build Literature chapters: Intro (P.9-14) + 12 traditional families
  const chapters = [];
  const introPages = allPages
    .filter((p) => p.page >= 9 && p.page <= 14 && (p.text || '').trim().length > 20)
    .map((p) => ({
      p: p.page,
      text: proofZh(p.text),
      mentions: [],
    }));
  if (introPages.length > 0) {
    chapters.push({
      id: 'cnbutt-intro',
      issueNumber: 0,
      issueLabel: '前言與分類形態說明（翅脈／外生殖器）',
      dateLabel: '總論',
      filename: '中国蝴蝶分类与鉴定.pdf',
      highlightTitle: '康尼脈序系統（Comstock-Needham）與雄性外生殖器術語圖說',
      pageCount: introPages.length,
      mentionedSpeciesCount: 0,
      mentionedSpecies: [],
      pages: introPages,
    });
  }

  for (const fam of TRADITIONAL_FAMILIES) {
    const famPages = allPages.filter(
      (p) => p.page >= fam.startPdf && p.page <= fam.endPdf
    );
    const chapMentionMap = new Map();
    const renderedPages = famPages.map((pg) => {
      const txt = proofZh(pg.text || '');
      const mentions = [];
      // Match HK butterfly species names & genera mentioned on this page
      for (const [gl, spArr] of hkButterfliesByGenus.entries()) {
        if (!txt.toLowerCase().includes(gl)) continue;
        for (const sp of spArr) {
          const binLower = sp.sci.toLowerCase();
          const terms = [];
          if (sp.zh && sp.zh.length >= 2 && txt.includes(sp.zh)) terms.push(sp.zh);
          if (txt.toLowerCase().includes(binLower)) terms.push(sp.sci);
          if (terms.length > 0) {
            const m = { k: binLower, s: sp.sci, z: sp.zh, t: terms };
            mentions.push(m);
            if (!chapMentionMap.has(binLower)) {
              chapMentionMap.set(binLower, { k: binLower, s: sp.sci, z: sp.zh });
            }
          }
        }
      }
      return {
        p: pg.page - 26,
        text: txt,
        mentions: mentions.slice(0, 20),
      };
    });

    const mentionedArr = [...chapMentionMap.values()];
    chapters.push({
      id: `cnbutt-${fam.family.toLowerCase()}`,
      issueNumber: fam.num,
      issueLabel: `${fam.num}. ${fam.zhName} ${fam.family}${
        fam.family !== fam.modernFamily ? `（現代：${fam.modernFamilyZh}）` : ''
      }`,
      dateLabel: `P.${fam.startPdf - 26}–${fam.endPdf - 26}`,
      filename: '中国蝴蝶分类与鉴定.pdf',
      highlightTitle: `${fam.zhName}分亞科／分族／分屬／分種檢索表與形態記述`,
      pageCount: renderedPages.length,
      mentionedSpeciesCount: mentionedArr.length,
      mentionedSpecies: mentionedArr,
      pages: renderedPages,
    });
  }

  // Render 14 overview + 12-family venation plates
  const { plates, byFamily } = renderPlates();

  fs.mkdirSync(VAULT_SRC_DIR, { recursive: true });
  const indexBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: '《中國蝴蝶分類與鑑定》',
    sourceTitleEn: 'Classification and Identification of Chinese Butterflies',
    authors: '周堯 著',
    publisher: '河南科學技術出版社（1998）',
    totalFamilies: TRADITIONAL_FAMILIES.length,
    totalGenera: generaList.length,
    totalKeys,
    familiesByName,
    generaByName,
    generaList,
    keysByNodeKey,
    chapters,
  };

  const platesBundle = {
    generatedAt: new Date().toISOString(),
    totalPlates: plates.length,
    byFamily,
    plates,
  };

  const idxOut = path.join(VAULT_SRC_DIR, 'cn-butterflies-index.json');
  const pltOut = path.join(VAULT_SRC_DIR, 'cn-butterflies-plates.json');
  fs.writeFileSync(idxOut, JSON.stringify(indexBundle));
  fs.writeFileSync(pltOut, JSON.stringify(platesBundle));

  const idxMb = (fs.statSync(idxOut).size / 1024 / 1024).toFixed(2);
  const pltMb = (fs.statSync(pltOut).size / 1024 / 1024).toFixed(2);
  console.log(`\n=== Book #17《中國蝴蝶分類與鑑定》Ingestion Complete ===`);
  console.log(`Traditional families: ${TRADITIONAL_FAMILIES.length}`);
  console.log(`Parsed genera: ${generaList.length}`);
  console.log(`Structured dichotomous keys: ${totalKeys} across ${Object.keys(keysByNodeKey).length} Tree of Life nodes`);
  console.log(`Literature chapters: ${chapters.length}`);
  console.log(`Venation & overview plates: ${plates.length}`);
  console.log(`Output sizes: index=${idxMb} MB, plates=${pltMb} MB`);
}

main();
