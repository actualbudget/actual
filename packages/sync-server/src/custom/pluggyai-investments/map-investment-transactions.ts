// >>> CUSTOM: actual-financas — map Pluggy investment movements to bank-sync shape

export type PluggyInvestmentMovement = {
  id: string;
  investmentId?: string;
  investmentName?: string;
  type?: string;
  movementType?: string;
  amount: number;
  date: string | Date;
  currencyCode?: string;
};

export type BankSyncShapedTransaction = {
  transactionId: string;
  date: string;
  payeeName: string;
  notes: string;
  booked: boolean;
  transactionAmount: {
    amount: number;
    currency: string;
  };
  sortOrder: number;
};

/**
 * Map Pluggy investment movements into the same shape Account sync uses.
 * CREDIT movements increase the investment account balance (positive amount);
 * DEBIT movements decrease it (negative). Fallback: BUY → debit, SELL/INTEREST → credit.
 */
export function mapInvestmentTransactions(
  movements: readonly PluggyInvestmentMovement[],
  startDate: string,
): BankSyncShapedTransaction[] {
  const result: BankSyncShapedTransaction[] = [];

  for (const movement of movements) {
    const date = toDateString(movement.date);
    if (date < startDate) {
      continue;
    }

    const signedAmount = signedMovementAmount(movement);
    result.push({
      transactionId: movement.id,
      date,
      payeeName:
        movement.investmentName?.trim() || movement.type || 'Investment',
      notes: [movement.type, movement.investmentName]
        .filter(Boolean)
        .join(' · '),
      booked: true,
      transactionAmount: {
        amount: round2(signedAmount),
        currency: movement.currencyCode || 'BRL',
      },
      sortOrder: Date.parse(
        typeof movement.date === 'string'
          ? movement.date
          : movement.date.toISOString(),
      ),
    });
  }

  return result.sort((a, b) => b.sortOrder - a.sortOrder);
}

function signedMovementAmount(movement: PluggyInvestmentMovement): number {
  const abs = Math.abs(movement.amount);
  const movementType = (movement.movementType ?? '').toUpperCase();
  if (movementType === 'CREDIT') {
    return abs;
  }
  if (movementType === 'DEBIT') {
    return -abs;
  }

  const type = (movement.type ?? '').toUpperCase();
  if (type === 'BUY' || type === 'TAX' || type === 'TRANSFER') {
    // TRANSFER without movementType: treat as outflow from the portfolio by default
    if (type === 'TRANSFER') {
      return -abs;
    }
    return type === 'BUY' || type === 'TAX' ? -abs : abs;
  }
  // SELL, INTEREST, AMORTIZATION → credit the investment account
  return abs;
}

function toDateString(date: string | Date): string {
  if (typeof date === 'string') {
    return date.slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// <<< CUSTOM
