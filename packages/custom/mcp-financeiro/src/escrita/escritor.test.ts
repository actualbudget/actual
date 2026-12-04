import { describe, expect, it } from 'vitest';

import { InputError } from '../erros';

import { criarEscritorActual, resolverEmLista } from './escritor';
import type { ApiEscrita, Consultas } from './escritor';

const categorias = [
  { id: 'c1', nome: 'Mercado' },
  { id: 'c2', nome: 'Lazer' },
  { id: 'c3', nome: 'Lazer Extra' },
  { id: 'c4', nome: 'Transporte' },
  { id: 'c5', nome: 'Transporte' },
];

describe('resolverEmLista', () => {
  it('aceita o id, o nome exato (sem diferenciar maiúsculas) e um trecho único', () => {
    expect(resolverEmLista('categoria', 'c1', categorias).id).toBe('c1');
    expect(resolverEmLista('categoria', 'MERCADO', categorias).id).toBe('c1');
    expect(resolverEmLista('categoria', 'merc', categorias).id).toBe('c1');
  });

  it('nome exato vence trecho (Lazer não é ambíguo com Lazer Extra)', () => {
    expect(resolverEmLista('categoria', 'lazer', categorias).id).toBe('c2');
  });

  it('ambíguo: erro listando os candidatos com id, sem escolher por conta própria', () => {
    expect(() =>
      resolverEmLista('categoria', 'Transporte', categorias),
    ).toThrow(InputError);
    try {
      resolverEmLista('categoria', 'Transporte', categorias);
    } catch (e) {
      expect((e as Error).message).toContain('c4');
      expect((e as Error).message).toContain('c5');
    }
  });

  it('inexistente: erro claro', () => {
    expect(() => resolverEmLista('conta', 'Poupança', [])).toThrow(
      /conta.*Poupança/,
    );
  });
});

function montar(sobrepor: Partial<ApiEscrita> = {}) {
  const chamadas: { fn: string; args: unknown[] }[] = [];
  const reg =
    <T = undefined>(fn: string, retorno?: T) =>
    async (...args: never[]): Promise<T> => {
      chamadas.push({ fn, args });
      return retorno as T;
    };
  const api: ApiEscrita = {
    getCategories: async () =>
      categorias.map(c => ({ id: c.id, name: c.nome })),
    getCategoryGroups: async () => [{ id: 'g1', name: 'Despesas' }],
    getAccounts: async () => [
      { id: 'a1', name: 'Conta Corrente', closed: false },
      { id: 'a2', name: 'Antiga', closed: true },
    ],
    getPayees: async () => [{ id: 'p1', name: 'Mercado Central' }],
    getRules: async () => [
      {
        id: 'r1',
        stage: null,
        conditionsOp: 'and',
        conditions: [{ field: 'payee', op: 'is', value: 'p1' }],
        actions: [{ field: 'category', op: 'set', value: 'c1' }],
      },
    ],
    addTransactions: reg('addTransactions', 'ok'),
    updateTransaction: reg('updateTransaction'),
    deleteTransaction: reg('deleteTransaction'),
    createRule: reg('createRule', { id: 'r9' }),
    updateRule: reg('updateRule'),
    deleteRule: reg('deleteRule', true),
    createCategory: reg('createCategory', 'novo-cat'),
    updateCategory: reg('updateCategory'),
    deleteCategory: reg('deleteCategory'),
    createCategoryGroup: reg('createCategoryGroup', 'novo-grupo'),
    updateCategoryGroup: reg('updateCategoryGroup'),
    deleteCategoryGroup: reg('deleteCategoryGroup'),
    createAccount: reg('createAccount', 'nova-conta'),
    updateAccount: reg('updateAccount'),
    closeAccount: reg('closeAccount'),
    reopenAccount: reg('reopenAccount'),
    deleteAccount: reg('deleteAccount'),
    setBudgetAmount: reg('setBudgetAmount'),
    sync: reg('sync'),
    ...sobrepor,
  };
  const consultas: Consultas = {
    buscarTransacoes: async ids =>
      ids.map(id => ({
        id,
        date: '2026-10-01',
        amount: -100,
        account: 'Conta Corrente',
        category: null,
        reconciled: false,
      })),
    temTransacoes: async () => true,
  };
  return { escritor: criarEscritorActual(api, consultas), chamadas };
}

