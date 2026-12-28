/**
 * Enrich Class Insecta scientific names in `data-raw/vault-source/checklist-insects.json`
 * with strictly verifiable Hong Kong trinomial subspecies names.
 *
 * Strict provenance hierarchy (zero guessing, zero unverified synonym promotion):
 *   1. AFCD HKBIH (`bih.gov.hk`, local vault-source + exports cache)
 *   2. AFCD Checklist of Insects of Hong Kong 2nd Ed. Part II host tables
 *   3. HK Dragonfly Guide (`hkdragonfly.com`, local vault-source)
 *   4. iNaturalist Hong Kong (`place_id=7613`, `taxon_id=47158`, `quality_grade=research`,
 *      `rank=subspecies`) — ONLY when all HK Research Grade subspecies observations
 *      for that binomial point unambiguously to a single subspecies.
 *
 * Also syncs `exports/afcd_insects_2nd_ed_taxonomic_list.csv` (gitignored) and writes
 * a full provenance audit report to `data-raw/insect-trinomial-audit.json` (gitignored).
 *
 * Uses strictly relative paths from project root (zero hardcoded local paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const VAULT_SOURCE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');
const INSECTS_PATH = path.join(VAULT_SOURCE_DIR, 'checklist-insects.json');
const HKBIH_PROFILES_PATH = path.join(VAULT_SOURCE_DIR, 'hkbih-profiles.json');
const HKBIH_SPECIES_PATH = path.join(VAULT_SOURCE_DIR, 'hkbih-species.json');
const HOSTS_PLANT_PATH = path.join(VAULT_SOURCE_DIR, 'insect-hosts-plant.json');
const HOSTS_OTHER_PATH = path.join(VAULT_SOURCE_DIR, 'insect-hosts-other.json');
const DRAGONFLIES_PATH = path.join(VAULT_SOURCE_DIR, 'dragonflies-guide.json');
const INSECTS_CSV_PATH = path.join(
  PROJECT_ROOT,
  'exports',
  'afcd_insects_2nd_ed_taxonomic_list.csv'
);
const AUDIT_OUT_PATH = path.join(
  PROJECT_ROOT,
  'data-raw',
  'insect-trinomial-audit.json'
);

const INVALID_EPITHETS = new Set([
  'sp',
  'spp',
  'cf',
  'aff',
  'nr',
  'var',
  'forma',
  'f',
  'subsp',
  'ssp',
  'sensu',
  'auct',
  'group',
  'complex',
  'incertae',
  'sedis',
  'nov',
  'comb',
  'stat',
  'nom',
  'nud',
  'dub',
  'syn',
  'ms',
  'and',
  'or',
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function capitalizeWord(word) {
  const s = String(word || '').trim();
  if (!s) return '';
  return s[0].toUpperCase() + s.slice(1).toLowerCase();
}

/**
 * Parses a clean 2-word binomial (`Genus species`), rejecting `sp.`, hybrids,
 * subgenera, or already-trinomial names.
 */
function parsePureBinomial(raw) {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned || /[()[\]?0-9×]/.test(cleaned)) return null;
  const parts = cleaned.split(' ');
  if (parts.length !== 2) return null;
  const [g, sp] = parts;
  if (!/^[A-Z][a-z-]+$/.test(g)) return null;
  if (!/^[a-z][a-z-]+$/.test(sp) || INVALID_EPITHETS.has(sp)) return null;
  return {
    genus: g,
    species: sp,
    binomial: `${g} ${sp}`,
    key: `${g.toLowerCase()} ${sp.toLowerCase()}`,
  };
}

/**
 * Parses a clean 3-word trinomial (`Genus species subspecies`).
 * Handles optional `subsp.` / `ssp.` marker and lowercased keys from lookup maps.
 */
