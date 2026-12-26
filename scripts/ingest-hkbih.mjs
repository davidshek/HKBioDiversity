#!/usr/bin/env node
/**
 * HK BioAtlas — Official HKBIH (bih.gov.hk) Full 15-Group Species Ingestor
 *
 * Politely fetches all 15 official taxonomic groups from the Agriculture,
 * Fisheries and Conservation Department's Hong Kong Biodiversity Information Hub
 * (https://bih.gov.hk/), deduplicates against existing AFCD animal checklists,
 * and outputs:
 *   1) data-raw/vault-source/hkbih-species.json   (newly added multi-kingdom species tuples)
 *   2) data-raw/vault-source/hkbih-profiles.json  (all ~5,930 HKBIH official profiles)
 *   3) exports/hkbih_all_species.csv              (UTF-8 BOM local CSV, gitignored)
 *   4) exports/hkbih_new_additions.csv            (UTF-8 BOM local CSV, gitignored)
 *
 * Zero HKBIH images are copied or embedded; every record links directly to its
 * official HKBIH detail page and preserves original data provider attribution.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const VAULT_SOURCE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');
const CACHE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'hkbih-cache');
const EXPORTS_DIR = path.join(PROJECT_ROOT, 'exports');

const HKBIH_BASE = 'https://bih.gov.hk';
const API_BASE = `${HKBIH_BASE}/database/process.aspx`;
const CONCURRENCY = 8;
const REQUEST_DELAY_MS = 40;

const USER_AGENT =
  'HKBioAtlas-ResearchIngestor/2.7 (+https://github.com/davidshek/HKBioDiversity; educational non-commercial biodiversity reference)';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function decodeHtml(raw) {
  if (raw == null) return '';
  let s = String(raw);
  // Decode double-encoded entities safely (e.g. &amp;#39;)
  for (let i = 0; i < 2; i++) {
    s = s
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
        String.fromCodePoint(parseInt(hex, 16))
      )
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
      .replace(/&nbsp;/gi, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&');
  }
  // Strip any inline HTML formatting tags while preserving line breaks
  s = s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s;
}

function cleanText(raw) {
  const s = decodeHtml(raw);
  if (!s || s === '-' || s === 'N/A' || s === 'null') return '';
  return s;
}

function parseMonthsField(raw) {
  const s = cleanText(raw).replace(/^"+|"+$/g, '').trim();
  if (!s) return '';
  const nums = s
    .split(/[,;\s]+/)
    .map((n) => parseInt(n, 10))
    .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 12);
  if (nums.length === 0) return s;
  const uniq = Array.from(new Set(nums)).sort((a, b) => a - b);
  return uniq.map((m) => `${m}月`).join('、');
}

function normalizeSciKey(sci) {
  return String(sci || '')
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeBinomial(sci) {
  const norm = normalizeSciKey(sci);
  const parts = norm.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : norm;
}

function extractGenus(sci) {
  const first = String(sci || '').trim().split(/\s+/)[0] || '';
  return /^[A-Z][a-z-]+$/.test(first) ? first : '';
}

function isAffirmativeCode(val) {
  const v = cleanText(val);
  if (!v) return false;
  const lower = v.toLowerCase();
  return lower !== 'n' && lower !== 'no' && lower !== 'none' && lower !== '0';
}

async function fetchJsonWithRetry(url, retries = 4) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json, text/plain, */*',
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      const text = await res.text();
      if (!text.trim()) {
        throw new Error(`Empty response for ${url}`);
      }
      return JSON.parse(text);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await sleep(300 * Math.pow(2, attempt));
      }
    }
  }
  throw lastErr;
}

function mapCodeDesc(codeTable, tableKey, rawCode) {
  const code = cleanText(rawCode);
  if (!code) return '';
  if (code.toLowerCase() === 'no' || code.toLowerCase() === 'n') return '';
  const list = codeTable?.[tableKey];
  if (Array.isArray(list)) {
    const hit = list.find(
      (item) =>
        String(item.short_code || '').toLowerCase() === code.toLowerCase()
    );
    if (hit) {
      return `${hit.desc_tc || hit.desc_en} (${hit.short_code})`;
    }
  }
  return code;
}

/**
 * Derives clean Kingdom / Phylum / Class / Order taxonomy from HKBIH's own
 * fields (when present) and official taxon_group_id / sub_group / plant_type.
 */
