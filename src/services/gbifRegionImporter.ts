import type {
  BioKingdom,
  OfficialChecklistSpecies,
} from '../types/biodiversity';
import { extractGenusName } from './officialChecklist';
import {
  lookupCountryMeta,
  type CustomGbifRegionBatch,
} from './regionRegistry';

const GBIF_API_BASE = 'https://api.gbif.org/v1';
const INAT_API_BASE = 'https://api.inaturalist.org/v1';

const KINGDOM_MAP: Record<string, { code: BioKingdom; zh: string }> = {
  Animalia: { code: 'Animalia', zh: '動物界' },
  Plantae: { code: 'Plantae', zh: '植物界' },
  Fungi: { code: 'Fungi', zh: '真菌界' },
  Chromista: { code: 'Algae', zh: '海藻' },
};

export interface GbifMatchedTaxon {
  usageKey: number;
  scientificName: string;
  canonicalName: string;
  rank: string;
  kingdom?: string;
  phylum?: string;
  className?: string;
  order?: string;
  family?: string;
  genus?: string;
}

/**
 * Matches a Class, Order, Family, or Genus name against the GBIF Backbone Taxonomy.
 */
export async function matchGbifTaxon(
  name: string,
  rank?: 'CLASS' | 'ORDER' | 'FAMILY' | 'GENUS'
): Promise<GbifMatchedTaxon | null> {
  const clean = name.trim();
  if (!clean) return null;
  const rankParam = rank ? `&rank=${rank}` : '';
  const url = `${GBIF_API_BASE}/species/match?name=${encodeURIComponent(clean)}${rankParam}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`GBIF 分類比對失敗（HTTP ${res.status}）`);
  }
  const data = (await res.json()) as {
    matchType?: string;
    usageKey?: number;
    scientificName?: string;
    canonicalName?: string;
    rank?: string;
    kingdom?: string;
    phylum?: string;
    class?: string;
    order?: string;
    family?: string;
    genus?: string;
  };
  if (!data.usageKey || data.matchType === 'NONE') return null;
  return {
    usageKey: data.usageKey,
    scientificName: data.scientificName || clean,
    canonicalName: data.canonicalName || clean,
    rank: data.rank || rank || 'TAXON',
    kingdom: data.kingdom,
    phylum: data.phylum,
    className: data.class,
    order: data.order,
    family: data.family,
    genus: data.genus,
  };
}

async function resolveINatCountryPlaceId(
  countryEn: string
): Promise<number | null> {
  if (!countryEn.trim()) return null;
  try {
    const res = await fetch(
      `${INAT_API_BASE}/places/autocomplete?q=${encodeURIComponent(countryEn.trim())}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{ id: number; name?: string; admin_level?: number | null }>;
    };
    const exactCountry = (data.results ?? []).find(
      (p) =>
        p.admin_level === 0 &&
        p.name?.toLowerCase() === countryEn.trim().toLowerCase()
    );
    return exactCountry?.id ?? (data.results ?? []).find((p) => p.admin_level === 0)?.id ?? null;
  } catch {
    return null;
  }
}

interface RawGbifSpeciesDetail {
  key: number;
  scientificName?: string;
  canonicalName?: string;
  authorship?: string;
  vernacularName?: string;
  kingdom?: string;
  phylum?: string;
  class?: string;
  order?: string;
  family?: string;
  genus?: string;
}

/**
 * Imports a real, verified country + taxonomic clade (Class/Order/Family/Genus) species
 * list directly from public GBIF Occurrence Species Facets + GBIF Backbone Species API,
 * formatted identically to HK BioAtlas `OfficialChecklistSpecies` so it plugs straight into
 * the phylogenetic Tree of Life, Species Guide, and Species Detail Modal.
 */
