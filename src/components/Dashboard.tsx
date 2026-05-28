import { useState, useEffect, useMemo } from 'react';
import { loadSoilData, SoilRecord, getProducers, getDepthLayers, SOIL_ATTRIBUTES, sortYears, getUniqueValues } from '@/lib/parseXlsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AttributeChart } from '@/components/AttributeChart';
import { StatCards } from '@/components/StatCards';
import { StatisticsPanel } from '@/components/StatisticsPanel';
import { MultiSelectFilter } from '@/components/MultiSelectFilter';
import { Loader2, Leaf, BarChart3, TrendingUp, AlertTriangle, Upload } from 'lucide-react';
import { SoilAlertsPanel } from '@/components/SoilAlertsPanel';
import { ImportPanel } from '@/components/ImportPanel';

export function Dashboard() {
  const [data, setData] = useState<SoilRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRegioes, setSelectedRegioes] = useState<string[]>([]);
  const [selectedProdutores, setSelectedProdutores] = useState<string[]>([]);
  const [selectedDepths, setSelectedDepths] = useState<string[]>([]);
  const [selectedFazendas, setSelectedFazendas] = useState<string[]>([]);
  const [selectedTalhoes, setSelectedTalhoes] = useState<string[]>([]);
  const [selectedSafras, setSelectedSafras] = useState<string[]>([]);

  useEffect(() => {
    loadSoilData().then(records => {
      setData(records);
      setLoading(false);
    });
  }, []);

  // All available regions
  const regioes = useMemo(() => getUniqueValues(data, 'regiao'), [data]);

  // Auto-select all regions on first load
  useEffect(() => {
    if (regioes.length > 0 && selectedRegioes.length === 0) {
      setSelectedRegioes(regioes);
    }
  }, [regioes]);

  // Producers filtered by selected regions
  const producers = useMemo(() => {
    const filtered = selectedRegioes.length === 0
      ? data
      : data.filter(r => selectedRegioes.includes(r.regiao));
    return getProducers(filtered);
  }, [data, selectedRegioes]);

  // When region selection changes, ensure selected producers still belong to selected regions
  useEffect(() => {
    setSelectedProdutores(prev => prev.length === 0 ? prev : prev.filter(p => producers.includes(p)));
  }, [producers]);

  const activeProdutores = useMemo(() => (
    selectedProdutores.length === 0 ? producers : selectedProdutores
  ), [producers, selectedProdutores]);

  const depthLayers = useMemo(() => {
    if (activeProdutores.length === 0) return [];
    const filtered = data.filter(r => activeProdutores.includes(r.produtor));
    return getUniqueValues(filtered, 'operacao');
  }, [data, activeProdutores]);

  // Auto-select depths when producers change
  useEffect(() => {
    if (depthLayers.length > 0) {
      const layer020 = depthLayers.find(d => d.includes('0-20'));
      setSelectedDepths(layer020 ? [layer020] : [depthLayers[0]]);
    } else {
      setSelectedDepths([]);
    }
  }, [depthLayers]);

  // Available fazendas based on produtor + depth
  const fazendas = useMemo(() => {
    const filtered = data.filter(r =>
      activeProdutores.includes(r.produtor) &&
      (selectedDepths.length === 0 || selectedDepths.includes(r.operacao))
    );
    return getUniqueValues(filtered, 'fazenda');
  }, [data, activeProdutores, selectedDepths]);

  // Auto-select all fazendas
  useEffect(() => {
    setSelectedFazendas(fazendas);
  }, [fazendas]);

  // Available talhões based on produtor + depth + fazenda
  const talhoes = useMemo(() => {
    const filtered = data.filter(r =>
      activeProdutores.includes(r.produtor) &&
      (selectedDepths.length === 0 || selectedDepths.includes(r.operacao)) &&
      (selectedFazendas.length === 0 || selectedFazendas.includes(r.fazenda))
    );
    return getUniqueValues(filtered, 'campo');
  }, [data, activeProdutores, selectedDepths, selectedFazendas]);

  // Auto-select all talhões
  useEffect(() => {
    setSelectedTalhoes(talhoes);
  }, [talhoes]);

  // All available safras
  const allSafras = useMemo(() => {
    const filtered = data.filter(r => activeProdutores.includes(r.produtor));
    return sortYears(getUniqueValues(filtered, 'ano'));
  }, [data, activeProdutores]);

  // Auto-select all safras
  useEffect(() => {
    setSelectedSafras(allSafras);
  }, [allSafras]);

  // Main filtered data
  const filteredData = useMemo(() => {
    return data.filter(r =>
      activeProdutores.includes(r.produtor) &&
      (selectedDepths.length === 0 || selectedDepths.includes(r.operacao)) &&
      (selectedFazendas.length === 0 || selectedFazendas.includes(r.fazenda)) &&
      (selectedTalhoes.length === 0 || selectedTalhoes.includes(r.campo)) &&
      (selectedSafras.length === 0 || selectedSafras.includes(r.ano))
    );
  }, [data, activeProdutores, selectedDepths, selectedFazendas, selectedTalhoes, selectedSafras]);

  const years = useMemo(() => sortYears(getUniqueValues(filteredData, 'ano')), [filteredData]);

  // Aggregate data by year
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

  // Gesso aggregates (cross-depth)
  const gessoAggregates = useMemo(() => {
    const calcarioAttrs = ['ctc', 'ph', 'v', 'm', 'ca_mg', 'ca_t', 'mg_t', 'calcio', 'magnesio', 'h_al'];
    let data020 = data.filter(r => activeProdutores.includes(r.produtor) && r.operacao.includes('0-20'));
    let data2040 = data.filter(r => activeProdutores.includes(r.produtor) && r.operacao.includes('20-40'));
    
    const filterBySelections = (arr: SoilRecord[]) => arr.filter(r =>
      (selectedFazendas.length === 0 || selectedFazendas.includes(r.fazenda)) &&
      (selectedTalhoes.length === 0 || selectedTalhoes.includes(r.campo)) &&
      (selectedSafras.length === 0 || selectedSafras.includes(r.ano))
    );
    data020 = filterBySelections(data020);
    data2040 = filterBySelections(data2040);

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
      calcarioAttrs.forEach(attrKey => {
        const attr = SOIL_ATTRIBUTES.find(a => a.key === attrKey);
        if (attr) {
          result[`${attrKey}_media`] = avg(r020, attr.mediaKey as keyof SoilRecord);
          result[`${attrKey}_min`] = minFn(r020, attr.minKey as keyof SoilRecord);
          result[`${attrKey}_max`] = maxFn(r020, attr.maxKey as keyof SoilRecord);
        }
      });
      result['enxofre_media'] = avg(r2040, 'enxofre_media');
      result['enxofre_min'] = minFn(r2040, 'enxofre_min');
      result['enxofre_max'] = maxFn(r2040, 'enxofre_max');
      return result;
    });
  }, [data, activeProdutores, selectedFazendas, selectedTalhoes, selectedSafras]);

  // Adubação aggregates
  const adubacaoAggregates = useMemo(() => {
    let data020 = data.filter(r => activeProdutores.includes(r.produtor) && r.operacao.includes('0-20'));
    let data2040 = data.filter(r => activeProdutores.includes(r.produtor) && r.operacao.includes('20-40'));
    
    const filterBySelections = (arr: SoilRecord[]) => arr.filter(r =>
      (selectedFazendas.length === 0 || selectedFazendas.includes(r.fazenda)) &&
      (selectedTalhoes.length === 0 || selectedTalhoes.includes(r.campo)) &&
      (selectedSafras.length === 0 || selectedSafras.includes(r.ano))
    );
    data020 = filterBySelections(data020);
    data2040 = filterBySelections(data2040);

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
        p_020_media: avg(r020, 'p_media'), p_020_min: minFn(r020, 'p_min'), p_020_max: maxFn(r020, 'p_max'),
        p_2040_media: avg(r2040, 'p_media'), p_2040_min: minFn(r2040, 'p_min'), p_2040_max: maxFn(r2040, 'p_max'),
        k_mg_020_media: avg(r020, 'k_mg_media'), k_mg_020_min: minFn(r020, 'k_mg_min'), k_mg_020_max: maxFn(r020, 'k_mg_max'),
        k_t_020_media: avg(r020, 'k_t_media'), k_t_020_min: minFn(r020, 'k_t_min'), k_t_020_max: maxFn(r020, 'k_t_max'),
        k_mg_2040_media: avg(r2040, 'k_mg_media'), k_mg_2040_min: minFn(r2040, 'k_mg_min'), k_mg_2040_max: maxFn(r2040, 'k_mg_max'),
        k_t_2040_media: avg(r2040, 'k_t_media'), k_t_2040_min: minFn(r2040, 'k_t_min'), k_t_2040_max: maxFn(r2040, 'k_t_max'),
      };
    });
  }, [data, activeProdutores, selectedFazendas, selectedTalhoes, selectedSafras]);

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
    <div className="bg-background">
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8 py-4 border-b border-border">
        <div className="flex flex-wrap items-center gap-2">
          <MultiSelectFilter label="Região" allLabel="Todas as Regiões" options={regioes} selected={selectedRegioes} onSelectionChange={setSelectedRegioes} width="w-[220px]" />
          <MultiSelectFilter label="Produtores" allLabel="Todos os Produtores" options={producers} selected={selectedProdutores} onSelectionChange={setSelectedProdutores} width="w-[240px]" />
          <MultiSelectFilter label="Profundidade" allLabel="Todas as Profundidades" options={depthLayers} selected={selectedDepths} onSelectionChange={setSelectedDepths} width="w-[240px]" />
          <MultiSelectFilter label="Fazendas" allLabel="Todas as Fazendas" options={fazendas} selected={selectedFazendas} onSelectionChange={setSelectedFazendas} width="w-[240px]" />
          <MultiSelectFilter label="Talhões" allLabel="Todos os Talhões" options={talhoes} selected={selectedTalhoes} onSelectionChange={setSelectedTalhoes} width="w-[240px]" />
          <MultiSelectFilter label="Safras" allLabel="Todas as Safras" options={allSafras} selected={selectedSafras} onSelectionChange={setSelectedSafras} width="w-[240px]" />
        </div>
      </div>

      <main className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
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
              <TabsTrigger value="alertas">Alertas</TabsTrigger>
              <TabsTrigger value="importar"><Upload className="h-3.5 w-3.5 mr-1" />Importar</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.slice(0, 6).map(attr => (
                  <AttributeChart key={attr.key} attribute={attr} data={yearlyAggregates} years={years} />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="calcario" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.filter(a => ['ctc', 'ph', 'v', 'm', 'ca_mg', 'ca_t', 'mg_t', 'calcio', 'magnesio', 'h_al'].includes(a.key)).map(attr => (
                  <AttributeChart key={attr.key} attribute={attr} data={yearlyAggregates} years={years} />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="gesso" className="space-y-4">
              <p className="text-xs text-muted-foreground">Enxofre (20-40cm) + Atributos de Calcário (0-20cm)</p>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {SOIL_ATTRIBUTES.filter(a => ['enxofre', 'ctc', 'ph', 'v', 'm', 'ca_mg', 'ca_t', 'mg_t', 'calcio', 'magnesio', 'h_al'].includes(a.key)).map(attr => (
                  <AttributeChart key={attr.key} attribute={attr} data={gessoAggregates} years={years} />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="adubacao" className="space-y-4">
              <p className="text-xs text-muted-foreground">P resina e K separados por profundidade (0-20cm e 20-40cm)</p>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <AttributeChart attribute={{ key: 'p_020', label: 'P resina (0-20cm)', unit: 'mg/dm³', mediaKey: 'p_020_media', minKey: 'p_020_min', maxKey: 'p_020_max' }} data={adubacaoAggregates} years={years} />
                <AttributeChart attribute={{ key: 'p_2040', label: 'P resina (20-40cm)', unit: 'mg/dm³', mediaKey: 'p_2040_media', minKey: 'p_2040_min', maxKey: 'p_2040_max' }} data={adubacaoAggregates} years={years} />
                <AttributeChart attribute={{ key: 'k_mg_020', label: 'K mg/dm³ (0-20cm)', unit: 'mg/dm³', mediaKey: 'k_mg_020_media', minKey: 'k_mg_020_min', maxKey: 'k_mg_020_max' }} data={adubacaoAggregates} years={years} />
                <AttributeChart attribute={{ key: 'k_mg_2040', label: 'K mg/dm³ (20-40cm)', unit: 'mg/dm³', mediaKey: 'k_mg_2040_media', minKey: 'k_mg_2040_min', maxKey: 'k_mg_2040_max' }} data={adubacaoAggregates} years={years} />
                <AttributeChart attribute={{ key: 'k_t_020', label: 'K/T (0-20cm)', unit: '%', mediaKey: 'k_t_020_media', minKey: 'k_t_020_min', maxKey: 'k_t_020_max' }} data={adubacaoAggregates} years={years} />
                <AttributeChart attribute={{ key: 'k_t_2040', label: 'K/T (20-40cm)', unit: '%', mediaKey: 'k_t_2040_media', minKey: 'k_t_2040_min', maxKey: 'k_t_2040_max' }} data={adubacaoAggregates} years={years} />
              </div>
            </TabsContent>

            <TabsContent value="estatistica" className="space-y-4">
              <p className="text-xs text-muted-foreground">Análise estatística descritiva: média, mediana, moda, desvio padrão, CV e box plots</p>
              <StatisticsPanel data={filteredData} />
            </TabsContent>

            <TabsContent value="alertas" className="space-y-4">
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                Alertas de variações significativas entre safras com análise agronômica especializada
              </p>
              <SoilAlertsPanel data={filteredData} />
            </TabsContent>

            <TabsContent value="importar" className="space-y-4">
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Upload className="h-3.5 w-3.5" />
                Importe análises de solo via XLSX, CSV ou HTML. Os dados são validados (profundidades 0-20/20-40, pH 3–9, V% 0–100) antes da importação.
              </p>
              <ImportPanel />
            </TabsContent>
          </Tabs>
        </div>

        <div className="text-center text-xs text-muted-foreground py-4 border-t border-border">
          Dados de fertilidade média • Regiões: {(selectedRegioes.length === 0 ? regioes : selectedRegioes).join(', ') || '—'} • {producers.length} produtores • {data.length} registros
        </div>
      </main>
    </div>
  );
}
