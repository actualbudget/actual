// PEA (plan d'épargne en actions) tracking types.
//
// A PEA is modelled with native Actual mechanisms: one off-budget account,
// the payee is the security, and the operation is described by structured
// tags in the transaction notes (see parse-tags.ts). All monetary amounts
// are in cents, following the Actual convention. Computed amounts keep
// full precision and are only rounded for display.

export type PeaOperationType =
  | 'achat'
  | 'vente'
  | 'dividende'
  | 'versement'
  | 'retrait';

export type PeaParseErrorCode =
  | 'missing-operation'
  | 'multiple-operations'
  | 'duplicate-tag'
  | 'missing-quantity'
  | 'missing-price'
  | 'forbidden-tag'
  | 'invalid-number'
  | 'non-positive-quantity'
  | 'non-positive-price'
  | 'negative-fees'
  | 'sign-mismatch'
  | 'amount-mismatch'
  | 'missing-payee'
  | 'oversell';

export type PeaParseError = {
  code: PeaParseErrorCode;
  // The offending tag or value, when one can be singled out.
  detail?: string;
};

export type PeaOperation =
  | {
      type: 'achat' | 'vente';
      // Number of shares.
      quantity: number;
      // Execution price per share, in euros.
      price: number;
      // Broker fees in euros, 0 when the #frais: tag is absent.
      fees: number;
    }
  | {
      type: 'dividende' | 'versement' | 'retrait';
      quantity: null;
      price: null;
      fees: number;
    };

// The `never` fields keep property access valid in this package, which
// compiles with `strict: false` and therefore does not narrow the union
// on the boolean discriminant.
export type PeaParseResult =
  | { ok: true; operation: PeaOperation; errors?: never }
  | { ok: false; operation?: never; errors: PeaParseError[] };

// A transaction of the PEA account, reduced to what the calculations need.
export type PeaTransactionInput = {
  id: string;
  // ISO date, YYYY-MM-DD.
  date: string;
  // Signed amount in cents, from the account's point of view.
  amount: number;
  payeeId: string | null;
  notes: string | null;
};

// A market quote for one security, provided by the caller. The module
// never fetches quotes itself.
export type PeaQuote = {
  // Current price per share, in euros.
  price: number;
  // Previous close per share, in euros, when the source provides it.
  previousClose?: number | null;
  // Day change in percent, when the source provides it. Takes priority
  // over previousClose for the day contribution.
  dayChangePercent?: number | null;
  source: string;
  // ISO timestamp of the quote.
  timestamp: string;
};

export type PeaMalformedTransaction = {
  transactionId: string;
  date: string;
  amount: number;
  payeeId: string | null;
  notes: string | null;
  errors: PeaParseError[];
};

export type PeaPosition = {
  payeeId: string;
  quantity: number;
  // Remaining acquisition cost in cents, purchase fees included.
  costBasis: number;
  // Average acquisition cost per share, in euros (PRU).
  averageCost: number;
  quote: PeaQuote | null;
  // quantity * quote price, in cents; null without a quote. A position
  // is never valued at its average cost as a fallback.
  value: number | null;
  // value - costBasis, in cents; null without a quote.
  unrealizedGain: number | null;
  // Day contribution in cents; null when the quote carries neither a
  // day change percent nor a previous close.
  dayContribution: number | null;
  // Share of the total PEA value (securities + cash), as a fraction;
  // null without a quote or when the total value is not positive.
  allocation: number | null;
};

export type PeaSecurityResult = {
  payeeId: string;
  // Realized gain/loss on sales, in cents, fees included.
  realizedGain: number;
  // Dividends received for this security, in cents.
  dividends: number;
  // Quantity still held; 0 for a fully sold security.
  quantity: number;
};

export type PeaSummary = {
  // Deposits minus withdrawals, in cents.
  invested: number;
  // Cash balance in cents: sum of the signed amounts of every valid
  // operation.
  cash: number;
  // Open positions, in first-seen payee order.
  positions: PeaPosition[];
  // Realized result per security, fully sold securities included.
  securityResults: PeaSecurityResult[];
  // Sales realized gain plus dividends, in cents.
  realizedGain: number;
  dividends: number;
  // Sum of unrealized gains of quoted positions, in cents. Only
  // meaningful as a total when quotesComplete is true.
  unrealizedGain: number;
  // Securities value plus cash, in cents. Only meaningful as a total
  // when quotesComplete is true.
  totalValue: number;
  // Sum of day contributions of positions that have one, in cents;
  // null when no position has a day contribution.
  dayContribution: number | null;
  // True when every open position has a quote.
  quotesComplete: boolean;
  // Transactions excluded from the calculations, with their errors.
  malformed: PeaMalformedTransaction[];
};
