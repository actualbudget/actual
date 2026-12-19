import type { ReactNode } from 'react';

import {
  SvgArrowThinRight,
  SvgLightBulb,
} from '@actual-app/components/icons/v1';
import { theme } from '@actual-app/components/theme';

type SuggestedValueProps = {
  // What the field holds now; shown struck through. Empty when unset.
  current?: ReactNode;
  suggested: string;
};

const iconStyle = { flexShrink: 0, color: theme.pageTextPositive };

export function SuggestedValue({ current, suggested }: SuggestedValueProps) {
  return (
    <span
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        minWidth: 0,
        overflow: 'hidden',
      }}
    >
      {current ? (
        <>
          <span
            style={{
              // The current value gives way first in a narrow column
              flexShrink: 1,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              textDecoration: 'line-through',
              color: theme.pageTextLight,
            }}
          >
            {current}
          </span>
          <SvgArrowThinRight width={10} height={10} style={iconStyle} />
        </>
      ) : (
        <SvgLightBulb width={10} height={10} style={iconStyle} />
      )}
      <span
        style={{
          flexShrink: 0,
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          fontStyle: 'italic',
          color: theme.pageTextPositive,
        }}
      >
        {suggested}
      </span>
    </span>
  );
}
