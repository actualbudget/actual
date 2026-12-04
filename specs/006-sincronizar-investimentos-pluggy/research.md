# Pesquisa — 006 sincronizar investimentos Pluggy

**Data**: 2026-12-04  
**Spec**: `specs/006-sincronizar-investimentos-pluggy/spec.md`

---

## Achados do código existente

1. Contas Conectadas Pluggy chamam só `client.fetchAccounts(itemId)` em
   `pluggyai-service.js` → `POST /pluggyai/accounts`. Investimentos **não** são
   filtrados: o produto Investment **não entra** em Accounts.
2. Sync de lançamentos: `downloadPluggyAiTransactions` →
   `POST /pluggyai/transactions` com `accountId` = UUID de Account Pluggy;
   resposta no shape `BankSyncResponse` (balances, startingBalance,
   transactions.all/booked/pending); `reconcileTransactions` deduplica por
   `imported_id` ← `transactionId`.
3. Vínculo: `linkPluggyAiAccount` grava `account_sync_source: 'pluggyai'`,
   `account_id` externo, `offbudget` conforme escolha na UI
   (`Create new account (off budget)`).
4. SDK `pluggy-sdk@0.92.0` (override na raiz) já expõe
   `fetchInvestments` / `fetchAllInvestmentTransactions` — **não usados**.
5. Spec `002` deixa investimentos fora de escopo; diagnóstico em
   `/cursor/stores/bc-1bbecc74-7d3f-4176-bd1a-1bd4863e500d/docs/pluggy-investimentos-categorias.md`.
6. `packages/sync-server/src/custom/` ainda **não existe** — padrão do fork já
   usa `CUSTOM` em `app.ts` para `/ai`; esta feature cria o diretório custom
   de investimentos.

---

## Decisões

### D-1 — Conta agregada via id sintético (não uma conta por holding)

**Decisão:** Um vínculo Actual por `itemId` Pluggy, com
`account_id` externo `pluggy-inv:{itemId}` e nome amigável
“{Instituição} Investimentos” (ex.: “XP Investimentos”). Saldo = soma dos
`balance` dos holdings (excluir `TOTAL_WITHDRAWAL` / inativos sem posição,
conforme regra em `aggregate-holdings`).

**Justificativa:** Esclarecimento 2026-12-04 (Q1). Evita dezenas de contas;
bate com “quanto está na XP”.

**Alternativas consideradas:**

- Uma conta por holding — rejeitada pelo Pedro.
- Soma só na UI sem conta sync — não atende saldo/movimentações persistidos.

### D-2 — Adaptador no servidor que fala “Pluggy Account” para o resto do Actual

**Decisão:** O módulo custom agrega investments e devolve o **mesmo contrato**
de `/pluggyai/transactions` (e entradas compatíveis na listagem de accounts).
Cliente/`loot-core` continuam `account_sync_source: 'pluggyai'`.

**Justificativa:** Reusar `reconcileTransactions`, dedup, update de saldo e UI
de Contas Conectadas com o mínimo de superfície upstream.

**Alternativas consideradas:**

- Novo `account_sync_source: 'pluggyai-investments'` + pipeline paralelo —
  mais código, mais merge pain, sem ganho de produto.
- Sync só no cliente chamando Pluggy — credenciais devem ficar no servidor
  (VIII).

### D-3 — Onde montar a lógica (custom + CUSTOM mínimo)

**Decisão:** Domínio em `packages/sync-server/src/custom/pluggyai-investments/`.
Em `app-pluggyai.js`, blocos `CUSTOM` que: (a) após listar Accounts, anexam o
pseudo-account por item; (b) em `/transactions`, se `accountId` casa com
`pluggy-inv:`, delegam ao custom.

**Justificativa:** Princípio II — não reescrever o app Pluggy; tomada elétrica
mínima.

**Alternativas consideradas:**

- Montar `/pluggyai-investments` separado e fundir só no cliente — dois round
  trips e mais UI; possível fallback se o merge no `/accounts` complicar
  demais o upstream file.
- Copiar `app-pluggyai` inteiro para custom — quebra updates do upstream.

