import {
  BUILTIN_BIO_GLOSSARY,
  type BioGlossaryCategory,
  type BioGlossaryTerm,
} from '../data/bioGlossary';
import type { SpiderBooksIndexBundle } from '../types/biodiversity';

export const CUSTOM_GLOSSARY_STORAGE_KEY = 'hk_bioatlas_custom_glossary_v1';

export interface GlossaryExportPayload {
  schema: 'hk-bioatlas-glossary-v1';
  exportedAt: string;
  count: number;
  terms: BioGlossaryTerm[];
}

export function loadCustomGlossaryTerms(): BioGlossaryTerm[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_GLOSSARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (t): t is BioGlossaryTerm =>
          Boolean(t) &&
          typeof t.id === 'string' &&
          (typeof t.en === 'string' || typeof t.zh === 'string')
      )
      .map((t) => ({
        ...t,
        en: String(t.en || '').trim(),
        zh: String(t.zh || '').trim(),
        definitionZh: String(t.definitionZh || '').trim(),
        source: String(t.source || '自訂詞條').trim(),
        category: (
          ['birds', 'odonata', 'butterflies', 'spiders', 'reptiles', 'general'].includes(t.category)
            ? t.category
            : 'general'
        ) as BioGlossaryCategory,
        isCustom: true,
      }));
  } catch {
    return [];
  }
}

export function saveCustomGlossaryTerms(terms: BioGlossaryTerm[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CUSTOM_GLOSSARY_STORAGE_KEY, JSON.stringify(terms));
  } catch {
    // quota / privacy mode fallback
  }
}

export function addCustomGlossaryTerm(input: {
  en: string;
  zh: string;
  abbr?: string;
  category: BioGlossaryCategory;
  partGroup?: string;
  definitionZh: string;
  source: string;
}): BioGlossaryTerm[] {
  const existing = loadCustomGlossaryTerms();
  const entry: BioGlossaryTerm = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    en: input.en.trim(),
    zh: input.zh.trim(),
    abbr: input.abbr?.trim() || undefined,
    category: input.category,
    partGroup: input.partGroup?.trim() || undefined,
    definitionZh: input.definitionZh.trim(),
    source: input.source.trim() || '個人野外筆記自訂',
    isCustom: true,
  };
  const next = [entry, ...existing];
  saveCustomGlossaryTerms(next);
  return next;
}

export function removeCustomGlossaryTerm(id: string): BioGlossaryTerm[] {
  const next = loadCustomGlossaryTerms().filter((t) => t.id !== id);
  saveCustomGlossaryTerms(next);
  return next;
}

export function buildGlossaryExportJson(terms: BioGlossaryTerm[]): string {
  const payload: GlossaryExportPayload = {
    schema: 'hk-bioatlas-glossary-v1',
    exportedAt: new Date().toISOString(),
    count: terms.length,
    terms,
  };
  return JSON.stringify(payload, null, 2);
}

export function importAndMergeCustomGlossaryJson(rawJson: string): {
  terms: BioGlossaryTerm[];
  added: number;
  skipped: number;
} {
  const parsed = JSON.parse(rawJson);
  const incomingRaw: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.terms)
      ? parsed.terms
      : [];

  const existing = loadCustomGlossaryTerms();
  const existingKeys = new Set(
    existing.map((t) => `${t.en.toLowerCase()}||${t.zh.toLowerCase()}`)
  );

  let added = 0;
  let skipped = 0;
  const merged = [...existing];

  for (const item of incomingRaw) {
    if (!item || typeof item !== 'object') {
      skipped++;
      continue;
    }
    const obj = item as Record<string, unknown>;
    const en = String(obj.en || '').trim();
    const zh = String(obj.zh || '').trim();
    if (!en && !zh) {
      skipped++;
      continue;
    }
    const key = `${en.toLowerCase()}||${zh.toLowerCase()}`;
    if (existingKeys.has(key)) {
      skipped++;
      continue;
    }
    existingKeys.add(key);
    const cat = String(obj.category || 'general');
    merged.unshift({
      id:
        typeof obj.id === 'string' && obj.id.startsWith('custom-')
          ? obj.id
          : `custom-imp-${Date.now()}-${added}`,
      en,
      zh,
      abbr: typeof obj.abbr === 'string' && obj.abbr.trim() ? obj.abbr.trim() : undefined,
      category: (
        ['birds', 'odonata', 'butterflies', 'spiders', 'reptiles', 'general'].includes(cat)
          ? cat
          : 'general'
      ) as BioGlossaryCategory,
      partGroup:
        typeof obj.partGroup === 'string' && obj.partGroup.trim()
          ? obj.partGroup.trim()
          : undefined,
      definitionZh: String(obj.definitionZh || obj.definitionEn || '').trim(),
      definitionEn:
        typeof obj.definitionEn === 'string' && obj.definitionEn.trim()
          ? obj.definitionEn.trim()
          : undefined,
      source: String(obj.source || '匯入自訂詞條').trim(),
      isCustom: true,
    });
    added++;
  }

  saveCustomGlossaryTerms(merged);
  return { terms: merged, added, skipped };
}

/**
 * Converts the 181 authoritative glossary terms from `Spider Families of the World (2006)`
 * into BioGlossaryTerm entries so the user can search them seamlessly alongside CN/EN terms.
 */
export function buildSpiderBookGlossaryTerms(
  spiderBundle: SpiderBooksIndexBundle | null
): BioGlossaryTerm[] {
  if (!spiderBundle?.glossary || spiderBundle.glossary.length === 0) return [];
  const builtinEnSet = new Set(
    BUILTIN_BIO_GLOSSARY.map((t) => t.en.toLowerCase().split(/[(\/]/)[0].trim())
  );
  const out: BioGlossaryTerm[] = [];
  for (let i = 0; i < spiderBundle.glossary.length; i++) {
    const g = spiderBundle.glossary[i];
    const termClean = String(g.term || '').trim();
    const defClean = String(g.definition || '').trim();
    if (!termClean || !defClean) continue;
    if (builtinEnSet.has(termClean.toLowerCase())) continue;
    out.push({
      id: `sfow-gloss-${i + 1}`,
      en: termClean,
      zh: '',
      category: 'spiders',
      partGroup: 'Spider Families of the World 原著詞彙',
      definitionZh: defClean,
      definitionEn: defClean,
      source: 'Spider Families of the World (Jocqué & Dippenaar-Schoeman, 2006)',
    });
  }
  return out;
}

export function searchBioGlossary(
  allTerms: BioGlossaryTerm[],
  query: string,
  category: BioGlossaryCategory | 'all' = 'all'
): BioGlossaryTerm[] {
  const q = query.trim().toLowerCase();
  return allTerms.filter((t) => {
    if (category !== 'all' && t.category !== category) return false;
    if (!q) return true;
    const hay = [
      t.en,
      t.zh,
      t.abbr || '',
      t.partGroup || '',
      t.definitionZh,
      t.definitionEn || '',
      t.source,
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}
