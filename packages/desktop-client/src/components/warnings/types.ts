import type { ReactNode } from 'react';

/**
 * A warning shown in the titlebar. Each source of warnings is a hook that
 * returns one of these, or `null` when it has nothing to report.
 */
export type TitlebarWarning = {
  id: string;
  title: ReactNode;
  description: ReactNode;
  action: { label: ReactNode } & ({ href: string } | { onPress: () => void });
};