function resolveTaxonomyForHkbihRecord(rec) {
  const gid = Number(rec.taxon_group_id);
  const searchType = cleanText(rec.search_type);
  const subGroupEn = cleanText(rec.sub_group_name_en);
  const subGroupZh = cleanText(rec.sub_group_name_tc);
  const plantTypeEn = cleanText(rec.plant_type_en);
  const plantTypeZh = cleanText(rec.plant_type_tc);

  let kingdom = 'Animalia';
  let kingdomZh = '動物界';
  let phylum = cleanText(rec.phylum_name_en);
  let phylumZh = cleanText(rec.phylum_name_tc);
  let className = cleanText(rec.class_name_en);
  let classZh = cleanText(rec.class_name_tc);
  let order = cleanText(rec.order_name_en);
  let orderZh = cleanText(rec.order_name_tc);

  if (searchType === 'Plant' || gid === 8) {
    kingdom = 'Plantae';
    kingdomZh = '植物界';
    const ptLower = plantTypeEn.toLowerCase();
    if (ptLower.includes('dicot')) {
      phylum = phylum || 'Tracheophyta';
      phylumZh = phylumZh || '維管植物門';
      className = className || 'Magnoliopsida';
      classZh = classZh || '雙子葉植物';
    } else if (ptLower.includes('monocot')) {
      phylum = phylum || 'Tracheophyta';
      phylumZh = phylumZh || '維管植物門';
      className = className || 'Liliopsida';
      classZh = classZh || '單子葉植物';
    } else if (ptLower.includes('gymnosperm')) {
      phylum = phylum || 'Tracheophyta';
      phylumZh = phylumZh || '維管植物門';
      className = className || 'Pinopsida';
      classZh = classZh || '裸子植物';
    } else if (ptLower.includes('fern') || ptLower.includes('pterid')) {
      phylum = phylum || 'Tracheophyta';
      phylumZh = phylumZh || '維管植物門';
      className = className || 'Polypodiopsida';
      classZh = classZh || '蕨類植物';
    } else if (ptLower.includes('bryophyte') || ptLower.includes('moss')) {
      phylum = phylum || 'Bryophyta';
      phylumZh = phylumZh || '苔蘚植物門';
      className = className || 'Bryopsida';
      classZh = classZh || '苔蘚植物';
    } else {
      phylum = phylum || 'Plantae';
      phylumZh = phylumZh || '植物門';
      className = className || plantTypeEn || 'Plantae';
      classZh = classZh || plantTypeZh || '其他植物';
    }
    order = order || plantTypeEn || 'Plantae';
    orderZh = orderZh || plantTypeZh || classZh;
  } else if (searchType === 'Algae' || gid === 10) {
    kingdom = 'Algae';
    kingdomZh = '海藻';
    phylum = phylum || 'Marine Algae';
    phylumZh = phylumZh || '海藻類';
    className = className || subGroupEn || 'Seaweeds';
    classZh = classZh || subGroupZh || '海藻';
    order = order || subGroupEn || 'Seaweeds';
    orderZh = orderZh || subGroupZh || '海藻';
  } else if (searchType === 'Fungi' || gid === 12) {
    kingdom = 'Fungi';
    kingdomZh = '真菌界';
    phylum = phylum || 'Fungi';
    phylumZh = phylumZh || '真菌門';
    className = className || subGroupEn || 'Macrofungi';
    classZh = classZh || subGroupZh || '真菌';
    order = order || subGroupEn || 'Fungi';
    orderZh = orderZh || subGroupZh || '真菌';
  } else {
    // Animalia groups
    kingdom = 'Animalia';
    kingdomZh = '動物界';
    switch (gid) {
      case 1:
        phylum = phylum || 'Chordata';
        phylumZh = phylumZh || '脊索動物門';
        className = className || 'Amphibia';
        classZh = classZh || '兩棲綱';
        order = order || 'Anura';
        orderZh = orderZh || '無尾目';
        break;
      case 2:
        phylum = phylum || 'Chordata';
        phylumZh = phylumZh || '脊索動物門';
        className = className || 'Aves';
        classZh = classZh || '鳥綱';
        order = order || 'Aves (HKBIH)';
        orderZh = orderZh || '鳥類';
        break;
      case 3:
        phylum = phylum || 'Cnidaria';
        phylumZh = phylumZh || '刺胞動物門';
        className = className || 'Anthozoa';
        classZh = classZh || '珊瑚綱';
        order = order || subGroupEn || 'Scleractinia';
        orderZh = orderZh || subGroupZh || '珊瑚';
        break;
      case 4:
        phylum = phylum || 'Chordata';
        phylumZh = phylumZh || '脊索動物門';
        className = className || 'Actinopterygii';
        classZh = classZh || '輻鰭魚綱';
        order = order || subGroupEn || 'Marine Fish';
        orderZh = orderZh || subGroupZh || '魚類';
        break;
      case 5:
        phylum = phylum || 'Arthropoda';
        phylumZh = phylumZh || '節肢動物門';
        className = className || 'Insecta';
        classZh = classZh || '昆蟲綱';
        order = order || 'Coleoptera';
        orderZh = orderZh || '鞘翅目';
        break;
      case 6:
        phylum = phylum || 'Marine Invertebrates';
        phylumZh = phylumZh || '海洋無脊椎動物';
        className = className || 'Intertidal Invertebrates';
        classZh = classZh || '潮間帶無脊椎動物';
        order = order || subGroupEn || 'Intertidal Invertebrates';
        orderZh = orderZh || subGroupZh || '潮間帶無脊椎動物';
        break;
      case 7:
        phylum = phylum || 'Chordata';
        phylumZh = phylumZh || '脊索動物門';
        className = className || 'Mammalia';
        classZh = classZh || '獸綱';
        order = order || 'Mammalia (HKBIH)';
        orderZh = orderZh || '哺乳類';
        break;
      case 9:
        phylum = phylum || 'Chordata';
        phylumZh = phylumZh || '脊索動物門';
        className = className || 'Reptilia';
        classZh = classZh || '爬行綱';
        order = order || 'Squamata';
        orderZh = orderZh || '有鱗目';
        break;
      case 11:
        phylum = phylum || 'Marine Invertebrates';
        phylumZh = phylumZh || '海洋無脊椎動物';
        className = className || 'Benthic Invertebrates';
        classZh = classZh || '海洋底棲無脊椎動物';
        order = order || subGroupEn || 'Benthic Invertebrates';
        orderZh = orderZh || subGroupZh || '海洋底棲無脊椎動物';
        break;
      case 17:
        phylum = phylum || 'Arthropoda';
        phylumZh = phylumZh || '節肢動物門';
        className = className || 'Arachnida';
        classZh = classZh || '蛛形綱';
        order = order || 'Araneae';
        orderZh = orderZh || '蜘蛛目';
        break;
      case 18:
        phylum = phylum || 'Arthropoda';
        phylumZh = phylumZh || '節肢動物門';
        className = className || 'Insecta';
        classZh = classZh || '昆蟲綱';
        order = order || 'Lepidoptera';
        orderZh = orderZh || '鱗翅目';
        break;
      case 19:
        phylum = phylum || 'Arthropoda';
        phylumZh = phylumZh || '節肢動物門';
        className = className || 'Insecta';
        classZh = classZh || '昆蟲綱';
        order = order || 'Odonata';
        orderZh = orderZh || '蜻蛉目';
        break;
      default:
        phylum = phylum || 'Animalia';
        phylumZh = phylumZh || '動物門';
        className = className || cleanText(rec.group_name_en) || 'Other';
        classZh = classZh || cleanText(rec.group_name_tc) || '其他動物';
        order = order || className;
        orderZh = orderZh || classZh;
    }
  }

  return {
    kingdom,
    kingdomZh,
    phylum,
    phylumZh,
    className,
    classZh,
    order,
    orderZh,
  };
}

