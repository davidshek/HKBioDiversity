import type {
  BioKingdom,
  SpeciesPhotoProgressMap,
  SpeciesTagsMap,
  TaxonGroup,
} from '../types/biodiversity';
import {
  mergeSpeciesTagsMaps,
  normalizeSpeciesKey,
  sanitizeTag,
} from './speciesTagsStorage';

export const SPECIES_PHOTO_PROGRESS_STORAGE_KEY =
  'hk_bioatlas_photo_progress_v1';

export interface PhotoChecklistTemplate {
  key: string;
  label: string;
  traits: readonly string[];
}

const ORDER_TEMPLATES: Record<string, PhotoChecklistTemplate> = {
  odonata: {
    key: 'odonata',
    label: '蜻蛉目 Odonata 專屬拍攝清單',
    traits: [
      '雄蟲 (♂)',
      '雌蟲 (♀)',
      '未熟個體',
      '連結／交配',
      '產卵',
      '羽化／蛻殼（稚蟲）',
    ],
  },
  lepidoptera: {
    key: 'lepidoptera',
    label: '鱗翅目 Lepidoptera 專屬拍攝清單',
    traits: [
      '翅面（展翅）',
      '翅底（合翅）',
      '雄／雌差異',
      '幼蟲',
      '蛹',
      '卵',
    ],
  },
  coleoptera: {
    key: 'coleoptera',
    label: '鞘翅目 Coleoptera 專屬拍攝清單',
    traits: [
      '成蟲（背面）',
      '雄／雌（或角突差異）',
      '幼蟲',
      '交配／產卵',
      '訪花／取食行為',
    ],
  },
  hemiptera: {
    key: 'hemiptera',
    label: '半翅目 Hemiptera 專屬拍攝清單',
    traits: ['成蟲（背面）', '若蟲', '卵／護卵', '交配', '吸食寄主'],
  },
  hymenoptera: {
    key: 'hymenoptera',
    label: '膜翅目 Hymenoptera 專屬拍攝清單',
    traits: [
      '成蟲（工／雌）',
      '雄蟲',
      '巢穴／築巢',
      '訪花／獵食',
      '交配／幼蟲',
    ],
  },
  diptera: {
    key: 'diptera',
    label: '雙翅目 Diptera 專屬拍攝清單',
    traits: [
      '成蟲（側面／翅脈）',
      '成蟲（背面）',
      '交配／產卵',
      '訪花／捕食',
    ],
  },
  orthoptera: {
    key: 'orthoptera',
    label: '直翅／螳螂／䗛目專屬拍攝清單',
    traits: ['成蟲（雄）', '成蟲（雌）', '若蟲', '交配／卵鞘', '鳴叫／捕食'],
  },
  mantodea: {
    key: 'orthoptera',
    label: '直翅／螳螂／䗛目專屬拍攝清單',
    traits: ['成蟲（雄）', '成蟲（雌）', '若蟲', '交配／卵鞘', '鳴叫／捕食'],
  },
  phasmida: {
    key: 'orthoptera',
    label: '直翅／螳螂／䗛目專屬拍攝清單',
    traits: ['成蟲（雄）', '成蟲（雌）', '若蟲', '交配／卵鞘', '鳴叫／捕食'],
  },
  araneae: {
    key: 'araneae',
    label: '蜘蛛目 Araneae 專屬拍攝清單',
    traits: ['背面整體', '腹面／步足', '眼列特寫', '結網／卵囊或捕食'],
  },
};

const CLASS_TEMPLATES: Record<string, PhotoChecklistTemplate> = {
  aves: {
    key: 'aves',
    label: '鳥綱 Aves 專屬拍攝清單',
    traits: [
      '繁殖羽／雄鳥',
      '雌鳥',
      '非繁殖羽／冬羽',
      '幼鳥／亞成鳥',
      '飛行版／行為',
    ],
  },
  amphibia: {
    key: 'amphibia',
    label: '兩棲綱 Amphibia 專屬拍攝清單',
    traits: ['成體', '鳴叫／鳴囊', '抱對', '卵／卵泡', '蝌蚪／幼體'],
  },
  reptilia: {
    key: 'reptilia',
    label: '爬行綱 Reptilia 專屬拍攝清單',
    traits: ['成體', '幼體', '頭部／鱗片特寫', '生態行為（捕食／蛻皮）'],
  },
  mammalia: {
    key: 'mammalia',
    label: '獸綱 Mammalia 專屬拍攝清單',
    traits: ['成體', '幼體', '動態／行為', '足跡／棲息環境'],
  },
  actinopterygii: {
    key: 'actinopterygii',
    label: '魚類專屬拍攝清單',
    traits: ['成體（側身）', '婚姻色／雄雌差異', '幼體', '棲息生境／行為'],
  },
  insecta: {
    key: 'insecta',
    label: '昆蟲綱一般專屬拍攝清單',
    traits: ['成蟲（雄）', '成蟲（雌）', '幼蟲／若蟲', '交配／產卵或生態行為'],
  },
  entognatha: {
    key: 'insecta',
    label: '昆蟲／內口綱專屬拍攝清單',
    traits: ['成蟲（雄）', '成蟲（雌）', '幼蟲／若蟲', '交配／產卵或生態行為'],
  },
  arachnida: {
    key: 'araneae',
    label: '蜘蛛／蛛形綱專屬拍攝清單',
    traits: ['背面整體', '腹面／步足', '眼列特寫', '結網／卵囊或捕食'],
  },
  anthozoa: {
    key: 'corals',
    label: '珊瑚專屬拍攝清單',
    traits: ['群體形態', '珊瑚蟲／骨骼特寫', '生境環境', '產卵／白化觀察'],
  },
  'intertidal invertebrates': {
    key: 'marine_invertebrates',
    label: '潮間帶／海洋無脊椎動物拍攝清單',
    traits: [
      '整體背面',
      '腹面／殼口或附肢',
      '棲息微生境（潮池／泥灘）',
      '覓食／行為',
    ],
  },
  'benthic invertebrates': {
    key: 'marine_invertebrates',
    label: '海洋底棲無脊椎動物拍攝清單',
    traits: [
      '整體背面',
      '腹面／殼口或附肢',
      '棲息微生境（海底／底質）',
      '覓食／行為',
    ],
  },
};

