import type { OfficialChecklistSpecies } from '../types/biodiversity';

export const ACTIVE_REGION_STORAGE_KEY = 'hk_bioatlas_active_region_v1';
export const CUSTOM_REGIONS_STORAGE_KEY = 'hk_bioatlas_custom_regions_v1';

export interface ExplorationRegionMeta {
  code: string;
  flag: string;
  zhName: string;
  enName: string;
  inatPlaceId: number | null;
  gbifCountryCode: string;
  isBuiltIn: boolean;
}

export interface CustomGbifRegionBatch {
  id: string;
  countryCode: string;
  countryZh: string;
  countryEn: string;
  inatPlaceId: number | null;
  taxonQuery: string;
  taxonRank: string;
  gbifTaxonKey: number;
  importedAt: string;
  totalOccurrences: number;
  species: OfficialChecklistSpecies[];
}

export const BUILTIN_REGIONS: ExplorationRegionMeta[] = [
  {
    code: 'HK',
    flag: '🇭🇰',
    zhName: '香港',
    enName: 'Hong Kong',
    inatPlaceId: 7613,
    gbifCountryCode: 'HK',
    isBuiltIn: true,
  },
  {
    code: 'VN',
    flag: '🇻🇳',
    zhName: '越南',
    enName: 'Vietnam',
    inatPlaceId: 6847,
    gbifCountryCode: 'VN',
    isBuiltIn: true,
  },
];

/** Preset quick-pick travel / biodiversity countries for GBIF Tree-of-Life import */
export const PRESET_COUNTRY_CATALOG: Array<{
  code: string;
  flag: string;
  zhName: string;
  enName: string;
  inatPlaceId: number | null;
}> = [
  { code: 'VN', flag: '🇻🇳', zhName: '越南', enName: 'Vietnam', inatPlaceId: 6847 },
  { code: 'TW', flag: '🇹🇼', zhName: '台灣', enName: 'Taiwan', inatPlaceId: 7887 },
  { code: 'JP', flag: '🇯🇵', zhName: '日本', enName: 'Japan', inatPlaceId: 6737 },
  { code: 'TH', flag: '🇹🇭', zhName: '泰國', enName: 'Thailand', inatPlaceId: 6967 },
  { code: 'MY', flag: '🇲🇾', zhName: '馬來西亞', enName: 'Malaysia', inatPlaceId: 7155 },
  { code: 'SG', flag: '🇸🇬', zhName: '新加坡', enName: 'Singapore', inatPlaceId: 6734 },
  { code: 'ID', flag: '🇮🇩', zhName: '印尼', enName: 'Indonesia', inatPlaceId: 6966 },
  { code: 'CN', flag: '🇨🇳', zhName: '中國內地', enName: 'China', inatPlaceId: 6903 },
  { code: 'AU', flag: '🇦🇺', zhName: '澳洲', enName: 'Australia', inatPlaceId: 6744 },
  { code: 'CR', flag: '🇨🇷', zhName: '哥斯達黎加', enName: 'Costa Rica', inatPlaceId: 6924 },
  { code: 'GB', flag: '🇬🇧', zhName: '英國', enName: 'United Kingdom', inatPlaceId: 6857 },
  { code: 'US', flag: '🇺🇸', zhName: '美國', enName: 'United States', inatPlaceId: 1 },
];

export function lookupCountryMeta(
  codeRaw: string,
  customBatches: CustomGbifRegionBatch[] = []
): ExplorationRegionMeta {
  const code = String(codeRaw || 'HK')
    .trim()
    .toUpperCase();
  const builtIn = BUILTIN_REGIONS.find((r) => r.code === code);
  if (builtIn) return builtIn;

  const preset = PRESET_COUNTRY_CATALOG.find((r) => r.code === code);
  const customBatch = customBatches.find((b) => b.countryCode === code);

  return {
    code,
    flag: preset?.flag || '🌍',
    zhName: customBatch?.countryZh || preset?.zhName || code,
    enName: customBatch?.countryEn || preset?.enName || code,
    inatPlaceId: customBatch?.inatPlaceId ?? preset?.inatPlaceId ?? null,
    gbifCountryCode: code,
    isBuiltIn: false,
  };
}

export function getAvailableRegions(
  customBatches: CustomGbifRegionBatch[]
): ExplorationRegionMeta[] {
  const map = new Map<string, ExplorationRegionMeta>();
  for (const r of BUILTIN_REGIONS) map.set(r.code, r);
  for (const b of customBatches) {
    if (!map.has(b.countryCode)) {
      map.set(b.countryCode, lookupCountryMeta(b.countryCode, customBatches));
    }
  }
  return [...map.values()];
}

export function loadActiveRegionCode(): string {
  try {
    const val = localStorage.getItem(ACTIVE_REGION_STORAGE_KEY);
    if (val && /^[A-Z]{2}$/.test(val.trim().toUpperCase())) {
      return val.trim().toUpperCase();
    }
  } catch {
    // Ignore storage error
  }
  return 'HK';
}

export function saveActiveRegionCode(code: string): void {
  try {
    localStorage.setItem(
      ACTIVE_REGION_STORAGE_KEY,
      String(code || 'HK')
        .trim()
        .toUpperCase()
    );
  } catch {
    // Ignore
  }
}

export function clearActiveRegionCode(): void {
  try {
    localStorage.removeItem(ACTIVE_REGION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadCustomRegionBatches(): CustomGbifRegionBatch[] {
  try {
    const raw = localStorage.getItem(CUSTOM_REGIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is CustomGbifRegionBatch =>
        Boolean(b && typeof b.id === 'string' && typeof b.countryCode === 'string' && Array.isArray(b.species))
    );
  } catch {
    return [];
  }
}

export function saveCustomRegionBatches(batches: CustomGbifRegionBatch[]): void {
  try {
    localStorage.setItem(CUSTOM_REGIONS_STORAGE_KEY, JSON.stringify(batches));
  } catch {
    // Ignore quota errors
  }
}

export function upsertCustomRegionBatch(
  existing: CustomGbifRegionBatch[],
  batch: CustomGbifRegionBatch
): CustomGbifRegionBatch[] {
  const next = [batch, ...existing.filter((b) => b.id !== batch.id)];
  saveCustomRegionBatches(next);
  return next;
}

export function deleteCustomRegionBatch(
  existing: CustomGbifRegionBatch[],
  batchId: string
): CustomGbifRegionBatch[] {
  const next = existing.filter((b) => b.id !== batchId);
  saveCustomRegionBatches(next);
  return next;
}
