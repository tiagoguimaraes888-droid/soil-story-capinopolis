

# Plano: Separar Fertilidade por Região + Adicionar Harald Germendorff (Paracatu)

## Contexto
Hoje o módulo Fertilidade não tem conceito de região (todos os clientes aparecem juntos sob o rótulo fixo "Capinópolis" no rodapé). Vamos:
1. Criar regionalização para Fertilidade (Triângulo Mineiro × Paracatu).
2. Marcar todos os clientes atuais como **Triângulo Mineiro**.
3. Adicionar **Harald Germendorff** como cliente de **Paracatu** com os dados do PDF.

## Fonte de verdade
PDF: `Relatório_de_Fertilidade_Média_-_Harald_Germendorff.pdf`
- **Produtor:** HARALD GERMENDORFF
- **Ano:** Verão 2026/27
- **Profundidades:** 0-20 cm e 20-40 cm
- **Fazendas detectadas:** CAMPINAS, SANTA BÁRBARA, CURRAL E AREIAS, e demais (incluindo PIVOTS 03–06)
- **Talhões:** ALTO PLACA BAIXO, HELIO JONATA, BAIXADA, BORDA PV 1-5-6, BORDA PV 2-3, ÁREA OSMAR, PIVOT 03, PIVOT 04, PIVOT 05, PIVOT 06, etc.
- **Atributos por profundidade (igual aos clientes de TM):**
  - 0-20: CTC, pH, V%, m%, H+Al, Ca/T, Mg/T, K/T, K mg/dm³, P resina, Ca/Mg, Cálcio, Magnésio
  - 20-40: CTC, pH, V%, m%, Ca/T, Mg/T, K/T, K mg/dm³, P resina, Enxofre, Cálcio, Magnésio

## Etapas

### 1. Regionalização no parser e dashboard
- Adicionar campo `regiao: 'Triângulo Mineiro' | 'Paracatu'` em `SoilRecord` (`src/lib/parseXlsx.ts`).
- Criar mapa fixo `CLIENT_REGIAO` por nome canônico do produtor:
  - **Paracatu:** HARALD GERMENDORFF
  - **Triângulo Mineiro:** todos os demais (Mauro Villela, Joilson Alves, Vaner Vitor, Wender Barbosa, Wesley Barbosa, e qualquer outro presente hoje).
- Default: se o produtor não estiver no mapa, atribuir Triângulo Mineiro (mantém comportamento atual).
- Em `src/components/Dashboard.tsx`:
  - Adicionar filtro **Região** (MultiSelectFilter) na barra de filtros, antes de Produtores.
  - Filtrar a lista de Produtores pela(s) região(ões) selecionada(s).
  - Trocar o rodapé fixo "Região de Capinópolis" por algo dinâmico: "Regiões: Triângulo Mineiro, Paracatu • N produtores • N registros" (ou refletir as regiões selecionadas).

### 2. Extrair e auditar o PDF do Harald
- Reparsear o PDF completo (1687 linhas) para capturar todas as seções 0-20 e 20-40 de todas as fazendas.
- Excluir linhas "**Totais**", "Médio/Mínimo/Máximo" (cabeçalhos repetidos) e linhas de fazendas sem amostras (ex: CURRAL E AREIAS toda 0,00).
- Normalizar nomes (remover prefixos "0-", caixa alta) — `BORDA PV 1-5-6` → `BORDA PV 1 5 6` é evitado mantendo o nome após `normalizeName`; verificar caso a caso.
- Conferência de qualidade pré-lançamento:
  - pH 3-8, V% 0-100, sem negativos.
  - P resina e K mg/dm³ distintos entre 0-20 e 20-40 quando o PDF indicar.
  - Listar talhões esperados por fazenda × profundidade (mesma contagem nas duas).

### 3. Atualizar `public/data/relatorio_fertilidade.xlsx`
- Carregar a aba **Base consolidada** (formato wide).
- Não tocar em nenhum registro existente (todos permanecerão como Triângulo Mineiro via mapa do parser).
- Inserir os novos registros do HARALD GERMENDORFF / Verão 2026/27, formato wide com as colunas usadas pelo parser.
- Preencher 0 para atributos ausentes na profundidade (Enxofre em 0-20; H+Al/Ca/Mg em 20-40), seguindo a convenção atual.
- Garantir que **nenhum** talhão "Totais" / fazenda vazia entre na base.

### 4. Validação pós-lançamento
- Reabrir o `relatorio_fertilidade.xlsx` salvo, extrair só Harald 2026/27 e comparar célula a célula com a extração da etapa 2 (tolerância 0,01).
- Confirmar contagem de talhões por profundidade, ausência de "Totais".
- Verificar que outros clientes não foram afetados (count antes vs. depois).

### 5. Validação visual no dashboard
- Filtrar Região = Paracatu → aparece só Harald; Calcário/Gesso/Adubação/Estatística/Alertas refletem dados do PDF.
- Filtrar Região = Triângulo Mineiro → aparecem todos os demais clientes como antes.
- Confirmar P resina e K diferentes entre 0-20 e 20-40 na aba Adubação.

## Arquivos modificados

| Arquivo | Ação |
|---------|------|
| `src/lib/parseXlsx.ts` | Adicionar campo `regiao` em `SoilRecord` + mapa fixo cliente→região no parser |
| `src/components/Dashboard.tsx` | Novo filtro **Região** + ajustar rodapé de "Capinópolis" para regiões dinâmicas |
| `public/data/relatorio_fertilidade.xlsx` | Inserir registros de HARALD GERMENDORFF / Verão 2026/27 sem "Totais" |

