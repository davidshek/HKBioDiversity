import type {
  BioKingdom,
  GenusHKGalleryResult,
  GenusHKPhotoSpecies,
  INatObservationRecord,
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
  perPage: number = 8
): Promise<{ totalResults: number; observations: INatObservationRecord[] }> {
  const cacheKey = `inat:species-recent:${taxonId}:${perPage}`;
  const cached = getCached<{
    totalResults: number;
    observations: INatObservationRecord[];
  }>(cacheKey);
  if (cached) return cached;

  const url = `${INAT_BASE_URL}/observations?taxon_id=${taxonId}&place_id=${INAT_HONG_KONG_PLACE_ID}&quality_grade=research&photos=true&order=desc&order_by=observed_on&per_page=${perPage}`;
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
  taxonId: number
): Promise<Record<number, number>> {
  const cacheKey = `inat:species-hist:${taxonId}`;
  const cached = getCached<Record<number, number>>(cacheKey);
  if (cached) return cached;

  const url = `${INAT_BASE_URL}/observations/histogram?taxon_id=${taxonId}&place_id=${INAT_HONG_KONG_PLACE_ID}&interval=month_of_year&verifiable=true`;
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
 * Resolves a Genus on iNaturalist (disambiguated by kingdom when homonyms exist)
 * and fetches all species observed in Hong Kong (place_id=7613) with their
 * default reference photos, HK observation counts, and CC attributions.
 */
export async function fetchGenusHKSpeciesGallery(
  genusName: string,
  kingdom?: BioKingdom
): Promise<GenusHKGalleryResult> {
  const cleanGenus = genusName.trim();
  const fallbackUrl = `https://www.inaturalist.org/observations?place_id=${INAT_HONG_KONG_PLACE_ID}&q=${encodeURIComponent(cleanGenus)}`;
  if (!cleanGenus || cleanGenus.startsWith('Unplaced')) {
    return {
      genusName: cleanGenus,
      genusInatTaxonId: null,
      genusInatUrl: fallbackUrl,
      hkTotalSpeciesCount: 0,
      species: [],
    };
  }

  const cacheKey = `inat:genus-hk-gallery:${cleanGenus.toLowerCase()}:${kingdom || 'any'}`;
  const cached = getCached<GenusHKGalleryResult>(cacheKey);
  if (cached) return cached;

  // 1. Resolve genus taxon_id
  const taxonUrl = `${INAT_BASE_URL}/taxa?q=${encodeURIComponent(cleanGenus)}&rank=genus&per_page=10`;
  const taxonData = await fetchINatJson<{
    results?: Array<{
      id: number;
      name: string;
      rank?: string;
      iconic_taxon_name?: string;
    }>;
  }>(taxonUrl);

  const exactGenera = (taxonData.results ?? []).filter(
    (t) =>
      t.rank === 'genus' && t.name.toLowerCase() === cleanGenus.toLowerCase()
  );

  let matchedGenus = exactGenera[0];
  if (exactGenera.length > 1 && kingdom) {
    const allowed = KINGDOM_TO_INAT_ICONIC[kingdom];
    matchedGenus =
      exactGenera.find(
        (t) => t.iconic_taxon_name && allowed.has(t.iconic_taxon_name)
      ) ?? exactGenera[0];
  }

  if (!matchedGenus) {
    const empty: GenusHKGalleryResult = {
      genusName: cleanGenus,
      genusInatTaxonId: null,
      genusInatUrl: fallbackUrl,
      hkTotalSpeciesCount: 0,
      species: [],
    };
    setCached(cacheKey, empty);
    return empty;
  }

  // 2. Fetch all species observed in Hong Kong under this genus taxon_id
  const countsUrl = `${INAT_BASE_URL}/observations/species_counts?place_id=${INAT_HONG_KONG_PLACE_ID}&taxon_id=${matchedGenus.id}&locale=zh-HK&preferred_place_id=${INAT_HONG_KONG_PLACE_ID}&per_page=100`;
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

  const result: GenusHKGalleryResult = {
    genusName: cleanGenus,
    genusInatTaxonId: matchedGenus.id,
    genusInatUrl: `https://www.inaturalist.org/observations?place_id=${INAT_HONG_KONG_PLACE_ID}&taxon_id=${matchedGenus.id}&view=species`,
    hkTotalSpeciesCount: countsData.total_results ?? species.length,
    species,
  };
  setCached(cacheKey, result);
  return result;
}
