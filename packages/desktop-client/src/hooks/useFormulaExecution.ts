import { useEffect, useMemo, useRef, useState } from 'react';

import { send } from '@actual-app/core/platform/client/connection';
import { setCachedUserPreferences } from '@actual-app/core/shared/formulas/customFunctions';

import {
  createCardFormulaEvaluator,
  createFormulaQueryContext,
  isHyperFormulaError,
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
import { useThemeColors } from './useThemeColors';

export function useFormulaExecution(
  formula: string,
  queries: QueriesMap,
  queriesVersion?: number,
  colorFormula = '',
  accounts?: SimpleAccount[],
) {
  const themeColors = useThemeColors();
  const themeVariables = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(themeColors).map(([key, value]) => [
          `theme_${key}`,
          value,
        ]),
      ),
    [themeColors],
  );
  const [colorResult, setColorResult] = useState<string | null>(null);
  const locale = useLocale();
  const [language] = useGlobalPref('language');
  const [result, setResult] = useState<number | string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Callers pass `queries`/`accounts` as plain objects, and
  // several of them build a fresh object on every render. Keying the effect on
  // the object identity would re-execute the formula on every render (and each
  // execution toggles `isLoading`, which renders again — an endless loop).
  // Depend on the serialized contents instead, and read the live objects
  // through refs.
  const queriesKey = JSON.stringify(queries ?? {});
  const accountsKey = JSON.stringify(accounts ?? null);

  const queriesRef = useRef(queries);
  queriesRef.current = queries;
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;

  useEffect(() => {
    let cancelled = false;

    async function executeFormula() {
      setColorResult(null);
      const validStart = formula?.startsWith('=');
      if (!validStart) {
        setResult(null);
        setError('Formula must start with =');
        setIsLoading(false);
        if (!colorFormula.startsWith('=')) return;
      } else {
        setIsLoading(true);
        setError(null);
      }

      const currentQueries = queriesRef.current;
      const currentAccounts = accountsRef.current;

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

      if (cancelled) return;
      const context = createFormulaQueryContext();
      let evaluator: ReturnType<typeof createCardFormulaEvaluator>;
      try {
        evaluator = createCardFormulaEvaluator(
          context,
          typeof formulaLocale === 'string' ? formulaLocale : 'en-US',
        );
      } catch (err) {
        setResult(null);
        setError(err instanceof Error ? err.message : 'Unknown error');
        setIsLoading(false);
        return;
      }

      async function evaluate(expression: string) {
        evaluator.evaluate(expression);
        await prefetchFormulaQueries(context, currentQueries);
        await prefetchAccountBalances(context, currentAccounts ?? []);
        if (cancelled) return null;
        context.budgetQueryRequests.clear();
        evaluator.evaluate(expression);
        await prefetchBudgetQueries(context);
        if (cancelled) return null;
        const value = evaluator.evaluate(expression);
        if (isHyperFormulaError(value)) {
          throw new Error(`Formula error: ${value.type}`);
        }
        return value;
      }

      try {
        let result: number | string | null = null;
        if (validStart) {
          try {
            const value = await evaluate(formula);
            if (cancelled) return;
            result = typeof value === 'boolean' ? String(value) : value;
            setResult(result);
          } catch (err) {
            if (cancelled) return;
            setError(err instanceof Error ? err.message : 'Unknown error');
            setResult(null);
          }
          setIsLoading(false);
        }

        if (!colorFormula.startsWith('=')) return;
        try {
          evaluator.addVariables({ RESULT: result ?? 0, ...themeVariables });
          const color = await evaluate(colorFormula);
          if (!cancelled && color) setColorResult(String(color));
        } catch (err) {
          console.error('Color formula execution error:', err);
        }
      } finally {
        evaluator.destroy();
      }
    }

    void executeFormula();

    return () => {
      cancelled = true;
    };
  }, [
    formula,
    colorFormula,
    themeVariables,
    queriesVersion,
    locale,
    language,
    queriesKey,
    accountsKey,
  ]);

  return {
    result,
    isLoading,
    error,
    colorResult,
    colorVariables: useMemo(
      () => ({ RESULT: result ?? 0, ...themeVariables }),
      [result, themeVariables],
    ),
  };
}
