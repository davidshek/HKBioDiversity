import type {
  FieldTrip,
  FieldTripDetectionMethod,
  FieldTripSpeciesEntry,
  OfficialChecklistSpecies,
} from '../types/biodiversity';

export const FIELD_TRIPS_STORAGE_KEY = 'hk_bioatlas_field_trips_v1';
export const ACTIVE_TRIP_ID_STORAGE_KEY = 'hk_bioatlas_active_trip_id_v1';

export const DETECTION_METHOD_LABELS: Record<FieldTripDetectionMethod, string> = {
  seen: '目擊',
  heard: '聽聲',
  photographed: '已拍',
  uncertain: '待核對',
};

const VALID_METHODS = new Set<FieldTripDetectionMethod>([
  'seen',
  'heard',
  'photographed',
  'uncertain',
]);

const VALID_TIMES = new Set<FieldTrip['timeOfDay']>([
  'diurnal',
  'nocturnal',
  'crepuscular',
]);

export function normalizeSciKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isValidTripEntry(item: unknown): item is FieldTripSpeciesEntry {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  const zh = typeof obj.zhName === 'string' ? obj.zhName.trim() : '';
  const sci = typeof obj.scientificName === 'string' ? obj.scientificName.trim() : '';
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    (zh.length > 0 || sci.length > 0)
  );
}

function normalizeTripEntry(raw: Record<string, unknown>): FieldTripSpeciesEntry {
  const now = new Date().toISOString();
  const zhName = String(raw.zhName ?? raw.scientificName ?? '').trim();
  const scientificName = String(raw.scientificName ?? zhName).trim();
  const rawMethod = String(raw.method ?? 'seen') as FieldTripDetectionMethod;
  const method: FieldTripDetectionMethod = VALID_METHODS.has(rawMethod)
    ? rawMethod
    : 'seen';
  const countNum = Number(raw.count);
  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `entry_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    scientificName,
    zhName: zhName || scientificName,
    enName: typeof raw.enName === 'string' && raw.enName.trim() ? raw.enName.trim() : undefined,
    twName: typeof raw.twName === 'string' && raw.twName.trim() ? raw.twName.trim() : undefined,
    curatedSpeciesId:
      typeof raw.curatedSpeciesId === 'string' && raw.curatedSpeciesId.trim()
        ? raw.curatedSpeciesId.trim()
        : undefined,
    officialSnapshot:
      raw.officialSnapshot && typeof raw.officialSnapshot === 'object'
        ? (raw.officialSnapshot as OfficialChecklistSpecies)
        : undefined,
    taxonGroupLabel:
      typeof raw.taxonGroupLabel === 'string' && raw.taxonGroupLabel.trim()
        ? raw.taxonGroupLabel.trim()
        : undefined,
    orderZh:
      typeof raw.orderZh === 'string' && raw.orderZh.trim()
        ? raw.orderZh.trim()
        : undefined,
    family:
      typeof raw.family === 'string' && raw.family.trim()
        ? raw.family.trim()
        : undefined,
    familyZh:
      typeof raw.familyZh === 'string' && raw.familyZh.trim()
        ? raw.familyZh.trim()
        : undefined,
    count: Number.isFinite(countNum) && countNum >= 1 ? Math.round(countNum) : 1,
    method,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    addedAt: typeof raw.addedAt === 'string' && raw.addedAt ? raw.addedAt : now,
  };
}

export function isValidFieldTrip(item: unknown): item is FieldTrip {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    typeof obj.title === 'string' &&
    obj.title.trim().length > 0 &&
    Array.isArray(obj.entries)
  );
}

function normalizeTrip(raw: Record<string, unknown>): FieldTrip {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const rawTime = String(raw.timeOfDay ?? 'diurnal') as FieldTrip['timeOfDay'];
  const entriesRaw = Array.isArray(raw.entries) ? raw.entries : [];
  const entries = entriesRaw
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .map(normalizeTripEntry)
    .filter(isValidTripEntry);

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `trip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: String(raw.title ?? '未命名野外行程').trim() || '未命名野外行程',
    date:
      typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw.date.trim())
        ? raw.date.trim().slice(0, 10)
        : today,
    timeOfDay: VALID_TIMES.has(rawTime) ? rawTime : 'diurnal',
    locationName:
      typeof raw.locationName === 'string' && raw.locationName.trim()
        ? raw.locationName.trim()
        : String(raw.title ?? '香港野外地點').trim() || '香港野外地點',
    spotId: typeof raw.spotId === 'string' && raw.spotId.trim() ? raw.spotId.trim() : null,
    regionCode:
      typeof raw.regionCode === 'string' && raw.regionCode.trim()
        ? raw.regionCode.trim().toUpperCase()
        : 'HK',
    routeOrWeather:
      typeof raw.routeOrWeather === 'string' && raw.routeOrWeather.trim()
        ? raw.routeOrWeather.trim()
        : undefined,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    entries,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now,
  };
}

