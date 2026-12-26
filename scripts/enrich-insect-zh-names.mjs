/**
 * Multi-Source Authoritative Chinese Common Name Enricher for HK BioAtlas v2.1.0
 *
 * Strictly zero fabrication: every Chinese name comes from a verifiable source
 * with explicit provenance:
 *   1. AFCD data.gov.hk CSV (preserved at highest priority during build)
 *   2. iNaturalist API (zh-HK -> zh-TW) via Hexapoda (taxon_id=372739) regional bulk queries
 *   3. Chinese Wikipedia Action API (zh-hk variant, 50 titles/batch, species-level only)
 *   4. iNaturalist API (zh-CN converted via opencc-js cn->hk, tagged "iNaturalist (zh-CN→繁)")
 *   5. Targeted iNaturalist /v1/taxa lookup for high-frequency Part II insects
 *
 * Uses strictly relative paths from project root (no hardcoded local paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const DATA_DIR = path.join(PROJECT_ROOT, 'public', 'data');
const OUT_PATH = path.join(PROJECT_ROOT, 'data-raw', 'insect_zh_lookup.json');

const cnToHk = OpenCC.Converter({ from: 'cn', to: 'hk' });
const CJK_RE = /[\u4e00-\u9fff]/;
const HIGHER_RANK_SUFFIX_RE = /(總科|亞科|亞屬|亞目|總目|亞綱|屬|科|目|綱|門|族)$/;
const INVALID_WIKI_RE = /(列表|名錄|分類|消歧義|維基|香港昆蟲|模式種)/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeTaxonKey(name) {
  return String(name || '')
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeBinomial(name) {
  const parts = normalizeTaxonKey(name).split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : parts[0] || '';
}

function capitalizeGenus(binomial) {
  if (!binomial) return '';
  return binomial[0].toUpperCase() + binomial.slice(1);
}

function cleanZhName(raw) {
  return String(raw || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/\s*（[^）]*）\s*$/g, '')
    .trim();
}

function isValidZhSpeciesName(name) {
  const s = cleanZhName(name);
  if (!s || !CJK_RE.test(s)) return false;
  if (s.length > 24) return false;
  if (/^[A-Za-z0-9\s.-]+$/.test(s)) return false;
  return true;
}

async function fetchJsonWithRetry(url, attempt = 1) {
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'HKBioAtlas-ZhEnricher/2.1 (https://github.com/davidshek/HKBioDiversity)',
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

async function collectAllTargetNames() {
  const insects = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'checklist-insects.json'), 'utf8')
  );
  const plantHosts = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'insect-hosts-plant.json'), 'utf8')
  );
  const otherHosts = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'insect-hosts-other.json'), 'utf8')
  );

  const exactKeys = new Set();
  const binomialKeys = new Set();
  const alreadyAfcdZh = new Set();
  const part2Freq = new Map();

  for (const r of insects) {
    const sci = r[1];
    const zh = r[10];
    const norm = normalizeTaxonKey(sci);
    const bin = normalizeBinomial(sci);
    if (norm) exactKeys.add(norm);
    if (bin && !bin.endsWith(' sp.') && !bin.endsWith(' spp.')) {
      binomialKeys.add(bin);
    }
    if (zh && CJK_RE.test(zh)) {
      alreadyAfcdZh.add(norm);
      alreadyAfcdZh.add(bin);
    }
  }

  const allHostRows = [
    ...plantHosts,
    ...otherHosts.stored,
    ...otherHosts.enemies,
    ...otherHosts.vertebrates,
  ];
  for (const r of allHostRows) {
    const sci = r[5];
    const norm = normalizeTaxonKey(sci);
    const bin = normalizeBinomial(sci);
    if (norm) exactKeys.add(norm);
    if (bin && !bin.endsWith(' sp.') && !bin.endsWith(' spp.')) {
      binomialKeys.add(bin);
      part2Freq.set(bin, (part2Freq.get(bin) || 0) + 1);
    }
  }

  return { exactKeys, binomialKeys, alreadyAfcdZh, part2Freq };
}

/**
 * Bulk-fetch iNaturalist Hexapoda (taxon_id=372739) species_counts for a place & locale.
 * Caps cleanly at maxPages (max 20 pages = 10,000 species per API pagination cap).
 */
async function fetchINatRegionalSpecies(placeId, locale, maxPages, label) {
  const map = new Map();
  for (let page = 1; page <= maxPages; page++) {
    const url = `https://api.inaturalist.org/v1/observations/species_counts?place_id=${placeId}&taxon_id=372739&locale=${locale}&per_page=500&page=${page}`;
    let data;
    try {
      data = await fetchJsonWithRetry(url);
    } catch (err) {
      console.warn(`   Skipping ${label} (${locale}) page ${page}: ${err.message}`);
      break;
    }
    const results = data.results || [];
    if (results.length === 0) break;

    for (const item of results) {
      const t = item.taxon;
      if (!t?.name || !t?.preferred_common_name) continue;
      if (!isValidZhSpeciesName(t.preferred_common_name)) continue;

      const rawName = cleanZhName(t.preferred_common_name);
      const norm = normalizeTaxonKey(t.name);
      const bin = normalizeBinomial(t.name);
      if (!map.has(norm)) map.set(norm, { zhName: rawName, matchedTaxon: t.name });
      if (bin && !map.has(bin)) {
        map.set(bin, { zhName: rawName, matchedTaxon: t.name });
      }
    }

    if (results.length < 500 || page * 500 >= (data.total_results || 0)) break;
    await sleep(750);
  }
  console.log(`   iNaturalist ${label} (${locale}): collected ${map.size} Chinese taxon keys`);
  return map;
}

