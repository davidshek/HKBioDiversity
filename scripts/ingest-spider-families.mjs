/**
 * Ingests R. Jocqué & A.S. Dippenaar-Schoeman (2007) "Spider Families of the World" (2nd ed., RMCA)
 * from extracted native text (`data-raw/ocr-cache/native-text/spiders2007.json`),
 * 6 morphology diagrams (`data-raw/ocr-cache/spider-morph/`), and
 * 107 scientific family line-drawing plates (`data-raw/ocr-cache/spider-plates/`).
 *
 * Outputs (gitignored plaintext staging for AES-256-GCM encryption):
 *   - data-raw/vault-source/spiders-index.json
 *   - data-raw/vault-source/spiders-plates.json
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const NATIVE_FILE = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'native-text', 'spiders2007.json');
const MORPH_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'spider-morph');
const PLATES_DIR = path.join(PROJECT_ROOT, 'data-raw', 'ocr-cache', 'spider-plates');
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

// Complete authoritative Traditional Chinese names for all 107 Spider Families in Jocqué & Dippenaar-Schoeman (2007)
// Sources: TaiEOL (台灣生命大百科), HKBIH (漁護署香港生物多樣性資訊站), and World Spider Catalog standard Chinese nomenclature
const SPIDER_FAMILY_ZH = {
  Actinopodidae: '輻足蛛科',
  Agelenidae: '漏斗蛛科',
  Amaurobiidae: '暗蛛科',
  Ammoxenidae: '沙蛛科',
  Amphinectidae: '兩棲蛛科',
  Anapidae: '安蛛科',
  Antrodiaetidae: '穴居蛛科',
  Anyphaenidae: '管巢蛛科',
  Araneidae: '園蛛科',
  Archaeidae: '長頸蛛科',
  Argyronetidae: '水蛛科',
  Atypidae: '地蛛科',
  Austrochilidae: '澳唇蛛科',
  Barychelidae: '重螯蛛科',
  Caponiidae: '無肺蛛科',
  Chummidae: '丘蛛科',
  Cithaeronidae: '琴蛛科',
  Clubionidae: '袋蛛科',
  Corinnidae: '圓顎蛛科',
  Ctenidae: '櫛足蛛科',
  Ctenizidae: '螲蟷科',
  Cyatholipidae: '杯蛛科',
  Cycloctenidae: '圓櫛蛛科',
  Cyrtaucheniidae: '弓頸蛛科',
  Deinopidae: '鬼面蛛科',
  Desidae: '潮間蛛科',
  Dictynidae: '卷葉蛛科',
  Diguetidae: '錐頭蛛科',
  Dipluridae: '上戶蛛科',
  Drymusidae: '假花皮蛛科',
  Dysderidae: '石蛛科',
  Eresidae: '隆頭蛛科',
  Filistatidae: '管網蛛科',
  Gallieniellidae: '長螯蛛科',
  Gnaphosidae: '平腹蛛科',
  Gradungulidae: '梯爪蛛科',
  Hahniidae: '柵蛛科',
  Hersiliidae: '長紡蛛科',
  Hexathelidae: '六紡蛛科',
  Holarchaeidae: '全古蛛科',
  Homalonychidae: '平爪蛛科',
  Huttoniidae: '赫頓蛛科',
  Huttonidae: '赫頓蛛科',
  Hypochilidae: '古篩器蛛科',
  Idiopidae: '異紡蛛科',
  Lamponidae: '白尾蛛科',
  Leptonetidae: '弱蛛科',
  Linyphiidae: '皿蛛科',
  Liocranidae: '光盔蛛科',
  Liphistiidae: '節板蛛科（古蛛科）',
  Lycosidae: '狼蛛科',
  Malkaridae: '盾腹蛛科',
  Mecicobothriidae: '長尾蛛科',
  Mecysmaucheniidae: '長頸古蛛科',
  Micropholcommatidae: '微幽靈蛛科',
  Microstigmatidae: '微孔蛛科',
  Migidae: '樹螲蟷科',
  Mimetidae: '擬態蛛科（海盜蛛科）',
  Miturgidae: '長腳袋蛛科',
  Mysmenidae: '密蛛科',
  Nemesiidae: '線網蛛科',
  Nephilidae: '人面蜘蛛科（絡新婦科）',
  Nesticidae: '類球蛛科',
  Nicodamidae: '紅背地蛛科',
  Ochyroceratidae: '泰坦蛛科',
  Oecobiidae: '壁錢科',
  Oonopidae: '卵形蛛科',
  Orsolobidae: '奧索蛛科',
  Oxyopidae: '貓蛛科',
  Palpimanidae: '觸足蛛科',
  Pararchaeidae: '擬古蛛科',
  Paratropididae: '禿腿蛛科',
  Periegopidae: '環眼蛛科',
  Philodromidae: '逍遙蛛科',
  Pholcidae: '幽靈蛛科',
  Phyxelididae: '菲蛛科',
  Pimoidae: '派模蛛科',
  Pisauridae: '盜蛛科',
  Plectreuridae: '編織蛛科',
  Prodidomidae: '前突蛛科',
  Psechridae: '狼網蛛科',
  Salticidae: '跳蛛科',
  Scytodidae: '花皮蛛科（噴絲蛛科）',
  Segestriidae: '類石蛛科',
  Selenopidae: '擬扁蛛科',
  Senoculidae: '六眼盜蛛科',
  Sicariidae: '刺客蛛科（六眼沙蛛科）',
  Sparassidae: '巨蟹蛛科（高腳蛛科）',
  Stenochilidae: '窄唇蛛科',
  Stiphidiidae: '斑漏斗蛛科',
  Symphytognathidae: '癒顎蛛科',
  Synaphridae: '合顎蛛科',
  Synotaxidae: '合列蛛科',
  Telemidae: '泰萊蛛科',
  Tengellidae: '坦蓋蛛科',
  Tetrablemmidae: '鎧蛛科',
  Tetragnathidae: '肖蛸科（長腳蛛科）',
  Theraphosidae: '捕鳥蛛科',
  Theridiidae: '球蛛科（姬蛛科）',
  Theridiosomatidae: '球體蛛科',
  Thomisidae: '蟹蛛科',
  Titanoecidae: '巨網蛛科',
  Trechaleidae: '行蛛科',
  Trochanteriidae: '轉節蛛科',
  Uloboridae: '渦蛛科（蟏蛸科）',
  Zodariidae: '擬平腹蛛科（蟻蛛科）',
  Zoridae: '佐蛛科',
  Zoropsidae: '偽狼蛛科',
};

const MYGALOMORPHAE_FAMILIES = new Set([
  'Actinopodidae', 'Antrodiaetidae', 'Atypidae', 'Barychelidae', 'Ctenizidae',
  'Cyrtaucheniidae', 'Dipluridae', 'Hexathelidae', 'Idiopidae', 'Mecicobothriidae',
  'Microstigmatidae', 'Migidae', 'Nemesiidae', 'Paratropididae', 'Theraphosidae',
]);

function dedupBoldHeading(line) {
  const s = String(line || '').trim();
  if (/^(?:(.)\1){4,}/.test(s)) {
    let out = '';
    let i = 0;
    while (i < s.length) {
      if (i + 1 < s.length && s[i] === s[i + 1]) {
        out += s[i];
        i += 2;
      } else {
        out += s[i];
        i += 1;
      }
    }
    return out;
  }
  return s;
}

function cleanText(s) {
  return String(s || '')
    .replace(/\uFFFC/g, '')
    .replace(/\u00ad/g, '-')
    .replace(/-\s*\n\s*/g, '')
    .replace(/\r/g, '')
    .trim();
}

