// Analyze imported map images + fertility context with Lovable AI.
// - Vision analysis: coherence of attributes, recommended drivers for zoning.
// - Image generation: suggested management-zone map (3 classes) using the maps as references.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

interface MapInput {
  name: string;
  layerType: string;
  layerLabel: string;
  year?: number;
  dataUrl: string; // base64 data URL
}
interface Fertility {
  ano?: number;
  ph?: number; ctc?: number; v?: number; m?: number;
  p?: number; k?: number; ca?: number; mg?: number;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const maps: MapInput[] = body.maps ?? [];
    const fert: Fertility | null = body.fertility ?? null;
    const fieldName: string = body.fieldName ?? 'talhão';
    const mode: 'analysis' | 'zone_map' | 'both' = body.mode ?? 'both';

    if (!maps.length) {
      return new Response(JSON.stringify({ error: 'Envie ao menos 1 mapa.' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const apiKey = Deno.env.get('LOVABLE_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'LOVABLE_API_KEY ausente.' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const fertText = fert
      ? `Resumo de fertilidade 0-20cm (ano ${fert.ano ?? '-'}): pH=${fert.ph?.toFixed?.(2) ?? '-'}, CTC=${fert.ctc?.toFixed?.(1) ?? '-'} cmolc/dm³, V%=${fert.v?.toFixed?.(0) ?? '-'}, m%(Al)=${fert.m?.toFixed?.(0) ?? '-'}, P=${fert.p?.toFixed?.(1) ?? '-'} mg/dm³, K=${fert.k?.toFixed?.(1) ?? '-'} mg/dm³, Ca=${fert.ca?.toFixed?.(2) ?? '-'}, Mg=${fert.mg?.toFixed?.(2) ?? '-'}.`
      : 'Sem dados de fertilidade do solo disponíveis.';

    const mapsList = maps.map((m, i) => `(${i + 1}) ${m.layerLabel}${m.year ? ` ${m.year}` : ''} — "${m.name}"`).join('\n');

    let analysis: any = null;
    let zoneImage: string | null = null;

    // ---------- 1) Vision analysis ----------
    if (mode === 'analysis' || mode === 'both') {
      const analysisPrompt = `Você é um agrônomo especialista em agricultura de precisão e zoneamento de manejo.
Analise os mapas fornecidos do talhão "${fieldName}" e responda em PORTUGUÊS, em formato JSON estruturado.

Mapas enviados (na mesma ordem das imagens):
${mapsList}

${fertText}

Tarefas:
1) Coerência: para cada mapa, descreva se as manchas/padrões visuais são coerentes entre si (mesmas regiões do talhão variam juntas) e se batem com a fertilidade resumida.
2) Correlação: indique pares de camadas com ALTA correlação visual aparente (ex: NDVI multi-anos x CTC) e justifique em 1 frase.
3) Recomendação de zoneamento: indique QUAIS camadas usar como driver primário e secundário para gerar 3 zonas (baixa, média, alta produtividade) e por quê.
4) Cuidados: aponte 2-4 ressalvas práticas (efeito de ano, cobertura de nuvens, amostragem, calagem antes de VRT, etc.).
5) VRT sugerido: amplitude de variação de população recomendada (% sobre população base) para zonas baixa/média/alta.

Use a função "report_zoning" para devolver a resposta.`;

      const visionMessages = [
        {
          role: 'user',
          content: [
            { type: 'text', text: analysisPrompt },
            ...maps.map(m => ({ type: 'image_url', image_url: { url: m.dataUrl } })),
          ],
        },
      ];

      const tool = {
        type: 'function',
        function: {
          name: 'report_zoning',
          description: 'Relatório agronômico de coerência e recomendação de zoneamento.',
          parameters: {
            type: 'object',
            properties: {
              coerencia: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    mapa: { type: 'string' },
                    coerente: { type: 'boolean' },
                    observacao: { type: 'string' },
                  },
                  required: ['mapa', 'coerente', 'observacao'],
                },
              },
              correlacoes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    par: { type: 'string' },
                    forca: { type: 'string', enum: ['baixa', 'media', 'alta'] },
                    justificativa: { type: 'string' },
                  },
                  required: ['par', 'forca', 'justificativa'],
                },
              },
              drivers_recomendados: {
                type: 'object',
                properties: {
                  primario: { type: 'string' },
                  secundario: { type: 'string' },
                  justificativa: { type: 'string' },
                },
                required: ['primario', 'justificativa'],
              },
              cuidados: { type: 'array', items: { type: 'string' } },
              vrt_sugerido: {
                type: 'object',
                properties: {
                  baixa_pct: { type: 'number' },
                  media_pct: { type: 'number' },
                  alta_pct: { type: 'number' },
                  comentario: { type: 'string' },
                },
                required: ['baixa_pct', 'media_pct', 'alta_pct'],
              },
              resumo: { type: 'string' },
            },
            required: ['coerencia', 'correlacoes', 'drivers_recomendados', 'cuidados', 'vrt_sugerido', 'resumo'],
          },
        },
      };

