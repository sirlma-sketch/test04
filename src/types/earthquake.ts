export type PeriodKey = '24h' | '7d' | '30d';

export type DepthFilterKey =
  | 'all'
  | 'shallow'
  | 'intermediate'
  | 'deep'
  | 'unknown';

export interface UsgsGeoJsonFeature {
  type?: string;
  id?: string | number;
  properties?: {
    mag?: number | null;
    magType?: string | null;
    place?: string | null;
    time?: number | null;
    url?: string | null;
    type?: string | null;
    title?: string | null;
  } | null;
  geometry?: {
    type?: string;
    coordinates?: unknown[];
  } | null;
}

export interface UsgsGeoJsonResponse {
  type?: string;
  metadata?: {
    generated?: number | null;
    title?: string | null;
    count?: number | null;
  } | null;
  features?: UsgsGeoJsonFeature[];
}

export interface EarthquakeItem {
  id: string;
  lat: number;
  lng: number;
  depthKm: number | null;
  mag: number | null;
  magType: string | null;
  place: string | null;
  timeMs: number | null;
  usgsUrl: string | null;
}

export interface EarthquakeFetchResult {
  period: PeriodKey;
  earthquakes: EarthquakeItem[];
  totalEarthquakeFeatures: number;
  excludedInvalidCoordinatesCount: number;
  generatedAtMs: number | null;
  fetchedAtMs: number;
}

export type FeedStatus = 'loading' | 'ready' | 'error';
