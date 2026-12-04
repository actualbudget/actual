# Plano de Implementação: Sincronizar investimentos via Pluggy

**Branch**: `006-sincronizar-investimentos-pluggy`
**Data**: 2026-12-04
**Spec**: `specs/006-sincronizar-investimentos-pluggy/spec.md`
**Tracker**: AF-5

---

## Resumo

Expor os investimentos Pluggy (produto Investment, já presente no Meu Pluggy)
como **uma conta Actual agregada por item/corretora** (ex.: “XP Investimentos”),
fora do orçamento, com saldo = soma dos holdings e lançamentos = movimentações
(`BUY`/`SELL`/juros etc.).

Abordagem: um **adaptador** no `sync-server` que (1) lista um “pseudo-account”
sintético por `itemId`, (2) no sync devolve saldo agregado + movimentações no
**mesmo formato** `BankSyncResponse` que o cartão/conta já usam. Assim o
`downloadPluggyAiTransactions` / `reconcileTransactions` do `loot-core`
continuam o caminho feliz, com toques mínimos e marcados `CUSTOM`. Lógica nova
mora em `packages/sync-server/src/custom/pluggyai-investments/` e helpers
custom no cliente/`loot-core`. Sem migração SQL. Categorias Pluggy fora.

---

## Contexto Técnico

| Item                        | Valor                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Linguagem / versão**      | TypeScript / JS existentes do monorepo; Node >= 22                                                                              |
| **Dependências principais** | `pluggy-sdk` já no monorepo (`^0.92.0` na raiz); **nenhuma** dependência nova                                                   |
| **Armazenamento**           | SQLite via `loot-core` — reutiliza `accounts` + `transactions` (`imported_id` para dedup). Sem tabela nova                      |
| **Testes**                  | Vitest ao lado do fonte (agregação, mapeamento de movimentação, parsing do id sintético); verificação guiada no `quickstart.md` |
| **Plataforma alvo**         | PWA + `sync-server` na GCE `e2-micro`                                                                                           |
| **Tipo de projeto**         | Extensão do fork sobre integração Pluggy existente                                                                              |
| **Metas de performance**    | Listar + sync de uma corretora com dezenas de holdings / centenas de movimentações sob demanda, sem job em background           |
| **Restrições**              | 384 MB no container; sem OCR/ML; sync sob demanda; sem auto-aplicar categorias externas                                         |
| **Escala / escopo**         | 2 usuários; dezenas de holdings por item; volume de movimentações << extrato de cartão                                          |
| **Pacotes tocados**         | Ver tabela abaixo                                                                                                               |

### Pacotes e onde o código mora

| Pacote                                                                                             | O quê                                                                                                  | Como (princípio II)                                                   |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `packages/sync-server/src/custom/pluggyai-investments/`                                            | **Novo**: fetch + agregação de holdings, mapeamento de movimentações, erros de consentimento           | Diretório custom (preferido)                                          |
| `packages/sync-server/src/app-pluggyai/app-pluggyai.js`                                            | Incluir pseudo-accounts na listagem; ramificar `/transactions` para id sintético                       | Marcadores `>>> CUSTOM` / `<<< CUSTOM`                                |
| `packages/sync-server/src/app-pluggyai/pluggyai-service.js`                                        | Opcional: thin wrappers se necessário para reusar o client                                             | Preferir chamar SDK só do módulo custom; se tocar o service, `CUSTOM` |
| `packages/desktop-client/src/components/banksync/useBuiltInBankSyncProviders.ts`                   | Mapear tipo investimento agregado (nome/saldo) na Contas Conectadas                                    | `CUSTOM`                                                              |
| `packages/desktop-client/…/SelectLinkedAccountsModal.tsx` **ou** `loot-core` `linkPluggyAiAccount` | Garantir vínculo **off-budget** para conta agregada de investimento                                    | Preferir forçar em `linkPluggyAiAccount` com `CUSTOM` (uma regra)     |
| `packages/loot-core/src/types/models/pluggyai.ts`                                                  | Tipar campo discriminador (`kind` / type) se necessário                                                | `CUSTOM` aditivo                                                      |
| `packages/loot-core/src/server/accounts/sync.ts`                                                   | Só se o formato da resposta exigir; meta é **zero mudança** se o adaptador espelhar `BankSyncResponse` | Evitar; se inevitável, `CUSTOM` mínimo                                |
| `infra/README.md`                                                                                  | Declarar que posições/movimentações de investimento transitam pelo Pluggy                              | Arquivo do fork / infra (exceção ok)                                  |

### Impacto de memória e disco (princípio V)

- **VM**: por sync, N páginas de `fetchInvestments` + 1 série paginada de
  `fetchAllInvestmentTransactions` por holding ativo. Volume típico: dezenas de
  holdings → ordem de KB–MB na resposta, sem processo residente novo.
- **Sem** dependência pesada, sem modelo local, sem backfill em lote na VM.
- Disco SQLite: só linhas de `transactions` / saldo de conta — mesmo padrão do
  sync de cartão.

---

## Verificação da Constituição

> Fonte: `.specify/memory/constitution.md`.

- [x] **I — Especificação antes de código**: `spec.md` existe; zero
      `[NECESSITA ESCLARECIMENTO]` (Sessão 2026-12-04: conta agregada +
      movimentações no MVP).
