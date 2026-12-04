// Escritor: a ÚNICA peça que altera o orçamento (spec 010, história 4). A interface
// `Escritor` é o que as ferramentas enxergam; `criarEscritorActual` a implementa
// sobre a API oficial do Actual. As consultas (BudgetSource) nunca recebem isto.

import { InputError } from '../erros.ts';

export type TipoEntidade = 'categoria' | 'conta' | 'grupo' | 'estabelecimento';

export type Referencia = { id: string; nome: string; fechada?: boolean };

export type TransacaoInfo = {
  id: string;
  date: string;
  amount: number;
  account: string;
  category: string | null;
  reconciled: boolean;
};

export type CondicaoRegra = {
  field: string;
  op: string;
  value: string | number | boolean | string[];
};

export type RegraEntrada = {
  stage: 'pre' | 'post' | null;
  conditionsOp: 'and' | 'or';
  conditions: CondicaoRegra[];
  actions: CondicaoRegra[];
};

export type CamposTransacao = {
  data?: string;
  valor?: number;
  categoriaId?: string | null;
  nota?: string;
  contaId?: string;
  estabelecimentoId?: string;
};

export type Escritor = {
  resolver(tipo: TipoEntidade, referencia: string): Promise<Referencia>;
  buscarTransacoes(ids: string[]): Promise<TransacaoInfo[]>;
  temTransacoes(tipo: 'categoria' | 'conta', id: string): Promise<boolean>;
  buscarRegra(id: string): Promise<(RegraEntrada & { id: string }) | null>;

  categorizar(itens: { id: string; categoriaId: string }[]): Promise<void>;
  lancar(a: {
    contaId: string;
    data: string;
    valor: number;
    estabelecimento?: string;
    categoriaId?: string;
    nota?: string;
  }): Promise<string>;
  editarTransacao(id: string, campos: CamposTransacao): Promise<void>;
  apagarTransacoes(ids: string[]): Promise<void>;

  criarRegra(regra: RegraEntrada): Promise<string>;
  editarRegra(id: string, regra: RegraEntrada): Promise<void>;
  apagarRegra(id: string): Promise<void>;

  criarCategoria(a: { nome: string; grupoId: string }): Promise<string>;
  renomearCategoria(id: string, nome: string): Promise<void>;
  apagarCategoria(id: string, transferirParaId?: string): Promise<void>;
  criarGrupo(a: { nome: string; receita: boolean }): Promise<string>;
  renomearGrupo(id: string, nome: string): Promise<void>;
  apagarGrupo(id: string, transferirParaId?: string): Promise<void>;

  criarConta(a: {
    nome: string;
    saldoInicial: number;
    foraDoOrcamento: boolean;
  }): Promise<string>;
  renomearConta(id: string, nome: string): Promise<void>;
  reabrirConta(id: string): Promise<void>;
  fecharConta(id: string, transferirParaId?: string): Promise<void>;
  apagarConta(id: string): Promise<void>;

  definirOrcamento(
    mes: string,
    categoriaId: string,
    valor: number,
  ): Promise<void>;
  sync(): Promise<void>;
};

// ---------------------------------------------------------------------------
// Resolução de nomes
// ---------------------------------------------------------------------------

const NOME_DO_TIPO: Record<TipoEntidade, string> = {
  categoria: 'categoria',
  conta: 'conta',
  grupo: 'grupo de categorias',
  estabelecimento: 'estabelecimento',
};

/** Aceita id, nome exato (sem diferenciar maiúsculas) ou trecho único. Ambíguo ⇒ erro com candidatos. */
export function resolverEmLista(
  tipo: TipoEntidade,
  referencia: string,
  lista: Referencia[],
): Referencia {
  const alvo = referencia.trim().toLowerCase();
  const porId = lista.find(item => item.id === referencia.trim());
  if (porId) {
    return porId;
  }
  const exatos = lista.filter(item => item.nome.toLowerCase() === alvo);
  const candidatos =
    exatos.length > 0
      ? exatos
      : lista.filter(item => item.nome.toLowerCase().includes(alvo));

  if (candidatos.length === 1) {
    return candidatos[0] as Referencia;
  }
  if (candidatos.length === 0) {
    throw new InputError(
      `Não encontrei ${NOME_DO_TIPO[tipo]} "${referencia}".`,
    );
  }
  const opcoes = candidatos.map(c => `${c.id} (${c.nome})`).join('; ');
  throw new InputError(
    `Mais de uma ${NOME_DO_TIPO[tipo]} combina com "${referencia}": ${opcoes}. Use o id.`,
  );
}

