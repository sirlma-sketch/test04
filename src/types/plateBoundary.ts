import type { LineString, MultiLineString } from 'geojson';

export type PlateBoundaryType =
  | 'convergent'
  | 'divergent'
  | 'transform'
  | 'other';

export interface PlateBoundaryFeatureProperties {
  name: string | null;
  rawLabel: string | null;
  boundaryType: PlateBoundaryType;
  boundaryLabelKo: string;
}

export interface PlateBoundaryGeoJsonFeature {
  type: 'Feature';
  id?: string | number;
  properties: PlateBoundaryFeatureProperties;
  geometry: LineString | MultiLineString;
}

export type PlateBoundaryStatus = 'idle' | 'loading' | 'ready' | 'error';
