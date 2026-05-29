// Agronomic suggestions per map layer for VRT seeding decisions.
import type { MapImage, MapLayerType } from './zonasStorage';

export interface FertilityContext {
  ph?: number;
  ctc?: number;
  v?: number;       // saturação por bases (%)
  m?: number;       // saturação por alumínio (%)
  p?: number;       // mg/dm³
  k?: number;       // mg/dm³
  ca?: number;
  mg?: number;
}

export interface Suggestion {
  title: string;
  rationale: string;
  vrtRule: string;            // como traduzir para taxa variável
  factors: { low: number; mid: number; high: number }; // multiplicadores recomendados sobre população base
  basePopulationHint?: string;
  cautions?: string[];
}

const F = (lo: number, mi: number, hi: number) => ({ low: lo, mid: mi, high: hi });

export function suggestForMap(map: MapImage, fert?: FertilityContext | null): Suggestion {
  const layer: MapLayerType = map.layerType;
  const baseSuggestions: Record<MapLayerType, Suggestion> = {
    produtividade: {
      title: 'Produtividade histórica (colhedora)',
      rationale:
        'Mapa de produtividade indica o potencial real entregue pela lavoura. Zonas de alta produtividade tendem a responder bem ao aumento de população; zonas de baixa produtividade frequentemente são limitadas por solo/água — aumentar população nelas reduz lucro.',
      vrtRule:
        'Reduzir população em zonas BAIXAS (-10 a -20%) e elevar em zonas ALTAS (+10 a +15%) sobre a população média do híbrido.',
      factors: F(0.85, 1.0, 1.15),
      basePopulationHint: 'Use a população recomendada do híbrido como base (ex.: 320k milho, 270-320k soja).',
    },
    ndvi: {
      title: 'NDVI (vigor vegetativo de uma safra)',
      rationale:
        'NDVI de uma única safra reflete vigor da cultura naquele momento, mas pode estar enviesado por nuvens/data. Use como proxy de potencial quando não há mapa de produtividade.',
      vrtRule:
        'Aumentar população em manchas de alto NDVI (solos mais produtivos) e reduzir nas baixas. Confirme com pelo menos 1 mapa de fertilidade ou produtividade.',
      factors: F(0.9, 1.0, 1.1),
      cautions: ['Validar a data da imagem e cobertura de nuvens antes de usar isoladamente.'],
    },
    ndvi_media_multianos: {
      title: 'NDVI — média multi-anos',
      rationale:
        'Média plurianual de NDVI é um dos melhores estimadores de potencial produtivo, pois suaviza efeitos climáticos e mostra zonas estáveis de alto/baixo vigor.',
      vrtRule:
        'Driver principal de VRT quando não há histórico de produtividade. Use amplitude maior entre zonas: BAIXA -15%, MÉDIA padrão, ALTA +15%.',
      factors: F(0.85, 1.0, 1.15),
    },
    evi: {
      title: 'EVI (vigor vegetativo)',
      rationale:
        'EVI tem melhor desempenho que NDVI em biomassa alta (saturação). Útil em soja/milho em pleno desenvolvimento.',
      vrtRule: 'Tratar como NDVI; calibrar limites por estande observado.',
      factors: F(0.9, 1.0, 1.1),
    },
    ctc: {
      title: 'CTC (capacidade de troca catiônica)',
      rationale:
        'CTC reflete textura/argila e capacidade de retenção de nutrientes e água. Solos com CTC alta retêm mais água e suportam estandes mais altos com menor risco.',
      vrtRule:
        'Aumentar população em zonas de CTC alta (>10 cmolc/dm³) e reduzir em CTC muito baixa (<5) para evitar estresse hídrico.',
      factors: F(0.88, 1.0, 1.12),
      cautions: ['Calibrar amplitude pela cultura: milho responde mais que soja a CTC.'],
    },
    ctc_media_multianos: {
      title: 'CTC — média multi-anos',
      rationale:
        'CTC consolidada elimina ruído amostral e revela zonas estruturais (textura). Excelente para VRT estável ano-a-ano.',
      vrtRule:
        'Use como camada estrutural permanente do zoneamento; combine com NDVI multi-anos para definir 3 classes.',
      factors: F(0.85, 1.0, 1.15),
    },
    ph: {
      title: 'pH em água',
      rationale:
        'pH abaixo de 5.2 limita disponibilidade de P e induz toxidez de Al; aumentar população em zona ácida desperdiça sementes.',
      vrtRule:
        'Antes de elevar população, corrigir acidez via VRT de calcário. Reduzir 10-15% em zonas com pH <5.2 enquanto não corrigido.',
      factors: F(0.85, 1.0, 1.0),
      cautions: ['Priorize calagem VRT antes de VRT de sementes em zonas ácidas.'],
    },
    v_percent: {
      title: 'Saturação por bases (V%)',
      rationale:
        'V% <50% indica solo com fertilidade química limitante. Zonas com V% alta suportam maior população.',
      vrtRule:
        'Reduzir 10-15% nas zonas com V% <50 e aumentar 10% nas zonas com V% >70 (até o teto agronômico do híbrido).',
      factors: F(0.88, 1.0, 1.1),
    },
    fertilidade: {
      title: 'Mapa de fertilidade composto',
      rationale:
        'Índice composto (P, K, V%, CTC, MO) — bom proxy de potencial químico do solo.',
      vrtRule: 'Usar como camada principal de VRT junto com produtividade ou NDVI multi-anos.',
      factors: F(0.87, 1.0, 1.13),
    },
    textura: {
      title: 'Textura do solo (argila/areia)',
      rationale:
        'Define retenção de água e nutrientes. Areia → menor potencial, alta resposta a estresse hídrico.',
      vrtRule:
        'Reduzir população em zonas arenosas (-15%); aumentar em zonas argilosas (+10%). Combine com profundidade efetiva.',
      factors: F(0.85, 1.0, 1.1),
    },
    topografia: {
      title: 'Topografia / Elevação',
      rationale:
        'Cotas baixas tendem a acumular água (e perder em excesso); topos sofrem com déficit hídrico. Não usar isoladamente — combinar com produtividade.',
      vrtRule:
        'Suavizar VRT: amplitude reduzida (±5-8%). Evitar grandes saltos em encostas íngremes.',
      factors: F(0.92, 1.0, 1.08),
      cautions: ['Em áreas com erosão, priorizar manejo de cobertura antes de VRT.'],
    },
    condutividade: {
      title: 'Condutividade elétrica aparente (CEa)',
      rationale:
        'CEa é proxy direto de textura/umidade/CTC. Excelente camada base para zoneamento.',
      vrtRule:
        'Driver primário: CEa alta → maior população; CEa baixa → menor. Valide com 1 safra de colhedora.',
      factors: F(0.85, 1.0, 1.15),
    },
    outro: {
      title: 'Camada adicional',
      rationale: 'Camada não classificada — interprete junto com fertilidade e produtividade.',
      vrtRule: 'Aplicar VRT moderada (±10%) e ajustar após validação a campo.',
      factors: F(0.9, 1.0, 1.1),
    },
  };

  const s = { ...baseSuggestions[layer] };

  // Refine using fertility context
  if (fert) {
    const cautions: string[] = [...(s.cautions ?? [])];
    if (fert.ph !== undefined && fert.ph > 0 && fert.ph < 5.2) {
      cautions.push(`pH médio ${fert.ph.toFixed(2)} (<5.2): priorizar calagem VRT — reduzir teto da zona ALTA para 1.05.`);
      s.factors = { ...s.factors, high: Math.min(s.factors.high, 1.05) };
    }
    if (fert.v !== undefined && fert.v > 0 && fert.v < 50) {
      cautions.push(`V% médio ${fert.v.toFixed(0)}% (<50%): solo com baixa fertilidade — reduzir piso da zona BAIXA em 5%.`);
      s.factors = { ...s.factors, low: Math.max(0.75, s.factors.low - 0.05) };
    }
    if (fert.m !== undefined && fert.m > 10) {
      cautions.push(`m% (sat. Al) ${fert.m.toFixed(0)}% (>10%): toxidez de alumínio — não elevar população antes de corrigir.`);
      s.factors = { ...s.factors, high: Math.min(s.factors.high, 1.0) };
    }
    if (fert.ctc !== undefined && fert.ctc > 0 && fert.ctc < 6) {
      cautions.push(`CTC média ${fert.ctc.toFixed(1)} (<6): baixa retenção — usar amplitude conservadora.`);
    }
    if (fert.k !== undefined && fert.k > 0 && fert.k < 60) {
      cautions.push(`K médio ${fert.k.toFixed(0)} mg/dm³ (<60): considerar VRT de KCl antes de elevar população.`);
    }
    if (fert.p !== undefined && fert.p > 0 && fert.p < 10) {
      cautions.push(`P médio ${fert.p.toFixed(1)} mg/dm³ (<10): fósforo limitante — corrigir antes de VRT agressivo.`);
    }
    if (cautions.length) s.cautions = cautions;
  }

  return s;
}