function parseFamilyAccount(pagesMap, startPage, nextStartPage) {
  // Family descriptions span 1–3 pages (text + plate page)
  const chunkLines = [];
  for (let p = startPage; p < Math.min(nextStartPage, startPage + 4); p++) {
    const t = pagesMap.get(p) || '';
    // Stop including once we hit the Fig. caption on the plate page (keep text above Fig.)
    const figIdx = t.search(/\nFig\.\s*\d+\.\s*[A-Z]/);
    if (p > startPage && figIdx >= 0) {
      const above = t.slice(0, figIdx).trim();
      if (above.length > 25 && !/^[a-i\s\nA-Z]{1,60}$/.test(above)) {
        chunkLines.push(above);
      }
      break;
    }
    chunkLines.push(t);
  }
  const raw = chunkLines.join('\n').replace(/\uFFFC/g, '').replace(/\r/g, '');
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  const header = dedupBoldHeading(lines[0] || '');
  const hm = header.match(/^FAMILY\s+([A-Z]+IDAE)\s*(.*)$/i);
  if (!hm) return null;

  const familyRaw = hm[1].toLowerCase();
  const family = familyRaw[0].toUpperCase() + familyRaw.slice(1);
  const authorYear = hm[2].trim();

  // Common name is typically uppercase line 2 (e.g. "LONG-NECKED SPIDERS")
  let enName = '';
  if (lines[1] && /^[A-Z0-9\s,'’&\-()]{3,65}$/.test(lines[1]) && !/^Fig\./i.test(lines[1])) {
    enName = lines[1]
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  const sectionOrder = [
    'Type genus',
    'Other genera',
    'Diagnostic characters',
    'Descriptive characters',
    'Taxonomic status',
    'Distribution',
    'Lifestyle',
    'Relevant literature',
  ];

  const extractSec = (name) => {
    const startRe = new RegExp(`(?:^|\\n)${name}\\s*\\n`, 'i');
    const sm = raw.match(startRe);
    if (!sm) return '';
    const rest = raw.slice(sm.index + sm[0].length);
    let end = rest.length;
    for (const other of sectionOrder) {
      if (other.toLowerCase() === name.toLowerCase()) continue;
      const om = rest.match(new RegExp(`(?:^|\\n)${other}\\s*\\n`, 'i'));
      if (om && om.index < end) end = om.index;
    }
    const figM = rest.match(/\nFig\.\s*\d+\./);
    if (figM && figM.index < end) end = figM.index;
    return rest.slice(0, end).trim();
  };

  const typeGenus = cleanText(extractSec('Type genus')).replace(/\s+/g, ' ');
  const otherGenera = cleanText(extractSec('Other genera')).replace(/\s+/g, ' ');
  const diagnosticCharacters = cleanText(extractSec('Diagnostic characters')).replace(/\s+/g, ' ');
  const descriptiveRaw = extractSec('Descriptive characters');
  const taxonomicStatus = cleanText(extractSec('Taxonomic status')).replace(/\s+/g, ' ');
  const distribution = cleanText(extractSec('Distribution')).replace(/\s+/g, ' ');
  const lifestyle = cleanText(extractSec('Lifestyle')).replace(/\s+/g, ' ');
  const literature = cleanText(extractSec('Relevant literature')).replace(/\s+/g, ' ');

  // Split bulleted descriptive sections ("• carapace: ...", "• eyes: ...")
  const descriptiveSections = [];
  if (descriptiveRaw) {
    const parts = descriptiveRaw.split(/(?:^|\n)[•·]\s*/).filter((x) => x.trim());
    for (const part of parts) {
      const pm = part.match(/^([a-zA-Z\s/()-]{2,28}):\s*([\s\S]+)$/);
      if (pm) {
        descriptiveSections.push({
          part: pm[1].trim(),
          detail: cleanText(pm[2]).replace(/\s+/g, ' '),
        });
      }
    }
  }

  const spCountM = otherGenera.match(/Represented by\s+([^.\n]+)/i) || otherGenera.match(/(\d[\d,\s]*(?:genera|species)[^.\n]*)/i);
  const clade =
    family === 'Liphistiidae'
      ? 'Mesothelae（古蛛亞目）'
      : MYGALOMORPHAE_FAMILIES.has(family)
        ? 'Mygalomorphae（原蛛亞目）'
        : 'Araneomorphae（新蛛亞目）';

  return {
    family,
    zhName: SPIDER_FAMILY_ZH[family] || `${family} 科`,
    enName,
    authorYear,
    typeGenus,
    generaSummary: otherGenera.slice(0, 420),
    ...(spCountM ? { speciesCountNote: spCountM[1].trim() } : {}),
    clade,
    diagnosticCharacters,
    descriptiveSections,
    ...(taxonomicStatus ? { taxonomicStatus } : {}),
    distribution,
    lifestyle,
    ...(literature ? { literature: literature.slice(0, 320) } : {}),
    bookPage: startPage - 1,
    pdfPage: startPage,
  };
}

function parseSpiderKeys(pagesMap) {
  const nowIso = new Date().toISOString();
  const keyDefs = [
    { id: 'spider-key-main', title: '主分區檢索表 Main Sections（古蛛／原蛛／篩器／眼數／跗爪分流）', startPage: 29, endPage: 29, bookPage: 28 },
    { id: 'spider-key-s1', title: 'Section 1：原蛛亞目分科檢索表 Mygalomorphae', startPage: 30, endPage: 31, bookPage: 29 },
    { id: 'spider-key-s2', title: 'Section 2：具篩器蜘蛛分科檢索表 Cribellates', startPage: 32, endPage: 33, bookPage: 31 },
    { id: 'spider-key-s3', title: 'Section 3：少於 8 眼蜘蛛分科檢索表 Less than 8 eyes', startPage: 34, endPage: 35, bookPage: 33 },
    { id: 'spider-key-s4', title: 'Section 4：兩爪蜘蛛分科檢索表 Ecribellate 8 eyes: 2-claws', startPage: 36, endPage: 39, bookPage: 35 },
    { id: 'spider-key-s5', title: 'Section 5：三爪蜘蛛分科檢索表 Ecribellate 8 eyes: 3-claws', startPage: 40, endPage: 44, bookPage: 39 },
    { id: 'spider-key-webs', title: '蛛網形態分科檢索表 Key to Spider Webs（野外觀網辨科）', startPage: 45, endPage: 50, bookPage: 44 },
  ];

  const keys = [];
  for (const def of keyDefs) {
    const raw = [];
    for (let p = def.startPage; p <= def.endPage; p++) {
      raw.push(pagesMap.get(p) || '');
    }
    const text = raw
      .join('\n')
      .replace(/\uFFFC/g, '')
      .replace(/\r/g, '')
      .replace(/^\s*\d{1,2}\s*$/gm, '')
      .replace(/\.{3,}/g, ' ... ');

    // Split by numbered couplets "1. – " or "1. - "
    const parts = text.split(/(?:^|\n)(?=\d{1,2}\.\s*[–—-]\s+)/);
    const couplets = [];

    for (const part of parts) {
      const m = part.match(/^(\d{1,2})\.\s*[–—-]\s+([\s\S]+)$/);
      if (!m) continue;
      const num = Number(m[1]);
      if (num < 1 || num > 65) continue;
      const body = m[2].trim();
      const splitIdx = body.search(/\n\s*[–—-]\s+/);
      if (splitIdx < 0) continue;

      const cleanLeadText = (s) =>
        s
          .replace(/-\s*\n\s*/g, '')
          .replace(/\n+/g, ' ')
          .replace(/\s{2,}/g, ' ')
          .replace(/\b[A-Z](?:\s+[A-Z]){2,}\b(?=\s*$)/, '') // strip stray figure label letters at end
          .trim();

      const rawA = cleanLeadText(body.slice(0, splitIdx));
      const rawB = cleanLeadText(body.slice(splitIdx).replace(/^\s*[–—-]\s+/, ''));
      if (!rawA || !rawB) continue;

      const parseLead = (label, rawStr) => {
        // 1. Check trailing couplet jump number (e.g. "... 2" or "Opistothelae 2" or "Araneomorphae 3")
        const nextM = rawStr.match(/(?:\.\.\.|[A-Za-z)])\s+(\d{1,2})\s*\*?\s*$/);
        if (nextM && Number(nextM[1]) > num && Number(nextM[1]) <= 65) {
          return {
            label,
            description: rawStr.slice(0, nextM.index + 1).replace(/\s*\.\.\.\s*$/, '').trim(),
            nextCouplet: Number(nextM[1]),
          };
        }
        // 2. Check trailing result taxon or Section reference
        const resM = rawStr.match(/\.\.\.\s*(.+)$/);
        if (resM) {
          let resultTaxon = resM[1].replace(/\s*\.\.\.\s*/g, ' ').trim();
          // Convert ALL CAPS family names like PARATROPIDIDAE -> Paratropididae
          resultTaxon = resultTaxon.replace(/\b([A-Z]{4,}IDAE)\b/g, (f) => f[0] + f.slice(1).toLowerCase());
          return {
            label,
            description: rawStr.slice(0, resM.index).trim(),
            resultTaxon,
          };
        }
        return { label, description: rawStr };
      };

      couplets.push({
        number: num,
        leadA: parseLead(`${num}a`, rawA),
        leadB: parseLead(`${num}b`, rawB),
      });
    }

    if (couplets.length > 0) {
      keys.push({
        id: def.id,
        title: def.title,
        source: `Jocqué & Dippenaar-Schoeman (2007) Spider Families of the World, p.${def.bookPage}`,
        nodeKey: 'order:araneae',
        rank: 'order',
        taxonSciName: 'Araneae',
        taxonZhName: '蜘蛛目',
        bookId: 'spiders-2007',
        bookPage: def.bookPage,
        couplets,
        updatedAt: nowIso,
      });
    }
  }
  return keys;
}

function parseGlossary(pagesMap) {
  const raw = [];
  for (let p = 21; p <= 27; p++) raw.push(pagesMap.get(p) || '');
  const text = raw.join('\n').replace(/\uFFFC/g, '').replace(/\r/g, '');
  const lines = text.split('\n');
  const entries = [];
  let curTerm = '';
  let curDef = [];

  const flush = () => {
    if (curTerm && curDef.length > 0) {
      const def = curDef.join(' ').replace(/-\s+/g, '').replace(/\s{2,}/g, ' ').trim();
      if (def.length >= 6) {
        entries.push({ term: curTerm, definition: def });
      }
    }
    curTerm = '';
    curDef = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^\d{1,2}$/.test(line) || /^Glossary$/i.test(line) || /^s\s*=\s*singular/i.test(line)) {
      continue;
    }
    const m = line.match(/^([A-Z][A-Za-z\s\-()=]{1,36}):\s*(.+)$/);
    if (m) {
      flush();
      curTerm = m[1].trim();
      curDef.push(m[2].trim());
    } else if (curTerm) {
      curDef.push(line);
    }
  }
  flush();
  return entries;
}