/**
 * Batch-lookup remaining unmatched binomials on zh.wikipedia.org (50 titles per call, zh-hk variant).
 */
async function fetchWikipediaZhHkBatch(unmatchedBinomials) {
  const found = new Map();
  const list = [...unmatchedBinomials].filter(
    (b) => /^[a-z]{2,}\s+[a-z-]{2,}$/.test(b)
  );
  const BATCH_SIZE = 50;
  console.log(
    `3) Querying zh.wikipedia.org (variant=zh-hk) for ${list.length} remaining binomials (${Math.ceil(list.length / BATCH_SIZE)} batches)...`
  );

  for (let i = 0; i < list.length; i += BATCH_SIZE) {
    const batch = list.slice(i, i + BATCH_SIZE);
    const titlesParam = batch.map(capitalizeGenus).join('|');
    const url = `https://zh.wikipedia.org/w/api.php?action=query&format=json&redirects=1&converttitles=1&uselang=zh-hk&variant=zh-hk&prop=pageprops&titles=${encodeURIComponent(titlesParam)}`;

    try {
      const data = await fetchJsonWithRetry(url);
      const q = data.query || {};

      // Map normalized + redirected titles back to original requested binomial
      const normMap = new Map();
      for (const n of q.normalized || []) {
        normMap.set(n.from, n.to);
      }
      const redirMap = new Map();
      for (const r of q.redirects || []) {
        redirMap.set(r.from, r.to);
      }
      const convMap = new Map();
      for (const c of q.converted || []) {
        convMap.set(c.from, c.to);
      }

      const validPagesByTitle = new Map();
      for (const p of Object.values(q.pages || {})) {
        if ('missing' in p || 'invalid' in p) continue;
        if (p.pageprops && 'disambiguation' in p.pageprops) continue;
        const cleaned = cleanZhName(p.title);
        if (!isValidZhSpeciesName(cleaned)) continue;
        if (HIGHER_RANK_SUFFIX_RE.test(cleaned)) continue;
        if (INVALID_WIKI_RE.test(cleaned)) continue;
        validPagesByTitle.set(p.title, cleaned);
      }

      for (const bin of batch) {
        let cur = capitalizeGenus(bin);
        if (normMap.has(cur)) cur = normMap.get(cur);
        if (convMap.has(cur)) cur = convMap.get(cur);
        // Follow redirect chain up to 3 hops
        for (let hop = 0; hop < 3 && redirMap.has(cur); hop++) {
          cur = redirMap.get(cur);
          if (convMap.has(cur)) cur = convMap.get(cur);
        }
        const zhTitle = validPagesByTitle.get(cur);
        if (zhTitle) {
          found.set(bin, { zhName: zhTitle, matchedTaxon: capitalizeGenus(bin) });
        }
      }
    } catch (err) {
      console.warn(`   Wikipedia batch ${i} failed: ${err.message}`);
    }

    if ((i / BATCH_SIZE) % 40 === 0 && i > 0) {
      console.log(`   ...Wikipedia progress ${i}/${list.length} (${found.size} matched)`);
    }
    await sleep(220);
  }

  console.log(`   zh.wikipedia.org (zh-hk) matched: ${found.size} species.`);
  return found;
}

