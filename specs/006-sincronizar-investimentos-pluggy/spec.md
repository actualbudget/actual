# Especificação: Sincronizar investimentos via Pluggy (Open Finance)

**Branch**: `006-sincronizar-investimentos-pluggy`
**Criada em**: 2026-11-11
**Status**: Rascunho (esclarecimentos 2026-12-04)
**Entrada**: Descrição do usuário: "Sincronizar investimentos da Pluggy (XP: CDB, fundos, ações) para o Actual Finanças — listar holdings nas Contas Conectadas e vincular como contas fora do orçamento com saldo atualizado"

---

## Contexto

O casal já conecta a XP pelo Meu Pluggy. Lá aparecem, além de contas e cartão,
os **investimentos** (CDB, fundos, ações e afins). No Actual, a tela de Contas
Conectadas só mostra o que chega como conta bancária ou cartão — os holdings
**nunca aparecem para vincular**, embora já existam no agregador.

A feature `002` (cartão via Open Finance) deixa investimentos **fora de escopo
de propósito**. Esta spec é a demanda nova: trazer o patrimônio investido para
o Actual, para o casal enxergar o saldo total sem abrir o Meu Pluggy em
paralelo.

O problema central do produto continua sendo o **atrito de registro de
despesas**. Esta feature não resolve despesas — ela reduz o atrito de
**acompanhar patrimônio** e prepara o terreno para a `008` (aportes). Mesmo
assim, o valor imediato para o Pedro é concreto: os investimentos da XP já
estão no Pluggy e hoje somem na porta do Actual.

**MVP (após esclarecimentos)**: listar a corretora como conta vinculável,
vincular **uma conta agregada por corretora** (ex.: “XP Investimentos”) com o
**saldo total** dos investimentos, manter esse saldo atualizado **fora do
orçamento**, e importar **movimentações** (aportes, resgates, juros etc.) como
lançamentos. Importação de categorias Pluggy fica fora — ver Fora de Escopo.

---

## Cenários de Usuário e Testes _(obrigatório)_

### História 1 — Ver e vincular a conta agregada da corretora (Prioridade: P1) 🎯 MVP

Como Pedro, quero que os investimentos da XP apareçam nas Contas Conectadas
como **uma** entrada da corretora (não um item por CDB/fundo/ação), para eu
vincular uma única conta “XP Investimentos” sem cadastrar saldo à mão.

**Por que essa prioridade**: fecha o gap visível — o patrimônio existe no
agregador e hoje é invisível no Actual. Sem o vínculo agregado, saldo e
movimentações não têm onde pousar.

**Teste independente**: com a XP já no Meu Pluggy e o item correspondente no
Actual, abrir Contas Conectadas, ver a entrada agregada da corretora, vincular
e confirmar que existe uma conta local reconhecível (ex.: “XP Investimentos”).

**Cenários de aceitação**:

1. **Dado** que a XP está conectada no Meu Pluggy com pelo menos um
   investimento ativo, **Quando** eu abro Contas Conectadas no Actual,
   **Então** vejo uma entrada vinculável da corretora para os investimentos —
   além das contas bancárias e cartões, e **sem** exigir um vínculo separado
   por holding.
2. **Dado** essa entrada listada, **Quando** eu a vinculo, **Então** passa a
   existir no Actual **uma** conta agregada da corretora (ex.: “XP
   Investimentos”), fora do orçamento, associada a essa conexão.
3. **Dado** que eu já vinculei a conta agregada da corretora, **Quando** abro
   Contas Conectadas de novo, **Então** essa entrada aparece como já
   vinculada, sem oferecer um segundo vínculo duplicado.
4. **Dado** que o Meu Pluggy mostra vários holdings com saldos, **Quando** a
   entrada aparece para vincular, **Então** o nome é reconhecível como a
   corretora/investimentos e o saldo exibido é a **soma** dos saldos líquidos
   dos investimentos dessa conexão, em reais.
