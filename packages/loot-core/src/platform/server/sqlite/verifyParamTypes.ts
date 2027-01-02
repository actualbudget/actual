import type { SqlParam } from './types';

// What may be bound to a statement, on every engine. `sql` (text or a
// prepared statement) is only named in the error.
export function verifyParamTypes(sql: unknown, params: SqlParam[] = []) {
  for (const value of params) {
    if (
      typeof value !== 'string' &&
      typeof value !== 'number' &&
      value !== null
    ) {
      throw new Error('Invalid field type ' + value + ' for sql ' + sql);
    }
  }
}
