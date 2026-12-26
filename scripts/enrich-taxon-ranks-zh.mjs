/**
 * Multi-Source Authoritative Taxonomic Rank Chinese Name Enricher for HK BioAtlas v2.2.0
 *
 * Enriches Traditional Chinese names (Hong Kong standard) with explicit provenance for:
 *   - suborder (亞目)
 *   - superfamily (總科)
 *   - family (科: Chordata, Insects, and Part II Plant/Host families)
 *   - subfamily (亞科)
 *   - genus (屬: Chordata + Insects)
 *
 * Authoritative lookup hierarchy (strict zero-fabrication; unverified ranks remain blank):
 *   1. AFCD data.gov.hk CSV (preserved at highest priority during checklist build)
 *   2. iNaturalist API v1 (/v1/taxa, locale=zh-HK -> zh-TW)
 *   3. Chinese Wikipedia Action API (zh.wikipedia.org, inprop=varianttitles -> zh-hk, 50/batch)
 *   4. iNaturalist API v1 (/v1/taxa, locale=zh-CN -> OpenCC cn->hk, tagged "iNaturalist (zh-CN→繁)")
 *   5. Targeted iNaturalist /v1/taxa lookup for remaining high-priority higher ranks & Chordata genera
 *
 * Uses strictly relative paths from project root (zero hardcoded local paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const DATA_DIR = path.join(PROJECT_ROOT, 'public', 'data');
const EXPORTS_DIR = path.join(PROJECT_ROOT, 'exports');
const OUT_PATH = path.join(PROJECT_ROOT, 'data-raw', 'taxon_ranks_zh_lookup.json');

const cnToHk = OpenCC.Converter({ from: 'cn', to: 'hk' });
const CJK_RE = /[\u4e00-\u9fff]/;
const INVALID_TITLE_RE = /(列表|名錄|分類|消歧義|維基|模式種|未分類)/;

const RANK_SUFFIX_VALIDATORS = {
  suborder: /(亞目|下目|目|總目|次目|類)$/,
  superfamily: /(總科|超科)$/,
  family: /(?<!總|超|亞)科$/,
  subfamily: /(亞科|總族|族)$/,
  genus: /(屬|亞屬)$/,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cleanZhTitle(raw) {
  return String(raw || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/\s*（[^）]*）\s*$/g, '')
    .trim();
}

function isValidZhText(raw) {
  const s = cleanZhTitle(raw);
  if (!s || !CJK_RE.test(s)) return false;
  if (s.length > 26) return false;
  if (INVALID_TITLE_RE.test(s)) return false;
  if (/^[A-Za-z0-9\s.-]+$/.test(s)) return false;
  return true;
}

function isValidWikiRankTitle(rank, raw) {
  const s = cleanZhTitle(raw);
  if (!isValidZhText(s)) return false;
  const re = RANK_SUFFIX_VALIDATORS[rank];
  return re ? re.test(s) : true;
}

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

function extractGenus(scientificName) {
  const cleaned = String(scientificName || '').trim();
  const first = cleaned.split(/\s+/)[0] || '';
  return /^[A-Z][a-z-]+$/.test(first) ? first : '';
}

function extractPrimaryFamilyName(rawFamily) {
  const s = String(rawFamily || '').trim();
  if (!s) return '';
  // e.g. "Fabaceae - Caesalpinoideae" -> "Fabaceae"
  const primary = s.split(/\s*[-–/:,(]\s*/)[0].trim();
  return /^[A-Z][a-z]+$/.test(primary) ? primary : '';
}

