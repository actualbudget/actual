import { describe, expect, it } from 'vitest';

import { conceder, estadoVazio, REGRAS_PADRAO } from './acessos';
import type { Estado } from './acessos';
import { executarComando } from './acessos-cli';
import type { DependenciasCli } from './acessos-cli';
import { criarEstadoEmMemoria, criarGerenciadorEstado } from './estado-store';

const T0 = new Date('2026-10-25T12:00:00Z');

function estadoCom(
  ...acessos: { id: string; rotulo: string; pessoa: string }[]
): Estado {
  let e = estadoVazio();
  for (const a of acessos) {
    e = conceder(
      e,
      { ...a, cliente: 'Claude', now: T0, refreshHash: `sha256:${a.id}` },
      REGRAS_PADRAO,
    );
  }
  return e;
}

function montar(estado: Estado, extra: Partial<DependenciasCli> = {}) {
  const store = criarEstadoEmMemoria(estado);
  const deps: DependenciasCli = {
    gerenciador: criarGerenciadorEstado(store, { ttlMs: 0, agora: () => 0 }),
    agora: () => new Date('2026-10-26T12:00:00Z'),
    confirmar: async () => true,
    historico: async () => ['linha do histórico'],
    ...extra,
  };
  return { deps, store, estado: async () => (await store.ler()).estado };
}

const DOIS = estadoCom(
  { id: 'a_pedro1', rotulo: 'celular do Pedro', pessoa: 'pedro' },
  { id: 'a_julia1', rotulo: 'celular da Julia', pessoa: 'julia' },
);

describe('listar', () => {
  it('mostra id, rótulo, pessoa, cliente e estado, sem hashes', async () => {
    const t = montar(DOIS);
    const r = await executarComando(['listar'], t.deps);
    expect(r.codigo).toBe(0);
    for (const trecho of [
      'a_pedro1',
      'celular do Pedro',
      'pedro',
      'a_julia1',
      'celular da Julia',
      'Claude',
      'ativo',
    ]) {
      expect(r.saida).toContain(trecho);
    }
    expect(r.saida).not.toContain('sha256');
  });

  it('sem acessos', async () => {
    const r = await executarComando(['listar'], montar(estadoVazio()).deps);
    expect(r.saida).toContain('Nenhum acesso');
    expect(r.codigo).toBe(0);
  });

  it('marca como expirado o que passou do prazo', async () => {
    const t = montar(DOIS, { agora: () => new Date('2026-12-30T12:00:00Z') });
    expect((await executarComando(['listar'], t.deps)).saida).toContain(
      'expirado',
    );
  });
});

describe('encerrar', () => {
  it('por id: encerra só aquele e avisa quando vale', async () => {
    const t = montar(DOIS);
    const r = await executarComando(['encerrar', 'a_pedro1'], t.deps);
    expect(r.codigo).toBe(0);
    expect(r.saida).toContain('Encerrado: celular do Pedro (a_pedro1)');
    expect(r.saida).toMatch(/1 min/);
    const e = await t.estado();
    expect(e.acessos.a_pedro1?.estado).toBe('encerrado');
    expect(e.acessos.a_pedro1?.motivoEncerramento).toBe('manual');
    expect(e.acessos.a_julia1?.estado).toBe('ativo');
  });

  it('por rótulo, sem diferenciar maiúsculas', async () => {
    const t = montar(DOIS);
    const r = await executarComando(['encerrar', 'CELULAR DA JULIA'], t.deps);
    expect(r.codigo).toBe(0);
    expect((await t.estado()).acessos.a_julia1?.estado).toBe('encerrado');
  });

  it('rótulo ambíguo: lista os candidatos, NÃO encerra nada, código 3', async () => {
    const t = montar(
      estadoCom(
        { id: 'a_x1', rotulo: 'celular', pessoa: 'pedro' },
        { id: 'a_x2', rotulo: 'celular', pessoa: 'julia' },
      ),
    );
    const r = await executarComando(['encerrar', 'celular'], t.deps);
    expect(r.codigo).toBe(3);
    expect(r.saida).toContain('a_x1');
    expect(r.saida).toContain('a_x2');
    expect(
      Object.values((await t.estado()).acessos).every(
        a => a.estado === 'ativo',
      ),
    ).toBe(true);
  });

  it('inexistente ou já encerrado: código 1 e mensagem', async () => {
    const t = montar(DOIS);
    const r = await executarComando(['encerrar', 'nao-existe'], t.deps);
    expect(r.codigo).toBe(1);
    expect(r.saida).toContain('Nenhum acesso ativo');
    await executarComando(['encerrar', 'a_pedro1'], t.deps);
    expect(
      (await executarComando(['encerrar', 'a_pedro1'], t.deps)).codigo,
    ).toBe(1);
  });

  it('sem argumento mostra o uso', async () => {
    const r = await executarComando(['encerrar'], montar(DOIS).deps);
    expect(r.codigo).toBe(1);
    expect(r.saida).toContain('Uso:');
  });
});