- [x] **II — Compatibilidade com upstream**: lógica nova em
      `sync-server/src/custom/…`; toques em arquivos upstream **listados** e
      cercados por `CUSTOM`. Não deletar/renomear arquivos do upstream. Sem
      remover dependências de `package.json`.
- [x] **III — Determinístico antes de IA**: feature **não classifica** despesas;
      não chama IA. RF-012: não auto-aplica categoria Pluggy.
- [x] **IV — IA plugável e barata**: N/A (sem provider).
- [x] **V — Orçamento da VM**: só GETs paginados sob demanda; sem dependência
      nova; impacto declarado acima.
- [x] **VI — pt-BR e BRL**: strings novas via `Trans`/`t()`; saldos com
      `FinancialText` / `styles.tnum` onde a UI tocar valor.
- [x] **VII — Teste para lógica custom**: agregação, id sintético, mapeamento
      de tipo/sinal de movimentação e detecção de erro de consentimento — testes
      Vitest **antes** da implementação.
- [x] **VIII — Privacidade explícita**: reutiliza agregador regulado (Pluggy);
      senha/token do banco nunca passam por nós; atualizar `infra/README.md`
      para incluir posição/movimentação de investimento no escopo declarado;
      log sem PII (sem CPF/descrição/valor em log de produção).

**Resultado da 1ª avaliação (pré-Fase 0)**: PASSOU — sem violações; complexidade
abaixo vazia. Toques upstream são o caminho mínimo para reusar o pipeline de
bank-sync (alternativa “fork paralelo completo” rejeitada na pesquisa).

**Resultado da 2ª avaliação (pós-Fase 1)**: ver fim do documento.

### Privacidade (princípio VIII)

| Dado                                                  | Pode?                | Como                                                               |
| ----------------------------------------------------- | -------------------- | ------------------------------------------------------------------ |
| Nome do ativo, tipo, saldo, movimentação (valor/data) | Sim (agregador)      | Já no consentimento Open Finance / Meu Pluggy                      |
| Senha / token do banco                                | **Não**              | Autenticação só banco ↔ Pluggy                                     |
| CPF em rótulo de Contas Conectadas                    | Evitar expor de novo | Conta agregada usa nome da corretora (“XP Investimentos”), não CPF |
| Chaves Pluggy (`clientId`/`clientSecret`)             | Só servidor          | Secrets já existentes                                              |

---

## Estrutura do Projeto

### Documentação desta feature

```
specs/006-sincronizar-investimentos-pluggy/
├── spec.md
├── plan.md                 # este arquivo
├── research.md             # Fase 0
├── data-model.md           # Fase 1
├── quickstart.md           # Fase 1
├── contracts/
│   └── pluggyai-investments.md
├── tasks.md                # /speckit.tasks
└── checklists/
    └── requirements.md
```

### Código-fonte (previsto)

```
packages/sync-server/src/custom/pluggyai-investments/
├── synthetic-id.ts              # pluggy-inv:{itemId} ↔ itemId
├── aggregate-holdings.ts        # soma balances; filtra status
├── map-investment-transactions.ts
├── consent-errors.ts
└── *.test.ts

packages/sync-server/src/app-pluggyai/
├── app-pluggyai.js              # CUSTOM: merge listagem + branch /transactions
└── pluggyai-service.js          # só se inevitável (preferir custom puro)

packages/desktop-client/src/components/banksync/
└── useBuiltInBankSyncProviders.ts   # CUSTOM: mapear agregado

packages/loot-core/src/
├── types/models/pluggyai.ts         # CUSTOM tipagem aditiva
└── server/accounts/app.ts           # CUSTOM: offbudget=1 se id sintético
```

**Decisão de estrutura**: reutilizar o pipeline bank-sync Pluggy (mesmo
`account_sync_source: 'pluggyai'`) com um **id de conta externo sintético** por
item. Código de domínio em `custom/`; upstream só como “tomada elétrica”
marcada.

---

## Fase 0 — Pesquisa → `research.md`

Feita. Decisões D-1 a D-9 em `research.md`. Nenhum `NECESSITA ESCLARECIMENTO`
restante no contexto técnico.

## Fase 1 — Design

- `data-model.md`: entidades, id sintético, sem migração.
- `contracts/pluggyai-investments.md`: listagem + sync request/response/erros.
- `quickstart.md`: Contas Conectadas → vincular off-budget → sync → conferir
  saldo e lançamentos vs Meu Pluggy.

### Reavaliação da Constituição (pós-Fase 1)

- **II**: design confirma toques pontuais em `app-pluggyai.js`,
  `useBuiltInBankSyncProviders.ts`, `pluggyai.ts` (tipos) e
  `accounts/app.ts` (off-budget). Sem reestruturar upstream. **OK**.
- **V**: sem job novo; fetch sob demanda. **OK**.
- **VII**: contratos e funções puras testáveis no custom. **OK**.
- **VIII**: `infra/README.md` atualiza escopo Pluggy; rótulo sem CPF. **OK**.
- **III/IV**: sem classificação/IA. **OK**.

**Resultado da 2ª avaliação (pós-Fase 1)**: PASSOU — sem violações.

---

## Rastreamento de Complexidade

| Violação    | Por que é necessária | Por que a alternativa mais simples foi rejeitada |
| ----------- | -------------------- | ------------------------------------------------ |
| _(nenhuma)_ |                      |                                                  |
