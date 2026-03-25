import { useMemo } from 'react';

interface BoxPlotData {
  label: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  outliers: number[];
  mean: number;
}

interface BoxPlotChartProps {
  title: string;
  unit: string;
  data: BoxPlotData[];
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function calcBoxPlotData(label: string, values: number[]): BoxPlotData | null {
  const filtered = values.filter(v => v > 0);
  if (filtered.length === 0) return null;

  const sorted = [...filtered].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const outliers = sorted.filter(v => v < lowerFence || v > upperFence);
  const whiskerMin = sorted.find(v => v >= lowerFence) || sorted[0];
  const whiskerMax = [...sorted].reverse().find(v => v <= upperFence) || sorted[sorted.length - 1];
  const median = quantile(sorted, 0.5);
  const mean = filtered.reduce((a, b) => a + b, 0) / filtered.length;

  return { label, min: whiskerMin, q1, median, q3, max: whiskerMax, outliers, mean };
}

export function BoxPlotChart({ title, unit, data }: BoxPlotChartProps) {
  const { globalMin, globalMax, chartData } = useMemo(() => {
    if (data.length === 0) return { globalMin: 0, globalMax: 1, chartData: [] };
    
    let gMin = Infinity, gMax = -Infinity;
    data.forEach(d => {
      const allVals = [d.min, d.max, ...d.outliers];
      gMin = Math.min(gMin, ...allVals);
      gMax = Math.max(gMax, ...allVals);
    });
    const padding = (gMax - gMin) * 0.1 || 1;
    return {
      globalMin: Math.max(0, gMin - padding),
      globalMax: gMax + padding,
      chartData: data,
    };
  }, [data]);

  const range = globalMax - globalMin;
  const toPercent = (v: number) => ((v - globalMin) / range) * 100;

  if (chartData.length === 0) {
    return (
      <div className="card-agro p-4">
        <h3 className="font-semibold text-sm mb-2">{title}</h3>
        <p className="text-xs text-muted-foreground">Dados insuficientes para box plot</p>
      </div>
    );
  }

  const boxHeight = 36;
  const gap = 8;
  const svgHeight = chartData.length * (boxHeight + gap) + 30;

  return (
    <div className="card-agro p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="font-semibold text-sm">{title}</h3>
          {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
        </div>
      </div>
      <svg width="100%" viewBox={`0 0 500 ${svgHeight}`} className="overflow-visible">
        {/* Axis labels */}
        {[0, 0.25, 0.5, 0.75, 1].map(frac => {
          const val = globalMin + frac * range;
          const x = 80 + frac * 380;
          return (
            <g key={frac}>
              <line x1={x} y1={0} x2={x} y2={svgHeight - 25} stroke="hsl(35, 15%, 88%)" strokeDasharray="2 2" />
              <text x={x} y={svgHeight - 8} textAnchor="middle" fontSize="9" fill="hsl(30, 8%, 50%)">
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {chartData.map((d, i) => {
          const y = i * (boxHeight + gap) + 5;
          const cy = y + boxHeight / 2;
          const boxLeft = 80 + toPercent(d.q1) * 3.8;
          const boxRight = 80 + toPercent(d.q3) * 3.8;
          const medianX = 80 + toPercent(d.median) * 3.8;
          const meanX = 80 + toPercent(d.mean) * 3.8;
          const whiskerLeft = 80 + toPercent(d.min) * 3.8;
          const whiskerRight = 80 + toPercent(d.max) * 3.8;

          return (
            <g key={d.label}>
              {/* Label */}
              <text x={75} y={cy + 4} textAnchor="end" fontSize="9" fill="hsl(30, 8%, 40%)" fontWeight="500">
                {d.label.length > 10 ? d.label.substring(0, 10) + '…' : d.label}
              </text>

              {/* Whisker line */}
              <line x1={whiskerLeft} y1={cy} x2={whiskerRight} y2={cy}
                stroke="hsl(142, 40%, 30%)" strokeWidth="1" />
              
              {/* Whisker ends */}
              <line x1={whiskerLeft} y1={cy - 6} x2={whiskerLeft} y2={cy + 6}
                stroke="hsl(142, 40%, 30%)" strokeWidth="1.5" />
              <line x1={whiskerRight} y1={cy - 6} x2={whiskerRight} y2={cy + 6}
                stroke="hsl(142, 40%, 30%)" strokeWidth="1.5" />

              {/* Box */}
              <rect x={boxLeft} y={y + 4} width={boxRight - boxLeft} height={boxHeight - 8}
                fill="hsl(142, 40%, 30%, 0.15)" stroke="hsl(142, 40%, 30%)" strokeWidth="1.5" rx="3" />

              {/* Median */}
              <line x1={medianX} y1={y + 4} x2={medianX} y2={y + boxHeight - 4}
                stroke="hsl(20, 60%, 45%)" strokeWidth="2" />
              
              {/* Mean diamond */}
              <polygon
                points={`${meanX},${cy - 4} ${meanX + 4},${cy} ${meanX},${cy + 4} ${meanX - 4},${cy}`}
                fill="hsl(38, 70%, 55%)" stroke="hsl(38, 70%, 45%)" strokeWidth="0.5"
              />

              {/* Outliers */}
              {d.outliers.map((o, oi) => (
                <circle key={oi} cx={80 + toPercent(o) * 3.8} cy={cy} r="3"
                  fill="none" stroke="hsl(0, 60%, 50%)" strokeWidth="1" />
              ))}

              {/* Values */}
              <text x={medianX} y={y + 2} textAnchor="middle" fontSize="7" fill="hsl(20, 60%, 45%)">
                {d.median.toFixed(1)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex items-center gap-4 mt-2 text-[10px] text-muted-foreground justify-center">
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-0.5 bg-[hsl(20,60%,45%)]" /> Mediana
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-2 h-2 bg-[hsl(38,70%,55%)] rotate-45" /> Média
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm bg-[hsl(142,40%,30%,0.15)] border border-[hsl(142,40%,30%)]" /> Q1-Q3
        </span>
      </div>
    </div>
  );
}
