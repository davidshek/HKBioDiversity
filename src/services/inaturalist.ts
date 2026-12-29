import type {
  BioKingdom,
  GenusHKGalleryResult,
  GenusHKPhotoSpecies,
  INatObservationRecord,
  TaxonHKGalleryResult,
  TreeTaxonRank,
} from '../types/biodiversity';
import { enqueuePoliteRequest, getCached, setCached } from './cache';

// Verified via https://api.inaturalist.org/v1/places/autocomplete?q=Hong+Kong
export const INAT_HONG_KONG_PLACE_ID = 7613;
const INAT_BASE_URL = 'https://api.inaturalist.org/v1';

interface RawINatObservation {
  id: number;
  observed_on?: string;
  time_observed_at?: string;
  place_guess?: string;
  obscured?: boolean;
  geojson?: {
    type: string;
    coordinates?: [number, number]; // [lng, lat]
  };
  uri?: string;
  user?: {
    login?: string;
    name?: string;
  };
  taxon?: {
    name?: string;
    preferred_common_name?: string;
  };
  photos?: Array<{
    url?: string;
    attribution?: string;
    license_code?: string | null;
  }>;
}

export function mapRawINatObservation(
  raw: RawINatObservation
): INatObservationRecord {
  const firstPhoto = raw.photos?.[0];
  const photoUrl = firstPhoto?.url
    ? firstPhoto.url.replace('square', 'medium')
    : null;
  const coords: [number, number] | null =
    raw.geojson?.coordinates && raw.geojson.coordinates.length >= 2
      ? [raw.geojson.coordinates[1], raw.geojson.coordinates[0]]
      : null;

  return {
    id: raw.id,
    observedOn: raw.observed_on || raw.time_observed_at?.slice(0, 10) || '未知日期',
    placeGuess: raw.place_guess || '香港',
    userLogin: raw.user?.login || 'anonymous',
    userName: raw.user?.name || raw.user?.login || 'iNaturalist 觀察者',
    photoUrl,
    photoAttribution: firstPhoto?.attribution || 'iNaturalist contributor',
    photoLicense: firstPhoto?.license_code || 'All Rights Reserved',
    obscured: Boolean(raw.obscured),
    coordinates: coords,
    taxonName: raw.taxon?.name || '',
    taxonPreferredCommonName:
      raw.taxon?.preferred_common_name || raw.taxon?.name || '',
    uri: raw.uri || `https://www.inaturalist.org/observations/${raw.id}`,
  };
}

async function fetchINatJson<T>(url: string): Promise<T> {
  return enqueuePoliteRequest('inaturalist', 350, async () => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`iNaturalist API 回應錯誤 (${res.status})`);
    }
    return (await res.json()) as T;
  });
}

export async function fetchSpeciesRecentHK(
  taxonId: number,
  perPage: number = 8,
  placeId: number = INAT_HONG_KONG_PLACE_ID
): Promise<{ totalResults: number; observations: INatObservationRecord[] }> {
  const pid = placeId || INAT_HONG_KONG_PLACE_ID;
  const cacheKey = `inat:species-recent:p=${pid}:${taxonId}:${perPage}`;
  const cached = getCached<{
    totalResults: number;
    observations: INatObservationRecord[];
  }>(cacheKey);
  if (cached) return cached;

  const url = `${INAT_BASE_URL}/observations?taxon_id=${taxonId}&place_id=${pid}&quality_grade=research&photos=true&order=desc&order_by=observed_on&per_page=${perPage}`;
  const data = await fetchINatJson<{
    total_results: number;
    results: RawINatObservation[];
  }>(url);

  const result = {
    totalResults: data.total_results ?? 0,
    observations: (data.results ?? []).map(mapRawINatObservation),
  };
  setCached(cacheKey, result);
  return result;
}

