/**
 * Ingests the 3 Classic Chinese Butterfly Monographs (1,419 pages total):
 *  1. 中国蝶类志（上册）.pdf (423p) + 中國蝶类志（下冊）.pdf (445p) — 周堯 主編 (merged as `dielei`)
 *  2. 中國灰蝶志.pdf (551p) — 王敏、范驍凌 著 (`huidie`)
 *
 * Reads cached Apple Vision OCR chunks from `data-raw/ocr-cache/cn-butt-monographs/`
 * and writes `data-raw/vault-source/cn-butterfly-monographs.json`.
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

const OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-butt-monographs');
const OUT_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const cn2hk = OpenCC.Converter({ from: 'cn', to: 'hk' });

const FAMILY_TRAD_TO_MODERN = {
  鳳蝶科: ['Papilionidae', '鳳蝶科'],
  絹蝶科: ['Papilionidae', '鳳蝶科'],
  粉蝶科: ['Pieridae', '粉蝶科'],
  斑蝶科: ['Nymphalidae', '蛺蝶科'],
  環蝶科: ['Nymphalidae', '蛺蝶科'],
  眼蝶科: ['Nymphalidae', '蛺蝶科'],
  蛺蝶科: ['Nymphalidae', '蛺蝶科'],
  珍蝶科: ['Nymphalidae', '蛺蝶科'],
  喙蝶科: ['Nymphalidae', '蛺蝶科'],
  蜆蝶科: ['Riodinidae', '蜆蝶科'],
  灰蝶科: ['Lycaenidae', '灰蝶科'],
  弄蝶科: ['Hesperiidae', '弄蝶科'],
};

const FAMILY_LATIN_TO_MODERN = {
  papilionidae: ['Papilionidae', '鳳蝶科'],
  parnassiidae: ['Papilionidae', '鳳蝶科'],
  pieridae: ['Pieridae', '粉蝶科'],
  danaidae: ['Nymphalidae', '蛺蝶科'],
  amathusiidae: ['Nymphalidae', '蛺蝶科'],
  satyridae: ['Nymphalidae', '蛺蝶科'],
  nymphalidae: ['Nymphalidae', '蛺蝶科'],
  acraeidae: ['Nymphalidae', '蛺蝶科'],
  libytheidae: ['Nymphalidae', '蛺蝶科'],
  riodinidae: ['Riodinidae', '蜆蝶科'],
  lycaenidae: ['Lycaenidae', '灰蝶科'],
  hesperiidae: ['Hesperiidae', '弄蝶科'],
};

function fixButtText(raw) {
  return cn2hk(raw)
    .replace(/蛱蝶/g, '蛺蝶')
    .replace(/凤蝶/g, '鳳蝶')
    .replace(/蚬蝶/g, '蜆蝶')
    .replace(/绢蝶/g, '絹蝶')
    .replace(/环蝶/g, '環蝶')
    .replace(/翅脉/g, '翅脈');
}

function normBinomial(s) {
  const clean = s
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = clean.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}`.toLowerCase() : clean.toLowerCase();
}

async function loadButterflyLexicon() {
  const bySci = new Map();
  const genusToFamily = new Map();
  const hkSci = new Set();

  const register = (sciRaw, zhRaw, family, familyZh, inHK = false) => {
    if (!sciRaw) return;
    const sci = sciRaw.trim().replace(/\s+/g, ' ');
    const bin = normBinomial(sci);
    if (!/^[a-z]{3,}\s+[a-z]{3,}$/.test(bin)) return;
    const genus = sci.split(/\s+/)[0];
    if (genus && family) {
      genusToFamily.set(genus.toLowerCase(), { family, familyZh: familyZh || '' });
    }
    if (inHK) hkSci.add(bin);
    const prev = bySci.get(bin);
    const entry = prev || {
      scientificName: sci.split(/\s+/).slice(0, 2).join(' '),
      zhName: (zhRaw || '').trim(),
      family: family || '',
      familyZh: familyZh || '',
      genus,
      inHK: false,
    };
    if (!entry.zhName && zhRaw) entry.zhName = zhRaw.trim();
    if (!entry.family && family) entry.family = family;
    if (!entry.familyZh && familyZh) entry.familyZh = familyZh;
    if (inHK) entry.inHK = true;
    bySci.set(bin, entry);
  };

  try {
    const insects = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'checklist-insects.json'), 'utf8')
    );
    for (const sp of insects.species || insects || []) {
      if (sp.order !== 'Lepidoptera') continue;
      register(sp.scientificName, sp.zhName, sp.family, sp.familyZh, true);
    }
  } catch {}

  try {
    const tw = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'tw-butterflies.json'), 'utf8')
    );
    for (const sp of tw.species || []) {
      register(sp.scientificName, sp.zhNameTw, sp.family, sp.familyZh, Boolean(sp.inHK));
    }
  } catch {}

  try {
    const cnButt = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'cn-butterflies-index.json'), 'utf8')
    );
    for (const g of cnButt.generaList || []) {
      if (g.genus && g.family) {
        genusToFamily.set(g.genus.toLowerCase(), {
          family: g.family,
          familyZh: g.familyZh || '',
        });
      }
    }
  } catch {}

  return { bySci, genusToFamily, hkSci };
}

async function loadChunksByPrefix(prefix, pageOffset = 0) {
  const files = (await fs.readdir(OCR_DIR))
    .filter((f) => f.startsWith(`${prefix}-c`) && f.endsWith('.json'))
    .sort();
  const pages = [];
  for (const f of files) {
    const d = JSON.parse(await fs.readFile(path.join(OCR_DIR, f), 'utf8'));
    for (const p of d.pages || []) {
      pages.push({
        page: p.page + pageOffset,
        origPage: p.page,
        text: fixButtText(p.text || ''),
      });
    }
  }
  pages.sort((a, b) => a.page - b.page);
  return pages;
}

function extractKeys(bookId, bookTitleZh, pages, startPage, defaultFamily = '') {
  const keys = [];
  let curFamily = defaultFamily;
  let curSubfamilyZh = '';
  let curTribeZh = '';
  let curGenus = '';
  let curGenusZh = '';

  const famRe = /\b(Papilionidae|Parnassiidae|Pieridae|Danaidae|Amathusiidae|Satyridae|Nymphalidae|Acraeidae|Libytheidae|Riodinidae|Lycaenidae|Hesperiidae)\b/i;

  const isCleanKeyHeading = (line) => {
    const t = line
      .replace(/BUTTERFLIES\s+FAUNA\s+SIN[A-Z]+:\s*L\.?YCAENIDAE/gi, '')
      .replace(/[，,、。;；]+$/g, '')
      .trim();
    if (t.length < 3 || t.length > 28) return false;
    if (/[。，、；：「」『』?!]|18\d\d|19\d\d|Staudinger|區別|所述|見檢索表/.test(t)) {
      return false;
    }
    return /(?:分科|分亞科|分族|分屬|分種|亞科|屬|種)檢索表?$/.test(t);
  };

  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    if (pg.page < startPage) continue;

    const fm = pg.text.match(famRe);
    if (fm) {
      const mod = FAMILY_LATIN_TO_MODERN[fm[1].toLowerCase()];
      if (mod) curFamily = mod[0];
    }

    const pageLines = pg.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const extractSubfam = (pl) => {
      const m = pl.match(/(?:^|[\s、，。一二三四五六七八九十])([\u4e00-\u9fff]{2,6}亞科)/);
      if (!m || /(?:本文|采用|採用|其|本|各|其他|分亞科)/.test(m[1])) return '';
      return m[1];
    };
    const extractTribe = (pl) => {
      const m = pl.match(/(?:^|[\s、，。一二三四五六七八九十])([\u4e00-\u9fff]{2,6}族)/);
      if (!m || /(?:本文|采用|採用|其|本|各|其他|分族)/.test(m[1])) return '';
      return m[1];
    };
    for (const pl of pageLines) {
      const sfm = extractSubfam(pl);
      if (sfm) curSubfamilyZh = sfm;
      const trm = extractTribe(pl);
      if (trm) curTribeZh = trm;
      // Match genus headings like "（一一八）嫵灰蝶屬 Udara Toxopeus, 1928" or "圓灰蝶屬 Poritia"
      const gm = pl.match(/([\u4e00-\u9fff]{1,8}屬)\s*[（(\s]*([A-Z][a-z]{2,22})\b/);
      if (gm && !/(?:本屬|此屬|該屬|分屬)/.test(gm[1]) && !gm[2].endsWith('idae') && !gm[2].endsWith('inae') && !gm[2].endsWith('ini')) {
        curGenusZh = gm[1];
        curGenus = gm[2];
      }
    }

    const localHeaderIdx = pageLines.findIndex(isCleanKeyHeading);
    if (localHeaderIdx < 0) continue;

    const rawHeader = pageLines[localHeaderIdx]
      .replace(/BUTTERFLIES\s+FAUNA\s+SIN[A-Z]+:\s*L\.?YCAENIDAE/gi, '')
      .replace(/[，,、。;；]+$/g, '')
      .trim();

    // Refine genus/tribe/subfamily from lines just before the key heading (using strict cleaners!)
    for (let k = Math.max(0, localHeaderIdx - 12); k < localHeaderIdx; k++) {
      const pl = pageLines[k];
      const sfm = extractSubfam(pl);
      if (sfm && !/(?:是|灰蝶科中|叉一大|另一|較大)/.test(sfm)) curSubfamilyZh = sfm;
      const trm = extractTribe(pl);
      if (trm) curTribeZh = trm;
      const gm = pl.match(/([\u4e00-\u9fff]{1,6}屬)\s*[（(\s]*([A-Z][a-z]{2,22})\b/);
      if (gm && !/(?:本屬|此屬|該屬|分屬|這個|一個)/.test(gm[1]) && !gm[2].endsWith('idae') && !gm[2].endsWith('inae') && !gm[2].endsWith('ini')) {
        curGenusZh = gm[1];
        curGenus = gm[2];
      }
    }

    const nextLines = (pages[i + 1]?.text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const lines = [...pageLines.slice(localHeaderIdx + 1), ...nextLines];

    const cleanResult = (str) =>
      str
        .replace(/^[\s●•·・…⋯\.\-—:：]+/, '')
        .replace(/[\s●•·・…⋯]+$/, '')
        .trim();
    const cleanLead = (str) =>
      str
        .replace(/[\s●•·・…⋯\.]+$/, '')
        .replace(/^\s*[●•·・]+\s*/, '')
        .trim();

    const splitLeadResult = (str) => {
      const normalized = str.replace(/[⋯•·…\.●・]{3,}/g, ' ||| ');
      const parts = normalized.split(' ||| ');
      if (parts.length >= 2) {
        return [cleanLead(parts[0]), cleanResult(parts.slice(1).join(' '))];
      }
      const tailBullet = str.match(/^(.{6,}?)\s*[•・]\s*(.+)$/);
      if (tailBullet) return [cleanLead(tailBullet[1]), cleanResult(tailBullet[2])];
      const tailNum = str.match(/^(.{6,}?)\s+(\d{1,2})\.?$/);
      if (tailNum) return [cleanLead(tailNum[1]), tailNum[2]];
      return [cleanLead(str), ''];
    };

    const rawLeads = [];
    let currentEntry = null;
    const flushEntry = () => {
      if (!currentEntry) return;
      const [desc, res] = splitLeadResult(currentEntry.raw);
      if (desc.length >= 2) rawLeads.push({ num: currentEntry.num, desc, res });
      currentEntry = null;
    };

    for (let j = 0; j < Math.min(lines.length, 95); j++) {
      const line = lines[j];
      // Stop cleanly at English translation key, next species heading, or page headers
      if (/^Key\s+to\s+/i.test(line) && rawLeads.length >= 2) break;
      if (/^\d{2,4}[.．、]\s*[\u4e00-\u9fff]{2,}/.test(line) && rawLeads.length >= 2) break;
      if (/^圖\s*\d+|^Fig\.\s*\d+/i.test(line)) {
        if (rawLeads.length >= 2) break;
        continue;
      }
      if (/BUTTERFLIES\s+FAUNA|中國灰蝶志|中國蝶類志/.test(line)) continue;
      if (/^[7］\]\[•·\s]*\d{2,4}$/.test(line)) continue;
      if (/^(?:18|19|20)\d\d[.,．\s]/.test(line)) continue;
      if (isCleanKeyHeading(line) && rawLeads.length >= 2) break;

      const mNum = line.match(/^(\d{1,2})\s*(?:\((\d{1,2})\))?[．.、\s]*([^\d].+)$/);
      if (mNum) {
        const parsedNum = parseInt(mNum[1], 10);
        if (rawLeads.length === 0 && !currentEntry && parsedNum !== 1) continue;
        if (parsedNum === 1 && rawLeads.some((l) => l.num >= 2)) break;
        flushEntry();
        currentEntry = { num: parsedNum, raw: mNum[3].trim() };
        const [, resNow] = splitLeadResult(currentEntry.raw);
        if (resNow) flushEntry();
      } else {
        if (currentEntry) {
          const [, curRes] = splitLeadResult(currentEntry.raw);
          if (!curRes || /^[●•·・…⋯\.]{2,}/.test(line)) {
            currentEntry.raw += ` ${line}`;
            const [, resAfter] = splitLeadResult(currentEntry.raw);
            if (resAfter) flushEntry();
            continue;
          }
          flushEntry();
        }
        if (rawLeads.length > 0 && line.length >= 3 && !/^[\d\s\-—•·●]+$/.test(line)) {
          const prevNum = rawLeads[rawLeads.length - 1].num;
          currentEntry = { num: prevNum, raw: line };
          const [, resNow] = splitLeadResult(currentEntry.raw);
          if (resNow) flushEntry();
        }
      }
      if (rawLeads.length >= 56) break;
    }
    flushEntry();

    const couplets = [];
    for (let idx = 0; idx + 1 < rawLeads.length; idx += 2) {
      const a = rawLeads[idx];
      const b = rawLeads[idx + 1];
      if (!a.desc || a.desc.length < 3 || !b.desc || b.desc.length < 3) continue;
      if (/^[●•·・\.\s\d]+$/.test(a.desc) || /^[●•·・\.\s\d]+$/.test(b.desc)) continue;
      if (/BUTTERFLIES\s+FAUNA|中國灰蝶志/.test(a.desc) || /BUTTERFLIES\s+FAUNA|中國灰蝶志/.test(b.desc)) continue;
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

    if (couplets.length < 2 || couplets[0].number !== '1') continue;

    let targetRank = 'order';
    let targetName = 'Lepidoptera';
    if (bookId === 'huidie') {
      if (/種檢索/.test(rawHeader) && curGenus) {
        targetRank = 'genus';
        targetName = curGenus;
      } else {
        targetRank = 'family';
        targetName = 'Lycaenidae';
      }
    } else if (/種檢索/.test(rawHeader) && curGenus) {
      targetRank = 'genus';
      targetName = curGenus;
    } else if ((/屬檢索|族檢索|亞科檢索/.test(rawHeader) || /科/.test(rawHeader)) && curFamily) {
      targetRank = 'family';
      targetName = curFamily;
    }

    let displayTitle = rawHeader;
    if (/^分?種檢索表?$/.test(rawHeader)) {
      displayTitle = `${curGenusZh || curGenus || targetName} ${rawHeader}`;
    } else if (/^分?屬檢索表?$/.test(rawHeader)) {
      displayTitle = `${curTribeZh || curSubfamilyZh || '灰蝶科'} ${rawHeader}`;
    } else if (/^分?族檢索表?$/.test(rawHeader)) {
      displayTitle = `${curSubfamilyZh || '灰蝶科'} ${rawHeader}`;
    } else if (/^分?亞科檢索表?$/.test(rawHeader)) {
      displayTitle = `灰蝶科 ${rawHeader}`;
    }

    const chIdx = Math.floor((pg.page - 1) / 50) + 1;
    keys.push({
      id: `${bookId}-key-p${pg.page}-${keys.length + 1}`,
      bookId,
      bookTitleZh,
      targetRank,
      targetName,
      titleZh: displayTitle,
      couplets,
      bookPage: pg.page,
      chapterId: `${bookId}-ch-${String(chIdx).padStart(2, '0')}`,
    });
  }

  return keys;
}

