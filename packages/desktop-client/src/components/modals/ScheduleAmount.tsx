import { Text } from '@actual-app/components/text';

import { useFormat } from '#hooks/useFormat';

export function ScheduleAmount({ amount }: { amount: number }) {
  const format = useFormat();
  return <Text>{format(amount, 'financial')}</Text>;
}
