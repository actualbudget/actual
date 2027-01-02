import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import { amountToInteger, integerToAmount } from '@actual-app/core/shared/util';
import type { IntegerAmount } from '@actual-app/core/shared/util';

import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { FieldLabel, TapField } from '#components/mobile/MobileForms';
import { CalculatorAmountInput } from '#components/mobile/transactions/CalculatorAmountInput';
import { useCoveringCategoryGroups } from '#hooks/useCoveringCategoryGroups';
import { pushModal } from '#modals/modalsSlice';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

type CoverModalProps = Extract<ModalType, { name: 'cover' }>['options'];

export function CoverModal({
  title,
  amount: initialAmount,
  categoryId,
  month,
  showToBeBudgeted = true,
  onSubmit,
}: CoverModalProps) {
  const { t } = useTranslation();

  const { categoryGroups, isLoading } = useCoveringCategoryGroups({
    month,
    categoryId,
    showToBeBudgeted,
  });
  const hasNothingToCoverWith = !isLoading && categoryGroups.length === 0;

  const [fromCategoryId, setFromCategoryId] = useState<string | null>(null);
  const dispatch = useDispatch();

  const openCategoryModal = useCallback(() => {
    dispatch(
      pushModal({
        modal: {
          name: 'category-autocomplete',
          options: {
            categoryGroups,
            month,
            onSelect: categoryId => {
              setFromCategoryId(categoryId);
            },
          },
        },
      }),
    );
  }, [categoryGroups, dispatch, month]);

  // The chosen category can run out of money while this is open
  const fromCategory = categoryGroups
    .flatMap(group => group.categories ?? [])
    .find(category => category.id === fromCategoryId);
  const [amount, setAmount] = useState<IntegerAmount>(
    Math.abs(initialAmount ?? 0),
  );

  const _onSubmit = () => {
    if (amount && fromCategory) {
      onSubmit(amount, fromCategory.id);
    }
  };

  // The picker keeps the list it is opened with, so wait for the balances
  const hasOpenedCategoryModal = useRef(false);
  useEffect(() => {
    if (!hasOpenedCategoryModal.current && categoryGroups.length > 0) {
      hasOpenedCategoryModal.current = true;
      openCategoryModal();
    }
  }, [categoryGroups, openCategoryModal]);

  const amountStyle = {
    marginLeft: styles.mobileEditingPadding,
    marginRight: styles.mobileEditingPadding,
  };
  const onAmountEnter = () => {
    if (!fromCategory && categoryGroups.length > 0) {
      openCategoryModal();
    }
  };

  return (
    <Modal
      name="cover"
      wrapperProps={{
        style: { paddingBottom: '30vh' },
      }}
    >
      {({ state }) => (
        <>
          <ModalHeader
            title={title}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          <View>
            <FieldLabel title={t('Cover this amount:')} />
            <CalculatorAmountInput
              variant="signed"
              value={integerToAmount(amount)}
              autoFocus
              autoFocusDelay={150}
              style={{ ...amountStyle, height: styles.mobileMinHeight }}
              onChange={newAmount => setAmount(amountToInteger(newAmount))}
              onEnter={onAmountEnter}
            />
          </View>

          <View>
            <FieldLabel title={t('From:')} />
            {hasNothingToCoverWith ? (
              <Text style={amountStyle}>
                <Trans>No categories have money available.</Trans>
              </Text>
            ) : (
              <TapField
                value={fromCategory?.name}
                isDisabled={isLoading}
                onPress={openCategoryModal}
              />
            )}
          </View>

          <View
            style={{
              justifyContent: 'center',
              alignItems: 'center',
              paddingTop: 10,
            }}
          >
            <Button
              variant="primary"
              isDisabled={!fromCategory}
              style={{
                height: styles.mobileMinHeight,
                marginLeft: styles.mobileEditingPadding,
                marginRight: styles.mobileEditingPadding,
              }}
              onPress={() => {
                _onSubmit();
                state.close();
              }}
            >
              <Trans>Transfer</Trans>
            </Button>
          </View>
        </>
      )}
    </Modal>
  );
}
