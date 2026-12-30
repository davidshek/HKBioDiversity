/**
 * Ingests the 3 Classic Chinese Odonata Monographs (1,089 pages total):
 *  1. 1984_中国习见蜻蜓.pdf (348p, 隋敬之・孫洪國)
 *  2. 2007_中国常见蜻蜓图说.pdf (242p, 何時新等)
 *  3. 中國春蜒分類.pdf (499p, 趙修復)
 *
 * Reads cached Apple Vision OCR chunks from `data-raw/ocr-cache/cn-odo-classics/`
 * and writes `data-raw/vault-source/cn-odonata-classics.json`.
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

const OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-odo-classics');
const OUT_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const cn2hk = OpenCC.Converter({ from: 'cn', to: 'hk' });

const BOOKS = [
  {
    id: 'odo1984',
    titleZh: '《中國習見蜻蜓》',
    authors: '隋敬之、孫洪國 編著',
    year: '1984',
    pdfName: '1984_中国习见蜻蜓.pdf',
    pageCount: 348,
    contentStartPage: 19,
  },
  {
    id: 'odo2007',
    titleZh: '《中國常見蜻蜓圖說》',
    authors: '何時新等 著',
    year: '2007',
    pdfName: '2007_中国常见蜻蜓图说.pdf',
    pageCount: 242,
    contentStartPage: 15,
  },
  {
    id: 'gomphidae',
    titleZh: '《中國春蜓分類》',
    authors: '趙修復 著',
    year: '1990',
    pdfName: '中國春蜒分類.pdf',
    pageCount: 499,
    contentStartPage: 18,
  },
];

function fixOdoText(raw) {
  return cn2hk(raw)
    .replace(/春蜒/g, '春蜓')
    .replace(/箭蜒/g, '箭蜓')
    .replace(/蜻蜒/g, '蜻蜓')
    .replace(/偉蜒/g, '偉蜓')
    .replace(/娇蜓/g, '蜻蜓')
    .replace(/靖蜓/g, '蜻蜓')
    .replace(/蛸蜒/g, '蜻蜓')
    .replace(/東翅亞目/g, '束翅亞目')
    .replace(/兩聦科/g, '扇蟌科')
    .replace(/玉帶蘋屬/g, '玉帶蜻屬')
    .replace(/衞蜓屬/g, '箭蜓屬')
    .replace(/徽橋蟌屬/g, '微橋蟌屬')
    .replace(/山蟌科屈檢索/g, '山蟌科屬檢索')
    .replace(/([色狹森沼尾溪暗隼山綜扇黃綠黑小腹橋脊斑原])([怒您惚惣聰螂聦])(?=[科屬（(\s])/g, '$1蟌')
    .replace(/(狹翅|森狹翅|沼狹翅|藍尾狹翅|鉗尾溪|透頂暗溪|麗扇|長腹|微橋|黃條微橋|黑脊|同患)([怒您惚惣聰螂聦])/g, '$1蟌')
    .replace(/(^|[⋯•·\s])惣屬/gm, '$1蟌屬')
    .replace(/肛附照|肛附嚣|肛附界|上肛附嚣/g, (m) => (m.startsWith('上') ? '上肛附器' : '肛附器'))
    .replace(/妞痣|翅患/g, '翅痣')
    .replace(/妞脉/g, '翅脈')
    .replace(/\bAeschna\b/g, 'Aeshna')
    .replace(/\bAeschnidae\b/g, 'Aeshnidae')
    .replace(/\bCordulegasteridae\b/g, 'Cordulegastridae')
    .replace(/\bCoenagriidae\b|\bCoenagriidue\b/g, 'Coenagrionidae')
    .replace(/\bLygoptera\b/g, 'Zygoptera')
    .replace(/\bNetrothemis\b|\bNearothemis\b/g, 'Neurothemis')
    .replace(/\bAncx\b|\bAnux\b/g, 'Anax')
    .replace(/\bCeriarion\b/g, 'Ceriagrion')
    .replace(/\bhesopa\b/g, 'hisopa')
    .replace(/\bolgmpicum\b/g, 'olympicum')
    .replace(/\bfaloia\b/g, 'fulvia')
    .replace(/\btallia\b/g, 'tullia')
    .replace(/\bforcipato\b/g, 'forcipata')
    .replace(/\bmasonz\b/g, 'masoni')
    .replace(/\brubice\b/g, 'rubiae')
    .replace(/\bs1ta\b/g, 'sita')
    .replace(/\bparthenope jalins\b/g, 'parthenope julius');
}

function normBinomial(s) {
  const clean = s
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = clean.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}`.toLowerCase() : clean.toLowerCase();
}

async function loadOdonataLexicon() {
  const bySci = new Map();
  const byZh = new Map();
  const genusToFamily = new Map();
  const hkSci = new Set();
  const vnSci = new Set();

  const register = (sciRaw, zhRaw, family, familyZh, flags = {}) => {
    if (!sciRaw) return;
    const sci = sciRaw.trim().replace(/\s+/g, ' ');
    const bin = normBinomial(sci);
    if (!/^[a-z]{3,}\s+[a-z]{3,}$/.test(bin)) return;
    const genus = sci.split(/\s+/)[0];
    if (genus && family) genusToFamily.set(genus.toLowerCase(), { family, familyZh: familyZh || '' });

    if (flags.inHK) hkSci.add(bin);
    if (flags.inVN) vnSci.add(bin);

    const existing = bySci.get(bin);
    const entry = existing || {
      scientificName: sci.split(/\s+/).slice(0, 2).join(' '),
      zhName: (zhRaw || '').trim(),
      family: family || '',
      familyZh: familyZh || '',
      genus,
      inHK: false,
      inVN: false,
    };
    if (!entry.zhName && zhRaw) entry.zhName = zhRaw.trim();
    if (!entry.family && family) entry.family = family;
    if (!entry.familyZh && familyZh) entry.familyZh = familyZh;
    if (flags.inHK) entry.inHK = true;
    if (flags.inVN) entry.inVN = true;
    bySci.set(bin, entry);

    if (zhRaw && zhRaw.trim().length >= 2) {
      const z = zhRaw.trim();
      byZh.set(z, entry);
      byZh.set(cn2hk(z), entry);
    }
  };

  try {
    const insects = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'checklist-insects.json'), 'utf8')
    );
    for (const sp of insects.species || insects || []) {
      if (sp.order !== 'Odonata') continue;
      register(sp.scientificName, sp.zhName, sp.family, sp.familyZh, { inHK: true });
      for (const syn of sp.synonyms || []) {
        const m = String(syn).match(/[A-Z][a-z]{2,}\s+[a-z]{3,}/);
        if (m) register(m[0], sp.zhName, sp.family, sp.familyZh, { inHK: true });
      }
    }
  } catch {}

  try {
    const vn = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'vietnam-odonata.json'), 'utf8')
    );
    for (const sp of vn.species || vn || []) {
      register(sp.scientificName, sp.zhName, sp.family, sp.familyZh, { inVN: true });
    }
  } catch {}

  try {
    const cnDf = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'cn-dragonflies-index.json'), 'utf8')
    );
    for (const sp of cnDf.species || []) {
      register(sp.scientificName, sp.zhName, sp.family, sp.familyZh, {
        inHK: Boolean(sp.inHK),
        inVN: Boolean(sp.inVN),
      });
    }
  } catch {}

  return { bySci, byZh, genusToFamily, hkSci, vnSci };
}

async function loadBookPages(bookId) {
  const files = (await fs.readdir(OCR_DIR))
    .filter((f) => f.startsWith(`${bookId}-c`) && f.endsWith('.json'))
    .sort();
  const pages = [];
  for (const f of files) {
    const d = JSON.parse(await fs.readFile(path.join(OCR_DIR, f), 'utf8'));
    for (const p of d.pages || []) {
      pages.push({ page: p.page, raw: p.text || '', text: fixOdoText(p.text || '') });
    }
  }
  pages.sort((a, b) => a.page - b.page);
  return pages;
}

function extractKeysFromBook(book, pages, genusToFamily) {
  const keys = [];
  const familyNameRe = /\b(Gomphidae|Aeshnidae|Libellulidae|Corduliidae|Macromiidae|Cordulegastridae|Chlorogomphidae|Calopterygidae|Euphaeidae|Chlorocyphidae|Coenagrionidae|Platycnemididae|Lestidae|Synlestidae|Megapodagrionidae|Platystictidae|Protoneuridae|Rhipidolestidae)\b/i;

  const FAMILY_ZH_TO_LATIN = {
    春蜓科: 'Gomphidae',
    箭蜓科: 'Gomphidae',
    蜓科: 'Aeshnidae',
    大蜓科: 'Cordulegastridae',
    蜻科: 'Libellulidae',
    偽蜻科: 'Corduliidae',
    大偽蜻科: 'Macromiidae',
    色蟌科: 'Calopterygidae',
    溪蟌科: 'Euphaeidae',
    鼻蟌科: 'Chlorocyphidae',
    隼蟌科: 'Chlorocyphidae',
    蟌科: 'Coenagrionidae',
    扇蟌科: 'Platycnemididae',
    絲蟌科: 'Lestidae',
    綜蟌科: 'Synlestidae',
    山蟌科: 'Megapodagrionidae',
    原蟌科: 'Protoneuridae',
    扁蟌科: 'Platystictidae',
  };

  const GENUS_ZH_TO_LATIN = {
    偉蜓屬: 'Anax',
    蜻屬: 'Libellula',
    脈蜻屬: 'Neurothemis',
    尾溪蟌屬: 'Bayadera',
    暗溪蟌屬: 'Euphaea',
    狹翅蟌屬: 'Aciagrion',
    小蟌屬: 'Agriocnemis',
    黃蟌屬: 'Ceriagrion',
    蟌屬: 'Coenagrion',
    斑蟌屬: 'Pseudagrion',
    長腹扇蟌屬: 'Coeliccia',
    微橋蟌屬: 'Caconeura',
    綠綜蟌屬: 'Megalestes',
    棘尾箭蜓屬: 'Trigomphus',
    辣尾箭蜓屬: 'Trigomphus',
    箭蜓屬: 'Gomphus',
    緬春蜓屬: 'Burmagomphus',
  };

  const GENUS_OCR_FIX = {
    ancx: 'Anax',
    anux: 'Anax',
    netrothemis: 'Neurothemis',
    nearothemis: 'Neurothemis',
    gromplus: 'Gomphus',
    gromphus: 'Gomphus',
    onychogomplaus: 'Onychogomphus',
    asiagomphius: 'Asiagomphus',
    licrogomphus: 'Microgomphus',
    brachgdiplas: 'Brachydiplax',
    agrioenemis: 'Agriocnemis',
    epitheoa: 'Epitheca',
    ceriarion: 'Ceriagrion',
  };

  let currentGenus = '';
  let currentGenusZh = '';
  let currentSubfamilyZh = '';
  let currentFamily = book.id === 'gomphidae' ? 'Gomphidae' : '';

  const isCleanKeyHeading = (line) => {
    const t = line.trim();
    if (t.length < 3 || t.length > 30) return false;
    if (/[。，、；：「」『』?!]|19\d\d|18\d\d|Zool\.|Needham|區別|所述|記載|錯誤|稱|見檢索表|在檢索表|檢索表中|檢索表裏/.test(t)) {
      return false;
    }
    return /(?:分科|分亞科|分族|分屬|分種|亞科|屬及亞屬|亞屬|科|屬|種)?檢索表?\*?$/.test(t);
  };

  const extractCleanSubfam = (txt) => {
    const m = txt.match(/(?:^|[\s、，。一二三四五六七八九十\d\.])([\u4e00-\u9fff]{2,6}亞科)/);
    if (!m) return '';
    if (/(?:本|此|該|各|其他|有|在|為|的|其|甚|易|與|放|應|大|又|是)/.test(m[1])) return '';
    return m[1];
  };

  const extractCleanGenusZh = (txt) => {
    const m = txt.match(/(?:^|[\s、，。一二三四五六七八九十\d\.])([\u4e00-\u9fff]{1,5}屬)\s*[（(\[〔]?\s*([A-Z][a-z]{3,22})?/);
    if (!m) return null;
    if (/(?:本|此|該|各|同|這個|一個|個|世界|成立|其他|認為|可能|移入|不是|現將|應該|構造|亞屬|檢索)/.test(m[1])) return null;
    if (m[2] && m[2].endsWith('idae')) return null;
    const sci = m[2] ? (GENUS_OCR_FIX[m[2].toLowerCase()] || m[2]) : (GENUS_ZH_TO_LATIN[m[1]] || '');
    return { zh: m[1], sci };
  };

  const cleanResultText = (str) =>
    str
      .replace(/^[\s●•·・…⋯\.\-—:：]+/, '')
      .replace(/[\s●•·・…⋯]+$/, '')
      .trim();

  const cleanLeadText = (str) =>
    str
      .replace(/[\s●•·・…⋯\.]+$/, '')
      .replace(/^\s*[●•·・]+\s*/, '')
      .trim();

  const splitLeadResult = (str) => {
    // Normalize runs of mixed leader dots/bullets like "…… ●...... •••" or "⋯ ••3"
    const normalized = str.replace(/[⋯•·…\.●・]{3,}/g, ' ||| ');
    const parts = normalized.split(' ||| ');
    if (parts.length >= 2) {
      const desc = cleanLeadText(parts[0]);
      const res = cleanResultText(parts.slice(1).join(' '));
      return [desc, res];
    }
    const tailDotNum = str.match(/^(.{6,}?)[⋯•·…\.●・\s]{2,}(\d{1,2})\.?$/);
    if (tailDotNum) return [cleanLeadText(tailDotNum[1]), tailDotNum[2]];
    const tailNum = str.match(/^(.{6,}?)\s+(\d{1,2})\.?$/);
    if (tailNum) return [cleanLeadText(tailNum[1]), tailNum[2]];
    const tailParen = str.match(/^(.{8,}?)\s+([\u4e00-\u9fff]{2,10}(?:科|亞科|屬|蜓|蜻|蟌|娘)\s*[（(][A-Za-z][A-Za-z\s\.]{2,28}[）)])$/);
    if (tailParen) return [cleanLeadText(tailParen[1]), cleanResultText(tailParen[2])];
    return [cleanLeadText(str), ''];
  };

  const isContinuationLine = (line) => {
    // Leader dots / bullets starting a wrapped result line, or short trailing fragment
    if (/^[●•·・…⋯\.]{2,}/.test(line)) return true;
    if (/^(?:狀|倍|條|毫米|側|紋|脈|刺|斑|節|端|緣|部|長|寬|色|形|在|存|線紋|後橫脈)/.test(line)) return true;
    if (/^\d+(?:\.\d+)?\s*(?:倍|條|毫米)/.test(line)) return true;
    return false;
  };

  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    if (pg.page < book.contentStartPage) continue;

    const pageLines = pg.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const localHeaderIdx = pageLines.findIndex(isCleanKeyHeading);

    // Update running taxonomy context from lines BEFORE any key heading on this page
    const contextLines = localHeaderIdx >= 0 ? pageLines.slice(0, localHeaderIdx) : pageLines;
    for (const pl of contextLines) {
      const fm = pl.match(familyNameRe);
      if (fm && fm[1] !== currentFamily) {
        currentFamily = fm[1];
        currentSubfamilyZh = '';
      }
      for (const [fzh, flatin] of Object.entries(FAMILY_ZH_TO_LATIN)) {
        if (pl.includes(fzh) && !/檢索/.test(pl) && !/[⋯•…]{3,}/.test(pl)) {
          if (flatin !== currentFamily) {
            currentFamily = flatin;
            currentSubfamilyZh = '';
          }
          break;
        }
      }
      const sm = extractCleanSubfam(pl);
      if (sm) currentSubfamilyZh = sm;
      const gm = extractCleanGenusZh(pl);
      if (gm && gm.sci) {
        currentGenusZh = gm.zh;
        currentGenus = gm.sci;
      }
    }

    if (localHeaderIdx < 0) continue;

    const headerLine = pageLines[localHeaderIdx].replace(/\*+$/, '').trim();

    // Combine remainder of current page + next page to capture multi-page keys
    const nextLines = (pages[i + 1]?.text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const lines = [...pageLines.slice(localHeaderIdx + 1), ...nextLines];

    // Parse entries as structured leads, merging wrapped continuation lines BEFORE pairing A/B!
    const rawLeads = [];
    let currentEntry = null;

    const flushEntry = () => {
      if (!currentEntry) return;
      const [desc, res] = splitLeadResult(currentEntry.raw);
      if (desc.length >= 2) {
        rawLeads.push({ num: currentEntry.num, desc, res });
      }
      currentEntry = null;
    };

    for (let j = 0; j < Math.min(lines.length, 110); j++) {
      const line = lines[j];
      // Stop when species account or next section begins
      if (/^[（(]\s*\d{1,3}\s*[）)]\s*[\u4e00-\u9fff]/.test(line) && rawLeads.length >= 2) break;
      if (/^\d{1,3}\.\s*[\u4e00-\u9fff]{1,6}屬\s*[（(]/.test(line) && rawLeads.length >= 2) break;
      if (/^•\s*\d+\s*[•・]?$/.test(line) || /^\d{1,3}$/.test(line)) continue;
      if (/^圖\s*\d+/.test(line)) continue;
      if (/^(?:18|19|20)\d\d[.,．\s]/.test(line)) continue;
      if (/^(?:雄腹長|雌腹長|雄性|雌性|分佈|分布)/.test(line) && rawLeads.length >= 2) break;
      if (isCleanKeyHeading(line) && rawLeads.length >= 2) break;

      const mNum = line.match(/^(\d{1,2})\s*(?:\((\d{1,2})\))?[．.、\s]+(.+)$/);
      if (mNum) {
        const parsedNum = parseInt(mNum[1], 10);
        // Ignore OCR junk like "1. 前翅 2. 後翅 3. 肛附器" figure legends
        if (/前翅.*後翅|背面觀|側面觀|衡面觀/.test(mNum[3])) {
          if (rawLeads.length >= 2) break;
          continue;
        }
        // Check if it's actually a continuation line like "5倍……寬板箭蜓" or "30條……網脈蜻"
        if (currentEntry && /^(?:倍|條|毫米|節|釐米)/.test(mNum[3].trim())) {
          currentEntry.raw += ` ${line}`;
          const [, resNow] = splitLeadResult(currentEntry.raw);
          if (resNow) flushEntry();
          continue;
        }
        if (rawLeads.length === 0 && !currentEntry && parsedNum !== 1) continue;
        // Stop if numbering suddenly resets back to 1 after couplet >= 2 (next key started!)
        if (parsedNum === 1 && rawLeads.some((l) => l.num >= 2)) break;

        flushEntry();
        currentEntry = { num: parsedNum, raw: mNum[3].trim() };
        const [, resNow] = splitLeadResult(currentEntry.raw);
        if (resNow) flushEntry();
      } else {
        if (currentEntry) {
          // Current lead didn't have a result yet — merge wrapped continuation!
          const [, curRes] = splitLeadResult(currentEntry.raw);
          if (!curRes || isContinuationLine(line)) {
            currentEntry.raw += ` ${line}`;
            const [, resAfter] = splitLeadResult(currentEntry.raw);
            if (resAfter) flushEntry();
            continue;
          }
          flushEntry();
        }
        // Starting an unnumbered Lead B right after Lead A!
        if (rawLeads.length > 0 && line.length >= 4 && !/^[\d\s\-—•·●]+$/.test(line)) {
          // Skip figure captions / page numbers
          if (/前翅.*後翅|背面觀|側面觀|衡面觀/.test(line)) continue;
          const prevNum = rawLeads[rawLeads.length - 1].num;
          currentEntry = { num: prevNum, raw: line };
          const [, resNow] = splitLeadResult(currentEntry.raw);
          if (resNow) flushEntry();
        }
      }
      if (rawLeads.length >= 56) break;
    }
    flushEntry();

    // Pair consecutive leads into valid couplets
    const couplets = [];
    for (let idx = 0; idx + 1 < rawLeads.length; idx += 2) {
      const a = rawLeads[idx];
      const b = rawLeads[idx + 1];
      if (!a.desc || a.desc.length < 2 || !b.desc || b.desc.length < 2) continue;
      if (/^[●•·・\.\s\d]+$/.test(a.desc) || /^[●•·・\.\s\d]+$/.test(b.desc)) continue;
      // Drop figure caption stubs
      if (/前翅.*後翅|背面觀/.test(a.desc) || /前翅.*後翅|背面觀/.test(b.desc)) continue;
      const numStr = String(a.num || couplets.length + 1);
      couplets.push({
        number: numStr,
        leadA: a.desc,
        resultA: a.res || String((a.num || couplets.length + 1) + 1),
        leadB: b.desc,
        resultB: b.res || '續下項',
      });
      if (couplets.length >= 28) break;
    }

    // Strict validation: must start at couplet 1 and have at least 2 clean couplets
    if (couplets.length < 2 || couplets[0].number !== '1') continue;

    // Resolve targetRank & targetName directly from header first, then verified context
    let targetRank = 'order';
    let targetName = 'Odonata';
    let explicitGenusZh = '';
    let explicitFamilyZh = '';

    for (const [gzh, glatin] of Object.entries(GENUS_ZH_TO_LATIN)) {
      if (headerLine.includes(gzh)) {
        explicitGenusZh = gzh;
        currentGenusZh = gzh;
        currentGenus = glatin;
        break;
      }
    }
    for (const [fzh, flatin] of Object.entries(FAMILY_ZH_TO_LATIN)) {
      if (headerLine.includes(fzh)) {
        explicitFamilyZh = fzh;
        currentFamily = flatin;
        break;
      }
    }

    if (/分科檢索|亞目.*檢索/.test(headerLine)) {
      targetRank = 'order';
      targetName = 'Odonata';
    } else if (book.id === 'gomphidae') {
      if (/種檢索/.test(headerLine) && currentGenus) {
        targetRank = 'genus';
        targetName = currentGenus;
      } else {
        targetRank = 'family';
        targetName = 'Gomphidae';
      }
    } else if (/種檢索/.test(headerLine) && currentGenus) {
      targetRank = 'genus';
      targetName = currentGenus;
    } else if ((/屬檢索|亞科檢索/.test(headerLine) || explicitFamilyZh) && currentFamily) {
      targetRank = 'family';
      targetName = currentFamily;
    }

    // Clean, accurate display title (never prose/pronoun fragments)
    let displayTitle = headerLine;
    if (/^(?:分?種檢索表?|雄性分種檢索表?|雌性分種檢索表?)$/.test(headerLine)) {
      const prefix = explicitGenusZh || currentGenusZh || currentGenus || targetName;
      displayTitle = `${prefix} ${headerLine}`;
    } else if (/^(?:分?屬檢索表?|屬及亞屬檢索表?)$/.test(headerLine)) {
      const famZhMatch = Object.entries(FAMILY_ZH_TO_LATIN).find(([, lat]) => lat === currentFamily)?.[0];
      const prefix = currentSubfamilyZh || explicitFamilyZh || famZhMatch || currentFamily || targetName;
      displayTitle = `${prefix} ${headerLine}`;
    } else if (/^分?亞科檢索表?$/.test(headerLine)) {
      displayTitle = `${book.id === 'gomphidae' ? '春蜓科' : currentFamily || '蜻蛉目'} ${headerLine}`;
    }

    const chapterIdx = Math.floor((pg.page - 1) / 50) + 1;
    keys.push({
      id: `${book.id}-key-p${pg.page}-${keys.length + 1}`,
      bookId: book.id,
      bookTitleZh: book.titleZh,
      targetRank,
      targetName,
      titleZh: displayTitle,
      couplets,
      bookPage: pg.page,
      chapterId: `${book.id}-ch-${String(chapterIdx).padStart(2, '0')}`,
    });
  }

  return keys;
}

