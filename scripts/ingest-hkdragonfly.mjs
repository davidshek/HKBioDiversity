/**
 * Structured Ingestor for HK Dragonfly (https://www.hkdragonfly.com/) -> HK BioAtlas v2.5.0
 *
 * Parses text-only structured species fields & `vs` comparison pages from hkdragonfly.com
 * (ZERO images downloaded or copied; full attribution to © Ernest Chiu, Tom Li & Nelson Wan
 * and direct original page URL preserved on every single record).
 *
 * Outputs (strictly local & gitignored):
 *   - data-raw/vault-source/dragonflies-guide.json  (for AES-256-GCM encryption via encrypt-vaults.mjs)
 *   - exports/hkdragonfly_species_guide.csv         (UTF-8 BOM standard CSV for local reuse)
 *
 * Uses strictly relative paths from project root (zero hardcoded local paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');
const EXPORTS_DIR = path.join(PROJECT_ROOT, 'exports');

const SITEMAP_URL = 'https://www.hkdragonfly.com/pages-sitemap.xml';
const USER_AGENT =
  'HKBioAtlas-DragonflyIngest/2.5 (educational reference; https://github.com/davidshek/HKBioDiversity)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeZhVariant(str) {
  return String(str || '')
    .replace(/僞/g, '偽')
    .replace(/鈎/g, '鉤')
    .replace(/峯/g, '峰')
    .replace(/羣/g, '群')
    .replace(/綫/g, '線')
    .replace(/裏/g, '裡')
    .replace(/\s+/g, '')
    .trim();
}

function normalizeBinomial(sci) {
  const clean = String(sci || '')
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const parts = clean.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : clean;
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsv(headers, rows) {
  const lines = [headers.join(',')];
  for (const r of rows) lines.push(r.map(escapeCsvCell).join(','));
  return '\uFEFF' + lines.join('\r\n');
}

async function fetchTextWithRetry(url, attempt = 1) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if ((res.status === 429 || res.status >= 500) && attempt <= 3) {
    await sleep(attempt * 1500);
    return fetchTextWithRetry(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function extractMainLines(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]) : '';
  const pageTitle = rawTitle.split('|')[0].trim();

  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  const bodyHtml = mainMatch ? mainMatch[1] : '';
  if (!bodyHtml) return { pageTitle, lines: [] };

  const lines = bodyHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '\n')
    .replace(/<style[\s\S]*?<\/style>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .map(decodeHtmlEntities)
    .filter(
      (line) =>
        line.length > 0 &&
        line !== 'top of page' &&
        line !== 'bottom of page' &&
        !/^©\s*\d{4}/.test(line)
    );

  return { pageTitle, lines };
}

function stripLeadingIndex(line) {
  return line.replace(/^\d+\s*[.．、)]\s*/, '').trim();
}