function extractSpecies(bookId, bookTitleZh, pages, startPage, lexicon, defaultFamily = '', defaultFamilyZh = '') {
  const accounts = [];
  const seenSci = new Set();
  let curFamily = defaultFamily;
  let curFamilyZh = defaultFamilyZh;

  const famZhRe = /(鳳蝶科|絹蝶科|粉蝶科|斑蝶科|環蝶科|眼蝶科|蛺蝶科|珍蝶科|喙蝶科|蜆蝶科|灰蝶科|弄蝶科)/;

  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    if (pg.page < startPage) continue;
    const text = pg.text;
    const nextText = pages[i + 1]?.text || '';
    const combined = `${text}\n${nextText}`;

    const fzm = text.match(famZhRe);
    if (fzm && FAMILY_TRAD_TO_MODERN[fzm[1]] && bookId !== 'huidie') {
      [curFamily, curFamilyZh] = FAMILY_TRAD_TO_MODERN[fzm[1]];
    }

    const lines = text.split(/\r?\n/);
    const candidates = [];

    for (let li = 0; li < lines.length; li++) {
      const line = lines[li].trim();
      const nextLine = (lines[li + 1] || '').trim();
      if (!line || /[⋯•…]{3,}/.test(line)) continue;

      // Pattern 1: 中文蝶名 + Latin binomial on same line (supports circled digits ①-⑳ in 中國蝶類志)
      const m1 = line.match(
        /^(?:[①-⑳\s]|[（(]?\d{1,4}[）)\.．、\s]+)?([\u4e00-\u9fff]{2,12}蝶)\s*[（(,\s]*([A-Z][a-z]{2,22}\s+[a-z]{3,22})/
      );
      if (m1 && line.length < 100) {
        candidates.push({ zhName: m1[1], sciName: m1[2] });
        continue;
      }

      // Pattern 2: Heading line with 中文蝶名, next line starts with Latin binomial
      const m2 = line.match(/^(?:[（(]?\d{1,4}[）)\.．、\s]+)?([\u4e00-\u9fff]{2,12}蝶)$/);
      if (m2) {
        const mSci = nextLine.match(/^([A-Z][a-z]{2,22}\s+[a-z]{3,22})/);
        if (mSci) {
          candidates.push({ zhName: m2[1], sciName: mSci[1] });
          continue;
        }
      }

      // Pattern 3: Known Lepidoptera binomial from lexicon
      const m3 = line.match(/^([A-Z][a-z]{2,22}\s+[a-z]{3,22})\b/);
      if (m3 && line.length < 90) {
        const bin = normBinomial(m3[1]);
        const lex = lexicon.bySci.get(bin);
        if (lex) {
          candidates.push({ zhName: lex.zhName || m3[1], sciName: lex.scientificName });
        }
      }
    }

    for (let ci = 0; ci < candidates.length; ci++) {
      const c = candidates[ci];
      const bin = normBinomial(c.sciName);
      if (!/^[a-z]{3,}\s+[a-z]{3,}$/.test(bin)) continue;
      if (seenSci.has(bin)) continue;

      const lex = lexicon.bySci.get(bin);
      const genus = c.sciName.split(/\s+/)[0];
      const gFam = lexicon.genusToFamily.get(genus.toLowerCase());
      if (!lex && !gFam && bookId !== 'huidie' && !curFamily) continue;

      const startPos = text.indexOf(c.sciName);
      const sliceBase = startPos >= 0 ? combined.slice(startPos) : combined;
      const nextCand = candidates[ci + 1];
      let endPos = 1050;
      if (nextCand) {
        const np = sliceBase.indexOf(nextCand.sciName, c.sciName.length + 10);
        if (np > 40 && np < endPos) endPos = np;
      }
      const desc = sliceBase.slice(0, endPos).replace(/\n{3,}/g, '\n\n').trim();
      if (desc.length < 35) continue;

      const hostMatch = desc.match(/(?:寄主|幼蟲寄主|寄主植物)[：:\s]+([^\n。]{2,140})/);
      const distMatch = desc.match(/分佈[：:\s]+([^\n。]{2,140})/);
      const chIdx = Math.floor((pg.page - 1) / 50) + 1;
      const finalSci = lex?.scientificName || c.sciName.split(/\s+/).slice(0, 2).join(' ');
      const finalZh = c.zhName || lex?.zhName || finalSci;

      seenSci.add(bin);
      accounts.push({
        id: `${bookId}-${bin.replace(/\s+/g, '-')}`,
        bookId,
        bookTitleZh,
        scientificName: finalSci,
        zhName: finalZh,
        family: lex?.family || gFam?.family || curFamily || undefined,
        familyZh: lex?.familyZh || gFam?.familyZh || curFamilyZh || undefined,
        genus,
        descriptionZh: desc,
        hostPlantsZh: hostMatch ? hostMatch[1].trim() : undefined,
        distributionZh: distMatch ? distMatch[1].trim() : undefined,
        bookPage: pg.page,
        chapterId: `${bookId}-ch-${String(chIdx).padStart(2, '0')}`,
        inHK: lexicon.hkSci.has(bin),
      });
    }
  }

  return accounts;
}

