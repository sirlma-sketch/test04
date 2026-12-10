import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Compass,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { FilterBar } from './components/FilterBar';
import { MapLegend } from './components/MapLegend';
import { PlateBoundaryControls } from './components/PlateBoundaryControls';
import {
  INITIAL_MAP_CENTER,
  INITIAL_MAP_ZOOM,
  type MapViewState,
  WorldMap,
} from './components/WorldMap';
import type {
  DepthFilterKey,
  EarthquakeFetchResult,
  EarthquakeItem,
  FeedStatus,
  PeriodKey,
} from './types/earthquake';
import type {
  PlateBoundaryGeoJsonFeature,
  PlateBoundaryStatus,
  PlateBoundaryType,
} from './types/plateBoundary';
import {
  DEFAULT_DEPTH_FILTER,
  DEFAULT_MIN_MAGNITUDE,
  DEFAULT_PERIOD,
  fetchUsgsEarthquakes,
  filterEarthquakes,
  formatDepthText,
  formatKstDateTime,
  formatMagnitudeText,
  getDepthFilterLabel,
  getDepthStyleInfo,
  getMaxValidMagnitude,
  getPeriodOption,
  PERIOD_CACHE_TTL_MS,
} from './utils/earthquake';
import {
  fetchPlateBoundaries,
  PLATE_BOUNDARY_SERVICE_URL,
} from './utils/plateBoundary';

function formatLatitude(lat: number): string {
  const abs = Math.abs(lat).toFixed(1);
  if (lat > 0.05) return `북위 ${abs}°`;
  if (lat < -0.05) return `남위 ${abs}°`;
  return `적도 0.0°`;
}

function formatLongitude(lng: number): string {
  const normalized = ((((lng + 180) % 360) + 360) % 360) - 180;
  const abs = Math.abs(normalized).toFixed(1);
  if (normalized > 0.05) return `동경 ${abs}°`;
  if (normalized < -0.05) return `서경 ${abs}°`;
  return `본초자오선 0.0°`;
}

interface PeriodCacheEntry {
  result: EarthquakeFetchResult;
  cachedAtMs: number;
}

const DEFAULT_ENABLED_PLATE_TYPES: Record<PlateBoundaryType, boolean> = {
  convergent: true,
  divergent: true,
  transform: true,
  other: true,
};

