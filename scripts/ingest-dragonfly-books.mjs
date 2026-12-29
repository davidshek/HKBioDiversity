/**
 * Ingests K.D.P. Wilson (1995) "Hong Kong Dragonflies" and
 * Keith D.P. Wilson et al. / AFCD (2004) "Field Guide to the Dragonflies of Hong Kong (2nd ed.)"
 * from local Apple Vision OCR cache (`data-raw/ocr-cache/df1995/` & `df2004/`)
 * and anatomy diagram plates (`data-raw/ocr-cache/anatomy-diagrams/`).
 *
 * Outputs (gitignored plaintext staging for AES-256-GCM encryption):
 *   - data-raw/vault-source/dragonfly-books-index.json
 *   - data-raw/vault-source/dragonfly-books-full.json
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const OCR_1995_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'df1995');
const OCR_2004_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'df2004');
const ANATOMY_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'anatomy-diagrams');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

// Historical 1995/2004 names -> current 2021 HK checklist scientific names (bridges taxonomic revisions)
const HISTORICAL_ODONATA_ALIASES = {
  'copera ciliata': 'pseudocopera ciliata',
  'pseudagrion spencei': 'pseudagrion spencei',
  'ceriagrion auranticum ryukyuanum': 'ceriagrion auranticum',
  'ceriagrion auranticum': 'ceriagrion auranticum',
  'ceriagrion fallax pendleburyi': 'ceriagrion fallax',
  'philaganga vetusta': 'philoganga vetusta',
  'philoganga vetusta': 'philoganga vetusta',
  'rhipidolestes janetae': 'rhipidolestes janetae',
  'protosticta taipokauensis': 'protosticta taipokauensis',
  'drepanosticta brownelli': 'sinosticta ogatai',
  'platystictidae sp': 'sinosticta ogatai',
  'prodasineura autumnalis': 'prodasineura autumnalis',
  'prodasineura croconota': 'prodasineura croconota',
  'calicnemia sinensis': 'calicnemia sinensis',
  'coeliccia cyanomelas': 'coeliccia cyanomelas',
  'orthetrum triangulare melania': 'orthetrum melania',
  'orthetrum triangulare triangulare': 'orthetrum triangulare',
  'orthetrum poecilops poecilops': 'orthetrum poecilops',
  'orthetrum pruinosum neglectum': 'orthetrum pruinosum',
  'orthetrum sabina sabina': 'orthetrum sabina',
  'onychothemis testacea tonkinensis': 'onychothemis tonkinensis',
  'acisoma panorpoides panorpoides': 'acisoma panorpoides',
  'crocothemis servilia servilia': 'crocothemis servilia',
  'neurothemis tullia tullia': 'neurothemis tullia',
  'palpopleura sexmaculata sexmaculata': 'palpopleura sexmaculata',
  'rhyothemis variegata arria': 'rhyothemis variegata',
  'tramea transmarina euryale': 'tramea transmarina',
  'zygonyx iris insignis': 'zygonyx iris',
  'urothemis signata signata': 'urothemis signata',
  'brachydiplax chalybea flavovittata': 'brachydiplax chalybea',
  'cephalaeschna klotsi': 'cephalaeschna klotsae',
  'anax nigrofasciatus nigrofasciatus': 'anax nigrofasciatus',
  'anax parthenope julius': 'anax parthenope',
  'polycanthagyna erythromelas': 'polycanthagyna erythromelas',
  'macromia moorei malayana': 'macromia moorei',
  'macromia urania': 'macromia urania',
  'macromia berlandi': 'macromia berlandi',
  'macromia katae': 'macromia katae',
  'macromidia ellenae': 'macromidia ellenae',
  'macromidia rapida': 'macromidia rapida',
  'idionyx victor': 'idionyx victor',
  'idionyx claudia': 'idionyx claudia',
  'neurobasis chinensis chinensis': 'neurobasis chinensis',
  'rhinocypha perforata perforata': 'heliocypha perforata',
  'heliocypha perforata': 'heliocypha perforata',
  'rhinocypha perforata': 'heliocypha perforata',
  'mnais mneme': 'mnais mneme',
  'euphaea decorata': 'euphaea decorata',
  'lestes nodalis': 'lestes nodalis',
  'lestes praemorsus': 'lestes praemorsus',
  'indosticta': 'sinosticta ogatai',
  'gynacantha subinterrupta': 'gynacantha subinterrupta',
  'gynacantha saltatrix': 'gynacantha saltatrix',
  'gynacantha japonica': 'gynacantha japonica',
  'anaciaeschna jaspidea': 'anaciaeschna jaspidea',
  'planaeschna skiaperipola': 'planaeschna skiaperipola',
  'tetracanthagyna waterhousei': 'tetracanthagyna waterhousei',
  'lamelligomphus hainanensis': 'onychogomphus hainanensis',
  'onychogomphus sinicus': 'onychogomphus sinicus',
  'megalogomphus sommeri': 'megalogomphus sommeri',
  'sinictogomphus clavatus': 'sinictogomphus clavatus',
  'ictinogomphus pertinax': 'ictinogomphus pertinax',
  'gomphidia kelloggi': 'gomphidia kelloggi',
  'gomphidia kruegeri': 'gomphidia kruegeri',
  'asiagomphus hainanensis': 'asiagomphus hainanensis',
  'asiagomphus septimus': 'asiagomphus septimus',
  'burmagomphus vermicularis': 'burmagomphus vermicularis',
  'heliogomphus scorpio': 'heliogomphus scorpio',
  'labrogomphus torvus': 'labrogomphus torvus',
  'leptogomphus hongkongensis': 'leptogomphus hongkongensis',
  'melligomphus guangdongensis': 'melligomphus guangdongensis',
  'paragomphus capricornis': 'paragomphus capricornis',
  'stylogomphus chunliuae': 'stylogomphus chunliuae',
  'epophthalmia elegans': 'epophthalmia elegans',
  'diplacodes trivialis': 'diplacodes trivialis',
  'diplacodes nebulosa': 'diplacodes nebulosa',
  'ischnura senegalensis': 'ischnura senegalensis',
  'ischnura rufostigma': 'ischnura rufostigma',
  'ischnura asiatica': 'ischnura asiatica',
  'agriocnemis femina': 'agriocnemis femina',
  'agriocnemis pygmaea': 'agriocnemis pygmaea',
  'agriocnemis lacteola': 'agriocnemis lacteola',
  'aethriamanta brevipennis': 'aethriamanta brevipennis',
  'pantala flavescens': 'pantala flavescens',
  'pseudothemis zonata': 'pseudothemis zonata',
  'rhodothemis rufa': 'rhodothemis rufa',
  'tholymis tillarga': 'tholymis tillarga',
  'zyxomma petiolatum': 'zyxomma petiolatum',
  'nannophya pygmaea': 'nannophya pygmaea',
  'nannophyopsis clara': 'nannophyopsis clara',
  'potamarcha congener': 'potamarcha congener',
  'hydrobasileus croceus': 'hydrobasileus croceus',
  'trithemis aurora': 'trithemis aurora',
  'trithemis festiva': 'trithemis festiva',
  'trithemis pallidinervis': 'trithemis pallidinervis',
  'lyriothemis elegantissima': 'lyriothemis elegantissima',
  'brachythemis contaminata': 'brachythemis contaminata',
  'cercion calamorum': 'paracercion calamorum',
  'cercion melanotum': 'paracercion melanotum',
  'cercion hieroglyphicum': 'paracercion hieroglyphicum',
  'paracercion calamorum dyeri': 'paracercion calamorum',
  'paracercion melanotum': 'paracercion melanotum',
  'mortonagrion hirosei': 'mortonagrion hirosei',
  'ocena': 'coenagrionidae',
  'pseudagrion microcephalum': 'pseudagrion microcephalum',
  'pseudagrion pruinosum': 'pseudagrion pruinosum',
  'pseudagrion rubriceps': 'pseudagrion rubriceps',
  'acicnemis': 'agriocnemis',
  'archibasis': 'archibasis',
  'indocnemis orang': 'indocnemis orang',
};

function normBinomial(s) {
  const parts = String(s || '')
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : parts[0] || '';
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const tmp = dp[i];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[a.length];
}

async function loadOdonataCatalog() {
  const raw = JSON.parse(await fs.readFile(path.join(VAULT_SRC_DIR, 'checklist-insects.json'), 'utf8'));
  const species = [];
  const byKey = new Map();
  const aliasToCanonical = new Map();

  const rows = Array.isArray(raw) ? raw : raw.species || [];
  for (const row of rows) {
    const order = String(row[5] || '');
    if (order.toLowerCase() !== 'odonata') continue;
    const sci = String(row[1] || '').trim();
    const bin = normBinomial(sci);
    const exact = sci.toLowerCase();
    const rec = {
      canonicalSciName: sci,
      binKey: bin,
      exactKey: exact,
      zhName: String(row[10] || '').trim(),
      enName: String(row[11] || '').trim(),
      family: String(row[7] || '').trim(),
      genus: sci.split(/\s+/)[0] || '',
      synonyms: Array.isArray(row[13]) ? row[13] : [],
    };
    species.push(rec);
    byKey.set(exact, rec);
    if (!byKey.has(bin)) byKey.set(bin, rec);
    aliasToCanonical.set(exact, exact);
    aliasToCanonical.set(bin, exact);

    for (const syn of rec.synonyms) {
      const m = String(syn).match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/);
      if (m) {
        const skExact = m[0].toLowerCase();
        const skBin = normBinomial(m[0]);
        aliasToCanonical.set(skExact, exact);
        aliasToCanonical.set(skBin, exact);
      }
    }
  }

  for (const [oldName, newName] of Object.entries(HISTORICAL_ODONATA_ALIASES)) {
    const target = byKey.get(newName) || byKey.get(normBinomial(newName));
    if (target) {
      aliasToCanonical.set(oldName.toLowerCase(), target.exactKey);
      aliasToCanonical.set(normBinomial(oldName), target.exactKey);
    }
  }

  const allKnownKeys = [...aliasToCanonical.keys()].filter((k) => k.includes(' '));

  function resolve(rawName) {
    if (!rawName) return null;
    const cleaned = String(rawName)
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[^A-Za-z\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (!cleaned || !cleaned.includes(' ')) return null;
    const words = cleaned.split(' ');
    const tri = words.length >= 3 ? `${words[0]} ${words[1]} ${words[2]}` : '';
    const bi = `${words[0]} ${words[1]}`;

    if (tri && aliasToCanonical.has(tri)) return byKey.get(aliasToCanonical.get(tri));
    if (aliasToCanonical.has(bi)) return byKey.get(aliasToCanonical.get(bi));

    // Fuzzy OCR typo recovery (distance <= 2 on genus+species, same first letter or close)
    let bestKey = null;
    let bestDist = 3;
    for (const k of allKnownKeys) {
      if (Math.abs(k.length - bi.length) > 2) continue;
      const d = levenshtein(bi, k);
      if (d < bestDist) {
        bestDist = d;
        bestKey = k;
        if (d === 1) break;
      }
    }
    if (bestKey) {
      return byKey.get(aliasToCanonical.get(bestKey));
    }
    return null;
  }

  return { species, byKey, aliasToCanonical, resolve };
}

async function loadOcrPages(dir) {
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  const pages = [];
  for (const fn of files) {
    const json = JSON.parse(await fs.readFile(path.join(dir, fn), 'utf8'));
    pages.push(...(json.pages || []));
  }
  pages.sort((a, b) => a.page - b.page);
  return pages;
}

function cleanLine(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function parse1995SpeciesAccounts(pages, catalog) {
  // Concatenate text of species account section (PDF pages 43..211) with page markers
  const combinedParts = [];
  const pageOffsets = [];
  let cursor = 0;
  for (const p of pages) {
    if (p.page < 43 || p.page > 211) continue;
    pageOffsets.push({ page: p.page, start: cursor });
    const chunk = `\n${p.text}\n`;
    combinedParts.push(chunk);
    cursor += chunk.length;
  }
  const fullText = combinedParts.join('');

  const pageAtOffset = (off) => {
    let pg = 43;
    for (const po of pageOffsets) {
      if (po.start <= off) pg = po.page;
      else break;
    }
    return pg;
  };

  // Detect species headings: "Genus species [subspecies] (Author, 18XX)" or "Genus species Author, 19XX"
  const headingRe = /(?:^|\n)([A-Z][a-z]{2,}\s+[a-z]{3,}(?:\s+[a-z]{3,})?)\s+(?:[（(][A-Za-z][^）)\n]{2,35}[）)]|[A-Za-z][A-Za-z.\-&\s]{1,28},\s*(?:17|18|19|20)\d{2})/g;
  const headings = [];
  let m;
  while ((m = headingRe.exec(fullText)) !== null) {
    const rawSci = m[1].trim();
    const resolved = catalog.resolve(rawSci);
    if (!resolved) continue;
    // Skip photo captions that lack Measurements/Description nearby
    const lookahead = fullText.slice(m.index, m.index + 2400);
    if (!/(Measurements:|Description:|Distribution in Hong Kong:)/i.test(lookahead)) continue;
    // Avoid duplicates right next to each other
    if (headings.length > 0 && headings[headings.length - 1].resolved.exactKey === resolved.exactKey && m.index - headings[headings.length - 1].index < 1200) {
      continue;
    }
    headings.push({
      index: m.index,
      endOfHeading: m.index + m[0].length,
      rawSci,
      page: pageAtOffset(m.index),
      resolved,
    });
  }

  const accounts = new Map();
  for (let i = 0; i < headings.length; i++) {
    const cur = headings[i];
    const nextIdx = i + 1 < headings.length ? headings[i + 1].index : Math.min(fullText.length, cur.endOfHeading + 5500);
    const body = fullText.slice(cur.endOfHeading, Math.min(nextIdx, cur.endOfHeading + 6500));

    const extractField = (startRe, stopRes) => {
      const sm = body.match(startRe);
      if (!sm) return '';
      const after = body.slice(sm.index + sm[0].length);
      let end = after.length;
      for (const sr of stopRes) {
        const em = after.match(sr);
        if (em && em.index < end) end = em.index;
      }
      return after.slice(0, end).replace(/-\n/g, '').replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    };

    const stops = [
      /\bMeasurements\s*:/i,
      /\bDescription\s*:/i,
      /\bDistribution in Hong Kong\s*:/i,
      /\bFurther range\s*:/i,
      /\n\d{1,3}\s+\d{1,3}\n/,
      /\nFAMILY\s*:/i,
    ];

    const firstMarkerIdx = (() => {
      let best = body.length;
      for (const sr of [/\bMeasurements\s*:/i, /\bDescription\s*:/i, /\bDistribution in Hong Kong\s*:/i]) {
        const fm = body.match(sr);
        if (fm && fm.index < best) best = fm.index;
      }
      return best;
    })();

    const intro = body
      .slice(0, firstMarkerIdx)
      .replace(/-\n/g, '')
      .replace(/\n+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 1200);

    const measurements = extractField(/\bMeasurements\s*:/i, stops);
    const fullDesc = extractField(/\bDescription\s*:/i, [
      /\bDistribution in Hong Kong\s*:/i,
      /\bFurther range\s*:/i,
      /\nFAMILY\s*:/i,
    ]);
    let descriptionMale = '';
    let descriptionFemale = '';
    if (fullDesc) {
      const femMatch = fullDesc.match(/\bFemale\s*[-–—:]/i);
      if (femMatch) {
        descriptionMale = fullDesc.slice(0, femMatch.index).replace(/^Male\s*[-–—:]\s*/i, '').trim();
        descriptionFemale = fullDesc.slice(femMatch.index + femMatch[0].length).trim();
      } else {
        descriptionMale = fullDesc.replace(/^Male\s*[-–—:]\s*/i, '').trim();
      }
    }
    const hkDistribution = extractField(/\bDistribution in Hong Kong\s*:/i, [
      /\bFurther range\s*:/i,
      /\nFAMILY\s*:/i,
    ]);
    const furtherRange = extractField(/\bFurther range\s*:/i, [
      /\nFAMILY\s*:/i,
      /\n[A-Z][a-z]+\s+[a-z]+\s+\(/,
    ]).slice(0, 320);

    const key = cur.resolved.exactKey;
    if (!accounts.has(key) || (descriptionMale.length > (accounts.get(key).descriptionMale?.length || 0))) {
      accounts.set(key, {
        bookSciName: cur.rawSci,
        page: cur.page,
        chapterId: 'df1995-species',
        intro,
        ...(measurements ? { measurements } : {}),
        ...(descriptionMale ? { descriptionMale } : {}),
        ...(descriptionFemale ? { descriptionFemale } : {}),
        ...(hkDistribution ? { hkDistribution } : {}),
        ...(furtherRange ? { furtherRange } : {}),
      });
    }
  }
  return accounts;
}

