/**
 * Ingests `Reference/Checklist of Vietnam Odonata_20260712.xlsx` (499 Vietnam Odonata
 * species across 24 families) into:
 *   1. `data-raw/vault-source/vietnam-odonata.json` (encrypted to `public/data/vault-vn-odonata.enc.json`)
 *   2. `exports/vietnam_odonata_checklist.csv` (gitignored UTF-8 BOM CSV for external apps)
 *
 * Strictly verifiable name enrichment hierarchy (zero fabrication):
 *   1. Excel `Translation` sheet (Family/Genus HK/Chinese/Taiwan names) & `Field Trip Record` sheet
 *      (`Common Name`, `Chinese (HK)`, `Chinese`, `Chinese (TW)`) — NEVER imports trip sighting counts.
 *   2. Updated Hong Kong Odonata checklist (`checklist-insects.json` + `hkbih-species.json`) for
 *      the 109+ species shared between Hong Kong and Vietnam.
 *   3. Public iNaturalist Vietnam (`place_id=6847`, `taxon_id=47792`) `species_counts` with
 *      `locale=zh-HK&preferred_place_id=7613` and `locale=zh-TW&preferred_place_id=7887` (~6 polite calls).
 *
 * Uses strictly relative paths from project root (zero hardcoded local paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const XLSX_PATH = path.join(
  PROJECT_ROOT,
  'Reference',
  'Checklist of Vietnam Odonata_20260712.xlsx'
);
const INSECTS_PATH = path.join(
  PROJECT_ROOT,
  'data-raw',
  'vault-source',
  'checklist-insects.json'
);
const HKBIH_SPECIES_PATH = path.join(
  PROJECT_ROOT,
  'data-raw',
  'vault-source',
  'hkbih-species.json'
);
const OUT_JSON_PATH = path.join(
  PROJECT_ROOT,
  'data-raw',
  'vault-source',
  'vietnam-odonata.json'
);
const OUT_CSV_PATH = path.join(
  PROJECT_ROOT,
  'exports',
  'vietnam_odonata_checklist.csv'
);

const VN_INAT_PLACE_ID = 6847;
const ODONATA_INAT_TAXON_ID = 47792;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function unzipEntries(buf) {
  const entries = new Map();
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid ZIP / XLSX archive');
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  let pos = cdOffset;
  while (pos < cdOffset + cdSize) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const compMethod = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const name = buf.toString('utf8', pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;

    const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compSize);
    if (compMethod === 0) entries.set(name, rawSlice);
    else if (compMethod === 8) entries.set(name, zlib.inflateRawSync(rawSlice));
  }
  return entries;
}

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) =>
      String.fromCharCode(parseInt(h, 16))
    );
}

function parseSharedStrings(xml) {
  const out = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRe.exec(xml)) !== null) {
    let text = '';
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm;
    while ((tm = tRe.exec(m[1])) !== null) {
      text += decodeXmlEntities(tm[1]);
    }
    out.push(text);
  }
  return out;
}

function parseSheetRows(xml, sharedStrings) {
  const rows = [];
  const rowRe = /<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  let rm;
  while ((rm = rowRe.exec(xml)) !== null) {
    const rowNum = Number(rm[1]);
    const cells = {};
    // Correctly skip self-closing empty cells `<c r="A4" s="12"/>` so they never swallow the next cell!
    const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while ((cm = cRe.exec(rm[2])) !== null) {
      const attrs = cm[1];
      const body = cm[2];
      if (body === undefined) continue;
      const refM = attrs.match(/r="([A-Z]+)\d+"/);
      if (!refM) continue;
      const col = refM[1];
      const typeM = attrs.match(/t="([^"]+)"/);
      const type = typeM ? typeM[1] : '';
      const vM = body.match(/<v>([\s\S]*?)<\/v>/);
      if (vM) {
        const raw = decodeXmlEntities(vM[1]);
        cells[col] = (
          type === 's' ? sharedStrings[Number(raw)] ?? '' : raw
        ).trim();
      } else {
        const tM = body.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        if (tM) cells[col] = decodeXmlEntities(tM[1]).trim();
      }
    }
    rows.push({ rowNum, cells });
  }
  return rows;
}

function normBinomial(s) {
  const cleaned = String(s || '')
    .replace(/\s+cf\.\s+/gi, ' ')
    .trim()
    .toLowerCase();
  const parts = cleaned.split(/\s+/);
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : parts[0] || '';
}

function hasCJK(s) {
  return /[\u4e00-\u9fff]/.test(String(s || ''));
}

/**
 * Splits `Genus species [subspecies] Author, Year` into `{ scientificName, authority, genus }`.
 */
