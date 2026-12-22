import * as api from '@actual-app/api';
import { Command } from 'commander';

import { printOutput } from '#output';

import { registerAccountsCommand } from './accounts';

vi.mock('@actual-app/api', () => ({
  getAccounts: vi.fn().mockResolvedValue([]),
  createAccount: vi.fn().mockResolvedValue('new-id'),
  updateAccount: vi.fn().mockResolvedValue(undefined),
  closeAccount: vi.fn().mockResolvedValue(undefined),
  reopenAccount: vi.fn().mockResolvedValue(undefined),
  deleteAccount: vi.fn().mockResolvedValue(undefined),
  getAccountBalance: vi.fn().mockResolvedValue(10000),
}));

vi.mock('#connection', () => ({
  withConnection: vi.fn((_opts, fn) => fn()),
}));

vi.mock('#output', () => ({
  printOutput: vi.fn(),
}));

function createProgram(): Command {
  const program = new Command();
  program.option('--format <format>');
  program.option('--server-url <url>');
  program.option('--password <pw>');
  program.option('--session-token <token>');
  program.option('--sync-id <id>');
  program.option('--data-dir <dir>');
  program.option('--verbose');
  program.exitOverride();
  registerAccountsCommand(program);
  return program;
}

async function run(args: string[]) {
  const program = createProgram();
  await program.parseAsync(['node', 'test', ...args]);
}

