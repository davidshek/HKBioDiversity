/**
 * Updates Hong Kong Odonata (dragonfly & damselfly) Chinese names, scientific names,
 * families, and genus Chinese names in `data-raw/vault-source/checklist-insects.json`
 * and `data-raw/vault-source/dragonflies-guide.json` based on:
 *   `Reference/HKdragonflies_namechanges_book-AFCD2011_vs_updated list.xlsx`
 *   (Author: Dr. So Ying Kin Ken, Date: 6/5/2021, 129 HK Odonata species).
 *
 * Strictly preserves:
 *   - All AFCD 2011 former Chinese names, former scientific names, and former family names
 *     inside `synonyms` so users can search by old names and inspect taxonomic history.
 *   - Existing valid trinomial subspecies names (4 taxa where checklist already has trinomials).
 *   - Syncs local gitignored `exports/afcd_insects_2nd_ed_taxonomic_list.csv`.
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
  'HKdragonflies_namechanges_book-AFCD2011_vs_updated list.xlsx'
);
const INSECTS_PATH = path.join(
  PROJECT_ROOT,
  'data-raw',
  'vault-source',
  'checklist-insects.json'
);
const DRAGONFLIES_GUIDE_PATH = path.join(
  PROJECT_ROOT,
  'data-raw',
  'vault-source',
  'dragonflies-guide.json'
);
const INSECTS_CSV_PATH = path.join(
  PROJECT_ROOT,
  'exports',
  'afcd_insects_2nd_ed_taxonomic_list.csv'
);
const AUDIT_OUT_PATH = path.join(
  PROJECT_ROOT,
  'data-raw',
  'hk-dragonfly-updates-audit.json'
);

/** Minimal pure-Node ZIP entry extractor for standard `.xlsx` files */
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
    if (compMethod === 0) {
      entries.set(name, rawSlice);
    } else if (compMethod === 8) {
      entries.set(name, zlib.inflateRawSync(rawSlice));
    }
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
    const inner = m[1];
    let text = '';
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm;
    while ((tm = tRe.exec(inner)) !== null) {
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
    const inner = rm[2];
    const cells = {};
    // Correctly skip self-closing empty cells `<c r="A4" s="12"/>` so they never swallow the next cell!
    const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while ((cm = cRe.exec(inner)) !== null) {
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
  const parts = String(s || '')
    .trim()
    .toLowerCase()
    .split(/\s+/);
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : parts[0] || '';
}

function isTrinomial(s) {
  const parts = String(s || '')
    .trim()
    .split(/\s+/);
  return (
    parts.length === 3 &&
    /^[A-Z][a-z-]+$/.test(parts[0]) &&
    /^[a-z-]+$/.test(parts[1]) &&
    /^[a-z-]+$/.test(parts[2])
  );
}

/** Authoritative HK Odonata family Chinese -> canonical Latin family */
const FAMILY_ZH_TO_LATIN = {
  大溪蟌科: 'Philogangidae',
  色蟌科: 'Calopterygidae',
  扁蟌科: 'Platystictidae',
  扇山蟌科: 'Rhipidolestidae',
  扇蟌科: 'Platycnemididae',
  絲蟌科: 'Lestidae',
  溪蟌科: 'Euphaeidae',
  鼻蟌科: 'Chlorocyphidae',
  蟌科: 'Coenagrionidae',
  大偽蜻科: 'Macromiidae',
  大蜓科: 'Cordulegastridae',
  春蜓科: 'Gomphidae',
  蜓科: 'Aeshnidae',
  綜偽蜻科: 'Synthemistidae',
  蜻科: 'Libellulidae',
};

/** Standardized Hong Kong Odonata genus Chinese names aligned with Dr. So (2021) & Translation sheet */
const GENUS_ZH_CORRECTIONS = {
  Philoganga: '大溪蟌屬',
  Agriomorpha: '野蟌屬',
  Rhipidolestes: '扇山蟌屬',
  Coeliccia: '長腹扇蟌屬',
  Prodasineura: '微橋原蟌屬',
  Pseudocopera: '擬狹扇蟌屬',
  Euthygomphus: '簡尾春蜓屬',
  Macromidia: '中偽蜻屬',
  Onychargia: '同痣蟌屬',
};

/** Former scientific names (AFCD 2011 book) for the 6 highlighted species-name changes */
const FORMER_SCIENTIFIC_NAMES = {
  'pseudocopera ciliata': 'Copera ciliata',
  'heliocypha perforata': 'Rhinocypha perforata',
  'aciagrion approximans': 'Aciagrion tillyardi',
  'ischnura rufostigma': 'Ischnura rufostigma group / Ischnura mildredae',
  'euthygomphus koxingai': 'Anisogomphus koxingai',
  'onychothemis tonkinensis': 'Onychothemis testacea tonkinensis',
};

function addUniqueNote(arr, note) {
  if (!note) return;
  if (!arr.includes(note)) arr.push(note);
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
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

async function main() {
  const xlsxBuf = await fs.readFile(XLSX_PATH);
  const entries = unzipEntries(xlsxBuf);
  const ss = parseSharedStrings(
    entries.get('xl/sharedStrings.xml').toString('utf8')
  );
  const sheetRows = parseSheetRows(
    entries.get('xl/worksheets/sheet1.xml').toString('utf8'),
    ss
  );

  const excelSpecies = [];
  for (const { rowNum, cells } of sheetRows) {
    if (rowNum < 3 || !cells.C) continue;
    excelSpecies.push({
      rowNum,
      oldZh: (cells.A || '').trim(),
      newZh: (cells.B || '').trim(),
      sci: (cells.C || '').trim(),
      suborderZh: (cells.D || '').trim(),
      oldFamZh: (cells.E || '').trim(),
      newFamZh: (cells.F || '').trim(),
    });
  }
  console.log(`Parsed ${excelSpecies.length} HK Odonata rows from Dr. So (2021) Excel.`);

  const insects = JSON.parse(await fs.readFile(INSECTS_PATH, 'utf8'));
  const odoInsects = insects.filter((r) => r[5] === 'Odonata');

  // Index current Odonata rows by normalized binomial + synonyms
  const byBin = new Map();
  const bySynBin = new Map();
  for (const r of odoInsects) {
    const b = normBinomial(r[1]);
    if (!byBin.has(b)) byBin.set(b, r);
    for (const syn of r[13] || []) {
      const sb = normBinomial(syn);
      if (sb && !bySynBin.has(sb)) bySynBin.set(sb, r);
    }
  }

  const auditChanges = [];
  const csvPatchById = new Map();

  for (const item of excelSpecies) {
    const targetBin = normBinomial(item.sci);
    let row = byBin.get(targetBin) || bySynBin.get(targetBin);
    // Special known spelling correction in AFCD PDF: Anax nigrofasciatus nigrofaciatus
    if (!row && targetBin === 'anax nigrofasciatus') {
      row = odoInsects.find((r) =>
        r[1].toLowerCase().startsWith('anax nigrofasciatus')
      );
    }
    // Special known binomial -> trinomial upgrade: Brachydiplax flavovittata -> Brachydiplax chalybea flavovittata
    if (!row && targetBin === 'brachydiplax chalybea') {
      row = odoInsects.find((r) =>
        r[1].toLowerCase().startsWith('brachydiplax flavovittata')
      );
    }
    if (!row) continue;

    const before = {
      id: row[0],
      sci: row[1],
      family: row[7],
      familyZh: row[8],
      zhName: row[10],
      genus: row[16],
      genusZh: row[17],
    };
    const syns = Array.isArray(row[13]) ? row[13] : [];
    const changes = [];

    // 1. Scientific name update (fix typos / upgrade to trinomial; preserve existing valid trinomials!)
    const excelIsTri = isTrinomial(item.sci);
    const currentIsTri = isTrinomial(row[1]);
    const shouldUpdateSci =
      row[1].trim() !== item.sci &&
      (excelIsTri || !currentIsTri) &&
      !item.sci.endsWith('sp.');

    if (shouldUpdateSci) {
      const oldSci = row[1];
      row[1] = item.sci;
      addUniqueNote(syns, `舊學名（原名錄）：${oldSci}`);
      changes.push(`sci: ${oldSci} -> ${item.sci}`);
    }

    // Record known AFCD 2011 former scientific name if applicable
    const formerSci = FORMER_SCIENTIFIC_NAMES[targetBin];
    if (formerSci) {
      addUniqueNote(syns, `舊學名（香港蜻蜓書 AFCD 2011）：${formerSci}`);
    }

    // 2. Chinese name update (normalize 僞 -> 偽 for consistency)
    const normalizedNewZh =
      item.newZh && item.newZh !== '-'
        ? item.newZh.replace(/僞/g, '偽')
        : '';
    if (normalizedNewZh && row[10] !== normalizedNewZh) {
      const prevZh = row[10];
      row[10] = normalizedNewZh;
      row[14] = 'Dr. So (2021) 香港蜻蜓更新名錄';
      if (prevZh && prevZh !== normalizedNewZh) {
        addUniqueNote(syns, `舊中文名（原名錄）：${prevZh}`);
      }
      changes.push(`zhName: ${prevZh || '(空)'} -> ${normalizedNewZh}`);
    }

    // Always preserve AFCD 2011 old Chinese name if distinct from new Chinese name
    const normalizedOldZh = item.oldZh ? item.oldZh.replace(/僞/g, '偽') : '';
    if (normalizedOldZh && normalizedOldZh !== row[10]) {
      addUniqueNote(syns, `舊中文名（香港蜻蜓書 AFCD 2011）：${normalizedOldZh}`);
    }

    // 3. Family update (both Latin family and HK Chinese family name)
    const targetFamZh = item.newFamZh.replace(/僞/g, '偽');
    const targetFamLatin = FAMILY_ZH_TO_LATIN[targetFamZh];
    if (targetFamLatin && (row[7] !== targetFamLatin || row[8] !== targetFamZh)) {
      const oldFam = `${row[7]} (${row[8]})`;
      row[7] = targetFamLatin;
      row[8] = targetFamZh;
      addUniqueNote(
        syns,
        `舊科名（香港蜻蜓書 AFCD 2011）：${item.oldFamZh || oldFam}`
      );
      changes.push(`family: ${oldFam} -> ${targetFamLatin} (${targetFamZh})`);
    } else if (item.oldFamZh && item.oldFamZh !== item.newFamZh) {
      addUniqueNote(
        syns,
        `舊科名（香港蜻蜓書 AFCD 2011）：${item.oldFamZh}`
      );
    }

    // 4. Genus alignment & standardized HK Chinese genus name
    const genusFromSci = row[1].trim().split(/\s+/)[0];
    if (genusFromSci && row[16] !== genusFromSci) {
      row[16] = genusFromSci;
    }
    const desiredGenusZh = GENUS_ZH_CORRECTIONS[row[16]];
    if (desiredGenusZh && row[17] !== desiredGenusZh) {
      const prevGZh = row[17];
      row[17] = desiredGenusZh;
      changes.push(`genusZh: ${prevGZh || '(空)'} -> ${desiredGenusZh}`);
    }

    row[13] = syns;
    if (changes.length > 0 || syns.length > 0) {
      csvPatchById.set(before.sci, {
        newSci: row[1],
        family: row[7],
        familyZh: row[8],
        genus: row[16],
        genusZh: row[17],
        zhName: row[10],
        zhNameSource: row[14],
        synonymsCount: syns.length,
      });
    }
    if (changes.length > 0) {
      auditChanges.push({
        id: row[0],
        sci: row[1],
        zhName: row[10],
        changes,
      });
    }
  }

  // Also ensure Macromia amphigena (afcd-in-7760) in checklist-insects moves to Macromiidae (大偽蜻科)
  // so Macromia is never split across Corduliidae and Macromiidae
  for (const row of odoInsects) {
    if (row[16] === 'Macromia' && row[7] !== 'Macromiidae') {
      const prev = `${row[7]} (${row[8]})`;
      row[7] = 'Macromiidae';
      row[8] = '大偽蜻科';
      const syns = Array.isArray(row[13]) ? row[13] : [];
      addUniqueNote(syns, '舊科名：Corduliidae（偽蜻科）');
      row[13] = syns;
      csvPatchById.set(row[1], {
        newSci: row[1],
        family: row[7],
        familyZh: row[8],
        genus: row[16],
        genusZh: row[17],
        zhName: row[10],
        zhNameSource: row[14],
        synonymsCount: syns.length,
      });
      auditChanges.push({
        id: row[0],
        sci: row[1],
        zhName: row[10],
        changes: [`family: ${prev} -> Macromiidae (大偽蜻科)`],
      });
    }
  }

  await fs.writeFile(INSECTS_PATH, JSON.stringify(insects), 'utf8');

  // Sync dragonflies-guide.json (hkdragonfly.com) so family/genus/zhName stay consistent
  let updatedGuideCount = 0;
  try {
    const dfGuide = JSON.parse(
      await fs.readFile(DRAGONFLIES_GUIDE_PATH, 'utf8')
    );
    const updatedById = new Map(odoInsects.map((r) => [r[0], r]));
    for (const sp of dfGuide.species || []) {
      const matched =
        (sp.afcdSpeciesId && updatedById.get(sp.afcdSpeciesId)) ||
        byBin.get(normBinomial(sp.scientificName));
      if (!matched) continue;
      let dirty = false;
      if (matched[7] && sp.family !== matched[7]) {
        sp.family = matched[7];
        dirty = true;
      }
      if (matched[8] && sp.familyZh !== matched[8]) {
        sp.familyZh = matched[8];
        dirty = true;
      }
      if (matched[16] && sp.genus !== matched[16]) {
        sp.genus = matched[16];
        dirty = true;
      }
      if (matched[17] && sp.genusZh !== matched[17]) {
        sp.genusZh = matched[17];
        dirty = true;
      }
      if (dirty) updatedGuideCount++;
    }
    await fs.writeFile(
      DRAGONFLIES_GUIDE_PATH,
      JSON.stringify(dfGuide),
      'utf8'
    );
  } catch (err) {
    console.warn('[warn] Could not sync dragonflies-guide.json:', err.message);
  }

  // Sync local gitignored insects taxonomic CSV
  let updatedCsvRows = 0;
  try {
    const raw = await fs.readFile(INSECTS_CSV_PATH, 'utf8');
    const hasBom = raw.startsWith('\uFEFF');
    const body = hasBom ? raw.slice(1) : raw;
    const eol = body.includes('\r\n') ? '\r\n' : '\n';
    const lines = body.split(/\r?\n/);
    const outLines = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) {
        outLines.push(line);
        continue;
      }
      const cols = parseCsvLine(line);
      const patch = csvPatchById.get(cols[0]);
      if (patch && cols[4] === 'Odonata') {
        cols[0] = patch.newSci;
        cols[10] = patch.family;
        cols[11] = patch.familyZh;
        cols[15] = patch.genus;
        cols[16] = patch.genusZh;
        cols[18] = patch.zhName;
        cols[19] = patch.zhNameSource || cols[19];
        cols[21] = String(patch.synonymsCount);
        updatedCsvRows++;
        outLines.push(cols.map(escapeCsvCell).join(','));
      } else {
        outLines.push(line);
      }
    }
    await fs.writeFile(
      INSECTS_CSV_PATH,
      (hasBom ? '\uFEFF' : '') + outLines.join(eol),
      'utf8'
    );
  } catch (err) {
    console.warn('[warn] Could not sync insects CSV:', err.message);
  }

  const audit = {
    generatedAt: new Date().toISOString(),
    sourceFile: 'Reference/HKdragonflies_namechanges_book-AFCD2011_vs_updated list.xlsx',
    excelRows: excelSpecies.length,
    updatedChecklistRows: auditChanges.length,
    updatedDragonflyGuideRows: updatedGuideCount,
    updatedLocalCsvRows: updatedCsvRows,
    changes: auditChanges,
  };
  await fs.writeFile(AUDIT_OUT_PATH, JSON.stringify(audit, null, 2), 'utf8');

  console.log('\n=== HK Dragonflies Update Complete ===');
  console.log(
    `Updated checklist rows: ${auditChanges.length}, dragonfly guide rows: ${updatedGuideCount}, CSV rows: ${updatedCsvRows}`
  );
  for (const c of auditChanges) {
    console.log(`  [${c.id}] ${c.sci} (${c.zhName}): ${c.changes.join(' | ')}`);
  }
}

main().catch((err) => {
  console.error('[update-hk-dragonflies-from-xlsx] Failed:', err);
  process.exit(1);
});
