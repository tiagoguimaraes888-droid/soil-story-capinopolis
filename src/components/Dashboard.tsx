import { useState, useEffect, useMemo } from 'react';
import { loadSoilData, SoilRecord, getProducers, getYearsForProducer, getDepthLayers, SOIL_ATTRIBUTES, sortYears, getUniqueValues } from '@/lib/parseXlsx';
import { useCallback } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AttributeChart } from '@/components/AttributeChart';
import { StatCards } from '@/components/StatCards';
import { StatisticsPanel } from '@/components/StatisticsPanel';
import { Loader2, Leaf, BarChart3, TrendingUp, ChevronsUpDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';

export function Dashboard() {
  const [data, setData] = useState<SoilRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProdutor, setSelectedProdutor] = useState<string>('');
  const [selectedDepth, setSelectedDepth] = useState<string>('');
  const [selectedFazenda, setSelectedFazenda] = useState<string>('todas');
  const [selectedTalhao, setSelectedTalhao] = useState<string>('todos');
  const [selectedSafras, setSelectedSafras] = useState<string[]>([]);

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

  // All available safras for current producer
  const allSafras = useMemo(() => {
    const filtered = data.filter(r => r.produtor === selectedProdutor);
    return sortYears(getUniqueValues(filtered, 'ano'));
  }, [data, selectedProdutor]);

  // Initialize selected safras when producer changes
  useEffect(() => {
    setSelectedSafras(allSafras);
  }, [allSafras]);

  const toggleSafra = (safra: string) => {
    setSelectedSafras(prev => 
      prev.includes(safra) 
        ? prev.filter(s => s !== safra) 
        : [...prev, safra]
    );
  };

  const filteredData = useMemo(() => {
    let result = data.filter(r => r.produtor === selectedProdutor && r.operacao === selectedDepth);
    if (selectedFazenda !== 'todas') {
      result = result.filter(r => r.fazenda === selectedFazenda);
    }
    if (selectedTalhao !== 'todos') {
      result = result.filter(r => r.campo === selectedTalhao);
    }
    if (selectedSafras.length > 0 && selectedSafras.length < allSafras.length) {
      result = result.filter(r => selectedSafras.includes(r.ano));
    }
    return result;
  }, [data, selectedProdutor, selectedDepth, selectedFazenda, selectedTalhao, selectedSafras, allSafras]);

  const years = useMemo(() => {
    return sortYears(getUniqueValues(filteredData, 'ano'));
  }, [filteredData]);

  const fazendas = useMemo(() => {
    const filtered = data.filter(r => r.produtor === selectedProdutor && r.operacao === selectedDepth);
    return getUniqueValues(filtered, 'fazenda');
  }, [data, selectedProdutor, selectedDepth]);

  const talhoes = useMemo(() => {
    let filtered = data.filter(r => r.produtor === selectedProdutor && r.operacao === selectedDepth);
    if (selectedFazenda !== 'todas') {
      filtered = filtered.filter(r => r.fazenda === selectedFazenda);
    }
    return getUniqueValues(filtered, 'campo');
  }, [data, selectedProdutor, selectedDepth, selectedFazenda]);

  // Reset fazenda/talhão when producer or depth changes
  useEffect(() => {
    setSelectedFazenda('todas');
    setSelectedTalhao('todos');
  }, [selectedProdutor, selectedDepth]);

  // Reset talhão when fazenda changes
  useEffect(() => {
    setSelectedTalhao('todos');
  }, [selectedFazenda]);

  // Aggregation for cross-depth Gesso tab (needs 20-40 enxofre + 0-20 calcário)
  const gessoAggregates = useMemo(() => {
    const calcarioAttrs = ['ctc', 'ph', 'v', 'm', 'ca_mg', 'ca_t', 'mg_t', 'calcio', 'magnesio', 'h_al'];
    let data020 = data.filter(r => r.produtor === selectedProdutor && r.operacao.includes('0-20'));
    let data2040 = data.filter(r => r.produtor === selectedProdutor && r.operacao.includes('20-40'));
    if (selectedFazenda !== 'todas') {
      data020 = data020.filter(r => r.fazenda === selectedFazenda);
      data2040 = data2040.filter(r => r.fazenda === selectedFazenda);
    }
    if (selectedTalhao !== 'todos') {
      data020 = data020.filter(r => r.campo === selectedTalhao);
      data2040 = data2040.filter(r => r.campo === selectedTalhao);
    }
    if (selectedSafras.length > 0 && selectedSafras.length < allSafras.length) {
      data020 = data020.filter(r => selectedSafras.includes(r.ano));
      data2040 = data2040.filter(r => selectedSafras.includes(r.ano));
    }

    const byYear020: Record<string, SoilRecord[]> = {};
    data020.forEach(r => { if (!byYear020[r.ano]) byYear020[r.ano] = []; byYear020[r.ano].push(r); });
    const byYear2040: Record<string, SoilRecord[]> = {};
    data2040.forEach(r => { if (!byYear2040[r.ano]) byYear2040[r.ano] = []; byYear2040[r.ano].push(r); });

    const allYears = [...new Set([...Object.keys(byYear020), ...Object.keys(byYear2040)])];
    return sortYears(allYears).map(ano => {
      const r020 = byYear020[ano] || [];
      const r2040 = byYear2040[ano] || [];
      const avg = (records: SoilRecord[], key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      };
      const minFn = (records: SoilRecord[], key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? Math.min(...vals) : 0;
      };
      const maxFn = (records: SoilRecord[], key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? Math.max(...vals) : 0;
      };

      const result: Record<string, any> = { ano };
      // Calcário attrs from 0-20
      calcarioAttrs.forEach(attrKey => {
        const attr = SOIL_ATTRIBUTES.find(a => a.key === attrKey);
        if (attr) {
          result[`${attrKey}_media`] = avg(r020, attr.mediaKey as keyof SoilRecord);
          result[`${attrKey}_min`] = minFn(r020, attr.minKey as keyof SoilRecord);
          result[`${attrKey}_max`] = maxFn(r020, attr.maxKey as keyof SoilRecord);
        }
      });
      // Enxofre from 20-40
      result['enxofre_media'] = avg(r2040, 'enxofre_media');
      result['enxofre_min'] = minFn(r2040, 'enxofre_min');
      result['enxofre_max'] = maxFn(r2040, 'enxofre_max');
      return result;
    });
  }, [data, selectedProdutor, selectedFazenda, selectedTalhao, selectedSafras, allSafras]);

  // Aggregation for Adubação tab (K from both depths)
  const adubacaoAggregates = useMemo(() => {
    let data020 = data.filter(r => r.produtor === selectedProdutor && r.operacao.includes('0-20'));
    let data2040 = data.filter(r => r.produtor === selectedProdutor && r.operacao.includes('20-40'));
    if (selectedFazenda !== 'todas') {
      data020 = data020.filter(r => r.fazenda === selectedFazenda);
      data2040 = data2040.filter(r => r.fazenda === selectedFazenda);
    }
    if (selectedTalhao !== 'todos') {
      data020 = data020.filter(r => r.campo === selectedTalhao);
      data2040 = data2040.filter(r => r.campo === selectedTalhao);
    }
    if (selectedSafras.length > 0 && selectedSafras.length < allSafras.length) {
      data020 = data020.filter(r => selectedSafras.includes(r.ano));
      data2040 = data2040.filter(r => selectedSafras.includes(r.ano));
    }

    const byYear020: Record<string, SoilRecord[]> = {};
    data020.forEach(r => { if (!byYear020[r.ano]) byYear020[r.ano] = []; byYear020[r.ano].push(r); });
    const byYear2040: Record<string, SoilRecord[]> = {};
    data2040.forEach(r => { if (!byYear2040[r.ano]) byYear2040[r.ano] = []; byYear2040[r.ano].push(r); });

    const allYears = [...new Set([...Object.keys(byYear020), ...Object.keys(byYear2040)])];
    return sortYears(allYears).map(ano => {
      const r020 = byYear020[ano] || [];
      const r2040 = byYear2040[ano] || [];
      const avg = (records: SoilRecord[], key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      };
      const minFn = (records: SoilRecord[], key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? Math.min(...vals) : 0;
      };
      const maxFn = (records: SoilRecord[], key: keyof SoilRecord) => {
        const vals = records.map(r => Number(r[key])).filter(v => v > 0);
        return vals.length > 0 ? Math.max(...vals) : 0;
      };

      return {
        ano,
        // P (0-20)
        p_media: avg(r020, 'p_media'), p_min: minFn(r020, 'p_min'), p_max: maxFn(r020, 'p_max'),
        // K mg/dm³ (0-20)
        k_mg_020_media: avg(r020, 'k_mg_media'), k_mg_020_min: minFn(r020, 'k_mg_min'), k_mg_020_max: maxFn(r020, 'k_mg_max'),
        // K/T (0-20)
        k_t_020_media: avg(r020, 'k_t_media'), k_t_020_min: minFn(r020, 'k_t_min'), k_t_020_max: maxFn(r020, 'k_t_max'),
        // K mg/dm³ (20-40)
        k_mg_2040_media: avg(r2040, 'k_mg_media'), k_mg_2040_min: minFn(r2040, 'k_mg_min'), k_mg_2040_max: maxFn(r2040, 'k_mg_max'),
        // K/T (20-40)
        k_t_2040_media: avg(r2040, 'k_t_media'), k_t_2040_min: minFn(r2040, 'k_t_min'), k_t_2040_max: maxFn(r2040, 'k_t_max'),
      };
    });
  }, [data, selectedProdutor, selectedFazenda, selectedTalhao, selectedSafras, allSafras]);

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
          <div className="flex h-auto py-3 flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                <Leaf className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-lg font-bold leading-tight">TESA</h1>
                <p className="text-xs text-muted-foreground">Agricultura de Precisão</p>
              </div>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-3">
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
              <Select value={selectedFazenda} onValueChange={setSelectedFazenda}>
                <SelectTrigger className="w-[220px] bg-background">
                  <SelectValue placeholder="Fazenda" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as Fazendas</SelectItem>
                  {fazendas.map(f => (
                    <SelectItem key={f} value={f}>{f}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={selectedTalhao} onValueChange={setSelectedTalhao}>
                <SelectTrigger className="w-[220px] bg-background">
                  <SelectValue placeholder="Talhão" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os Talhões</SelectItem>
                  {talhoes.map(t => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-[240px] justify-between bg-background font-normal">
                    {selectedSafras.length === 0 || selectedSafras.length === allSafras.length
                      ? 'Todas as Safras'
                      : `${selectedSafras.length} safra${selectedSafras.length > 1 ? 's' : ''}`}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[240px] p-2" align="end">
                  <div className="space-y-1">
                    <button
                      className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                      onClick={() => setSelectedSafras(
                        selectedSafras.length === allSafras.length ? [] : [...allSafras]
                      )}
                    >
                      <Checkbox
                        checked={selectedSafras.length === allSafras.length}
                        className="pointer-events-none"
                      />
                      <span>Todas as Safras</span>
                    </button>
                    <div className="border-t border-border my-1" />
                    {allSafras.map(safra => (
                      <button
                        key={safra}
                        className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                        onClick={() => toggleSafra(safra)}
                      >
                        <Checkbox
                          checked={selectedSafras.includes(safra)}
                          className="pointer-events-none"
                        />
                        <span>{safra}</span>
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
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
              <TabsTrigger value="calcario">Calcário</TabsTrigger>
              <TabsTrigger value="gesso">Gesso</TabsTrigger>
              <TabsTrigger value="adubacao">Adubação</TabsTrigger>
              <TabsTrigger value="estatistica">Estatística</TabsTrigger>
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

            <TabsContent value="calcario" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.filter(a => ['ctc', 'ph', 'v', 'm', 'ca_mg', 'ca_t', 'mg_t', 'calcio', 'magnesio', 'h_al'].includes(a.key)).map(attr => (
                  <AttributeChart
                    key={attr.key}
                    attribute={attr}
                    data={yearlyAggregates}
                    years={years}
                  />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="gesso" className="space-y-4">
              <p className="text-xs text-muted-foreground">Enxofre (20-40cm) + Atributos de Calcário (0-20cm)</p>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.filter(a => ['enxofre', 'ctc', 'ph', 'v', 'm', 'ca_mg', 'ca_t', 'mg_t', 'calcio', 'magnesio', 'h_al'].includes(a.key)).map(attr => (
                  <AttributeChart
                    key={attr.key}
                    attribute={attr}
                    data={gessoAggregates}
                    years={years}
                  />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="adubacao" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <AttributeChart
                  attribute={{ key: 'p', label: 'P resina (P₂O₅)', unit: 'mg/dm³', mediaKey: 'p_media', minKey: 'p_min', maxKey: 'p_max' }}
                  data={adubacaoAggregates}
                  years={years}
                />
                <AttributeChart
                  attribute={{ key: 'k_mg_020', label: 'K mg/dm³ (0-20cm)', unit: 'mg/dm³', mediaKey: 'k_mg_020_media', minKey: 'k_mg_020_min', maxKey: 'k_mg_020_max' }}
                  data={adubacaoAggregates}
                  years={years}
                />
                <AttributeChart
                  attribute={{ key: 'k_t_020', label: 'K/T (0-20cm)', unit: '%', mediaKey: 'k_t_020_media', minKey: 'k_t_020_min', maxKey: 'k_t_020_max' }}
                  data={adubacaoAggregates}
                  years={years}
                />
                <AttributeChart
                  attribute={{ key: 'k_mg_2040', label: 'K mg/dm³ (20-40cm)', unit: 'mg/dm³', mediaKey: 'k_mg_2040_media', minKey: 'k_mg_2040_min', maxKey: 'k_mg_2040_max' }}
                  data={adubacaoAggregates}
                  years={years}
                />
                <AttributeChart
                  attribute={{ key: 'k_t_2040', label: 'K/T (20-40cm)', unit: '%', mediaKey: 'k_t_2040_media', minKey: 'k_t_2040_min', maxKey: 'k_t_2040_max' }}
                  data={adubacaoAggregates}
                  years={years}
                />
              </div>
            </TabsContent>

            <TabsContent value="estatistica" className="space-y-4">
              <p className="text-xs text-muted-foreground">Análise estatística descritiva: média, mediana, moda, desvio padrão, CV e box plots</p>
              <StatisticsPanel data={filteredData} />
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