5. **Dado** que a conexão só tem conta bancária e/ou cartão, sem nenhum
   investimento, **Quando** abro Contas Conectadas, **Então** a lista de
   contas bancárias e cartões continua funcionando como hoje — a ausência de
   investimentos não quebra o fluxo existente.

---

### História 2 — Saldo agregado atualizado, fora do orçamento (Prioridade: P2)

Como quem acompanha o patrimônio do casal, quero que o saldo da conta
agregada da corretora se atualize quando eu sincronizar, e que esse saldo
**não entre no orçamento de envelopes**, para eu ver o patrimônio sem
distorcer “quanto sobra neste mês”.

**Por que essa prioridade**: vincular sem saldo atualizado vira cadastro
estático; saldo no orçamento mentiria sobre dinheiro disponível para gastar.
Vem depois da P1 porque só faz sentido com o vínculo já criado.

**Teste independente**: vincular a conta agregada, anotar o saldo, sincronizar
depois de uma variação conhecida no Meu Pluggy (ou comparar com o total lá), e
conferir no Actual o novo saldo total e que o disponível do orçamento não
mudou por causa desse saldo.

**Cenários de aceitação**:

1. **Dado** a conta agregada da corretora já vinculada, **Quando** eu
   sincronizo, **Então** o saldo dessa conta no Actual passa a refletir a
   soma dos saldos líquidos atuais dos investimentos no agregador.
2. **Dado** a conta agregada vinculada, **Quando** olho o orçamento do mês,
   **Então** o saldo de investimento **não** aumenta nem reduz o valor
   disponível para gastar (fica fora do orçamento).
3. **Dado** que sincronizo duas vezes seguidas sem mudança no agregador,
   **Quando** a segunda termina, **Então** o saldo permanece o mesmo — sem
   contas duplicadas nem lançamentos fantasma só por re-sincronizar.
4. **Dado** que todos os holdings da corretora foram resgatados ou ficaram
   inativos no Meu Pluggy, **Quando** sincronizo, **Então** o Actual deixa
   isso compreensível (saldo zerado e/ou indicação de que não há posição
   ativa), sem apagar a conta vinculada sem o usuário perceber.

---

### História 3 — Movimentações entram como lançamentos (Prioridade: P3)

Como Pedro, quero que aportes, resgates, juros e demais movimentações dos
investimentos apareçam como lançamentos na conta agregada da corretora,
para eu acompanhar o fluxo do patrimônio sem digitar na mão.

**Por que essa prioridade**: o MVP inclui movimentações (decisão 2026-12-04);
sem elas o saldo “pula” sem histórico. Vem depois de P1/P2 porque precisa da
conta agregada e do sync de saldo como âncora.

**Teste independente**: com a conta agregada vinculada, sincronizar um período
em que o Meu Pluggy mostra ao menos um aporte ou resgate, e conferir que o
lançamento correspondente existe na conta do Actual com valor e sentido
coerentes.

**Cenários de aceitação**:

1. **Dado** a conta agregada vinculada e movimentações de investimento no
   agregador (aporte, resgate, juros etc.), **Quando** eu sincronizo,
   **Então** essas movimentações aparecem como lançamentos na conta agregada
   do Actual.
2. **Dado** que sincronizo duas vezes o mesmo período, **Quando** a segunda
   termina, **Então** nenhum lançamento de movimentação foi duplicado.
3. **Dado** um aporte ou resgate que também pode ter eco na conta corrente
   (TED/Pix), **Quando** os dois lados existem no sistema, **Então** o
   orçamento não conta o mesmo dinheiro duas vezes como despesa/receita — a
   movimentação na conta de investimento permanece patrimônio fora do
   orçamento (alinhamento fino com detecção entre contas fica para a `008`
   quando couber).
4. **Dado** que não há movimentações novas no agregador, **Quando**
   sincronizo, **Então** não surgem lançamentos inventados.

---

