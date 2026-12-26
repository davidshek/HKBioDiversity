/**
 * Portable Official AFCD Checklist Parser & CSV Exporter for HK BioAtlas v2.0.0
 *
 * Parses:
 *  1. AFCD data.gov.hk "Checklist of Biodiversity of Hong Kong" (CSV)
 *  2. AFCD "Checklist of Insects of Hong Kong (Second Edition)" by Clive Siu Ki Lau (2025, PDF, 2,723 pages)
 *     - Part I. Taxonomic List (Pages 53-979): Accepted species + Synonyms
 *     - Part II.1 Plant Hosts & Phytophagous Insects (Pages 980-2367)
 *     - Part II.2 Stored Products & Storage Pests (Pages 2368-2410)
 *     - Part II.3 Natural Enemies & Trophobiotic Partners of Invertebrates (Pages 2411-2589)
 *     - Part II.4 Parasites of Vertebrates & Insects of Medical/Veterinary Importance (Pages 2590-2625)
 *     - References (Pages 2626-2723)
 *
 * Uses strictly relative paths from project root (or explicit CLI --csv / --pdf arguments).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const ORDER_ZH_MAP = {
  Archaeognatha: '石蛃目',
  Blattaria: '蜚蠊目',
  Blattodea: '蜚蠊目',
  Coleoptera: '鞘翅目',
  Collembola: '彈尾目',
  Dermaptera: '革翅目',
  Diplura: '雙尾目',
  Diptera: '雙翅目',
  Embioptera: '紡足目',
  Ephemeroptera: '蜉蝣目',
  Hemiptera: '半翅目',
  Hymenoptera: '膜翅目',
  Isoptera: '等翅目',
  Lepidoptera: '鱗翅目',
  Mantodea: '螳螂目',
  Mecoptera: '長翅目',
  Megaloptera: '廣翅目',
  Neuroptera: '脈翅目',
  Odonata: '蜻蛉目',
  Orthoptera: '直翅目',
  Phasmida: '䗛目',
  Phasmatodea: '䗛目',
  Phthiraptera: '蝨目',
  Plecoptera: '襀翅目',
  Protura: '原尾目',
  Psocoptera: '囓蟲目',
  Raphidioptera: '蛇蛉目',
  Siphonaptera: '蚤目',
  Strepsiptera: '撚翅目',
  Thysanoptera: '纓翅目',
  Thysanura: '衣魚目',
  Trichoptera: '毛翅目',
  Zoraptera: '缺翅目',
  Zygentoma: '衣魚目',
};

const CLASS_ZH_MAP = {
  Insecta: '昆蟲綱',
  Entognatha: '內口綱',
  Aves: '鳥綱',
  Amphibia: '兩棲綱',
  Reptilia: '爬行綱',
  Mammalia: '哺乳綱',
  Actinopterygii: '輻鰭魚綱',
};

function parseCliArgs(argv) {
  const args = {
    csv: path.join(PROJECT_ROOT, 'data-raw', 'afcd_biodiversity.csv'),
    pdf: path.join(PROJECT_ROOT, 'data-raw', 'Checklist_2nd_Edition.pdf'),
    outDir: path.join(PROJECT_ROOT, 'public', 'data'),
    exportsDir: path.join(PROJECT_ROOT, 'exports'),
    zhCache: path.join(PROJECT_ROOT, 'data-raw', 'insect_zh_lookup.json'),
    rankCache: path.join(PROJECT_ROOT, 'data-raw', 'taxon_ranks_zh_lookup.json'),
    hostCache: path.join(PROJECT_ROOT, 'data-raw', 'host_plants_zh_lookup.json'),
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--csv' && argv[i + 1]) args.csv = path.resolve(argv[++i]);
    else if (argv[i] === '--pdf' && argv[i + 1]) args.pdf = path.resolve(argv[++i]);
    else if (argv[i] === '--out' && argv[i + 1]) args.outDir = path.resolve(argv[++i]);
    else if (argv[i] === '--exports' && argv[i + 1]) args.exportsDir = path.resolve(argv[++i]);
    else if (argv[i] === '--zh-cache' && argv[i + 1]) args.zhCache = path.resolve(argv[++i]);
    else if (argv[i] === '--rank-cache' && argv[i + 1]) args.rankCache = path.resolve(argv[++i]);
    else if (argv[i] === '--host-cache' && argv[i + 1]) args.hostCache = path.resolve(argv[++i]);
  }
  return args;
}

function extractCleanHostBinomial(scientificName) {
  const s = String(scientificName || '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = s.split(' ');
  if (tokens.length < 2) return '';
  if (!/^[A-Z][a-z-]+$/.test(tokens[0])) return '';
  if (/^(sp\.|spp\.|cf\.|nr\.|aff\.|x|×)$/i.test(tokens[1])) return '';
  if (!/^[a-z][a-z-]+$/.test(tokens[1])) return '';
  return `${tokens[0]} ${tokens[1]}`.toLowerCase();
}

function isGenusOnlyHost(scientificName) {
  const s = String(scientificName || '').trim();
  const tokens = s.split(/\s+/);
  if (tokens.length === 1 && /^[A-Z][a-z-]+$/.test(tokens[0])) return true;
  if (tokens.length >= 2 && /^(sp\.|spp\.)$/i.test(tokens[1])) return true;
  return false;
}

function extractGenus(scientificName) {
  const cleaned = String(scientificName || '').trim();
  const first = cleaned.split(/\s+/)[0] || '';
  return /^[A-Z][a-z-]+$/.test(first) ? first : '';
}

function extractPrimaryFamily(rawFamily) {
  const s = String(rawFamily || '').trim();
  if (!s) return '';
  const primary = s.split(/\s*[-–/:,(]\s*/)[0].trim();
  return /^[A-Z][a-z]+$/.test(primary) ? primary : '';
}

function titleCase(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/(^|\s|-)\S/g, (c) => c.toUpperCase())
    .trim();
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers, rows) {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

/**
 * Simple RFC 4180 CSV parser handling quoted fields and UTF-8 BOM.
 */
function parseCsvText(rawText) {
  const text = rawText.replace(/^\uFEFF/, '');
  const records = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      records.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      records.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    records.push(row);
  }

  const headers = records[0].map((h) => h.trim());
  return records
    .slice(1)
    .filter((r) => r.some((c) => c.trim().length > 0))
    .map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = (r[idx] ?? '').trim();
      });
      return obj;
    });
}

