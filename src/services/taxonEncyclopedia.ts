import type { TaxonAuthoritativeSummary } from '../types/biodiversity';
import { enqueuePoliteRequest, getCached, setCached } from './cache';

interface WikiApiPage {
  pageid?: number;
  title?: string;
  missing?: boolean;
  extract?: string;
  fullurl?: string;
  thumbnail?: {
    source?: string;
  };
}

interface WikiApiResponse {
  query?: {
    pages?: WikiApiPage[];
  };
}

async function queryWikipediaSummary(
  lang: 'zh' | 'en',
  title: string
): Promise<TaxonAuthoritativeSummary | null> {
  const cleanTitle = title.trim();
  if (!cleanTitle || cleanTitle.startsWith('Unplaced') || cleanTitle.startsWith('Group ')) {
    return null;
  }

  const variantParam = lang === 'zh' ? '&variant=zh-hk' : '';
  const url =
    `https://${lang}.wikipedia.org/w/api.php` +
    `?action=query&format=json&formatversion=2&origin=*` +
    `&prop=extracts|pageimages|info&inprop=url&exintro=1&explaintext=1&exchars=560` +
    `&pithumbsize=480&redirects=1${variantParam}&titles=${encodeURIComponent(cleanTitle)}`;

  const data = await enqueuePoliteRequest(`wiki-${lang}`, 200, async () => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Wikipedia API (${lang}) 回應錯誤 (${res.status})`);
    }
    return (await res.json()) as WikiApiResponse;
  });

  const page = data.query?.pages?.[0];
  if (!page || page.missing || !page.extract || !page.extract.trim()) {
    return null;
  }

  // Skip disambiguation pages that carry no biological description
  const lowerExtract = page.extract.toLowerCase();
  if (
    lowerExtract.includes('may refer to:') ||
    page.extract.includes('可以指：') ||
    page.extract.includes('消歧義')
  ) {
    return null;
  }

  const pageUrl =
    lang === 'zh' && page.fullurl
      ? page.fullurl.replace('zh.wikipedia.org/wiki/', 'zh.wikipedia.org/zh-hk/')
      : page.fullurl ||
        `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title || cleanTitle)}`;

  return {
    title: page.title || cleanTitle,
    extract: page.extract.trim(),
    url: pageUrl,
    thumbnailUrl: page.thumbnail?.source,
    sourceLabel: lang === 'zh' ? '中文維基百科 (zh-HK)' : 'English Wikipedia',
    language: lang === 'zh' ? 'zh-HK' : 'en',
  };
}

/**
 * Fetches a verifiable authoritative taxonomic summary from Wikipedia
 * (zh.wikipedia.org with variant=zh-hk first, falling back to en.wikipedia.org).
 * Never fabricates descriptions: returns null if no article exists.
 */
export async function fetchTaxonAuthoritativeSummary(
  scientificName: string,
  zhName?: string
): Promise<TaxonAuthoritativeSummary | null> {
  const sci = scientificName.trim();
  const zh = (zhName || '').trim();
  if (!sci || sci.startsWith('Unplaced') || sci.startsWith('Group ')) {
    return null;
  }

  const cacheKey = `wiki:taxon-summary:${sci.toLowerCase()}|${zh}`;
  const cached = getCached<TaxonAuthoritativeSummary | { none: true }>(cacheKey);
  if (cached) {
    return 'none' in cached ? null : cached;
  }

  // 1. Try zh.wikipedia.org by Latin scientific name first (most unambiguous)
  let summary = await queryWikipediaSummary('zh', sci).catch(() => null);

  // 2. If not found and we have a Chinese taxon name (e.g. 節肢動物門 / 鳥綱), try Chinese title
  if (!summary && zh && zh.length >= 2) {
    summary = await queryWikipediaSummary('zh', zh).catch(() => null);
  }

  // 3. Fallback to English Wikipedia by Latin scientific name
  if (!summary) {
    summary = await queryWikipediaSummary('en', sci).catch(() => null);
  }

  setCached(cacheKey, summary ?? { none: true });
  return summary;
}