describe('criarEscritorActual', () => {
  it('resolve nomes pelas listas do Actual (categoria, conta, grupo, estabelecimento)', async () => {
    const { escritor } = montar();
    expect((await escritor.resolver('categoria', 'mercado')).id).toBe('c1');
    expect((await escritor.resolver('conta', 'conta corrente')).id).toBe('a1');
    expect((await escritor.resolver('conta', 'antiga')).fechada).toBe(true);
    expect((await escritor.resolver('grupo', 'Despesas')).id).toBe('g1');
    expect(
      (await escritor.resolver('estabelecimento', 'Mercado Central')).id,
    ).toBe('p1');
  });

  it('categorizar chama updateTransaction uma vez por transação', async () => {
    const { escritor, chamadas } = montar();
    await escritor.categorizar([
      { id: 't1', categoriaId: 'c1' },
      { id: 't2', categoriaId: 'c2' },
    ]);
    expect(chamadas.map(c => c.fn)).toEqual([
      'updateTransaction',
      'updateTransaction',
    ]);
    expect(chamadas[0]?.args).toEqual(['t1', { category: 'c1' }]);
  });

  it('lançar usa addTransactions e aprende a categoria (realimenta as regras)', async () => {
    const { escritor, chamadas } = montar();
    await escritor.lancar({
      contaId: 'a1',
      data: '2026-10-20',
      valor: -4500,
      estabelecimento: 'Padaria',
      categoriaId: 'c1',
      nota: 'pão',
    });
    expect(chamadas[0]?.fn).toBe('addTransactions');
    expect(chamadas[0]?.args[0]).toBe('a1');
    expect(chamadas[0]?.args[1]).toEqual([
      {
        date: '2026-10-20',
        amount: -4500,
        payee_name: 'Padaria',
        category: 'c1',
        notes: 'pão',
      },
    ]);
    expect(chamadas[0]?.args[2]).toEqual({ learnCategories: true });
  });

  it('editar mapeia os campos para os nomes do Actual e ignora os ausentes', async () => {
    const { escritor, chamadas } = montar();
    await escritor.editarTransacao('t1', {
      data: '2026-10-02',
      valor: -200,
      categoriaId: 'c2',
      nota: 'x',
      contaId: 'a1',
    });
    expect(chamadas[0]?.args).toEqual([
      't1',
      {
        date: '2026-10-02',
        amount: -200,
        category: 'c2',
        notes: 'x',
        account: 'a1',
      },
    ]);
    await escritor.editarTransacao('t1', { nota: 'só nota' });
    expect(chamadas[1]?.args).toEqual(['t1', { notes: 'só nota' }]);
  });

  it('apagar transações, regras, categorias, grupos e contas chama a operação certa', async () => {
    const { escritor, chamadas } = montar();
    await escritor.apagarTransacoes(['t1', 't2']);
    await escritor.apagarRegra('r1');
    await escritor.apagarCategoria('c1', 'c2');
    await escritor.apagarGrupo('g1', 'c2');
    await escritor.apagarConta('a1');
    expect(chamadas.map(c => c.fn)).toEqual([
      'deleteTransaction',
      'deleteTransaction',
      'deleteRule',
      'deleteCategory',
      'deleteCategoryGroup',
      'deleteAccount',
    ]);
    expect(chamadas[3]?.args).toEqual(['c1', 'c2']);
  });

  it('criar e renomear categorias, grupos e contas', async () => {
    const { escritor, chamadas } = montar();
    expect(await escritor.criarCategoria({ nome: 'Pets', grupoId: 'g1' })).toBe(
      'novo-cat',
    );
    expect(await escritor.criarGrupo({ nome: 'Extras', receita: false })).toBe(
      'novo-grupo',
    );
    expect(
      await escritor.criarConta({
        nome: 'Poupança',
        saldoInicial: 10000,
        foraDoOrcamento: true,
      }),
    ).toBe('nova-conta');
    await escritor.renomearCategoria('c1', 'Supermercado');
    await escritor.renomearGrupo('g1', 'Fixas');
    await escritor.renomearConta('a1', 'Principal');
    expect(chamadas.map(c => c.fn)).toEqual([
      'createCategory',
      'createCategoryGroup',
      'createAccount',
      'updateCategory',
      'updateCategoryGroup',
      'updateAccount',
    ]);
    expect(chamadas[0]?.args).toEqual([{ name: 'Pets', group_id: 'g1' }]);
    expect(chamadas[2]?.args).toEqual([
      { name: 'Poupança', offbudget: true },
      10000,
    ]);
  });

  it('fechar (com transferência), reabrir, e definir orçamento', async () => {
    const { escritor, chamadas } = montar();
    await escritor.fecharConta('a1', 'a2');
    await escritor.reabrirConta('a2');
    await escritor.definirOrcamento('2026-10', 'c1', 50000);
    expect(chamadas.map(c => c.fn)).toEqual([
      'closeAccount',
      'reopenAccount',
      'setBudgetAmount',
    ]);
    expect(chamadas[0]?.args).toEqual(['a1', 'a2']);
    expect(chamadas[2]?.args).toEqual(['2026-10', 'c1', 50000]);
  });

  it('regras: criar, editar e consultar por id', async () => {
    const { escritor, chamadas } = montar();
    const regra = {
      stage: null,
      conditionsOp: 'and' as const,
      conditions: [{ field: 'payee', op: 'is', value: 'p1' }],
      actions: [{ field: 'category', op: 'set', value: 'c1' }],
    };
    expect(await escritor.criarRegra(regra)).toBe('r9');
    await escritor.editarRegra('r1', regra);
    expect(chamadas.map(c => c.fn)).toEqual(['createRule', 'updateRule']);
    expect((await escritor.buscarRegra('r1'))?.id).toBe('r1');
    expect(await escritor.buscarRegra('nao')).toBeNull();
  });

  it('erro de validação do Actual vira InputError sem despejar a mensagem interna', async () => {
    const { escritor } = montar({
      createRule: async () => {
        throw new Error(
          'rule-validation-failed: detalhe interno com /tmp/db.sqlite',
        );
      },
    });
    const regra = {
      stage: null,
      conditionsOp: 'and' as const,
      conditions: [],
      actions: [],
    };
    const erro = await escritor.criarRegra(regra).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(InputError);
    expect((erro as Error).message).not.toContain('/tmp');
    expect((erro as Error).message).toContain('regra');
  });

  it('sync delega ao Actual', async () => {
    const { escritor, chamadas } = montar();
    await escritor.sync();
    expect(chamadas.map(c => c.fn)).toEqual(['sync']);
  });
});