function normalizeTaxonKey(name) {
  return String(name || '')
    .replace(/\([A-Z][a-z]+\)\s+/g, '') // strip subgenus e.g. Papilio (Achillides) paris
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeBinomial(name) {
  const parts = normalizeTaxonKey(name).split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : parts[0] || '';
}

/**
 * Splits a Part I valid species line into { scientificName, authority }.
 * Examples:
 *  - "Callytron andersoni (Gestro, 1889)"
 *  - "Calomera littoralis peipingensis (Mandl, 1934)"
 *  - "Entomobrya sp."
 *  - "Helochares (Helochares) fuliginosus d'Orchymont, 1932"
 */
function splitSpeciesAndAuthority(line) {
  const clean = line.replace(/\s+/g, ' ').trim();
  const tokens = clean.split(' ');
  if (tokens.length === 0) return { scientificName: clean, authority: '' };

  let idx = 1; // genus is tokens[0]
  // Optional subgenus in parentheses like (Helochares)
  if (tokens[idx] && /^\([A-Z][a-z]+\)$/.test(tokens[idx])) {
    idx++;
  }
  // Species epithet (lowercase, or sp./spp./cf./nr.)
  if (
    tokens[idx] &&
    (/^[a-z][a-z-]+$/.test(tokens[idx]) ||
      /^(sp\.|spp\.|cf\.|nr\.|aff\.)$/.test(tokens[idx]))
  ) {
    idx++;
    // Optional subspecies / var. / f. / second lowercase epithet
    while (tokens[idx]) {
      const t = tokens[idx];
      if (/^(var\.|f\.|ssp\.|subsp\.|ab\.|morph\.)$/.test(t)) {
        idx++;
        if (tokens[idx] && /^[a-z][a-z-]+$/.test(tokens[idx])) {
          idx++;
        }
      } else if (
        /^[a-z][a-z-]+$/.test(t) &&
        !['de', 'van', 'von', 'du', 'da', 'di', 'la', 'le', 'et', 'al.', 'in', 'nec', 'sensu', 'auct.'].includes(
          t
        )
      ) {
        idx++;
      } else {
        break;
      }
    }
  }

  return {
    scientificName: tokens.slice(0, idx).join(' ').trim(),
    authority: tokens.slice(idx).join(' ').trim(),
  };
}

/**
 * Extracts ordered visual lines with minimum X coordinate from a PDF page via pdfjs-dist.
 */
async function extractPageLines(doc, pageNumber) {
  const page = await doc.getPage(pageNumber);
  const tc = await page.getTextContent();

  const rowBuckets = [];
  for (const item of tc.items) {
    if (!item.str || !item.str.trim()) continue;
    const x = item.transform[4];
    const y = item.transform[5];
    const width = item.width || 0;
    const fontName = item.fontName || '';

    // Skip running page headers (y > 780) and footers (y < 60)
    if (y > 780 || y < 60) continue;

    let bucket = null;
    for (const b of rowBuckets) {
      if (Math.abs(b.y - y) <= 2.5) {
        bucket = b;
        break;
      }
    }
    if (!bucket) {
      bucket = { y, items: [] };
      rowBuckets.push(bucket);
    }
    bucket.items.push({ x, width, str: item.str, fontName });
  }

  rowBuckets.sort((a, b) => b.y - a.y);

  const lines = [];
  for (const bucket of rowBuckets) {
    bucket.items.sort((a, b) => a.x - b.x);
    let text = '';
    for (let i = 0; i < bucket.items.length; i++) {
      const cur = bucket.items[i];
      if (i > 0) {
        const prev = bucket.items[i - 1];
        const gap = cur.x - (prev.x + prev.width);
        const fontChanged = cur.fontName !== prev.fontName;
        const needsSpace =
          !text.endsWith(' ') &&
          !cur.str.startsWith(' ') &&
          (gap > 1.2 ||
            (fontChanged &&
              gap > -0.5 &&
              !/^[,.;:)\]\u3001\u3002]/.test(cur.str) &&
              !/[([\u2018\u201c-]$/.test(text)));
        if (needsSpace) text += ' ';
      }
      text += cur.str;
    }
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    lines.push({
      x: Math.round(bucket.items[0].x * 10) / 10,
      y: Math.round(bucket.y * 10) / 10,
      text: cleaned,
    });
  }
  return lines;
}

function parseHostHeading(text) {
  // Examples:
  // "Abelmoschus esculentus (L.) Moench [Malvaceae: Okra]"
  // "Abarema sp. [Fabaceae - Caesalpinoideae]"
  // "Accipiter gentilis (Linnaeus, 1758) [Accipitridae: Northern goshawk]"
  const bracketMatch = text.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (!bracketMatch) {
    return {
      hostName: text.trim(),
      hostFamily: '',
      hostCommonName: '',
    };
  }
  const hostName = bracketMatch[1].trim();
  const inside = bracketMatch[2].trim();
  const colonIdx = inside.indexOf(':');
  if (colonIdx !== -1) {
    return {
      hostName,
      hostFamily: inside.slice(0, colonIdx).trim(),
      hostCommonName: inside.slice(colonIdx + 1).trim(),
    };
  }
  return {
    hostName,
    hostFamily: inside,
    hostCommonName: '',
  };
}

function parsePart2InsectLine(fullText) {
  // Format: "[LEPI: Erebidae] Anomis flava (Fabricius, 1775) Chu et al., 1963 (Hollyhock owlet moth, Cotton semi-looper)"
  const prefixMatch = fullText.match(/^\[([A-Z]{2,6})\s*:\s*([^\]]+)\]\s*(.+)$/);
  let orderCode = '';
  let family = '';
  let rest = fullText.trim();

  if (prefixMatch) {
    orderCode = prefixMatch[1].trim();
    family = prefixMatch[2].trim();
    rest = prefixMatch[3].trim();
  }

  // Extract trailing English common name in parentheses (non-author, i.e., does NOT end with 4-digit year)
  let commonName = '';
  const trailingParen = rest.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (trailingParen && !/\b(1[789]\d{2}|20[0-2]\d)\b/.test(trailingParen[2])) {
    rest = trailingParen[1].trim();
    commonName = trailingParen[2].trim();
  }

  const { scientificName, authority } = splitSpeciesAndAuthority(rest);
  return {
    orderCode,
    family,
    scientificName,
    authority,
    commonName,
  };
}

const HEADING_SKIP_RE =
  /^(PART\s+I\.|PART\s+II\.|SUBCLASS\s+|INFRACLASS\s+|SUPERORDER\s+|DIVISION\s+|COHORT\s+|SECTION\s+|SERIES\s+|CLADE\s+|Tribe\s+|Subtribe\s+|INFRAORDER\s+|Superfamily\s+|Subgenus\s+)/i;