async function fetchJsonWithRetry(url, attempt = 1) {
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'HKBioAtlas-RankZhEnricher/2.2 (https://github.com/davidshek/HKBioDiversity)',
    },
  });
  if (res.status === 429 || res.status >= 500) {
    if (attempt <= 4) {
      const waitMs = attempt * 3500;
      console.warn(`   HTTP ${res.status} — backing off ${waitMs}ms...`);
      await sleep(waitMs);
      return fetchJsonWithRetry(url, attempt + 1);
    }
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function collectTargets() {
  const targets = {
    suborder: new Set(),
    superfamily: new Set(),
    family: new Set(),
    subfamily: new Set(),
    genus: new Set(),
  };
  const chordataGenera = new Set();
  const afcdKnownFamilies = new Set();

  // 1. Read Chordata CSV (or JSON fallback)
  try {
    const chordCsv = parseCsvText(
      await fs.readFile(path.join(EXPORTS_DIR, 'afcd_biodiversity_chordata.csv'), 'utf8')
    );
    for (const r of chordCsv) {
      if (r.family) {
        targets.family.add(r.family);
        if (r.family_zh) afcdKnownFamilies.add(r.family.toLowerCase());
      }
      const g = extractGenus(r.scientific_name);
      if (g) {
        targets.genus.add(g);
        chordataGenera.add(g);
      }
    }
  } catch {
    const chordJson = JSON.parse(
      await fs.readFile(path.join(DATA_DIR, 'checklist-chordata.json'), 'utf8')
    );
    for (const r of chordJson) {
      if (r[10]) {
        targets.family.add(r[10]);
        if (r[11]) afcdKnownFamilies.add(r[10].toLowerCase());
      }
      const g = extractGenus(r[1]);
      if (g) {
        targets.genus.add(g);
        chordataGenera.add(g);
      }
    }
  }

  // 2. Read Insects Part I CSV (includes suborder & superfamily)
  try {
    const insCsv = parseCsvText(
      await fs.readFile(
        path.join(EXPORTS_DIR, 'afcd_insects_2nd_ed_taxonomic_list.csv'),
        'utf8'
      )
    );
    for (const r of insCsv) {
      if (r.suborder && /^[A-Z][a-z]+$/.test(r.suborder)) targets.suborder.add(r.suborder);
      if (r.superfamily && /^[A-Z][a-z]+$/.test(r.superfamily))
        targets.superfamily.add(r.superfamily);
      if (r.family && /^[A-Z][a-z]+$/.test(r.family)) targets.family.add(r.family);
      if (r.subfamily && /^[A-Z][a-z]+$/.test(r.subfamily))
        targets.subfamily.add(r.subfamily);
      const g = extractGenus(r.scientific_name);
      if (g) targets.genus.add(g);
    }
  } catch {
    const insJson = JSON.parse(
      await fs.readFile(path.join(DATA_DIR, 'checklist-insects.json'), 'utf8')
    );
    for (const r of insJson) {
      if (r[7] && /^[A-Z][a-z]+$/.test(r[7])) targets.family.add(r[7]);
      if (r[9] && /^[A-Z][a-z]+$/.test(r[9])) targets.subfamily.add(r[9]);
      const g = extractGenus(r[1]);
      if (g) targets.genus.add(g);
    }
  }

  // 3. Read Part II host relations for host families & Part II insect families/genera
  const plantHosts = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'insect-hosts-plant.json'), 'utf8')
  );
  const otherHosts = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'insect-hosts-other.json'), 'utf8')
  );
  const allPart2 = [
    ...plantHosts,
    ...otherHosts.stored,
    ...otherHosts.enemies,
    ...otherHosts.vertebrates,
  ];
  for (const r of allPart2) {
    const hf = extractPrimaryFamilyName(r[1]);
    if (hf) targets.family.add(hf);
    const ifam = extractPrimaryFamilyName(r[4]);
    if (ifam) targets.family.add(ifam);
    const ig = extractGenus(r[5]);
    if (ig) targets.genus.add(ig);
  }

  return { targets, chordataGenera, afcdKnownFamilies };
}

/**
 * Bulk-fetch iNaturalist taxa for a clade + rank + locale.
 */
async function fetchINatBulkRank(taxonId, rank, locale, maxPages, label) {
  const map = new Map();
  for (let page = 1; page <= maxPages; page++) {
    const url = `https://api.inaturalist.org/v1/taxa?taxon_id=${taxonId}&rank=${rank}&locale=${locale}&per_page=200&page=${page}`;
    let data;
    try {
      data = await fetchJsonWithRetry(url);
    } catch (err) {
      console.warn(`   Skipping iNat ${label} ${rank} (${locale}) p.${page}: ${err.message}`);
      break;
    }
    const results = data.results || [];
    if (results.length === 0) break;

    for (const t of results) {
      if (!t?.name || !t?.preferred_common_name) continue;
      if (!isValidZhText(t.preferred_common_name)) continue;
      const key = t.name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, cleanZhTitle(t.preferred_common_name));
      }
    }

    if (results.length < 200 || page * 200 >= (data.total_results || 0)) break;
    await sleep(650);
  }
  console.log(`   iNat ${label} [${rank}] (${locale}): ${map.size} Chinese taxa`);
  return map;
}

/**
 * Batch-query zh.wikipedia.org (50 titles/call) using inprop=varianttitles for native zh-hk titles.
 */
