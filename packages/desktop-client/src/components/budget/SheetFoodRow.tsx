import { useFormat } from '#hooks/useFormat';
import { useSheetValue } from '#hooks/useSheetValue';
import { envelopeBudget } from '#spreadsheet/bindings';

/** Food's ordinary budget cells, as a category row shows them, for budget tests. */
export function SheetFoodRow() {
  const format = useFormat();
  const values = [
    useSheetValue<'envelope-budget', 'budget'>(
      envelopeBudget.catBudgeted('food'),
    ),
    useSheetValue<'envelope-budget', 'sum-amount'>(
      envelopeBudget.catSumAmount('food'),
    ),
    useSheetValue<'envelope-budget', 'leftover'>(
      envelopeBudget.catBalance('food'),
    ),
  ];
  return (
    <div data-testid="food-row">
      {values.map((value, i) => (
        <span key={i}>{format(value, 'financial')}</span>
      ))}
    </div>
  );
}