function parseSpeciesPage(url, pageTitle, lines) {
  let zhName = pageTitle || lines[0] || '';
  let scientificName = '';
  let habitat = '';
  let bodyLength = '';
  let hkDistribution = '';
  let flightSeason = '';
  const similarSpeciesNames = [];
  const traitsGeneral = [];
  const traitsMale = [];
  const traitsFemale = [];
  const extraNotes = [];

  // Mode tracks which bullet section we are currently collecting into
  let section = 'meta';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && line === zhName) continue;
    if (/^(相似物種比較|按此查看|返回|回主頁|HOME)$/i.test(line)) continue;

    // 1. Scientific name
    const sciMatch = line.match(/^學名\s*[：:]\s*(.*)$/);
    if (sciMatch) {
      let val = sciMatch[1].trim();
      if (!val && lines[i + 1] && /^[A-Z][a-z]+/.test(lines[i + 1])) {
        val = lines[++i].trim();
      }
      scientificName = val.replace(/[。，,]+$/, '').trim();
      section = 'meta';
      continue;
    }

    // 2. Habitat
    const habMatch = line.match(/^(?:典型)?生境\s*[：:]\s*(.*)$/);
    if (habMatch) {
      let val = habMatch[1].trim();
      if (!val && lines[i + 1] && !/^[體在辨相學]/.test(lines[i + 1])) {
        val = lines[++i].trim();
      }
      habitat = val;
      section = 'meta';
      continue;
    }

    // 3. Body length
    const lenMatch = line.match(/^體長\s*[：:]\s*(.*)$/);
    if (lenMatch) {
      let val = lenMatch[1].trim();
      if (!val && lines[i + 1] && /\d/.test(lines[i + 1])) {
        val = lines[++i].trim();
      }
      bodyLength = val;
      section = 'meta';
      continue;
    }

    // 4. HK Distribution
    const distMatch = line.match(/^(?:在香港的)?分[佈布]\s*[：:]\s*(.*)$/);
    if (distMatch) {
      let val = distMatch[1].trim();
      if (!val && lines[i + 1] && !/^(在香港的飛行期|飛行期|辨認特徵|相似種)/.test(lines[i + 1])) {
        val = lines[++i].trim();
      }
      hkDistribution = val;
      section = 'meta';
      continue;
    }

    // 5. Flight Season
    const flyMatch = line.match(/^(?:在香港的)?飛行期\s*[：:]\s*(.*)$/);
    if (flyMatch) {
      let val = flyMatch[1].trim();
      if (!val && lines[i + 1] && !/^(辨認特徵|相似種)/.test(lines[i + 1])) {
        val = lines[++i].trim();
      }
      flightSeason = val;
      section = 'meta';
      continue;
    }

    // 6. Similar species list
    const simMatch = line.match(/^相似種\s*[：:]\s*(.*)$/);
    if (simMatch) {
      const val = simMatch[1].trim();
      if (val) {
        for (const item of val.split(/[、，,\/／]+/)) {
          const clean = item.trim();
          if (clean) similarSpeciesNames.push(clean);
        }
      }
      section = 'meta';
      continue;
    }

    // 7. Diagnostic traits headers (Male / Female / General)
    const maleMatch = line.match(/^辨認特徵\s*[（(]\s*雄\s*[）)]\s*[：:]?\s*(.*)$/);
    if (maleMatch || /^雄[蟲性]?\s*[：:]\s*$/.test(line)) {
      section = 'male';
      const inline = maleMatch?.[1]?.trim();
      if (inline) traitsMale.push(stripLeadingIndex(inline));
      continue;
    }

    const femaleMatch = line.match(/^辨認特徵\s*[（(]\s*雌\s*[）)]\s*[：:]?\s*(.*)$/);
    if (femaleMatch || /^雌[蟲性]?\s*[：:]\s*$/.test(line)) {
      section = 'female';
      const inline = femaleMatch?.[1]?.trim();
      if (inline) traitsFemale.push(stripLeadingIndex(inline));
      continue;
    }

    const genMatch = line.match(/^辨認特徵\s*[：:]?\s*(.*)$/);
    if (genMatch) {
      section = 'general';
      const inline = genMatch[1].trim();
      if (inline) traitsGeneral.push(stripLeadingIndex(inline));
      continue;
    }

    const noteMatch = line.match(/^(?:備註|附註|生態|補充)\s*[：:]\s*(.*)$/);
    if (noteMatch) {
      section = 'notes';
      if (noteMatch[1].trim()) extraNotes.push(noteMatch[1].trim());
      continue;
    }

    // Append content line into current active section
    if (section === 'male') {
      traitsMale.push(stripLeadingIndex(line));
    } else if (section === 'female') {
      traitsFemale.push(stripLeadingIndex(line));
    } else if (section === 'general') {
      traitsGeneral.push(stripLeadingIndex(line));
    } else if (section === 'notes') {
      extraNotes.push(line);
    } else {
      // Unlabeled trailing text (e.g. photo caption like "雄" / "雌" skip 1-char labels)
      if (line.length > 4 && !/^(雄蟲?|雌蟲?|幼蟲|連結|交配)$/.test(line)) {
        extraNotes.push(line);
      }
    }
  }

  if (!scientificName) return null;

  return {
    id: `hkdf-${url.split('/').pop()}`,
    zhName: zhName || scientificName,
    scientificName,
    habitat,
    bodyLength,
    hkDistribution,
    flightSeason,
    similarSpeciesNames,
    traitsGeneral,
    traitsMale,
    traitsFemale,
    extraNotes,
    sourceUrl: url,
  };
}

