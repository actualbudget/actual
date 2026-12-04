// Regras e saída do CLI de administração dos acessos (spec 010, contracts/cli-acessos.md).
// Roda na máquina do Pedro; não existe endpoint administrativo na internet.
// Nada aqui imprime e-mail, token ou hash: só id, rótulo, pessoa, cliente e datas.

import {
  encerrar,
  encerrarPessoa,
  encerrarTodos,
  escritaDesligada,
  escritaLigada,
  listar,
} from './acessos.ts';
import type { Estado } from './acessos.ts';
import type { GerenciadorEstado } from './estado-store.ts';

export type DependenciasCli = {
  gerenciador: GerenciadorEstado;
  agora: () => Date;
  confirmar: (pergunta: string) => Promise<boolean>;
  historico: (dias: number) => Promise<string[]>;
};

export type ResultadoCli = { saida: string; codigo: number };

export const USO = `Uso: acessos <comando>
  listar                         lista os acessos
  encerrar <id|rótulo>           encerra um acesso
  encerrar-todos [--sim]         encerra todos os acessos (pede confirmação)
  pessoa-remover <pessoa>        encerra os acessos de uma pessoa
  escrita desligar|ligar|status  interruptor de escrita (consultas seguem)
  historico [--dias N]           eventos de auditoria (padrão: 7 dias)`;

const ok = (saida: string): ResultadoCli => ({ saida, codigo: 0 });
const uso = (extra?: string): ResultadoCli => ({
  saida: extra ? `${extra}\n${USO}` : USO,
  codigo: 1,
});

const plural = (n: number, singular: string, pluralTxt: string) =>
  `${n} ${n === 1 ? singular : pluralTxt}`;

const data = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;

