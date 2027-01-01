/**
 * Portable Extractor & Image Compressor for:
 *   HKU School of Biological Sciences — Reptiles of Hong Kong (香港爬行動物)
 *   Sources:
 *     1. https://www.biosch.hku.hk/ecology/hkreptiles/index.html (94 species accounts + photos)
 *     2. https://www.biosch.hku.hk/ecology/hkreptiles/HKU_Reptile_Checklist.pdf (94 spp. × 3-ref crosswalk)
 *
 * Outputs 4 vault-source JSON files (later encrypted into AES-256-GCM lazy shards):
 *   1. data-raw/vault-source/hku-reptiles-index.json
 *   2. data-raw/vault-source/hku-reptiles-snakes-photos.json  (540px JPEG q=54)
 *   3. data-raw/vault-source/hku-reptiles-lizards-photos.json (540px JPEG q=54)
 *   4. data-raw/vault-source/hku-reptiles-turtles-photos.json (540px JPEG q=54)
 *
 * Strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'hku-reptiles-cache');
const OUT_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const BASE_URL = 'https://www.biosch.hku.hk/ecology/hkreptiles/';
const INDEX_URL = `${BASE_URL}index.html`;
const CHECKLIST_PDF_URL = `${BASE_URL}HKU_Reptile_Checklist.pdf`;

// Known 2012 HKU -> 2025 AFCD/HKBIH modern canonical mappings & secondary synonym keys
const HKU_TO_MODERN_SYNONYMS = {
  'amphiesma atemporale': ['Hebius atemporale'],
  'amphiesma boulengeri': ['Hebius boulengeri'],
  'cyclophiops major': ['Ptyas major'],
  'dendrelaphis hollinrakei': ['Dendrelaphis sp.', 'Dendrelaphis sp.1'],
  'hemiphyllodactylus sp.': ['Hemiphyllodactylus hongkongensis'],
  'hemiphyllodactylus sp': ['Hemiphyllodactylus hongkongensis'],
  'lapemis curtus': ['Hydrophis curtus'],
  'opisthotropis balteata': ['Trimerodytes balteatus'],
  'orthriophis taeniurus': ['Elaphe taeniura'],
  'ovophis monticola': ['Ovophis tonkinensis'],
  'ovophis monticola makazayazaya': ['Ovophis tonkinensis'],
  'pelamis platura': ['Hydrophis platurus'],
  'praescutata viperina': ['Hydrophis viperinus'],
  'python molurus': ['Python bivittatus'],
  'python molurus bivittatus': ['Python bivittatus'],
  'ramphotyphlops albiceps': ['Indotyphlops albiceps'],
  'ramphotyphlops braminus': ['Indotyphlops braminus'],
  'typhlops lazelli': ['Indotyphlops lazelli'],
  'xenochrophis piscator': ['Xenochrophis flavipunctatus', 'Fowlea flavipunctata'],
  'enhydris bennettii': ['Myrrophis bennettii'],
  'enhydris chinensis': ['Myrrophis chinensis'],
  'enhydris plumbea': ['Hypsiscopus wettsteini'],
  'sinonatrix aequifasciata': ['Trimerodytes aequifasciatus'],
  'sinonatrix percarinata': ['Trimerodytes percarinatus percarinatus', 'Trimerodytes percarinatus'],
  'sinonatrix percarinata percarinata': ['Trimerodytes percarinatus percarinatus'],
  'rhabdophis subminiatus': ['Rhabdophis helleri'],
  'rhabdophis subminiatus helleri': ['Rhabdophis helleri'],
  'ptyas mucosus': ['Ptyas mucosa'],
  'hydrophis gracilis': ['Microcephalophis gracilis'],
  'sinomicrurus macclellandi': ['Sinomicrurus annularis'],
  'lycodon aulicus': ['Lycodon capucinus'],
  'lycodon subcinctus': ['Lycodon neomaculatus'],
  'oreocryptophis porphyracea': ['Oreocryptophis porphyraceus nigrofasciatus'],
  'oreocryptophis porphyracea nigrofasciata': ['Oreocryptophis porphyraceus nigrofasciatus'],
  'gekko gecko': ['Gekko reevesii'],
  'ocadia sinensis': ['Mauremys sinensis'],
};

const FAMILY_ZH_MAP = {
  Agamidae: '鬣蜥科',
  Calamariidae: '兩頭蛇科',
  Cheloniidae: '海龜科',
  Colubridae: '游蛇科',
  Cylindrophiidae: '筒蛇科',
  Dermochelyidae: '棱皮龜科',
  Dibamidae: '雙足蜥科',
  Elapidae: '眼鏡蛇科',
  Emydidae: '澤龜科',
  Gekkonidae: '壁虎科',
  Geoemydidae: '地龜科',
  Homalopsidae: '水蛇科',
  Lacertidae: '蜥蜴科',
  Lamprophiidae: '閃皮蛇科',
  Natricidae: '水游蛇科',
  Pareatidae: '鈍頭蛇科',
  Platysternidae: '平胸龜科',
  Pythonidae: '蟒科',
  Scincidae: '石龍子科',
  Trionychidae: '鱉科',
  Typhlopidae: '盲蛇科',
  Varanidae: '巨蜥科',
  Viperidae: '蝰蛇科',
  Xenodermatidae: '閃鱗蛇科',
};

function decodeEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&deg;/gi, '°')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function cleanHtmlBlock(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normBinomial(s) {
  const clean = String(s || '')
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const parts = clean.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : clean;
}

async function fetchCachedText(relPath, url) {
  const localPath = path.join(CACHE_DIR, 'html', relPath);
  if (existsSync(localPath)) {
    return fs.readFile(localPath, 'utf8');
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const text = await res.text();
  await fs.mkdir(path.dirname(localPath), { recursive: true });
  await fs.writeFile(localPath, text, 'utf8');
  return text;
}

async function fetchCachedBinary(relPath, url) {
  const localPath = path.join(CACHE_DIR, 'raw', relPath);
  if (existsSync(localPath)) {
    return fs.readFile(localPath);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.mkdir(path.dirname(localPath), { recursive: true });
  await fs.writeFile(localPath, buf);
  return buf;
}

async function fetchAndCompressImageDataUri(relPath, url, maxDim = 540, quality = 54) {
  const safeRel = relPath.replace(/[^A-Za-z0-9._/-]/g, '_');
  const rawPath = path.join(CACHE_DIR, 'raw-img', safeRel);
  const compPath = path.join(
    CACHE_DIR,
    `comp-${maxDim}-q${quality}`,
    safeRel.replace(/\.[^.]+$/, '.jpg')
  );

  if (existsSync(compPath)) {
    const buf = await fs.readFile(compPath);
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  }

  if (!existsSync(rawPath)) {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const ct = res.headers.get('content-type') || '';
      if (ct && !ct.includes('image') && !ct.includes('octet-stream')) return null;
      const arr = new Uint8Array(await res.arrayBuffer());
      if (arr.length < 800) return null;
      await fs.mkdir(path.dirname(rawPath), { recursive: true });
      await fs.writeFile(rawPath, arr);
    } catch {
      return null;
    }
  }

  await fs.mkdir(path.dirname(compPath), { recursive: true });
  try {
    execFileSync(
      'sips',
      [
        '-s',
        'format',
        'jpeg',
        '-s',
        'formatOptions',
        String(quality),
        '-Z',
        String(maxDim),
        rawPath,
        '--out',
        compPath,
      ],
      { stdio: 'ignore' }
    );
    const buf = await fs.readFile(compPath);
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const i = nextIdx++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );
  return results;
}

/**
 * Parse the 1-page HKU_Reptile_Checklist.pdf table into 94 structured crosswalk rows
 * by clustering Y-coordinates (tolerance 4pt) and binning text items by column X-coordinate.
 */