function parseSciAndAuthority(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  const tokens = s.split(' ');
  if (tokens.length < 2) {
    return { scientificName: s, authority: '', genus: tokens[0] || '' };
  }
  const genus = tokens[0];
  if (tokens[1].toLowerCase() === 'cf.' && tokens.length >= 3) {
    return {
      scientificName: `${tokens[0]} cf. ${tokens[2]}`,
      authority: tokens.slice(3).join(' ').trim(),
      genus,
    };
  }
  // Check if 3rd token is a lowercase subspecies epithet (not an author or parenthesis)
  let nameEnd = 2;
  if (
    tokens.length >= 3 &&
    /^[a-z][a-z-]+$/.test(tokens[2]) &&
    !['de', 'van', 'von', 'la', 'du', 'des'].includes(tokens[2])
  ) {
    nameEnd = 3;
  }
  let sciName = tokens.slice(0, nameEnd).join(' ');
  const authority = tokens.slice(nameEnd).join(' ').trim();
  // Normalize obvious typo in Sheet 2 row 472 (Lyriothemis elegantissigma -> Lyriothemis elegantissima)
  let formerSpelling = '';
  if (sciName === 'Lyriothemis elegantissigma') {
    formerSpelling = sciName;
    sciName = 'Lyriothemis elegantissima';
  }
  return { scientificName: sciName, authority, genus, formerSpelling };
}

/** Authoritative fallback Chinese family names for Vietnam Odonata 24 families */
const FAMILY_ZH_FALLBACK = {
  Devadattidae: '迪蟌科',
  Philogangidae: '大溪蟌科',
  Chlorocyphidae: '鼻蟌科',
  Calopterygidae: '色蟌科',
  Euphaeidae: '溪蟌科',
  Synlestidae: '綜絲蟌科',
  Argiolestidae: '平翅蟌科',
  Lestidae: '絲蟌科',
  Philosinidae: '山蟌科',
  Rhipidolestidae: '扇山蟌科',
  Mesopodagrionidae: '中扁蟌科',
  Priscagrionidae: '古蟌科',
  Coenagrionidae: '蟌科',
  Platycnemididae: '扇蟌科',
  Platystictidae: '扁蟌科',
  Aeshnidae: '蜓科',
  Gomphidae: '春蜓科',
  Cordulegastridae: '大蜓科',
  Chlorogomphidae: '裂唇蜓科',
  Macromiidae: '大偽蜻科',
  Idionychidae: '異偽蜻科',
  Macromidiidae: '中偽蜻科',
  Synthemistidae: '綜偽蜻科',
  Corduliidae: '偽蜻科',
  Libellulidae: '蜻科',
};

