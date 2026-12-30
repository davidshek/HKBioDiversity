/**
 * Portable Extractor & Image Compressor for:
 *   HKU School of Biological Sciences — Freshwater Macroinvertebrates in Hong Kong: Odonata
 *   Source: https://www.biosch.hku.hk/ecology/staffhp/dd/macroinvertebrates/Odonata/odonata.html
 *
 * Outputs 4 vault-source JSON files (later encrypted into AES-256-GCM lazy shards):
 *   1. data-raw/vault-source/hku-odonata-larvae-index.json
 *   2. data-raw/vault-source/hku-odonata-larvae-plates.json (13 overview & comparative plates, 960px JPEG q=72)
 *   3. data-raw/vault-source/hku-odonata-larvae-anisoptera-photos.json (640px JPEG q=60)
 *   4. data-raw/vault-source/hku-odonata-larvae-zygoptera-photos.json  (640px JPEG q=60)
 *
 * Strictly relative paths from project root (zero hardcoded local paths).
 */

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'hku-odonata-cache');
const OUT_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

const BASE_URL =
  'https://www.biosch.hku.hk/ecology/staffhp/dd/macroinvertebrates/Odonata/';
const INDEX_URL = `${BASE_URL}odonata.html`;

const ANISOPTERA_FAMILIES = new Set([
  'aeshnidae',
  'cordulegastridae',
  'corduliidae',
  'gomphidae',
  'libellulidae',
  'macromiidae',
  'synthemistidae',
]);

function decodeEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) =>
      String.fromCharCode(parseInt(h, 16))
    );
}

