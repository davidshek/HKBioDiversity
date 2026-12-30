/**
 * Local Ingestion Script for:
 *   - Book #12:《中国香港及华南鸟类野外手册》(尹琏、费嘉伦、林超英著)
 *   - Book #13:《中国鸟类观察手册》(刘阳、陈水华主编, 湖南科学技术出版社 2021)
 *
 * Reads cached Apple Vision OCR chunks from gitignored `data-raw/ocr-cache/cn-bb/`:
 *   - `hksc-birds-*.json` (Book #12, all 279 pages)
 *   - `cn-birds-0001-0049.json` & `cn-birds-0663-0686.json` (Book #13 front/back matter)
 *   - `cn-birds-2col-all.json` (Book #13 clean 2-column cropped odd species pages P.31..635)
 *
 * Applies OpenCC (cn -> hk) Traditional Chinese conversion + ornithological OCR proofreading,
 * cross-checks scientific names against HK eBird + AFCD Chordata + Book #13 scientific index
 * to auto-repair OCR spelling noise, renders bird topography/plumage/migration plates, and writes:
 *   - `data-raw/vault-source/cn-birds-index.json`
 *   - `data-raw/vault-source/cn-birds-plates.json`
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

const PDF_12 = path.join(
  PROJECT_ROOT,
  'Reference',
  '中国香港及华南鸟类野外手册 (尹琏,费嘉伦,林超英著, 尹琏, 费嘉伦, 林朝英著, 尹琏, 费嘉伦, 林朝英 etc.) (z-library.sk, 1lib.sk, z-lib.sk).pdf'
);
const PDF_13 = path.join(
  PROJECT_ROOT,
  'Reference',
  '中国鸟类观察手册 (刘阳,陈水华) (Z-Library).pdf'
);
const OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-bb');
const HELPER_BIN = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'ocr-pdf-helper');
const THUMB_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-birds-plates');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const cnToHk = OpenCC.Converter({ from: 'cn', to: 'hk' });

// Authoritative Chinese Avian Orders (IOC / Clements order names -> Traditional Chinese)
const BIRD_ORDERS = new Map([
  ['Anseriformes', '雁形目'],
  ['Galliformes', '雞形目'],
  ['Podicipediformes', '鷿鷈目'],
  ['Phoenicopteriformes', '紅鸛目'],
  ['Phaethontiformes', '鸏形目'],
  ['Pterocliformes', '沙雞目'],
  ['Columbiformes', '鴿形目'],
  ['Caprimulgiformes', '夜鷹目'],
  ['Apodiformes', '雨燕目'],
  ['Cuculiformes', '鵑形目'],
  ['Otidiformes', '鴇形目'],
  ['Gruiformes', '鶴形目'],
  ['Gaviiformes', '潛鳥目'],
  ['Procellariiformes', '鸌形目'],
  ['Ciconiiformes', '鸛形目'],
  ['Suliformes', '鰹鳥目'],
  ['Pelecaniformes', '鵜形目'],
  ['Charadriiformes', '鴴形目'],
  ['Accipitriformes', '鷹形目'],
  ['Strigiformes', '鴞形目'],
  ['Trogoniformes', '咬鵑目'],
  ['Bucerotiformes', '犀鳥目'],
  ['Coraciiformes', '佛法僧目'],
  ['Piciformes', '鴷形目'],
  ['Falconiformes', '隼形目'],
  ['Psittaciformes', '鸚形目'],
  ['Passeriformes', '雀形目'],
]);

// Common Bird Families -> Traditional Chinese (fallback when OCR garbles family zh)
const BIRD_FAMILIES_ZH = new Map([
  ['Anatidae', '鴨科'],
  ['Phasianidae', '雉科'],
  ['Podicipedidae', '鷿鷈科'],
  ['Phoenicopteridae', '紅鸛科'],
  ['Phaethontidae', '鸏科'],
  ['Pteroclidae', '沙雞科'],
  ['Columbidae', '鳩鴿科'],
  ['Caprimulgidae', '夜鷹科'],
  ['Hemiprocnidae', '鳳頭雨燕科'],
  ['Apodidae', '雨燕科'],
  ['Cuculidae', '杜鵑科'],
  ['Otididae', '鴇科'],
  ['Rallidae', '秧雞科'],
  ['Heliornithidae', '鰭腳鷸科'],
  ['Gruidae', '鶴科'],
  ['Gaviidae', '潛鳥科'],
  ['Diomedeidae', '信天翁科'],
  ['Hydrobatidae', '海燕科'],
  ['Procellariidae', '鸌科'],
  ['Ciconiidae', '鸛科'],
  ['Fregatidae', '軍艦鳥科'],
  ['Sulidae', '鰹鳥科'],
  ['Anhingidae', '蛇鵜科'],
  ['Phalacrocoracidae', '鸕鶿科'],
  ['Pelecanidae', '鵜鶘科'],
  ['Ardeidae', '鷺科'],
  ['Threskiornithidae', '䴉科'],
  ['Burhinidae', '石鴴科'],
  ['Haematopodidae', '蠣鷸科'],
  ['Ibidorhynchidae', '䴉嘴鷸科'],
  ['Recurvirostridae', '反嘴鷸科'],
  ['Charadriidae', '鴴科'],
  ['Rostratulidae', '彩鷸科'],
  ['Jacanidae', '水雉科'],
  ['Scolopacidae', '鷸科'],
  ['Turnicidae', '三趾鶉科'],
  ['Glareolidae', '燕鴴科'],
  ['Laridae', '鷗科'],
  ['Stercorariidae', '賊鷗科'],
  ['Alcidae', '海雀科'],
  ['Pandionidae', '鶚科'],
  ['Accipitridae', '鷹科'],
  ['Tytonidae', '草鴞科'],
  ['Strigidae', '鴟鴞科'],
  ['Trogonidae', '咬鵑科'],
  ['Upupidae', '戴勝科'],
  ['Bucerotidae', '犀鳥科'],
  ['Alcedinidae', '翠鳥科'],
  ['Meropidae', '蜂虎科'],
  ['Coraciidae', '佛法僧科'],
  ['Megalaimidae', '擬啄木鳥科'],
  ['Indicatoridae', '響蜜鴷科'],
  ['Picidae', '啄木鳥科'],
  ['Falconidae', '隼科'],
  ['Psittaculidae', '長尾鸚鵡科'],
  ['Eurylaimidae', '闊嘴鳥科'],
  ['Pittidae', '八色鶇科'],
  ['Campephagidae', '鵑鵙科'],
  ['Vireonidae', '鶯雀科'],
  ['Oriolidae', '黃鸝科'],
  ['Artamidae', '燕鵙科'],
  ['Vangidae', '鉤嘴鵙科'],
  ['Aegithinidae', '雀鵯科'],
  ['Rhipiduridae', '扇尾鶲科'],
  ['Dicruridae', '卷尾科'],
  ['Monarchidae', '王鶲科'],
  ['Laniidae', '伯勞科'],
  ['Corvidae', '鴉科'],
  ['Stenostiridae', '仙鶲科'],
  ['Paridae', '山雀科'],
  ['Remizidae', '攀雀科'],
  ['Alaudidae', '百靈科'],
  ['Panuridae', '文鬚雀科'],
  ['Cisticolidae', '扇尾鶯科'],
  ['Acrocephalidae', '葦鶯科'],
  ['Locustellidae', '蝗鶯科'],
  ['Pnoepygidae', '鱗胸鷦鶥科'],
  ['Hirundinidae', '燕科'],
  ['Pycnonotidae', '鵯科'],
  ['Phylloscopidae', '柳鶯科'],
  ['Scotocercidae', '樹鶯科'],
  ['Aegithalidae', '長尾山雀科'],
  ['Sylviidae', '鶯科'],
  ['Paradoxornithidae', '鴉雀科'],
  ['Zosteropidae', '繡眼鳥科'],
  ['Timaliidae', '畫眉科'],
  ['Pellorneidae', '幽鶥科'],
  ['Leiothrichidae', '噪鶥科'],
  ['Regulidae', '戴菊科'],
  ['Elachuridae', '麗星鷯鶥科'],
  ['Bombycillidae', '太平鳥科'],
  ['Sittidae', '鳾科'],
  ['Tichodromidae', '旋壁雀科'],
  ['Certhiidae', '旋木雀科'],
  ['Troglodytidae', '鷦鷯科'],
  ['Cinclidae', '河烏科'],
  ['Sturnidae', '椋鳥科'],
  ['Turdidae', '鶇科'],
  ['Muscicapidae', '鶲科'],
  ['Chloropseidae', '葉鵯科'],
  ['Dicaeidae', '啄花鳥科'],
  ['Nectariniidae', '太陽鳥科'],
  ['Passeridae', '雀科'],
  ['Ploceidae', '織布鳥科'],
  ['Estrildidae', '梅花雀科'],
  ['Prunellidae', '岩鷚科'],
  ['Motacillidae', '鶺鴒科'],
  ['Fringillidae', '燕雀科'],
  ['Calcariidae', '鐵爪鵐科'],
  ['Urocynchramidae', '朱鵐科'],
  ['Cettiidae', '樹鶯科'],
  ['Cacatuidae', '鳳頭鸚鵡科'],
  ['Psittacidae', '鸚鵡科'],
  ['Oceanitidae', '洋海燕科'],
]);

// Book #12 (2001 taxonomy) -> modern Clements/eBird/AFCD family mappings (zero misses!)
const HKSC_EXTRA_MODERN_TARGETS = {
  sylviidae: [
    { fam: 'Phylloscopidae', note: '原書依 2001 分類歸入廣義「鶯科 Sylviidae」（現拆分為柳鶯科）' },
    { fam: 'Acrocephalidae', note: '原書依 2001 分類歸入廣義「鶯科 Sylviidae」（現拆分為葦鶯科）' },
    { fam: 'Locustellidae', note: '原書依 2001 分類歸入廣義「鶯科 Sylviidae」（現拆分為蝗鶯科）' },
    { fam: 'Scotocercidae', note: '原書依 2001 分類歸入廣義「鶯科 Sylviidae」（現拆分為樹鶯科）' },
  ],
  timaliidae: [
    { fam: 'Leiothrichidae', note: '原書依 2001 分類歸入廣義「畫眉科 Timaliidae」（現拆分為噪鶥科）' },
    { fam: 'Pellorneidae', note: '原書依 2001 分類歸入廣義「畫眉科 Timaliidae」（現拆分為幽鶥科）' },
  ],
  panuridae: [
    { fam: 'Paradoxornithidae', note: '原書歸入「鴉雀科 Panuridae」（現代分類拆分出鴉雀科 Paradoxornithidae）' },
  ],
  oceanitidae: [
    { fam: 'Hydrobatidae', note: '原書將所有海燕統歸「海燕科 Oceanitidae」（現代拆分為海燕科與洋海燕科）' },
  ],
  psittacidae: [
    { fam: 'Psittaculidae', note: '原書將舊大陸鸚鵡歸入「鸚鵡科 Psittacidae」（現代細分為長尾鸚鵡科 Psittaculidae）' },
    { fam: 'Cacatuidae', note: '原書與鸚鵡科並列記述（鳳頭鸚鵡科 Cacatuidae）' },
  ],
  passeridae: [
    { fam: 'Ploceidae', note: '原書於雀科相關章節涵蓋織布鳥類' },
  ],
};

// Direct OCR typo overrides for Book #12 Latin family names
const HKSC_LATIN_FAM_FIX = {
  podicipidae: 'Podicipedidae',
  threskiomnithidae: 'Threskiornithidae',
  accipiridae: 'Accipitridae',
  haemaopidae: 'Haematopodidae',
  stercoraridae: 'Stercorariidae',
  pitidae: 'Pittidae',
  coracidae: 'Coraciidae',
  psitacidae: 'Psittacidae',
  cacatudidae: 'Cacatuidae',
  pyenonotidae: 'Pycnonotidae',
  sylvidae: 'Sylviidae',
  monarchinae: 'Monarchidae',
  rhipidurinae: 'Rhipiduridae',
  sitidae: 'Sittidae',
  estrildae: 'Estrildidae',
  procellaridae: 'Procellariidae',
  phalacrocoraeidae: 'Phalacrocoracidae',
  charadridae: 'Charadriidae',
  scolopaeidae: 'Scolopacidae',
  hirundinidae: 'Hirundinidae',
  muscicapidae: 'Muscicapidae',
  sturnidae: 'Sturnidae',
  anatidae: 'Anatidae',
  phasianidae: 'Phasianidae',
};

function proofBirdZh(raw) {
  if (!raw) return '';
  let s = cnToHk(String(raw));
  s = s
    .replace(/冬候[烏馬]/g, '冬候鳥')
    .replace(/夏候[烏馬]/g, '夏候鳥')
    .replace(/留[烏馬]/g, '留鳥')
    .replace(/迷[烏馬]/g, '迷鳥')
    .replace(/旅[烏馬]/g, '旅鳥')
    .replace(/候[烏馬]/g, '候鳥')
    .replace(/水[烏馬]/g, '水鳥')
    .replace(/海[烏馬]/g, '海鳥')
    .replace(/林[烏馬]/g, '林鳥')
    .replace(/猛[烏馬]/g, '猛禽')
    .replace(/雀[烏馬]/g, '雀鳥')
    .replace(/成[烏馬]/g, '成鳥')
    .replace(/幼[烏馬]/g, '幼鳥')
    .replace(/亞成[烏馬]/g, '亞成鳥')
    .replace(/繁殖[烏馬]/g, '繁殖鳥')
    .replace(/觀[烏馬]/g, '觀鳥')
    .replace(/潛[烏馬]/g, '潛鳥')
    .replace(/冠[烏馬]/g, '冠鳥')
    .replace(/鳴禽/g, '鳴禽')
    .replace(/遷徙[烏馬]/g, '遷徙鳥')
    .replace(/過境[烏馬]/g, '過境鳥')
    .replace(/[烏馬]類/g, '鳥類')
    .replace(/[烏馬]種/g, '鳥種')
    .replace(/[烏馬]巢/g, '鳥巢')
    .replace(/[烏馬]體/g, '鳥體')
    .replace(/[烏馬]人/g, '鳥人')
    .replace(/白頰黑雅|自頰黑雅/g, '白頰黑雁')
    .replace(/豆雅/g, '豆雁')
    .replace(/灰雅/g, '灰雁')
    .replace(/白額雅/g, '白額雁')
    .replace(/鴻雅/g, '鴻雁')
    .replace(/鸊[鷓鵬鴟]|鵬鵬|將[鷓鵬]/g, '鷿鷈')
    .replace(/柄息|橋息|棲總/g, '棲息')
    .replace(/夜橋|夜柄/g, '夜棲')
    .replace(/免食|覺食/g, '覓食')
    .replace(/繁攽|繁苑/g, '繁殖')
    .replace(/遷徒/g, '遷徙')
    .replace(/軍見/g, '罕見')
    .replace(/普追|音遍/g, '普遍')
    .replace(/謹馍/g, '謹慎')
    .replace(/寬陰|寬闕/g, '寬闊')
    .replace(/雲貨|雲費/g, '雲貴')
    .replace(/澗庭湖/g, '洞庭湖')
    .replace(/都陽湖/g, '鄱陽湖')
    .replace(/肉蒙古|肉內蒙占/g, '內蒙古')
    .replace(/越冬干/g, '越冬於')
    .replace(/洗水鳥/g, '涉水鳥')
    .replace(/冀大|冀較|冀長|冀尖|冀短|冀上|尾冀/g, (m) => m.replace('冀', '翼'))
    .replace(/尾開又/g, '尾開叉')
    .replace(/前(?=[觀鳥類地方形頭臉白黑灰紅棕黃藍綠翼嘴羽尾腳])/g, '的')
    .replace(/約(?=「|“|“|小|大|白|黑|尖|短|長|高|低|粗|細)/g, '的')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return s;
}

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

function normBinomial(sci) {
  const parts = String(sci || '')
    .replace(/[()[\],.]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => /^[A-Za-z-]+$/.test(w));
  if (parts.length < 2) return '';
  return `${parts[0][0].toUpperCase()}${parts[0].slice(1).toLowerCase()} ${parts[1].toLowerCase()}`;
}

function resolveCanonicalOrder(rawHeader) {
  const upper = String(rawHeader || '').toUpperCase();
  const m = upper.match(/\b([A-Z]{6,22}FORMES)\b/);
  if (m) {
    const raw = m[1];
    for (const ord of BIRD_ORDERS.keys()) {
      if (ord.toUpperCase() === raw) return ord;
    }
    let best = null;
    let bestD = 3;
    for (const ord of BIRD_ORDERS.keys()) {
      const d = levenshtein(raw.toLowerCase(), ord.toLowerCase());
      if (d < bestD) {
        bestD = d;
        best = ord;
      }
    }
    if (best) return best;
  }
  // Fallback: match Chinese order name in header
  const zhHdr = proofBirdZh(rawHeader);
  for (const [ord, zh] of BIRD_ORDERS.entries()) {
    if (zhHdr.includes(zh)) return ord;
  }
  return null;
}

function resolveCanonicalFamily(rawHeader) {
  const m = String(rawHeader || '').match(/\b([A-Z][a-z]{4,22}(?:idae|idac|idee|ldae|idso|dso))\b/);
  if (m) {
    const cleaned = m[1].replace(/(?:idac|idee|ldae|idso|dso)$/, 'idae');
    const lower = cleaned.toLowerCase();
    for (const fam of BIRD_FAMILIES_ZH.keys()) {
      if (fam.toLowerCase() === lower) return fam;
    }
    let best = null;
    let bestD = 3;
    for (const fam of BIRD_FAMILIES_ZH.keys()) {
      const d = levenshtein(lower, fam.toLowerCase());
      if (d < bestD) {
        bestD = d;
        best = fam;
      }
    }
    if (best) return best;
  }
  const zhHdr = proofBirdZh(rawHeader);
  for (const [fam, zh] of BIRD_FAMILIES_ZH.entries()) {
    if (zh.length >= 2 && zhHdr.includes(zh)) return fam;
  }
  return null;
}

function buildReferenceBirdLexicon() {
  // Authoritative HK birds (eBird + AFCD Chordata) + Book #13 scientific index (P.667..678)
  const knownSci = new Map(); // lower -> { sci, order, family, inHK }
  const knownByZh = new Map(); // zh -> sci

  const ebirdPath = path.join(VAULT_SRC_DIR, 'ebird-hk.json');
  if (fs.existsSync(ebirdPath)) {
    const eb = JSON.parse(fs.readFileSync(ebirdPath, 'utf8'));
    for (const [sciLower, meta] of Object.entries(eb.bySci || {})) {
      const bin = normBinomial(sciLower);
      if (!bin) continue;
      knownSci.set(bin.toLowerCase(), {
        sci: bin,
        order: meta.ord || '',
        family: meta.fam || '',
        inHK: meta.hk === 1,
      });
      if (meta.zh) knownByZh.set(proofBirdZh(meta.zh), bin);
    }
  }

  const chordPath = path.join(VAULT_SRC_DIR, 'checklist-chordata.json');
  if (fs.existsSync(chordPath)) {
    const rows = JSON.parse(fs.readFileSync(chordPath, 'utf8'));
    for (const r of rows) {
      if (r[6] !== 'Aves') continue;
      const bin = normBinomial(r[1]);
      if (!bin) continue;
      const existing = knownSci.get(bin.toLowerCase());
      knownSci.set(bin.toLowerCase(), {
        sci: bin,
        order: existing?.order || r[8] || '',
        family: existing?.family || r[10] || '',
        inHK: true,
      });
      if (r[3]) knownByZh.set(proofBirdZh(r[3]), bin);
    }
  }

  // Also parse Book #13 scientific index (P.667..678) for non-HK China birds spelling verification
  const idxChunk = path.join(OCR_DIR, 'cn-birds-0663-0686.json');
  if (fs.existsSync(idxChunk)) {
    const j = JSON.parse(fs.readFileSync(idxChunk, 'utf8'));
    for (const p of j.pages || []) {
      if (p.page < 667 || p.page > 678) continue;
      const matches = (p.text || '').matchAll(/\b([A-Z][a-z]{2,20})\s+([a-z]{3,22})\b/g);
      for (const m of matches) {
        const bin = `${m[1]} ${m[2]}`;
        const key = bin.toLowerCase();
        if (!knownSci.has(key)) {
          knownSci.set(key, { sci: bin, order: '', family: '', inHK: false });
        }
      }
    }
  }

  return { knownSci, knownByZh };
}

function repairScientificName(rawSci, zhName, lexicon) {
  const bin = normBinomial(rawSci);
  if (!bin) {
    if (zhName && lexicon.knownByZh.has(zhName)) {
      return lexicon.knownByZh.get(zhName);
    }
    return '';
  }
  const lower = bin.toLowerCase();
  if (lexicon.knownSci.has(lower)) return lexicon.knownSci.get(lower).sci;

  // Check zhName exact match first if binomial isn't exact (catches severe OCR garbles like Anser unser -> Anser anser)
  if (zhName && lexicon.knownByZh.has(zhName)) {
    const zhSci = lexicon.knownByZh.get(zhName);
    if (levenshtein(lower, zhSci.toLowerCase()) <= 4) {
      return zhSci;
    }
  }

  // Fuzzy Levenshtein <= 2 against knownSci starting with same first letter
  const firstChar = lower[0];
  let best = null;
  let bestD = 3;
  for (const [k, v] of lexicon.knownSci.entries()) {
    if (k[0] !== firstChar) continue;
    if (Math.abs(k.length - lower.length) > 2) continue;
    const d = levenshtein(lower, k);
    if (d < bestD) {
      bestD = d;
      best = v.sci;
    }
  }
  return best || bin;
}

/**
 * Parse Book #12 (《中国香港及华南鸟类野外手册》)
 */
