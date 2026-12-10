import { RotateCcw } from 'lucide-react';
import type { DepthFilterKey, FeedStatus, PeriodKey } from '../types/earthquake';
import {
  DEFAULT_DEPTH_FILTER,
  DEFAULT_MIN_MAGNITUDE,
  DEFAULT_PERIOD,
  DEPTH_FILTER_OPTIONS,
  getDepthFilterLabel,
  getPeriodOption,
  MIN_MAGNITUDE_OPTIONS,
  PERIOD_OPTIONS,
} from '../utils/earthquake';

interface FilterBarProps {
  period: PeriodKey;
  minMagnitude: number;
  depthFilter: DepthFilterKey;
  feedStatus: FeedStatus;
  filteredCount: number;
  onPeriodChange: (period: PeriodKey) => void;
  onMinMagnitudeChange: (minMagnitude: number) => void;
  onDepthFilterChange: (depthFilter: DepthFilterKey) => void;
  onResetFilters: () => void;
}

export function FilterBar({
  period,
  minMagnitude,
  depthFilter,
  feedStatus,
  filteredCount,
  onPeriodChange,
  onMinMagnitudeChange,
  onDepthFilterChange,
  onResetFilters,
}: FilterBarProps) {
  const isDefaultFilters =
    period === DEFAULT_PERIOD &&
    minMagnitude === DEFAULT_MIN_MAGNITUDE &&
    depthFilter === DEFAULT_DEPTH_FILTER;

  const periodLabel = getPeriodOption(period).label;
  const depthLabel = getDepthFilterLabel(depthFilter);

  return (
    <section
      aria-label="지진 조회 조건 필터"
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 shadow-xs"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4 sm:gap-5">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-600">
              기간
            </span>
            <div
              role="group"
              aria-label="기간 선택"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200"
            >
              {PERIOD_OPTIONS.map((option) => {
                const isActive = period === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onPeriodChange(option.key)}
                    className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="min-magnitude-select"
              className="block text-xs font-medium text-slate-600"
            >
              최소 규모
            </label>
            <select
              id="min-magnitude-select"
              value={minMagnitude}
              onChange={(e) => onMinMagnitudeChange(Number(e.target.value))}
              className="h-10 px-3 text-xs sm:text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 font-mono-tabular cursor-pointer"
            >
              {MIN_MAGNITUDE_OPTIONS.map((mag) => (
                <option key={mag} value={mag}>
                  {mag.toFixed(1)} 이상
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="depth-filter-select"
              className="block text-xs font-medium text-slate-600"
            >
              깊이
            </label>
            <select
              id="depth-filter-select"
              value={depthFilter}
              onChange={(e) =>
                onDepthFilterChange(e.target.value as DepthFilterKey)
              }
              className="h-10 px-3 text-xs sm:text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 cursor-pointer"
            >
              {DEPTH_FILTER_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetFilters}
          disabled={isDefaultFilters}
          className="inline-flex items-center gap-2 h-10 px-4 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-400 disabled:bg-slate-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span>조건 초기화</span>
        </button>
      </div>

      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1.5 text-xs sm:text-sm">
        <div className="text-slate-700">
          <span className="text-slate-500">현재 조건: </span>
          <span className="font-medium text-slate-900">
            {periodLabel} · 최소 규모 {minMagnitude.toFixed(1)} 이상 · 깊이{' '}
            {depthLabel}
          </span>
        </div>

        <div className="text-slate-700">
          {feedStatus === 'ready' && (
            <span className="font-semibold text-slate-900 font-mono-tabular">
              조건에 맞는 지진: {filteredCount}건
            </span>
          )}
          {feedStatus === 'loading' && (
            <span className="text-slate-500">자료 불러오는 중...</span>
          )}
          {feedStatus === 'error' && (
            <span className="text-red-700 font-medium">
              자료 불러오기 실패 (개수 산출 불가)
            </span>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-500">
        조건에 맞는 지진 수는 현재 지도 화면 안쪽의 개수가 아니라, 선택한 기간·규모·깊이 조건 전체에 해당하는 개수입니다.
      </p>
    </section>
  );
}