async function parseChecklistPdf(pdfBuf) {
  const doc = await pdfjsLib.getDocument({
    data: new Uint8Array(pdfBuf),
    verbosity: 0,
  }).promise;
  const page = await doc.getPage(1);
  const tc = await page.getTextContent();

  // Discover column X-boundaries from the header row
  const items = tc.items
    .filter((it) => it.str && it.str.trim())
    .map((it) => ({
      x: it.transform[4],
      y: it.transform[5],
      str: it.str.replace(/\uF0D6|\u221A/g, '✓').trim(),
    }));

  const headerSci = items.find((i) => i.str.startsWith('Scientific name'));
  const headerCommon = items.find((i) => i.str.startsWith('Common name'));
  const headerZh = items.find((i) => i.str.startsWith('Chinese Name'));
  const headerStatus = items.find((i) => i.str === 'Status');
  const headerAdes = items.find((i) => i.str.startsWith('Ades'));
  const headerKarsen = items.find((i) => i.str.startsWith('Karsen'));
  const headerUetz = items.find((i) => i.str.startsWith('Uetz'));

  const colXs = [
    headerSci ? headerSci.x - 5 : 20,
    headerCommon ? headerCommon.x - 8 : 135,
    headerZh ? headerZh.x - 8 : 240,
    headerStatus ? headerStatus.x - 8 : 315,
    headerAdes ? headerAdes.x - 10 : 370,
    headerKarsen ? headerKarsen.x - 12 : 455,
    headerUetz ? headerUetz.x - 12 : 535,
  ];

  const colForX = (x) => {
    let idx = 0;
    for (let c = 0; c < colXs.length; c++) {
      if (x >= colXs[c]) idx = c;
    }
    return idx;
  };

  // Group into rows sorted top-to-bottom (descending Y), merging items within 4.2pt
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const rowGroups = [];
  for (const it of sorted) {
    const last = rowGroups[rowGroups.length - 1];
    if (last && Math.abs(last.y - it.y) <= 4.2) {
      last.items.push(it);
    } else {
      rowGroups.push({ y: it.y, items: [it] });
    }
  }

  let curOrder = '';
  let curFamily = '';
  const rows = [];

  for (const rg of rowGroups) {
    const cols = ['', '', '', '', '', '', ''];
    for (const it of rg.items.sort((a, b) => a.x - b.x)) {
      const ci = colForX(it.x);
      cols[ci] = cols[ci] ? `${cols[ci]} ${it.str}` : it.str;
    }
    const c0 = cols[0].trim();
    const c1 = cols[1].trim();
    const c2 = cols[2].trim();
    const c3 = cols[3].trim();
    if (!c0) continue;
    if (/^(?:Checklist of|Scientific name|©|Annotation|References|Ades,|Karsen,|Uetz,|")/i.test(c0)) {
      continue;
    }

    // Order header
    if (/^(Testudines|Squamata)/i.test(c0) && !c1 && !c3) {
      curOrder = c0;
      continue;
    }
    // Family header
    if (/^[A-Z][a-z]+idae$/.test(c0) && !c1 && !c3) {
      curFamily = c0;
      continue;
    }

    // Species row: starts with binomial/trinomial
    if (/^[A-Z][a-z]+\s+[a-z]+/.test(c0)) {
      const cleanRef = (val) => {
        const v = val.trim();
        if (!v) return '';
        if (v === '✓' || v === '√') return '✓';
        return v;
      };
      rows.push({
        order: curOrder,
        family: curFamily,
        scientificName: c0.replace(/\s+/g, ' ').trim(),
        commonName: c1.replace(/\s+/g, ' ').trim(),
        chineseName: c2.replace(/\s+/g, ' ').trim(),
        status: c3.replace(/\s+/g, ' ').trim() || 'Native',
        adesKendrick2004: cleanRef(cols[4]),
        karsen1998: cleanRef(cols[5]),
        uetz: cleanRef(cols[6]),
      });
    }
  }

  return rows;
}

/**
 * Load all 106 existing HK Reptilia species (AFCD 90 + HKBIH 16) for exact matching & deduplication.
 */
async function loadExistingHkReptiles() {
  const byExact = new Map();
  const byBin = new Map();

  const register = (entry) => {
    const exact = entry.scientificName.toLowerCase();
    const bin = normBinomial(entry.scientificName);
    if (!byExact.has(exact)) byExact.set(exact, entry);
    if (bin && !byBin.has(bin)) byBin.set(bin, entry);
  };

  try {
    const ch = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'checklist-chordata.json'), 'utf8')
    );
    for (const r of ch) {
      if (r[6] !== 'Reptilia') continue;
      register({
        id: r[0],
        scientificName: r[1],
        enName: r[2],
        zhName: r[3],
        order: r[8],
        orderZh: r[9],
        family: r[10],
        familyZh: r[11],
        genus: r[14],
        genusZh: r[15],
        source: 'afcd',
      });
    }
  } catch {}

  try {
    const hkbih = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'hkbih-species.json'), 'utf8')
    );
    const arr = Array.isArray(hkbih) ? hkbih : hkbih.species || [];
    for (const r of arr) {
      if (r[9] !== 'Reptilia') continue;
      register({
        id: r[0],
        scientificName: r[1],
        enName: r[4] || '',
        zhName: r[3] || '',
        order: r[11] || '',
        orderZh: r[12] || '',
        family: r[13] || '',
        familyZh: r[14] || '',
        genus: r[15] || '',
        genusZh: r[16] || '',
        source: 'hkbih',
      });
    }
  } catch {}

  return { byExact, byBin };
}

