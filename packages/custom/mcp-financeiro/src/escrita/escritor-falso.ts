// Escritor falso para os testes (spec 010, história 4): guarda dados em memória e
// REGISTRA toda operação que altera algo. Os testes de "simular não grava",
// "consulta não escreve" e "lote é tudo-ou-nada" contam essas chamadas.

import { InputError } from '../erros.ts';

import { resolverEmLista } from './escritor.ts';
import type {
  Escritor,
  Referencia,
  RegraEntrada,
  TransacaoInfo,
} from './escritor.ts';

type Dados = {
  categorias: Referencia[];
  contas: Referencia[];
  grupos: Referencia[];
  estabelecimentos: Referencia[];
  transacoes: TransacaoInfo[];
  regras: (RegraEntrada & { id: string })[];
  contasComTransacoes: string[];
  categoriasComTransacoes: string[];
};

export const DADOS_PADRAO: Dados = {
  categorias: [
    { id: 'c-mercado', nome: 'Mercado' },
    { id: 'c-lazer', nome: 'Lazer' },
    { id: 'c-transp-1', nome: 'Transporte' },
    { id: 'c-transp-2', nome: 'Transporte' },
  ],
  contas: [
    { id: 'a-cc', nome: 'Conta Corrente' },
    { id: 'a-cartao', nome: 'Cartão' },
    { id: 'a-antiga', nome: 'Antiga', fechada: true },
  ],
  grupos: [{ id: 'g-desp', nome: 'Despesas' }],
  estabelecimentos: [{ id: 'p-mercado', nome: 'Mercado Central' }],
  transacoes: [
    {
      id: 't1',
      date: '2026-10-05',
      amount: -3500,
      account: 'Conta Corrente',
      category: null,
      reconciled: false,
    },
    {
      id: 't2',
      date: '2026-10-06',
      amount: -1200,
      account: 'Conta Corrente',
      category: null,
      reconciled: false,
    },
    {
      id: 't3',
      date: '2026-10-07',
      amount: -900,
      account: 'Cartão',
      category: 'Lazer',
      reconciled: false,
    },
    {
      id: 't4',
      date: '2026-09-15',
      amount: -5000,
      account: 'Conta Corrente',
      category: null,
      reconciled: true,
    },
  ],
  regras: [
    {
      id: 'r1',
      stage: null,
      conditionsOp: 'and',
      conditions: [{ field: 'payee', op: 'is', value: 'p-mercado' }],
      actions: [{ field: 'category', op: 'set', value: 'c-mercado' }],
    },
  ],
  contasComTransacoes: ['a-cc'],
  categoriasComTransacoes: ['c-mercado'],
};

export type EscritorFalso = Escritor & {
  chamadas: { op: string; args: unknown[] }[];
  /** Só as operações que alteram o orçamento (inclui `sync`? não). */
  mutacoes(): string[];
};

const LEITURAS = new Set([
  'resolver',
  'buscarTransacoes',
  'temTransacoes',
  'buscarRegra',
  'sync',
]);

export function criarEscritorFalso(
  sobrepor: Partial<Dados> = {},
  opcoes: { atraso?: () => Promise<void>; falharSync?: boolean } = {},
): EscritorFalso {
  const dados = { ...DADOS_PADRAO, ...sobrepor };
  const chamadas: { op: string; args: unknown[] }[] = [];

  const registra =
    <A extends unknown[], R>(op: string, retorno: R) =>
    async (...args: A): Promise<R> => {
      chamadas.push({ op, args });
      await opcoes.atraso?.();
      return retorno;
    };

  const lista = (tipo: 'categoria' | 'conta' | 'grupo' | 'estabelecimento') =>
    ({
      categoria: dados.categorias,
      conta: dados.contas,
      grupo: dados.grupos,
      estabelecimento: dados.estabelecimentos,
    })[tipo];

  return {
    chamadas,
    mutacoes: () => chamadas.filter(c => !LEITURAS.has(c.op)).map(c => c.op),

    async resolver(tipo, referencia) {
      chamadas.push({ op: 'resolver', args: [tipo, referencia] });
      return resolverEmLista(tipo, referencia, lista(tipo));
    },
    async buscarTransacoes(ids) {
      chamadas.push({ op: 'buscarTransacoes', args: [ids] });
      return dados.transacoes.filter(t => ids.includes(t.id));
    },
    async temTransacoes(tipo, id) {
      chamadas.push({ op: 'temTransacoes', args: [tipo, id] });
      return (
        tipo === 'conta'
          ? dados.contasComTransacoes
          : dados.categoriasComTransacoes
      ).includes(id);
    },
    async buscarRegra(id) {
      chamadas.push({ op: 'buscarRegra', args: [id] });
      return dados.regras.find(r => r.id === id) ?? null;
    },
    async sync() {
      chamadas.push({ op: 'sync', args: [] });
      if (opcoes.falharSync) {
        throw new InputError('sync falhou');
      }
    },

    categorizar: registra('categorizar', undefined),
    lancar: registra('lancar', 'nova-transacao'),
    editarTransacao: registra('editarTransacao', undefined),
    apagarTransacoes: registra('apagarTransacoes', undefined),
    criarRegra: registra('criarRegra', 'nova-regra'),
    editarRegra: registra('editarRegra', undefined),
    apagarRegra: registra('apagarRegra', undefined),
    criarCategoria: registra('criarCategoria', 'nova-categoria'),
    renomearCategoria: registra('renomearCategoria', undefined),
    apagarCategoria: registra('apagarCategoria', undefined),
    criarGrupo: registra('criarGrupo', 'novo-grupo'),
    renomearGrupo: registra('renomearGrupo', undefined),
    apagarGrupo: registra('apagarGrupo', undefined),
    criarConta: registra('criarConta', 'nova-conta'),
    renomearConta: registra('renomearConta', undefined),
    reabrirConta: registra('reabrirConta', undefined),
    fecharConta: registra('fecharConta', undefined),
    apagarConta: registra('apagarConta', undefined),
    definirOrcamento: registra('definirOrcamento', undefined),
  };
}
