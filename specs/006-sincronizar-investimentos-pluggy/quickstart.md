# Quickstart: investimentos Pluggy → Actual

Meta: com a XP já no Meu Pluggy e o Actual apontando para o mesmo `itemId`,
vincular **XP Investimentos**, sincronizar, e conferir saldo + movimentações
contra o Meu Pluggy.

Nada disto altera produção até o deploy da feature. Use
`yarn start:server-dev` (sync-server `:5006` + frontend).

## Pré-requisitos

- Node 24 (`.nvmrc`), Yarn 4; dependências instaladas na raiz.
- Credenciais Meu Pluggy já configuráveis no Actual (`pluggyai_clientId`,
  `pluggyai_clientSecret`, `pluggyai_itemIds`) — mesmo fluxo da `002`.
- Item XP com investimentos visíveis no Meu Pluggy (aba Investimentos).
- Spec/plan desta feature na branch `006-sincronizar-investimentos-pluggy`.

## 1. Subir o ambiente

```bash
# na raiz do repositório
yarn start:server-dev
```

Abra o frontend (porta do dev, tipicamente `:3001`), entre no orçamento.

## 2. Listar Contas Conectadas

1. Abra o fluxo de Contas Conectadas / Pluggy.ai (já configurado).
2. **Esperado:** além de contas bancárias/cartão, aparece uma entrada
   reconhecível da corretora para investimentos (ex. XP / “XP Investimentos”),
   com saldo ≈ soma dos holdings no Meu Pluggy.
3. **Não esperado:** um card por CDB/fundo/ação para vincular separadamente.

## 3. Vincular fora do orçamento

1. Vincule a entrada agregada criando conta **off budget** (a implementação
   deve forçar off-budget mesmo se a UI falhar).
2. **Esperado:** existe uma conta “XP Investimentos” (ou nome equivalente) no
   grupo fora do orçamento.
3. Confira que o **disponível do orçamento do mês não mudou** por causa do
   saldo dessa conta.

## 4. Sincronizar de novo

1. Anote o saldo agregado no Meu Pluggy.
2. Dispare sync da conta vinculada.
3. **Esperado (saldo):** saldo da conta no Actual = soma dos líquidos no Meu
   Pluggy (mesma referência de momento, CS-002).
4. **Esperado (movimentações):** lançamentos de aporte/resgate/juros etc.
   aparecem na conta; `imported_id` estável.
5. Sincronize **duas vezes** — nenhuma conta/lançamento duplicado (CS-004).

## 5. Bateria de verificação

| #   | Ação                                         | Esperado                                  | Spec           |
| --- | -------------------------------------------- | ----------------------------------------- | -------------- |
| 1   | Abrir Contas Conectadas com XP + investments | Entrada agregada listada                  | RF-001, CS-001 |
| 2   | Vincular                                     | Uma conta off-budget                      | RF-002, RF-004 |
| 3   | Conferir saldo vs Meu Pluggy                 | Bate em reais                             | RF-003, CS-002 |
| 4   | Orçamento do mês                             | Disponível inalterado pelo patrimônio     | CS-003         |
| 5   | Sync com movimentações                       | Lançamentos na conta agregada             | RF-011, CS-005 |
| 6   | Sync ×2                                      | Sem duplicata                             | RF-005, CS-004 |
| 7   | Só BANK/CREDIT no item (fixture)             | Fluxo cartão/conta intacto                | CS-008         |
| 8   | Credencial/item inválido (teste controlado)  | Erro compreensível                        | RF-008, CS-006 |
| 9   | Inspecionar logs de sync                     | Sem CPF/valores/descrições em log de prod | RF-007, CS-007 |
| 10  | `infra/README.md`                            | Pluggy declara posição/movimentação       | RF-010         |

## 6. Portão de qualidade (antes de commit de implementação)

```bash
yarn typecheck && yarn lint && yarn test
```

Incluir os Vitest novos do módulo
`packages/sync-server/src/custom/pluggyai-investments/`.

## 7. Fora deste quickstart

- Mapear categorias Pluggy → Actual (AF-4).
- Parear TED/Pix da corrente com aporte na corretora (`008`).
