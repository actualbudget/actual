import { describe, expect, it } from 'vitest';

import { estadoVazio } from '../remoto/acessos';
import {
  criarEstadoEmMemoria,
  criarGerenciadorEstado,
} from '../remoto/estado-store';

import { criarInterruptorDoEstado, INTERRUPTOR_LIGADO } from './interruptor';

describe('interruptor de escrita', () => {
  it('o caminho local (sem estado) vive ligado', async () => {
    expect(await INTERRUPTOR_LIGADO.habilitada()).toBe(true);
  });

  it('lê escritaHabilitada do estado e acompanha a mudança quando o cache vence (≤ 30 s)', async () => {
    let agora = 0;
    const store = criarEstadoEmMemoria(estadoVazio());
    const gerenciador = criarGerenciadorEstado(store, {
      ttlMs: 30_000,
      agora: () => agora,
    });
    const interruptor = criarInterruptorDoEstado(gerenciador);

    expect(await interruptor.habilitada()).toBe(true);

    const externo = criarGerenciadorEstado(store, {
      ttlMs: 0,
      agora: () => agora,
    });
    await externo.atualizar(e => ({ ...e, escritaHabilitada: false }));
    agora = 10_000;
    expect(await interruptor.habilitada()).toBe(true); // ainda no cache
    agora = 31_000;
    expect(await interruptor.habilitada()).toBe(false);
  });

  it('falha de leitura do estado desliga a escrita (falha fechada)', async () => {
    const interruptor = criarInterruptorDoEstado({
      ler: async () => {
        throw new Error('GCS fora');
      },
      atualizar: async () => estadoVazio(),
    });
    expect(await interruptor.habilitada()).toBe(false);
  });
});