function parseSpeciesHtml(html, group, relUrl) {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const h1Raw = h1Match ? h1Match[1] : '';
  const h1Lines = cleanHtmlBlock(h1Raw)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Venomous badge (usually in <span>(Venomous)</span>, (Highly venomous), (Mildly venomous), (Non-venomous))
  const venomMatch = h1Raw.match(/\(([^)]*(?:venomous|rear-fanged|poisonous)[^)]*)\)/i);
  const rawVenom = venomMatch ? venomMatch[1].trim() : '';
  const venomousStatus = /^highly\s+venomous$/i.test(rawVenom)
    ? 'Highly venomous'
    : /^venomous$/i.test(rawVenom)
      ? 'Venomous'
      : /^mildly\s+venomous$/i.test(rawVenom)
        ? 'Mildly venomous'
        : rawVenom;

  // Parse scientific name & authority from first line of H1
  const line0 = h1Lines[0] || '';
  const sciAuthMatch = line0.match(
    /^([A-Z][a-z]+(?:\s+[a-z]+\.?)(?:\s+[a-z]+)?)\s*(.*)$/
  );
  let hkuSciName = sciAuthMatch ? sciAuthMatch[1].trim() : '';
  const authority = sciAuthMatch ? sciAuthMatch[2].trim() : '';

  // Parse common English + Chinese name from second line of H1
  const line1 = (h1Lines[1] || '').replace(/\([^)]*venomous[^)]*\)/gi, '').trim();
  const zhMatch = line1.match(/([\u4e00-\u9fff][\u4e00-\u9fff\s\/、，]*)$/);
  const zhName = zhMatch ? zhMatch[1].trim() : '';
  const enName = zhMatch ? line1.slice(0, zhMatch.index).trim() : line1;

  // Parse 2-column key-value table rows
  const fields = {};
  const trMatches = html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const m of trMatches) {
    const tds = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((t) => t[1]);
    if (tds.length < 2) continue;
    const key = cleanHtmlBlock(tds[0]).replace(/\s+/g, ' ').trim();
    const val = cleanHtmlBlock(tds[1]);
    if (key && val) {
      fields[key.toLowerCase()] = val;
    }
  }

  if (!hkuSciName && fields.species) {
    hkuSciName = fields.species.replace(/\s+/g, ' ').trim();
  }
  if (!hkuSciName) {
    hkuSciName = path
      .basename(relUrl, '.html')
      .replace(/_/g, ' ')
      .replace(/\bsp$/, 'sp.')
      .trim();
  }

  // Extract Order / Suborder / Family / Genus cleanly
  const orderSubRaw = fields['order suborder'] || fields['order'] || '';
  const orderLines = orderSubRaw.split('\n').map((l) => l.trim()).filter(Boolean);
  const parseTaxonPair = (s) => {
    const clean = String(s || '').trim();
    const m = clean.match(/^([A-Za-z]+)\s*(.*)$/);
    return m ? { en: m[1].trim(), zh: m[2].trim() } : { en: clean, zh: '' };
  };
  const ordPair = parseTaxonPair(orderLines[0] || (group === 'turtles' ? 'Testudines 龜鱉目' : 'Squamata 有鱗目'));
  const subordPair = orderLines[1] ? parseTaxonPair(orderLines[1]) : { en: '', zh: '' };
  const famPair = parseTaxonPair(fields.family || '');
  const genPair = parseTaxonPair(fields.genus || hkuSciName.split(/\s+/)[0]);

  // Extract content species photos (ignore missing.JPG, include/*, logo, menuli, icons)
  const rawImgSrcs = new Set();
  for (const m of html.matchAll(/(?:href|src)\s*=\s*(?:["']([^"']+\.(?:jpg|jpeg|png))["']|([^\s>]+\.(?:jpg|jpeg|png)))/gi)) {
    const src = (m[1] || m[2] || '').trim();
    if (!src) continue;
    if (/include\/|logo|menuli|missing\.jpg|small\//i.test(src)) continue;
    rawImgSrcs.add(src);
  }

  return {
    hkuSciName: hkuSciName.replace(/\s+/g, ' ').trim(),
    authority,
    enName,
    zhName,
    venomousStatus,
    order: ordPair.en,
    orderZh: ordPair.zh || (ordPair.en === 'Testudines' ? '龜鱉目' : '有鱗目'),
    suborder: subordPair.en || (group === 'snakes' ? 'Serpentes' : group === 'lizards' ? 'Lacertilia' : ''),
    suborderZh: subordPair.zh || (group === 'snakes' ? '蛇亞目' : group === 'lizards' ? '蜥蜴亞目' : ''),
    family: famPair.en,
    familyZh: famPair.zh || FAMILY_ZH_MAP[famPair.en] || '',
    genus: genPair.en,
    genusZh: genPair.zh,
    otherEnNames: fields['other name'] || fields['other names'] || '',
    otherZhNames: fields['chinese name'] || fields['chinese names'] || '',
    sizeText: fields['total length'] || fields['carapace length'] || fields['length'] || '',
    originStatus: fields.origin || '',
    descriptionEn: fields.description || '',
    habitatEn: fields.habitat || '',
    behaviourEn: fields.behaviour || fields.behavior || '',
    dietEn: fields.diet || '',
    reproductionEn: fields.reproduction || '',
    distributionEn: fields.distribution || '',
    conservationStatusEn: fields['conservation status'] || '',
    rawImgSrcs: [...rawImgSrcs],
  };
}

