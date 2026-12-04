# Modelo de Dados: Sincronizar investimentos Pluggy

**Migrações SQL**: nenhuma.

A feature reutiliza o schema Actual existente (`accounts`, `transactions`,
`payees`) e um **identificador externo sintético** na coluna `accounts.account_id`.

---

## Mapa das entidades da spec

| Entidade da spec               | Representação no Actual / Pluggy             | Notas                                                                                   |
| ------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| Investimento (holding)         | Objeto Pluggy Investment (API)               | Não vira linha em `accounts`. Reconsultado a cada sync.                                 |
| Conta agregada de investimento | Uma linha em `accounts`                      | `account_sync_source = 'pluggyai'`, `offbudget = 1`, `account_id = pluggy-inv:{itemId}` |
| Movimentação de investimento   | Linha em `transactions`                      | `imported_id` = id Pluggy da investment transaction                                     |
| Vínculo Contas Conectadas      | `accounts.account_id` + bank link existentes | Mesmo fluxo `pluggyai-accounts-link`                                                    |
| Consentimento Open Finance     | Item Pluggy / banco (fora do SQLite)         | Falha de sync se revogado/expirado                                                      |

---

## Conta agregada (`accounts`)

| Campo                    | Valor                                                               |
| ------------------------ | ------------------------------------------------------------------- |
| `id`                     | UUID Actual (como qualquer conta)                                   |
| `account_id`             | `pluggy-inv:{itemId}` — **sintético**, não é UUID de Account Pluggy |
| `name` / `official_name` | Ex.: `XP Investimentos` (instituição + sufixo localizado)           |
| `account_sync_source`    | `'pluggyai'`                                                        |
| `offbudget`              | `1` (obrigatório; enforced no link)                                 |
| `bank`                   | Instituição via `findOrCreateBank` (org do item / nome XP)          |
| Saldo exibido            | Atualizado por `updateAccountBalance` no sync com soma dos holdings |

### Id sintético

```
pluggy-inv:<itemId>
```

- `itemId` = UUID do Item Pluggy já presente em `pluggyai_itemIds`.
- Um item → no máximo uma conta agregada de investimentos.
- Contas BANK/CREDIT do mesmo item **continuam** com seus UUIDs Pluggy reais;
  não colidem com o prefixo `pluggy-inv:`.

### Holdings (efêmeros)

Não persistidos como tabela. Em cada sync:

1. `fetchInvestments(itemId)`
2. Filtrar posições que entram no saldo (ex.: excluir `TOTAL_WITHDRAWAL`;
   incluir `ACTIVE` e, se `balance > 0`, outros status acordados no teste)
3. `aggregatedBalance = sum(balance)` em BRL
4. Para movimentações: para cada holding incluído,
   `fetchAllInvestmentTransactions(investmentId, { dateFrom })`

---

## Lançamentos (`transactions`)

| Campo Actual    | Origem                                                                   |
| --------------- | ------------------------------------------------------------------------ |
| `account`       | Id da conta agregada                                                     |
| `imported_id`   | `InvestmentTransaction.id` (Pluggy)                                      |
| `amount`        | Inteiro em centavos após mapeamento de sinal                             |
| `date`          | Data da movimentação                                                     |
| `notes` / payee | Tipo (`BUY`, `SELL`, `INTEREST`, …) + nome do ativo                      |
| `category`      | `null` no import (off-budget; RF-012)                                    |
| `cleared`       | Conforme `booked` do adaptador (default booked se API não tiver pending) |

**Não criar** lançamentos de mark-to-market / variação diária de cota — só
eventos de movimentação da API. O saldo da conta reflete o mark-to-market via
`updateAccountBalance`.

### Deduplicação

Igual ao sync Pluggy atual: `reconcileTransactions` + `imported_id`.
Re-sincronizar o mesmo período não duplica (CS-004 / RF-011).

---

## Relação com contas BANK do mesmo item

```
Item Pluggy (itemId)
├── Account BANK     → accounts.account_id = <uuid Pluggy>
├── Account CREDIT   → accounts.account_id = <uuid Pluggy>
└── Investments[]    → accounts.account_id = pluggy-inv:{itemId}  (uma conta)
```

Transferências conta corrente ↔ corretora (TED/Pix) **não** são auto-pareadas
nesta feature (fica para `008`); a conta agregada permanece off-budget para
não distorcer o envelope.

---

## Privacidade nos dados persistidos

- Não gravar CPF/taxNumber no `name` da conta agregada.
- Não logar descrição, valor ou itemId em claro em log de produção além do
  padrão já aceito (preferir mensagens sem PII).
- Secrets Pluggy inalterados (já no servidor).
