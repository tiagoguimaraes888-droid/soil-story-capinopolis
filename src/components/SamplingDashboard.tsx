import { useState, useEffect, useMemo } from 'react';
import { loadSamplingData, SamplingRecord, getDaysAgo, getUrgencyLevel } from '@/lib/parseSampling';
import { Loader2, AlertTriangle, CheckCircle2, Clock, MapPin, Users, FlaskConical, BarChart3, Globe } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MultiSelectFilter } from '@/components/MultiSelectFilter';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';

function formatDate(d: string | null) {
  if (!d) return '-';
  const parts = d.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return d;
}

const urgencyColors = {
  critical: 'bg-destructive text-destructive-foreground',
  high: 'bg-orange-500 text-white',
  medium: 'bg-yellow-500 text-white',
  low: 'bg-muted text-muted-foreground',
};

const urgencyLabels = {
  critical: 'URGENTE',
  high: 'ALTA',
  medium: 'MÉDIA',
  low: 'BAIXA',
};

export function SamplingDashboard() {
  const [data, setData] = useState<SamplingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRegioes, setSelectedRegioes] = useState<string[]>([]);
  const [selectedClientes, setSelectedClientes] = useState<string[]>([]);
  const [selectedFazendas, setSelectedFazendas] = useState<string[]>([]);
  const [selectedAmostradores, setSelectedAmostradores] = useState<string[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string[]>([]);

  useEffect(() => {
    loadSamplingData().then(records => {
      setData(records);
      setLoading(false);
    });
  }, []);

  const regioes = useMemo(() => [...new Set(data.map(r => r.regiao))].filter(Boolean).sort(), [data]);
  const clientes = useMemo(() => {
    const f = data.filter(r => selectedRegioes.length === 0 || selectedRegioes.includes(r.regiao));
    return [...new Set(f.map(r => r.cliente))].filter(Boolean).sort();
  }, [data, selectedRegioes]);
  const fazendas = useMemo(() => {
    const f = data.filter(r =>
      (selectedRegioes.length === 0 || selectedRegioes.includes(r.regiao)) &&
      (selectedClientes.length === 0 || selectedClientes.includes(r.cliente))
    );
    return [...new Set(f.map(r => r.fazenda))].filter(Boolean).sort();
  }, [data, selectedRegioes, selectedClientes]);
  const amostradores = useMemo(() => [...new Set(data.map(r => r.amostrador))].filter(Boolean).sort(), [data]);
  const statuses = useMemo(() => [...new Set(data.map(r => r.status))].sort(), [data]);

  const filtered = useMemo(() => data.filter(r =>
    (selectedRegioes.length === 0 || selectedRegioes.includes(r.regiao)) &&
    (selectedClientes.length === 0 || selectedClientes.includes(r.cliente)) &&
    (selectedFazendas.length === 0 || selectedFazendas.includes(r.fazenda)) &&
    (selectedAmostradores.length === 0 || selectedAmostradores.includes(r.amostrador)) &&
    (selectedStatus.length === 0 || selectedStatus.includes(r.status))
  ), [data, selectedRegioes, selectedClientes, selectedFazendas, selectedAmostradores, selectedStatus]);

  // Only records that need sampling (exclude S/ ANÁLISE / REC. S/ AMOSTRAGEM)
  const filteredComAmostragem = useMemo(() => filtered.filter(r => !r.semAmostragem), [filtered]);

  // Stats - only count areas that need sampling
  const totalArea = filteredComAmostragem.reduce((s, r) => s + r.areaProjeto, 0);
  const areaColetada = filteredComAmostragem.filter(r => r.status === 'Concluído').reduce((s, r) => s + r.areaProjeto, 0);
  const areaPendente = filteredComAmostragem.filter(r => r.status === 'Pendente').reduce((s, r) => s + r.areaProjeto, 0);
  const areaLab = filteredComAmostragem.filter(r => r.dataEnvioLab).reduce((s, r) => s + (r.areaOficial || r.areaProjeto), 0);
  const totalPontos = filteredComAmostragem.reduce((s, r) => s + r.totalPontos, 0);
  const pontosColetados = filteredComAmostragem.reduce((s, r) => s + r.totalColetado, 0);
  const areaSemAmostragem = filtered.filter(r => r.semAmostragem).reduce((s, r) => s + r.areaProjeto, 0);

  // Sampler stats
  const samplerStats = useMemo(() => {
    const map: Record<string, { pontos: number; areas: number; talhoes: number }> = {};
    filteredComAmostragem.forEach(r => {
      const samplers = [
        { name: 'ARTUR', pts: r.pontosArtur },
        { name: 'BRENO', pts: r.pontosBruno },
        { name: 'CARLOS', pts: r.pontosCarlos },
        { name: 'WILLIAN', pts: r.pontosWillian },
      ];
      samplers.forEach(s => {
        if (s.pts > 0) {
          if (!map[s.name]) map[s.name] = { pontos: 0, areas: 0, talhoes: 0 };
          map[s.name].pontos += s.pts;
          map[s.name].areas += r.areaProjeto * (s.pts / (r.totalColetado || 1));
          map[s.name].talhoes += 1;
        }
      });
    });
    return Object.entries(map).sort((a, b) => b[1].pontos - a[1].pontos);
  }, [filteredComAmostragem]);

  // Urgent areas - only areas that need sampling
  const urgentAreas = useMemo(() => {
    return filteredComAmostragem
      .filter(r => r.status === 'Pendente')
      .map(r => ({ ...r, urgency: getUrgencyLevel(r)!, daysAgo: getDaysAgo(r.dataLiberacao) }))
      .sort((a, b) => (b.daysAgo ?? -1) - (a.daysAgo ?? -1));
  }, [filteredComAmostragem]);

  // Client summary
  const clientSummary = useMemo(() => {
    const map: Record<string, { total: number; coletada: number; pendente: number; lab: number; talhoes: number; semAmostragem: number }> = {};
    filtered.forEach(r => {
      if (!map[r.cliente]) map[r.cliente] = { total: 0, coletada: 0, pendente: 0, lab: 0, talhoes: 0, semAmostragem: 0 };
      map[r.cliente].talhoes += 1;
      if (r.semAmostragem) {
        map[r.cliente].semAmostragem += r.areaProjeto;
        return;
      }
      map[r.cliente].total += r.areaProjeto;
      if (r.status === 'Concluído') map[r.cliente].coletada += r.areaProjeto;
      if (r.status === 'Pendente') map[r.cliente].pendente += r.areaProjeto;
      if (r.dataEnvioLab) map[r.cliente].lab += r.areaOficial || r.areaProjeto;
    });
    return Object.entries(map).sort((a, b) => b[1].pendente - a[1].pendente);
  }, [filtered]);

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Carregando controle de amostragem...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="sr-only">Controle de Amostragem de Solo</h2>
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <MultiSelectFilter label="Região" allLabel="Todas" options={regioes} selected={selectedRegioes} onSelectionChange={setSelectedRegioes} width="w-[200px]" />
        <MultiSelectFilter label="Clientes" allLabel="Todos" options={clientes} selected={selectedClientes} onSelectionChange={setSelectedClientes} width="w-[240px]" />
        <MultiSelectFilter label="Fazendas" allLabel="Todas" options={fazendas} selected={selectedFazendas} onSelectionChange={setSelectedFazendas} width="w-[240px]" />
        <MultiSelectFilter label="Amostradores" allLabel="Todos" options={amostradores} selected={selectedAmostradores} onSelectionChange={setSelectedAmostradores} width="w-[200px]" />
        <MultiSelectFilter label="Status" allLabel="Todos" options={statuses} selected={selectedStatus} onSelectionChange={setSelectedStatus} width="w-[180px]" />
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><MapPin className="h-3.5 w-3.5" /> Área p/ Coleta</div>
            <p className="text-xl font-bold">{totalArea.toFixed(0)} ha</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-green-600 text-xs mb-1"><CheckCircle2 className="h-3.5 w-3.5" /> Coletada</div>
            <p className="text-xl font-bold text-green-600">{areaColetada.toFixed(0)} ha</p>
            <p className="text-xs text-muted-foreground">{totalArea > 0 ? ((areaColetada / totalArea) * 100).toFixed(1) : 0}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-destructive text-xs mb-1"><Clock className="h-3.5 w-3.5" /> Pendente</div>
            <p className="text-xl font-bold text-destructive">{areaPendente.toFixed(0)} ha</p>
            <p className="text-xs text-muted-foreground">{totalArea > 0 ? ((areaPendente / totalArea) * 100).toFixed(1) : 0}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-blue-600 text-xs mb-1"><FlaskConical className="h-3.5 w-3.5" /> Enviado Lab</div>
            <p className="text-xl font-bold text-blue-600">{areaLab.toFixed(0)} ha</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><BarChart3 className="h-3.5 w-3.5" /> Total Pontos</div>
            <p className="text-xl font-bold">{totalPontos.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><Users className="h-3.5 w-3.5" /> Coletados</div>
            <p className="text-xl font-bold">{pontosColetados.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">{totalPontos > 0 ? ((pontosColetados / totalPontos) * 100).toFixed(1) : 0}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><Globe className="h-3.5 w-3.5" /> S/ Amostragem</div>
            <p className="text-xl font-bold">{areaSemAmostragem.toFixed(0)} ha</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="urgentes" className="space-y-4">
        <TabsList className="bg-muted flex-wrap h-auto gap-1 p-1">
          <TabsTrigger value="urgentes">🚨 Alertas</TabsTrigger>
          <TabsTrigger value="amostradores">👷 Amostradores</TabsTrigger>
          <TabsTrigger value="clientes">📊 Por Cliente</TabsTrigger>
          <TabsTrigger value="geoprocessamento">🌐 Geoprocessamento</TabsTrigger>
          <TabsTrigger value="detalhes">📋 Detalhes</TabsTrigger>
        </TabsList>

        {/* Urgent Areas Tab */}
        <TabsContent value="urgentes" className="space-y-4">
          {urgentAreas.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">Nenhuma área pendente encontrada</CardContent></Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                  Áreas Pendentes - Ordenadas por Urgência ({urgentAreas.length} talhões)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Urgência</TableHead>
                      <TableHead>Região</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Fazenda</TableHead>
                      <TableHead>Talhão</TableHead>
                      <TableHead className="text-right">Área (ha)</TableHead>
                      <TableHead className="text-right">Pontos</TableHead>
                      <TableHead>Liberação</TableHead>
                      <TableHead className="text-right">Dias</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {urgentAreas.map((r, i) => (
                      <TableRow key={i} className={r.urgency === 'critical' ? 'bg-destructive/5' : r.urgency === 'high' ? 'bg-orange-500/5' : ''}>
                        <TableCell>
                          <Badge className={urgencyColors[r.urgency] || ''}>
                            {urgencyLabels[r.urgency] || '-'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{r.regiao}</TableCell>
                        <TableCell className="font-medium">{r.cliente}</TableCell>
                        <TableCell>{r.fazenda}</TableCell>
                        <TableCell>{r.talhao}</TableCell>
                        <TableCell className="text-right">{r.areaProjeto.toFixed(1)}</TableCell>
                        <TableCell className="text-right">{r.totalPontos}</TableCell>
                        <TableCell>{formatDate(r.dataLiberacao)}</TableCell>
                        <TableCell className="text-right font-bold">{r.daysAgo ?? '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Samplers Tab */}
        <TabsContent value="amostradores" className="space-y-4">
          {/* Performance Bar Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Pontos Coletados por Amostrador</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={samplerStats.map(([name, s]) => ({ name, pontos: s.pontos }))} layout="vertical" margin={{ left: 10, right: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis type="number" tick={{ fontSize: 12 }} />
                    <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 12 }} />
                    <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                    <Bar dataKey="pontos" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} name="Pontos">
                      <LabelList dataKey="pontos" position="right" formatter={(v: number) => v.toLocaleString()} style={{ fontSize: 12, fontWeight: 'bold' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Área Equivalente (ha) por Amostrador</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={samplerStats.map(([name, s]) => ({ name, area: Math.round(s.areas) }))} layout="vertical" margin={{ left: 10, right: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis type="number" tick={{ fontSize: 12 }} />
                    <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 12 }} />
                    <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                    <Bar dataKey="area" fill="hsl(var(--chart-2))" radius={[0, 4, 4, 0]} name="Área (ha)">
                      <LabelList dataKey="area" position="right" formatter={(v: number) => `${v.toLocaleString()} ha`} style={{ fontSize: 12, fontWeight: 'bold' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Talhões chart */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Talhões Atendidos por Amostrador</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={samplerStats.map(([name, s]) => ({ name, talhoes: s.talhoes }))} margin={{ left: 10, right: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                  <Bar dataKey="talhoes" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} name="Talhões">
                    <LabelList dataKey="talhoes" position="top" style={{ fontSize: 12, fontWeight: 'bold' }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Rendimento - Pontos/dia estimation */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Rendimento Comparativo (Pontos / Área / Talhões)</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <RadarChart data={(() => {
                  const maxP = Math.max(...samplerStats.map(([,s]) => s.pontos), 1);
                  const maxA = Math.max(...samplerStats.map(([,s]) => s.areas), 1);
                  const maxT = Math.max(...samplerStats.map(([,s]) => s.talhoes), 1);
                  return [
                    { metric: 'Pontos', ...Object.fromEntries(samplerStats.map(([n, s]) => [n, Math.round(s.pontos / maxP * 100)])) },
                    { metric: 'Área (ha)', ...Object.fromEntries(samplerStats.map(([n, s]) => [n, Math.round(s.areas / maxA * 100)])) },
                    { metric: 'Talhões', ...Object.fromEntries(samplerStats.map(([n, s]) => [n, Math.round(s.talhoes / maxT * 100)])) },
                  ];
                })()}>
                  <PolarGrid stroke="hsl(var(--border))" />
                  <PolarAngleAxis dataKey="metric" tick={{ fontSize: 12 }} />
                  <PolarRadiusAxis tick={{ fontSize: 10 }} domain={[0, 100]} />
                  {samplerStats.map(([name], idx) => (
                    <Radar key={name} name={name} dataKey={name} stroke={`hsl(var(--chart-${idx + 1}))`} fill={`hsl(var(--chart-${idx + 1}))`} fillOpacity={0.15} />
                  ))}
                  <Legend />
                  <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                </RadarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Summary cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {samplerStats.map(([name, stats]) => (
              <Card key={name}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Users className="h-4 w-4 text-primary" />
                    {name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Pontos coletados</span>
                    <span className="font-bold">{stats.pontos.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Área equivalente</span>
                    <span className="font-bold">{stats.areas.toFixed(0)} ha</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Talhões atendidos</span>
                    <span className="font-bold">{stats.talhoes}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Média pts/talhão</span>
                    <span className="font-bold">{stats.talhoes > 0 ? (stats.pontos / stats.talhoes).toFixed(1) : 0}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Client Summary Tab */}
        <TabsContent value="clientes" className="space-y-4">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Região</TableHead>
                    <TableHead className="text-right">Talhões</TableHead>
                    <TableHead className="text-right">Área Coleta (ha)</TableHead>
                    <TableHead className="text-right">Coletada (ha)</TableHead>
                    <TableHead className="text-right">Pendente (ha)</TableHead>
                    <TableHead className="text-right">Enviado Lab (ha)</TableHead>
                    <TableHead className="text-right">S/ Amostr. (ha)</TableHead>
                    <TableHead className="text-right">% Concluído</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clientSummary.map(([name, s]) => {
                    const clienteRegiao = filtered.find(r => r.cliente === name)?.regiao || '';
                    return (
                      <TableRow key={name}>
                        <TableCell className="font-medium">{name}</TableCell>
                        <TableCell className="text-xs">{clienteRegiao}</TableCell>
                        <TableCell className="text-right">{s.talhoes}</TableCell>
                        <TableCell className="text-right">{s.total.toFixed(0)}</TableCell>
                        <TableCell className="text-right text-green-600">{s.coletada.toFixed(0)}</TableCell>
                        <TableCell className="text-right text-destructive font-bold">{s.pendente.toFixed(0)}</TableCell>
                        <TableCell className="text-right text-blue-600">{s.lab.toFixed(0)}</TableCell>
                        <TableCell className="text-right text-muted-foreground">{s.semAmostragem.toFixed(0)}</TableCell>
                        <TableCell className="text-right">
                          <Badge variant={s.total > 0 && s.coletada / s.total >= 1 ? 'default' : 'secondary'}>
                            {s.total > 0 ? ((s.coletada / s.total) * 100).toFixed(0) : 0}%
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Geoprocessamento Tab */}
        <TabsContent value="geoprocessamento" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Globe className="h-5 w-5 text-primary" />
                Controle de Geoprocessamento
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Região</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Fazenda</TableHead>
                      <TableHead>Talhão</TableHead>
                      <TableHead className="text-right">Área (ha)</TableHead>
                      <TableHead>Envio Lab</TableHead>
                      <TableHead>Receb. Laudos</TableHead>
                      <TableHead>Lanç. Resultados</TableHead>
                      <TableHead>Geração Cálculos</TableHead>
                      <TableHead>Recomendações</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered
                      .filter(r => !r.semAmostragem)
                      .map((r, i) => {
                        const steps = [
                          r.dataEnvioLab,
                          r.dataRecebimentoLaudos,
                          r.dataLancamentoResultados,
                          r.dataGeracaoEquacoes,
                          r.dataRecomendacoes,
                        ];
                        const completedSteps = steps.filter(Boolean).length;
                        const geoStatus = completedSteps === 0 ? 'Aguardando' :
                          completedSteps === 5 ? 'Concluído' : `${completedSteps}/5`;

                        return (
                          <TableRow key={i}>
                            <TableCell className="text-xs">{r.regiao}</TableCell>
                            <TableCell className="font-medium text-xs">{r.cliente}</TableCell>
                            <TableCell className="text-xs">{r.fazenda}</TableCell>
                            <TableCell className="text-xs">{r.talhao}</TableCell>
                            <TableCell className="text-right text-xs">{r.areaProjeto.toFixed(1)}</TableCell>
                            <TableCell className="text-xs">{formatDate(r.dataEnvioLab)}</TableCell>
                            <TableCell className="text-xs">{formatDate(r.dataRecebimentoLaudos)}</TableCell>
                            <TableCell className="text-xs">{formatDate(r.dataLancamentoResultados)}</TableCell>
                            <TableCell className="text-xs">{formatDate(r.dataGeracaoEquacoes)}</TableCell>
                            <TableCell className="text-xs">{formatDate(r.dataRecomendacoes)}</TableCell>
                            <TableCell>
                              <Badge variant={completedSteps === 5 ? 'default' : completedSteps === 0 ? 'destructive' : 'secondary'} className="text-xs">
                                {geoStatus}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Details Tab */}
        <TabsContent value="detalhes" className="space-y-4">
          <Card>
            <CardContent className="pt-6">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Região</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Fazenda</TableHead>
                      <TableHead>Talhão</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead className="text-right">Área (ha)</TableHead>
                      <TableHead className="text-right">Pontos</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Liberação</TableHead>
                      <TableHead>Coleta</TableHead>
                      <TableHead>Amostrador</TableHead>
                      <TableHead>Envio Lab</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((r, i) => (
                      <TableRow key={i} className={r.semAmostragem ? 'opacity-60' : ''}>
                        <TableCell className="text-xs">{r.regiao}</TableCell>
                        <TableCell className="font-medium text-xs">{r.cliente}</TableCell>
                        <TableCell className="text-xs">{r.fazenda}</TableCell>
                        <TableCell className="text-xs">{r.talhao}</TableCell>
                        <TableCell className="text-xs">
                          {r.semAmostragem ? (
                            <Badge variant="outline" className="text-xs">S/ Amostr.</Badge>
                          ) : r.servico}
                        </TableCell>
                        <TableCell className="text-right text-xs">{r.areaProjeto.toFixed(1)}</TableCell>
                        <TableCell className="text-right text-xs">{r.semAmostragem ? '-' : `${r.totalColetado}/${r.totalPontos}`}</TableCell>
                        <TableCell>
                          <Badge variant={r.status === 'Concluído' ? 'default' : r.status === 'Pendente' ? 'destructive' : 'secondary'} className="text-xs">
                            {r.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{formatDate(r.dataLiberacao)}</TableCell>
                        <TableCell className="text-xs">{formatDate(r.dataColeta)}</TableCell>
                        <TableCell className="text-xs">{r.amostrador}</TableCell>
                        <TableCell className="text-xs">{formatDate(r.dataEnvioLab)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