function buildChapters(bookId, bookTitleZh, authors, year, pdfName, pages, accounts) {
  const byPage = new Map();
  for (const a of accounts) {
    if (!byPage.has(a.bookPage)) byPage.set(a.bookPage, []);
    byPage.get(a.bookPage).push(a);
  }
  const chapters = [];
  const CHUNK = 50;
  const maxPage = pages.length ? pages[pages.length - 1].page : 0;
  for (let start = 1; start <= maxPage; start += CHUNK) {
    const end = Math.min(maxPage, start + CHUNK - 1);
    const chNum = Math.floor((start - 1) / CHUNK) + 1;
    const chPages = pages.filter((p) => p.page >= start && p.page <= end);
    const mentionedMap = new Map();
    const pageRecs = chPages.map((pg) => {
      const pAccs = byPage.get(pg.page) || [];
      const mentions = pAccs.map((a) => {
        const k = normBinomial(a.scientificName);
        if (!mentionedMap.has(k)) {
          mentionedMap.set(k, { k, s: a.scientificName, z: a.zhName, g: a.family });
        }
        return {
          k,
          s: a.scientificName,
          z: a.zhName,
          t: Array.from(new Set([a.zhName, a.scientificName].filter(Boolean))),
        };
      });
      return { p: pg.page, text: pg.text, mentions };
    });
    const mentionedSpecies = Array.from(mentionedMap.values());
    chapters.push({
      id: `${bookId}-ch-${String(chNum).padStart(2, '0')}`,
      issueNum: chNum,
      issueLabel: `P.${start}–${end}`,
      dateLabel: `${authors} (${year})`,
      filename: pdfName,
      highlightTitle: `${bookTitleZh} 第 ${start}–${end} 頁`,
      pageCount: pageRecs.length,
      mentionedSpeciesCount: mentionedSpecies.length,
      mentionedSpecies,
      pages: pageRecs,
    });
  }
  return chapters;
}

