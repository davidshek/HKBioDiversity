/**
 * Ingests Graham T. Reels (2019) IDF No. 30 and Reels (2020) IDF No. 31
 * from extracted native text (`data-raw/ocr-cache/native-text/jidf2019.json`, `jidf2020.json`),
 * Apple Vision OCR table outputs (`data-raw/ocr-cache/jidf/`), and compressed table plates
 * (`data-raw/ocr-cache/jidf-plates/`).
 *
 * Outputs (gitignored plaintext staging for AES-256-GCM encryption):
 *   - data-raw/vault-source/jidf-index.json
 *   - data-raw/vault-source/jidf-full.json
 *   - data-raw/vault-source/jidf-tables.json
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const NATIVE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'native-text');
const OCR_JIDF_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'jidf');
const PLATES_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'jidf-plates');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

// Authoritative Traditional Chinese names, regions, districts, habitats & verified EcoSpot cross-links for all 33 Reels (2020) sites
const REELS_SITE_META = {
  1: { code: 'PSL1', zhName: '八仙嶺（地點一）', region: 'NT', districtZh: '大埔（八仙嶺郊野公園）', habitat: 'wetland', rank: 33, score: 8 },
  2: { code: 'PSL2', zhName: '八仙嶺（地點二）', region: 'NT', districtZh: '大埔（八仙嶺郊野公園）', habitat: 'wetland', rank: 32, score: 18 },
  3: { code: 'LKM', zhName: '鹿頸沼澤', region: 'NT', districtZh: '北區（鹿頸）', habitat: 'wetland', rank: 12, score: 130 },
  4: { code: 'MTL', zhName: '馬草壟', region: 'NT', districtZh: '北區（馬草壟）', habitat: 'wetland', rank: 24, score: 51 },
  5: { code: 'YSO', zhName: '榕樹澳', region: 'NT', districtZh: '西貢／大埔（榕樹澳）', habitat: 'mangrove', rank: 18, score: 93 },
  6: { code: 'SW', zhName: '船灣', region: 'NT', districtZh: '大埔（船灣）', habitat: 'wetland', rank: 22, score: 70 },
  7: { code: 'LP', zhName: '南丫島池塘', region: 'Islands', districtZh: '離島（南丫島）', habitat: 'wetland', rank: 33, score: 8 },
  8: { code: 'KMT', zhName: '崗門咀', region: 'NT', districtZh: '北區（印洲塘／崗門咀）', habitat: 'mangrove', rank: 31, score: 23 },
  9: { code: 'LTNY', zhName: '龍仔悟園', region: 'Islands', districtZh: '離島（大嶼山大澳）', habitat: 'wetland', rank: 26, score: 39 },
  10: { code: 'TSR', zhName: '丹山河', region: 'NT', districtZh: '北區（粉嶺丹山河）', habitat: 'stream', rank: 13, score: 123 },
  11: { code: 'NC', zhName: '南涌', region: 'NT', districtZh: '北區（南涌）', habitat: 'wetland', rank: 19, score: 90 },
  12: { code: 'TTS', zhName: '大棠溪', region: 'NT', districtZh: '元朗（大棠）', habitat: 'stream', rank: 11, score: 136 },
  13: { code: 'SLT', zhName: '沙羅洞盆地', region: 'NT', districtZh: '大埔（沙羅洞）', habitat: 'stream', rank: 3, score: 337, mergedEcoSpotId: 'sha-lo-tung' },
  14: { code: 'WKT', zhName: '烏蛟騰', region: 'NT', districtZh: '北區（烏蛟騰）', habitat: 'stream', rank: 6, score: 254 },
  15: { code: 'SSS', zhName: '社山溪', region: 'NT', districtZh: '大埔（林村社山）', habitat: 'stream', rank: 25, score: 44, mergedEcoSpotId: 'lam-tsuen' },
  16: { code: 'STS', zhName: '深井溪（沉澱池上游）', region: 'NT', districtZh: '荃灣（深井）', habitat: 'stream', rank: 10, score: 168 },
  17: { code: 'UTLR', zhName: '大欖涌水塘上游', region: 'NT', districtZh: '元朗／屯門（大欖郊野公園）', habitat: 'stream', rank: 14, score: 106 },
  18: { code: 'KS', zhName: '羗山', region: 'Islands', districtZh: '離島（大嶼山羗山）', habitat: 'stream', rank: 15, score: 100 },
  19: { code: 'NTC', zhName: '梧桐寨', region: 'NT', districtZh: '大埔（梧桐寨）', habitat: 'stream', rank: 5, score: 270, mergedEcoSpotId: 'ng-tung-chai' },
  20: { code: 'TMSS', zhName: '大帽山南坡', region: 'NT', districtZh: '荃灣（大帽山）', habitat: 'stream', rank: 7, score: 246, mergedEcoSpotId: 'tai-mo-shan' },
  21: { code: 'TPK', zhName: '大埔滘', region: 'NT', districtZh: '大埔（大埔滘自然護理區）', habitat: 'forest', rank: 4, score: 276, mergedEcoSpotId: 'tai-po-kau' },
  22: { code: 'SP', zhName: '大東山', region: 'Islands', districtZh: '離島（大嶼山大東山）', habitat: 'grassland', rank: 8, score: 205 },
  23: { code: 'STMK', zhName: '上七木橋', region: 'NT', districtZh: '北區（八仙嶺／上七木橋）', habitat: 'wetland', rank: 28, score: 30, isNewKeySite: true },
  24: { code: 'KKSH', zhName: '雞谷樹下', region: 'NT', districtZh: '北區（鹿頸雞谷樹下）', habitat: 'wetland', rank: 21, score: 71, isNewKeySite: true },
  25: { code: 'KP', zhName: '谷埔', region: 'NT', districtZh: '北區（谷埔）', habitat: 'wetland', rank: 17, score: 99, isNewKeySite: true },
  26: { code: 'NSW', zhName: '南生圍', region: 'NT', districtZh: '元朗（南生圍）', habitat: 'wetland', rank: 35, score: 5, mergedEcoSpotId: 'nam-sang-wai' },
  27: { code: 'YLC', zhName: '元嶺仔', region: 'NT', districtZh: '北區（打鼓嶺／元嶺仔）', habitat: 'wetland', rank: 30, score: 29 },
  28: { code: 'HKWP', zhName: '香港濕地公園', region: 'NT', districtZh: '元朗（天水圍）', habitat: 'wetland', rank: 28, score: 30 },
  29: { code: 'HT', zhName: '鶴藪', region: 'NT', districtZh: '北區（鶴藪）', habitat: 'stream', rank: 2, score: 347, isNewKeySite: true },
  30: { code: 'MUP', zhName: '萬屋邊', region: 'NT', districtZh: '北區（沙頭角萬屋邊）', habitat: 'stream', rank: 15, score: 100, isNewKeySite: true },
  31: { code: 'TSH', zhName: '大水坑（屯門／青山）', region: 'NT', districtZh: '屯門（大水坑）', habitat: 'stream', rank: 20, score: 84 },
  32: { code: 'HCS', zhName: '坑槽溪', region: 'NT', districtZh: '西貢（坑槽溪）', habitat: 'stream', rank: 23, score: 67 },
  33: { code: 'DI', zhName: '往灣洲（雙洲）', region: 'NT', districtZh: '北區（印洲塘往灣洲）', habitat: 'coastal', rank: 26, score: 39 },
};

const EXTRA_ODONATA_ALIASES = {
  'rhinocypha perforata': 'heliocypha perforata',
  'rhinocypha perforata perforata': 'heliocypha perforata',
  'copera ciliata': 'pseudocopera ciliata',
  'cercion calamorum': 'paracercion calamorum',
  'cercion melanotum': 'paracercion melanotum',
  'lamelligomphus hainanensis': 'onychogomphus hainanensis',
  'ophiogomphus sinicus': 'onychogomphus sinicus',
  'calicnemis sinensis': 'calicnemia sinensis',
  'drepanosticta hongkongensis': 'drepanosticta brownelli',
  'cephalaeschna klotsi': 'cephalaeschna klotsae',
  'orthetrum triangulare melania': 'orthetrum melania',
  'onychothemis testacea tonkinensis': 'onychothemis tonkinensis',
  'aciagrion tillyardi': 'aciagrion approximans',
  'neurobasis chinensis chinensis': 'neurobasis chinensis',
  'ceriagrion auranticum ryukyuanum': 'ceriagrion auranticum',
};

function normBinomial(s) {
  const parts = String(s || '')
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : parts[0] || '';
}

/**
 * Converts degree-decimal-minute GPS strings from Reels (2020) e.g.
 * "N 22º29.599', E 114º13.514'" -> [22.493317, 114.225233]
 */
