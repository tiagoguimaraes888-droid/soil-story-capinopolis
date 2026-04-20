

# Plano: Atualizar Dados de Fertilidade 2026/27 — Mauro Villela

## Fonte de verdade
PDF enviado: `Relatório_de_Fertilidade_Média_-_MAURO_Med._Min._Max.pdf`
- **Produtor:** MAURO VILLELA TESA
- **Ano:** Verão 2026/27
- **Fazenda:** MONTE AZUL
- **Profundidades:** 0-20 cm e 20-40 cm
- **Talhões (≈17):** BANANAL, BARRETA, BARRACÃO, BRACHIÁRIA, ESPIGÃO, GRAMA, LAGOA, MONTE AZUL, PORTA DA SEDE, PIRÃO TANQUE, REPRESA, RODOVIA, SILVINHO, TAMBORIL, TORIM, USINA, VAZ GAMELEIRA
- Linha "Totais" no fim de cada bloco — **deve ser ignorada**

## Etapas

### 1. Extrair os dados do PDF
- Reabrir o PDF com OCR/leitura célula a célula (já tenho a imagem em alta resolução em `parsed-documents://`) e transcrever cada talhão para os blocos 0-20 e 20-40
- Capturar todas as 14 colunas (CTC, pH, V%, m%, H+Al, Ca/T, Mg/T, K/T, K mg/dm³, P resina, Ca/Mg, Cálcio, Magnésio, Enxofre quando aplicável) com Média/Mínimo/Máximo
- Garantir valores **distintos** entre 0-20 e 20-40 (especialmente P resina e K) conforme o laudo
- **Descartar a linha "Totais"** dos dois blocos

### 2. Atualizar `public/data/relatorio_fertilidade.xlsx`
- Carregar a base atual com `openpyxl`
- Remover registros antigos onde `Cliente = MAURO VILLELA` (qualquer variação) **e** `Ano = 2026/27` (Verão)
- Inserir os novos registros do PDF na aba **Base consolidada**, no formato wide já usado pelo parser (colunas `CTC_7_0_T_media`, `pH_CaCl_media`, `P_res_media`, `K_mg_dm3_media`, etc.)
- Normalizar nome do cliente para "MAURO VILLELA" (consistente com demais clientes)
- Não criar nem manter talhão com nome "Totais" / "TOTAL" / "TOTAIS"

### 3. Validação automática
- Confirmar que existem 2 registros (0-20 e 20-40) por talhão da fazenda MONTE AZUL
- Conferir que P resina, K mg/dm³ e K/T têm valores **diferentes** entre 0-20 e 20-40 nos talhões em que o PDF mostra diferença
- Conferir 3 talhões de amostra contra o PDF (ex.: BANANAL, MONTE AZUL, USINA) cell-by-cell
- Validar que nenhum talhão chamado "Totais" persiste para o cliente
- Garantir que outros clientes/safras não foram afetados

### 4. Sem alteração de código
O parser (`src/lib/parseXlsx.ts`) e o Dashboard já tratam o formato wide e separam profundidades — basta atualizar os dados.

## Arquivos modificados

| Arquivo | Ação |
|---------|------|
| `public/data/relatorio_fertilidade.xlsx` | Substituir registros do Mauro Villela 2026/27 com base no PDF, sem linha "Totais" |

