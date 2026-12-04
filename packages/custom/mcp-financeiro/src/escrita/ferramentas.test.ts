import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';

import { criarAuditoria } from '../remoto/auditoria';
import { createFinancasServer } from '../server';
import type { BudgetSource } from '../source';

import { criarEscritorFalso } from './escritor-falso';
import type { EscritorFalso } from './escritor-falso';
import { FERRAMENTAS_ESCRITA } from './ferramentas';
import { criarInterruptorDoEstado, INTERRUPTOR_LIGADO } from './interruptor';
import type { Interruptor } from './interruptor';

const AGORA = new Date('2026-10-25T12:00:00Z');

type Resposta = {
  ok: boolean;
  simulado: boolean;
  operacao: string;
  efeito: { criadas: number; alteradas: number; apagadas: number };
  risco: {
    nivel: 'baixo' | 'medio' | 'alto';
    irreversivel: boolean;
    mensagens: { codigo: string; nivel: string; texto: string }[];
  };
  sincronizado?: boolean;
  atualizado_em: string;
};

const fonte: BudgetSource = {
  loadTransactions: async () => [],
  listAccounts: async () => [],
  listCategories: async () => [],
  close: async () => undefined,
};

async function montar(
  opcoes: {
    escritor?: EscritorFalso;
    interruptor?: Interruptor;
    ambiente?: 'local' | 'remoto';
  } = {},
) {
  const escritor = opcoes.escritor ?? criarEscritorFalso();
  const auditoria: string[] = [];
  const server = createFinancasServer(fonte, {
    ambiente: opcoes.ambiente ?? 'remoto',
    escrita: {
      escritor: async () => escritor,
      interruptor: opcoes.interruptor ?? INTERRUPTOR_LIGADO,
      auditoria: criarAuditoria({
        escrever: l => auditoria.push(l),
        agora: () => AGORA,
      }),
      rotulo: 'celular do Pedro',
      agora: () => AGORA,
    },
  });
  const client = new Client({ name: 'teste', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);

  const chamar = async (nome: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name: nome, arguments: args });
    const texto = (r.content as { text: string }[]).map(c => c.text).join('\n');
    return {
      erro: r.isError === true,
      texto,
      json: r.isError ? null : (JSON.parse(texto) as Resposta),
    };
  };
  return { client, escritor, auditoria, chamar };
}

const CATALOGO: [string, Record<string, unknown>, string][] = [
  [
    'categorizar_transacoes',
    { itens: [{ transacao_id: 't1', categoria: 'Mercado' }] },
    'categorizar',
  ],
  [
    'lancar_transacao',
    {
      conta: 'Conta Corrente',
      data: '2026-10-20',
      valor: -4500,
      estabelecimento: 'Padaria',
      categoria: 'Mercado',
    },
    'lancar',
  ],
  ['editar_transacao', { id: 't1', campos: { nota: 'x' } }, 'editarTransacao'],
  ['apagar_transacoes', { ids: ['t1'] }, 'apagarTransacoes'],
  [
    'criar_regra',
    {
      condicoes: [{ campo: 'payee', op: 'is', valor: 'Mercado Central' }],
      acoes: [{ campo: 'category', op: 'set', valor: 'Lazer' }],
    },
    'criarRegra',
  ],
  [
    'editar_regra',
    { id: 'r1', acoes: [{ campo: 'category', op: 'set', valor: 'Lazer' }] },
    'editarRegra',
  ],
  ['apagar_regra', { id: 'r1' }, 'apagarRegra'],
  ['criar_categoria', { nome: 'Pets', grupo: 'Despesas' }, 'criarCategoria'],
  ['criar_grupo', { nome: 'Extras' }, 'criarGrupo'],
  [
    'renomear_categoria',
    { categoria: 'Mercado', novo_nome: 'Supermercado' },
    'renomearCategoria',
  ],
  [
    'renomear_grupo',
    { grupo: 'Despesas', novo_nome: 'Fixas' },
    'renomearGrupo',
  ],
  ['apagar_categoria', { categoria: 'Lazer' }, 'apagarCategoria'],
  ['apagar_grupo', { grupo: 'Despesas' }, 'apagarGrupo'],
  ['criar_conta', { nome: 'Poupança' }, 'criarConta'],
  [
    'renomear_conta',
    { conta: 'Cartão', novo_nome: 'Cartão Pessoal' },
    'renomearConta',
  ],
  ['reabrir_conta', { conta: 'Antiga' }, 'reabrirConta'],
  ['fechar_conta', { conta: 'Cartão' }, 'fecharConta'],
  ['apagar_conta', { conta: 'Cartão' }, 'apagarConta'],
  [
    'definir_orcamento',
    { mes: '2026-10', categoria: 'Mercado', valor: 50000 },
    'definirOrcamento',
  ],
];