async function fetchWikipediaRankBatch(rank, unmatchedNames) {
  const found = new Map();
  const list = [...unmatchedNames].filter((n) => /^[A-Z][a-z-]+$/.test(n));
  const BATCH_SIZE = 50;
  console.log(
    `   Wikipedia zh-hk [${rank}]: querying ${list.length} names (${Math.ceil(list.length / BATCH_SIZE)} batches)...`
  );

  for (let i = 0; i < list.length; i += BATCH_SIZE) {
    const batch = list.slice(i, i + BATCH_SIZE);
    const titlesParam = batch.join('|');
    const url = `https://zh.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=info|pageprops&inprop=varianttitles&titles=${encodeURIComponent(titlesParam)}`;

    try {
      const data = await fetchJsonWithRetry(url);
      const q = data.query || {};

      const normMap = new Map();
      for (const n of q.normalized || []) normMap.set(n.from, n.to);
      const redirMap = new Map();
      for (const r of q.redirects || []) redirMap.set(r.from, r.to);

      const validPages = new Map();
      for (const p of Object.values(q.pages || {})) {
        if ('missing' in p || 'invalid' in p) continue;
        if (p.pageprops && 'disambiguation' in p.pageprops) continue;
        const vt = p.varianttitles || {};
        const preferred =
          vt['zh-hk'] || vt['zh-tw'] || (p.title ? cnToHk(p.title) : '');
        const cleaned = cleanZhTitle(preferred);
        if (!isValidWikiRankTitle(rank, cleaned)) continue;
        validPages.set(p.title, cleaned);
      }

      for (const orig of batch) {
        let cur = orig;
        if (normMap.has(cur)) cur = normMap.get(cur);
        for (let step = 0; step < 5 && redirMap.has(cur); step++) {
          cur = redirMap.get(cur);
        }
        const resolved = validPages.get(cur);
        if (resolved) {
          found.set(orig.toLowerCase(), resolved);
        }
      }
    } catch (err) {
      console.warn(`   Wikipedia [${rank}] batch ${i / BATCH_SIZE + 1} error: ${err.message}`);
    }

    await sleep(160);
  }
  console.log(`   Wikipedia zh-hk [${rank}]: matched ${found.size} verified names`);
  return found;
}

/**
 * Targeted iNaturalist exact-name lookup (1 call per taxon, 1050ms spacing to stay strictly under 60 req/min).
 */
async function fetchTargetedINat(rank, names, maxCount = 35) {
  const found = new Map();
  const subset = names.slice(0, maxCount);
  if (subset.length === 0) return found;
  console.log(
    `   Targeted iNat [${rank}]: querying ${subset.length} remaining names...`
  );

  for (const name of subset) {
    const low = name.toLowerCase();
    try {
      const url = `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(name)}&rank=${rank}&locale=zh-HK&per_page=5`;
      const data = await fetchJsonWithRetry(url);
      const exact = (data.results || []).find(
        (t) =>
          t.name?.toLowerCase() === low &&
          t.preferred_common_name &&
          isValidZhText(t.preferred_common_name)
      );
      if (exact) {
        const zh = cleanZhTitle(exact.preferred_common_name);
        if (isValidZhText(zh)) {
          found.set(low, { zh, source: 'iNaturalist (zh-HK)' });
        }
      }
    } catch {
      // skip single failure
    }
    await sleep(1050);
  }
  console.log(`   Targeted iNat [${rank}]: matched ${found.size} additional names`);
  return found;
}