### História 4 — Consentimento e uso sem sync (Prioridade: P4)

Como responsável pelos dados do casal, quero que a sincronização de
investimentos obedeça ao mesmo consentimento Open Finance que já usamos para
conta/cartão, e que o sistema continue utilizável se eu preferir lançar
patrimônio à mão.

**Por que essa prioridade**: não entrega patrimônio novo, mas trata do risco e
da continuidade. Sem ela, um dia o sync para em silêncio ou alguém acha que
precisa do agregador para usar o Actual.

**Teste independente**: revogar ou expirar o consentimento no banco/painel do
agregador e verificar que a sincronização de investimentos para com motivo
claro; com sync desligado, ainda dá para criar/ajustar conta de investimento
à mão.

**Cenários de aceitação**:

1. **Dado** que o consentimento Open Finance foi revogado ou expirou,
   **Quando** tento sincronizar investimentos, **Então** o sistema informa de
   forma compreensível que o acesso não está mais válido — sem falha obscura.
2. **Dado** que prefiro não usar sincronização de investimentos, **Quando**
   crio ou atualizo uma conta de investimento à mão, **Então** o sistema
   continua plenamente utilizável.
3. **Dado** que a sincronização falhou, **Quando** olho o resultado, **Então**
   consigo distinguir problema de consentimento de indisponibilidade do
   serviço ou de outro motivo genérico.

---

### Casos de Borda

- Conexão com **vários tipos** de investimento ao mesmo tempo (renda fixa,
  fundo, ação) na mesma corretora — todos entram no **mesmo** saldo agregado.
- Holding com saldo **zero** ou status inativo / resgate total, enquanto
  outros holdings da mesma corretora seguem ativos.
- **Primeira listagem** quando o agregador demora ou devolve lista incompleta.
- Mesmo CPF/titular já listado em conta corrente da XP — a conta agregada de
  investimentos não deve ser confundida com a conta corrente na hora de
  vincular.
- Dois titulares/CPFs distintos visíveis no mesmo ecossistema XP — a listagem
  cobre o que o consentimento da conexão já autoriza; não inventar filtro por
  CPF além do que o agregador já expõe.
- Investimento **novo** na corretora depois da primeira vinculação — entra no
  saldo agregado na próxima sincronização, sem novo vínculo.
- Corretora/conexão **sem** investimentos após ter tido — saldo agrega para
  zero de forma compreensível.
- Re-sincronizar sem mudança de saldo nem de movimentações.
- Usuário tenta vincular de novo a corretora já vinculada.
- Movimentação que depois é corrigida ou some no agregador.

---

## Requisitos _(obrigatório)_

### Requisitos Funcionais

- **RF-001**: Sistema DEVE listar, na experiência de Contas Conectadas, os
  investimentos do agregador Open Finance já configurado como **entrada
  agregada por corretora/conexão** (não um item vinculável por holding), além
  das contas bancárias e cartões.
- **RF-002**: Sistema DEVE, ao vincular, criar **uma conta Actual agregada por
  corretora** (ex.: “XP Investimentos”), cujo saldo é o total dos
  investimentos dessa conexão.
- **RF-003**: Sistema DEVE gravar e atualizar o **saldo líquido agregado**
  dessa conta a partir do agregador, em BRL.
- **RF-004**: Sistema DEVE tratar a conta agregada de investimento como
  **fora do orçamento**, de modo que o saldo não altere o valor disponível
  para gastar no mês.
- **RF-005**: Sistema NÃO DEVE duplicar vínculos nem contas quando a listagem
  ou a sincronização for repetida para a mesma corretora/conexão.
- **RF-006**: Sistema DEVE exibir nome reconhecível da corretora/agregação na
  listagem e na conta vinculada.
- **RF-007**: Sistema NÃO DEVE armazenar senha, token de acesso ao banco ou
  qualquer credencial bancária — nem em banco de dados, nem em log, nem em
  repositório.
