import { createApp } from '#server/app';
import * as prefs from '#server/prefs';
import * as sheet from '#server/sheet';
import type { QueryState } from '#shared/query';

import { resolveName, unresolveName } from './util';

export type SpreadsheetHandlers = {
  'get-cell': typeof getCell;
  'get-cell-names': typeof getCellNames;
  'create-query': typeof createQuery;
};

// Expose functions to the client
export const app = createApp<SpreadsheetHandlers>();
app.method('get-cell', getCell);
app.method('get-cell-names', getCellNames);
app.method('create-query', createQuery);

async function getCell({
  sheetName,
  name,
}: {
  sheetName: string;
  name: string;
}) {
  const node = sheet.get()._getNode(resolveName(sheetName, name));
  return { name: node.name, value: node.value };
}

async function getCellNames({ sheetName }: { sheetName: string }) {
  const names = [];
  for (const name of sheet.get().getNodes().keys()) {
    const { sheet: nodeSheet, name: nodeName } = unresolveName(name);
    if (nodeSheet === sheetName) {
      names.push(nodeName);
    }
  }
  return names;
}

async function createQuery({
  sheetName,
  name,
  query,
  budgetId,
}: {
  sheetName: string;
  name: string;
  query: QueryState;
  budgetId?: string;
}) {
  if (budgetId !== undefined && budgetId !== prefs.getPrefs()?.id) {
    return 'wrong-budget';
  }

  const spreadsheet = sheet.get();
  if (!spreadsheet) {
    return 'no-spreadsheet';
  }

  // Always run it regardless of cache. We don't know anything has changed
  // between the cache value being saved and now
  spreadsheet.createQuery(sheetName, name, query);
  return 'ok';
}