function extractSpeciesFromBook(book, pages, lexicon) {
  const accounts = [];
  const seenSciInBook = new Set();

  // Build full page-indexed stream to grab clean species descriptions
  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    if (pg.page < book.contentStartPage) continue;
    const text = pg.text;
    const nextText = pages[i + 1]?.text || '';
    const combined = `${text}\n${nextText}`;

    // Candidate species headings on this page
    const candidates = [];
    const lines = text.split(/\r?\n/);

    for (let li = 0; li < lines.length; li++) {
      const line = lines[li].trim();
      const nextLine = (lines[li + 1] || '').trim();

      // Pattern A (1984): （26）角点闽箭蜓 〔Fukienogomphus prometheus （Lieftinck）〕
      const m1984 = line.match(
        /^[（(]\s*\d{1,3}\s*[）)]\s*([\u4e00-\u9fff]{2,12})\s*[（(\[〔]\s*([A-Z][a-z]{2,22}\s+[a-z]{3,22})/
      );
      if (m1984) {
        candidates.push({
          zhName: m1984[1],
          sciName: m1984[2],
          lineIdx: li,
        });
        continue;
      }

      // Pattern B (2007 & Gomphidae): "2. 双斑圆臀大蜓" followed within 1-2 lines by "Anotogaster kuchenbeiseri"
      const m2007 = line.match(/^\d{1,3}[\.．、]\s*([\u4e00-\u9fff]{2,12})$/);
      if (m2007) {
        const nextLine2 = (lines[li + 2] || '').trim();
        const mSci =
          nextLine.match(/^([A-Z][a-z]{2,22}\s+[a-z]{3,22})/) ||
          nextLine2.match(/^([A-Z][a-z]{2,22}\s+[a-z]{3,22})/);
        if (mSci) {
          candidates.push({
            zhName: m2007[1],
            sciName: mSci[1],
            lineIdx: li,
          });
          continue;
        }
      }

      // Pattern B2 (Gomphidae figure captions): "圖5-16.4 Leptogomphus elegans hongkongensis Asahina"
      const mFig = line.match(
        /^圖\s*\d+[-–—\.]+\d+(?:\.\d+)?\s+([A-Z][a-z]{2,22}\s+[a-z]{3,22})/
      );
      if (mFig && book.id === 'gomphidae') {
        const bin = normBinomial(mFig[1]);
        const lex = lexicon.bySci.get(bin);
        candidates.push({
          zhName: lex?.zhName || mFig[1],
          sciName: lex?.scientificName || mFig[1],
          lineIdx: li,
        });
        continue;
      }

      // Pattern C (Gomphidae / general): Chinese name + Latin binomial on same or next line
      const mGen = line.match(
        /(?:^|\d+[\.．、\s]+)([\u4e00-\u9fff]{2,10}(?:蜓|蜻|蟌|娘))\s*[（(,\s]*([A-Z][a-z]{2,22}\s+[a-z]{3,22})/
      );
      if (mGen && line.length < 95 && !/[⋯•…]{3,}/.test(line)) {
        candidates.push({
          zhName: mGen[1],
          sciName: mGen[2],
          lineIdx: li,
        });
        continue;
      }

      // Pattern D: Exact known Odonata binomial from lexicon appearing as a heading/line start
      const mBin = line.match(/^([A-Z][a-z]{2,22}\s+[a-z]{3,22})\b/);
      if (mBin && line.length < 85 && !/[⋯•…]{3,}/.test(line)) {
        const bin = normBinomial(mBin[1]);
        const lex = lexicon.bySci.get(bin);
        if (lex) {
          candidates.push({
            zhName: lex.zhName || mBin[1],
            sciName: lex.scientificName,
            lineIdx: li,
          });
        }
      }
    }

    for (let ci = 0; ci < candidates.length; ci++) {
      const c = candidates[ci];
      const bin = normBinomial(c.sciName);
      if (!/^[a-z]{3,}\s+[a-z]{3,}$/.test(bin)) continue;
      if (seenSciInBook.has(bin)) continue;

      const lex = lexicon.bySci.get(bin);
      const genus = c.sciName.split(/\s+/)[0];
      const gFam = lexicon.genusToFamily.get(genus.toLowerCase());
      // Validate genus is plausible Odonata (either in lexicon, genusToFamily, or Gomphidae book with *gomphus/*)
      if (
        !lex &&
        !gFam &&
        book.id === 'gomphidae' &&
        !/gomph|ictin|sinictin|siebold|hagen|david|stylur|ophiogomph|nihonogomph|merogomph|macrogomph|leptogomph|heliogomph|burmagomph|asiagomph|anormogomph|lamelligomph|megalogomph|melligomph|phaenandrogomph|platygomph|scalmogomph|shaogomph|trigomph/i.test(
          genus
        )
      ) {
        continue;
      }

      // Extract snippet from heading until next heading (max 1100 chars)
      const startPos = text.indexOf(c.sciName);
      const sliceBase = startPos >= 0 ? combined.slice(startPos) : combined;
      const nextCand = candidates[ci + 1];
      let endPos = 1150;
      if (nextCand) {
        const np = sliceBase.indexOf(nextCand.sciName, c.sciName.length + 10);
        if (np > 40 && np < endPos) endPos = np;
      }
      const desc = sliceBase
        .slice(0, endPos)
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (desc.length < 40) continue;

      const distMatch = desc.match(/分佈[：:\s]+([^\n。]{2,120})/);
      const chapterIdx = Math.floor((pg.page - 1) / 50) + 1;
      const finalSci = lex?.scientificName || c.sciName.split(/\s+/).slice(0, 2).join(' ');
      const finalZh = c.zhName || lex?.zhName || finalSci;

      seenSciInBook.add(bin);
      accounts.push({
        id: `${book.id}-${bin.replace(/\s+/g, '-')}`,
        bookId: book.id,
        bookTitleZh: book.titleZh,
        scientificName: finalSci,
        zhName: finalZh,
        family:
          lex?.family ||
          gFam?.family ||
          (book.id === 'gomphidae' ? 'Gomphidae' : undefined),
        familyZh:
          lex?.familyZh ||
          gFam?.familyZh ||
          (book.id === 'gomphidae' ? '春蜓科' : undefined),
        genus,
        descriptionZh: desc,
        distributionZh: distMatch ? distMatch[1].trim() : undefined,
        bookPage: pg.page,
        chapterId: `${book.id}-ch-${String(chapterIdx).padStart(2, '0')}`,
        inHK: lexicon.hkSci.has(bin),
        inVN: lexicon.vnSci.has(bin),
      });
    }
  }

  return accounts;
}

function buildBookChapters(book, pages, accounts) {
  const accountsByPage = new Map();
  for (const a of accounts) {
    if (!accountsByPage.has(a.bookPage)) accountsByPage.set(a.bookPage, []);
    accountsByPage.get(a.bookPage).push(a);
  }

  const chapters = [];
  const CHUNK = 50;
  for (let start = 1; start <= book.pageCount; start += CHUNK) {
    const end = Math.min(book.pageCount, start + CHUNK - 1);
    const chNum = Math.floor((start - 1) / CHUNK) + 1;
    const chPages = pages.filter((p) => p.page >= start && p.page <= end);
    const mentionedMap = new Map();

    const pageRecs = chPages.map((pg) => {
      const pageAccounts = accountsByPage.get(pg.page) || [];
      const mentions = pageAccounts.map((a) => {
        const k = normBinomial(a.scientificName);
        if (!mentionedMap.has(k)) {
          mentionedMap.set(k, {
            k,
            s: a.scientificName,
            z: a.zhName,
            g: a.family,
          });
        }
        return {
          k,
          s: a.scientificName,
          z: a.zhName,
          t: Array.from(new Set([a.zhName, a.scientificName].filter(Boolean))),
        };
      });
      return {
        p: pg.page,
        text: pg.text,
        mentions,
      };
    });

    const mentionedSpecies = Array.from(mentionedMap.values());
    chapters.push({
      id: `${book.id}-ch-${String(chNum).padStart(2, '0')}`,
      issueNum: chNum,
      issueLabel: `P.${start}–${end}`,
      dateLabel: `${book.authors} (${book.year})`,
      filename: book.pdfName,
      highlightTitle: `${book.titleZh} 第 ${start}–${end} 頁`,
      pageCount: pageRecs.length,
      mentionedSpeciesCount: mentionedSpecies.length,
      mentionedSpecies,
      pages: pageRecs,
    });
  }
  return chapters;
}

async function main() {
  const lexicon = await loadOdonataLexicon();
  console.log(
    `Loaded Odonata lexicon: ${lexicon.bySci.size} sci names (${lexicon.hkSci.size} HK, ${lexicon.vnSci.size} VN)`
  );

  const allAccounts = [];
  const allKeys = [];
  const allChapters = [];
  const bookStats = [];

  for (const book of BOOKS) {
    const pages = await loadBookPages(book.id);
    const accounts = extractSpeciesFromBook(book, pages, lexicon);
    const keys = extractKeysFromBook(book, pages, lexicon.genusToFamily);
    const chapters = buildBookChapters(book, pages, accounts);

    allAccounts.push(...accounts);
    allKeys.push(...keys);
    allChapters.push(...chapters);
    bookStats.push({
      id: book.id,
      titleZh: book.titleZh,
      authors: book.authors,
      year: book.year,
      pageCount: pages.length,
      speciesCount: accounts.length,
      keyCount: keys.length,
    });
  }

  const bySci = {};
  const uniqueSci = new Set();
  const hkSci = new Set();
  const vnSci = new Set();
  allAccounts.forEach((acc, idx) => {
    const bin = normBinomial(acc.scientificName);
    uniqueSci.add(bin);
    if (acc.inHK) hkSci.add(bin);
    if (acc.inVN) vnSci.add(bin);
    if (!bySci[bin]) bySci[bin] = [];
    bySci[bin].push(idx);
  });

  const keysByTarget = {};
  allKeys.forEach((k, idx) => {
    const tk = `${k.targetRank}:${k.targetName.toLowerCase()}`;
    if (!keysByTarget[tk]) keysByTarget[tk] = [];
    keysByTarget[tk].push(idx);
  });

  const bundle = {
    generatedAt: new Date().toISOString(),
    books: bookStats,
    totalSpeciesEntries: allAccounts.length,
    uniqueSpeciesCount: uniqueSci.size,
    hkMatchedCount: hkSci.size,
    vnMatchedCount: vnSci.size,
    totalKeys: allKeys.length,
    accounts: allAccounts,
    bySci,
    keys: allKeys,
    keysByTarget,
    chapters: allChapters,
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, 'cn-odonata-classics.json');
  await fs.writeFile(outPath, JSON.stringify(bundle), 'utf8');
  const stat = await fs.stat(outPath);

  console.log('=== Chinese Odonata Classics Ingest Complete ===');
  console.log(
    JSON.stringify(
      {
        books: bookStats,
        totalSpeciesEntries: allAccounts.length,
        uniqueSpeciesCount: uniqueSci.size,
        hkMatchedCount: hkSci.size,
        vnMatchedCount: vnSci.size,
        totalKeys: allKeys.length,
        sizeKB: (stat.size / 1024).toFixed(1),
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