- **RF-008**: Sistema DEVE informar de forma distinguível quando a
  sincronização de investimentos falha por consentimento revogado ou
  expirado.
- **RF-009**: Sistema DEVE permitir uso pleno das contas de investimento sem
  sincronização, para quem preferir manter saldo à mão.
- **RF-010**: A documentação operacional DEVE declarar que investimentos
  transitam pelo mesmo agregador Open Finance já usado para conta/cartão, o
  escopo do consentimento e como revogá-lo.
- **RF-011**: Sistema DEVE, no MVP, importar movimentações de investimento
  (aportes, resgates, juros e afins) como lançamentos na conta agregada da
  corretora, sem duplicar quando a sincronização for repetida.
- **RF-012**: Sistema NÃO DEVE, nesta feature, aplicar automaticamente
  categorias vindas do agregador a despesas de conta ou cartão.

### Entidades-Chave

- **Investimento (holding)**: posição patrimonial no agregador (ex.: CDB,
  fundo, ação), com nome, tipo, saldo líquido em BRL e estado. **Não** vira
  conta separada no Actual; alimenta o saldo (e as movimentações) da conta
  agregada da corretora.
- **Conta agregada de investimento**: uma conta Actual por corretora/conexão
  (ex.: “XP Investimentos”), fora do orçamento; saldo = soma dos holdings;
  recebe os lançamentos das movimentações sincronizadas.
- **Movimentação de investimento**: evento de aporte, resgate, juros etc.
  exposto pelo agregador; no Actual vira lançamento na conta agregada.
- **Vínculo Contas Conectadas**: associação entre a corretora/conexão no
  agregador e a conta agregada local, para listagem, deduplicação, saldo e
  movimentações.
- **Consentimento Open Finance**: a mesma autorização dada no banco/painel do
  agregador que já cobre a conexão; revogável fora deste sistema.

---

## Critérios de Sucesso _(obrigatório)_

- **CS-001**: Com a XP conectada no Meu Pluggy e investimentos ativos lá, o
  usuário encontra e vincula **uma** conta agregada da corretora no Actual,
  sem cadastrar saldo manualmente e sem vincular holding a holding.
- **CS-002**: Após vincular e sincronizar, o saldo da conta agregada no Actual
  bate com a soma dos saldos líquidos dos investimentos no Meu Pluggy (mesma
  referência de momento), em reais.
- **CS-003**: O saldo da conta agregada de investimento não altera o total
  disponível do orçamento do mês.
- **CS-004**: Listar ou sincronizar duas vezes seguidas não cria conta,
  vínculo nem lançamento duplicado.
- **CS-005**: Após sincronizar um período com movimentações no Meu Pluggy,
  os lançamentos correspondentes existem na conta agregada do Actual.
- **CS-006**: Revogar o consentimento no banco/agregador interrompe a
  sincronização de investimentos na tentativa seguinte, com motivo
  compreensível.
- **CS-007**: Nenhuma credencial bancária existe em qualquer lugar do sistema
  por causa desta feature — verificável por inspeção.
- **CS-008**: Contas bancárias e de cartão que já sincronizam continuam
  utilizáveis; esta feature não regressa o fluxo da `002`.

---

## Fora de Escopo

- **Importar ou mapear categorias Pluggy** (rótulo/taxonomia de categoria do
  agregador) para despesas de conta ou cartão. Isso é feature **separada**
  (candidata a `NNN-categorias-pluggy` ou fatia explícita da `003` de
  classificação determinística; no tracker do projeto, AF-4). Não esticar esta
  spec nem a `002`.
- Classificação automática de despesas por IA — `003` / `004`.
- Sincronizar ou remodelar o fluxo do **cartão de crédito** — permanece na
  `002`; esta feature não a reabre.
- Detecção genérica de transferências entre contas do casal como regra de
  orçamento completa — `008` (pode consumir depois o modelo desta feature;
  aqui só se exige que a conta de investimento não distorça o envelope).
