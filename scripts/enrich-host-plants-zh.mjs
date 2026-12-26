/**
 * Multi-Source Authoritative Host Plant & Animal Chinese Name Enricher for HK BioAtlas v2.3.0
 *
 * Enriches Part II.1 Plant Hosts (Order, Family, Genus, Species — e.g. Abrus sp. -> 相思子屬,
 * Fabaceae -> Fabales 豆目 / 豆科) and Part II.3/II.4 Animal Host Genera with strict provenance:
 *   1. iNaturalist API v1 (Plantae taxon_id=47126 order/family/genus ancestor_ids + HK/TW species_counts, zh-HK -> zh-TW)
 *   2. Chinese Wikipedia Action API (zh.wikipedia.org, inprop=varianttitles -> zh-hk, 50 titles/batch)
 *   3. iNaturalist API v1 (locale=zh-CN -> OpenCC cn->hk, tagged "iNaturalist (zh-CN→繁)")
 *
 * Strictly zero fabrication: unverified names remain blank. Uses strictly relative paths.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const DATA_DIR = path.join(PROJECT_ROOT, 'public', 'data');
const OUT_PATH = path.join(PROJECT_ROOT, 'data-raw', 'host_plants_zh_lookup.json');

const cnToHk = OpenCC.Converter({ from: 'cn', to: 'hk' });
const CJK_RE = /[\u4e00-\u9fff]/;
const INVALID_TITLE_RE = /(列表|名錄|分類|消歧義|維基|模式種|未分類)/;
const HIGHER_RANK_SUFFIX_RE = /(總科|超科|亞科|亞屬|亞目|下目|總目|亞綱|屬|科|目|綱|門|族)$/;

const RANK_SUFFIX_VALIDATORS = {
  order: /目$/,
  family: /(?<!總|超|亞)科$/,
  genus: /(屬|亞屬)$/,
};

// Historical / orthographic variant family names found in AFCD PDF Part II.1 -> canonical APG IV family
// (Only used to look up authoritative order & family_zh; original PDF host_family string is kept verbatim!)
const FAMILY_ORTHOGRAPHY_ALIASES = {
  phylanthaceae: 'phyllanthaceae',
  phyllanthacea: 'phyllanthaceae',
  convolvulacea: 'convolvulaceae',
  laminaceae: 'lamiaceae',
  amaryllidacea: 'amaryllidaceae',
  apiaceaef: 'apiaceae',
  ubelliferae: 'apiaceae',
  umbelliferae: 'apiaceae',
  compositae: 'asteraceae',
  gramineae: 'poaceae',
  leguminosae: 'fabaceae',
  cruciferae: 'brassicaceae',
  palmae: 'arecaceae',
  labiatae: 'lamiaceae',
  guttiferae: 'clusiaceae',
  capparidaceae: 'capparaceae',
  cypressaceae: 'cupressaceae',
  zogophyllaceae: 'zygophyllaceae',
  picrodenddraceae: 'picrodendraceae',
  teliaceae: 'malvaceae',
  tiliaceae: 'malvaceae',
  sterculiaceae: 'malvaceae',
  bombacaceae: 'malvaceae',
  asclepiadaceae: 'apocynaceae',
  chenopodiaceae: 'amaranthaceae',
  taxodiaceae: 'cupressaceae',
  ehretiaceae: 'boraginaceae',
  cobaeaceae: 'polemoniaceae',
  flindersiaceae: 'rutaceae',
  cesalpiniaceae: 'fabaceae',
  caesalpiniaceae: 'fabaceae',
  mimosaceae: 'fabaceae',
  papilionaceae: 'fabaceae',
  scrophulariacea: 'scrophulariaceae',
  euophorbiaceae: 'euphorbiaceae',
  myrsinaceae: 'primulaceae',
  flueggeaceae: 'phyllanthaceae',
  viscaceae: 'santalaceae',
  agavaceae: 'asparagaceae',
  dracaenaceae: 'asparagaceae',
  ruscaceae: 'asparagaceae',
  hyacinthaceae: 'asparagaceae',
  alliaceae: 'amaryllidaceae',
  punicaceae: 'lythraceae',
  sonneratiaceae: 'lythraceae',
  flavourtiaceae: 'salicaceae',
  flacourtiaceae: 'salicaceae',
  samydaceae: 'salicaceae',
  icacinacea: 'icacinaceae',
  alangiaceae: 'cornaceae',
  nyssaceae: 'cornaceae',
  aceraceae: 'sapindaceae',
  hippocastanaceae: 'sapindaceae',
  epacridaceae: 'ericaceae',
  pyrolaceae: 'ericaceae',
  monotropaceae: 'ericaceae',
  iliciaceae: 'schisandraceae',
  illicaceae: 'schisandraceae',
  cecropiaceae: 'urticaceae',
  leeaceae: 'vitaceae',
  buddlejaceae: 'scrophulariaceae',
  myoporaceae: 'scrophulariaceae',
  corylaceae: 'betulaceae',
  strychnaceae: 'loganiaceae',
  spigeliaceae: 'loganiaceae',
  potaliaceae: 'gentianaceae',
  limoniaceae: 'plumbaginaceae',
  nymphaeceae: 'nymphaeaceae',
  hippocrateaceae: 'celastraceae',
  bretschneideraceae: 'akania',
  rhodoleiaceae: 'hamamelidaceae',
  dapniphyllaceae: 'daphniphyllaceae',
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
  if (rank === 'species') return !HIGHER_RANK_SUFFIX_RE.test(s);
  const re = RANK_SUFFIX_VALIDATORS[rank];
  return re ? re.test(s) : true;
}

function extractGenus(scientificName) {
  const first = String(scientificName || '').trim().split(/\s+/)[0] || '';
  return /^[A-Z][a-z-]+$/.test(first) ? first : '';
}

function extractCleanBinomial(scientificName) {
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

function extractPrimaryFamily(rawFamily) {
  const s = String(rawFamily || '').trim();
  if (!s) return '';
  const primary = s.split(/\s*[-–/:,(]\s*/)[0].trim();
  return /^[A-Z][a-z]+$/.test(primary) ? primary : '';
}

