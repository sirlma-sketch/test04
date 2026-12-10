import type { LineString, MultiLineString } from 'geojson';
import type {
  PlateBoundaryFeatureProperties,
  PlateBoundaryGeoJsonFeature,
  PlateBoundaryType,
} from '../types/plateBoundary';

export const PLATE_BOUNDARY_QUERY_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query?where=1%3D1&outFields=NAME%2CLABEL&outSR=4326&f=geojson';

export const PLATE_BOUNDARY_SERVICE_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer';

export const PLATE_BOUNDARY_IDS_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query?where=1%3D1&returnIdsOnly=true&f=json';

export interface PlateStyleInfo {
  type: PlateBoundaryType;
  labelKo: string;
  description: string;
  color: string;
  weight: number;
  opacity: number;
  dashArray?: string;
}

export const PLATE_TYPE_ORDER: PlateBoundaryType[] = [
  'convergent',
  'divergent',
  'transform',
  'other',
];

export const PLATE_STYLE_MAP: Record<PlateBoundaryType, PlateStyleInfo> = {
  convergent: {
    type: 'convergent',
    labelKo: '수렴 경계',
    description: '짙은 붉은 실선',
    color: '#991b1b',
    weight: 2.3,
    opacity: 0.88,
  },
  divergent: {
    type: 'divergent',
    labelKo: '발산 경계',
    description: '짙은 청록색 긴 점선',
    color: '#0f766e',
    weight: 2.3,
    opacity: 0.88,
    dashArray: '10 6',
  },
  transform: {
    type: 'transform',
    labelKo: '보존 경계',
    description: '짙은 회색 짧은 점선',
    color: '#334155',
    weight: 2.0,
    opacity: 0.88,
    dashArray: '3 5',
  },
  other: {
    type: 'other',
    labelKo: '기타·미분류 경계',
    description: '옅은 회색 점선',
    color: '#94a3b8',
    weight: 1.8,
    opacity: 0.88,
    dashArray: '2 5',
  },
};

export function translatePlateLabel(rawLabel: unknown): {
  boundaryType: PlateBoundaryType;
  boundaryLabelKo: string;
} {
  if (typeof rawLabel !== 'string') {
    return {
      boundaryType: 'other',
      boundaryLabelKo: PLATE_STYLE_MAP.other.labelKo,
    };
  }

  const normalized = rawLabel.trim();
  if (normalized === 'Convergent Boundary') {
    return {
      boundaryType: 'convergent',
      boundaryLabelKo: PLATE_STYLE_MAP.convergent.labelKo,
    };
  }
  if (normalized === 'Divergent Boundary') {
    return {
      boundaryType: 'divergent',
      boundaryLabelKo: PLATE_STYLE_MAP.divergent.labelKo,
    };
  }
  if (normalized === 'Transform Boundary') {
    return {
      boundaryType: 'transform',
      boundaryLabelKo: PLATE_STYLE_MAP.transform.labelKo,
    };
  }

  return {
    boundaryType: 'other',
    boundaryLabelKo: PLATE_STYLE_MAP.other.labelKo,
  };
}

function getNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isValidLngLatPair(pair: unknown): pair is [number, number] {
  if (!Array.isArray(pair) || pair.length < 2) {
    return false;
  }
  const lng = pair[0];
  const lat = pair[1];
  return (
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

/**
 * Splits a GeoJSON [lng, lat] coordinate path whenever consecutive points
 * cross the antimeridian (|lng2 - lng1| > 180), preventing straight horizontal
 * segments from shooting across the world map.
 */
export function splitLineAtAntimeridian(
  rawCoords: unknown[]
): [number, number][][] {
  const validCoords: [number, number][] = [];
  for (const item of rawCoords) {
    if (isValidLngLatPair(item)) {
      validCoords.push([item[0], item[1]]);
    }
  }

  if (validCoords.length < 2) {
    return [];
  }

  const segments: [number, number][][] = [];
  let current: [number, number][] = [validCoords[0]];

  for (let i = 1; i < validCoords.length; i += 1) {
    const [lng1, lat1] = validCoords[i - 1];
    const [lng2, lat2] = validCoords[i];
    const diff = lng2 - lng1;

    if (Math.abs(diff) <= 180) {
      current.push([lng2, lat2]);
      continue;
    }

    // Antimeridian crossing: interpolate latitude at +-180
    if (diff > 180) {
      // Crossed -180 going westward (e.g. -179 -> +178)
      const wrappedLng2 = lng2 - 360;
      const denom = wrappedLng2 - lng1;
      const t = denom !== 0 ? (-180 - lng1) / denom : 0.5;
      const clampedT = Math.max(0, Math.min(1, t));
      const latCross = lat1 + clampedT * (lat2 - lat1);

      current.push([-180, latCross]);
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [
        [180, latCross],
        [lng2, lat2],
      ];
    } else {
      // diff < -180: crossed +180 going eastward (e.g. +179 -> -178)
      const wrappedLng2 = lng2 + 360;
      const denom = wrappedLng2 - lng1;
      const t = denom !== 0 ? (180 - lng1) / denom : 0.5;
      const clampedT = Math.max(0, Math.min(1, t));
      const latCross = lat1 + clampedT * (lat2 - lat1);

      current.push([180, latCross]);
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [
        [-180, latCross],
        [lng2, lat2],
      ];
    }
  }

  if (current.length >= 2) {
    segments.push(current);
  }

  return segments;
}

interface RawArcGisGeoJson {
  type?: string;
  error?: {
    code?: number;
    message?: string;
    details?: string[];
  };
  crs?: {
    type?: string;
    properties?: {
      name?: string;
    };
  };
  properties?: {
    exceededTransferLimit?: boolean;
  };
  exceededTransferLimit?: boolean;
  features?: Array<{
    type?: string;
    id?: string | number;
    properties?: Record<string, unknown> | null;
    geometry?: {
      type?: string;
      coordinates?: unknown;
    } | null;
  }>;
}

function validateArcGisGeoJsonResponse(data: RawArcGisGeoJson): void {
  if (!data || typeof data !== 'object') {
    throw new Error('올바른 JSON 응답이 아닙니다.');
  }

  if (data.error) {
    const msg =
      typeof data.error.message === 'string' && data.error.message.trim()
        ? data.error.message.trim()
        : 'ArcGIS 서비스 오류 응답';
    throw new Error(msg);
  }

  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('GeoJSON FeatureCollection 형식이 아닙니다.');
  }

  if (data.crs?.properties?.name) {
    const crsName = data.crs.properties.name.toUpperCase();
    const isWgs84 =
      crsName.includes('4326') ||
      crsName.includes('CRS84') ||
      crsName.includes('CRS:84');
    if (!isWgs84) {
      throw new Error(`지원하지 않는 좌표계(${data.crs.properties.name})입니다.`);
    }
  }
}

function isTransferLimitExceeded(data: RawArcGisGeoJson): boolean {
  return Boolean(
    data.properties?.exceededTransferLimit === true ||
      data.exceededTransferLimit === true
  );
}

function normalizePlateFeature(
  rawFeature: NonNullable<RawArcGisGeoJson['features']>[number],
  fallbackIndex: number
): PlateBoundaryGeoJsonFeature | null {
  if (!rawFeature || rawFeature.type !== 'Feature' || !rawFeature.geometry) {
    return null;
  }

  const geometry = rawFeature.geometry;
  const splitSegments: [number, number][][] = [];

  if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
    splitSegments.push(...splitLineAtAntimeridian(geometry.coordinates));
  } else if (
    geometry.type === 'MultiLineString' &&
    Array.isArray(geometry.coordinates)
  ) {
    for (const line of geometry.coordinates) {
      if (Array.isArray(line)) {
        splitSegments.push(...splitLineAtAntimeridian(line));
      }
    }
  } else {
    return null;
  }

  if (splitSegments.length === 0) {
    return null;
  }

  const normalizedGeometry: LineString | MultiLineString =
    splitSegments.length === 1
      ? {
          type: 'LineString',
          coordinates: splitSegments[0],
        }
      : {
          type: 'MultiLineString',
          coordinates: splitSegments,
        };

  const props = rawFeature.properties ?? {};
  const rawLabel = getNonEmptyString(props.LABEL ?? props.label);
  const name = getNonEmptyString(props.NAME ?? props.name);
  const { boundaryType, boundaryLabelKo } = translatePlateLabel(rawLabel);

  const featureProps: PlateBoundaryFeatureProperties = {
    name,
    rawLabel,
    boundaryType,
    boundaryLabelKo,
  };

  return {
    type: 'Feature',
    id:
      rawFeature.id !== undefined && rawFeature.id !== null
        ? rawFeature.id
        : `plate-${fallbackIndex}`,
    properties: featureProps,
    geometry: normalizedGeometry,
  };
}