export async function fetchSpeciesSeasonalityHK(
  taxonId: number,
  placeId: number = INAT_HONG_KONG_PLACE_ID
): Promise<Record<number, number>> {
  const pid = placeId || INAT_HONG_KONG_PLACE_ID;
  const cacheKey = `inat:species-hist:p=${pid}:${taxonId}`;
  const cached = getCached<Record<number, number>>(cacheKey);
  if (cached) return cached;

  const url = `${INAT_BASE_URL}/observations/histogram?taxon_id=${taxonId}&place_id=${pid}&interval=month_of_year&verifiable=true`;
  const data = await fetchINatJson<{
    results?: { month_of_year?: Record<string, number> };
  }>(url);

  const rawMonths = data.results?.month_of_year ?? {};
  const mapped: Record<number, number> = {};
  for (let m = 1; m <= 12; m++) {
    const padded = String(m).padStart(2, '0');
    mapped[m] = rawMonths[String(m)] ?? rawMonths[padded] ?? 0;
  }

  setCached(cacheKey, mapped);
  return mapped;
}

export async function fetchSpotNearbyObservations(
  lat: number,
  lng: number,
  radiusKm: number = 2,
  taxonId?: number,
  perPage: number = 24
): Promise<INatObservationRecord[]> {
  const cacheKey = `inat:spot-nearby:${lat.toFixed(3)}:${lng.toFixed(3)}:${radiusKm}:${taxonId ?? 'all'}`;
  const cached = getCached<INatObservationRecord[]>(cacheKey);
  if (cached) return cached;

  const taxonParam = taxonId ? `&taxon_id=${taxonId}` : '';
  const url = `${INAT_BASE_URL}/observations?lat=${lat}&lng=${lng}&radius=${radiusKm}&place_id=${INAT_HONG_KONG_PLACE_ID}&quality_grade=research&photos=true&order=desc&order_by=observed_on&per_page=${perPage}${taxonParam}`;

  const data = await fetchINatJson<{ results: RawINatObservation[] }>(url);
  const mapped = (data.results ?? [])
    .map(mapRawINatObservation)
    .filter((o) => o.coordinates !== null);

  setCached(cacheKey, mapped);
  return mapped;
}

export interface ResolvedINatTaxon {
  id: number;
  name: string;
  preferredCommonName: string;
  defaultPhoto: {
    url: string;
    attribution: string;
    license: string;
    sourceUrl: string;
  } | null;
}

export async function resolveINatTaxonByScientificName(
  scientificName: string
): Promise<ResolvedINatTaxon | null> {
  const clean = scientificName
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cacheKey = `inat:resolve-taxon:${clean.toLowerCase()}`;
  const cached = getCached<ResolvedINatTaxon | null>(cacheKey);
  if (cached !== null) return cached;

  const url = `${INAT_BASE_URL}/taxa?q=${encodeURIComponent(clean)}&rank=species,subspecies&per_page=5`;
  const data = await fetchINatJson<{
    results?: Array<{
      id: number;
      name: string;
      preferred_common_name?: string;
      default_photo?: {
        medium_url?: string;
        url?: string;
        attribution?: string;
        license_code?: string | null;
      };
    }>;
  }>(url);

  const exact =
    data.results?.find((t) => t.name.toLowerCase() === clean.toLowerCase()) ??
    data.results?.find((t) =>
      clean.toLowerCase().startsWith(t.name.toLowerCase())
    ) ??
    data.results?.[0];

  if (!exact) {
    return null;
  }

  const photo = exact.default_photo
    ? {
        url: exact.default_photo.medium_url || exact.default_photo.url || '',
        attribution:
          exact.default_photo.attribution || 'iNaturalist contributor',
        license: exact.default_photo.license_code || 'All Rights Reserved',
        sourceUrl: `https://www.inaturalist.org/taxa/${exact.id}`,
      }
    : null;

  const resolved: ResolvedINatTaxon = {
    id: exact.id,
    name: exact.name,
    preferredCommonName: exact.preferred_common_name || exact.name,
    defaultPhoto: photo && photo.url ? photo : null,
  };

  setCached(cacheKey, resolved);
  return resolved;
}

