import { SvgCustomNotesPaper } from '@actual-app/components/icons/v2';
import { theme } from '@actual-app/components/theme';

type BudgetNoteIconProps = {
  marginLeft?: number;
};

export function BudgetNoteIcon({ marginLeft }: BudgetNoteIconProps) {
  return (
    <SvgCustomNotesPaper
      aria-hidden="true"
      style={{
        width: 12,
        height: 12,
        flexShrink: 0,
        marginLeft,
        color: theme.tableText,
      }}
    />
  );
}