async function fetchINatVietnamOdonataNames() {
  const byBin = new Map();
  async function loadLocale(locale, preferredPlaceId, field) {
    for (let page = 1; page <= 4; page++) {
      const url =
        `https://api.inaturalist.org/v1/observations/species_counts` +
        `?place_id=${VN_INAT_PLACE_ID}&taxon_id=${ODONATA_INAT_TAXON_ID}` +
        `&per_page=200&page=${page}&locale=${locale}&preferred_place_id=${preferredPlaceId}`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'HK-BioAtlas/2.16.0 (educational-biodiversity-checklist)',
        },
      });
      if (!res.ok) break;
      const json = await res.json();
      const results = Array.isArray(json.results) ? json.results : [];
      for (const item of results) {
        const tx = item?.taxon;
        if (!tx?.name) continue;
        const b = normBinomial(tx.name);
        const entry = byBin.get(b) || {
          inatTaxonId: tx.id,
          zhHk: '',
          zhTw: '',
          en: '',
        };
        entry.inatTaxonId = entry.inatTaxonId || tx.id;
        const cname = String(tx.preferred_common_name || '').trim();
        if (field === 'zhHk' && hasCJK(cname) && !entry.zhHk) {
          entry.zhHk = cname;
        } else if (field === 'zhTw' && hasCJK(cname) && !entry.zhTw) {
          entry.zhTw = cname;
        }
        if (tx.english_common_name && !entry.en) {
          entry.en = tx.english_common_name;
        }
        byBin.set(b, entry);
      }
      if (results.length < 200) break;
      await sleep(350);
    }
  }

  await loadLocale('zh-HK', 7613, 'zhHk');
  await sleep(350);
  await loadLocale('zh-TW', 7887, 'zhTw');
  console.log(`[iNaturalist VN Odonata] Fetched common names for ${byBin.size} VN taxa.`);
  return byBin;
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function main() {
  const skipInat = process.argv.includes('--offline');
  const xlsxBuf = await fs.readFile(XLSX_PATH);
  const entries = unzipEntries(xlsxBuf);
  const ss = parseSharedStrings(
    entries.get('xl/sharedStrings.xml').toString('utf8')
  );

  // Sheet 1: Translation (Family & Genus Chinese names)
  const s1Rows = parseSheetRows(
    entries.get('xl/worksheets/sheet1.xml').toString('utf8'),
    ss
  );
  const famZhMap = new Map(Object.entries(FAMILY_ZH_FALLBACK));
  const genusZhMap = new Map();
  for (const { rowNum, cells } of s1Rows) {
    if (rowNum < 2) continue;
    const fam = (cells.B || '').trim();
    const famZh = (cells.E || cells.D || cells.F || '').trim();
    if (fam && famZh) famZhMap.set(fam, famZh);
    const gen = (cells.G || '').trim();
    const genZh = (cells.J || cells.I || cells.K || '').trim();
    if (gen && genZh) genusZhMap.set(gen, genZh);
  }

  // Load HK Odonata for shared species & genus Chinese name cross-reference
  const hkInsects = JSON.parse(await fs.readFile(INSECTS_PATH, 'utf8'));
  const hkbih = JSON.parse(await fs.readFile(HKBIH_SPECIES_PATH, 'utf8')).species || [];
  const hkByBin = new Map();
  for (const r of hkInsects) {
    if (r[5] !== 'Odonata') continue;
    const b = normBinomial(r[1]);
    if (!hkByBin.has(b)) {
      hkByBin.set(b, {
        zhName: r[10] || '',
        enName: r[11] || '',
        genusZh: r[17] || '',
        familyZh: r[8] || '',
      });
    }
    if (r[16] && r[17] && !genusZhMap.has(r[16])) {
      genusZhMap.set(r[16], r[17]);
    }
  }
  for (const r of hkbih) {
    if (r[11] !== 'Odonata') continue;
    const b = normBinomial(r[1]);
    if (!hkByBin.has(b)) {
      hkByBin.set(b, {
        zhName: r[3] || '',
        enName: r[4] || '',
        genusZh: r[16] || '',
        familyZh: r[14] || '',
      });
    }
    if (r[15] && r[16] && !genusZhMap.has(r[15])) {
      genusZhMap.set(r[15], r[16]);
    }
  }

  // Sheet 3: Field Trip Record — harvest ONLY Common Name / Chinese / Chinese (HK) / Chinese (TW)
  // (NEVER import trip day sighting counts into personal log!)
  const s3Rows = parseSheetRows(
    entries.get('xl/worksheets/sheet3.xml').toString('utf8'),
    ss
  );
  const sheet3NamesByBin = new Map();
  for (const { rowNum, cells } of s3Rows) {
    if (rowNum < 4 || !cells.G) continue;
    const parsed = parseSciAndAuthority(cells.G);
    const b = normBinomial(parsed.scientificName);
    if (!b) continue;
    sheet3NamesByBin.set(b, {
      enName: (cells.H || '').trim(),
      zhCn: (cells.I || '').trim(),
      zhHk: (cells.J || '').trim(),
      zhTw: (cells.K || '').trim(),
    });
  }

  // Live iNaturalist VN Odonata zh-HK & zh-TW lookup
  let inatVnMap = new Map();
  if (!skipInat) {
    try {
      inatVnMap = await fetchINatVietnamOdonataNames();
    } catch (err) {
      console.warn('[warn] iNat VN common name lookup skipped:', err.message);
    }
  }

  // Sheet 2: List of 493 species (499 actual species rows across 24 families)
  const s2Rows = parseSheetRows(
    entries.get('xl/worksheets/sheet2.xml').toString('utf8'),
    ss
  );

  let curSuborder = 'Zygoptera';
  let curSuborderZh = '均翅亞目';
  let curFamily = '';
  const speciesTuples = [];
  const csvRows = [];
  let sharedWithHkCount = 0;
  let zhEnrichedCount = 0;
  let twEnrichedCount = 0;
  let seqNum = 0;

  for (const { rowNum, cells } of s2Rows) {
    if (rowNum <= 2) continue;
    const a = (cells.A || '').trim();
    const b = (cells.B || '').trim();
    if (!b) continue;

    if (b.startsWith('Suborder ')) {
      if (b.toUpperCase().includes('ANISOPTERA')) {
        curSuborder = 'Anisoptera';
        curSuborderZh = '差翅亞目';
      } else {
        curSuborder = 'Zygoptera';
        curSuborderZh = '均翅亞目';
      }
      continue;
    }
    if (b.startsWith('Family ') || b === 'Platystictidae') {
      curFamily = b.replace(/^Family\s+/i, '').trim();
      continue;
    }

    // Species row (numbered OR newly added unnumbered 2026 row)
    seqNum++;
    const checklistNo = /^\d+(\.0)?$/.test(a) ? Math.round(Number(a)) : null;
    const parsed = parseSciAndAuthority(b);
    const bin = normBinomial(parsed.scientificName);

    const hkMatch = hkByBin.get(bin);
    const s3 = sheet3NamesByBin.get(bin);
    const inat = inatVnMap.get(bin);

    const sharedWithHK = Boolean(hkMatch);
    if (sharedWithHK) sharedWithHkCount++;

    let zhName = '';
    let zhNameSource = '';
    if (s3?.zhHk) {
      zhName = s3.zhHk;
      zhNameSource = 'Vietnam Odonata Checklist (HK)';
    } else if (hkMatch?.zhName) {
      zhName = hkMatch.zhName;
      zhNameSource = '香港蜻蜓更新名錄';
    } else if (s3?.zhCn) {
      zhName = s3.zhCn;
      zhNameSource = 'Vietnam Odonata Checklist';
    } else if (inat?.zhHk) {
      zhName = inat.zhHk;
      zhNameSource = 'iNaturalist (zh-HK)';
    } else if (s3?.zhTw) {
      zhName = s3.zhTw;
      zhNameSource = 'Vietnam Odonata Checklist (TW)';
    } else if (inat?.zhTw) {
      zhName = inat.zhTw;
      zhNameSource = 'iNaturalist (zh-TW)';
    }

    const zhNameTw = s3?.zhTw || inat?.zhTw || '';
    const enName = s3?.enName || hkMatch?.enName || inat?.en || '';

    if (zhName) zhEnrichedCount++;
    if (zhNameTw) twEnrichedCount++;

    const familyZh = famZhMap.get(curFamily) || '';
    const genusZh = genusZhMap.get(parsed.genus) || hkMatch?.genusZh || '';

    const iucn = (cells.C || '').trim().toUpperCase();
    const north = (cells.D || '').trim();
    const central = (cells.E || '').trim();
    const south = (cells.F || '').trim();
    const coiRaw = (cells.G || '').trim().toLowerCase();
    const coiFlag = coiRaw === 'yes' ? 1 : coiRaw === 'no' ? 0 : -1;

    const synonyms = [];
    if (parsed.formerSpelling) {
      synonyms.push(`原表拼寫：${parsed.formerSpelling}`);
    }

    const id = `vn-odo-${checklistNo ?? `new-${seqNum}`}`;

    // Compact tuple format for encrypted vault `vault-vn-odonata.enc.json`
    // [0:id, 1:sci, 2:auth, 3:zh, 4:zhSrc, 5:zhTw, 6:en, 7:suborder, 8:suborderZh,
    //  9:family, 10:familyZh, 11:genus, 12:genusZh, 13:iucn, 14:north, 15:central, 16:south,
    //  17:coiFlag, 18:sharedHK(0/1), 19:inatTaxonId|0, 20:checklistNo|0, 21:synonyms[]]
    speciesTuples.push([
      id,
      parsed.scientificName,
      parsed.authority,
      zhName,
      zhNameSource,
      zhNameTw,
      enName,
      curSuborder,
      curSuborderZh,
      curFamily,
      familyZh,
      parsed.genus,
      genusZh,
      iucn,
      north,
      central,
      south,
      coiFlag,
      sharedWithHK ? 1 : 0,
      inat?.inatTaxonId ?? 0,
      checklistNo ?? 0,
      synonyms,
    ]);

    csvRows.push([
      checklistNo ?? '',
      parsed.scientificName,
      parsed.authority,
      zhName,
      zhNameSource,
      zhNameTw,
      enName,
      curSuborder,
      curSuborderZh,
      curFamily,
      familyZh,
      parsed.genus,
      genusZh,
      iucn,
      north,
      central,
      south,
      coiFlag === 1 ? 'Yes' : coiFlag === 0 ? 'No' : '',
      sharedWithHK ? 'Yes' : 'No',
    ]);
  }

  const familySet = new Set(speciesTuples.map((t) => t[9]));
  const genusSet = new Set(speciesTuples.map((t) => t[11]));

  const payload = {
    generatedAt: new Date().toISOString(),
    regionCode: 'VN',
    regionZh: '越南',
    regionEn: 'Vietnam',
    inatPlaceId: VN_INAT_PLACE_ID,
    sourceTitle:
      'Checklist of Vietnam Odonata (Table S1.1 · 2026-07-12, 499 species across 24 families)',
    totalSpecies: speciesTuples.length,
    totalFamilies: familySet.size,
    totalGenera: genusSet.size,
    sharedWithHKCount: sharedWithHkCount,
    zhEnrichedCount,
    twEnrichedCount,
    species: speciesTuples,
  };

  await fs.writeFile(OUT_JSON_PATH, JSON.stringify(payload), 'utf8');

  const csvHeader = [
    'species_number',
    'scientific_name',
    'authority',
    'common_name_zh',
    'common_name_zh_source',
    'common_name_zh_tw',
    'common_name_en',
    'suborder',
    'suborder_zh',
    'family',
    'family_zh',
    'genus',
    'genus_zh',
    'iucn_category',
    'vietnam_north',
    'vietnam_central',
    'vietnam_south',
    'coi_barcode_available',
    'shared_with_hk',
  ];
  const csvContent =
    '\uFEFF' +
    [csvHeader, ...csvRows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\r\n');
  await fs.writeFile(OUT_CSV_PATH, csvContent, 'utf8');

  console.log('\n=== Vietnam Odonata Ingestion Complete ===');
  console.log(
    `Species: ${speciesTuples.length} | Families: ${familySet.size} | Genera: ${genusSet.size}`
  );
  console.log(
    `Shared with HK: ${sharedWithHkCount} | Chinese enriched: ${zhEnrichedCount} | Taiwan enriched: ${twEnrichedCount}`
  );
}

main().catch((err) => {
  console.error('[ingest-vietnam-odonata] Failed:', err);
  process.exit(1);
});
