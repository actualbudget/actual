import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Input } from '@actual-app/components/input';
import { Select } from '@actual-app/components/select';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { Toggle } from '@actual-app/components/toggle';
import { View } from '@actual-app/components/view';
import type { FormulaWidget } from '@actual-app/core/types/models';

import { EditablePageHeaderTitle } from '#components/EditablePageHeaderTitle';
import { QueryManager } from '#components/formula/QueryManager';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MobilePageHeader, Page, PageHeader } from '#components/Page';
import { FormulaResult } from '#components/reports/FormulaResult';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { useAccounts } from '#hooks/useAccounts';
import { useCategories } from '#hooks/useCategories';
import { useDashboardWidget } from '#hooks/useDashboardWidget';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useFormulaExecution } from '#hooks/useFormulaExecution';
import { useNavigate } from '#hooks/useNavigate';
import { useThemeColors } from '#hooks/useThemeColors';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import { useUpdateDashboardWidgetMutation } from '#reports/mutations';

const FormulaEditor = lazy(() =>
  import('#components/formula/FormulaEditor').then(module => ({
    default: module.FormulaEditor,
  })),
);

export function Formula() {
  const params = useParams();
  const { data: widget, isLoading } = useDashboardWidget<FormulaWidget>({
    id: params.id,
    type: 'formula-card',
  });

  if (isLoading) {
    return <LoadingIndicator />;
  }

  return <FormulaInner widget={widget} />;
}

type FormulaInnerProps = {
  widget?: FormulaWidget;
};

