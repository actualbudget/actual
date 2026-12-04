#!/usr/bin/env node
// CLI de administração dos acessos remotos (spec 010). Roda na máquina do Pedro,
// autenticado pelo `gcloud`; não há endpoint administrativo na internet.
//   yarn workspace @actual-financas/custom acessos listar

import { execFile } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { promisify } from 'node:util';

import { executarComando } from '../src/remoto/acessos-cli.ts';
import { criarEstadoGcs } from '../src/remoto/estado-gcs.ts';
import { criarGerenciadorEstado } from '../src/remoto/estado-store.ts';
import { buscarHistorico } from '../src/remoto/historico.ts';

const executar = promisify(execFile);
const projeto = process.env.FINANCAS_MCP_PROJETO ?? 'actual-financas';
const bucket = process.env.FINANCAS_MCP_BUCKET ?? 'actual-financas-mcp-estado';

const gerenciador = criarGerenciadorEstado(
  criarEstadoGcs({
    bucket,
    obterToken: async () =>
      (await executar('gcloud', ['auth', 'print-access-token'])).stdout.trim(),
  }),
  { ttlMs: 0, agora: () => Date.now() },
);

const resultado = await executarComando(process.argv.slice(2), {
  gerenciador,
  agora: () => new Date(),
  confirmar: async pergunta => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const resposta = await rl.question(`${pergunta}: `);
    rl.close();
    return resposta.trim() === 'ENCERRAR';
  },
  historico: dias =>
    buscarHistorico(
      dias,
      async args =>
        (await executar('gcloud', args, { maxBuffer: 50 * 1024 * 1024 }))
          .stdout,
      projeto,
    ),
});

process.stdout.write(`${resultado.saida}\n`);
process.exit(resultado.codigo);
