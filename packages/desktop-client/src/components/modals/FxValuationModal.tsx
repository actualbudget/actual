import * as monthUtils from '@actual-app/core/shared/months';

import { FxValuationDetails } from '#components/modals/FxValuationDetails';
import { SheetNameProvider } from '#hooks/useSheetName';

export function FxValuationModal({ month }: { month: string }) {
  return (
    <SheetNameProvider name={monthUtils.sheetForMonth(month)}>
      <FxValuationDetails month={month} />
    </SheetNameProvider>
  );
}
