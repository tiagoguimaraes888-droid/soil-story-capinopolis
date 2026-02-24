import { useState, useEffect, useMemo } from 'react';
import { loadSoilData, SoilRecord, getProducers, getYearsForProducer, getDepthLayers, SOIL_ATTRIBUTES, sortYears, getUniqueValues } from '@/lib/parseXlsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AttributeChart } from '@/components/AttributeChart';
import { StatCards } from '@/components/StatCards';
import { Loader2, Leaf, BarChart3, TrendingUp } from 'lucide-react';

export function Dashboard() {
  const [data, setData] = useState<SoilRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProdutor, setSelectedProdutor] = useState<string>('');
  const [selectedDepth, setSelectedDepth] = useState<string>('');

  useEffect(() => {
    loadSoilData().then(records => {
      setData(records);
      setLoading(false);
      if (records.length > 0) {
        const prods = getProducers(records);
        if (prods.length > 0) setSelectedProdutor(prods[0]);
      }
    });
  }, []);

  const producers = useMemo(() => getProducers(data), [data]);
  const depthLayers = useMemo(() => {
    if (!selectedProdutor) return [];
    return getDepthLayers(data, selectedProdutor);
  }, [data, selectedProdutor]);

  useEffect(() => {
    if (depthLayers.length > 0) {
      const layer020 = depthLayers.find(d => d.includes('0-20'));
      setSelectedDepth(layer020 || depthLayers[0]);
    }
  }, [depthLayers]);

  const filteredData = useMemo(() => {
    return data.filter(r => r.produtor === selectedProdutor && r.operacao === selectedDepth);
  }, [data, selectedProdutor, selectedDepth]);

  const years = useMemo(() => {
    return sortYears(getUniqueValues(filteredData, 'ano'));
  }, [filteredData]);

  const fazendas = useMemo(() => getUniqueValues(filteredData, 'fazenda'), [filteredData]);

  // Aggregate data by year (totals/averages across all fields)
  const yearlyAggregates = useMemo(() => {
    const byYear: Record<string, SoilRecord[]> = {};
    filteredData.forEach(r => {
      if (!byYear[r.ano]) byYear[r.ano] = [];
      byYear[r.ano].push(r);
    });

    return sortYears(Object.keys(byYear)).map(ano => {
      const records = byYear[ano];
      const n = records.length;
      const avg = (key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      };
      const min = (key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? Math.min(...vals) : 0;
      };
      const max = (key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? Math.max(...vals) : 0;
      };

      return {
        ano,
        count: n,
        ...Object.fromEntries(
          SOIL_ATTRIBUTES.flatMap(attr => [
            [`${attr.key}_media`, avg(attr.mediaKey as keyof SoilRecord)],
            [`${attr.key}_min`, min(attr.minKey as keyof SoilRecord)],
            [`${attr.key}_max`, max(attr.maxKey as keyof SoilRecord)],
          ])
        ),
      };
    });
  }, [filteredData]);

  // Latest year stats
  const latestStats = yearlyAggregates.length > 0 ? yearlyAggregates[yearlyAggregates.length - 1] : null;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Carregando dados de fertilidade...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-card/80 backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                <Leaf className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-lg font-bold leading-tight">SoilAnalytics</h1>
                <p className="text-xs text-muted-foreground">Capinópolis - Fertilidade do Solo</p>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-3">
              <Select value={selectedProdutor} onValueChange={setSelectedProdutor}>
                <SelectTrigger className="w-[240px] bg-background">
                  <SelectValue placeholder="Selecione o produtor" />
                </SelectTrigger>
                <SelectContent>
                  {producers.map(p => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={selectedDepth} onValueChange={setSelectedDepth}>
                <SelectTrigger className="w-[220px] bg-background">
                  <SelectValue placeholder="Profundidade" />
                </SelectTrigger>
                <SelectContent>
                  {depthLayers.map(d => (
                    <SelectItem key={d} value={d}>{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Summary stats */}
        {latestStats && (
          <div>
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                Resumo - {latestStats.ano} ({latestStats.count} campos)
              </h2>
            </div>
            <StatCards stats={latestStats} />
          </div>
        )}

        {/* Charts */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <BarChart3 className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Evolução histórica dos atributos
            </h2>
          </div>

          <Tabs defaultValue="overview" className="space-y-4">
            <TabsList className="bg-muted">
              <TabsTrigger value="overview">Visão Geral</TabsTrigger>
              <TabsTrigger value="nutrients">Nutrientes</TabsTrigger>
              <TabsTrigger value="acidity">Acidez</TabsTrigger>
              <TabsTrigger value="ratios">Relações</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.slice(0, 6).map(attr => (
                  <AttributeChart
                    key={attr.key}
                    attribute={attr}
                    data={yearlyAggregates}
                    years={years}
                  />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="nutrients" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.filter(a => ['k_mg', 'p', 'calcio', 'magnesio'].includes(a.key)).map(attr => (
                  <AttributeChart
                    key={attr.key}
                    attribute={attr}
                    data={yearlyAggregates}
                    years={years}
                  />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="acidity" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.filter(a => ['ph', 'v', 'm', 'ctc'].includes(a.key)).map(attr => (
                  <AttributeChart
                    key={attr.key}
                    attribute={attr}
                    data={yearlyAggregates}
                    years={years}
                  />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="ratios" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.filter(a => ['ca_t', 'mg_t', 'k_t', 'ca_mg'].includes(a.key)).map(attr => (
                  <AttributeChart
                    key={attr.key}
                    attribute={attr}
                    data={yearlyAggregates}
                    years={years}
                  />
                ))}
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Info footer */}
        <div className="text-center text-xs text-muted-foreground py-4 border-t border-border">
          Dados de fertilidade média • Região de Capinópolis • {producers.length} produtores • {data.length} registros
        </div>
      </main>
    </div>
  );
}
