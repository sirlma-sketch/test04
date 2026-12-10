import type {
  DepthFilterKey,
  EarthquakeFetchResult,
  EarthquakeItem,
  PeriodKey,
  UsgsGeoJsonResponse,
} from '../types/earthquake';

export interface PeriodOption {
  key: PeriodKey;
  label: string;
  url: string;
}

export const PERIOD_OPTIONS: PeriodOption[] = [
  {
    key: '24h',
    label: '최근 24시간',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  },
  {
    key: '7d',
    label: '최근 7일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson',
  },
  {
    key: '30d',
    label: '최근 30일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson',
  },
];

export const DEFAULT_PERIOD: PeriodKey = '7d';
export const DEFAULT_MIN_MAGNITUDE = 2.5;
export const DEFAULT_DEPTH_FILTER: DepthFilterKey = 'all';

export const MIN_MAGNITUDE_OPTIONS: number[] = [
  2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0,
];

export interface DepthFilterOption {
  key: DepthFilterKey;
  label: string;
}

export const DEPTH_FILTER_OPTIONS: DepthFilterOption[] = [
  { key: 'all', label: '전체' },
  { key: 'shallow', label: '70km 미만' },
  { key: 'intermediate', label: '70~300km 미만' },
  { key: 'deep', label: '300km 이상' },
  { key: 'unknown', label: '정보 없음' },
];

export const PERIOD_CACHE_TTL_MS = 3 * 60 * 1000;

export function getPeriodOption(period: PeriodKey): PeriodOption {
  return (
    PERIOD_OPTIONS.find((item) => item.key === period) ?? PERIOD_OPTIONS[1]
  );
}

export function getDepthFilterLabel(depthFilter: DepthFilterKey): string {
  return (
    DEPTH_FILTER_OPTIONS.find((item) => item.key === depthFilter)?.label ??
    '전체'
  );
}

export type DepthCategoryId = 'shallow' | 'intermediate' | 'deep' | 'unknown';

export interface DepthStyleInfo {
  id: DepthCategoryId;
  label: string;
  colorName: string;
  fillColor: string;
  strokeColor: string;
}

export const DEPTH_STYLE_ORDER: DepthCategoryId[] = [
  'shallow',
  'intermediate',
  'deep',
  'unknown',
];

export const DEPTH_STYLE_MAP: Record<DepthCategoryId, DepthStyleInfo> = {
  shallow: {
    id: 'shallow',
    label: '70km 미만',
    colorName: '주황색',
    fillColor: '#f97316',
    strokeColor: '#c2410c',
  },
  intermediate: {
    id: 'intermediate',
    label: '70km 이상 ~ 300km 미만',
    colorName: '파란색',
    fillColor: '#2563eb',
    strokeColor: '#1d4ed8',
  },
  deep: {
    id: 'deep',
    label: '300km 이상',
    colorName: '보라색',
    fillColor: '#9333ea',
    strokeColor: '#6b21a8',
  },
  unknown: {
    id: 'unknown',
    label: '깊이 정보 없음',
    colorName: '회색',
    fillColor: '#64748b',
    strokeColor: '#334155',
  },
};

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function getNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getEarthquakeRadius(mag: number | null): number {
  if (!isFiniteNumber(mag)) {
    return 4;
  }
  return Math.max(4, Math.min(22, 4 + (mag - 2.5) * 3));
}

export function getDepthStyleInfo(depthKm: number | null): DepthStyleInfo {
  if (!isFiniteNumber(depthKm)) {
    return DEPTH_STYLE_MAP.unknown;
  }
  if (depthKm < 70) {
    return DEPTH_STYLE_MAP.shallow;
  }
  if (depthKm < 300) {
    return DEPTH_STYLE_MAP.intermediate;
  }
  return DEPTH_STYLE_MAP.deep;
}

export function matchesDepthFilter(
  depthKm: number | null,
  depthFilter: DepthFilterKey
): boolean {
  switch (depthFilter) {
    case 'all':
      return true;
    case 'shallow':
      return isFiniteNumber(depthKm) && depthKm < 70;
    case 'intermediate':
      return isFiniteNumber(depthKm) && depthKm >= 70 && depthKm < 300;
    case 'deep':
      return isFiniteNumber(depthKm) && depthKm >= 300;
    case 'unknown':
      return !isFiniteNumber(depthKm);
  }
}

