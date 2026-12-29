import type { CSSProperties } from 'react';
import { Trans } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';

import { Warning } from '#components/alerts';
import { useNotes } from '#hooks/useNotes';

export function BudgetAutomationMigrationWarning({
  categoryId,
  style,
}: {
  categoryId: string;
  style?: CSSProperties;
}) {
  const notes = useNotes(categoryId);

  if (!notes) return null;
  const templates = notes
    .split('\n')
    .filter(line => /^\s*#(template|goal|cleanup)\b/.test(line))
    .join('\n');

  if (!templates) return null;

  return (
    <Warning
      style={{
        padding: '8px 12px',
        fontSize: 12,
        ...style,
      }}
    >
      <View style={{ gap: 4 }}>
        <Text>
          <Trans>
            This category runs from its notes. Save to move it to automations
            and remove the template lines from the notes.
          </Trans>
        </Text>
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 11, opacity: 0.85 }}>
            <Trans>Show original templates</Trans>
          </summary>
          <View
            style={{
              whiteSpace: 'pre-wrap',
              fontFamily: 'monospace',
              fontSize: 11,
              marginTop: 6,
              padding: 8,
              borderRadius: 4,
              // Translucent overlay rather than a theme token so the inset
              // effect works regardless of the surrounding Warning colour
              // (which differs between light/dark/midnight themes).
              // oxlint-disable-next-line actual/no-color-literals
              backgroundColor: 'rgba(0, 0, 0, 0.15)',
              maxHeight: 120,
              overflowY: 'auto',
            }}
          >
            {templates}
          </View>
        </details>
      </View>
    </Warning>
  );
}
