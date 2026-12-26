import type {
  PeaParseErrorCode,
  PeaSecurityResult,
  PeaSummary,
} from '@actual-app/core/shared/pea/types';

// Pure display derivations for the PEA card, kept out of the component
// so they can be unit tested without rendering. Amounts stay in cents
// (full precision) until the component formats them.

export type PeaAllocationRow = {
  // Payee id of the position, or null for the cash row.
  payeeId: string | null;
  // Value in cents.
  value: number;
  // Share of the total PEA value, as a fraction.
  fraction: number;
};

// Allocation rows for quoted positions plus cash, largest first. Rows
// are only meaningful when every position has a quote; callers check
// summary.quotesComplete before showing them as a full allocation.
export function peaAllocationRows(summary: PeaSummary): PeaAllocationRow[] {
  if (summary.totalValue <= 0) {
    return [];
  }
  const rows: PeaAllocationRow[] = [];
  for (const position of summary.positions) {
    if (position.value != null) {
      rows.push({
        payeeId: position.payeeId,
        value: position.value,
        fraction: position.value / summary.totalValue,
      });
    }
  }
  rows.push({
    payeeId: null,
    value: summary.cash,
    fraction: summary.cash / summary.totalValue,
  });
  return rows.sort((a, b) => b.value - a.value);
}

// Securities value in cents, or null when some position has no quote:
// a partial total must never be presented as the PEA value.
export function peaSecuritiesValue(summary: PeaSummary): number | null {
  if (!summary.quotesComplete) {
    return null;
  }
  return summary.totalValue - summary.cash;
}

// Global result (realized + unrealized) in cents, or null when quotes
// are incomplete. With it, the control equation invested + global
// result = total value can be displayed.
export function peaGlobalResult(summary: PeaSummary): number | null {
  if (!summary.quotesComplete) {
    return null;
  }
  return summary.realizedGain + summary.unrealizedGain;
}

// Per-security realized results worth listing: any security with a
// realized gain/loss or dividends, fully sold or still held.
export function peaRealizedResults(summary: PeaSummary): PeaSecurityResult[] {
  return summary.securityResults.filter(
    result => result.realizedGain !== 0 || result.dividends !== 0,
  );
}

// Malformed transactions grouped by error code, most frequent first.
export function peaMalformedReasonCounts(
  summary: PeaSummary,
): Array<{ code: PeaParseErrorCode; count: number }> {
  const counts = new Map<PeaParseErrorCode, number>();
  for (const malformed of summary.malformed) {
    for (const error of malformed.errors) {
      counts.set(error.code, (counts.get(error.code) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count);
}

export type PeaSign = 'positive' | 'negative' | 'neutral';

export function peaSign(value: number): PeaSign {
  if (value > 0) {
    return 'positive';
  }
  if (value < 0) {
    return 'negative';
  }
  return 'neutral';
}