function parseCleanTrinomial(raw, allowLowercaseGenus = false) {
  let cleaned = String(raw || '')
    .replace(/\s+(?:subsp\.|ssp\.)\s+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /[()[\]?0-9×,]/.test(cleaned)) return null;
  if (/\b(?:var\.|f\.|forma|cf\.|aff\.|nr\.|sp\.|spp\.)\b/i.test(cleaned)) {
    return null;
  }
  const parts = cleaned.split(' ');
  if (parts.length !== 3) return null;
  const g = allowLowercaseGenus ? capitalizeWord(parts[0]) : parts[0];
  const sp = parts[1].toLowerCase();
  const sub = parts[2].toLowerCase();

  if (!/^[A-Z][a-z-]+$/.test(g)) return null;
  if (!/^[a-z][a-z-]+$/.test(sp) || INVALID_EPITHETS.has(sp)) return null;
  if (!/^[a-z][a-z-]+$/.test(sub) || INVALID_EPITHETS.has(sub)) return null;
  if (sub.length < 2 || sp.length < 2) return null;

  return {
    genus: g,
    species: sp,
    subspecies: sub,
    binomial: `${g} ${sp}`,
    trinomial: `${g} ${sp} ${sub}`,
    key: `${g.toLowerCase()} ${sp.toLowerCase()}`,
  };
}

function addCandidate(map, parsed, meta) {
  if (!parsed) return;
  let bucket = map.get(parsed.key);
  if (!bucket) {
    bucket = new Map();
    map.set(parsed.key, bucket);
  }
  if (!bucket.has(parsed.trinomial)) {
    bucket.set(parsed.trinomial, meta);
  }
}

function pickUnambiguous(bucketMap) {
  const result = new Map();
  for (const [binKey, subMap] of bucketMap.entries()) {
    if (subMap.size === 1) {
      const [trinomial, meta] = [...subMap.entries()][0];
      result.set(binKey, { trinomial, ...meta });
    }
  }
  return result;
}

async function collectHkbihCandidates() {
  const bucket = new Map();
  try {
    const profiles = JSON.parse(await fs.readFile(HKBIH_PROFILES_PATH, 'utf8'));
    for (const [sciKey, hkbihId] of Object.entries(profiles.bySci || {})) {
      const parsed = parseCleanTrinomial(sciKey, true);
      if (parsed) {
        addCandidate(bucket, parsed, {
          sourceTier: 'hkbih',
          sourceLabel: 'AFCD HKBIH (bih.gov.hk)',
          hkbihId,
        });
      }
    }
  } catch (err) {
    console.warn('[warn] Could not read hkbih-profiles.json:', err.message);
  }

  try {
    const spFile = JSON.parse(await fs.readFile(HKBIH_SPECIES_PATH, 'utf8'));
    for (const row of spFile.species || []) {
      const parsed = parseCleanTrinomial(row[1], false);
      if (parsed) {
        addCandidate(bucket, parsed, {
          sourceTier: 'hkbih',
          sourceLabel: 'AFCD HKBIH (bih.gov.hk)',
          hkbihId: row[17],
        });
      }
    }
  } catch (err) {
    console.warn('[warn] Could not read hkbih-species.json:', err.message);
  }

  return pickUnambiguous(bucket);
}

async function collectPart2Candidates() {
  const bucket = new Map();
  try {
    const plantRows = JSON.parse(await fs.readFile(HOSTS_PLANT_PATH, 'utf8'));
    for (const row of plantRows) {
      const parsed = parseCleanTrinomial(row[5], false);
      if (parsed) {
        addCandidate(bucket, parsed, {
          sourceTier: 'afcd_part2',
          sourceLabel: `AFCD 昆蟲名錄第二版 Part II P.${row[7] || ''}`.trim(),
          pdfPage: row[7] || null,
        });
      }
    }
  } catch (err) {
    console.warn('[warn] Could not read insect-hosts-plant.json:', err.message);
  }

  try {
    const otherObj = JSON.parse(await fs.readFile(HOSTS_OTHER_PATH, 'utf8'));
    for (const list of [
      otherObj.stored || [],
      otherObj.enemies || [],
      otherObj.vertebrates || [],
    ]) {
      for (const row of list) {
        const parsed = parseCleanTrinomial(row[5], false);
        if (parsed) {
          addCandidate(bucket, parsed, {
            sourceTier: 'afcd_part2',
            sourceLabel: `AFCD 昆蟲名錄第二版 Part II P.${row[7] || ''}`.trim(),
            pdfPage: row[7] || null,
          });
        }
      }
    }
  } catch (err) {
    console.warn('[warn] Could not read insect-hosts-other.json:', err.message);
  }

  return pickUnambiguous(bucket);
}