- Uma conta Actual **por holding** — rejeitado no esclarecimento 2026-12-04.
- Carga histórica massiva ou backfill pesado fora do que o agregador já
  devolve sob demanda.
- Enviar holdings a provider de IA só para “interpretar” o tipo do ativo — o
  agregador já tipa.
- Alterar o escopo da `002` para caber investimentos.

---

## Premissas

- O Meu Pluggy em uso pessoal **já** entrega os investimentos da XP; o gap é
  de consumo no Actual, não de cobertura do conector.
- Consentimento e privacidade seguem o mesmo modelo da `002` e o princípio
  VIII: dados de conta/saldo/posição **podem** transitar pelo agregador
  regulado; senha e token do banco **nunca** passam pelo nosso código.
- Locale e moeda: pt-BR / BRL.
- Volume típico: dezenas de holdings e movimentações por conexão;
  sincronização sob demanda pelo usuário, não contínua.
- Conta de investimento agregada entra **fora do orçamento** por padrão.
- Titularidade: listamos o que a conexão autorizada no agregador já devolve;
  não filtramos por CPF na primeira versão além do que a conexão já expõe.
- Categorias desconhecidas ou externas **não** são auto-aplicadas (RF-012).
- A `002` permanece a fonte de verdade do cartão; esta feature só acrescenta
  investimentos.
- Modelo de conta: **agregado por corretora** (esclarecimento 2026-12-04).
- MVP inclui **movimentações** como lançamentos (esclarecimento 2026-12-04).

---

## Impacto na Constituição

- **Princípio I — especificação antes de código**: esta spec é o ponto de
  partida; sem ela não há implementação.
- **Princípio II — compatibilidade com upstream**: a feature acrescenta
  consumo de investimentos sem reescrever o fluxo de cartão da `002`; o plano
  DEVE preferir extensão isolada do fork e listar qualquer toque inevitável em
  código do upstream.
- **Princípio V — orçamento da VM**: listagem, sync de saldo agregado e
  movimentações sob demanda; o plano DEVE confirmar que não introduz
  dependência pesada nem trabalho de lote na máquina de produção.
- **Princípio VI — pt-BR e BRL**: textos de UI e valores em reais.
- **Princípio VII — teste para lógica custom**: toda lógica própria de
  listagem, vínculo, saldo agregado e importação de movimentações DEVE ter
  teste antes da implementação.
- **Princípio VIII — privacidade explícita**: reutiliza o enquadramento de
  agregador Open Finance já emendado para a `002` (RF-007, RF-010, CS-007).
- **Princípio III — determinístico antes de IA**: não se aplica classificação
  aqui; RF-012 evita importar categoria externa como verdade automática.

---

## Relação com o backlog

| Item                           | Relação                                                                 |
| ------------------------------ | ----------------------------------------------------------------------- |
| `002` sync cartão              | Irmã; investimentos eram fora de escopo lá — **não** mesclar            |
| `003` / AF-4 categorias Pluggy | **Fora desta spec**; feature seguinte                                   |
| `008` aportes / transferências | Consumidora futura; esta feature já traz conta agregada e movimentações |
| Produto `000`                  | Patrimônio visível; não substitui o ataque ao atrito de despesa         |

---

## Esclarecimentos

### Sessão 2026-12-04

- **P**: Cada holding (CDB, fundo, ação) vira uma conta no Actual, ou prefere
  uma conta agregada por corretora (ex.: “XP Investimentos”) com o saldo
  total dos investimentos?
  **R**: Conta agregada por corretora (“XP Investimentos”) com o saldo total
  dos investimentos.

- **P**: Na primeira entrega, basta listagem + vínculo + saldo, ou o MVP também
  importa movimentações de investimento (aportes, resgates, juros etc.) como
  lançamentos no Actual?
  **R**: Também importar movimentações no MVP (aportes, resgates, juros etc.
  como lançamentos).
