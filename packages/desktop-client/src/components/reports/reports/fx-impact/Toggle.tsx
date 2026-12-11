import type { ReactNode } from 'react';

import { Button } from '@actual-app/components/button';
import {
  SvgCheveronDown,
  SvgCheveronRight,
} from '@actual-app/components/icons/v1';

export function Toggle({
  isExpanded,
  onToggle,
  label,
  children,
}: {
  isExpanded: boolean;
  onToggle: () => void;
  label: string;
  children: ReactNode;
}) {
  const Icon = isExpanded ? SvgCheveronDown : SvgCheveronRight;
  return (
    <Button
      variant="bare"
      aria-expanded={isExpanded}
      aria-label={label}
      onPress={onToggle}
      style={{ alignSelf: 'flex-start', padding: '2px 4px', fontWeight: 400 }}
    >
      <Icon width={10} height={10} style={{ marginRight: 4 }} />
      {children}
    </Button>
  );
}
