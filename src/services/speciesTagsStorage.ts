import type { SpeciesTagsMap } from '../types/biodiversity';

export const SPECIES_TAGS_STORAGE_KEY = 'hk_bioatlas_species_tags_v1';

export const SUGGESTED_SPECIES_TAGS = ['見過', '認得', '已記錄'] as const;

export function normalizeSpeciesKey(scientificName: string): string {
  return scientificName.trim().toLowerCase();
}

export function sanitizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim().slice(0, 32);
}

export function loadSpeciesTagsMap(): SpeciesTagsMap {
  try {
    const raw = localStorage.getItem(SPECIES_TAGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: SpeciesTagsMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const key = normalizeSpeciesKey(k);
      if (!key || !Array.isArray(v)) continue;
      const tags = Array.from(
        new Set(
          v
            .filter((item): item is string => typeof item === 'string')
            .map(sanitizeTag)
            .filter(Boolean)
        )
      );
      if (tags.length > 0) clean[key] = tags;
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveSpeciesTagsMap(map: SpeciesTagsMap): void {
  try {
    localStorage.setItem(SPECIES_TAGS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getTagsForSpecies(
  map: SpeciesTagsMap,
  scientificName: string
): string[] {
  const key = normalizeSpeciesKey(scientificName);
  if (!key) return [];
  return map[key] ?? [];
}

export function addSpeciesTag(
  map: SpeciesTagsMap,
  scientificName: string,
  rawTag: string
): SpeciesTagsMap {
  const key = normalizeSpeciesKey(scientificName);
  const tag = sanitizeTag(rawTag);
  if (!key || !tag) return map;
  const existing = map[key] ?? [];
  if (existing.includes(tag)) return map;
  return {
    ...map,
    [key]: [...existing, tag],
  };
}

export function removeSpeciesTag(
  map: SpeciesTagsMap,
  scientificName: string,
  tagToRemove: string
): SpeciesTagsMap {
  const key = normalizeSpeciesKey(scientificName);
  if (!key || !map[key]) return map;
  const next = map[key].filter((t) => t !== tagToRemove);
  if (next.length === 0) {
    const copy = { ...map };
    delete copy[key];
    return copy;
  }
  return {
    ...map,
    [key]: next,
  };
}

export function toggleSpeciesTag(
  map: SpeciesTagsMap,
  scientificName: string,
  rawTag: string
): SpeciesTagsMap {
  const key = normalizeSpeciesKey(scientificName);
  const tag = sanitizeTag(rawTag);
  if (!key || !tag) return map;
  const existing = map[key] ?? [];
  return existing.includes(tag)
    ? removeSpeciesTag(map, scientificName, tag)
    : addSpeciesTag(map, scientificName, tag);
}

export function getAllTagStats(
  map: SpeciesTagsMap
): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const tags of Object.values(map)) {
    for (const tag of tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh-Hant'));
}

export function mergeSpeciesTagsMaps(
  base: SpeciesTagsMap,
  incoming: SpeciesTagsMap
): SpeciesTagsMap {
  const merged: SpeciesTagsMap = { ...base };
  for (const [k, tags] of Object.entries(incoming)) {
    const key = normalizeSpeciesKey(k);
    if (!key) continue;
    const combined = Array.from(
      new Set([...(merged[key] ?? []), ...tags.map(sanitizeTag).filter(Boolean)])
    );
    if (combined.length > 0) merged[key] = combined;
  }
  return merged;
}
