import type { FieldObservation } from '../types/biodiversity';

export const FIELD_LOG_STORAGE_KEY = 'hk_bioatlas_field_log_v1';

export function loadFieldObservations(): FieldObservation[] {
  try {
    const raw = localStorage.getItem(FIELD_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidObservation);
  } catch {
    return [];
  }
}

export function saveFieldObservations(items: FieldObservation[]): void {
  localStorage.setItem(FIELD_LOG_STORAGE_KEY, JSON.stringify(items));
}

export function isValidObservation(item: unknown): item is FieldObservation {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.speciesName === 'string' &&
    obj.speciesName.trim().length > 0 &&
    typeof obj.locationName === 'string' &&
    typeof obj.observedDate === 'string' &&
    typeof obj.count === 'number' &&
    obj.count >= 1
  );
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates RFC 4180 CSV with UTF-8 BOM so Traditional Chinese characters
 * display properly when opened directly in Microsoft Excel / Apple Numbers.
 */
export function serializeObservationsToCsv(items: FieldObservation[]): string {
  const headers = [
    'ID',
    '觀察日期',
    '時段',
    '物種中文名',
    '學名',
    '物種代碼',
    '地點',
    '景點代碼',
    '個體數量',
    '緯度',
    '經度',
    '觀察備註',
    '建立時間',
  ];

  const timeLabels: Record<FieldObservation['timeOfDay'], string> = {
    diurnal: '日間',
    nocturnal: '夜間',
    crepuscular: '晨昏',
  };

  const rows = items.map((o) =>
    [
      o.id,
      o.observedDate,
      timeLabels[o.timeOfDay] ?? o.timeOfDay,
      o.speciesName,
      o.scientificName ?? '',
      o.speciesId ?? '',
      o.locationName,
      o.spotId ?? '',
      o.count,
      o.coordinates ? o.coordinates[0] : '',
      o.coordinates ? o.coordinates[1] : '',
      o.notes,
      o.createdAt,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

export function serializeObservationsToJson(items: FieldObservation[]): string {
  return JSON.stringify(
    {
      schema: 'hk-bioatlas-field-log-v1',
      exportedAt: new Date().toISOString(),
      count: items.length,
      observations: items,
    },
    null,
    2
  );
}

export function parseImportedJson(rawJson: string): FieldObservation[] {
  const parsed = JSON.parse(rawJson);
  const candidateList: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.observations)
      ? parsed.observations
      : [];

  if (candidateList.length === 0) {
    throw new Error('JSON 檔案中未搵到有效嘅觀察記錄陣列。');
  }

  const valid: FieldObservation[] = candidateList
    .filter(isValidObservation)
    .map((o) => {
      const normalizedTime: FieldObservation['timeOfDay'] =
        o.timeOfDay === 'nocturnal' || o.timeOfDay === 'crepuscular'
          ? o.timeOfDay
          : 'diurnal';
      return {
        ...o,
        timeOfDay: normalizedTime,
        notes: typeof o.notes === 'string' ? o.notes : '',
        createdAt:
          typeof o.createdAt === 'string'
            ? o.createdAt
            : new Date().toISOString(),
      };
    });

  if (valid.length === 0) {
    throw new Error('匯入嘅記錄格式唔符合香港生態誌觀察日誌結構。');
  }

  return valid;
}
