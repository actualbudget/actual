# Tarefas: Sincronizar investimentos via Pluggy

**Spec**: `specs/006-sincronizar-investimentos-pluggy/spec.md`
**Plano**: `specs/006-sincronizar-investimentos-pluggy/plan.md`
**Contrato**: `specs/006-sincronizar-investimentos-pluggy/contracts/pluggyai-investments.md`

## Formato

Exemplo (não é tarefa): `T012 [P] [US1] Descrição … com caminho de arquivo`

- `T###` — id sequencial, contínuo em todas as fases.
- `[P]` — pode rodar em paralelo (arquivos diferentes, sem dependência entre si).
- `[US#]` — história de usuário. **Só** nas fases de história; Setup, Fundação e Polimento não levam rótulo.
- Toda tarefa DEVE citar o caminho do arquivo que ela toca.
- `[Pedro]` — precisa do Meu Pluggy / item XP real do Pedro (não só fixture).

> **Testes**: princípio VII. Em cada história (e na fundação), os testes Vitest
> vêm **antes** da implementação e DEVEM falhar primeiro.

---

## Fase 1 — Setup (infraestrutura compartilhada)

- [x] T001 Criar o diretório `packages/sync-server/src/custom/pluggyai-investments/` com `index.ts` exportando o módulo público (ainda stub) e garantir que o `tsconfig` / imports do `sync-server` resolvem `#`/`./custom/…` sem editar `package.json` de dependências (só paths existentes)
- [x] T002 [P] Adicionar fixture mínima de holdings/movimentações em `packages/sync-server/src/custom/pluggyai-investments/fixtures/xp-holdings.json` (4 holdings + 2–3 txs de amostra, BRL, sem PII real)
- [x] T003 [P] Documentar no cabeçalho de `packages/sync-server/src/custom/pluggyai-investments/README.md` (curto) o prefixo `pluggy-inv:` e a regra off-budget, apontando para `specs/006-sincronizar-investimentos-pluggy/data-model.md`

**Checkpoint**: pasta custom existe; fixtures prontas para os testes vermelhos.

---

## Fase 2 — Fundação (pré-requisito bloqueante)

> **⚠️ CRÍTICO**: nenhuma história começa antes desta fase terminar. Entrega o
> id sintético, agregação pura e helpers de erro — sem ainda plugar HTTP/UI.

### Testes da Fundação (escrever primeiro; DEVEM falhar)

- [x] T004 [P] `packages/sync-server/src/custom/pluggyai-investments/synthetic-id.test.ts`: `toSyntheticAccountId` / `parseSyntheticAccountId` — round-trip de UUID; rejeita id sem prefixo; rejeita string vazia; não colide com UUID Pluggy de Account
- [x] T005 [P] `packages/sync-server/src/custom/pluggyai-investments/aggregate-holdings.test.ts`: soma `balance` dos elegíveis; exclui `TOTAL_WITHDRAWAL`; saldo zero com lista vazia; moeda BRL; usa `fixtures/xp-holdings.json`
- [x] T006 [P] `packages/sync-server/src/custom/pluggyai-investments/consent-errors.test.ts`: classifica mensagens/erros tipicamente de item expirado/revogado vs erro genérico de rede (sem logar PII)
- [x] T007 Rodar os testes de T004–T006 via o runner do `sync-server` / Vitest do pacote e **registrar que falham (vermelho)** antes de implementar (nota em `specs/006-sincronizar-investimentos-pluggy/checklists/requirements.md` ou comentário de PR futuro)

### Implementação da Fundação

- [x] T008 `packages/sync-server/src/custom/pluggyai-investments/synthetic-id.ts`: prefixo `pluggy-inv:`, parse/format tipados
- [x] T009 [P] `packages/sync-server/src/custom/pluggyai-investments/aggregate-holdings.ts`: filtro de status + soma; função pura sobre array de investments
- [x] T010 [P] `packages/sync-server/src/custom/pluggyai-investments/consent-errors.ts`: `isConsentFailure(error)` + mensagem estável sem PII
- [x] T011 `packages/sync-server/src/custom/pluggyai-investments/index.ts`: reexportar a API pública usada pelos hooks CUSTOM
- [x] T012 Rodar os testes de fundação até ficarem **verdes**

