import type {
  ActivityPeriod,
  HKRegion,
  HabitatType,
  IUCNStatus,
  TaxonGroup,
} from '../types/biodiversity';

export const TAXON_META: Record<
  TaxonGroup,
  { zh: string; en: string; color: string; badgeBg: string; badgeText: string }
> = {
  birds: {
    zh: '鳥類',
    en: 'Birds',
    color: '#2563eb',
    badgeBg: 'bg-blue-100 dark:bg-blue-950/60',
    badgeText: 'text-blue-800 dark:text-blue-300',
  },
  amphibians: {
    zh: '兩棲類',
    en: 'Amphibians',
    color: '#0d9488',
    badgeBg: 'bg-teal-100 dark:bg-teal-950/60',
    badgeText: 'text-teal-800 dark:text-teal-300',
  },
  reptiles: {
    zh: '爬行類',
    en: 'Reptiles',
    color: '#65a30d',
    badgeBg: 'bg-lime-100 dark:bg-lime-950/60',
    badgeText: 'text-lime-800 dark:text-lime-300',
  },
  insects: {
    zh: '昆蟲',
    en: 'Insects',
    color: '#d97706',
    badgeBg: 'bg-amber-100 dark:bg-amber-950/60',
    badgeText: 'text-amber-800 dark:text-amber-300',
  },
  mammals: {
    zh: '哺乳類',
    en: 'Mammals',
    color: '#9333ea',
    badgeBg: 'bg-purple-100 dark:bg-purple-950/60',
    badgeText: 'text-purple-800 dark:text-purple-300',
  },
};

export const HABITAT_META: Record<
  HabitatType,
  { zh: string; en: string; markerColor: string }
> = {
  wetland: { zh: '濕地／魚塘', en: 'Wetland & Fishpond', markerColor: '#0284c7' },
  forest: { zh: '次生林／風水林', en: 'Secondary & Fung Shui Forest', markerColor: '#15803d' },
  stream: { zh: '山澗溪流', en: 'Hill Stream', markerColor: '#0f766e' },
  mangrove: { zh: '紅樹林／泥灘', en: 'Mangrove & Mudflat', markerColor: '#854d0e' },
  grassland: { zh: '山地草坡', en: 'Montane Grassland', markerColor: '#65a30d' },
  coastal: { zh: '海岸濕地', en: 'Coastal Marsh', markerColor: '#1d4ed8' },
};

export const REGION_META: Record<HKRegion, { zh: string; en: string }> = {
  NT: { zh: '新界', en: 'New Territories' },
  KLN: { zh: '九龍', en: 'Kowloon' },
  HKI: { zh: '港島', en: 'Hong Kong Island' },
  Islands: { zh: '離島', en: 'Outlying Islands' },
};

export const IUCN_META: Record<
  IUCNStatus,
  { zh: string; en: string; bg: string; text: string; ring: string }
> = {
  CR: {
    zh: '極危 (CR)',
    en: 'Critically Endangered',
    bg: '#b91c1c',
    text: '#ffffff',
    ring: '#ef4444',
  },
  EN: {
    zh: '瀕危 (EN)',
    en: 'Endangered',
    bg: '#c2410c',
    text: '#ffffff',
    ring: '#f97316',
  },
  VU: {
    zh: '易危 (VU)',
    en: 'Vulnerable',
    bg: '#ca8a04',
    text: '#ffffff',
    ring: '#eab308',
  },
  NT: {
    zh: '近危 (NT)',
    en: 'Near Threatened',
    bg: '#4d7c0f',
    text: '#ffffff',
    ring: '#84cc16',
  },
  LC: {
    zh: '無危 (LC)',
    en: 'Least Concern',
    bg: '#15803d',
    text: '#ffffff',
    ring: '#22c55e',
  },
  DD: {
    zh: '數據缺乏 (DD)',
    en: 'Data Deficient',
    bg: '#64748b',
    text: '#ffffff',
    ring: '#94a3b8',
  },
  NE: {
    zh: '未評估 (NE)',
    en: 'Not Evaluated',
    bg: '#475569',
    text: '#ffffff',
    ring: '#64748b',
  },
};

export const ACTIVITY_META: Record<ActivityPeriod, { zh: string; en: string }> = {
  diurnal: { zh: '日間活動', en: 'Diurnal' },
  nocturnal: { zh: '夜間活動', en: 'Nocturnal' },
  crepuscular: { zh: '晨昏活動', en: 'Crepuscular' },
  both: { zh: '日夜皆見', en: 'Cathemeral / Both' },
};

export const MONTH_LABELS = [
  '1月',
  '2月',
  '3月',
  '4月',
  '5月',
  '6月',
  '7月',
  '8月',
  '9月',
  '10月',
  '11月',
  '12月',
];

export type MapLayerId = 'standard' | 'topo' | 'satellite';

