import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildTripExportFilename,
  createFieldTrip,
  findTripIdCollisions,
  loadFieldTrips,
  mergeImportedTrips,
  parseImportedTripCsv,
  parseImportedTripsJson,
  removeTripSpeciesEntry,
  saveFieldTrips,
  serializeSingleTripToJson,
  serializeTripToCsv,
  serializeTripToPlainText,
  updateTripSpeciesEntry,
  upsertTripSpeciesEntry,
} from '../fieldTripStorage';

describe('fieldTripStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('creates trips, upserts species without duplicates, and persists to localStorage', () => {
    const trip = createFieldTrip({
      title: '八仙嶺考察',
      locationName: '八仙嶺',
      date: '2026-12-30',
      routeOrWeather: '晴 21°C',
    });

    let trips = [trip];
    trips = upsertTripSpeciesEntry(trips, trip.id, {
      scientificName: 'Platalea minor',
      zhName: '黑臉琵鷺',
      count: 2,
      method: 'seen',
      notes: '飛越山脊',
    });
    // Upserting same scientific name updates instead of duplicating
    trips = upsertTripSpeciesEntry(trips, trip.id, {
      scientificName: 'platalea minor',
      zhName: '黑臉琵鷺',
      count: 3,
      method: 'photographed',
      notes: '拍到飛行版',
    });
    expect(trips[0].entries).toHaveLength(1);
    expect(trips[0].entries[0].count).toBe(3);
    expect(trips[0].entries[0].method).toBe('photographed');

    trips = updateTripSpeciesEntry(trips, trip.id, trips[0].entries[0].id, {
      count: 4,
    });
    expect(trips[0].entries[0].count).toBe(4);

    saveFieldTrips(trips);
    const reloaded = loadFieldTrips();
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].title).toBe('八仙嶺考察');
    expect(reloaded[0].entries[0].count).toBe(4);

    trips = removeTripSpeciesEntry(trips, trip.id, 'Platalea minor');
    expect(trips[0].entries).toHaveLength(0);
  });

  it('exports and re-imports single trip JSON with merge and clone collision modes', () => {
    const base = createFieldTrip({
      title: '八仙嶺自然教育徑',
      locationName: '八仙嶺',
      date: '2026-12-30',
    });
    const [tripA] = upsertTripSpeciesEntry([base], base.id, {
      scientificName: 'Papilio polytes',
      zhName: '玉帶鳳蝶',
      count: 1,
      method: 'seen',
    });

    const filename = buildTripExportFilename(tripA, 'json');
    expect(filename).toBe('trip-2026-12-30-八仙嶺自然教育徑.json');

    const [tripAWithExtra] = upsertTripSpeciesEntry([tripA], tripA.id, {
      scientificName: 'Trithemis aurora',
      zhName: '曉褐蜻',
      count: 2,
      method: 'photographed',
    });

    const json = serializeSingleTripToJson(tripAWithExtra);
    const parsed = parseImportedTripsJson(json);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe(tripA.id);

    const collisions = findTripIdCollisions([tripA], parsed);
    expect(collisions).toHaveLength(1);

    // Smart merge: preserves existing entry and adds only missing species
    const merged = mergeImportedTrips([tripA], parsed, 'merge');
    expect(merged.trips).toHaveLength(1);
    expect(merged.mergedTripsCount).toBe(1);
    expect(merged.addedEntriesCount).toBe(1);
    expect(merged.trips[0].entries).toHaveLength(2);

    // Clone mode: creates a separate copy with fresh ID
    const cloned = mergeImportedTrips([tripA], parsed, 'clone');
    expect(cloned.trips).toHaveLength(2);
    expect(cloned.trips[0].id).not.toBe(tripA.id);
    expect(cloned.trips[0].title).toContain('匯入副本');
  });

  it('round-trips UTF-8 BOM CSV with quoted commas/notes and builds plain text summary', () => {
    const base = createFieldTrip({
      title: '八仙嶺',
      locationName: '八仙嶺',
      date: '2026-12-30',
    });
    const [trip] = upsertTripSpeciesEntry([base], base.id, {
      scientificName: 'Papilio memnon',
      zhName: '美鳳蝶',
      twName: '大鳳蝶',
      familyZh: '鳳蝶科',
      count: 2,
      method: 'photographed',
      notes: '訪花，有「無尾型」, 狀態良好',
    });

    const csv = serializeTripToCsv(trip);
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const imported = parseImportedTripCsv(csv, 'fallback.csv');
    expect(imported.title).toBe('八仙嶺');
    expect(imported.date).toBe('2026-12-30');
    expect(imported.entries).toHaveLength(1);
    expect(imported.entries[0].zhName).toBe('美鳳蝶');
    expect(imported.entries[0].twName).toBe('大鳳蝶');
    expect(imported.entries[0].count).toBe(2);
    expect(imported.entries[0].method).toBe('photographed');
    expect(imported.entries[0].notes).toBe('訪花，有「無尾型」, 狀態良好');

    const plain = serializeTripToPlainText(trip);
    expect(plain).toContain('【野外鑑定清單】八仙嶺');
    expect(plain).toContain('美鳳蝶 (Papilio memnon) ×2 [已拍]');
  });
});