**Checkpoint**: fundação pronta — as histórias podem começar.

---

## Fase 3 — História 1: Ver e vincular a conta agregada (P1) 🎯 MVP

**Objetivo**: Contas Conectadas lista **uma** entrada agregada por corretora/item; vincular cria conta Actual off-budget `pluggy-inv:{itemId}`.
**Teste independente**: com fixture/item de teste, abrir Contas Conectadas, ver a entrada, vincular, conferir uma conta fora do orçamento (quickstart §§2–3).

### Testes da História 1 (falhar primeiro)

- [x] T013 [P] [US1] `packages/sync-server/src/custom/pluggyai-investments/build-aggregate-account.test.ts`: dado itemId + holdings + nome instituição, devolve objeto no shape do contrato (`type: 'INVESTMENT'`, `id` sintético, `balance` agregado); **não** devolve pseudo-account se zero holdings elegíveis
- [x] T014 [P] [US1] `packages/loot-core/src/server/accounts/pluggyai-investment-link.test.ts` (ou extensão de teste existente em `app-bank-sync.test.ts`): ao linkar `account_id` com prefixo `pluggy-inv:`, a conta gravada tem `offbudget = 1` e `account_sync_source = 'pluggyai'` mesmo se `offBudget: false` for passado
- [x] T015 [US1] Rodar T013–T014 e confirmar vermelho antes da implementação

### Implementação da História 1

- [x] T016 [US1] `packages/sync-server/src/custom/pluggyai-investments/build-aggregate-account.ts`: monta o pseudo-account do contrato a partir de investments + metadados do item
- [x] T017 [US1] Em `packages/sync-server/src/app-pluggyai/app-pluggyai.js`, bloco `>>> CUSTOM: actual-financas — listar investments agregados`: após `fetchAccounts` por item, chamar o custom, anexar pseudo-account quando houver holdings
- [x] T018 [P] [US1] Em `packages/loot-core/src/types/models/pluggyai.ts`, tipagem aditiva `CUSTOM` para discriminar investimento agregado se necessário ao cliente
- [x] T019 [US1] Em `packages/desktop-client/src/components/banksync/useBuiltInBankSyncProviders.ts`, bloco `CUSTOM`: mapear `type === 'INVESTMENT'` para `SyncServerPluggyAiAccount` com nome reconhecível (i18n: instituição + “Investimentos”) e `balance` agregado — **sem** anexar CPF
- [x] T020 [US1] Em `packages/loot-core/src/server/accounts/app.ts`, bloco `CUSTOM` em `linkPluggyAiAccount`: se `externalAccount.account_id` casa `pluggy-inv:`, forçar `offbudget: 1`
- [x] T021 [US1] Verdes T013–T014; smoke manual Contas Conectadas (ou anotar pendência `[Pedro]` se sem item real)

**Checkpoint**: História 1 (MVP) utilizável — listar + vincular conta agregada off-budget.

---

## Fase 4 — História 2: Saldo agregado atualizado, fora do orçamento (P2)

**Objetivo**: Sync atualiza o saldo da conta agregada para a soma dos holdings; envelope do mês não muda.
**Teste independente**: vincular, sync, conferir saldo vs Meu Pluggy / fixture; disponível do orçamento inalterado (quickstart §4 saldo).

### Testes da História 2 (falhar primeiro)

- [x] T022 [P] [US2] `packages/sync-server/src/custom/pluggyai-investments/build-investment-sync-response.test.ts`: para `accountId` sintético + holdings fixture, `startingBalance` / `balances[0].balanceAmount.amount` = soma em **centavos**; `currency` BRL; sem movimentações ainda → `transactions.all` vazio (P2 isola saldo)
- [x] T023 [US2] Confirmar vermelho de T022

