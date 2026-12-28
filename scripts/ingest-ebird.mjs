/**
 * eBird API 2.0 Hong Kong Ingestion Pipeline for HK BioAtlas v2.10.0
 *
 * Fetches official Cornell Lab of Ornithology eBird data for Hong Kong (region: HK):
 *   1. Official eBird / Clements Taxonomy (zh_HK, en, and zh_TW fallback) [public]
 *   2. Hong Kong All-Time Species List (/v2/product/spplist/HK) [API key]
 *   3. Hong Kong Birding Hotspots (/v2/ref/hotspot/HK) [API key]
 *   4. Hong Kong Recent 14-day Observations (/v2/data/obs/HK/recent?back=14) [API key]
 *   5. Hong Kong Recent 14-day Notable / Rare Observations (/v2/data/obs/HK/recent/notable?back=14&detail=full) [API key]
 *   6. Optional local eBird Basic Dataset (ebd_HK*.txt) streaming monthly frequency parser
 *
 * Security & Portability:
 *   - Uses strictly relative paths from project root (zero hardcoded local paths).
 *   - Reads EBIRD_API_KEY from process.env or gitignored `.env.local`; NEVER logs or writes the key.
 *   - Outputs plaintext vault source to gitignored `data-raw/vault-source/ebird-hk.json`
 *     and local UTF-8 BOM CSV exports to gitignored `exports/ebird_hk_*.csv`.
 */

import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { webcrypto } from 'node:crypto';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const VAULT_SOURCE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');
const EXPORTS_DIR = path.join(PROJECT_ROOT, 'exports');
const OUT_JSON = path.join(VAULT_SOURCE_DIR, 'ebird-hk.json');
const OUT_HOTSPOTS_CSV = path.join(EXPORTS_DIR, 'ebird_hk_hotspots.csv');
const OUT_SPECIES_CSV = path.join(EXPORTS_DIR, 'ebird_hk_species_codes.csv');

const EBIRD_API_BASE = 'https://api.ebird.org/v2';
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

function normalizeBinomialKey(sciName) {
  const cleaned = String(sciName || '')
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const parts = cleaned.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : cleaned;
}

