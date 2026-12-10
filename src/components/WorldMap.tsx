import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { FeatureCollection, LineString, MultiLineString } from 'geojson';
import type { EarthquakeItem } from '../types/earthquake';
import type {
  PlateBoundaryFeatureProperties,
  PlateBoundaryGeoJsonFeature,
  PlateBoundaryType,
} from '../types/plateBoundary';
import {
  formatDepthText,
  formatKstDateTime,
  formatMagnitudeText,
  getDepthStyleInfo,
  getEarthquakeRadius,
} from '../utils/earthquake';
import { PLATE_STYLE_MAP, PLATE_TYPE_ORDER } from '../utils/plateBoundary';

export interface MapViewState {
  lat: number;
  lng: number;
  zoom: number;
}

export const INITIAL_MAP_CENTER: [number, number] = [20, 0];
export const INITIAL_MAP_ZOOM = 2;
export const FIXED_MIN_ZOOM = 2;
export const FIXED_ZOOM_SNAP = 1;

interface WorldMapProps {
  earthquakes: EarthquakeItem[];
  plateFeatures: PlateBoundaryGeoJsonFeature[] | null;
  showPlateBoundaries: boolean;
  enabledPlateTypes: Record<PlateBoundaryType, boolean>;
  onSelectEarthquake?: (earthquake: EarthquakeItem) => void;
  onViewChange?: (view: MapViewState) => void;
  resetSignal?: number;
}

function createPopupRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement('div');
  row.style.display = 'flex';
  row.style.justifyContent = 'space-between';
  row.style.gap = '12px';
  row.style.fontSize = '12px';
  row.style.lineHeight = '1.5';

  const labelEl = document.createElement('span');
  labelEl.style.color = '#64748b';
  labelEl.style.flexShrink = '0';
  labelEl.textContent = label;

  const valueEl = document.createElement('span');
  valueEl.style.color = '#0f172a';
  valueEl.style.fontWeight = '500';
  valueEl.style.textAlign = 'right';
  valueEl.textContent = value;

  row.appendChild(labelEl);
  row.appendChild(valueEl);
  return row;
}

function createEarthquakePopupElement(eq: EarthquakeItem): HTMLElement {
  const depthInfo = getDepthStyleInfo(eq.depthKm);

  const root = document.createElement('div');
  root.style.minWidth = '235px';
  root.style.maxWidth = '300px';
  root.style.fontFamily = 'var(--font-sans)';
  root.style.color = '#0f172a';

  const titleEl = document.createElement('p');
  titleEl.style.margin = '0 0 8px 0';
  titleEl.style.fontSize = '13px';
  titleEl.style.fontWeight = '600';
  titleEl.style.lineHeight = '1.4';
  titleEl.style.color = '#0f172a';
  titleEl.textContent = eq.place ?? '위치 설명 정보가 없습니다.';
  root.appendChild(titleEl);

  const listEl = document.createElement('div');
  listEl.style.display = 'flex';
  listEl.style.flexDirection = 'column';
  listEl.style.gap = '4px';
  listEl.style.paddingTop = '6px';
  listEl.style.borderTop = '1px solid #e2e8f0';

  listEl.appendChild(
    createPopupRow('규모', formatMagnitudeText(eq.mag, eq.magType))
  );
  listEl.appendChild(createPopupRow('깊이', formatDepthText(eq.depthKm)));
  listEl.appendChild(
    createPopupRow('깊이 구간', `${depthInfo.label} (${depthInfo.colorName})`)
  );
  listEl.appendChild(createPopupRow('발생 시각', formatKstDateTime(eq.timeMs)));
  root.appendChild(listEl);

  if (eq.depthKm !== null && eq.depthKm < 0) {
    const noteEl = document.createElement('p');
    noteEl.style.margin = '6px 0 0 0';
    noteEl.style.fontSize = '11px';
    noteEl.style.lineHeight = '1.4';
    noteEl.style.color = '#475569';
    noteEl.textContent =
      '음수 깊이는 기준면·추정값과 관련될 수 있어 원자료 값을 그대로 표시했습니다.';
    root.appendChild(noteEl);
  }

  const linkWrap = document.createElement('div');
  linkWrap.style.marginTop = '8px';
  linkWrap.style.paddingTop = '6px';
  linkWrap.style.borderTop = '1px solid #e2e8f0';
  linkWrap.style.fontSize = '12px';

  if (eq.usgsUrl) {
    const anchor = document.createElement('a');
    anchor.href = eq.usgsUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.color = '#0284c7';
    anchor.style.fontWeight = '500';
    anchor.style.textDecoration = 'underline';
    anchor.textContent = 'USGS 상세 페이지 보기 ↗';
    linkWrap.appendChild(anchor);
  } else {
    const noLink = document.createElement('span');
    noLink.style.color = '#64748b';
    noLink.textContent = '유효한 USGS 상세 페이지 링크가 없습니다.';
    linkWrap.appendChild(noLink);
  }

  root.appendChild(linkWrap);
  return root;
}