const KINGDOM_TEMPLATES: Record<Exclude<BioKingdom, 'Animalia'>, PhotoChecklistTemplate> = {
  Plantae: {
    key: 'plantae',
    label: '植物界 Plantae 專屬拍攝清單',
    traits: ['全株形態', '葉片（正反面）', '花朵／花序', '果實／種子', '樹幹／樹皮或生境'],
  },
  Algae: {
    key: 'algae',
    label: '海藻專屬拍攝清單',
    traits: ['藻體整體', '固著器／分枝特寫', '潮間帶生境'],
  },
  Fungi: {
    key: 'fungi',
    label: '真菌界 Fungi 專屬拍攝清單',
    traits: ['菌蓋（頂面）', '菌褶／菌孔（底面）', '菌柄／菌環', '群生／基質生境'],
  },
};

const DEFAULT_TEMPLATE: PhotoChecklistTemplate = {
  key: 'general',
  label: '通用生態拍攝清單',
  traits: ['成體', '幼體', '辨識特徵特寫', '生態行為／生境'],
};

export function getPhotoChecklistTemplate(tax: {
  kingdom?: BioKingdom;
  order?: string;
  className?: string;
  taxonGroup?: TaxonGroup;
  hkbihGroupId?: number;
}): PhotoChecklistTemplate {
  if (tax.kingdom && tax.kingdom !== 'Animalia') {
    return KINGDOM_TEMPLATES[tax.kingdom];
  }
  if (tax.hkbihGroupId === 8) return KINGDOM_TEMPLATES.Plantae;
  if (tax.hkbihGroupId === 10) return KINGDOM_TEMPLATES.Algae;
  if (tax.hkbihGroupId === 12) return KINGDOM_TEMPLATES.Fungi;
  if (tax.hkbihGroupId === 17) return ORDER_TEMPLATES.araneae;
  if (tax.hkbihGroupId === 3) return CLASS_TEMPLATES.anthozoa;
  if (tax.hkbihGroupId === 6) return CLASS_TEMPLATES['intertidal invertebrates'];
  if (tax.hkbihGroupId === 11) return CLASS_TEMPLATES['benthic invertebrates'];

  const ord = (tax.order || '').trim().toLowerCase();
  if (ord && ORDER_TEMPLATES[ord]) {
    return ORDER_TEMPLATES[ord];
  }
  const cls = (tax.className || '').trim().toLowerCase();
  if (cls && CLASS_TEMPLATES[cls]) {
    return CLASS_TEMPLATES[cls];
  }
  if (tax.taxonGroup === 'birds') return CLASS_TEMPLATES.aves;
  if (tax.taxonGroup === 'amphibians') return CLASS_TEMPLATES.amphibia;
  if (tax.taxonGroup === 'reptiles') return CLASS_TEMPLATES.reptilia;
  if (tax.taxonGroup === 'mammals') return CLASS_TEMPLATES.mammalia;
  if (tax.taxonGroup === 'insects') return CLASS_TEMPLATES.insecta;
  return DEFAULT_TEMPLATE;
}