function canonicalizeFamilyKey(rawFamily) {
  const p = extractPrimaryFamily(rawFamily).toLowerCase();
  if (!p) return '';
  return FAMILY_ORTHOGRAPHY_ALIASES[p] || p;
}

function capitalizeWord(w) {
  if (!w) return '';
  return w[0].toUpperCase() + w.slice(1);
}

async function fetchJsonWithRetry(url, attempt = 1) {
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'HKBioAtlas-HostPlantsEnricher/2.3 (https://github.com/davidshek/HKBioDiversity)',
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

async function collectHostTargets() {
  const plantRows = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'insect-hosts-plant.json'), 'utf8')
  );
  const otherHosts = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'insect-hosts-other.json'), 'utf8')
  );

  const plantFamilies = new Set();
  const plantGenera = new Set();
  const plantSpecies = new Set();
  const animalHostGenera = new Set();
  const animalHostSpecies = new Set();

  for (const r of plantRows) {
    const hostName = r[0] || '';
    const hostFam = r[1] || '';
    const cfam = canonicalizeFamilyKey(hostFam);
    if (cfam) plantFamilies.add(cfam);
    const g = extractGenus(hostName);
    if (g) plantGenera.add(g);
    const bin = extractCleanBinomial(hostName);
    if (bin) plantSpecies.add(bin);
  }

  for (const r of [...otherHosts.enemies, ...otherHosts.vertebrates]) {
    const hostName = r[0] || '';
    const g = extractGenus(hostName);
    if (g) animalHostGenera.add(g);
    const bin = extractCleanBinomial(hostName);
    if (bin) animalHostSpecies.add(bin);
  }

  return {
    plantFamilies,
    plantGenera,
    plantSpecies,
    animalHostGenera,
    animalHostSpecies,
  };
}