### Implementação da História 2

- [x] T024 [US2] `packages/sync-server/src/custom/pluggyai-investments/fetch-investments-for-item.ts`: usa `PluggyClient.fetchInvestments(itemId)` (injetável/mockável) e devolve lista tipada
- [x] T025 [US2] `packages/sync-server/src/custom/pluggyai-investments/build-investment-sync-response.ts`: monta envelope `BankSyncResponse` com saldo agregado (txs vazias nesta fatia se P3 ainda não plugada — ou stub `transactions` vazio)
- [x] T026 [US2] Em `packages/sync-server/src/app-pluggyai/app-pluggyai.js`, bloco `CUSTOM` em `POST /transactions`: se `parseSyntheticAccountId(accountId)` ok, delegar ao custom e **não** chamar `fetchAccount`/`fetchAllTransactions` de Account
- [x] T027 [US2] Confirmar que `packages/loot-core/src/server/accounts/sync.ts` `downloadPluggyAiTransactions` consome a resposta sem mudança (meta: zero edição; se inevitável, `CUSTOM` mínimo e teste de regressão em `sync.test.ts`)
- [x] T028 [US2] Verdes T022; sync atualiza saldo via caminho existente (`updateAccountBalance`)

**Checkpoint**: Histórias 1–2 — patrimônio agregado com saldo sincronizado, off-budget.

---

## Fase 5 — História 3: Movimentações entram como lançamentos (P3)

**Objetivo**: Aportes/resgates/juros etc. viram lançamentos na conta agregada; re-sync não duplica.
**Teste independente**: sync com fixture de movimentações; lançamentos presentes; segunda sync sem duplicata (quickstart §4 movimentações + §5 itens 5–6).

### Testes da História 3 (falhar primeiro)

- [x] T029 [P] [US3] `packages/sync-server/src/custom/pluggyai-investments/map-investment-transactions.test.ts`: mapeia `BUY`/`SELL`/`INTEREST`/… → shape bank-sync com `transactionId` estável; sinal coerente com `movementType`; `payeeName`/`notes` com nome do ativo; filtra por `startDate`; usa fixture
- [x] T030 [P] [US3] Estender `build-investment-sync-response.test.ts`: resposta inclui txs mapeadas em `all`/`booked`; ids únicos; segunda chamada com mesmos dados → mesmos `transactionId` (base da dedup)
- [x] T031 [US3] Confirmar vermelho de T029–T030

### Implementação da História 3

- [x] T032 [US3] `packages/sync-server/src/custom/pluggyai-investments/map-investment-transactions.ts`: mapeador puro tipo → lançamento
- [x] T033 [US3] `packages/sync-server/src/custom/pluggyai-investments/fetch-investment-transactions.ts`: para cada holding elegível, `fetchAllInvestmentTransactions` desde `startDate` (client injetável); agrega lista
- [x] T034 [US3] Integrar T032–T033 em `build-investment-sync-response.ts` (preencher `transactions`, não só saldo)
- [x] T035 [US3] Garantir que `reconcileTransactions` em `packages/loot-core/src/server/accounts/sync.ts` deduplica via `imported_id` ← `transactionId` sem mudança de comportamento (teste de integração leve em `sync.test.ts` **somente se** precisar de fixture Pluggy-invest; senão confiar no contrato + T030)
- [x] T036 [US3] Verdes T029–T030; documentar no `quickstart.md` qualquer calibragem de sinal descoberta (D-9 / S-2)

**Checkpoint**: MVP completo da spec (listar + vincular + saldo + movimentações).

---

## Fase 6 — História 4: Consentimento e uso sem sync (P4)

**Objetivo**: Falha de consentimento distinguível; uso manual da conta continua possível.
**Teste independente**: simular erro de item revogado; mensagem clara; criar/editar conta investimento à mão sem Pluggy (RF-008/009).

### Testes da História 4 (falhar primeiro)

