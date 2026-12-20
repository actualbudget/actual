import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

const BaseAmountLabelsContext = createContext(false);

/**
 * Marks controls that compare stored base amounts inside a foreign register,
 * so their amount labels say "base amount".
 */
export function BaseAmountLabels({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return (
    <BaseAmountLabelsContext.Provider value={enabled}>
      {children}
    </BaseAmountLabelsContext.Provider>
  );
}

export function useBaseAmountLabels() {
  return useContext(BaseAmountLabelsContext);
}