async function collectDragonflyGuideCandidates() {
  const bucket = new Map();
  try {
    const df = JSON.parse(await fs.readFile(DRAGONFLIES_PATH, 'utf8'));
    for (const sp of df.species || []) {
      const parsed = parseCleanTrinomial(sp.scientificName, false);
      if (parsed) {
        addCandidate(bucket, parsed, {
          sourceTier: 'hkdragonfly',
          sourceLabel: '香港蜻蜓圖鑑 (hkdragonfly.com)',
          sourceUrl: sp.sourceUrl || null,
        });
      }
    }
  } catch (err) {
    console.warn('[warn] Could not read dragonflies-guide.json:', err.message);
  }
  return pickUnambiguous(bucket);
}

async function collectINatHKSubspeciesCandidates(targetBinomialKeys) {
  const bucket = new Map();
  const perPage = 200;
  let page = 1;
  let totalResults = Infinity;
  const candidateSpecies = [];

  // Step 1: Fetch all HK Insecta species that have Research Grade subspecies observations
  while ((page - 1) * perPage < totalResults && page <= 10) {
    const url =
      `https://api.inaturalist.org/v1/observations/species_counts` +
      `?place_id=7613&taxon_id=47158&quality_grade=research&rank=subspecies&per_page=${perPage}&page=${page}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'HK-BioAtlas/2.14.0 (educational-biodiversity-checklist)',
      },
    });
    if (!res.ok) {
      throw new Error(`iNaturalist species_counts HTTP ${res.status} on page ${page}`);
    }
    const json = await res.json();
    totalResults = Number(json.total_results || 0);
    const results = Array.isArray(json.results) ? json.results : [];
    if (results.length === 0) break;

    for (const item of results) {
      const spName = String(item?.taxon?.name || '').trim();
      const parsedBin = parsePureBinomial(spName);
      if (!parsedBin) continue;
      if (!targetBinomialKeys.has(parsedBin.key)) continue;
      candidateSpecies.push({
        speciesTaxonId: item.taxon.id,
        binomialKey: parsedBin.key,
        binomial: parsedBin.binomial,
        rgSubspeciesObsCount: Number(item.count || 0),
      });
    }

    page++;
    if ((page - 1) * perPage < totalResults) {
      await sleep(350);
    }
  }

  console.log(
    `[iNaturalist HK RG] species_counts total=${totalResults}, matching_local_binomials=${candidateSpecies.length}`
  );

  // Step 2: For each matched binomial, inspect its HK Research Grade subspecies observations
  // and accept ONLY when every observed subspecies in HK is unambiguously ONE subspecies.
  let inspected = 0;
  let multiSubspeciesSkipped = 0;
  for (const sp of candidateSpecies) {
    inspected++;
    const obsUrl =
      `https://api.inaturalist.org/v1/observations` +
      `?place_id=7613&taxon_id=${sp.speciesTaxonId}&quality_grade=research&rank=subspecies&per_page=100`;
    const res = await fetch(obsUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'HK-BioAtlas/2.14.0 (educational-biodiversity-checklist)',
      },
    });
    if (!res.ok) {
      console.warn(
        `[warn] iNat observations HTTP ${res.status} for ${sp.binomial} (${sp.speciesTaxonId})`
      );
      await sleep(600);
      continue;
    }
    const json = await res.json();
    const obsList = Array.isArray(json.results) ? json.results : [];
    const totalSubObs = Number(json.total_results || obsList.length);
    const seenSubspecies = new Map();

    for (const obs of obsList) {
      const t = obs?.taxon;
      if (!t || t.rank !== 'subspecies') continue;
      const parsedTri = parseCleanTrinomial(t.name, false);
      if (!parsedTri || parsedTri.key !== sp.binomialKey) continue;
      const prev = seenSubspecies.get(parsedTri.trinomial);
      if (prev) {
        prev.sampledCount++;
      } else {
        seenSubspecies.set(parsedTri.trinomial, {
          parsed: parsedTri,
          inatTaxonId: t.id,
          sampledCount: 1,
        });
      }
    }

    if (seenSubspecies.size === 1) {
      const only = [...seenSubspecies.values()][0];
      addCandidate(bucket, only.parsed, {
        sourceTier: 'inat_hk_rg',
        sourceLabel: `iNaturalist HK 研究級 (Taxon #${only.inatTaxonId}, ${totalSubObs} 筆觀察)`,
        inatTaxonId: only.inatTaxonId,
        inatObsCount: totalSubObs,
        inatUrl: `https://www.inaturalist.org/taxa/${only.inatTaxonId}`,
      });
    } else if (seenSubspecies.size > 1) {
      multiSubspeciesSkipped++;
    }

    if (inspected < candidateSpecies.length) {
      await sleep(280);
    }
  }

  const unambiguous = pickUnambiguous(bucket);
  console.log(
    `[iNaturalist HK RG] inspected=${inspected}, unambiguous_single_subspecies=${unambiguous.size}, ` +
      `skipped_multi_subspecies=${multiSubspeciesSkipped}`
  );
  return {
    unambiguous,
    totalResults,
    matchedBinomials: candidateSpecies.length,
    ambiguousCount: multiSubspeciesSkipped,
  };
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

