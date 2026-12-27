import type {
  AnimalSoundRecording,
  BioKingdom,
  TaxonGroup,
} from '../types/biodiversity';
import { enqueuePoliteRequest, getCached, setCached } from './cache';
import { INAT_HONG_KONG_PLACE_ID } from './inaturalist';

export const XC_API_KEY_STORAGE_KEY = 'hk_bioatlas_xc_api_key_v1';

const XC_API_V3_BASE = 'https://xeno-canto.org/api/3/recordings';
const INAT_API_BASE = 'https://api.inaturalist.org/v1';

export function loadXenoCantoApiKey(): string {
  try {
    return (localStorage.getItem(XC_API_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveXenoCantoApiKey(apiKey: string): void {
  const clean = apiKey.trim();
  try {
    if (!clean) {
      localStorage.removeItem(XC_API_KEY_STORAGE_KEY);
    } else {
      localStorage.setItem(XC_API_KEY_STORAGE_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearXenoCantoApiKey(): void {
  try {
    localStorage.removeItem(XC_API_KEY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getXenoCantoSpeciesExploreUrl(scientificName: string): string {
  const binomial = toBinomial(scientificName);
  return `https://xeno-canto.org/explore?query=${encodeURIComponent(binomial)}`;
}

export function toBinomial(scientificName: string): string {
  const parts = scientificName
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .trim()
    .split(/\s+/);
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : scientificName.trim();
}

/**
 * Returns true ONLY for vocal animal groups where bioacoustic recordings are
 * scientifically relevant (Birds, Amphibians, Orthoptera, Cicadidae, Mammals incl. Bats),
 * avoiding wasted requests or empty audio panels on plants, fungi, spiders, corals, dragonflies, etc.
 */
export function isVocalSpeciesTaxon(tax: {
  kingdom?: BioKingdom;
  className?: string;
  order?: string;
  family?: string;
  taxonGroup?: TaxonGroup;
}): boolean {
  if (tax.kingdom && tax.kingdom !== 'Animalia') return false;

  const cls = (tax.className || '').trim().toLowerCase();
  const ord = (tax.order || '').trim().toLowerCase();
  const fam = (tax.family || '').trim().toLowerCase();

  if (cls === 'aves' || tax.taxonGroup === 'birds') return true;
  if (cls === 'amphibia' || tax.taxonGroup === 'amphibians') return true;
  if (cls === 'mammalia' || tax.taxonGroup === 'mammals') return true;
  if (ord === 'orthoptera') return true;
  if (fam === 'cicadidae') return true;

  return false;
}

function ensureHttpsUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://')) return `https://${trimmed.slice(7)}`;
  return trimmed;
}

interface RawXCRecording {
  id?: string | number;
  gen?: string;
  sp?: string;
  en?: string;
  rec?: string;
  cnt?: string;
  loc?: string;
  type?: string;
  q?: string;
  length?: string;
  date?: string;
  file?: string;
  url?: string;
  lic?: string;
  rmk?: string;
  sono?: {
    small?: string;
    med?: string;
    large?: string;
  };
}

interface RawXCResponse {
  numRecordings?: string | number;
  recordings?: RawXCRecording[];
  error?: string;
  message?: string;
}

function qualityRank(q?: string): number {
  const code = (q || '').trim().toUpperCase();
  if (code === 'A') return 5;
  if (code === 'B') return 4;
  if (code === 'C') return 3;
  if (code === 'D') return 2;
  if (code === 'E') return 1;
  return 0;
}

function regionPriority(cnt?: string, loc?: string): number {
  const hay = `${cnt || ''} ${loc || ''}`.toLowerCase();
  if (hay.includes('hong kong')) return 3;
  if (
    hay.includes('guangdong') ||
    hay.includes('macau') ||
    hay.includes('macao') ||
    hay.includes('taiwan') ||
    hay.includes('china')
  ) {
    return 2;
  }
  return 1;
}

function formatXCLicense(lic?: string): string {
  if (!lic) return 'Xeno-canto CC';
  const match = lic.match(/licenses\/([^/]+\/[^/]+)/i);
  if (match) return `CC ${match[1].toUpperCase()}`;
  return lic;
}

export async function fetchXenoCantoRecordings(
  scientificName: string,
  apiKey: string,
  limit = 6
): Promise<AnimalSoundRecording[]> {
  const cleanKey = apiKey.trim();
  const binomial = toBinomial(scientificName);
  if (!cleanKey || !binomial) return [];

  const cacheKey = `xc:v3:${binomial.toLowerCase()}:${limit}:${cleanKey.slice(-4)}`;
  const cached = getCached<AnimalSoundRecording[]>(cacheKey);
  if (cached) return cached;

  const query = `sp:"${binomial}"`;
  const url = `${XC_API_V3_BASE}?query=${encodeURIComponent(query)}&key=${encodeURIComponent(cleanKey)}&per_page=50`;

  const data = await enqueuePoliteRequest('xeno-canto', 450, async () => {
    const res = await fetch(url);
    const json = (await res.json().catch(() => ({}))) as RawXCResponse;
    if (!res.ok || json.error) {
      throw new Error(
        json.message || `Xeno-canto API v3 回應錯誤 (${res.status})`
      );
    }
    return json;
  });

  const rawList = Array.isArray(data.recordings) ? data.recordings : [];
  const valid = rawList
    .filter((r) => Boolean(ensureHttpsUrl(r.file)))
    .sort((a, b) => {
      const regDiff = regionPriority(b.cnt, b.loc) - regionPriority(a.cnt, a.loc);
      if (regDiff !== 0) return regDiff;
      return qualityRank(b.q) - qualityRank(a.q);
    })
    .slice(0, limit);

  const mapped: AnimalSoundRecording[] = valid.map((r) => {
    const loc = [r.loc, r.cnt].filter(Boolean).join(', ') || 'Xeno-canto';
    const isHK = `${r.cnt || ''} ${r.loc || ''}`
      .toLowerCase()
      .includes('hong kong');
    const sono = ensureHttpsUrl(r.sono?.med || r.sono?.small);
    return {
      id: `xc-${r.id}`,
      source: 'xeno-canto',
      audioUrl: ensureHttpsUrl(r.file),
      sonogramUrl: sono || undefined,
      pageUrl: ensureHttpsUrl(r.url) || `https://xeno-canto.org/${r.id}`,
      recordist: r.rec || 'Xeno-canto recordist',
      license: formatXCLicense(r.lic),
      location: loc,
      country: r.cnt || undefined,
      isHongKong: isHK,
      date: r.date || '未知日期',
      callType: r.type || undefined,
      quality: r.q && r.q !== 'no score' ? r.q : undefined,
      length: r.length || undefined,
      remarks: r.rmk || undefined,
    };
  });

  setCached(cacheKey, mapped);
  return mapped;
}

interface RawINatSoundObs {
  id: number;
  observed_on?: string;
  place_guess?: string;
  place_ids?: number[];
  uri?: string;
  user?: {
    name?: string;
    login?: string;
  };
  sounds?: Array<{
    id: number;
    file_url?: string | null;
    attribution?: string | null;
    license_code?: string | null;
    hidden?: boolean;
  }>;
}

function mapINatSoundObservations(
  obsList: RawINatSoundObs[],
  forceHK: boolean
): AnimalSoundRecording[] {
  const out: AnimalSoundRecording[] = [];
  for (const obs of obsList) {
    const sounds = Array.isArray(obs.sounds) ? obs.sounds : [];
    const usable = sounds.find(
      (s) => !s.hidden && Boolean(ensureHttpsUrl(s.file_url))
    );
    if (!usable) continue;
    const isHK =
      forceHK ||
      (Array.isArray(obs.place_ids) &&
        obs.place_ids.includes(INAT_HONG_KONG_PLACE_ID)) ||
      (obs.place_guess || '').toLowerCase().includes('hong kong');

    out.push({
      id: `inat-snd-${usable.id}`,
      source: 'inaturalist',
      audioUrl: ensureHttpsUrl(usable.file_url),
      pageUrl: obs.uri || `https://www.inaturalist.org/observations/${obs.id}`,
      recordist:
        usable.attribution ||
        obs.user?.name ||
        obs.user?.login ||
        'iNaturalist 觀察者',
      license: usable.license_code
        ? usable.license_code.toUpperCase()
        : 'All Rights Reserved',
      location: obs.place_guess || (isHK ? '香港' : '全球研究級紀錄'),
      isHongKong: isHK,
      date: obs.observed_on || '未知日期',
    });
  }
  return out;
}

export async function fetchINatSoundRecordings(
  taxonId: number,
  limit = 5
): Promise<AnimalSoundRecording[]> {
  if (!taxonId) return [];
  const cacheKey = `inat:sounds:${taxonId}:${limit}`;
  const cached = getCached<AnimalSoundRecording[]>(cacheKey);
  if (cached) return cached;

  const hkUrl = `${INAT_API_BASE}/observations?taxon_id=${taxonId}&place_id=${INAT_HONG_KONG_PLACE_ID}&sounds=true&quality_grade=research&order=desc&order_by=observed_on&per_page=${limit}`;
  const hkData = await enqueuePoliteRequest('inaturalist', 350, async () => {
    const res = await fetch(hkUrl);
    if (!res.ok) throw new Error(`iNaturalist 錄音載入失敗 (${res.status})`);
    return (await res.json()) as { results?: RawINatSoundObs[] };
  });

  const hkSounds = mapINatSoundObservations(hkData.results || [], true);
  let merged = [...hkSounds];

  // Fallback to global research-grade sounds if HK has fewer than 2 recordings
  if (merged.length < Math.min(2, limit)) {
    const globalUrl = `${INAT_API_BASE}/observations?taxon_id=${taxonId}&sounds=true&quality_grade=research&order=desc&order_by=votes&per_page=${limit}`;
    try {
      const globalData = await enqueuePoliteRequest(
        'inaturalist',
        350,
        async () => {
          const res = await fetch(globalUrl);
          if (!res.ok) return { results: [] as RawINatSoundObs[] };
          return (await res.json()) as { results?: RawINatSoundObs[] };
        }
      );
      const seen = new Set(merged.map((s) => s.id));
      for (const rec of mapINatSoundObservations(
        globalData.results || [],
        false
      )) {
        if (!seen.has(rec.id)) {
          seen.add(rec.id);
          merged.push(rec);
        }
        if (merged.length >= limit) break;
      }
    } catch {
      // Keep HK results cleanly if global fallback fails
    }
  }

  merged = merged.slice(0, limit);
  setCached(cacheKey, merged);
  return merged;
}

export interface DualSoundFetchResult {
  recordings: AnimalSoundRecording[];
  xcStatus: 'loaded' | 'no_key' | 'error';
  xcError?: string;
  inatError?: string;
}

export async function fetchAnimalSoundsForSpecies(params: {
  scientificName: string;
  inatTaxonId?: number | null;
  xcApiKey?: string;
  maxPerSource?: number;
}): Promise<DualSoundFetchResult> {
  const maxPerSource = params.maxPerSource ?? 4;
  const xcKey = (params.xcApiKey ?? loadXenoCantoApiKey()).trim();

  const inatTask = params.inatTaxonId
    ? fetchINatSoundRecordings(params.inatTaxonId, maxPerSource)
    : Promise.resolve([] as AnimalSoundRecording[]);

  const xcTask = xcKey
    ? fetchXenoCantoRecordings(params.scientificName, xcKey, maxPerSource)
    : Promise.resolve(null);

  const [inatRes, xcRes] = await Promise.allSettled([inatTask, xcTask]);

  const recordings: AnimalSoundRecording[] = [];
  let xcStatus: DualSoundFetchResult['xcStatus'] = xcKey ? 'loaded' : 'no_key';
  let xcError: string | undefined;
  let inatError: string | undefined;

  if (xcRes.status === 'fulfilled' && Array.isArray(xcRes.value)) {
    recordings.push(...xcRes.value);
  } else if (xcRes.status === 'rejected') {
    xcStatus = 'error';
    xcError =
      xcRes.reason instanceof Error
        ? xcRes.reason.message
        : 'Xeno-canto API v3 載入失敗';
  }

  if (inatRes.status === 'fulfilled') {
    recordings.push(...inatRes.value);
  } else {
    inatError =
      inatRes.reason instanceof Error
        ? inatRes.reason.message
        : 'iNaturalist 錄音載入失敗';
  }

  // Sort Hong Kong recordings first while preserving source quality ranking
  recordings.sort((a, b) => Number(b.isHongKong) - Number(a.isHongKong));

  return { recordings, xcStatus, xcError, inatError };
}
