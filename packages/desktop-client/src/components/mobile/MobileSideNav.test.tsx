import { MemoryRouter } from 'react-router';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTestAppStore, TestProviders } from '#mocks';

import { MobileSideNav } from './MobileSideNav';

describe('MobileSideNav', () => {
  it.each(['left', 'right'] as const)(
    'shows every tab on the %s and keeps notifications clear of it',
    side => {
      const store = createTestAppStore();
      const { unmount } = render(
        <TestProviders store={store}>
          <MemoryRouter initialEntries={['/budget']}>
            <MobileSideNav side={side} width={84} />
          </MemoryRouter>
        </TestProviders>,
      );

      expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual(
        [
          'Budget',
          'Transaction',
          'Accounts',
          'Reports',
          'Schedules',
          'Settings',
        ],
      );
      expect(screen.getByRole('navigation')).toHaveStyle({
        [side]: '0px',
        width: '84px',
      });
      // 13px on the outside puts the middle of the tabs 48px from the screen's
      // edge, under the clock: 13 + (84 - 1 - 13) / 2.
      expect(screen.getByRole('navigation').firstElementChild).toHaveStyle({
        [side === 'left' ? 'paddingLeft' : 'paddingRight']: '13px',
      });
      expect(store.getState().notifications.inset).toEqual({ [side]: 97 });

      unmount();

      expect(store.getState().notifications.inset).toEqual({});
    },
  );
});
