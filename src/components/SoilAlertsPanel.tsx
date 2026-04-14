import { useMemo, useState } from 'react';
import { SoilRecord, SOIL_ATTRIBUTES, sortYears } from '@/lib/parseXlsx';
import { AlertTriangle, AlertCircle, Filter, ChevronDown, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

interface SoilAlert {
  cliente: string;
  fazenda: string;
  campo: string;
  profundidade: string;
  atributo: string;
  atributoLabel: string;
  safraAnterior: string;
  safraAtual: string;
  valorAnterior: number;
  valorAtual: number;
  variacao: number;
  direcao: 'subiu' | 'caiu';
  severidade: 'critico' | 'atencao';
  sugestao: string;
}

const THRESHOLDS: Record<string, { pct?: number; abs?: number }> = {
  ctc: { pct: 30 }, ph: { abs: 1 }, v: { pct: 30 }, m: { pct: 50 },
  ca_t: { pct: 30 }, mg_t: { pct: 30 }, k_t: { pct: 30 }, k_mg: { pct: 30 },
  p: { pct: 30 }, ca_mg: { pct: 30 }, calcio: { pct: 30 }, magnesio: { pct: 30 },
  h_al: { pct: 50 }, enxofre: { pct: 50 },
};

function getAgronomicInsight(attrKey: string, direcao: 'subiu' | 'caiu', profundidade: string): string {
  const insights: Record<string, Record<string, string>> = {
    ctc: {
      subiu: 'Possível aumento de matéria orgânica do solo ou efeito de calagem elevando a CTC efetiva. Verificar se houve incorporação de resíduos orgânicos ou aplicação de calcário em dose elevada.',
      caiu: 'Possível degradação da matéria orgânica do solo, compactação, ou erro analítico. Avaliar manejo de palhada e sistema de rotação. Em solos arenosos, a CTC depende fortemente da MO.',
    },
    ph: {
      subiu: 'Efeito de calagem recente com dose elevada, ou efeito residual acumulado de aplicações anteriores. O pH ideal para a maioria das culturas está entre 5,5 e 6,0 em CaCl₂.',
      caiu: 'Acidificação natural do solo por adubação nitrogenada (ureia/sulfato de amônio), exportação de bases pelas colheitas, ou lixiviação. Reavaliar a necessidade de calagem.',
    },
    v: {
      subiu: 'Efeito positivo da calagem, indicando boa neutralização da acidez e saturação de bases adequada. Valores acima de 70% podem indicar supercalagem.',
      caiu: 'Lixiviação de bases (Ca, Mg, K), alta exportação pela cultura sem reposição adequada, ou efeito da acidificação. Considerar calagem de manutenção.',
    },
    m: {
      subiu: 'Acidificação do solo com liberação de Al³⁺ trocável. Alerta para toxidez de alumínio, que compromete o crescimento radicular. Necessidade urgente de calagem.',
      caiu: 'Efeito positivo da calagem neutralizando o alumínio trocável. Manter o monitoramento para garantir que m% permaneça abaixo de 10%.',
    },
    ca_t: {
      subiu: 'Aumento da participação do cálcio na CTC, possivelmente por calagem com calcário calcítico. Avaliar o equilíbrio Ca:Mg:K para evitar desbalanço.',
      caiu: 'Redução da saturação de Ca na CTC. Pode indicar lixiviação ou deslocamento por outros cátions. Verificar relação Ca/Mg e considerar fonte calcítica.',
    },
    mg_t: {
      subiu: 'Aumento do Mg no complexo sortivo, possivelmente por uso de calcário dolomítico ou adubação com sulfato de magnésio.',
      caiu: 'Redução de Mg/T pode indicar desbalanço Ca:Mg por uso excessivo de calcário calcítico, lixiviação em solos arenosos, ou alta exportação pela cultura.',
    },
    k_t: {
      subiu: 'Adubação potássica elevada ou acúmulo de K em superfície por aplicação a lanço. Valores de K/T acima de 5% podem causar antagonismo com Ca e Mg.',
      caiu: 'Alta exportação de K pela cultura (soja e milho exportam muito K nos grãos), lixiviação em solos arenosos, ou adubação potássica insuficiente.',
    },
    k_mg: {
      subiu: 'Acúmulo de K disponível por adubação potássica recente. Avaliar se o K/T está equilibrado na CTC.',
      caiu: 'Alta extração de K pela cultura ou lixiviação. Em solos com CTC baixa, o K é facilmente lixiviado. Ajustar parcelamento da adubação potássica.',
    },
    p: {
      subiu: 'Efeito residual de fosfatagem corretiva ou adubação fosfatada concentrada. O P tem baixa mobilidade e acumula na camada superficial.',
      caiu: 'Fixação de P pelo solo (adsorção em óxidos de Fe e Al), especialmente em solos argilosos e ácidos. Considerar fosfatagem de manutenção e controle do pH.',
    },
    ca_mg: {
      subiu: 'Aumento da relação Ca/Mg, possivelmente por uso de calcário calcítico. A relação ideal é entre 3:1 e 4:1. Valores muito altos podem inibir absorção de Mg.',
      caiu: 'Redução da relação Ca/Mg, indicando excesso relativo de Mg. Pode ser causado por uso excessivo de calcário dolomítico. Avaliar fonte de corretivo.',
    },
    calcio: {
      subiu: 'Aporte de Ca via calagem (calcítica ou dolomítica) ou gessagem. Avaliar se a CTC comporta o aumento.',
      caiu: 'Lixiviação de Ca, exportação pela cultura, ou diluição pela expansão radicular. Em solos arenosos, o Ca lixivia mais facilmente.',
    },
    magnesio: {
      subiu: 'Aporte de Mg via calcário dolomítico ou adubação com fontes magnesianas.',
      caiu: 'Lixiviação de Mg (mais móvel que Ca), uso de calcário calcítico sem fonte de Mg, ou antagonismo com K em excesso.',
    },
    h_al: {
      subiu: 'Aumento da acidez potencial, indicando acidificação do solo. Pode estar relacionado a adubação nitrogenada intensa ou ausência de calagem.',
      caiu: 'Efeito positivo da calagem reduzindo a acidez potencial. Manter o monitoramento do pH e V%.',
    },
    enxofre: {
      subiu: profundidade.includes('20-40')
        ? 'Efeito da gessagem, com movimentação de sulfato para camadas subsuperficiais. O gesso é a principal fonte de S para essa profundidade.'
        : 'Aporte de S via adubação com fontes sulfatadas (superfosfato simples, sulfato de amônio, MAP+S).',
      caiu: profundidade.includes('20-40')
        ? 'Lixiviação do sulfato para camadas mais profundas ou esgotamento do efeito residual do gesso. Considerar reaplicação de gesso agrícola.'
        : 'Exportação de S pela cultura ou lixiviação. Avaliar fontes de S na adubação.',
    },
  };
  return insights[attrKey]?.[direcao] || 'Variação significativa detectada. Recomenda-se investigação detalhada com análise do histórico de manejo da área.';
}

interface SoilAlertsPanelProps {
  data: SoilRecord[];
}

export function SoilAlertsPanel({ data }: SoilAlertsPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<string>('todos');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const alerts = useMemo(() => {
    const result: SoilAlert[] = [];
    const groups = new Map<string, SoilRecord[]>();
    data.forEach(r => {
      const key = `${r.produtor}|${r.fazenda}|${r.campo}|${r.operacao}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(r);
    });

    groups.forEach((records) => {
      if (records.length < 2) return;
      const sorted = sortYears(records.map(r => r.ano));
      const byYear = new Map<string, SoilRecord>();
      records.forEach(r => byYear.set(r.ano, r));

      for (let i = 1; i < sorted.length; i++) {
        const prevYear = sorted[i - 1];
        const currYear = sorted[i];
        const prev = byYear.get(prevYear);
        const curr = byYear.get(currYear);
        if (!prev || !curr) continue;

        for (const attr of SOIL_ATTRIBUTES) {
          const prevVal = Number(prev[attr.mediaKey as keyof SoilRecord]) || 0;
          const currVal = Number(curr[attr.mediaKey as keyof SoilRecord]) || 0;
          if (prevVal === 0 && currVal === 0) continue;
          if (prevVal === 0) continue;

          const threshold = THRESHOLDS[attr.key];
          if (!threshold) continue;

          let isAlert = false;
          let variacao = 0;

          if (threshold.abs) {
            const diff = Math.abs(currVal - prevVal);
            if (diff >= threshold.abs) { isAlert = true; variacao = (diff / prevVal) * 100; }
          } else if (threshold.pct) {
            variacao = Math.abs((currVal - prevVal) / prevVal) * 100;
            if (variacao >= threshold.pct) isAlert = true;
          }
          if (!isAlert) continue;

          const direcao = currVal > prevVal ? 'subiu' : 'caiu';
          const severidade = variacao > 50 ? 'critico' : 'atencao';

          result.push({
            cliente: curr.produtor, fazenda: curr.fazenda, campo: curr.campo,
            profundidade: curr.operacao, atributo: attr.key, atributoLabel: attr.label,
            safraAnterior: prevYear, safraAtual: currYear,
            valorAnterior: prevVal, valorAtual: currVal,
            variacao: Math.round(variacao * 10) / 10, direcao, severidade,
            sugestao: getAgronomicInsight(attr.key, direcao, curr.operacao),
          });
        }
      }
    });
    return result;
  }, [data]);

  // Group alerts by safraAtual
  const alertsBySafra = useMemo(() => {
    const map = new Map<string, SoilAlert[]>();
    alerts.forEach(a => {
      if (!map.has(a.safraAtual)) map.set(a.safraAtual, []);
      map.get(a.safraAtual)!.push(a);
    });
    // Sort safras descending (most recent first)
    const safras = sortYears([...map.keys()]).reverse();
    return safras.map(s => ({ safra: s, alerts: map.get(s)! }));
  }, [alerts]);

  // Available safras for filter
  const allSafras = useMemo(() => alertsBySafra.map(g => g.safra), [alertsBySafra]);
  const [selectedSafra, setSelectedSafra] = useState<string>('');

  // Auto-select latest safra
  useMemo(() => {
    if (allSafras.length > 0 && !selectedSafra) {
      setSelectedSafra(allSafras[0]);
    }
  }, [allSafras]);

  const currentGroup = useMemo(() => {
    if (!selectedSafra) return alertsBySafra[0] || null;
    return alertsBySafra.find(g => g.safra === selectedSafra) || null;
  }, [alertsBySafra, selectedSafra]);

  const filteredAlerts = useMemo(() => {
    if (!currentGroup) return [];
    let filtered = currentGroup.alerts;
    if (severityFilter !== 'todos') {
      filtered = filtered.filter(a => a.severidade === severityFilter);
    }
    return filtered.sort((a, b) => b.variacao - a.variacao);
  }, [currentGroup, severityFilter]);

  const totalCritical = currentGroup?.alerts.filter(a => a.severidade === 'critico').length || 0;
  const totalAttention = currentGroup?.alerts.filter(a => a.severidade === 'atencao').length || 0;

  // Group filtered alerts by cliente for accordion display
  const alertsByCliente = useMemo(() => {
    const map = new Map<string, SoilAlert[]>();
    filteredAlerts.forEach(a => {
      if (!map.has(a.cliente)) map.set(a.cliente, []);
      map.get(a.cliente)!.push(a);
    });
    return [...map.entries()]
      .map(([cliente, alerts]) => ({
        cliente,
        alerts,
        criticalCount: alerts.filter(a => a.severidade === 'critico').length,
        attentionCount: alerts.filter(a => a.severidade === 'atencao').length,
        maxVariacao: Math.max(...alerts.map(a => a.variacao)),
      }))
      .sort((a, b) => b.maxVariacao - a.maxVariacao);
  }, [filteredAlerts]);

  const [expandedClientes, setExpandedClientes] = useState<Set<string>>(new Set());

  const toggleCliente = (cliente: string) => {
    setExpandedClientes(prev => {
      const next = new Set(prev);
      if (next.has(cliente)) next.delete(cliente); else next.add(cliente);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Summary + Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="border-destructive/30 bg-destructive/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-destructive" />
              Críticos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-destructive">{totalCritical}</p>
            <p className="text-xs text-muted-foreground">Variação &gt; 50%</p>
          </CardContent>
        </Card>
        <Card className="border-amber-500/30 bg-amber-500/5 dark:border-amber-400/30 dark:bg-amber-400/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              Atenção
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{totalAttention}</p>
            <p className="text-xs text-muted-foreground">Variação 30-50%</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{currentGroup?.alerts.length || 0}</p>
            <p className="text-xs text-muted-foreground">{alertsByCliente.length} produtores</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Safras Analisadas</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{alertsBySafra.length}</p>
            <p className="text-xs text-muted-foreground">com variações detectadas</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium text-muted-foreground">Safra:</span>
          <Select value={selectedSafra} onValueChange={setSelectedSafra}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Selecione a safra" />
            </SelectTrigger>
            <SelectContent>
              {allSafras.map(s => {
                const group = alertsBySafra.find(g => g.safra === s)!;
                return (
                  <SelectItem key={s} value={s}>
                    {s} ({group.alerts.length} alertas)
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">Severidade:</span>
          <Select value={severityFilter} onValueChange={setSeverityFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="critico">Apenas Críticos</SelectItem>
              <SelectItem value="atencao">Apenas Atenção</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Alerts grouped by cliente */}
      {alertsByCliente.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            Nenhum alerta encontrado para a safra e filtros selecionados.
          </CardContent>
        </Card>
      )}

      {alertsByCliente.map(({ cliente, alerts: clientAlerts, criticalCount, attentionCount }) => (
        <Collapsible
          key={cliente}
          open={expandedClientes.has(cliente)}
          onOpenChange={() => toggleCliente(cliente)}
        >
          <Card>
            <CollapsibleTrigger className="w-full">
              <CardHeader className="py-3 px-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {expandedClientes.has(cliente)
                      ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      : <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    }
                    <CardTitle className="text-sm font-semibold">{cliente}</CardTitle>
                    <span className="text-xs text-muted-foreground">
                      {clientAlerts.length} alerta{clientAlerts.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {criticalCount > 0 && (
                      <Badge variant="destructive" className="text-[10px]">
                        {criticalCount} crítico{criticalCount !== 1 ? 's' : ''}
                      </Badge>
                    )}
                    {attentionCount > 0 && (
                      <Badge className="bg-amber-500/80 hover:bg-amber-500 text-white text-[10px]">
                        {attentionCount} atenção
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <CardContent className="p-0 pt-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Fazenda</TableHead>
                        <TableHead>Talhão</TableHead>
                        <TableHead>Prof.</TableHead>
                        <TableHead>Atributo</TableHead>
                        <TableHead className="text-right">Safra Ant.</TableHead>
                        <TableHead className="text-right">Safra Atual</TableHead>
                        <TableHead className="text-right">Var. (%)</TableHead>
                        <TableHead>Sev.</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {clientAlerts.map((alert, idx) => {
                        const rowKey = `${cliente}-${idx}`;
                        return (
                          <>
                            <TableRow
                              key={rowKey}
                              className="cursor-pointer hover:bg-muted/50"
                              onClick={() => setExpandedRow(expandedRow === rowKey ? null : rowKey)}
                            >
                              <TableCell className="text-xs">{alert.fazenda}</TableCell>
                              <TableCell className="text-xs">{alert.campo}</TableCell>
                              <TableCell className="text-xs">{alert.profundidade}</TableCell>
                              <TableCell className="text-xs font-medium">{alert.atributoLabel}</TableCell>
                              <TableCell className="text-right text-xs">
                                <div className="text-muted-foreground text-[10px]">{alert.safraAnterior}</div>
                                {alert.valorAnterior.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-right text-xs">
                                <div className="text-muted-foreground text-[10px]">{alert.safraAtual}</div>
                                {alert.valorAtual.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-right text-xs font-bold">
                                <span className={alert.direcao === 'subiu' ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'}>
                                  {alert.direcao === 'subiu' ? '↑' : '↓'} {alert.variacao}%
                                </span>
                              </TableCell>
                              <TableCell>
                                {alert.severidade === 'critico' ? (
                                  <Badge variant="destructive" className="text-[10px]">Crítico</Badge>
                                ) : (
                                  <Badge className="bg-amber-500/80 hover:bg-amber-500 text-white text-[10px]">Atenção</Badge>
                                )}
                              </TableCell>
                            </TableRow>
                            {expandedRow === rowKey && (
                              <TableRow key={`${rowKey}-detail`}>
                                <TableCell colSpan={8} className="bg-muted/30 border-l-4 border-l-primary">
                                  <div className="py-2 px-3">
                                    <p className="text-xs font-semibold text-primary mb-1">
                                      💡 {alert.atributoLabel} {alert.direcao === 'subiu' ? 'aumentou' : 'diminuiu'} {alert.variacao}% ({alert.safraAnterior} → {alert.safraAtual})
                                    </p>
                                    <p className="text-xs text-muted-foreground leading-relaxed">{alert.sugestao}</p>
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      ))}
    </div>
  );
}