const KINGDOM_TO_INAT_ICONIC: Record<BioKingdom, Set<string>> = {
  Animalia: new Set([
    'Animalia',
    'Aves',
    'Amphibia',
    'Reptilia',
    'Mammalia',
    'Actinopterygii',
    'Insecta',
    'Arachnida',
    'Mollusca',
  ]),
  Plantae: new Set(['Plantae']),
  Fungi: new Set(['Fungi']),
  Algae: new Set(['Chromista', 'Plantae', 'Protozoa']),
};

/**
 * Resolves any Tree of Life rank (kingdom -> genus) to its iNaturalist taxon_id,
 * disambiguated by kingdom when homonyms exist and cached for 30 minutes.
 */
export async function resolveINatRankTaxonId(
  taxonName: string,
  rank: TreeTaxonRank,
  kingdom?: BioKingdom
): Promise<number | null> {
  const cleanName = taxonName.trim();
  if (
    !cleanName ||
    cleanName.startsWith('Unplaced') ||
    cleanName.startsWith('Group ')
  ) {
    return null;
  }

  const resolveKey = `inat:resolve-rank:${rank}:${cleanName.toLowerCase()}:${kingdom || 'any'}`;
  const cached = getCached<number | { none: true }>(resolveKey);
  if (cached !== null) {
    return typeof cached === 'number' ? cached : null;
  }

  const queryName =
    rank === 'kingdom' && cleanName === 'Algae' ? 'Chromista' : cleanName;
  const taxonUrl = `${INAT_BASE_URL}/taxa?q=${encodeURIComponent(queryName)}&rank=${rank}&per_page=10`;
  const taxonData = await fetchINatJson<{
    results?: Array<{
      id: number;
      name: string;
      rank?: string;
      iconic_taxon_name?: string;
    }>;
  }>(taxonUrl);

  const exactMatches = (taxonData.results ?? []).filter(
    (t) =>
      t.rank === rank && t.name.toLowerCase() === queryName.toLowerCase()
  );

  let chosen = exactMatches[0];
  if (exactMatches.length > 1 && kingdom) {
    const allowed = KINGDOM_TO_INAT_ICONIC[kingdom];
    chosen =
      exactMatches.find(
        (t) => t.iconic_taxon_name && allowed.has(t.iconic_taxon_name)
      ) ?? exactMatches[0];
  }

  const resultVal: number | { none: true } = chosen ? chosen.id : { none: true };
  setCached(resolveKey, resultVal);
  return typeof resultVal === 'number' ? resultVal : null;
}

/**
 * Resolves an Order, Family, or Genus on iNaturalist (disambiguated by kingdom when homonyms exist)
 * and fetches Hong Kong (place_id=7613) species photos & observation counts,
 * optionally filtered by month (1-12) and/or geographic spot radius (lat/lng/radiusKm).
 */
const INAT_TAIWAN_PLACE_ID = 7887;

/**
 * Resolves the authoritative Taiwan Chinese common name (`zh-TW`, preferred_place_id=7887)
 * from iNaturalist Taxa API for any species. Returns null if no CJK Taiwan common name exists.
 */
