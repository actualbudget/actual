// Histórico de acessos lido do Cloud Logging (spec 010, História 2, cenário 6).
// Só os campos do contrato de auditoria são impressos: o que mais vier na
// entrada é ignorado, por mais que alguém tenha tentado gravar.

type Entrada = { jsonPayload?: Record<string, unknown> };

const texto = (valor: unknown, limite = 60): string | undefined =>
  typeof valor === 'string' && valor !== ''
    ? valor.slice(0, limite)
    : undefined;

export function formatarHistorico(entradas: unknown[]): string[] {
  const linhas: { ts: string; linha: string }[] = [];
  for (const bruta of entradas) {
    const p = (bruta as Entrada | null)?.jsonPayload;
    if (!p || p.servico !== 'financas-mcp') {
      continue;
    }
    const ts = texto(p.ts, 30);
    const evento = texto(p.evento);
    const resultado = texto(p.resultado);
    if (!ts || !evento || !resultado) {
      continue;
    }
    const motivo = texto(p.motivo);
    linhas.push({
      ts,
      linha: [
        `${ts.slice(0, 10)} ${ts.slice(11, 16)}`,
        evento,
        texto(p.rotulo) ?? '-',
        texto(p.ferramenta) ?? '-',
        motivo ? `${resultado} (${motivo})` : resultado,
      ].join(' · '),
    });
  }
  return linhas.sort((a, b) => a.ts.localeCompare(b.ts)).map(l => l.linha);
}

/** `rodarGcloud` executa o `gcloud` com os argumentos dados e devolve o stdout. */
export async function buscarHistorico(
  dias: number,
  rodarGcloud: (args: string[]) => Promise<string>,
  projeto: string,
): Promise<string[]> {
  const saida = await rodarGcloud([
    'logging',
    'read',
    'jsonPayload.servico="financas-mcp"',
    `--freshness=${dias}d`,
    '--format=json',
    `--project=${projeto}`,
  ]);
  let entradas: unknown;
  try {
    entradas = JSON.parse(saida);
  } catch {
    throw new Error(
      'Não foi possível ler o histórico: saída inesperada do gcloud.',
    );
  }
  if (!Array.isArray(entradas)) {
    throw new Error(
      'Não foi possível ler o histórico: saída inesperada do gcloud.',
    );
  }
  return formatarHistorico(entradas);
}