// ---------------------------------------------------------------------------
// API do Actual (parte usada) e consultas auxiliares
// ---------------------------------------------------------------------------

export type ApiEscrita = {
  getCategories(): Promise<{ id: string; name: string }[]>;
  getCategoryGroups(): Promise<{ id: string; name: string }[]>;
  getAccounts(): Promise<{ id: string; name: string; closed?: boolean }[]>;
  getPayees(): Promise<{ id: string; name: string }[]>;
  getRules(): Promise<
    {
      id: string;
      stage: 'pre' | 'post' | null;
      conditionsOp: 'and' | 'or';
      conditions: CondicaoRegra[];
      actions: CondicaoRegra[];
    }[]
  >;
  addTransactions(
    accountId: string,
    transactions: Record<string, unknown>[],
    opcoes?: { learnCategories?: boolean },
  ): Promise<unknown>;
  updateTransaction(
    id: string,
    campos: Record<string, unknown>,
  ): Promise<unknown>;
  deleteTransaction(id: string): Promise<unknown>;
  createRule(regra: Record<string, unknown>): Promise<{ id: string }>;
  updateRule(regra: Record<string, unknown>): Promise<unknown>;
  deleteRule(id: string): Promise<unknown>;
  createCategory(c: { name: string; group_id: string }): Promise<string>;
  updateCategory(id: string, campos: { name: string }): Promise<unknown>;
  deleteCategory(id: string, transferirParaId?: string): Promise<unknown>;
  createCategoryGroup(g: { name: string; is_income: boolean }): Promise<string>;
  updateCategoryGroup(id: string, campos: { name: string }): Promise<unknown>;
  deleteCategoryGroup(id: string, transferirParaId?: string): Promise<unknown>;
  createAccount(
    a: { name: string; offbudget: boolean },
    saldoInicial: number,
  ): Promise<string>;
  updateAccount(id: string, campos: { name: string }): Promise<unknown>;
  closeAccount(id: string, transferirParaId?: string): Promise<unknown>;
  reopenAccount(id: string): Promise<unknown>;
  deleteAccount(id: string): Promise<unknown>;
  setBudgetAmount(
    mes: string,
    categoriaId: string,
    valor: number,
  ): Promise<unknown>;
  sync(): Promise<unknown>;
};

export type Consultas = {
  buscarTransacoes(ids: string[]): Promise<TransacaoInfo[]>;
  temTransacoes(tipo: 'categoria' | 'conta', id: string): Promise<boolean>;
};

/** Erros do Actual são de terceiros: a mensagem interna não vai ao usuário. */
async function protegido<T>(o: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (erro) {
    if (erro instanceof InputError) {
      throw erro;
    }
    throw new InputError(
      `O Actual recusou ${o}. Confira os dados e tente de novo.`,
    );
  }
}

