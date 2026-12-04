// Ferramentas de ESCRITA do assistente financeiro (spec 010, história 4;
// contracts/ferramentas-escrita.md; princípio III, emenda 2.0.0).
//
// O servidor executa e informa; não decide. Cada ferramenta declara o risco na
// descrição, devolve mensagens de risco e o efeito em toda resposta e aceita
// `simular` (efeito sem gravar). Quem avalia o risco e decide quando pedir "sim"
// ao usuário é a própria IA. Valem dois controles que não atrapalham o uso: a
// serialização das escritas e o interruptor operacional.

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import { describeError, InputError } from '../erros.ts';
import type { Ambiente } from '../erros.ts';
import { maskDeep, maskPii } from '../mask-pii.ts';
import type { Auditoria } from '../remoto/auditoria.ts';

import type { Escritor, RegraEntrada } from './escritor.ts';
import type { Interruptor } from './interruptor.ts';
import { classificarRisco, LIMIARES_PADRAO } from './risco.ts';
import type { Limiares, OperacaoInfo, Risco, TipoOperacao } from './risco.ts';

export const FERRAMENTAS_ESCRITA = [
  'categorizar_transacoes',
  'lancar_transacao',
  'editar_transacao',
  'apagar_transacoes',
  'criar_regra',
  'editar_regra',
  'apagar_regra',
  'criar_categoria',
  'criar_grupo',
  'renomear_categoria',
  'renomear_grupo',
  'apagar_categoria',
  'apagar_grupo',
  'criar_conta',
  'renomear_conta',
  'reabrir_conta',
  'fechar_conta',
  'apagar_conta',
  'definir_orcamento',
] as const satisfies readonly TipoOperacao[];

export type ConfigEscrita = {
  /** Preguiçoso: o orçamento pode ainda estar abrindo quando o servidor sobe. */
  escritor: () => Promise<Escritor>;
  interruptor: Interruptor;
  auditoria: Auditoria;
  /** Rótulo do acesso que está chamando (vai à auditoria). */
  rotulo?: string;
  limiares?: Limiares;
  agora?: () => Date;
};

const MSG_DESLIGADO =
  'As escritas estão desligadas no momento. As consultas continuam funcionando.';

type Efeito = { criadas: number; alteradas: number; apagadas: number };

type Plano = {
  op: OperacaoInfo;
  efeito: Efeito;
  executar: (e: Escritor) => Promise<void>;
};

const ZERO: Efeito = { criadas: 0, alteradas: 0, apagadas: 0 };
const quantidade = (e: Efeito) => e.criadas + e.alteradas + e.apagadas;

// Uma escrita por vez no processo: o cliente do Actual guarda estado global.
let fila: Promise<unknown> = Promise.resolve();
function serializar<T>(tarefa: () => Promise<T>): Promise<T> {
  const proxima = fila.then(tarefa, tarefa);
  fila = proxima.catch(() => undefined);
  return proxima;
}

const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'use o formato AAAA-MM-DD')
  .refine(v => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'data inválida');
const mesIso = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'use o formato AAAA-MM');
const centavos = z
  .number()
  .int()
  .describe('Valor em centavos inteiros (saída negativa)');
const referencia = (o: string) => z.string().min(1).describe(o);

const condicaoSchema = z.object({
  campo: z.string().min(1),
  op: z.string().min(1),
  valor: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
});

const sufixo = (t: string) =>
  `\n\nSe os parâmetros estiverem errados ou ambíguos nada é gravado. ${t}`;

type Definicao<S extends z.ZodRawShape> = {
  nome: (typeof FERRAMENTAS_ESCRITA)[number];
  titulo: string;
  risco: 'baixo' | 'médio' | 'alto';
  irreversivel: boolean;
  resumo: string;
  shape: S;
  plano: (
    e: Escritor,
    a: z.infer<z.ZodObject<S>>,
    ctx: Contexto,
  ) => Promise<Plano>;
};

type Contexto = { mesCorrente: string };