describe('accounts commands', () => {
  let stderrSpy: ReturnType<typeof vi.spyOn>;
  let stdoutSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    stderrSpy = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);
    stdoutSpy = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
  });

  afterEach(() => {
    stderrSpy.mockRestore();
    stdoutSpy.mockRestore();
  });

  describe('list', () => {
    it('calls api.getAccounts and prints result with computed balance', async () => {
      const accounts = [
        { id: '1', name: 'Checking', offbudget: false, closed: false },
      ];
      vi.mocked(api.getAccounts).mockResolvedValue(accounts);

      await run(['accounts', 'list']);

      expect(api.getAccounts).toHaveBeenCalled();
      expect(api.getAccountBalance).toHaveBeenCalledWith('1');
      expect(printOutput).toHaveBeenCalledWith(
        [
          {
            id: '1',
            name: 'Checking',
            offbudget: false,
            closed: false,
            balance: 10000,
          },
        ],
        undefined,
      );
    });

    it('passes format option to printOutput', async () => {
      vi.mocked(api.getAccounts).mockResolvedValue([]);

      await run(['--format', 'csv', 'accounts', 'list']);

      expect(printOutput).toHaveBeenCalledWith([], 'csv');
    });

    it('filters out closed accounts by default', async () => {
      vi.mocked(api.getAccounts).mockResolvedValue([
        { id: '1', name: 'Open', offbudget: false, closed: false },
        { id: '2', name: 'Closed', offbudget: false, closed: true },
      ]);

      await run(['accounts', 'list']);

      expect(printOutput).toHaveBeenCalledWith(
        [
          {
            id: '1',
            name: 'Open',
            offbudget: false,
            closed: false,
            balance: 10000,
          },
        ],
        undefined,
      );
    });

    it('includes closed accounts when --include-closed is passed', async () => {
      vi.mocked(api.getAccounts).mockResolvedValue([
        { id: '1', name: 'Open', offbudget: false, closed: false },
        { id: '2', name: 'Closed', offbudget: false, closed: true },
      ]);

      await run(['accounts', 'list', '--include-closed']);

      expect(printOutput).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ id: '2', closed: true }),
        ]),
        undefined,
      );
    });

    it('sorts on-budget accounts before off-budget', async () => {
      vi.mocked(api.getAccounts).mockResolvedValue([
        { id: '1', name: 'OffBudget', offbudget: true, closed: false },
        { id: '2', name: 'OnBudget', offbudget: false, closed: false },
      ]);

      await run(['accounts', 'list']);

      const output = vi.mocked(printOutput).mock.calls[0][0] as Array<{
        id: string;
      }>;
      expect(output[0].id).toBe('2'); // on-budget first
      expect(output[1].id).toBe('1'); // off-budget second
    });
  });

  describe('create', () => {
    it('passes name and defaults to api.createAccount', async () => {
      await run(['accounts', 'create', '--name', 'Savings']);

      expect(api.createAccount).toHaveBeenCalledWith(
        { name: 'Savings', offbudget: false },
        0,
      );
      expect(printOutput).toHaveBeenCalledWith({ id: 'new-id' }, undefined);
    });

    it('passes offbudget and balance options', async () => {
      await run([
        'accounts',
        'create',
        '--name',
        'Investments',
        '--offbudget',
        '--balance',
        '50000',
      ]);

      expect(api.createAccount).toHaveBeenCalledWith(
        { name: 'Investments', offbudget: true },
        50000,
      );
    });
  });

  describe('update', () => {
    it('passes fields to api.updateAccount', async () => {
      await run(['accounts', 'update', 'acct-1', '--name', 'NewName']);

      expect(api.updateAccount).toHaveBeenCalledWith('acct-1', {
        name: 'NewName',
      });
      expect(printOutput).toHaveBeenCalledWith(
        { success: true, id: 'acct-1' },
        undefined,
      );
    });

    it('passes offbudget true', async () => {
      await run([
        'accounts',
        'update',
        'acct-1',
        '--name',
        'X',
        '--offbudget',
        'true',
      ]);

      expect(api.updateAccount).toHaveBeenCalledWith('acct-1', {
        name: 'X',
        offbudget: true,
      });
    });

    it('passes offbudget false', async () => {
      await run([
        'accounts',
        'update',
        'acct-1',
        '--name',
        'X',
        '--offbudget',
        'false',
      ]);

      expect(api.updateAccount).toHaveBeenCalledWith('acct-1', {
        name: 'X',
        offbudget: false,
      });
    });

    it('rejects invalid offbudget value', async () => {
      await expect(
        run(['accounts', 'update', 'acct-1', '--offbudget', 'yes']),
      ).rejects.toThrow(
        'Invalid --offbudget: "yes". Expected "true" or "false".',
      );
    });

    it('rejects empty name', async () => {
      await expect(
        run(['accounts', 'update', 'acct-1', '--name', '  ']),
      ).rejects.toThrow('Invalid --name: must be a non-empty string.');
    });

    it('rejects update with no fields', async () => {
      await expect(run(['accounts', 'update', 'acct-1'])).rejects.toThrow(
        'No update fields provided. Use --name or --offbudget.',
      );
    });
  });

  describe('close', () => {
    it('passes transfer options to api.closeAccount', async () => {
      await run([
        'accounts',
        'close',
        'acct-1',
        '--transfer-account',
        'acct-2',
      ]);

      expect(api.closeAccount).toHaveBeenCalledWith(
        'acct-1',
        'acct-2',
        undefined,
      );
    });

    it('passes transfer category', async () => {
      await run([
        'accounts',
        'close',
        'acct-1',
        '--transfer-category',
        'cat-1',
      ]);

      expect(api.closeAccount).toHaveBeenCalledWith(
        'acct-1',
        undefined,
        'cat-1',
      );
    });
  });

  describe('reopen', () => {
    it('calls api.reopenAccount', async () => {
      await run(['accounts', 'reopen', 'acct-1']);

      expect(api.reopenAccount).toHaveBeenCalledWith('acct-1');
      expect(printOutput).toHaveBeenCalledWith(
        { success: true, id: 'acct-1' },
        undefined,
      );
    });
  });

  describe('delete', () => {
    it('calls api.deleteAccount', async () => {
      await run(['accounts', 'delete', 'acct-1']);

      expect(api.deleteAccount).toHaveBeenCalledWith('acct-1');
      expect(printOutput).toHaveBeenCalledWith(
        { success: true, id: 'acct-1' },
        undefined,
      );
    });
  });

  describe('balance', () => {
    it('calls api.getAccountBalance without cutoff', async () => {
      await run(['accounts', 'balance', 'acct-1']);

      expect(api.getAccountBalance).toHaveBeenCalledWith('acct-1', undefined);
      expect(printOutput).toHaveBeenCalledWith(
        { id: 'acct-1', balance: 10000 },
        undefined,
      );
    });

    it.each([
      { timezone: 'America/Los_Angeles', offset: 480 },
      { timezone: 'UTC', offset: 0 },
      { timezone: 'Pacific/Auckland', offset: -780 },
    ])(
      'uses the local cutoff day in $timezone',
      async ({ timezone, offset }) => {
        vi.stubEnv('TZ', timezone);
        try {
          const expected = new Date(2025, 0, 15);
          expect(expected.getTimezoneOffset()).toBe(offset);

          await run([
            'accounts',
            'balance',
            'acct-1',
            '--cutoff',
            '2025-01-15',
          ]);

          const [id, cutoff] =
            vi.mocked(api.getAccountBalance).mock.calls[0] ?? [];
          expect(id).toBe('acct-1');
          expect([
            cutoff?.getFullYear(),
            cutoff?.getMonth(),
            cutoff?.getDate(),
          ]).toEqual([2025, 0, 15]);
        } finally {
          vi.unstubAllEnvs();
        }
      },
    );

    it.each([
      { timezone: 'UTC', cutoff: '2025-02-30' },
      { timezone: 'UTC', cutoff: '2025-02-29' },
      { timezone: 'Pacific/Apia', cutoff: '2011-12-30' },
    ])(
      'rejects $cutoff in $timezone before calling the API',
      async ({ timezone, cutoff }) => {
        vi.stubEnv('TZ', timezone);
        try {
          await expect(
            run(['accounts', 'balance', 'acct-1', '--cutoff', cutoff]),
          ).rejects.toThrow('Invalid cutoff date');
          expect(api.getAccountBalance).not.toHaveBeenCalled();
        } finally {
          vi.unstubAllEnvs();
        }
      },
    );

    it.each([
      { timezone: 'UTC', cutoff: '2024-02-29', day: [2024, 1, 29] },
      {
        timezone: 'America/Sao_Paulo',
        cutoff: '2018-11-04',
        day: [2018, 10, 4],
      },
    ])(
      'accepts the valid date $cutoff in $timezone',
      async ({ timezone, cutoff, day }) => {
        vi.stubEnv('TZ', timezone);
        try {
          await run(['accounts', 'balance', 'acct-1', '--cutoff', cutoff]);

          const [id, date] =
            vi.mocked(api.getAccountBalance).mock.calls[0] ?? [];
          expect(id).toBe('acct-1');
          expect([
            date?.getFullYear(),
            date?.getMonth(),
            date?.getDate(),
          ]).toEqual(day);
        } finally {
          vi.unstubAllEnvs();
        }
      },
    );

    it.each(['2025-01-15T01:00:00Z', '2025-02-30T01:00:00Z'])(
      'preserves an explicit cutoff timestamp %s',
      async timestamp => {
        await run(['accounts', 'balance', 'acct-1', '--cutoff', timestamp]);

        expect(api.getAccountBalance).toHaveBeenCalledWith(
          'acct-1',
          new Date(timestamp),
        );
      },
    );

    it('rejects an invalid cutoff date before calling the API', async () => {
      await expect(
        run(['accounts', 'balance', 'acct-1', '--cutoff', 'not-a-date']),
      ).rejects.toThrow('Invalid cutoff date');
      expect(api.getAccountBalance).not.toHaveBeenCalled();
    });
  });
});