function parseVsPage(url, pageTitle, lines) {
  const filtered = lines.filter(
    (l) =>
      l !== '相似物種比較' &&
      l !== pageTitle &&
      !/^(返回|回主頁|HOME)$/i.test(l)
  );

  // Extract species names from title like "Species A vs Species B"
  const titleParts = pageTitle
    .split(/\s+vs\.?\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const entries = [];
  let current = null;

  for (const line of filtered) {
    const isNumbered = /^\d+\s*[.．、)]/.test(line);
    const isTitlePart = titleParts.some(
      (tp) => normalizeZhVariant(tp) === normalizeZhVariant(line)
    );
    const looksLikeSpeciesHeading =
      !isNumbered &&
      line.length >= 2 &&
      line.length <= 20 &&
      !/[，。；：:!]/.test(line) &&
      (isTitlePart || /(蜓|蜻|蟌|娘|蟌屬|蜓屬)$/.test(line));

    if (looksLikeSpeciesHeading) {
      current = { zhName: line, traits: [] };
      entries.push(current);
    } else if (current) {
      current.traits.push(stripLeadingIndex(line));
    }
  }

  if (entries.length < 2) return null;

  return {
    id: `hkdf-vs-${url.split('/').pop()}`,
    title: pageTitle || entries.map((e) => e.zhName).join(' vs '),
    entries,
    sourceUrl: url,
  };
}

