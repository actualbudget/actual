import type { ComponentProps } from 'react';

import { sendCatch } from '@actual-app/core/platform/client/connection';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { TestProviders } from '#mocks';

import {
  GoCardlessExternalMsgModal,
  SLOW_LINKING_NOTICE_DELAY_MS,
} from './GoCardlessExternalMsgModal';

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  sendCatch: vi.fn(),
}));

vi.mock('#hooks/useGlobalPref', () => ({
  useGlobalPref: () => [null],
}));

vi.mock('#hooks/useGoCardlessStatus', () => ({
  useGoCardlessStatus: () => ({
    configuredGoCardless: true,
    isLoading: false,
  }),
}));

describe('GoCardlessExternalMsgModal - Country Auto-selection', () => {
  const mockProps = {
    onMoveExternal: vi.fn(),
    onSuccess: vi.fn(),
    onClose: vi.fn(),
  };

  const originalIntl = global.Intl;
  const originalNavigator = global.navigator;

  beforeEach(() => {
    vi.mocked(sendCatch).mockResolvedValue({ data: [], error: undefined });
  });

  afterEach(() => {
    global.Intl = originalIntl;
    Object.defineProperty(global, 'navigator', {
      value: originalNavigator,
      writable: true,
    });
    vi.clearAllMocks();
  });

  it('should pre-select country based on browser timezone', () => {
    // Mock timezone to Germany
    global.Intl = {
      ...originalIntl,
      DateTimeFormat: vi.fn(function () {
        return { resolvedOptions: () => ({ timeZone: 'Europe/Berlin' }) };
      }) as unknown as typeof Intl.DateTimeFormat,
    } as typeof Intl;

    Object.defineProperty(global, 'navigator', {
      value: { language: 'en' },
      writable: true,
    });

    render(
      <TestProviders>
        <GoCardlessExternalMsgModal {...mockProps} />
      </TestProviders>,
    );

    const countryInput = screen.getByPlaceholderText('(please select)');
    // The Autocomplete component displays the country name, not the code
    expect(countryInput).toHaveValue('Germany');
  });

  it('should pre-select country based on locale when timezone is not in EU', () => {
    // Mock timezone to US (not supported)
    global.Intl = {
      ...originalIntl,
      DateTimeFormat: vi.fn(function () {
        return { resolvedOptions: () => ({ timeZone: 'America/New_York' }) };
      }) as unknown as typeof Intl.DateTimeFormat,
    } as typeof Intl;

    // But locale is UK
    Object.defineProperty(global, 'navigator', {
      value: { language: 'en-GB' },
      writable: true,
    });

    render(
      <TestProviders>
        <GoCardlessExternalMsgModal {...mockProps} />
      </TestProviders>,
    );

    const countryInput = screen.getByPlaceholderText('(please select)');
    expect(countryInput).toHaveValue('United Kingdom');
  });

  it('should leave country empty when neither timezone nor locale match', () => {
    // Mock timezone to US
    global.Intl = {
      ...originalIntl,
      DateTimeFormat: vi.fn(function () {
        return { resolvedOptions: () => ({ timeZone: 'America/New_York' }) };
      }) as unknown as typeof Intl.DateTimeFormat,
    } as typeof Intl;

    // Locale is also US
    Object.defineProperty(global, 'navigator', {
      value: { language: 'en-US' },
      writable: true,
    });

    render(
      <TestProviders>
        <GoCardlessExternalMsgModal {...mockProps} />
      </TestProviders>,
    );

    const countryInput = screen.getByPlaceholderText('(please select)');
    expect(countryInput).toHaveValue('');
  });

  it('should prioritize timezone over locale', () => {
    // Mock timezone to France
    global.Intl = {
      ...originalIntl,
      DateTimeFormat: vi.fn(function () {
        return { resolvedOptions: () => ({ timeZone: 'Europe/Paris' }) };
      }) as unknown as typeof Intl.DateTimeFormat,
    } as typeof Intl;

    // Locale is German
    Object.defineProperty(global, 'navigator', {
      value: { language: 'de-DE' },
      writable: true,
    });

    render(
      <TestProviders>
        <GoCardlessExternalMsgModal {...mockProps} />
      </TestProviders>,
    );

    const countryInput = screen.getByPlaceholderText('(please select)');
    // Should select France from timezone, not Germany from locale
    expect(countryInput).toHaveValue('France');
  });
});

