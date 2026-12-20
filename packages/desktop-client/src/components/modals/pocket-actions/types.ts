import type { PocketMonth } from '@actual-app/core/server/budget/pocket-readers';

export type PocketActionsProps = {
  pocket: PocketMonth;
  categoryId: string;
  month: string;
  onDone: () => void;
};
