import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

export function PocketLabels({ labels }: { labels: string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {labels.map(label => (
        <Text key={label} style={{ fontSize: 11, color: theme.warningText }}>
          {label}
        </Text>
      ))}
    </View>
  );
}
