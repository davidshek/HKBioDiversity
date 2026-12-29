/**
 * Local Ingestion Script for #11:《Collins Birds of the World》(Norman Arlott / Ber van Perlo, William Collins)
 *
 * Parses the native Unicode English text layer of `Reference/Collins Birds of the World (Various) (Z-Library).pdf`
 * (1,340 pages, ZERO OCR required):
 *   - Extracts all ~249 World Bird Families in authoritative systematic order (from TOC P.4..25 + plate headings),
 *     mapped to their Avian Order (IOC/Clements) & Traditional Chinese family/order names.
 *   - Extracts ~10,000+ global bird species accounts (EN common name, scientific name, size, plumage/behavior notes,
 *     Voice [V], Habitat [H], Distribution [D], Plate number, PDF page).
 *   - Cross-marks Hong Kong birds (`inHK: true`) against local HK eBird + AFCD Chordata checklists.
 *   - Builds order-grouped Literature chapters for instant full-text search across all ~10,000 world birds.
 *   - Writes plaintext bundle to gitignored `data-raw/vault-source/collins-birds.json`.
 *
 * Uses strictly relative paths from project root (zero hardcoded user paths).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const PDF_PATH = path.join(
  PROJECT_ROOT,
  'Reference',
  'Collins Birds of the World (Various) (Z-Library).pdf'
);
const VAULT_SRC_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');

// Complete IOC/Clements Avian Order Traditional Chinese names
const ORDER_ZH = {
  Struthioniformes: '鴕鳥目',
  Rheiformes: '美洲鴕目',
  Apterygiformes: '無翼鳥目',
  Casuariiformes: '鶴鴕目',
  Tinamiformes: '䳍形目',
  Anseriformes: '雁形目',
  Galliformes: '雞形目',
  Gaviiformes: '潛鳥目',
  Sphenisciformes: '企鵝目',
  Procellariiformes: '鸌形目',
  Podicipediformes: '鷿鷈目',
  Phoenicopteriformes: '紅鸛目',
  Phaethontiformes: '鸏形目',
  Ciconiiformes: '鸛形目',
  Suliformes: '鰹鳥目',
  Pelecaniformes: '鵜形目',
  Accipitriformes: '鷹形目',
  Otidiformes: '鴇形目',
  Mesitornithiformes: '擬鶉目',
  Cariamiformes: '叫鶴目',
  Eurypygiformes: '日鳽目',
  Gruiformes: '鶴形目',
  Charadriiformes: '鴴形目',
  Pterocliformes: '沙雞目',
  Columbiformes: '鴿形目',
  Opisthocomiformes: '麝雉目',
  Musophagiformes: '蕉鵑目',
  Cuculiformes: '鵑形目',
  Strigiformes: '鴞形目',
  Caprimulgiformes: '夜鷹目',
  Apodiformes: '雨燕目',
  Coliiformes: '鼠鳥目',
  Trogoniformes: '咬鵑目',
  Leptosomiformes: '鵑鴗目',
  Coraciiformes: '佛法僧目',
  Bucerotiformes: '犀鳥目',
  Piciformes: '鴷形目',
  Falconiformes: '隼形目',
  Psittaciformes: '鸚形目',
  Passeriformes: '雀形目',
};

// Authoritative Non-Passerine Family -> [Order, Traditional Chinese Family Name]
// (All remaining families starting from Acanthisittidae onwards belong to Passeriformes!)
const FAMILY_META = {
  Struthionidae: ['Struthioniformes', '鴕鳥科'],
  Rheidae: ['Rheiformes', '美洲鴕科'],
  Apterygidae: ['Apterygidae' ? 'Apterygiformes' : 'Apterygiformes', '無翼鳥科'],
  Casuariidae: ['Casuariiformes', '鶴鴕科'],
  Tinamidae: ['Tinamiformes', '䳍科'],
  Anhimidae: ['Anseriformes', '叫鴨科'],
  Anseranatidae: ['Anseriformes', '鵲鵝科'],
  Anatidae: ['Anseriformes', '鴨科'],
  Megapodiidae: ['Galliformes', '塚雉科'],
  Megapodidae: ['Galliformes', '塚雉科'],
  Cracidae: ['Galliformes', '鳳冠雉科'],
  Numididae: ['Galliformes', '珠雞科'],
  Odontophoridae: ['Galliformes', '齒鶉科'],
  Phasianidae: ['Galliformes', '雉科'],
  Gaviidae: ['Gaviiformes', '潛鳥科'],
  Spheniscidae: ['Sphenisciformes', '企鵝科'],
  Oceanitidae: ['Procellariiformes', '洋海燕科'],
  Diomedeidae: ['Procellariiformes', '信天翁科'],
  Hydrobatidae: ['Procellariiformes', '海燕科'],
  Procellariidae: ['Procellariiformes', '鸌科'],
  Podicipedidae: ['Podicipediformes', '鷿鷈科'],
  Phoenicopteridae: ['Phoenicopteriformes', '紅鸛科'],
  Phaethontidae: ['Phaethontiformes', '鸏科'],
  Ciconiidae: ['Ciconiiformes', '鸛科'],
  Fregatidae: ['Suliformes', '軍艦鳥科'],
  Sulidae: ['Suliformes', '鰹鳥科'],
  Anhingidae: ['Suliformes', '蛇鵜科'],
  Phalacrocoracidae: ['Suliformes', '鸕鶿科'],
  Pelecanidae: ['Pelecaniformes', '鵜鶘科'],
  Balaenicipitidae: ['Pelecaniformes', '鯨頭鸛科'],
  Scopidae: ['Pelecaniformes', '錘頭鸛科'],
  Ardeidae: ['Pelecaniformes', '鷺科'],
  Threskiornithidae: ['Pelecaniformes', '䴉科'],
  Cathartidae: ['Accipitriformes', '美洲鷲科'],
  Sagittariidae: ['Accipitriformes', '蛇鷲科'],
  Pandionidae: ['Accipitriformes', '鶚科'],
  Accipitridae: ['Accipitriformes', '鷹科'],
  Otididae: ['Otidiformes', '鴇科'],
  Mesitornithidae: ['Mesitornithiformes', '擬鶉科'],
  Cariamidae: ['Cariamiformes', '叫鶴科'],
  Rhynochetidae: ['Eurypygiformes', '鷺鶴科'],
  Eurypygidae: ['Eurypygiformes', '日鳽科'],
  Sarothruridae: ['Gruiformes', '侏秧雞科'],
  Heliornithidae: ['Gruiformes', '鰭腳鷸科'],
  Rallidae: ['Gruiformes', '秧雞科'],
  Psophiidae: ['Gruiformes', '喇叭鳥科'],
  Gruidae: ['Gruiformes', '鶴科'],
  Aramidae: ['Gruiformes', '秧鶴科'],
  Turnicidae: ['Charadriiformes', '三趾鶉科'],
  Burhinidae: ['Charadriiformes', '石鴴科'],
  Pluvianellidae: ['Charadriiformes', '麥哲倫鴴科'],
  Chionidae: ['Charadriiformes', '鞘嘴鷗科'],
  Pluvianidae: ['Charadriiformes', '埃及燕鴴科'],
  Haematopodidae: ['Charadriiformes', '蠣鷸科'],
  Ibidorhynchidae: ['Charadriiformes', '䴉嘴鷸科'],
  Recurvirostridae: ['Charadriiformes', '反嘴鷸科'],
  Charadriidae: ['Charadriiformes', '鴴科'],
  Pedionomidae: ['Charadriiformes', '領鶉科'],
  Thinocoridae: ['Charadriiformes', '籽鷸科'],
  Rostratulidae: ['Charadriiformes', '彩鷸科'],
  Jacanidae: ['Charadriiformes', '水雉科'],
  Scolopacidae: ['Charadriiformes', '鷸科'],
  Dromadidae: ['Charadriiformes', '蟹鴴科'],
  Glareolidae: ['Charadriiformes', '燕鴴科'],
  Laridae: ['Charadriiformes', '鷗科'],
  Stercorariidae: ['Charadriiformes', '賊鷗科'],
  Alcidae: ['Charadriiformes', '海雀科'],
  Pteroclidae: ['Pterocliformes', '沙雞科'],
  Columbidae: ['Columbiformes', '鳩鴿科'],
  Opisthocomidae: ['Opisthocomiformes', '麝雉科'],
  Musophagidae: ['Musophagiformes', '蕉鵑科'],
  Cuculidae: ['Cuculiformes', '杜鵑科'],
  Tytonidae: ['Strigiformes', '草鴞科'],
  Strigidae: ['Strigiformes', '鴟鴞科'],
  Steatornithidae: ['Caprimulgiformes', '油鴟科'],
  Nyctibiidae: ['Caprimulgiformes', '林鴟科'],
  Podargidae: ['Caprimulgiformes', '蛙口夜鷹科'],
  Caprimulgidae: ['Caprimulgiformes', '夜鷹科'],
  Aegothelidae: ['Caprimulgiformes', '裸鼻鴟科'],
  Hemiprocnidae: ['Apodiformes', '鳳頭雨燕科'],
  Apodidae: ['Apodiformes', '雨燕科'],
  Trochilidae: ['Apodiformes', '蜂鳥科'],
  Coliidae: ['Coliiformes', '鼠鳥科'],
  Trogonidae: ['Trogoniformes', '咬鵑科'],
  Leptosomidae: ['Leptosomiformes', '鵑鴗科'],
  Coraciidae: ['Coraciiformes', '佛法僧科'],
  Brachypteraciidae: ['Coraciiformes', '地鴗科'],
  Alcedinidae: ['Coraciiformes', '翠鳥科'],
  Todidae: ['Coraciiformes', '短尾鴗科'],
  Momotidae: ['Coraciiformes', '翠鴗科'],
  Meropidae: ['Coraciiformes', '蜂虎科'],
  Upupidae: ['Bucerotiformes', '戴勝科'],
  Phoeniculidae: ['Bucerotiformes', '林戴勝科'],
  Bucorvidae: ['Bucerotiformes', '地犀鳥科'],
  Bucerotidae: ['Bucerotiformes', '犀鳥科'],
  Galbulidae: ['Piciformes', '䴕雀科'],
  Bucconidae: ['Piciformes', '噴鴷科'],
  Capitonidae: ['Piciformes', '鬚鴷科'],
  Semnornithidae: ['Piciformes', '巨嘴擬鴷科'],
  Ramphastidae: ['Piciformes', '巨嘴鳥科'],
  Megalaimidae: ['Piciformes', '擬啄木鳥科'],
  Lybiidae: ['Piciformes', '非洲擬啄木鳥科'],
  Indicatoridae: ['Piciformes', '響蜜鴷科'],
  Picidae: ['Piciformes', '啄木鳥科'],
  Falconidae: ['Falconiformes', '隼科'],
  Strigopidae: ['Psittaciformes', '鴞鸚鵡科'],
  Cacatuidae: ['Psittaciformes', '鳳頭鸚鵡科'],
  Psittacidae: ['Psittaciformes', '鸚鵡科'],
  Psittaculidae: ['Psittaciformes', '長尾鸚鵡科'],
  // Major Passerine Chinese names (additional families fallback gracefully to EN + family name)
  Acanthisittidae: ['Passeriformes', '紐西蘭鷯科'],
  Sapayoidae: ['Passeriformes', '闊嘴霸鶲科'],
  Philepittidae: ['Passeriformes', '裸眉鶇科'],
  Eurylaimidae: ['Passeriformes', '闊嘴鳥科'],
  Calyptomenidae: ['Passeriformes', '綠闊嘴鳥科'],
  Pittidae: ['Passeriformes', '八色鶇科'],
  Furnariidae: ['Passeriformes', '灶鳥科'],
  Thamnophilidae: ['Passeriformes', '蟻鳥科'],
  Formicariidae: ['Passeriformes', '蟻鶇科'],
  Grallariidae: ['Passeriformes', '蟻八色鶇科'],
  Conopophagidae: ['Passeriformes', '食蚊鳥科'],
  Rhinocryptidae: ['Passeriformes', '竄鳥科'],
  Melanopareiidae: ['Passeriformes', '月胸竄鳥科'],
  Tyrannidae: ['Passeriformes', '霸鶲科'],
  Cotingidae: ['Passeriformes', '傘鳥科'],
  Pipridae: ['Passeriformes', '侏儒鳥科'],
  Tityridae: ['Passeriformes', '蒂泰霸鶲科'],
  Menuridae: ['Passeriformes', '琴鳥科'],
  Atrichornithidae: ['Passeriformes', '藪鳥科'],
  Ptilonorhynchidae: ['Passeriformes', '園丁鳥科'],
  Climacteridae: ['Passeriformes', '澳洲旋木雀科'],
  Maluridae: ['Passeriformes', '細尾鷯鶯科'],
  Meliphagidae: ['Passeriformes', '吸蜜鳥科'],
  Dasyornithidae: ['Passeriformes', '刺鶯科'],
  Pardalotidae: ['Passeriformes', '斑食果鳥科'],
  Acanthizidae: ['Passeriformes', '細嘴鶯科'],
  Pomatostomidae: ['Passeriformes', '澳洲鶥科'],
  Orthonychidae: ['Passeriformes', '刺尾鶇科'],
  Cnemophilidae: ['Passeriformes', '緞藍鳥科'],
  Melanocharitidae: ['Passeriformes', '啄果鳥科'],
  Paramythiidae: ['Passeriformes', '冠啄果鳥科'],
  Callaeidae: ['Passeriformes', '垂耳鴉科'],
  Notiomystidae: ['Passeriformes', '縫合吸蜜鳥科'],
  Psophodidae: ['Passeriformes', '鞭鳥科'],
  Cinclosomatidae: ['Passeriformes', '鶉鶇科'],
  Platysteiridae: ['Passeriformes', '疣眼鶲科'],
  Malaconotidae: ['Passeriformes', '叢伯勞科'],
  Machaerirhynchidae: ['Passeriformes', '船嘴鶲科'],
  Vangidae: ['Passeriformes', '鉤嘴鵙科'],
  Pityriaseidae: ['Passeriformes', '棘頭鵙科'],
  Artamidae: ['Passeriformes', '燕鵙科'],
  Aegithinidae: ['Passeriformes', '雀鵯科'],
  Campephagidae: ['Passeriformes', '鵑鵙科'],
  Pachycephalidae: ['Passeriformes', '嘯鶲科'],
  Laniidae: ['Passeriformes', '伯勞科'],
  Vireonidae: ['Passeriformes', '鶯雀科'],
  Oriolidae: ['Passeriformes', '黃鸝科'],
  Dicruridae: ['Passeriformes', '卷尾科'],
  Rhipiduridae: ['Passeriformes', '扇尾鶲科'],
  Monarchidae: ['Passeriformes', '王鶲科'],
  Corvidae: ['Passeriformes', '鴉科'],
  Corcoracidae: ['Passeriformes', '澳鴉科'],
  Paradisaeidae: ['Passeriformes', '極樂鳥科'],
  Petroicidae: ['Passeriformes', '澳鴝科'],
  Picathartidae: ['Passeriformes', '岩fowl科'],
  Chaetopidae: ['Passeriformes', '跳岩鳥科'],
  Eupetidae: ['Passeriformes', '長頸鶇科'],
  Bombycillidae: ['Passeriformes', '太平鳥科'],
  Ptiliogonatidae: ['Passeriformes', '絲鶲科'],
  Hypocoliidae: ['Passeriformes', '連雀科'],
  Dulidae: ['Passeriformes', '棕櫚䳭科'],
  Stenostiridae: ['Passeriformes', '仙鶲科'],
  Paridae: ['Passeriformes', '山雀科'],
  Remizidae: ['Passeriformes', '攀雀科'],
  Nicatoridae: ['Passeriformes', '黃斑鵯科'],
  Panuridae: ['Passeriformes', '文鬚雀科'],
  Alaudidae: ['Passeriformes', '百靈科'],
  Pycnonotidae: ['Passeriformes', '鵯科'],
  Hirundinidae: ['Passeriformes', '燕科'],
  Pnoepygidae: ['Passeriformes', '鱗胸鷦鶥科'],
  Macrosphenidae: ['Passeriformes', '長嘴鶯科'],
  Cettiidae: ['Passeriformes', '樹鶯科'],
  Scotocercidae: ['Passeriformes', '樹鶯科'],
  Aegithalidae: ['Passeriformes', '長尾山雀科'],
  Phylloscopidae: ['Passeriformes', '柳鶯科'],
  Acrocephalidae: ['Passeriformes', '葦鶯科'],
  Locustellidae: ['Passeriformes', '蝗鶯科'],
  Donacobiidae: ['Passeriformes', '黑頂葦鷦鷯科'],
  Bernieridae: ['Passeriformes', '馬島鶯科'],
  Cisticolidae: ['Passeriformes', '扇尾鶯科'],
  Timaliidae: ['Passeriformes', '畫眉科'],
  Pellorneidae: ['Passeriformes', '幽鶥科'],
  Leiothrichidae: ['Passeriformes', '噪鶥科'],
  Sylviidae: ['Passeriformes', '鶯科'],
  Paradoxornithidae: ['Passeriformes', '鴉雀科'],
  Zosteropidae: ['Passeriformes', '繡眼鳥科'],
  Irenidae: ['Passeriformes', '和平鳥科'],
  Regulidae: ['Passeriformes', '戴菊科'],
  Elachuridae: ['Passeriformes', '麗星鷯鶥科'],
  Troglodytidae: ['Passeriformes', '鷦鷯科'],
  Polioptilidae: ['Passeriformes', '蚋鶯科'],
  Sittidae: ['Passeriformes', '鳾科'],
  Tichodromidae: ['Passeriformes', '旋壁雀科'],
  Certhiidae: ['Passeriformes', '旋木雀科'],
  Mimidae: ['Passeriformes', '嘲鶇科'],
  Sturnidae: ['Passeriformes', '椋鳥科'],
  Buphagidae: ['Passeriformes', '牛椋鳥科'],
  Turdidae: ['Passeriformes', '鶇科'],
  Muscicapidae: ['Passeriformes', '鶲科'],
  Cinclidae: ['Passeriformes', '河烏科'],
  Chloropseidae: ['Passeriformes', '葉鵯科'],
  Dicaeidae: ['Passeriformes', '啄花鳥科'],
  Nectariniidae: ['Passeriformes', '太陽鳥科'],
  Passeridae: ['Passeriformes', '雀科'],
  Ploceidae: ['Passeriformes', '織布鳥科'],
  Estrildidae: ['Passeriformes', '梅花雀科'],
  Viduidae: ['Passeriformes', '維達雀科'],
  Peucedramidae: ['Passeriformes', '橄欖鶯科'],
  Prunellidae: ['Passeriformes', '岩鷚科'],
  Motacillidae: ['Passeriformes', '鶺鴒科'],
  Urocynchramidae: ['Passeriformes', '朱鵐科'],
  Fringillidae: ['Passeriformes', '燕雀科'],
  Calcariidae: ['Passeriformes', '鐵爪鵐科'],
  Emberizidae: ['Passeriformes', '鵐科'],
  Passerellidae: ['Passeriformes', '雀鵐科'],
  Icteridae: ['Passeriformes', '擬鸝科'],
  Parulidae: ['Passeriformes', '森鶯科'],
  Cardinalidae: ['Passeriformes', '美洲雀科'],
  Thraupidae: ['Passeriformes', '裸鼻雀科'],
};

// Fix typo in Picathartidae zhName
FAMILY_META.Picathartidae = ['Passeriformes', '岩鴉科'];

function buildHkBirdSet() {
  const hkSet = new Set();
  const ebPath = path.join(VAULT_SRC_DIR, 'ebird-hk.json');
  if (fs.existsSync(ebPath)) {
    const eb = JSON.parse(fs.readFileSync(ebPath, 'utf8'));
    for (const [k, meta] of Object.entries(eb.bySci || {})) {
      if (meta.hk === 1) hkSet.add(k.toLowerCase());
    }
  }
  const chPath = path.join(VAULT_SRC_DIR, 'checklist-chordata.json');
  if (fs.existsSync(chPath)) {
    const rows = JSON.parse(fs.readFileSync(chPath, 'utf8'));
    for (const r of rows) {
      if (r[6] === 'Aves') hkSet.add(String(r[1] || '').trim().toLowerCase());
    }
  }
  return hkSet;
}

function titleCaseEn(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/(^|[\s\-/(])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase())
    .replace(/\bAnd\b/g, 'and')
    .replace(/\bOf\b/g, 'of')
    .replace(/\bThe\b/g, 'the')
    .trim();
}

function normalizeFamilyName(raw) {
  if (!raw) return '';
  const cleaned = raw.trim();
  const canon = cleaned[0].toUpperCase() + cleaned.slice(1).toLowerCase();
  if (canon === 'Megapodidae') return 'Megapodiidae';
  return canon;
}

async function main() {
  const hkBirdSet = buildHkBirdSet();
  console.log(`Loaded ${hkBirdSet.size} HK bird scientific names for cross-matching.`);

  const data = new Uint8Array(fs.readFileSync(PDF_PATH));
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  console.log(`Opened Collins Birds of the World: ${doc.numPages} pages.`);

  // 1) Parse complete TOC (P.4..25) to obtain authoritative ordered World Bird Families
  let tocText = '';
  for (let pn = 4; pn <= 25; pn++) {
    const page = await doc.getPage(pn);
    const tc = await page.getTextContent();
    tocText += ' ' + tc.items.map((it) => it.str || '').join(' ');
  }
  tocText = tocText.replace(/\s+/g, ' ').trim();
  const tocFamilies = [];
  const tocFamMap = new Map();
  const famRe = /([A-Z][A-Z,\s&’'()\-]{2,55}?)\s+([A-Z][a-z]{3,24}idae)\b/g;
  let fm;
  while ((fm = famRe.exec(tocText)) !== null) {
    let enRaw = fm[1].trim();
    // Strip front-matter prefix before OSTRICHES
    if (enRaw.includes('WORLD MAP')) {
      enRaw = enRaw.slice(enRaw.lastIndexOf('WORLD MAP') + 9).trim();
    }
    const fam = normalizeFamilyName(fm[2]);
    if (!fam || tocFamMap.has(fam.toLowerCase())) continue;
    const meta = FAMILY_META[fam];
    const order = meta ? meta[0] : 'Passeriformes';
    const orderZh = ORDER_ZH[order] || order;
    const zhName = meta ? meta[1] : titleCaseEn(enRaw);
    const entry = {
      family: fam,
      enName: titleCaseEn(enRaw),
      zhName,
      order,
      orderZh,
      speciesCount: 0,
      firstPlate: undefined,
      firstPdfPage: undefined,
      chapterId: `collins-${order.toLowerCase()}`,
    };
    tocFamilies.push(entry);
    tocFamMap.set(fam.toLowerCase(), entry);
    // Also register uppercase EN header -> family lookup
    tocFamMap.set(enRaw.toUpperCase(), entry);
  }
  console.log(`Parsed ${tocFamilies.length} World Bird Families from TOC.`);

  // 2) Walk all species text pages (P.31..1260) and extract every numbered species account
  const species = [];
  const bySci = {};
  const pagesByOrder = new Map();

  let currentPlate = 0;
  let currentFamily = tocFamilies[0] || {
    family: 'Struthionidae',
    enName: 'Ostriches',
    zhName: '鴕鳥科',
    order: 'Struthioniformes',
    orderZh: '鴕鳥目',
    chapterId: 'collins-struthioniformes',
  };

  // Detect inline uppercase family headers like "MEGAPODES MEGAPODIDAE" or "LOONS GAVIIDAE"
  const inlineFamRe = /\b([A-Z]{4,24}IDAE)\b/g;

  for (let pn = 31; pn <= Math.min(1265, doc.numPages); pn++) {
    const page = await doc.getPage(pn);
    const tc = await page.getTextContent();
    if (!tc.items || tc.items.length === 0) continue;
    const text = tc.items
      .map((it) => it.str || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length < 80) continue;
    // Stop once we enter back index
    if (/^Index\b|^\d+\s+Index\b/i.test(text) && pn > 1200) break;

    const plateMatch = text.match(/PLATE\s+(\d+)\s*:/);
    if (plateMatch) {
      currentPlate = Number(plateMatch[1]);
    }

    // Track family switches along this page by character index
    const famSwitches = [];
    let ifm;
    inlineFamRe.lastIndex = 0;
    while ((ifm = inlineFamRe.exec(text)) !== null) {
      const fNorm = normalizeFamilyName(ifm[1]);
      let fObj = tocFamMap.get(fNorm.toLowerCase());
      if (!fObj) {
        const meta = FAMILY_META[fNorm];
        const ord = meta ? meta[0] : currentFamily.order || 'Passeriformes';
        fObj = {
          family: fNorm,
          enName: fNorm,
          zhName: meta ? meta[1] : fNorm,
          order: ord,
          orderZh: ORDER_ZH[ord] || ord,
          speciesCount: 0,
          firstPlate: currentPlate || undefined,
          firstPdfPage: pn,
          chapterId: `collins-${ord.toLowerCase()}`,
        };
        tocFamilies.push(fObj);
        tocFamMap.set(fNorm.toLowerCase(), fObj);
      }
      if (!fObj.firstPdfPage) {
        fObj.firstPdfPage = pn;
        fObj.firstPlate = currentPlate || undefined;
      }
      famSwitches.push({ pos: ifm.index, fam: fObj });
    }

    // Match numbered species entries: `<num> <ALL CAPS COMMON NAME> <Genus species> <size>cm ...`
    // Supports decimal sizes (e.g. hummingbirds `7.5–9cm`) and male/female sizes (`43cm` / `35–43cm`)
    const spRe =
      /(?:^|\s)(\d{1,2})\s+([A-Z][A-Z'\-’(),/\s]{2,56}?)\s+([A-Z][a-z]{2,22}\s+[a-z]{2,24})\s+(\d+(?:\.\d+)?(?:[–\-]\d+(?:\.\d+)?)?(?:\s*(?:cm|mm))?(?:\s*\([^)]+\))?\s*cm)\b/g;

    const matches = [];
    let sm;
    while ((sm = spRe.exec(text)) !== null) {
      matches.push({
        start: sm.index,
        bodyStart: sm.index + sm[0].length,
        num: Number(sm[1]),
        enRaw: sm[2].trim(),
        sci: sm[3].trim(),
        sizeCm: sm[4].replace(/\s+/g, ' ').trim(),
      });
    }

    if (matches.length === 0) continue;

    const pageMentions = [];
    let switchIdx = 0;

    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      while (switchIdx < famSwitches.length && famSwitches[switchIdx].pos < m.start) {
        currentFamily = famSwitches[switchIdx].fam;
        switchIdx++;
      }
      if (!currentFamily.firstPdfPage) {
        currentFamily.firstPdfPage = pn;
        currentFamily.firstPlate = currentPlate || undefined;
      }

      const endPos = i + 1 < matches.length ? matches[i + 1].start : text.length;
      let rawBody = text.slice(m.bodyStart, endPos).trim();
      // Trim trailing next-family ALL-CAPS header if present at end of slice
      rawBody = rawBody.replace(/\s+[A-Z][A-Z,\s&’'\-]{4,50}\s+[A-Z]{4,24}IDAE\s*$/, '').trim();
      rawBody = rawBody.replace(/\s+PLATE\s+\d+:.*$/, '').trim();

      // Split into Notes / V (Voice) / H (Habitat) / D (Distribution)
      const vPos = rawBody.search(/\sV\s+/);
      const hPos = rawBody.search(/\sH\s+/);
      const dPos = rawBody.search(/\sD\s+/);

      const markers = [
        { k: 'v', pos: vPos },
        { k: 'h', pos: hPos },
        { k: 'd', pos: dPos },
      ]
        .filter((x) => x.pos >= 0)
        .sort((a, b) => a.pos - b.pos);

      const notesEn = (markers.length > 0 ? rawBody.slice(0, markers[0].pos) : rawBody).trim();
      let voiceEn = '';
      let habitatEn = '';
      let distributionEn = '';

      for (let mi = 0; mi < markers.length; mi++) {
        const curM = markers[mi];
        const nextPos = mi + 1 < markers.length ? markers[mi + 1].pos : rawBody.length;
        const val = rawBody.slice(curM.pos + 3, nextPos).trim();
        if (curM.k === 'v') voiceEn = val;
        else if (curM.k === 'h') habitatEn = val;
        else if (curM.k === 'd') distributionEn = val;
      }

      const sciLower = m.sci.toLowerCase();
      const enName = titleCaseEn(m.enRaw);
      const chapId = `collins-${currentFamily.order.toLowerCase()}`;

      if (!(sciLower in bySci)) {
        const rec = {
          id: `collins-${species.length + 1}`,
          scientificName: m.sci,
          enName,
          family: currentFamily.family,
          familyZh: currentFamily.zhName,
          order: currentFamily.order,
          orderZh: currentFamily.orderZh,
          genus: m.sci.split(/\s+/)[0] || '',
          sizeCm: m.sizeCm,
          notesEn: notesEn.slice(0, 420),
          ...(voiceEn ? { voiceEn: voiceEn.slice(0, 260) } : {}),
          ...(habitatEn ? { habitatEn: habitatEn.slice(0, 240) } : {}),
          ...(distributionEn ? { distributionEn: distributionEn.slice(0, 240) } : {}),
          ...(currentPlate ? { plateNumber: currentPlate } : {}),
          pdfPage: pn,
          chapterId: chapId,
          ...(hkBirdSet.has(sciLower) ? { inHK: true } : {}),
        };
        bySci[sciLower] = species.length;
        species.push(rec);
        currentFamily.speciesCount++;
      }

      pageMentions.push({
        k: sciLower,
        s: m.sci,
        z: enName,
        t: [m.sci],
      });
    }

    // Store concise per-plate Literature text grouped by Avian Order
    const ordKey = currentFamily.order;
    if (!pagesByOrder.has(ordKey)) pagesByOrder.set(ordKey, []);
    pagesByOrder.get(ordKey).push({
      p: pn,
      text: text.slice(0, 4800),
      mentions: pageMentions.slice(0, 25),
    });
  }

  // Build familiesByName + clean familiesList
  const familiesByName = {};
  const finalFamilies = tocFamilies.filter((f) => f.speciesCount > 0 || f.firstPdfPage);
  for (const f of finalFamilies) {
    familiesByName[f.family.toLowerCase()] = f;
  }

  // Build Order-grouped Literature chapters (with compact summaries so file size stays lean!)
  const chapters = [];
  let ordNum = 1;
  for (const [ord, ordPages] of pagesByOrder.entries()) {
    const ordZh = ORDER_ZH[ord] || ord;
    const mMap = new Map();
    for (const pg of ordPages) {
      for (const m of pg.mentions) {
        if (!mMap.has(m.k)) mMap.set(m.k, { k: m.k, s: m.s, z: m.z });
      }
    }
    const mentionedArr = [...mMap.values()];
    chapters.push({
      id: `collins-${ord.toLowerCase()}`,
      issueNumber: ordNum++,
      issueLabel: `${ordZh} ${ord}`,
      dateLabel: `${ordPages.length} 頁`,
      filename: 'Collins Birds of the World.pdf',
      highlightTitle: `Collins Birds of the World — ${ord} (${mentionedArr.length} species)`,
      pageCount: ordPages.length,
      mentionedSpeciesCount: mentionedArr.length,
      mentionedSpecies: mentionedArr.slice(0, 80),
      pages: ordPages,
    });
  }

  const hkMatchedCount = species.filter((s) => s.inHK).length;
  const bundle = {
    generatedAt: new Date().toISOString(),
    sourceTitle: 'Collins Birds of the World',
    publisher: 'William Collins / HarperCollins Publishers',
    totalFamilies: finalFamilies.length,
    totalSpecies: species.length,
    hkMatchedCount,
    familiesList: finalFamilies,
    familiesByName,
    species,
    bySci,
    chapters,
  };

  fs.mkdirSync(VAULT_SRC_DIR, { recursive: true });
  const outPath = path.join(VAULT_SRC_DIR, 'collins-birds.json');
  fs.writeFileSync(outPath, JSON.stringify(bundle));
  const mb = (fs.statSync(outPath).size / 1024 / 1024).toFixed(2);

  console.log(`\n=== Book #11《Collins Birds of the World》Ingestion Complete ===`);
  console.log(`World Bird Families: ${finalFamilies.length}`);
  console.log(`Global Bird Species: ${species.length} (${hkMatchedCount} HK matched)`);
  console.log(`Literature Order Chapters: ${chapters.length}`);
  console.log(`Plaintext bundle size: ${mb} MB -> ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
