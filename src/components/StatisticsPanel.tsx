import { useMemo } from 'react';
import { SoilRecord, SOIL_ATTRIBUTES } from '@/lib/parseXlsx';
import { BoxPlotChart, calcBoxPlotData } from './BoxPlotChart';

interface StatisticsPanelProps {
  data: SoilRecord[];
  selectedAttributes?: string[];
}

function calcStats(values: number[]) {
  const filtered = values.filter(v => v > 0);
  const n = filtered.length;
  if (n === 0) return null;

  const sorted = [...filtered].sort((a, b) => a - b);
  const mean = filtered.reduce((a, b) => a + b, 0) / n;
  
  // Mediana
  const median = n % 2 === 0
    ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2
    : sorted[Math.floor(n / 2)];

  // Moda
  const freq: Record<string, number> = {};
  filtered.forEach(v => {
    const key = v.toFixed(2);
    freq[key] = (freq[key] || 0) + 1;
  });
  const maxFreq = Math.max(...Object.values(freq));
  const modes = Object.entries(freq)
    .filter(([, f]) => f === maxFreq && f > 1)
    .map(([v]) => parseFloat(v));
  const moda = modes.length > 0 ? modes[0] : null;

  // Desvio Padrão
  const variance = filtered.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1 || 1);
  const stdDev = Math.sqrt(variance);

  // Coeficiente de Variação
  const cv = mean !== 0 ? (stdDev / mean) * 100 : 0;

  return { n, mean, median, moda, stdDev, cv, min: sorted[0], max: sorted[sorted.length - 1] };
}

function getCvClass(cv: number): string {
  if (cv <= 10) return 'text-primary';
  if (cv <= 20) return 'text-[hsl(38,70%,45%)]';
  if (cv <= 30) return 'text-[hsl(25,70%,45%)]';
  return 'text-destructive';
}

function getCvLabel(cv: number): string {
  if (cv <= 10) return 'Baixo';
  if (cv <= 20) return 'Médio';
  if (cv <= 30) return 'Alto';
  return 'Muito Alto';
}

export function StatisticsPanel({ data, selectedAttributes }: StatisticsPanelProps) {
  const attrs = selectedAttributes
    ? SOIL_ATTRIBUTES.filter(a => selectedAttributes.includes(a.key))
    : SOIL_ATTRIBUTES;

  const statsData = useMemo(() => {
    return attrs.map(attr => {
      const values = data.map(r => Number(r[attr.mediaKey as keyof SoilRecord]));
      const stats = calcStats(values);
      const boxPlot = calcBoxPlotData(attr.label, values);
      return { attr, stats, boxPlot, values };
    }).filter(s => s.stats !== null);
  }, [data, attrs]);

  // Group box plots by category
  const boxPlotGroups = useMemo(() => {
    const groups: { title: string; data: ReturnType<typeof calcBoxPlotData>[] }[] = [];
    const items = statsData.filter(s => s.boxPlot !== null).map(s => s.boxPlot!);
    
    // Split into groups of 4 for better visualization
    for (let i = 0; i < items.length; i += 5) {
      groups.push({
        title: `Distribuição dos Atributos`,
        data: items.slice(i, i + 5),
      });
    }
    return groups;
  }, [statsData]);

  if (statsData.length === 0) {
    return (
      <div className="text-center text-muted-foreground py-8">
        Nenhum dado disponível para análise estatística
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Stats Table */}
      <div className="card-agro overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="px-3 py-2 text-left font-semibold">Atributo</th>
              <th className="px-3 py-2 text-center font-semibold">N</th>
              <th className="px-3 py-2 text-center font-semibold">Média</th>
              <th className="px-3 py-2 text-center font-semibold">Mediana</th>
              <th className="px-3 py-2 text-center font-semibold">Moda</th>
              <th className="px-3 py-2 text-center font-semibold">Mín</th>
              <th className="px-3 py-2 text-center font-semibold">Máx</th>
              <th className="px-3 py-2 text-center font-semibold">Desvio Padrão</th>
              <th className="px-3 py-2 text-center font-semibold">CV (%)</th>
              <th className="px-3 py-2 text-center font-semibold">Classificação</th>
            </tr>
          </thead>
          <tbody>
            {statsData.map(({ attr, stats }) => (
              <tr key={attr.key} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                <td className="px-3 py-2 font-medium">
                  {attr.label}
                  {attr.unit && <span className="text-muted-foreground ml-1">({attr.unit})</span>}
                </td>
                <td className="px-3 py-2 text-center">{stats!.n}</td>
                <td className="px-3 py-2 text-center font-mono">{stats!.mean.toFixed(2)}</td>
                <td className="px-3 py-2 text-center font-mono">{stats!.median.toFixed(2)}</td>
                <td className="px-3 py-2 text-center font-mono">
                  {stats!.moda !== null ? stats!.moda.toFixed(2) : '—'}
                </td>
                <td className="px-3 py-2 text-center font-mono">{stats!.min.toFixed(2)}</td>
                <td className="px-3 py-2 text-center font-mono">{stats!.max.toFixed(2)}</td>
                <td className="px-3 py-2 text-center font-mono">{stats!.stdDev.toFixed(2)}</td>
                <td className={`px-3 py-2 text-center font-mono font-semibold ${getCvClass(stats!.cv)}`}>
                  {stats!.cv.toFixed(1)}%
                </td>
                <td className={`px-3 py-2 text-center font-semibold text-[10px] ${getCvClass(stats!.cv)}`}>
                  {getCvLabel(stats!.cv)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Box Plots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {statsData.filter(s => s.boxPlot).map(({ attr, boxPlot }) => (
          <BoxPlotChart
            key={attr.key}
            title={`${attr.label} - Box Plot`}
            unit={attr.unit}
            data={[boxPlot!]}
          />
        ))}
      </div>

      {/* CV Legend */}
      <div className="card-agro p-4">
        <h4 className="text-xs font-semibold mb-2 text-muted-foreground">Classificação do Coeficiente de Variação (CV)</h4>
        <div className="flex flex-wrap gap-4 text-xs">
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-primary" /> ≤ 10% Baixo
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-[hsl(38,70%,45%)]" /> 10-20% Médio
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-[hsl(25,70%,45%)]" /> 20-30% Alto
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-destructive" /> {'>'} 30% Muito Alto
          </span>
        </div>
      </div>
    </div>
  );
}
