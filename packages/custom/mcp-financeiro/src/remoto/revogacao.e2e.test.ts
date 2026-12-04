import { afterEach, describe, expect, it } from 'vitest';

import { encerrar, encerrarPessoa, encerrarTodos } from './acessos';
import { criarGerenciadorEstado } from './estado-store';
import {
  chamarMcp,
  conectar,
  INICIALIZAR,
  renovar,
  subirServico,
} from './testes-util';
import type { Servico } from './testes-util';

let s: Servico;
afterEach(async () => {
  await s?.fechar();
});

// O CLI do Pedro é outro processo: aqui ele é um gerenciador próprio sobre o MESMO
// armazenamento, e o servidor só enxerga a mudança quando o cache de 30 s vence.
const comoCli = (servico: Servico) =>
  criarGerenciadorEstado(servico.store, { ttlMs: 0, agora: () => Date.now() });

const passarCache = (servico: Servico) => servico.avancarTempo(31_000);

describe('revogação de um acesso', () => {
  it('encerrar um acesso derruba só ele, dentro do prazo do cache', async () => {
    s = await subirServico();
    const pedro = await conectar(s, { rotulo: 'celular do Pedro' });
    const julia = await conectar(s, { rotulo: 'tablet' });
    expect((await chamarMcp(s, pedro.accessToken, INICIALIZAR)).status).toBe(
      200,
    );

    const cli = comoCli(s);
    const estado = await cli.ler();
    const idPedro = Object.entries(estado.acessos).find(
      ([, a]) => a.rotulo === 'celular do Pedro',
    )?.[0] as string;
    await cli.atualizar(e => encerrar(e, idPedro, 'manual', new Date()));

    passarCache(s);
    expect((await chamarMcp(s, pedro.accessToken, INICIALIZAR)).status).toBe(
      401,
    );
    expect((await chamarMcp(s, julia.accessToken, INICIALIZAR)).status).toBe(
      200,
    );
    expect((await renovar(s, pedro)).status).toBe(400);
  });

  it('encerrar todos invalida até os tokens já emitidos e o refresh', async () => {
    s = await subirServico();
    const a = await conectar(s);
    const b = await conectar(s, { rotulo: 'outro' });
    await comoCli(s).atualizar(e => encerrarTodos(e, new Date()));
    passarCache(s);
    for (const c of [a, b]) {
      expect((await chamarMcp(s, c.accessToken, INICIALIZAR)).status).toBe(401);
      expect((await renovar(s, c)).status).toBe(400);
    }
  });

  it('depois de encerrar tudo, uma nova autorização volta a funcionar', async () => {
    s = await subirServico();
    await conectar(s);
    await comoCli(s).atualizar(e =>
      encerrarTodos(e, new Date(Date.now() - 1000)),
    );
    s.avancarTempo(60_000);
    const novo = await conectar(s, { rotulo: 'reautorizado' });
    expect((await chamarMcp(s, novo.accessToken, INICIALIZAR)).status).toBe(
      200,
    );
  });

  it('remover uma pessoa encerra os acessos dela e preserva os da outra', async () => {
    s = await subirServico();
    const pedro = await conectar(s);
    s.definirEmailGoogle('julia@exemplo.com');
    const julia = await conectar(s, { rotulo: 'celular da Julia' });
    await comoCli(s).atualizar(e => encerrarPessoa(e, 'julia', new Date()));
    passarCache(s);
    expect((await chamarMcp(s, julia.accessToken, INICIALIZAR)).status).toBe(
      401,
    );
    expect((await chamarMcp(s, pedro.accessToken, INICIALIZAR)).status).toBe(
      200,
    );
  });
});

describe('expiração e reuso', () => {
  it('30 dias parado: expira sozinho e reativar é só autorizar de novo, sem recadastrar o conector', async () => {
    s = await subirServico();
    const c = await conectar(s);
    s.avancarTempo(31 * 86_400_000);
    const r = await renovar(s, c);
    expect(r.status).toBe(400);
    expect(
      ((await r.json()) as { error_description: string }).error_description,
    ).toContain('acesso expirado');
    const novo = await conectar(s, { rotulo: 'de novo' });
    expect((await chamarMcp(s, novo.accessToken, INICIALIZAR)).status).toBe(
      200,
    );
  });

  it('uso contínuo mantém o acesso vivo além de 30 dias', async () => {
    s = await subirServico();
    let c = await conectar(s);
    for (let i = 0; i < 4; i++) {
      s.avancarTempo(20 * 86_400_000);
      const r = await renovar(s, c);
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        access_token: string;
        refresh_token: string;
      };
      c = { ...c, accessToken: j.access_token, refreshToken: j.refresh_token };
    }
    expect((await chamarMcp(s, c.accessToken, INICIALIZAR)).status).toBe(200);
  });

  it('refresh reusado depois de 60 s encerra o acesso inteiro', async () => {
    s = await subirServico();
    const c = await conectar(s);
    s.avancarTempo(60_000 * 10);
    const r1 = await renovar(s, c);
    const novo = (await r1.json()) as { access_token: string };
    s.avancarTempo(61_000);
    expect((await renovar(s, c)).status).toBe(400);
    passarCache(s);
    expect((await chamarMcp(s, novo.access_token, INICIALIZAR)).status).toBe(
      401,
    );
  });
});