async function main() {
  console.log('=== HK Dragonfly (hkdragonfly.com) Structured Ingestor v2.5.0 ===');

  // 1. Load AFCD Odonata checklist from gitignored vault-source for exact taxonomic matching
  const insectsRaw = JSON.parse(
    await fs.readFile(path.join(VAULT_SRC_DIR, 'checklist-insects.json'), 'utf8')
  );
  const odonataRows = insectsRaw.filter((r) => r[5] === 'Odonata');
  console.log(`Loaded ${odonataRows.length} AFCD Odonata official records for cross-linking.`);

  const afcdByExact = new Map();
  const afcdByBin = new Map();
  const afcdByZh = new Map();
  for (const r of odonataRows) {
    const rec = {
      id: r[0],
      scientificName: r[1],
      family: r[7],
      familyZh: r[8],
      genus: r[16] || r[1].split(/\s+/)[0],
      genusZh: r[17] || '',
      zhName: r[10] || '',
    };
    afcdByExact.set(rec.scientificName.toLowerCase(), rec);
    afcdByBin.set(normalizeBinomial(rec.scientificName), rec);
    if (rec.zhName) afcdByZh.set(normalizeZhVariant(rec.zhName), rec);
  }

  // 2. Fetch sitemap URLs
  const sitemapXml = await fetchTextWithRetry(SITEMAP_URL);
  const urls = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  console.log(`Found ${urls.length} URLs in pages-sitemap.xml. Fetching SSR text politely...`);

  const speciesList = [];
  const comparisons = [];
  let fetched = 0;

  const CONCURRENCY = 4;
  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    const batch = urls.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (url) => {
        try {
          const html = await fetchTextWithRetry(url);
          const { pageTitle, lines } = extractMainLines(html);
          return { url, pageTitle, lines };
        } catch (err) {
          console.warn(`   Skip ${url}: ${err.message}`);
          return null;
        }
      })
    );

    for (const item of results) {
      if (!item || item.lines.length === 0) continue;
      fetched++;
      const hasSciName = item.lines.some((l) => /^學名\s*[：:]/.test(l));
      const isVsPage =
        /\bvs\b/i.test(item.pageTitle) ||
        (item.lines[0] === '相似物種比較' && !hasSciName);

      if (hasSciName) {
        const sp = parseSpeciesPage(item.url, item.pageTitle, item.lines);
        if (sp) speciesList.push(sp);
      } else if (isVsPage) {
        const cmp = parseVsPage(item.url, item.pageTitle, item.lines);
        if (cmp) comparisons.push(cmp);
      }
    }

    if ((i + CONCURRENCY) % 40 === 0 || i + CONCURRENCY >= urls.length) {
      console.log(
        `   Processed ${Math.min(i + CONCURRENCY, urls.length)}/${urls.length} pages (species=${speciesList.length}, vs=${comparisons.length})`
      );
    }
    await sleep(220);
  }

  // Deduplicate species by scientificName (keep richest entry if duplicate slug exists)
  const dedupedSpeciesMap = new Map();
  for (const sp of speciesList) {
    const key = sp.scientificName.toLowerCase();
    const prev = dedupedSpeciesMap.get(key);
    const score = (x) =>
      x.traitsGeneral.length + x.traitsMale.length + x.traitsFemale.length + (x.hkDistribution ? 2 : 0);
    if (!prev || score(sp) > score(prev)) {
      dedupedSpeciesMap.set(key, sp);
    }
  }
  const uniqueSpecies = [...dedupedSpeciesMap.values()].sort((a, b) =>
    a.scientificName.localeCompare(b.scientificName)
  );

  // Cross-link species to AFCD Odonata records
  let afcdMatched = 0;
  const hkdfByZh = new Map();
  for (const sp of uniqueSpecies) {
    const hit =
      afcdByExact.get(sp.scientificName.toLowerCase()) ||
      afcdByBin.get(normalizeBinomial(sp.scientificName)) ||
      afcdByZh.get(normalizeZhVariant(sp.zhName));
    if (hit) {
      sp.afcdSpeciesId = hit.id;
      sp.family = hit.family;
      sp.familyZh = hit.familyZh;
      sp.genus = hit.genus;
      sp.genusZh = hit.genusZh;
      afcdMatched++;
    } else {
      sp.genus = sp.scientificName.split(/\s+/)[0] || '';
    }
    hkdfByZh.set(normalizeZhVariant(sp.zhName), sp);
  }

  // Cross-link `vs` comparison entries to scientificName & afcdSpeciesId
  const dedupedVsMap = new Map();
  for (const cmp of comparisons) {
    const key = normalizeZhVariant(cmp.title);
    if (!dedupedVsMap.has(key)) dedupedVsMap.set(key, cmp);
  }
  const uniqueComparisons = [...dedupedVsMap.values()].sort((a, b) =>
    a.title.localeCompare(b.title, 'zh-Hant')
  );
  for (const cmp of uniqueComparisons) {
    for (const entry of cmp.entries) {
      const spHit = hkdfByZh.get(normalizeZhVariant(entry.zhName));
      const afcdHit = afcdByZh.get(normalizeZhVariant(entry.zhName));
      if (spHit) {
        entry.scientificName = spHit.scientificName;
        entry.afcdSpeciesId = spHit.afcdSpeciesId;
        entry.guideSpeciesId = spHit.id;
      } else if (afcdHit) {
        entry.scientificName = afcdHit.scientificName;
        entry.afcdSpeciesId = afcdHit.id;
      }
    }
  }

  const bundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: '香港蜻蜓（HK Dragonfly）',
    sourceSiteUrl: 'https://www.hkdragonfly.com/',
    copyright: '© 2019 by Ernest Chiu, Tom Li & Nelson Wan (hkdragonfly.com)',
    speciesCount: uniqueSpecies.length,
    afcdMatchedCount: afcdMatched,
    comparisonsCount: uniqueComparisons.length,
    species: uniqueSpecies,
    comparisons: uniqueComparisons,
  };

  await fs.mkdir(VAULT_SRC_DIR, { recursive: true });
  await fs.mkdir(EXPORTS_DIR, { recursive: true });

  await fs.writeFile(
    path.join(VAULT_SRC_DIR, 'dragonflies-guide.json'),
    JSON.stringify(bundle, null, 2),
    'utf8'
  );

  // Write local UTF-8 BOM CSV for other local apps
  const csvContent = toCsv(
    [
      'zh_name',
      'scientific_name',
      'family',
      'family_zh',
      'genus',
      'genus_zh',
      'afcd_species_id',
      'body_length',
      'habitat',
      'hk_distribution',
      'flight_season',
      'similar_species',
      'traits_general',
      'traits_male',
      'traits_female',
      'extra_notes',
      'source_url',
      'copyright',
    ],
    uniqueSpecies.map((s) => [
      s.zhName,
      s.scientificName,
      s.family || '',
      s.familyZh || '',
      s.genus || '',
      s.genusZh || '',
      s.afcdSpeciesId || '',
      s.bodyLength,
      s.habitat,
      s.hkDistribution,
      s.flightSeason,
      s.similarSpeciesNames.join('、'),
      s.traitsGeneral.join('；'),
      s.traitsMale.join('；'),
      s.traitsFemale.join('；'),
      s.extraNotes.join('；'),
      s.sourceUrl,
      bundle.copyright,
    ])
  );
  const csvOutPath = path.join(EXPORTS_DIR, 'hkdragonfly_species_guide.csv');
  await fs.writeFile(csvOutPath, csvContent, 'utf8');

  console.log('\n=== Ingest Summary ===');
  console.log(`Fetched pages: ${fetched}`);
  console.log(`Unique dragonfly species parsed: ${uniqueSpecies.length} (matched AFCD Odonata: ${afcdMatched})`);
  console.log(`Unique vs comparison pages parsed: ${uniqueComparisons.length}`);
  console.log(`Saved JSON: data-raw/vault-source/dragonflies-guide.json`);
  console.log(`Saved CSV:  exports/hkdragonfly_species_guide.csv`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
