import React, { useId } from 'react';
import { RadioGroup } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type { BudgetType } from '@actual-app/core/server/prefs';
import { css } from '@emotion/css';

import { Link } from '#components/common/Link';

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
  const headingId = useId();

  return (
    <View
      style={{
        flexShrink: 0,
        paddingTop: spacing.md,
        paddingBottom: spacing.xs,
      }}
    >
      <View style={{ gap: spacing.xxs, padding: `0 ${spacing.lg}px` }}>
        <h2
          id={headingId}
          style={{ ...styles.mediumText, fontWeight: 600, margin: 0 }}
        >
          <Trans>Budget type</Trans>
        </h2>
        <Text
          style={{
            ...styles.smallText,
            lineHeight: 1.5,
            color: theme.settingsCardTextSubdued,
          }}
        >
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
        </Text>
      </View>
      <RadioGroup
        aria-labelledby={headingId}
        value={budgetType}
        onChange={value =>
          onBudgetTypeChange(value === 'tracking' ? 'tracking' : 'envelope')
        }
        className={css({ display: 'flex', flexDirection: 'column' })}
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
    </View>
  );
}