function normalizeCommonEn(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/['’\-]/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCommonZh(s) {
  return String(s || '')
    .replace(/[\s\u3000・·()（）]/g, '')
    .replace(/僞/g, '偽')
    .replace(/鈎/g, '鉤')
    .replace(/峯/g, '峰')
    .replace(/羣/g, '群')
    .replace(/綫/g, '線')
    .replace(/裏/g, '裡')
    .trim();
}

function extractGenus(sciName) {
  const first = String(sciName || '').trim().split(/\s+/)[0] || '';
  return /^[A-Z][a-z-]+$/.test(first) ? first : '';
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function resolveEBirdApiKey() {
  const envKey = (process.env.EBIRD_API_KEY || '').trim();
  if (envKey) return envKey;

  const envLocalPath = path.join(PROJECT_ROOT, '.env.local');
  try {
    const raw = await fs.readFile(envLocalPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (trimmed.startsWith('EBIRD_API_KEY=')) {
        const val = trimmed
          .slice('EBIRD_API_KEY='.length)
          .trim()
          .replace(/^['"]|['"]$/g, '');
        if (val) return val;
      }
    }
  } catch {
    // No .env.local present
  }
  return '';
}

async function fetchJson(url, apiKey, retries = 2) {
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'HK-BioAtlas/2.10.0 (Hong Kong Biodiversity Educational Field Guide)',
  };
  if (apiKey) {
    headers['X-eBirdApiToken'] = apiKey;
  }

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status} for ${url}: ${body.slice(0, 160)}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

async function readVaultSourceOrEncrypted(sourceFilename, encryptedFilename) {
  const plainPath = path.join(VAULT_SOURCE_DIR, sourceFilename);
  try {
    return JSON.parse(await fs.readFile(plainPath, 'utf8'));
  } catch {
    // Fallback for CI runners where gitignored data-raw/vault-source/ is absent:
    // decrypt the committed public/data/vault-*.enc.json in memory using BIOATLAS_VAULT_KEY
    const passphrase = (process.env.BIOATLAS_VAULT_KEY || '').trim();
    if (!passphrase) return null;
    const encPath = path.join(PROJECT_ROOT, 'public', 'data', encryptedFilename);
    const envelope = JSON.parse(await fs.readFile(encPath, 'utf8'));
    const salt = new Uint8Array(Buffer.from(envelope.salt, 'base64'));
    const iv = new Uint8Array(Buffer.from(envelope.iv, 'base64'));
    const ct = new Uint8Array(Buffer.from(envelope.ct, 'base64'));
    const keyMaterial = await webcrypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    const key = await webcrypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations: envelope.iter,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const plainBuf = await webcrypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ct
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }
}

async function loadExistingHkBirds() {
  const existingExact = new Map();
  const existingBinomial = new Map();
  const existingByZh = new Map();
  const existingByEn = new Map();
  const orderZhMap = new Map();
  const familyZhMap = new Map();
  const genusZhMap = new Map();

  function registerCommonLookups(info) {
    const nZh = normalizeCommonZh(info.zh);
    if (nZh && nZh.length >= 2 && CJK_RE.test(nZh) && !existingByZh.has(nZh)) {
      existingByZh.set(nZh, info);
    }
    const nEn = normalizeCommonEn(info.en);
    if (nEn && nEn.length >= 4 && !existingByEn.has(nEn)) {
      existingByEn.set(nEn, info);
    }
  }

  // 1. AFCD Chordata checklist (Aves rows)
  try {
    const rows = await readVaultSourceOrEncrypted(
      'checklist-chordata.json',
      'vault-chordata.enc.json'
    );
    for (const r of rows || []) {
      if (r[6] !== 'Aves') continue;
      const sci = String(r[1] || '').trim();
      const zh = String(r[3] || '').trim();
      const en = String(r[2] || '').trim();
      const order = String(r[8] || '').trim();
      const orderZh = String(r[9] || '').trim();
      const family = String(r[10] || '').trim();
      const familyZh = String(r[11] || '').trim();
      const genus = String(r[14] || extractGenus(sci)).trim();
      const genusZh = String(r[15] || '').trim();

      if (order && orderZh && !orderZhMap.has(order.toLowerCase())) {
        orderZhMap.set(order.toLowerCase(), orderZh);
      }
      if (family && familyZh && !familyZhMap.has(family.toLowerCase())) {
        familyZhMap.set(family.toLowerCase(), familyZh);
      }
      if (genus && genusZh && !genusZhMap.has(genus.toLowerCase())) {
        genusZhMap.set(genus.toLowerCase(), genusZh);
      }

      const info = { id: r[0], sci, zh, en, source: 'afcd_csv' };
      existingExact.set(sci.toLowerCase(), info);
      const bin = normalizeBinomialKey(sci);
      if (bin && !existingBinomial.has(bin)) existingBinomial.set(bin, info);
      registerCommonLookups(info);
    }
  } catch (err) {
    console.warn('Warning: could not read checklist-chordata.json:', err.message);
  }

  // 2. HKBIH added species (Aves / groupId 2)
  try {
    const payload = await readVaultSourceOrEncrypted(
      'hkbih-species.json',
      'vault-hkbih-species.enc.json'
    );
    for (const t of payload?.species || []) {
      if (t[9] !== 'Aves' && t[18] !== 2) continue;
      const sci = String(t[1] || '').trim();
      const zh = String(t[3] || '').trim();
      const en = String(t[4] || '').trim();
      const order = String(t[11] || '').trim();
      const orderZh = String(t[12] || '').trim();
      const family = String(t[13] || '').trim();
      const familyZh = String(t[14] || '').trim();
      const genus = String(t[15] || extractGenus(sci)).trim();
      const genusZh = String(t[16] || '').trim();

      if (order && orderZh && !orderZhMap.has(order.toLowerCase())) {
        orderZhMap.set(order.toLowerCase(), orderZh);
      }
      if (family && familyZh && !familyZhMap.has(family.toLowerCase())) {
        familyZhMap.set(family.toLowerCase(), familyZh);
      }
      if (genus && genusZh && !genusZhMap.has(genus.toLowerCase())) {
        genusZhMap.set(genus.toLowerCase(), genusZh);
      }

      const info = { id: t[0], sci, zh, en, source: 'hkbih' };
      if (!existingExact.has(sci.toLowerCase())) {
        existingExact.set(sci.toLowerCase(), info);
      }
      const bin = normalizeBinomialKey(sci);
      if (bin && !existingBinomial.has(bin)) existingBinomial.set(bin, info);
      registerCommonLookups(info);
    }
  } catch (err) {
    console.warn('Warning: could not read hkbih-species.json:', err.message);
  }

  return {
    existingExact,
    existingBinomial,
    existingByZh,
    existingByEn,
    orderZhMap,
    familyZhMap,
    genusZhMap,
  };
}

async function findLocalEbdFile() {
  if (process.env.EBIRD_EBD_PATH) {
    const p = path.resolve(process.env.EBIRD_EBD_PATH);
    try {
      await fs.access(p);
      return p;
    } catch {
      return null;
    }
  }

  const candidateDirs = [
    path.join(PROJECT_ROOT, 'Reference'),
    path.join(PROJECT_ROOT, 'data-raw'),
  ];

  for (const dir of candidateDirs) {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && /^ebd_HK.*\.txt$/i.test(entry.name)) {
          return path.join(dir, entry.name);
        }
        if (entry.isDirectory()) {
          const subDir = path.join(dir, entry.name);
          const subEntries = await fs.readdir(subDir, { withFileTypes: true }).catch(() => []);
          for (const sub of subEntries) {
            if (sub.isFile() && /^ebd_HK.*\.txt$/i.test(sub.name)) {
              return path.join(subDir, sub.name);
            }
          }
        }
      }
    } catch {
      // Directory missing
    }
  }
  return null;
}

