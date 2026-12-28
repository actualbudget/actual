import * as api from '@actual-app/api';
import type { Command } from 'commander';

import { withConnection } from '#connection';
import { readJsonInput } from '#input';
import { printOutput } from '#output';

export function registerAutomationsCommand(program: Command) {
  const automations = program
    .command('automations')
    .description('Manage budget automations and end of month cleanup');

  automations
    .command('get <categoryId>')
    .description('List the automations of a category')
    .action(async (categoryId: string) => {
      const opts = program.opts();
      await withConnection(
        opts,
        async () => {
          const result = await api.getCategoryAutomations(categoryId);
          printOutput(result, opts.format);
        },
        { mutates: false },
      );
    });

  automations
    .command('set <categoryId>')
    .description('Replace the automations of a category')
    .option('--data <json>', 'Automations as a JSON array')
    .option(
      '--file <path>',
      'Read automations from JSON file (use - for stdin)',
    )
    .action(async (categoryId: string, cmdOpts) => {
      const opts = program.opts();
      await withConnection(
        opts,
        async () => {
          const input =
            readJsonInput<Parameters<typeof api.setCategoryAutomations>[1]>(
              cmdOpts,
            );
          await api.setCategoryAutomations(categoryId, input);
          printOutput({ success: true, id: categoryId }, opts.format);
        },
        { mutates: true },
      );
    });

  automations
    .command('get-cleanup <categoryId>')
    .description('List the end of month cleanup roles of a category')
    .action(async (categoryId: string) => {
      const opts = program.opts();
      await withConnection(
        opts,
        async () => {
          const result = await api.getCategoryAutomationCleanup(categoryId);
          printOutput(result, opts.format);
        },
        { mutates: false },
      );
    });

  automations
    .command('set-cleanup <categoryId>')
    .description('Replace the end of month cleanup roles of a category')
    .option('--data <json>', 'Cleanup roles as a JSON array')
    .option(
      '--file <path>',
      'Read cleanup roles from JSON file (use - for stdin)',
    )
    .action(async (categoryId: string, cmdOpts) => {
      const opts = program.opts();
      await withConnection(
        opts,
        async () => {
          const input =
            readJsonInput<
              Parameters<typeof api.setCategoryAutomationCleanup>[1]
            >(cmdOpts);
          await api.setCategoryAutomationCleanup(categoryId, input);
          printOutput({ success: true, id: categoryId }, opts.format);
        },
        { mutates: true },
      );
    });

  automations
    .command('cleanup-groups')
    .description('List cleanup groups')
    .action(async () => {
      const opts = program.opts();
      await withConnection(
        opts,
        async () => {
          const result = await api.getAutomationCleanupGroups();
          printOutput(result, opts.format);
        },
        { mutates: false },
      );
    });

  automations
    .command('create-cleanup-group')
    .description('Create a cleanup group')
    .requiredOption('--name <name>', 'Group name')
    .action(async cmdOpts => {
      const opts = program.opts();
      await withConnection(
        opts,
        async () => {
          const id = await api.createAutomationCleanupGroup(cmdOpts.name);
          printOutput({ id }, opts.format);
        },
        { mutates: true },
      );
    });
}
