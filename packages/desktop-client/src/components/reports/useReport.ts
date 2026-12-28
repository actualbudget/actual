import { useEffect, useState } from 'react';

import { useAdjustStateOnChange } from '#hooks/useAdjustStateOnChange';
import { useSpreadsheet } from '#hooks/useSpreadsheet';

export function useReport<T>(
  sheetName: string,
  getData: (
    spreadsheet: ReturnType<typeof useSpreadsheet>,
    setData: (results: T) => void,
  ) => Promise<void>,
): T | null {
  const spreadsheet = useSpreadsheet();
  const [results, setResults] = useState<T | null>(null);

  // Reset results whenever a new data function is provided so callers
  // can reliably show a loading state instead of stale/partial data.
  useAdjustStateOnChange(() => setResults(null), [getData, spreadsheet]);

  useEffect(() => {
    let didCancel = false;

    void getData(spreadsheet, results => {
      if (!didCancel) {
        setResults(results);
      }
    });

    return () => {
      didCancel = true;
    };
  }, [getData, spreadsheet]);
  return results;
}
