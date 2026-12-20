import { ExchangePanelInner } from '#components/transactions/ExchangePanelInner';
import type { ExchangePanelProps } from '#components/transactions/ExchangePanelInner';
import { BudgetCurrencyFormat } from '#hooks/BudgetCurrencyFormat';
import type { ExchangePostResult } from '#hooks/useExchangeEntry';

export type { ExchangePostResult };

/**
 * The other account's side of an exchange transfer, entered in the register
 * next to the new transaction: its amount (or a rate that fills it in), an
 * optional fee, and the values the transfer needs to post. A foreign
 * register formats in its own currency, so the panel restores the budget
 * format: each amount is parsed at its own account's precision.
 */
export function ExchangePanel(props: ExchangePanelProps) {
  return (
    <BudgetCurrencyFormat>
      <ExchangePanelInner {...props} />
    </BudgetCurrencyFormat>
  );
}
