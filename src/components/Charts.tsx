import {useState} from 'react';

interface DualBarPoint {
  label: string;
  primary: number;
  secondary: number;
}

interface DualBarChartProps {
  data: DualBarPoint[];
  primaryLabel: string;
  secondaryLabel: string;
  primaryColor?: string;
  secondaryColor?: string;
  height?: number;
}

export function DualBarChart({
  data,
  primaryLabel,
  secondaryLabel,
  primaryColor = '#0D1B38',
  secondaryColor = '#1D63ED',
  height = 220,
}: DualBarChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const maxVal = Math.max(...data.flatMap((d) => [d.primary, d.secondary]), 1);
  const roundedMax = Math.ceil(maxVal / 1000) * 1000;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm" style={{backgroundColor: primaryColor}} />
            <span>{primaryLabel}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm" style={{backgroundColor: secondaryColor}} />
            <span>{secondaryLabel}</span>
          </span>
        </div>
        {hovered !== null && (
          <div className="text-xs text-[#071022] tabular-nums flex items-center gap-3">
            <span className="font-semibold">{data[hovered].label}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              {primaryLabel}: <strong>{data[hovered].primary.toLocaleString('en-US')}</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-[#1D63ED]">
              {secondaryLabel}: <strong>{data[hovered].secondary.toLocaleString('en-US')}</strong>
            </span>
          </div>
        )}
      </div>

      <div className="relative" style={{height}}>
        {/* Subtle horizontal guide lines */}
        {[0, 0.33, 0.66, 1].map((t) => (
          <div
            key={t}
            className="absolute inset-x-0 border-t border-slate-100 flex items-center"
            style={{top: `${t * 100}%`}}
          >
            <span className="text-[11px] text-slate-400 tabular-nums -translate-y-2.5 bg-white pl-2">
              {Math.round(roundedMax * (1 - t)).toLocaleString('en-US')}
            </span>
          </div>
        ))}

        {/* Bars */}
        <div className="absolute inset-0 pt-2 pb-6 pr-12 flex items-end justify-between gap-2 sm:gap-4">
          {data.map((d, idx) => {
            const h1 = Math.max(4, Math.round((d.primary / roundedMax) * 100));
            const h2 = Math.max(4, Math.round((d.secondary / roundedMax) * 100));
            const isActive = hovered === idx;
            return (
              <button
                key={d.label}
                type="button"
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(idx)}
                onBlur={() => setHovered(null)}
                className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus-visible:outline-none"
                aria-label={`${d.label}: ${d.primary} و ${d.secondary}`}
              >
                <div className="w-full flex-1 flex items-end justify-center gap-1 sm:gap-1.5">
                  <span
                    className={`w-2.5 sm:w-4 rounded-t-sm transition-opacity duration-150 ${
                      hovered !== null && !isActive ? 'opacity-45' : 'opacity-100'
                    }`}
                    style={{height: `${h1}%`, backgroundColor: primaryColor}}
                  />
                  <span
                    className={`w-2.5 sm:w-4 rounded-t-sm transition-opacity duration-150 ${
                      hovered !== null && !isActive ? 'opacity-45' : 'opacity-100'
                    }`}
                    style={{height: `${h2}%`, backgroundColor: secondaryColor}}
                  />
                </div>
                <span
                  className={`mt-2 text-[11px] sm:text-xs whitespace-nowrap transition-colors ${
                    isActive ? 'text-[#071022] font-semibold' : 'text-slate-500'
                  }`}
                >
                  {d.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface AreaTrendChartProps {
  labels: string[];
  values: number[];
  unit?: string;
  color?: string;
  height?: number;
}

export function AreaTrendChart({
  labels,
  values,
  unit = '',
  color = '#1D63ED',
  height = 220,
}: AreaTrendChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const w = 640;
  const h = 190;
  const padX = 20;
  const padY = 18;
  const maxVal = Math.max(...values, 1) * 1.12;
  const minVal = Math.min(...values) * 0.78;
  const span = Math.max(maxVal - minVal, 1);

  const pts = values.map((v, i) => {
    const x = padX + (i * (w - padX * 2)) / Math.max(values.length - 1, 1);
    const y = h - padY - ((v - minVal) / span) * (h - padY * 2);
    return {x, y, v, label: labels[i]};
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${h - padY} L ${pts[0].x.toFixed(1)} ${h - padY} Z`;

  return (
    <div className="w-full" dir="ltr">
      <div className="flex items-center justify-between min-h-[24px] mb-2" dir="rtl">
        <span className="text-xs text-slate-500">الأداء الشهري</span>
        {hovered !== null ? (
          <span className="text-xs font-semibold text-[#071022] tabular-nums">
            {pts[hovered].label}: {pts[hovered].v.toLocaleString('en-US')} {unit}
          </span>
        ) : (
          <span className="text-xs text-slate-400">مرّر المؤشر لعرض التفاصيل</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full overflow-visible"
        style={{height}}
        onMouseLeave={() => setHovered(null)}
      >
        <defs>
          <linearGradient id="wafrAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.20" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((t) => {
          const y = padY + (h - padY * 2) * t;
          return (
            <line
              key={t}
              x1={padX}
              x2={w - padX}
              y1={y}
              y2={y}
              stroke="#E2E8F0"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          );
        })}

        <path d={areaPath} fill="url(#wafrAreaGrad)" />
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {pts.map((p, i) => (
          <g
            key={p.label}
            className="cursor-pointer"
            onMouseEnter={() => setHovered(i)}
            onClick={() => setHovered(i)}
          >
            <rect x={p.x - 28} y={0} width={56} height={h} fill="transparent" />
            {hovered === i && (
              <line
                x1={p.x}
                x2={p.x}
                y1={padY}
                y2={h - padY}
                stroke={color}
                strokeOpacity="0.35"
                strokeWidth="1"
              />
            )}
            <circle
              cx={p.x}
              cy={p.y}
              r={hovered === i ? 5.5 : 3.5}
              fill="#FFFFFF"
              stroke={color}
              strokeWidth="2.2"
            />
          </g>
        ))}
      </svg>

      <div className="flex items-center justify-between px-3 mt-1 text-xs text-slate-500">
        {labels.map((lbl, i) => (
          <span
            key={lbl}
            className={hovered === i ? 'text-[#071022] font-semibold' : ''}
          >
            {lbl}
          </span>
        ))}
      </div>
    </div>
  );
}