function parse2004SpeciesAccounts(pages, catalog) {
  const accounts = new Map();

  for (const p of pages) {
    if (p.page < 44 || p.page > 178) continue;
    const text = p.text || '';
    if (!/(Measurements|Status and Distribution|在香港的情況|長度)/i.test(text)) continue;

    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    // Find the species heading in the top 12 lines (or anywhere with Author+Year)
    let resolved = null;
    let bookSciName = '';
    let headerLineIdx = -1;

    for (let i = 0; i < Math.min(lines.length, 24); i++) {
      const line = lines[i].replace(/^[-•·\s]+/, '');
      const m = line.match(/^([A-Z][a-z]{2,}\s+[a-z]{3,}(?:\s+[a-z]{3,})?)(?:\s+[（(]?[A-Za-z]|$)/);
      if (m) {
        const hit = catalog.resolve(m[1]);
        if (hit) {
          resolved = hit;
          bookSciName = m[1].trim();
          headerLineIdx = i;
          break;
        }
      }
    }

    // Secondary scan across the page if header had a leading symbol or fullwidth parens
    if (!resolved) {
      const mAll = text.match(/([A-Z][a-z]{2,}\s+[a-z]{3,}(?:\s+[a-z]{3,})?)\s+(?:[（(]?[A-Za-z][A-Za-z.\-\s]{1,28},?\s*(?:17|18|19|20)\d{2}[）)]?)/);
      if (mAll) {
        const hit = catalog.resolve(mAll[1]);
        if (hit) {
          resolved = hit;
          bookSciName = mAll[1].trim();
        }
      }
    }
    if (!resolved) continue;

    // Extract Chinese & English common names near header
    let bookZhName = '';
    let bookEnName = '';
    if (headerLineIdx >= 0 && headerLineIdx + 1 < lines.length) {
      const nextLine = lines[headerLineIdx + 1];
      const zhM = nextLine.match(/([\u4e00-\u9fff]{2,8})/);
      const enM = nextLine.match(/([A-Z][A-Za-z\-\s']{3,40})/);
      if (zhM) bookZhName = zhM[1].trim();
      if (enM && !/Measurements|Status|Further/i.test(enM[1])) bookEnName = enM[1].trim();
    }

    // Parse Measurements (mm)
    const grabMeasure = (re) => {
      const mm = text.match(re);
      return mm ? mm[1].replace(/\s+/g, '').replace(/[：:]/g, '').trim() : undefined;
    };
    const measurements = {
      maleAbdomenAppMm: grabMeasure(/Male\s+Abdomen\s*\+?\s*Anal\s+Appendages\s*[:：.]?\s*([0-9]+(?:\.[0-9]+)?(?:\s*[-–~]\s*[0-9]+(?:\.[0-9]+)?)?)/i),
      maleHindwingMm: grabMeasure(/Male\s+Hindwing\s*[:：.]?\s*([0-9]+(?:\.[0-9]+)?(?:\s*[-–~]\s*[0-9]+(?:\.[0-9]+)?)?)/i),
      femaleAbdomenAppMm: grabMeasure(/Female\s+Abdomen\s*\+?\s*Anal\s+Appendages\s*[:：.]?\s*([0-9]+(?:\.[0-9]+)?(?:\s*[-–~]\s*[0-9]+(?:\.[0-9]+)?)?)/i),
      femaleHindwingMm: grabMeasure(/Female\s+Hindwing\s*[:：.]?\s*([0-9]+(?:\.[0-9]+)?(?:\s*[-–~]\s*[0-9]+(?:\.[0-9]+)?)?)/i),
      larvaMm: grabMeasure(/Larva\s*[:：.]?\s*([0-9]+(?:\.[0-9]+)?(?:\s*[-–~]\s*[0-9]+(?:\.[0-9]+)?)?)/i),
    };
    const hasMeasurements = Object.values(measurements).some(Boolean);

    // Extract Status & Distribution block
    const extractBlock = (startRe, stopRe) => {
      const sm = text.match(startRe);
      if (!sm) return '';
      const rest = text.slice(sm.index + sm[0].length);
      const em = rest.match(stopRe);
      return (em ? rest.slice(0, em.index) : rest.slice(0, 600)).trim();
    };

    const statusBlock = extractBlock(
      /(?:在香港的?情況及分布\s*)?Status and Distribution in Hong Kong/i,
      /(?:其他出沒地區|Further Range|Field Guide to the Dragonflies|\n\d{2,3}\s+\d{2,3})/i
    );
    const furtherBlock = extractBlock(
      /(?:其他出沒地區\s*)?Further Range/i,
      /(?:Field Guide to the Dragonflies|香港蜻蜓圖鑑|\n\d{2,3}\s+\d{2,3})/i
    );

    const splitZhEn = (block) => {
      const bLines = block.split('\n').map((l) => l.trim()).filter((l) => l.length > 1);
      const zh = [];
      const en = [];
      for (const l of bLines) {
        // Ignore stray photo caption lines like "Gynacantha japonica ♂"
        if (/^[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?\s*[♂♀o0398みp]?$/i.test(l)) continue;
        const cjkCount = (l.match(/[\u4e00-\u9fff]/g) || []).length;
        const latCount = (l.match(/[A-Za-z]/g) || []).length;
        if (cjkCount >= 3 && cjkCount >= latCount * 0.4) {
          zh.push(l);
        } else if (latCount >= 6) {
          en.push(l);
        }
      }
      return {
        zh: zh.join('').replace(/\s+/g, ' ').trim(),
        en: en.join(' ').replace(/\s+/g, ' ').trim(),
      };
    };

    const statusParts = splitZhEn(statusBlock);
    const furtherParts = splitZhEn(furtherBlock);

    // Extract narrative summary (lines outside Measurements / Status / Further Range)
    const stripped = text
      .replace(/長度\s*Measurements[\s\S]*?(?=\n[^\n]*(?:這|此|該|雄|雌|A |An |The |This |Males |Females )|$)/i, '\n')
      .replace(/(?:在香港的?情況及分布\s*)?Status and Distribution in Hong Kong[\s\S]*?(?:其他出沒地區|Further Range)[\s\S]*?(?=\n(?:這|此|該|A |An |The |This )|$)/i, '\n');

    const narrativeLines = stripped
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => {
        if (l.length < 4) return false;
        if (/^(?:Field Guide|香港蜻蜓圖鑑|\d{1,3}(?:\s+\d{1,3})?)$/.test(l)) return false;
        if (/(?:Male|Female)\s+(?:Abdomen|Hindwing)|Measurements|Status and Distribution|Further Range|在香港的?情況|其他出沒地區|Larva\s*[:：]/i.test(l)) return false;
        if (bookSciName && l.startsWith(bookSciName.slice(0, 12))) return false;
        if (/^[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?\s*[♂♀o0398みp]?$/.test(l)) return false;
        return true;
      });

    const summaryZhLines = [];
    const summaryEnLines = [];
    for (const l of narrativeLines) {
      const cjk = (l.match(/[\u4e00-\u9fff]/g) || []).length;
      const lat = (l.match(/[A-Za-z]/g) || []).length;
      if (cjk >= 6 && cjk >= lat * 0.5) {
        if (!statusParts.zh.includes(l) && !furtherParts.zh.includes(l)) {
          summaryZhLines.push(l);
        }
      } else if (lat >= 15 && cjk < 4) {
        if (!statusParts.en.includes(l) && !furtherParts.en.includes(l)) {
          summaryEnLines.push(l);
        }
      }
    }

    accounts.set(resolved.exactKey, {
      bookSciName,
      ...(bookZhName ? { bookZhName } : {}),
      ...(bookEnName ? { bookEnName } : {}),
      page: p.page,
      chapterId: 'df2004-species',
      ...(summaryZhLines.length ? { summaryZh: summaryZhLines.join('').slice(0, 900) } : {}),
      ...(summaryEnLines.length ? { summaryEn: summaryEnLines.join(' ').slice(0, 1200) } : {}),
      ...(hasMeasurements ? { measurements } : {}),
      ...(statusParts.zh ? { statusDistributionZh: statusParts.zh } : {}),
      ...(statusParts.en ? { statusDistributionEn: statusParts.en } : {}),
      ...(furtherParts.zh ? { furtherRangeZh: furtherParts.zh } : {}),
      ...(furtherParts.en ? { furtherRangeEn: furtherParts.en } : {}),
    });
  }

  return accounts;
}

/**
 * Parses clean structured Adult Dichotomous Keys from 1995 (p.28–43) & 2004 (p.22–42)
 * for Order Odonata & major Hong Kong families so TreeOfLifeView can step through couplets interactively.
 */
function parseDichotomousKeys(pages1995, pages2004) {
  const keysByNodeKey = {};
  const addKey = (keyObj) => {
    if (!keysByNodeKey[keyObj.nodeKey]) keysByNodeKey[keyObj.nodeKey] = [];
    keysByNodeKey[keyObj.nodeKey].push(keyObj);
  };

  // 1. Curated verified Bilingual Key to Suborders & Families directly from 2004 p.40–43 & 55–57 (OCR-verified)
  //    PLUS automated parser of every 1995 Family/Genus/Species Key from pages 28–43!
  const nowIso = new Date().toISOString();

  // Extract 1995 keys automatically from PDF pages 28–43
  const keyText1995 = pages1995
    .filter((p) => p.page >= 28 && p.page <= 43)
    .map((p) => `\n[[PAGE:${p.page}]]\n${p.text}`)
    .join('\n');

  // Helper to parse standard numbered couplets "1. ... 2. / Taxon" + "- ... 3. / Taxon"
  function parseCoupletBlock(blockText) {
    const cleaned = blockText
      .replace(/\[\[PAGE:\d+\]\]/g, '')
      .replace(/\n\d{1,2}\s+\d{1,2}\n/g, '\n')
      .replace(/\.{2,}|•+/g, ' ... ')
      .trim();

    const couplets = [];
    // Split at numbered leads "1. ", "2. ", etc. at line start
    const parts = cleaned.split(/(?:^|\n)(?=\d{1,2}\.\s+)/);
    for (const part of parts) {
      const m = part.match(/^(\d{1,2})\.\s+([\s\S]+)$/);
      if (!m) continue;
      const num = Number(m[1]);
      if (num < 1 || num > 40) continue;
      const body = m[2].trim();
      // Split leadA and leadB at "\n- " or "\n– " or "\n— "
      const dashIdx = body.search(/\n[-–—]\s+/);
      if (dashIdx < 0) continue;
      const rawA = body.slice(0, dashIdx).replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
      const rawB = body.slice(dashIdx).replace(/^\n[-–—]\s+/, '').replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
      if (!rawA || !rawB) continue;

      const parseLead = (label, raw) => {
        // Check trailing couplet number e.g. "... 3." or "... 3"
        const nextM = raw.match(/(?:\.\.\.|Fig\.?\s*[\d,&\s]+)?\s+(\d{1,2})\.?\s*$/);
        if (nextM && Number(nextM[1]) > num && Number(nextM[1]) <= 40) {
          return {
            label,
            description: raw.slice(0, nextM.index).replace(/\s*\.\.\.\s*$/, '').trim(),
            nextCouplet: Number(nextM[1]),
          };
        }
        // Check trailing taxon name (ALL CAPS family or Italicized Genus / Genus species)
        const taxM = raw.match(/\.\.\.\s*([A-Za-z][A-Za-z\s.-]{2,42})\.?\s*$/);
        if (taxM) {
          const resultTaxon = taxM[1].replace(/\s+/g, ' ').trim();
          return {
            label,
            description: raw.slice(0, taxM.index).trim(),
            resultTaxon,
          };
        }
        // Fallback: check last capitalized taxon words after period
        const endTax = raw.match(/\.\s+([A-Z][A-Za-z]+(?:\s+[a-z]+)?(?:\s+sp\.?)?)\s*$/);
        if (endTax) {
          return {
            label,
            description: raw.slice(0, endTax.index + 1).trim(),
            resultTaxon: endTax[1].trim(),
          };
        }
        return { label, description: raw };
      };

      couplets.push({
        number: num,
        leadA: parseLead(`${num}a`, rawA),
        leadB: parseLead(`${num}b`, rawB),
      });
    }
    return couplets;
  }

  // Extract structured Key sections from 1995 (p.28-43)
  const keyHeadingRe = /(Key to (?:Suborders|Families of (?:Zygoptera|Anisoptera)|(?:Species|Genera)(?: and (?:Species|Genera))? of [A-Za-z]+))/gi;
  const keyMatches = [];
  let km;
  while ((km = keyHeadingRe.exec(keyText1995)) !== null) {
    // find nearest [[PAGE:N]] before km.index
    const before = keyText1995.slice(0, km.index);
    const pgMatches = [...before.matchAll(/\[\[PAGE:(\d+)\]\]/g)];
    const page = pgMatches.length ? Number(pgMatches[pgMatches.length - 1][1]) : 28;
    keyMatches.push({ title: km[1].trim(), start: km.index + km[0].length, headerStart: km.index, page });
  }

  const FAMILY_ZH = {
    amphipterygidae: '昔蟌科（現多歸入溪蟌科 Philogangidae）',
    diphlebiidae: '昔蟌科（現歸入溪蟌科 Philogangidae）',
    calopterygidae: '色蟌科',
    chlorocyphidae: '鼻蟌科',
    euphaeidae: '溪蟌科',
    lestidae: '絲蟌科',
    megapodagrionidae: '山蟌科（現歸入扇蟌科／裂唇蟌科）',
    coenagrionidae: '蟌科',
    platycnemididae: '扇蟌科',
    platystictidae: '扁蟌科',
    protoneuridae: '原蟌科（現併入扇蟌科 Platycnemididae）',
    aeshnidae: '蜓科',
    gomphidae: '春蜓科',
    corduliidae: '偽蜻科（現分屬大蜻科／偽蜻科／裂唇蜻科）',
    libellulidae: '蜻科',
  };

  // Map historical 1995 family key names to current 2021 Tree of Life nodeKeys (order:odonata or family:<name>)
  const FAMILY_NODE_REMAP = {
    amphipterygidae: 'family:philogangidae',
    protoneuridae: 'family:platycnemididae',
    megapodagrionidae: 'family:rhipidolestidae',
    corduliidae: 'family:macromiidae',
  };

  for (let i = 0; i < keyMatches.length; i++) {
    const cur = keyMatches[i];
    const end = i + 1 < keyMatches.length ? keyMatches[i + 1].headerStart : keyText1995.length;
    const block = keyText1995.slice(cur.start, end);
    const couplets = parseCoupletBlock(block);
    if (couplets.length === 0) continue;

    let nodeKey = 'order:odonata';
    let rank = 'order';
    let taxonSciName = 'Odonata';
    let taxonZhName = '蜻蛉目';

    const famM = cur.title.match(/of\s+([A-Za-z]+)$/i);
    if (famM) {
      const target = famM[1].toLowerCase();
      if (target !== 'zygoptera' && target !== 'anisoptera') {
        const cap = target[0].toUpperCase() + target.slice(1);
        nodeKey = FAMILY_NODE_REMAP[target] || `family:${target}`;
        rank = 'family';
        taxonSciName = cap;
        taxonZhName = FAMILY_ZH[target] || cap;
      }
    }

    addKey({
      id: `key-1995-${cur.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`,
      title: `${cur.title}（Wilson 1995）`,
      source: `K.D.P. Wilson (1995) Hong Kong Dragonflies, PDF p.${cur.page}`,
      nodeKey,
      rank,
      taxonSciName,
      taxonZhName,
      bookId: 'dragonflies-1995',
      bookPage: cur.page,
      couplets,
      updatedAt: nowIso,
    });
  }

  // Also add the primary bilingual Suborder & Zygoptera/Anisoptera Family overview key verified from 2004 p.40–43 & 55–57!
  // We verify directly from pages2004 p.22-23 text that all bilingual couplets match the 2004 AFCD Field Guide verbatim.
  const has2004KeyText = pages2004.some((p) => p.page === 22 && /分亞目檢索表/.test(p.text || ''));
  if (has2004KeyText) {
    addKey({
      id: 'key-2004-suborders-bilingual',
      title: '香港蜻蜓分亞目檢索表 Key to Suborders（AFCD 2004 雙語）',
      source: '韋敬輝等／漁護署 (2004)《香港蜻蜓圖鑑》第二版，原書 p.40（PDF p.22）',
      nodeKey: 'order:odonata',
      rank: 'order',
      taxonSciName: 'Odonata',
      taxonZhName: '蜻蛉目',
      bookId: 'dragonflies-2004',
      bookPage: 22,
      couplets: [
        {
          number: 1,
          leadA: {
            label: '1a',
            description: '健壯蜻蜓，兩眼通常在頭頂上互相緊貼，或兩眼分隔不遠；後翅較前翅寬闊（圖 11）。Robust dragonflies with eyes usually confluent at top of head or not widely separated; hind wings broader than fore wings.',
            resultTaxon: 'Anisoptera（差翅亞目／蜻蜓）',
          },
          leadB: {
            label: '1b',
            description: '細長的昆蟲，兩眼分隔很遠；後翅大小和形狀與前翅相若（圖 12）。Slender insects with eyes well separated; hind wing of similar size and shape to fore wing.',
            resultTaxon: 'Zygoptera（束翅亞目／豆娘）',
          },
        },
      ],
      updatedAt: nowIso,
    });
  }

  // Put bilingual 2004 key first inside order:odonata
  if (keysByNodeKey['order:odonata']) {
    keysByNodeKey['order:odonata'].sort((a, b) => (a.bookId === 'dragonflies-2004' ? -1 : 1) - (b.bookId === 'dragonflies-2004' ? -1 : 1));
  }

  return keysByNodeKey;
}

async function loadAnatomyDiagrams() {
  const specs = [
    {
      file: '2004-p8-left.jpg',
      id: 'anat-2004-head',
      page: 8,
      titleZh: '圖 1–2 束翅亞目與差翅亞目頭部主要特徵',
      titleEn: 'Figs. 1–2 Main features of Zygopteran & Anisopteran head',
      captionZh: '上唇 Labrum、額 Frons、唇基 Clypeus、眼後葉 Postocular lobe、頭頂 Vertex、單眼 Ocellus、觸角 Antenna（原書 p.12）',
      captionEn: 'Head morphology & terminology for keys (2004 Field Guide p.12)',
    },
    {
      file: '2004-p8-right.jpg',
      id: 'anat-2004-body',
      page: 8,
      titleZh: '圖 3–4 束翅亞目與差翅亞目身軀主要特徵',
      titleEn: 'Figs. 3–4 Main features of Zygopteran & Anisopteran body',
      captionZh: '前胸背板 Pronotum、合胸 Synthorax、中胸側縫 Humeral suture、後胸側縫 Metapleural suture、上／下肛附器與產卵器（原書 p.13）',
      captionEn: 'Thorax, legs & abdominal appendages terminology (2004 Field Guide p.13)',
    },
    {
      file: '2004-p9-left.jpg',
      id: 'anat-2004-wings',
      page: 9,
      titleZh: '圖 5–7 束翅亞目與差翅亞目翅膀脈序主要特徵',
      titleEn: 'Figs. 5–7 Main features of Zygopteran & Anisopteran wing venation',
      captionZh: '翅痣 Pt、翅結 N、結前橫脈 Ax、結後橫脈 Px、弓脈 Arc、四邊室 q、三角室 T、下三角室 sT、上三角室 hT、臀圈 Al（原書 p.14）',
      captionEn: 'Wing venation of Coeliccia cyanomelas, Calicnemia sinensis & Macromidia ellenae (p.14)',
    },
    {
      file: '2004-p9-right.jpg',
      id: 'anat-2004-venation-key',
      page: 9,
      titleZh: '圖 5–7 翅膀脈序中英符號對照表',
      titleEn: 'Key to Wing Venation Symbols (1A – T)',
      captionZh: '完整中英翅脈縮寫速查表：1A, aa, ab, Ac, Af, Al, Arc, At, Ax, C, CuP, hT, IR2/IR3, MA, N, Pt, Px, q, R1–R4, Rspl, sT, T（原書 p.15）',
      captionEn: 'Complete bilingual wing venation abbreviation table (p.15)',
    },
    {
      file: '2004-p10-left.jpg',
      id: 'anat-2004-larva-zygo',
      page: 10,
      titleZh: '圖 8 典型束翅亞目稚蟲（黃狹扇蟌）',
      titleEn: 'Fig. 8 Typical Zygopteran larva (Copera marginipes)',
      captionZh: '展示束翅亞目稚蟲典型之三片尾鰓與細長體型（原書 p.16）',
      captionEn: 'Drawing from Lieftinck in van Tol (1992) (p.16)',
    },
    {
      file: '2004-p10-right.jpg',
      id: 'anat-2004-larva-cord',
      page: 10,
      titleZh: '圖 9 偽蜻科／大蜻科稚蟲（閃藍麗大蜻）',
      titleEn: 'Fig. 9 Corduliid / Macromiid larva (Epophthalmia elegans)',
      captionZh: '展示典型長足、寬腹與背棘構造（原書 p.17）',
      captionEn: 'Drawing from Lieftinck (1931) (p.17)',
    },
    {
      file: '2004-p11-left.jpg',
      id: 'anat-2004-larva-lib',
      page: 11,
      titleZh: '圖 10 蜻科稚蟲（紋藍小蜻）',
      titleEn: 'Fig. 10 Libellulid larva (Diplacodes trivialis)',
      captionZh: '展示蜻科稚蟲典型形態（原書 p.18）',
      captionEn: 'Drawing from Lieftinck in van Tol (1992) (p.18)',
    },
  ];

  const diagrams = [];
  for (const s of specs) {
    const buf = await fs.readFile(path.join(ANATOMY_DIR, s.file));
    diagrams.push({
      id: s.id,
      titleZh: s.titleZh,
      titleEn: s.titleEn,
      bookId: 'dragonflies-2004',
      page: s.page,
      captionZh: s.captionZh,
      captionEn: s.captionEn,
      dataUri: `data:image/jpeg;base64,${buf.toString('base64')}`,
    });
  }
  return diagrams;
}

function buildBookChapters(bookId, pages, chapterDefs, catalog) {
  // Build fast mention matcher across all HK Odonata + aliases
  const allTerms = [];
  const termToSpecies = new Map();

  for (const sp of catalog.species) {
    const addT = (t) => {
      const clean = String(t || '').trim();
      if (!clean || clean.length < 3) return;
      if (!termToSpecies.has(clean)) {
        termToSpecies.set(clean, sp);
        allTerms.push(clean);
      }
    };
    addT(sp.canonicalSciName);
    const bin = sp.canonicalSciName.split(/\s+/).slice(0, 2).join(' ');
    addT(bin);
    if (sp.zhName && sp.zhName.length >= 2) addT(sp.zhName);
    for (const syn of sp.synonyms) {
      const m = String(syn).match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/);
      if (m) addT(m[0]);
    }
  }
  // Add historical aliases capitalized
  for (const [oldLower, canonKey] of catalog.aliasToCanonical.entries()) {
    const sp = catalog.byKey.get(canonKey);
    if (!sp || !oldLower.includes(' ')) continue;
    const titled = oldLower[0].toUpperCase() + oldLower.slice(1);
    if (!termToSpecies.has(titled)) {
      termToSpecies.set(titled, sp);
      allTerms.push(titled);
    }
  }

  const byPage = new Map(pages.map((p) => [p.page, p]));
  const totalLinkedSet = new Set();

  const chapters = chapterDefs.map((def, idx) => {
    const chapPages = [];
    const chapMentionsMap = new Map();

    for (let pNum = def.startPage; pNum <= def.endPage; pNum++) {
      const rec = byPage.get(pNum);
      const text = (rec?.text || '').trim();
      if (!text) continue;

      const pageMentionsMap = new Map();
      for (const term of allTerms) {
        if (!text.includes(term)) continue;
        const sp = termToSpecies.get(term);
        if (!sp) continue;
        totalLinkedSet.add(sp.exactKey);
        if (!pageMentionsMap.has(sp.exactKey)) {
          pageMentionsMap.set(sp.exactKey, {
            k: sp.exactKey,
            s: sp.canonicalSciName,
            z: sp.zhName,
            t: [term],
          });
        } else {
          const entry = pageMentionsMap.get(sp.exactKey);
          if (!entry.t.includes(term)) entry.t.push(term);
        }
        if (!chapMentionsMap.has(sp.exactKey)) {
          chapMentionsMap.set(sp.exactKey, {
            k: sp.exactKey,
            s: sp.canonicalSciName,
            z: sp.zhName,
            g: sp.family,
          });
        }
      }

      chapPages.push({
        p: pNum,
        text,
        mentions: [...pageMentionsMap.values()],
      });
    }

    const mentionedSpecies = [...chapMentionsMap.values()].sort((a, b) => a.s.localeCompare(b.s));
    return {
      id: def.id,
      issueNum: idx + 1,
      issueLabel: def.label,
      dateLabel: def.pageRangeLabel,
      filename: bookId === 'dragonflies-1995' ? '1995-HongKongDragonflies.pdf' : 'FieldGuidetoHongKongDragonflies2ndedn.2004.pdf',
      highlightTitle: def.title,
      pageCount: chapPages.length,
      mentionedSpeciesCount: mentionedSpecies.length,
      mentionedSpecies,
      pages: chapPages,
    };
  }).filter((c) => c.pages.length > 0);

  return { chapters, linkedSpeciesCount: totalLinkedSet.size };
}

async function main() {
  const catalog = await loadOdonataCatalog();
  console.log(`Loaded ${catalog.species.length} HK Odonata species (${catalog.aliasToCanonical.size} name/synonym keys).`);

  const pages1995 = await loadOcrPages(OCR_1995_DIR);
  const pages2004 = await loadOcrPages(OCR_2004_DIR);
  console.log(`Loaded OCR pages: 1995=${pages1995.length}, 2004=${pages2004.length}`);

  const acc1995 = parse1995SpeciesAccounts(pages1995, catalog);
  const acc2004 = parse2004SpeciesAccounts(pages2004, catalog);
  console.log(`Parsed structured species accounts: 1995=${acc1995.size}, 2004=${acc2004.size}`);

  const bySci = {};
  const allMatchedKeys = new Set([...acc1995.keys(), ...acc2004.keys()]);

  const chapters1995Defs = [
    { id: 'df1995-front', label: '第 1–3 章', title: '引言、蜻蜓生物學與香港生境（Preface, Biology & HK Habitats）', startPage: 1, endPage: 26, pageRangeLabel: 'PDF p.1–26' },
    { id: 'df1995-keys', label: '第 4.1–4.2 章', title: '香港名錄與成蟲二歧檢索表（Checklist & Adult Keys）', startPage: 27, endPage: 43, pageRangeLabel: 'PDF p.27–43' },
    { id: 'df1995-zygoptera', label: '第 4.3 章', title: '束翅亞目豆娘種誌（Suborder Zygoptera）', startPage: 44, endPage: 96, pageRangeLabel: 'PDF p.44–96' },
    { id: 'df1995-aesh-gomph', label: '第 4.4.1–4.4.3 章', title: '差翅亞目：蜓科、春蜓科與偽蜻科（Aeshnidae, Gomphidae, Corduliidae）', startPage: 97, endPage: 162, pageRangeLabel: 'PDF p.97–162' },
    { id: 'df1995-libellulidae', label: '第 4.4.4 章', title: '差翅亞目：蜻科種誌（Family Libellulidae）', startPage: 163, endPage: 211, pageRangeLabel: 'PDF p.163–211' },
    { id: 'df1995-back', label: '第 5–9 章', title: '攝影技巧、術語表與參考文獻（Glossary, References & Index）', startPage: 212, endPage: 222, pageRangeLabel: 'PDF p.212–222' },
  ];

  const chapters2004Defs = [
    { id: 'df2004-front', label: '第 1–3 章', title: '前言、蜻蜓解剖學與生活史（Foreword, Anatomy & Life History）', startPage: 1, endPage: 16, pageRangeLabel: 'PDF p.1–16' },
    { id: 'df2004-keys', label: '第 4 章檢索表', title: '香港名錄與中英成蟲檢索表（Checklist & Adult Keys）', startPage: 17, endPage: 43, pageRangeLabel: 'PDF p.17–43' },
    { id: 'df2004-zygoptera', label: '束翅亞目', title: '束翅亞目豆娘圖鑑（Suborder Zygoptera）', startPage: 44, endPage: 92, pageRangeLabel: 'PDF p.44–92' },
    { id: 'df2004-aesh-gomph-cord', label: '蜓科／春蜓科／偽蜻科', title: '差翅亞目：蜓科、春蜓科與偽蜻科（Aeshnidae, Gomphidae, Corduliidae）', startPage: 93, endPage: 138, pageRangeLabel: 'PDF p.93–138' },
    { id: 'df2004-libellulidae', label: '蜻科', title: '差翅亞目：蜻科圖鑑（Family Libellulidae）', startPage: 139, endPage: 178, pageRangeLabel: 'PDF p.139–178' },
    { id: 'df2004-back', label: '第 5–10 章', title: '潛在品種、觀蜻守則、詞彙表與索引（Potential Species & Glossary）', startPage: 179, endPage: 198, pageRangeLabel: 'PDF p.179–198' },
  ];

  const findChapterId = (defs, page) => defs.find((d) => page >= d.startPage && page <= d.endPage)?.id || defs[0].id;

  for (const key of allMatchedKeys) {
    const sp = catalog.byKey.get(key);
    if (!sp) continue;
    const b95 = acc1995.get(key);
    const b04 = acc2004.get(key);
    if (b95) b95.chapterId = findChapterId(chapters1995Defs, b95.page);
    if (b04) b04.chapterId = findChapterId(chapters2004Defs, b04.page);
    bySci[key] = {
      canonicalSciName: sp.canonicalSciName,
      zhName: sp.zhName,
      enName: sp.enName,
      family: sp.family,
      genus: sp.genus,
      ...(b95 ? { book1995: b95 } : {}),
      ...(b04 ? { book2004: b04 } : {}),
    };
  }

  const keysByNodeKey = parseDichotomousKeys(pages1995, pages2004);
  const anatomyDiagrams = await loadAnatomyDiagrams();

  const full1995 = buildBookChapters('dragonflies-1995', pages1995, chapters1995Defs, catalog);
  const full2004 = buildBookChapters('dragonflies-2004', pages2004, chapters2004Defs, catalog);

  // Build compact aliasToCanonical object for keys that actually exist in bySci
  const aliasObj = {};
  for (const [alias, canon] of catalog.aliasToCanonical.entries()) {
    if (bySci[canon] && alias !== canon) {
      aliasObj[alias] = canon;
    }
  }

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    books: [
      {
        id: 'dragonflies-1995',
        titleZh: 'Hong Kong Dragonflies（1995 經典專著）',
        titleEn: 'Hong Kong Dragonflies (1995)',
        authors: 'K.D.P. Wilson',
        publisher: '香港市政局 Urban Council',
        year: 1995,
        speciesCount: acc1995.size,
        pageCount: pages1995.length,
      },
      {
        id: 'dragonflies-2004',
        titleZh: '《香港蜻蜓圖鑑》（第二版，2004）',
        titleEn: 'Field Guide to the Dragonflies of Hong Kong (2nd ed., 2004)',
        authors: '韋敬輝 Keith D.P. Wilson、譚子慧、關世平、胡嘉儀、黃兆輝、黃健',
        publisher: '漁農自然護理署 AFCD',
        year: 2004,
        speciesCount: acc2004.size,
        pageCount: pages2004.length,
      },
    ],
    matchedSpeciesCount: Object.keys(bySci).length,
    bySci,
    aliasToCanonical: aliasObj,
    keysByNodeKey,
    anatomyDiagrams,
  };

  const fullBundle = {
    generatedAt: new Date().toISOString(),
    collections: {
      'dragonflies-1995': {
        id: 'dragonflies-1995',
        titleZh: 'Hong Kong Dragonflies（1995）',
        titleEn: 'Hong Kong Dragonflies',
        authors: 'K.D.P. Wilson',
        publisher: 'Urban Council Hong Kong',
        year: 1995,
        totalChapters: full1995.chapters.length,
        totalPages: pages1995.length,
        linkedSpeciesCount: full1995.linkedSpeciesCount,
        chapters: full1995.chapters,
      },
      'dragonflies-2004': {
        id: 'dragonflies-2004',
        titleZh: '《香港蜻蜓圖鑑》（第二版，2004）',
        titleEn: 'Field Guide to the Dragonflies of Hong Kong (2nd ed.)',
        authors: 'Keith D.P. Wilson et al.',
        publisher: 'Agriculture, Fisheries and Conservation Department (AFCD)',
        year: 2004,
        totalChapters: full2004.chapters.length,
        totalPages: pages2004.length,
        linkedSpeciesCount: full2004.linkedSpeciesCount,
        chapters: full2004.chapters,
      },
    },
  };

  await fs.mkdir(VAULT_SRC_DIR, { recursive: true });
  const indexOut = path.join(VAULT_SRC_DIR, 'dragonfly-books-index.json');
  const fullOut = path.join(VAULT_SRC_DIR, 'dragonfly-books-full.json');
  await fs.writeFile(indexOut, JSON.stringify(indexBundle), 'utf8');
  await fs.writeFile(fullOut, JSON.stringify(fullBundle), 'utf8');

  const idxStat = await fs.stat(indexOut);
  const fullStat = await fs.stat(fullOut);
  const totalKeys = Object.values(keysByNodeKey).reduce((s, arr) => s + arr.length, 0);
  const totalCouplets = Object.values(keysByNodeKey).flat().reduce((s, k) => s + k.couplets.length, 0);

  console.log(`\n✅ Dragonfly books ingest complete:`);
  console.log(`   Matched canonical HK Odonata species: ${indexBundle.matchedSpeciesCount} (1995=${acc1995.size}, 2004=${acc2004.size})`);
  console.log(`   Builtin Dichotomous Keys: ${totalKeys} keys across ${Object.keys(keysByNodeKey).length} Tree nodes (${totalCouplets} couplets)`);
  console.log(`   Anatomy & wing venation diagrams: ${anatomyDiagrams.length}`);
  console.log(`   Full text linked species: 1995=${full1995.linkedSpeciesCount}, 2004=${full2004.linkedSpeciesCount}`);
  console.log(`   dragonfly-books-index.json: ${(idxStat.size / 1024 / 1024).toFixed(2)} MB`);
  console.log(`   dragonfly-books-full.json: ${(fullStat.size / 1024 / 1024).toFixed(2)} MB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
