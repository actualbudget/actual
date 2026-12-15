import React, { useId } from 'react';
import type { ReactNode } from 'react';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import {
  SvgCheveronDown,
  SvgCheveronUp,
} from '@actual-app/components/icons/v1';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

type CollapsibleSectionProps = {
  title: string;
  // What the section comes to as it stands, shown whether it is open or not
  summary: string;
  isExpanded: boolean;
  onIsExpandedChange: (isExpanded: boolean) => void;
  children: ReactNode;
};

/**
 * A section of the new budget panel that is folded away until asked for. Its
 * heading is a row of the panel that says what the section holds as it
 * stands, and opens it in place.
 */
export function CollapsibleSection({
  title,
  summary,
  isExpanded,
  onIsExpandedChange,
  children,
}: CollapsibleSectionProps) {
  const panelId = useId();
  const { isNarrowWidth } = useResponsive();
  const Chevron = isExpanded ? SvgCheveronUp : SvgCheveronDown;

  return (
    <View style={{ flexShrink: 0 }}>
      <h2 style={{ margin: 0, fontSize: 'inherit', fontWeight: 'inherit' }}>
        <Button
          variant="bare"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onPress={() => onIsExpandedChange(!isExpanded)}
          style={{
            // The whole row of the panel, edge to edge
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-start',
            gap: spacing.sm,
            padding: `${spacing.md}px ${spacing.lg}px`,
            borderRadius: 0,
            textAlign: 'left',
          }}
        >
          <View
            style={{
              flex: 1,
              minWidth: 0,
              // Side by side where there is room, the summary at the far
              // end. On a narrow screen it would wrap there, so it goes
              // under the title
              flexDirection: isNarrowWidth ? 'column' : 'row',
              alignItems: isNarrowWidth ? 'stretch' : 'baseline',
              gap: isNarrowWidth ? spacing.xxs : spacing.lg,
            }}
          >
            <Text
              style={{ ...styles.mediumText, fontWeight: 600, flexShrink: 0 }}
            >
              {title}
            </Text>
            <Text
              style={{
                ...styles.smallText,
                flex: 1,
                minWidth: 0,
                lineHeight: 1.5,
                textAlign: isNarrowWidth ? 'left' : 'right',
                color: theme.settingsCardTextSubdued,
              }}
            >
              {summary}
            </Text>
          </View>
          {/* At the far end, which leaves the title in line with the
              headings of the sections that do not fold */}
          <Chevron
            style={{
              flexShrink: 0,
              width: 16,
              height: 16,
              color: theme.settingsCardTextSubdued,
            }}
          />
        </Button>
      </h2>

      {/* Kept on the page while folded away, for the button to have what it
          says it controls. Its rows are not, so that nothing out of sight
          can be tabbed to */}
      <View
        id={panelId}
        hidden={!isExpanded}
        style={{
          display: isExpanded ? undefined : 'none',
          paddingBottom: spacing.sm,
        }}
      >
        {isExpanded && children}
      </View>
    </View>
  );
}
