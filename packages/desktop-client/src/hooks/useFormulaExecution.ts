import { useEffect, useRef, useState } from 'react';

import { send } from '@actual-app/core/platform/client/connection';
import { setCachedUserPreferences } from '@actual-app/core/shared/formulas/customFunctions';

import {
  createFormulaQueryContext,
  evaluateFormulaWithContext,
} from '#components/formula/formulaEngine';
import {
  prefetchAccountBalances,
  prefetchBudgetQueries,
  prefetchFormulaQueries,
} from '#components/formula/formulaQueries';
import type {
  QueriesMap,
  SimpleAccount,
} from '#components/formula/formulaQueries';

import { useGlobalPref } from './useGlobalPref';
import { useLocale } from './useLocale';

export function useFormulaExecution(
  formula: string,
  queries: QueriesMap,
  queriesVersion?: number,
  namedExpressions?: Record<string, number | string>,
  accounts?: SimpleAccount[],
) {
  const locale = useLocale();
  const [language] = useGlobalPref('language');
  const [result, setResult] = useState<number | string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Callers pass `queries`/`namedExpressions`/`accounts` as plain objects, and
  // several of them build a fresh object on every render. Keying the effect on
  // the object identity would re-execute the formula on every render (and each
  // execution toggles `isLoading`, which renders again — an endless loop).
  // Depend on the serialized contents instead, and read the live objects
  // through refs.
  const queriesKey = JSON.stringify(queries ?? {});
  const namedExpressionsKey = JSON.stringify(namedExpressions ?? null);
  const accountsKey = JSON.stringify(accounts ?? null);

  const queriesRef = useRef(queries);
  queriesRef.current = queries;
  const namedExpressionsRef = useRef(namedExpressions);
  namedExpressionsRef.current = namedExpressions;
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;

  useEffect(() => {
    let cancelled = false;

    async function executeFormula() {
      if (!formula || !formula.startsWith('=')) {
        setResult(null);
        setError('Formula must start with =');
        setIsLoading(false);
        return;
      }

      const currentQueries = queriesRef.current;
      const currentNamedExpressions = namedExpressionsRef.current;
      const currentAccounts = accountsRef.current;

      setIsLoading(true);
      setError(null);

      try {
        const browserLocale =
          typeof navigator === 'undefined' ? undefined : navigator.language;
        const formulaLocale = language || browserLocale || locale || 'en-US';

        try {
          setCachedUserPreferences(
            await send('formula-load-user-preferences', {
              selectedLocale: language,
              browserLocale,
            }),
          );
        } catch (err) {
          console.error('Error loading formula preferences:', err);
        }

        const formulaQueryContext = createFormulaQueryContext();

        evaluateFormulaWithContext({
          formula,
          formulaQueryContext,
          locale: formulaLocale,
          namedExpressions: currentNamedExpressions,
          throwOnCellError: false,
        });

        await prefetchFormulaQueries(formulaQueryContext, currentQueries);
        await prefetchAccountBalances(
          formulaQueryContext,
          currentAccounts ?? [],
        );

        formulaQueryContext.budgetQueryRequests.clear();
        evaluateFormulaWithContext({
          formula,
          formulaQueryContext,
          locale: formulaLocale,
          namedExpressions: currentNamedExpressions,
          throwOnCellError: false,
        });

        await prefetchBudgetQueries(formulaQueryContext);

        const cellValue = evaluateFormulaWithContext({
          formula,
          formulaQueryContext,
          locale: formulaLocale,
          namedExpressions: currentNamedExpressions,
        });

        if (cancelled) return;

        setResult(cellValue as number | string);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        console.error('Formula execution error:', err);
        setError(err instanceof Error ? err.message : 'Unknown error');
        setResult(null);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void executeFormula();

    return () => {
      cancelled = true;
    };
  }, [
    formula,
    queriesVersion,
    locale,
    language,
    queriesKey,
    namedExpressionsKey,
    accountsKey,
  ]);

  return { result, isLoading, error };
}