/**
 * Streams a local Hong Kong eBird Basic Dataset (ebd_HK*.txt) TSV file
 * to compute 1–12 month reporting frequencies (%) across complete checklists.
 */
async function parseLocalEbdMonthlyFreq(ebdFilePath) {
  console.log(`Streaming local HK EBD file: ${path.relative(PROJECT_ROOT, ebdFilePath)}`);
  const monthChecklists = Array.from({ length: 12 }, () => new Set());
  const speciesMonthChecklists = new Map();

  const rl = readline.createInterface({
    input: createReadStream(ebdFilePath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let headerIdx = null;
  let lineCount = 0;

  for await (const line of rl) {
    lineCount++;
    if (lineCount === 1) {
      const cols = line.split('\t');
      headerIdx = {
        sci: cols.indexOf('SCIENTIFIC NAME'),
        cat: cols.indexOf('CATEGORY'),
        obsDate: cols.indexOf('OBSERVATION DATE'),
        eventId: cols.indexOf('SAMPLING EVENT IDENTIFIER'),
        allReported: cols.indexOf('ALL SPECIES REPORTED'),
        approved: cols.indexOf('APPROVED'),
      };
      if (headerIdx.sci < 0 || headerIdx.obsDate < 0 || headerIdx.eventId < 0) {
        console.warn('EBD file missing required columns; skipping EBD frequency calculation.');
        return null;
      }
      continue;
    }

    const cols = line.split('\t');
    if (headerIdx.allReported >= 0 && cols[headerIdx.allReported] !== '1') continue;
    if (headerIdx.approved >= 0 && cols[headerIdx.approved] === '0') continue;

    const dateStr = cols[headerIdx.obsDate] || '';
    const monthNum = Number(dateStr.slice(5, 7));
    if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) continue;
    const mIdx = monthNum - 1;

    const eventId = cols[headerIdx.eventId];
    if (!eventId) continue;
    monthChecklists[mIdx].add(eventId);

    if (headerIdx.cat >= 0) {
      const cat = cols[headerIdx.cat];
      if (cat && cat !== 'species' && cat !== 'issf') continue;
    }

    const sciKey = normalizeBinomialKey(cols[headerIdx.sci]);
    if (!sciKey) continue;
    let arr = speciesMonthChecklists.get(sciKey);
    if (!arr) {
      arr = Array.from({ length: 12 }, () => new Set());
      speciesMonthChecklists.set(sciKey, arr);
    }
    arr[mIdx].add(eventId);
  }

  const totalCompleteChecklists = monthChecklists.reduce((s, set) => s + set.size, 0);
  const monthlyFreqBySci = new Map();

  for (const [sciKey, sets] of speciesMonthChecklists.entries()) {
    const freqs = sets.map((set, idx) => {
      const denom = monthChecklists[idx].size;
      if (denom === 0) return 0;
      return Math.round((set.size / denom) * 1000) / 10;
    });
    if (freqs.some((v) => v > 0)) {
      monthlyFreqBySci.set(sciKey, freqs);
    }
  }

  console.log(
    `   [EBD] Parsed ${lineCount.toLocaleString()} rows -> ${totalCompleteChecklists.toLocaleString()} complete HK checklists, ${monthlyFreqBySci.size} species with 1–12 month frequencies.`
  );

  return {
    filename: path.basename(ebdFilePath),
    totalCompleteChecklists,
    speciesWithFreqCount: monthlyFreqBySci.size,
    monthlyFreqBySci,
  };
}

async function main() {
  const apiKey = await resolveEBirdApiKey();
  if (apiKey) {
    console.log('eBird API key detected (loaded securely from environment / .env.local).');
  } else {
    console.warn(
      'Warning: EBIRD_API_KEY not found. Fetching public eBird taxonomy only; HK hotspots/spplist/sightings will be skipped.'
    );
  }

  const existing = await loadExistingHkBirds();
  console.log(
    `Loaded existing HK bird catalog: ${existing.existingExact.size} exact species (${existing.existingBinomial.size} binomials).`
  );

  // 1. Fetch official eBird taxonomies (public endpoints)
  console.log('Fetching eBird / Clements Taxonomy (zh_HK, en, zh_TW fallback)...');
  const [taxZhHk, taxEn, taxZhTw] = await Promise.all([
    fetchJson(`${EBIRD_API_BASE}/ref/taxonomy/ebird?fmt=json&locale=zh_HK`, ''),
    fetchJson(`${EBIRD_API_BASE}/ref/taxonomy/ebird?fmt=json&locale=en`, ''),
    fetchJson(`${EBIRD_API_BASE}/ref/taxonomy/ebird?fmt=json&locale=zh_TW`, ''),
  ]);
  console.log(
    `   [OK] Taxonomy fetched: zh_HK=${taxZhHk.length}, en=${taxEn.length}, zh_TW=${taxZhTw.length}`
  );

  const enByCode = new Map();
  for (const t of taxEn) {
    if (t.speciesCode) enByCode.set(t.speciesCode, t);
  }
  const zhTwByCode = new Map();
  for (const t of taxZhTw) {
    if (t.speciesCode) zhTwByCode.set(t.speciesCode, t);
  }

  const taxByCode = new Map();
  const taxByExactSci = new Map();
  const taxByBinomialSci = new Map();
  const taxSpeciesByZh = new Map();
  const taxSpeciesByEn = new Map();

  for (const t of taxZhHk) {
    if (!t.speciesCode || !t.sciName) continue;
    const enRec = enByCode.get(t.speciesCode);
    const twRec = zhTwByCode.get(t.speciesCode);
    const rawZhHk = String(t.comName || '').trim();
    const rawZhTw = String(twRec?.comName || '').trim();
    const enName = String(enRec?.comName || t.comName || '').trim();

    let zhName = '';
    let zhSource = '';
    if (CJK_RE.test(rawZhHk)) {
      zhName = rawZhHk;
      zhSource = 'eBird (zh_HK)';
    } else if (CJK_RE.test(rawZhTw)) {
      zhName = rawZhTw;
      zhSource = 'eBird (zh_TW)';
    }

    const entry = {
      speciesCode: t.speciesCode,
      sciName: t.sciName.trim(),
      zhName,
      zhSource,
      enName,
      category: t.category || '',
      order: t.order || '',
      familySciName: t.familySciName || '',
      familyComName: enRec?.familyComName || t.familyComName || '',
      taxonOrder: typeof t.taxonOrder === 'number' ? t.taxonOrder : 0,
    };

    taxByCode.set(entry.speciesCode, entry);
    const exactKey = entry.sciName.toLowerCase();
    // Prefer category === 'species' when collisions occur
    if (
      !taxByExactSci.has(exactKey) ||
      (entry.category === 'species' &&
        taxByExactSci.get(exactKey).category !== 'species')
    ) {
      taxByExactSci.set(exactKey, entry);
    }
    const binKey = normalizeBinomialKey(entry.sciName);
    if (
      binKey &&
      (!taxByBinomialSci.has(binKey) ||
        (entry.category === 'species' &&
          taxByBinomialSci.get(binKey).category !== 'species'))
    ) {
      taxByBinomialSci.set(binKey, entry);
    }
    if (entry.category === 'species') {
      const nZh = normalizeCommonZh(entry.zhName);
      if (nZh && nZh.length >= 2 && !taxSpeciesByZh.has(nZh)) {
        taxSpeciesByZh.set(nZh, entry);
      }
      const nEn = normalizeCommonEn(entry.enName);
      if (nEn && nEn.length >= 4 && !taxSpeciesByEn.has(nEn)) {
        taxSpeciesByEn.set(nEn, entry);
      }
    }
  }

  // 2. Fetch HK-specific API endpoints if API key is available
  let hkSpplist = [];
  let rawHotspots = [];
  let rawRecent = [];
  let rawNotable = [];

  if (apiKey) {
    console.log('Fetching eBird Hong Kong endpoints (spplist, hotspots, recent 14d, notable 14d)...');
    [hkSpplist, rawHotspots, rawRecent, rawNotable] = await Promise.all([
      fetchJson(`${EBIRD_API_BASE}/product/spplist/HK`, apiKey),
      fetchJson(`${EBIRD_API_BASE}/ref/hotspot/HK?fmt=json`, apiKey),
      fetchJson(
        `${EBIRD_API_BASE}/data/obs/HK/recent?back=14&sppLocale=zh_HK`,
        apiKey
      ),
      fetchJson(
        `${EBIRD_API_BASE}/data/obs/HK/recent/notable?back=14&detail=full&sppLocale=zh_HK`,
        apiKey
      ),
    ]);
    console.log(
      `   [OK] spplist/HK=${hkSpplist.length}, hotspots=${rawHotspots.length}, recent14d=${rawRecent.length}, notable14d=${rawNotable.length}`
    );
  }

  // 3. Optional local EBD monthly frequency stream
  const ebdFile = await findLocalEbdFile();
  const ebdResult = ebdFile ? await parseLocalEbdMonthlyFreq(ebdFile) : null;

  const hkSpplistSet = new Set(hkSpplist);

  // 4. Build Hong Kong bird `bySci` lookup map + `addedBirds` diff tuples
  const bySci = {};
  const addedBirds = [];
  const addedSciSeen = new Set();

  function attachTaxonToBySci(taxEntry, inHkSpplist) {
    const exactKey = taxEntry.sciName.toLowerCase();
    const binKey = normalizeBinomialKey(taxEntry.sciName);
    const mf = ebdResult?.monthlyFreqBySci.get(binKey);
    const meta = {
      c: taxEntry.speciesCode,
      zh: taxEntry.zhName || undefined,
      en: taxEntry.enName || undefined,
      o: taxEntry.order || undefined,
      f: taxEntry.familySciName || undefined,
      to: taxEntry.taxonOrder || 0,
      hk: inHkSpplist ? 1 : 0,
      ...(mf ? { mf } : {}),
    };
    bySci[exactKey] = meta;
    if (binKey && !bySci[binKey]) {
      bySci[binKey] = meta;
    }
  }

  // 4a. Match all existing AFCD / HKBIH birds to eBird taxonomy
  // Priority: exact sciName -> binomial sciName -> exact zh_HK/zh_TW name -> exact English name (handles Clements genus updates)
  let matchedExistingBirds = 0;
  const matchedEBirdCodes = new Set();
  for (const [exactKey, info] of existing.existingExact.entries()) {
    const binKey = normalizeBinomialKey(info.sci);
    const nZh = normalizeCommonZh(info.zh);
    const nEn = normalizeCommonEn(info.en);
    const tax =
      taxByExactSci.get(exactKey) ||
      taxByBinomialSci.get(binKey) ||
      (nZh ? taxSpeciesByZh.get(nZh) : null) ||
      (nEn ? taxSpeciesByEn.get(nEn) : null) ||
      null;
    if (!tax) continue;
    matchedExistingBirds++;
    matchedEBirdCodes.add(tax.speciesCode);
    attachTaxonToBySci(tax, hkSpplistSet.has(tax.speciesCode));
    // Also index under AFCD's exact scientific name in case of taxonomy split/rename
    if (!bySci[exactKey]) {
      bySci[exactKey] = bySci[tax.sciName.toLowerCase()];
    }
    if (binKey && !bySci[binKey]) {
      bySci[binKey] = bySci[tax.sciName.toLowerCase()];
    }
  }

  // 4b. Process all species in HK spplist: index in bySci + collect missing formal species into addedBirds
  for (const code of hkSpplist) {
    const tax = taxByCode.get(code);
    if (!tax) continue;
    attachTaxonToBySci(tax, true);

    if (tax.category !== 'species') continue;
    if (matchedEBirdCodes.has(tax.speciesCode)) continue;
    const exactKey = tax.sciName.toLowerCase();
    const binKey = normalizeBinomialKey(tax.sciName);
    const nZh = normalizeCommonZh(tax.zhName);
    const nEn = normalizeCommonEn(tax.enName);

    if (
      existing.existingExact.has(exactKey) ||
      existing.existingBinomial.has(binKey) ||
      (nZh && existing.existingByZh.has(nZh)) ||
      (nEn && existing.existingByEn.has(nEn)) ||
      addedSciSeen.has(binKey)
    ) {
      continue;
    }

    addedSciSeen.add(binKey);
    const genus = extractGenus(tax.sciName);
    const orderZh = existing.orderZhMap.get(tax.order.toLowerCase()) || '';
    const familyZh =
      existing.familyZhMap.get(tax.familySciName.toLowerCase()) || '';
    const genusZh = existing.genusZhMap.get(genus.toLowerCase()) || '';

    addedBirds.push([
      `ebird-${tax.speciesCode}`,
      tax.sciName,
      tax.enName,
      tax.zhName,
      tax.zhSource,
      tax.order,
      orderZh,
      tax.familySciName,
      familyZh,
      genus,
      genusZh,
      tax.speciesCode,
      tax.taxonOrder,
    ]);
  }

  addedBirds.sort((a, b) => a[12] - b[12] || a[1].localeCompare(b[1]));

  // 5. Normalize hotspots (sorted by numSpeciesAllTime desc)
  const hotspots = rawHotspots
    .filter((h) => h.locId && typeof h.lat === 'number' && typeof h.lng === 'number')
    .map((h) => ({
      locId: String(h.locId),
      locName: String(h.locName || h.locId),
      lat: Number(h.lat),
      lng: Number(h.lng),
      latestObsDt: String(h.latestObsDt || ''),
      numSpeciesAllTime: Number(h.numSpeciesAllTime || 0),
      numChecklistsAllTime: Number(h.numChecklistsAllTime || 0),
    }))
    .sort(
      (a, b) =>
        b.numSpeciesAllTime - a.numSpeciesAllTime ||
        a.locName.localeCompare(b.locName)
    );

  // 6. Normalize recent & notable sightings (enriching Chinese names consistently)
  function normalizeSighting(obs, isNotable) {
    const code = String(obs.speciesCode || '');
    const sci = String(obs.sciName || '').trim();
    const exactKey = sci.toLowerCase();
    const binKey = normalizeBinomialKey(sci);
    const tax = taxByCode.get(code) || taxByExactSci.get(exactKey) || null;
    const localRec =
      existing.existingExact.get(exactKey) ||
      existing.existingBinomial.get(binKey) ||
      null;

    if (tax && !bySci[exactKey]) {
      attachTaxonToBySci(tax, hkSpplistSet.has(code));
    }

    const obsCom = String(obs.comName || '').trim();
    const comNameZh =
      (localRec?.zh && CJK_RE.test(localRec.zh) ? localRec.zh : '') ||
      (CJK_RE.test(obsCom) ? obsCom : '') ||
      tax?.zhName ||
      '';
    const comNameEn = tax?.enName || localRec?.en || (!CJK_RE.test(obsCom) ? obsCom : '');

    return {
      speciesCode: code,
      sciName: sci,
      comNameZh,
      comNameEn,
      locId: String(obs.locId || ''),
      locName: String(obs.locName || ''),
      obsDt: String(obs.obsDt || ''),
      howMany: typeof obs.howMany === 'number' ? obs.howMany : null,
      lat: typeof obs.lat === 'number' ? obs.lat : null,
      lng: typeof obs.lng === 'number' ? obs.lng : null,
      subId: String(obs.subId || ''),
      isNotable: Boolean(isNotable),
      obsValid: Boolean(obs.obsValid),
      obsReviewed: Boolean(obs.obsReviewed),
      locationPrivate: Boolean(obs.locationPrivate),
      ...(obs.userDisplayName ? { userDisplayName: String(obs.userDisplayName) } : {}),
    };
  }

  const recentSightings = rawRecent
    .filter((o) => o.speciesCode && o.sciName)
    .map((o) => normalizeSighting(o, false))
    .sort((a, b) => b.obsDt.localeCompare(a.obsDt));

  const notableSeen = new Set();
  const notableSightings = [];
  for (const o of rawNotable) {
    if (!o.speciesCode || !o.sciName) continue;
    const dedupeKey = `${o.subId || ''}|${o.speciesCode}|${o.locId || ''}`;
    if (notableSeen.has(dedupeKey)) continue;
    notableSeen.add(dedupeKey);
    notableSightings.push(normalizeSighting(o, true));
  }
  notableSightings.sort((a, b) => b.obsDt.localeCompare(a.obsDt));

  const notableSpeciesCodes = new Set(notableSightings.map((n) => n.speciesCode));
  for (const r of recentSightings) {
    if (notableSpeciesCodes.has(r.speciesCode)) {
      r.isNotable = true;
    }
  }

  const bundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: 'eBird (Cornell Lab of Ornithology) — Hong Kong (Region: HK)',
    sourceUrl: 'https://ebird.org/region/HK',
    apiDocsUrl: 'https://documenter.getpostman.com/view/664302/S1ENwy59',
    recentWindowDays: 14,
    stats: {
      hkSpplistCount: hkSpplist.length,
      matchedExistingBirds,
      addedBirdsCount: addedBirds.length,
      hotspotsCount: hotspots.length,
      recentSightingsCount: recentSightings.length,
      notableSightingsCount: notableSightings.length,
      notableSpeciesCount: notableSpeciesCodes.size,
      hasApiKeyData: Boolean(apiKey),
    },
    ebdMeta: ebdResult
      ? {
          filename: ebdResult.filename,
          totalCompleteChecklists: ebdResult.totalCompleteChecklists,
          speciesWithFreqCount: ebdResult.speciesWithFreqCount,
        }
      : null,
    bySci,
    addedBirds,
    hotspots,
    recentSightings,
    notableSightings,
  };

  await fs.mkdir(VAULT_SOURCE_DIR, { recursive: true });
  await fs.mkdir(EXPORTS_DIR, { recursive: true });

  await fs.writeFile(OUT_JSON, JSON.stringify(bundle), 'utf8');
  const jsonStat = await fs.stat(OUT_JSON);
  console.log(
    `\n[OK] Wrote ${path.relative(PROJECT_ROOT, OUT_JSON)} (${(jsonStat.size / 1024).toFixed(1)} KB)`
  );
  console.log(
    `     Summary: spplist=${hkSpplist.length}, matchedExisting=${matchedExistingBirds}, addedBirds=${addedBirds.length}, hotspots=${hotspots.length}, recent14d=${recentSightings.length}, notable14d=${notableSightings.length} (${notableSpeciesCodes.size} spp.)`
  );

  // Export local UTF-8 BOM CSVs (gitignored in exports/)
  const hotspotsCsvLines = [
    [
      'locId',
      'locName',
      'lat',
      'lng',
      'numSpeciesAllTime',
      'numChecklistsAllTime',
      'latestObsDt',
      'ebirdUrl',
    ].join(','),
    ...hotspots.map((h) =>
      [
        h.locId,
        h.locName,
        h.lat,
        h.lng,
        h.numSpeciesAllTime,
        h.numChecklistsAllTime,
        h.latestObsDt,
        `https://ebird.org/hotspot/${h.locId}`,
      ]
        .map(csvEscape)
        .join(',')
    ),
  ];
  await fs.writeFile(
    OUT_HOTSPOTS_CSV,
    '\uFEFF' + hotspotsCsvLines.join('\r\n') + '\r\n',
    'utf8'
  );

  const uniqueByCode = new Map();
  for (const meta of Object.values(bySci)) {
    if (!uniqueByCode.has(meta.c)) {
      const tax = taxByCode.get(meta.c);
      if (tax) uniqueByCode.set(meta.c, { tax, meta });
    }
  }
  const speciesCsvRows = [...uniqueByCode.values()].sort(
    (a, b) => a.tax.taxonOrder - b.tax.taxonOrder
  );
  const speciesCsvLines = [
    [
      'speciesCode',
      'scientificName',
      'zhName',
      'enName',
      'order',
      'familySciName',
      'taxonOrder',
      'inHkSpplist',
      'ebirdHkUrl',
    ].join(','),
    ...speciesCsvRows.map(({ tax, meta }) =>
      [
        tax.speciesCode,
        tax.sciName,
        tax.zhName,
        tax.enName,
        tax.order,
        tax.familySciName,
        tax.taxonOrder,
        meta.hk ? 'Yes' : 'No',
        `https://ebird.org/species/${tax.speciesCode}/HK`,
      ]
        .map(csvEscape)
        .join(',')
    ),
  ];
  await fs.writeFile(
    OUT_SPECIES_CSV,
    '\uFEFF' + speciesCsvLines.join('\r\n') + '\r\n',
    'utf8'
  );
  console.log(
    `[OK] Exported local CSVs: ${path.relative(PROJECT_ROOT, OUT_HOTSPOTS_CSV)} (${hotspots.length} rows), ${path.relative(PROJECT_ROOT, OUT_SPECIES_CSV)} (${speciesCsvRows.length} rows)`
  );
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
