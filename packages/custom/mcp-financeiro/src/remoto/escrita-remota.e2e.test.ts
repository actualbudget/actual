import { afterEach, describe, expect, it } from 'vitest';

import { criarEscritorFalso } from '../escrita/escritor-falso';

import { escritaDesligada, escritaLigada } from './acessos';
import { criarGerenciadorEstado } from './estado-store';
import {
  chamarFerramenta,
  chamarMcp,
  conectar,
  INICIALIZAR,
  LISTAR_FERRAMENTAS,
  subirServico,
} from './testes-util';
import type { Servico } from './testes-util';

let s: Servico;
afterEach(async () => {
  await s?.fechar();
});

const cli = (servico: Servico) =>
  criarGerenciadorEstado(servico.store, { ttlMs: 0, agora: () => Date.now() });

describe('escrita pelo serviço remoto (história 4)', () => {
  it('o cliente remoto vê as ferramentas de escrita e grava, com o rótulo do acesso na auditoria', async () => {
    const escritor = criarEscritorFalso();
    s = await subirServico({ escritor });
    const c = await conectar(s, { rotulo: 'celular do Pedro' });

    const lista = (await (
      await chamarMcp(s, c.accessToken, LISTAR_FERRAMENTAS)
    ).json()) as { result: { tools: { name: string }[] } };
    const nomes = lista.result.tools.map(t => t.name);
    expect(nomes).toEqual(
      expect.arrayContaining([
        'gasto_por_categoria',
        'categorizar_transacoes',
        'apagar_transacoes',
      ]),
    );

    const r = await chamarMcp(
      s,
      c.accessToken,
      chamarFerramenta('categorizar_transacoes', {
        itens: [{ transacao_id: 't1', categoria: 'Mercado' }],
      }),
    );
    const corpo = JSON.parse(
      ((await r.json()) as { result: { content: { text: string }[] } }).result
        .content[0]?.text ?? '{}',
    );
    expect(corpo).toMatchObject({
      ok: true,
      simulado: false,
      efeito: { alteradas: 1 },
    });
    expect(escritor.mutacoes()).toEqual(['categorizar']);

    const linha = s.auditoria
      .map(l => JSON.parse(l) as Record<string, unknown>)
      .find(l => l.evento === 'escrita');
    expect(linha).toMatchObject({
      rotulo: 'celular do Pedro',
      operacao: 'categorizar_transacoes',
      quantidade: 1,
      resultado: 'ok',
    });
    expect(s.auditoria.join('\n')).not.toMatch(/t1|Mercado|pedro@/);
  });

  it('sem escritor configurado, o serviço publica só as ferramentas de consulta', async () => {
    s = await subirServico();
    const c = await conectar(s);
    const lista = (await (
      await chamarMcp(s, c.accessToken, LISTAR_FERRAMENTAS)
    ).json()) as { result: { tools: { name: string }[] } };
    expect(lista.result.tools).toHaveLength(7);
  });

  it('interruptor desligado pelo CLI: as escritas falham em até 30 s e as consultas seguem', async () => {
    const escritor = criarEscritorFalso();
    s = await subirServico({ escritor });
    const c = await conectar(s);
    await cli(s).atualizar(e => escritaDesligada(e));
    s.avancarTempo(31_000);

    const r = await chamarMcp(
      s,
      c.accessToken,
      chamarFerramenta('apagar_transacoes', { ids: ['t1'] }),
    );
    const resultado = (
      (await r.json()) as {
        result: { isError?: boolean; content: { text: string }[] };
      }
    ).result;
    expect(resultado.isError).toBe(true);
    expect(resultado.content[0]?.text).toContain('desligadas');
    expect(escritor.mutacoes()).toEqual([]);
    expect((await chamarMcp(s, c.accessToken, INICIALIZAR)).status).toBe(200);

    await cli(s).atualizar(e => escritaLigada(e));
    s.avancarTempo(31_000);
    const de_novo = await chamarMcp(
      s,
      c.accessToken,
      chamarFerramenta('criar_grupo', { nome: 'X' }),
    );
    expect(
      ((await de_novo.json()) as { result: { isError?: boolean } }).result
        .isError,
    ).not.toBe(true);
  });

  it('sem token, escrever é impossível: 401 e nenhuma gravação', async () => {
    const escritor = criarEscritorFalso();
    s = await subirServico({ escritor });
    const r = await chamarMcp(
      s,
      null,
      chamarFerramenta('apagar_transacoes', { ids: ['t1'] }),
    );
    expect(r.status).toBe(401);
    expect(escritor.chamadas).toEqual([]);
  });

  it('acesso encerrado não escreve mais', async () => {
    const escritor = criarEscritorFalso();
    s = await subirServico({ escritor });
    const c = await conectar(s);
    await cli(s).atualizar(e => ({
      ...e,
      revogadoAntesDe: new Date(Date.now() + 60_000).toISOString(),
    }));
    s.avancarTempo(31_000);
    const r = await chamarMcp(
      s,
      c.accessToken,
      chamarFerramenta('apagar_transacoes', { ids: ['t1'] }),
    );
    expect(r.status).toBe(401);
    expect(escritor.mutacoes()).toEqual([]);
  });
});