async function main() {
  const args = parseCliArgs(process.argv);
  const exportsDir = args.exportsDir;
  await fs.mkdir(args.outDir, { recursive: true });
  await fs.mkdir(exportsDir, { recursive: true });

  console.log('1) Reading AFCD data.gov.hk CSV:', path.relative(PROJECT_ROOT, args.csv));
  const csvRaw = await fs.readFile(args.csv, 'utf8');
  const csvRows = parseCsvText(csvRaw);

  const chordata = [];
  const csvInsectLookup = new Map();
  const csvFamilyZhMap = new Map();
  const csvOrderZhMap = new Map();

  for (const row of csvRows) {
    const sci = row['學名 Scientific Name'];
    const en = row['Common Name'];
    const zh = row['中文名稱'];
    const phylum = row['Phylum'];
    const phylumZh = row['門'];
    const cls = row['Class'];
    const clsZh = row['綱'];
    const order = row['Order'];
    const orderZh = row['目'];
    const family = row['Family'];
    const familyZh = row['科'];
    const checklistEn = row['Checklist'];
    const checklistZh = row['名錄'];

    if (order && orderZh) csvOrderZhMap.set(order.toLowerCase(), orderZh);
    if (family && familyZh) csvFamilyZhMap.set(family.toLowerCase(), familyZh);

    if (phylum === 'Chordata') {
      // Fix the 1 known CSV quirk where a Terrestrial Mammal / Reptile class label differs from checklist
      const normalizedClass = cls || 'Unknown';
      chordata.push({
        id: `afcd-ch-${chordata.length + 1}`,
        scientificName: sci,
        enName: en,
        zhName: zh,
        phylum,
        phylumZh,
        className: normalizedClass,
        classZh: clsZh || CLASS_ZH_MAP[normalizedClass] || normalizedClass,
        order,
        orderZh,
        family,
        familyZh,
        checklistEn,
        checklistZh,
        source: 'AFCD data.gov.hk Checklist of Biodiversity of Hong Kong',
      });
    } else if (cls === 'Insecta') {
      csvInsectLookup.set(normalizeTaxonKey(sci), {
        zhName: zh,
        enName: en,
        checklistEn,
        checklistZh,
        orderZh,
        familyZh,
      });
    }
  }

  console.log(
    `   Loaded ${chordata.length} Chordata species + ${csvInsectLookup.size} CSV Insecta Chinese-name enrichment entries.`
  );

  // Load optional online-verified taxonomic rank Chinese name cache (v2.2.0)
  let rankZhCache = {
    suborder: {},
    superfamily: {},
    family: {},
    subfamily: {},
    genus: {},
  };
  try {
    const rawRankCache = await fs.readFile(args.rankCache, 'utf8');
    const parsedRankCache = JSON.parse(rawRankCache);
    rankZhCache = {
      suborder: parsedRankCache.ranks?.suborder || {},
      superfamily: parsedRankCache.ranks?.superfamily || {},
      family: parsedRankCache.ranks?.family || {},
      subfamily: parsedRankCache.ranks?.subfamily || {},
      genus: parsedRankCache.ranks?.genus || {},
    };
    console.log(
      `   Loaded verified taxonomic rank Chinese cache: suborder=${Object.keys(rankZhCache.suborder).length}, superfamily=${Object.keys(rankZhCache.superfamily).length}, family=${Object.keys(rankZhCache.family).length}, subfamily=${Object.keys(rankZhCache.subfamily).length}, genus=${Object.keys(rankZhCache.genus).length}.`
    );
  } catch {
    console.log('   No taxonomic rank Chinese cache found yet; using AFCD CSV only.');
  }

  function resolveRankZh(rank, name, afcdFallbackZh = '') {
    if (afcdFallbackZh) {
      return { zh: afcdFallbackZh, source: 'AFCD data.gov.hk CSV' };
    }
    const clean =
      rank === 'family' ? extractPrimaryFamily(name) : String(name || '').trim();
    if (!clean) return { zh: '', source: '' };
    const hit = rankZhCache[rank]?.[clean.toLowerCase()];
    if (hit?.zh) {
      return { zh: hit.zh, source: hit.source || 'Online verified' };
    }
    return { zh: '', source: '' };
  }

  // Enrich Chordata missing families + genus Chinese names
  for (const sp of chordata) {
    const fam = resolveRankZh('family', sp.family, sp.familyZh);
    sp.familyZh = fam.zh;
    sp.familyZhSource = fam.source;
    sp.genus = extractGenus(sp.scientificName);
    const gen = resolveRankZh('genus', sp.genus);
    sp.genusZh = gen.zh;
    sp.genusZhSource = gen.source;
  }

  // Load optional online-verified host plant & animal Chinese name cache (v2.3.0)
  let hostZhCache = {
    familyAliases: {},
    orders: {},
    families: {},
    genera: {},
    species: {},
  };
  try {
    const rawHostCache = await fs.readFile(args.hostCache, 'utf8');
    const parsedHostCache = JSON.parse(rawHostCache);
    hostZhCache = {
      familyAliases: parsedHostCache.familyAliases || {},
      orders: parsedHostCache.orders || {},
      families: parsedHostCache.families || {},
      genera: parsedHostCache.genera || {},
      species: parsedHostCache.species || {},
    };
    console.log(
      `   Loaded verified host plant/animal Chinese cache: orders=${Object.keys(hostZhCache.orders).length}, families=${Object.keys(hostZhCache.families).length}, genera=${Object.keys(hostZhCache.genera).length}, species=${Object.keys(hostZhCache.species).length}.`
    );
  } catch {
    console.log('   No host plant/animal Chinese cache found yet.');
  }

  // Load optional online-verified Chinese common name lookup cache
  let onlineZhEntries = {};
  try {
    const rawCache = await fs.readFile(args.zhCache, 'utf8');
    const parsedCache = JSON.parse(rawCache);
    onlineZhEntries = parsedCache.entries || {};
    console.log(
      `   Loaded ${Object.keys(onlineZhEntries).length} verified online Chinese name lookup keys from cache.`
    );
  } catch {
    console.log('   No online Chinese name cache found yet; using AFCD CSV only.');
  }

  function resolveInsectZh(scientificName) {
    const norm = normalizeTaxonKey(scientificName);
    const bin = normalizeBinomial(scientificName);
    const afcdHit = csvInsectLookup.get(norm) ?? csvInsectLookup.get(bin);
    if (afcdHit?.zhName) {
      return {
        zhName: afcdHit.zhName,
        zhSource: 'AFCD data.gov.hk CSV',
        enName: afcdHit.enName || '',
        afcdHit,
      };
    }
    const onlineHit = onlineZhEntries[norm] ?? onlineZhEntries[bin];
    if (onlineHit?.zhName) {
      return {
        zhName: onlineHit.zhName,
        zhSource: onlineHit.source || 'Online verified',
        enName: afcdHit?.enName || '',
        afcdHit,
      };
    }
    return {
      zhName: '',
      zhSource: '',
      enName: afcdHit?.enName || '',
      afcdHit,
    };
  }

  // 2) Open 2,723-page AFCD Insect Checklist PDF via pdfjs-dist
  console.log('2) Opening AFCD Checklist of Insects (2nd Ed.) PDF...');
  const pdfBytes = new Uint8Array(await fs.readFile(args.pdf));
  const doc = await pdfjs.getDocument({ data: pdfBytes, verbosity: 0 }).promise;
  console.log(`   Total PDF pages: ${doc.numPages}`);

  // ---- PART I: Taxonomic List (Pages 53 - 979) ----
  console.log('3) Parsing Part I: Taxonomic List (Pages 53-979)...');
  let curClass = 'Insecta';
  let curOrder = '';
  let curSuborder = '';
  let curSuperfamily = '';
  let curFamily = '';
  let curSubfamily = '';

  const insects = [];
  const synonyms = [];
  let currentSpecies = null;
  let enrichedCount = 0;

  for (let p = 53; p <= Math.min(979, doc.numPages); p++) {
    const lines = await extractPageLines(doc, p);
    for (const line of lines) {
      const t = line.text;
      if (!t || /^Part I\./i.test(t)) continue;

      const classMatch = t.match(/^CLASS\s+([A-Z][A-Za-z]+)$/);
      if (classMatch) {
        curClass = titleCase(classMatch[1]);
        curOrder = '';
        curSuborder = '';
        curSuperfamily = '';
        curFamily = '';
        curSubfamily = '';
        currentSpecies = null;
        continue;
      }

      const orderMatch = t.match(/^ORDER\s+([A-Z][A-Za-z\s-]+)$/);
      if (orderMatch) {
        curOrder = titleCase(orderMatch[1].split(/\s+/)[0]);
        curSuborder = '';
        curSuperfamily = '';
        curFamily = '';
        curSubfamily = '';
        currentSpecies = null;
        continue;
      }

      const suborderMatch = t.match(/^SUBORDER\s+([A-Z][A-Za-z\s-]+)$/);
      if (suborderMatch) {
        curSuborder = titleCase(suborderMatch[1]);
        curSuperfamily = '';
        curFamily = '';
        curSubfamily = '';
        continue;
      }

      const superfamilyMatch = t.match(/^SUPERFAMILY\s+([A-Z][A-Za-z\s-]+)$/);
      if (superfamilyMatch) {
        curSuperfamily = titleCase(superfamilyMatch[1]);
        curFamily = '';
        curSubfamily = '';
        continue;
      }

      const familyMatch = t.match(/^FAMILY\s+([A-Za-z][A-Za-z\s-]+)$/);
      if (familyMatch) {
        curFamily = titleCase(familyMatch[1]);
        curSubfamily = '';
        continue;
      }

      const subfamilyMatch = t.match(/^Subfamily\s+([A-Za-z][A-Za-z\s-]+)$/);
      if (subfamilyMatch) {
        curSubfamily = subfamilyMatch[1].trim();
        continue;
      }

      if (HEADING_SKIP_RE.test(t)) continue;
      // Skip standalone uppercase non-species headings
      if (/^[A-Z0-9\s\-.:/()]+$/.test(t) && t.length < 70) continue;

      if (line.x < 106) {
        // Check if this is a wrapped continuation of current species (doesn't start with Genus capital word)
        if (currentSpecies && !/^[A-Z][a-z]{2,}\s+/.test(t)) {
          currentSpecies.authority = `${currentSpecies.authority} ${t}`.trim();
          continue;
        }
        // New valid accepted insect species!
        const { scientificName, authority } = splitSpeciesAndAuthority(t);
        if (!/^[A-Z][a-z]+/.test(scientificName)) continue;

        const resolvedZh = resolveInsectZh(scientificName);
        const csvMatch = resolvedZh.afcdHit;
        if (resolvedZh.zhName) enrichedCount++;

        const orderZh =
          csvMatch?.orderZh ||
          ORDER_ZH_MAP[curOrder] ||
          csvOrderZhMap.get(curOrder.toLowerCase()) ||
          '';
        const afcdFamZh =
          csvMatch?.familyZh || csvFamilyZhMap.get(curFamily.toLowerCase()) || '';
        const famResolved = resolveRankZh('family', curFamily, afcdFamZh);
        const suborderResolved = resolveRankZh('suborder', curSuborder);
        const superfamilyResolved = resolveRankZh('superfamily', curSuperfamily);
        const subfamilyResolved = resolveRankZh('subfamily', curSubfamily);
        const genus = extractGenus(scientificName);
        const genusResolved = resolveRankZh('genus', genus);

        const sp = {
          id: `afcd-in-${insects.length + 1}`,
          scientificName,
          authority,
          className: curClass || 'Insecta',
          classZh: CLASS_ZH_MAP[curClass] || '昆蟲綱',
          order: curOrder || 'Unplaced',
          orderZh,
          suborder: curSuborder,
          suborderZh: suborderResolved.zh,
          superfamily: curSuperfamily,
          superfamilyZh: superfamilyResolved.zh,
          family: curFamily || 'Unplaced',
          familyZh: famResolved.zh,
          familyZhSource: famResolved.source,
          subfamily: curSubfamily,
          subfamilyZh: subfamilyResolved.zh,
          genus,
          genusZh: genusResolved.zh,
          genusZhSource: genusResolved.source,
          zhName: resolvedZh.zhName,
          zhSource: resolvedZh.zhSource,
          enName: resolvedZh.enName,
          csvChecklistZh: csvMatch?.checklistZh || '',
          synonyms: [],
          pdfPage: p,
        };
        insects.push(sp);
        currentSpecies = sp;
      } else if (line.x >= 106 && currentSpecies) {
        // Synonym or wrapped synonym continuation
        if (line.x >= 140 && currentSpecies.synonyms.length > 0) {
          const prevSyn = currentSpecies.synonyms[currentSpecies.synonyms.length - 1];
          const merged = `${prevSyn} ${t}`.trim();
          currentSpecies.synonyms[currentSpecies.synonyms.length - 1] = merged;
          if (synonyms.length > 0) {
            synonyms[synonyms.length - 1].synonymText = merged;
          }
        } else {
          const tagMatch = t.match(/\[(MS|MI|sic|ND|UD)\]/);
          currentSpecies.synonyms.push(t);
          synonyms.push({
            acceptedScientificName: currentSpecies.scientificName,
            synonymText: t,
            statusTag: tagMatch ? tagMatch[1] : '',
            order: currentSpecies.order,
            family: currentSpecies.family,
            pdfPage: p,
          });
        }
      }
    }
    if (p % 250 === 0) {
      console.log(`   ...Part I page ${p}/979 (${insects.length} species, ${synonyms.length} synonyms)`);
    }
  }
  console.log(
    `   Part I complete: ${insects.length} accepted species, ${synonyms.length} synonyms (${enrichedCount} enriched with AFCD CSV Chinese names).`
  );

  // ---- PART II: Host Listing (Pages 980 - 2625) ----
  const PART2_SECTIONS = [
    { key: 'plant', start: 980, end: 2367, label: 'Part II.1 Plant Hosts & Phytophagous Insects' },
    { key: 'stored', start: 2368, end: 2410, label: 'Part II.2 Stored Products & Storage Pests' },
    { key: 'enemies', start: 2411, end: 2589, label: 'Part II.3 Natural Enemies & Trophobiotic Partners' },
    { key: 'vertebrates', start: 2590, end: 2625, label: 'Part II.4 Parasites of Vertebrates & Medical/Vet Insects' },
  ];

  const part2Data = {
    plant: [],
    stored: [],
    enemies: [],
    vertebrates: [],
  };

  const PART2_TITLE_SKIP =
    /^(PART\s+II\.|1\.\s+Plant\s+Hosts|2\.\s+Stored\s+Products|3\.\s+Natural\s+Enemies|4\.\s+Parasites\s+of|Invertebrates$|Veterinary\s+Importance$|Medical\/Veterinary)/i;

  for (const sec of PART2_SECTIONS) {
    console.log(`4) Parsing ${sec.label} (Pages ${sec.start}-${sec.end})...`);
    let currentHost = null;
    let currentRel = null;

    for (let p = sec.start; p <= Math.min(sec.end, doc.numPages); p++) {
      const lines = await extractPageLines(doc, p);
      for (const line of lines) {
        const t = line.text;
        if (!t || PART2_TITLE_SKIP.test(t)) continue;

        if (line.x < 106) {
          // Host line (or wrapped continuation of host heading if previous host had unclosed '[')
          if (
            currentHost &&
            !currentRel &&
            currentHost.raw.includes('[') &&
            !currentHost.raw.includes(']')
          ) {
            currentHost.raw = `${currentHost.raw} ${t}`.trim();
            Object.assign(currentHost, parseHostHeading(currentHost.raw));
          } else {
            currentHost = { raw: t, ...parseHostHeading(t) };
            currentRel = null;
          }
        } else if (line.x >= 106 && line.x < 135 && currentHost) {
          // Associated insect entry
          const parsed = parsePart2InsectLine(t);
          currentRel = {
            hostName: currentHost.hostName,
            hostFamily: currentHost.hostFamily,
            hostCommonName: currentHost.hostCommonName,
            rawInsect: t,
            ...parsed,
            pdfPage: p,
          };
          part2Data[sec.key].push(currentRel);
        } else if (line.x >= 135 && currentRel) {
          // Continuation of previous insect line
          currentRel.rawInsect = `${currentRel.rawInsect} ${t}`.trim();
          Object.assign(currentRel, parsePart2InsectLine(currentRel.rawInsect));
        }
      }
      if (sec.key === 'plant' && p % 400 === 0) {
        console.log(`   ...Part II.1 page ${p}/${sec.end} (${part2Data.plant.length} records)`);
      }
    }
    console.log(`   ${sec.label}: ${part2Data[sec.key].length} association records.`);
  }

  // Enrich Part II rows with verified insect + host plant/animal Chinese names & taxonomy
  let part2EnrichedTotal = 0;
  for (const key of Object.keys(part2Data)) {
    for (const row of part2Data[key]) {
      const z = resolveInsectZh(row.scientificName);
      row.insectZhName = z.zhName;
      row.insectZhSource = z.zhSource;
      const afcdFamZh = csvFamilyZhMap.get((row.family || '').toLowerCase()) || '';
      const iFam = resolveRankZh('family', row.family, afcdFamZh);
      row.insectFamilyZh = iFam.zh;
      row.insectGenus = extractGenus(row.scientificName);
      const iGen = resolveRankZh('genus', row.insectGenus);
      row.insectGenusZh = iGen.zh;

      if (key !== 'stored') {
        const rawHostFamKey = extractPrimaryFamily(row.hostFamily).toLowerCase();
        const canonHostFamKey =
          hostZhCache.familyAliases[rawHostFamKey] || rawHostFamKey;
        const hGenus = extractGenus(row.hostName);
        row.hostGenus = hGenus;
        const hGenEntry = hGenus ? hostZhCache.genera[hGenus.toLowerCase()] : null;
        const rankGenHit = hGenus ? resolveRankZh('genus', hGenus) : { zh: '', source: '' };
        row.hostGenusZh = hGenEntry?.zh || rankGenHit.zh || '';

        const hFamEntry = canonHostFamKey ? hostZhCache.families[canonHostFamKey] : null;
        const hFamAfcd = csvFamilyZhMap.get(canonHostFamKey) || '';
        const hFamRank = resolveRankZh('family', canonHostFamKey, hFamAfcd);
        row.hostFamilyZh =
          hFamRank.zh || hFamEntry?.zh || hGenEntry?.familyZh || '';

        row.hostOrder = hFamEntry?.order || hGenEntry?.order || '';
        row.hostOrderZh = hFamEntry?.orderZh || hGenEntry?.orderZh || '';

        // Resolve host species Chinese name (for "Genus sp." / genus-only, use verified genus Chinese name e.g. Abrus sp. -> 相思子屬)
        const hostBin = extractCleanHostBinomial(row.hostName);
        const spHit = hostBin ? hostZhCache.species[hostBin] : null;
        const chordHostAfcd = hostBin
          ? chordata.find(
              (c) => normalizeBinomial(c.scientificName) === hostBin && c.zhName
            )
          : null;
        if (chordHostAfcd?.zhName) {
          row.hostZhName = chordHostAfcd.zhName;
          row.hostZhSource = 'AFCD data.gov.hk CSV';
        } else if (spHit?.zh) {
          row.hostZhName = spHit.zh;
          row.hostZhSource = spHit.source || 'Online verified';
        } else if (isGenusOnlyHost(row.hostName) && row.hostGenusZh) {
          row.hostZhName = row.hostGenusZh;
          row.hostZhSource =
            hGenEntry?.source || rankGenHit.source || 'Online verified';
        } else {
          row.hostZhName = '';
          row.hostZhSource = '';
        }
      } else {
        row.hostOrder = '';
        row.hostOrderZh = '';
        row.hostFamilyZh = '';
        row.hostGenus = '';
        row.hostGenusZh = '';
        row.hostZhName = '';
        row.hostZhSource = '';
      }
      if (z.zhName) part2EnrichedTotal++;
    }
  }
  console.log(`   Part II insect rows enriched with verified Chinese names: ${part2EnrichedTotal.toLocaleString()}`);

  // ---- REFERENCES (Pages 2626 - 2723) ----
  console.log('5) Parsing References (Pages 2626-2723)...');
  const references = [];
  let currentRef = null;
  for (let p = 2626; p <= doc.numPages; p++) {
    const lines = await extractPageLines(doc, p);
    for (const line of lines) {
      const t = line.text;
      if (!t || /^References$/i.test(t)) continue;
      if (line.x < 108) {
        currentRef = {
          index: references.length + 1,
          citation: t,
          pdfPage: p,
        };
        references.push(currentRef);
      } else if (currentRef) {
        if (currentRef.citation.endsWith('-')) {
          currentRef.citation = `${currentRef.citation.slice(0, -1)}${t}`;
        } else {
          currentRef.citation = `${currentRef.citation} ${t}`;
        }
      }
    }
  }
  console.log(`   References parsed: ${references.length} citations.`);

  // ---- WRITE 8 STANDARD UTF-8 CSV EXPORTS (LOCAL ONLY, GITIGNORED) ----
  console.log('6) Writing 8 standard UTF-8 CSV exports to local exports/...');
  const exportFiles = [
    {
      filename: 'afcd_biodiversity_chordata.csv',
      title: '漁護署香港生物多樣性名錄 — 脊索動物門（鳥類／兩棲／爬行／哺乳／淡水魚）',
      source: 'AFCD data.gov.hk Checklist of Biodiversity of Hong Kong',
      rowCount: chordata.length,
      content: toCsv(
        [
          'scientific_name',
          'common_name_en',
          'common_name_zh',
          'phylum',
          'phylum_zh',
          'class',
          'class_zh',
          'order',
          'order_zh',
          'family',
          'family_zh',
          'family_zh_source',
          'genus',
          'genus_zh',
          'genus_zh_source',
          'checklist_en',
          'checklist_zh',
          'source',
        ],
        chordata.map((r) => [
          r.scientificName,
          r.enName,
          r.zhName,
          r.phylum,
          r.phylumZh,
          r.className,
          r.classZh,
          r.order,
          r.orderZh,
          r.family,
          r.familyZh,
          r.familyZhSource || '',
          r.genus || '',
          r.genusZh || '',
          r.genusZhSource || '',
          r.checklistEn,
          r.checklistZh,
          r.source,
        ])
      ),
    },
    {
      filename: 'afcd_insects_2nd_ed_taxonomic_list.csv',
      title: '香港昆蟲名錄（第二版）Part I — 有效物種分類總表（含各分類層級與物種中文名）',
      source: '劉紹基 (2025)《香港昆蟲名錄 第二版》AFCD ISBN 978-988-70800-0-8 (P.53-979)',
      rowCount: insects.length,
      content: toCsv(
        [
          'scientific_name',
          'authority',
          'class',
          'class_zh',
          'order',
          'order_zh',
          'suborder',
          'suborder_zh',
          'superfamily',
          'superfamily_zh',
          'family',
          'family_zh',
          'family_zh_source',
          'subfamily',
          'subfamily_zh',
          'genus',
          'genus_zh',
          'genus_zh_source',
          'common_name_zh',
          'common_name_zh_source',
          'common_name_en',
          'synonyms_count',
          'pdf_page',
          'source',
        ],
        insects.map((r) => [
          r.scientificName,
          r.authority,
          r.className,
          r.classZh,
          r.order,
          r.orderZh,
          r.suborder,
          r.suborderZh || '',
          r.superfamily,
          r.superfamilyZh || '',
          r.family,
          r.familyZh,
          r.familyZhSource || '',
          r.subfamily,
          r.subfamilyZh || '',
          r.genus || '',
          r.genusZh || '',
          r.genusZhSource || '',
          r.zhName,
          r.zhSource,
          r.enName,
          r.synonyms.length,
          r.pdfPage,
          r.zhSource
            ? `AFCD Checklist of Insects 2nd Ed. (2025) + ${r.zhSource}`
            : 'AFCD Checklist of Insects 2nd Ed. (2025)',
        ])
      ),
    },
    {
      filename: 'afcd_insects_2nd_ed_synonyms.csv',
      title: '香港昆蟲名錄（第二版）Part I — 昆蟲異名對照表（Synonyms）',
      source: '劉紹基 (2025)《香港昆蟲名錄 第二版》AFCD (P.53-979)',
      rowCount: synonyms.length,
      content: toCsv(
        [
          'accepted_scientific_name',
          'synonym_text',
          'status_tag',
          'order',
          'family',
          'pdf_page',
        ],
        synonyms.map((r) => [
          r.acceptedScientificName,
          r.synonymText,
          r.statusTag,
          r.order,
          r.family,
          r.pdfPage,
        ])
      ),
    },
    {
      filename: 'afcd_insects_2nd_ed_part2_plant_hosts.csv',
      title: '香港昆蟲名錄（第二版）Part II.1 — 寄主植物與植食性昆蟲關聯表',
      source: '劉紹基 (2025)《香港昆蟲名錄 第二版》AFCD (P.980-2367)',
      rowCount: part2Data.plant.length,
      content: toCsv(
        [
          'host_scientific_name',
          'host_order',
          'host_order_zh',
          'host_family',
          'host_family_zh',
          'host_genus',
          'host_genus_zh',
          'host_common_name',
          'host_common_name_zh',
          'host_common_name_zh_source',
          'insect_order_code',
          'insect_family',
          'insect_family_zh',
          'insect_genus',
          'insect_genus_zh',
          'insect_scientific_name',
          'insect_authority',
          'insect_common_name',
          'insect_common_name_zh',
          'insect_common_name_zh_source',
          'pdf_page',
        ],
        part2Data.plant.map((r) => [
          r.hostName,
          r.hostOrder || '',
          r.hostOrderZh || '',
          r.hostFamily,
          r.hostFamilyZh || '',
          r.hostGenus || '',
          r.hostGenusZh || '',
          r.hostCommonName,
          r.hostZhName || '',
          r.hostZhSource || '',
          r.orderCode,
          r.family,
          r.insectFamilyZh || '',
          r.insectGenus || '',
          r.insectGenusZh || '',
          r.scientificName,
          r.authority,
          r.commonName,
          r.insectZhName || '',
          r.insectZhSource || '',
          r.pdfPage,
        ])
      ),
    },
    {
      filename: 'afcd_insects_2nd_ed_part2_stored_products.csv',
      title: '香港昆蟲名錄（第二版）Part II.2 — 倉儲物品與倉儲害蟲關聯表',
      source: '劉紹基 (2025)《香港昆蟲名錄 第二版》AFCD (P.2368-2410)',
      rowCount: part2Data.stored.length,
      content: toCsv(
        [
          'host_name',
          'host_detail',
          'insect_order_code',
          'insect_family',
          'insect_family_zh',
          'insect_genus',
          'insect_genus_zh',
          'insect_scientific_name',
          'insect_authority',
          'insect_common_name',
          'insect_common_name_zh',
          'insect_common_name_zh_source',
          'pdf_page',
        ],
        part2Data.stored.map((r) => [
          r.hostName,
          r.hostFamily || r.hostCommonName,
          r.orderCode,
          r.family,
          r.insectFamilyZh || '',
          r.insectGenus || '',
          r.insectGenusZh || '',
          r.scientificName,
          r.authority,
          r.commonName,
          r.insectZhName || '',
          r.insectZhSource || '',
          r.pdfPage,
        ])
      ),
    },
    {
      filename: 'afcd_insects_2nd_ed_part2_natural_enemies.csv',
      title: '香港昆蟲名錄（第二版）Part II.3 — 無脊椎動物天敵與共棲夥伴關聯表',
      source: '劉紹基 (2025)《香港昆蟲名錄 第二版》AFCD (P.2411-2589)',
      rowCount: part2Data.enemies.length,
      content: toCsv(
        [
          'host_scientific_name',
          'host_family',
          'host_family_zh',
          'host_genus',
          'host_genus_zh',
          'host_common_name',
          'host_common_name_zh',
          'insect_order_code',
          'insect_family',
          'insect_family_zh',
          'insect_genus',
          'insect_genus_zh',
          'insect_scientific_name',
          'insect_authority',
          'insect_common_name',
          'insect_common_name_zh',
          'insect_common_name_zh_source',
          'pdf_page',
        ],
        part2Data.enemies.map((r) => [
          r.hostName,
          r.hostFamily,
          r.hostFamilyZh || '',
          r.hostGenus || '',
          r.hostGenusZh || '',
          r.hostCommonName,
          r.hostZhName || '',
          r.orderCode,
          r.family,
          r.insectFamilyZh || '',
          r.insectGenus || '',
          r.insectGenusZh || '',
          r.scientificName,
          r.authority,
          r.commonName,
          r.insectZhName || '',
          r.insectZhSource || '',
          r.pdfPage,
        ])
      ),
    },
    {
      filename: 'afcd_insects_2nd_ed_part2_vertebrate_parasites.csv',
      title: '香港昆蟲名錄（第二版）Part II.4 — 脊椎動物寄生蟲與醫學／獸醫昆蟲關聯表',
      source: '劉紹基 (2025)《香港昆蟲名錄 第二版》AFCD (P.2590-2625)',
      rowCount: part2Data.vertebrates.length,
      content: toCsv(
        [
          'host_scientific_name',
          'host_family',
          'host_family_zh',
          'host_genus',
          'host_genus_zh',
          'host_common_name',
          'host_common_name_zh',
          'insect_order_code',
          'insect_family',
          'insect_family_zh',
          'insect_genus',
          'insect_genus_zh',
          'insect_scientific_name',
          'insect_authority',
          'insect_common_name',
          'insect_common_name_zh',
          'insect_common_name_zh_source',
          'pdf_page',
        ],
        part2Data.vertebrates.map((r) => [
          r.hostName,
          r.hostFamily,
          r.hostFamilyZh || '',
          r.hostGenus || '',
          r.hostGenusZh || '',
          r.hostCommonName,
          r.hostZhName || '',
          r.orderCode,
          r.family,
          r.insectFamilyZh || '',
          r.insectGenus || '',
          r.insectGenusZh || '',
          r.scientificName,
          r.authority,
          r.commonName,
          r.insectZhName || '',
          r.insectZhSource || '',
          r.pdfPage,
        ])
      ),
    },
    {
      filename: 'afcd_insects_2nd_ed_references.csv',
      title: '香港昆蟲名錄（第二版）References — 全冊參考文獻目錄',
      source: '劉紹基 (2025)《香港昆蟲名錄 第二版》AFCD (P.2626-2723)',
      rowCount: references.length,
      content: toCsv(
        ['ref_index', 'citation', 'pdf_page'],
        references.map((r) => [r.index, r.citation, r.pdfPage])
      ),
    },
  ];

  const exportManifest = [];
  for (const exp of exportFiles) {
    const outPath = path.join(exportsDir, exp.filename);
    await fs.writeFile(outPath, exp.content, 'utf8');
    const stat = await fs.stat(outPath);
    exportManifest.push({
      filename: exp.filename,
      title: exp.title,
      source: exp.source,
      rowCount: exp.rowCount,
      sizeBytes: stat.size,
      relativePath: `data/exports/${exp.filename}`,
    });
    console.log(
      `   CSV ${exp.filename}: ${exp.rowCount.toLocaleString()} rows (${(stat.size / 1024).toFixed(1)} KB)`
    );
  }

  // ---- BUILD TAXONOMIC TREE INDEX & COMPACT FRONTEND JSON SHARDS ----
  console.log('7) Building compact frontend JSON shards...');

  // Build hierarchical tree: Phylum -> Class -> Order -> Family
  const treeMap = new Map();
  function addToTree(phylum, phylumZh, cls, clsZh, order, orderZh, family, familyZh) {
    if (!treeMap.has(phylum)) {
      treeMap.set(phylum, {
        name: phylum,
        zh: phylumZh,
        count: 0,
        classes: new Map(),
      });
    }
    const pNode = treeMap.get(phylum);
    pNode.count++;
    if (!pNode.classes.has(cls)) {
      pNode.classes.set(cls, {
        name: cls,
        zh: clsZh,
        count: 0,
        orders: new Map(),
      });
    }
    const cNode = pNode.classes.get(cls);
    cNode.count++;
    if (!cNode.orders.has(order)) {
      cNode.orders.set(order, {
        name: order,
        zh: orderZh,
        count: 0,
        families: new Map(),
      });
    }
    const oNode = cNode.orders.get(order);
    oNode.count++;
    if (!oNode.families.has(family)) {
      oNode.families.set(family, {
        name: family,
        zh: familyZh,
        count: 0,
      });
    }
    oNode.families.get(family).count++;
  }

  for (const sp of chordata) {
    addToTree(
      sp.phylum,
      sp.phylumZh,
      sp.className,
      sp.classZh,
      sp.order,
      sp.orderZh,
      sp.family,
      sp.familyZh
    );
  }
  for (const sp of insects) {
    addToTree(
      'Arthropoda',
      '節肢動物門',
      sp.className,
      sp.classZh,
      sp.order,
      sp.orderZh,
      sp.family,
      sp.familyZh
    );
  }

  const taxonomyTree = [...treeMap.values()].map((p) => ({
    name: p.name,
    zh: p.zh,
    count: p.count,
    classes: [...p.classes.values()]
      .sort((a, b) => b.count - a.count)
      .map((c) => ({
        name: c.name,
        zh: c.zh,
        count: c.count,
        orders: [...c.orders.values()]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((o) => ({
            name: o.name,
            zh: o.zh,
            count: o.count,
            families: [...o.families.values()].sort((a, b) =>
              a.name.localeCompare(b.name)
            ),
          })),
      })),
  }));

  const zhSourceBreakdown = {};
  for (const sp of insects) {
    if (sp.zhSource) {
      zhSourceBreakdown[sp.zhSource] = (zhSourceBreakdown[sp.zhSource] || 0) + 1;
    }
  }
  console.log('   Part I Chinese name breakdown by verified source:', zhSourceBreakdown);

  const taxonomyIndex = {
    generatedAt: new Date().toISOString(),
    sources: {
      biodiversityCsv: {
        title: '漁農自然護理署《香港生物多樣性物種名錄》（data.gov.hk）',
        url: 'https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-checklist-of-biodiversity',
        csvUrl: 'https://www.afcd.gov.hk/data/Checklist_of_Biodiversity_in_Hong_Kong.csv',
        chordataCount: chordata.length,
        csvInsectEnrichedCount: zhSourceBreakdown['AFCD data.gov.hk CSV'] || 0,
      },
      insectsPdf: {
        title: '劉紹基（2025）。《香港昆蟲名錄 第二版》。漁農自然護理署',
        isbn: '978-988-70800-0-8',
        url: 'https://www.afcd.gov.hk/tc_chi/quarantine/qua_plants/files/Checklist_2nd_Edition.pdf',
        speciesCount: insects.length,
        synonymsCount: synonyms.length,
        zhEnrichedTotal: enrichedCount,
        zhSourceBreakdown,
        part2Counts: {
          plant: part2Data.plant.length,
          stored: part2Data.stored.length,
          enemies: part2Data.enemies.length,
          vertebrates: part2Data.vertebrates.length,
        },
        referencesCount: references.length,
      },
    },
    totalAnimaliaSpecies: chordata.length + insects.length,
    taxonomyTree,
  };

  // Compact tuple format for large arrays to keep frontend downloads tiny & fast
  // Chordata: [id, sci, en, zh, phylum, phylumZh, cls, clsZh, order, orderZh, family, familyZh, checklistEn, checklistZh, genus, genusZh]
  const chordataCompact = chordata.map((r) => [
    r.id,
    r.scientificName,
    r.enName,
    r.zhName,
    r.phylum,
    r.phylumZh,
    r.className,
    r.classZh,
    r.order,
    r.orderZh,
    r.family,
    r.familyZh,
    r.checklistEn,
    r.checklistZh,
    r.genus || '',
    r.genusZh || '',
  ]);

  // Insects: [id, sci, auth, cls, clsZh, order, orderZh, family, familyZh, subfamily, zh, en, page, synonyms, zhSource, subfamilyZh, genus, genusZh, suborder, suborderZh, superfamily, superfamilyZh]
  const insectsCompact = insects.map((r) => [
    r.id,
    r.scientificName,
    r.authority,
    r.className,
    r.classZh,
    r.order,
    r.orderZh,
    r.family,
    r.familyZh,
    r.subfamily,
    r.zhName,
    r.enName,
    r.pdfPage,
    r.synonyms,
    r.zhSource || '',
    r.subfamilyZh || '',
    r.genus || '',
    r.genusZh || '',
    r.suborder || '',
    r.suborderZh || '',
    r.superfamily || '',
    r.superfamilyZh || '',
  ]);

  // Part II compact tuples: [hostName, hostFamily, hostCommon, orderCode, insectFamily, insectSci, insectCommon, page, insectZhName, hostFamilyZh, insectFamilyZh, insectGenus, insectGenusZh, hostOrder, hostOrderZh, hostGenus, hostGenusZh, hostZhName]
  const compactHostRow = (r) => [
    r.hostName,
    r.hostFamily,
    r.hostCommonName,
    r.orderCode,
    r.family,
    r.scientificName,
    r.commonName,
    r.pdfPage,
    r.insectZhName || '',
    r.hostFamilyZh || '',
    r.insectFamilyZh || '',
    r.insectGenus || '',
    r.insectGenusZh || '',
    r.hostOrder || '',
    r.hostOrderZh || '',
    r.hostGenus || '',
    r.hostGenusZh || '',
    r.hostZhName || '',
  ];

  await fs.writeFile(
    path.join(args.outDir, 'taxonomy-index.json'),
    JSON.stringify(taxonomyIndex),
    'utf8'
  );
  await fs.writeFile(
    path.join(args.outDir, 'checklist-chordata.json'),
    JSON.stringify(chordataCompact),
    'utf8'
  );
  await fs.writeFile(
    path.join(args.outDir, 'checklist-insects.json'),
    JSON.stringify(insectsCompact),
    'utf8'
  );
  await fs.writeFile(
    path.join(args.outDir, 'insect-hosts-plant.json'),
    JSON.stringify(part2Data.plant.map(compactHostRow)),
    'utf8'
  );
  await fs.writeFile(
    path.join(args.outDir, 'insect-hosts-other.json'),
    JSON.stringify({
      stored: part2Data.stored.map(compactHostRow),
      enemies: part2Data.enemies.map(compactHostRow),
      vertebrates: part2Data.vertebrates.map(compactHostRow),
    }),
    'utf8'
  );
  await fs.writeFile(
    path.join(args.outDir, 'insect-references.json'),
    JSON.stringify(references.map((r) => [r.index, r.citation, r.pdfPage])),
    'utf8'
  );

  console.log('\nDONE! All 8 CSV exports and 6 frontend JSON shards generated cleanly.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
