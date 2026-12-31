import { useEffect, useEffectEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { listen, send } from '@actual-app/core/platform/client/connection';

import {
  addNotification,
  removeNotification,
} from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

import { useFeatureFlag } from './useFeatureFlag';
import { useLocalPref } from './useLocalPref';

type MigrationResult = Awaited<
  ReturnType<typeof send<'budget/migrate-note-templates'>>
>;

const SKIPPED_NOTIFICATION_ID = 'template-migration-skipped';
const TEMPLATE_TABLES = ['notes', 'categories'];

function getSkippedSignature(skipped: MigrationResult['skipped']) {
  return skipped
    .flatMap(({ id, lines }) => lines.map(line => `${id}:${line}`))
    .sort()
    .join('\n');
}

export function useTemplateMigration() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const isEnabled = useFeatureFlag('goalTemplatesEnabled');
  const [skippedNotice, setSkippedNotice] = useLocalPref(
    'goalTemplates.skippedNotice',
  );
  const hasSynced = useRef(false);
  const isRunning = useRef(false);
  const isQueued = useRef(false);
  const isActive = useRef(false);

  const report = useEffectEvent(({ migrated, skipped }: MigrationResult) => {
    if (migrated.length > 0) {
      dispatch(
        addNotification({
          notification: {
            type: 'message',
            sticky: true,
            message: t(
              'Moved the templates in the notes of {{count}} categories to budget automations.',
              { count: migrated.length },
            ),
            pre: migrated.map(({ name }) => name).join('\n'),
          },
        }),
      );
    }

    const signature = getSkippedSignature(skipped);
    if (signature === (skippedNotice ?? '')) {
      return;
    }
    setSkippedNotice(signature);
    dispatch(removeNotification({ id: SKIPPED_NOTIFICATION_ID }));
    if (signature === '') {
      return;
    }
    dispatch(
      addNotification({
        notification: {
          type: 'warning',
          id: SKIPPED_NOTIFICATION_ID,
          sticky: true,
          message: t(
            '{{count}} categories still run from their notes because a line could not be moved. Fix the line and it will move over the next time the budget opens.',
            { count: skipped.length },
          ),
          pre: skipped
            .flatMap(({ name, lines }) => lines.map(line => `${name}: ${line}`))
            .join('\n'),
        },
      }),
    );
  });

  const migrate = useEffectEvent(async () => {
    if (!isActive.current) {
      return;
    }
    if (isRunning.current) {
      isQueued.current = true;
      return;
    }
    isRunning.current = true;
    try {
      do {
        isQueued.current = false;
        try {
          const result = await send('budget/migrate-note-templates', {});
          if (isActive.current) {
            report(result);
          }
        } catch (error) {
          console.error('Failed to move note templates to automations:', error);
        }
      } while (isQueued.current && isActive.current);
    } finally {
      isRunning.current = false;
    }
  });

  useEffect(() => {
    isActive.current = isEnabled;
    if (isEnabled && hasSynced.current) {
      void migrate();
    }
    return () => {
      isActive.current = false;
    };
  }, [isEnabled]);

  useEffect(() => {
    return listen('sync-event', event => {
      if (event.type !== 'success') {
        return;
      }
      if (!hasSynced.current) {
        hasSynced.current = true;
        void migrate();
        return;
      }
      if (event.tables.some(table => TEMPLATE_TABLES.includes(table))) {
        void migrate();
      }
    });
  }, []);
}
