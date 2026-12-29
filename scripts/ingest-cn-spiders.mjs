/**
 * Local Ingestion Script for《中国蜘蛛生态大图鉴》(Chinese Spiders Illustrated)
 * Zhang Zhisheng & Wang Luyu (Eds.), Chongqing University Press (974 pages)
 *
 * Reads cached Apple Vision OCR chunks from gitignored `data-raw/ocr-cache/cn-atlases/cn-spiders-*.json`,
 * applies OpenCC (cn -> hk) Traditional Chinese conversion + biological OCR proofreading,
 * cross-checks family/species names against World Spider Families (2007) & HKBIH spiders,
 * renders 71 family diagnostic opener plates, and writes plaintext bundles to gitignored
 * `data-raw/vault-source/cn-spiders-index.json` and `cn-spiders-plates.json`.
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const PDF_PATH = path.join(PROJECT_ROOT, 'Reference', '中国蜘蛛生态大图鉴.pdf');
const OCR_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-atlases');
const HELPER_BIN = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'ocr-pdf-helper');
const THUMB_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'cn-spiders-plates');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const cnToHk = OpenCC.Converter({ from: 'cn', to: 'hk' });

// Authoritative Chinese Spider family dictionary (71+ families in Chinese Spiders Illustrated)
const KNOWN_SPIDER_FAMILIES = new Map([
  ['Agelenidae', '漏斗蛛科'],
  ['Amaurobiidae', '暗蛛科'],
  ['Anapidae', '安蛛科'],
  ['Anyphaenidae', '近管蛛科'],
  ['Araneidae', '園蛛科'],
  ['Argyronetidae', '水蛛科'],
  ['Atypidae', '地蛛科'],
  ['Cithaeronidae', '敏蛛科'],
  ['Clubionidae', '管巢蛛科'],
  ['Corinnidae', '圓顎蛛科'],
  ['Ctenidae', '櫛足蛛科'],
  ['Ctenizidae', '螲蟷科'],
  ['Cybaeidae', '葉蛛科'],
  ['Deinopidae', '鬼面蛛科'],
  ['Desidae', '潮蛛科'],
  ['Dictynidae', '卷葉蛛科'],
  ['Dipluridae', '上戶蛛科'],
  ['Dysderidae', '石蛛科'],
  ['Eresidae', '隆頭蛛科'],
  ['Eutichuridae', '紅螯蛛科'],
  ['Cheiracanthiidae', '紅螯蛛科'],
  ['Filistatidae', '管網蛛科'],
  ['Gnaphosidae', '平腹蛛科'],
  ['Hahniidae', '柵蛛科'],
  ['Hersiliidae', '長紡蛛科'],
  ['Hexathelidae', '異紡蛛科'],
  ['Idiopidae', '類螲蟷科'],
  ['Leptonetidae', '小弱蛛科'],
  ['Linyphiidae', '皿蛛科'],
  ['Liocranidae', '光盔蛛科'],
  ['Liphistiidae', '節板蛛科'],
  ['Lycosidae', '狼蛛科'],
  ['Macrothelidae', '大疣蛛科'],
  ['Mimetidae', '擬態蛛科'],
  ['Miturgidae', '米圖蛛科'],
  ['Mysmenidae', '密蛛科'],
  ['Nemesiidae', '線蛛科'],
  ['Nephilidae', '絡新婦科'],
  ['Nesticidae', '類球蛛科'],
  ['Ochyroceratidae', '花洞蛛科'],
  ['Oecobiidae', '擬壁錢科'],
  ['Oonopidae', '卵形蛛科'],
  ['Oxyopidae', '貓蛛科'],
  ['Palpimanidae', '須蛛科'],
  ['Philodromidae', '逍遙蛛科'],
  ['Pholcidae', '幽靈蛛科'],
  ['Phrurolithidae', '刺足蛛科'],
  ['Pimoidae', '模蛛科'],
  ['Pisauridae', '盜蛛科'],
  ['Prodidomidae', '擬平腹蛛科'],
  ['Psechridae', '褸網蛛科'],
  ['Salticidae', '跳蛛科'],
  ['Scytodidae', '花皮蛛科'],
  ['Segestriidae', '類石蛛科'],
  ['Selenopidae', '擬扁蛛科'],
  ['Sicariidae', '平腳蛛科'],
  ['Sinopimoidae', '華模蛛科'],
  ['Sparassidae', '巨蟹蛛科'],
  ['Symphytognathidae', '癒顎蛛科'],
  ['Telemidae', '泰萊蛛科'],
  ['Tetragnathidae', '肖蛸科'],
  ['Theraphosidae', '捕鳥蛛科'],
  ['Theridiidae', '球蛛科'],
  ['Theridiosomatidae', '球體蛛科'],
  ['Thomisidae', '蟹蛛科'],
  ['Titanoecidae', '隱石蛛科'],
  ['Trachelidae', '管蛛科'],
  ['Trechaleidae', '轉蛛科'],
  ['Trochanteriidae', '轉節蛛科'],
  ['Uloboridae', '嫵蛛科'],
  ['Zodariidae', '擬平腹蛛科'],
  ['Zoropsidae', '擬櫛足蛛科'],
]);

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 99;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

// Merge World Spider Families 107 families into lookup pool
const ALL_FAMILY_NAMES = new Set(KNOWN_SPIDER_FAMILIES.keys());
try {
  const worldSpiders = JSON.parse(
    fs.readFileSync(path.join(VAULT_SRC_DIR, 'spiders-index.json'), 'utf8')
  );
  for (const f of worldSpiders.familiesList || []) {
    ALL_FAMILY_NAMES.add(f.family);
    if (!KNOWN_SPIDER_FAMILIES.has(f.family) && f.zhName) {
      KNOWN_SPIDER_FAMILIES.set(f.family, f.zhName);
    }
  }
} catch {
  // optional
}

function resolveCanonicalFamily(rawLatin, rawZh = '') {
  const cleaned = String(rawLatin || '')
    .replace(/[^A-Za-z]/g, '')
    .replace(/IDAC$|IDAF$|IDAL$|1DAE$/i, 'IDAE');
  if (cleaned.length >= 6) {
    const lower = cleaned.toLowerCase();
    for (const fam of ALL_FAMILY_NAMES) {
      if (fam.toLowerCase() === lower) return fam;
    }
    let best = null;
    let bestDist = 3;
    for (const fam of ALL_FAMILY_NAMES) {
      const d = levenshtein(lower, fam.toLowerCase());
      if (d < bestDist) {
        bestDist = d;
        best = fam;
      }
    }
    if (best) return best;
  }
  // Fallback match by Traditional Chinese family name
  if (rawZh) {
    const zhHk = toHkClean(rawZh).replace(/[^一-龥]/g, '');
    for (const [fam, zh] of KNOWN_SPIDER_FAMILIES.entries()) {
      if (zh === zhHk) return fam;
    }
  }
  return null;
}

function fixSpiderOcrSimplified(text) {
  return String(text || '')
    .replace(/[蝴螂鲫𧊀與娴麴蜊蚴朔]蛛/g, '蜘蛛')
    .replace(/蜘蛛/g, '蜘蛛')
    .replace(/青甲/g, '背甲')
    .replace(/审器|师器|婶器|篩器/g, '筛器')
    .replace(/鏊肢|鉴肢/g, '螯肢')
    .replace(/外生殖黑/g, '外生殖器')
    .replace(/肯化点/g, '骨化点')
    .replace(/灌术/g, '灌木')
    .replace(/未端/g, '末端')
    .replace(/后側/g, '后侧')
    .replace(/前网面/g, '的网面')
    .replace(/前网管/g, '的网管')
    .replace(/前腹部/g, '的腹部')
    .replace(/前刺/g, '的刺')
    .replace(/钓丝线/g, '的丝线')
    .replace(/钓刺/g, '的刺')
    .replace(/钓心脏斑/g, '的心脏斑')
    .replace(/前识别特征/g, '的识别特征')
    .replace(/离蛛体长|離蛛体长|雕蛛体长|唯蛛体长/g, '雌蛛体长')
    .replace(/維蛛体长|维蛛体长/g, '雄蛛体长')
    .replace(/【特征识别】\s*離蛛/g, '【特征识别】雌蛛')
    .replace(/【特征识别】\s*維蛛/g, '【特征识别】雄蛛')
    .replace(/［/g, '【')
    .replace(/］/g, '】')
    .replace(/\[特征识别\]/g, '【特征识别】')
    .replace(/\[习性\]/g, '【习性】')
    .replace(/\[分布\]/g, '【分布】');
}

function toHkClean(text) {
  const fixed = fixSpiderOcrSimplified(text);
  return cnToHk(fixed)
    .replace(/分布/g, '分佈')
    .replace(/特征/g, '特徵')
    .replace(/鉴定/g, '鑑定')
    .replace(/栖息/g, '棲息')
    .replace(/复眼/g, '複眼')
    .replace(/触肢/g, '觸肢')
    .replace(/纺器/g, '紡器')
    .replace(/背甲/g, '背甲')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cleanPageLines(rawText) {
  return String(rawText || '')
    .split(/\r?\n/)
    .map((l) =>
      l
        .trim()
        // Strip inline photo credits while preserving any trailing sentence text on the same line
        .replace(
          /[\u4e00-\u9fff]{2,10}（(?:雄蛛|雌蛛|幼体|亚成体|卵囊|蛛网|雌蛛和蛛网|雌蛛腹部|雄蛛触肢)）\s*[\u4e00-\u9fffA-Za-z.\s]{1,12}[摄极报扱振板]/g,
          ''
        )
        .trim()
    )
    .filter((l) => {
      if (!l) return false;
      if (/^CHINESE\s+SPIDERS/i.test(l)) return false;
      if (/^中国.{1,3}生态大图鉴$/i.test(l)) return false;
      if (/^\d{1,3}$/.test(l)) return false;
      return true;
    });
}

function normalizeBinomial(sci) {
  const parts = String(sci || '')
    .replace(/[^A-Za-z0-9.\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ');
  if (parts.length >= 2) return `${parts[0]} ${parts[1]}`.toLowerCase();
  return parts.join(' ').toLowerCase();
}

function loadHkSpiderSet() {
  const set = new Set();
  try {
    const hkbih = JSON.parse(
      fs.readFileSync(path.join(VAULT_SRC_DIR, 'hkbih-species.json'), 'utf8')
    );
    for (const row of hkbih.species || []) {
      if (row[11] === 'Araneae' || row[18] === 17) {
        const sci = String(row[1] || '');
        if (sci) {
          set.add(sci.toLowerCase());
          set.add(normalizeBinomial(sci));
        }
      }
    }
  } catch {
    // optional
  }
  return set;
}

function cleanLatinSpeciesName(raw) {
  let s = String(raw || '')
    .replace(/[|｜\[\]（）()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Match Genus species (or Genus sp. / Genus sp.1)
  const m = s.match(/^([A-Z][a-z]{2,26})\s+(sp\.?\s*\d*|[a-z]{3,28}(?:\s+[a-z]{3,24})?)/);
  if (!m) return null;
  let genus = m[1];
  let epithet = m[2].replace(/\s+/g, ' ').trim();
  if (/^sp\.?\s*\d*$/i.test(epithet)) {
    epithet = epithet.replace(/^sp\.?\s*/i, 'sp.').replace(/sp\.(\d+)/, 'sp.$1');
  }
  return `${genus} ${epithet}`;
}