async function fetchINatRankFull(taxonId, rank, locale, maxPages, label) {
  const items = [];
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
    items.push(...results);
    if (results.length < 200 || page * 200 >= (data.total_results || 0)) break;
    await sleep(600);
  }
  console.log(`   iNat ${label} [${rank}] (${locale}): fetched ${items.length} taxa`);
  return items;
}

async function fetchINatRegionalPlantSpecies(placeId, locale, maxPages, label) {
  const map = new Map();
  for (let page = 1; page <= maxPages; page++) {
    const url = `https://api.inaturalist.org/v1/observations/species_counts?place_id=${placeId}&taxon_id=47126&locale=${locale}&per_page=500&page=${page}`;
    let data;
    try {
      data = await fetchJsonWithRetry(url);
    } catch (err) {
      console.warn(`   Skipping iNat species_counts ${label} (${locale}) p.${page}: ${err.message}`);
      break;
    }
    const results = data.results || [];
    if (results.length === 0) break;
    for (const item of results) {
      const t = item.taxon;
      if (!t?.name || !t?.preferred_common_name) continue;
      if (!isValidZhText(t.preferred_common_name)) continue;
      const bin = extractCleanBinomial(t.name);
      if (bin && !map.has(bin)) {
        map.set(bin, cleanZhTitle(t.preferred_common_name));
      }
    }
    if (results.length < 500 || page * 500 >= (data.total_results || 0)) break;
    await sleep(650);
  }
  console.log(`   iNat Plantae species_counts ${label} (${locale}): ${map.size} Chinese species`);
  return map;
}

async function fetchWikipediaBatch(rank, rawNames) {
  const found = new Map();
  const list = [...rawNames].filter((n) => n && n.length >= 3);
  const BATCH_SIZE = 50;
  console.log(
    `   Wikipedia zh-hk [${rank}]: querying ${list.length} names (${Math.ceil(list.length / BATCH_SIZE)} batches)...`
  );

  for (let i = 0; i < list.length; i += BATCH_SIZE) {
    const batch = list.slice(i, i + BATCH_SIZE);
    const titlesParam = batch
      .map((item) => (rank === 'species' ? capitalizeWord(item) : capitalizeWord(item)))
      .join('|');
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
        let cur = capitalizeWord(orig);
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
    await sleep(140);
  }
  console.log(`   Wikipedia zh-hk [${rank}]: matched ${found.size} verified names`);
  return found;
}

