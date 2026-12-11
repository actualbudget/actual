import { useMonthName } from './useMonthName';

export function MonthName({ month }: { month: string }) {
  return <div>{useMonthName(month)}</div>;
}
