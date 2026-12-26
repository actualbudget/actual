import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgAlertTriangle } from '@actual-app/components/icons/v2';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

export function UnsupportedDirectivesNotice({
  lines,
  onClose,
}: {
  lines: string[];
  onClose: () => void;
}) {
  return (
    <View
      style={{
        flex: 1,
        padding: 32,
        gap: 16,
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
      }}
    >
      <SvgAlertTriangle
        width={32}
        height={32}
        style={{ color: theme.errorText }}
      />
      <Text
        style={{
          fontSize: 18,
          fontWeight: 600,
          color: theme.pageText,
        }}
      >
        <Trans>Some template lines could not be read</Trans>
      </Text>
      <Text
        style={{
          fontSize: 13,
          color: theme.pageTextLight,
          maxWidth: 480,
          lineHeight: 1.5,
        }}
      >
        <Trans>
          This category keeps running from its notes until these lines are
          fixed. Correct them in the category notes, then open this window
          again.
        </Trans>
      </Text>
      <View
        style={{
          maxWidth: 480,
          maxHeight: 160,
          overflowY: 'auto',
          color: theme.pageText,
          fontFamily: 'monospace',
          fontSize: 12,
          textAlign: 'left',
          whiteSpace: 'pre-wrap',
        }}
      >
        {lines.join('\n')}
      </View>
      <Button onPress={onClose}>
        <Trans>Close</Trans>
      </Button>
    </View>
  );
}