- [x] T037 [P] [US4] Estender `packages/sync-server/src/custom/pluggyai-investments/consent-errors.test.ts`: casos de mensagem que a UI/BankSyncError deve tratar como consentimento vs genérico
- [x] T038 [US4] Confirmar vermelho se novos casos de T037 ainda não cobertos pela implementação de T010

### Implementação da História 4

- [x] T039 [US4] Em `packages/sync-server/src/app-pluggyai/app-pluggyai.js` (CUSTOM no branch investment): ao falhar fetch de investments/txs, mapear via `consent-errors.ts` para `data.error` distinguível **sem PII**
- [x] T040 [P] [US4] Se a UI de sync Pluggy precisar de string nova, adicionar chave i18n em `packages/desktop-client/` (arquivo de locale / uso de `t()`/`Trans` no ponto que exibe falha de sync — preferir reutilizar mensagem genérica de Connection se já cobrir)
- [x] T041 [US4] Verificar (teste ou nota de quickstart) que conta off-budget manual continua criável sem sync — sem regressão em fluxos de conta existentes (`packages/desktop-client` / docs do quickstart §5 item 8)

**Checkpoint**: P4 coberta; feature alinhada à spec completa.

---

## Fase 7 — Polimento e Transversais

- [x] T042 [P] Atualizar `infra/README.md`: linha Pluggy passa a declarar posição e movimentação de investimento no escopo do consentimento (RF-010)
- [x] T043 [P] Revisar strings novas com `Trans`/`t()` em `useBuiltInBankSyncProviders.ts` (e quaisquer toasts); `yarn generate:i18n` se o fluxo do repo exigir após novas chaves
- [x] T044 Garantir que **nenhum** caminho aplica `category` Pluggy automaticamente (RF-012) — asserção no mapeador / teste em `map-investment-transactions.test.ts`
- [ ] T045 [Pedro] Percorrer `specs/006-sincronizar-investimentos-pluggy/quickstart.md` contra Meu Pluggy XP real; anotar CS-002/CS-005
- [x] T046 `yarn typecheck && yarn lint && yarn test` verdes na raiz

---

## Dependências e Ordem de Execução

### Entre fases

Setup → Fundação → **US1 (MVP)** → US2 → US3 → US4 → Polimento

### Entre histórias

- US2 e US3 dependem do vínculo (US1) e do branch `/transactions` (US2 introduz; US3 preenche txs).
- US4 depende do caminho de erro no branch investment (após US2).
- Idealmente não paralelizar histórias no mesmo arquivo `app-pluggyai.js`; paralelizar só testes/módulos custom `[P]`.

### Dentro de cada história

Testes (vermelho) → implementação pura custom → hooks CUSTOM HTTP/UI → verdes / smoke.

### Oportunidades de paralelismo

- T002 ∥ T003 (setup).
- T004 ∥ T005 ∥ T006 (testes fundação).
- T008 concluído antes de quem parseia id; T009 ∥ T010.
- T013 ∥ T014 (testes US1).
- T029 ∥ T030 (testes US3).
- T042 ∥ T043 (polimento docs/i18n).

---

## Estratégia de Entrega

- **MVP primeiro**: entregar **só a Fase 3 / US1 (P1)** — listar + vincular conta agregada off-budget — e usar de verdade antes de saldo/movimentações se quiser validar UX cedo.
- **Corte MVP de produto (spec)**: após **US1+US2+US3** (saldo + movimentações), alinhado aos esclarecimentos 2026-12-04; US4 e polimento fecham aceite.
- **Entrega incremental**: cada checkpoint de história é utilizável (US1 sozinha já mostra o patrimônio vinculável).

---

## Notas

- Commits futuros: `[AI] descrição`. Este passo **não** implementa nem abre PR.
- Não marcar tarefa como feita com teste vermelho.
- Spikes opcionais S-1/S-2 do `research.md` podem ser feitos no início da US3 se o sinal real divergir da fixture.
- Categorias Pluggy: **fora** — nenhuma tarefa de mapeamento de categoria.
