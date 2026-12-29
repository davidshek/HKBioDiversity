/**
 * Ingests the Hong Kong Planning Department Register of Sites of Special Scientific Interest (SSSI)
 * from local OCR cache (`data-raw/ocr-cache/sssi/`), verifiable coordinates (`sssi-coords.json`),
 * and compressed Page-1 PlanD boundary map thumbnails (`sssi-thumbs/`).
 *
 * Outputs (gitignored plaintext staging for AES-256-GCM encryption):
 *   - data-raw/vault-source/sssi-sites.json
 *   - data-raw/vault-source/sssi-maps.json
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const SSSI_DIR = path.join(PROJECT_ROOT, 'Reference', '具特殊科學價值地點登記冊');
const OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'sssi');
const THUMBS_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'sssi-thumbs');
const COORDS_FILE = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'sssi-coords.json');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

// Official English names from the Planning Department SSSI Register for sites whose revised sheets omit the "No. X -" prefix
const OFFICIAL_EN_FALLBACKS = {
  '02': 'Shing Mun Fung Shui Woodland',
  '03': 'Tai Mo Shan Montane Scrub Forest',
  '04': 'She Shan Fung Shui Woodland',
  '05': 'Tai Tam Harbour (Inner Bay)',
  '06': "D'Aguilar Peninsula",
  '07': 'Ma On Shan',
  '09': 'Sunset Peak',
  '10': 'Mai Po Marshes',
  '11': 'Bluff Island and Basalt Island',
  '12': 'Port Island',
  '14': 'Ninepin Group',
  '15': 'Ping Chau',
  '16': 'Mai Po Village',
  '17': 'Mau Ping',
  '19': 'Lai Chi Wo Beach',
  '20': 'Ng Tung Chai',
  '21': 'Pak Tai To Yan',
  '22': 'Chiu Keng Tam',
  '23': 'Tai Long Bay',
  '24': 'Pok Fu Lam Reservoir Catchment Area',
  '25': 'Tai Tam Reservoir Catchment Area',
  '26': 'Beacon Hill',
  '27': 'Ho Chung Valley',
  '28': 'Lung Kwu Chau, Tree Island and Sha Chau',
  '29': 'Castle Peak',
  '30': 'Tai Mo Shan',
  '31': 'Pak Nai',
  '32': 'Man Cheung Po',
  '33': 'Lantau Peak',
  '34': 'Pat Sin Range',
  '35': 'Fung Yuen Valley',
  '36': 'South Lamma Island',
  '37': 'Yim Tin Tsai and Ma Shi Chau',
  '38': 'Tolo Channel (Northern Coast)',
  '39': 'Centre Island',
  '40': 'Nai Chung Coast',
  '41': 'Tsim Bei Tsui',
  '42': 'Ting Kok',
  '43': 'Sham Chung Coast',
  '44': 'A Chau',
  '45': 'Lai Chi Chong',
  '46': 'Inner Deep Bay',
  '47': 'Tsim Bei Tsui Egretry',
  '48': 'Hoi Ha Wan',
  '49': "Cape D'Aguilar",
  '50': 'Nam Fung Road Woodland',
  '52': 'Shuen Wan Egretry',
  '53': 'Tai Po Egretry',
  '54': 'Lin Ma Hang Lead Mine',
  '55': 'Tseng Tau Coast',
  '56': 'Kei Ling Ha Mangal',
  '57': 'Pok To Yan and Por Kai Shan',
  '58': 'San Tau Beach',
  '59': 'Sha Lo Tung',
  '60': 'Shek O Headland',
  '61': 'Sun Chau',
  '62': 'Ngong Ping, Lantau Island',
  '63': 'Tai Ho Stream, Lantau Island',
  '64': 'Sham Wan, Lamma Island',
  '65': 'South Tsing Yi',
  '66': 'Tai Om Fung Shui Woodland',
  '67': 'Shek Ngau Chau',
  '68': 'Lin Ma Hang Stream',
  '69': 'Siu Lang Shui',
  '70': 'Deep Water Bay Valley',
  '71': 'Lung Kwu Tan Valley',
  '72': 'Sunshine Island',
};

const REGION_BY_CODE = {
  '05': { region: 'HKI', districtZh: '南區（大潭）' },
  '06': { region: 'HKI', districtZh: '南區（鶴咀）' },
  '24': { region: 'HKI', districtZh: '南區（薄扶林）' },
  '25': { region: 'HKI', districtZh: '南區／東區（大潭）' },
  '49': { region: 'HKI', districtZh: '南區（鶴咀）' },
  '50': { region: 'HKI', districtZh: '南區（黃竹坑）' },
  '60': { region: 'HKI', districtZh: '南區（石澳）' },
  '70': { region: 'HKI', districtZh: '南區（深水灣）' },
  '26': { region: 'KLN', districtZh: '九龍城／沙田（筆架山）' },
  '09': { region: 'Islands', districtZh: '離島（大嶼山）' },
  '32': { region: 'Islands', districtZh: '離島（大嶼山）' },
  '33': { region: 'Islands', districtZh: '離島（大嶼山）' },
  '36': { region: 'Islands', districtZh: '離島（南丫島）' },
  '57': { region: 'Islands', districtZh: '離島（大嶼山）' },
  '58': { region: 'Islands', districtZh: '離島（大嶼山）' },
  '61': { region: 'Islands', districtZh: '離島（大嶼山新洲）' },
  '62': { region: 'Islands', districtZh: '離島（大嶼山昂坪）' },
  '63': { region: 'Islands', districtZh: '離島（大嶼山大蠔）' },
  '64': { region: 'Islands', districtZh: '離島（南丫島深灣）' },
  '72': { region: 'Islands', districtZh: '離島（周公島）' },
};

const DISTRICT_NT_HINTS = [
  ['米埔|后海灣|尖鼻咀|白泥|小冷水|龍鼓|青山', '元朗／屯門'],
  ['沙羅洞|鳳園|大埔|汀角|船灣|社山|梧桐寨|大菴|八仙嶺|馬屎洲|鹽田仔|丫洲|荔枝莊|赤門|照鏡潭|大刀屻', '大埔／新界東北'],
  ['海下|企嶺下|泥涌|深涌|井頭|茅坪|蠔涌|大浪灣|果洲|火石洲|沙塘口|赤洲|平洲|荔枝窩|石牛洲', '西貢／新界東北'],
  ['馬鞍山|新洲', '沙田／馬鞍山'],
  ['城門|大帽山|青衣', '荃灣／葵青'],
  ['蓮麻坑|鴉洲', '北區'],
];

function inferRegionAndDistrict(code, zhName) {
  if (REGION_BY_CODE[code]) return REGION_BY_CODE[code];
  for (const [pat, dist] of DISTRICT_NT_HINTS) {
    if (new RegExp(pat).test(zhName)) {
      return { region: 'NT', districtZh: dist };
    }
  }
  return { region: 'NT', districtZh: '新界' };
}

function inferHabitat(zhName, text) {
  const combined = `${zhName} ${text}`.toLowerCase();
  if (/紅樹林|mangrove|mangal|mudflat|泥灘/.test(combined)) return 'mangrove';
  if (/沼澤|濕地|marsh|kei wai|wetland|egretry|鷺鳥林|后海灣|deep bay/.test(combined)) return 'wetland';
  if (/溪|河|stream|waterfall|瀑布|潭|catchment|水塘/.test(combined)) return 'stream';
  if (/海岸|海灘|海灣|島|洲|coast|beach|island|rocky shore|marine|headland|半島|鶴咀|海峽/.test(combined)) return 'coastal';
  if (/高地|灌木|山|peak|range|montane|grassland|shrubland/.test(combined)) return 'grassland';
  return 'forest';
}

function cleanOcrText(raw) {
  return String(raw || '')
    .replace(/Information as at the date of\s+S+s*I\s+designation/gi, '')
    .replace(/Intormation as at the date\s*of\s+S+s*I\s*designation/gi, '')
    .replace(/根據具特殊科學價值地點指定日期時(?:的)?資料/g, '')
    .replace(/No\.?\s*\d+\s*[-–—]\s*[^\n]+(?:\(Cont['’]?d\)|（Cont['’]?d）)/gi, '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractSection(fullText, headingPattern, stopPatterns) {
  const m = fullText.match(headingPattern);
  if (!m) return '';
  const start = m.index + m[0].length;
  const rest = fullText.slice(start);
  let end = rest.length;
  for (const sp of stopPatterns) {
    const sm = rest.match(sp);
    if (sm && sm.index < end) end = sm.index;
  }
  return rest.slice(0, end).replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function parseAreaHa(fullText) {
  const m = fullText.match(/([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)\s*(?:hectares?|ha\b|公頃)/i);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(val) && val > 0 && val < 50000 ? val : null;
}

function parsePdfSizeJpeg(buf) {
  // Read SOF0/SOF2 dimensions from JPEG binary
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      const height = buf.readUInt16BE(i + 5);
      const width = buf.readUInt16BE(i + 7);
      return { width, height };
    }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2) break;
    i += 2 + len;
  }
  return { width: 700, height: 950 };
}

function haversineKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

async function loadSpeciesLookup() {
  const bySci = new Map();
  const byZh = new Map();

  const addSp = (sci, zh, group) => {
    const cleanSci = String(sci || '').trim();
    if (!cleanSci || !/^[A-Z][a-z]+\s+[a-z]{3,}/.test(cleanSci)) return;
    const bin = cleanSci.split(/\s+/).slice(0, 2).join(' ');
    const key = bin.toLowerCase();
    if (!bySci.has(key)) {
      bySci.set(key, { k: key, s: bin, z: String(zh || '').trim(), g: group });
    } else if (zh && !bySci.get(key).z) {
      bySci.get(key).z = String(zh).trim();
    }
    const cleanZh = String(zh || '').trim();
    if (cleanZh.length >= 3 && !byZh.has(cleanZh)) {
      byZh.set(cleanZh, bySci.get(key));
    }
  };

  try {
    const chordata = JSON.parse(await fs.readFile(path.join(VAULT_SRC_DIR, 'checklist-chordata.json'), 'utf8'));
    const rows = Array.isArray(chordata) ? chordata : chordata.species || [];
    for (const row of rows) {
      addSp(row[1], row[3], row[6] || 'Chordata');
    }
  } catch {}
  try {
    const insects = JSON.parse(await fs.readFile(path.join(VAULT_SRC_DIR, 'checklist-insects.json'), 'utf8'));
    const rows = Array.isArray(insects) ? insects : insects.species || [];
    for (const row of rows) {
      addSp(row[1], row[10], row[5] || 'Insecta');
    }
  } catch {}
  try {
    const hkbih = JSON.parse(await fs.readFile(path.join(VAULT_SRC_DIR, 'hkbih-species.json'), 'utf8'));
    for (const row of hkbih.species || []) {
      addSp(row[1], row[3], row[19] || row[5] || '');
    }
  } catch {}

  return { bySci, byZh };
}

function findMentionedSpecies(text, lookup) {
  const found = new Map();
  // 1. Match Latin binomials in text
  const sciRe = /\b([A-Z][a-z]{2,}\s+[a-z]{3,})\b/g;
  let m;
  while ((m = sciRe.exec(text)) !== null) {
    const key = m[1].toLowerCase();
    const hit = lookup.bySci.get(key);
    if (hit && !found.has(hit.k)) {
      found.set(hit.k, hit);
    }
  }
  // 2. Match Chinese species names inside parentheses e.g. （香港茶）, （香港雙足蜥）
  const zhParenRe = /[（(]([\u4e00-\u9fff]{2,10})[）)]/g;
  while ((m = zhParenRe.exec(text)) !== null) {
    const hit = lookup.byZh.get(m[1]);
    if (hit && !found.has(hit.k)) {
      found.set(hit.k, hit);
    }
  }
  return [...found.values()].slice(0, 40);
}

async function loadCuratedEcoSpots() {
  const src = await fs.readFile(path.join(PROJECT_ROOT, 'src', 'data', 'ecoSpots.ts'), 'utf8');
  const spots = [];
  const blockRe = /id:\s*'([^']+)'[\s\S]*?zhName:\s*'([^']+)'[\s\S]*?coordinates:\s*\[\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\]/g;
  let m;
  while ((m = blockRe.exec(src)) !== null) {
    spots.push({
      id: m[1],
      zhName: m[2],
      coordinates: [Number(m[3]), Number(m[4])],
    });
  }
  return spots;
}

async function main() {
  const listRaw = await fs.readFile(path.join(SSSI_DIR, 'Location list.txt'), 'utf8');
  const coordsMap = JSON.parse(await fs.readFile(COORDS_FILE, 'utf8'));
  const speciesLookup = await loadSpeciesLookup();
  const ecoSpots = await loadCuratedEcoSpots();

  const pdfs = (await fs.readdir(SSSI_DIR)).filter((f) => f.endsWith('.pdf'));
  const codeToPdf = new Map();
  for (const fn of pdfs) {
    const code = fn.split('_')[0];
    if (code === '65' && fn.includes('大菴')) continue; // verified duplicate of 65_青衣南
    codeToPdf.set(code, fn);
  }

  const activeRows = [];
  const deletedCodes = [];
  for (const line of listRaw.split(/\r?\n/).slice(1)) {
    const parts = line.split('\t').map((p) => p.trim());
    if (parts.length < 3) continue;
    const [code, rawName, date] = parts;
    if (rawName.includes('刪除')) {
      const m = rawName.match(/^([^（(]+)（([^）]+)）/);
      deletedCodes.push({
        code,
        zhName: m ? m[1].trim() : rawName,
        note: m ? m[2].trim() : '已刪除',
      });
      continue;
    }
    const revMatch = rawName.match(/（(於[^）]+修訂)）/);
    activeRows.push({
      code,
      zhName: rawName.replace(/（於[^）]+修訂）/g, '').trim(),
      designatedDate: date,
      notes: revMatch ? revMatch[1] : undefined,
    });
  }

  const sites = [];
  const mapsByCode = {};

  for (const row of activeRows) {
    const ocrPath = path.join(OCR_DIR, `sssi-${row.code}.json`);
    const ocr = JSON.parse(await fs.readFile(ocrPath, 'utf8'));
    const sheetPages = ocr.pages.slice(1).map((p) => cleanOcrText(p.text)).filter(Boolean);
    const fullText = sheetPages.join('\n\n');
    const p1Text = ocr.pages[0]?.text || '';

    const titleMatch = fullText.match(/No\.?\s*\d+\s*\.?\s*[-–—]\s*([^\n]+)/);
    const rawEn = titleMatch ? titleMatch[1].replace(/（Cont['’]?d）/i, '').trim() : '';
    const enName = OFFICIAL_EN_FALLBACKS[row.code] || rawEn || row.zhName;

    const areaHa = parseAreaHa(fullText) ?? parseAreaHa(p1Text);
    const { region, districtZh } = inferRegionAndDistrict(row.code, row.zhName);
    const primaryHabitat = inferHabitat(row.zhName, fullText);

    const stopAll = [
      /\bDate of Designat/i,
      /\bSpecial Scientific Interest\b/i,
      /\bDegree of Hazard\b/i,
      /\bExisting Protection/i,
      /\bRecommended(?: Additional)? Protection/i,
      /\bProtection Measures\b/i,
      /\bReferences?\b/i,
    ];

    const siteSection = extractSection(fullText, /\b(?:The )?Site\b\s*\n?/i, stopAll);
    const ssiSection = extractSection(fullText, /\bSpecial Scientific Interest\b\s*\n?/i, stopAll);
    const protectSection =
      extractSection(fullText, /\b(?:Existing |Recommended(?: Additional)? )?Protection Measures\b\s*\n?/i, [/\bReferences?\b/i]) ||
      extractSection(fullText, /\bDegree of Hazard\b\s*\n?/i, [/\bReferences?\b/i]);

    const summaryEn = ssiSection || siteSection || fullText.slice(0, 650);
    const featuresEn = [
      siteSection ? `地點概況：${siteSection}` : '',
      protectSection ? `保育／管理措施：${protectSection}` : '',
    ].filter(Boolean);

    const summaryZh = `規劃署編號第 ${Number(row.code)} 號具特殊科學價值地點（SSSI），指定日期為 ${row.designatedDate}${areaHa ? `，面積約 ${areaHa} 公頃` : ''}。`;
    const ecologicalFeaturesZh = [
      `行政分區：${districtZh}`,
      areaHa ? `法定登記面積：約 ${areaHa} 公頃` : '法定登記範圍：按規劃署官方邊界圖界定',
      row.notes ? `修訂備註：${row.notes}` : '',
    ].filter(Boolean);

    const coordInfo = coordsMap[row.code];
    if (!coordInfo || !Array.isArray(coordInfo.coordinates)) {
      throw new Error(`Missing verified coordinates for SSSI ${row.code} (${row.zhName})`);
    }

    const mentionedSpecies = findMentionedSpecies(fullText, speciesLookup);

    // Cross-link to curated EcoSpots within 2.0 km or sharing location name
    const linkedEcoSpotIds = ecoSpots
      .filter(
        (sp) =>
          haversineKm(coordInfo.coordinates, sp.coordinates) <= 2.0 ||
          sp.zhName.includes(row.zhName.slice(0, 2)) && row.zhName.length >= 2 && (sp.zhName.includes(row.zhName) || row.zhName.includes(sp.zhName.slice(0, 3)))
      )
      .map((sp) => sp.id);

    const sourceFilename = codeToPdf.get(row.code) || ocr.pdfName;
    const thumbPath = path.join(THUMBS_DIR, `sssi-${row.code}.jpg`);
    let hasBoundaryMap = false;
    try {
      const jpgBuf = await fs.readFile(thumbPath);
      const { width, height } = parsePdfSizeJpeg(jpgBuf);
      mapsByCode[row.code] = {
        dataUri: `data:image/jpeg;base64,${jpgBuf.toString('base64')}`,
        width,
        height,
        sourceFilename,
      };
      hasBoundaryMap = true;
    } catch {}

    sites.push({
      code: row.code,
      zhName: row.zhName,
      enName,
      region,
      districtZh,
      designatedDate: row.designatedDate,
      areaHa,
      coordinates: coordInfo.coordinates,
      coordSource: coordInfo.source,
      primaryHabitat,
      summaryZh,
      summaryEn,
      ecologicalFeaturesZh,
      ecologicalFeaturesEn: featuresEn,
      mentionedSpecies,
      linkedEcoSpotIds: [...new Set(linkedEcoSpotIds)],
      sourceFilename,
      hasBoundaryMap,
      ...(row.notes ? { notes: row.notes } : {}),
    });
  }

  const sssiBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: '香港具特殊科學價值地點登記冊（規劃署）',
    sourceAuthority: '香港特別行政區政府規劃署 Planning Department (PlanD) & 漁農自然護理署 AFCD',
    totalActiveCount: sites.length,
    deletedCodes,
    sites,
  };

  const mapsBundle = {
    generatedAt: new Date().toISOString(),
    totalMaps: Object.keys(mapsByCode).length,
    byCode: mapsByCode,
  };

  await fs.mkdir(VAULT_SRC_DIR, { recursive: true });
  const sitesOut = path.join(VAULT_SRC_DIR, 'sssi-sites.json');
  const mapsOut = path.join(VAULT_SRC_DIR, 'sssi-maps.json');
  await fs.writeFile(sitesOut, JSON.stringify(sssiBundle), 'utf8');
  await fs.writeFile(mapsOut, JSON.stringify(mapsBundle), 'utf8');

  const sitesStat = await fs.stat(sitesOut);
  const mapsStat = await fs.stat(mapsOut);
  const totalMentioned = sites.reduce((acc, s) => acc + s.mentionedSpecies.length, 0);
  const withHa = sites.filter((s) => s.areaHa != null).length;

  console.log(`✅ SSSI ingest complete:`);
  console.log(`   Active sites: ${sites.length} (deleted: ${deletedCodes.length})`);
  console.log(`   Sites with areaHa: ${withHa}/${sites.length}`);
  console.log(`   Total linked species mentions: ${totalMentioned}`);
  console.log(`   sssi-sites.json: ${(sitesStat.size / 1024).toFixed(1)} KB`);
  console.log(`   sssi-maps.json: ${(mapsStat.size / 1024 / 1024).toFixed(2)} MB (${mapsBundle.totalMaps} maps)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
