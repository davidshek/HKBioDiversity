#!/usr/bin/env node
/**
 * HK BioAtlas — 《香港物種探索》Hong Kong Biodiversity Newsletter (Issues 1–28) Ingestor
 *
 * Extracts full digital text across all 26 PDF files (504 pages) in
 * `Reference/香港物種探索/`, parses Issue 26 supplementary Excel tables
 * (`HKBiodiv26_Tables_S1_S2.xlsx`) and figures (`HKBiodiv26_Fig_S1.png`,
 * `HKbiodiv26_Fig_S2.png`), matches mentioned species against all 15,712
 * official species in HK BioAtlas (Latin scientific names, synonyms &
 * unambiguous Traditional Chinese names), classifies useful diagnostic /
 * ecological / distribution excerpts for SpeciesDetailModal, and writes:
 *   1) data-raw/vault-source/literature-index.json
 *   2) data-raw/vault-source/literature-full.json
 *
 * Strictly relative paths (zero hardcoded local absolute paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const REF_DIR = path.join(PROJECT_ROOT, 'Reference', '香港物種探索');
const VAULT_SOURCE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

// Common Chinese terms that could cause false-positive species matches if matched alone
const ZH_STOPWORDS = new Set([
  '蝴蝶',
  '蜻蜓',
  '蜘蛛',
  '海龜',
  '青蛙',
  '水蛇',
  '草龜',
  '黑魚',
  '白花',
  '水稻',
  '大豆',
  '小麥',
  '大蒜',
  '木瓜',
  '山竹',
  '香港',
  '自然',
  '保護',
  '生態',
  '植物',
  '動物',
  '昆蟲',
  '鳥類',
  '魚類',
  '兩棲類',
  '爬行類',
  '哺乳類',
  '無脊椎動物',
  '紅樹林',
  '濕地',
  '米埔',
  '大埔',
  '西貢',
  '大嶼山',
]);

function normalizeSci(sci) {
  return String(sci || '')
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeBinomial(sci) {
  const n = normalizeSci(sci);
  const parts = n.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : n;
}

// ============================================================================
// Pure-Node Minimal ZIP + XLSX Parser (zero extra npm dependencies)
// ============================================================================
function readZipEntries(buf) {
  // Locate End of Central Directory (signature 0x06054b50)
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid ZIP/XLSX file (missing EOCD)');

  const cdEntries = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const files = new Map();

  for (let i = 0; i < cdEntries; i++) {
    if (buf.readUInt32LE(cdOffset) !== 0x02014b50) break;
    const method = buf.readUInt16LE(cdOffset + 10);
    const compSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);
    const name = buf
      .subarray(cdOffset + 46, cdOffset + 46 + nameLen)
      .toString('utf8');

    const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compSize);

    let data;
    if (method === 0) {
      data = rawSlice;
    } else if (method === 8) {
      data = zlib.inflateRawSync(rawSlice);
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);
    }
    files.set(name, data);
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function colRefToIndex(ref) {
  const letters = ref.replace(/\d+/g, '');
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function excelSerialToIsoDate(serial) {
  const n = Number(serial);
  if (!Number.isFinite(n) || n < 30000 || n > 60000) return String(serial);
  const utcMs = Math.round((n - 25569) * 86400 * 1000);
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function parseXlsxFile(filePath) {
  const buf = await fs.readFile(filePath);
  const zip = readZipEntries(buf);

  // Shared strings
  const sharedStrings = [];
  const ssXml = zip.get('xl/sharedStrings.xml')?.toString('utf8') || '';
  const siMatches = ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g);
  for (const m of siMatches) {
    const parts = Array.from(m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map(
      (t) => decodeXmlEntities(t[1])
    );
    sharedStrings.push(parts.join(''));
  }

  // Workbook sheet names & relationship IDs
  const wbXml = zip.get('xl/workbook.xml')?.toString('utf8') || '';
  const relsXml = zip.get('xl/_rels/workbook.xml.rels')?.toString('utf8') || '';
  const relTarget = new Map();
  for (const m of relsXml.matchAll(
    /<Relationship[^>]+Id="([^"]+)"[^>]+Target="([^"]+)"/g
  )) {
    relTarget.set(m[1], m[2].replace(/^\/?/, ''));
  }

  const sheets = [];
  for (const m of wbXml.matchAll(
    /<sheet[^>]+name="([^"]+)"[^>]+r:id="([^"]+)"/g
  )) {
    const sheetName = decodeXmlEntities(m[1]);
    const target = relTarget.get(m[2]);
    if (!target) continue;
    const xmlPath = target.startsWith('xl/') ? target : `xl/${target}`;
    const sheetXml = zip.get(xmlPath)?.toString('utf8') || '';

    const rows = [];
    let maxCol = 0;
    for (const rm of sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const rowCells = [];
      for (const cm of rm[1].matchAll(
        /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g
      )) {
        const attrs = cm[1];
        const inner = cm[2] || '';
        const refMatch = attrs.match(/r="([A-Z]+\d+)"/);
        if (!refMatch) continue;
        const colIdx = colRefToIndex(refMatch[1]);
        if (colIdx + 1 > maxCol) maxCol = colIdx + 1;

        const typeMatch = attrs.match(/t="([^"]+)"/);
        const cellType = typeMatch ? typeMatch[1] : '';
        const styleMatch = attrs.match(/s="(\d+)"/);
        const styleIdx = styleMatch ? Number(styleMatch[1]) : -1;

        let val = '';
        if (cellType === 's') {
          const vm = inner.match(/<v>([^<]*)<\/v>/);
          val = vm ? sharedStrings[Number(vm[1])] ?? '' : '';
        } else if (cellType === 'inlineStr') {
          const tm = Array.from(inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map(
            (t) => decodeXmlEntities(t[1])
          );
          val = tm.join('');
        } else {
          const vm = inner.match(/<v>([^<]*)<\/v>/);
          if (vm) {
            const rawNum = vm[1].trim();
            // Convert Excel serial date in Table S1 column C (index 2, 5-digit serial ~43700-44100)
            if (colIdx === 2 && /^4[2345]\d{3}$/.test(rawNum) && styleIdx >= 0) {
              val = excelSerialToIsoDate(rawNum);
            } else {
              val = rawNum;
            }
          }
        }
        rowCells[colIdx] = val.trim();
      }
      if (rowCells.some((c) => c && c.length > 0)) {
        rows.push(rowCells);
      }
    }

    const normalizedRows = rows.map((r) => {
      const out = [];
      for (let c = 0; c < maxCol; c++) out.push(r[c] ?? '');
      return out;
    });

    sheets.push({ name: sheetName, rows: normalizedRows });
  }
  return sheets;
}

// ============================================================================
// Column-Aware PDF Text Reconstructor (pdfjs-dist)
// ============================================================================
function reconstructPageText(textContent, pageWidth) {
  const rawItems = [];
  for (const item of textContent.items) {
    if (!item || typeof item.str !== 'string') continue;
    const str = item.str.replace(/\u0000/g, '');
    if (!str.trim()) continue;
    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const w = item.width ?? 0;
    const h = Math.abs(item.transform?.[3] ?? item.height ?? 10) || 10;
    rawItems.push({ str, x, y, w, h });
  }
  if (rawItems.length === 0) return '';

  // Detect whether the page has a genuine 2-column layout by checking how few items cross the center gutter
  const midX = pageWidth * 0.5;
  let leftOnly = 0;
  let rightOnly = 0;
  let crossing = 0;
  for (const it of rawItems) {
    const xEnd = it.x + it.w;
    if (xEnd < midX + 6) leftOnly++;
    else if (it.x > midX - 6) rightOnly++;
    else crossing++;
  }

  const isTwoColumn =
    leftOnly >= 15 &&
    rightOnly >= 15 &&
    crossing / rawItems.length < 0.14;

  function buildLines(items) {
    if (items.length === 0) return '';
    // Sort top-to-bottom (higher Y first), then left-to-right
    const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const it of sorted) {
      const tol = Math.max(3, it.h * 0.45);
      let line = lines.find((l) => Math.abs(l.y - it.y) <= tol);
      if (!line) {
        line = { y: it.y, h: it.h, parts: [] };
        lines.push(line);
      }
      line.parts.push(it);
    }
    lines.sort((a, b) => b.y - a.y);

    const outLines = [];
    let prevY = null;
    let prevH = 10;
    for (const line of lines) {
      line.parts.sort((a, b) => a.x - b.x);
      let text = '';
      for (let i = 0; i < line.parts.length; i++) {
        const p = line.parts[i];
        if (i > 0) {
          const prev = line.parts[i - 1];
          const gap = p.x - (prev.x + prev.w);
          const needSpace =
            gap > 1.5 &&
            !text.endsWith(' ') &&
            !p.str.startsWith(' ') &&
            !/[\u4e00-\u9fff]$/.test(text);
          if (needSpace) text += ' ';
        }
        text += p.str;
      }
      const clean = text.replace(/\s{2,}/g, ' ').trim();
      if (!clean) continue;

      if (prevY !== null && prevY - line.y > Math.max(prevH * 1.65, 18)) {
        outLines.push('');
      }
      outLines.push(clean);
      prevY = line.y;
      prevH = line.h;
    }

    // Merge soft-wrapped lines inside paragraphs while keeping hyphenation tidy
    const paragraphs = [];
    let current = '';
    for (const ln of outLines) {
      if (ln === '') {
        if (current) {
          paragraphs.push(current);
          current = '';
        }
        continue;
      }
      if (!current) {
        current = ln;
      } else if (current.endsWith('-') && /^[a-z]/.test(ln)) {
        current = current.slice(0, -1) + ln;
      } else if (/[\u4e00-\u9fff]$/.test(current) && /^[\u4e00-\u9fff]/.test(ln)) {
        current += ln;
      } else {
        current += ' ' + ln;
      }
    }
    if (current) paragraphs.push(current);
    return paragraphs.join('\n\n');
  }

  if (!isTwoColumn) {
    return buildLines(rawItems);
  }

  // Separate top/bottom full-width spanning lines from left & right columns
  const crossingItems = rawItems.filter(
    (it) => it.x <= midX - 6 && it.x + it.w >= midX + 6
  );
  const topSpanY =
    crossingItems.length > 0
      ? Math.min(...crossingItems.filter((it) => it.y > 600).map((it) => it.y))
      : Infinity;

  const headerItems = [];
  const leftItems = [];
  const rightItems = [];
  const footerItems = [];

  for (const it of rawItems) {
    if (it.y < 55) {
      footerItems.push(it);
    } else if (it.y >= topSpanY - 2 && Number.isFinite(topSpanY)) {
      headerItems.push(it);
    } else if (it.x + it.w * 0.5 < midX) {
      leftItems.push(it);
    } else {
      rightItems.push(it);
    }
  }

  return [
    buildLines(headerItems),
    buildLines(leftItems),
    buildLines(rightItems),
    buildLines(footerItems),
  ]
    .filter(Boolean)
    .join('\n\n');
}

function parseIssueMetadata(filename, page1Text) {
  let issueKey = '';
  let issueNum = 0;
  let issueLabel = '';
  if (filename.includes('01T03')) {
    issueKey = 'issue-01-03';
    issueNum = 1;
    issueLabel = '第 1–3 期（Issue No. 1–3）';
  } else {
    const m = filename.match(/IssueNo(\d+)/i);
    issueNum = m ? parseInt(m[1], 10) : 0;
    issueKey = `issue-${String(issueNum).padStart(2, '0')}`;
    issueLabel = filename.includes('revised')
      ? `第 ${issueNum} 期修訂版（Issue No. ${issueNum} Revised）`
      : `第 ${issueNum} 期（Issue No. ${issueNum}）`;
  }

  const dateMatch = page1Text.match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2}|199\d)\b/i
  );
  const dateLabel = dateMatch
    ? `${dateMatch[1]} ${dateMatch[2]}`
    : issueNum === 1
      ? '2001–2002'
      : '';

  // Extract concise headline / feature highlights from page 1
  const cleanLines = page1Text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(
      (l) =>
        l.length >= 12 &&
        l.length <= 160 &&
        !/^(Hong Kong Biodiversity|Agriculture, Fisheries|Contents|Issue No\.|www\.hkbiodiversity)/i.test(
          l
        )
    );
  const highlightTitle = cleanLines[0]?.slice(0, 110) || issueLabel;

  return { issueKey, issueNum, issueLabel, dateLabel, highlightTitle };
}

// ============================================================================
// Species Matcher & Excerpt Relevance Classifier
// ============================================================================
async function loadOfficialSpeciesMatcher() {
  const chordata = JSON.parse(
    await fs.readFile(path.join(VAULT_SOURCE_DIR, 'checklist-chordata.json'), 'utf8')
  );
  const insects = JSON.parse(
    await fs.readFile(path.join(VAULT_SOURCE_DIR, 'checklist-insects.json'), 'utf8')
  );
  const hkbihSpeciesPayload = JSON.parse(
    await fs.readFile(path.join(VAULT_SOURCE_DIR, 'hkbih-species.json'), 'utf8')
  );
  const curatedBundle = JSON.parse(
    await fs.readFile(path.join(VAULT_SOURCE_DIR, 'curated-bundle.json'), 'utf8')
  );

  // Canonical metadata by normalized scientificName
  const byNormSci = new Map();
  const byBinomial = new Map();
  const synonymToCanon = new Map();
  const zhExactToCanon = new Map();
  const zhByFirstChar = new Map();

  function registerSpecies(sci, zhName, kingdomZh, groupZh) {
    const cleanSci = String(sci || '').replace(/\s+/g, ' ').trim();
    if (!cleanSci || cleanSci.endsWith(' sp.') || cleanSci.endsWith(' spp.')) return;
    const norm = normalizeSci(cleanSci);
    const bin = normalizeBinomial(cleanSci);
    if (!norm.includes(' ')) return;

    const entry = {
      sciKey: norm,
      scientificName: cleanSci,
      zhName: String(zhName || '').trim(),
      groupZh: String(groupZh || kingdomZh || '').trim(),
    };

    if (!byNormSci.has(norm)) byNormSci.set(norm, entry);
    if (!byBinomial.has(bin)) byBinomial.set(bin, entry);

    const zh = entry.zhName;
    if (
      zh &&
      zh.length >= 3 &&
      /^[\u4e00-\u9fff]+$/.test(zh) &&
      !ZH_STOPWORDS.has(zh) &&
      !zhExactToCanon.has(zh)
    ) {
      zhExactToCanon.set(zh, entry);
      const ch = zh[0];
      let bucket = zhByFirstChar.get(ch);
      if (!bucket) {
        bucket = [];
        zhByFirstChar.set(ch, bucket);
      }
      bucket.push(zh);
    }
  }

  for (const row of chordata) {
    registerSpecies(row[1], row[3], '動物界', row[7] || row[13]);
  }
  for (const row of insects) {
    registerSpecies(row[1], row[10], '動物界', row[6] || '昆蟲');
    const canonNorm = normalizeSci(row[1]);
    const canonEntry = byNormSci.get(canonNorm);
    const syns = Array.isArray(row[13]) ? row[13] : [];
    if (canonEntry) {
      for (const syn of syns) {
        const sNorm = normalizeBinomial(syn);
        if (sNorm.includes(' ') && !byNormSci.has(sNorm) && !synonymToCanon.has(sNorm)) {
          synonymToCanon.set(sNorm, canonEntry);
        }
      }
    }
  }
  for (const row of hkbihSpeciesPayload.species || []) {
    registerSpecies(row[1], row[3], row[6], row[19] || row[10]);
  }
  // Register curated aliases (e.g. Megophrys brachykolos -> Boulenophrys brachykolos)
  for (const sp of curatedBundle.speciesList || []) {
    registerSpecies(sp.scientificName, sp.zhName, '動物界', sp.familyZh);
  }
  for (const [aliasSci, curatedId] of Object.entries(
    curatedBundle.curatedAliases || {}
  )) {
    const sp = (curatedBundle.speciesList || []).find((s) => s.id === curatedId);
    if (sp) {
      const target = byNormSci.get(normalizeSci(sp.scientificName));
      if (target) {
        synonymToCanon.set(normalizeBinomial(aliasSci), target);
      }
    }
  }

  // Sort each first-char Chinese bucket longest-first for greedy matching
  for (const list of zhByFirstChar.values()) {
    list.sort((a, b) => b.length - a.length);
  }

  return { byNormSci, byBinomial, synonymToCanon, zhExactToCanon, zhByFirstChar };
}

function classifyExcerptCategories(text) {
  const tags = [];
  if (
    /\b(diagnos|identif|distinguish|characteris|morpholog|coloration|colour|plumage|wing|carapace|scale|stripe|spot|band|tail|body length|wingspan|svl|snout|male|female|adult|juvenile|larva|similar to)\b|特徵|辨識|區分|形態|體長|翼展|體色|斑紋|條紋|雄性|雌性|成體|幼體|相似/i.test(
      text
    )
  ) {
    tags.push('辨識特徵');
  }
  if (
    /\b(habitat|stream|wetland|mangrove|forest|woodland|grassland|intertidal|mudflat|roost|nest|breed|feed|diet|forag|host plant|pollinat|nocturnal|diurnal|behavio)\b|生境|棲息|溪澗|濕地|紅樹林|林地|風水林|夜棲|築巢|繁殖|覓食|食性|寄主|夜行|日行|生態/i.test(
      text
    )
  ) {
    tags.push('生境生態');
  }
  if (
    /\b(distribut|record|found in|collected|observ|survey|mai po|tai po|lantau|sai kung|sha lo tung|tai mo shan|season|winter|summer|spring|autumn|migrat|month|flower|fruit)\b|分佈|分布|紀錄|記錄|發現於|調查|米埔|大埔|大嶼山|西貢|沙羅洞|大帽山|季節|冬季|夏季|遷徙|月份|花期|果期/i.test(
      text
    )
  ) {
    tags.push('分佈季節');
  }
  if (
    /\b(new record|first record|endemic|rare|threatened|endangered|vulnerable|iucn|conservation|protected|cap\.\s*\d+|red list|invasive|exotic)\b|新紀錄|首次紀錄|首次發現|特有種|罕見|稀有|瀕危|受威脅|保育|受保護|第\s*170\s*章|第\s*586\s*章|第\s*96\s*章|入侵/i.test(
      text
    )
  ) {
    tags.push('新紀錄／保育');
  }
  if (tags.length === 0) tags.push('文獻提及');
  return tags;
}

function scoreExcerpt(tags, snippet) {
  let score = 0;
  if (tags.includes('辨識特徵')) score += 4;
  if (tags.includes('生境生態')) score += 3;
  if (tags.includes('新紀錄／保育')) score += 2.5;
  if (tags.includes('分佈季節')) score += 2;
  if (snippet.length >= 90 && snippet.length <= 360) score += 1;
  // Penalize reference-list-only lines
  if (/\b(19\d{2}|20\d{2})\.\s+[A-Z].*(Journal|Press|Bulletin|pp\.)/i.test(snippet)) {
    score -= 3;
  }
  return score;
}

function extractContextSnippet(text, matchStart, matchEnd) {
  // Expand to paragraph boundaries or ~140 chars before / ~200 chars after
  const paraStart = Math.max(0, text.lastIndexOf('\n\n', matchStart));
  const paraEndRaw = text.indexOf('\n\n', matchEnd);
  const paraEnd = paraEndRaw === -1 ? text.length : paraEndRaw;
  const para = text.slice(paraStart, paraEnd).trim();
  if (para.length <= 340) return para;

  const winStart = Math.max(paraStart, matchStart - 130);
  const winEnd = Math.min(paraEnd, matchEnd + 210);
  let slice = text.slice(winStart, winEnd).replace(/\s+/g, ' ').trim();
  if (winStart > paraStart) slice = '…' + slice;
  if (winEnd < paraEnd) slice = slice + '…';
  return slice;
}

function findSpeciesMentionsInText(text, matcher) {
  // Map of sciKey -> { sciKey, scientificName, zhName, groupZh, matchedTerms: Set, firstMatchStart, firstMatchEnd }
  const found = new Map();
  const seenGeneraByInitial = new Map(); // 'L' -> Set('Lethe', ...)

  function recordHit(entry, matchedTerm, start, end) {
    let rec = found.get(entry.sciKey);
    if (!rec) {
      rec = {
        sciKey: entry.sciKey,
        scientificName: entry.scientificName,
        zhName: entry.zhName,
        groupZh: entry.groupZh,
        matchedTerms: new Set(),
        firstStart: start,
        firstEnd: end,
      };
      found.set(entry.sciKey, rec);
    }
    rec.matchedTerms.add(matchedTerm);
    const genus = entry.scientificName.split(/\s+/)[0];
    if (genus && /^[A-Z][a-z]+$/.test(genus)) {
      const init = genus[0];
      let set = seenGeneraByInitial.get(init);
      if (!set) {
        set = new Set();
        seenGeneraByInitial.set(init, set);
      }
      set.add(genus);
    }
  }

  // 1) Match Latin binomials & trinomials (capitalized Genus + lowercase epithet)
  const latinRe = /\b([A-Z][a-z]{2,})\s+([a-z]{2,})(?:\s+([a-z]{2,}))?\b/g;
  let m;
  while ((m = latinRe.exec(text)) !== null) {
    const g = m[1];
    const sp = m[2];
    const sub = m[3];
    if (sub) {
      const triKey = `${g} ${sp} ${sub}`.toLowerCase();
      const triHit = matcher.byNormSci.get(triKey);
      if (triHit) {
        recordHit(triHit, `${g} ${sp} ${sub}`, m.index, m.index + m[0].length);
        continue;
      }
    }
    const binKey = `${g} ${sp}`.toLowerCase();
    const binHit =
      matcher.byNormSci.get(binKey) ||
      matcher.byBinomial.get(binKey) ||
      matcher.synonymToCanon.get(binKey);
    if (binHit) {
      const matched = `${g} ${sp}`;
      recordHit(binHit, matched, m.index, m.index + matched.length);
    }
  }

  // 2) Match abbreviated genus references (e.g. "L. chandica") using genera already seen on this page
  if (seenGeneraByInitial.size > 0) {
    const abbrRe = /\b([A-Z])\.\s+([a-z]{3,})\b/g;
    while ((m = abbrRe.exec(text)) !== null) {
      const candidates = seenGeneraByInitial.get(m[1]);
      if (!candidates) continue;
      for (const genus of candidates) {
        const binKey = `${genus} ${m[2]}`.toLowerCase();
        const hit =
          matcher.byNormSci.get(binKey) ||
          matcher.byBinomial.get(binKey) ||
          matcher.synonymToCanon.get(binKey);
        if (hit) {
          recordHit(hit, m[0], m.index, m.index + m[0].length);
          break;
        }
      }
    }
  }

  // 3) Match unambiguous Traditional Chinese species names (>= 3 chars) via first-char index
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const bucket = matcher.zhByFirstChar.get(ch);
    if (!bucket) continue;
    for (const zhTerm of bucket) {
      if (text.startsWith(zhTerm, i)) {
        const hit = matcher.zhExactToCanon.get(zhTerm);
        if (hit) {
          recordHit(hit, zhTerm, i, i + zhTerm.length);
          i += zhTerm.length - 1;
          break;
        }
      }
    }
  }

  return Array.from(found.values());
}

async function main() {
  console.log('1) Loading 15,712-species official catalog for bidirectional linking...');
  const matcher = await loadOfficialSpeciesMatcher();
  console.log(
    `   Loaded ${matcher.byNormSci.size} scientific names, ${matcher.synonymToCanon.size} synonyms, ${matcher.zhExactToCanon.size} unambiguous TC names.`
  );

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdfFiles = (await fs.readdir(REF_DIR))
    .filter((f) => f.endsWith('.pdf'))
    .sort();

  console.log(`2) Extracting full text across ${pdfFiles.length} PDF issues...`);

  const issuesFull = [];
  const issuesSummary = [];
  const speciesMentionsMap = new Map(); // sciKey -> { sciKey, totalMentions, occurrences: [], candidateExcerpts: [] }

  let totalPages = 0;
  let totalChars = 0;

  for (const filename of pdfFiles) {
    const filePath = path.join(REF_DIR, filename);
    const data = new Uint8Array(await fs.readFile(filePath));
    const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;

    const pages = [];
    const issueSpeciesSet = new Map();
    let page1Text = '';

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1.0 });
      const tc = await page.getTextContent();
      const text = reconstructPageText(tc, viewport.width);
      if (p === 1) page1Text = text;
      totalPages++;
      totalChars += text.length;

      const hits = findSpeciesMentionsInText(text, matcher);
      const pageMentions = hits.map((h) => ({
        k: h.sciKey,
        s: h.scientificName,
        z: h.zhName,
        t: Array.from(h.matchedTerms),
      }));

      for (const h of hits) {
        if (!issueSpeciesSet.has(h.sciKey)) {
          issueSpeciesSet.set(h.sciKey, {
            k: h.sciKey,
            s: h.scientificName,
            z: h.zhName,
            g: h.groupZh,
          });
        }
      }

      pages.push({
        p,
        text,
        mentions: pageMentions,
        _rawHits: hits,
      });
    }

    const meta = parseIssueMetadata(filename, page1Text);

    // Record species reverse index & useful diagnostic/ecological excerpts
    for (const pg of pages) {
      for (const h of pg._rawHits) {
        let spBucket = speciesMentionsMap.get(h.sciKey);
        if (!spBucket) {
          spBucket = {
            occurrences: [],
            excerpts: [],
          };
          speciesMentionsMap.set(h.sciKey, spBucket);
        }
        spBucket.occurrences.push([meta.issueKey, meta.issueNum, pg.p]);

        const snippet = extractContextSnippet(pg.text, h.firstStart, h.firstEnd);
        const categories = classifyExcerptCategories(snippet);
        const score = scoreExcerpt(categories, snippet);
        spBucket.excerpts.push({
          issueId: meta.issueKey,
          issueNum: meta.issueNum,
          issueLabel: meta.issueLabel,
          dateLabel: meta.dateLabel,
          page: pg.p,
          matchedTerm: Array.from(h.matchedTerms)[0] || h.scientificName,
          categories,
          snippet,
          _score: score,
        });
      }
      delete pg._rawHits;
    }

    const issueMentionsList = Array.from(issueSpeciesSet.values()).sort((a, b) =>
      a.s.localeCompare(b.s)
    );

    const issueObj = {
      id: meta.issueKey,
      issueNum: meta.issueNum,
      issueLabel: meta.issueLabel,
      dateLabel: meta.dateLabel,
      filename,
      highlightTitle: meta.highlightTitle,
      pageCount: doc.numPages,
      mentionedSpeciesCount: issueMentionsList.length,
      mentionedSpecies: issueMentionsList,
      pages,
    };

    issuesFull.push(issueObj);
    issuesSummary.push({
      id: meta.issueKey,
      issueNum: meta.issueNum,
      issueLabel: meta.issueLabel,
      dateLabel: meta.dateLabel,
      filename,
      highlightTitle: meta.highlightTitle,
      pageCount: doc.numPages,
      mentionedSpeciesCount: issueMentionsList.length,
    });

    console.log(
      `   [${meta.issueKey}] ${meta.dateLabel.padEnd(15)} pages=${String(doc.numPages).padStart(2)} matchedSpecies=${String(issueMentionsList.length).padStart(3)}`
    );
  }

  // 3) Parse Issue 26 supplementary Excel tables & PNG figures
  console.log('3) Parsing Issue 26 supplementary tables & figures...');
  const xlsxPath = path.join(REF_DIR, 'HKBiodiv26_Tables_S1_S2.xlsx');
  const xlsxSheets = await parseXlsxFile(xlsxPath);
  const supplementaryTables = xlsxSheets.map((sh) => {
    const joined = sh.rows.map((r) => r.join(' ')).join('\n');
    const hits = findSpeciesMentionsInText(joined, matcher);
    // Also add Table S2 plant roost mentions into reverse species index!
    for (const h of hits) {
      let spBucket = speciesMentionsMap.get(h.sciKey);
      if (!spBucket) {
        spBucket = { occurrences: [], excerpts: [] };
        speciesMentionsMap.set(h.sciKey, spBucket);
      }
      const matchingRow = sh.rows.find((r) =>
        Array.from(h.matchedTerms).some((term) => r.join(' ').includes(term))
      );
      if (matchingRow) {
        spBucket.excerpts.push({
          issueId: 'issue-26',
          issueNum: 26,
          issueLabel: '第 26 期（Issue No. 26）',
          dateLabel: '附表 ' + sh.name,
          page: 0,
          matchedTerm: Array.from(h.matchedTerms)[0] || h.scientificName,
          categories: ['生境生態', '分佈季節'],
          snippet: `【第 26 期附表 ${sh.name} · 鷺鳥夜棲基質紀錄】${matchingRow.filter(Boolean).join(' ｜ ')}`,
          _score: 5,
        });
      }
    }
    return {
      name: sh.name,
      issueId: 'issue-26',
      rows: sh.rows,
      mentions: hits.map((h) => ({
        k: h.sciKey,
        s: h.scientificName,
        z: h.zhName,
        t: Array.from(h.matchedTerms),
      })),
    };
  });

  const figFiles = [
    {
      id: 'fig-s1',
      filename: 'HKBiodiv26_Fig_S1.png',
      title: '第 26 期補充附圖 Fig. S1',
    },
    {
      id: 'fig-s2',
      filename: 'HKbiodiv26_Fig_S2.png',
      title: '第 26 期補充附圖 Fig. S2',
    },
  ];
  const supplementaryFigures = [];
  for (const fig of figFiles) {
    const buf = await fs.readFile(path.join(REF_DIR, fig.filename));
    supplementaryFigures.push({
      id: fig.id,
      issueId: 'issue-26',
      title: fig.title,
      filename: fig.filename,
      dataUri: `data:image/png;base64,${buf.toString('base64')}`,
    });
  }

  // 4) Compact reverse index for SpeciesDetailModal (top 8 highest-value excerpts per species)
  const bySpecies = {};
  let totalExcerptCount = 0;
  for (const [sciKey, bucket] of speciesMentionsMap.entries()) {
    // Deduplicate by (issueId, page) keeping highest score, then sort by score desc & issueNum desc
    const bestByPage = new Map();
    for (const ex of bucket.excerpts) {
      const pk = `${ex.issueId}#${ex.page}`;
      const existing = bestByPage.get(pk);
      if (!existing || ex._score > existing._score) {
        bestByPage.set(pk, ex);
      }
    }
    const ranked = Array.from(bestByPage.values())
      .sort((a, b) => b._score - a._score || b.issueNum - a.issueNum || a.page - b.page)
      .slice(0, 8)
      .map(({ _score, ...rest }) => rest);

    totalExcerptCount += ranked.length;
    bySpecies[sciKey] = {
      totalMentions: bucket.occurrences.length,
      excerpts: ranked,
      occurrences: bucket.occurrences,
    };
  }

  const generatedAt = new Date().toISOString();
  const sourceTitle = '漁農自然護理署《香港物種探索》（Hong Kong Biodiversity，第 1–28 期）';

  const indexPayload = {
    generatedAt,
    sourceTitle,
    totalIssues: issuesSummary.length,
    totalPages,
    totalChars,
    linkedSpeciesCount: Object.keys(bySpecies).length,
    totalExcerpts: totalExcerptCount,
    issues: issuesSummary,
    bySpecies,
  };

  const fullPayload = {
    generatedAt,
    sourceTitle,
    totalIssues: issuesFull.length,
    totalPages,
    linkedSpeciesCount: Object.keys(bySpecies).length,
    issues: issuesFull,
    supplementaryTables,
    supplementaryFigures,
  };

  await fs.mkdir(VAULT_SOURCE_DIR, { recursive: true });
  await fs.writeFile(
    path.join(VAULT_SOURCE_DIR, 'literature-index.json'),
    JSON.stringify(indexPayload),
    'utf8'
  );
  await fs.writeFile(
    path.join(VAULT_SOURCE_DIR, 'literature-full.json'),
    JSON.stringify(fullPayload),
    'utf8'
  );

  const idxStat = await fs.stat(path.join(VAULT_SOURCE_DIR, 'literature-index.json'));
  const fullStat = await fs.stat(path.join(VAULT_SOURCE_DIR, 'literature-full.json'));

  console.log('\n=== LITERATURE INGESTION SUMMARY ===');
  console.log(`Issues processed     : ${issuesFull.length} (total ${totalPages} pages, ${totalChars.toLocaleString()} chars)`);
  console.log(`Issue 26 attachments : ${supplementaryTables.length} Excel sheets, ${supplementaryFigures.length} PNG figures`);
  console.log(`Unique species linked: ${Object.keys(bySpecies).length.toLocaleString()} species (${totalExcerptCount.toLocaleString()} curated excerpts)`);
  console.log(`literature-index.json: ${(idxStat.size / 1024).toFixed(1)} KB`);
  console.log(`literature-full.json : ${(fullStat.size / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error('Literature ingestion failed:', err);
  process.exit(1);
});
