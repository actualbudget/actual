import React from 'react';
import { ListBox, ListBoxItem } from 'react-aria-components';
import { initReactI18next } from 'react-i18next';

import { initServer } from '@actual-app/core/platform/client/connection';
import { q } from '@actual-app/core/shared/query';
import type {
  ScheduleEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';
import i18n from 'i18next';

import { SchedulesProvider } from '#hooks/useCachedSchedules';
import { DisplayPayeeProvider } from '#hooks/useDisplayPayee';
import { TestProviders } from '#mocks';

import { TransactionListItem } from './TransactionListItem';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

void i18n.use(initReactI18next).init({
  lng: 'en',
  initAsync: false,
  resources: { en: { translation: {} } },
  interpolation: { escapeValue: false },
});

const schedule: ScheduleEntity = {
  id: 'schedule-1',
  name: 'Monthly rent',
  rule: 'rule-1',
  next_date: '2017-01-01',
  completed: false,
  posts_transaction: false,
  tombstone: false,
  _payee: 'alice-id',
  _account: 'account-1',
  _amount: -1000,
  _amountOp: 'is',
  _date: '2017-01-01',
  _conditions: [],
  _actions: [],
};

const previewTransaction: TransactionEntity = {
  id: 'preview/schedule-1/2017-01-01',
  account: 'account-1',
  amount: -1000,
  date: '2017-01-01',
  schedule: 'schedule-1',
};

function renderItems(transactions: TransactionEntity[]) {
  render(
    <TestProviders>
      <SchedulesProvider query={q('schedules').select('*')}>
        <DisplayPayeeProvider transactions={transactions}>
          <ListBox aria-label="Transaction list" items={transactions}>
            {transaction => (
              <ListBoxItem textValue={transaction.id}>
                {itemProps => (
                  <TransactionListItem
                    {...itemProps}
                    transaction={transaction}
                    onPress={vi.fn()}
                    onLongPress={vi.fn()}
                  />
                )}
              </ListBoxItem>
            )}
          </ListBox>
        </DisplayPayeeProvider>
      </SchedulesProvider>
    </TestProviders>,
  );
}

describe('TransactionListItem', () => {
  beforeEach(() => {
    initServer({
      query: async query => ({
        data: query.table === 'schedules' ? [schedule] : [],
        dependencies: [],
      }),
      'get-categories': async () => ({ grouped: [], list: [] }),
      'accounts-get': async () => [],
      'payees-get': async () => [],
      'tags-get': async () => [],
    });
  });

  it('labels the schedule name only on upcoming transactions without a note', async () => {
    renderItems([
      previewTransaction,
      {
        ...previewTransaction,
        id: 'preview/schedule-1/2017-02-01',
        notes: 'Pay the landlord',
      },
      { ...previewTransaction, id: 'posted-transaction' },
    ]);

    expect(
      await screen.findByText('Schedule: Monthly rent'),
    ).toBeInTheDocument();
    expect(screen.getByText('Pay the landlord')).toBeInTheDocument();
    expect(screen.getAllByText(/Monthly rent/)).toHaveLength(1);
  });
});
