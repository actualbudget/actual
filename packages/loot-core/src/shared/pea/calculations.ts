import { parsePeaTags } from './parse-tags';
import type {
  PeaMalformedTransaction,
  PeaParseError,
  PeaPosition,
  PeaQuote,
  PeaSecurityResult,
  PeaSummary,
  PeaTransactionInput,
} from './types';

// Pure PEA calculations over the transactions of the PEA account and a
// set of quotes provided by the caller. No I/O, no fetching.
//
// Rules (from the Grist tracking this replaces):
// - invested = deposits - withdrawals; buys, sells and dividends
//   inside the PEA do not change it;
// - cash = sum of the signed amounts of every valid operation, fees
//   included in the buy/sell amounts;
// - average cost (PRU) is the chronological weighted average, purchase
//   fees included; a sale does not change the average cost of the
//   remaining shares;
// - realized gain = sales at average cost, fees included, plus
//   dividends;
// - unrealized gain per line = quantity * quote - remaining cost; a
//   line without a quote is flagged, never valued at average cost;
// - day contribution comes from the source's day change percent when
//   available, else from an explicit previous close, never from a
//   series of closes;
// - allocation is relative to the total value, cash included;
// - control equation: invested + realized + unrealized = securities
//   value + cash, whenever every position is quoted;
// - malformed transactions are collected with their errors and
//   excluded from every calculation.

const QUANTITY_EPSILON = 1e-9;

type SecurityState = {
  payeeId: string;
  quantity: number;
  costBasis: number;
  realizedGain: number;
  dividends: number;
};

function dayContribution(quantity: number, quote: PeaQuote): number | null {
  if (quote.dayChangePercent != null) {
    const factor = 1 + quote.dayChangePercent / 100;
    if (factor <= 0) {
      return null;
    }
    const value = quantity * quote.price * 100;
    return value - value / factor;
  }
  if (quote.previousClose != null) {
    return quantity * (quote.price - quote.previousClose) * 100;
  }
  return null;
}

export function computePeaSummary(
  transactions: PeaTransactionInput[],
  quotesByPayeeId: Record<string, PeaQuote>,
): PeaSummary {
  // Chronological, stable for same-day operations: the input order is
  // the tie-breaker, which matters for a buy and a sell on the same day.
  const sorted = transactions
    .map((transaction, index) => ({ transaction, index }))
    .sort((a, b) => {
      if (a.transaction.date !== b.transaction.date) {
        return a.transaction.date < b.transaction.date ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map(entry => entry.transaction);

  const malformed: PeaMalformedTransaction[] = [];
  const securities = new Map<string, SecurityState>();
  let invested = 0;
  let cash = 0;
  let dividends = 0;

  function securityState(payeeId: string): SecurityState {
    let state = securities.get(payeeId);
    if (!state) {
      state = {
        payeeId,
        quantity: 0,
        costBasis: 0,
        realizedGain: 0,
        dividends: 0,
      };
      securities.set(payeeId, state);
    }
    return state;
  }

  for (const transaction of sorted) {
    const parsed = parsePeaTags(transaction.notes, transaction.amount);
    const errors: PeaParseError[] = [];
    if (!parsed.ok) {
      errors.push(...parsed.errors);
    }
    if (
      parsed.ok &&
      parsed.operation.type !== 'versement' &&
      parsed.operation.type !== 'retrait' &&
      !transaction.payeeId
    ) {
      errors.push({ code: 'missing-payee' });
    }
    if (!parsed.ok || errors.length > 0) {
      malformed.push({
        transactionId: transaction.id,
        date: transaction.date,
        amount: transaction.amount,
        payeeId: transaction.payeeId,
        notes: transaction.notes,
        errors,
      });
      continue;
    }

    const operation = parsed.operation;
    const payeeId = transaction.payeeId;
    if (
      operation.type !== 'versement' &&
      operation.type !== 'retrait' &&
      !payeeId
    ) {
      // Unreachable: missing-payee was reported above.
      continue;
    }
    switch (operation.type) {
      case 'versement':
      case 'retrait': {
        invested += transaction.amount;
        cash += transaction.amount;
        break;
      }
      case 'achat': {
        const state = securityState(payeeId ?? '');
        state.quantity += operation.quantity;
        // The transaction amount is authoritative and includes fees.
        state.costBasis += Math.abs(transaction.amount);
        cash += transaction.amount;
        break;
      }
      case 'vente': {
        const state = securityState(payeeId ?? '');
        const quantity = operation.quantity;
        if (quantity > state.quantity + QUANTITY_EPSILON) {
          malformed.push({
            transactionId: transaction.id,
            date: transaction.date,
            amount: transaction.amount,
            payeeId: transaction.payeeId,
            notes: transaction.notes,
            errors: [{ code: 'oversell' }],
          });
          break;
        }
        const averageCostCents =
          state.quantity > QUANTITY_EPSILON
            ? state.costBasis / state.quantity
            : 0;
        const soldCost = averageCostCents * quantity;
        state.realizedGain += transaction.amount - soldCost;
        state.costBasis -= soldCost;
        state.quantity -= quantity;
        if (state.quantity <= QUANTITY_EPSILON) {
          state.quantity = 0;
          state.costBasis = 0;
        }
        cash += transaction.amount;
        break;
      }
      case 'dividende': {
        const state = securityState(payeeId ?? '');
        state.dividends += transaction.amount;
        dividends += transaction.amount;
        cash += transaction.amount;
        break;
      }
      default: {
        // Exhaustive over PeaOperationType.
        break;
      }
    }
  }

  const openStates = [...securities.values()].filter(
    state => state.quantity > QUANTITY_EPSILON,
  );

  let securitiesValue = 0;
  let unrealizedGain = 0;
  let dayContributionTotal: number | null = null;
  const positionsWithoutAllocation: Omit<PeaPosition, 'allocation'>[] =
    openStates.map(state => {
      const quote = quotesByPayeeId[state.payeeId] ?? null;
      const value = quote ? state.quantity * quote.price * 100 : null;
      const gain = value === null ? null : value - state.costBasis;
      const contribution = quote
        ? dayContribution(state.quantity, quote)
        : null;
      if (value !== null) {
        securitiesValue += value;
      }
      if (gain !== null) {
        unrealizedGain += gain;
      }
      if (contribution !== null) {
        dayContributionTotal = (dayContributionTotal ?? 0) + contribution;
      }
      return {
        payeeId: state.payeeId,
        quantity: state.quantity,
        costBasis: state.costBasis,
        averageCost: state.costBasis / state.quantity / 100,
        quote,
        value,
        unrealizedGain: gain,
        dayContribution: contribution,
      };
    });

  const totalValue = securitiesValue + cash;
  const positions: PeaPosition[] = positionsWithoutAllocation.map(position => ({
    ...position,
    allocation:
      position.value !== null && totalValue > 0
        ? position.value / totalValue
        : null,
  }));

  const securityResults: PeaSecurityResult[] = [...securities.values()].map(
    state => ({
      payeeId: state.payeeId,
      realizedGain: state.realizedGain,
      dividends: state.dividends,
      quantity: state.quantity,
    }),
  );
  const realizedGain =
    securityResults.reduce((sum, result) => sum + result.realizedGain, 0) +
    dividends;

  return {
    invested,
    cash,
    positions,
    securityResults,
    realizedGain,
    dividends,
    unrealizedGain,
    totalValue,
    dayContribution: dayContributionTotal,
    quotesComplete: positions.every(position => position.quote !== null),
    malformed,
  };
}
