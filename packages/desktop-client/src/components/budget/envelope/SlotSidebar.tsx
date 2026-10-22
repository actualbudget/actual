import { TextOneLine } from '@actual-app/components/text-one-line';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { useGlobalPref } from '#hooks/useGlobalPref';

export function SlotSidebar({ label }: { label: string }) {
  const [expanded] = useGlobalPref('categoryExpandedState');
  return (
    <View
      style={{
        width: 200 + 100 * (expanded ?? 0),
        justifyContent: 'center',
        paddingLeft: 26,
        color: theme.pageTextSubdued,
      }}
    >
      <TextOneLine>{label}</TextOneLine>
    </View>
  );
}
