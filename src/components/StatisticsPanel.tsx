import { useMemo, useState, useEffect } from 'react';
import { SoilRecord, SOIL_ATTRIBUTES, sortYears, getUniqueValues } from '@/lib/parseXlsx';
import { BoxPlotChart, calcBoxPlotData } from './BoxPlotChart';
import { MultiSelectFilter } from './MultiSelectFilter';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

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
  const median = n % 2 === 0
    ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2
    : sorted[Math.floor(n / 2)];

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

  const variance = filtered.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1 || 1);
  const stdDev = Math.sqrt(variance);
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

  // Get available safras from data
  const allSafras = useMemo(() => sortYears(getUniqueValues(data, 'ano')), [data]);
  const [selectedBoxPlotSafras, setSelectedBoxPlotSafras] = useState<string[]>([]);

  // Auto-select all safras on first load
  useMemo(() => {
    if (selectedBoxPlotSafras.length === 0 && allSafras.length > 0) {
      setSelectedBoxPlotSafras(allSafras);
    }
  }, [allSafras]);

  const statsData = useMemo(() => {
    return attrs.map(attr => {
      const values = data.map(r => Number(r[attr.mediaKey as keyof SoilRecord]));
      const stats = calcStats(values);
      const boxPlot = calcBoxPlotData(attr.label, values);
      return { attr, stats, boxPlot, values };
    }).filter(s => s.stats !== null);
  }, [data, attrs]);

  // Box plot data grouped by safra for each attribute
  const seasonBoxPlots = useMemo(() => {
    const safrasToUse = selectedBoxPlotSafras.length > 0 ? selectedBoxPlotSafras : allSafras;
    const sortedSafras = sortYears(safrasToUse);

    return attrs.map(attr => {
      const boxPlotsBySafra = sortedSafras.map(safra => {
        const safraData = data.filter(r => r.ano === safra);
        const values = safraData.map(r => Number(r[attr.mediaKey as keyof SoilRecord]));
        return calcBoxPlotData(safra, values);
      }).filter(Boolean) as NonNullable<ReturnType<typeof calcBoxPlotData>>[];

      return { attr, boxPlots: boxPlotsBySafra };
    }).filter(s => s.boxPlots.length > 0);
  }, [data, attrs, selectedBoxPlotSafras, allSafras]);

  if (statsData.length === 0) {
    return (
      <div className="text-center text-muted-foreground py-8">
        Nenhum dado disponível para análise estatística
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="boxplot" className="space-y-4">
        <TabsList className="bg-muted">
          <TabsTrigger value="boxplot">📊 Box Plot por Safra</TabsTrigger>
          <TabsTrigger value="tabela">📋 Tabela Estatística</TabsTrigger>
        </TabsList>

        {/* Box Plot Season Comparison - now first/on top */}
        <TabsContent value="boxplot" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <MultiSelectFilter
              label="Safras (Box Plot)"
              allLabel="Todas as Safras"
              options={allSafras}
              selected={selectedBoxPlotSafras}
              onSelectionChange={setSelectedBoxPlotSafras}
              width="w-[240px]"
            />
            <span className="text-xs text-muted-foreground">
              Comparação safra a safra — evolução de cada nutriente
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {seasonBoxPlots.map(({ attr, boxPlots }) => (
              <BoxPlotChart
                key={attr.key}
                title={`${attr.label} — Evolução por Safra`}
                unit={attr.unit}
                data={boxPlots}
              />
            ))}
          </div>
        </TabsContent>

        {/* Stats Table */}
        <TabsContent value="tabela" className="space-y-4">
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

          {/* Individual Box Plots */}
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
        </TabsContent>
      </Tabs>
    </div>
  );
}