async function main() {
  console.log('=== HK BioAtlas v2.3.0 Host Plant & Animal Chinese Name Enricher ===');
  const {
    plantFamilies,
    plantGenera,
    plantSpecies,
    animalHostGenera,
    animalHostSpecies,
  } = await collectHostTargets();

  console.log('Target unique host taxa:');
  console.log(`  - Plant families (canonicalized): ${plantFamilies.size}`);
  console.log(`  - Plant genera: ${plantGenera.size}`);
  console.log(`  - Plant binomial species: ${plantSpecies.size}`);
  console.log(`  - Part II.3/II.4 animal host genera: ${animalHostGenera.size}`);
  console.log(`  - Part II.3/II.4 animal host species: ${animalHostSpecies.size}`);

  // Master output maps
  const orders = {}; // orderLower -> { name, zh, source }
  const families = {}; // familyLower -> { name, zh, source, order, orderZh }
  const genera = {}; // genusLower -> { name, zh, source, family, familyZh, order, orderZh }
  const species = {}; // binomialLower -> { zh, source }

  const orderIdMap = new Map(); // inatId -> { name, zh, source }
  const familyIdMap = new Map(); // inatId -> { name, zh, source, order, orderZh }

  // ---- STAGE 1: iNaturalist Plantae Order / Family / Genus + Regional Plant Species ----
  console.log('\n1) iNaturalist Plantae hierarchy & regional species (zh-HK -> zh-TW)...');

  // 1a. Plant Orders (all ~221 in 2 calls!)
  const ordHk = await fetchINatRankFull(47126, 'order', 'zh-HK', 2, 'Plantae');
  for (const t of ordHk) {
    const low = t.name.toLowerCase();
    const zh = isValidZhText(t.preferred_common_name)
      ? cleanZhTitle(t.preferred_common_name)
      : '';
    orderIdMap.set(t.id, {
      name: t.name,
      zh,
      source: zh ? 'iNaturalist (zh-HK)' : '',
    });
    if (!orders[low]) {
      orders[low] = {
        name: t.name,
        zh,
        source: zh ? 'iNaturalist (zh-HK)' : '',
      };
    }
  }
  const ordCn = await fetchINatRankFull(47126, 'order', 'zh-CN', 2, 'Plantae');
  for (const t of ordCn) {
    const low = t.name.toLowerCase();
    if (orders[low]?.zh) continue;
    if (isValidZhText(t.preferred_common_name)) {
      const trad = cnToHk(cleanZhTitle(t.preferred_common_name));
      if (isValidZhText(trad)) {
        orders[low] = { name: t.name, zh: trad, source: 'iNaturalist (zh-CN→繁)' };
        orderIdMap.set(t.id, orders[low]);
      }
    }
  }

  // 1b. Plant Families (all ~800 in 5 calls -> exact ancestor_ids to Plant Orders!)
  const famHk = await fetchINatRankFull(47126, 'family', 'zh-HK', 5, 'Plantae');
  for (const t of famHk) {
    const low = t.name.toLowerCase();
    let orderMeta = null;
    for (const ancId of t.ancestor_ids || []) {
      if (orderIdMap.has(ancId)) {
        orderMeta = orderIdMap.get(ancId);
        break;
      }
    }
    const zh = isValidZhText(t.preferred_common_name)
      ? cleanZhTitle(t.preferred_common_name)
      : '';
    const entry = {
      name: t.name,
      zh,
      source: zh ? 'iNaturalist (zh-HK)' : '',
      order: orderMeta?.name || '',
      orderZh: orderMeta?.zh || '',
    };
    familyIdMap.set(t.id, entry);
    families[low] = entry;
  }

  const famCn = await fetchINatRankFull(47126, 'family', 'zh-CN', 5, 'Plantae');
  for (const t of famCn) {
    const low = t.name.toLowerCase();
    const cur = families[low];
    if (cur && cur.zh) continue;
    if (isValidZhText(t.preferred_common_name)) {
      const trad = cnToHk(cleanZhTitle(t.preferred_common_name));
      if (isValidZhText(trad)) {
        let orderMeta = null;
        for (const ancId of t.ancestor_ids || []) {
          if (orderIdMap.has(ancId)) {
            orderMeta = orderIdMap.get(ancId);
            break;
          }
        }
        const entry = {
          name: t.name,
          zh: trad,
          source: 'iNaturalist (zh-CN→繁)',
          order: cur?.order || orderMeta?.name || '',
          orderZh: cur?.orderZh || orderMeta?.zh || '',
        };
        families[low] = entry;
        familyIdMap.set(t.id, entry);
      }
    }
  }

  // 1c. Plant Genera (top 25 pages in zh-HK + zh-CN -> also maps genus -> family & order!)
  const allTargetGeneraLower = new Set(
    [...plantGenera, ...animalHostGenera].map((g) => g.toLowerCase())
  );

  for (const [locale, sourceLabel, convertCn] of [
    ['zh-HK', 'iNaturalist (zh-HK)', false],
    ['zh-CN', 'iNaturalist (zh-CN→繁)', true],
  ]) {
    const genItems = await fetchINatRankFull(47126, 'genus', locale, 25, 'Plantae');
    for (const t of genItems) {
      const low = t.name.toLowerCase();
      if (!allTargetGeneraLower.has(low)) continue;
      let famMeta = null;
      let ordMeta = null;
      for (const ancId of t.ancestor_ids || []) {
        if (!famMeta && familyIdMap.has(ancId)) famMeta = familyIdMap.get(ancId);
        if (!ordMeta && orderIdMap.has(ancId)) ordMeta = orderIdMap.get(ancId);
      }
      const rawZh = isValidZhText(t.preferred_common_name)
        ? cleanZhTitle(t.preferred_common_name)
        : '';
      const zh = rawZh ? (convertCn ? cnToHk(rawZh) : rawZh) : '';
      const existing = genera[low];
      if (!existing) {
        genera[low] = {
          name: t.name,
          zh: isValidZhText(zh) ? zh : '',
          source: isValidZhText(zh) ? sourceLabel : '',
          family: famMeta?.name || '',
          familyZh: famMeta?.zh || '',
          order: ordMeta?.name || famMeta?.order || '',
          orderZh: ordMeta?.zh || famMeta?.orderZh || '',
        };
      } else {
        if (!existing.zh && isValidZhText(zh)) {
          existing.zh = zh;
          existing.source = sourceLabel;
        }
        if (!existing.family && famMeta) {
          existing.family = famMeta.name;
          existing.familyZh = famMeta.zh;
        }
        if (!existing.order && (ordMeta || famMeta?.order)) {
          existing.order = ordMeta?.name || famMeta?.order || '';
          existing.orderZh = ordMeta?.zh || famMeta?.orderZh || '';
        }
      }
    }
  }

  // 1d. Regional Plant Species (HK 7613, TW 7887, CN 6903)
  const targetPlantSpLower = new Set([...plantSpecies]);
  for (const [placeId, locale, maxPages, label, sourceLabel, convertCn] of [
    [7613, 'zh-HK', 14, 'HK', 'iNaturalist (zh-HK)', false],
    [7887, 'zh-TW', 14, 'TW', 'iNaturalist (zh-TW)', false],
    [7613, 'zh-CN', 14, 'HK-CN', 'iNaturalist (zh-CN→繁)', true],
    [6903, 'zh-CN', 12, 'CN', 'iNaturalist (zh-CN→繁)', true],
  ]) {
    const spMap = await fetchINatRegionalPlantSpecies(placeId, locale, maxPages, label);
    for (const [bin, rawZh] of spMap.entries()) {
      if (!targetPlantSpLower.has(bin) || species[bin]) continue;
      const finalZh = convertCn ? cnToHk(rawZh) : rawZh;
      if (isValidZhText(finalZh)) {
        species[bin] = { zh: finalZh, source: sourceLabel };
      }
    }
  }

  // ---- STAGE 2: Chinese Wikipedia Batch (zh-hk varianttitles, 50/call) ----
  console.log('\n2) Chinese Wikipedia zh-hk batch queries for remaining orders/families/genera/species...');

  // 2a. Missing Plant Orders
  const missingOrders = Object.keys(orders).filter((k) => !orders[k].zh);
  const wikiOrders = await fetchWikipediaBatch('order', missingOrders);
  for (const [k, zh] of wikiOrders.entries()) {
    if (orders[k] && !orders[k].zh) {
      orders[k].zh = zh;
      orders[k].source = 'Wikipedia (zh-hk)';
    }
  }
  // Propagate newly resolved orderZh back into families & genera
  for (const f of Object.values(families)) {
    if (f.order && !f.orderZh && orders[f.order.toLowerCase()]?.zh) {
      f.orderZh = orders[f.order.toLowerCase()].zh;
    }
  }
  for (const g of Object.values(genera)) {
    if (g.order && !g.orderZh && orders[g.order.toLowerCase()]?.zh) {
      g.orderZh = orders[g.order.toLowerCase()].zh;
    }
  }

  // 2b. Missing Plant Families
  const missingFamilies = [...plantFamilies].filter((f) => !families[f]?.zh);
  const wikiFamilies = await fetchWikipediaBatch('family', missingFamilies);
  for (const [k, zh] of wikiFamilies.entries()) {
    if (!families[k]) {
      families[k] = {
        name: capitalizeWord(k),
        zh,
        source: 'Wikipedia (zh-hk)',
        order: '',
        orderZh: '',
      };
    } else if (!families[k].zh) {
      families[k].zh = zh;
      families[k].source = 'Wikipedia (zh-hk)';
    }
  }

  // 2c. Missing Plant + Animal Host Genera
  const missingGenera = [...plantGenera, ...animalHostGenera].filter(
    (g) => !genera[g.toLowerCase()]?.zh
  );
  const wikiGenera = await fetchWikipediaBatch('genus', missingGenera);
  for (const [k, zh] of wikiGenera.entries()) {
    if (!genera[k]) {
      genera[k] = {
        name: capitalizeWord(k),
        zh,
        source: 'Wikipedia (zh-hk)',
        family: '',
        familyZh: '',
        order: '',
        orderZh: '',
      };
    } else if (!genera[k].zh) {
      genera[k].zh = zh;
      genera[k].source = 'Wikipedia (zh-hk)';
    }
  }

  // 2d. Missing Plant Species + Animal Host Species
  const missingPlantSp = [...plantSpecies].filter((b) => !species[b]);
  const wikiPlantSp = await fetchWikipediaBatch('species', missingPlantSp);
  for (const [k, zh] of wikiPlantSp.entries()) {
    if (!species[k]) species[k] = { zh, source: 'Wikipedia (zh-hk)' };
  }

  const missingAnimalSp = [...animalHostSpecies].filter((b) => !species[b]);
  const wikiAnimalSp = await fetchWikipediaBatch('species', missingAnimalSp);
  for (const [k, zh] of wikiAnimalSp.entries()) {
    if (!species[k]) species[k] = { zh, source: 'Wikipedia (zh-hk)' };
  }

  // Summary metrics
  const plantFamMatched = [...plantFamilies].filter((f) => families[f]?.zh).length;
  const plantFamOrderMatched = [...plantFamilies].filter((f) => families[f]?.orderZh).length;
  const plantGenMatched = [...plantGenera].filter((g) => genera[g.toLowerCase()]?.zh).length;
  const plantSpMatched = [...plantSpecies].filter((b) => species[b]?.zh).length;
  const animalGenMatched = [...animalHostGenera].filter((g) => genera[g.toLowerCase()]?.zh).length;

  const summary = {
    plantFamilies: {
      matchedZh: plantFamMatched,
      matchedOrderZh: plantFamOrderMatched,
      total: plantFamilies.size,
    },
    plantGenera: {
      matchedZh: plantGenMatched,
      total: plantGenera.size,
      coveragePct: Number(((plantGenMatched / plantGenera.size) * 100).toFixed(1)),
    },
    plantSpecies: {
      matchedZh: plantSpMatched,
      total: plantSpecies.size,
      coveragePct: Number(((plantSpMatched / plantSpecies.size) * 100).toFixed(1)),
    },
    animalHostGenera: {
      matchedZh: animalGenMatched,
      total: animalHostGenera.size,
      coveragePct: Number(((animalGenMatched / animalHostGenera.size) * 100).toFixed(1)),
    },
  };

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  await fs.writeFile(
    OUT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        summary,
        familyAliases: FAMILY_ORTHOGRAPHY_ALIASES,
        orders,
        families,
        genera,
        species,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log('\n=== Host Plant & Animal Enrichment Summary ===');
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Saved cache to ${path.relative(PROJECT_ROOT, OUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
