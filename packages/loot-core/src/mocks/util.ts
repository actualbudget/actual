import fs from 'node:fs/promises';
import { stripVTControlCharacters } from 'node:util';

import { diff } from 'jest-diff';

import { toText } from '#shared/to-text';

export function expectSnapshotWithDiffer(
  initialValue: unknown,
  { onlyUpdates }: { onlyUpdates?: boolean } = {},
) {
  let currentValue = initialValue;
  if (!onlyUpdates) {
    expect(initialValue).toMatchSnapshot();
  }
  return {
    expectToMatchDiff: (value: unknown) => {
      const difference = diff(currentValue, value, {
        aAnnotation: 'First value',
        bAnnotation: 'Second value',
        contextLines: 5,
        expand: false,
      });
      expect(stripVTControlCharacters(difference ?? '')).toMatchSnapshot();
      currentValue = value;
    },
  };
}

export function patchFetchForSqlJS(baseURL: string) {
  // Patch the global fetch to resolve to a file
  // This is a workaround for the fact that initSqlJS uses fetch to load the wasm file
  // and we can't use the file protocol directly in tests
  vi.spyOn(global, 'fetch').mockImplementation(
    async (url: string | URL | Request) => {
      if (typeof url === 'string' && url.startsWith(baseURL)) {
        return new Response(new Uint8Array(await fs.readFile(url)), {
          status: 200,
          statusText: 'OK',
          headers: {
            'Content-Type': 'application/wasm',
          },
        });
      }
      return Promise.reject(new Error(`fetch not mocked for ${toText(url)}`));
    },
  );
}