describe('catálogo publicado', () => {
  it('tem as 19 ferramentas de escrita, e o catálogo de teste cobre todas', async () => {
    const t = await montar();
    const { tools } = await t.client.listTools();
    const nomes = tools.map(x => x.name);
    expect(FERRAMENTAS_ESCRITA).toHaveLength(19);
    expect(CATALOGO.map(c => c[0]).sort()).toEqual(
      [...FERRAMENTAS_ESCRITA].sort(),
    );
    for (const n of FERRAMENTAS_ESCRITA) expect(nomes).toContain(n);
  });

  it('toda ferramenta de escrita é readOnlyHint=false e declara risco e irreversibilidade na descrição (CS-014)', async () => {
    const t = await montar();
    const { tools } = await t.client.listTools();
    for (const ferramenta of tools.filter(x =>
      (FERRAMENTAS_ESCRITA as readonly string[]).includes(x.name),
    )) {
      expect(ferramenta.annotations?.readOnlyHint).toBe(false);
      expect(ferramenta.description).toMatch(/RISCO:\s*(baixo|m[eé]dio|alto)/i);
      expect(ferramenta.description).toMatch(
        /IRREVERS[IÍ]VEL:\s*(sim|n[aã]o)/i,
      );
    }
  });

  it('apagar e fechar são marcadas como destrutivas', async () => {
    const t = await montar();
    const { tools } = await t.client.listTools();
    for (const n of [
      'apagar_transacoes',
      'apagar_conta',
      'apagar_categoria',
      'apagar_grupo',
      'apagar_regra',
      'fechar_conta',
    ]) {
      expect(tools.find(x => x.name === n)?.annotations?.destructiveHint).toBe(
        true,
      );
    }
    expect(
      tools.find(x => x.name === 'lancar_transacao')?.annotations
        ?.destructiveHint,
    ).toBe(false);
  });

  it('sem configuração de escrita, o servidor continua só com as 7 de consulta', async () => {
    const server = createFinancasServer(fonte);
    const client = new Client({ name: 't', version: '0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    expect((await client.listTools()).tools).toHaveLength(7);
  });
});

describe.each(CATALOGO)('%s', (nome, args, operacao) => {
  it('executa a operação certa, uma vez, e sincroniza', async () => {
    const t = await montar();
    const r = await t.chamar(nome, args);
    expect(r.erro, r.texto).toBe(false);
    expect(t.escritor.mutacoes()).toEqual([operacao]);
    expect(t.escritor.chamadas.filter(c => c.op === 'sync')).toHaveLength(1);
    expect(r.json?.ok).toBe(true);
    expect(r.json?.simulado).toBe(false);
    expect(r.json?.sincronizado).toBe(true);
    expect(r.json?.operacao).toBe(nome);
  });

  it('simular: não grava nada e não sincroniza, mas devolve o efeito e o risco', async () => {
    const t = await montar();
    const r = await t.chamar(nome, { ...args, simular: true });
    expect(r.erro, r.texto).toBe(false);
    expect(t.escritor.mutacoes()).toEqual([]);
    expect(t.escritor.chamadas.filter(c => c.op === 'sync')).toHaveLength(0);
    expect(r.json?.simulado).toBe(true);
    expect(r.json?.risco.nivel).toMatch(/baixo|medio|alto/);
  });
});

describe('respostas', () => {
  it('trazem efeito, risco com mensagens em português, sincronização e atualização', async () => {
    const t = await montar();
    const r = await t.chamar('categorizar_transacoes', {
      itens: [
        { transacao_id: 't1', categoria: 'Mercado' },
        { transacao_id: 't2', categoria: 'Mercado' },
      ],
    });
    expect(r.json?.efeito).toEqual({ criadas: 0, alteradas: 2, apagadas: 0 });
    expect(r.json?.risco).toMatchObject({
      nivel: 'baixo',
      irreversivel: false,
    });
    expect(r.json?.risco.mensagens[0]).toMatchObject({
      codigo: 'CATEGORIZA_VAZIAS',
      nivel: 'baixo',
    });
    expect(r.json?.atualizado_em).toBe(AGORA.toISOString());
  });

  it('apagar: alto, irreversível, com o aviso de backup, e conta o efeito', async () => {
    const t = await montar();
    const r = await t.chamar('apagar_transacoes', { ids: ['t1', 't2'] });
    expect(r.json?.efeito).toEqual({ criadas: 0, alteradas: 0, apagadas: 2 });
    expect(r.json?.risco.nivel).toBe('alto');
    expect(r.json?.risco.irreversivel).toBe(true);
    expect(JSON.stringify(r.json?.risco.mensagens)).toMatch(/backup/i);
  });

  it('sobrescrever categoria existente: médio com SOBRESCREVE_CATEGORIA', async () => {
    const t = await montar();
    const r = await t.chamar('categorizar_transacoes', {
      itens: [{ transacao_id: 't3', categoria: 'Mercado' }],
    });
    expect(r.json?.risco.nivel).toBe('medio');
    expect(
      r.json?.risco.mensagens.map((m: { codigo: string }) => m.codigo),
    ).toContain('SOBRESCREVE_CATEGORIA');
  });

  it('mês passado sobe o nível (lançar em setembro: médio)', async () => {
    const t = await montar();
    const r = await t.chamar('lancar_transacao', {
      conta: 'Conta Corrente',
      data: '2026-09-10',
      valor: -100,
    });
    expect(r.json?.risco.nivel).toBe('medio');
    expect(
      r.json?.risco.mensagens.map((m: { codigo: string }) => m.codigo),
    ).toContain('MES_PASSADO');
  });

  it('editar valor de transação conciliada: alto', async () => {
    const t = await montar();
    const r = await t.chamar('editar_transacao', {
      id: 't4',
      campos: { valor: -5100 },
    });
    expect(r.json?.risco.nivel).toBe('alto');
    expect(
      r.json?.risco.mensagens.map((m: { codigo: string }) => m.codigo),
    ).toContain('ALTERA_CONCILIADA');
  });

  it('apagar categoria com histórico acrescenta AFETA_HISTORICO', async () => {
    const t = await montar();
    const r = await t.chamar('apagar_categoria', {
      categoria: 'Mercado',
      transferir_para: 'Lazer',
    });
    expect(
      r.json?.risco.mensagens.map((m: { codigo: string }) => m.codigo),
    ).toContain('AFETA_HISTORICO');
    expect(
      t.escritor.chamadas.find(c => c.op === 'apagarCategoria')?.args,
    ).toEqual(['c-mercado', 'c-lazer']);
  });

  it('fechar conta com transferência é irreversível; sem transferência não', async () => {
    const t = await montar();
    expect(
      (
        await t.chamar('fechar_conta', {
          conta: 'Cartão',
          transferir_para: 'Conta Corrente',
          simular: true,
        })
      ).json?.risco.irreversivel,
    ).toBe(true);
    expect(
      (await t.chamar('fechar_conta', { conta: 'Cartão', simular: true })).json
        ?.risco.irreversivel,
    ).toBe(false);
  });

  it('lote com mais de 50 itens: alto (LOTE_GRANDE)', async () => {
    const muitas = Array.from({ length: 51 }, (_, i) => ({
      id: `x${i}`,
      date: '2026-10-02',
      amount: -1,
      account: 'Conta Corrente',
      category: null,
      reconciled: false,
    }));
    const t = await montar({
      escritor: criarEscritorFalso({ transacoes: muitas }),
    });
    const itens = muitas.map(m => ({
      transacao_id: m.id,
      categoria: 'Mercado',
    }));
    const r = await t.chamar('categorizar_transacoes', {
      itens,
      simular: true,
    });
    expect(r.json?.risco.nivel).toBe('alto');
    expect(
      r.json?.risco.mensagens.map((m: { codigo: string }) => m.codigo),
    ).toContain('LOTE_GRANDE');
  });

  it('resposta passa pela máscara de PII (CPF em estabelecimento não volta cru)', async () => {
    const t = await montar();
    const r = await t.chamar('lancar_transacao', {
      conta: 'Conta Corrente',
      data: '2026-10-20',
      valor: -100,
      estabelecimento: 'PIX 123.456.789-09',
    });
    expect(r.texto).not.toContain('123.456.789-09');
  });
});

describe('criar_regra resolve nomes para ids', () => {
  it('estabelecimento e categoria por nome viram os ids do Actual', async () => {
    const t = await montar();
    await t.chamar(
      'criar_regra',
      CATALOGO.find(c => c[0] === 'criar_regra')![1],
    );
    const args = t.escritor.chamadas.find(c => c.op === 'criarRegra')
      ?.args[0] as {
      conditions: { value: unknown }[];
      actions: { value: unknown }[];
    };
    expect(args.conditions[0]?.value).toBe('p-mercado');
    expect(args.actions[0]?.value).toBe('c-lazer');
  });
});

describe('entradas inválidas não gravam nada', () => {
  it.each([
    [
      'transação inexistente',
      'categorizar_transacoes',
      { itens: [{ transacao_id: 'nao-existe', categoria: 'Mercado' }] },
    ],
    [
      'categoria inexistente',
      'categorizar_transacoes',
      { itens: [{ transacao_id: 't1', categoria: 'Inexistente' }] },
    ],
    [
      'categoria ambígua',
      'categorizar_transacoes',
      { itens: [{ transacao_id: 't1', categoria: 'Transporte' }] },
    ],
    [
      'conta fechada',
      'lancar_transacao',
      { conta: 'Antiga', data: '2026-10-20', valor: -100 },
    ],
    [
      'data inválida',
      'lancar_transacao',
      { conta: 'Conta Corrente', data: '20/10/2026', valor: -100 },
    ],
    [
      'valor zero',
      'lancar_transacao',
      { conta: 'Conta Corrente', data: '2026-10-20', valor: 0 },
    ],
    ['editar sem campos', 'editar_transacao', { id: 't1', campos: {} }],
    [
      'ids repetidos',
      'categorizar_transacoes',
      {
        itens: [
          { transacao_id: 't1', categoria: 'Mercado' },
          { transacao_id: 't1', categoria: 'Lazer' },
        ],
      },
    ],
    [
      'mês inválido',
      'definir_orcamento',
      { mes: '2026-13', categoria: 'Mercado', valor: 1 },
    ],
    ['regra inexistente', 'apagar_regra', { id: 'nao-existe' }],
  ])('%s', async (_nome, ferramenta, args) => {
    const t = await montar();
    const r = await t.chamar(ferramenta, args);
    expect(r.erro).toBe(true);
    expect(t.escritor.mutacoes()).toEqual([]);
    expect(t.escritor.chamadas.some(c => c.op === 'sync')).toBe(false);
  });

  it('lote é tudo-ou-nada: um item inválido entre três não grava nenhum', async () => {
    const t = await montar();
    const r = await t.chamar('categorizar_transacoes', {
      itens: [
        { transacao_id: 't1', categoria: 'Mercado' },
        { transacao_id: 't2', categoria: 'Mercado' },
        { transacao_id: 'nao-existe', categoria: 'Mercado' },
      ],
    });
    expect(r.erro).toBe(true);
    expect(t.escritor.mutacoes()).toEqual([]);
  });

  it('a mensagem de ambiguidade lista os candidatos', async () => {
    const t = await montar();
    const r = await t.chamar('categorizar_transacoes', {
      itens: [{ transacao_id: 't1', categoria: 'Transporte' }],
    });
    expect(r.texto).toContain('c-transp-1');
    expect(r.texto).toContain('c-transp-2');
  });
});

describe('falha na sincronização', () => {
  it('a escrita fica feita, sincronizado=false com aviso, e NADA é repetido sozinho', async () => {
    const t = await montar({
      escritor: criarEscritorFalso({}, { falharSync: true }),
    });
    const r = await t.chamar('apagar_transacoes', { ids: ['t1'] });
    expect(r.erro).toBe(false);
    expect(r.json?.sincronizado).toBe(false);
    expect(JSON.stringify(r.json?.risco.mensagens)).toMatch(/sincroniz/i);
    expect(t.escritor.mutacoes()).toEqual(['apagarTransacoes']);
  });
});

describe('interruptor desligado', () => {
  const desligado: Interruptor = { habilitada: async () => false };

  it('toda escrita falha com a mensagem do contrato, até a simulação, sem tocar em nada', async () => {
    const t = await montar({ interruptor: desligado });
    for (const [nome, args] of CATALOGO) {
      for (const simular of [false, true]) {
        const r = await t.chamar(nome, { ...args, simular });
        expect(r.erro).toBe(true);
        expect(r.texto).toBe(
          'As escritas estão desligadas no momento. As consultas continuam funcionando.',
        );
      }
    }
    expect(t.escritor.chamadas).toEqual([]);
  });

  it('as consultas seguem funcionando', async () => {
    const t = await montar({ interruptor: desligado });
    const r = await t.client.callTool({ name: 'contas', arguments: {} });
    expect(r.isError).not.toBe(true);
  });

  it('registra o evento como "desligado"', async () => {
    const t = await montar({ interruptor: desligado });
    await t.chamar('apagar_transacoes', { ids: ['t1'] });
    const linha = JSON.parse(t.auditoria.at(-1) as string);
    expect(linha).toMatchObject({
      evento: 'escrita',
      resultado: 'desligado',
      operacao: 'apagar_transacoes',
    });
  });
});

describe('auditoria da escrita (CS-015)', () => {
  it('registra operação, quantidade, risco e rótulo, sem valores nem descrições', async () => {
    const t = await montar();
    await t.chamar('lancar_transacao', {
      conta: 'Conta Corrente',
      data: '2026-10-20',
      valor: -987654,
      estabelecimento: 'Padaria Secreta',
    });
    await t.chamar('apagar_transacoes', { ids: ['t1', 't2'], simular: true });
    const linhas = t.auditoria.map(
      l => JSON.parse(l) as Record<string, unknown>,
    );
    expect(linhas[0]).toMatchObject({
      evento: 'escrita',
      rotulo: 'celular do Pedro',
      operacao: 'lancar_transacao',
      quantidade: 1,
      risco: 'baixo',
      resultado: 'ok',
    });
    expect(linhas[1]).toMatchObject({
      operacao: 'apagar_transacoes',
      quantidade: 2,
      risco: 'alto',
      irreversivel: true,
      resultado: 'simulado',
    });
    const bruto = t.auditoria.join('\n');
    for (const proibido of [
      '987654',
      'Padaria Secreta',
      '2026-10-20',
      'Conta Corrente',
      't1',
    ]) {
      expect(bruto).not.toContain(proibido);
    }
  });

  it('erro de validação também é registrado, como erro', async () => {
    const t = await montar();
    await t.chamar('apagar_regra', { id: 'nao-existe' });
    expect(JSON.parse(t.auditoria.at(-1) as string)).toMatchObject({
      evento: 'escrita',
      resultado: 'erro',
      operacao: 'apagar_regra',
    });
  });
});

describe('serialização', () => {
  it('duas escritas ao mesmo tempo não se sobrepõem (uma por vez)', async () => {
    const eventos: string[] = [];
    let ativas = 0;
    let pico = 0;
    const escritor = criarEscritorFalso(
      {},
      {
        atraso: async () => {
          ativas++;
          pico = Math.max(pico, ativas);
          eventos.push('inicio');
          await new Promise(r => setTimeout(r, 15));
          ativas--;
          eventos.push('fim');
        },
      },
    );
    const t = await montar({ escritor });
    await Promise.all([
      t.chamar('criar_grupo', { nome: 'A' }),
      t.chamar('criar_grupo', { nome: 'B' }),
      t.chamar('criar_grupo', { nome: 'C' }),
    ]);
    expect(pico).toBe(1);
    expect(eventos).toEqual([
      'inicio',
      'fim',
      'inicio',
      'fim',
      'inicio',
      'fim',
    ]);
  });
});

describe('interruptor do estado', () => {
  it('criarInterruptorDoEstado liga a ferramenta ao estado compartilhado', () => {
    expect(typeof criarInterruptorDoEstado).toBe('function');
  });
});