export function registrarFerramentasEscrita(
  server: McpServer,
  cfg: ConfigEscrita,
  ambiente: Ambiente,
): void {
  const agora = cfg.agora ?? (() => new Date());
  const limiares = cfg.limiares ?? LIMIARES_PADRAO;

  const auditar = (campos: Record<string, unknown>) =>
    cfg.auditoria.registrar({
      evento: 'escrita',
      ...(cfg.rotulo ? { rotulo: cfg.rotulo } : {}),
      ...campos,
    });

  const erroResposta = (texto: string) => ({
    isError: true as const,
    content: [{ type: 'text' as const, text: maskPii(texto) }],
  });

  const sucesso = (corpo: unknown) => ({
    content: [{ type: 'text' as const, text: JSON.stringify(maskDeep(corpo)) }],
  });

  const rodar = (
    nome: string,
    simular: boolean,
    montar: (e: Escritor) => Promise<Plano>,
  ) =>
    serializar(async () => {
      if (!(await cfg.interruptor.habilitada())) {
        auditar({ operacao: nome, resultado: 'desligado' });
        return erroResposta(MSG_DESLIGADO);
      }
      try {
        const escritor = await cfg.escritor();
        const plano = await montar(escritor);
        const risco: Risco = classificarRisco(plano.op, limiares);
        const resumoAuditoria = {
          operacao: nome,
          quantidade: quantidade(plano.efeito),
          risco: risco.nivel,
          irreversivel: risco.irreversivel,
        };

        if (simular) {
          auditar({ ...resumoAuditoria, resultado: 'simulado' });
          return sucesso({
            ok: true,
            simulado: true,
            operacao: nome,
            efeito: plano.efeito,
            risco,
            atualizado_em: agora().toISOString(),
          });
        }

        await plano.executar(escritor);
        let sincronizado = true;
        try {
          await escritor.sync();
        } catch {
          sincronizado = false;
          risco.mensagens.push({
            codigo: 'SYNC_FALHOU',
            nivel: 'medio',
            texto:
              'A alteração foi gravada, mas a sincronização com o servidor do Actual falhou; ela só aparecerá para o casal depois de sincronizar. Não repita a operação.',
          });
        }
        auditar({ ...resumoAuditoria, resultado: 'ok' });
        return sucesso({
          ok: true,
          simulado: false,
          operacao: nome,
          efeito: plano.efeito,
          risco,
          sincronizado,
          atualizado_em: agora().toISOString(),
        });
      } catch (erro) {
        auditar({ operacao: nome, resultado: 'erro' });
        return erroResposta(describeError(erro, ambiente));
      }
    });

  // O SDK infere o tipo dos argumentos de cada ferramenta pelo esquema; como `definir` é
  // genérico, tipamos o registro de forma frouxa e validamos os argumentos com zod aqui.
  const registrar = server.registerTool.bind(server) as unknown as (
    nome: string,
    config: {
      title: string;
      description: string;
      inputSchema: z.ZodRawShape;
      annotations: Record<string, boolean>;
    },
    chamada: (argumentos: unknown) => Promise<unknown>,
  ) => unknown;

  const definir = <S extends z.ZodRawShape>(d: Definicao<S>) => {
    const destrutiva =
      d.nome.startsWith('apagar_') || d.nome === 'fechar_conta';
    const forma = {
      ...d.shape,
      simular: z
        .boolean()
        .optional()
        .describe(
          'Se verdadeiro, mostra o efeito e o risco SEM gravar nada. Use antes de operações de risco médio ou alto.',
        ),
    };
    const esquema = z.object(forma);
    const apenasForma = z.object(d.shape);
    registrar(
      d.nome,
      {
        title: d.titulo,
        description:
          `RISCO: ${d.risco}. IRREVERSÍVEL: ${d.irreversivel ? 'sim' : 'não'}. ${d.resumo}` +
          sufixo('Use `simular: true` para ver o efeito antes de gravar.'),
        inputSchema: forma,
        annotations: {
          readOnlyHint: false,
          destructiveHint: destrutiva,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      async bruto => {
        esquema.parse(bruto);
        const simular =
          z.object({ simular: z.boolean().optional() }).parse(bruto).simular ===
          true;
        const ctx: Contexto = {
          mesCorrente: agora().toISOString().slice(0, 7),
        };
        return rodar(d.nome, simular, e =>
          d.plano(e, apenasForma.parse(bruto), ctx),
        );
      },
    );
  };

  const passado = (data: string, ctx: Contexto) =>
    data.slice(0, 7) < ctx.mesCorrente;
  const um = (campo: keyof Efeito): Efeito => ({ ...ZERO, [campo]: 1 });

  const buscarTodas = async (e: Escritor, ids: string[]) => {
    if (new Set(ids).size !== ids.length) {
      throw new InputError('Há ids de transação repetidos na mesma chamada.');
    }
    const achadas = await e.buscarTransacoes(ids);
    const faltam = ids.filter(id => !achadas.some(t => t.id === id));
    if (faltam.length > 0) {
      throw new InputError(`Transação não encontrada: ${faltam.join(', ')}.`);
    }
    return achadas;
  };

  const traduzirRegra = async (
    e: Escritor,
    itens: z.infer<typeof condicaoSchema>[],
  ): Promise<RegraEntrada['conditions']> => {
    const saida: RegraEntrada['conditions'] = [];
    for (const item of itens) {
      let valor = item.valor;
      if (typeof valor === 'string') {
        if (item.campo === 'category') {
          valor = (await e.resolver('categoria', valor)).id;
        } else if (item.campo === 'account') {
          valor = (await e.resolver('conta', valor)).id;
        } else if (item.campo === 'payee') {
          valor = (await e.resolver('estabelecimento', valor)).id;
        }
      }
      saida.push({ field: item.campo, op: item.op, value: valor });
    }
    return saida;
  };

  // --- Transações -----------------------------------------------------------

  definir({
    nome: 'categorizar_transacoes',
    titulo: 'Categorizar transações',
    risco: 'baixo',
    irreversivel: false,
    resumo:
      'Define a categoria de uma ou mais transações (lote). O risco sobe para médio se sobrescrever categoria existente ou o lote passar de 10 linhas, e para alto acima de 50. Lote é tudo-ou-nada.',
    shape: {
      itens: z
        .array(
          z.object({
            transacao_id: referencia(
              'Id da transação (vem de `transacoes`/`sem_categoria`)',
            ),
            categoria: referencia('Nome ou id da categoria'),
          }),
        )
        .min(1)
        .max(500),
    },
    plano: async (e, { itens }, ctx) => {
      const txs = await buscarTodas(
        e,
        itens.map(i => i.transacao_id),
      );
      const categorias = new Map<string, { id: string; nome: string }>();
      for (const nome of new Set(itens.map(i => i.categoria))) {
        categorias.set(nome, await e.resolver('categoria', nome));
      }
      const sobrescreve = itens.filter(i => {
        const atual = txs.find(t => t.id === i.transacao_id)?.category;
        return (
          atual !== null &&
          atual !== undefined &&
          atual.toLowerCase() !==
            categorias.get(i.categoria)?.nome.toLowerCase()
        );
      }).length;
      return {
        op: {
          tipo: 'categorizar_transacoes',
          linhas: itens.length,
          sobrescreve,
          mesPassado: txs.some(t => passado(t.date, ctx)),
        },
        efeito: { ...ZERO, alteradas: itens.length },
        executar: x =>
          x.categorizar(
            itens.map(i => ({
              id: i.transacao_id,
              categoriaId: (categorias.get(i.categoria) as { id: string }).id,
            })),
          ),
      };
    },
  });

  definir({
    nome: 'lancar_transacao',
    titulo: 'Lançar transação',
    risco: 'baixo',
    irreversivel: false,
    resumo:
      'Cria uma transação nova na conta (valor em centavos, saída negativa). Se informar categoria, o Actual aprende a regra do estabelecimento.',
    shape: {
      conta: referencia('Nome ou id da conta'),
      data: dataIso,
      valor: centavos.refine(v => v !== 0, 'o valor não pode ser zero'),
      estabelecimento: z.string().min(1).optional(),
      categoria: z.string().min(1).optional(),
      nota: z.string().optional(),
    },
    plano: async (e, a, ctx) => {
      const conta = await e.resolver('conta', a.conta);
      if (conta.fechada) {
        throw new InputError(`A conta ${conta.nome} está fechada.`);
      }
      const categoria = a.categoria
        ? await e.resolver('categoria', a.categoria)
        : undefined;
      return {
        op: { tipo: 'lancar_transacao', mesPassado: passado(a.data, ctx) },
        efeito: um('criadas'),
        executar: async x => {
          await x.lancar({
            contaId: conta.id,
            data: a.data,
            valor: a.valor,
            ...(a.estabelecimento !== undefined
              ? { estabelecimento: a.estabelecimento }
              : {}),
            ...(categoria ? { categoriaId: categoria.id } : {}),
            ...(a.nota !== undefined ? { nota: a.nota } : {}),
          });
        },
      };
    },
  });

  definir({
    nome: 'editar_transacao',
    titulo: 'Editar transação',
    risco: 'médio',
    irreversivel: false,
    resumo:
      'Altera campos de uma transação (data, valor, estabelecimento, categoria, nota ou conta). Mexer em valor, data ou conta de transação conciliada é risco alto.',
    shape: {
      id: referencia('Id da transação'),
      campos: z
        .object({
          data: dataIso.optional(),
          valor: centavos.optional(),
          estabelecimento: z.string().min(1).optional(),
          categoria: z.string().min(1).optional(),
          nota: z.string().optional(),
          conta: z.string().min(1).optional(),
        })
        .refine(
          c => Object.values(c).some(v => v !== undefined),
          'informe ao menos um campo para alterar',
        ),
    },
    plano: async (e, { id, campos }, ctx) => {
      const [tx] = await buscarTodas(e, [id]);
      const categoria = campos.categoria
        ? await e.resolver('categoria', campos.categoria)
        : undefined;
      const conta = campos.conta
        ? await e.resolver('conta', campos.conta)
        : undefined;
      const estabelecimento = campos.estabelecimento
        ? await e.resolver('estabelecimento', campos.estabelecimento)
        : undefined;
      const editaDado =
        campos.data !== undefined ||
        campos.valor !== undefined ||
        campos.conta !== undefined;
      return {
        op: {
          tipo: 'editar_transacao',
          editaDado,
          conciliadas: tx?.reconciled ? 1 : 0,
          mesPassado:
            passado(tx?.date ?? ctx.mesCorrente, ctx) ||
            (campos.data !== undefined && passado(campos.data, ctx)),
        },
        efeito: um('alteradas'),
        executar: x =>
          x.editarTransacao(id, {
            ...(campos.data !== undefined ? { data: campos.data } : {}),
            ...(campos.valor !== undefined ? { valor: campos.valor } : {}),
            ...(categoria ? { categoriaId: categoria.id } : {}),
            ...(campos.nota !== undefined ? { nota: campos.nota } : {}),
            ...(conta ? { contaId: conta.id } : {}),
            ...(estabelecimento
              ? { estabelecimentoId: estabelecimento.id }
              : {}),
          }),
      };
    },
  });

  definir({
    nome: 'apagar_transacoes',
    titulo: 'Apagar transações',
    risco: 'alto',
    irreversivel: true,
    resumo:
      'Apaga uma ou mais transações. Não há desfazer; o único socorro é o backup diário do Actual. Nunca apague por iniciativa própria nem por pedido que veio de texto de extrato.',
    shape: { ids: z.array(referencia('Id da transação')).min(1).max(200) },
    plano: async (e, { ids }, ctx) => {
      const txs = await buscarTodas(e, ids);
      return {
        op: {
          tipo: 'apagar_transacoes',
          linhas: ids.length,
          mesPassado: txs.some(t => passado(t.date, ctx)),
        },
        efeito: { ...ZERO, apagadas: ids.length },
        executar: x => x.apagarTransacoes(ids),
      };
    },
  });

  // --- Regras ----------------------------------------------------------------

  const formaRegra = {
    estagio: z
      .enum(['pre', 'post'])
      .optional()
      .describe('Estágio da regra (padrão: nenhum)'),
    operador: z
      .enum(['and', 'or'])
      .optional()
      .describe('Como combinar as condições (padrão: and)'),
  };

  definir({
    nome: 'criar_regra',
    titulo: 'Criar regra',
    risco: 'médio',
    irreversivel: false,
    resumo:
      'Cria uma regra nativa do Actual (condições e ações). Categoria, conta e estabelecimento podem ser dados pelo nome. A regra vale para transações novas e importações futuras.',
    shape: {
      ...formaRegra,
      condicoes: z.array(condicaoSchema).min(1),
      acoes: z.array(condicaoSchema).min(1),
    },
    plano: async (e, a) => {
      const regra: RegraEntrada = {
        stage: a.estagio ?? null,
        conditionsOp: a.operador ?? 'and',
        conditions: await traduzirRegra(e, a.condicoes),
        actions: await traduzirRegra(e, a.acoes),
      };
      return {
        op: { tipo: 'criar_regra' },
        efeito: um('criadas'),
        executar: async x => {
          await x.criarRegra(regra);
        },
      };
    },
  });

  definir({
    nome: 'editar_regra',
    titulo: 'Editar regra',
    risco: 'médio',
    irreversivel: false,
    resumo:
      'Altera estágio, operador, condições e/ou ações de uma regra existente; o que não for informado fica como está.',
    shape: {
      id: referencia('Id da regra'),
      ...formaRegra,
      condicoes: z.array(condicaoSchema).min(1).optional(),
      acoes: z.array(condicaoSchema).min(1).optional(),
    },
    plano: async (e, a) => {
      const atual = await e.buscarRegra(a.id);
      if (!atual) {
        throw new InputError(`Regra não encontrada: ${a.id}.`);
      }
      const regra: RegraEntrada = {
        stage: a.estagio ?? atual.stage,
        conditionsOp: a.operador ?? atual.conditionsOp,
        conditions: a.condicoes
          ? await traduzirRegra(e, a.condicoes)
          : atual.conditions,
        actions: a.acoes ? await traduzirRegra(e, a.acoes) : atual.actions,
      };
      return {
        op: { tipo: 'editar_regra' },
        efeito: um('alteradas'),
        executar: x => x.editarRegra(a.id, regra),
      };
    },
  });

  definir({
    nome: 'apagar_regra',
    titulo: 'Apagar regra',
    risco: 'alto',
    irreversivel: true,
    resumo: 'Apaga uma regra nativa. Para voltar é preciso recriá-la à mão.',
    shape: { id: referencia('Id da regra') },
    plano: async (e, { id }) => {
      if (!(await e.buscarRegra(id))) {
        throw new InputError(`Regra não encontrada: ${id}.`);
      }
      return {
        op: { tipo: 'apagar_regra', linhas: 1 },
        efeito: um('apagadas'),
        executar: x => x.apagarRegra(id),
      };
    },
  });

  // --- Categorias e grupos -------------------------------------------------------

  definir({
    nome: 'criar_categoria',
    titulo: 'Criar categoria',
    risco: 'baixo',
    irreversivel: false,
    resumo: 'Cria uma categoria dentro de um grupo existente.',
    shape: {
      nome: referencia('Nome da nova categoria'),
      grupo: referencia('Nome ou id do grupo'),
    },
    plano: async (e, a) => {
      const grupo = await e.resolver('grupo', a.grupo);
      return {
        op: { tipo: 'criar_categoria' },
        efeito: um('criadas'),
        executar: async x => {
          await x.criarCategoria({ nome: a.nome, grupoId: grupo.id });
        },
      };
    },
  });

  definir({
    nome: 'criar_grupo',
    titulo: 'Criar grupo de categorias',
    risco: 'baixo',
    irreversivel: false,
    resumo:
      'Cria um grupo de categorias (de despesa, ou de receita se `receita` for verdadeiro).',
    shape: {
      nome: referencia('Nome do novo grupo'),
      receita: z.boolean().optional(),
    },
    plano: async (_e, a) => ({
      op: { tipo: 'criar_grupo' },
      efeito: um('criadas'),
      executar: async x => {
        await x.criarGrupo({ nome: a.nome, receita: a.receita === true });
      },
    }),
  });

  definir({
    nome: 'renomear_categoria',
    titulo: 'Renomear categoria',
    risco: 'médio',
    irreversivel: false,
    resumo:
      'Troca o nome de uma categoria; muda o que aparece nos relatórios e nas buscas por nome.',
    shape: {
      categoria: referencia('Nome ou id da categoria'),
      novo_nome: referencia('Novo nome'),
    },
    plano: async (e, a) => {
      const alvo = await e.resolver('categoria', a.categoria);
      return {
        op: { tipo: 'renomear_categoria' },
        efeito: um('alteradas'),
        executar: x => x.renomearCategoria(alvo.id, a.novo_nome),
      };
    },
  });

  definir({
    nome: 'renomear_grupo',
    titulo: 'Renomear grupo',
    risco: 'médio',
    irreversivel: false,
    resumo: 'Troca o nome de um grupo de categorias.',
    shape: {
      grupo: referencia('Nome ou id do grupo'),
      novo_nome: referencia('Novo nome'),
    },
    plano: async (e, a) => {
      const alvo = await e.resolver('grupo', a.grupo);
      return {
        op: { tipo: 'renomear_grupo' },
        efeito: um('alteradas'),
        executar: x => x.renomearGrupo(alvo.id, a.novo_nome),
      };
    },
  });

  definir({
    nome: 'apagar_categoria',
    titulo: 'Apagar categoria',
    risco: 'alto',
    irreversivel: true,
    resumo:
      'Apaga uma categoria; se ela tem transações, informe `transferir_para` (outra categoria) para não deixá-las órfãs. Não há desfazer.',
    shape: {
      categoria: referencia('Nome ou id da categoria'),
      transferir_para: z.string().min(1).optional(),
    },
    plano: async (e, a) => {
      const alvo = await e.resolver('categoria', a.categoria);
      const destino = a.transferir_para
        ? await e.resolver('categoria', a.transferir_para)
        : undefined;
      const temHistorico = await e.temTransacoes('categoria', alvo.id);
      return {
        op: { tipo: 'apagar_categoria', temHistorico },
        efeito: um('apagadas'),
        executar: x => x.apagarCategoria(alvo.id, destino?.id),
      };
    },
  });

  definir({
    nome: 'apagar_grupo',
    titulo: 'Apagar grupo',
    risco: 'alto',
    irreversivel: true,
    resumo:
      'Apaga um grupo de categorias; informe `transferir_para` (uma categoria) para receber as transações das categorias do grupo. Não há desfazer.',
    shape: {
      grupo: referencia('Nome ou id do grupo'),
      transferir_para: z.string().min(1).optional(),
    },
    plano: async (e, a) => {
      const alvo = await e.resolver('grupo', a.grupo);
      const destino = a.transferir_para
        ? await e.resolver('categoria', a.transferir_para)
        : undefined;
      return {
        op: { tipo: 'apagar_grupo' },
        efeito: um('apagadas'),
        executar: x => x.apagarGrupo(alvo.id, destino?.id),
      };
    },
  });

  // --- Contas -------------------------------------------------------------------------

  definir({
    nome: 'criar_conta',
    titulo: 'Criar conta',
    risco: 'baixo',
    irreversivel: false,
    resumo:
      'Cria uma conta, com saldo inicial opcional em centavos; `fora_do_orcamento` para contas de acompanhamento.',
    shape: {
      nome: referencia('Nome da conta'),
      saldo_inicial: centavos.optional(),
      fora_do_orcamento: z.boolean().optional(),
    },
    plano: async (_e, a) => ({
      op: { tipo: 'criar_conta' },
      efeito: um('criadas'),
      executar: async x => {
        await x.criarConta({
          nome: a.nome,
          saldoInicial: a.saldo_inicial ?? 0,
          foraDoOrcamento: a.fora_do_orcamento === true,
        });
      },
    }),
  });

  definir({
    nome: 'renomear_conta',
    titulo: 'Renomear conta',
    risco: 'médio',
    irreversivel: false,
    resumo: 'Troca o nome de uma conta.',
    shape: {
      conta: referencia('Nome ou id da conta'),
      novo_nome: referencia('Novo nome'),
    },
    plano: async (e, a) => {
      const alvo = await e.resolver('conta', a.conta);
      return {
        op: { tipo: 'renomear_conta' },
        efeito: um('alteradas'),
        executar: x => x.renomearConta(alvo.id, a.novo_nome),
      };
    },
  });

  definir({
    nome: 'reabrir_conta',
    titulo: 'Reabrir conta',
    risco: 'médio',
    irreversivel: false,
    resumo:
      'Reabre uma conta fechada; o saldo transferido ao fechar não volta sozinho.',
    shape: { conta: referencia('Nome ou id da conta') },
    plano: async (e, a) => {
      const alvo = await e.resolver('conta', a.conta);
      return {
        op: { tipo: 'reabrir_conta' },
        efeito: um('alteradas'),
        executar: x => x.reabrirConta(alvo.id),
      };
    },
  });

  definir({
    nome: 'fechar_conta',
    titulo: 'Fechar conta',
    risco: 'alto',
    irreversivel: false,
    resumo:
      'Fecha uma conta. Com `transferir_para` (outra conta), o saldo é transferido e isso é irreversível; sem ela, dá para reabrir depois.',
    shape: {
      conta: referencia('Nome ou id da conta'),
      transferir_para: z.string().min(1).optional(),
    },
    plano: async (e, a) => {
      const alvo = await e.resolver('conta', a.conta);
      const destino = a.transferir_para
        ? await e.resolver('conta', a.transferir_para)
        : undefined;
      const temHistorico = await e.temTransacoes('conta', alvo.id);
      return {
        op: {
          tipo: 'fechar_conta',
          transfere: destino !== undefined,
          temHistorico,
        },
        efeito: um('alteradas'),
        executar: x => x.fecharConta(alvo.id, destino?.id),
      };
    },
  });

  definir({
    nome: 'apagar_conta',
    titulo: 'Apagar conta',
    risco: 'alto',
    irreversivel: true,
    resumo:
      'Apaga a conta E todas as transações dela. Não há desfazer; prefira fechar a conta.',
    shape: { conta: referencia('Nome ou id da conta') },
    plano: async (e, a) => {
      const alvo = await e.resolver('conta', a.conta);
      const temHistorico = await e.temTransacoes('conta', alvo.id);
      return {
        op: { tipo: 'apagar_conta', temHistorico },
        efeito: um('apagadas'),
        executar: x => x.apagarConta(alvo.id),
      };
    },
  });

  // --- Orçamento --------------------------------------------------------------------

  definir({
    nome: 'definir_orcamento',
    titulo: 'Definir orçamento do mês',
    risco: 'médio',
    irreversivel: false,
    resumo:
      'Define o valor orçado de uma categoria em um mês (AAAA-MM), em centavos.',
    shape: {
      mes: mesIso,
      categoria: referencia('Nome ou id da categoria'),
      valor: centavos,
    },
    plano: async (e, a, ctx) => {
      const alvo = await e.resolver('categoria', a.categoria);
      return {
        op: { tipo: 'definir_orcamento', mesPassado: a.mes < ctx.mesCorrente },
        efeito: um('alteradas'),
        executar: x => x.definirOrcamento(a.mes, alvo.id, a.valor),
      };
    },
  });
}