export async function fetchTaiwanCommonName(
  scientificName: string,
  inatTaxonId?: number | null
): Promise<{ name: string; source: string } | null> {
  const clean = scientificName
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return null;

  const cacheKey = `inat:tw-name:${inatTaxonId ?? clean.toLowerCase()}`;
  const cached = getCached<{ name: string; source: string } | { none: true }>(
    cacheKey
  );
  if (cached !== null) {
    return 'name' in cached ? cached : null;
  }

  try {
    let preferred = '';
    if (typeof inatTaxonId === 'number' && inatTaxonId > 0) {
      const url = `${INAT_BASE_URL}/taxa/${inatTaxonId}?locale=zh-TW&preferred_place_id=${INAT_TAIWAN_PLACE_ID}`;
      const data = await fetchINatJson<{
        results?: Array<{ preferred_common_name?: string }>;
      }>(url);
      preferred = String(data.results?.[0]?.preferred_common_name || '').trim();
    } else {
      const binomial = clean.split(' ').slice(0, 2).join(' ');
      const url = `${INAT_BASE_URL}/taxa?q=${encodeURIComponent(binomial)}&rank=species,subspecies&locale=zh-TW&preferred_place_id=${INAT_TAIWAN_PLACE_ID}&per_page=5`;
      const data = await fetchINatJson<{
        results?: Array<{ name?: string; preferred_common_name?: string }>;
      }>(url);
      const hit =
        (data.results ?? []).find(
          (t) =>
            t.name?.toLowerCase() === clean.toLowerCase() ||
            t.name?.toLowerCase() === binomial.toLowerCase()
        ) ?? data.results?.[0];
      preferred = String(hit?.preferred_common_name || '').trim();
    }

    if (preferred && /[\u4e00-\u9fff]/.test(preferred)) {
      const res = { name: preferred, source: 'iNaturalist (zh-TW)' };
      setCached(cacheKey, res, 24 * 60 * 60 * 1000);
      return res;
    }
    setCached(cacheKey, { none: true }, 24 * 60 * 60 * 1000);
    return null;
  } catch {
    return null;
  }
}

export async function fetchTaxonHKSpeciesGallery(params: {
  taxonName: string;
  rank: 'order' | 'family' | 'genus';
  kingdom?: BioKingdom;
  month?: number | 'all';
  lat?: number;
  lng?: number;
  radiusKm?: number;
  placeLabel?: string;
  placeId?: number | null;
  perPage?: number;
}): Promise<TaxonHKGalleryResult> {
  const cleanName = params.taxonName.trim();
  const targetPlaceId = params.placeId ?? INAT_HONG_KONG_PLACE_ID;
  const monthVal =
    typeof params.month === 'number' && params.month >= 1 && params.month <= 12
      ? params.month
      : 'all';
  const hasCoords =
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    !Number.isNaN(params.lat) &&
    !Number.isNaN(params.lng);
  const radius = params.radiusKm ?? 3;
  const perPage = params.perPage ?? 100;

  const fallbackUrl = `https://www.inaturalist.org/observations?place_id=${targetPlaceId}&q=${encodeURIComponent(cleanName)}`;
  if (!cleanName || cleanName.startsWith('Unplaced') || cleanName.startsWith('Group ')) {
    return {
      taxonName: cleanName,
      rank: params.rank,
      inatTaxonId: null,
      inatUrl: fallbackUrl,
      hkTotalSpeciesCount: 0,
      species: [],
      month: monthVal,
      placeLabel: params.placeLabel,
    };
  }

  const geoKey = hasCoords
    ? `${params.lat!.toFixed(3)},${params.lng!.toFixed(3)},${radius}`
    : `p=${targetPlaceId}`;
  const cacheKey = `inat:taxon-hk-gallery:${params.rank}:${cleanName.toLowerCase()}:${params.kingdom || 'any'}:m=${monthVal}:g=${geoKey}:n=${perPage}`;
  const cached = getCached<TaxonHKGalleryResult>(cacheKey);
  if (cached) return cached;

  // 1. Resolve taxon_id for this rank (separately cached so changing month/place doesn't re-resolve)
  const matchedTaxonId = await resolveINatRankTaxonId(
    cleanName,
    params.rank,
    params.kingdom
  );

  if (matchedTaxonId === null) {
    const empty: TaxonHKGalleryResult = {
      taxonName: cleanName,
      rank: params.rank,
      inatTaxonId: null,
      inatUrl: fallbackUrl,
      hkTotalSpeciesCount: 0,
      species: [],
      month: monthVal,
      placeLabel: params.placeLabel,
    };
    setCached(cacheKey, empty);
    return empty;
  }

  // 2. Fetch species_counts in target region (HK / VN / custom GBIF country) with optional month + radius filters
  const monthParam = monthVal !== 'all' ? `&month=${monthVal}` : '';
  const geoParam = hasCoords
    ? `&lat=${params.lat!.toFixed(5)}&lng=${params.lng!.toFixed(5)}&radius=${radius}`
    : '';
  const countsUrl =
    `${INAT_BASE_URL}/observations/species_counts` +
    `?place_id=${targetPlaceId}&taxon_id=${matchedTaxonId}` +
    `${monthParam}${geoParam}` +
    `&locale=zh-HK&preferred_place_id=${INAT_HONG_KONG_PLACE_ID}&per_page=${perPage}`;

  const countsData = await fetchINatJson<{
    total_results?: number;
    results?: Array<{
      count?: number;
      taxon?: {
        id: number;
        name: string;
        preferred_common_name?: string;
        default_photo?: {
          medium_url?: string;
          url?: string;
          attribution?: string;
          license_code?: string | null;
        };
      };
    }>;
  }>(countsUrl);

  const species: GenusHKPhotoSpecies[] = (countsData.results ?? [])
    .filter((r) => r.taxon && r.taxon.name)
    .map((r) => {
      const tx = r.taxon!;
      const photoUrl =
        tx.default_photo?.medium_url || tx.default_photo?.url || null;
      return {
        inatTaxonId: tx.id,
        scientificName: tx.name,
        commonName: tx.preferred_common_name || '',
        hkObsCount: r.count ?? 0,
        photoUrl,
        photoAttribution:
          tx.default_photo?.attribution || 'iNaturalist contributor',
        photoLicense: tx.default_photo?.license_code || 'All Rights Reserved',
        inatUrl: `https://www.inaturalist.org/taxa/${tx.id}`,
      };
    });

  const webMonth = monthVal !== 'all' ? `&month=${monthVal}` : '';
  const webGeo = hasCoords
    ? `&lat=${params.lat!.toFixed(5)}&lng=${params.lng!.toFixed(5)}&radius=${radius}`
    : '';

  const result: TaxonHKGalleryResult = {
    taxonName: cleanName,
    rank: params.rank,
    inatTaxonId: matchedTaxonId,
    inatUrl: `https://www.inaturalist.org/observations?place_id=${INAT_HONG_KONG_PLACE_ID}&taxon_id=${matchedTaxonId}${webMonth}${webGeo}&view=species`,
    hkTotalSpeciesCount: countsData.total_results ?? species.length,
    species,
    month: monthVal,
    placeLabel: params.placeLabel,
  };
  setCached(cacheKey, result);
  return result;
}

