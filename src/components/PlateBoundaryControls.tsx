import { AlertCircle, Layers, Loader2, RefreshCw } from 'lucide-react';
import type {
  PlateBoundaryStatus,
  PlateBoundaryType,
} from '../types/plateBoundary';
import { PLATE_STYLE_MAP, PLATE_TYPE_ORDER } from '../utils/plateBoundary';

interface PlateBoundaryControlsProps {
  showPlateBoundaries: boolean;
  enabledPlateTypes: Record<PlateBoundaryType, boolean>;
  plateStatus: PlateBoundaryStatus;
  plateErrorMessage: string | null;
  plateCount: number;
  onToggleShowPlateBoundaries: () => void;
  onTogglePlateType: (type: PlateBoundaryType) => void;
  onRetryLoadPlateBoundaries: () => void;
}

export function PlateBoundaryControls({
  showPlateBoundaries,
  enabledPlateTypes,
  plateStatus,
  plateErrorMessage,
  plateCount,
  onToggleShowPlateBoundaries,
  onTogglePlateType,
  onRetryLoadPlateBoundaries,
}: PlateBoundaryControlsProps) {
  return (
    <section
      aria-label="판 경계 레이어 설정"
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Layers className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">
              판 경계 레이어 (참고 모델)
            </h2>
            <p className="text-xs text-slate-500">
              기본값은 꺼짐입니다. 처음 켤 때만 USGS 판 경계 자료를 불러온 뒤 보관해 재사용합니다.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={showPlateBoundaries}
          onClick={onToggleShowPlateBoundaries}
          className={`inline-flex items-center gap-2 h-10 px-4 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
            showPlateBoundaries
              ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span>{showPlateBoundaries ? '판 경계 표시 켜짐' : '판 경계 표시 꺼짐'}</span>
        </button>
      </div>

      {/* Separate plate boundary loading/error status */}
      {plateStatus === 'loading' && (
        <div
          aria-live="polite"
          className="pt-2 border-t border-slate-100 flex items-center gap-2 text-xs sm:text-sm text-slate-700"
        >
          <Loader2
            className="w-4 h-4 text-sky-700 animate-spin shrink-0"
            aria-hidden="true"
          />
          <span>USGS 판 경계 GeoJSON 자료를 불러오는 중입니다...</span>
        </div>
      )}

      {plateStatus === 'error' && (
        <div
          aria-live="polite"
          className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
        >
          <div className="flex items-start gap-2 text-red-700 min-w-0">
            <AlertCircle
              className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-medium text-red-800">
                판 경계 자료를 불러오지 못했습니다. (지진 지도와 필터는 계속 사용할 수 있습니다.)
              </p>
              {plateErrorMessage && (
                <p className="text-xs text-slate-600 mt-0.5">
                  {plateErrorMessage}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onRetryLoadPlateBoundaries}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>판 경계 다시 불러오기</span>
          </button>
        </div>
      )}

      {showPlateBoundaries && (
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>경계 종류별 표시 선택</span>
            {plateStatus === 'ready' && (
              <span className="font-mono-tabular">
                불러온 경계 선형 {plateCount}개 보관 중
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {PLATE_TYPE_ORDER.map((type) => {
              const info = PLATE_STYLE_MAP[type];
              const checked = enabledPlateTypes[type];
              return (
                <label
                  key={type}
                  className={`inline-flex items-center gap-2 h-10 px-3 rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer select-none ${
                    checked
                      ? 'bg-slate-50 border-slate-300 text-slate-900 font-medium'
                      : 'bg-white border-slate-200 text-slate-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onTogglePlateType(type)}
                    className="w-4 h-4 accent-sky-700 cursor-pointer"
                  />
                  <svg
                    width="22"
                    height="8"
                    viewBox="0 0 22 8"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <line
                      x1="1"
                      y1="4"
                      x2="21"
                      y2="4"
                      stroke={info.color}
                      strokeWidth={info.weight}
                      strokeDasharray={info.dashArray}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="whitespace-nowrap">{info.labelKo}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
