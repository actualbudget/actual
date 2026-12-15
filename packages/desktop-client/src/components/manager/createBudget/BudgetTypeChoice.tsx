import React from 'react';
import { RadioGroup } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import type { BudgetType } from '@actual-app/core/server/prefs';
import { css } from '@emotion/css';

import { Link } from '#components/common/Link';
import { SettingsGroup } from '#components/settings/SettingsGroup';

import { BudgetTypeOption } from './BudgetTypeOption';

type BudgetTypeChoiceProps = {
  budgetType: BudgetType;
  onBudgetTypeChange: (budgetType: BudgetType) => void;
};

export function BudgetTypeChoice({
  budgetType,
  onBudgetTypeChange,
}: BudgetTypeChoiceProps) {
  const { t } = useTranslation();

  return (
    <SettingsGroup
      title={t('Budget type')}
      description={
        <Trans>
          Read more about{' '}
          <Link
            variant="external"
            to="https://actualbudget.org/docs/getting-started/envelope-budgeting"
            linkColor="purple"
          >
            envelope budgeting
          </Link>{' '}
          and{' '}
          <Link
            variant="external"
            to="https://actualbudget.org/docs/getting-started/tracking-budget"
            linkColor="purple"
          >
            tracking budgeting
          </Link>
          . You can switch at any time in the settings.
        </Trans>
      }
    >
      <RadioGroup
        aria-label={t('Budget type')}
        value={budgetType}
        onChange={value =>
          onBudgetTypeChange(value === 'tracking' ? 'tracking' : 'envelope')
        }
        className={css({
          display: 'flex',
          flexDirection: 'column',
          '& > * + *': {
            borderTop: `1px solid ${theme.settingsCardBorder}`,
          },
        })}
      >
        <BudgetTypeOption
          value="envelope"
          title={t('Envelope budgeting')}
          note={t('Recommended')}
          description={t(
            'Budget only the money you already have. Category balances carry over from month to month.',
          )}
        />
        <BudgetTypeOption
          value="tracking"
          title={t('Tracking budgeting')}
          description={t(
            'Budget against the income you expect. Category balances start again each month.',
          )}
        />
      </RadioGroup>
    </SettingsGroup>
  );
}
