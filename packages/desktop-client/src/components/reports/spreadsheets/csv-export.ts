// Use the browser ESM build: the default `csv-stringify/sync` entry pulls in
// the Node build (which imports `stream`), breaking the lazy-loaded reports
// chunk in the browser bundle. The browser ESM build is self-contained.
import { stringify as csvStringify } from 'csv-stringify/browser/esm/sync';

const FORMULA_TRIGGERS = /^[=+\-@\t\r]/;

export type CsvCell = string | number;

export function stringifyCsv(columns: string[], rows: CsvCell[][]): string {
  return csvStringify(rows, {
    // Without a BOM, Excel on Windows reads the UTF-8 as the system ANSI code
    // page and corrupts accented text, such as translated column names.
    bom: true,
    header: true,
    columns,
    cast: {
      string: (value: string) =>
        FORMULA_TRIGGERS.test(value) ? "'" + value : value,
    },
  });
}
