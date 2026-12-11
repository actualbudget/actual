import type { ReactNode } from 'react';

import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';

export function ActionForm({
  name,
  error,
  onSubmit,
  children,
}: {
  name: string;
  error: string | null;
  onSubmit: () => Promise<void>;
  children: ReactNode;
}) {
  return (
    <form
      aria-label={name}
      style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
      onSubmit={event => {
        event.preventDefault();
        void onSubmit();
      }}
    >
      <Text style={{ fontWeight: 600 }}>{name}</Text>
      {children}
      {error && (
        <Text role="alert" style={{ color: theme.errorText }}>
          {error}
        </Text>
      )}
    </form>
  );
}