describe('encerrar-todos', () => {
  it('pede confirmação; confirmada, encerra tudo e marca revogadoAntesDe', async () => {
    const t = montar(DOIS);
    const r = await executarComando(['encerrar-todos'], t.deps);
    expect(r.codigo).toBe(0);
    expect(r.saida).toContain('2 acessos encerrados');
    const e = await t.estado();
    expect(e.revogadoAntesDe).not.toBeNull();
    expect(Object.values(e.acessos).every(a => a.estado === 'encerrado')).toBe(
      true,
    );
  });

  it('recusada a confirmação, nada muda e o código é 1', async () => {
    const t = montar(DOIS, { confirmar: async () => false });
    const r = await executarComando(['encerrar-todos'], t.deps);
    expect(r.codigo).toBe(1);
    expect(r.saida).toContain('Cancelado');
    expect((await t.estado()).revogadoAntesDe).toBeNull();
  });

  it('--sim pula a pergunta', async () => {
    let perguntou = false;
    const t = montar(DOIS, {
      confirmar: async () => {
        perguntou = true;
        return false;
      },
    });
    const r = await executarComando(['encerrar-todos', '--sim'], t.deps);
    expect(r.codigo).toBe(0);
    expect(perguntou).toBe(false);
  });
});

describe('pessoa-remover', () => {
  it('encerra os acessos da pessoa e lembra de tirar a chave do secret', async () => {
    const t = montar(DOIS);
    const r = await executarComando(['pessoa-remover', 'julia'], t.deps);
    expect(r.codigo).toBe(0);
    expect(r.saida).toContain('1 acesso de julia');
    expect(r.saida).toContain('financas-mcp-pessoas');
    const e = await t.estado();
    expect(e.acessos.a_julia1?.motivoEncerramento).toBe('pessoa-removida');
    expect(e.acessos.a_pedro1?.estado).toBe('ativo');
  });
});

describe('historico e erros', () => {
  it('historico repassa os dias pedidos e imprime as linhas', async () => {
    let dias = 0;
    const t = montar(DOIS, {
      historico: async d => {
        dias = d;
        return ['2026-10-25 18:40 · consulta · celular do Pedro · contas · ok'];
      },
    });
    const r = await executarComando(['historico', '--dias', '3'], t.deps);
    expect(dias).toBe(3);
    expect(r.saida).toContain('celular do Pedro');
    expect((await executarComando(['historico'], t.deps)).codigo).toBe(0);
  });

  it('comando desconhecido mostra o uso (código 1)', async () => {
    const r = await executarComando(['dancar'], montar(DOIS).deps);
    expect(r.codigo).toBe(1);
    expect(r.saida).toContain('Uso:');
  });

  it('falha de acesso ao estado vira código 2 com mensagem genérica, sem detalhes', async () => {
    const t = montar(DOIS);
    t.deps.gerenciador = {
      ler: async () => {
        throw new Error('GCS: segredo-interno 403');
      },
      atualizar: async () => {
        throw new Error('GCS: segredo-interno 403');
      },
    };
    const r = await executarComando(['listar'], t.deps);
    expect(r.codigo).toBe(2);
    expect(r.saida).toContain('gcloud auth login');
    expect(r.saida).not.toContain('segredo-interno');
  });
});

describe('escrita desligar | ligar | status', () => {
  it('desligar grava escritaHabilitada=false e avisa que vale em até 30 s', async () => {
    const t = montar(DOIS);
    const r = await executarComando(['escrita', 'desligar'], t.deps);
    expect(r.codigo).toBe(0);
    expect(r.saida).toContain('DESLIGADAS');
    expect(r.saida).toContain('Consultas seguem');
    expect((await t.estado()).escritaHabilitada).toBe(false);
  });

  it('ligar restaura; status mostra o estado atual sem alterar', async () => {
    const t = montar(DOIS);
    await executarComando(['escrita', 'desligar'], t.deps);
    expect(
      (await executarComando(['escrita', 'status'], t.deps)).saida,
    ).toContain('DESLIGADAS');
    expect(
      (await executarComando(['escrita', 'ligar'], t.deps)).saida,
    ).toContain('ligadas');
    expect((await t.estado()).escritaHabilitada).toBe(true);
    expect(
      (await executarComando(['escrita', 'status'], t.deps)).saida,
    ).toContain('ligadas');
  });

  it('subcomando ausente ou desconhecido mostra o uso', async () => {
    expect((await executarComando(['escrita'], montar(DOIS).deps)).codigo).toBe(
      1,
    );
    expect(
      (await executarComando(['escrita', 'talvez'], montar(DOIS).deps)).codigo,
    ).toBe(1);
  });
});