function createPlatePopupElement(
  props: PlateBoundaryFeatureProperties
): HTMLElement {
  const styleInfo = PLATE_STYLE_MAP[props.boundaryType];

  const root = document.createElement('div');
  root.style.minWidth = '210px';
  root.style.maxWidth = '280px';
  root.style.fontFamily = 'var(--font-sans)';
  root.style.color = '#0f172a';

  const titleEl = document.createElement('p');
  titleEl.style.margin = '0 0 6px 0';
  titleEl.style.fontSize = '13px';
  titleEl.style.fontWeight = '600';
  titleEl.style.lineHeight = '1.4';
  titleEl.style.color = '#0f172a';
  titleEl.textContent = '판 경계 정보';
  root.appendChild(titleEl);

  const listEl = document.createElement('div');
  listEl.style.display = 'flex';
  listEl.style.flexDirection = 'column';
  listEl.style.gap = '4px';
  listEl.style.paddingTop = '6px';
  listEl.style.borderTop = '1px solid #e2e8f0';

  listEl.appendChild(
    createPopupRow(
      '경계 종류',
      `${props.boundaryLabelKo} (${styleInfo.description})`
    )
  );
  listEl.appendChild(
    createPopupRow('이름(NAME)', props.name ?? '기록된 이름 없음')
  );
  root.appendChild(listEl);

  return root;
}