export default function App() {
  const [viewState, setViewState] = useState<MapViewState>({
    lat: INITIAL_MAP_CENTER[0],
    lng: INITIAL_MAP_CENTER[1],
    zoom: INITIAL_MAP_ZOOM,
  });
  const [resetSignal, setResetSignal] = useState(0);

  const [period, setPeriod] = useState<PeriodKey>(DEFAULT_PERIOD);
  const [minMagnitude, setMinMagnitude] = useState<number>(
    DEFAULT_MIN_MAGNITUDE
  );
  const [depthFilter, setDepthFilter] =
    useState<DepthFilterKey>(DEFAULT_DEPTH_FILTER);

  const [feedStatus, setFeedStatus] = useState<FeedStatus>('loading');
  const [feedData, setFeedData] = useState<EarthquakeFetchResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedEarthquake, setSelectedEarthquake] =
    useState<EarthquakeItem | null>(null);

  const cacheRef = useRef<Map<PeriodKey, PeriodCacheEntry>>(new Map());
  const requestIdRef = useRef(0);
  const activePeriodRef = useRef<PeriodKey>(period);
  const inFlightPeriodRef = useRef<PeriodKey | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  activePeriodRef.current = period;

  // Plate boundaries state (default OFF, lazy-loaded on first enable)
  const [showPlateBoundaries, setShowPlateBoundaries] = useState(false);
  const [enabledPlateTypes, setEnabledPlateTypes] = useState<
    Record<PlateBoundaryType, boolean>
  >(DEFAULT_ENABLED_PLATE_TYPES);
  const [plateStatus, setPlateStatus] = useState<PlateBoundaryStatus>('idle');
  const [plateFeatures, setPlateFeatures] = useState<
    PlateBoundaryGeoJsonFeature[] | null
  >(null);
  const [plateErrorMessage, setPlateErrorMessage] = useState<string | null>(
    null
  );
  const isFetchingPlatesRef = useRef(false);
  const plateAbortControllerRef = useRef<AbortController | null>(null);

  const loadPeriodFeed = useCallback(
    async (
      targetPeriod: PeriodKey,
      options: { forceRefresh?: boolean } = {}
    ) => {
      const { forceRefresh = false } = options;

      if (forceRefresh && inFlightPeriodRef.current === targetPeriod) {
        return;
      }

      if (!forceRefresh) {
        const cached = cacheRef.current.get(targetPeriod);
        if (cached && Date.now() - cached.cachedAtMs < PERIOD_CACHE_TTL_MS) {
          abortControllerRef.current?.abort();
          abortControllerRef.current = null;
          inFlightPeriodRef.current = null;
          requestIdRef.current += 1;

          setFeedData(cached.result);
          setFeedStatus('ready');
          setErrorMessage(null);
          return;
        }
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      inFlightPeriodRef.current = targetPeriod;

      const requestId = ++requestIdRef.current;

      setFeedStatus('loading');
      setErrorMessage(null);
      if (!forceRefresh) {
        setFeedData(null);
      }

      try {
        const result = await fetchUsgsEarthquakes(
          targetPeriod,
          controller.signal
        );

        cacheRef.current.set(targetPeriod, {
          result,
          cachedAtMs: Date.now(),
        });

        if (
          requestId !== requestIdRef.current ||
          activePeriodRef.current !== targetPeriod
        ) {
          return;
        }

        setFeedData(result);
        setFeedStatus('ready');
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }

        if (
          requestId !== requestIdRef.current ||
          activePeriodRef.current !== targetPeriod
        ) {
          return;
        }

        setFeedData(null);
        setSelectedEarthquake(null);
        setFeedStatus('error');
        setErrorMessage(
          error instanceof Error && error.message
            ? `요청 중 오류가 발생했습니다 (${error.message}).`
            : '네트워크 연결 상태를 확인한 뒤 다시 시도해 주세요.'
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          inFlightPeriodRef.current = null;
        }
      }
    },
    []
  );

  const loadPlateBoundaries = useCallback(async () => {
    if (isFetchingPlatesRef.current) {
      return;
    }

    isFetchingPlatesRef.current = true;
    setPlateStatus('loading');
    setPlateErrorMessage(null);

    const controller = new AbortController();
    plateAbortControllerRef.current = controller;

    try {
      const features = await fetchPlateBoundaries(controller.signal);
      setPlateFeatures(features);
      setPlateStatus('ready');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setPlateFeatures(null);
      setPlateStatus('error');
      setPlateErrorMessage(
        error instanceof Error && error.message
          ? `오류 내용: ${error.message}`
          : '네트워크 연결 또는 서비스 응답을 확인한 뒤 다시 시도해 주세요.'
      );
    } finally {
      if (plateAbortControllerRef.current === controller) {
        plateAbortControllerRef.current = null;
        isFetchingPlatesRef.current = false;
      }
    }
  }, []);

  useEffect(() => {
    void loadPeriodFeed(period, { forceRefresh: false });
  }, [period, loadPeriodFeed]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      inFlightPeriodRef.current = null;

      plateAbortControllerRef.current?.abort();
      plateAbortControllerRef.current = null;
      isFetchingPlatesRef.current = false;
    };
  }, []);

  const filteredEarthquakes = useMemo(() => {
    if (!feedData) {
      return [];
    }
    return filterEarthquakes(feedData.earthquakes, minMagnitude, depthFilter);
  }, [feedData, minMagnitude, depthFilter]);

  useEffect(() => {
    setSelectedEarthquake((prev) => {
      if (!prev) return null;
      return filteredEarthquakes.find((eq) => eq.id === prev.id) ?? null;
    });
  }, [filteredEarthquakes]);

  const handleViewChange = useCallback((nextView: MapViewState) => {
    setViewState(nextView);
  }, []);

  const handleResetView = () => {
    setResetSignal((prev) => prev + 1);
  };

  const handleRefreshClick = () => {
    void loadPeriodFeed(period, { forceRefresh: true });
  };

  const handleResetFilters = () => {
    setPeriod(DEFAULT_PERIOD);
    setMinMagnitude(DEFAULT_MIN_MAGNITUDE);
    setDepthFilter(DEFAULT_DEPTH_FILTER);
  };

  const handleSelectEarthquake = useCallback((earthquake: EarthquakeItem) => {
    setSelectedEarthquake(earthquake);
  }, []);

  const handleToggleShowPlateBoundaries = () => {
    setShowPlateBoundaries((prev) => {
      const next = !prev;
      if (next && (plateStatus === 'idle' || plateStatus === 'error')) {
        void loadPlateBoundaries();
      }
      return next;
    });
  };

  const handleTogglePlateType = (type: PlateBoundaryType) => {
    setEnabledPlateTypes((prev) => ({
      ...prev,
      [type]: !prev[type],
    }));
  };

  const maxValidMagnitude = useMemo(
    () => getMaxValidMagnitude(filteredEarthquakes),
    [filteredEarthquakes]
  );

  const hasNegativeDepth = useMemo(
    () =>
      filteredEarthquakes.some(
        (eq) => eq.depthKm !== null && eq.depthKm < 0
      ),
    [filteredEarthquakes]
  );

  const selectedDepthStyle = selectedEarthquake
    ? getDepthStyleInfo(selectedEarthquake.depthKm)
    : null;

  const isLoading = feedStatus === 'loading';
  const periodLabel = getPeriodOption(period).label;
  const depthLabel = getDepthFilterLabel(depthFilter);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 mb-1">
              <span>중학교 과학</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-sky-700">
                USGS {periodLabel} · 규모 2.5 이상 자료
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              지구는 지금 어디서 흔들릴까?
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRefreshClick}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-sky-700 rounded-lg hover:bg-sky-800 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              )}
              <span>데이터 새로고침</span>
            </button>

            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <span>처음 위치로</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
        <section aria-labelledby="intro-heading">
          <h2 id="intro-heading" className="sr-only">
            수업 활동 안내
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-4xl">
            미국 지질조사국(USGS)이 공개한 규모 2.5 이상 지진(earthquake) 자료를 기간, 최소 규모, 깊이 조건별로 살펴볼 수 있습니다.
            필요할 때 판 경계 레이어를 함께 켜서 지진 분포와 판 경계 참고 모델을 비교해 보세요.
          </p>
        </section>

        <FilterBar
          period={period}
          minMagnitude={minMagnitude}
          depthFilter={depthFilter}
          feedStatus={feedStatus}
          filteredCount={filteredEarthquakes.length}
          onPeriodChange={setPeriod}
          onMinMagnitudeChange={setMinMagnitude}
          onDepthFilterChange={setDepthFilter}
          onResetFilters={handleResetFilters}
        />

        <PlateBoundaryControls
          showPlateBoundaries={showPlateBoundaries}
          enabledPlateTypes={enabledPlateTypes}
          plateStatus={plateStatus}
          plateErrorMessage={plateErrorMessage}
          plateCount={plateFeatures?.length ?? 0}
          onToggleShowPlateBoundaries={handleToggleShowPlateBoundaries}
          onTogglePlateType={handleTogglePlateType}
          onRetryLoadPlateBoundaries={loadPlateBoundaries}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-start gap-5">
          <section
            aria-label="세계 지진 지도"
            className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-slate-700 font-mono-tabular">
                <Compass className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
                <span>{formatLatitude(viewState.lat)}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span>{formatLongitude(viewState.lng)}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span>확대 {viewState.zoom}단계</span>
              </div>
              <p className="text-xs text-slate-500">
                드래그하여 이동 · 휠 또는 두 손가락으로 확대·축소
              </p>
            </div>

            <WorldMap
              earthquakes={filteredEarthquakes}
              plateFeatures={plateFeatures}
              showPlateBoundaries={showPlateBoundaries}
              enabledPlateTypes={enabledPlateTypes}
              onSelectEarthquake={handleSelectEarthquake}
              onViewChange={handleViewChange}
              resetSignal={resetSignal}
            />
          </section>

          <div className="lg:col-span-4">
            <MapLegend
              maxValidMagnitude={maxValidMagnitude}
              hasNegativeDepth={hasNegativeDepth}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section
            aria-label="지진 데이터 상태"
            aria-live="polite"
            className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-4 space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              지진 데이터 상태
            </h2>

            {feedStatus === 'loading' && (
              <div className="flex items-start gap-3 text-slate-700">
                <Loader2
                  className="w-5 h-5 text-sky-700 animate-spin shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-900">
                    USGS {periodLabel} 지진 자료를 불러오는 중입니다...
                  </p>
                  <p className="text-xs text-slate-500">
                    자료를 가져오는 동안 동일 기간에 대한 중복 요청은 자동으로 차단됩니다.
                  </p>
                </div>
              </div>
            )}

            {feedStatus === 'error' && (
              <div className="flex items-start gap-3 text-red-700">
                <AlertCircle
                  className="w-5 h-5 text-red-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-red-800">
                    USGS 지진 자료를 불러오지 못했습니다.
                  </p>
                  <p className="text-xs text-slate-600">
                    {errorMessage ??
                      '네트워크 연결을 확인한 뒤 상단의 데이터 새로고침 버튼을 눌러 다시 시도해 주세요.'}
                  </p>
                </div>
              </div>
            )}

            {feedStatus === 'ready' && filteredEarthquakes.length === 0 && (
              <div className="flex items-start gap-3">
                <Info
                  className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-900">
                    현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를 낮춰 보세요.
                  </p>
                  <p className="text-xs text-slate-600 font-mono-tabular">
                    선택 조건({periodLabel} · 규모 {minMagnitude.toFixed(1)} 이상 · 깊이 {depthLabel}) 기준 0건 · 전체 원본 유효 좌표 {feedData?.earthquakes.length ?? 0}건 중 좌표 오류 제외 {feedData?.excludedInvalidCoordinatesCount ?? 0}건
                  </p>
                </div>
              </div>
            )}

            {feedStatus === 'ready' && filteredEarthquakes.length > 0 && (
              <div className="flex items-start gap-3">
                <Info
                  className="w-5 h-5 text-sky-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-900 font-mono-tabular">
                    조건에 맞는 지진: {filteredEarthquakes.length}건 · 유효한 규모 최댓값:{' '}
                    {maxValidMagnitude !== null
                      ? maxValidMagnitude.toFixed(1)
                      : '값 없음'}
                  </p>
                  <p className="text-xs text-slate-600 font-mono-tabular">
                    {periodLabel} 원본 유효 지진 {feedData?.earthquakes.length ?? 0}건 중 조건 일치 (유효하지 않은 좌표 제외 {feedData?.excludedInvalidCoordinatesCount ?? 0}건)
                  </p>
                  <p className="text-xs text-slate-500">
                    표시된 건수는 현재 지도 화면 영역만이 아니라 선택한 조건 전체에 대한 개수입니다.
                  </p>
                </div>
              </div>
            )}

            <dl className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <dt className="text-slate-500">USGS 데이터 생성 시각</dt>
                <dd className="text-slate-800 font-mono-tabular">
                  {feedData && feedData.generatedAtMs !== null
                    ? formatKstDateTime(feedData.generatedAtMs)
                    : '수신된 자료 없음'}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <dt className="text-slate-500">앱에서 마지막으로 받은 시각</dt>
                <dd className="text-slate-800 font-mono-tabular">
                  {feedData
                    ? formatKstDateTime(feedData.fetchedAtMs)
                    : '수신된 자료 없음'}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-label="선택한 지진 정보"
            className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-4 space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              선택한 지진 상세 정보
            </h2>

            {selectedEarthquake && selectedDepthStyle ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2">
                  <MapPin
                    className="w-4 h-4 text-slate-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-slate-900 leading-snug">
                    {selectedEarthquake.place ?? '위치 설명 정보가 없습니다.'}
                  </p>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <dt className="text-slate-500">규모 및 종류</dt>
                    <dd className="text-slate-900 font-medium font-mono-tabular mt-0.5">
                      {formatMagnitudeText(
                        selectedEarthquake.mag,
                        selectedEarthquake.magType
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">깊이 및 구간</dt>
                    <dd className="text-slate-900 font-medium font-mono-tabular mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        aria-hidden="true"
                        className="shrink-0"
                      >
                        <circle
                          cx="6"
                          cy="6"
                          r="5"
                          fill={selectedDepthStyle.fillColor}
                          stroke={selectedDepthStyle.strokeColor}
                          strokeWidth="1"
                        />
                      </svg>
                      <span>{formatDepthText(selectedEarthquake.depthKm)}</span>
                      <span className="text-slate-500 font-sans">
                        ({selectedDepthStyle.label} · {selectedDepthStyle.colorName})
                      </span>
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500">발생 시각</dt>
                    <dd className="text-slate-900 font-medium font-mono-tabular mt-0.5">
                      {formatKstDateTime(selectedEarthquake.timeMs)}
                    </dd>
                  </div>
                </dl>

                {selectedEarthquake.depthKm !== null &&
                  selectedEarthquake.depthKm < 0 && (
                    <p className="text-xs text-slate-600">
                      음수 깊이는 기준면·추정값과 관련될 수 있어 0으로 바꾸지 않고 원자료 값을 그대로 표시했습니다.
                    </p>
                  )}

                <div className="pt-2 border-t border-slate-100 text-xs">
                  {selectedEarthquake.usgsUrl ? (
                    <a
                      href={selectedEarthquake.usgsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-sky-700 underline hover:text-sky-900"
                    >
                      <span>USGS 상세 페이지 열기</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-slate-500">
                      유효한 USGS 상세 페이지 링크가 없습니다.
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500 leading-relaxed">
                지도 위에 표시된 원 하나를 누르면 위치 설명, 규모(종류 포함), 깊이 및 깊이 구간, 한국시간(KST) 발생 시각과 USGS 상세 링크를 이곳과 지도 말풍선에서 확인할 수 있습니다.
              </p>
            )}
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            지진 자료: USGS Earthquake Hazards Program · 판 경계:{' '}
            <a
              href={PLATE_BOUNDARY_SERVICE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-700 underline hover:text-sky-900"
            >
              USGS Tectonic Plate Boundaries
            </a>{' '}
            (원자료: Peter Bird, 2003)
          </span>
          <span>
            지도 데이터:{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-700 underline hover:text-sky-900"
            >
              © OpenStreetMap contributors
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