      const visionResp = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'google/gemini-2.5-pro',
          messages: visionMessages,
          tools: [tool],
          tool_choice: { type: 'function', function: { name: 'report_zoning' } },
        }),
      });

      if (!visionResp.ok) {
        const t = await visionResp.text();
        const status = visionResp.status;
        const msg = status === 429
          ? 'Limite de requisições da IA atingido, tente novamente em instantes.'
          : status === 402
            ? 'Créditos da IA esgotados. Adicione créditos em Settings → Workspace → Usage.'
            : `Falha na análise: ${t.slice(0, 200)}`;
        return new Response(JSON.stringify({ error: msg }), {
          status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const visionJson = await visionResp.json();
      const call = visionJson.choices?.[0]?.message?.tool_calls?.[0];
      try {
        analysis = call?.function?.arguments ? JSON.parse(call.function.arguments) : null;
      } catch {
        analysis = { resumo: visionJson.choices?.[0]?.message?.content ?? 'Sem retorno estruturado.' };
      }
    }

    // ---------- 2) Suggested zone map (image generation with references) ----------
    if (mode === 'zone_map' || mode === 'both') {
      const driverHint = analysis?.drivers_recomendados
        ? `Driver primário sugerido: ${analysis.drivers_recomendados.primario}${analysis.drivers_recomendados.secundario ? ', secundário: ' + analysis.drivers_recomendados.secundario : ''}.`
        : '';

      const imagePrompt = `Gere um MAPA DE ZONAS DE MANEJO do talhão (3 classes) com base nas imagens de referência fornecidas (mapas de ${maps.map(m => m.layerLabel).join(', ')}).
${driverHint}
Mantenha exatamente o MESMO CONTORNO/POLÍGONO do talhão visto nas referências. Use 3 cores planas:
- VERMELHO (#d64545) = ZONA BAIXA (menor potencial)
- AMARELO (#f1c40f) = ZONA MÉDIA
- VERDE  (#2e8b57) = ZONA ALTA (maior potencial)
Mostre uma LEGENDA pequena no canto inferior direito com as 3 cores e os rótulos "Baixa", "Média", "Alta".
Estilo: mapa temático limpo, sem textos extras, sem marca d'água, fundo branco fora do talhão, traço de borda fino preto no contorno do talhão. Sem fotos aéreas, apenas o polígono colorido por zonas.`;

      const imgContent: any[] = [{ type: 'text', text: imagePrompt }];
      for (const m of maps.slice(0, 4)) {
        imgContent.push({ type: 'image_url', image_url: { url: m.dataUrl } });
      }

      const imgResp = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash-image',
          messages: [{ role: 'user', content: imgContent }],
          modalities: ['image', 'text'],
        }),
      });

      if (imgResp.ok) {
        const imgJson = await imgResp.json();
        const images = imgJson.choices?.[0]?.message?.images;
        if (Array.isArray(images) && images[0]?.image_url?.url) {
          zoneImage = images[0].image_url.url;
        }
      } else {
        console.error('image gen failed', imgResp.status, await imgResp.text());
      }
    }

    return new Response(JSON.stringify({ analysis, zoneImage }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'Erro desconhecido' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