function cleanHtmlText(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function labelForLarvaImage(filename) {
  const base = path.basename(filename).replace(/\.[^.]+$/, '');
  const low = base.toLowerCase();
  if (low.includes('fullview') || low.includes('dorsal') || low.includes('habitus')) {
    return { en: base.replace(/_/g, ' '), zh: '全體背視 (Full view)' };
  }
  if (low.includes('lateral')) {
    return { en: base.replace(/_/g, ' '), zh: '側面觀 (Lateral)' };
  }
  if (low.includes('head')) {
    return { en: base.replace(/_/g, ' '), zh: '頭部與眼／觸角 (Head)' };
  }
  if (low.includes('labium') || low.includes('prementum') || low.includes('palp') || low.includes('mask')) {
    return { en: base.replace(/_/g, ' '), zh: '下唇面罩 (Labium)' };
  }
  if (low.includes('gill') || low.includes('caudal')) {
    return { en: base.replace(/_/g, ' '), zh: '尾鰓結構 (Caudal gills)' };
  }
  if (low.includes('anal') || low.includes('pyramid') || low.includes('cerci')) {
    return { en: base.replace(/_/g, ' '), zh: '肛錐／尾附器 (Anal pyramid)' };
  }
  if (low.includes('abdomen') || low.includes('spine')) {
    return { en: base.replace(/_/g, ' '), zh: '腹部與背／側刺 (Abdomen)' };
  }
  if (low.includes('antenna')) {
    return { en: base.replace(/_/g, ' '), zh: '觸角結構 (Antennae)' };
  }
  if (low.includes('exuvia')) {
    return { en: base.replace(/_/g, ' '), zh: '羽化蛻殼 (Exuviae)' };
  }
  if (low.includes('thorax') || low.includes('wing')) {
    return { en: base.replace(/_/g, ' '), zh: '胸部與翅芽 (Thorax / Wing pads)' };
  }
  return { en: base.replace(/_/g, ' '), zh: base.replace(/_/g, ' ') };
}

const OVERVIEW_PLATE_LABELS = {
  Color_comparison: {
    zh: '稚蟲體色隨環境變異對比',
    en: 'Larval body coloration comparison',
  },
  ComparisonHead: {
    zh: '各科稚蟲頭部形狀、複眼與觸角對比',
    en: 'Comparison of larval head shape, eyes and antennae across families',
  },
  Labium_annotation: {
    zh: '蜻蛉目稚蟲下唇面罩（Labium）結構標註（前頦、側葉、鬚剛毛、活動鉤）',
    en: 'Annotated larval labium structure (prementum, labial palps, setae, movable hook)',
  },
  Gills: {
    zh: '束翅亞目稚蟲尾鰓（Caudal gills）多樣性',
    en: 'Diversity of damselfly caudal gills',
  },
  Regenerated_gills: {
    zh: '脫落後再生尾鰓（Regenerated gills）形態差異警示',
    en: 'Regenerated caudal gills vs original form',
  },
  ID_features: {
    zh: '稚蟲外部形態鑑定特徵總圖（頭、胸、翅芽、腹刺、尾鰓／肛錐）',
    en: 'Overview of larval external diagnostic features',
  },
  Exuviae_r: {
    zh: '羽化蛻殼（Exuviae）觀察與鑑定特徵',
    en: 'Exuviae identification features',
  },
  Comparison_libellulid_heads: {
    zh: '蜻科（Libellulidae）各屬稚蟲頭部與額部斑紋對比',
    en: 'Comparison of Libellulidae larval heads',
  },
  Outer_inner_premental_setae: {
    zh: '前頦剛毛（Premental setae）內外列計數示意圖',
    en: 'Outer and inner premental setae arrangement',
  },
  'ComparisonHead_Orthetrum_S4-7': {
    zh: '灰蜻屬（Orthetrum）稚蟲頭部與第 4–7 腹節背刺對比',
    en: 'Comparison of Orthetrum larval heads and abdominal dorsal spines (S4–S7)',
  },
  Comparison_Trithemis: {
    zh: '褐蜻屬（Trithemis）稚蟲形態對比（一）',
    en: 'Comparison of Trithemis larvae (1)',
  },
  Comparison_Trithemis_01: {
    zh: '褐蜻屬（Trithemis）稚蟲形態對比（二）',
    en: 'Comparison of Trithemis larvae (2)',
  },
  Comparison_lateral_spines: {
    zh: '腹部側刺（Lateral spines）與背刺形態對比',
    en: 'Comparison of abdominal lateral spines',
  },
};

async function fetchCachedText(relPath, url) {
  const localPath = path.join(CACHE_DIR, 'html', relPath);
  if (existsSync(localPath)) {
    return fs.readFile(localPath, 'utf8');
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const text = await res.text();
  await fs.mkdir(path.dirname(localPath), { recursive: true });
  await fs.writeFile(localPath, text, 'utf8');
  return text;
}

async function fetchAndCompressImageDataUri(relPath, url, maxDim, quality) {
  const safeRel = relPath.replace(/[^A-Za-z0-9._/-]/g, '_');
  const rawPath = path.join(CACHE_DIR, 'raw-img', safeRel);
  const compPath = path.join(
    CACHE_DIR,
    `comp-${maxDim}-q${quality}`,
    safeRel.replace(/\.[^.]+$/, '.jpg')
  );

  if (existsSync(compPath)) {
    const buf = await fs.readFile(compPath);
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  }

  if (!existsSync(rawPath)) {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = new Uint8Array(await res.arrayBuffer());
      await fs.mkdir(path.dirname(rawPath), { recursive: true });
      await fs.writeFile(rawPath, arr);
    } catch {
      return null;
    }
  }

  await fs.mkdir(path.dirname(compPath), { recursive: true });
  try {
    execFileSync('sips', [
      '-s',
      'format',
      'jpeg',
      '-s',
      'formatOptions',
      String(quality),
      '-Z',
      String(maxDim),
      rawPath,
      '--out',
      compPath,
    ], { stdio: 'ignore' });
    const buf = await fs.readFile(compPath);
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const i = nextIdx++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );
  return results;
}

/**
 * Load official 2021 HK Odonata scientific names & synonyms so HKU historical names map cleanly!
 */
async function buildHkOdonataCanonicalMap() {
  const map = new Map(); // lower name/syn -> { scientificName, zhName, family }
  const normBin = (s) =>
    String(s || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .join(' ')
      .toLowerCase();

  try {
    const insects = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'checklist-insects.json'), 'utf8')
    );
    for (const r of insects) {
      if (r[5] !== 'Odonata') continue;
      const sci = String(r[1] || '').trim();
      const fam = String(r[7] || '').trim();
      const zh = String(r[10] || '').trim();
      const entry = { scientificName: sci, zhName: zh, family: fam };
      map.set(sci.toLowerCase(), entry);
      map.set(normBin(sci), entry);
      for (const syn of r[13] || []) {
        const m = String(syn).match(/[A-Z][a-z]+\s+[a-z]+/);
        if (m) map.set(m[0].toLowerCase(), entry);
      }
    }
  } catch {
    // ignore
  }

  try {
    const dfBooks = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, 'dragonfly-books-index.json'), 'utf8')
    );
    for (const [k, acc] of Object.entries(dfBooks.bySci || {})) {
      const sci = acc.scientificName || k;
      const entry = {
        scientificName: sci,
        zhName: acc.book2004?.zhName || '',
        family: acc.family || '',
      };
      if (!map.has(k.toLowerCase())) map.set(k.toLowerCase(), entry);
      if (acc.book2004?.bookSciName) {
        const bKey = normBin(acc.book2004.bookSciName);
        if (!map.has(bKey)) map.set(bKey, entry);
      }
      if (acc.book1995?.bookSciName) {
        const bKey = normBin(acc.book1995.bookSciName);
        if (!map.has(bKey)) map.set(bKey, entry);
      }
    }
  } catch {
    // ignore
  }

  // Known HKU -> 2021 HK Odonata spelling/taxonomic updates
  const explicitFixes = {
    'anaciaeschna jaspidea': 'Anaciaeschna jaspidea',
    'crocothemis servilia servillia': 'Crocothemis servilia',
    'cercion calamorum': 'Paracercion calamorum',
    'cercion melanotum': 'Paracercion melanotum',
    'coeliccia cyanomelas': 'Coeliccia cyanomelas',
    'leptogomphus elegans': 'Leptogomphus elegans',
    'drepanosticta hongkongensis': 'Protosticta hongkongensis',
    'sinosticta ogatai': 'Sinosticta ogatai',
    'philoganga vetusta': 'Philoganga vetusta',
    'megalestes micans': 'Megalestes micans',
    'rhinocypha perforata': 'Aristocypha perforata',
    'euphaea decorata': 'Euphaea decorata',
    'mnias mneme': 'Matrona basilaris',
    'zygonyx iris': 'Zygonyx iris',
    'zygonyx asahinai': 'Zygonyx asahinai',
    'orthetrum luzonium': 'Orthetrum luzonicum',
    'orthetum triangulare': 'Orthetrum triangulare',
    'ischura senegalensis': 'Ischnura senegalensis',
    'ceriagrion auranticum': 'Ceriagrion auranticum',
    'ceriagrion auranticum ryukyuanum': 'Ceriagrion auranticum',
    'leptogomphus hongkongensis': 'Leptogomphus elegans hongkongensis',
  };

  return {
    resolve(hkuSciName) {
      const cleaned = String(hkuSciName || '')
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const low = cleaned.toLowerCase();
      const bin = normBin(cleaned);
      if (map.has(low)) return map.get(low);
      if (map.has(bin)) return map.get(bin);
      const fixed = explicitFixes[low] || explicitFixes[bin];
      if (fixed && map.has(fixed.toLowerCase())) return map.get(fixed.toLowerCase());
      return null;
    },
  };
}

