
Objetivo

Corrigir definitivamente os dados de Adubação, especialmente P resina e K, usando a nova planilha destacada como fonte de verdade, e alinhar o dashboard para que 0-20 e 20-40 não se misturem.

O que revisei

- O parser lê `public/data/relatorio_fertilidade.xlsx` em formato wide/long em `src/lib/parseXlsx.ts`.
- A aba Adubação em `src/components/Dashboard.tsx` monta séries próprias para 0-20 e 20-40 a partir de `data` completo e hoje não respeita o filtro `selectedDepths`.
- Nessa aba, `P resina` está sendo agregado apenas com os registros de 0-20 (`r020`), enquanto K é separado por profundidade.
- Então o erro pode estar em dois pontos ao mesmo tempo: base consolidada incorreta + lógica da aba Adubação mascarando/misturando profundidades.

Plano de implementação

1. Auditar a planilha enviada e o consolidado atual
- Ler o arquivo novo e inspecionar os blocos/células destacadas.
- Validar especificamente o caso `Bruno Tano > Área Nova 01`, comparando 0-20 vs 20-40.
- Confirmar a posição real de P resina, K mg/dm³ e K/T em cada profundidade.

2. Reprocessar a base de fertilidade
- Reconstruir a aba consolidada a partir do laudo original.
- Aplicar mapeamentos separados por profundidade, sem reaproveitar offsets errados.
- Corrigir carry-forward de fazenda/talhão e remover linhas de totais/resumos.
- Garantir um registro único por cliente + safra + profundidade + fazenda + talhão.

3. Endurecer a validação do parser
- Ajustar `src/lib/parseXlsx.ts` para validar os campos críticos de Adubação.
- Adicionar checagens para detectar deslocamento de colunas de P/K antes de aceitar a base.
- Manter estatísticas e alertas consumindo a base corrigida automaticamente.

4. Corrigir a aba Adubação no dashboard
- Fazer `adubacaoAggregates` respeitar o filtro de profundidade selecionado.
- Evitar que selecionar “0-20” continue exibindo/comparando dados de “20-40”.
- Revisar a série de `P resina` para deixar explícito de qual profundidade ela vem.

5. Validar depois da correção
- Conferir Bruno Tano / Área Nova 01 e outros casos de clientes diferentes.
- Validar que P resina, K mg/dm³ e K/T ficam diferentes entre 0-20 e 20-40 quando o laudo assim mostrar.
- Confirmar que Estatística e Alertas refletem a base corrigida.

Arquivos que provavelmente serão atualizados

- `public/data/relatorio_fertilidade.xlsx`
- `src/lib/parseXlsx.ts`
- `src/components/Dashboard.tsx`

Detalhes técnicos

- Causa provável já visível no código:
  - `Dashboard.tsx` ignora `selectedDepths` na montagem de `adubacaoAggregates`.
  - `P resina` está agregado só com `r020`.
  - Se o consolidado também estiver com colunas deslocadas, o erro aparece tanto no dado quanto na visualização.
- Na implementação, vou usar a planilha destacada para recalibrar o mapeamento das colunas de Adubação e regenerar o consolidado com validação por profundidade.