export const MAP_TILE_LAYERS: Record<
  MapLayerId,
  {
    id: MapLayerId;
    label: string;
    url: string;
    maxZoom: number;
    attribution: string;
  }
> = {
  standard: {
    id: 'standard',
    label: '標準地圖',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
  },
  topo: {
    id: 'topo',
    label: '地形等高線',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    maxZoom: 17,
    attribution:
      'Map data: &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors, SRTM | Map style: &copy; <a href="https://opentopomap.org" target="_blank" rel="noreferrer">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC-BY-SA</a>)',
  },
  satellite: {
    id: 'satellite',
    label: '衛星影像',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
  },
};

export const HK_CENTER_COORDS: [number, number] = [22.365, 114.135];

export const AUTHORITATIVE_PLATFORMS = [
  {
    name: '香港生物多樣性資訊站 (HKBIH)',
    publisher: '漁農自然護理署 (AFCD)',
    url: 'https://bih.gov.hk/',
    description:
      '香港特別行政區政府漁護署管理嘅一站式本地生物多樣性資料庫，涵蓋香港物種名錄、生境資料與地理資訊。',
  },
  {
    name: '漁農自然護理署自然護理專頁',
    publisher: '漁農自然護理署 (AFCD)',
    url: 'https://www.afcd.gov.hk/',
    description:
      '提供香港郊野公園、特別地區、具特殊科學價值地點（SSSI）、米埔許可證與野生動物保護條例官方指引。',
  },
  {
    name: '塱原自然生態公園官方網站 (LVNP)',
    publisher: '漁農自然護理署 (AFCD)',
    url: 'https://www.lvnp.gov.hk/',
    description:
      '2024 年 11 月正式開放嘅香港重要淡水濕地生態公園官方資料與生境分區介紹。',
  },
  {
    name: '電子版香港法例 (Hong Kong e-Legislation)',
    publisher: '香港律政司',
    url: 'https://www.elegislation.gov.hk/',
    description:
      '查閱第 170 章《野生動物保護條例》及第 586 章《保護瀕危動植物物種條例》最新官方條文與附表。',
  },
  {
    name: 'iNaturalist 香港觀察資料庫 (place_id=7613)',
    publisher: 'iNaturalist',
    url: 'https://www.inaturalist.org/observations?place_id=7613',
    description:
      '提供香港社群研究級（Research Grade）實拍觀察記錄、全年月份統計及 CC 授權參考影像。',
  },
  {
    name: '全球生物多樣性資訊機構 (GBIF)',
    publisher: 'Global Biodiversity Information Facility',
    url: 'https://www.gbif.org/country/HK/summary',
    description:
      '整合全球博物館標本與公民科學資料庫中嘅香港物種出現記錄及資料集出處。',
  },
  {
    name: 'IUCN 瀕危物種紅色名錄',
    publisher: 'International Union for Conservation of Nature',
    url: 'https://www.iucnredlist.org/',
    description:
      '國際公認嘅物種全球保育狀況評估標準（CR / EN / VU / NT / LC）。',
  },
];

export const ETHICAL_GUIDELINES = [
  {
    title: '切勿餵飼任何野生動物及野鴿',
    law: '《野生動物保護條例》（第 170 章）第 17C 條',
    detail:
      '全港禁止未經許可餵飼任何野生動物（包括猴子、野豬、野鳥）及野鴿。違例可被處定額罰款 HK$5,000；經法庭定罪最高可罰款 HK$100,000 及監禁 1 年。',
    sourceUrl: 'https://www.afcd.gov.hk/',
  },
  {
    title: '嚴禁捕捉、騷擾或破壞受保護野生動物及其巢蛋',
    law: '《野生動物保護條例》（第 170 章）第 4 條及附表 2',
    detail:
      '香港所有野生雀鳥、野生龜類以及附表 2 列明之受保護兩棲類、爬行類、哺乳類與昆蟲均受法律保護，不可狩獵、故意干擾、管有或買賣，最高刑罰為罰款 HK$100,000 及監禁 1 年。',
    sourceUrl: 'https://www.elegislation.gov.hk/',
  },
  {
    title: '瀕危物種進出口與管有管制',
    law: '《保護瀕危動植物物種條例》（第 586 章）',
    detail:
      '落實《瀕危野生動植物種國際貿易公約》（CITES），無證進出口或管有受管制附錄物種最高可判罰款 HK$1,000 萬及監禁 10 年。',
    sourceUrl: 'https://www.afcd.gov.hk/',
  },
  {
    title: '高敏感物種座標保密與夜間觀察禮儀',
    law: '自然觀察保育守則',
    detail:
      '切勿公開受威脅或高保育敏感度物種繁殖點之精確 GPS 座標；夜間觀察兩棲爬行類時請調低電筒亮度、避免長時間直射動物眼睛、切勿播放鳥鳴錄音干擾繁殖，亦唔好徒手觸摸兩棲類皮膚。',
    sourceUrl: 'https://bih.gov.hk/',
  },
];
