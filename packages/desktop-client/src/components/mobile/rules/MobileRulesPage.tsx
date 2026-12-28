import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { listen, send } from '@actual-app/core/platform/client/connection';
import * as undo from '@actual-app/core/platform/client/undo';
import { getNormalisedString } from '@actual-app/core/shared/normalisation';
import { q } from '@actual-app/core/shared/query';
import type { RuleEntity } from '@actual-app/core/types/models';

import { Search } from '#components/common/Search';
import { ruleToString } from '#components/ManageRules';
import { withFilterParam } from '#components/mobile/utils';
import { MobilePageHeader, Page } from '#components/Page';
import { SettingsBackButton } from '#components/settings/SettingsBackButton';
import { useAccounts } from '#hooks/useAccounts';
import { useAdjustStateOnChange } from '#hooks/useAdjustStateOnChange';
import { useCategories } from '#hooks/useCategories';
import { useNavigate } from '#hooks/useNavigate';
import { usePayees } from '#hooks/usePayees';
import { useSchedules } from '#hooks/useSchedules';
import { useUndo } from '#hooks/useUndo';
import { useUrlParam } from '#hooks/useUrlParam';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

import { AddRuleButton } from './AddRuleButton';
import { RulesList } from './RulesList';

export function MobileRulesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { showUndoNotification } = useUndo();
  const [visibleRulesParam] = useUrlParam('visible-rules');
  const [allRules, setAllRules] = useState<RuleEntity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Keep the filter in the URL so it is restored when navigating back from a
  // rule. Local state drives rendering because URL updates are applied in a
  // React transition, which would let the list lag behind what was typed.
  const [filterParam, setFilterParam] = useUrlParam('filter');
  const [filter, setFilter] = useState(filterParam ?? '');

  // A query-only navigation can change the filter param while this page stays
  // mounted, which would leave the local state (and the list) stale.
  useAdjustStateOnChange(() => {
    setFilter(filterParam ?? '');
  }, [filterParam]);

  const { schedules = [] } = useSchedules({
    query: useMemo(() => q('schedules').select('*'), []),
  });
  const { data: { list: categories } = { list: [] } } = useCategories();
  const { data: payees = [] } = usePayees();
  const { data: accounts = [] } = useAccounts();
  const filterData = useMemo(
    () => ({
      payees,
      accounts,
      schedules,
      categories,
    }),
    [payees, accounts, schedules, categories],
  );

  const visibleRules = useMemo(() => {
    if (!visibleRulesParam || visibleRulesParam.trim() === '') {
      return allRules;
    }

    const visibleRuleIdsSet = new Set(
      visibleRulesParam.split(',').map(id => id.trim()),
    );
    return allRules.filter(rule => visibleRuleIdsSet.has(rule.id));
  }, [allRules, visibleRulesParam]);

  const filteredRules = useMemo(() => {
    const rules = visibleRules.filter(rule => {
      const schedule = schedules.find(schedule => schedule.rule === rule.id);
      return schedule ? schedule.completed === false : true;
    });

    return filter === ''
      ? rules
      : rules.filter(rule =>
          getNormalisedString(ruleToString(rule, filterData)).includes(
            getNormalisedString(filter),
          ),
        );
  }, [visibleRules, filter, filterData, schedules]);

  const loadRules = useCallback(
    () =>
      send('rules-get')
        .then(rules => setAllRules(rules || []))
        .catch(error => {
          console.error('Failed to load rules:', error);
          setAllRules([]);
        })
        .finally(() => setIsLoading(false)),
    [],
  );

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  // Listen for undo events to refresh rules list
  useEffect(() => {
    const onUndo = () => {
      void loadRules();
    };

    const lastUndoEvent = undo.getUndoState('undoEvent');
    if (lastUndoEvent) {
      onUndo();
    }

    return listen('undo-event', onUndo);
  }, [loadRules]);

  const handleRulePress = useCallback(
    (rule: RuleEntity) => {
      void navigate(
        `/rules/${rule.id}${withFilterParam(location.search, filter)}`,
      );
    },
    [navigate, location.search, filter],
  );

  const onSearchChange = useCallback(
    (value: string) => {
      setFilter(value);
      setFilterParam(value, { replace: true });
    },
    [setFilterParam],
  );

  const handleRuleDelete = useCallback(
    async (rule: RuleEntity) => {
      try {
        const { someDeletionsFailed } = await send('rule-delete-all', [
          rule.id,
        ]);

        if (someDeletionsFailed) {
          dispatch(
            addNotification({
              notification: {
                type: 'warning',
                message: t(
                  'This rule could not be deleted because it is linked to a schedule.',
                ),
              },
            }),
          );
        } else {
          showUndoNotification({
            message: t('Rule deleted successfully'),
          });
        }

        // Refresh the rules list
        await loadRules();
      } catch (error) {
        console.error('Failed to delete rule:', error);
        dispatch(
          addNotification({
            notification: {
              type: 'error',
              message: t('Failed to delete rule. Please try again.'),
            },
          }),
        );
      }
    },
    [dispatch, showUndoNotification, t, loadRules],
  );

  return (
    <Page
      header={
        <MobilePageHeader
          title={t('Rules')}
          leftContent={<SettingsBackButton />}
          rightContent={<AddRuleButton />}
        />
      }
      padding={0}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.mobilePageBackground,
          padding: 10,
          width: '100%',
          borderBottomWidth: 2,
          borderBottomStyle: 'solid',
          borderBottomColor: theme.tableBorder,
        }}
      >
        <Search
          placeholder={t('Filter rules…')}
          value={filter}
          onChange={onSearchChange}
          width="100%"
          height={styles.mobileMinHeight}
          style={{
            backgroundColor: theme.tableBackground,
            borderColor: theme.formInputBorder,
          }}
        />
      </View>
      <RulesList
        rules={filteredRules}
        isLoading={isLoading}
        onRulePress={handleRulePress}
        onRuleDelete={handleRuleDelete}
      />
    </Page>
  );
}
