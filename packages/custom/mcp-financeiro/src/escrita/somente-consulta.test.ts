import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';

import { criarAuditoria } from '../remoto/auditoria';
import { createFinancasServer } from '../server';
import type { BudgetSource } from '../source';
import { ALLOWED_TOOLS } from '../tool-surface';

import { criarEscritorFalso } from './escritor-falso';
import { INTERRUPTOR_LIGADO } from './interruptor';

const fonte: BudgetSource = {
  loadTransactions: async () => [],
  listAccounts: async () => [
    { id: 'a', name: 'Conta', balance: 1, closed: false },
  ],
  listCategories: async () => [
    { name: 'Mercado', group: 'Despesas', isIncome: false },
  ],
  close: async () => undefined,
};

describe('consulta nunca escreve (CS-016, A8)', () => {
  it('percorre TODAS as ferramentas de consulta com um escritor que registra qualquer chamada: zero', async () => {
    const escritor = criarEscritorFalso();
    const server = createFinancasServer(fonte, {
      escrita: {
        escritor: async () => escritor,
        interruptor: INTERRUPTOR_LIGADO,
        auditoria: criarAuditoria({ escrever: () => undefined }),
      },
    });
    const client = new Client({ name: 't', version: '0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);

    const periodo = { inicio: '2026-09-01', fim: '2026-09-30' };
    const argumentos: Record<string, Record<string, unknown>> = {
      contas: {},
      categorias: {},
      gasto_por_categoria: periodo,
      comparar_periodos: {
        ...periodo,
        inicio_anterior: '2026-08-01',
        fim_anterior: '2026-08-31',
      },
      transacoes: periodo,
      sem_categoria: periodo,
      fluxo_e_sobra: periodo,
    };
    expect(Object.keys(argumentos).sort()).toEqual([...ALLOWED_TOOLS].sort());

    for (const nome of ALLOWED_TOOLS) {
      const r = await client.callTool({
        name: nome,
        arguments: argumentos[nome],
      });
      expect(r.isError, nome).not.toBe(true);
    }
    expect(escritor.chamadas).toEqual([]);
  });

  it('todas as ferramentas de consulta seguem readOnlyHint=true mesmo com a escrita ligada', async () => {
    const server = createFinancasServer(fonte, {
      escrita: {
        escritor: async () => criarEscritorFalso(),
        interruptor: INTERRUPTOR_LIGADO,
        auditoria: criarAuditoria({ escrever: () => undefined }),
      },
    });
    const client = new Client({ name: 't', version: '0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    const { tools } = await client.listTools();
    for (const nome of ALLOWED_TOOLS) {
      expect(tools.find(t => t.name === nome)?.annotations?.readOnlyHint).toBe(
        true,
      );
    }
  });
});