describe('GoCardlessExternalMsgModal - Bank list errors', () => {
  const mockProps = {
    onMoveExternal: vi.fn(),
    onSuccess: vi.fn(),
    onClose: vi.fn(),
  };

  const originalIntl = global.Intl;
  const originalNavigator = global.navigator;

  beforeEach(() => {
    // Pre-select a country so the modal actually fetches the bank list.
    global.Intl = {
      ...originalIntl,
      DateTimeFormat: vi.fn(function () {
        return { resolvedOptions: () => ({ timeZone: 'Europe/Berlin' }) };
      }) as unknown as typeof Intl.DateTimeFormat,
    } as typeof Intl;

    Object.defineProperty(global, 'navigator', {
      value: { language: 'en' },
      writable: true,
    });
  });

  afterEach(() => {
    global.Intl = originalIntl;
    Object.defineProperty(global, 'navigator', {
      value: originalNavigator,
      writable: true,
    });
    vi.clearAllMocks();
  });

  function renderModal() {
    render(
      <TestProviders>
        <GoCardlessExternalMsgModal {...mockProps} />
      </TestProviders>,
    );
  }

  it('shows the reason GoCardless rejected the request', async () => {
    vi.mocked(sendCatch).mockResolvedValue({
      data: {
        error_code: 'INTERNAL_ERROR',
        error_type: 'IP address access denied',
        error_details: {
          status: 403,
          summary: 'IP address access denied',
          detail:
            "Your IP 203.0.113.7 isn't whitelisted to perform this action",
        },
      },
      error: undefined,
    });

    renderModal();

    expect(
      await screen.findByText(
        /IP address access denied: Your IP 203\.0\.113\.7 isn't whitelisted to perform this action/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/access credentials might be misconfigured/),
    ).not.toBeInTheDocument();
  });

  it('shows the rate limit GoCardless reported', async () => {
    vi.mocked(sendCatch).mockResolvedValue({
      data: {
        error_code: 'INTERNAL_ERROR',
        error_type:
          'Daily request limit set by the Institution has been exceeded',
        error_details: {
          status: 429,
          summary: 'Rate limit exceeded',
          detail: 'The rate limit for this resource is 4/day',
        },
      },
      error: undefined,
    });

    renderModal();

    expect(
      await screen.findByText(
        /Rate limit exceeded: The rate limit for this resource is 4\/day/,
      ),
    ).toBeInTheDocument();
  });

  it('falls back to the generic message when the failure carries no reason', async () => {
    vi.mocked(sendCatch).mockResolvedValue({
      data: undefined,
      error: { type: 'ServerError', code: 'network-failure' },
    });

    renderModal();

    expect(
      await screen.findByText(/access credentials might be misconfigured/),
    ).toBeInTheDocument();
  });

  it('ignores the response of a request the user has already superseded', async () => {
    type BankListResponse = Awaited<ReturnType<typeof sendCatch>>;

    const resolvers: Array<(response: BankListResponse) => void> = [];
    vi.mocked(sendCatch).mockImplementation(
      () =>
        new Promise<BankListResponse>(resolve => {
          resolvers.push(resolve);
        }),
    );

    renderModal();

    // Germany is pre-selected, so its bank list is already in flight. Switch to
    // France while that first request is still pending.
    const countryInput = screen.getByPlaceholderText('(please select)');
    await userEvent.clear(countryInput);
    await userEvent.type(countryInput, 'France{Enter}');

    await waitFor(() => expect(resolvers).toHaveLength(2));

    // The newest request (France) lands first...
    await act(async () => {
      resolvers[1]({
        data: [{ id: 'BANK_FR', name: 'French bank' }],
        error: undefined,
      });
    });

    // ...and the superseded German request fails afterwards.
    await act(async () => {
      resolvers[0]({
        data: {
          error_code: 'INTERNAL_ERROR',
          error_type: 'IP address access denied',
          error_details: {
            status: 403,
            summary: 'IP address access denied',
            detail:
              "Your IP 203.0.113.7 isn't whitelisted to perform this action",
          },
        },
        error: undefined,
      });
    });

    expect(
      screen.queryByText(/IP address access denied/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Failed loading available banks/),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Choose your bank:')).toBeInTheDocument();
  });
});

describe('GoCardlessExternalMsgModal - Slow linking', () => {
  const originalIntl = global.Intl;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    global.Intl = {
      ...originalIntl,
      DateTimeFormat: vi.fn(function () {
        return { resolvedOptions: () => ({ timeZone: 'Europe/Berlin' }) };
      }) as unknown as typeof Intl.DateTimeFormat,
    } as typeof Intl;
    vi.mocked(sendCatch).mockResolvedValue({
      data: [{ id: 'BANK_DE', name: 'German bank' }],
      error: undefined,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    global.Intl = originalIntl;
    vi.clearAllMocks();
  });

  async function startLinking(
    onMoveExternal: ComponentProps<
      typeof GoCardlessExternalMsgModal
    >['onMoveExternal'],
  ) {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <TestProviders>
        <GoCardlessExternalMsgModal
          onMoveExternal={onMoveExternal}
          onSuccess={vi.fn()}
          onClose={vi.fn()}
        />
      </TestProviders>,
    );

    await screen.findByText('Choose your bank:');
    // The country field comes first; the bank field is the second input.
    const bankInput = screen.getAllByPlaceholderText('(please select)')[1];
    await user.click(bankInput);
    await user.click(await screen.findByText('German bank'));
    await user.click(
      screen.getByRole('button', { name: /Link bank in browser/ }),
    );
    return user;
  }

  it('keeps waiting and shows a notice after the delay', async () => {
    // Never resolves: GoCardless is still waiting on the bank.
    await startLinking(
      () =>
        new Promise<never>(() => {
          // never settles: GoCardless is still waiting on the bank
        }),
    );

    expect(
      await screen.findByText('Waiting on GoCardless...'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/taking longer than expected/),
    ).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(SLOW_LINKING_NOTICE_DELAY_MS + 1000);
    });

    expect(screen.getByText(/taking longer than expected/)).toBeInTheDocument();
    expect(screen.getByText('Waiting on GoCardless...')).toBeInTheDocument();
    expect(screen.queryByText(/Timed out/)).not.toBeInTheDocument();
  });

  it('restarts the notice delay when the user retries linking', async () => {
    const user = await startLinking(
      () =>
        new Promise<never>(() => {
          // never settles: GoCardless is still waiting on the bank
        }),
    );

    await act(async () => {
      vi.advanceTimersByTime(SLOW_LINKING_NOTICE_DELAY_MS + 1000);
    });
    expect(screen.getByText(/taking longer than expected/)).toBeInTheDocument();

    await user.click(screen.getByText(/Account linking not opening/));

    expect(
      screen.queryByText(/taking longer than expected/),
    ).not.toBeInTheDocument();
  });

  it('ignores the result of an attempt that a retry replaced', async () => {
    let settleFirst:
      | ((result: { error: 'unknown'; message: string }) => void)
      | undefined;
    const onMoveExternal = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            settleFirst = resolve;
          }),
      )
      .mockImplementation(
        () =>
          new Promise<never>(() => {
            // never settles: the newest attempt is still waiting
          }),
      );
    const user = await startLinking(onMoveExternal);

    await user.click(screen.getByText(/Account linking not opening/));
    expect(onMoveExternal).toHaveBeenCalledTimes(2);

    await act(async () => {
      settleFirst?.({ error: 'unknown', message: 'first attempt failed' });
    });

    expect(screen.queryByText(/first attempt failed/)).not.toBeInTheDocument();
    expect(screen.getByText('Waiting on GoCardless...')).toBeInTheDocument();
  });

  it('offers a real link once the bank link is ready', async () => {
    await startLinking(({ onLinkReady }) => {
      onLinkReady('https://bank.example/authorize');
      return new Promise<never>(() => {
        // never settles: the user has not finished at the bank yet
      });
    });

    expect(
      screen.getByRole('link', { name: /Account linking not opening/ }),
    ).toHaveAttribute('href', 'https://bank.example/authorize');
  });
});
