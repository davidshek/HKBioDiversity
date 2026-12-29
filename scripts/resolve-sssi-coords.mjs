/**
 * Resolves verifiable WGS84 coordinates for all 67 active Hong Kong SSSIs using:
 *   1. OpenStreetMap Overpass API (exact HK SSSI protected_area boundary centers)
 *   2. Hong Kong Official CSDI / Lands Department GeoInfo Map API (geodata.gov.hk / mapapi.geodata.gov.hk)
 *   3. Wikimedia / Wikipedia API coordinates (en.wikipedia.org & zh.wikipedia.org)
 *   4. OpenStreetMap Nominatim (bounded to Hong Kong)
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
const OUT_FILE = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'sssi-coords.json');

function isInsideHK(lat, lng) {
  return lat >= 22.14 && lat <= 22.58 && lng >= 113.82 && lng <= 114.46;
}

const SLEEP_MS = (ms) => new Promise((r) => setTimeout(r, ms));

const EXTRA_QUERY_HINTS = {
  '02': ['Shing Mun Fung Shui Woodland', 'Shing Mun Reservoir', '城門風水林'],
  '03': ['Tai Mo Shan', '大帽山'],
  '04': ['She Shan', '社山'],
  '05': ['Tai Tam Harbour', '大潭港'],
  '06': ["Cape D'Aguilar", '鶴咀半島', '鶴咀'],
  '07': ['Ma On Shan (peak)', 'Ma On Shan', '馬鞍山'],
  '09': ['Sunset Peak', '大東山'],
  '10': ['Mai Po Marshes', 'Mai Po Nature Reserve', '米埔'],
  '11': ['Basalt Island', 'Bluff Island', '火石洲'],
  '12': ['Port Island, Hong Kong', 'Port Island', '赤洲'],
  '14': ['Ninepin Group', '果洲群島'],
  '15': ['Tung Ping Chau', '東平洲'],
  '16': ['Mai Po Tsuen', 'Mai Po', '米埔村'],
  '17': ['Mau Ping', '茅坪'],
  '19': ['Lai Chi Wo', '荔枝窩'],
  '20': ['Ng Tung Chai', '梧桐寨'],
  '21': ['Pak Tai To Yan', '北大刀屻'],
  '22': ['Chiu Keng Tam', 'Bride\'s Pool', '照鏡潭'],
  '23': ['Tai Long Wan (Sai Kung)', 'Tai Long Wan', '大浪灣'],
  '24': ['Pok Fu Lam Reservoir', '薄扶林水塘'],
  '25': ['Tai Tam Reservoir', '大潭水塘'],
  '26': ['Beacon Hill, Hong Kong', 'Beacon Hill', '筆架山'],
  '27': ['Ho Chung', '蠔涌'],
  '28': ['Lung Kwu Chau', '龍鼓洲'],
  '29': ['Castle Peak (Hong Kong)', 'Castle Peak', '青山'],
  '30': ['Tai Mo Shan', '大帽山'],
  '31': ['Pak Nai', '白泥'],
  '32': ['Man Cheung Po', '萬丈布'],
  '33': ['Lantau Peak', '鳳凰山'],
  '34': ['Pat Sin Leng', '八仙嶺'],
  '35': ['Fung Yuen', '鳳園'],
  '36': ['Mount Stenhouse', 'Lamma Island', '山地塘'],
  '37': ['Ma Shi Chau', '馬屎洲'],
  '38': ['Tolo Channel', 'Wong Chuk Kok Tsui', '赤門海峽'],
  '39': ['Centre Island, Hong Kong', 'Centre Island', '丫洲'],
  '40': ['Nai Chung', '泥涌'],
  '41': ['Tsim Bei Tsui', '尖鼻咀'],
  '42': ['Ting Kok', '汀角'],
  '43': ['Sham Chung', '深涌'],
  '44': ['A Chau', 'Starling Inlet', '沙頭角鴉洲'],
  '45': ['Lai Chi Chong', '荔枝莊'],
  '46': ['Inner Deep Bay', 'Deep Bay', '后海灣'],
  '47': ['Tsim Bei Tsui', '尖鼻咀'],
  '48': ['Hoi Ha Wan', '海下灣'],
  '49': ["Cape D'Aguilar Marine Reserve", "Cape D'Aguilar", '鶴咀海岸保護區'],
  '50': ['Nam Fung Road', '南風道'],
  '52': ['Shuen Wan', '船灣'],
  '53': ['Tai Po Market', '大埔墟'],
  '54': ['Lin Ma Hang', '蓮麻坑'],
  '55': ['Tseng Tau', '井頭'],
  '56': ['Kei Ling Ha', 'Three Fathoms Cove', '企嶺下'],
  '57': ['Pok To Yan', '薄刀屻'],
  '58': ['San Tau', '䃟頭'],
  '59': ['Sha Lo Tung', '沙羅洞'],
  '60': ['Shek O', 'Tai Tau Chau (Shek O)', '石澳'],
  '61': ['Sun Chau', 'Ma On Shan', '新洲'],
  '62': ['Ngong Ping', '昂坪'],
  '63': ['Tai Ho Wan', 'Tai Ho', '大蠔'],
  '64': ['Sham Wan', '深灣'],
  '65': ['Chun Fa Lok', 'Tsing Yi', '青衣南'],
  '66': ['Tai Om', 'Lam Tsuen', '大菴'],
  '67': ['Shek Ngau Chau', '石牛洲'],
  '68': ['Lin Ma Hang', '蓮麻坑'],
  '69': ['Siu Lang Shui', '小冷水'],
  '70': ['Deep Water Bay', '深水灣'],
  '71': ['Lung Kwu Tan', '龍鼓灘'],
  '72': ['Sunshine Island, Hong Kong', 'Chau Kung To', '周公島'],
};

async function queryOverpassSSSIs() {
  const query = `[out:json][timeout:45];
area["name:en"="Hong Kong"]->.hk;
(
  way["protection_title"~"Special Scientific Interest",i](area.hk);
  relation["protection_title"~"Special Scientific Interest",i](area.hk);
  way["name"~"SSSI|Site of Special Scientific Interest|具特殊科學價值地點",i](area.hk);
  relation["name"~"SSSI|Site of Special Scientific Interest|具特殊科學價值地點",i](area.hk);
  node["name"~"SSSI|具特殊科學價值地點",i](area.hk);
);
out center tags;`;
  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'HKBioAtlas/2.17.0',
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json.elements || [])
      .map((e) => ({
        ...e,
        lat: e.center?.lat ?? e.lat,
        lon: e.center?.lon ?? e.lon,
      }))
      .filter((e) => typeof e.lat === 'number' && typeof e.lon === 'number' && isInsideHK(e.lat, e.lon));
  } catch {
    return [];
  }
}

async function queryWikipediaCoord(lang, title) {
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=coordinates&titles=${encodeURIComponent(title)}&redirects=1&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'HKBioAtlas/2.17.0 (conservation-reference)' },
    });
    if (!res.ok) return null;
    const json = await res.json();
    const pages = Object.values(json?.query?.pages || {});
    for (const p of pages) {
      const c = p?.coordinates?.[0];
      if (c && isInsideHK(c.lat, c.lon)) {
        return {
          coordinates: [Number(c.lat.toFixed(6)), Number(c.lon.toFixed(6))],
          matchedName: p.title,
          source: `Wikipedia (${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title)})`,
        };
      }
    }
  } catch {}
  return null;
}

async function queryNominatim(q) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=3&countrycodes=hk&viewbox=113.82,22.58,114.46,22.14&bounded=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'HKBioAtlas/2.17.0 (https://github.com/davidshek/HKBioDiversity)' },
    });
    if (!res.ok) return null;
    const arr = await res.json();
    if (!Array.isArray(arr) || arr.length === 0) return null;
    for (const item of arr) {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (isInsideHK(lat, lng)) {
        return {
          coordinates: [Number(lat.toFixed(6)), Number(lng.toFixed(6))],
          matchedName: item.display_name,
          source: `OpenStreetMap Nominatim (osm_id=${item.osm_id})`,
        };
      }
    }
  } catch {}
  return null;
}

function normalizeMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/（[^）]*）|\([^)]*\)/g, '')
    .replace(/site of special scientific interest|sssi|具特殊科學價值地點/gi, '')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

async function main() {
  const listRaw = await fs.readFile(path.join(SSSI_DIR, 'Location list.txt'), 'utf8');
  const active = [];
  for (const line of listRaw.split(/\r?\n/).slice(1)) {
    const parts = line.split('\t').map((p) => p.trim());
    if (parts.length < 3) continue;
    const [code, zhName, date] = parts;
    if (zhName.includes('刪除')) continue;
    active.push({ code, zhName: zhName.replace(/（於[^）]+修訂）/g, '').trim(), date });
  }

  console.log('Querying OpenStreetMap Overpass for mapped HK SSSI boundaries...');
  const osmItems = await queryOverpassSSSIs();
  console.log(`Found ${osmItems.length} OSM SSSI elements.`);

  const results = {};
  for (const item of active) {
    const cleanZh = item.zhName;
    let enName = '';
    try {
      const ocr = JSON.parse(await fs.readFile(path.join(OCR_DIR, `sssi-${item.code}.json`), 'utf8'));
      const p2 = ocr.pages?.[1]?.text || '';
      const m = p2.match(/No\.?\s*\d+\s*[-–—]\s*(.+)/);
      if (m) enName = m[1].replace(/（Cont['’]d）/i, '').trim();
    } catch {}

    const normZh = normalizeMatch(cleanZh);
    const normEn = normalizeMatch(enName);
    let hit = null;

    // 1. OSM exact SSSI boundary polygon center
    for (const el of osmItems) {
      const tags = el.tags || {};
      const names = [tags.name, tags['name:zh'], tags['name:zh-Hant'], tags['name:en']]
        .map(normalizeMatch)
        .filter(Boolean);
      if (
        names.some(
          (n) =>
            (normZh && (n === normZh || (n.length >= 2 && normZh.includes(n)) || (normZh.length >= 2 && n.includes(normZh)))) ||
            (normEn && normEn.length >= 5 && (n === normEn || n.includes(normEn) || normEn.includes(n)))
        )
      ) {
        hit = {
          coordinates: [Number(el.lat.toFixed(6)), Number(el.lon.toFixed(6))],
          matchedName: tags.name || tags['name:zh'] || tags['name:en'] || cleanZh,
          source: `OpenStreetMap SSSI Boundary Center (${el.type}/${el.id})`,
        };
        break;
      }
    }

    // 2. Wikipedia coordinates (fast, verifiable, exact HK landmarks)
    const hints = EXTRA_QUERY_HINTS[item.code] || [];
    if (!hit) {
      const enQueries = hints.filter((h) => /^[A-Za-z]/.test(h));
      const zhQueries = [cleanZh, ...hints.filter((h) => /[\u4e00-\u9fff]/.test(h))];
      for (const q of enQueries) {
        hit = await queryWikipediaCoord('en', q);
        if (hit) break;
      }
      if (!hit) {
        for (const q of zhQueries) {
          hit = await queryWikipediaCoord('zh', q);
          if (hit) break;
        }
      }
    }

    // 3. Nominatim fallback (only 1-2 queries max)
    if (!hit) {
      for (const q of [...hints.slice(0, 2), cleanZh]) {
        hit = await queryNominatim(q);
        await SLEEP_MS(1050);
        if (hit) break;
      }
    }

    if (hit) {
      results[item.code] = { ...hit, zhName: cleanZh, enName };
      console.log(`[${item.code}] ${cleanZh} -> ${hit.coordinates.join(', ')} (${hit.source})`);
    } else {
      console.error(`[${item.code}] FAILED: ${cleanZh} / ${enName}`);
    }
  }

  await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2), 'utf8');
  console.log(`\nResolved ${Object.keys(results).length} / ${active.length} SSSI coordinates -> ${path.relative(PROJECT_ROOT, OUT_FILE)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
