import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearUnpinnedRecentSpecies,
  enrichRecentSpeciesMeta,
  loadRecentSpecies,
  MAX_UNPINNED_RECENT_SPECIES,
  recordRecentSpecies,
  removeRecentSpecies,
  saveRecentSpecies,
  togglePinRecentSpecies,
} from '../recentSpeciesStorage';
import type { OfficialChecklistSpecies } from '../../types/biodiversity';

function makeOfficial(i: number, overrides?: Partial<OfficialChecklistSpecies>): OfficialChecklistSpecies {
  return {
    id: `sp-${i}`,
    scientificName: `Genus species${i}`,
    enName: `Species ${i}`,
    zhName: `測試物種${i}`,
    phylum: 'Arthropoda',
    phylumZh: '節肢動物門',
    className: 'Insecta',
    classZh: '昆蟲綱',
    order: 'Lepidoptera',
    orderZh: '鱗翅目',
    family: 'Papilionidae',
    familyZh: '鳳蝶科',
    genus: 'Genus',
    genusZh: '測試屬',
    sourceKind: 'afcd_csv',
    ...overrides,
  };
}

describe('recentSpeciesStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('dedups by scientific name, bumps viewCount, enriches twName, and enforces 60 unpinned cap while keeping pinned items', () => {
    let list = recordRecentSpecies([], {
      official: makeOfficial(1, { scientificName: 'Papilio polytes', zhName: '玉帶鳳蝶' }),
    });
    expect(list).toHaveLength(1);
    expect(list[0].taxonCategory).toBe('lepidoptera');
    expect(list[0].viewCount).toBe(1);

    // Pin item 1 and re-view it
    list = togglePinRecentSpecies(list, list[0].key);
    list = recordRecentSpecies(list, {
      official: makeOfficial(1, { scientificName: 'Papilio polytes', zhName: '玉帶鳳蝶' }),
    });
    expect(list[0].viewCount).toBe(2);
    expect(list[0].pinned).toBe(true);

    // Enrich Taiwan name & thumbnail
    list = enrichRecentSpeciesMeta(list, 'Papilio polytes', {
      twName: '玉帶鳳蝶(台)',
      thumbnailUrl: 'https://example.org/p.jpg',
    });
    expect(list[0].twName).toBe('玉帶鳳蝶(台)');
    expect(list[0].thumbnailUrl).toBe('https://example.org/p.jpg');

    // Add 65 unpinned species
    for (let i = 2; i <= 66; i++) {
      list = recordRecentSpecies(list, { official: makeOfficial(i) });
    }
    const unpinned = list.filter((r) => !r.pinned);
    const pinned = list.filter((r) => r.pinned);
    expect(unpinned.length).toBe(MAX_UNPINNED_RECENT_SPECIES);
    expect(pinned.length).toBe(1);
    expect(pinned[0].scientificName).toBe('Papilio polytes');

    saveRecentSpecies(list);
    expect(loadRecentSpecies()).toHaveLength(MAX_UNPINNED_RECENT_SPECIES + 1);

    const onlyPinned = clearUnpinnedRecentSpecies(list);
    expect(onlyPinned).toHaveLength(1);
    expect(removeRecentSpecies(onlyPinned, onlyPinned[0].key)).toHaveLength(0);
  });
});