export function filterEarthquakes(
  earthquakes: EarthquakeItem[],
  minMagnitude: number,
  depthFilter: DepthFilterKey
): EarthquakeItem[] {
  return earthquakes.filter((eq) => {
    if (eq.mag !== null && eq.mag < minMagnitude) {
      return false;
    }
    if (minMagnitude > DEFAULT_MIN_MAGNITUDE && eq.mag === null) {
      return false;
    }
    return matchesDepthFilter(eq.depthKm, depthFilter);
  });
}

export function getMaxValidMagnitude(
  earthquakes: EarthquakeItem[]
): number | null {
  let maxMag: number | null = null;
  for (const eq of earthquakes) {
    if (!isFiniteNumber(eq.mag)) {
      continue;
    }
    if (maxMag === null || eq.mag > maxMag) {
      maxMag = eq.mag;
    }
  }
  return maxMag;
}

export function getSafeUsgsUrl(rawUrl: unknown): string | null {
  const candidate = getNonEmptyString(rawUrl);
  if (!candidate) {
    return null;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname !== 'earthquake.usgs.gov' && !hostname.endsWith('.usgs.gov')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatKstDateTime(timestampMs: number | null): string {
  if (!isFiniteNumber(timestampMs)) {
    return '시각 정보 없음';
  }

  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) {
    return '시각 정보 없음';
  }

  const formatted = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(date);

  return `${formatted} (한국시간 KST)`;
}

export function formatMagnitudeText(
  mag: number | null,
  magType: string | null
): string {
  if (!isFiniteNumber(mag)) {
    return magType ? `값 없음 (${magType})` : '값 없음';
  }
  const value = mag.toFixed(1);
  return magType ? `${value} (${magType})` : value;
}

export function formatDepthText(depthKm: number | null): string {
  if (!isFiniteNumber(depthKm)) {
    return '깊이 정보 없음';
  }
  return `${depthKm.toFixed(1)} km`;
}

export async function fetchUsgsEarthquakes(
  period: PeriodKey,
  signal?: AbortSignal
): Promise<EarthquakeFetchResult> {
  const periodOption = getPeriodOption(period);

  const response = await fetch(periodOption.url, {
    method: 'GET',
    headers: {
      Accept: 'application/geo+json, application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = (await response.json()) as UsgsGeoJsonResponse;
  if (!data || !Array.isArray(data.features)) {
    throw new Error('올바른 GeoJSON feature 목록을 받지 못했습니다.');
  }

  const fetchedAtMs = Date.now();
  const generatedAtMs = isFiniteNumber(data.metadata?.generated)
    ? data.metadata.generated
    : null;

  const earthquakes: EarthquakeItem[] = [];
  let totalEarthquakeFeatures = 0;
  let excludedInvalidCoordinatesCount = 0;

  for (let index = 0; index < data.features.length; index += 1) {
    const feature = data.features[index];
    if (!feature || feature.properties?.type !== 'earthquake') {
      continue;
    }

    totalEarthquakeFeatures += 1;

    const geometry = feature.geometry;
    const coords = geometry?.coordinates;
    if (
      !geometry ||
      geometry.type !== 'Point' ||
      !Array.isArray(coords) ||
      coords.length < 2
    ) {
      excludedInvalidCoordinatesCount += 1;
      continue;
    }

    // GeoJSON Point coordinates order is [longitude, latitude, depth]
    const rawLng = coords[0];
    const rawLat = coords[1];
    const rawDepth = coords.length >= 3 ? coords[2] : null;

    if (
      !isFiniteNumber(rawLng) ||
      !isFiniteNumber(rawLat) ||
      rawLng < -180 ||
      rawLng > 180 ||
      rawLat < -90 ||
      rawLat > 90
    ) {
      excludedInvalidCoordinatesCount += 1;
      continue;
    }

    const props = feature.properties;
    const id =
      feature.id !== undefined && feature.id !== null
        ? String(feature.id)
        : `earthquake-${index}`;

    earthquakes.push({
      id,
      lat: rawLat,
      lng: rawLng,
      depthKm: isFiniteNumber(rawDepth) ? rawDepth : null,
      mag: isFiniteNumber(props?.mag) ? props.mag : null,
      magType: getNonEmptyString(props?.magType),
      place: getNonEmptyString(props?.place),
      timeMs: isFiniteNumber(props?.time) ? props.time : null,
      usgsUrl: getSafeUsgsUrl(props?.url),
    });
  }

  return {
    period,
    earthquakes,
    totalEarthquakeFeatures,
    excludedInvalidCoordinatesCount,
    generatedAtMs,
    fetchedAtMs,
  };
}
