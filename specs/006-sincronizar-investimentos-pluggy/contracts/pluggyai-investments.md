# Contrato: Pluggy investimentos (listagem + sync)

Extensão do contrato HTTP já usado em `/pluggyai/*`. Autenticação,
`X-Actual-File-Id` e checagem de acesso ao arquivo: **iguais** aos endpoints
atuais (`validateSessionMiddleware` + `canAccessFile`).

---

## 1. Listagem — `POST /pluggyai/accounts` (estendido)

### Request

Igual ao atual: body vazio; credenciais via secrets; items de
`pluggyai_itemIds`.

### Response `200` / `status: ok`

Além das Accounts Pluggy (`BANK` / `CREDIT`), a lista `data.accounts`
**inclui** um objeto sintético por `itemId` que tenha ao menos um investment
elegível (ou sempre um slot agregável quando a API devolver lista — ver
regra de produto: se zero investments, **não** anexar pseudo-account, para
não poluir Contas Conectadas).

Shape do item sintético (compatível com o mapeamento do cliente):

```json
{
  "id": "pluggy-inv:<itemId>",
  "name": "<nome da instituição>",
  "type": "INVESTMENT",
  "subtype": "AGGREGATE",
  "balance": 12345.67,
  "currencyCode": "BRL",
  "taxNumber": null,
  "owner": null,
  "itemId": "<itemId>",
  "investmentCount": 4
}
```

| Campo     | Semântica                                                               |
| --------- | ----------------------------------------------------------------------- |
| `id`      | Id sintético; vira `account_id` no Actual                               |
| `type`    | Discriminador: `INVESTMENT` (cliente CUSTOM trata diferente de BANK)    |
| `balance` | Soma BRL dos holdings elegíveis                                         |
| `name`    | Instituição (ex. `XP`); o cliente pode sufixar “Investimentos” via i18n |

Contas BANK/CREDIT **não mudam** de shape.

### Erros

| Caso                        | Comportamento                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Credenciais ausentes        | `400` `not-configured` (igual hoje)                                                                                                                                                              |
| Sem acesso ao file          | `403` `file-access-denied`                                                                                                                                                                       |
| Falha Pluggy num item       | Hoje devolve `data.error` string; manter. Preferir não derrubar a lista inteira se um item falhar — se a implementação parcial for complexa demais no primeiro PR, documentar e falhar como hoje |
| Consentimento/item inválido | Mensagem distinguível no `error` (sem PII)                                                                                                                                                       |

---

## 2. Sync — `POST /pluggyai/transactions` (ramificado)

### Request

```json
{
  "accountId": "pluggy-inv:<itemId>",
  "startDate": "YYYY-MM-DD"
}
```

Se `accountId` **não** tem prefixo `pluggy-inv:`, comportamento **idêntico** ao
atual (Account transactions).

### Response sucesso (mesmo envelope bank-sync)

```json
{
  "status": "ok",
  "data": {
    "balances": [
      {
        "balanceAmount": { "amount": 1234567, "currency": "BRL" },
        "balanceType": "expected",
        "referenceDate": "YYYY-MM-DD"
      }
    ],
    "startingBalance": 1234567,
    "transactions": {
      "all": [/* … */],
      "booked": [/* … */],
      "pending": []
    }
  }
}
```

`startingBalance` / `balanceAmount.amount`: **inteiros em centavos**, alinhados
ao caminho Pluggy atual (`Math.round(balance * 100)`).

Cada elemento de `transactions.*` (mínimo):

| Campo                        | Obrigatório | Notas                                                                   |
| ---------------------------- | ----------- | ----------------------------------------------------------------------- |
| `transactionId`              | sim         | Id Pluggy da investment transaction → `imported_id`                     |
| `date`                       | sim         | `YYYY-MM-DD`                                                            |
| `payeeName`                  | recomendado | Ex. nome do ativo                                                       |
| `notes`                      | opcional    | Tipo da movimentação + detalhe                                          |
| `transactionAmount.amount`   | sim         | Número decimal na moeda da conta (como hoje); sinal conforme mapeamento |
| `transactionAmount.currency` | sim         | `BRL`                                                                   |
| `booked`                     | sim         | Preferir `true` se API não distinguir pending                           |

Campos extras do objeto Pluggy podem ser achatados (como no flatten atual),
**exceto** que `category` / taxonomia externa **não** devem ser interpretados
como UUID de categoria Actual (RF-012 — o normalize já descarta; não gravar
sugestão automática nesta feature).

### Erros

| Caso                                                    | Resposta                                                                                                                                                               |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Id sintético com `itemId` desconhecido / sem credencial | `data.error` mensagem clara                                                                                                                                            |
| Item com consentimento revogado/expirado                | `data.error` distinguível (ex. contém indicação de consentimento) — cliente já trata `BankSyncError` / Connection                                                      |
| Holding individual falha ao puxar txs                   | Não silenciar o sync inteiro se possível: pular holding e seguir; se a primeira implementação for fail-fast, registrar no plano de tasks como dívida e cobrir no teste |

---

## 3. IPC / métodos loot-core

Sem métodos novos obrigatórios:

- `pluggyai-accounts` — passa a devolver também o sintético.
- `pluggyai-accounts-link` — se `externalAccount.account_id` casa
  `^pluggy-inv:`, força `offbudget: 1`.
- Sync de conta — `downloadPluggyAiTransactions` inalterado se o contrato
  HTTP acima for respeitado.

---

## 4. Fora deste contrato

- Endpoints de categorias Pluggy.
- Webhooks Pluggy.
- Novo `account_sync_source`.