async function main() {
  console.log('Fetching HKU Odonata Larvae index page...');
  const indexHtml = await fetchCachedText('odonata.html', INDEX_URL);
  const canonical = await buildHkOdonataCanonicalMap();

  // Extract 13 overview & comparative plates
  const overviewImgPaths = [
    ...new Set(
      [...indexHtml.matchAll(/src="(A-pics\/[^"]+\.(?:jpg|jpeg|png))"/gi)].map(
        (m) => m[1]
      )
    ),
  ];

  // Extract overview intro & 9-point larval ID checklist
  const overviewTextRaw = cleanHtmlText(
    indexHtml.split(/Checklist of Hong Kong Anisoptera/i)[0] || indexHtml
  );
  const introMatch = overviewTextRaw.match(
    /The total number of odonate species[\s\S]*?(?=Damselflies, larvae have|$)/i
  );
  const gillsMatch = overviewTextRaw.match(
    /Damselflies, larvae have[\s\S]*?(?=For families or genera identification|$)/i
  );
  const guideMatch = overviewTextRaw.match(
    /For families or genera identification[\s\S]*$/i
  );

  const idFeaturesGuide = [];
  if (guideMatch) {
    const rawGuide = guideMatch[0].replace(
      /^For families or genera identification[^\n]*\n?/i,
      ''
    );
    for (const m of rawGuide.matchAll(/(?:^|\n)\s*(\d+)\.\s*([^\n]+(?:\n(?!\s*\d+\.)[^\n]+)*)/g)) {
      idFeaturesGuide.push(m[2].replace(/\s+/g, ' ').trim());
    }
  }

  // Extract reference citations at bottom of odonata.html
  const refsRaw = cleanHtmlText(
    indexHtml.split(/References/i)[1] || ''
  )
    .replace(/Copyright reserved[\s\S]*$/i, '')
    .trim();

  // Extract all 100 species links
  const speciesLinks = [
    ...new Set(
      [...indexHtml.matchAll(/href="([^"]+\.html)"/gi)]
        .map((m) => m[1])
        .filter((l) => l.includes('/') && !l.startsWith('..') && !l.startsWith('http'))
    ),
  ];
  console.log(
    `Found ${overviewImgPaths.length} overview anatomy plates and ${speciesLinks.length} species larval pages.`
  );

  // Download & compress 13 overview plates (960px JPEG q=72)
  const overviewPlatesMeta = [];
  const overviewPlatesById = {};
  for (const relImg of overviewImgPaths) {
    const stem = path.basename(relImg).replace(/\.[^.]+$/, '');
    const id = `hku-plate-${stem.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const labels = OVERVIEW_PLATE_LABELS[stem] || {
      zh: stem.replace(/_/g, ' '),
      en: stem.replace(/_/g, ' '),
    };
    const dataUri = await fetchAndCompressImageDataUri(
      relImg,
      `${BASE_URL}${encodeURI(relImg)}`,
      960,
      72
    );
    if (dataUri) {
      overviewPlatesById[id] = dataUri;
      overviewPlatesMeta.push({
        id,
        titleZh: labels.zh,
        titleEn: labels.en,
        sourceUrl: `${BASE_URL}${encodeURI(relImg)}`,
      });
    }
  }
  console.log(`Compressed ${overviewPlatesMeta.length} HKU overview comparative plates.`);

  // Fetch & parse all 100 species larval pages + compress their macro photos (640px JPEG q=60)
  const anisopteraPhotosById = {};
  const zygopteraPhotosById = {};

  const parsedSpecies = await runPool(speciesLinks, 4, async (relLink, idx) => {
    const fullUrl = `${BASE_URL}${encodeURI(relLink)}`;
    const html = await fetchCachedText(relLink, fullUrl);
    const dir = relLink.slice(0, relLink.lastIndexOf('/') + 1);
    const folderFamily = relLink.split('/')[0] || '';
    const suborder = ANISOPTERA_FAMILIES.has(folderFamily.toLowerCase())
      ? 'Anisoptera'
      : 'Zygoptera';

    const text = cleanHtmlText(html);
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(
        (l) =>
          l &&
          !/^Freshwater Macroinvertebrates in Hong Kong$/i.test(l) &&
          !/^Copyright reserved/i.test(l) &&
          !/^Webmaster$/i.test(l)
      );

    // Derive scientific name & English name from first heading lines or filename
    const fileStem = path.basename(relLink, '.html').replace(/_/g, ' ');
    let hkuSciName = fileStem;
    let enName = '';
    const headBlock = lines.slice(0, 3).join(' ');
    const titleMatch = headBlock.match(
      /^([A-Z][a-z]+(?:\s+[a-z.]+){1,2})\s*(?:\(([^()]{2,60})\))?/
    );
    if (titleMatch) {
      hkuSciName = titleMatch[1].trim();
      enName = (titleMatch[2] || '').trim();
    } else if (lines[0] && /^[A-Z][a-z]+\s+/.test(lines[0])) {
      hkuSciName = lines[0].replace(/\(.*$/, '').trim();
      const em = lines[0].match(/\(([^()]+)\)/);
      if (em) enName = em[1].trim();
    }

    const joined = lines.join('\n');
    const habMatch = joined.match(
      /Habitat\s*:\s*([\s\S]*?)(?=(?:General\s+appearance|Description|Diagnostic|Remarks|Notes|Distribution)\s*:|$)/i
    );
    const appMatch = joined.match(
      /(?:General\s+appearance|Description)\s*:\s*([\s\S]*?)(?=(?:Remarks|Notes|Distribution|Copyright)\s*:|$)/i
    );
    const remMatch = joined.match(
      /(?:Remarks|Notes)\s*:\s*([\s\S]*?)(?=(?:Copyright|$))/i
    );

    const habitatEn = habMatch
      ? habMatch[1].replace(/\s+/g, ' ').trim()
      : '';
    const appearanceEn = appMatch
      ? appMatch[1].replace(/\s+/g, ' ').trim()
      : lines
          .slice(1)
          .join(' ')
          .replace(/^Habitat\s*:[^.]*\.\s*/i, '')
          .trim()
          .slice(0, 1000);
    const remarksEn = remMatch
      ? remMatch[1].replace(/\s+/g, ' ').trim()
      : '';

    const matched = canonical.resolve(hkuSciName) || canonical.resolve(fileStem);
    const canonicalSci = matched?.scientificName || hkuSciName;
    const family = matched?.family || folderFamily;

    // Collect & compress species larval images
    const rawImgs = [
      ...new Set(
        [...html.matchAll(/<img[^>]+src="([^"]+\.(?:jpg|jpeg|png))"/gi)]
          .map((m) => m[1])
          .filter((src) => !/Title_odonata|banner|logo/i.test(src))
      ),
    ];

    const photos = [];
    for (let pi = 0; pi < rawImgs.length; pi++) {
      const imgRel = rawImgs[pi];
      const imgFullRel = imgRel.startsWith('../')
        ? path.posix.normalize(path.posix.join(dir, imgRel))
        : `${dir}${imgRel}`;
      const imgUrl = `${BASE_URL}${encodeURI(imgFullRel)}`;
      const photoId = `hku-larva-${idx + 1}-${pi + 1}`;
      const dataUri = await fetchAndCompressImageDataUri(
        imgFullRel,
        imgUrl,
        540,
        54
      );
      if (dataUri) {
        if (suborder === 'Anisoptera') {
          anisopteraPhotosById[photoId] = dataUri;
        } else {
          zygopteraPhotosById[photoId] = dataUri;
        }
        const lbl = labelForLarvaImage(imgRel);
        photos.push({
          id: photoId,
          labelZh: lbl.zh,
          labelEn: lbl.en,
          sourceUrl: imgUrl,
        });
      }
    }

    if ((idx + 1) % 20 === 0 || idx === speciesLinks.length - 1) {
      console.log(`   Processed ${idx + 1}/${speciesLinks.length} HKU larval species...`);
    }

    return {
      id: `hku-odo-${idx + 1}`,
      hkuSciName,
      scientificName: canonicalSci,
      zhName: matched?.zhName || '',
      enName,
      suborder,
      family,
      sourceUrl: fullUrl,
      habitatEn,
      appearanceEn,
      remarksEn,
      photos,
    };
  });

  // Build bySci & byFamily indices + LiteratureView chapters grouped by family
  const bySci = {};
  const byFamily = {};
  const familyGroups = new Map();
  let matchedHkCount = 0;

  for (const sp of parsedSpecies) {
    if (sp.zhName) matchedHkCount++;
    const keys = new Set([
      sp.scientificName.toLowerCase(),
      sp.scientificName.split(/\s+/).slice(0, 2).join(' ').toLowerCase(),
      sp.hkuSciName.toLowerCase(),
      sp.hkuSciName.split(/\s+/).slice(0, 2).join(' ').toLowerCase(),
    ]);
    for (const k of keys) {
      if (k && !bySci[k]) bySci[k] = sp.id;
    }
    const fk = sp.family.toLowerCase();
    if (!byFamily[fk]) byFamily[fk] = [];
    byFamily[fk].push(sp.id);

    if (!familyGroups.has(sp.family)) familyGroups.set(sp.family, []);
    familyGroups.get(sp.family).push(sp);
  }

  const chapters = [
    {
      id: 'hku-odonata-overview',
      issueNum: 1,
      issueLabel: 'HKU 香港蜻蜓稚蟲（水蠆）總論與 9 大科屬鑑定步驟',
      dateLabel: 'HKU SBS',
      filename: 'odonata.html',
      highlightTitle: 'Odonata Larval Pictorial Guide Overview',
      pageCount: 2,
      mentionedSpeciesCount: 0,
      mentionedSpecies: [],
      pages: [
        {
          p: 1,
          text: [
            'HKU Freshwater Macroinvertebrates in Hong Kong — Odonata (Dragonfly & Damselfly Larvae)',
            introMatch ? introMatch[0].replace(/\s+/g, ' ').trim() : '',
            gillsMatch ? gillsMatch[0].replace(/\s+/g, ' ').trim() : '',
            'For families or genera identification (9-point larval checklist):',
            ...idFeaturesGuide.map((item, i) => `${i + 1}. ${item}`),
          ]
            .filter(Boolean)
            .join('\n\n'),
          mentions: [],
        },
        {
          p: 2,
          text: `Key Literature References (HKU Odonata Larvae Guide):\n\n${refsRaw}`,
          mentions: [],
        },
      ],
    },
  ];

  let chIdx = 2;
  for (const [fam, list] of [...familyGroups.entries()].sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    const sub = list[0]?.suborder || 'Anisoptera';
    chapters.push({
      id: `hku-odonata-fam-${fam.toLowerCase()}`,
      issueNum: chIdx++,
      issueLabel: `${fam}（${sub === 'Anisoptera' ? '差翅亞目' : '束翅亞目'} · ${list.length} 種稚蟲）`,
      dateLabel: 'HKU SBS',
      filename: `${fam}.html`,
      highlightTitle: `${fam} Larval Accounts`,
      pageCount: list.length,
      mentionedSpeciesCount: list.length,
      mentionedSpecies: list.map((sp) => ({
        k: sp.scientificName.toLowerCase(),
        s: sp.scientificName,
        z: sp.zhName || sp.enName || sp.scientificName,
      })),
      pages: list.map((sp, i) => ({
        p: i + 1,
        text: [
          `${sp.scientificName}${sp.zhName ? ` (${sp.zhName})` : ''}${sp.enName ? ` — ${sp.enName}` : ''}`,
          sp.hkuSciName !== sp.scientificName ? `HKU page name: ${sp.hkuSciName}` : '',
          sp.habitatEn ? `Habitat: ${sp.habitatEn}` : '',
          sp.appearanceEn ? `General appearance: ${sp.appearanceEn}` : '',
          sp.remarksEn ? `Remarks: ${sp.remarksEn}` : '',
          `Photos archived (${sp.photos.length}): ${sp.photos.map((p) => p.labelZh).join('、')}`,
          `Source: ${sp.sourceUrl}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        mentions: [
          {
            k: sp.scientificName.toLowerCase(),
            s: sp.scientificName,
            z: sp.zhName || sp.enName || sp.scientificName,
            t: [sp.scientificName, ...(sp.zhName ? [sp.zhName] : [])],
          },
        ],
      })),
    });
  }

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle:
      'Freshwater Macroinvertebrates in Hong Kong — Odonata Larvae Pictorial Guide',
    sourceOrg:
      'School of Biological Sciences, The University of Hong Kong (Prof. David Dudgeon Lab)',
    sourceUrl: INDEX_URL,
    copyrightNotice:
      '© School of Biological Sciences, The University of Hong Kong (Copyright reserved). Archived strictly inside personal AES-256-GCM encrypted vault for private field study.',
    overviewIntroEn: introMatch ? introMatch[0].replace(/\s+/g, ' ').trim() : '',
    gillsOverviewEn: gillsMatch ? gillsMatch[0].replace(/\s+/g, ' ').trim() : '',
    idFeaturesGuide,
    referencesText: refsRaw,
    totalSpecies: parsedSpecies.length,
    matchedHkCount,
    totalOverviewPlates: overviewPlatesMeta.length,
    totalSpeciesPhotos:
      Object.keys(anisopteraPhotosById).length +
      Object.keys(zygopteraPhotosById).length,
    overviewPlates: overviewPlatesMeta,
    accounts: parsedSpecies,
    bySci,
    byFamily,
    chapters,
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  const writeJson = async (fname, obj) => {
    const outPath = path.join(OUT_DIR, fname);
    await fs.writeFile(outPath, JSON.stringify(obj), 'utf8');
    const st = await fs.stat(outPath);
    console.log(`   [WROTE] ${fname} (${(st.size / 1024 / 1024).toFixed(2)} MB)`);
  };

  await writeJson('hku-odonata-larvae-index.json', indexBundle);
  await writeJson('hku-odonata-larvae-plates.json', {
    generatedAt: indexBundle.generatedAt,
    totalPlates: overviewPlatesMeta.length,
    platesById: overviewPlatesById,
  });
  await writeJson('hku-odonata-larvae-anisoptera-photos.json', {
    generatedAt: indexBundle.generatedAt,
    suborder: 'Anisoptera',
    totalPhotos: Object.keys(anisopteraPhotosById).length,
    photosById: anisopteraPhotosById,
  });
  await writeJson('hku-odonata-larvae-zygoptera-photos.json', {
    generatedAt: indexBundle.generatedAt,
    suborder: 'Zygoptera',
    totalPhotos: Object.keys(zygopteraPhotosById).length,
    photosById: zygopteraPhotosById,
  });

  console.log(
    `\nDONE! HKU Odonata Larvae: ${parsedSpecies.length} species (${matchedHkCount} matched HK 2021), ${overviewPlatesMeta.length} overview plates, ${Object.keys(anisopteraPhotosById).length} Anisoptera + ${Object.keys(zygopteraPhotosById).length} Zygoptera macro photos.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
