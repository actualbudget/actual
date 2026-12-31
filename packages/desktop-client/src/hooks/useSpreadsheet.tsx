import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useMemo } from 'react';

import { listen, send } from '@actual-app/core/platform/client/connection';
import type { Query } from '@actual-app/core/shared/query';
import { LRUCache } from 'lru-cache';

type SpreadsheetContextValue = ReturnType<typeof makeSpreadsheet>;
const SpreadsheetContext = createContext<SpreadsheetContextValue | undefined>(
  undefined,
);

export function useSpreadsheet() {
  const context = useContext(SpreadsheetContext);
  if (!context) {
    throw new Error('useSpreadsheet must be used within a SpreadsheetProvider');
  }
  return context;
}

// TODO: Make this generic and replace the Binding type in the desktop-client package.
type Binding = string | { name: string; query?: Query | undefined };

type CellCacheValue = { name: string; value: string | number | boolean | null };
type CellCache = { [name: string]: Promise<CellCacheValue | null> | null };
type CellObserverCallback = (node: CellCacheValue) => void;
type CellObservers = { [name: string]: CellObserverCallback[] };

const GLOBAL_SHEET_NAME = '__global';

function makeSpreadsheet() {
  const cellObservers: CellObservers = {};
  const LRUValueCache = new LRUCache<string, CellCacheValue>({ max: 1200 });
  const cellCache: CellCache = {};
  const cellQueries = new Map<
    string,
    { sheetName: string; name: string; query: Query }
  >();
  let observersDisabled = false;

  class Spreadsheet {
    observeCell(name: string, callback: CellObserverCallback): () => void {
      if (!cellObservers[name]) {
        cellObservers[name] = [];
      }
      cellObservers[name].push(callback);

      return () => {
        cellObservers[name] = cellObservers[name].filter(cb => cb !== callback);

        if (cellObservers[name].length === 0) {
          cellCache[name] = null;
          cellQueries.delete(name);
        }
      };
    }

    disableObservers(): void {
      observersDisabled = true;
    }

    enableObservers(): void {
      observersDisabled = false;
    }

    prewarmCache(name: string, value: CellCacheValue): void {
      LRUValueCache.set(name, value);
    }

    listen(): () => void {
      const unlistenReconnected = listen('backend-reconnected', event => {
        for (const { sheetName, name, query } of cellQueries.values()) {
          void this.createQuery(sheetName, name, query, event.budgetId);
        }
      });

      const unlistenCellsChanged = listen('cells-changed', event => {
        if (!observersDisabled) {
          // TODO: batch react so only renders once
          event.forEach(node => {
            const observers = cellObservers[node.name];
            if (observers) {
              observers.forEach(func => func(node));
              cellCache[node.name] = Promise.resolve(node);
              LRUValueCache.set(node.name, node);
            } else if (LRUValueCache.has(node.name)) {
              // Keep cached values fresh for views that require remount later
              LRUValueCache.set(node.name, node);
            }
          });
        }
      });

      return () => {
        unlistenReconnected();
        unlistenCellsChanged();
      };
    }

    bind(
      sheetName: string = GLOBAL_SHEET_NAME,
      binding: Binding,
      callback: CellObserverCallback,
    ): () => void {
      binding = typeof binding === 'string' ? { name: binding } : binding;

      const resolvedName = `${sheetName}!${binding.name}`;

      if (binding.query) {
        void this.createQuery(sheetName, binding.name, binding.query);
        cellQueries.set(resolvedName, {
          sheetName,
          name: binding.name,
          query: binding.query,
        });
      }

      const cleanup = this.observeCell(resolvedName, callback);

      // Always synchronously call with the existing value if it has one.
      // This is a display optimization to avoid flicker. The LRU cache
      // will keep a number of recent nodes in memory.
      if (LRUValueCache.has(resolvedName)) {
        const node = LRUValueCache.get(resolvedName);
        if (node) {
          callback(node);
        }
      }

      const existing = cellCache[resolvedName];
      if (existing) {
        void existing.then(result => {
          if (result && cellCache[resolvedName] === existing) {
            callback(result);
          }
        });
      } else {
        const req = this.get(sheetName, binding.name).catch(error => {
          console.error('Error loading spreadsheet cell:', error);
          return null;
        });
        cellCache[resolvedName] = req;

        void req.then(result => {
          // A cells-changed event may have already delivered a newer value.
          if (cellCache[resolvedName] !== req) {
            return;
          }
          if (!result) {
            cellCache[resolvedName] = null;
            return;
          }
          LRUValueCache.set(resolvedName, result);
          callback(result);
        });
      }

      return cleanup;
    }

    async waitForBoundCell(sheetName: string, name: string) {
      const key = `${sheetName}!${name}`;
      // A rebind or cells-changed event can replace the read while we wait.
      let request = cellCache[key];
      while (request) {
        const result = await request;
        if (cellCache[key] === request) {
          return result != null;
        }
        request = cellCache[key];
      }
      return false;
    }

    get(sheetName: string, name: string) {
      return send('get-cell', { sheetName, name });
    }

    getCellNames(sheetName: string) {
      return send('get-cell-names', { sheetName });
    }

    createQuery(
      sheetName: string,
      name: string,
      query: Query,
      budgetId?: string,
    ) {
      return send('create-query', {
        sheetName,
        name,
        query: query.serialize(),
        budgetId,
      });
    }
  }

  return new Spreadsheet();
}

type SpreadsheetProviderProps = {
  children: ReactNode;
};

export function SpreadsheetProvider({ children }: SpreadsheetProviderProps) {
  const spreadsheet = useMemo(() => makeSpreadsheet(), []);

  useEffect(() => {
    return spreadsheet.listen();
  }, [spreadsheet]);

  return (
    <SpreadsheetContext.Provider value={spreadsheet}>
      {children}
    </SpreadsheetContext.Provider>
  );
}
