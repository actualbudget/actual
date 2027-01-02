import React, { useState } from 'react';
import { Form } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import { evalArithmetic } from '@actual-app/core/shared/arithmetic';
import {
  amountToInteger,
  integerToCurrency,
} from '@actual-app/core/shared/util';
import type { IntegerAmount } from '@actual-app/core/shared/util';
import type { CategoryEntity } from '@actual-app/core/types/models';

import { CategoryAutocomplete } from '#components/autocomplete/CategoryAutocomplete';
import { useCoveringCategoryGroups } from '#hooks/useCoveringCategoryGroups';

type CoverMenuProps = {
  month: string;
  showToBeBudgeted?: boolean;
  initialAmount?: IntegerAmount | null;
  categoryId?: CategoryEntity['id'];
  onSubmit: (amount: IntegerAmount, categoryId: CategoryEntity['id']) => void;
  onClose: () => void;
};

export function CoverMenu({
  month,
  showToBeBudgeted = true,
  initialAmount = 0,
  categoryId,
  onSubmit,
  onClose,
}: CoverMenuProps) {
  const { t } = useTranslation();

  const { categoryGroups, isLoading } = useCoveringCategoryGroups({
    month,
    categoryId,
    showToBeBudgeted,
  });
  const hasNothingToCoverWith = !isLoading && categoryGroups.length === 0;

  const [fromCategoryId, setFromCategoryId] = useState<string | null>(null);
  // The chosen category can run out of money while this is open
  const fromCategory = categoryGroups
    .flatMap(group => group.categories ?? [])
    .find(category => category.id === fromCategoryId);

  const _initialAmount = integerToCurrency(Math.abs(initialAmount ?? 0));
  const [amount, setAmount] = useState<string>(_initialAmount);

  function _onSubmit() {
    const parsedAmount = evalArithmetic(amount || '');
    if (parsedAmount && fromCategory) {
      onSubmit(amountToInteger(parsedAmount), fromCategory.id);
    }
    onClose();
  }

  return (
    <Form
      onSubmit={e => {
        e.preventDefault();
        _onSubmit();
      }}
    >
      <View style={{ padding: 10 }}>
        <View style={{ marginBottom: 5 }}>
          <Trans>Cover this amount:</Trans>
        </View>
        <View>
          <Input
            defaultValue={_initialAmount}
            onUpdate={setAmount}
            onChangeValue={setAmount}
            style={styles.tnum}
          />
        </View>
        <View style={{ margin: '10px 0 5px 0' }}>
          <Trans>From:</Trans>
        </View>

        {hasNothingToCoverWith && (
          <Text>
            <Trans>No categories have money available.</Trans>
          </Text>
        )}
        {categoryGroups.length > 0 && (
          <CategoryAutocomplete
            categoryGroups={categoryGroups}
            value={fromCategory?.id ?? null}
            updateOnValueChange
            focused
            openOnFocus
            onSelect={(id: string | undefined) => setFromCategoryId(id || null)}
            inputProps={{
              placeholder: t('(none)'),
            }}
            showHiddenCategories={false}
          />
        )}

        <View
          style={{
            alignItems: 'flex-end',
            marginTop: 10,
          }}
        >
          <Button
            type="submit"
            variant="primary"
            isDisabled={!fromCategory}
            style={{
              fontSize: 12,
              paddingTop: 3,
            }}
          >
            <Trans>Transfer</Trans>
          </Button>
        </View>
      </View>
    </Form>
  );
}