export function criarEscritorActual(
  api: ApiEscrita,
  consultas: Consultas,
): Escritor {
  const listas = async (tipo: TipoEntidade): Promise<Referencia[]> => {
    switch (tipo) {
      case 'categoria':
        return (await api.getCategories()).map(c => ({
          id: c.id,
          nome: c.name,
        }));
      case 'grupo':
        return (await api.getCategoryGroups()).map(g => ({
          id: g.id,
          nome: g.name,
        }));
      case 'conta':
        return (await api.getAccounts()).map(a => ({
          id: a.id,
          nome: a.name,
          fechada: a.closed === true,
        }));
      case 'estabelecimento':
        return (await api.getPayees()).map(p => ({ id: p.id, nome: p.name }));
      default:
        throw new InputError('Tipo de referência desconhecido.');
    }
  };

  const regraParaApi = (regra: RegraEntrada) => ({
    stage: regra.stage,
    conditionsOp: regra.conditionsOp,
    conditions: regra.conditions,
    actions: regra.actions,
  });

  return {
    resolver: async (tipo, referencia) =>
      resolverEmLista(tipo, referencia, await listas(tipo)),
    buscarTransacoes: ids => consultas.buscarTransacoes(ids),
    temTransacoes: (tipo, id) => consultas.temTransacoes(tipo, id),
    async buscarRegra(id) {
      const regra = (await api.getRules()).find(r => r.id === id);
      return regra ?? null;
    },

    async categorizar(itens) {
      for (const item of itens) {
        await protegido('a categoria', () =>
          api.updateTransaction(item.id, { category: item.categoriaId }),
        );
      }
    },
    async lancar(a) {
      const transacao: Record<string, unknown> = {
        date: a.data,
        amount: a.valor,
      };
      if (a.estabelecimento !== undefined) {
        transacao.payee_name = a.estabelecimento;
      }
      if (a.categoriaId !== undefined) transacao.category = a.categoriaId;
      if (a.nota !== undefined) transacao.notes = a.nota;
      await protegido('o lançamento', () =>
        api.addTransactions(
          a.contaId,
          [transacao],
          a.categoriaId !== undefined ? { learnCategories: true } : undefined,
        ),
      );
      return 'criada';
    },
    async editarTransacao(id, campos) {
      const mapa: Record<string, unknown> = {};
      if (campos.data !== undefined) mapa.date = campos.data;
      if (campos.valor !== undefined) mapa.amount = campos.valor;
      if (campos.categoriaId !== undefined) mapa.category = campos.categoriaId;
      if (campos.nota !== undefined) mapa.notes = campos.nota;
      if (campos.contaId !== undefined) mapa.account = campos.contaId;
      if (campos.estabelecimentoId !== undefined) {
        mapa.payee = campos.estabelecimentoId;
      }
      await protegido('a edição', () => api.updateTransaction(id, mapa));
    },
    async apagarTransacoes(ids) {
      for (const id of ids) {
        await protegido('apagar a transação', () => api.deleteTransaction(id));
      }
    },

    async criarRegra(regra) {
      const criada = await protegido('a regra', () =>
        api.createRule(regraParaApi(regra)),
      );
      return criada.id;
    },
    async editarRegra(id, regra) {
      await protegido('a regra', () =>
        api.updateRule({ id, ...regraParaApi(regra) }),
      );
    },
    async apagarRegra(id) {
      await protegido('apagar a regra', () => api.deleteRule(id));
    },

    criarCategoria: a =>
      protegido('a categoria', () =>
        api.createCategory({ name: a.nome, group_id: a.grupoId }),
      ),
    async renomearCategoria(id, nome) {
      await protegido('o nome', () => api.updateCategory(id, { name: nome }));
    },
    async apagarCategoria(id, transferirParaId) {
      await protegido('apagar a categoria', () =>
        api.deleteCategory(id, transferirParaId),
      );
    },
    criarGrupo: a =>
      protegido('o grupo', () =>
        api.createCategoryGroup({ name: a.nome, is_income: a.receita }),
      ),
    async renomearGrupo(id, nome) {
      await protegido('o nome', () =>
        api.updateCategoryGroup(id, { name: nome }),
      );
    },
    async apagarGrupo(id, transferirParaId) {
      await protegido('apagar o grupo', () =>
        api.deleteCategoryGroup(id, transferirParaId),
      );
    },

    criarConta: a =>
      protegido('a conta', () =>
        api.createAccount(
          { name: a.nome, offbudget: a.foraDoOrcamento },
          a.saldoInicial,
        ),
      ),
    async renomearConta(id, nome) {
      await protegido('o nome', () => api.updateAccount(id, { name: nome }));
    },
    async reabrirConta(id) {
      await protegido('reabrir a conta', () => api.reopenAccount(id));
    },
    async fecharConta(id, transferirParaId) {
      await protegido('fechar a conta', () =>
        api.closeAccount(id, transferirParaId),
      );
    },
    async apagarConta(id) {
      await protegido('apagar a conta', () => api.deleteAccount(id));
    },

    async definirOrcamento(mes, categoriaId, valor) {
      await protegido('o orçamento', () =>
        api.setBudgetAmount(mes, categoriaId, valor),
      );
    },
    async sync() {
      await api.sync();
    },
  };
}
