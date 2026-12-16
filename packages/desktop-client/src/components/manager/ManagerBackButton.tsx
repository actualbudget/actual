import React from 'react';

import { MobileBackButton } from '#components/mobile/MobileBackButton';

type ManagerBackButtonProps = {
  onPress: () => void;
};

/**
 * The way back from a page of the manager, at its top left. Placed in the
 * manager's own area, not pinned to the window: a preview build shows a
 * banner above the app, which a button pinned to the window would sit on top
 * of. The page it is on must not be positioned itself.
 */
export function ManagerBackButton({ onPress }: ManagerBackButtonProps) {
  return (
    <MobileBackButton
      onPress={onPress}
      style={{
        position: 'absolute',
        top: 'calc(10px + env(safe-area-inset-top))',
        left: 'calc(10px + env(safe-area-inset-left))',
        margin: 0,
        zIndex: 4000,
      }}
    />
  );
}