async function main() {
  const lexicon = await loadButterflyLexicon();
  console.log(
    `Loaded Butterfly lexicon: ${lexicon.bySci.size} sci names (${lexicon.hkSci.size} HK), ${lexicon.genusToFamily.size} genera`
  );

  const dieleiV1 = await loadChunksByPrefix('dielei-v1', 0);
  const dieleiV2 = await loadChunksByPrefix('dielei-v2', 423);
  const dieleiPages = [...dieleiV1, ...dieleiV2];
  const huidiePages = await loadChunksByPrefix('huidie', 0);

  const dieleiAccs = extractSpecies(
    'dielei',
    '《中國蝶類志（上・下冊）》',
    dieleiPages,
    111,
    lexicon
  );
  const dieleiKeys = extractKeys(
    'dielei',
    '《中國蝶類志（上・下冊）》',
    dieleiPages,
    111
  );
  const dieleiChapters = buildChapters(
    'dielei',
    '《中國蝶類志（上・下冊）》',
    '周堯 主編',
    '1994',
    '中国蝶类志（上册）+ 中國蝶类志（下冊）.pdf',
    dieleiPages,
    dieleiAccs
  );

  const huidieAccs = extractSpecies(
    'huidie',
    '《中國灰蝶志》',
    huidiePages,
    112,
    lexicon,
    'Lycaenidae',
    '灰蝶科'
  );
  const huidieKeys = extractKeys(
    'huidie',
    '《中國灰蝶志》',
    huidiePages,
    112,
    'Lycaenidae'
  );
  const huidieChapters = buildChapters(
    'huidie',
    '《中國灰蝶志》',
    '王敏、范驍凌 著',
    '2002',
    '中國灰蝶志.pdf',
    huidiePages,
    huidieAccs
  );

  const allAccounts = [...dieleiAccs, ...huidieAccs];
  const allKeys = [...dieleiKeys, ...huidieKeys];
  const allChapters = [...dieleiChapters, ...huidieChapters];

  const bySci = {};
  const uniqueSci = new Set();
  const hkSci = new Set();
  allAccounts.forEach((acc, idx) => {
    const bin = normBinomial(acc.scientificName);
    uniqueSci.add(bin);
    if (acc.inHK) hkSci.add(bin);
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
    books: [
      {
        id: 'dielei',
        titleZh: '《中國蝶類志（上・下冊）》',
        authors: '周堯 主編',
        year: '1994',
        pageCount: dieleiPages.length,
        speciesCount: dieleiAccs.length,
        keyCount: dieleiKeys.length,
      },
      {
        id: 'huidie',
        titleZh: '《中國灰蝶志》',
        authors: '王敏、范驍凌 著',
        year: '2002',
        pageCount: huidiePages.length,
        speciesCount: huidieAccs.length,
        keyCount: huidieKeys.length,
      },
    ],
    totalSpeciesEntries: allAccounts.length,
    uniqueSpeciesCount: uniqueSci.size,
    hkMatchedCount: hkSci.size,
    totalKeys: allKeys.length,
    accounts: allAccounts,
    bySci,
    keys: allKeys,
    keysByTarget,
    chapters: allChapters,
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, 'cn-butterfly-monographs.json');
  await fs.writeFile(outPath, JSON.stringify(bundle), 'utf8');
  const stat = await fs.stat(outPath);

  console.log('=== Chinese Butterfly Monographs Ingest Complete ===');
  console.log(
    JSON.stringify(
      {
        books: bundle.books,
        totalSpeciesEntries: allAccounts.length,
        uniqueSpeciesCount: uniqueSci.size,
        hkMatchedCount: hkSci.size,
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
