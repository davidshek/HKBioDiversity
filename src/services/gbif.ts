import type { GbifHKStats } from '../types/biodiversity';
import { enqueuePoliteRequest, getCached, setCached } from './cache';

const GBIF_BASE_URL = 'https://api.gbif.org/v1';

interface RawGbifSearchResponse {
  count: number;
  facets?: Array<{
    field: string;
    counts?: Array<{ name: string; count: number }>;
  }>;
}

interface RawGbifDataset {
  key: string;
  title?: string;
}

async function fetchGbifJson<T>(url: string): Promise<T> {
  return enqueuePoliteRequest('gbif', 150, async () => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`GBIF API 回應錯誤 (${res.status})`);
    }
    return (await res.json()) as T;
  });
}

async function resolveDatasetTitle(datasetKey: string): Promise<string> {
  const cacheKey = `gbif:dataset-title:${datasetKey}`;
  const cached = getCached<string>(cacheKey);
  if (cached) return cached;

  try {
    const data = await fetchGbifJson<RawGbifDataset>(
      `${GBIF_BASE_URL}/dataset/${datasetKey}`
    );
    const title = data.title || datasetKey;
    setCached(cacheKey, title, 24 * 60 * 60 * 1000);
    return title;
  } catch {
    return datasetKey;
  }
}

export async function fetchGbifHKStats(
  taxonKey: number,
  countryCode = 'HK'
): Promise<GbifHKStats> {
  const cc = String(countryCode || 'HK').trim().toUpperCase();
  const cacheKey = `gbif:country-stats:${cc}:${taxonKey}`;
  const cached = getCached<GbifHKStats>(cacheKey);
  if (cached) return cached;

  const url = `${GBIF_BASE_URL}/occurrence/search?taxonKey=${taxonKey}&country=${encodeURIComponent(cc)}&limit=0&facet=datasetKey&facetLimit=5`;
  const data = await fetchGbifJson<RawGbifSearchResponse>(url);

  const facetCounts =
    data.facets?.find((f) => f.field === 'DATASET_KEY')?.counts ??
    data.facets?.[0]?.counts ??
    [];

  const datasets = await Promise.all(
    facetCounts.slice(0, 4).map(async (item) => ({
      datasetKey: item.name,
      title: await resolveDatasetTitle(item.name),
      count: item.count,
      url: `https://www.gbif.org/dataset/${item.name}`,
    }))
  );

  const stats: GbifHKStats = {
    totalOccurrences: data.count ?? 0,
    taxonKey,
    datasets,
    gbifSpeciesUrl: `https://www.gbif.org/species/${taxonKey}`,
    gbifHkSearchUrl: `https://www.gbif.org/occurrence/search?taxon_key=${taxonKey}&country=${encodeURIComponent(cc)}`,
  };

  setCached(cacheKey, stats);
  return stats;
}

export async function resolveGbifTaxonKeyByScientificName(
  scientificName: string
): Promise<number | null> {
  const clean = scientificName
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cacheKey = `gbif:resolve-key:${clean.toLowerCase()}`;
  const cached = getCached<number>(cacheKey);
  if (cached) return cached;

  const url = `${GBIF_BASE_URL}/species/match?name=${encodeURIComponent(clean)}`;
  const data = await fetchGbifJson<{
    usageKey?: number;
    speciesKey?: number;
    matchType?: string;
  }>(url);

  if (data.matchType === 'NONE') return null;
  const key = data.speciesKey ?? data.usageKey ?? null;
  if (key) setCached(cacheKey, key);
  return key;
}
