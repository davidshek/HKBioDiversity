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
    .replace(/娇蜓/g, '蜻蜓')
    .replace(/靖蜓/g, '蜻蜓')
    .replace(/蛸蜒/g, '蜻蜓')
    .replace(/肛附照|肛附嚣|肛附界/g, '肛附器')
    .replace(/妞痣|翅患/g, '翅痣')
    .replace(/妞脉/g, '翅脈')
    .replace(/Aeschna\b/g, 'Aeshna')
    .replace(/Aeschnidae\b/g, 'Aeshnidae')
    .replace(/Cordulegasteridae\b/g, 'Cordulegastridae')
    .replace(/Coenagriidae\b|Coenagriidue\b/g, 'Coenagrionidae');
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

  const GENUS_OCR_FIX = {
    ancx: 'Anax',
    anux: 'Anax',
    gromplus: 'Gomphus',
    gromphus: 'Gomphus',
    onychogomplaus: 'Onychogomphus',
    asiagomphius: 'Asiagomphus',
    licrogomphus: 'Microgomphus',
    brachgdiplas: 'Brachydiplax',
    agrioenemis: 'Agriocnemis',
    epitheoa: 'Epitheca',
  };

  let currentGenus = '';
  let currentGenusZh = '';
  let currentSubfamilyZh = '';
  let currentFamily = book.id === 'gomphidae' ? 'Gomphidae' : '';

  const isCleanKeyHeading = (line) => {
    const t = line.trim();
    if (t.length < 3 || t.length > 30) return false;
    // Reject prose sentences, bibliographic citations, years, and mid-sentence mentions
    if (/[。，、；：「」『』?!]|19\d\d|18\d\d|Zool\.|Needham|區別|所述|記載|錯誤|稱|見檢索表|在檢索表|檢索表中|檢索表裏/.test(t)) {
      return false;
    }
    return /(?:分科|分亞科|分族|分屬|分種|亞科|屬及亞屬|亞屬|科|屬|種)?檢索表?\*?$/.test(t);
  };

  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    if (pg.page < book.contentStartPage) continue;

    const famMatch = pg.text.match(familyNameRe);
    if (famMatch) currentFamily = famMatch[1];

    const extractCleanSubfam = (txt) => {
      const m = txt.match(/(?:^|[\s、，。])([\u4e00-\u9fff]{2,6}亞科)/);
      if (!m) return '';
      if (/(?:本|此|該|各|其他|有|在|為|的|其|甚|易|與|放|應)/.test(m[1])) return '';
      return m[1];
    };
    const extractCleanGenusZh = (txt) => {
      const m = txt.match(/(?:^|[\s、，。一二三四五六七八九十\d\.])([\u4e00-\u9fff]{1,6}屬)\s*[（(\[〔]?\s*([A-Z][a-z]{3,22})?/);
      if (!m) return null;
      if (/(?:本|此|該|各|同|一個|其他|認為|可能|移入|不是|現將|應該|構造|亞屬)/.test(m[1])) return null;
      if (m[2] && m[2].endsWith('idae')) return null;
      return { zh: m[1], sci: m[2] ? (GENUS_OCR_FIX[m[2].toLowerCase()] || m[2]) : '' };
    };

    const sf = extractCleanSubfam(pg.text);
    if (sf) currentSubfamilyZh = sf;

    const gmPage = extractCleanGenusZh(pg.text);
    if (gmPage && gmPage.sci) {
      currentGenusZh = gmPage.zh;
      currentGenus = gmPage.sci;
    }

    const pageLines = pg.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const localHeaderIdx = pageLines.findIndex(isCleanKeyHeading);
    if (localHeaderIdx < 0) continue;

    const headerLine = pageLines[localHeaderIdx].replace(/\*+$/, '').trim();

    // Update context from lines immediately preceding the key heading on the same page
    for (let k = Math.max(0, localHeaderIdx - 6); k < localHeaderIdx; k++) {
      const prev = pageLines[k];
      const sm = extractCleanSubfam(prev);
      if (sm) currentSubfamilyZh = sm;
      const gm = extractCleanGenusZh(prev);
      if (gm) {
        currentGenusZh = gm.zh;
        if (gm.sci) currentGenus = gm.sci;
      }
    }

    // Combine remainder of current page + next page to capture multi-page keys
    const nextLines = (pages[i + 1]?.text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const lines = [...pageLines.slice(localHeaderIdx + 1), ...nextLines];

    const couplets = [];
    let curNum = 0;
    let leadA = '';
    let resultA = '';

    for (let j = 0; j < Math.min(lines.length, 95); j++) {
      const line = lines[j];
      if (/^[（(]\d+[）)]\s*[\u4e00-\u9fff]/.test(line) && couplets.length >= 2) break;
      if (/^圖\s*\d+/.test(line)) continue;
      // Reject bibliography / synonymy lines starting with 4-digit year
      if (/^(?:18|19|20)\d\d[.,．\s]/.test(line)) continue;

      const mNum = line.match(/^(\d{1,2})\s*(?:\((\d{1,2})\))?[．.、\s]+(.+)$/);
      const splitLeadResult = (str) => {
        const dotSplit = str.split(/[⋯•·…\.]{3,}/);
        if (dotSplit.length >= 2) {
          return [dotSplit[0].trim(), dotSplit.slice(1).join(' ').trim()];
        }
        const tailNum = str.match(/^(.{8,}?)\s+(\d{1,2})$/);
        if (tailNum) return [tailNum[1].trim(), tailNum[2]];
        return [str.trim(), ''];
      };

      if (mNum) {
        const parsedNum = parseInt(mNum[1], 10);
        // Must start key at couplet 1!
        if (couplets.length === 0 && !leadA && parsedNum !== 1) continue;
        curNum = parsedNum;
        const [desc, res] = splitLeadResult(mNum[3]);
        if (!leadA) {
          leadA = desc;
          resultA = res;
        } else {
          couplets.push({
            number: String(curNum),
            leadA,
            resultA: resultA || String(curNum + 1),
            leadB: desc,
            resultB: res || '續下項',
          });
          leadA = '';
          resultA = '';
        }
      } else if (leadA && line.length >= 6 && !/^[\d\s\-—]+$/.test(line)) {
        const [desc, res] = splitLeadResult(line);
        if (res || couplets.length < 25) {
          couplets.push({
            number: String(curNum),
            leadA,
            resultA: resultA || String(curNum + 1),
            leadB: desc,
            resultB: res || '續下項',
          });
          leadA = '';
          resultA = '';
        }
      }
      if (couplets.length >= 28) break;
    }

    // Strict validation: must start at couplet 1 and have at least 2 valid couplets
    if (couplets.length < 2 || couplets[0].number !== '1') continue;

    let targetRank = 'order';
    let targetName = 'Odonata';
    if (book.id === 'gomphidae') {
      if (/種檢索/.test(headerLine) && currentGenus) {
        targetRank = 'genus';
        targetName = currentGenus;
      } else {
        targetRank = 'family';
        targetName = 'Gomphidae';
      }
    } else if (/屬檢索/.test(headerLine) && currentFamily) {
      targetRank = 'family';
      targetName = currentFamily;
    } else if (/種檢索/.test(headerLine) && currentGenus) {
      targetRank = 'genus';
      targetName = currentGenus;
    } else if (currentFamily && /科/.test(headerLine)) {
      targetRank = 'family';
      targetName = currentFamily;
    }

    // Enrich generic headings ("屬檢索表", "種檢索") with contextual subfamily/genus + page
    let displayTitle = headerLine;
    if (/^(?:分?種檢索表?|雄性分種檢索表?|雌性分種檢索表?)$/.test(headerLine)) {
      const prefix = currentGenusZh || currentGenus || targetName;
      displayTitle = `${prefix} ${headerLine}`;
    } else if (/^(?:分?屬檢索表?|屬及亞屬檢索表?)$/.test(headerLine)) {
      const prefix = currentSubfamilyZh || currentFamily || targetName;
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