async function main() {
  console.log('1) Collecting all insect scientific names from Part I & Part II...');
  const { exactKeys, binomialKeys, alreadyAfcdZh, part2Freq } =
    await collectAllTargetNames();
  console.log(
    `   Unique exact keys: ${exactKeys.size} | Unique binomials: ${binomialKeys.size} | Already AFCD CSV: ${alreadyAfcdZh.size / 2}`
  );

  // Stage 2: iNaturalist bulk Hexapoda regional species_counts
  console.log('2) Fetching iNaturalist Hexapoda (taxon_id=372739) regional Chinese names...');
  const inatHkZhHk = await fetchINatRegionalSpecies(7613, 'zh-HK', 15, 'Hong Kong');
  const inatTwZhTw = await fetchINatRegionalSpecies(7887, 'zh-TW', 20, 'Taiwan');
  const inatCnZhTw = await fetchINatRegionalSpecies(6903, 'zh-TW', 20, 'China');
  const inatHkZhCn = await fetchINatRegionalSpecies(7613, 'zh-CN', 15, 'Hong Kong');
  const inatCnZhCn = await fetchINatRegionalSpecies(6903, 'zh-CN', 20, 'China');

  // Merge according to strict priority: zh-HK > zh-TW > Wikipedia zh-hk > zh-CN->HK
  const entries = {};
  const stats = {
    'iNaturalist (zh-HK)': 0,
    'iNaturalist (zh-TW)': 0,
    'Wikipedia (zh-hk)': 0,
    'iNaturalist (zh-CN→繁)': 0,
  };

  function setIfAbsent(key, zhName, source, matchedTaxon) {
    if (!key || entries[key]) return false;
    entries[key] = { zhName, source, matchedTaxon };
    stats[source] = (stats[source] || 0) + 1;
    return true;
  }

  const allTargetKeys = new Set([...exactKeys, ...binomialKeys]);

  // Priority 2a: iNaturalist zh-HK
  for (const key of allTargetKeys) {
    const hit = inatHkZhHk.get(key) || inatHkZhHk.get(normalizeBinomial(key));
    if (hit) setIfAbsent(key, hit.zhName, 'iNaturalist (zh-HK)', hit.matchedTaxon);
  }

  // Priority 2b: iNaturalist zh-TW (Taiwan + China)
  for (const key of allTargetKeys) {
    if (entries[key]) continue;
    const hit =
      inatTwZhTw.get(key) ||
      inatTwZhTw.get(normalizeBinomial(key)) ||
      inatCnZhTw.get(key) ||
      inatCnZhTw.get(normalizeBinomial(key));
    if (hit) setIfAbsent(key, hit.zhName, 'iNaturalist (zh-TW)', hit.matchedTaxon);
  }

  // Priority 3: Wikipedia zh-hk for all still-unmatched binomials (excluding already AFCD CSV)
  const unmatchedForWiki = [];
  for (const bin of binomialKeys) {
    if (alreadyAfcdZh.has(bin) || entries[bin]) continue;
    unmatchedForWiki.push(bin);
  }
  const wikiHits = await fetchWikipediaZhHkBatch(unmatchedForWiki);
  for (const key of allTargetKeys) {
    if (entries[key]) continue;
    const bin = normalizeBinomial(key);
    const hit = wikiHits.get(bin);
    if (hit) setIfAbsent(key, hit.zhName, 'Wikipedia (zh-hk)', hit.matchedTaxon);
  }

  // Priority 4: iNaturalist zh-CN -> OpenCC HK Traditional Chinese
  for (const key of allTargetKeys) {
    if (entries[key]) continue;
    const hit =
      inatHkZhCn.get(key) ||
      inatHkZhCn.get(normalizeBinomial(key)) ||
      inatCnZhCn.get(key) ||
      inatCnZhCn.get(normalizeBinomial(key));
    if (hit) {
      const converted = cnToHk(hit.zhName);
      if (isValidZhSpeciesName(converted)) {
        setIfAbsent(key, converted, 'iNaturalist (zh-CN→繁)', hit.matchedTaxon);
      }
    }
  }

  // Priority 5: Targeted iNaturalist /v1/taxa lookup for top high-frequency Part II unmatched species
  const topUnmatchedPart2 = [...part2Freq.entries()]
    .filter(([bin, freq]) => freq >= 4 && !alreadyAfcdZh.has(bin) && !entries[bin])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 60);

  if (topUnmatchedPart2.length > 0) {
    console.log(
      `4) Targeted iNaturalist /v1/taxa lookup for ${topUnmatchedPart2.length} high-frequency Part II insects...`
    );
    let targetedHits = 0;
    for (const [bin] of topUnmatchedPart2) {
      try {
        const cap = capitalizeGenus(bin);
        const twData = await fetchJsonWithRetry(
          `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(cap)}&rank=species&locale=zh-TW&per_page=3`
        );
        const exactTw = (twData.results || []).find(
          (t) => normalizeBinomial(t.name) === bin
        );
        if (exactTw && isValidZhSpeciesName(exactTw.preferred_common_name)) {
          setIfAbsent(
            bin,
            cleanZhName(exactTw.preferred_common_name),
            'iNaturalist (zh-TW)',
            exactTw.name
          );
          targetedHits++;
          await sleep(750);
          continue;
        }
        await sleep(750);
        const cnData = await fetchJsonWithRetry(
          `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(cap)}&rank=species&locale=zh-CN&per_page=3`
        );
        const exactCn = (cnData.results || []).find(
          (t) => normalizeBinomial(t.name) === bin
        );
        if (exactCn && isValidZhSpeciesName(exactCn.preferred_common_name)) {
          const converted = cnToHk(cleanZhName(exactCn.preferred_common_name));
          if (isValidZhSpeciesName(converted)) {
            setIfAbsent(bin, converted, 'iNaturalist (zh-CN→繁)', exactCn.name);
            targetedHits++;
          }
        }
      } catch {
        // Ignore single miss
      }
      await sleep(750);
    }
    console.log(`   Targeted Part II lookup matched: ${targetedHits} species.`);
  }

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  const payload = {
    generatedAt: new Date().toISOString(),
    totalEntries: Object.keys(entries).length,
    statsBySource: stats,
    entries,
  };
  await fs.writeFile(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8');

  console.log('\nDONE! Saved verified Chinese name lookup cache to data-raw/insect_zh_lookup.json');
  console.log('Matched unique keys by source:', stats);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
