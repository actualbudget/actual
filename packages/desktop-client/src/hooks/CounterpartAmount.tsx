import { useFormat } from '#hooks/useFormat';

export function CounterpartAmount({ amount }: { amount: number }) {
  const format = useFormat();
  return <>{format(Math.abs(amount), 'financial')}</>;
}