export function loadPhotoProgressMap(): SpeciesPhotoProgressMap {
  try {
    const raw = localStorage.getItem(SPECIES_PHOTO_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: SpeciesPhotoProgressMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const key = normalizeSpeciesKey(k);
      if (!key || !Array.isArray(v)) continue;
      const traits = Array.from(
        new Set(
          v
            .filter((item): item is string => typeof item === 'string')
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      if (traits.length > 0) clean[key] = traits;
    }
    return clean;
  } catch {
    return {};
  }
}

export function savePhotoProgressMap(map: SpeciesPhotoProgressMap): void {
  try {
    localStorage.setItem(
      SPECIES_PHOTO_PROGRESS_STORAGE_KEY,
      JSON.stringify(map)
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getCheckedPhotoTraits(
  map: SpeciesPhotoProgressMap,
  scientificName: string
): string[] {
  const key = normalizeSpeciesKey(scientificName);
  if (!key) return [];
  return map[key] ?? [];
}

export function togglePhotoTrait(
  map: SpeciesPhotoProgressMap,
  scientificName: string,
  trait: string
): SpeciesPhotoProgressMap {
  const key = normalizeSpeciesKey(scientificName);
  const cleanTrait = trait.trim();
  if (!key || !cleanTrait) return map;
  const existing = map[key] ?? [];
  if (existing.includes(cleanTrait)) {
    const next = existing.filter((t) => t !== cleanTrait);
    if (next.length === 0) {
      const copy = { ...map };
      delete copy[key];
      return copy;
    }
    return { ...map, [key]: next };
  }
  return { ...map, [key]: [...existing, cleanTrait] };
}

export function clearSpeciesPhotoProgress(
  map: SpeciesPhotoProgressMap,
  scientificName: string
): SpeciesPhotoProgressMap {
  const key = normalizeSpeciesKey(scientificName);
  if (!key || !map[key]) return map;
  const copy = { ...map };
  delete copy[key];
  return copy;
}

export function getSpeciesPhotoSummary(
  map: SpeciesPhotoProgressMap,
  scientificName: string,
  tax: {
    kingdom?: BioKingdom;
    order?: string;
    className?: string;
    taxonGroup?: TaxonGroup;
    hkbihGroupId?: number;
  }
): {
  template: PhotoChecklistTemplate;
  checked: string[];
  completed: number;
  total: number;
  isComplete: boolean;
  percent: number;
} {
  const template = getPhotoChecklistTemplate(tax);
  const checked = getCheckedPhotoTraits(map, scientificName);
  const templateSet = new Set(template.traits);
  const matchedCount = checked.filter((t) => templateSet.has(t)).length;
  const total = template.traits.length;
  const completed = matchedCount;
  const isComplete = total > 0 && completed >= total;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { template, checked, completed, total, isComplete, percent };
}

export function mergePhotoProgressMaps(
  base: SpeciesPhotoProgressMap,
  incoming: SpeciesPhotoProgressMap
): SpeciesPhotoProgressMap {
  const merged: SpeciesPhotoProgressMap = { ...base };
  for (const [k, traits] of Object.entries(incoming)) {
    const key = normalizeSpeciesKey(k);
    if (!key) continue;
    const combined = Array.from(
      new Set([...(merged[key] ?? []), ...traits.map((s) => s.trim()).filter(Boolean)])
    );
    if (combined.length > 0) merged[key] = combined;
  }
  return merged;
}

export interface PersonalSpeciesBackupPayload {
  format: 'hk-bioatlas-personal-species-v1';
  exportedAt: string;
  speciesTags: SpeciesTagsMap;
  photoProgress: SpeciesPhotoProgressMap;
}

export function serializePersonalSpeciesDataToJson(
  speciesTags: SpeciesTagsMap,
  photoProgress: SpeciesPhotoProgressMap
): string {
  const payload: PersonalSpeciesBackupPayload = {
    format: 'hk-bioatlas-personal-species-v1',
    exportedAt: new Date().toISOString(),
    speciesTags,
    photoProgress,
  };
  return JSON.stringify(payload, null, 2);
}

function sanitizeRecordMap(
  raw: unknown,
  cleanFn: (s: string) => string
): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = normalizeSpeciesKey(k);
    if (!key || !Array.isArray(v)) continue;
    const items = Array.from(
      new Set(
        v
          .filter((item): item is string => typeof item === 'string')
          .map(cleanFn)
          .filter(Boolean)
      )
    );
    if (items.length > 0) out[key] = items;
  }
  return out;
}

export function parseImportedPersonalSpeciesDataJson(raw: string): {
  speciesTags: SpeciesTagsMap;
  photoProgress: SpeciesPhotoProgressMap;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('JSON 格式無效，請確認匯入檔案內容完整。');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('備份檔結構不正確，應為 JSON 物件。');
  }
  const obj = parsed as Record<string, unknown>;
  // Support combined format { speciesTags, photoProgress } OR legacy flat { "sci name": ["tag"] }
  if ('speciesTags' in obj || 'photoProgress' in obj) {
    return {
      speciesTags: sanitizeRecordMap(obj.speciesTags, sanitizeTag),
      photoProgress: sanitizeRecordMap(obj.photoProgress, (s) => s.trim()),
    };
  }
  return {
    speciesTags: sanitizeRecordMap(obj, sanitizeTag),
    photoProgress: {},
  };
}

export function mergePersonalSpeciesBackup(
  currentTags: SpeciesTagsMap,
  currentPhotos: SpeciesPhotoProgressMap,
  imported: {
    speciesTags: SpeciesTagsMap;
    photoProgress: SpeciesPhotoProgressMap;
  }
): {
  speciesTags: SpeciesTagsMap;
  photoProgress: SpeciesPhotoProgressMap;
} {
  return {
    speciesTags: mergeSpeciesTagsMaps(currentTags, imported.speciesTags),
    photoProgress: mergePhotoProgressMaps(currentPhotos, imported.photoProgress),
  };
}