function tabela(linhas: string[][]): string {
  const larguras =
    linhas[0]?.map((_, i) =>
      Math.max(...linhas.map(l => (l[i] ?? '').length)),
    ) ?? [];
  return linhas
    .map(l =>
      l
        .map((c, i) => c.padEnd(larguras[i] ?? 0))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

const ativos = (estado: Estado) =>
  Object.entries(estado.acessos).filter(([, a]) => a.estado === 'ativo');

async function comandoListar(deps: DependenciasCli): Promise<ResultadoCli> {
  const estado = await deps.gerenciador.ler();
  const linhas = listar(estado, deps.agora(), []);
  if (linhas.length === 0) {
    return ok('Nenhum acesso.');
  }
  return ok(
    tabela([
      [
        'ID',
        'RÓTULO',
        'PESSOA',
        'CLIENTE',
        'CRIADO',
        'ÚLTIMO USO',
        'EXPIRA',
        'ESTADO',
      ],
      ...linhas.map(l => [
        l.id,
        l.rotulo,
        l.pessoa,
        l.cliente,
        data(l.criadoEm),
        data(l.ultimoUsoEm),
        data(l.expiraEm),
        l.estado,
      ]),
    ]),
  );
}

async function comandoEncerrar(
  alvo: string | undefined,
  deps: DependenciasCli,
): Promise<ResultadoCli> {
  if (!alvo) {
    return uso('Informe o id ou o rótulo do acesso.');
  }
  const estado = await deps.gerenciador.ler();
  const candidatos = ativos(estado);
  const porId = candidatos.filter(([id]) => id === alvo);
  const achados =
    porId.length > 0
      ? porId
      : candidatos.filter(
          ([, a]) => a.rotulo.toLowerCase() === alvo.toLowerCase(),
        );

  if (achados.length === 0) {
    return {
      saida:
        'Nenhum acesso ativo com esse id ou rótulo. Veja `acessos listar`.',
      codigo: 1,
    };
  }
  if (achados.length > 1) {
    const lista = achados
      .map(([id, a]) => `  ${id}  ${a.rotulo}  (${a.pessoa})`)
      .join('\n');
    return {
      saida: `Mais de um acesso com esse rótulo; nada foi encerrado. Use o id:\n${lista}`,
      codigo: 3,
    };
  }
  const unico = achados[0];
  if (!unico) {
    return { saida: 'Nenhum acesso ativo com esse id ou rótulo.', codigo: 1 };
  }
  const [id, acesso] = unico;
  await deps.gerenciador.atualizar(e =>
    encerrar(e, id, 'manual', deps.agora()),
  );
  return ok(
    `Encerrado: ${acesso.rotulo} (${id}). Vale na próxima consulta, em até ~1 min.`,
  );
}

async function comandoEncerrarTodos(
  sim: boolean,
  deps: DependenciasCli,
): Promise<ResultadoCli> {
  if (
    !sim &&
    !(await deps.confirmar(
      'Encerrar TODOS os acessos? Digite ENCERRAR para confirmar',
    ))
  ) {
    return { saida: 'Cancelado. Nada foi encerrado.', codigo: 1 };
  }
  const antes = ativos(await deps.gerenciador.ler()).length;
  await deps.gerenciador.atualizar(e => encerrarTodos(e, deps.agora()));
  return ok(
    `${plural(antes, 'acesso encerrado', 'acessos encerrados')}. Ninguém consulta até nova autorização.`,
  );
}

async function comandoPessoaRemover(
  pessoa: string | undefined,
  deps: DependenciasCli,
): Promise<ResultadoCli> {
  if (!pessoa) {
    return uso('Informe a pessoa (a chave do secret, ex.: julia).');
  }
  const antes = ativos(await deps.gerenciador.ler()).filter(
    ([, a]) => a.pessoa === pessoa,
  ).length;
  await deps.gerenciador.atualizar(e =>
    encerrarPessoa(e, pessoa, deps.agora()),
  );
  const resumo =
    antes === 1
      ? `1 acesso de ${pessoa} encerrado`
      : `${antes} acessos de ${pessoa} encerrados`;
  return ok(
    `${resumo}. Lembre de remover "${pessoa}" do secret financas-mcp-pessoas para ela não entrar de novo.`,
  );
}

const MSG_ESCRITA = {
  ligadas: 'Escritas ligadas.',
  desligadas:
    'Escritas DESLIGADAS. Consultas seguem normais. Vale em até ~30 s.',
};

async function comandoEscrita(
  sub: string | undefined,
  deps: DependenciasCli,
): Promise<ResultadoCli> {
  if (sub === 'status') {
    const { escritaHabilitada } = await deps.gerenciador.ler();
    return ok(escritaHabilitada ? MSG_ESCRITA.ligadas : MSG_ESCRITA.desligadas);
  }
  if (sub !== 'desligar' && sub !== 'ligar') {
    return uso('Informe desligar, ligar ou status.');
  }
  const ligar = sub === 'ligar';
  await deps.gerenciador.atualizar(e =>
    ligar ? escritaLigada(e) : escritaDesligada(e),
  );
  return ok(ligar ? MSG_ESCRITA.ligadas : MSG_ESCRITA.desligadas);
}

async function comandoHistorico(
  args: string[],
  deps: DependenciasCli,
): Promise<ResultadoCli> {
  let dias = 7;
  const i = args.indexOf('--dias');
  if (i >= 0) {
    dias = Number(args[i + 1]);
    if (!Number.isInteger(dias) || dias < 1 || dias > 30) {
      return uso('--dias aceita um número de 1 a 30.');
    }
  }
  const linhas = await deps.historico(dias);
  return ok(
    linhas.length > 0 ? linhas.join('\n') : 'Nenhum evento no período.',
  );
}

export async function executarComando(
  args: string[],
  deps: DependenciasCli,
): Promise<ResultadoCli> {
  const [comando, ...resto] = args;
  try {
    switch (comando) {
      case 'listar':
        return await comandoListar(deps);
      case 'encerrar':
        return await comandoEncerrar(resto[0], deps);
      case 'encerrar-todos':
        return await comandoEncerrarTodos(resto.includes('--sim'), deps);
      case 'pessoa-remover':
        return await comandoPessoaRemover(resto[0], deps);
      case 'escrita':
        return await comandoEscrita(resto[0], deps);
      case 'historico':
        return await comandoHistorico(resto, deps);
      default:
        return uso();
    }
  } catch {
    // Sem detalhes: o erro bruto pode trazer nome de recurso ou resposta do GCS.
    return {
      saida:
        'Sem permissão ou sem rede. Confira `gcloud auth login`, o acesso ao bucket do estado e tente de novo.',
      codigo: 2,
    };
  }
}