function csvEscape(v) {
  const s = v == null ? '' : String(v);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toUtf8BomCsv(headers, rows) {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

async function main() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.mkdir(VAULT_SOURCE_DIR, { recursive: true });
  await fs.mkdir(EXPORTS_DIR, { recursive: true });

  console.log('1) Fetching HKBIH taxon groups & code tables...');
  const [groups, codeTable] = await Promise.all([
    fetchJsonWithRetry(`${API_BASE}?action=list_taxon_group`),
    fetchJsonWithRetry(`${API_BASE}?action=list_code_table`),
  ]);

  console.log(`   Found ${groups.length} official HKBIH taxon groups.`);

  // 2) Fetch all species summaries via paginated list_species
  const listCachePath = path.join(CACHE_DIR, 'list-species-all.json');
  let allListRecords = null;
  try {
    const cached = JSON.parse(await fs.readFile(listCachePath, 'utf8'));
    if (Array.isArray(cached) && cached.length > 5000) {
      allListRecords = cached;
      console.log(`   Loaded ${cached.length} cached list records.`);
    }
  } catch {
    // fetch fresh
  }

  if (!allListRecords) {
    allListRecords = [];
    for (const grp of groups) {
      const gid = grp.taxon_group_id;
      const pageSize = 20;
      let page = 1;
      let groupCollected = 0;
      while (true) {
        const data = await fetchJsonWithRetry(
          `${API_BASE}?action=list_species&taxon_group_id=${gid}&page=${page}&page_size=${pageSize}`
        );
        const recs = Array.isArray(data.records) ? data.records : [];
        const total = Number(data.record_count || 0);
        for (const r of recs) {
          allListRecords.push({
            ...r,
            search_type: grp.search_type,
          });
        }
        groupCollected += recs.length;
        if (recs.length === 0 || groupCollected >= total) {
          break;
        }
        page++;
        await sleep(30);
      }
      console.log(
        `   [Group ${String(gid).padStart(2, ' ')}] ${grp.name_tc} (${grp.name_en}): ${groupCollected} records`
      );
    }
    await fs.writeFile(listCachePath, JSON.stringify(allListRecords), 'utf8');
  }

  // Deduplicate list records by species_id
  const bySpeciesId = new Map();
  for (const r of allListRecords) {
    if (r && r.species_id != null && !bySpeciesId.has(r.species_id)) {
      bySpeciesId.set(r.species_id, r);
    }
  }
  const uniqueIds = Array.from(bySpeciesId.keys());
  console.log(`2) Fetching detailed HKBIH records for ${uniqueIds.length} unique species...`);

  // Load checkpoint cache for get_species details
  const detailCachePath = path.join(CACHE_DIR, 'species-details.json');
  let detailCache = {};
  try {
    detailCache = JSON.parse(await fs.readFile(detailCachePath, 'utf8'));
  } catch {
    detailCache = {};
  }

  const missingIds = uniqueIds.filter((id) => !detailCache[String(id)]);
  console.log(
    `   Cached: ${uniqueIds.length - missingIds.length}, To fetch: ${missingIds.length}`
  );

  let fetchedNow = 0;
  let failedIds = [];
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= missingIds.length) break;
      const id = missingIds[idx];
      try {
        const detail = await fetchJsonWithRetry(
          `${API_BASE}?action=get_species&id=${id}`
        );
        if (detail && detail.species_id) {
          detailCache[String(id)] = detail;
        } else {
          // Fallback to list record if detail empty
          detailCache[String(id)] = bySpeciesId.get(id);
        }
      } catch (err) {
        failedIds.push(id);
        detailCache[String(id)] = bySpeciesId.get(id);
      }
      fetchedNow++;
      if (fetchedNow % 250 === 0 || fetchedNow === missingIds.length) {
        console.log(
          `   Progress: ${fetchedNow} / ${missingIds.length} (failed: ${failedIds.length})`
        );
        await fs.writeFile(detailCachePath, JSON.stringify(detailCache), 'utf8');
      }
      await sleep(REQUEST_DELAY_MS);
    }
  }

  if (missingIds.length > 0) {
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    await fs.writeFile(detailCachePath, JSON.stringify(detailCache), 'utf8');
  }

  console.log(
    `3) Loading existing AFCD animal checklists to deduplicate and compute additions...`
  );
  const existingChordata = JSON.parse(
    await fs.readFile(path.join(VAULT_SOURCE_DIR, 'checklist-chordata.json'), 'utf8')
  );
  const existingInsects = JSON.parse(
    await fs.readFile(path.join(VAULT_SOURCE_DIR, 'checklist-insects.json'), 'utf8')
  );

  const existingExact = new Set();
  const existingBinomial = new Set();
  for (const row of existingChordata) {
    const sci = row[1];
    existingExact.add(normalizeSciKey(sci));
    existingBinomial.add(normalizeBinomial(sci));
  }
  for (const row of existingInsects) {
    const sci = row[1];
    existingExact.add(normalizeSciKey(sci));
    existingBinomial.add(normalizeBinomial(sci));
  }

  const addedTuples = [];
  const profilesById = {};
  const profileIdBySci = {};
  const allCsvRows = [];
  const addedCsvRows = [];
  const groupStats = {};
  const kingdomCounts = { Animalia: 0, Plantae: 0, Algae: 0, Fungi: 0 };

  let matchedExistingCount = 0;
  const seenAddedSci = new Set();

  for (const id of uniqueIds) {
    const listRec = bySpeciesId.get(id);
    const det = detailCache[String(id)] || listRec;
    const merged = { ...listRec, ...det };

    const sciClean =
      cleanText(merged.scientific_name_without_authority) ||
      cleanText(merged.scientific_name);
    if (!sciClean) continue;

    const authority = cleanText(merged.authority_sp);
    const zhName = cleanText(merged.chinese_name_tc);
    const aliasZh = cleanText(merged.alias_chinese_name_tc);
    const enName = cleanText(merged.common_name);
    const aliasEn = cleanText(merged.alias_common_name);
    const family = cleanText(merged.family_name_en);
    const familyZh = cleanText(merged.family_name_tc);
    const genus = cleanText(merged.genus_name_en) || extractGenus(sciClean);
    const genusZh = cleanText(merged.genus_name_tc);
    const gid = Number(merged.taxon_group_id);
    const groupZh = cleanText(merged.group_name_tc);
    const groupEn = cleanText(merged.group_name_en);
    const subGroupZh = cleanText(merged.sub_group_name_tc);
    const plantTypeZh = cleanText(merged.plant_type_tc);
    const synonyms = cleanText(
      merged.synonym_without_authority || merged.synonym
    );

    const tax = resolveTaxonomyForHkbihRecord(merged);
    const sourceUrl = `${HKBIH_BASE}/tc/species-database/species-information/index.html?id=${id}`;

    const cap170 = isAffirmativeCode(merged.cap_170);
    const cap586 = isAffirmativeCode(merged.cap_586);
    const cap96 = isAffirmativeCode(merged.cap_96);
    const hasCap = cap170 || cap586 || cap96;

    const nativeCode = cleanText(merged.native);
    const nativeLabel =
      nativeCode.toUpperCase() === 'Y'
        ? '原生'
        : nativeCode.toUpperCase() === 'N'
          ? '外來／栽培'
          : nativeCode;

    const endemicCode = cleanText(merged.endemic);
    const endemicLabel =
      endemicCode.toUpperCase() === 'Y' ? '香港特有種' : isAffirmativeCode(endemicCode) ? endemicCode : '';

    const invasiveCode = cleanText(merged.invasive);
    const invasiveLabel =
      invasiveCode.toUpperCase() === 'Y' ? '外來入侵種' : isAffirmativeCode(invasiveCode) ? invasiveCode : '';

    const floweringPeriod = parseMonthsField(merged.flowering_period);
    const fruitingPeriod = parseMonthsField(merged.fruiting_period);

    const iucnRedList = mapCodeDesc(codeTable, 'iucn_red_list', merged.iucn_red_list);
    const hkRedList = mapCodeDesc(codeTable, 'hk_red_list', merged.hk_red_list);
    const fellowes2002 = cleanText(merged.fellowes_2002);
    const chinaVertebratesRedList = mapCodeDesc(
      codeTable,
      'red_list_of_china_vertebrates',
      merged.red_list_of_china_vertebrates
    );
    const rarePreciousPlant = mapCodeDesc(
      codeTable,
      'rare_precious_plant',
      merged.rare_precious_plant
    );
    const chinaPlantRedBook = mapCodeDesc(
      codeTable,
      'china_plant_red_data_book',
      merged.china_plant_red_data_book
    );
    const cites = cleanText(merged.cites);
    const descriptionTc = cleanText(merged.description_tc);
    const descriptionEn = cleanText(merged.description_en);
    const descriptionUrl = cleanText(merged.description_url);
    const habitatTc = cleanText(merged.habitat_tc);
    const localDistributionTc = cleanText(merged.local_distribution_tc);
    const globalDistributionTc = cleanText(merged.global_distribution_tc);
    const remarkTc = cleanText(merged.remark_tc);
    const dataProviderTc =
      cleanText(merged.data_provider_tc) || cleanText(merged.data_provider_en);
    const dataOwnerTc =
      cleanText(merged.data_owner_tc) || cleanText(merged.data_owner_en);

    // Compact profile object (omit empty fields to minimize encrypted vault size)
    const profile = {
      id,
      u: sourceUrl,
      g: gid,
      gz: groupZh,
    };
    if (subGroupZh) profile.sg = subGroupZh;
    if (plantTypeZh) profile.pt = plantTypeZh;
    if (aliasZh) profile.az = aliasZh;
    if (aliasEn) profile.ae = aliasEn;
    if (synonyms) profile.syn = synonyms;
    if (nativeLabel) profile.nat = nativeLabel;
    if (endemicLabel) profile.end = endemicLabel;
    if (invasiveLabel) profile.inv = invasiveLabel;
    if (cap170) profile.c170 = 1;
    if (cap586) profile.c586 = 1;
    if (cap96) profile.c96 = 1;
    if (iucnRedList) profile.iucn = iucnRedList;
    if (hkRedList) profile.hkr = hkRedList;
    if (fellowes2002) profile.fel = fellowes2002;
    if (chinaVertebratesRedList) profile.cvr = chinaVertebratesRedList;
    if (rarePreciousPlant) profile.rpp = rarePreciousPlant;
    if (chinaPlantRedBook) profile.cpr = chinaPlantRedBook;
    if (cites && cites.toLowerCase() !== 'n' && cites.toLowerCase() !== 'no') {
      profile.cit = cites;
    }
    if (floweringPeriod) profile.fl = floweringPeriod;
    if (fruitingPeriod) profile.fr = fruitingPeriod;
    if (descriptionTc) profile.dt = descriptionTc;
    if (descriptionEn) profile.de = descriptionEn;
    if (descriptionUrl) profile.du = descriptionUrl;
    if (habitatTc) profile.ht = habitatTc;
    if (localDistributionTc) profile.ld = localDistributionTc;
    if (globalDistributionTc) profile.gd = globalDistributionTc;
    if (remarkTc) profile.rm = remarkTc;
    if (dataProviderTc) profile.dp = dataProviderTc;
    if (dataOwnerTc) profile.do = dataOwnerTc;

    profilesById[String(id)] = profile;

    const exactKey = normalizeSciKey(sciClean);
    const binKey = normalizeBinomial(sciClean);
    if (!profileIdBySci[exactKey]) profileIdBySci[exactKey] = id;
    if (!profileIdBySci[binKey]) profileIdBySci[binKey] = id;

    // Check if species already exists in AFCD Animalia checklists
    const isExistingAnimal =
      tax.kingdom === 'Animalia' &&
      (existingExact.has(exactKey) || existingBinomial.has(binKey));

    if (!groupStats[gid]) {
      groupStats[gid] = {
        groupId: gid,
        groupZh,
        groupEn,
        kingdom: tax.kingdom,
        total: 0,
        matchedExisting: 0,
        added: 0,
      };
    }
    groupStats[gid].total++;

    const csvRow = {
      hkbih_species_id: id,
      taxon_group_id: gid,
      group_zh: groupZh,
      group_en: groupEn,
      subgroup_zh: subGroupZh,
      kingdom: tax.kingdom,
      kingdom_zh: tax.kingdomZh,
      phylum: tax.phylum,
      phylum_zh: tax.phylumZh,
      class: tax.className,
      class_zh: tax.classZh,
      order: tax.order,
      order_zh: tax.orderZh,
      family,
      family_zh: familyZh,
      genus,
      genus_zh: genusZh,
      scientific_name: sciClean,
      authority,
      zh_name: zhName,
      alias_zh: aliasZh,
      en_name: enName,
      plant_type_zh: plantTypeZh,
      native: nativeLabel,
      endemic: endemicLabel,
      invasive: invasiveLabel,
      cap_170: cap170 ? 'Y' : '',
      cap_586: cap586 ? 'Y' : '',
      cap_96: cap96 ? 'Y' : '',
      iucn_red_list: iucnRedList,
      hk_red_list: hkRedList,
      fellowes_2002: fellowes2002,
      china_vertebrates_red_list: chinaVertebratesRedList,
      rare_precious_plant: rarePreciousPlant,
      china_plant_red_book: chinaPlantRedBook,
      cites: profile.cit || '',
      flowering_period: floweringPeriod,
      fruiting_period: fruitingPeriod,
      habitat_tc: habitatTc,
      local_distribution_tc: localDistributionTc,
      description_tc: descriptionTc,
      data_provider_tc: dataProviderTc,
      source_url: sourceUrl,
      status_in_app: isExistingAnimal ? 'matched_existing_enriched' : 'newly_added',
    };
    allCsvRows.push(csvRow);

    if (isExistingAnimal) {
      matchedExistingCount++;
      groupStats[gid].matchedExisting++;
    } else if (!seenAddedSci.has(exactKey)) {
      seenAddedSci.add(exactKey);
      groupStats[gid].added++;
      kingdomCounts[tax.kingdom] = (kingdomCounts[tax.kingdom] || 0) + 1;
      addedCsvRows.push(csvRow);

      // Compact tuple for vault-hkbih-species.enc.json:
      // [0:id, 1:sci, 2:auth, 3:zh, 4:en, 5:kingdom, 6:kingdomZh, 7:phylum, 8:phylumZh,
      //  9:class, 10:classZh, 11:order, 12:orderZh, 13:family, 14:familyZh, 15:genus, 16:genusZh,
      //  17:hkbihId, 18:groupId, 19:groupZh, 20:subGroupZh, 21:plantTypeZh, 22:nativeLabel, 23:hasCap(0|1)]
      addedTuples.push([
        `hkbih-${id}`,
        sciClean,
        authority,
        zhName,
        enName,
        tax.kingdom,
        tax.kingdomZh,
        tax.phylum,
        tax.phylumZh,
        tax.className,
        tax.classZh,
        tax.order,
        tax.orderZh,
        family,
        familyZh,
        genus,
        genusZh,
        id,
        gid,
        groupZh,
        subGroupZh,
        plantTypeZh,
        nativeLabel,
        hasCap ? 1 : 0,
      ]);
    }
  }

  const generatedAt = new Date().toISOString();
  const speciesVaultPayload = {
    generatedAt,
    sourceTitle: '漁農自然護理署 香港生物多樣性資訊站（HKBIH）',
    sourceSiteUrl: 'https://bih.gov.hk/tc/species-database/index.html',
    totalHkbihSpecies: uniqueIds.length,
    matchedExistingCount,
    addedSpeciesCount: addedTuples.length,
    kingdomAddedCounts: kingdomCounts,
    groupStats: Object.values(groupStats).sort((a, b) => a.groupId - b.groupId),
    species: addedTuples,
  };

  const profilesVaultPayload = {
    generatedAt,
    sourceTitle: '漁農自然護理署 香港生物多樣性資訊站（HKBIH）',
    sourceSiteUrl: 'https://bih.gov.hk/tc/species-database/index.html',
    copyright: '© 香港特別行政區政府 漁農自然護理署（HKBIH · bih.gov.hk）',
    totalProfiles: Object.keys(profilesById).length,
    byId: profilesById,
    bySci: profileIdBySci,
  };

  await fs.writeFile(
    path.join(VAULT_SOURCE_DIR, 'hkbih-species.json'),
    JSON.stringify(speciesVaultPayload),
    'utf8'
  );
  await fs.writeFile(
    path.join(VAULT_SOURCE_DIR, 'hkbih-profiles.json'),
    JSON.stringify(profilesVaultPayload),
    'utf8'
  );

  const csvHeaders = Object.keys(allCsvRows[0] || {});
  await fs.writeFile(
    path.join(EXPORTS_DIR, 'hkbih_all_species.csv'),
    toUtf8BomCsv(csvHeaders, allCsvRows),
    'utf8'
  );
  await fs.writeFile(
    path.join(EXPORTS_DIR, 'hkbih_new_additions.csv'),
    toUtf8BomCsv(csvHeaders, addedCsvRows),
    'utf8'
  );

  console.log('\n=== HKBIH INGESTION SUMMARY ===');
  console.log(`Total HKBIH unique species fetched : ${uniqueIds.length}`);
  console.log(`Matched existing AFCD animalia     : ${matchedExistingCount}`);
  console.log(`Newly added species to app catalog : ${addedTuples.length}`);
  console.log(`Added by Kingdom                   :`, kingdomCounts);
  for (const st of speciesVaultPayload.groupStats) {
    console.log(
      `  [Group ${String(st.groupId).padStart(2, ' ')}] ${st.groupZh} (${st.kingdom}): total=${st.total}, matched=${st.matchedExisting}, added=${st.added}`
    );
  }
  console.log('Outputs written to data-raw/vault-source/ and exports/ (gitignored).');
}

main().catch((err) => {
  console.error('HKBIH ingestion failed:', err);
  process.exit(1);
});