async function main() {
  console.log('Fetching HKU Reptiles index & HKU_Reptile_Checklist.pdf...');
  const [indexHtml, pdfBuf] = await Promise.all([
    fetchCachedText('index.html', INDEX_URL),
    fetchCachedBinary('HKU_Reptile_Checklist.pdf', CHECKLIST_PDF_URL),
  ]);

  const checklistRows = await parseChecklistPdf(pdfBuf);
  console.log(`Parsed ${checklistRows.length} species rows from HKU_Reptile_Checklist.pdf.`);

  const checklistBySci = new Map();
  for (const row of checklistRows) {
    checklistBySci.set(row.scientificName.toLowerCase(), row);
    checklistBySci.set(normBinomial(row.scientificName), row);
  }

  // Extract introduction & references from index.html
  const introMatch = indexHtml.match(/<h1><strong>Introduction<\/strong><\/h1>([\s\S]*?)<\/td>/i);
  const introEn = introMatch ? cleanHtmlBlock(introMatch[1]) : '';
  const refMatch = indexHtml.match(/<strong>\s*References<\/strong>([\s\S]*?)<\/p>/i);
  const referencesText = refMatch ? cleanHtmlBlock(refMatch[1]) : '';

  // Crawl all 3 group indexes (lizards, snakes, turtles)
  const groupDefs = [
    { group: 'turtles', dir: 'turtle', labelZh: '龜鱉目（海龜與淡水龜鱉）' },
    { group: 'lizards', dir: 'lizard', labelZh: '蜥蜴亞目（守宮、石龍子、樹蜥與巨蜥）' },
    { group: 'snakes', dir: 'snake', labelZh: '蛇亞目（陸棲、水棲與海蛇）' },
  ];

  const pageTargets = [];
  for (const gd of groupDefs) {
    const gHtml = await fetchCachedText(`${gd.dir}/index.html`, `${BASE_URL}${gd.dir}/index.html`);
    const links = [
      ...new Set(
        [...gHtml.matchAll(/href\s*=\s*(?:["']([^"'#]+)["']|([^\s>]+))/gi)].map(
          (m) => (m[1] || m[2] || '').trim()
        )
      ),
    ].filter(
      (l) =>
        /\.html?$/i.test(l) &&
        !/\.html\.html$/i.test(l) &&
        !/index\.html|links\.html|contact\.html|gallery\.html/i.test(l) &&
        !l.includes('/')
    );
    for (const fname of links) {
      pageTargets.push({
        group: gd.group,
        dir: gd.dir,
        relPath: `${gd.dir}/${fname}`,
        url: `${BASE_URL}${gd.dir}/${fname}`,
      });
    }
  }

  console.log(`Found ${pageTargets.length} unique HKU reptile species pages.`);
  const existingHk = await loadExistingHkReptiles();

  const snakesPhotosById = {};
  const lizardsPhotosById = {};
  const turtlesPhotosById = {};

  let processedCount = 0;
  const accounts = await runPool(pageTargets, 4, async (target, idx) => {
    const html = await fetchCachedText(target.relPath, target.url);
    const parsed = parseSpeciesHtml(html, target.group, target.relPath);
    const id = `hku-rep-${idx + 1}`;

    // Match HKU_Reptile_Checklist.pdf crosswalk row
    const pdfRow =
      checklistBySci.get(parsed.hkuSciName.toLowerCase()) ||
      checklistBySci.get(normBinomial(parsed.hkuSciName)) ||
      null;

    // Match against existing 106 AFCD + HKBIH HK Reptilia records
    const hkuExact = parsed.hkuSciName.toLowerCase();
    const hkuBin = normBinomial(parsed.hkuSciName);
    const candidateNames = [
      parsed.hkuSciName,
      ...(HKU_TO_MODERN_SYNONYMS[hkuExact] || []),
      ...(HKU_TO_MODERN_SYNONYMS[hkuBin] || []),
    ];

    let matchedExisting = null;
    for (const cand of candidateNames) {
      matchedExisting =
        existingHk.byExact.get(cand.toLowerCase()) ||
        existingHk.byBin.get(normBinomial(cand)) ||
        null;
      if (matchedExisting) break;
    }

    const canonicalSci = matchedExisting?.scientificName || parsed.hkuSciName;
    const modernFamily = matchedExisting?.family || parsed.family;
    const modernFamilyZh =
      matchedExisting?.familyZh ||
      parsed.familyZh ||
      FAMILY_ZH_MAP[modernFamily] ||
      '';
    const zhNameFinal =
      parsed.zhName ||
      pdfRow?.chineseName ||
      matchedExisting?.zhName ||
      '';
    const enNameFinal =
      parsed.enName ||
      pdfRow?.commonName ||
      matchedExisting?.enName ||
      '';
    const originFinal = parsed.originStatus || pdfRow?.status || 'Native';

    // Fetch & compress species photos (540px JPEG q=54)
    const photos = [];
    for (let pi = 0; pi < parsed.rawImgSrcs.length; pi++) {
      const rawSrc = parsed.rawImgSrcs[pi];
      const absUrl = new URL(rawSrc, target.url).href;
      const imgRel = absUrl.replace(BASE_URL, '');
      const photoId = `${id}-p${pi + 1}`;
      const dataUri = await fetchAndCompressImageDataUri(imgRel, absUrl, 540, 54);
      if (dataUri) {
        if (target.group === 'snakes') {
          snakesPhotosById[photoId] = dataUri;
        } else if (target.group === 'lizards') {
          lizardsPhotosById[photoId] = dataUri;
        } else {
          turtlesPhotosById[photoId] = dataUri;
        }
        photos.push({
          id: photoId,
          labelZh: `${zhNameFinal || canonicalSci} 實拍圖 #${pi + 1}`,
          labelEn: `${enNameFinal || canonicalSci} photo #${pi + 1}`,
          sourceUrl: absUrl,
        });
      }
    }

    processedCount++;
    if (processedCount % 20 === 0 || processedCount === pageTargets.length) {
      console.log(`   Processed ${processedCount}/${pageTargets.length} HKU reptile species...`);
    }

    return {
      id,
      group: target.group,
      hkuSciName: parsed.hkuSciName,
      scientificName: canonicalSci,
      authority: parsed.authority,
      enName: enNameFinal,
      zhName: zhNameFinal,
      otherEnNames: parsed.otherEnNames,
      otherZhNames: parsed.otherZhNames,
      venomousStatus: parsed.venomousStatus,
      order: matchedExisting?.order || parsed.order,
      orderZh: matchedExisting?.orderZh || parsed.orderZh,
      suborder: parsed.suborder,
      suborderZh: parsed.suborderZh,
      family: modernFamily,
      familyZh: modernFamilyZh,
      genus: matchedExisting?.genus || parsed.genus,
      genusZh: matchedExisting?.genusZh || parsed.genusZh,
      sizeText: parsed.sizeText,
      originStatus: originFinal,
      descriptionEn: parsed.descriptionEn,
      habitatEn: parsed.habitatEn,
      behaviourEn: parsed.behaviourEn,
      dietEn: parsed.dietEn,
      reproductionEn: parsed.reproductionEn,
      distributionEn: parsed.distributionEn,
      conservationStatusEn: parsed.conservationStatusEn,
      adesKendrick2004: pdfRow?.adesKendrick2004 || '',
      karsen1998: pdfRow?.karsen1998 || '',
      uetz: pdfRow?.uetz || '',
      matchedExistingCatalog: Boolean(matchedExisting),
      sourceUrl: target.url,
      photos,
    };
  });

  // Build bySci (covering canonical, HKU 2012, Karsen 1998, Ades 2004, and all HKBIH/AFCD synonyms!), byFamily & addedSpecies
  const bySci = {};
  const byFamily = {};
  const addedSpecies = [];
  const familyGroups = new Map();
  let matchedExistingCount = 0;

  for (const sp of accounts) {
    if (sp.matchedExistingCatalog) {
      matchedExistingCount++;
    } else {
      // HKU-unique reptile not in AFCD / HKBIH -> emit into addedSpecies for main HK catalog!
      const synList = [];
      if (sp.karsen1998 && sp.karsen1998 !== '✓' && !/not included/i.test(sp.karsen1998)) {
        synList.push(`${sp.karsen1998} (Karsen et al. 1998)`);
      }
      if (sp.adesKendrick2004 && sp.adesKendrick2004 !== '✓' && !/not included/i.test(sp.adesKendrick2004)) {
        synList.push(`${sp.adesKendrick2004} (Ades & Kendrick 2004)`);
      }
      if (sp.hkuSciName.toLowerCase() !== sp.scientificName.toLowerCase()) {
        synList.push(`${sp.hkuSciName} (HKU 2012)`);
      }
      addedSpecies.push({
        id: `hku-rep-sp-${sp.scientificName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        scientificName: sp.scientificName,
        authority: sp.authority || undefined,
        enName: sp.enName,
        zhName: sp.zhName,
        order: sp.order,
        orderZh: sp.orderZh,
        suborder: sp.suborder || undefined,
        suborderZh: sp.suborderZh || undefined,
        family: sp.family,
        familyZh: sp.familyZh,
        genus: sp.genus,
        genusZh: sp.genusZh,
        originStatus: sp.originStatus,
        synonyms: synList,
      });
    }

    const keys = new Set([
      sp.scientificName.toLowerCase(),
      normBinomial(sp.scientificName),
      sp.hkuSciName.toLowerCase(),
      normBinomial(sp.hkuSciName),
    ]);
    for (const alias of [
      ...(HKU_TO_MODERN_SYNONYMS[sp.hkuSciName.toLowerCase()] || []),
      ...(HKU_TO_MODERN_SYNONYMS[normBinomial(sp.hkuSciName)] || []),
    ]) {
      keys.add(alias.toLowerCase());
      keys.add(normBinomial(alias));
    }
    if (sp.karsen1998 && sp.karsen1998 !== '✓' && !/not included/i.test(sp.karsen1998)) {
      keys.add(sp.karsen1998.toLowerCase());
      keys.add(normBinomial(sp.karsen1998));
    }
    if (sp.adesKendrick2004 && sp.adesKendrick2004 !== '✓' && !/not included/i.test(sp.adesKendrick2004)) {
      keys.add(sp.adesKendrick2004.toLowerCase());
      keys.add(normBinomial(sp.adesKendrick2004));
    }

    for (const k of keys) {
      if (k && !bySci[k]) bySci[k] = sp.id;
    }

    const fk = sp.family.toLowerCase();
    if (fk) {
      if (!byFamily[fk]) byFamily[fk] = [];
      byFamily[fk].push(sp.id);
    }

    const fLabel = sp.family || 'Unplaced';
    if (!familyGroups.has(fLabel)) familyGroups.set(fLabel, []);
    familyGroups.get(fLabel).push(sp);
  }

  // Build LiteratureView chapters:
  // Ch 1: Introduction & References
  // Ch 2: Complete HKU_Reptile_Checklist.pdf (94 spp. historical crosswalk)
  // Ch 3..N: Family chapters with full accounts & clickable mentions
  const chapters = [
    {
      id: 'hku-reptiles-overview',
      issueNum: 1,
      issueLabel: 'HKU 香港爬行動物圖鑑總論與參考文獻（Karsen 1998 更新版）',
      dateLabel: 'HKU SBS 2013',
      filename: 'index.html',
      highlightTitle: 'Reptiles of Hong Kong Overview',
      pageCount: 2,
      mentionedSpeciesCount: 0,
      mentionedSpecies: [],
      pages: [
        {
          p: 1,
          text: [
            'Reptiles of Hong Kong 香港爬行動物 — Introduction',
            introEn,
            `Archived species accounts: ${accounts.length} (${accounts.filter((a) => a.group === 'turtles').length} turtles, ${accounts.filter((a) => a.group === 'lizards').length} lizards, ${accounts.filter((a) => a.group === 'snakes').length} snakes).`,
            `Source: ${INDEX_URL}`,
          ]
            .filter(Boolean)
            .join('\n\n'),
          mentions: [],
        },
        {
          p: 2,
          text: `References (HKU Reptiles of Hong Kong):\n\n${referencesText}`,
          mentions: [],
        },
      ],
    },
    {
      id: 'hku-reptiles-checklist',
      issueNum: 2,
      issueLabel: `HKU 香港爬行動物名錄與歷史學名對照表（${checklistRows.length} 種 · PDF 全文）`,
      dateLabel: '2012-09-10',
      filename: 'HKU_Reptile_Checklist.pdf',
      highlightTitle: 'Checklist of Reptiles in Hong Kong (Ades 2004 / Karsen 1998 / Uetz)',
      pageCount: Math.max(1, Math.ceil(checklistRows.length / 25)),
      mentionedSpeciesCount: accounts.length,
      mentionedSpecies: accounts.map((sp) => ({
        k: sp.scientificName.toLowerCase(),
        s: sp.scientificName,
        z: sp.zhName || sp.enName || sp.scientificName,
      })),
      pages: Array.from(
        { length: Math.max(1, Math.ceil(checklistRows.length / 25)) },
        (_, pi) => {
          const slice = checklistRows.slice(pi * 25, (pi + 1) * 25);
          const lines = [
            `Checklist of Reptiles in Hong Kong © Programme of Ecology & Biodiversity, HKU (Last Update: 10 September 2012) — 第 ${pi + 1} 部分`,
            '格式：學名 | 英文名 | 中文名 | 現況 | Ades & Kendrick (2004) | Karsen et al. (1998) | Uetz et al.',
            '',
            ...slice.map(
              (r, i) =>
                `${pi * 25 + i + 1}. ${r.scientificName} (${r.family}) | ${r.commonName} | ${r.chineseName} | ${r.status} | Ades 2004: ${r.adesKendrick2004 || '—'} | Karsen 1998: ${r.karsen1998 || '—'} | Uetz: ${r.uetz || '—'}`
            ),
          ];
          const mentions = slice.map((r) => {
            const matchedId =
              bySci[r.scientificName.toLowerCase()] ||
              bySci[normBinomial(r.scientificName)];
            const acc = matchedId ? accounts.find((a) => a.id === matchedId) : null;
            return {
              k: (acc?.scientificName || r.scientificName).toLowerCase(),
              s: acc?.scientificName || r.scientificName,
              z: r.chineseName || acc?.zhName || r.commonName,
              t: [r.scientificName, ...(r.chineseName ? [r.chineseName] : [])],
            };
          });
          return { p: pi + 1, text: lines.join('\n'), mentions };
        }
      ),
    },
  ];

  let chIdx = 3;
  for (const [fam, list] of [...familyGroups.entries()].sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    const famZh = list[0]?.familyZh || FAMILY_ZH_MAP[fam] || '';
    chapters.push({
      id: `hku-reptiles-fam-${fam.toLowerCase()}`,
      issueNum: chIdx++,
      issueLabel: `${famZh ? `${famZh} ` : ''}${fam}（${list.length} 種）`,
      dateLabel: 'HKU SBS',
      filename: `${fam}.html`,
      highlightTitle: `${fam} Reptile Accounts`,
      pageCount: list.length,
      mentionedSpeciesCount: list.length,
      mentionedSpecies: list.map((sp) => ({
        k: sp.scientificName.toLowerCase(),
        s: sp.scientificName,
        z: sp.zhName || sp.enName || sp.scientificName,
      })),
      pages: list.map((sp, i) => ({
        p: i + 1,
        text: [
          `${sp.scientificName}${sp.authority ? ` ${sp.authority}` : ''}${sp.zhName ? ` · ${sp.zhName}` : ''}${sp.enName ? ` (${sp.enName})` : ''}`,
          sp.venomousStatus ? `⚠️ Safety Warning: ${sp.venomousStatus}` : '',
          sp.hkuSciName.toLowerCase() !== sp.scientificName.toLowerCase()
            ? `HKU (2012) Name: ${sp.hkuSciName}`
            : '',
          sp.otherEnNames || sp.otherZhNames
            ? `Other Names: ${[sp.otherZhNames, sp.otherEnNames].filter(Boolean).join(' / ')}`
            : '',
          sp.sizeText ? `Size / Length: ${sp.sizeText}` : '',
          sp.originStatus ? `Origin / Status: ${sp.originStatus}` : '',
          sp.karsen1998 || sp.adesKendrick2004
            ? `Checklist Crosswalk — Ades & Kendrick (2004): ${sp.adesKendrick2004 || '—'} | Karsen et al. (1998): ${sp.karsen1998 || '—'} | Uetz: ${sp.uetz || '—'}`
            : '',
          sp.descriptionEn ? `Description:\n${sp.descriptionEn}` : '',
          sp.habitatEn ? `Habitat:\n${sp.habitatEn}` : '',
          sp.behaviourEn ? `Behaviour:\n${sp.behaviourEn}` : '',
          sp.dietEn ? `Diet:\n${sp.dietEn}` : '',
          sp.reproductionEn ? `Reproduction:\n${sp.reproductionEn}` : '',
          sp.distributionEn ? `Distribution:\n${sp.distributionEn}` : '',
          sp.conservationStatusEn ? `Conservation Status:\n${sp.conservationStatusEn}` : '',
          `Photos archived: ${sp.photos.length} | Source: ${sp.sourceUrl}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        mentions: [
          {
            k: sp.scientificName.toLowerCase(),
            s: sp.scientificName,
            z: sp.zhName || sp.enName || sp.scientificName,
            t: [
              sp.scientificName,
              ...(sp.hkuSciName !== sp.scientificName ? [sp.hkuSciName] : []),
              ...(sp.zhName ? [sp.zhName] : []),
            ],
          },
        ],
      })),
    });
  }

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: 'Reptiles of Hong Kong 香港爬行動物',
    sourceOrg:
      'Ecological Restoration and Conservation Laboratory, School of Biological Sciences, The University of Hong Kong',
    sourceUrl: INDEX_URL,
    checklistPdfUrl: CHECKLIST_PDF_URL,
    copyrightNotice:
      '© Copyright 2012. Ecological Restoration and Conservation Laboratory, HKU. All rights reserved. Archived strictly inside personal AES-256-GCM encrypted vault for private field study.',
    introEn,
    referencesText,
    totalSpecies: accounts.length,
    matchedExistingCount,
    addedUniqueCount: addedSpecies.length,
    venomousCount: accounts.filter(
      (a) => Boolean(a.venomousStatus) && !/non-venomous/i.test(a.venomousStatus)
    ).length,
    totalPhotos:
      Object.keys(snakesPhotosById).length +
      Object.keys(lizardsPhotosById).length +
      Object.keys(turtlesPhotosById).length,
    checklistRows,
    addedSpecies,
    accounts,
    bySci,
    byFamily,
    chapters,
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  const writeJson = async (fname, obj) => {
    const outPath = path.join(OUT_DIR, fname);
    await fs.writeFile(outPath, JSON.stringify(obj), 'utf8');
    const st = await fs.stat(outPath);
    console.log(`   [WROTE] ${fname} (${(st.size / 1024 / 1024).toFixed(2)} MB)`);
  };

  await writeJson('hku-reptiles-index.json', indexBundle);
  await writeJson('hku-reptiles-snakes-photos.json', {
    generatedAt: indexBundle.generatedAt,
    group: 'snakes',
    totalPhotos: Object.keys(snakesPhotosById).length,
    photosById: snakesPhotosById,
  });
  await writeJson('hku-reptiles-lizards-photos.json', {
    generatedAt: indexBundle.generatedAt,
    group: 'lizards',
    totalPhotos: Object.keys(lizardsPhotosById).length,
    photosById: lizardsPhotosById,
  });
  await writeJson('hku-reptiles-turtles-photos.json', {
    generatedAt: indexBundle.generatedAt,
    group: 'turtles',
    totalPhotos: Object.keys(turtlesPhotosById).length,
    photosById: turtlesPhotosById,
  });

  console.log(
    `\nDONE! HKU Reptiles: ${accounts.length} species (${matchedExistingCount} matched AFCD/HKBIH, ${addedSpecies.length} added unique HKU records, ${indexBundle.venomousCount} venomous/mildly venomous), ${Object.keys(snakesPhotosById).length} snake + ${Object.keys(lizardsPhotosById).length} lizard + ${Object.keys(turtlesPhotosById).length} turtle photos.`
  );
  if (addedSpecies.length > 0) {
    console.log(
      'HKU Unique Added Species:',
      addedSpecies.map((s) => `${s.scientificName} (${s.zhName}, ${s.originStatus})`).join(' | ')
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