/**
 * Backwards-compatible wrapper for Genus-level Hong Kong visual field-guide lookup.
 */
export async function fetchGenusHKSpeciesGallery(
  genusName: string,
  kingdom?: BioKingdom
): Promise<GenusHKGalleryResult> {
  const res = await fetchTaxonHKSpeciesGallery({
    taxonName: genusName,
    rank: 'genus',
    kingdom,
  });
  return {
    genusName: res.taxonName,
    genusInatTaxonId: res.inatTaxonId,
    genusInatUrl: res.inatUrl,
    hkTotalSpeciesCount: res.hkTotalSpeciesCount,
    species: res.species,
  };
}

/**
 * Fetches verifiable Hong Kong observation coordinates for a single species
 * to plot directly on the Eco Map (preserves obscured conservation flags).
 */
export async function fetchSpeciesHKMapPoints(params: {
  scientificName: string;
  inatTaxonId?: number | null;
  month?: number | 'all';
  perPage?: number;
}): Promise<{
  totalResults: number;
  resolvedTaxonId: number | null;
  observations: INatObservationRecord[];
}> {
  const monthVal =
    typeof params.month === 'number' && params.month >= 1 && params.month <= 12
      ? params.month
      : 'all';
  const perPage = params.perPage ?? 100;

  let taxonId = params.inatTaxonId ?? null;
  if (!taxonId) {
    const resolved = await resolveINatTaxonByScientificName(
      params.scientificName
    );
    taxonId = resolved?.id ?? null;
  }

  if (!taxonId) {
    return { totalResults: 0, resolvedTaxonId: null, observations: [] };
  }

  const cacheKey = `inat:species-map-pts:${taxonId}:m=${monthVal}:n=${perPage}`;
  const cached = getCached<{
    totalResults: number;
    resolvedTaxonId: number | null;
    observations: INatObservationRecord[];
  }>(cacheKey);
  if (cached) return cached;

  const monthParam = monthVal !== 'all' ? `&month=${monthVal}` : '';
  const url =
    `${INAT_BASE_URL}/observations` +
    `?taxon_id=${taxonId}&place_id=${INAT_HONG_KONG_PLACE_ID}` +
    `&verifiable=true${monthParam}&order=desc&order_by=observed_on&per_page=${perPage}`;

  const data = await fetchINatJson<{
    total_results?: number;
    results?: RawINatObservation[];
  }>(url);

  const observations = (data.results ?? [])
    .map(mapRawINatObservation)
    .filter((o) => o.coordinates !== null);

  const result = {
    totalResults: data.total_results ?? observations.length,
    resolvedTaxonId: taxonId,
    observations,
  };
  setCached(cacheKey, result);
  return result;
}

