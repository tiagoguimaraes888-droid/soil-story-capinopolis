

# Plano: Reprocessar Dados de Fertilidade e Atualizar Estatísticas/Alertas

## Problema Identificado
Os dados de 0-20cm e 20-40cm estão com valores idênticos no arquivo `relatorio_fertilidade.xlsx`, o que impacta diretamente os cálculos de estatísticas (box plots comparativos) e alertas agronômicos.

## Etapa 1 — Reprocessar o arquivo Excel enviado

- Copiar o arquivo `Fertilidade_média_atualizada_excel-2.xlsx` para `/tmp/`
- Executar script Python para:
  - Ler todas as abas do arquivo original com `openpyxl` (preservando estrutura real)
  - Inspecionar a estrutura de colunas de cada bloco (0-20 vs 20-40) para mapear corretamente os atributos
  - Aplicar mapeamentos distintos por profundidade (H+Al para 0-20, Enxofre para 20-40, e demais colunas com offsets corretos)
  - Filtrar linhas "TOTAIS"/"TOTAL" e propagar nome de fazenda (carry-forward)
  - Gerar nova "Base consolidada" no formato wide com todas as colunas mapeadas
  - Salvar em `public/data/relatorio_fertilidade.xlsx`

## Etapa 2 — Validação dos dados

- Após gerar o arquivo, executar script de verificação que:
  - Compara valores de 0-20 vs 20-40 para os mesmos talhões/safras
  - Confirma que os valores são **diferentes** entre profundidades
  - Lista contagem por cliente, fazenda e talhão

## Impacto automático nos componentes

Como `StatisticsPanel` e `SoilAlertsPanel` derivam seus cálculos do array `filteredData` (que vem do parseXlsx), **não precisam de alteração de código** — basta corrigir os dados no xlsx. Os box plots comparativos por safra e os alertas de variação serão recalculados automaticamente.

## Arquivos Modificados

| Arquivo | Ação |
|---------|------|
| `public/data/relatorio_fertilidade.xlsx` | Reprocessado com mapeamentos corretos por profundidade |

