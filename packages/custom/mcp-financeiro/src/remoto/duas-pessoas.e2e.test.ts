import { afterEach, describe, expect, it } from 'vitest';

import { encerrar } from './acessos';
import { criarGerenciadorEstado } from './estado-store';
import {
  chamarFerramenta,
  chamarMcp,
  conectar,
  INICIALIZAR,
  irAteConsentimento,
  pkce,
  registrarCliente,
  subirServico,
} from './testes-util';
import type { Servico } from './testes-util';

let s: Servico;
afterEach(async () => {
  await s?.fechar();
});

async function conectarAmbos(servico: Servico) {
  servico.definirEmailGoogle('pedro@exemplo.com');
  const pedro = await conectar(servico, { rotulo: 'celular do Pedro' });
  servico.definirEmailGoogle('julia@exemplo.com');
  const julia = await conectar(servico, { rotulo: 'celular da Julia' });
  return { pedro, julia };
}

describe('Pedro e Julia, cada um com o seu acesso (História 3)', () => {
  it('dois acessos independentes, cada um com a sua pessoa e o seu rótulo', async () => {
    s = await subirServico();
    const { pedro, julia } = await conectarAmbos(s);
    expect(pedro.accessToken).not.toBe(julia.accessToken);

    const { estado } = await s.store.ler();
    const acessos = Object.values(estado.acessos);
    expect(acessos.map(a => `${a.pessoa}:${a.rotulo}`).sort()).toEqual([
      'julia:celular da Julia',
      'pedro:celular do Pedro',
    ]);
    for (const c of [pedro, julia]) {
      expect((await chamarMcp(s, c.accessToken, INICIALIZAR)).status).toBe(200);
    }
  });

  it('a Julia consulta e recebe o mesmo resultado do Pedro', async () => {
    s = await subirServico();
    const { pedro, julia } = await conectarAmbos(s);
    const args = { inicio: '2026-09-01', fim: '2026-09-30' };
    const doPedro = await (
      await chamarMcp(
        s,
        pedro.accessToken,
        chamarFerramenta('gasto_por_categoria', args),
      )
    ).text();
    const daJulia = await (
      await chamarMcp(
        s,
        julia.accessToken,
        chamarFerramenta('gasto_por_categoria', args),
      )
    ).text();
    expect(daJulia).toBe(doPedro);
  });

  it('encerrar o acesso de uma não derruba o da outra (nos dois sentidos)', async () => {
    s = await subirServico();
    const { pedro, julia } = await conectarAmbos(s);
    const cli = criarGerenciadorEstado(s.store, {
      ttlMs: 0,
      agora: () => Date.now(),
    });
    const idDe = async (rotulo: string) =>
      Object.entries((await cli.ler()).acessos).find(
        ([, a]) => a.rotulo === rotulo,
      )?.[0] as string;

    await cli.atualizar(e =>
      encerrar(e, idDe_sync(e, 'celular da Julia'), 'manual', new Date()),
    );
    s.avancarTempo(31_000);
    expect((await chamarMcp(s, julia.accessToken, INICIALIZAR)).status).toBe(
      401,
    );
    expect((await chamarMcp(s, pedro.accessToken, INICIALIZAR)).status).toBe(
      200,
    );

    // e o inverso, com uma nova autorização da Julia
    s.definirEmailGoogle('julia@exemplo.com');
    const julia2 = await conectar(s, { rotulo: 'tablet da Julia' });
    await cli.atualizar(e =>
      encerrar(e, idDe_sync(e, 'celular do Pedro'), 'manual', new Date()),
    );
    s.avancarTempo(31_000);
    expect((await chamarMcp(s, pedro.accessToken, INICIALIZAR)).status).toBe(
      401,
    );
    expect((await chamarMcp(s, julia2.accessToken, INICIALIZAR)).status).toBe(
      200,
    );
    expect(await idDe('tablet da Julia')).toBeTruthy();
  });

  it('o histórico distingue quem consultou pelo rótulo, sem e-mail', async () => {
    s = await subirServico();
    const { pedro, julia } = await conectarAmbos(s);
    await chamarMcp(s, pedro.accessToken, chamarFerramenta('contas'));
    await chamarMcp(s, julia.accessToken, chamarFerramenta('categorias'));
    const linhas = s.auditoria
      .filter(l => l.includes('"evento":"consulta"'))
      .map(l => JSON.parse(l) as Record<string, string>);
    expect(linhas.find(l => l.ferramenta === 'contas')?.rotulo).toBe(
      'celular do Pedro',
    );
    expect(linhas.find(l => l.ferramenta === 'categorias')?.rotulo).toBe(
      'celular da Julia',
    );
    expect(s.auditoria.join('\n')).not.toMatch(/@exemplo\.com/);
  });

  it('um terceiro e-mail é recusado, sem criar acesso', async () => {
    s = await subirServico();
    await conectarAmbos(s);
    s.definirEmailGoogle('terceiro@exemplo.com');
    const id = await registrarCliente(s);
    const passo = await irAteConsentimento(s, id, pkce());
    expect(passo.resposta.status).toBe(403);
    expect(passo.html).toContain('Esta conta não tem acesso.');
    expect(passo.html).toContain('fale com o Pedro');
    expect(passo.html).not.toMatch(/exemplo\.com/);
    expect(Object.keys((await s.store.ler()).estado.acessos)).toHaveLength(2);
  });

  it('o nome sugerido para o acesso usa o nome da pessoa com inicial maiúscula', async () => {
    s = await subirServico();
    s.definirEmailGoogle('julia@exemplo.com');
    const id = await registrarCliente(s);
    const passo = await irAteConsentimento(s, id, pkce());
    expect(passo.html).toContain('value="celular de Julia"');
  });

  it('com a Julia fora da lista, só o acesso dela cai', async () => {
    s = await subirServico();
    const { pedro, julia } = await conectarAmbos(s);
    s.definirPessoas(JSON.stringify({ pedro: 'pedro@exemplo.com' }));
    expect((await chamarMcp(s, julia.accessToken, INICIALIZAR)).status).toBe(
      401,
    );
    expect((await chamarMcp(s, pedro.accessToken, INICIALIZAR)).status).toBe(
      200,
    );
  });
});

/** Procura o id pelo rótulo dentro de um estado já lido (síncrono, para usar em `atualizar`). */
function idDe_sync(
  estado: { acessos: Record<string, { rotulo: string }> },
  rotulo: string,
): string {
  const achado = Object.entries(estado.acessos).find(
    ([, a]) => a.rotulo === rotulo,
  );
  if (!achado) {
    throw new Error(`acesso não encontrado: ${rotulo}`);
  }
  return achado[0];
}