async function fetchJsonChecked<T>(
  url: string,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/geo+json, application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return (await response.json()) as T;
}

async function fetchRemainingByObjectIds(
  alreadyLoadedIds: Set<string>,
  signal?: AbortSignal
): Promise<NonNullable<RawArcGisGeoJson['features']>> {
  interface IdsResponse {
    error?: { message?: string };
    objectIdFieldName?: string;
    objectIds?: number[];
  }

  const idsData = await fetchJsonChecked<IdsResponse>(
    PLATE_BOUNDARY_IDS_URL,
    signal
  );

  if (idsData.error) {
    throw new Error(idsData.error.message ?? 'ID 목록 조회 오류');
  }

  const allIds = Array.isArray(idsData.objectIds) ? idsData.objectIds : [];
  const missingIds = allIds.filter((id) => !alreadyLoadedIds.has(String(id)));
  if (missingIds.length === 0) {
    return [];
  }

  const extraFeatures: NonNullable<RawArcGisGeoJson['features']> = [];
  const chunkSize = 250;

  for (let i = 0; i < missingIds.length; i += chunkSize) {
    const chunk = missingIds.slice(i, i + chunkSize);
    const chunkUrl = `https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query?objectIds=${chunk.join(
      ','
    )}&outFields=NAME%2CLABEL&outSR=4326&f=geojson`;

    const chunkData = await fetchJsonChecked<RawArcGisGeoJson>(
      chunkUrl,
      signal
    );
    validateArcGisGeoJsonResponse(chunkData);

    for (const feature of chunkData.features ?? []) {
      extraFeatures.push(feature);
    }
  }

  return extraFeatures;
}

export async function fetchPlateBoundaries(
  signal?: AbortSignal
): Promise<PlateBoundaryGeoJsonFeature[]> {
  const firstPage = await fetchJsonChecked<RawArcGisGeoJson>(
    PLATE_BOUNDARY_QUERY_URL,
    signal
  );
  validateArcGisGeoJsonResponse(firstPage);

  const rawFeatures: NonNullable<RawArcGisGeoJson['features']> = [
    ...(firstPage.features ?? []),
  ];

  const seenIds = new Set<string>();
  for (const f of rawFeatures) {
    if (f.id !== undefined && f.id !== null) {
      seenIds.add(String(f.id));
    }
  }

  // Handle ArcGIS transfer limit via resultOffset first, falling back to objectIds if needed
  if (isTransferLimitExceeded(firstPage)) {
    let offset = rawFeatures.length;
    let shouldFallbackToIds = false;
    const maxPages = 40;

    for (let page = 0; page < maxPages; page += 1) {
      const pageUrl = `${PLATE_BOUNDARY_QUERY_URL}&resultOffset=${offset}`;
      try {
        const pageData = await fetchJsonChecked<RawArcGisGeoJson>(
          pageUrl,
          signal
        );
        validateArcGisGeoJsonResponse(pageData);

        const pageFeatures = pageData.features ?? [];
        if (pageFeatures.length === 0) {
          break;
        }

        let addedInPage = 0;
        for (const f of pageFeatures) {
          const fid =
            f.id !== undefined && f.id !== null ? String(f.id) : null;
          if (fid && seenIds.has(fid)) {
            continue;
          }
          if (fid) {
            seenIds.add(fid);
          }
          rawFeatures.push(f);
          addedInPage += 1;
        }

        if (addedInPage === 0) {
          shouldFallbackToIds = true;
          break;
        }

        offset += pageFeatures.length;
        if (!isTransferLimitExceeded(pageData)) {
          break;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        shouldFallbackToIds = true;
        break;
      }
    }

    if (shouldFallbackToIds) {
      const idChunkFeatures = await fetchRemainingByObjectIds(seenIds, signal);
      rawFeatures.push(...idChunkFeatures);
    }
  }

  const normalized: PlateBoundaryGeoJsonFeature[] = [];
  for (let i = 0; i < rawFeatures.length; i += 1) {
    const item = normalizePlateFeature(rawFeatures[i], i);
    if (item) {
      normalized.push(item);
    }
  }

  if (normalized.length === 0) {
    throw new Error('표시 가능한 유효한 판 경계 선형 자료가 없습니다.');
  }

  return normalized;
}
