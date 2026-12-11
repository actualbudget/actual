import { Trans } from 'react-i18next';

import { render } from '@testing-library/react';

import '#i18n';

import { FormattedList } from './FormattedList';

describe('FormattedList', () => {
  it('renders element items as a localized list inside <Trans>', () => {
    const { container } = render(
      <Trans count={2}>
        The payees{' '}
        <FormattedList items={[<b key="a">Alice</b>, <b key="b">Bob</b>]} />{' '}
        have schedules that are due today.
      </Trans>,
    );

    expect(container.textContent).toBe(
      'The payees Alice and Bob have schedules that are due today.',
    );
    expect(container.querySelectorAll('b')).toHaveLength(2);
  });

  it('renders string items inside a nested element', () => {
    const { container } = render(
      <Trans>
        Filters on{' '}
        <strong>
          <FormattedList items={['payee', 'notes', 'amount']} />
        </strong>{' '}
        are ignored.
      </Trans>,
    );

    expect(container.textContent).toBe(
      'Filters on payee, notes, and amount are ignored.',
    );
  });
});