async function main() {
  console.log('=== HK BioAtlas v2.2.0 Taxonomic Rank Chinese Name Enricher ===');
  const { targets, chordataGenera } = await collectTargets();

  console.log('Target unique taxonomic names:');
  for (const [rank, set] of Object.entries(targets)) {
    console.log(`  - ${rank}: ${set.size}`);
  }

  const resolved = {
    suborder: {},
    superfamily: {},
    family: {},
    subfamily: {},
    genus: {},
  };

  function recordIfMissing(rank, keyLower, zh, source) {
    if (!zh || resolved[rank][keyLower]) return;
    resolved[rank][keyLower] = { zh, source };
  }

  // ---- STAGE 1: iNaturalist Bulk Rank Queries (zh-HK -> zh-TW) ----
  console.log('\n1) iNaturalist bulk rank queries (zh-HK / zh-TW)...');
  const bulkPlan = [
    // taxonId, rank, maxPages, label
    [372739, 'suborder', 2, 'Hexapoda'],
    [372739, 'superfamily', 3, 'Hexapoda'],
    [372739, 'family', 8, 'Hexapoda'],
    [372739, 'subfamily', 12, 'Hexapoda'],
    [372739, 'genus', 25, 'Hexapoda'],
    [355675, 'family', 8, 'Chordata'],
    [355675, 'genus', 20, 'Chordata'],
    [47126, 'family', 5, 'Plantae'],
  ];

  for (const [taxonId, rank, maxPages, label] of bulkPlan) {
    const targetLowerSet = new Set([...targets[rank]].map((x) => x.toLowerCase()));

    const hkMap = await fetchINatBulkRank(taxonId, rank, 'zh-HK', maxPages, label);
    for (const [k, zh] of hkMap.entries()) {
      if (targetLowerSet.has(k)) recordIfMissing(rank, k, zh, 'iNaturalist (zh-HK)');
    }

    const twMap = await fetchINatBulkRank(taxonId, rank, 'zh-TW', maxPages, label);
    for (const [k, zh] of twMap.entries()) {
      if (targetLowerSet.has(k)) recordIfMissing(rank, k, zh, 'iNaturalist (zh-TW)');
    }
  }

  // ---- STAGE 2: Chinese Wikipedia Batch (zh-hk varianttitles, 50/call) ----
  console.log('\n2) Chinese Wikipedia zh-hk batch queries for remaining ranks...');
  for (const rank of ['suborder', 'superfamily', 'family', 'subfamily', 'genus']) {
    const remaining = [...targets[rank]].filter(
      (name) => !resolved[rank][name.toLowerCase()]
    );
    const wikiMap = await fetchWikipediaRankBatch(rank, remaining);
    for (const [k, zh] of wikiMap.entries()) {
      recordIfMissing(rank, k, zh, 'Wikipedia (zh-hk)');
    }
  }

  // ---- STAGE 3: iNaturalist Bulk zh-CN -> OpenCC HK Traditional ----
  console.log('\n3) iNaturalist bulk zh-CN -> OpenCC HK Traditional fallback...');
  for (const [taxonId, rank, maxPages, label] of bulkPlan) {
    const targetLowerSet = new Set([...targets[rank]].map((x) => x.toLowerCase()));
    const stillMissing = [...targetLowerSet].filter((k) => !resolved[rank][k]);
    if (stillMissing.length === 0) continue;

    const cnMap = await fetchINatBulkRank(taxonId, rank, 'zh-CN', maxPages, label);
    for (const [k, rawZh] of cnMap.entries()) {
      if (targetLowerSet.has(k) && !resolved[rank][k]) {
        const trad = cnToHk(rawZh);
        if (isValidZhText(trad)) {
          recordIfMissing(rank, k, trad, 'iNaturalist (zh-CN→繁)');
        }
      }
    }
  }

  // ---- STAGE 4: Targeted iNaturalist for remaining high-priority Chordata genera & families ----
  console.log('\n4) Targeted iNaturalist lookup for remaining high-priority gaps...');
  const missingFamilies = [...targets.family].filter(
    (name) => !resolved.family[name.toLowerCase()]
  );
  if (missingFamilies.length > 0) {
    const famHits = await fetchTargetedINat('family', missingFamilies, 25);
    for (const [k, val] of famHits.entries()) {
      recordIfMissing('family', k, val.zh, val.source);
    }
  }

  const missingChordGenera = [...chordataGenera].filter(
    (g) => !resolved.genus[g.toLowerCase()]
  );
  if (missingChordGenera.length > 0) {
    const hits = await fetchTargetedINat('genus', missingChordGenera, 30);
    for (const [k, val] of hits.entries()) {
      recordIfMissing('genus', k, val.zh, val.source);
    }
  }

  // ---- SUMMARY & SAVE CACHE ----
  const summary = {};
  for (const rank of Object.keys(resolved)) {
    const total = targets[rank].size;
    const matched = Object.keys(resolved[rank]).length;
    const bySource = {};
    for (const v of Object.values(resolved[rank])) {
      bySource[v.source] = (bySource[v.source] || 0) + 1;
    }
    summary[rank] = {
      matched,
      total,
      coveragePct: total ? Number(((matched / total) * 100).toFixed(1)) : 0,
      bySource,
    };
  }

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  await fs.writeFile(
    OUT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        summary,
        ranks: resolved,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log('\n=== Enrichment Summary ===');
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Saved cache to ${path.relative(PROJECT_ROOT, OUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
