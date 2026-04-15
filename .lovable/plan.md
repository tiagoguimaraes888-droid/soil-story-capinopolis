

# Plano: Reprocessar Base de Fertilidade com Dados Atualizados

## Problema
Os dados de P resina e K continuam duplicados entre 0-20 e 20-40cm. A planilha de origem precisa ser reprocessada com mapeamento correto de colunas por profundidade.

## Etapas

### 1. Auditar a planilha enviada
- Copiar `Fertilidade_média_atualizada_excel-.xlsx` para `/tmp/`
- Inspecionar com `openpyxl` a estrutura exata de cada aba/bloco, identificando as colunas reais de P resina, K mg/dm³, K/T para cada profundidade (0-20 e 20-40)
- Verificar caso Bruno Tano > Área Nova 01 como referência

### 2. Reprocessar e gerar novo `relatorio_fertilidade.xlsx`
- Script Python que lê o arquivo original com `openpyxl` (não pandas, para preservar estrutura)
- Mapeamentos de colunas **separados** para 0-20 e 20-40, especialmente P resina, K mg/dm³, K/T e Enxofre
- Carry-forward de fazenda em células agrupadas
- Filtro de linhas TOTAIS/TOTAL
- Gerar aba "Base consolidada" no formato wide com headers padronizados
- Salvar em `public/data/relatorio_fertilidade.xlsx`

### 3. Validação automática
- Script que compara pares 0-20 vs 20-40 do mesmo talhão/safra
- Confirmar que P resina e K possuem valores distintos entre profundidades
- Listar contagem por cliente/fazenda/talhão

### 4. Sem alteração de código necessária
O Dashboard já separa P resina e K por profundidade na aba Adubação (linhas 229-234). O parser wide format já mapeia corretamente os headers padronizados. Basta corrigir os dados no xlsx.

## Arquivos modificados
| Arquivo | Ação |
|---------|------|
| `public/data/relatorio_fertilidade.xlsx` | Reprocessado com mapeamentos corretos por profundidade |

