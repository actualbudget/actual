import { describe, expect, it } from 'vitest';

import { classificarRisco, LIMIARES_PADRAO } from './risco';
import type { OperacaoInfo } from './risco';

const risco = (op: OperacaoInfo) => classificarRisco(op, LIMIARES_PADRAO);
const codigos = (op: OperacaoInfo) => risco(op).mensagens.map(m => m.codigo);

describe('categorizar', () => {
  it('só categorias vazias, até 10 linhas: baixo', () => {
    const r = risco({
      tipo: 'categorizar_transacoes',
      linhas: 10,
      sobrescreve: 0,
    });
    expect(r.nivel).toBe('baixo');
    expect(r.irreversivel).toBe(false);
    expect(
      codigos({ tipo: 'categorizar_transacoes', linhas: 3, sobrescreve: 0 }),
    ).toContain('CATEGORIZA_VAZIAS');
  });

  it('sobrescrever categoria existente: médio', () => {
    const r = risco({
      tipo: 'categorizar_transacoes',
      linhas: 2,
      sobrescreve: 1,
    });
    expect(r.nivel).toBe('medio');
    expect(r.mensagens.map(m => m.codigo)).toContain('SOBRESCREVE_CATEGORIA');
  });

  it('lote de 11 a 50: médio; mais de 50: alto', () => {
    expect(
      risco({ tipo: 'categorizar_transacoes', linhas: 11, sobrescreve: 0 })
        .nivel,
    ).toBe('medio');
    expect(
      risco({ tipo: 'categorizar_transacoes', linhas: 50, sobrescreve: 0 })
        .nivel,
    ).toBe('medio');
    const grande = risco({
      tipo: 'categorizar_transacoes',
      linhas: 51,
      sobrescreve: 0,
    });
    expect(grande.nivel).toBe('alto');
    expect(grande.mensagens.map(m => m.codigo)).toContain('LOTE_GRANDE');
  });

  it('os limiares são configuráveis', () => {
    const r = classificarRisco(
      { tipo: 'categorizar_transacoes', linhas: 6, sobrescreve: 0 },
      { loteMedio: 5, loteGrande: 20 },
    );
    expect(r.nivel).toBe('medio');
  });
});

describe('criar', () => {
  it.each([
    'lancar_transacao',
    'criar_categoria',
    'criar_grupo',
    'criar_conta',
  ] as const)('%s: baixo', tipo => {
    const r = risco({ tipo });
    expect(r.nivel).toBe('baixo');
    expect(r.mensagens.map(m => m.codigo)).toContain('CRIA');
    expect(r.irreversivel).toBe(false);
  });
});

describe('editar transação', () => {
  it('é médio (EDITA_DADO quando muda valor, data ou conta)', () => {
    const r = risco({ tipo: 'editar_transacao', editaDado: true });
    expect(r.nivel).toBe('medio');
    expect(r.mensagens.map(m => m.codigo)).toContain('EDITA_DADO');
  });

  it('transação conciliada com dado alterado: alto', () => {
    const r = risco({
      tipo: 'editar_transacao',
      editaDado: true,
      conciliadas: 1,
    });
    expect(r.nivel).toBe('alto');
    expect(r.mensagens.map(m => m.codigo)).toContain('ALTERA_CONCILIADA');
  });

  it('conciliada mas só trocando categoria ou nota não sobe para alto', () => {
    expect(
      risco({ tipo: 'editar_transacao', editaDado: false, conciliadas: 1 })
        .nivel,
    ).toBe('medio');
  });
});

describe('apagar e fechar', () => {
  it.each([
    'apagar_transacoes',
    'apagar_regra',
    'apagar_categoria',
    'apagar_grupo',
    'apagar_conta',
  ] as const)('%s: alto e irreversível', tipo => {
    const r = risco({ tipo, linhas: 1 });
    expect(r.nivel).toBe('alto');
    expect(r.irreversivel).toBe(true);
    expect(r.mensagens.map(m => m.codigo)).toContain('APAGA');
  });

  it('apagar com histórico envolvido acrescenta AFETA_HISTORICO', () => {
    expect(codigos({ tipo: 'apagar_categoria', temHistorico: true })).toContain(
      'AFETA_HISTORICO',
    );
    expect(
      codigos({ tipo: 'apagar_categoria', temHistorico: false }),
    ).not.toContain('AFETA_HISTORICO');
  });

  it('fechar conta é alto; só é irreversível se transferir o saldo', () => {
    const sem = risco({ tipo: 'fechar_conta', transfere: false });
    const com = risco({ tipo: 'fechar_conta', transfere: true });
    expect(sem.nivel).toBe('alto');
    expect(sem.mensagens.map(m => m.codigo)).toContain('FECHA_CONTA');
    expect(sem.irreversivel).toBe(false);
    expect(com.irreversivel).toBe(true);
  });
});

describe('regras, nomes e orçamento', () => {
  it.each(['criar_regra', 'editar_regra'] as const)(
    '%s: médio, afeta o futuro',
    tipo => {
      const r = risco({ tipo });
      expect(r.nivel).toBe('medio');
      expect(r.mensagens.map(m => m.codigo)).toContain('AFETA_FUTURO');
    },
  );

  it.each(['renomear_categoria', 'renomear_grupo', 'renomear_conta'] as const)(
    '%s: médio (RENOMEIA)',
    tipo => {
      const r = risco({ tipo });
      expect(r.nivel).toBe('medio');
      expect(r.mensagens.map(m => m.codigo)).toContain('RENOMEIA');
    },
  );

  it('reabrir conta: médio; definir orçamento: médio (ORCAMENTO)', () => {
    expect(risco({ tipo: 'reabrir_conta' }).nivel).toBe('medio');
    const r = risco({ tipo: 'definir_orcamento' });
    expect(r.nivel).toBe('medio');
    expect(r.mensagens.map(m => m.codigo)).toContain('ORCAMENTO');
  });
});

describe('mês passado e regra do maior', () => {
  it('mês passado sobe um nível, com teto em alto', () => {
    expect(risco({ tipo: 'lancar_transacao', mesPassado: true }).nivel).toBe(
      'medio',
    );
    expect(risco({ tipo: 'definir_orcamento', mesPassado: true }).nivel).toBe(
      'alto',
    );
    expect(
      risco({ tipo: 'apagar_transacoes', linhas: 1, mesPassado: true }).nivel,
    ).toBe('alto');
    expect(codigos({ tipo: 'lancar_transacao', mesPassado: true })).toContain(
      'MES_PASSADO',
    );
  });

  it('vale o maior entre os componentes', () => {
    const r = risco({
      tipo: 'categorizar_transacoes',
      linhas: 60,
      sobrescreve: 5,
    });
    expect(r.nivel).toBe('alto');
    expect(r.mensagens.map(m => m.codigo)).toEqual(
      expect.arrayContaining(['SOBRESCREVE_CATEGORIA', 'LOTE_GRANDE']),
    );
  });

  it('toda mensagem tem texto em português e nível', () => {
    const r = risco({ tipo: 'apagar_transacoes', linhas: 3, mesPassado: true });
    for (const m of r.mensagens) {
      expect(m.texto.length).toBeGreaterThan(10);
      expect(['baixo', 'medio', 'alto']).toContain(m.nivel);
    }
  });

  it('apagar menciona que não há desfazer e o backup', () => {
    const textos = risco({ tipo: 'apagar_transacoes', linhas: 1 })
      .mensagens.map(m => m.texto)
      .join(' ');
    expect(textos).toMatch(/desfazer/i);
    expect(textos).toMatch(/backup/i);
  });
});
