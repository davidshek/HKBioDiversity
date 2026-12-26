import type { EcoSpot, HabitatType, HKRegion } from '../types/biodiversity';

export const CUSTOM_SPOTS_STORAGE_KEY = 'hk_bioatlas_custom_spots_v1';

const VALID_REGIONS: HKRegion[] = ['NT', 'KLN', 'HKI', 'Islands'];
const VALID_HABITATS: HabitatType[] = [
  'wetland',
  'forest',
  'stream',
  'mangrove',
  'grassland',
  'coastal',
];

export function isValidCustomSpot(item: unknown): item is EcoSpot {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    typeof obj.zhName === 'string' &&
    obj.zhName.trim().length > 0 &&
    Array.isArray(obj.coordinates) &&
    obj.coordinates.length === 2 &&
    typeof obj.coordinates[0] === 'number' &&
    typeof obj.coordinates[1] === 'number' &&
    !Number.isNaN(obj.coordinates[0]) &&
    !Number.isNaN(obj.coordinates[1]) &&
    VALID_REGIONS.includes(obj.region as HKRegion) &&
    VALID_HABITATS.includes(obj.primaryHabitat as HabitatType)
  );
}

export function loadCustomSpots(): EcoSpot[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SPOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidCustomSpot)
      .map((s) => ({ ...s, isCustom: true }));
  } catch {
    return [];
  }
}

export function saveCustomSpots(spots: EcoSpot[]): void {
  try {
    localStorage.setItem(CUSTOM_SPOTS_STORAGE_KEY, JSON.stringify(spots));
  } catch {
    // ignore quota errors
  }
}

export function createCustomSpotPayload(input: {
  id?: string;
  zhName: string;
  enName?: string;
  region: HKRegion;
  districtZh: string;
  lat: number;
  lng: number;
  primaryHabitat: HabitatType;
  bestMonths?: number[];
  accessSummary: string;
  ecologicalHighlights: string;
  createdAt?: string;
}): EcoSpot {
  const now = input.createdAt || new Date().toISOString();
  const id =
    input.id ||
    `custom-spot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const normalizedMonths = Array.isArray(input.bestMonths)
    ? Array.from(
        new Set(
          input.bestMonths
            .map((m) => Math.trunc(Number(m)))
            .filter((m) => m >= 1 && m <= 12)
        )
      ).sort((a, b) => a - b)
    : [];
  const bestMonths =
    normalizedMonths.length > 0
      ? normalizedMonths
      : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  return {
    id,
    zhName: input.zhName.trim(),
    enName: (input.enName || '').trim() || input.zhName.trim(),
    region: input.region,
    districtZh: input.districtZh.trim() || '香港',
    coordinates: [Number(input.lat.toFixed(5)), Number(input.lng.toFixed(5))],
    primaryHabitat: input.primaryHabitat,
    habitats: [input.primaryHabitat],
    conservationDesignation: '個人自訂生態景點（本機儲存）',
    bestMonths,
    ecologicalHighlights: input.ecologicalHighlights.trim() || '個人新增之郊野觀察地點。',
    accessSummary: input.accessSummary.trim() || '自訂路線與交通備註。',
    featuredSpeciesIds: [],
    sources: [],
    isCustom: true,
    createdAt: now,
  };
}