function main() {
  const chunkFiles = fs
    .readdirSync(OCR_DIR)
    .filter((f) => f.startsWith('cn-spiders-') && f.endsWith('.json'))
    .sort();
  if (chunkFiles.length === 0) {
    throw new Error('No cn-spiders OCR chunks found in data-raw/ocr-cache/cn-atlases/');
  }

  const allPages = [];
  for (const f of chunkFiles) {
    const j = JSON.parse(fs.readFileSync(path.join(OCR_DIR, f), 'utf8'));
    allPages.push(...(j.pages || []));
  }
  allPages.sort((a, b) => a.page - b.page);
  console.log(`Loaded ${allPages.length} OCR pages from ${chunkFiles.length} Spider chunks.`);

  // Step 1: Parse scientific index (p.956-973) to build genus & binomial OCR correction whitelist
  const indexBinomials = new Map(); // normalized -> canonical "Genus species"
  const indexGenera = new Set();
  for (const pg of allPages) {
    if (pg.page < 955 || pg.page > 973) continue;
    const regex = /([A-Z][a-z]{2,26})\s+([a-z]{3,26})\s+([\u4e00-\u9fff]{2,12})\s*[/／]\s*(\d{2,3})/g;
    let m;
    while ((m = regex.exec(pg.text)) !== null) {
      const sci = `${m[1]} ${m[2]}`;
      indexBinomials.set(sci.toLowerCase(), sci);
      indexGenera.add(m[1]);
    }
  }
  console.log(`Indexed ${indexBinomials.size} scientific index entries (${indexGenera.size} genera) from p.956-973.`);

  // Step 2: Detect all family opener pages (p.42..945)
  const familySections = [];
  const seenFamilies = new Set();

  for (const pg of allPages) {
    if (pg.page < 42 || pg.page > 945) continue;
    const lines = pg.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const topLines = lines.slice(0, 7);

    // A family opener page has NO 【特征识别】 species blocks (or only at very bottom) and has a top ALL-CAPS *IDAE heading + narrative
    const hasSpeciesBlock = /【\s*特[征徵]识[别別]\s*】/.test(pg.text);
    if (hasSpeciesBlock) continue;

    let detectedFam = null;
    let detectedZh = '';
    for (let i = 0; i < topLines.length; i++) {
      const l = topLines[i];
      if (/^[A-Z0-9\s\-]{5,26}$/.test(l) && /(IDAE|IDAC|IDAF|IDAL|1DAE)\b/.test(l.replace(/\s+/g, ''))) {
        const prevZh = i > 0 ? topLines[i - 1] : '';
        detectedFam = resolveCanonicalFamily(l, prevZh);
        if (detectedFam) {
          detectedZh = prevZh.replace(/[^一-龥]/g, '');
          break;
        }
      }
    }
    if (!detectedFam) continue;
    if (seenFamilies.has(detectedFam)) continue;

    // Must have real narrative description (>= 120 chars)
    const bodyLines = cleanPageLines(pg.text);
    const descRaw = bodyLines
      .filter((l) => !/^[A-Z\s\-]{5,}$/.test(l) && !/^[\u4e00-\u9fff]{2,8}科[-－—]?$/.test(l))
      .join('\n');
    if (descRaw.length < 100) continue;

    seenFamilies.add(detectedFam);
    const zhName = KNOWN_SPIDER_FAMILIES.get(detectedFam) || toHkClean(detectedZh) || detectedFam;
    familySections.push({
      family: detectedFam,
      zhName,
      pdfPage: pg.page,
      bookPage: Math.max(1, pg.page - 18),
      descriptionZh: toHkClean(descRaw),
    });
  }

  familySections.sort((a, b) => a.pdfPage - b.pdfPage);
  console.log(`Detected ${familySections.length} spider family opener sections.`);

  // Assign endPdfPage for each family section
  for (let i = 0; i < familySections.length; i++) {
    familySections[i].endPdfPage =
      i + 1 < familySections.length ? familySections[i + 1].pdfPage - 1 : 944;
  }

  // Step 3: Parse all structured species entries inside each family section
  const hkSpiderSet = loadHkSpiderSet();
  const speciesList = [];
  const bySci = {};
  const speciesByFamily = new Map();
  const genusStatsMap = new Map();
  const familiesByName = {};

  function resolveFamilyForPage(pdfPage) {
    let cur = familySections[0];
    for (const f of familySections) {
      if (f.pdfPage <= pdfPage) cur = f;
      else break;
    }
    return cur;
  }

  // Collect all species accounts across body pages 43..944
  for (const pg of allPages) {
    if (pg.page < 43 || pg.page > 944) continue;
    const famSec = resolveFamilyForPage(pg.page);
    if (!famSec) continue;

    const fixedText = fixSpiderOcrSimplified(pg.text);
    if (!fixedText.includes('【特征识别】')) continue;

    const lines = cleanPageLines(fixedText);
    const joined = lines.join('\n');

    // Split before each species heading line followed soon by 【特征识别】
    // Pattern: "<ChineseName> <Genus species>" right before 【特征识别】
    const blockRegex =
      /(?:^|\n)([\u4e00-\u9fff]{2,14})\s+([A-Z][a-zA-Z\-]{2,26}\s+(?:sp\.?\s*\d*|[a-zA-Z\-]{3,28}(?:\s+[a-z]{3,24})?))[^\n]*\n\s*【特征识别】([\s\S]*?)(?=(?:\n[\u4e00-\u9fff]{2,14}\s+[A-Z][a-zA-Z\-]{2,26}\s+(?:sp\.?\s*\d*|[a-z]{3,28})[^\n]*\n\s*【特征识别】)|$)/g;

    let match;
    while ((match = blockRegex.exec(joined)) !== null) {
      const rawZhSimp = match[1].trim();
      const rawSci = match[2].trim();
      const body = match[3].trim();

      const cleanedSci = cleanLatinSpeciesName(rawSci);
      if (!cleanedSci) continue;

      // Cross-check against scientific index for typo correction (edit distance <= 1)
      let canonicalSci = cleanedSci;
      const lowerSci = cleanedSci.toLowerCase();
      if (indexBinomials.has(lowerSci)) {
        canonicalSci = indexBinomials.get(lowerSci);
      } else if (!cleanedSci.includes('sp.')) {
        for (const [k, v] of indexBinomials.entries()) {
          if (k[0] === lowerSci[0] && levenshtein(lowerSci, k) <= 1) {
            canonicalSci = v;
            break;
          }
        }
      }

      const flatBody = body
        .replace(/\s*\n+\s*/g, '')
        .replace(/【\s*习\s*性\s*】/g, '【习性】')
        .replace(/【\s*分\s*布\s*】/g, '【分布】');
      const diagMatch = flatBody.match(/^([\s\S]*?)(?=【习性】|【分布】|$)/);
      const habitMatch = flatBody.match(/【习性】([\s\S]*?)(?=【分布】|$)/);
      const distMatch = flatBody.match(/【分布】([\s\S]*?)$/);

      const diagnosisZh = toHkClean(diagMatch?.[1] || '');
      const habitsZh = toHkClean(habitMatch?.[1] || '');
      const distributionZh = toHkClean(
        (distMatch?.[1] || '')
          // Strip trailing photo credit lines accidentally merged at bottom of 【分布】
          .replace(/[\u4e00-\u9fff]{2,10}（(?:雄蛛|雌蛛|幼体|亚成体|卵囊|蛛网)）[\s\S]*$/, '')
      );

      const zhName = toHkClean(rawZhSimp);
      const genus = canonicalSci.split(' ')[0];
      const normKey = canonicalSci.toLowerCase();
      const binKey = normalizeBinomial(canonicalSci);

      // Avoid duplicate entry if same species spans across page break
      if (bySci[normKey] !== undefined) {
        const existing = speciesList[bySci[normKey]];
        if (!existing.habitsZh && habitsZh) existing.habitsZh = habitsZh;
        if (!existing.distributionZh && distributionZh) existing.distributionZh = distributionZh;
        continue;
      }

      const inHK =
        hkSpiderSet.has(normKey) ||
        hkSpiderSet.has(binKey) ||
        distributionZh.includes('香港');

      const chapterId = `cnsp-${famSec.family.toLowerCase()}`;
      const record = {
        id: `cnsp-${speciesList.length + 1}`,
        scientificName: canonicalSci,
        zhName,
        zhNameSimplified: rawZhSimp !== zhName ? rawZhSimp : undefined,
        family: famSec.family,
        familyZh: famSec.zhName,
        genus,
        diagnosisZh,
        habitsZh,
        distributionZh,
        bookPage: Math.max(1, pg.page - 18),
        pdfPage: pg.page,
        chapterId,
        inHK: inHK || undefined,
      };

      const idx = speciesList.length;
      speciesList.push(record);
      bySci[normKey] = idx;
      if (!canonicalSci.includes('sp.') && bySci[binKey] === undefined) {
        bySci[binKey] = idx;
      }

      if (!speciesByFamily.has(famSec.family)) speciesByFamily.set(famSec.family, []);
      speciesByFamily.get(famSec.family).push(record);

      const gKey = `${famSec.family}::${genus}`;
      if (!genusStatsMap.has(gKey)) {
        genusStatsMap.set(gKey, {
          genus,
          genusZh: '',
          family: famSec.family,
          familyZh: famSec.zhName,
          speciesCount: 0,
        });
      }
      genusStatsMap.get(gKey).speciesCount += 1;
    }
  }

  console.log(`Extracted ${speciesList.length} Chinese spider species across ${speciesByFamily.size} families (${genusStatsMap.size} genera).`);
  const hkMatchedCount = speciesList.filter((s) => s.inHK).length;
  console.log(`HK matched / HK distribution spider species: ${hkMatchedCount}`);

  // Step 4: Render 71 family opener diagnostic plates via ocr-pdf-helper
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  const thumbJobs = familySections.map((f) => ({
    id: f.family.toLowerCase(),
    pdf: PDF_PATH,
    page: f.pdfPage,
    maxWidth: 640,
    quality: 0.52,
    out: path.join(THUMB_DIR, `${f.family.toLowerCase()}.jpg`),
  }));
  const thumbManifest = path.join(THUMB_DIR, 'thumb-jobs.json');
  fs.writeFileSync(thumbManifest, JSON.stringify(thumbJobs, null, 2));
  console.log(`Rendering ${thumbJobs.length} family diagnostic plates...`);
  execFileSync(HELPER_BIN, ['--batch-thumbs', thumbManifest], { stdio: 'inherit' });

  const platesByFamily = {};
  const platesList = [];
  for (const f of familySections) {
    const imgPath = path.join(THUMB_DIR, `${f.family.toLowerCase()}.jpg`);
    if (fs.existsSync(imgPath)) {
      const b64 = fs.readFileSync(imgPath).toString('base64');
      const item = {
        id: `cnsp-plate-${f.family.toLowerCase()}`,
        key: f.family.toLowerCase(),
        titleZh: `${f.zhName} ${f.family} 科級鑑定與代表圖版`,
        subtitleZh: `《中國蜘蛛生態大圖鑑》P.${f.bookPage}`,
        bookPage: f.bookPage,
        pdfPage: f.pdfPage,
        dataUri: `data:image/jpeg;base64,${b64}`,
      };
      platesByFamily[f.family.toLowerCase()] = item;
      platesList.push(item);
    }

    familiesByName[f.family.toLowerCase()] = {
      family: f.family,
      zhName: f.zhName,
      bookPage: f.bookPage,
      pdfPage: f.pdfPage,
      descriptionZh: f.descriptionZh,
      speciesCount: (speciesByFamily.get(f.family) || []).length,
      hasPlate: Boolean(platesByFamily[f.family.toLowerCase()]),
      platePdfPage: f.pdfPage,
    };
  }

  // Step 5: Build LiteratureView chapters (Overview + 71 Family chapters with bidirectional species mentions)
  const chapters = [];
  // Overview chapter (p.19..40)
  const overviewPages = [];
  for (const pg of allPages) {
    if (pg.page < 19 || pg.page > 40) continue;
    const txt = toHkClean(cleanPageLines(pg.text).join('\n'));
    if (txt.length < 30) continue;
    overviewPages.push({ p: pg.page - 18, text: txt, mentions: [] });
  }
  if (overviewPages.length > 0) {
    chapters.push({
      id: 'cnsp-overview',
      issueNum: 0,
      issueLabel: '總論：蜘蛛地理分佈',
      dateLabel: 'P.1–22',
      filename: '中国蜘蛛生态大图鉴.pdf',
      highlightTitle: '影響蜘蛛地理分佈的重要因素、世界蜘蛛與中國蜘蛛地理分佈總結',
      pageCount: overviewPages.length,
      mentionedSpeciesCount: 0,
      mentionedSpecies: [],
      pages: overviewPages,
    });
  }

  familySections.forEach((f, idx) => {
    const famSpecies = speciesByFamily.get(f.family) || [];
    const pagesByBookPage = new Map();

    // Family opener page
    pagesByBookPage.set(f.bookPage, {
      p: f.bookPage,
      text: `${f.zhName} ${f.family}\n\n${f.descriptionZh}`,
      mentions: [],
    });

    for (const sp of famSpecies) {
      const entryText = [
        `${sp.zhName} ${sp.scientificName}`,
        sp.diagnosisZh ? `【特徵識別】${sp.diagnosisZh}` : '',
        sp.habitsZh ? `【習性】${sp.habitsZh}` : '',
        sp.distributionZh ? `【分佈】${sp.distributionZh}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const mention = {
        k: sp.scientificName.toLowerCase(),
        s: sp.scientificName,
        z: sp.zhName,
        t: [sp.scientificName, sp.zhName].filter((x) => x && x.length >= 3),
      };

      if (!pagesByBookPage.has(sp.bookPage)) {
        pagesByBookPage.set(sp.bookPage, {
          p: sp.bookPage,
          text: entryText,
          mentions: [mention],
        });
      } else {
        const pgRec = pagesByBookPage.get(sp.bookPage);
        pgRec.text += `\n\n${entryText}`;
        pgRec.mentions.push(mention);
      }
    }

    const sortedPages = [...pagesByBookPage.values()].sort((a, b) => a.p - b.p);
    chapters.push({
      id: `cnsp-${f.family.toLowerCase()}`,
      issueNum: idx + 1,
      issueLabel: `${f.zhName} ${f.family}`,
      dateLabel: `P.${f.bookPage}`,
      filename: '中国蜘蛛生态大图鉴.pdf',
      highlightTitle: `收錄 ${famSpecies.length} 種中國蜘蛛形態識別、習性與分佈`,
      pageCount: sortedPages.length,
      mentionedSpeciesCount: famSpecies.length,
      mentionedSpecies: famSpecies.map((s) => ({
        k: s.scientificName.toLowerCase(),
        s: s.scientificName,
        z: s.zhName,
        g: f.zhName,
      })),
      pages: sortedPages,
    });
  });

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: '《中國蜘蛛生態大圖鑑》',
    sourceTitleEn: 'Chinese Spiders Illustrated',
    authors: '張志升、王露雨 主編',
    publisher: '重慶大學出版社',
    totalFamilies: familySections.length,
    totalSpecies: speciesList.length,
    hkMatchedCount,
    familiesByName,
    generaList: [...genusStatsMap.values()].sort((a, b) =>
      a.family === b.family
        ? a.genus.localeCompare(b.genus)
        : a.family.localeCompare(b.family)
    ),
    species: speciesList,
    bySci,
    chapters,
  };

  const platesBundle = {
    generatedAt: new Date().toISOString(),
    totalPlates: platesList.length,
    byFamily: platesByFamily,
    plates: platesList,
  };

  fs.mkdirSync(VAULT_SRC_DIR, { recursive: true });
  const idxOut = path.join(VAULT_SRC_DIR, 'cn-spiders-index.json');
  const pltOut = path.join(VAULT_SRC_DIR, 'cn-spiders-plates.json');
  fs.writeFileSync(idxOut, JSON.stringify(indexBundle));
  fs.writeFileSync(pltOut, JSON.stringify(platesBundle));
  console.log(
    `Wrote cn-spiders-index.json (${(fs.statSync(idxOut).size / 1024 / 1024).toFixed(2)} MB) and cn-spiders-plates.json (${(fs.statSync(pltOut).size / 1024 / 1024).toFixed(2)} MB)`
  );
}

main();