export function WorldMap({
  earthquakes,
  plateFeatures,
  showPlateBoundaries,
  enabledPlateTypes,
  onSelectEarthquake,
  onViewChange,
  resetSignal = 0,
}: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const plateRootLayerRef = useRef<L.LayerGroup | null>(null);
  const plateTypeLayersRef = useRef<Map<PlateBoundaryType, L.GeoJSON>>(
    new Map()
  );

  const onViewChangeRef = useRef(onViewChange);
  const onSelectEarthquakeRef = useRef(onSelectEarthquake);

  useEffect(() => {
    onViewChangeRef.current = onViewChange;
  }, [onViewChange]);

  useEffect(() => {
    onSelectEarthquakeRef.current = onSelectEarthquake;
  }, [onSelectEarthquake]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    const map = L.map(container, {
      center: INITIAL_MAP_CENTER,
      zoom: INITIAL_MAP_ZOOM,
      minZoom: FIXED_MIN_ZOOM,
      maxZoom: 18,
      zoomSnap: FIXED_ZOOM_SNAP,
      zoomDelta: 1,
      scrollWheelZoom: true,
      touchZoom: true,
      dragging: true,
      doubleClickZoom: true,
      boxZoom: true,
      keyboard: true,
      attributionControl: true,
    });

    // Dedicated lower pane so plate boundary lines stay underneath earthquake circles
    const platePane = map.createPane('plateBoundariesPane');
    platePane.style.zIndex = '350';

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 18,
    }).addTo(map);

    const plateRootLayer = L.layerGroup();
    const markersLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    plateRootLayerRef.current = plateRootLayer;
    markersLayerRef.current = markersLayer;

    const syncViewState = () => {
      const center = map.getCenter();
      onViewChangeRef.current?.({
        lat: center.lat,
        lng: center.lng,
        zoom: map.getZoom(),
      });
    };

    syncViewState();
    map.on('moveend zoomend', syncViewState);

    // Prevent horizontal/vertical drift when scrolling down at minZoom
    const handleWheelCapture = (event: WheelEvent) => {
      const zoomSnap =
        typeof map.options.zoomSnap === 'number'
          ? map.options.zoomSnap
          : FIXED_ZOOM_SNAP;

      if (
        event.deltaY > 0 &&
        map.getZoom() - zoomSnap < map.getMinZoom()
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    container.addEventListener('wheel', handleWheelCapture, {
      capture: true,
      passive: false,
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      container.removeEventListener('wheel', handleWheelCapture, {
        capture: true,
      });
      map.off('moveend zoomend', syncViewState);
      markersLayer.clearLayers();
      plateRootLayer.clearLayers();
      plateTypeLayersRef.current.clear();
      map.remove();
      plateRootLayerRef.current = null;
      markersLayerRef.current = null;
      mapRef.current = null;
    };
  }, []);

  // Build reusable L.geoJSON layers once when plateFeatures is fetched
  useEffect(() => {
    const plateRootLayer = plateRootLayerRef.current;
    if (!plateRootLayer) {
      return;
    }

    plateRootLayer.clearLayers();
    plateTypeLayersRef.current.clear();

    if (!plateFeatures || plateFeatures.length === 0) {
      return;
    }

    for (const boundaryType of PLATE_TYPE_ORDER) {
      const featuresOfType = plateFeatures.filter(
        (feature) => feature.properties.boundaryType === boundaryType
      );
      if (featuresOfType.length === 0) {
        continue;
      }

      const styleInfo = PLATE_STYLE_MAP[boundaryType];
      const featureCollection: FeatureCollection<
        LineString | MultiLineString,
        PlateBoundaryFeatureProperties
      > = {
        type: 'FeatureCollection',
        features: featuresOfType,
      };
      const geoJsonLayer = L.geoJSON(
        featureCollection,
        {
          pane: 'plateBoundariesPane',
          style: () => ({
            color: styleInfo.color,
            weight: styleInfo.weight,
            opacity: styleInfo.opacity,
            dashArray: styleInfo.dashArray,
            lineCap: 'round',
            lineJoin: 'round',
          }),
          onEachFeature: (feature, layer) => {
            const props =
              feature.properties as PlateBoundaryFeatureProperties | null;
            if (props) {
              layer.bindPopup(createPlatePopupElement(props), {
                maxWidth: 300,
              });
            }
          },
        }
      );

      plateTypeLayersRef.current.set(boundaryType, geoJsonLayer);
    }
  }, [plateFeatures]);

  // Toggle visibility and per-type layers without recreating or refetching
  useEffect(() => {
    const map = mapRef.current;
    const plateRootLayer = plateRootLayerRef.current;
    if (!map || !plateRootLayer) {
      return;
    }

    if (!showPlateBoundaries) {
      if (map.hasLayer(plateRootLayer)) {
        map.removeLayer(plateRootLayer);
      }
      return;
    }

    if (!map.hasLayer(plateRootLayer)) {
      plateRootLayer.addTo(map);
    }

    for (const boundaryType of PLATE_TYPE_ORDER) {
      const layer = plateTypeLayersRef.current.get(boundaryType);
      if (!layer) {
        continue;
      }

      const shouldShow = enabledPlateTypes[boundaryType];
      if (shouldShow && !plateRootLayer.hasLayer(layer)) {
        plateRootLayer.addLayer(layer);
      } else if (!shouldShow && plateRootLayer.hasLayer(layer)) {
        plateRootLayer.removeLayer(layer);
      }
    }
  }, [plateFeatures, showPlateBoundaries, enabledPlateTypes]);

  // Render earthquake circleMarkers in overlayPane (above plateBoundariesPane)
  useEffect(() => {
    const markersLayer = markersLayerRef.current;
    if (!markersLayer) {
      return;
    }

    markersLayer.clearLayers();

    for (const eq of earthquakes) {
      const radius = getEarthquakeRadius(eq.mag);
      const depthStyle = getDepthStyleInfo(eq.depthKm);

      // Leaflet circleMarker expects [latitude, longitude]
      const circle = L.circleMarker([eq.lat, eq.lng], {
        radius,
        color: depthStyle.strokeColor,
        weight: 1.5,
        fillColor: depthStyle.fillColor,
        fillOpacity: 0.72,
      });

      const popupNode = createEarthquakePopupElement(eq);
      circle.bindPopup(popupNode, { maxWidth: 320 });

      circle.on('click', () => {
        onSelectEarthquakeRef.current?.(eq);
      });

      circle.addTo(markersLayer);
    }
  }, [earthquakes]);

  useEffect(() => {
    if (resetSignal === 0 || !mapRef.current) {
      return;
    }
    mapRef.current.setView(INITIAL_MAP_CENTER, INITIAL_MAP_ZOOM, {
      animate: true,
    });
  }, [resetSignal]);

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        aria-label="세계 지진 지도 탐색 영역"
        className="w-full h-[420px] sm:h-[520px] lg:h-[600px] bg-sky-100"
      />
    </div>
  );
}
