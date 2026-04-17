

# Plano: Atualizar Planilha de Controle de Amostragem

## Objetivo
Substituir `public/data/controle_amostragem.xlsx` pela nova versão enviada (`Controle_TESA_-_2026-5.xlsx`) e validar que o módulo de Amostragem continua lendo todos os campos corretamente.

## Etapas

### 1. Substituir o arquivo
- Copiar `Controle_TESA_-_2026-5.xlsx` para `public/data/controle_amostragem.xlsx`

### 2. Auditar a estrutura da nova planilha
- Abrir com `openpyxl` e confirmar:
  - Nome da aba principal (`Controle 2026`)
  - Linha inicial dos dados (linha 4 / index 3)
  - Posição das colunas usadas pelo parser: pedido (0), projeto (1), cliente (2), fazenda (3), talhão (4), safra (5), tipo análise (6), serviço (7), área projeto (8), pontos 0-20 (9), 2-40 (10), total pontos (11), liberação (12), coleta (13), amostradores (14-17), total coletado (20), status (21), responsável (23), área oficial (24), envio lab (25), entrega lab (28), datas geo (29, 31, 33, 35), observações (44)
- Se houver deslocamento de colunas, ajustar `src/lib/parseSampling.ts`

### 3. Validar dados carregados
- Contar registros válidos por status (Concluído / Pendente / Parcial)
- Listar regiões/projetos distintos
- Verificar registros com datas de liberação/coleta para alertas de urgência
- Confirmar amostradores (Artur, Breno, Carlos, Willian) e responsáveis de geoprocessamento

### 4. Limpeza e integridade
- Remover linhas em branco ou de totais (parser já corta no primeiro vazio, mas conferir)
- Garantir que clientes/fazendas/talhões estejam normalizados (já feito por `normalizeName`)

### 5. Validação visual
- Recarregar o dashboard de Amostragem e conferir:
  - Cards de estatísticas (totais, pendentes, concluídos)
  - Painel de alertas com urgências corretas
  - Filtros (região, cliente, amostrador, status) populados

## Arquivos modificados

| Arquivo | Ação |
|---------|------|
| `public/data/controle_amostragem.xlsx` | Substituído pela nova versão |
| `src/lib/parseSampling.ts` | Ajustes só se houver deslocamento de colunas |

