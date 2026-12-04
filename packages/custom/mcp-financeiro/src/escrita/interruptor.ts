// Interruptor operacional de escrita (spec 010, RF-037): desliga TODAS as
// ferramentas de escrita sem alterar código, mantendo as consultas. Não afeta o
// uso normal; existe para emergência (aparelho comprometido, IA se comportando mal).

import type { GerenciadorEstado } from '../remoto/estado-store.ts';

export type Interruptor = { habilitada(): Promise<boolean> };

/** Caminho local (Claude Code no Mac): não há estado compartilhado, vive ligado. */
export const INTERRUPTOR_LIGADO: Interruptor = { habilitada: async () => true };

/** Lê `escritaHabilitada` do estado dos acessos (cache de até 30 s). Falha fechada. */
export function criarInterruptorDoEstado(
  gerenciador: GerenciadorEstado,
): Interruptor {
  return {
    async habilitada() {
      try {
        return (await gerenciador.ler()).escritaHabilitada;
      } catch {
        return false;
      }
    },
  };
}