export function loadFieldTrips(): FieldTrip[] {
  try {
    const raw = localStorage.getItem(FIELD_TRIPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(normalizeTrip)
      .filter(isValidFieldTrip);
  } catch {
    return [];
  }
}

export function saveFieldTrips(trips: FieldTrip[]): void {
  try {
    localStorage.setItem(FIELD_TRIPS_STORAGE_KEY, JSON.stringify(trips));
  } catch {
    // ignore quota errors
  }
}

export function loadActiveTripId(): string | null {
  try {
    const id = localStorage.getItem(ACTIVE_TRIP_ID_STORAGE_KEY);
    return id && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

export function saveActiveTripId(tripId: string | null): void {
  try {
    if (!tripId) {
      localStorage.removeItem(ACTIVE_TRIP_ID_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_TRIP_ID_STORAGE_KEY, tripId);
    }
  } catch {
    // ignore
  }
}

export interface CreateFieldTripInput {
  title: string;
  date?: string;
  timeOfDay?: FieldTrip['timeOfDay'];
  locationName: string;
  spotId?: string | null;
  regionCode?: string;
  routeOrWeather?: string;
  notes?: string;
}

export function createFieldTrip(input: CreateFieldTripInput): FieldTrip {
  const now = new Date().toISOString();
  const title = input.title.trim() || input.locationName.trim() || '野外考察行程';
  const locationName = input.locationName.trim() || title;
  return {
    id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    date: input.date?.trim() || now.slice(0, 10),
    timeOfDay: input.timeOfDay ?? 'diurnal',
    locationName,
    spotId: input.spotId ?? null,
    regionCode: (input.regionCode || 'HK').toUpperCase(),
    routeOrWeather: input.routeOrWeather?.trim() || undefined,
    notes: input.notes?.trim() || '',
    entries: [],
    createdAt: now,
    updatedAt: now,
  };
}

export interface UpsertTripSpeciesInput {
  scientificName: string;
  zhName: string;
  enName?: string;
  twName?: string;
  curatedSpeciesId?: string;
  officialSnapshot?: OfficialChecklistSpecies;
  taxonGroupLabel?: string;
  orderZh?: string;
  family?: string;
  familyZh?: string;
  count?: number;
  method?: FieldTripDetectionMethod;
  notes?: string;
}

export function findEntryInTrip(
  trip: FieldTrip | undefined | null,
  scientificName: string
): FieldTripSpeciesEntry | undefined {
  if (!trip || !scientificName.trim()) return undefined;
  const key = normalizeSciKey(scientificName);
  return trip.entries.find((e) => normalizeSciKey(e.scientificName) === key);
}

export function upsertTripSpeciesEntry(
  trips: FieldTrip[],
  tripId: string,
  payload: UpsertTripSpeciesInput
): FieldTrip[] {
  const now = new Date().toISOString();
  const key = normalizeSciKey(payload.scientificName || payload.zhName);
  if (!key) return trips;

  return trips.map((trip) => {
    if (trip.id !== tripId) return trip;
    const existingIdx = trip.entries.findIndex(
      (e) => normalizeSciKey(e.scientificName) === key
    );
    if (existingIdx >= 0) {
      const prev = trip.entries[existingIdx];
      const updated: FieldTripSpeciesEntry = {
        ...prev,
        zhName: payload.zhName.trim() || prev.zhName,
        enName: payload.enName?.trim() || prev.enName,
        twName: payload.twName?.trim() || prev.twName,
        curatedSpeciesId: payload.curatedSpeciesId || prev.curatedSpeciesId,
        officialSnapshot: payload.officialSnapshot || prev.officialSnapshot,
        taxonGroupLabel: payload.taxonGroupLabel || prev.taxonGroupLabel,
        orderZh: payload.orderZh || prev.orderZh,
        family: payload.family || prev.family,
        familyZh: payload.familyZh || prev.familyZh,
        count:
          typeof payload.count === 'number' && payload.count >= 1
            ? Math.round(payload.count)
            : prev.count,
        method: payload.method ?? prev.method,
        notes: payload.notes !== undefined ? payload.notes.trim() : prev.notes,
      };
      const nextEntries = [...trip.entries];
      nextEntries[existingIdx] = updated;
      return { ...trip, entries: nextEntries, updatedAt: now };
    }

    const entry: FieldTripSpeciesEntry = {
      id: `entry_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      scientificName: payload.scientificName.trim() || payload.zhName.trim(),
      zhName: payload.zhName.trim() || payload.scientificName.trim(),
      enName: payload.enName?.trim() || undefined,
      twName: payload.twName?.trim() || undefined,
      curatedSpeciesId: payload.curatedSpeciesId,
      officialSnapshot: payload.officialSnapshot,
      taxonGroupLabel: payload.taxonGroupLabel,
      orderZh: payload.orderZh,
      family: payload.family,
      familyZh: payload.familyZh,
      count:
        typeof payload.count === 'number' && payload.count >= 1
          ? Math.round(payload.count)
          : 1,
      method: payload.method ?? 'seen',
      notes: payload.notes?.trim() || '',
      addedAt: now,
    };
    return {
      ...trip,
      entries: [entry, ...trip.entries],
      updatedAt: now,
    };
  });
}

export function updateTripSpeciesEntry(
  trips: FieldTrip[],
  tripId: string,
  entryId: string,
  patch: Partial<Pick<FieldTripSpeciesEntry, 'count' | 'method' | 'notes'>>
): FieldTrip[] {
  const now = new Date().toISOString();
  return trips.map((trip) => {
    if (trip.id !== tripId) return trip;
    return {
      ...trip,
      updatedAt: now,
      entries: trip.entries.map((e) =>
        e.id === entryId
          ? {
              ...e,
              count:
                typeof patch.count === 'number'
                  ? Math.max(1, Math.round(patch.count))
                  : e.count,
              method: patch.method ?? e.method,
              notes: patch.notes !== undefined ? patch.notes : e.notes,
            }
          : e
      ),
    };
  });
}

export function removeTripSpeciesEntry(
  trips: FieldTrip[],
  tripId: string,
  entryIdOrSciName: string
): FieldTrip[] {
  const now = new Date().toISOString();
  const key = normalizeSciKey(entryIdOrSciName);
  return trips.map((trip) => {
    if (trip.id !== tripId) return trip;
    return {
      ...trip,
      updatedAt: now,
      entries: trip.entries.filter(
        (e) => e.id !== entryIdOrSciName && normalizeSciKey(e.scientificName) !== key
      ),
    };
  });
}

export function buildTripExportFilename(
  trip: Pick<FieldTrip, 'title' | 'date'>,
  ext: 'json' | 'csv'
): string {
  const safeTitle = trip.title
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'field_trip';
  const datePart = trip.date || new Date().toISOString().slice(0, 10);
  return `trip-${datePart}-${safeTitle}.${ext}`;
}

export function serializeSingleTripToJson(trip: FieldTrip): string {
  return JSON.stringify(
    {
      schema: 'hk-bioatlas-field-trip-v1',
      exportedAt: new Date().toISOString(),
      trip,
    },
    null,
    2
  );
}

export function serializeAllTripsToJson(trips: FieldTrip[]): string {
  return JSON.stringify(
    {
      schema: 'hk-bioatlas-field-trips-v1',
      exportedAt: new Date().toISOString(),
      count: trips.length,
      trips,
    },
    null,
    2
  );
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const TIME_LABELS: Record<FieldTrip['timeOfDay'], string> = {
  diurnal: '日間',
  nocturnal: '夜間',
  crepuscular: '晨昏',
};

const REVERSE_TIME_LABELS: Record<string, FieldTrip['timeOfDay']> = {
  日間: 'diurnal',
  夜間: 'nocturnal',
  晨昏: 'crepuscular',
  diurnal: 'diurnal',
  nocturnal: 'nocturnal',
  crepuscular: 'crepuscular',
};

const REVERSE_METHOD_LABELS: Record<string, FieldTripDetectionMethod> = {
  目擊: 'seen',
  聽聲: 'heard',
  已拍: 'photographed',
  拍攝: 'photographed',
  待核對: 'uncertain',
  seen: 'seen',
  heard: 'heard',
  photographed: 'photographed',
  uncertain: 'uncertain',
};

export function serializeTripToCsv(trip: FieldTrip): string {
  const headers = [
    '行程名稱',
    '行程日期',
    '時段',
    '地點',
    '地區代碼',
    '路線或天氣',
    '物種中文名',
    '台灣名',
    '英文名',
    '學名',
    '類群',
    '科',
    '數量',
    '觀察方式',
    '物種備註',
    '加入時間',
  ];

  const rows =
    trip.entries.length > 0
      ? trip.entries.map((e) =>
          [
            trip.title,
            trip.date,
            TIME_LABELS[trip.timeOfDay] ?? trip.timeOfDay,
            trip.locationName,
            trip.regionCode,
            trip.routeOrWeather ?? '',
            e.zhName,
            e.twName ?? '',
            e.enName ?? '',
            e.scientificName,
            e.taxonGroupLabel ?? '',
            e.familyZh || e.family || '',
            e.count,
            DETECTION_METHOD_LABELS[e.method] ?? e.method,
            e.notes,
            e.addedAt,
          ]
            .map(escapeCsvCell)
            .join(',')
        )
      : [
          [
            trip.title,
            trip.date,
            TIME_LABELS[trip.timeOfDay] ?? trip.timeOfDay,
            trip.locationName,
            trip.regionCode,
            trip.routeOrWeather ?? '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            trip.notes,
            trip.createdAt,
          ]
            .map(escapeCsvCell)
            .join(','),
        ];

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

export function serializeTripToPlainText(trip: FieldTrip): string {
  const lines: string[] = [
    `【野外鑑定清單】${trip.title}`,
    `日期：${trip.date}（${TIME_LABELS[trip.timeOfDay] ?? trip.timeOfDay}）`,
    `地點：${trip.locationName}${trip.regionCode !== 'HK' ? ` [${trip.regionCode}]` : ''}`,
  ];
  if (trip.routeOrWeather) {
    lines.push(`路線／天氣：${trip.routeOrWeather}`);
  }
  if (trip.notes) {
    lines.push(`行程備註：${trip.notes}`);
  }
  lines.push(`物種總數：${trip.entries.length} 種`, '');

  trip.entries.forEach((e, idx) => {
    const methodLabel = DETECTION_METHOD_LABELS[e.method] ?? e.method;
    const sciPart =
      e.scientificName && e.scientificName !== e.zhName
        ? ` (${e.scientificName})`
        : '';
    const countPart = e.count > 1 ? ` ×${e.count}` : '';
    const notePart = e.notes ? ` — ${e.notes}` : '';
    lines.push(
      `${idx + 1}. ${e.zhName}${sciPart}${countPart} [${methodLabel}]${notePart}`
    );
  });

  return lines.join('\n');
}

export function parseImportedTripsJson(rawJson: string): FieldTrip[] {
  const parsed = JSON.parse(rawJson) as unknown;
  let candidates: unknown[] = [];

  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.trips)) {
      candidates = obj.trips;
    } else if (obj.trip && typeof obj.trip === 'object') {
      candidates = [obj.trip];
    } else if (typeof obj.title === 'string' && Array.isArray(obj.entries)) {
      candidates = [obj];
    }
  }

  const valid = candidates
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map(normalizeTrip)
    .filter(isValidFieldTrip);

  if (valid.length === 0) {
    throw new Error('JSON 檔案中未找到有效的野外行程清單資料。');
  }
  return valid;
}

/** RFC 4180 compliant CSV parser supporting UTF-8 BOM, quoted fields, commas, and newlines. */
function parseCsvRows(rawCsv: string): string[][] {
  const text = rawCsv.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export function parseImportedTripCsv(
  rawCsv: string,
  fallbackTitle = '匯入 CSV 行程'
): FieldTrip {
  const rows = parseCsvRows(rawCsv);
  if (rows.length < 2) {
    throw new Error('CSV 檔案內容不足（至少需要標題列與一筆資料）。');
  }

  const headers = rows[0].map((h) => h.trim());
  const idxOf = (...names: string[]) =>
    headers.findIndex((h) =>
      names.some((n) => h.toLowerCase() === n.toLowerCase())
    );

  const iTitle = idxOf('行程名稱', 'title', 'trip');
  const iDate = idxOf('行程日期', '觀察日期', 'date');
  const iTime = idxOf('時段', 'timeOfDay', 'time');
  const iLoc = idxOf('地點', 'location', 'locationName');
  const iRegion = idxOf('地區代碼', 'region', 'regionCode');
  const iRoute = idxOf('路線或天氣', 'routeOrWeather', 'route');
  const iZh = idxOf('物種中文名', '中文名', 'zhName', 'species');
  const iTw = idxOf('台灣名', 'twName');
  const iEn = idxOf('英文名', 'enName');
  const iSci = idxOf('學名', 'scientificName');
  const iTaxon = idxOf('類群', 'taxonGroupLabel', 'taxon');
  const iFamily = idxOf('科', 'familyZh', 'family');
  const iCount = idxOf('數量', '個體數量', 'count');
  const iMethod = idxOf('觀察方式', 'method');
  const iNotes = idxOf('物種備註', '觀察備註', '備註', 'notes');
  const iAdded = idxOf('加入時間', 'addedAt');

  if (iZh < 0 && iSci < 0) {
    throw new Error('CSV 缺少「物種中文名」或「學名」欄位。');
  }

  const getCell = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const firstData = rows[1];
  const now = new Date().toISOString();

  const title =
    getCell(firstData, iTitle) ||
    fallbackTitle.replace(/\.csv$/i, '').trim() ||
    '匯入 CSV 行程';
  const rawDate = getCell(firstData, iDate);
  const date = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
    ? rawDate.slice(0, 10)
    : now.slice(0, 10);
  const timeOfDay = REVERSE_TIME_LABELS[getCell(firstData, iTime)] ?? 'diurnal';
  const locationName = getCell(firstData, iLoc) || title;
  const regionCode = (getCell(firstData, iRegion) || 'HK').toUpperCase();
  const routeOrWeather = getCell(firstData, iRoute) || undefined;

  const seenKeys = new Set<string>();
  const entries: FieldTripSpeciesEntry[] = [];

  for (let rIdx = 1; rIdx < rows.length; rIdx++) {
    const r = rows[rIdx];
    const zh = getCell(r, iZh);
    const sci = getCell(r, iSci);
    if (!zh && !sci) continue;
    const sciFinal = sci || zh;
    const key = normalizeSciKey(sciFinal);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const parsedCount = Number(getCell(r, iCount));
    const method =
      REVERSE_METHOD_LABELS[getCell(r, iMethod)] ?? 'seen';

    entries.push({
      id: `entry_${Date.now()}_${rIdx}_${Math.random().toString(36).slice(2, 6)}`,
      scientificName: sciFinal,
      zhName: zh || sciFinal,
      twName: getCell(r, iTw) || undefined,
      enName: getCell(r, iEn) || undefined,
      taxonGroupLabel: getCell(r, iTaxon) || undefined,
      familyZh: getCell(r, iFamily) || undefined,
      count: Number.isFinite(parsedCount) && parsedCount >= 1 ? Math.round(parsedCount) : 1,
      method,
      notes: getCell(r, iNotes),
      addedAt: getCell(r, iAdded) || now,
    });
  }

  return {
    id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    date,
    timeOfDay,
    locationName,
    spotId: null,
    regionCode,
    routeOrWeather,
    notes: '',
    entries,
    createdAt: now,
    updatedAt: now,
  };
}

export function findTripIdCollisions(
  existing: FieldTrip[],
  imported: FieldTrip[]
): FieldTrip[] {
  const existingIds = new Set(existing.map((t) => t.id));
  return imported.filter((t) => existingIds.has(t.id));
}

export function mergeImportedTrips(
  existing: FieldTrip[],
  imported: FieldTrip[],
  mode: 'merge' | 'clone'
): {
  trips: FieldTrip[];
  addedTripsCount: number;
  mergedTripsCount: number;
  addedEntriesCount: number;
} {
  const now = new Date().toISOString();
  const byId = new Map(existing.map((t) => [t.id, t]));
  const result = [...existing];
  let addedTripsCount = 0;
  let mergedTripsCount = 0;
  let addedEntriesCount = 0;

  for (const incoming of imported) {
    const match = byId.get(incoming.id);
    if (!match) {
      result.unshift(incoming);
      byId.set(incoming.id, incoming);
      addedTripsCount++;
      addedEntriesCount += incoming.entries.length;
      continue;
    }

    if (mode === 'clone') {
      const cloned: FieldTrip = {
        ...incoming,
        id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: incoming.title.endsWith('（匯入副本）')
          ? incoming.title
          : `${incoming.title}（匯入副本）`,
        updatedAt: now,
      };
      result.unshift(cloned);
      byId.set(cloned.id, cloned);
      addedTripsCount++;
      addedEntriesCount += cloned.entries.length;
    } else {
      const existingKeys = new Set(
        match.entries.map((e) => normalizeSciKey(e.scientificName))
      );
      const newEntries = incoming.entries.filter(
        (e) => !existingKeys.has(normalizeSciKey(e.scientificName))
      );
      const mergedTrip: FieldTrip = {
        ...match,
        entries: [...newEntries, ...match.entries],
        updatedAt: now,
      };
      const idx = result.findIndex((t) => t.id === match.id);
      if (idx >= 0) result[idx] = mergedTrip;
      byId.set(match.id, mergedTrip);
      mergedTripsCount++;
      addedEntriesCount += newEntries.length;
    }
  }

  return {
    trips: result,
    addedTripsCount,
    mergedTripsCount,
    addedEntriesCount,
  };
}