export async function importGbifCountryTaxonChecklist(params: {
  countryCode: string;
  taxonName: string;
  rank?: 'CLASS' | 'ORDER' | 'FAMILY' | 'GENUS';
  maxSpecies?: number;
  onProgress?: (msg: string) => void;
}): Promise<CustomGbifRegionBatch> {
  const countryCode = params.countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    throw new Error('請輸入有效嘅 2 碼 ISO 國家代碼（例如 JP、TW、MY、TH、VN）');
  }
  const maxSpecies = Math.min(500, Math.max(20, params.maxSpecies ?? 200));

  params.onProgress?.(`正在透過 GBIF Backbone 核對分類「${params.taxonName}」…`);
  const matched = await matchGbifTaxon(params.taxonName, params.rank);
  if (!matched) {
    throw new Error(
      `GBIF Backbone 未能識別分類「${params.taxonName}」，請檢查拉丁名拼寫（例如 Odonata、Papilionidae、Aves）。`
    );
  }

  params.onProgress?.(
    `正在查詢 GBIF ${countryCode} 境內 ${matched.canonicalName}（Key #${matched.usageKey}）物種清單…`
  );
  const facetUrl =
    `${GBIF_API_BASE}/occurrence/search` +
    `?country=${encodeURIComponent(countryCode)}` +
    `&taxonKey=${matched.usageKey}` +
    `&facet=speciesKey&facetLimit=${maxSpecies}&limit=0`;
  const facetRes = await fetch(facetUrl, {
    headers: { Accept: 'application/json' },
  });
  if (!facetRes.ok) {
    throw new Error(`GBIF 出現紀錄查詢失敗（HTTP ${facetRes.status}）`);
  }
  const facetJson = (await facetRes.json()) as {
    count?: number;
    facets?: Array<{
      field?: string;
      counts?: Array<{ name: string; count: number }>;
    }>;
  };
  const totalOccurrences = Number(facetJson.count || 0);
  const counts = facetJson.facets?.[0]?.counts ?? [];
  if (counts.length === 0) {
    throw new Error(
      `GBIF 在 ${countryCode} 未找到 ${matched.canonicalName} 的物種出現紀錄。`
    );
  }

  const countryMeta = lookupCountryMeta(countryCode);
  const resolvedPlaceId =
    countryMeta.inatPlaceId ?? (await resolveINatCountryPlaceId(countryMeta.enName));

  // Fetch canonical species taxonomy details in polite batches of 8
  const species: OfficialChecklistSpecies[] = [];
  const batchSize = 8;
  for (let i = 0; i < counts.length; i += batchSize) {
    const chunk = counts.slice(i, i + batchSize);
    params.onProgress?.(
      `正在匯入 GBIF 物種分類樹資料（${Math.min(i + chunk.length, counts.length)} / ${counts.length} 種）…`
    );
    const settled = await Promise.allSettled(
      chunk.map(async (item) => {
        const spRes = await fetch(`${GBIF_API_BASE}/species/${item.name}`, {
          headers: { Accept: 'application/json' },
        });
        if (!spRes.ok) return null;
        const sp = (await spRes.json()) as RawGbifSpeciesDetail;
        if (!sp.canonicalName) return null;
        const km = KINGDOM_MAP[sp.kingdom || ''] || {
          code: 'Animalia' as BioKingdom,
          zh: '動物界',
        };
        const sciName = sp.canonicalName.trim();
        const genus = sp.genus || extractGenusName(sciName);
        return {
          id: `gbif-${countryCode.toLowerCase()}-${sp.key}`,
          scientificName: sciName,
          authority: sp.authorship || undefined,
          zhName: '',
          enName: sp.vernacularName || '',
          kingdom: km.code,
          kingdomZh: km.zh,
          phylum: sp.phylum || matched.phylum || '',
          phylumZh: '',
          className: sp.class || matched.className || '',
          classZh: '',
          order: sp.order || matched.order || '',
          orderZh: '',
          family: sp.family || matched.family || '',
          familyZh: '',
          genus,
          genusZh: '',
          checklistEn: `GBIF ${countryCode} · ${matched.canonicalName}`,
          checklistZh: `GBIF ${countryMeta.zhName} · ${matched.canonicalName}`,
          sourceKind: 'gbif_country' as const,
          regionCode: countryCode,
          gbifTaxonKey: sp.key,
          gbifOccurrenceCount: item.count,
        } satisfies OfficialChecklistSpecies;
      })
    );
    for (const s of settled) {
      if (s.status === 'fulfilled' && s.value) {
        species.push(s.value);
      }
    }
  }

  return {
    id: `gbif-${countryCode}-${matched.usageKey}`,
    countryCode,
    countryZh: countryMeta.zhName,
    countryEn: countryMeta.enName,
    inatPlaceId: resolvedPlaceId,
    taxonQuery: matched.canonicalName,
    taxonRank: matched.rank,
    gbifTaxonKey: matched.usageKey,
    importedAt: new Date().toISOString(),
    totalOccurrences,
    species,
  };
}
