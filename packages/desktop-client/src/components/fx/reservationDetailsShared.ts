import type { ReactNode } from 'react';

/** Renders a budget-currency amount; null is unavailable. */
export type Amount = (value: number | null) => ReactNode;

export const listStyle = {
  margin: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
} as const;
