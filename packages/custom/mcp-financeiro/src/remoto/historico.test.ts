import { describe, expect, it } from 'vitest';

import { buscarHistorico, formatarHistorico } from './historico';

const entrada = (extra: Record<string, unknown>) => ({
  jsonPayload: {
    servico: 'financas-mcp',
    ts: '2026-10-25T18:40:12.345Z',
    evento: 'consulta',
    rotulo: 'celular do Pedro',
    ferramenta: 'gasto_por_categoria',
    resultado: 'ok',
    ...extra,
  },
});

describe('formatarHistorico', () => {
  it('uma linha por evento: data/hora · evento · rótulo · ferramenta · resultado', () => {
    const [linha] = formatarHistorico([entrada({})]);
    expect(linha).toBe(
      '2026-10-25 18:40 · consulta · celular do Pedro · gasto_por_categoria · ok',
    );
  });

  it('inclui o motivo das recusas e usa "-" nos campos ausentes', () => {
    const [linha] = formatarHistorico([
      entrada({
        evento: 'recusado',
        rotulo: undefined,
        ferramenta: undefined,
        resultado: 'negado',
        motivo: 'token-invalido',
      }),
    ]);
    expect(linha).toBe(
      '2026-10-25 18:40 · recusado · - · - · negado (token-invalido)',
    );
  });

  it('ordena do mais antigo para o mais novo', () => {
    const linhas = formatarHistorico([
      entrada({ ts: '2026-10-25T20:00:00.000Z', ferramenta: 'contas' }),
      entrada({ ts: '2026-10-25T10:00:00.000Z', ferramenta: 'categorias' }),
    ]);
    expect(linhas[0]).toContain('categorias');
    expect(linhas[1]).toContain('contas');
  });

  it('ignora entradas de outros serviços ou fora do contrato, e NUNCA imprime campos extras', () => {
    const linhas = formatarHistorico([
      { jsonPayload: { servico: 'outro', evento: 'consulta' } },
      { textPayload: 'texto solto' },
      entrada({
        email: 'pedro@exemplo.com',
        ip: '203.0.113.9',
        valor: 12345,
        token: 'segredo',
      }),
    ]);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).not.toMatch(/pedro@|203\.0|12345|segredo/);
  });
});

describe('buscarHistorico', () => {
  it('chama o leitor de logs com a janela em dias e formata o JSON devolvido', async () => {
    let args: string[] = [];
    const linhas = await buscarHistorico(
      3,
      async a => {
        args = a;
        return JSON.stringify([entrada({})]);
      },
      'actual-financas',
    );
    expect(args).toEqual(
      expect.arrayContaining([
        'logging',
        'read',
        '--freshness=3d',
        '--format=json',
        '--project=actual-financas',
      ]),
    );
    expect(args.join(' ')).toContain('jsonPayload.servico="financas-mcp"');
    expect(linhas).toHaveLength(1);
  });

  it('saída ilegível do gcloud vira erro claro (sem despejar o conteúdo)', async () => {
    await expect(
      buscarHistorico(1, async () => 'não é json', 'p'),
    ).rejects.toThrow('histórico');
  });
});