async function syncLocalInsectsCsv(upgradedByOldName) {
  try {
    const raw = await fs.readFile(INSECTS_CSV_PATH, 'utf8');
    const hasBom = raw.startsWith('\uFEFF');
    const body = hasBom ? raw.slice(1) : raw;
    const eol = body.includes('\r\n') ? '\r\n' : '\n';
    const lines = body.split(/\r?\n/);
    if (lines.length < 2) return 0;

    let updatedCsvRows = 0;
    const outLines = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) {
        outLines.push(line);
        continue;
      }
      const cols = parseCsvLine(line);
      const oldSci = cols[0];
      const match = upgradedByOldName.get(oldSci);
      if (match && cols[2] === 'Insecta') {
        cols[0] = match.newName;
        // Increment synonyms_count column (index 21) to match checklist-insects.json
        if (cols.length > 21 && match.newSynonymsCount != null) {
          cols[21] = String(match.newSynonymsCount);
        }
        updatedCsvRows++;
        outLines.push(cols.map(escapeCsvCell).join(','));
      } else {
        outLines.push(line);
      }
    }

    const finalText = (hasBom ? '\uFEFF' : '') + outLines.join(eol);
    await fs.writeFile(INSECTS_CSV_PATH, finalText, 'utf8');
    return updatedCsvRows;
  } catch (err) {
    console.warn('[warn] Could not sync local insects CSV:', err.message);
    return 0;
  }
}

