import React from 'react';

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TestProviders } from '#mocks';

import { renderCustomLabel } from './renderCustomLabel';

describe('renderCustomLabel', () => {
  it.each([
    { size: undefined, threshold: undefined, visible: true },
    { size: 0, threshold: 20, visible: true },
    { size: 5, threshold: undefined, visible: false },
    { size: 1, threshold: 0, visible: true },
    { size: 19, threshold: 20, visible: false },
    { size: 20, threshold: 20, visible: false },
    { size: 21, threshold: 20, visible: true },
    { size: -19, threshold: 20, visible: false },
    { size: -20, threshold: 20, visible: false },
    { size: -21, threshold: 20, visible: true },
  ])(
    'sets label visibility to $visible for size $size and threshold $threshold',
    ({ size, threshold, visible }) => {
      const { container } = render(
        <TestProviders>
          <svg>
            {renderCustomLabel(0, 0, 'middle', '42%', 12, size, threshold)}
          </svg>
        </TestProviders>,
      );

      expect(container.querySelector('text')?.textContent).toBe(
        visible ? '42%' : '',
      );
    },
  );
});
