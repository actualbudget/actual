import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Select } from '@actual-app/components/select';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type { BudgetShortcuts } from '@actual-app/core/types/prefs';

import { Checkbox } from '#components/forms';
import {
  defaultBudgetShortcuts,
  spreadsheetShortcuts,
} from '#hooks/useBudgetShortcuts';
import { useLocalPref } from '#hooks/useLocalPref';

import { SettingsGroup } from './SettingsGroup';
import { SettingsRow } from './SettingsRow';

export function BudgetShortcutSettings() {
  const { t } = useTranslation();
  const [shortcuts = defaultBudgetShortcuts, setShortcuts, reset] =
    useLocalPref('budget.shortcuts');
  const keys = ['Enter', 'Tab'] as const;

  return (
    <SettingsGroup
      title={t('Budget shortcuts')}
      description={t(
        'These shortcuts apply to budget amounts on this device. Hold Shift with Enter or Tab to move in reverse.',
      )}
    >
      <SettingsRow
        title={t('Presets')}
        control={
          <View
            style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}
          >
            <Button onPress={() => setShortcuts(spreadsheetShortcuts)}>
              <Trans>Use spreadsheet shortcuts</Trans>
            </Button>
            <Button onPress={() => reset()}>
              <Trans>Restore defaults</Trans>
            </Button>
          </View>
        }
      />
      {keys.map(key => (
        <SettingsRow
          key={key}
          title={key === 'Enter' ? t('Enter') : t('Tab')}
          htmlFor={`budget-key-${key}`}
          titleId={`budget-label-${key}`}
          control={
            <Select<BudgetShortcuts['Enter']>
              id={`budget-key-${key}`}
              aria-labelledby={`budget-label-${key} budget-key-${key}`}
              value={shortcuts[key]}
              onChange={action => setShortcuts({ ...shortcuts, [key]: action })}
              options={[
                ['category', t('Move to next category')],
                ['month', t('Move to next month')],
                ['finish', t('Save and stop editing')],
              ]}
              style={{ width: 210 }}
            />
          }
        />
      ))}
      <SettingsRow
        title={t('Navigate with arrow keys')}
        htmlFor="budget-arrow-keys"
        description={t(
          'Click an amount or tab to the budget and press Enter. Use arrows to move between categories and months. Type to replace the selection or press F2 to edit. Escape cancels an edit. Press it again to leave the grid.',
        )}
        control={
          <Checkbox
            id="budget-arrow-keys"
            checked={shortcuts.arrowKeys}
            onChange={event =>
              setShortcuts({
                ...shortcuts,
                arrowKeys: event.currentTarget.checked,
              })
            }
            style={{ marginRight: 0 }}
          />
        }
      />
    </SettingsGroup>
  );
}
