import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { PrivacyFilter } from '#components/PrivacyFilter';
import { useCurrentEstimateLines } from '#hooks/useCurrentEstimateLines';
import type { CurrentEstimateLinesProps } from '#hooks/useCurrentEstimateLines';

export function EstimateLines(props: CurrentEstimateLinesProps) {
  const lines = useCurrentEstimateLines(props);
  if (lines.length === 0) return null;

  return (
    <View data-testid="current-estimate" style={{ marginTop: 4, gap: 2 }}>
      {lines.map(line => (
        <Text key={line} style={{ color: theme.pageTextSubdued, fontSize: 13 }}>
          <PrivacyFilter>{line}</PrivacyFilter>
        </Text>
      ))}
    </View>
  );
}