function FormulaInner({ widget }: FormulaInnerProps) {
  const { t } = useTranslation();
  const formulaMode = useFeatureFlag('formulaMode');
  const formulaReports = useFeatureFlag('formulaReports');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isNarrowWidth } = useResponsive();
  const themeColors = useThemeColors();

  const queriesRef = useRef(widget?.meta?.queries || {});
  const [queriesVersion, setQueriesVersion] = useState(0);
  const {
    data: { list: categories, grouped: categoryGroups } = {
      list: [],
      grouped: [],
    },
  } = useCategories();
  const { data: accounts = [] } = useAccounts();

  const [formula, setFormula] = useState(
    widget?.meta?.formula || '=SUM(1, 2, 3)',
  );

  const [fontSizeMode, setFontSizeMode] = useState<'dynamic' | 'static'>(
    widget?.meta?.fontSizeMode || 'dynamic',
  );
  const [staticFontSize, setStaticFontSize] = useState<number>(
    widget?.meta?.staticFontSize || 32,
  );
  const [showTitle, setShowTitle] = useState(widget?.meta?.showTitle ?? true);
  const [colorFormula, setColorFormula] = useState(
    widget?.meta?.colorFormula || '',
  );

  const title = widget?.meta?.name || t('Formula');

  const simpleAccounts = useMemo(
    () =>
      accounts
        .filter(account => !account.tombstone)
        .map(account => ({ id: account.id, name: account.name })),
    [accounts],
  );

  const {
    result,
    isLoading: isExecuting,
    error,
  } = useFormulaExecution(
    formula,
    queriesRef.current,
    queriesVersion,
    undefined,
    simpleAccounts,
  );

  const colorVariables = useMemo(
    () => ({
      RESULT: result ?? 0,
      ...Object.entries(themeColors).reduce(
        (acc, [key, value]) => {
          acc[`theme_${key}`] = value;
          return acc;
        },
        {} as Record<string, string>,
      ),
    }),
    [result, themeColors],
  );
  const categoryBadges = useMemo(() => {
    const categoryGroupNames = Object.fromEntries(
      categoryGroups.map(group => [group.id, group.name]),
    );

    return Object.fromEntries(
      categories
        .filter(category => !category.tombstone && !category.hidden)
        .map(category => {
          const groupName = categoryGroupNames[category.group];
          return [
            category.id,
            groupName ? `${groupName} -> ${category.name}` : category.name,
          ];
        }),
    );
  }, [categories, categoryGroups]);
  const { result: colorResult, error: colorError } = useFormulaExecution(
    colorFormula,
    queriesRef.current,
    queriesVersion,
    colorVariables,
    simpleAccounts,
  );

  const handleQueriesChange = useCallback(
    (newQueries: typeof queriesRef.current) => {
      queriesRef.current = newQueries;
      setQueriesVersion(v => v + 1);
    },
    [],
  );

  const updateDashboardWidgetMutation = useUpdateDashboardWidgetMutation();

  const onSaveWidgetName = async (newName: string) => {
    if (!widget) {
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t('Cannot save: No widget available.'),
          },
        }),
      );
      return;
    }

    const name = newName || t('Formula');
    updateDashboardWidgetMutation.mutate({
      widget: {
        id: widget.id,
        meta: {
          ...(widget.meta ?? {}),
          name,
          formula,
          queries: queriesRef.current,
          fontSizeMode,
          staticFontSize,
          showTitle,
          colorFormula,
        },
      },
    });
  };

  async function onSaveWidget() {
    if (!widget) {
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t('Cannot save: No widget available.'),
          },
        }),
      );
      return;
    }

    updateDashboardWidgetMutation.mutate(
      {
        widget: {
          id: widget.id,
          meta: {
            ...(widget.meta ?? {}),
            formula,
            queries: queriesRef.current,
            fontSizeMode,
            staticFontSize,
            showTitle,
            colorFormula,
          },
        },
      },
      {
        onSuccess: () => {
          dispatch(
            addNotification({
              notification: {
                type: 'message',
                message: t('Dashboard widget successfully saved.'),
              },
            }),
          );
        },
      },
    );
  }

  // Determine the custom color from color formula result
  const customColor =
    colorFormula && !colorError && colorResult ? String(colorResult) : null;

  return (
    <Page
      header={
        isNarrowWidth ? (
          <MobilePageHeader
            title={title}
            leftContent={
              <MobileBackButton onPress={() => navigate('/reports')} />
            }
          />
        ) : (
          <PageHeader
            title={
              widget ? (
                <EditablePageHeaderTitle
                  title={title}
                  onSave={onSaveWidgetName}
                />
              ) : (
                title
              )
            }
          />
        )
      }
      padding={0}
    >
      {(widget || (formulaMode && formulaReports)) && (
        <View
          style={{
            padding: 20,
            display: 'flex',
            justifyContent: 'flex-end',
            flexDirection: 'row',
            background: theme.pageBackground,
          }}
        >
          {formulaMode && formulaReports && (
            <Button
              onPress={() => navigate('/reports/formula-playground')}
              style={{ marginRight: 12 }}
            >
              <Trans>Open formula playground</Trans>
            </Button>
          )}
          {widget && (
            <Button
              variant="primary"
              onPress={onSaveWidget}
              style={{ width: 100 }}
            >
              <Trans>Save widget</Trans>
            </Button>
          )}
        </View>
      )}
      <View
        style={{
          width: '100%',
          height: '100%',
          background: theme.pageBackground,
          display: 'flex',
          flexDirection: 'row',
        }}
      >
        <View
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <View style={{ padding: 20, paddingBottom: 0 }}>
            <div
              style={{
                fontSize: 13,
                color: theme.pageTextSubdued,
                marginBottom: 5,
              }}
            >
              <label htmlFor="formula-show-title">
                <Trans>Show title:</Trans>
              </label>
            </div>
            <Toggle
              id="formula-show-title"
              isOn={showTitle}
              onToggle={setShowTitle}
            />
          </View>
          <View
            style={{
              padding: 20,
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 10,
              minHeight: 120,
            }}
          >
            <div
              style={{
                fontSize: 14,
                color: theme.pageTextSubdued,
              }}
            >
              <Trans>Result:</Trans>
            </div>
            <View
              style={{
                height: 120,
                width: '100%',
                overflow: 'auto',
                backgroundColor: theme.cardBackground,
                borderRadius: 6,
                ...styles.horizontalScrollbar,
                '::-webkit-scrollbar': {
                  height: '8px',
                },
              }}
            >
              <FormulaResult
                value={result}
                error={error}
                loading={isExecuting}
                fontSizeMode={fontSizeMode}
                staticFontSize={staticFontSize}
                customColor={customColor}
              />
            </View>
          </View>
          <View
            style={{
              flex: 1,
              minHeight: 50,
              margin: 20,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                fontSize: 13,
                color: theme.pageTextSubdued,
                marginBottom: 5,
              }}
            >
              <Trans>Formula:</Trans>
            </div>
            <Suspense fallback={<div style={{ padding: 10 }}>Loading...</div>}>
              <FormulaEditor
                value={formula}
                onChange={setFormula}
                mode="query"
                queries={queriesRef.current}
                categoryBadges={categoryBadges}
                singleLine={false}
                showLineNumbers
              />
            </Suspense>
          </View>
          <View
            style={{
              padding: '0 20px 20px 20px',
              display: 'flex',
              flexDirection: 'row',
              gap: 20,
              alignItems: 'flex-end',
            }}
          >
            <View>
              <div
                style={{
                  fontSize: 13,
                  color: theme.pageTextSubdued,
                  marginBottom: 5,
                }}
              >
                <Trans>Font size:</Trans>
              </div>
              <Select
                value={fontSizeMode}
                onChange={(value: 'dynamic' | 'static') =>
                  setFontSizeMode(value)
                }
                options={[
                  ['dynamic', t('Dynamic')],
                  ['static', t('Static')],
                ]}
              />
            </View>

            {fontSizeMode === 'static' && (
              <View>
                <div
                  style={{
                    fontSize: 13,
                    color: theme.pageTextSubdued,
                    marginBottom: 5,
                  }}
                >
                  <Trans>Font size (px):</Trans>
                </div>
                <Input
                  type="number"
                  value={String(staticFontSize)}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setStaticFontSize(Number(e.target.value))
                  }
                />
              </View>
            )}
          </View>
          <View
            style={{
              padding: 20,
              marginBottom: 20,
            }}
          >
            <div
              style={{
                fontSize: 13,
                color: theme.pageTextSubdued,
                marginBottom: 5,
              }}
            >
              <Trans>Conditional color (optional):</Trans>
            </div>
            <View
              style={{
                border: `1px solid ${theme.formInputBorder}`,
                borderRadius: 4,
                overflow: 'hidden',
                backgroundColor: theme.tableBackground,
              }}
            >
              <Suspense fallback={<div style={{ height: 32 }} />}>
                <FormulaEditor
                  value={colorFormula}
                  variables={colorVariables}
                  onChange={setColorFormula}
                  mode="query"
                  queries={queriesRef.current}
                  categoryBadges={categoryBadges}
                  singleLine
                  showLineNumbers={false}
                />
              </Suspense>
            </View>
            <div
              style={{
                fontSize: 11,
                color: theme.pageTextSubdued,
                marginTop: 5,
              }}
            >
              <Trans>
                Formula that returns a color (e.g., &ldquo;red&rdquo;,
                &ldquo;#ff0000&rdquo;). Leave blank for default. Use RESULT
                variable to access the main formula result.
              </Trans>
            </div>
          </View>
        </View>

        <View
          style={{
            overflowY: 'auto',
          }}
        >
          <QueryManager
            queries={queriesRef.current}
            onQueriesChange={handleQueriesChange}
          />
        </View>
      </View>
    </Page>
  );
}
