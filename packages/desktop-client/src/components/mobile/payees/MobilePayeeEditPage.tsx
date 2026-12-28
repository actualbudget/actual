import React, { useCallback, useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import type {} from '@actual-app/core/types/models';

import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { InputField } from '#components/mobile/MobileForms';
import { MobilePageHeader, Page } from '#components/Page';
import { useAdjustStateOnChange } from '#hooks/useAdjustStateOnChange';
import { useNavigate } from '#hooks/useNavigate';
import { usePayees } from '#hooks/usePayees';
import { useUndo } from '#hooks/useUndo';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

export function MobilePayeeEditPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const dispatch = useDispatch();
  // Carries the payees list filter so it survives the round trip.
  const payeesListPath = `/settings/payees${location.search}`;
  const { showUndoNotification } = useUndo();
  const { data: payees = [] } = usePayees();

  const payee = payees.find(p => p.id === id);
  const [editedPayeeName, setEditedPayeeName] = useState('');
  const isLoading = !payee;

  useAdjustStateOnChange(() => {
    setEditedPayeeName(payee?.name ?? '');
  }, [payee]);

  const isMissing = Boolean(id) && !payee;
  useEffect(() => {
    if (isMissing) {
      void navigate(payeesListPath);
    }
  }, [isMissing, navigate, payeesListPath]);

  const handleCancel = useCallback(() => {
    void navigate(-1);
  }, [navigate]);

  const handleSave = useCallback(async () => {
    if (!payee || !editedPayeeName.trim()) {
      return;
    }

    try {
      await send('payees-batch-change', {
        updated: [{ id: payee.id, name: editedPayeeName.trim() }],
      });
      showUndoNotification({
        message: t('Payee {{oldName}} renamed to {{newName}}', {
          oldName: payee.name,
          newName: editedPayeeName.trim(),
        }),
      });
      void navigate(payeesListPath);
    } catch (error) {
      console.error('Failed to update payee:', error);
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t('Failed to update payee. Please try again.'),
          },
        }),
      );
    }
  }, [
    payee,
    editedPayeeName,
    dispatch,
    showUndoNotification,
    t,
    navigate,
    payeesListPath,
  ]);

  // Show loading state while fetching payee
  if (isLoading) {
    return (
      <Page
        header={
          <MobilePageHeader
            title={t('Loading...')}
            leftContent={<MobileBackButton onPress={handleCancel} />}
          />
        }
        padding={0}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: theme.mobilePageBackground,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Text>
            <Trans>Loading payee...</Trans>
          </Text>
        </View>
      </Page>
    );
  }

  return (
    <Page
      header={
        <MobilePageHeader
          title={t('Edit Payee')}
          leftContent={<MobileBackButton onPress={handleCancel} />}
        />
      }
      footer={
        <View
          style={{
            paddingLeft: styles.mobileEditingPadding,
            paddingRight: styles.mobileEditingPadding,
            paddingTop: 10,
            paddingBottom: 'calc(10px + env(safe-area-inset-bottom))',
            backgroundColor: theme.tableHeaderBackground,
            borderTopWidth: 1,
            borderColor: theme.tableBorder,
          }}
        >
          <Button
            variant="primary"
            onPress={handleSave}
            isDisabled={!editedPayeeName.trim()}
            style={{ height: styles.mobileMinHeight }}
          >
            <Trans>Save</Trans>
          </Button>
        </View>
      }
    >
      <View style={{ paddingTop: 20 }}>
        <InputField
          placeholder={t('Payee name')}
          value={editedPayeeName}
          onChangeValue={setEditedPayeeName}
        />
      </View>
    </Page>
  );
}
