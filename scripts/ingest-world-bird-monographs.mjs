/**
 * Portable Structured Text Extractor for 3 Authoritative World Bird Monographs (v2.25.0):
 *   1. Winkler, Billerman & Lovette (2015) — Bird Families of the World (612 pp., Cornell Lab / Lynx Edicions)
 *   2. Jonathan Elphick (2014) — The Handbook of Bird Families (420 pp.)
 *   3. Mark Beaman & Steve Madge — The Handbook of Bird Identification: For Europe and the Western Palearctic (EPUB)
 *
 * Pure structured text only (zero plates / range maps) -> compact encrypted vault (~3-4 MB).
 * Strictly relative paths from project root (zero hardcoded local paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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
  'world-bird-monographs.json'
);

const WINKLER_PDF = path.join(
  REF_DIR,
  'Bird families of the world  an invitation to the spectacular diversity of birds (Winkler, David Ward).pdf'
);
const ELPHICK_PDF = path.join(
  REF_DIR,
  'The handbook of bird families (Elphick, Jonathan).pdf'
);
const BEAMAN_EPUB = path.join(
  REF_DIR,
  'The Handbook of Bird Identification (Mark Beaman, Steve Madge)).epub'
);

function cleanEnglishText(raw) {
  return String(raw || '')
    .replace(/\u00a0/g, ' ')
    .replace(/([a-z])-\s+([a-z])/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&lsquo;|&rsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) =>
      String.fromCharCode(parseInt(h, 16))
    );
}

function stripTags(html) {
  return cleanEnglishText(
    decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ' '))
  );
}

async function extractPdfPages(pdfPath) {
  const data = new Uint8Array(await fs.readFile(pdfPath));
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  const pages = [];
  for (let pn = 1; pn <= doc.numPages; pn++) {
    const page = await doc.getPage(pn);
    const tc = await page.getTextContent();
    const raw = tc.items.map((it) => it.str).join(' ');
    pages.push({ page: pn, text: cleanEnglishText(raw) });
  }
  return pages;
}

/**
 * Known modern Clements/AFCD family name aliases so lookups work across slight taxonomic splits/revisions.
 */
const FAMILY_LOOKUP_ALIASES = {
  acrocephalidae: ['sylviidae'],
  phylloscopidae: ['sylviidae'],
  locustellidae: ['sylviidae'],
  cettiidae: ['sylviidae', 'scotocercidae'],
  scotocercidae: ['cettiidae', 'sylviidae'],
  leiothrichidae: ['timaliidae'],
  pellorneidae: ['timaliidae'],
  zosteropidae: ['timaliidae'],
  sternidae: ['laridae'],
  rhynchopidae: ['laridae'],
  psittaculidae: ['psittacidae'],
  cacatuidae: ['psittacidae'],
  ardeidae: ['ardeidae'],
  hydrobatidae: ['oceanitidae'],
  oceanitidae: ['hydrobatidae'],
  cisticolidae: ['sylviidae'],
  stenostiridae: ['muscicapidae'],
  vireonidae: ['vireonidae'],
  estrildidae: ['estrildidae'],
  passerellidae: ['emberizidae'],
  calcariidae: ['emberizidae'],
};

function parseWinklerSection(fullText, startLabel, nextLabels) {
  const startRe = new RegExp(`\\b${startLabel}\\b`, 'i');
  const m = startRe.exec(fullText);
  if (!m) return '';
  const after = fullText.slice(m.index + m[0].length);
  let endIdx = after.length;
  for (const nxt of nextLabels) {
    const r = new RegExp(`\\b${nxt}\\b`, 'i');
    const nm = r.exec(after);
    if (nm && nm.index < endIdx) endIdx = nm.index;
  }
  return cleanEnglishText(after.slice(0, endIdx)).slice(0, 1400);
}

/**
 * 1. Extract Winkler, Billerman & Lovette (2015) Bird Families of the World
 */
