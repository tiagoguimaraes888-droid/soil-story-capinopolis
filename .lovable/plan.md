

# Plano: Atualizar Fertilidade — Vaner Vitor, Wender Barbosa e Wesley Barbosa

## Fonte de verdade
Planilha enviada: `VANER_VITOR_-_WENDER_-_WESLEY.xlsx`
- Contém os resultados de fertilidade dos três produtores.
- Será a única referência usada para inserir/atualizar dados desses clientes.

## Objetivo
Substituir os dados de fertilidade desses 3 clientes em `public/data/relatorio_fertilidade.xlsx`, garantindo:
- Nenhum talhão "Totais"/"TOTAL" persistido.
- Valores idênticos aos da planilha de origem (sem divergências).
- Profundidades 0-20 e 20-40 separadas corretamente.
- Atualização refletida automaticamente em Visão Geral, Calcário, Gesso, Adubação, Estatística e Alertas (esses módulos leem do mesmo arquivo).

## Etapas

### 1. Extrair e auditar a planilha enviada
- Abrir `VANER_VITOR_-_WENDER_-_WESLEY.xlsx` com `openpyxl`/`pandas`.
- Listar abas, identificar para cada cliente: fazenda, ano/safra, talhões e profundidades.
- Extrair os 14 atributos por linha (CTC, pH, V%, m%, H+Al, Ca/T, Mg/T, K/T, K mg/dm³, P resina, Ca/Mg, Cálcio, Magnésio, Enxofre) com Média/Mínimo/Máximo quando existirem.
- Detectar e descartar linhas de subtotal/total ("TOTAL", "TOTAIS", "MÉDIA GERAL", etc.).
- Tratar atributos ausentes por profundidade (ex.: H+Al só em 0-20; Enxofre normalmente só em 20-40) preenchendo com 0 conforme a convenção atual do parser.

### 2. Conferência de qualidade (antes do lançamento)
- Imprimir um resumo por cliente: nº de talhões, nº de profundidades, faixas mín/máx de cada atributo.
- Detectar anomalias prováveis (pH fora de 3-8, V% fora de 0-100, valores negativos, duplicidades de talhão).
- Comparar P resina e K mg/dm³ entre 0-20 e 20-40 para confirmar que são distintos quando o relatório indica.
- Reportar qualquer divergência/dúvida antes de gravar; se houver linha ambígua, marcar e pedir confirmação.

### 3. Atualizar `public/data/relatorio_fertilidade.xlsx`
- Carregar a aba **Base consolidada** (formato wide).
- Remover registros existentes onde `Cliente` ∈ {VANER VITOR, WENDER BARBOSA, WESLEY BARBOSA} (todas as variações de nome) para os anos presentes na planilha de origem.
- Inserir os novos registros no formato wide com as colunas usadas pelo parser (`CTC_7_0_T_*`, `pH_CaCl_*`, `V_pct_*`, `m_pct_*`, `H_Al_*`, `Ca_T_*`, `Mg_T_*`, `K_T_*`, `K_mg_dm3_*`, `P_res_*`, `Ca_Mg_rel_*`, `Calcio_*`, `Magnesio_*`, `Enxofre_*`).
- Normalizar nomes de cliente, fazenda e talhão (caixa alta, sem acentos duplicados) seguindo o padrão dos demais clientes.
- Garantir que nenhum talhão chamado "Totais"/"TOTAL" seja gravado.
- Não tocar em registros de outros clientes/safras.

### 4. Validação pós-lançamento (relatório vs. base)
- Reabrir o `relatorio_fertilidade.xlsx` salvo e extrair apenas os 3 clientes.
- Comparar célula a célula com a extração feita na etapa 1 (mesmo cliente, fazenda, talhão, profundidade, atributo).
- Falhar/refazer se qualquer divergência > 0,01 for encontrada.
- Verificar que não há talhão "Totais" e que todos os talhões esperados aparecem para cada profundidade.

### 5. Validação visual nos módulos
- Sem alterações de código (parser e dashboards já consomem o mesmo arquivo).
- Conferir no dashboard, para cada cliente:
  - Visão Geral: cards e talhões listados sem "Totais".
  - Calcário/Gesso/Adubação: recomendações coerentes com novos V%, Ca/Mg, K, P.
  - Estatística: médias/mínimos/máximos refletindo os novos talhões.
  - Alertas: urgências geradas a partir dos novos índices.

## Arquivos modificados

| Arquivo | Ação |
|---------|------|
| `public/data/relatorio_fertilidade.xlsx` | Substituir registros de Vaner Vitor, Wender Barbosa e Wesley Barbosa pelos dados da planilha enviada, sem linhas "Totais" |

Nenhum arquivo de código será alterado — todos os módulos (Visão Geral, Calcário, Gesso, Adubação, Estatística, Alertas) consomem `relatorio_fertilidade.xlsx` via `parseXlsx.ts` e atualizam automaticamente.

