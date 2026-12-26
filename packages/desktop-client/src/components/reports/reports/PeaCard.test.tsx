import type { ReactNode } from 'react';

import type { PeaSummaryResponse } from '@actual-app/core/server/pea/app';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TestProviders } from '#mocks';

import { PeaCard } from './PeaCard';

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  prefs: {} as Record<string, string | undefined>,
}));

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: mocks.send,
}));

// The card frame is covered elsewhere; render it as a plain wrapper.
vi.mock('#components/reports/ReportCard', () => ({
  ReportCard: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: (name: string) => [mocks.prefs[name], vi.fn()],
}));

vi.mock('#hooks/usePayees', () => ({
  usePayeesById: () => ({
    data: {
      'payee-a': { id: 'payee-a', name: 'Fictional Security A' },
    },
  }),
}));

function makeResponse(
  overrides: Partial<PeaSummaryResponse> = {},
): PeaSummaryResponse {
  return {
    configured: false,
    accountMissing: false,
    account: null,
    config: { accountId: null, securities: [], quotesUrl: null },
    configErrors: [],
    summary: null,
    ...overrides,
  };
}

function renderCard() {
  return render(
    <TestProviders>
      <PeaCard widgetId="widget-1" meta={{}} onMetaChange={vi.fn()} />
    </TestProviders>,
  );
}

describe('PeaCard', () => {
  afterEach(() => {
    mocks.send.mockReset();
    mocks.prefs = {};
    vi.unstubAllGlobals();
  });

  it('invites to configure the PEA when no account is configured', async () => {
    mocks.send.mockResolvedValue(makeResponse());
    renderCard();

    expect(
      await screen.findByText(/No PEA account is configured yet/),
    ).toBeInTheDocument();
  });

  it('shows the summary and flags positions without quotes', async () => {
    mocks.send.mockResolvedValue(
      makeResponse({
        configured: true,
        account: {
          id: 'account-1',
          name: 'PEA',
          offbudget: true,
          closed: false,
        },
        config: {
          accountId: 'account-1',
          securities: [{ payeeId: 'payee-a', ticker: 'AAA.PA', isin: null }],
          quotesUrl: null,
        },
        summary: {
          invested: 1_000_000,
          cash: 507_500,
          positions: [
            {
              payeeId: 'payee-a',
              quantity: 100,
              costBasis: 500_000,
              averageCost: 50,
              quote: null,
              value: null,
              unrealizedGain: null,
              dayContribution: null,
              allocation: null,
            },
          ],
          securityResults: [
            {
              payeeId: 'payee-a',
              realizedGain: 0,
              dividends: 7_500,
              quantity: 100,
            },
          ],
          realizedGain: 7_500,
          dividends: 7_500,
          unrealizedGain: 0,
          totalValue: 507_500,
          dayContribution: null,
          quotesComplete: false,
          malformed: [],
        },
      }),
    );
    renderCard();

    expect(await screen.findByText('Total invested')).toBeInTheDocument();
    expect(screen.getByText('Fictional Security A')).toBeInTheDocument();
    expect(screen.getByText(/Quote unavailable/)).toBeInTheDocument();
    // Current value must not be presented without quotes.
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0);
  });

  it('fetches quotes from the configured proxy and passes them to the handler', async () => {
    mocks.prefs = {
      'pea-account-id': 'account-1',
      'pea-securities':
        '{"version":1,"securities":[{"payeeId":"payee-a","ticker":"AAA.PA"}]}',
      'pea-quotes-url': 'https://example.com/quotes',
    };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        chart: {
          result: [
            {
              meta: {
                currency: 'EUR',
                exchangeTimezoneName: 'Europe/Paris',
                regularMarketPrice: 65,
                regularMarketTime: Date.UTC(2026, 0, 7, 16) / 1000,
              },
              timestamp: [
                Date.UTC(2026, 0, 6, 8) / 1000,
                Date.UTC(2026, 0, 7, 8) / 1000,
              ],
              indicators: { quote: [{ close: [64, 65] }] },
            },
          ],
          error: null,
        },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    mocks.send.mockImplementation(
      async (_method: string, input: { quotes?: Record<string, unknown> }) =>
        makeResponse({
          configured: true,
          account: {
            id: 'account-1',
            name: 'PEA',
            offbudget: true,
            closed: false,
          },
          config: {
            accountId: 'account-1',
            securities: [{ payeeId: 'payee-a', ticker: 'AAA.PA', isin: null }],
            quotesUrl: 'https://example.com/quotes',
          },
          summary: {
            invested: 1_000_000,
            cash: 507_500,
            positions: [
              {
                payeeId: 'payee-a',
                quantity: 100,
                costBasis: 500_000,
                averageCost: 50,
                quote: input.quotes?.['payee-a']
                  ? {
                      price: 65,
                      previousClose: 64,
                      source: 'Yahoo Finance',
                      timestamp: '2026-01-07T16:00:00.000Z',
                    }
                  : null,
                value: input.quotes?.['payee-a'] ? 650_000 : null,
                unrealizedGain: input.quotes?.['payee-a'] ? 150_000 : null,
                dayContribution: input.quotes?.['payee-a'] ? 10_000 : null,
                allocation: input.quotes?.['payee-a'] ? 0.56 : null,
              },
            ],
            securityResults: [],
            realizedGain: 0,
            dividends: 0,
            unrealizedGain: 150_000,
            totalValue: 1_157_500,
            dayContribution: 10_000,
            quotesComplete: !!input.quotes?.['payee-a'],
            malformed: [],
          },
        }),
    );
    renderCard();

    expect(
      await screen.findByText(/Quotes: Yahoo Finance via the quotes proxy/),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.com/quotes/chart/AAA.PA?range=5d&interval=1d',
      expect.anything(),
    );
    expect(screen.getByLabelText('Refresh quotes')).toBeInTheDocument();
  });
});
