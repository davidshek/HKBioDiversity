import type {
  DichotomousKey,
  PersonalTaxonNote,
  PersonalTaxonNotesMap,
  TreeTaxonRank,
} from '../types/biodiversity';

export const TAXON_NOTES_STORAGE_KEY = 'hk_bioatlas_taxon_notes_v1';

const VALID_RANKS = new Set<TreeTaxonRank>([
  'kingdom',
  'phylum',
  'class',
  'order',
  'family',
  'genus',
]);

export function loadPersonalTaxonNotes(): PersonalTaxonNotesMap {
  try {
    const raw = localStorage.getItem(TAXON_NOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as PersonalTaxonNotesMap;
  } catch {
    return {};
  }
}

export function savePersonalTaxonNotes(map: PersonalTaxonNotesMap): void {
  try {
    localStorage.setItem(TAXON_NOTES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function upsertPersonalTaxonNote(
  map: PersonalTaxonNotesMap,
  payload: {
    nodeKey: string;
    rank: TreeTaxonRank;
    scientificName: string;
    zhName: string;
    summary: string;
    diagnosticTraits: string[];
    references: string;
    keys?: DichotomousKey[];
  }
): PersonalTaxonNotesMap {
  const cleanSummary = payload.summary.trim();
  const cleanTraits = payload.diagnosticTraits
    .map((t) => t.trim())
    .filter(Boolean);
  const cleanRefs = payload.references.trim();
  const cleanKeys = (payload.keys ?? map[payload.nodeKey]?.keys ?? []).filter(
    (k) => k.title.trim().length > 0 && k.couplets.length > 0
  );

  if (
    !cleanSummary &&
    cleanTraits.length === 0 &&
    !cleanRefs &&
    cleanKeys.length === 0
  ) {
    const next = { ...map };
    delete next[payload.nodeKey];
    return next;
  }

  return {
    ...map,
    [payload.nodeKey]: {
      nodeKey: payload.nodeKey,
      rank: payload.rank,
      scientificName: payload.scientificName,
      zhName: payload.zhName,
      summary: cleanSummary,
      diagnosticTraits: cleanTraits,
      references: cleanRefs,
      keys: cleanKeys,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function deletePersonalTaxonNote(
  map: PersonalTaxonNotesMap,
  nodeKey: string
): PersonalTaxonNotesMap {
  if (!map[nodeKey]) return map;
  const next = { ...map };
  delete next[nodeKey];
  return next;
}

export function serializeTaxonNotesToJson(map: PersonalTaxonNotesMap): string {
  return JSON.stringify(
    {
      schema: 'hk-bioatlas-taxon-notes-v1',
      exportedAt: new Date().toISOString(),
      notes: map,
    },
    null,
    2
  );
}

export function parseImportedTaxonNotesJson(
  rawJson: string
): PersonalTaxonNotesMap {
  const parsed = JSON.parse(rawJson);
  const candidate =
    parsed &&
    typeof parsed === 'object' &&
    'notes' in parsed &&
    typeof parsed.notes === 'object'
      ? (parsed.notes as Record<string, unknown>)
      : parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : null;

  if (!candidate || Array.isArray(candidate)) {
    throw new Error('JSON 格式不符：找不到分類筆記物件。');
  }

  const out: PersonalTaxonNotesMap = {};
  for (const [k, v] of Object.entries(candidate)) {
    if (!v || typeof v !== 'object') continue;
    const rec = v as Partial<PersonalTaxonNote>;
    if (!rec.rank || !VALID_RANKS.has(rec.rank) || !rec.scientificName) {
      continue;
    }
    out[k] = {
      nodeKey: rec.nodeKey || k,
      rank: rec.rank,
      scientificName: String(rec.scientificName),
      zhName: String(rec.zhName || ''),
      summary: String(rec.summary || ''),
      diagnosticTraits: Array.isArray(rec.diagnosticTraits)
        ? rec.diagnosticTraits.map(String).filter(Boolean)
        : [],
      references: String(rec.references || ''),
      keys: Array.isArray(rec.keys) ? rec.keys : [],
      updatedAt: String(rec.updatedAt || new Date().toISOString()),
    };
  }
  return out;
}

export function mergePersonalTaxonNotes(
  current: PersonalTaxonNotesMap,
  imported: PersonalTaxonNotesMap
): PersonalTaxonNotesMap {
  const merged: PersonalTaxonNotesMap = { ...current };
  for (const [k, imp] of Object.entries(imported)) {
    const existing = merged[k];
    if (!existing || imp.updatedAt >= existing.updatedAt) {
      merged[k] = imp;
    }
  }
  return merged;
}

export function serializeTaxonNotesToMarkdown(
  map: PersonalTaxonNotesMap
): string {
  const entries = Object.values(map).sort((a, b) =>
    a.nodeKey.localeCompare(b.nodeKey)
  );
  const lines: string[] = [
    '# 香港生態誌 — 生命樹分類筆記與檢索表',
    '',
    `匯出日期：${new Date().toISOString().slice(0, 10)} · 共 ${entries.length} 個分類節點`,
    '',
  ];

  for (const item of entries) {
    lines.push(
      `## ${item.zhName ? `${item.zhName} ` : ''}${item.scientificName} (${item.rank})`
    );
    lines.push('');
    if (item.summary) {
      lines.push(item.summary);
      lines.push('');
    }
    if (item.diagnosticTraits.length > 0) {
      lines.push('### 關鍵形態與辨識要點');
      for (const t of item.diagnosticTraits) {
        lines.push(`- ${t}`);
      }
      lines.push('');
    }
    if (item.keys && item.keys.length > 0) {
      for (const key of item.keys) {
        lines.push(`### 檢索表：${key.title}`);
        if (key.source) lines.push(`出處：${key.source}`);
        for (const c of key.couplets) {
          const aDest = c.leadA.resultTaxon
            ? ` → **${c.leadA.resultTaxon}**`
            : c.leadA.nextCouplet
              ? ` → 轉至第 ${c.leadA.nextCouplet} 條`
              : '';
          const bDest = c.leadB.resultTaxon
            ? ` → **${c.leadB.resultTaxon}**`
            : c.leadB.nextCouplet
              ? ` → 轉至第 ${c.leadB.nextCouplet} 條`
              : '';
          lines.push(`- ${c.number}a. ${c.leadA.description}${aDest}`);
          lines.push(`- ${c.number}b. ${c.leadB.description}${bDest}`);
        }
        lines.push('');
      }
    }
    if (item.references) {
      lines.push(`參考出處：${item.references}`);
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