### D-4 — Movimentações no MVP, mapeadas para lançamentos

**Decisão:** Para cada holding do item, `fetchAllInvestmentTransactions` desde
`startDate`; mapear para o shape de transação bank-sync:
`transactionId` = id Pluggy da movimentação; `payeeName`/`notes` a partir de
tipo + nome do ativo; `transactionAmount.amount` com sinal coerente com
`movementType` / tipo (`BUY`/`SELL`/…); `date` = data da movimentação.

**Justificativa:** Esclarecimento 2026-12-04 (Q2). Dedup natural via
`imported_id`.

**Alternativas consideradas:**

- Só saldo na v1 — rejeitado pelo Pedro.
- Campo inline `investment.transactions` — deprecated desde 2023.

### D-5 — Off-budget obrigatório no vínculo de investimento

**Decisão:** Se `account_id` começa com `pluggy-inv:`, `linkPluggyAiAccount`
grava `offbudget: 1` mesmo que a UI mande on-budget. UI pode pré-selecionar
“off budget” (melhoria UX, não única garantia).

**Justificativa:** Spec RF-004 / CS-003 — patrimônio não pode alterar envelope.

**Alternativas consideradas:**

- Confiar só na escolha manual — frágil (usuário pode criar on-budget).

### D-6 — Sem migração SQL

**Decisão:** Reutilizar `accounts.account_id`, `account_sync_source`,
`transactions.imported_id`. Nenhum arquivo novo em `migrations/`.

**Justificativa:** Id sintético carrega o `itemId`; holdings são reconsultados
a cada sync.

**Alternativas consideradas:**

- Tabela `pluggy_investment_links` — prematura; YAGNI enquanto 1:1 item→conta.

### D-7 — Consentimento / erros

**Decisão:** Reutilizar o padrão atual (erro na resposta / `BankSyncError`).
Mapear falhas tipicamente de item expirado/revogado para mensagem
distinguível (texto i18n no cliente quando a UI já mostra falha de sync).
Não inventar polling de vencimento nesta feature (P4 da spec: informar na
falha; aviso proativo de vencimento pode reutilizar o que a 002 já tiver).

**Justificativa:** Mesmo agregador/consentimento da 002; RF-008.

**Alternativas consideradas:**

- Job de aviso de vencimento — fora do MVP de patrimônio; escopo da 002/P3.

### D-8 — Categorias Pluggy

**Decisão:** Explicitamente **fora**. Nenhum mapeamento `category`→UUID local.

**Justificativa:** Spec Fora de Escopo / AF-4 / 003.

**Alternativas consideradas:**

- Aproveitar flatten + category no mesmo PR — viola escopo e princípio III se
  auto-aplicar.

### D-9 — Sinal e starting balance no primeiro sync

**Decisão:** `startingBalance` = saldo agregado atual em centavos (inteiro),
mesmo padrão Pluggy BANK/CREDIT (inteiro). No `initialSync`, o cálculo
existente de “previousBalance” a partir das movimentações importadas se
aplica; testes cobrem um fixture com poucas txs para não distorcer o saldo
inicial. Mark-to-market diário **não** vira lançamento — só movimentações
explícitas da API; o saldo da conta é atualizado via `updateAccountBalance`
como hoje.

**Justificativa:** Evitar inventar “lançamentos de valorização” que poluem o
extrato; CS-002 pede saldo agregado correto.

**Alternativas consideradas:**

- Lançamento diário de variação de cota — ruído, fora da spec.

---

## NECESSITA ESCLARECIMENTO técnicos

Nenhum restante após D-1…D-9.

## Spikes opcionais (início de `/speckit.tasks`, não bloqueiam o plano)

- **S-1**: Confirmar no Meu Pluggy do Pedro se `fetchInvestments` no item XP
  Banking devolve os 4 holdings vistos na UI (sanity com credencial de
  desenvolvimento / itemIds já configurados).
- **S-2**: Amostrar 1–2 `InvestmentTransaction` reais para calibrar
  `movementType` × sinal no mapeador (fixture de teste a partir do sample).
