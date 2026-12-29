import type { TFunction } from 'i18next';

export type Assignment = {
  line: number;
  name: string;
  formula: string;
  internalName: string;
  expression: string;
};

export function calculationError(line: number, message: string) {
  return Object.assign(new Error(message), { line });
}

const statementTokens = /"(?:[^"\\]|\\.)*"|\/\/.*|[()]/g;

export function earlierCalculations(prefix: string) {
  const names: string[] = [];
  let depth = 0;
  let pending: string | undefined;
  for (const raw of prefix.split('\n').slice(0, -1)) {
    if (depth === 0) pending = /^\s*([a-z_]\w*)\s*=/i.exec(raw)?.[1];
    raw.replace(statementTokens, token => {
      if (token === '(') depth++;
      if (token === ')') depth = Math.max(0, depth - 1);
      return token;
    });
    if (depth === 0 && pending && !/^(true|false)$/i.test(pending)) {
      names.push(pending);
    }
  }
  return names;
}

// Keep quoted query names and comments out of parenthesis counting.
export function parseAssignments(source: string, t: TFunction): Assignment[] {
  const declarations: Omit<Assignment, 'expression'>[] = [];
  const names = new Map<string, number>();
  let statement = '';
  let depth = 0;
  let line = 1;
  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    const part = raw
      .replace(statementTokens, token => {
        if (token.startsWith('//')) return '';
        if (token === '(') depth++;
        if (token === ')') depth--;
        if (depth < 0) {
          throw calculationError(
            index + 1,
            t('Unexpected closing parenthesis on line {{line}}.', {
              line: index + 1,
            }),
          );
        }
        return token;
      })
      .trim();
    if (!part) continue;
    if (!statement) line = index + 1;
    statement = statement ? statement + ' ' + part : part;
    if (depth) continue;
    const match = /^([a-z_]\w*)\s*=\s*(.+)$/i.exec(statement);
    if (!match || /^(true|false)$/i.test(match[1])) {
      throw calculationError(
        line,
        t('Expected a calculation name and expression on line {{line}}.', {
          line,
        }),
      );
    }
    const [, name, body] = match;
    const key = name.toUpperCase();
    if (names.has(key)) {
      throw calculationError(
        line,
        t('Duplicate calculation "{{name}}" on line {{line}}.', { name, line }),
      );
    }
    names.set(key, line);
    declarations.push({
      line,
      name,
      formula: '=' + body,
      internalName: '_actual_' + key,
    });
    statement = '';
  }
  if (depth) {
    throw calculationError(
      line,
      t('Unclosed parenthesis on line {{line}}.', { line }),
    );
  }
  if (!declarations.length) {
    throw calculationError(line, t('Enter a calculation.'));
  }
  return declarations.map(declaration => {
    const { line, formula } = declaration;
    // Leave strings, scientific notation, booleans and function calls to HyperFormula.
    const expression = formula.replace(
      /"(?:[^"\\]|\\.)*"|(?:\d+\.?\d*|\.\d+)[eE][+-]?\d+|[a-z_][\w.]*/gi,
      (name: string, offset: number) => {
        if (
          !/^[a-z_]/i.test(name) ||
          /^(true|false)$/i.test(name) ||
          /^\s*\(/.test(formula.slice(offset + name.length))
        ) {
          return name;
        }
        const key = name.toUpperCase();
        const defined = names.get(key);
        if (defined === undefined) {
          throw calculationError(
            line,
            t('Unknown calculation "{{name}}" on line {{line}}.', {
              name,
              line,
            }),
          );
        }
        if (defined === line) {
          throw calculationError(
            line,
            t('Calculation "{{name}}" references itself on line {{line}}.', {
              name,
              line,
            }),
          );
        }
        if (defined > line) {
          throw calculationError(
            line,
            t('Define "{{name}}" before using it on line {{line}}.', {
              name,
              line,
            }),
          );
        }
        return '_actual_' + key;
      },
    );
    return { ...declaration, expression };
  });
}