function parsePhylogeny(pagesMap) {
  const raw = [];
  for (let p = 51; p <= 57; p++) raw.push(pagesMap.get(p) || '');
  const text = raw.join('\n').replace(/\uFFFC/g, '').replace(/\r/g, '');
  const clades = [];
  // Extract numbered branch synapomorphies "1. Araneae: ..." or "1. Mesothelae: ..."
  const re = /(?:^|\n)(\d{1,2})\.\s+([A-Z][A-Za-z\s\-()]{2,45}):\s*([^\n]+(?:\n(?![\d]{1,2}\.\s+[A-Z])[^\n]+)*)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const num = Number(m[1]);
    if (num < 1 || num > 40) continue;
    const summary = m[3].replace(/-\n/g, '').replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 360);
    clades.push({ number: num, name: m[2].trim(), characters: summary });
  }
  return clades;
}

async function main() {
  const sp = JSON.parse(await fs.readFile(NATIVE_FILE, 'utf8'));
  const pagesMap = new Map(sp.pages.map((p) => [p.page, p.text]));

  // Detect all 107 family start pages
  const famStarts = [];
  for (let p = 58; p <= 278; p++) {
    const t = pagesMap.get(p) || '';
    const first = dedupBoldHeading((t.split('\n').find((l) => l.trim()) || '').trim());
    if (/^FAMILY\s+[A-Z]+IDAE\b/i.test(first)) {
      famStarts.push(p);
    }
  }

  const families = [];
  const byFamily = {};
  const platesByFamily = {};

  for (let i = 0; i < famStarts.length; i++) {
    const startP = famStarts[i];
    const nextP = i + 1 < famStarts.length ? famStarts[i + 1] : 278;
    const prof = parseFamilyAccount(pagesMap, startP, nextP);
    if (!prof) continue;

    const plateKey = prof.family.toLowerCase();
    const platePath = path.join(PLATES_DIR, `${plateKey}.jpg`);
    let hasPlate = false;
    try {
      const buf = await fs.readFile(platePath);
      platesByFamily[plateKey] = {
        family: prof.family,
        zhName: prof.zhName,
        dataUri: `data:image/jpeg;base64,${buf.toString('base64')}`,
      };
      hasPlate = true;
    } catch {}

    prof.hasPlate = hasPlate;
    families.push(prof);
    byFamily[plateKey] = prof;
  }

  // Load 6 morphology & terminology plates (p.15-20 -> book p.14-19)
  const morphSpecs = [
    { file: 'morph-p15.jpg', page: 14, titleZh: '蜘蛛外部形態總論（背甲／眼域／螯肢／步足）', titleEn: 'Morphology and terminology overview (p.14)' },
    { file: 'morph-p16.jpg', page: 15, titleZh: 'Fig. 1 蜘蛛背面與腹面外部形態（新蛛與原蛛對比）', titleEn: 'Fig. 1 External morphology: Araneomorphae & Mygalomorphae (p.15)' },
    { file: 'morph-p17.jpg', page: 16, titleZh: 'Fig. 2 口器、螯肢正面、眼式排列與步足跗爪／篩梳', titleEn: 'Fig. 2 Mouthparts, eyes, legs, claws & calamistrum (p.16)' },
    { file: 'morph-p18.jpg', page: 17, titleZh: '蜘蛛感覺毛、聽毛、步足刺列與紡器結構說明', titleEn: 'Setae, trichobothria, leg spination & spinnerets (p.17)' },
    { file: 'morph-p19.jpg', page: 18, titleZh: 'Fig. 3 雄性觸肢器（Palp）與雌性外雌器（Epigyne）構造', titleEn: 'Fig. 3 Male palp & female epigyne internal/external morphology (p.18)' },
    { file: 'morph-p20.jpg', page: 19, titleZh: '呼吸系統（書肺／氣管）與生殖器術語詳解', titleEn: 'Respiratory system & genitalia terminology (p.19)' },
  ];
  const morphologyDiagrams = [];
  for (const ms of morphSpecs) {
    const buf = await fs.readFile(path.join(MORPH_DIR, ms.file));
    morphologyDiagrams.push({
      id: ms.file.replace('.jpg', ''),
      titleZh: ms.titleZh,
      titleEn: ms.titleEn,
      bookId: 'spiders-2007',
      page: ms.page,
      dataUri: `data:image/jpeg;base64,${buf.toString('base64')}`,
    });
  }

  const keys = parseSpiderKeys(pagesMap);
  const glossary = parseGlossary(pagesMap);
  const phylogenyClades = parsePhylogeny(pagesMap);

  const indexBundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: 'Spider Families of the World (2nd ed., 2007)',
    authors: 'R. Jocqué & A.S. Dippenaar-Schoeman',
    publisher: 'Royal Museum for Central Africa (RMCA), Belgium (ISBN 978-90-74752-11-4)',
    totalFamilies: families.length,
    familiesList: families.map((f) => ({
      family: f.family,
      zhName: f.zhName,
      enName: f.enName,
      clade: f.clade,
    })),
    byFamily,
    keys,
    morphologyDiagrams,
    glossary,
    phylogenyClades,
  };

  const platesBundle = {
    generatedAt: new Date().toISOString(),
    totalPlates: Object.keys(platesByFamily).length,
    byFamily: platesByFamily,
  };

  await fs.mkdir(VAULT_SRC_DIR, { recursive: true });
  const idxOut = path.join(VAULT_SRC_DIR, 'spiders-index.json');
  const pltOut = path.join(VAULT_SRC_DIR, 'spiders-plates.json');
  await fs.writeFile(idxOut, JSON.stringify(indexBundle), 'utf8');
  await fs.writeFile(pltOut, JSON.stringify(platesBundle), 'utf8');

  const [s1, s2] = await Promise.all([fs.stat(idxOut), fs.stat(pltOut)]);
  const totalCouplets = keys.reduce((acc, k) => acc + k.couplets.length, 0);
  console.log('✅ Spider Families of the World (2007) ingest complete:');
  console.log(`   World spider families: ${families.length} (with Zh names: ${families.filter((f) => !f.zhName.endsWith(' 科')).length}/${families.length}, with plates: ${platesBundle.totalPlates})`);
  console.log(`   Dichotomous Keys: ${keys.length} sections (${totalCouplets} couplets)`);
  console.log(`   Glossary terms: ${glossary.length} | Phylogeny clades: ${phylogenyClades.length} | Morphology diagrams: ${morphologyDiagrams.length}`);
  console.log(`   spiders-index.json: ${(s1.size / 1024 / 1024).toFixed(2)} MB | spiders-plates.json: ${(s2.size / 1024 / 1024).toFixed(2)} MB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
