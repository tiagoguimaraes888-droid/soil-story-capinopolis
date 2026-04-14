

# Plano: Atualizar Dados de Fertilidade + Criar Sistema de Alertas Agronômicos

## Resumo

Dois objetivos principais:
1. **Substituir** o arquivo `public/data/relatorio_fertilidade.xlsx` pelo novo arquivo enviado, com todos os clientes atualizados nas profundidades 0-20cm e 20-40cm
2. **Criar um painel de Alertas Agronômicos** que detecta variações significativas entre safras e apresenta sugestões técnicas baseadas em conhecimento agronômico

---

## Etapa 1 — Atualizar Base de Dados

- Copiar o arquivo `Fertilidade_média_atualizada_excel.xlsx` para `/tmp/`
- Executar script Python para:
  - Ler todas as abas do novo arquivo
  - Identificar o formato (wide ou long) e mapear corretamente cada coluna
  - Validar a ordem das colunas para evitar inversões (K/T vs K mg, etc.) conforme lições aprendidas
  - Gerar a "Base consolidada" com todos os clientes, profundidades 0-20 e 20-40
  - Substituir `public/data/relatorio_fertilidade.xlsx`

---

## Etapa 2 — Sistema de Alertas de Variação entre Safras

Criar um novo componente `SoilAlertsPanel.tsx` que será adicionado como uma nova aba **"Alertas"** no Dashboard de Fertilidade.

### Lógica de Detecção de Alertas

Para cada talhão, comparar atributos entre safras consecutivas e gerar alertas quando:
- **Variação > 30%** em CTC, V%, Ca/T, Mg/T, K/T, K mg, P resina, Cálcio, Magnésio
- **Variação > 1 unidade** em pH
- **Variação > 50%** em m% (alumínio), H+Al, Enxofre

Classificação por severidade:
- **Atenção** (amarelo): variação entre 30-50%
- **Crítico** (vermelho): variação > 50%

### Sugestões Agronômicas Automáticas

Para cada tipo de alerta, o sistema fornecerá explicações técnicas como PhD em fertilidade:

| Atributo | Possíveis Causas Sugeridas |
|----------|---------------------------|
| pH subiu muito | Calagem recente com dose elevada, ou efeito residual acumulado |
| V% caiu | Lixiviação de bases, extração pela cultura sem reposição adequada |
| Ca/T ou Mg/T caiu | Desbalanço na relação Ca:Mg por calagem com calcário calcítico/dolomítico inadequado |
| K/T ou K mg subiu muito | Adubação potássica elevada, acúmulo de K em superfície |
| K caiu | Alta exportação pela cultura (soja/milho) sem reposição, lixiviação em solos arenosos |
| P subiu | Efeito residual de fosfatagem, ou adubação fosfatada concentrada |
| m% subiu | Acidificação do solo, necessidade de calagem |
| Enxofre caiu (20-40) | Lixiviação do gesso, necessidade de reaplicação |
| CTC caiu | Possível degradação de matéria orgânica, ou erro analítico |

### Interface

- Tabela com colunas: Cliente, Fazenda, Talhão, Profundidade, Atributo, Safra Anterior, Safra Atual, Variação (%), Severidade, Sugestão
- Filtros por severidade (Atenção/Crítico)
- Ícones visuais (triangulo amarelo/vermelho)
- Ordenação por maior variação

---

## Etapa 3 — Integrar ao Dashboard

- Adicionar aba **"Alertas"** no `Dashboard.tsx` ao lado de "Estatística"
- O painel usa os mesmos filtros de produtor, profundidade, fazenda e talhão já existentes

---

## Arquivos Modificados

| Arquivo | Ação |
|---------|------|
| `public/data/relatorio_fertilidade.xlsx` | Substituído pelo novo arquivo |
| `src/components/SoilAlertsPanel.tsx` | **Novo** — painel de alertas com sugestões agronômicas |
| `src/components/Dashboard.tsx` | Adicionar aba "Alertas" |

