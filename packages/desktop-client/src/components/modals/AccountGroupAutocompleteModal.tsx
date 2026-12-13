import React from 'react';
import { useTranslation } from 'react-i18next';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { AccountGroupAutocomplete } from '#components/autocomplete/AccountGroupAutocomplete';
import {
  Modal,
  ModalCloseButton,
  ModalHeader,
  ModalTitle,
} from '#components/common/Modal';
import { SectionLabel } from '#components/forms';
import type { Modal as ModalType } from '#modals/modalsSlice';

type AccountGroupAutocompleteModalProps = Extract<
  ModalType,
  { name: 'account-group-autocomplete' }
>['options'];

export function AccountGroupAutocompleteModal({
  onSelect,
  onClose,
}: AccountGroupAutocompleteModalProps) {
  const { t } = useTranslation();
  const { isNarrowWidth } = useResponsive();

  return (
    <Modal
      name="account-group-autocomplete"
      noAnimation={!isNarrowWidth}
      onClose={onClose}
      containerProps={{
        style: {
          height: isNarrowWidth
            ? 'calc(var(--visual-viewport-height) * 0.85)'
            : 275,
          backgroundColor: theme.menuAutoCompleteBackground,
        },
      }}
    >
      {({ state }) => (
        <>
          {isNarrowWidth && (
            <ModalHeader
              title={
                <ModalTitle
                  title={t('Account group')}
                  getStyle={() => ({ color: theme.menuAutoCompleteText })}
                />
              }
              rightContent={
                <ModalCloseButton
                  onPress={() => state.close()}
                  style={{ color: theme.menuAutoCompleteText }}
                />
              }
            />
          )}
          <View>
            {!isNarrowWidth && (
              <SectionLabel
                title={t('Account group')}
                style={{
                  alignSelf: 'center',
                  color: theme.menuAutoCompleteText,
                  marginBottom: 10,
                }}
              />
            )}
            <View style={{ flex: 1 }}>
              <AccountGroupAutocomplete
                allowCreate={false}
                focused
                embedded
                closeOnBlur={false}
                onClose={() => state.close()}
                containerProps={{
                  style: { height: isNarrowWidth ? '90vh' : 275 },
                }}
                onSelect={onSelect}
                value={null}
              />
            </View>
          </View>
        </>
      )}
    </Modal>
  );
}