async function extractWinkler() {
  console.log('Extracting Winkler (2015) Bird Families of the World...');
  const pages = await extractPdfPages(WINKLER_PDF);

  // Build ordered list of families & English names from Contributing Artists (P.13-14)
  const artistsText = pages
    .slice(12, 15)
    .map((p) => p.text)
    .join(' ');
  const knownFamilies = new Map(); // lower -> { family, enName }
  for (const m of artistsText.matchAll(
    /\b([A-Z][a-z]+idae)\s*\(([^()]{2,55})\)\s*:/g
  )) {
    const fam = m[1].trim();
    const en = m[2].trim();
    if (!knownFamilies.has(fam.toLowerCase())) {
      knownFamilies.set(fam.toLowerCase(), { family: fam, enName: en });
    }
  }

  // Extract Order intro pages ("Order: GALLIFORMES Families: Megapodiidae, ...")
  const ordersByName = {};
  const orderedFamilyQueue = [];
  for (const p of pages) {
    if (p.page < 35 || p.page > 602) continue;
    const om = p.text.match(
      /Order:\s*([A-Z]{4,24}IFORMES)\b(?:\s+Families:\s*([A-Za-z,\s-]+?)(?=\s+[A-Z][a-z]+\s+(?:are|is|include|comprise|form|represent|make|consist|occur)))?/i
    );
    if (om) {
      const ordRaw = om[1];
      const ord =
        ordRaw.charAt(0).toUpperCase() + ordRaw.slice(1).toLowerCase();
      const famMatches = [
        ...p.text.slice(0, 600).matchAll(/\b([A-Z][a-z]+idae)\b/g),
      ].map((x) => x[1]);
      for (const f of famMatches) {
        if (!orderedFamilyQueue.includes(f)) orderedFamilyQueue.push(f);
      }
      // Keep clean narrative after "Families: ..."
      let summary = p.text
        .replace(/^.*?Order:\s*[A-Z]+IFORMES\s*/i, '')
        .replace(/^Families:\s*(?:[A-Z][a-z]+idae(?:,\s*|\s+))+/, '')
        .trim();
      if (summary.length > 120) {
        ordersByName[ord.toLowerCase()] = {
          order: ord,
          families: [...new Set(famMatches)],
          summary: summary.slice(0, 1400),
          page: p.page,
        };
      }
    }
  }

  // Find every family account start page across P.41-602 using resilient structural markers
  const familyStartPages = [];
  for (const p of pages) {
    if (p.page < 41 || p.page > 602) continue;
    const hasStruct =
      /(?:Related|elated|elated)\s+F\s*amilies\b/i.test(p.text) ||
      /\bSimilar\s+Birds\b/i.test(p.text) ||
      (/\bDescription\b/.test(p.text) &&
        (/\bHabitat\b/.test(p.text) || /\bFood\b/.test(p.text)));
    if (hasStruct) {
      // Avoid duplicate consecutive page triggers unless the page truly starts a new family with Related/Similar
      const prev = familyStartPages[familyStartPages.length - 1];
      if (
        prev === p.page - 1 &&
        !/(?:Related|elated)\s+F\s*amilies\b/i.test(p.text) &&
        !/\bSimilar\s+Birds\b/i.test(p.text)
      ) {
        continue;
      }
      familyStartPages.push(p.page);
    }
  }

  const familiesByName = {};
  const chapters = [];

  const registerWinklerFamily = (focalFamily, startPage, chunkText) => {
    const key = focalFamily.toLowerCase();
    if (familiesByName[key]) return;
    const meta = knownFamilies.get(key);
    const relBlock = parseWinklerSection(chunkText, 'Relationships', [
      '©',
      'Bird Families of the World',
    ]);
    const relatedFamilies = parseWinklerSection(chunkText, 'Related\\s+Families', [
      'Similar Birds',
      'Description',
    ]);
    const similarBirds = parseWinklerSection(chunkText, 'Similar\\s+Birds', [
      'Description',
      'Habitat',
    ]);
    const description = parseWinklerSection(chunkText, 'Description', [
      'Habitat',
      'Food',
      'Diet',
    ]);
    const habitat = parseWinklerSection(chunkText, 'Habitat', [
      'Food',
      'Diet',
      'Breeding',
    ]);
    const food = parseWinklerSection(chunkText, 'Food', [
      'Breeding',
      'Conservation',
      'Relationships',
    ]);
    const breeding = parseWinklerSection(chunkText, 'Breeding', [
      'Conservation',
      'Relationships',
    ]);
    const conservation = parseWinklerSection(chunkText, 'Conservation', [
      'Relationships',
    ]);
    const relationships = relBlock
      .replace(/\s*©\s*[A-Z][a-z]+.*$/, '')
      .trim()
      .slice(0, 1100);

    if (!description && !habitat && !breeding && !relationships) return;
    const bookPage = Math.max(1, startPage - 6);
    familiesByName[key] = {
      family: focalFamily,
      enName: meta?.enName || '',
      bookPage,
      pdfPage: startPage,
      chapterId: `winkler-${key}`,
      relatedFamilies,
      similarBirds,
      description,
      habitat,
      food,
      breeding,
      conservation,
      relationships,
    };
  };

  for (let i = 0; i < familyStartPages.length; i++) {
    const startPage = familyStartPages[i];
    const nextStart =
      i + 1 < familyStartPages.length
        ? familyStartPages[i + 1]
        : Math.min(startPage + 4, 602);
    const endPage = Math.min(nextStart - 1, startPage + 6);
    const chunkText = pages
      .filter((p) => p.page >= startPage && p.page <= endPage)
      .map((p) => p.text)
      .join(' ');

    // Identify focal family deterministically
    let focalFamily = '';
    const relBlock = parseWinklerSection(chunkText, 'Relationships', [
      '©',
      'Bird Families of the World',
    ]);
    const relFirstFam = relBlock.match(/^\s*(?:The\s+)?([A-Z][a-z]+idae)\b/);
    if (relFirstFam) {
      focalFamily = relFirstFam[1];
    }
    if (!focalFamily) {
      const m2 = relBlock.match(
        /\b([A-Z][a-z]+idae)\s+(?:is|are|was|were|has|have|comprises?|includes?|consists?|forms?|belongs?|represents?)\b/
      );
      if (m2) focalFamily = m2[1];
    }
    if (!focalFamily) {
      const m3 = chunkText.match(
        /\b([A-Z][a-z]+idae)\s+(?:is|are|was|were|has|have|comprises?|includes?|consists?|forms?|belongs?|represents?)\b/
      );
      if (m3) focalFamily = m3[1];
    }
    if (!focalFamily) {
      const m4 = chunkText.match(/\bfamily\s+([A-Z][a-z]+idae)\b/i);
      if (m4) focalFamily = m4[1];
    }
    if (!focalFamily) {
      const relFams = parseWinklerSection(chunkText, 'Related\\s+Families', [
        'Similar Birds',
        'Description',
      ]);
      const excluded = new Set(
        [...relFams.matchAll(/\b([A-Z][a-z]+idae)\b/g)].map((x) =>
          x[1].toLowerCase()
        )
      );
      for (const m of relBlock.matchAll(/\b([A-Z][a-z]+idae)\b/g)) {
        if (!excluded.has(m[1].toLowerCase())) {
          focalFamily = m[1];
          break;
        }
      }
    }

    if (focalFamily) {
      registerWinklerFamily(focalFamily, startPage, chunkText);
    }
  }

  // Second pass: recover any of the 243 known families not yet matched via its "Relationships <Family>" anchor
  for (const [key, meta] of knownFamilies.entries()) {
    if (familiesByName[key]) continue;
    const fam = meta.family;
    const reDirect = new RegExp(`Relationships\\b[^.]{0,90}\\b${fam}\\b`, 'i');
    const hitPage = pages.find(
      (p) => p.page >= 41 && p.page <= 602 && reDirect.test(p.text)
    );
    if (!hitPage) continue;
    // Walk back up to 4 pages to find where Description/Similar Birds began
    let startPage = hitPage.page;
    for (let back = 1; back <= 4; back++) {
      const cand = pages.find((p) => p.page === hitPage.page - back);
      if (!cand) break;
      if (
        /\bDescription\b/.test(cand.text) ||
        /\bSimilar\s+Birds\b/i.test(cand.text) ||
        /(?:Related|elated)\s+Families\b/i.test(cand.text)
      ) {
        startPage = cand.page;
        break;
      }
    }
    const chunkText = pages
      .filter((p) => p.page >= startPage && p.page <= hitPage.page)
      .map((p) => p.text)
      .join(' ');
    registerWinklerFamily(fam, startPage, chunkText);
  }

  // Group Winkler families into ~12 browsable chapters for LiteratureView
  const allWinklerFams = Object.values(familiesByName).sort(
    (a, b) => a.pdfPage - b.pdfPage
  );
  const chunkSize = 22;
  for (let idx = 0; idx < allWinklerFams.length; idx += chunkSize) {
    const slice = allWinklerFams.slice(idx, idx + chunkSize);
    const first = slice[0];
    const last = slice[slice.length - 1];
    const chId = `winkler-part-${Math.floor(idx / chunkSize) + 1}`;
    for (const f of slice) {
      f.chapterId = chId;
    }
    chapters.push({
      id: chId,
      bookId: 'winkler',
      title: `P.${first.bookPage}–${last.bookPage} · ${first.family} – ${last.family} (${slice.length} families)`,
      startPage: first.bookPage,
      pages: slice.map((f) => ({
        page: f.bookPage,
        title: `${f.family}${f.enName ? ` (${f.enName})` : ''}`,
        text: [
          `${f.family}${f.enName ? ` — ${f.enName}` : ''}`,
          f.relatedFamilies ? `Related Families: ${f.relatedFamilies}` : '',
          f.similarBirds ? `Similar Birds: ${f.similarBirds}` : '',
          f.description ? `Description: ${f.description}` : '',
          f.habitat ? `Habitat: ${f.habitat}` : '',
          f.food ? `Food: ${f.food}` : '',
          f.breeding ? `Breeding: ${f.breeding}` : '',
          f.conservation ? `Conservation: ${f.conservation}` : '',
          f.relationships ? `Relationships: ${f.relationships}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      })),
    });
  }

  console.log(
    `   Winkler extracted: ${Object.keys(ordersByName).length} orders, ${Object.keys(familiesByName).length} families (detected ${familyStartPages.length} family starts).`
  );
  return { ordersByName, familiesByName, chapters };
}

/**
 * 2. Extract Jonathan Elphick (2014) The Handbook of Bird Families
 */
async function extractElphick() {
  console.log('Extracting Elphick (2014) The Handbook of Bird Families...');
  const pages = await extractPdfPages(ELPHICK_PDF);

  // Page 5 Contents lists Orders & book page numbers; PDF page = book page + 2
  const tocText = pages[4]?.text || '';
  const orderEntries = [];
  for (const m of tocText.matchAll(/\b([A-Z][a-z]+iformes)\s+(\d{1,3})\b/g)) {
    let ord = m[1];
    // Fix OCR typo in book TOC ("Pelacaniformes" -> "Pelecaniformes")
    if (ord.toLowerCase() === 'pelacaniformes') ord = 'Pelecaniformes';
    orderEntries.push({ order: ord, bookPage: Number(m[2]) });
  }
  orderEntries.sort((a, b) => a.bookPage - b.bookPage);

  // Parse Index pages (P.395 to end) to map EVERY Family name -> exact book page range!
  const indexText = pages
    .filter((p) => p.page >= 394 && p.page <= 417)
    .map((p) => p.text)
    .join(' ');
  const familyRanges = new Map();
  for (const m of indexText.matchAll(
    /\b([A-Z][a-z]+idae)\s+(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?/g
  )) {
    const fam = m[1];
    const startBook = Number(m[2]);
    let endBook = startBook;
    if (m[3]) {
      const rawEnd = m[3];
      if (rawEnd.length < String(startBook).length) {
        const prefix = String(startBook).slice(
          0,
          String(startBook).length - rawEnd.length
        );
        endBook = Number(prefix + rawEnd);
      } else {
        endBook = Number(rawEnd);
      }
    }
    if (startBook < 6 || startBook > 395) continue;
    if (endBook < startBook || endBook - startBook > 18) endBook = startBook;
    const k = fam.toLowerCase();
    // Prefer the entry with the wider or first main range
    if (!familyRanges.has(k)) {
      familyRanges.set(k, { family: fam, startBook, endBook });
    }
  }

  // Helper to get clean page text by book page (PDF page = bookPage + 2)
  const byBookPage = new Map();
  for (const p of pages) {
    if (p.page >= 6 && p.page <= 395) {
      const cleaned = p.text
        .replace(/^\d{1,3}\s+THE HANDBOOK OF BIRD FAMILIES\s*/i, '')
        .replace(/\bTHE HANDBOOK OF BIRD FAMILIES\s+\d{1,3}\b/gi, '')
        .trim();
      byBookPage.set(p.page - 2, cleaned);
    }
  }

  const ordersByName = {};
  const chapters = [];
  for (let i = 0; i < orderEntries.length; i++) {
    const cur = orderEntries[i];
    const nextBook =
      i + 1 < orderEntries.length ? orderEntries[i + 1].bookPage : 393;
    const endBook = Math.max(cur.bookPage, Math.min(nextBook - 1, 392));
    const ordPages = [];
    for (let bp = cur.bookPage; bp <= endBook; bp++) {
      const txt = byBookPage.get(bp);
      if (txt) ordPages.push({ page: bp, title: `${cur.order} (P.${bp})`, text: txt });
    }
    const chId = `elphick-${cur.order.toLowerCase()}`;
    const firstText = ordPages
      .slice(0, 2)
      .map((x) => x.text)
      .join(' ');
    // Trim from "ORDER <NAME>" if present
    const ordStartRe = new RegExp(`ORDER\\s+${cur.order}`, 'i');
    const om = ordStartRe.exec(firstText);
    const overview = cleanEnglishText(
      om ? firstText.slice(om.index + om[0].length) : firstText
    ).slice(0, 1500);

    ordersByName[cur.order.toLowerCase()] = {
      order: cur.order,
      bookPage: cur.bookPage,
      endPage: endBook,
      chapterId: chId,
      summary: overview,
    };

    chapters.push({
      id: chId,
      bookId: 'elphick',
      title: `${cur.order} (P.${cur.bookPage}–${endBook})`,
      startPage: cur.bookPage,
      pages: ordPages.slice(0, 24), // cap Passeriformes giant chapter at first 24 pages per chapter; split Passeriformes below if huge
    });
  }

  // Split giant Passeriformes chapter into readable chunks of ~20 pages
  const finalChapters = [];
  for (const ch of chapters) {
    if (ch.id === 'elphick-passeriformes') {
      const passStart = ordersByName.passeriformes?.bookPage || 199;
      const passEnd = ordersByName.passeriformes?.endPage || 392;
      const allPassPages = [];
      for (let bp = passStart; bp <= passEnd; bp++) {
        const txt = byBookPage.get(bp);
        if (txt)
          allPassPages.push({
            page: bp,
            title: `Passeriformes (P.${bp})`,
            text: txt,
          });
      }
      const step = 25;
      for (let i = 0; i < allPassPages.length; i += step) {
        const sl = allPassPages.slice(i, i + step);
        const subId = `elphick-passeriformes-${Math.floor(i / step) + 1}`;
        finalChapters.push({
          id: subId,
          bookId: 'elphick',
          title: `Passeriformes P.${sl[0].page}–${sl[sl.length - 1].page}`,
          startPage: sl[0].page,
          pages: sl,
        });
      }
    } else {
      finalChapters.push(ch);
    }
  }

  // Build familiesByName from Index ranges
  const familiesByName = {};
  for (const [k, info] of familyRanges.entries()) {
    const texts = [];
    for (
      let bp = info.startBook;
      bp <= Math.min(info.endBook, info.startBook + 3);
      bp++
    ) {
      const t = byBookPage.get(bp);
      if (t) texts.push(t);
    }
    const joined = cleanEnglishText(texts.join(' '));
    if (joined.length < 80) continue;

    // Find matching chapterId
    let chId = finalChapters[0]?.id || 'elphick-struthioniformes';
    for (const ch of finalChapters) {
      const firstP = ch.pages[0]?.page || 0;
      const lastP = ch.pages[ch.pages.length - 1]?.page || 0;
      if (info.startBook >= firstP && info.startBook <= lastP) {
        chId = ch.id;
        break;
      }
    }

    // Try to focus excerpt near mention of the family if it appears mid-page
    const famRe = new RegExp(`\\b${info.family}\\b`, 'i');
    const fm = famRe.exec(joined);
    const startIdx = fm ? Math.max(0, fm.index - 120) : 0;
    const excerpt = joined.slice(startIdx, startIdx + 1450).trim();

    familiesByName[k] = {
      family: info.family,
      bookPage: info.startBook,
      endPage: info.endBook,
      chapterId: chId,
      summary: excerpt,
    };
  }

  console.log(
    `   Elphick extracted: ${Object.keys(ordersByName).length} orders, ${Object.keys(familiesByName).length} families, ${finalChapters.length} chapters.`
  );
  return { ordersByName, familiesByName, chapters: finalChapters };
}

/**
 * 3. Extract Mark Beaman & Steve Madge — The Handbook of Bird Identification (EPUB)
 */
async function extractBeamanMadge() {
  console.log(
    'Extracting Beaman & Madge — The Handbook of Bird Identification (EPUB)...'
  );
  const listOut = execFileSync('unzip', ['-l', BEAMAN_EPUB], {
    encoding: 'utf8',
  });
  const htmlFiles = listOut
    .split('\n')
    .map((l) => l.trim().split(/\s+/).pop())
    .filter((f) => f && /^dummy_split_\d+\.html$/i.test(f))
    .sort((a, b) => {
      const na = Number(a.match(/(\d+)/)[1]);
      const nb = Number(b.match(/(\d+)/)[1]);
      return na - nb;
    });

  const familiesByName = {};
  const speciesBySci = {};
  const chapters = [];

  for (const hf of htmlFiles) {
    const splitNum = Number(hf.match(/(\d+)/)[1]);
    if (splitNum < 4 || splitNum > 94) continue;
    const html = execFileSync('unzip', ['-p', BEAMAN_EPUB, hf], {
      encoding: 'utf8',
    });

    const paragraphs = [];
    for (const m of html.matchAll(
      /<p[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/p>/gi
    )) {
      const cls = m[1].trim();
      const text = stripTags(m[2]);
      if (text) paragraphs.push({ cls, text });
    }
    if (paragraphs.length === 0) continue;

    // Introduction chapter (dummy_split_004)
    if (splitNum === 4) {
      chapters.push({
        id: 'bm-intro',
        bookId: 'beaman-madge',
        title: 'Introduction · Field Identification & Moult Terminology',
        startPage: 1,
        pages: [
          {
            page: 1,
            title: 'Introduction',
            text: paragraphs
              .map((p) => p.text)
              .join('\n')
              .slice(0, 12000),
          },
        ],
      });
      continue;
    }

    // Detect Family header (`calibre1` containing a Latin family name ending in -idae)
    let curFamily = '';
    let curFamilyEn = '';
    let curSpeciesCountNote = '';
    const familyIntroParas = [];
    let currentSpecies = null;
    const chapterSpecies = [];

    const flushSpecies = () => {
      if (!currentSpecies || !currentSpecies.scientificName) return;
      const sciKey = currentSpecies.scientificName.toLowerCase();
      if (!speciesBySci[sciKey]) {
        speciesBySci[sciKey] = currentSpecies;
      }
      chapterSpecies.push(currentSpecies);
      currentSpecies = null;
    };

    for (const p of paragraphs) {
      if (p.cls === 'calibre1' && /\b([A-Z][a-z]+idae)\b/.test(p.text)) {
        flushSpecies();
        const fm = p.text.match(/\b([A-Z][a-z]+idae)\b/);
        curFamily = fm[1];
        curFamilyEn = cleanEnglishText(p.text.replace(fm[1], ''));
        continue;
      }

      // Species heading (`calibre27` with Latin binomial e.g. "RED-THROATED DIVER Gavia stellata")
      if (p.cls === 'calibre27') {
        const sm = p.text.match(
          /^(.+?)\s+([A-Z][a-z]{2,}\s+[a-z]{2,}(?:\s+[a-z]{2,})?)\s*$/
        );
        if (sm && !/^(Identification|Shape|Moult|Habitat|Taxonomy)/i.test(p.text)) {
          flushSpecies();
          const enRaw = sm[1].trim();
          const sci = sm[2].trim();
          const enTitle = enRaw
            .toLowerCase()
            .replace(/(^|[\s-/])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
          currentSpecies = {
            scientificName: sci,
            enName: enTitle,
            family: curFamily,
            chapterId: `bm-${(curFamily || `ch${splitNum}`).toLowerCase()}`,
            measurements: '',
            identification: '',
            sexAge: '',
            voice: '',
            statusHabitat: '',
            variation: '',
            notes: '',
          };
          continue;
        }
      }

      if (!currentSpecies) {
        if (/^\d+\s+species$/i.test(p.text)) {
          curSpeciesCountNote = p.text;
        } else if (curFamily) {
          familyIntroParas.push(p.text);
        }
      } else {
        // Parse structured species paragraphs
        if (
          !currentSpecies.measurements &&
          /\b(?:L|Length)\s+\d+/i.test(p.text) &&
          p.text.length < 220
        ) {
          currentSpecies.measurements = p.text;
        } else if (/^IDENTIFICATION\b/i.test(p.text)) {
          currentSpecies.identification = cleanEnglishText(
            p.text.replace(/^IDENTIFICATION\b[:\s]*/i, '')
          ).slice(0, 1800);
        } else if (/^SEX\/AGE\b|^AGE\/SEX\b|^PLUMAGE\b/i.test(p.text)) {
          currentSpecies.sexAge = cleanEnglishText(
            p.text.replace(/^(?:SEX\/AGE|AGE\/SEX|PLUMAGE)\b[:\s]*/i, '')
          ).slice(0, 1400);
        } else if (/^VOICE\b/i.test(p.text)) {
          currentSpecies.voice = cleanEnglishText(
            p.text.replace(/^VOICE\b[:\s]*/i, '')
          ).slice(0, 800);
        } else if (/^STATUS\/HABITAT\b|^HABITAT\b|^STATUS\b/i.test(p.text)) {
          currentSpecies.statusHabitat = cleanEnglishText(
            p.text.replace(/^(?:STATUS\/HABITAT|HABITAT|STATUS)\b[:\s]*/i, '')
          ).slice(0, 900);
        } else if (/^GEOGRAPHICAL VARIATION\b|^VARIATION\b/i.test(p.text)) {
          currentSpecies.variation = cleanEnglishText(
            p.text.replace(/^(?:GEOGRAPHICAL VARIATION|VARIATION)\b[:\s]*/i, '')
          ).slice(0, 800);
        } else if (!currentSpecies.identification && p.text.length > 40) {
          currentSpecies.identification = p.text.slice(0, 1500);
        } else if (currentSpecies.identification && p.text.length > 30 && !currentSpecies.notes) {
          currentSpecies.notes = p.text.slice(0, 700);
        }
      }
    }
    flushSpecies();

    const chId = `bm-${(curFamily || `ch${splitNum}`).toLowerCase()}`;
    if (curFamily && familyIntroParas.length > 0) {
      const famKey = curFamily.toLowerCase();
      // Last bulleted paragraph with "•" is usually key field characters
      let keyFeatures = '';
      const overviewParas = [];
      for (const fp of familyIntroParas) {
        if (fp.includes('•') && fp.length < 400) {
          keyFeatures = fp;
        } else {
          overviewParas.push(fp);
        }
      }
      if (!familiesByName[famKey]) {
        familiesByName[famKey] = {
          family: curFamily,
          enName: curFamilyEn,
          speciesCountNote: curSpeciesCountNote,
          chapterId: chId,
          overview: overviewParas.join('\n').slice(0, 2200),
          keyFeatures,
        };
      }
    }

    if (curFamily || chapterSpecies.length > 0) {
      const chPages = [];
      if (familyIntroParas.length > 0) {
        chPages.push({
          page: 1,
          title: `${curFamily || `Section ${splitNum}`}${curFamilyEn ? ` — ${curFamilyEn}` : ''}`,
          text: familyIntroParas.join('\n').slice(0, 4000),
        });
      }
      chapterSpecies.forEach((sp, idx) => {
        chPages.push({
          page: idx + 2,
          title: `${sp.enName} (${sp.scientificName})`,
          text: [
            `${sp.enName} — ${sp.scientificName}`,
            sp.measurements,
            sp.identification ? `IDENTIFICATION: ${sp.identification}` : '',
            sp.sexAge ? `SEX/AGE: ${sp.sexAge}` : '',
            sp.voice ? `VOICE: ${sp.voice}` : '',
            sp.statusHabitat ? `STATUS/HABITAT: ${sp.statusHabitat}` : '',
            sp.variation ? `GEOGRAPHICAL VARIATION: ${sp.variation}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        });
      });

      if (chPages.length > 0) {
        chapters.push({
          id: chId,
          bookId: 'beaman-madge',
          title: `${curFamily || `Part ${splitNum}`}${curFamilyEn ? ` (${curFamilyEn})` : ''} · ${chapterSpecies.length} spp.`,
          startPage: 1,
          pages: chPages,
        });
      }
    }
  }

  console.log(
    `   Beaman & Madge extracted: ${Object.keys(familiesByName).length} families, ${Object.keys(speciesBySci).length} species, ${chapters.length} chapters.`
  );
  return { familiesByName, speciesBySci, chapters };
}

async function countHkMatches(bmSpeciesBySci) {
  const hkBirds = new Set();
  try {
    const chord = JSON.parse(
      await fs.readFile(
        path.join(PROJECT_ROOT, 'data-raw', 'vault-source', 'checklist-chordata.json'),
        'utf8'
      )
    );
    for (const row of chord) {
      if (row[6] === 'Aves' && row[1]) {
        const bi = String(row[1]).trim().split(/\s+/).slice(0, 2).join(' ').toLowerCase();
        hkBirds.add(bi);
      }
    }
  } catch {
    // ignore
  }
  try {
    const eb = JSON.parse(
      await fs.readFile(
        path.join(PROJECT_ROOT, 'data-raw', 'vault-source', 'ebird-hk.json'),
        'utf8'
      )
    );
    for (const t of eb.taxonomy || []) {
      if (t.s) {
        const bi = String(t.s).trim().split(/\s+/).slice(0, 2).join(' ').toLowerCase();
        hkBirds.add(bi);
      }
    }
  } catch {
    // ignore
  }
  let matched = 0;
  for (const sciKey of Object.keys(bmSpeciesBySci)) {
    const bi = sciKey.split(/\s+/).slice(0, 2).join(' ');
    if (hkBirds.has(bi)) matched++;
  }
  return matched;
}

async function main() {
  const winkler = await extractWinkler();
  const elphick = await extractElphick();
  const bm = await extractBeamanMadge();
  const bmHkMatchedCount = await countHkMatches(bm.speciesBySci);

  const bundle = {
    generatedAt: new Date().toISOString(),
    books: {
      winkler: {
        title: 'Bird Families of the World: An Invitation to the Spectacular Diversity of Birds',
        authors: 'David W. Winkler, Shawn M. Billerman & Irby J. Lovette',
        publisher: 'Lynx Edicions / Cornell Lab of Ornithology (2015)',
        totalOrders: Object.keys(winkler.ordersByName).length,
        totalFamilies: Object.keys(winkler.familiesByName).length,
      },
      elphick: {
        title: 'The Handbook of Bird Families',
        authors: 'Jonathan Elphick',
        publisher: 'Natural History Museum / Firefly Books (2014)',
        totalOrders: Object.keys(elphick.ordersByName).length,
        totalFamilies: Object.keys(elphick.familiesByName).length,
      },
      beamanMadge: {
        title: 'The Handbook of Bird Identification: For Europe and the Western Palearctic',
        authors: 'Mark Beaman & Steve Madge',
        publisher: 'Christopher Helm / Bloomsbury',
        totalFamilies: Object.keys(bm.familiesByName).length,
        totalSpecies: Object.keys(bm.speciesBySci).length,
        hkMatchedSpecies: bmHkMatchedCount,
      },
    },
    familyAliases: FAMILY_LOOKUP_ALIASES,
    winklerOrdersByName: winkler.ordersByName,
    winklerFamiliesByName: winkler.familiesByName,
    elphickOrdersByName: elphick.ordersByName,
    elphickFamiliesByName: elphick.familiesByName,
    bmFamiliesByName: bm.familiesByName,
    bmSpeciesBySci: bm.speciesBySci,
    chapters: [...winkler.chapters, ...elphick.chapters, ...bm.chapters],
  };

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(bundle), 'utf8');
  const st = await fs.stat(OUT_PATH);
  console.log(
    `\nDONE! Wrote ${OUT_PATH} (${(st.size / 1024 / 1024).toFixed(2)} MB) — Winkler ${bundle.books.winkler.totalFamilies} fams, Elphick ${bundle.books.elphick.totalFamilies} fams / ${bundle.books.elphick.totalOrders} orders, Beaman & Madge ${bundle.books.beamanMadge.totalFamilies} fams / ${bundle.books.beamanMadge.totalSpecies} spp (${bmHkMatchedCount} HK matched).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
