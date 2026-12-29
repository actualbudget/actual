import { useEffect, useRef, useState } from 'react';

import { send } from '@actual-app/core/platform/client/connection';
import { setCachedUserPreferences } from '@actual-app/core/shared/formulas/customFunctions';

import { createCardFormulaEvaluator } from '#components/formula/formulaEngine';
import { evaluateFormulaWithQueries } from '#components/formula/formulaQueries';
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
    const controller = new AbortController();
    const { signal } = controller;
    let evaluator: ReturnType<typeof createCardFormulaEvaluator> | undefined;

    function releaseEvaluator() {
      evaluator?.destroy();
      evaluator = undefined;
    }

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

        if (signal.aborted) return;
        evaluator = createCardFormulaEvaluator(
          typeof formulaLocale === 'string' ? formulaLocale : 'en-US',
        );
        try {
          if (currentNamedExpressions) {
            evaluator.addVariables(currentNamedExpressions);
          }
          const value = await evaluateFormulaWithQueries(evaluator, formula, {
            queries: currentQueries,
            accounts: currentAccounts ?? [],
            signal,
          });
          if (signal.aborted) return;
          setResult(typeof value === 'boolean' ? String(value) : value);
        } finally {
          releaseEvaluator();
        }
      } catch (err) {
        if (signal.aborted) return;
        console.error('Formula execution error:', err);
        setError(err instanceof Error ? err.message : 'Unknown error');
        setResult(null);
      } finally {
        if (!signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void executeFormula();

    return () => {
      controller.abort();
      releaseEvaluator();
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