function ingestBook12(lexicon) {
  const files = fs
    .readdirSync(OCR_DIR)
    .filter((f) => f.startsWith('hksc-birds-') && f.endsWith('.json'))
    .sort();
  const pages = [];
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(OCR_DIR, f), 'utf8'));
    pages.push(...(j.pages || []));
  }
  pages.sort((a, b) => a.page - b.page);

  const hkscSpecies = [];
  const hkscBySci = {};

  // Species accounts appear on odd pages P.41..243
  const speciesPages = pages.filter((p) => p.page >= 41 && p.page <= 244 && p.page % 2 === 1);
  const fullSpeciesStream = [];
  for (const p of speciesPages) {
    const lines = String(p.text || '').split('\n');
    for (const l of lines) {
      const t = l.trim();
      if (!t || /^\d{1,3}$/.test(t)) continue;
      fullSpeciesStream.push({ pdfPage: p.page, text: t });
    }
  }

  // Species heading regex: `[●•] <ZhName>[（別名）] <ALL CAPS EN NAME> <Genus species> [(subsp)]`
  const headerRe =
    /^[●○◎◆■•·*\-、\s]*([\u4e00-\u9fff]{2,12})(?:[（(][^）)]{1,16}[）)])?[、,\s]+([A-Z][A-Z\s'’.\-\/]{3,48}?)\s+([A-Z][A-Za-z]{2,20}\s+[A-Za-z]{2,22})(?:\s*[（(][A-Za-z\s,/-]+[）)])?\s*$/;

  let current = null;
  function flush12() {
    if (!current) return;
    const rawBody = current.lines.join('');
    const zhNameSimplified = current.zhRaw;
    const zhName = proofBirdZh(zhNameSimplified);
    const sci = repairScientificName(current.sciRaw, zhName, lexicon);
    if (!sci) {
      current = null;
      return;
    }

    // Split 观察要点 / 居留状况 / 分布
    let observationNotesZh = '';
    let statusZh = '';
    let distributionZh = '';
    const obsM = rawBody.match(/观察要点\s*([\s\S]*?)(?=居留状况|分布|$)/);
    const stM = rawBody.match(/居留状况\s*([\s\S]*?)(?=分布|$)/);
    const distM = rawBody.match(/分布\s*([\s\S]*)$/);
    observationNotesZh = proofBirdZh(obsM ? obsM[1] : rawBody);
    statusZh = proofBirdZh(stM ? stM[1] : '');
    distributionZh = proofBirdZh(distM ? distM[1] : '');

    if (observationNotesZh.length < 6 && statusZh.length < 4) {
      current = null;
      return;
    }

    const bookPage = Math.max(1, current.pdfPage - 13);
    const chapBucket =
      current.pdfPage <= 105
        ? 'hksc-sp-nonpasserine-1'
        : current.pdfPage <= 171
          ? 'hksc-sp-nonpasserine-2'
          : 'hksc-sp-passerines';

    const rec = {
      id: `hksc-${hkscSpecies.length + 1}`,
      scientificName: sci,
      zhName,
      ...(zhNameSimplified !== zhName ? { zhNameSimplified } : {}),
      enName: current.enRaw
        .replace(/\s+/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase()),
      observationNotesZh: observationNotesZh.slice(0, 900),
      statusZh: statusZh.slice(0, 500),
      distributionZh: distributionZh.slice(0, 400),
      bookPage,
      pdfPage: current.pdfPage,
      chapterId: chapBucket,
    };
    const key = sci.toLowerCase();
    if (!(key in hkscBySci)) {
      hkscBySci[key] = hkscSpecies.length;
      hkscSpecies.push(rec);
    }
    current = null;
  }

  // Also extract Book #12 Family intro paragraphs (~70+ families across odd pages P.41..243)
  const hkscFamiliesByName = {};
  const famHeadRe =
    /^([\u4e00-\u9fff]{0,10}科)(?:[（(][^）)]{1,18}[）)])?[\s•·、]*([A-Z][A-Z\s,'’.\-\/&a-z]{2,45}?)\s+([A-Z][a-z]{3,22}(?:idae|inae|dae|dae\.|idac|idee|ldae|eae))\b([\s\S]*)$/;

  let curFam = null;
  function flushFam12() {
    if (!curFam) return;
    const rawDesc = curFam.lines.join('').replace(/^[\s、_，,.:：]+/, '').trim();
    if (rawDesc.length < 8) {
      curFam = null;
      return;
    }
    const rawLatLower = curFam.latinRaw.toLowerCase().replace(/[^a-z]/g, '');
    const fixedFam =
      HKSC_LATIN_FAM_FIX[rawLatLower] ||
      resolveCanonicalFamily(curFam.latinRaw) ||
      curFam.latinRaw;
    if (!fixedFam || fixedFam.length < 5) {
      curFam = null;
      return;
    }

    const bookPage = Math.max(1, curFam.pdfPage - 13);
    const chapBucket =
      curFam.pdfPage <= 105
        ? 'hksc-sp-nonpasserine-1'
        : curFam.pdfPage <= 171
          ? 'hksc-sp-nonpasserine-2'
          : 'hksc-sp-passerines';

    // Repair OCR-garbled zh family label using canonical map when clearly garbled
    let zhName = proofBirdZh(curFam.zhRaw)
      .replace(/燕徜科/g, '燕鴴科')
      .replace(/繡眼烏科/g, '繡眼鳥科');
    const canonZh = BIRD_FAMILIES_ZH.get(fixedFam);
    if (
      !zhName ||
      zhName === '科' ||
      (fixedFam === 'Pycnonotidae' && zhName.includes('鴨')) ||
      (fixedFam === 'Emberizidae' && (zhName.includes('鷗') || zhName === '鷗科')) ||
      (fixedFam === 'Sittidae' && zhName.includes('鴯')) ||
      (fixedFam === 'Sylviidae' && zhName.includes('營')) ||
      (fixedFam === 'Strigidae' && zhName.includes('號')) ||
      (fixedFam === 'Tytonidae' && zhName === '草科') ||
      (fixedFam === 'Monarchidae' && zhName.includes('鵝')) ||
      (fixedFam === 'Rhipiduridae' && zhName.includes('鵝')) ||
      (fixedFam === 'Glareolidae' && zhName.includes('徜')) ||
      (fixedFam === 'Zosteropidae' && zhName.includes('烏'))
    ) {
      zhName = canonZh || zhName;
    }

    const cleanEnName = curFam.enRaw
      .replace(/[•·]/g, '')
      .replace(/^[A-Z]\s+(?=[A-Z]{3,})/, '')
      .replace(/\bAVOCEIS\b/g, 'AVOCETS')
      .replace(/\bIBISE'?S\b/g, 'IBISES')
      .replace(/\bSPOONBILIS\b/g, 'SPOONBILLS')
      .replace(/\bBUTTON-QUAIIS\b/g, 'BUTTON-QUAILS')
      .replace(/\bJAGANAS\b/g, 'JACANAS')
      .replace(/\bRAIIS\b/g, 'RAILS')
      .replace(/\bOYSTERGATCHERS\b/g, 'OYSTERCATCHERS')
      .replace(/\bPETREIS\b/g, 'PETRELS')
      .replace(/\bOL\.D\b/g, 'OLD')
      .replace(/\bFANTAIIS\b/g, 'FANTAILS')
      .replace(/\bPARROTBILIS\b/g, 'PARROTBILLS')
      .replace(/\bWHITE-E\.YES\b/g, 'WHITE-EYES')
      .replace(/\bMIYNAS\b/g, 'MYNAS')
      .replace(/\s+/g, ' ')
      .trim();

    const cleanDescZh = proofBirdZh(rawDesc)
      .replace(/形態優準、黑日相國的涉離。脾長/g, '形態優美、黑白相間的涉禽。腳長')
      .replace(/仁立/g, '佇立')
      .replace(/雌馬/g, '雌鳥')
      .replace(/雄馬/g, '雄鳥')
      .replace(/雄烏/g, '雄鳥')
      .replace(/食蟲馬科/g, '食蟲鳥科')
      .replace(/獨特烏科/g, '獨特鳥科')
      .replace(/闖人/g, '闖入')
      .replace(/歸人/g, '歸入')
      .replace(/俯衝人海/g, '俯衝入海')
      .replace(/草從/g, '草叢')
      .replace(/灌從/g, '灌叢')
      .replace(/人類釣干擾/g, '人類的干擾')
      .replace(/較大釣開闊/g, '較大的開闊')
      .replace(/可持續昀繁殖/g, '可持續的繁殖')
      .replace(/大家熟悉前水鳥/g, '大家熟悉的水鳥')
      .replace(/披非繁殖羽前潛鳥/g, '披非繁殖羽的潛鳥')
      .replace(/追捕猜物/g, '追捕獵物')
      .replace(/捕提昆蟲/g, '捕捉昆蟲')
      .replace(/不斷髮出/g, '不斷發出')
      .replace(/行臧/g, '行藏')
      .replace(/辦別/g, '辨別')
      .replace(/不見其能/g, '不見其蹤')
      .replace(/組成整產隊伍/g, '組成整齊隊伍')
      .replace(/尾開深又/g, '尾開深叉')
      .replace(/安態優雅/g, '姿態優雅')
      .replace(/炒燕/g, '燕鷗')
      .replace(/鶴鶉/g, '鵪鶉')
      .replace(/扁半/g, '扁平')
      .replace(/飛行時預伸直/g, '飛行時頸伸直')
      .replace(/飛行時領和腳伸直/g, '飛行時頸和腳伸直')
      .replace(/鵬鷓/g, '鷿鷈')
      .replace(/長嘴_鸚的嘴/g, '長嘴。䴉的嘴')
      .replace(/醬果/g, '漿果')
      .replace(/\bsawhills\b/g, 'sawbills')
      .replace(/\bBTTERN\b/g, 'BITTERN')
      .replace(/\bWAXBILIS\b/g, 'WAXBILLS')
      .replace(/K亞大陸/g, '歐亞大陸')
      .replace(/spp\.o$/g, 'spp.。')
      .slice(0, 1400);

    const baseProfile = {
      family: fixedFam,
      bookFamilyRaw: curFam.latinRaw,
      zhName,
      enName: cleanEnName,
      descriptionZh: cleanDescZh,
      bookPage,
      pdfPage: curFam.pdfPage,
      chapterId: chapBucket,
    };

    const pushProfile = (targetFam, profileObj) => {
      const k = targetFam.toLowerCase();
      if (!hkscFamiliesByName[k]) hkscFamiliesByName[k] = [];
      if (
        !hkscFamiliesByName[k].some(
          (x) => x.zhName === profileObj.zhName && x.bookPage === profileObj.bookPage
        )
      ) {
        hkscFamiliesByName[k].push(profileObj);
      }
    };

    pushProfile(fixedFam, baseProfile);
    const extras = HKSC_EXTRA_MODERN_TARGETS[fixedFam.toLowerCase()];
    if (extras) {
      for (const ex of extras) {
        pushProfile(ex.fam, {
          ...baseProfile,
          family: ex.fam,
          mappingNoteZh: ex.note,
        });
      }
    }
    curFam = null;
  }

  for (const item of fullSpeciesStream) {
    const m = item.text.match(headerRe);
    if (m && !m[1].endsWith('科')) {
      flushFam12();
      flush12();
      current = {
        zhRaw: m[1].trim(),
        enRaw: m[2].trim(),
        sciRaw: m[3].trim(),
        pdfPage: item.pdfPage,
        lines: [],
      };
      continue;
    }
    // Check if this line starts a Book #12 Family intro paragraph
    const fm = item.text.match(famHeadRe);
    if (fm) {
      flushFam12();
      flush12();
      curFam = {
        zhRaw: fm[1].trim(),
        enRaw: fm[2].trim(),
        latinRaw: fm[3].replace(/\.$/, '').trim(),
        pdfPage: item.pdfPage,
        lines: [fm[4].trim()],
      };
      continue;
    }
    // Fallback family line breaks previous species even if OCR garbled Latin family suffix
    if (/^[\u4e00-\u9fff]{1,6}科(?:[（(][^）)]+[）)])?\s+[A-Z]{3,}/.test(item.text)) {
      flushFam12();
      flush12();
      continue;
    }
    if (curFam) {
      curFam.lines.push(item.text);
    } else if (current) {
      current.lines.push(item.text);
    }
  }
  flushFam12();
  flush12();

  // Build #12 Literature Chapters (Front Matter + 3 Species Account Parts)
  function buildChapter(id, issueNumber, issueLabel, dateLabel, highlightTitle, pageFilterFn, pageOffset = 0) {
    const chPages = pages
      .filter(pageFilterFn)
      .filter((p) => (p.text || '').trim().length > 15)
      .map((p) => {
        const text = proofBirdZh(p.text);
        const mentions = [];
        for (const sp of hkscSpecies) {
          if (sp.pdfPage === p.page) {
            mentions.push({
              k: sp.scientificName.toLowerCase(),
              s: sp.scientificName,
              z: sp.zhName,
              t: [sp.scientificName, sp.zhName].filter(Boolean),
            });
          }
        }
        return {
          p: Math.max(1, p.page - pageOffset),
          text,
          mentions,
        };
      });
    const mMap = new Map();
    for (const pg of chPages) {
      for (const m of pg.mentions) {
        if (!mMap.has(m.k)) mMap.set(m.k, { k: m.k, s: m.s, z: m.z });
      }
    }
    const mentionedSpecies = [...mMap.values()];
    return {
      id,
      issueNumber,
      issueLabel,
      dateLabel,
      filename: '中国香港及华南鸟类野外手册.pdf',
      highlightTitle,
      pageCount: chPages.length,
      mentionedSpeciesCount: mentionedSpecies.length,
      mentionedSpecies,
      pages: chPages,
    };
  }

  const hkscChapters = [
    buildChapter('hksc-intro', 1, '序・譯者序與內容說明', 'P.1–18', '香港觀鳥經典野外手冊前言與排列說明', (p) => p.page >= 7 && p.page <= 18),
    buildChapter('hksc-howto', 2, '怎樣辨認鳥類（野外辨識指南）', 'P.19–22', '望遠鏡選購、觀察要點與辨認技巧', (p) => p.page >= 19 && p.page <= 22),
    buildChapter('hksc-sites', 3, '香港及華南觀鳥去處', 'P.23–31', '米埔、塱原、大埔滘、城門、船灣、車八嶺、南嶺觀鳥指南', (p) => p.page >= 23 && p.page <= 31),
    buildChapter('hksc-calendar', 4, '香港觀鳥年曆與觀鳥詞彙', 'P.32–38', '1–12 月香港觀鳥季節重點與觀鳥術語詞彙表', (p) => p.page >= 32 && p.page <= 38),
    buildChapter('hksc-sp-nonpasserine-1', 5, '物種記述（一）水鳥・猛禽・涉禽', '書頁 P.28–92', '潛鳥至鷸鴴類香港及華南鳥種觀察要點', (p) => p.page >= 41 && p.page <= 105 && p.page % 2 === 1, 13),
    buildChapter('hksc-sp-nonpasserine-2', 6, '物種記述（二）鷗類・杜鵑・貓頭鷹・鴷形目', '書頁 P.93–158', '海鳥、鳩鴿、杜鵑、鴞、翠鳥、啄木鳥記述', (p) => p.page >= 107 && p.page <= 171 && p.page % 2 === 1, 13),
    buildChapter('hksc-sp-passerines', 7, '物種記述（三）雀形目鳴禽與海南島鳥種', '書頁 P.159–230', '燕、鶺鴒、鵯、鶇、鶯、鶲、畫眉、繡眼、雀鵐記述', (p) => p.page >= 173 && p.page <= 243 && p.page % 2 === 1, 13),
  ].filter((c) => c.pageCount > 0);

  return { hkscSpecies, hkscBySci, hkscFamiliesByName, hkscChapters };
}

/**
 * Parse a single clean vertical column of Book #13 (left or right half of odd page)
 */
function parseBook13Column(colText, pdfPage, curOrder, curFamily, lexicon) {
  const lines = String(colText || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^\d{1,3}$/.test(l));

  // Find scientific binomial lines (`Genus species`, tolerating occasional OCR mixed-case in italics like `PyCnonotus JOcOsus`)
  const sciLineRe = /^([A-Z][A-Za-z]{2,20})\s+([A-Za-z]{3,22})(?:\s+[A-Za-z]{3,16})?$/;
  const blocks = [];
  let cur = null;

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // Skip ALL-CAPS headings (like ANSERIFORMES) and English common names (2 capitalized words followed by L:/WS:/LC without CJK line next)
    const sm = l.match(sciLineRe);
    const isAllCaps = l === l.toUpperCase();
    const nextLine = lines[i + 1] || '';
    const nextIsZhName = /^[\u4e00-\u9fff]{2,12}$/.test(nextLine) && !/^(生境|习性|分布|鸣声)/.test(nextLine);
    const secondWordLooksEpithet = sm && (/^[a-z]/.test(sm[2]) || nextIsZhName);
    if (sm && !isAllCaps && secondWordLooksEpithet && !/^(The|And|For|With|From|Into|Over|Near|This|That)\b/.test(sm[1])) {
      // Peek next 6 lines to confirm this is a real species card (has CJK name or L:/生境/习性/分布)
      const peek = lines.slice(i + 1, i + 8).join('\n');
      if (/[\u4e00-\u9fff]{2,}|L[:：]|WS[:：]|生境|习性|分布/.test(peek)) {
        if (cur) blocks.push(cur);
        cur = { sciRaw: `${sm[1]} ${sm[2]}`, lines: [] };
        continue;
      }
    }
    if (cur) cur.lines.push(l);
  }
  if (cur) blocks.push(cur);

  const parsed = [];
  for (const b of blocks) {
    // First CJK line before L:/生境 is zhName; first ASCII title-case line is enName
    let zhRaw = '';
    let enRaw = '';
    let lengthCm = '';
    let wingspanCm = '';
    const bodyLines = [];

    for (const l of b.lines) {
      if (!zhRaw && /^[\u4e00-\u9fff]{2,12}$/.test(l) && !/^(生境|习性|分布|鸣声)/.test(l)) {
        zhRaw = l;
        continue;
      }
      if (!enRaw && /^[A-Z][A-Za-z\s'’-]{3,48}$/.test(l) && !/^L[:：]|^WS[:：]/.test(l)) {
        enRaw = l.replace(/\s+[A-Z0-9]$/, '').trim();
        continue;
      }
      const lm = l.match(/^L\s*[:：]\s*([0-9~～.\-\s]+c?m?)/i);
      if (lm) {
        lengthCm = lm[1].replace(/\s+/g, '').replace(/～/g, '–').replace(/~/g, '–');
        if (!/cm$/i.test(lengthCm)) lengthCm += 'cm';
        continue;
      }
      const wm = l.match(/^(?:WS|W5)\s*[:：]\s*([0-9~～.\-\s]+c?m?)/i);
      if (wm) {
        wingspanCm = wm[1].replace(/\s+/g, '').replace(/～/g, '–').replace(/~/g, '–');
        if (!/cm$/i.test(wingspanCm)) wingspanCm += 'cm';
        continue;
      }
      bodyLines.push(l);
    }

    const flat = bodyLines.join('');
    const habM = flat.match(/生境[：:\s]*([\s\S]*?)(?=习性|分布|鸣声|$)/);
    const habitM = flat.match(/习性[：:\s]*([\s\S]*?)(?=分布|鸣声|$)/);
    const distM = flat.match(/分布[：:\s]*([\s\S]*?)(?=鸣声|$)/);
    const voiceM = flat.match(/鸣声[：:\s]*([\s\S]*)$/);

    const zhName = proofBirdZh(zhRaw);
    const sci = repairScientificName(b.sciRaw, zhName, lexicon);
    if (!sci || (!zhName && !habM && !distM)) continue;

    const lexInfo = lexicon.knownSci.get(sci.toLowerCase());
    const finalOrder = lexInfo?.order || curOrder || 'Passeriformes';
    const finalFamily = lexInfo?.family || curFamily || 'Incertae sedis';

    parsed.push({
      scientificName: sci,
      zhName: zhName || sci,
      ...(zhRaw && zhRaw !== zhName ? { zhNameSimplified: zhRaw } : {}),
      enName: enRaw,
      order: finalOrder,
      orderZh: BIRD_ORDERS.get(finalOrder) || finalOrder,
      family: finalFamily,
      familyZh: BIRD_FAMILIES_ZH.get(finalFamily) || finalFamily,
      genus: sci.split(/\s+/)[0] || '',
      ...(lengthCm ? { lengthCm } : {}),
      ...(wingspanCm ? { wingspanCm } : {}),
      habitatZh: proofBirdZh(habM ? habM[1] : '').slice(0, 450),
      habitsZh: proofBirdZh(habitM ? habitM[1] : '').slice(0, 600),
      distributionZh: proofBirdZh(distM ? distM[1] : '').slice(0, 600),
      voiceZh: proofBirdZh(voiceM ? voiceM[1] : '').slice(0, 400),
      bookPage: Math.max(1, pdfPage - 1),
      pdfPage,
      inHK: Boolean(lexInfo?.inHK),
    });
  }
  return parsed;
}

/**
 * Parse Book #13 (《中国鸟类观察手册》)
 */
function ingestBook13(lexicon) {
  const twoColPath = path.join(OCR_DIR, 'cn-birds-2col-all.json');
  if (!fs.existsSync(twoColPath)) {
    throw new Error(`Missing clean 2-column OCR file: ${twoColPath}`);
  }
  const twoColPages = JSON.parse(fs.readFileSync(twoColPath, 'utf8'));
  twoColPages.sort((a, b) => a.page - b.page);

  const cnSpecies = [];
  const cnBySci = {};
  const pagesByOrder = new Map();

  let curOrder = 'Anseriformes';
  let curFamily = 'Anatidae';

  for (const pg of twoColPages) {
    const hdrOrder = resolveCanonicalOrder(pg.header) || resolveCanonicalOrder(pg.left.slice(0, 120));
    const hdrFamily = resolveCanonicalFamily(pg.header) || resolveCanonicalFamily(pg.left.slice(0, 160));
    if (hdrOrder) curOrder = hdrOrder;
    if (hdrFamily) curFamily = hdrFamily;

    const leftSpp = parseBook13Column(pg.left, pg.page, curOrder, curFamily, lexicon);
    const rightSpp = parseBook13Column(pg.right, pg.page, curOrder, curFamily, lexicon);
    const pageSpp = [...leftSpp, ...rightSpp];

    const chapId = `cnbird-${curOrder.toLowerCase()}`;
    const pageMentions = [];

    for (const sp of pageSpp) {
      const key = sp.scientificName.toLowerCase();
      if (!(key in cnBySci)) {
        const rec = {
          id: `cnbird-${cnSpecies.length + 1}`,
          ...sp,
          chapterId: chapId,
        };
        cnBySci[key] = cnSpecies.length;
        cnSpecies.push(rec);
      }
      pageMentions.push({
        k: key,
        s: sp.scientificName,
        z: sp.zhName,
        t: [sp.scientificName, sp.zhName].filter(Boolean),
      });
    }

    if (!pagesByOrder.has(curOrder)) pagesByOrder.set(curOrder, []);
    pagesByOrder.get(curOrder).push({
      p: Math.max(1, pg.page - 1),
      text: proofBirdZh(`${pg.header}\n\n${pg.left}\n\n${pg.right}`),
      mentions: pageMentions,
    });
  }

  // Build cnGeneraList for Tree of Life (Aves)
  const genusStats = new Map();
  for (const sp of cnSpecies) {
    if (!sp.genus) continue;
    const gl = sp.genus.toLowerCase();
    if (!genusStats.has(gl)) {
      genusStats.set(gl, {
        genus: sp.genus,
        family: sp.family,
        familyZh: sp.familyZh,
        order: sp.order,
        orderZh: sp.orderZh,
        speciesCount: 0,
      });
    }
    genusStats.get(gl).speciesCount++;
  }
  const cnGeneraList = [...genusStats.values()].sort((a, b) =>
    a.genus.localeCompare(b.genus)
  );

  // Build #13 Literature Chapters: Intro (P.6..30) + Order-grouped species chapters
  const cnChapters = [];
  const frontChunk = path.join(OCR_DIR, 'cn-birds-0001-0049.json');
  if (fs.existsSync(frontChunk)) {
    const j = JSON.parse(fs.readFileSync(frontChunk, 'utf8'));
    const introPages = (j.pages || [])
      .filter((p) => p.page >= 6 && p.page <= 30 && (p.text || '').trim().length > 20)
      .map((p) => ({
        p: p.page,
        text: proofBirdZh(p.text),
        mentions: [],
      }));
    if (introPages.length > 0) {
      cnChapters.push({
        id: 'cnbird-intro',
        issueNumber: 0,
        issueLabel: '導言：中國鳥類生境・觀察指南・鳴聲與名詞解釋',
        dateLabel: 'P.6–30',
        filename: '中国鸟类观察手册.pdf',
        highlightTitle: '中國自然地理生境、分類體系、觀鳥方法與羽區名詞總論',
        pageCount: introPages.length,
        mentionedSpeciesCount: 0,
        mentionedSpecies: [],
        pages: introPages,
      });
    }
  }

  let ordIdx = 1;
  for (const [ord, ordPages] of pagesByOrder.entries()) {
    const ordZh = BIRD_ORDERS.get(ord) || ord;
    const mMap = new Map();
    for (const pg of ordPages) {
      for (const m of pg.mentions) {
        if (!mMap.has(m.k)) mMap.set(m.k, { k: m.k, s: m.s, z: m.z });
      }
    }
    const mentionedSpecies = [...mMap.values()];
    const firstP = ordPages[0]?.p || 1;
    const lastP = ordPages[ordPages.length - 1]?.p || firstP;
    cnChapters.push({
      id: `cnbird-${ord.toLowerCase()}`,
      issueNumber: ordIdx++,
      issueLabel: `${ordZh} ${ord}`,
      dateLabel: `P.${firstP}–${lastP}`,
      filename: '中国鸟类观察手册.pdf',
      highlightTitle: `《中國鳥類觀察手冊》${ordZh}（收錄 ${mentionedSpecies.length} 種）`,
      pageCount: ordPages.length,
      mentionedSpeciesCount: mentionedSpecies.length,
      mentionedSpecies,
      pages: ordPages,
    });
  }

  // Extract Book #13 Order overviews (non-passerines) & Passerine Family overviews from full-page OCR chunks
  const cnOrdersByName = {};
  const cnFamiliesByName = {};
  const fullChunks13 = fs
    .readdirSync(OCR_DIR)
    .filter((f) => f.startsWith('cn-birds-0') && f.endsWith('.json'))
    .sort();
  for (const f of fullChunks13) {
    const j = JSON.parse(fs.readFileSync(path.join(OCR_DIR, f), 'utf8'));
    for (const p of j.pages || []) {
      if (p.page < 31 || p.page > 635) continue;
      const text = String(p.text || '');
      if (!/全世界共|金世界共|中国有\s*\d+\s*[科属]/.test(text)) continue;

      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const statsIdx = lines.findIndex((l) => /全世界共|金世界共|中国有\s*\d+\s*[科属]/.test(l));
      if (statsIdx < 0) continue;

      // Determine whether this overview block is an Order overview or a Passerine Family overview
      const topBlock = lines.slice(0, Math.min(lines.length, statsIdx + 2)).join('\n');
      const isPasserinePage = /PASSERIFORMES|雀形目|省形目/.test(lines[0] || '');
      const headerOrd = resolveCanonicalOrder(topBlock);

      // Collect contiguous prose lines leading up to and including the stats line
      const proseLines = [];
      let statsLine = '';
      for (let i = Math.max(1, statsIdx - 10); i <= Math.min(lines.length - 1, statsIdx + 1); i++) {
        const l = lines[i];
        if (i === statsIdx) {
          statsLine = l;
          if (lines[i + 1] && /中国有|分布于|广布/.test(lines[i + 1]) && !/^[A-Z][a-z]+\s+[a-z]+/.test(lines[i + 1])) {
            statsLine += lines[i + 1];
          }
          break;
        }
        // Skip header title lines & Latin species lines
        if (/^[A-Z][a-z]+\s+[a-z]+/.test(l)) continue;
        if (/FORMES\b/.test(l) && l.length < 36) continue;
        if (/^[\u4e00-\u9fff]{1,8}科\s*[•·]?\s*[A-Z][a-z]+id/.test(l) && l.length < 36) continue;
        if (/[\u4e00-\u9fff]{6,}/.test(l) && !/生境[：:]|习性[：:]|分布[：:]|鸣声[：:]/.test(l)) {
          proseLines.push(l);
        }
      }

      const descZh = proofBirdZh(proseLines.join(''));
      const statsZh = proofBirdZh(statsLine);
      if (descZh.length < 15 && statsZh.length < 10) continue;

      const bookPage = Math.max(1, p.page - 1);
      if (!isPasserinePage && headerOrd) {
        const key = headerOrd.toLowerCase();
        if (!cnOrdersByName[key] || descZh.length > cnOrdersByName[key].descriptionZh.length) {
          cnOrdersByName[key] = {
            rank: 'order',
            name: headerOrd,
            zhName: BIRD_ORDERS.get(headerOrd) || headerOrd,
            descriptionZh: descZh || statsZh,
            ...(statsZh ? { statsNoteZh: statsZh } : {}),
            bookPage,
            pdfPage: p.page,
            chapterId: `cnbird-${key}`,
          };
        }
      } else if (isPasserinePage) {
        const famTarget = resolveCanonicalFamily(lines.slice(0, Math.min(8, statsIdx + 1)).join(' '));
        if (famTarget) {
          const rec = {
            rank: 'family',
            name: famTarget,
            zhName: BIRD_FAMILIES_ZH.get(famTarget) || famTarget,
            descriptionZh: descZh || statsZh,
            ...(statsZh ? { statsNoteZh: statsZh } : {}),
            bookPage,
            pdfPage: p.page,
            chapterId: 'cnbird-passeriformes',
          };
          const fKey = famTarget.toLowerCase();
          if (!cnFamiliesByName[fKey] || descZh.length > cnFamiliesByName[fKey].descriptionZh.length) {
            cnFamiliesByName[fKey] = rec;
          }
          // Alias Cettiidae <-> Scotocercidae so modern Clements tree matches cleanly
          if (famTarget === 'Cettiidae' && !cnFamiliesByName['scotocercidae']) {
            cnFamiliesByName['scotocercidae'] = { ...rec, name: 'Scotocercidae' };
          }
        }
      }
    }
  }

  return { cnSpecies, cnBySci, cnGeneraList, cnOrdersByName, cnFamiliesByName, cnChapters };
}

function renderBirdPlates() {
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  const plateDefs = [
    {
      id: 'hksc-plt-body-wing',
      book: 'hksc',
      pdf: PDF_12,
      pdfPage: 39,
      bookPage: 26,
      key: 'hksc-body-wing',
      titleZh: '鳥體各部分名稱：鳴禽軀體與翅膀羽毛（P.J. Grant 繪製）',
      subtitleZh: '《中國香港及華南鳥類野外手冊》鳥體結構圖（P.26）',
    },
    {
      id: 'hksc-plt-head-topography',
      book: 'hksc',
      pdf: PDF_12,
      pdfPage: 40,
      bookPage: 27,
      key: 'hksc-head',
      titleZh: '鳥類頭部解剖：裸露部分與頭部羽毛標記（P.J. Grant 繪製）',
      subtitleZh: '《中國香港及華南鳥類野外手冊》鳥體結構圖（P.27）',
    },
    {
      id: 'cnbird-plt-body-passerine',
      book: 'cn',
      pdf: PDF_13,
      pdfPage: 27,
      bookPage: 26,
      key: 'cn-body-passerine',
      titleZh: '鳥類身體部位與羽區形態圖（鳴禽）',
      subtitleZh: '《中國鳥類觀察手冊》導言形態圖解（P.26）',
    },
    {
      id: 'cnbird-plt-body-waterfowl',
      book: 'cn',
      pdf: PDF_13,
      pdfPage: 28,
      bookPage: 27,
      key: 'cn-body-waterfowl',
      titleZh: '鳥類身體形態圖（雁鴨類、涉禽與飛羽分區）',
      subtitleZh: '《中國鳥類觀察手冊》導言形態圖解（P.27）',
    },
    {
      id: 'cnbird-plt-flyways',
      book: 'cn',
      pdf: PDF_13,
      pdfPage: 22,
      bookPage: 21,
      key: 'cn-flyways',
      titleZh: '東亞－澳大利西亞等全球候鳥遷飛路線圖（含中國香港站點）',
      subtitleZh: '《中國鳥類觀察手冊》導言鳥類遷徙專章（P.21）',
    },
    {
      id: 'cnbird-plt-legend',
      book: 'cn',
      pdf: PDF_13,
      pdfPage: 8,
      bookPage: 7,
      key: 'cn-legend',
      titleZh: '《中國鳥類觀察手冊》版面使用說明與分佈圖例',
      subtitleZh: '《中國鳥類觀察手冊》前言圖例（P.7）',
    },
  ];

  const jobs = plateDefs.map((d) => ({
    id: d.id,
    pdf: d.pdf,
    page: d.pdfPage,
    out: path.join(THUMB_DIR, `${d.id}.jpg`),
    maxWidth: 900,
    quality: 0.65,
  }));

  const missingJobs = jobs.filter((j) => !fs.existsSync(j.out));
  if (missingJobs.length > 0) {
    const jobsPath = path.join(THUMB_DIR, 'thumb-jobs.json');
    fs.writeFileSync(jobsPath, JSON.stringify(missingJobs, null, 2));
    execFileSync(HELPER_BIN, ['--batch-thumbs', jobsPath], { stdio: 'inherit' });
  }

  const hkscPlates = [];
  const cnPlates = [];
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
    if (d.book === 'hksc') hkscPlates.push(item);
    else cnPlates.push(item);
  }
  return { hkscPlates, cnPlates, plates: [...hkscPlates, ...cnPlates] };
}

function main() {
  const lexicon = buildReferenceBirdLexicon();
  console.log(`Built bird lexicon with ${lexicon.knownSci.size} authoritative scientific names.`);

  const { hkscSpecies, hkscBySci, hkscFamiliesByName, hkscChapters } = ingestBook12(lexicon);
  const { cnSpecies, cnBySci, cnGeneraList, cnOrdersByName, cnFamiliesByName, cnChapters } = ingestBook13(lexicon);
  const { hkscPlates, cnPlates, plates } = renderBirdPlates();

  const cnFamiliesSet = new Set(cnSpecies.map((s) => s.family));
  const hkMatchedCount = cnSpecies.filter((s) => s.inHK).length;
  const hkscFamilyCount = Object.keys(hkscFamiliesByName).length;
  const cnOrderOverviewCount = Object.keys(cnOrdersByName).length;
  const cnFamilyOverviewCount = Object.keys(cnFamiliesByName).length;

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    hkscMeta: {
      sourceTitle: '《中國香港及華南鳥類野外手冊》',
      authors: '尹璉、費嘉倫、林超英 著',
      publisher: '湖南教育出版社 / 香港觀鳥會',
      totalSpecies: hkscSpecies.length,
      totalFamilies: hkscFamilyCount,
    },
    cnMeta: {
      sourceTitle: '《中國鳥類觀察手冊》',
      authors: '劉陽、陳水華 主編',
      publisher: '湖南科學技術出版社（2021）',
      totalFamilies: cnFamiliesSet.size,
      totalGenera: cnGeneraList.length,
      totalSpecies: cnSpecies.length,
      hkMatchedCount,
      totalOrderOverviews: cnOrderOverviewCount,
      totalFamilyOverviews: cnFamilyOverviewCount,
    },
    hkscSpecies,
    hkscBySci,
    hkscFamiliesByName,
    cnSpecies,
    cnBySci,
    cnOrdersByName,
    cnFamiliesByName,
    cnGeneraList,
    hkscChapters,
    cnChapters,
  };

  const platesBundle = {
    generatedAt: new Date().toISOString(),
    totalPlates: plates.length,
    hkscPlates,
    cnPlates,
    plates,
  };

  fs.mkdirSync(VAULT_SRC_DIR, { recursive: true });
  const idxOut = path.join(VAULT_SRC_DIR, 'cn-birds-index.json');
  const pltOut = path.join(VAULT_SRC_DIR, 'cn-birds-plates.json');
  fs.writeFileSync(idxOut, JSON.stringify(indexBundle));
  fs.writeFileSync(pltOut, JSON.stringify(platesBundle));

  const idxMb = (fs.statSync(idxOut).size / 1024 / 1024).toFixed(2);
  const pltMb = (fs.statSync(pltOut).size / 1024 / 1024).toFixed(2);

  console.log(`\n=== Books #12 & #13 Chinese Birds Ingestion Complete ===`);
  console.log(`Book #12 (HK & South China Birds): ${hkscSpecies.length} species, ${hkscFamilyCount} mapped family overviews, ${hkscChapters.length} chapters`);
  console.log(`Book #13 (China Birdwatching Handbook): ${cnSpecies.length} species (${hkMatchedCount} HK matched), ${cnFamiliesSet.size} families, ${cnGeneraList.length} genera, ${cnOrderOverviewCount} order overviews, ${cnFamilyOverviewCount} passerine family overviews, ${cnChapters.length} chapters`);
  console.log(`Bird morphology plates: ${plates.length}`);
  console.log(`Output sizes: index=${idxMb} MB, plates=${pltMb} MB`);
}

main();
