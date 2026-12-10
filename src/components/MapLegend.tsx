import {
  DEPTH_STYLE_MAP,
  DEPTH_STYLE_ORDER,
  getEarthquakeRadius,
} from '../utils/earthquake';
import {
  PLATE_BOUNDARY_SERVICE_URL,
  PLATE_STYLE_MAP,
  PLATE_TYPE_ORDER,
} from '../utils/plateBoundary';

interface MapLegendProps {
  maxValidMagnitude: number | null;
  hasNegativeDepth: boolean;
}

const MAGNITUDE_SAMPLES: Array<{ label: string; mag: number | null }> = [
  { label: '규모 2.5 (또는 값 없음)', mag: 2.5 },
  { label: '규모 4.5', mag: 4.5 },
  { label: '규모 6.5', mag: 6.5 },
  { label: '규모 8.5 이상', mag: 8.5 },
];

export function MapLegend({
  maxValidMagnitude,
  hasNegativeDepth,
}: MapLegendProps) {
  return (
    <aside
      aria-label="지도 범례"
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-5 shadow-xs"
    >
      <section aria-labelledby="depth-legend-heading" className="space-y-3">
        <div className="space-y-1">
          <h2
            id="depth-legend-heading"
            className="text-sm font-semibold text-slate-900"
          >
            지진 깊이 원 색 범례
          </h2>
          <p className="text-xs text-slate-500">
            진원 깊이에 따라 지진 원의 색이 구분됩니다.
          </p>
        </div>

        <ul className="space-y-2">
          {DEPTH_STYLE_ORDER.map((categoryId) => {
            const item = DEPTH_STYLE_MAP[categoryId];
            return (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 18 18"
                    className="shrink-0"
                    aria-hidden="true"
                  >
                    <circle
                      cx="9"
                      cy="9"
                      r="7"
                      fill={item.fillColor}
                      fillOpacity="0.78"
                      stroke={item.strokeColor}
                      strokeWidth="1.5"
                    />
                  </svg>
                  <span className="text-slate-800 font-medium">
                    {item.label}
                  </span>
                </div>
                <span className="text-xs text-slate-500 shrink-0">
                  {item.colorName}
                </span>
              </li>
            );
          })}
        </ul>

        <p className="text-xs text-slate-500 leading-relaxed">
          {hasNegativeDepth
            ? '현재 자료에 음수 깊이 값이 포함되어 있습니다. 음수 깊이는 기준면(해수면 등)이나 깊이 추정값과 관련될 수 있어 0으로 바꾸지 않고 원자료 값을 유지합니다.'
            : '원자료에 음수 깊이가 포함된 경우 기준면이나 추정값과 관련될 수 있어 0으로 바꾸지 않고 그대로 표시합니다.'}
        </p>
      </section>

      <div className="border-t border-slate-200" />

      <section aria-labelledby="magnitude-legend-heading" className="space-y-3">
        <div className="space-y-1">
          <h2
            id="magnitude-legend-heading"
            className="text-sm font-semibold text-slate-900"
          >
            지진 규모 원 크기 범례
          </h2>
          <p className="text-xs text-slate-500">
            원의 화면상 반지름으로 지진 규모를 비교합니다.
          </p>
        </div>

        <ul className="space-y-2">
          {MAGNITUDE_SAMPLES.map((sample) => {
            const radius = getEarthquakeRadius(sample.mag);
            return (
              <li
                key={sample.label}
                className="flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-11 flex items-center justify-center shrink-0">
                    <svg
                      width="48"
                      height="48"
                      viewBox="0 0 48 48"
                      aria-hidden="true"
                    >
                      <circle
                        cx="24"
                        cy="24"
                        r={radius}
                        fill="#94a3b8"
                        fillOpacity="0.45"
                        stroke="#475569"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </div>
                  <span className="text-slate-800">{sample.label}</span>
                </div>
                <span className="text-xs text-slate-500 font-mono-tabular shrink-0">
                  반지름 {radius.toFixed(0)}px
                </span>
              </li>
            );
          })}
        </ul>

        <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between gap-2 text-xs">
          <span className="text-slate-500">유효한 규모 최댓값</span>
          <span className="text-slate-900 font-semibold font-mono-tabular">
            {maxValidMagnitude !== null
              ? maxValidMagnitude.toFixed(1)
              : '값 없음'}
          </span>
        </div>

        <div className="space-y-2 text-xs text-slate-600 leading-relaxed pt-1">
          <p>
            반지름 식은 화면에서의 시각적 비교를 위한 것이며, 실제 지진 에너지 비율이나 피해 반경을 뜻하지 않습니다.
          </p>
          <p className="text-slate-700 font-medium">
            규모는 지진의 크기를 나타내는 값이고, 진도는 장소에 따라 달라지는 흔들림의 정도입니다.
          </p>
        </div>
      </section>

      <div className="border-t border-slate-200" />

      <section aria-labelledby="plate-legend-heading" className="space-y-3">
        <div className="space-y-1">
          <h2
            id="plate-legend-heading"
            className="text-sm font-semibold text-slate-900"
          >
            판 경계 선 범례
          </h2>
          <p className="text-xs text-slate-500">
            색상과 선 모양(실선·점선)으로 판 경계 종류를 구분합니다.
          </p>
        </div>

        <ul className="space-y-2">
          {PLATE_TYPE_ORDER.map((type) => {
            const item = PLATE_STYLE_MAP[type];
            return (
              <li
                key={item.type}
                className="flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <svg
                    width="32"
                    height="10"
                    viewBox="0 0 32 10"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <line
                      x1="1"
                      y1="5"
                      x2="31"
                      y2="5"
                      stroke={item.color}
                      strokeWidth={item.weight}
                      strokeDasharray={item.dashArray}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="text-slate-800 font-medium">
                    {item.labelKo}
                  </span>
                </div>
                <span className="text-xs text-slate-500 shrink-0">
                  {item.description}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="space-y-2 text-xs text-slate-600 leading-relaxed pt-1">
          <p className="text-slate-700 font-medium">
            판 경계는 참고 모델입니다. 지진은 판 내부에서도 발생할 수 있으며, 이 지도는 미래 지진을 예측하지 않습니다.
          </p>
          <p className="text-slate-500">
            자료 출처:{' '}
            <a
              href={PLATE_BOUNDARY_SERVICE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-700 underline hover:text-sky-900"
            >
              USGS Tectonic Plate Boundaries
            </a>{' '}
            · 원자료: Peter Bird (2003)
          </p>
        </div>
      </section>
    </aside>
  );
}