function parseDegMinCoords(raw) {
  const cleaned = String(raw || '').replace(/\s+/g, ' ');
  const latM = cleaned.match(/N\s*(\d{2})\s*[º°]\s*(\d{1,2}(?:\.\d+)?)['’′]?/i);
  const lngM = cleaned.match(/E\s*(\d{3})\s*[º°]\s*(\d{1,2}(?:\.\d+)?)['’′]?/i);
  if (!latM || !lngM) return null;
  const lat = Number(latM[1]) + Number(latM[2]) / 60;
  const lng = Number(lngM[1]) + Number(lngM[2]) / 60;
  if (lat < 22.14 || lat > 22.58 || lng < 113.82 || lng > 114.46) return null;
  return [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
}

function cleanSoftHyphens(s) {
  return String(s || '')
    .replace(/\u00ad/g, '-')
    .replace(/\r/g, '')
    .trim();
}

async function loadOdonataCatalog() {
  const raw = JSON.parse(await fs.readFile(path.join(VAULT_SRC_DIR, 'checklist-insects.json'), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.species || [];
  const species = [];
  const byKey = new Map();
  const aliasToCanon = new Map();

  for (const row of rows) {
    if (String(row[5] || '').toLowerCase() !== 'odonata') continue;
    const sci = String(row[1] || '').trim();
    const exact = sci.toLowerCase();
    const bin = normBinomial(sci);
    const rec = {
      canonicalSciName: sci,
      exactKey: exact,
      binKey: bin,
      zhName: String(row[10] || '').trim(),
      enName: String(row[11] || '').trim(),
      family: String(row[7] || '').trim(),
      synonyms: Array.isArray(row[13]) ? row[13] : [],
    };
    species.push(rec);
    byKey.set(exact, rec);
    if (!byKey.has(bin)) byKey.set(bin, rec);
    aliasToCanon.set(exact, exact);
    aliasToCanon.set(bin, exact);
    for (const syn of rec.synonyms) {
      const m = String(syn).match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/);
      if (m) {
        aliasToCanon.set(m[0].toLowerCase(), exact);
        aliasToCanon.set(normBinomial(m[0]), exact);
      }
    }
  }

  for (const [oldK, newK] of Object.entries(EXTRA_ODONATA_ALIASES)) {
    const hit = byKey.get(newK) || byKey.get(normBinomial(newK));
    if (hit) {
      aliasToCanon.set(oldK, hit.exactKey);
      aliasToCanon.set(normBinomial(oldK), hit.exactKey);
    }
  }

  const allTermPairs = [];
  const seenTerm = new Set();
  for (const sp of species) {
    const addT = (t) => {
      const clean = String(t || '').trim();
      if (!clean || clean.length < 4 || seenTerm.has(clean)) return;
      seenTerm.add(clean);
      allTermPairs.push([clean, sp]);
    };
    addT(sp.canonicalSciName);
    addT(sp.canonicalSciName.split(/\s+/).slice(0, 2).join(' '));
    for (const syn of sp.synonyms) {
      const m = String(syn).match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/);
      if (m) addT(m[0]);
    }
  }
  for (const [oldLower, canonKey] of aliasToCanon.entries()) {
    const sp = byKey.get(canonKey);
    if (!sp || !oldLower.includes(' ')) continue;
    const titled = oldLower[0].toUpperCase() + oldLower.slice(1);
    if (!seenTerm.has(titled)) {
      seenTerm.add(titled);
      allTermPairs.push([titled, sp]);
    }
  }

  return { species, byKey, aliasToCanon, allTermPairs };
}

function findMentionsInText(text, catalog) {
  const byKey = new Map();
  // Normalize line breaks inside hyphenated species names for matching
  const flat = String(text || '').replace(/-\s*\n\s*/g, '').replace(/\s+/g, ' ');
  for (const [term, sp] of catalog.allTermPairs) {
    if (!flat.includes(term)) continue;
    if (!byKey.has(sp.exactKey)) {
      byKey.set(sp.exactKey, {
        k: sp.exactKey,
        s: sp.canonicalSciName,
        z: sp.zhName,
        t: [term],
      });
    } else {
      const entry = byKey.get(sp.exactKey);
      if (!entry.t.includes(term)) entry.t.push(term);
    }
  }
  return [...byKey.values()];
}

async function main() {
  const catalog = await loadOdonataCatalog();
  const native19 = JSON.parse(await fs.readFile(path.join(NATIVE_DIR, 'jidf2019.json'), 'utf8'));
  const native20 = JSON.parse(await fs.readFile(path.join(NATIVE_DIR, 'jidf2020.json'), 'utf8'));

  // Load Vision OCR pages for embedded image tables
  const ocr19A = JSON.parse(await fs.readFile(path.join(OCR_JIDF_DIR, 'jidf2019-t2-a.json'), 'utf8'));
  const ocr19B = JSON.parse(await fs.readFile(path.join(OCR_JIDF_DIR, 'jidf2019-t2-b.json'), 'utf8'));
  const ocr20T = JSON.parse(await fs.readFile(path.join(OCR_JIDF_DIR, 'jidf2020-tables.json'), 'utf8'));

  const ocr19ByPage = new Map([...ocr19A.pages, ...ocr19B.pages].map((p) => [p.page, p.text]));
  const ocr20ByPage = new Map(ocr20T.pages.map((p) => [p.page, p.text]));

  // Merge native text + Vision OCR for table pages
  const merged19Pages = native19.pages.map((p) => {
    const ocrTxt = ocr19ByPage.get(p.page);
    const nativeTxt = cleanSoftHyphens(p.text);
    const text = ocrTxt && ocrTxt.length > nativeTxt.length + 100 ? cleanSoftHyphens(ocrTxt) : nativeTxt;
    return { page: p.page, text };
  });

  const merged20Pages = native20.pages.map((p) => {
    const ocrTxt = ocr20ByPage.get(p.page);
    const nativeTxt = cleanSoftHyphens(p.text);
    const text = ocrTxt && ocrTxt.length > nativeTxt.length + 100 ? cleanSoftHyphens(ocrTxt) : nativeTxt;
    return { page: p.page, text };
  });

  // 1. Parse all 33 survey sites from jidf2020.pdf pages 6..19
  const sitePagesTextParts = [];
  const sitePageOffsets = [];
  let cursor = 0;
  for (const p of merged20Pages) {
    if (p.page < 6 || p.page > 19) continue;
    sitePageOffsets.push({ page: p.page, start: cursor });
    const chunk = `\n${p.text}\n`;
    sitePagesTextParts.push(chunk);
    cursor += chunk.length;
  }
  const sitesBlob = sitePagesTextParts.join('');
  const pageAtOffset = (off) => {
    let pg = 6;
    for (const po of sitePageOffsets) {
      if (po.start <= off) pg = po.page;
      else break;
    }
    return pg;
  };

  // Match "1. Pat Sin Leng Site 1 (N 22º...)" and "10. Tan Shan River ("River Jhelum" of Wilson 1997a) (N 22º...)"
  const siteHeaderRe = /(?:^|\n)(\d{1,2})\.\s+([^\n]+?)\s*\((N\s*22[^)]+)\)/g;
  const rawSites = [];
  let m;
  while ((m = siteHeaderRe.exec(sitesBlob)) !== null) {
    const num = Number(m[1]);
    if (num < 1 || num > 33) continue;
    if (rawSites.some((s) => s.num === num)) continue;
    rawSites.push({
      num,
      enName: m[2].trim(),
      parenInfo: m[3].replace(/\s+/g, ' ').trim(),
      index: m.index,
      bodyStart: m.index + m[0].length,
      page: pageAtOffset(m.index),
    });
  }

  rawSites.sort((a, b) => a.num - b.num);
  if (rawSites.length !== 33) {
    throw new Error(`Expected 33 Reels (2020) sites, found ${rawSites.length}`);
  }

  const sites = [];
  const speciesSiteMap = new Map(); // canonicalKey -> Set<siteNum>

  for (let i = 0; i < rawSites.length; i++) {
    const cur = rawSites[i];
    const nextStart = i + 1 < rawSites.length ? rawSites[i + 1].index : sitesBlob.length;
    const rawBody = sitesBlob
      .slice(cur.bodyStart, nextStart)
      .replace(/Reels\n\d+\s*\|\n?/g, '\n')
      .replace(/Hong Kong Odonata key sites\n?/g, '\n')
      .replace(/Faunistic Studies in SE Asian and Pacific Island Odonata 31\n?/g, '\n')
      .replace(/\n\|\s*\d+\n?/g, '\n')
      .trim();
    const summaryEn = rawBody.replace(/-\n/g, '').replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 1400);

    const coords = parseDegMinCoords(cur.parenInfo);
    if (!coords) {
      throw new Error(`Failed to parse GPS coordinates for site #${cur.num}: ${cur.parenInfo}`);
    }
    const elevM = cur.parenInfo.match(/(\d+)\s*m\s*asl/i);
    const elevationM = elevM ? Number(elevM[1]) : null;
    const datesPart = cur.parenInfo.match(/Surveyed\s+(.+)$/i)?.[1] || '';
    const surveyDates = datesPart
      .split(/,\s*/)
      .map((d) => d.replace(/[^\d-]/g, '').trim())
      .filter((d) => d.length >= 6);
    const gpsRaw = cur.parenInfo.split(/\.\s*\d+m/i)[0].trim();

    // Extract species mentions from site narrative
    const mentions = findMentionsInText(rawBody, catalog);
    const recordedSpecies = mentions.map((mn) => ({
      k: mn.k,
      s: mn.s,
      z: mn.z,
      g: catalog.byKey.get(mn.k)?.family || 'Odonata',
    }));

    for (const sp of recordedSpecies) {
      if (!speciesSiteMap.has(sp.k)) speciesSiteMap.set(sp.k, new Set());
      speciesSiteMap.get(sp.k).add(cur.num);
    }

    const richM = summaryEn.match(/(?:Totally|Total(?:ly)?|recorded)\s+(\d{1,2})\s+species/i) || summaryEn.match(/(\d{1,2})\s+species\s+were\s+recorded/i);
    const meta = REELS_SITE_META[cur.num];

    sites.push({
      siteNumber: cur.num,
      siteCode: meta.code,
      enName: cur.enName,
      zhName: meta.zhName,
      region: meta.region,
      districtZh: meta.districtZh,
      primaryHabitat: meta.habitat,
      coordinates: coords,
      elevationM,
      surveyDates,
      gpsRaw,
      ...(richM ? { speciesRichness: Number(richM[1]) } : {}),
      conservationRank: meta.rank,
      conservationScore: meta.score,
      ...(meta.isNewKeySite ? { isNewKeySite: true } : {}),
      summaryEn,
      recordedSpecies,
      pdfPage: cur.page,
      ...(meta.mergedEcoSpotId ? { mergedEcoSpotId: meta.mergedEcoSpotId } : {}),
    });
  }

  // 2. Parse Reels (2019) Table 2 (pages 8..26 OCR) for per-species local conservation status & remarks
  const table2Blob = merged19Pages
    .filter((p) => p.page >= 8 && p.page <= 26)
    .map((p) => `\n[[P:${p.page}]]\n${p.text}`)
    .join('\n');

  const speciesAssessments = {};
  const aliasToCanonical = {};

  for (const sp of catalog.species) {
    const searchTerms = [
      sp.canonicalSciName,
      sp.canonicalSciName.split(/\s+/).slice(0, 2).join(' '),
      ...sp.synonyms
        .map((s) => String(s).match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/)?.[0])
        .filter(Boolean),
    ];
    // Find first match in Table 2 (allow wrapped hyphenless breaks like "Neurobasis chi\nnensis")
    const flatT2 = table2Blob.replace(/-\s*\n\s*/g, '');
    let matchedIdx = -1;
    let matchedTerm = '';
    for (const term of searchTerms) {
      const parts = term.split(/\s+/);
      if (parts.length < 2) continue;
      const g = parts[0];
      const ep = parts[1];
      // Allow optional whitespace/newline split inside epithet (common in narrow Table 2 column)
      const epFlex = ep.length >= 6 ? `${ep.slice(0, 3)}\\s*${ep.slice(3, 6)}\\s*${ep.slice(6)}` : ep;
      const re = new RegExp(`\\b${g}\\s+${epFlex}`, 'i');
      const hit = flatT2.match(re);
      if (hit && hit.index != null) {
        matchedIdx = hit.index;
        matchedTerm = term;
        break;
      }
    }

    const recordedSites = [...(speciesSiteMap.get(sp.exactKey) || [])].sort((a, b) => a - b);

    if (matchedIdx < 0 && recordedSites.length === 0) continue;

    let table2Page;
    let redList;
    let statusLabel;
    let notesEn;

    if (matchedIdx >= 0) {
      const before = flatT2.slice(0, matchedIdx);
      const pms = [...before.matchAll(/\[\[P:(\d+)\]\]/g)];
      table2Page = pms.length ? Number(pms[pms.length - 1][1]) : 8;

      const windowText = flatT2
        .slice(matchedIdx, matchedIdx + 650)
        .replace(/\[\[P:\d+\]\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const rlM = windowText.match(/\b(LC|NT|VU|EN|CR|DD|NE)\b/);
      if (rlM) redList = rlM[1];

      const stM = windowText.match(
        /\b(Very widespread|Widespread|Scattered|Localised|Localized|Rare|Very rare|Vagrant|Historical|Not recorded[^.\n]*|Presumed locally extinct|Single record[^.\n]*|Endemic[^.\n]*)/i
      );
      if (stM) statusLabel = stM[1].trim();

      // Clean excerpt after the species name up to the next capitalized scientific binomial
      const afterName = windowText.slice(matchedTerm.length).trim();
      const cleanedNotes = afterName
        .replace(/^\s*(?:\([A-Za-z.,\s&]+\d{4}\)|[A-Za-z.,\s&]+,?\s*\d{4})\s*/i, '')
        .slice(0, 360)
        .trim();
      if (cleanedNotes.length >= 12) notesEn = cleanedNotes;
    }

    speciesAssessments[sp.exactKey] = {
      canonicalSciName: sp.canonicalSciName,
      bookSciName: matchedTerm || sp.canonicalSciName,
      zhName: sp.zhName,
      ...(redList ? { redList } : {}),
      ...(statusLabel ? { conservationStatus: statusLabel } : {}),
      ...(notesEn ? { notesEn } : {}),
      recordedSiteNumbers: recordedSites,
      ...(table2Page ? { table2Page } : {}),
    };

    if (sp.binKey !== sp.exactKey) aliasToCanonical[sp.binKey] = sp.exactKey;
    if (matchedTerm && matchedTerm.toLowerCase() !== sp.exactKey) {
      aliasToCanonical[matchedTerm.toLowerCase()] = sp.exactKey;
      aliasToCanonical[normBinomial(matchedTerm)] = sp.exactKey;
    }
  }

  for (const [oldK, canonK] of catalog.aliasToCanon.entries()) {
    if (speciesAssessments[canonK] && oldK !== canonK) {
      aliasToCanonical[oldK] = canonK;
    }
  }

  // 3. Build Full Literature Chapters for LiteratureView 4th collection (IDF No. 30 + IDF No. 31)
  const buildChapters = (bookId, filename, pages, defs) => {
    const linkedSet = new Set();
    const byP = new Map(pages.map((p) => [p.page, p]));
    const chapters = defs.map((def, idx) => {
      const chapPages = [];
      const chapMentions = new Map();
      for (let pNum = def.startPage; pNum <= def.endPage; pNum++) {
        const rec = byP.get(pNum);
        const text = (rec?.text || '').trim();
        if (!text) continue;
        const mentions = findMentionsInText(text, catalog);
        for (const mn of mentions) {
          linkedSet.add(mn.k);
          if (!chapMentions.has(mn.k)) {
            chapMentions.set(mn.k, {
              k: mn.k,
              s: mn.s,
              z: mn.z,
              g: catalog.byKey.get(mn.k)?.family || 'Odonata',
            });
          }
        }
        chapPages.push({ p: pNum, text, mentions });
      }
      return {
        id: def.id,
        issueNum: idx + 1,
        issueLabel: def.label,
        dateLabel: def.dateLabel,
        filename,
        highlightTitle: def.title,
        pageCount: chapPages.length,
        mentionedSpeciesCount: chapMentions.size,
        mentionedSpecies: [...chapMentions.values()].sort((a, b) => a.s.localeCompare(b.s)),
        pages: chapPages,
      };
    });
    return { chapters, linkedSpeciesCount: linkedSet.size };
  };

  const ch19 = buildChapters('idf30', 'jidf2019.pdf', merged19Pages, [
    { id: 'jidf2019-intro', label: 'IDF 30 · 總論', dateLabel: '2019 · p.1–7', title: 'Reels (2019) 摘要、香港蜻蜓研究史與科級統計（Abstract & History）', startPage: 1, endPage: 7 },
    { id: 'jidf2019-table2', label: 'IDF 30 · Table 2', dateLabel: '2019 · p.8–26', title: 'Table 2 香港蜻蜓完整註解名錄與保育評估（OCR 結構化文字）', startPage: 8, endPage: 26 },
    { id: 'jidf2019-discuss', label: 'IDF 30 · 保育評估', dateLabel: '2019 · p.27–38', title: '本地保育價值評分機制、重點物種討論與參考文獻', startPage: 27, endPage: 38 },
    { id: 'jidf2019-plates', label: 'IDF 30 · 圖版', dateLabel: '2019 · p.39–54', title: '香港蜻蜓實拍圖版與附錄說明（Appendix Plates）', startPage: 39, endPage: 54 },
  ]);

  const ch20 = buildChapters('idf31', 'jidf2020.pdf', merged20Pages, [
    { id: 'jidf2020-methods', label: 'IDF 31 · 方法', dateLabel: '2020 · p.1–5', title: 'Reels (2020) 摘要、保育價值評分公式與調查方法（Methods）', startPage: 1, endPage: 5 },
    { id: 'jidf2020-sites', label: 'IDF 31 · 33 調查點', dateLabel: '2020 · p.6–19', title: '全港 33 個蜻蜓重點調查生態景點詳述與實測 GPS（Sites 1–33）', startPage: 6, endPage: 19 },
    { id: 'jidf2020-ranking', label: 'IDF 31 · 保育排名', dateLabel: '2020 · p.20–32', title: 'Table 1–2 地點保育價值量化排名、新增 5 個重點熱點與結論', startPage: 20, endPage: 32 },
    { id: 'jidf2020-app1', label: 'IDF 31 · Appendix 1', dateLabel: '2020 · p.33–54', title: 'Appendix 1.1–1.3 全 33 地點物種對照矩陣與圖版', startPage: 33, endPage: 54 },
  ]);

  const allChapters = [...ch19.chapters, ...ch20.chapters];

  // 4. Pack lazy-loaded original table reference plates (36 JPEG pages)
  const plateFiles = (await fs.readdir(PLATES_DIR)).filter((f) => f.endsWith('.jpg')).sort();
  const plates = [];
  for (const fn of plateFiles) {
    const buf = await fs.readFile(path.join(PLATES_DIR, fn));
    const is2019 = fn.startsWith('jidf2019');
    const pNum = Number(fn.match(/p(\d+)\.jpg/)?.[1] || 0);
    const title = is2019
      ? pNum === 30
        ? `IDF No. 30 (2019) P.${pNum} · Figure 3 保育價值評分基準`
        : `IDF No. 30 (2019) P.${pNum} · Table 2 香港蜻蜓註解名錄與保育評估`
      : pNum <= 26
        ? `IDF No. 31 (2020) P.${pNum} · Table ${pNum === 25 ? '1 物種豐富度' : '2 保育價值量化排名'}`
        : `IDF No. 31 (2020) P.${pNum} · Appendix 1 地點×物種實錄矩陣`;
    plates.push({
      id: fn.replace('.jpg', ''),
      bookId: is2019 ? 'jidf2019' : 'jidf2020',
      page: pNum,
      title,
      dataUri: `data:image/jpeg;base64,${buf.toString('base64')}`,
    });
  }

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: 'Journal of the International Dragonfly Fund (IDF) No. 30 (2019) & No. 31 (2020)',
    authors: 'Graham T. Reels',
    totalSites: sites.length,
    compositeRankings: [
      { code: 'SLT/HT', zhName: '沙羅洞／鶴藪複合熱點', rank: 1, score: 451, memberSiteNumbers: [13, 29] },
      { code: 'LK/KKSH', zhName: '鹿頸／雞谷樹下複合熱點', rank: 9, score: 175, memberSiteNumbers: [3, 24] },
    ],
    sites,
    matchedSpeciesCount: Object.keys(speciesAssessments).length,
    bySci: speciesAssessments,
    aliasToCanonical,
  };

  const fullBundle = {
    generatedAt: new Date().toISOString(),
    id: 'jidf-reels',
    titleZh: '《IDF 香港蜻蜓調查專刊》（Reels 2019 & 2020）',
    titleEn: 'Faunistic Studies in SE Asian & Pacific Island Odonata, Nos. 30–31',
    authors: 'Graham T. Reels',
    publisher: 'International Dragonfly Fund (ISSN 2195-4534)',
    totalChapters: allChapters.length,
    totalPages: merged19Pages.length + merged20Pages.length,
    linkedSpeciesCount: new Set([
      ...ch19.chapters.flatMap((c) => c.mentionedSpecies.map((m) => m.k)),
      ...ch20.chapters.flatMap((c) => c.mentionedSpecies.map((m) => m.k)),
    ]).size,
    chapters: allChapters,
  };

  const tablesBundle = {
    generatedAt: new Date().toISOString(),
    totalPlates: plates.length,
    plates,
  };

  await fs.mkdir(VAULT_SRC_DIR, { recursive: true });
  const idxOut = path.join(VAULT_SRC_DIR, 'jidf-index.json');
  const fullOut = path.join(VAULT_SRC_DIR, 'jidf-full.json');
  const tblOut = path.join(VAULT_SRC_DIR, 'jidf-tables.json');
  await fs.writeFile(idxOut, JSON.stringify(indexBundle), 'utf8');
  await fs.writeFile(fullOut, JSON.stringify(fullBundle), 'utf8');
  await fs.writeFile(tblOut, JSON.stringify(tablesBundle), 'utf8');

  const [s1, s2, s3] = await Promise.all([fs.stat(idxOut), fs.stat(fullOut), fs.stat(tblOut)]);
  console.log('✅ Reels IDF 2019 & 2020 ingest complete:');
  console.log(`   Survey sites: ${sites.length} (merged with curated EcoSpots: ${sites.filter((s) => s.mergedEcoSpotId).length}, new encrypted EcoSpots: ${sites.filter((s) => !s.mergedEcoSpotId).length})`);
  console.log(`   Matched Odonata assessments: ${indexBundle.matchedSpeciesCount}`);
  console.log(`   Full chapters: ${fullBundle.totalChapters} (${fullBundle.totalPages} pages, ${fullBundle.linkedSpeciesCount} linked species)`);
  console.log(`   jidf-index.json: ${(s1.size / 1024).toFixed(1)} KB | jidf-full.json: ${(s2.size / 1024).toFixed(1)} KB | jidf-tables.json: ${(s3.size / 1024 / 1024).toFixed(2)} MB (${plates.length} plates)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
