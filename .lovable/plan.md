

## Problema Identificado

O arquivo `relatorio_fertilidade.xlsx` atual tem formato **wide** (colunas horizontais como `CTC_7_0_T_media`, `pH_CaCl_media`, etc.), mas o parser em `parseXlsx.ts` espera formato **long** (uma linha por indicador com colunas `Indicador` e `Valor`).

A planilha tem 3 abas:
1. **Resumo** - sumário de clientes
2. **Mapeamento** - schema de colunas  
3. **Base Consolidada** (Page 3) - dados reais no formato wide com header: `Cliente | Ano | Profundidade | Fazenda | Campo | Schema_ID | Qtd_Valores | CTC_7_0_T_media | CTC_7_0_T_min | CTC_7_0_T_max | pH_CaCl_media | ...`

O parser encontra "Cliente" na coluna 0, mas trata coluna 5 como "Indicador" (na verdade é `Schema_ID`) e coluna 7 como "Valor" (na verdade é `CTC_7_0_T_media`). Resultado: nenhum registro é carregado.

## Plano de Correção

### 1. Reescrever `loadXlsxData()` em `src/lib/parseXlsx.ts`

Adaptar para o formato wide da planilha:

- **Detectar formato**: Verificar se o header contém colunas como `CTC_7_0_T_media` (wide) ou `Indicador` (long)
- **Para formato wide**: Ler o header e mapear cada coluna pelo nome normalizado para o campo correspondente do `SoilRecord`:

```text
Coluna XLSX              → Campo SoilRecord
CTC_7_0_T_media          → ctc_media
CTC_7_0_T_min            → ctc_min
pH_CaCl_media            → ph_media
V_pct_media              → v_media
m_pct_media              → m_media
H_Al_media               → h_al_media
Ca_T_media               → ca_t_media
Mg_T_media               → mg_t_media
K_T_media                → k_t_media
K_mg_dm3_media           → k_mg_media
P_res_media              → p_media
Ca_Mg_rel_media          → ca_mg_media
Calcio_media             → calcio_media
Magnesio_media           → magnesio_media
Enxofre_media            → enxofre_media
Ca_Mg_soma_media         → (ignorar, não temos campo)
```

- Cada linha da planilha vira diretamente um `SoilRecord` (sem necessidade de pivotar/agrupar)
- Coluna `Profundidade` (col 2) será usada como `operacao`
- Manter o filtro de registros sem dados (`ctc_media > 0 || ph_media > 0 || v_media > 0`)

### 2. Criar mapeamento de colunas wide

Nova função `mapWideColumnToField()` que converte nomes de colunas do header para campos do SoilRecord usando regex/normalização simples.

### 3. Manter compatibilidade

Manter o parser long como fallback caso algum arquivo futuro use esse formato. A detecção será automática pela presença de "Indicador" no header.

### Detalhes Técnicos

- O arquivo tem ~2921 registros no formato wide, cada um já com todos os valores de atributos
- A aba correta é "Base Consolidada" (Page 3 no document parser)
- O parser deve procurar a aba onde a primeira coluna do header é "Cliente" e existem colunas como `CTC_7_0_T_media`

