export const TREE_NAV_STORAGE_KEY = 'hk_bioatlas_tree_nav_v2';
const LEGACY_TREE_NAV_STORAGE_KEY = 'hk_bioatlas_tree_nav_v1';

export type PersistedGalleryFilter =
  | 'all'
  | 'official'
  | 'inat'
  | 'matched_st'
  | 'with_photo'
  | 'no_photo';

export type PersistedGallerySort = 'phylo' | 'photo_first' | 'obs_desc' | 'alpha';

export interface TreeNavPersistedState {
  selectedKey: string | null;
  expandedSidebarKeys: string[];
  taxonVisualMode: boolean;
  galleryMonth: number | 'all';
  galleryPlaceId: string;
  galleryRadiusKm: number;
  galleryFilter: PersistedGalleryFilter;
  gallerySort: PersistedGallerySort;
}

const DEFAULT_TREE_NAV_STATE: TreeNavPersistedState = {
  selectedKey: null,
  expandedSidebarKeys: ['kingdom:Animalia'],
  taxonVisualMode: false,
  galleryMonth: 'all',
  galleryPlaceId: 'all',
  galleryRadiusKm: 3,
  galleryFilter: 'all',
  gallerySort: 'phylo',
};

const VALID_FILTERS = new Set<PersistedGalleryFilter>([
  'all',
  'official',
  'inat',
  'matched_st',
  'with_photo',
  'no_photo',
]);

const VALID_SORTS = new Set<PersistedGallerySort>([
  'phylo',
  'photo_first',
  'obs_desc',
  'alpha',
]);

export function loadTreeNavState(): TreeNavPersistedState {
  try {
    const v2Raw = localStorage.getItem(TREE_NAV_STORAGE_KEY);
    const legacyRaw = v2Raw
      ? null
      : localStorage.getItem(LEGACY_TREE_NAV_STORAGE_KEY);
    const raw = v2Raw || legacyRaw;
    if (!raw) return { ...DEFAULT_TREE_NAV_STATE };
    const parsed = JSON.parse(raw) as Partial<TreeNavPersistedState>;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_TREE_NAV_STATE };
    }
    const monthVal =
      typeof parsed.galleryMonth === 'number' &&
      parsed.galleryMonth >= 1 &&
      parsed.galleryMonth <= 12
        ? parsed.galleryMonth
        : 'all';

    // When migrating from v1 (where default was 'photo_first'), upgrade default sort smoothly to 'phylo'
    const migratedSort: PersistedGallerySort =
      !v2Raw && parsed.gallerySort === 'photo_first'
        ? 'phylo'
        : parsed.gallerySort && VALID_SORTS.has(parsed.gallerySort)
          ? parsed.gallerySort
          : 'phylo';

    return {
      selectedKey:
        typeof parsed.selectedKey === 'string' && parsed.selectedKey.trim()
          ? parsed.selectedKey
          : null,
      expandedSidebarKeys: Array.isArray(parsed.expandedSidebarKeys)
        ? parsed.expandedSidebarKeys.filter(
            (k): k is string => typeof k === 'string' && k.length > 0
          )
        : ['kingdom:Animalia'],
      taxonVisualMode: Boolean(parsed.taxonVisualMode),
      galleryMonth: monthVal,
      galleryPlaceId:
        typeof parsed.galleryPlaceId === 'string' && parsed.galleryPlaceId
          ? parsed.galleryPlaceId
          : 'all',
      galleryRadiusKm:
        typeof parsed.galleryRadiusKm === 'number' &&
        parsed.galleryRadiusKm >= 1 &&
        parsed.galleryRadiusKm <= 20
          ? parsed.galleryRadiusKm
          : 3,
      galleryFilter:
        parsed.galleryFilter && VALID_FILTERS.has(parsed.galleryFilter)
          ? parsed.galleryFilter
          : 'all',
      gallerySort: migratedSort,
    };
  } catch {
    return { ...DEFAULT_TREE_NAV_STATE };
  }
}

export function saveTreeNavState(state: TreeNavPersistedState): void {
  try {
    localStorage.setItem(TREE_NAV_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / disabled storage cleanly
  }
}

export function clearTreeNavState(): void {
  try {
    localStorage.removeItem(TREE_NAV_STORAGE_KEY);
    localStorage.removeItem(LEGACY_TREE_NAV_STORAGE_KEY);
  } catch {
    // Ignore cleanly
  }
}