async function main() {
  const skipInat = process.argv.includes('--offline');
  const insects = JSON.parse(await fs.readFile(INSECTS_PATH, 'utf8'));

  let existingTrinomials = 0;
  for (const r of insects) {
    if (r[3] === 'Insecta' && parseCleanTrinomial(r[1], false)) {
      existingTrinomials++;
    }
  }
  console.log(
    `Loaded ${insects.length} insect rows (existing Class Insecta trinomials: ${existingTrinomials})`
  );

  const hkbihMap = await collectHkbihCandidates();
  const part2Map = await collectPart2Candidates();
  const dfMap = await collectDragonflyGuideCandidates();
  let inatMap = new Map();
  let inatMeta = { totalResults: 0, matchedBinomials: 0, ambiguousCount: 0 };

  // Build set of remaining pure-binomial Class Insecta keys not already resolved by local official sources
  const remainingBinomialKeys = new Set();
  for (const row of insects) {
    if (row[3] !== 'Insecta') continue;
    const parsedBin = parsePureBinomial(row[1]);
    if (!parsedBin) continue;
    if (
      hkbihMap.has(parsedBin.key) ||
      part2Map.has(parsedBin.key) ||
      dfMap.has(parsedBin.key)
    ) {
      continue;
    }
    remainingBinomialKeys.add(parsedBin.key);
  }

  if (!skipInat && remainingBinomialKeys.size > 0) {
    const inatRes = await collectINatHKSubspeciesCandidates(
      remainingBinomialKeys
    );
    inatMap = inatRes.unambiguous;
    inatMeta = {
      totalResults: inatRes.totalResults,
      matchedBinomials: inatRes.matchedBinomials,
      ambiguousCount: inatRes.ambiguousCount,
    };
  }

  console.log(
    `Candidate pools: HKBIH=${hkbihMap.size}, PartII=${part2Map.size}, HKDragonfly=${dfMap.size}, iNatHK_RG=${inatMap.size}`
  );

  // Track existing scientific names so we never create duplicate trinomials
  const existingSciLower = new Set(
    insects.map((r) => String(r[1] || '').trim().toLowerCase())
  );

  const upgrades = [];
  const countsByTier = {
    hkbih: 0,
    afcd_part2: 0,
    hkdragonfly: 0,
    inat_hk_rg: 0,
  };
  const upgradedByOldName = new Map();

  for (const row of insects) {
    if (row[3] !== 'Insecta') continue;
    const parsedBin = parsePureBinomial(row[1]);
    if (!parsedBin) continue;

    const candidate =
      hkbihMap.get(parsedBin.key) ||
      part2Map.get(parsedBin.key) ||
      dfMap.get(parsedBin.key) ||
      inatMap.get(parsedBin.key);

    if (!candidate) continue;
    const newSciLower = candidate.trinomial.toLowerCase();
    if (existingSciLower.has(newSciLower)) continue;

    const oldSci = row[1];
    row[1] = candidate.trinomial;
    existingSciLower.add(newSciLower);

    const syns = Array.isArray(row[13]) ? row[13] : [];
    const provenanceTag = `${oldSci}（原二名記法；三名亞種出處：${candidate.sourceLabel}）`;
    if (!syns.some((s) => String(s).startsWith(`${oldSci}（原二名記法`))) {
      syns.push(provenanceTag);
    }
    row[13] = syns;

    countsByTier[candidate.sourceTier]++;
    upgradedByOldName.set(oldSci, {
      newName: candidate.trinomial,
      newSynonymsCount: syns.length,
    });
    upgrades.push({
      id: row[0],
      order: row[5],
      family: row[7],
      zhName: row[10] || '',
      oldScientificName: oldSci,
      newScientificName: candidate.trinomial,
      sourceTier: candidate.sourceTier,
      sourceLabel: candidate.sourceLabel,
      inatTaxonId: candidate.inatTaxonId ?? null,
      inatObsCount: candidate.inatObsCount ?? null,
      hkbihId: candidate.hkbihId ?? null,
    });
  }

  await fs.writeFile(INSECTS_PATH, JSON.stringify(insects), 'utf8');
  const updatedCsvRows = await syncLocalInsectsCsv(upgradedByOldName);

  const finalTrinomials = insects.filter(
    (r) => r[3] === 'Insecta' && parseCleanTrinomial(r[1], false)
  ).length;

  const auditReport = {
    generatedAt: new Date().toISOString(),
    totalInsectRows: insects.length,
    beforeClassInsectaTrinomials: existingTrinomials,
    afterClassInsectaTrinomials: finalTrinomials,
    newlyUpgradedCount: upgrades.length,
    countsByTier,
    inatMeta,
    updatedLocalCsvRows: updatedCsvRows,
    upgrades,
  };
  await fs.writeFile(
    AUDIT_OUT_PATH,
    JSON.stringify(auditReport, null, 2),
    'utf8'
  );

  console.log('\n=== Insecta Trinomial Enrichment Complete ===');
  console.log(`Before: ${existingTrinomials} -> After: ${finalTrinomials} (+${upgrades.length})`);
  console.log('By tier:', countsByTier);
  console.log(`Synced local CSV rows: ${updatedCsvRows}`);
  console.log('Sample upgrades:');
  for (const u of upgrades.slice(0, 15)) {
    console.log(
      `  [${u.sourceTier}] ${u.oldScientificName} -> ${u.newScientificName} (${u.zhName || u.family}) | ${u.sourceLabel}`
    );
  }
}

main().catch((err) => {
  console.error('[enrich-insect-trinomials] Failed:', err);
  process.exit(1);
});
