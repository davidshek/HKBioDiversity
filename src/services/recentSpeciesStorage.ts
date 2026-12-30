import type {
  OfficialChecklistSpecies,
  RecentSpeciesCategory,
  RecentSpeciesRecord,
  Species,
} from '../types/biodiversity';

export const RECENT_SPECIES_STORAGE_KEY = 'hk_bioatlas_recent_species_v1';
export const MAX_UNPINNED_RECENT_SPECIES = 60;

export const RECENT_CATEGORY_LABELS: Record<RecentSpeciesCategory, string> = {
  birds: '鳥類',
  lepidoptera: '蝶／蛾',
  odonata: '蜻蜓',
  spiders: '蜘蛛',
  herps: '兩棲／爬行',
  plants: '植物',
  other: '其他',
};

const VALID_CATEGORIES = new Set<RecentSpeciesCategory>([
  'birds',
  'lepidoptera',
  'odonata',
  'spiders',
  'herps',
  'plants',
  'other',
]);

export function normalizeRecentKey(scientificName?: string, curatedId?: string): string {
  const cleanSci = (scientificName || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (cleanSci) return cleanSci;
  return curatedId ? `curated:${curatedId}` : '';
}

export function inferRecentTaxonCategory(input: {
  species?: Species | null;
  official?: OfficialChecklistSpecies | null;
}): RecentSpeciesCategory {
  const { species, official } = input;
  if (species?.taxonGroup === 'birds' || official?.className === 'Aves' || official?.sourceKind === 'ebird' || official?.sourceKind === 'cn_birds_handbook' || official?.sourceKind === 'collins_world_birds') {
    return 'birds';
  }
  if (official?.order === 'Lepidoptera' || official?.sourceKind === 'tw_butterflies_fauna') {
    return 'lepidoptera';
  }
  if (
    official?.order === 'Odonata' ||
    official?.sourceKind === 'vn_odonata_checklist' ||
    official?.sourceKind === 'cn_dragonflies_atlas'
  ) {
    return 'odonata';
  }
  if (
    official?.order === 'Araneae' ||
    official?.className === 'Arachnida' ||
    official?.sourceKind === 'cn_spiders_atlas'
  ) {
    return 'spiders';
  }
  if (
    species?.taxonGroup === 'amphibians' ||
    species?.taxonGroup === 'reptiles' ||
    official?.className === 'Amphibia' ||
    official?.className === 'Reptilia'
  ) {
    return 'herps';
  }
  if (official?.kingdom === 'Plantae') {
    return 'plants';
  }
  if (species?.taxonGroup === 'insects') {
    if (/蝶|蛾|Papilion|Pierid|Nymphal|Lycaen|Hesperi/i.test(`${species.zhName} ${species.familyZh} ${species.familyEn}`)) {
      return 'lepidoptera';
    }
    if (/蜻|蟌|蜓|Libellul|Coenagrion|Gomph|Aeshn/i.test(`${species.zhName} ${species.familyZh} ${species.familyEn}`)) {
      return 'odonata';
    }
  }
  return 'other';
}

export function loadRecentSpecies(): RecentSpeciesRecord[] {
  try {
    const raw = localStorage.getItem(RECENT_SPECIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .filter(
        (item) =>
          typeof item.key === 'string' &&
          item.key.trim().length > 0 &&
          typeof item.zhName === 'string' &&
          item.zhName.trim().length > 0
      )
      .map((item) => {
        const cat = String(item.taxonCategory ?? 'other') as RecentSpeciesCategory;
        return {
          key: String(item.key),
          scientificName: String(item.scientificName ?? item.zhName),
          zhName: String(item.zhName),
          enName: typeof item.enName === 'string' ? item.enName : undefined,
          twName: typeof item.twName === 'string' ? item.twName : undefined,
          curatedSpeciesId:
            typeof item.curatedSpeciesId === 'string' ? item.curatedSpeciesId : undefined,
          officialSnapshot:
            item.officialSnapshot && typeof item.officialSnapshot === 'object'
              ? (item.officialSnapshot as OfficialChecklistSpecies)
              : undefined,
          taxonCategory: VALID_CATEGORIES.has(cat) ? cat : 'other',
          order: typeof item.order === 'string' ? item.order : undefined,
          orderZh: typeof item.orderZh === 'string' ? item.orderZh : undefined,
          family: typeof item.family === 'string' ? item.family : undefined,
          familyZh: typeof item.familyZh === 'string' ? item.familyZh : undefined,
          regionCode: typeof item.regionCode === 'string' ? item.regionCode : undefined,
          thumbnailUrl: typeof item.thumbnailUrl === 'string' ? item.thumbnailUrl : undefined,
          pinned: Boolean(item.pinned),
          viewCount:
            typeof item.viewCount === 'number' && item.viewCount >= 1
              ? Math.round(item.viewCount)
              : 1,
          lastViewedAt:
            typeof item.lastViewedAt === 'string' && item.lastViewedAt
              ? item.lastViewedAt
              : new Date().toISOString(),
        };
      });
  } catch {
    return [];
  }
}

export function saveRecentSpecies(items: RecentSpeciesRecord[]): void {
  try {
    localStorage.setItem(RECENT_SPECIES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export interface RecordRecentSpeciesInput {
  species?: Species | null;
  official?: OfficialChecklistSpecies | null;
  regionCode?: string;
}

export function recordRecentSpecies(
  list: RecentSpeciesRecord[],
  input: RecordRecentSpeciesInput
): RecentSpeciesRecord[] {
  const { species, official, regionCode } = input;
  const scientificName =
    species?.scientificName || official?.scientificName || '';
  const zhName =
    species?.zhName ||
    official?.zhName ||
    official?.enName ||
    scientificName;
  const key = normalizeRecentKey(scientificName, species?.id || official?.curatedSpeciesId);
  if (!key || !zhName) return list;

  const now = new Date().toISOString();
  const existing = list.find((r) => r.key === key);
  const taxonCategory = inferRecentTaxonCategory({ species, official });

  const nextRecord: RecentSpeciesRecord = {
    key,
    scientificName: scientificName || existing?.scientificName || zhName,
    zhName: zhName || existing?.zhName || scientificName,
    enName: species?.enName || official?.enName || existing?.enName,
    twName: official?.zhNameTw || existing?.twName,
    curatedSpeciesId:
      species?.id || official?.curatedSpeciesId || existing?.curatedSpeciesId,
    officialSnapshot: official || existing?.officialSnapshot,
    taxonCategory:
      taxonCategory !== 'other' ? taxonCategory : existing?.taxonCategory ?? 'other',
    order: official?.order || existing?.order,
    orderZh: official?.orderZh || existing?.orderZh,
    family: official?.family || species?.familyEn || existing?.family,
    familyZh: official?.familyZh || species?.familyZh || existing?.familyZh,
    regionCode: regionCode || existing?.regionCode || 'HK',
    thumbnailUrl: species?.referencePhoto?.url || existing?.thumbnailUrl,
    pinned: existing?.pinned ?? false,
    viewCount: (existing?.viewCount ?? 0) + 1,
    lastViewedAt: now,
  };

  const withoutCurrent = list.filter((r) => r.key !== key);
  const combined = [nextRecord, ...withoutCurrent];

  // Keep all pinned items + at most MAX_UNPINNED_RECENT_SPECIES unpinned items
  let unpinnedKept = 0;
  return combined.filter((item) => {
    if (item.pinned) return true;
    unpinnedKept++;
    return unpinnedKept <= MAX_UNPINNED_RECENT_SPECIES;
  });
}

export function enrichRecentSpeciesMeta(
  list: RecentSpeciesRecord[],
  scientificName: string,
  patch: { twName?: string; thumbnailUrl?: string }
): RecentSpeciesRecord[] {
  const key = normalizeRecentKey(scientificName);
  if (!key) return list;
  let changed = false;
  const next = list.map((item) => {
    if (item.key !== key) return item;
    const nextTw = patch.twName?.trim() || item.twName;
    const nextThumb = patch.thumbnailUrl?.trim() || item.thumbnailUrl;
    if (nextTw === item.twName && nextThumb === item.thumbnailUrl) return item;
    changed = true;
    return { ...item, twName: nextTw, thumbnailUrl: nextThumb };
  });
  return changed ? next : list;
}

export function togglePinRecentSpecies(
  list: RecentSpeciesRecord[],
  key: string
): RecentSpeciesRecord[] {
  return list.map((item) =>
    item.key === key ? { ...item, pinned: !item.pinned } : item
  );
}

export function removeRecentSpecies(
  list: RecentSpeciesRecord[],
  key: string
): RecentSpeciesRecord[] {
  return list.filter((item) => item.key !== key);
}

export function clearUnpinnedRecentSpecies(
  list: RecentSpeciesRecord[]
): RecentSpeciesRecord[] {
  return list.filter((item) => item.pinned);
}
