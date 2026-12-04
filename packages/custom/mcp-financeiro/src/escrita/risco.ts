// Classificação de risco das escritas (spec 010, contracts/ferramentas-escrita.md).
// Código puro e determinístico: quem calcula o risco é o servidor, nunca a IA. A IA
// só decide SE grava, lendo as mensagens que isto produz (princípio III, emenda 2.0.0).

export type Nivel = 'baixo' | 'medio' | 'alto';

export type MensagemRisco = { codigo: string; nivel: Nivel; texto: string };

export type Risco = {
  nivel: Nivel;
  irreversivel: boolean;
  mensagens: MensagemRisco[];
};

export type Limiares = { loteMedio: number; loteGrande: number };

export const LIMIARES_PADRAO: Limiares = { loteMedio: 10, loteGrande: 50 };

export type TipoOperacao =
  | 'categorizar_transacoes'
  | 'lancar_transacao'
  | 'editar_transacao'
  | 'apagar_transacoes'
  | 'criar_regra'
  | 'editar_regra'
  | 'apagar_regra'
  | 'criar_categoria'
  | 'criar_grupo'
  | 'renomear_categoria'
  | 'renomear_grupo'
  | 'apagar_categoria'
  | 'apagar_grupo'
  | 'criar_conta'
  | 'renomear_conta'
  | 'reabrir_conta'
  | 'fechar_conta'
  | 'apagar_conta'
  | 'definir_orcamento';

export type OperacaoInfo = {
  tipo: TipoOperacao;
  /** Linhas afetadas (lote). */
  linhas?: number;
  /** Quantas já tinham categoria e seriam sobrescritas. */
  sobrescreve?: number;
  /** Quantas das transações envolvidas estão conciliadas. */
  conciliadas?: number;
  /** A edição muda valor, data ou conta. */
  editaDado?: boolean;
  /** Apagar/fechar mexe em categoria ou conta que tem transações. */
  temHistorico?: boolean;
  /** Fechar conta transferindo o saldo. */
  transfere?: boolean;
  /** O alvo está em mês anterior ao corrente. */
  mesPassado?: boolean;
};

const ORDEM: Nivel[] = ['baixo', 'medio', 'alto'];
const maior = (a: Nivel, b: Nivel): Nivel =>
  ORDEM.indexOf(a) >= ORDEM.indexOf(b) ? a : b;
const subir = (n: Nivel): Nivel =>
  ORDEM[Math.min(ORDEM.indexOf(n) + 1, 2)] as Nivel;

const SEM_DESFAZER =
  'Não há desfazer; o único socorro é o backup diário do Actual, que restaura o dia inteiro.';

const APAGAVEIS: TipoOperacao[] = [
  'apagar_transacoes',
  'apagar_regra',
  'apagar_categoria',
  'apagar_grupo',
  'apagar_conta',
];
const RENOMEIOS: TipoOperacao[] = [
  'renomear_categoria',
  'renomear_grupo',
  'renomear_conta',
];
const CRIACOES: TipoOperacao[] = [
  'lancar_transacao',
  'criar_categoria',
  'criar_grupo',
  'criar_conta',
];

export function classificarRisco(
  op: OperacaoInfo,
  limiares: Limiares = LIMIARES_PADRAO,
): Risco {
  const mensagens: MensagemRisco[] = [];
  const add = (codigo: string, nivel: Nivel, texto: string) =>
    mensagens.push({ codigo, nivel, texto });
  const linhas = op.linhas ?? 0;
  const apaga = APAGAVEIS.includes(op.tipo);
  let irreversivel = apaga;

  if (CRIACOES.includes(op.tipo)) {
    add(
      'CRIA',
      'baixo',
      'Cria um item novo; para voltar atrás basta apagá-lo.',
    );
  }

  if (op.tipo === 'categorizar_transacoes') {
    if ((op.sobrescreve ?? 0) === 0 && linhas <= limiares.loteMedio) {
      add(
        'CATEGORIZA_VAZIAS',
        'baixo',
        `Define a categoria de ${linhas} transação(ões) que estavam sem categoria.`,
      );
    }
    if ((op.sobrescreve ?? 0) > 0) {
      add(
        'SOBRESCREVE_CATEGORIA',
        'medio',
        `${op.sobrescreve} das ${linhas} transações já tinham categoria e serão sobrescritas. Não há desfazer; para voltar é preciso regravar a categoria antiga.`,
      );
    }
  }

  if (linhas > limiares.loteGrande) {
    add(
      'LOTE_GRANDE',
      'alto',
      `Lote com ${linhas} linhas (mais de ${limiares.loteGrande}).`,
    );
  } else if (linhas > limiares.loteMedio) {
    add('LOTE_MEDIO', 'medio', `Lote com ${linhas} linhas.`);
  }

  if (op.tipo === 'editar_transacao') {
    if (op.editaDado) {
      add(
        'EDITA_DADO',
        'medio',
        'Altera valor, data ou conta de uma transação. Não há desfazer; para voltar é preciso regravar o valor antigo.',
      );
      if ((op.conciliadas ?? 0) > 0) {
        add(
          'ALTERA_CONCILIADA',
          'alto',
          'A transação está conciliada: alterar valor, data ou conta pode descasar o saldo com o extrato.',
        );
      }
    } else {
      add(
        'EDITA_DADO',
        'medio',
        'Edita uma transação (categoria, estabelecimento ou nota).',
      );
    }
  }

  if (op.tipo === 'criar_regra' || op.tipo === 'editar_regra') {
    add(
      'AFETA_FUTURO',
      'medio',
      'A regra vale para transações novas e importações futuras, não só para as de hoje.',
    );
  }
  if (RENOMEIOS.includes(op.tipo)) {
    add(
      'RENOMEIA',
      'medio',
      'Renomear muda os nomes que aparecem nos relatórios e nas buscas por nome.',
    );
  }
  if (op.tipo === 'reabrir_conta') {
    add(
      'REABRE_CONTA',
      'medio',
      'Reabre uma conta fechada; o saldo transferido ao fechar não volta sozinho.',
    );
  }
  if (op.tipo === 'definir_orcamento') {
    add(
      'ORCAMENTO',
      'medio',
      'Altera o valor orçado de uma categoria em um mês.',
    );
  }

  if (apaga) {
    add('APAGA', 'alto', `Apaga dados. ${SEM_DESFAZER}`);
    if (op.temHistorico) {
      add(
        'AFETA_HISTORICO',
        'alto',
        'O item apagado tem transações associadas; o histórico muda.',
      );
    }
  }
  if (op.tipo === 'fechar_conta') {
    add(
      'FECHA_CONTA',
      'alto',
      'Fecha a conta.' +
        (op.transfere
          ? ` O saldo é transferido. ${SEM_DESFAZER}`
          : ' Dá para reabrir depois.'),
    );
    if (op.transfere) {
      irreversivel = true;
    }
    if (op.temHistorico) {
      add(
        'AFETA_HISTORICO',
        'alto',
        'A conta tem transações; fechar muda o que aparece nos relatórios.',
      );
    }
  }

  let nivel = mensagens.reduce<Nivel>((acc, m) => maior(acc, m.nivel), 'baixo');
  if (op.mesPassado) {
    nivel = subir(nivel);
    add(
      'MES_PASSADO',
      nivel,
      'A operação atinge um mês que já passou; isso pode mudar relatórios e orçamentos fechados.',
    );
  }
  return { nivel, irreversivel, mensagens };
}