export interface INatAreaExploreResult {
  resolvedTaxonId: number | null;
  taxonUnresolved?: boolean;
  totalObservations: number;
  observations: INatObservationRecord[];
  totalSpecies: number;
  species: GenusHKPhotoSpecies[];
  inatExploreUrl: string;
}

/**
 * Queries iNaturalist Hong Kong by map viewport bounds OR spot/GPS radius,
 * combined with optional Month (1-12) and any Tree of Life taxon or Species filter,
 * returning BOTH map observation points (preserving obscured flags) and species counts.
 *
 * Strictly refuses silent fallback to "all organisms" if an explicit taxon filter
 * cannot be resolved on iNaturalist (`taxonUnresolved: true`, 0 results).
 */
export async function exploreINatAreaObservations(params: {
  bounds?: { nelat: number; nelng: number; swlat: number; swlng: number };
  center?: { lat: number; lng: number; radiusKm: number };
  month?: number | 'all';
  taxon?: {
    scientificName: string;
    rank: TreeTaxonRank | 'species';
    kingdom?: BioKingdom;
    inatTaxonId?: number | null;
  } | null;
  obsPerPage?: number;
  speciesPerPage?: number;
}): Promise<INatAreaExploreResult> {
  const monthVal =
    typeof params.month === 'number' && params.month >= 1 && params.month <= 12
      ? params.month
      : 'all';
  const obsPerPage = params.obsPerPage ?? 80;
  const speciesPerPage = params.speciesPerPage ?? 60;

  let resolvedTaxonId: number | null = null;
  const hasExplicitTaxon = Boolean(
    params.taxon && params.taxon.scientificName.trim()
  );
  if (hasExplicitTaxon && params.taxon) {
    if (
      typeof params.taxon.inatTaxonId === 'number' &&
      params.taxon.inatTaxonId > 0
    ) {
      resolvedTaxonId = params.taxon.inatTaxonId;
    } else if (params.taxon.rank === 'species') {
      const resolvedSpecies = await resolveINatTaxonByScientificName(
        params.taxon.scientificName
      );
      resolvedTaxonId = resolvedSpecies?.id ?? null;
    } else {
      resolvedTaxonId = await resolveINatRankTaxonId(
        params.taxon.scientificName,
        params.taxon.rank,
        params.taxon.kingdom
      );
    }
  }

  let geoParam = '';
  let geoCacheKey = 'hk';
  if (params.center) {
    const { lat, lng, radiusKm } = params.center;
    geoParam = `&lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&radius=${radiusKm}`;
    geoCacheKey = `c:${lat.toFixed(3)},${lng.toFixed(3)},${radiusKm}`;
  } else if (params.bounds) {
    const { nelat, nelng, swlat, swlng } = params.bounds;
    geoParam = `&nelat=${nelat.toFixed(4)}&nelng=${nelng.toFixed(4)}&swlat=${swlat.toFixed(4)}&swlng=${swlng.toFixed(4)}`;
    geoCacheKey = `b:${nelat.toFixed(2)},${nelng.toFixed(2)},${swlat.toFixed(2)},${swlng.toFixed(2)}`;
  }

  const monthParam = monthVal !== 'all' ? `&month=${monthVal}` : '';

  // CRITICAL: Never silently drop an explicit taxon filter and query all organisms!
  if (hasExplicitTaxon && !resolvedTaxonId) {
    return {
      resolvedTaxonId: null,
      taxonUnresolved: true,
      totalObservations: 0,
      observations: [],
      totalSpecies: 0,
      species: [],
      inatExploreUrl: `https://www.inaturalist.org/observations?place_id=${INAT_HONG_KONG_PLACE_ID}${geoParam}${monthParam}&q=${encodeURIComponent(params.taxon!.scientificName.trim())}`,
    };
  }

  const taxonParam = resolvedTaxonId ? `&taxon_id=${resolvedTaxonId}` : '';
  const cacheKey = `inat:area-explore:${geoCacheKey}:m=${monthVal}:t=${resolvedTaxonId ?? 'all'}:o=${obsPerPage}:s=${speciesPerPage}`;
  const cached = getCached<INatAreaExploreResult>(cacheKey);
  if (cached) return cached;

  const obsUrl =
    `${INAT_BASE_URL}/observations` +
    `?place_id=${INAT_HONG_KONG_PLACE_ID}&verifiable=true` +
    `${geoParam}${taxonParam}${monthParam}` +
    `&order=desc&order_by=observed_on&per_page=${obsPerPage}`;

  const countsUrl =
    `${INAT_BASE_URL}/observations/species_counts` +
    `?place_id=${INAT_HONG_KONG_PLACE_ID}&verifiable=true` +
    `${geoParam}${taxonParam}${monthParam}` +
    `&locale=zh-HK&preferred_place_id=${INAT_HONG_KONG_PLACE_ID}&per_page=${speciesPerPage}`;

  const [obsData, countsData] = await Promise.all([
    fetchINatJson<{
      total_results?: number;
      results?: RawINatObservation[];
    }>(obsUrl),
    fetchINatJson<{
      total_results?: number;
      results?: Array<{
        count?: number;
        taxon?: {
          id: number;
          name: string;
          preferred_common_name?: string;
          default_photo?: {
            medium_url?: string;
            url?: string;
            attribution?: string;
            license_code?: string | null;
          };
        };
      }>;
    }>(countsUrl),
  ]);

  const observations = (obsData.results ?? [])
    .map(mapRawINatObservation)
    .filter((o) => o.coordinates !== null);

  const species: GenusHKPhotoSpecies[] = (countsData.results ?? [])
    .filter((r) => r.taxon && r.taxon.name)
    .map((r) => {
      const tx = r.taxon!;
      const photoUrl =
        tx.default_photo?.medium_url || tx.default_photo?.url || null;
      return {
        inatTaxonId: tx.id,
        scientificName: tx.name,
        commonName: tx.preferred_common_name || '',
        hkObsCount: r.count ?? 0,
        photoUrl,
        photoAttribution:
          tx.default_photo?.attribution || 'iNaturalist contributor',
        photoLicense: tx.default_photo?.license_code || 'All Rights Reserved',
        inatUrl: `https://www.inaturalist.org/taxa/${tx.id}`,
      };
    });

  const result: INatAreaExploreResult = {
    resolvedTaxonId,
    totalObservations: obsData.total_results ?? observations.length,
    observations,
    totalSpecies: countsData.total_results ?? species.length,
    species,
    inatExploreUrl: `https://www.inaturalist.org/observations?place_id=${INAT_HONG_KONG_PLACE_ID}${geoParam}${taxonParam}${monthParam}&view=species`,
  };
  setCached(cacheKey, result);
  return result;
}
