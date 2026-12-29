import { useCallback, useMemo, useRef, useState } from 'react';
import { Dialog, DialogTrigger } from 'react-aria-components';
import { ErrorBoundary } from 'react-error-boundary';
import ReactGridLayout from 'react-grid-layout';
import type { Layout } from 'react-grid-layout';
import { useHotkeys } from 'react-hotkeys-hook';
import { Trans, useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { SvgDotsHorizontalTriple } from '@actual-app/components/icons/v1';
import { Menu } from '@actual-app/components/menu';
import { Popover } from '@actual-app/components/popover';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import type {
  CustomReportWidget,
  DashboardPageEntity,
  DashboardWidgetEntity,
  ExportImportDashboard,
  MarkdownWidget,
  SummaryWidget,
} from '@actual-app/core/types/models';

import { MOBILE_NAV_HEIGHT } from '#components/mobile/MobileNavTabs';
import { MobilePageHeader, Page } from '#components/Page';
import { useAccounts } from '#hooks/useAccounts';
import {
  useDashboardPages,
  useDashboardPageWidgets,
} from '#hooks/useDashboardPages';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useNavigate } from '#hooks/useNavigate';
import { useReports } from '#hooks/useReports';
import { useResizeObserver } from '#hooks/useResizeObserver';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { useUndo } from '#hooks/useUndo';
import {
  addNotification,
  removeNotification,
} from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import {
  useAddDashboardWidgetMutation,
  useDeleteDashboardPageMutation,
  useImportDashboardPageMutation,
  useResetDashboardPageMutation,
  useUpdateDashboardWidgetMutation,
  useUpdateDashboardWidgetsMutation,
} from '#reports/mutations';

import { NON_DRAGGABLE_AREA_CLASS_NAME } from './constants';
import { DashboardHeader } from './DashboardHeader';
import './overview.scss';
import { DashboardSelector } from './DashboardSelector';
import { LoadingIndicator } from './LoadingIndicator';
import { AgeOfMoneyCard } from './reports/AgeOfMoneyCard';
import { BalanceForecastCard } from './reports/BalanceForecastCard';
import { BudgetAnalysisCard } from './reports/BudgetAnalysisCard';
import { CalendarCard } from './reports/CalendarCard';
import { CashFlowCard } from './reports/CashFlowCard';
import { CrossoverCard } from './reports/CrossoverCard';
import { CustomReportListCards } from './reports/CustomReportListCards';
import { defaultFormulaReport } from './reports/formula/defaultFormulaReport';
import { FormulaReportCard } from './reports/formula/FormulaReportCard';
import { FormulaCard } from './reports/FormulaCard';
import { MarkdownCard } from './reports/MarkdownCard';
import { MissingReportCard } from './reports/MissingReportCard';
import { MonteCarloCard } from './reports/monte-carlo/MonteCarloCard';
import { NetWorthCard } from './reports/NetWorthCard';
import { SankeyCard } from './reports/SankeyCard';
import { SpendingCard } from './reports/SpendingCard';
import { SummaryCard } from './reports/SummaryCard';

function getWidgetMinHeight(widget: DashboardWidgetEntity) {
  switch (widget.type) {
    case 'custom-report':
    case 'markdown-card':
    case 'formula-card':
      return 1;
    case 'formula-report':
    case 'sankey-card':
      return 3;
    default:
      return 2;
  }
}

function getWidgetMinWidth(widget: DashboardWidgetEntity) {
  switch (widget.type) {
    case 'formula-card':
      return 1;
    case 'custom-report':
    case 'markdown-card':
    case 'cash-flow-card':
    case 'summary-card':
      return 2;
    default:
      return 3;
  }
}

type OverviewProps = {
  dashboard: DashboardPageEntity;
};

export function Overview({ dashboard }: OverviewProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [_firstDayOfWeekIdx] = useSyncedPref('firstDayOfWeekIdx');
  const firstDayOfWeekIdx = _firstDayOfWeekIdx || '0';
  const budgetAnalysisReportEnabled = useFeatureFlag('budgetAnalysisReport');
  const balanceForecastReportEnabled = useFeatureFlag('balanceForecastReport');

  const formulaReports = useFeatureFlag('formulaReports');
  const formulaMode = useFeatureFlag('formulaMode');

  const [isImporting, setIsImporting] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const { isNarrowWidth } = useResponsive();
  const currentBreakpoint: 'mobile' | 'desktop' = isNarrowWidth
    ? 'mobile'
    : 'desktop';

  const { data: customReports = [], isPending: isCustomReportsLoading } =
    useReports();

  const customReportMap = useMemo(
    () => new Map(customReports.map(report => [report.id, report])),
    [customReports],
  );
  const { data: dashboardPages = [], isPending: isDashboardPageLoading } =
    useDashboardPages();

  const { data: widgets = [], isPending: isWidgetsLoading } =
    useDashboardPageWidgets(dashboard.id);

  const isLoading =
    isCustomReportsLoading || isWidgetsLoading || isDashboardPageLoading;

  const navigate = useNavigate();

  const location = useLocation();
  sessionStorage.setItem('url', location.pathname);

  const [containerWidth, setContainerWidth] = useState(0);
  // While dragging, lock the overview's min-height so a shorter layout can't
  // collapse the scroll container and jump the pointer (#9377).
  const [dragLockMinHeight, setDragLockMinHeight] = useState<number | null>(
    null,
  );
  const overviewElRef = useRef<HTMLDivElement | null>(null);
  const handleResize = useCallback((contentRect: DOMRectReadOnly) => {
    setContainerWidth(Math.floor(contentRect.width));
  }, []);
  const resizeObserverRef = useResizeObserver<HTMLDivElement>(handleResize);
  const containerRef = useCallback(
    (el: HTMLDivElement | null) => {
      overviewElRef.current = el;
      // Disconnect when unmounted; the observer callback ignores a falsy node.
      resizeObserverRef(el);
    },
    [resizeObserverRef],
  );
  const isMounted = containerWidth > 0;

  const unlockDragMinHeight = useCallback(() => {
    setDragLockMinHeight(null);
  }, []);

  const lockDragMinHeight = useCallback(() => {
    const el = overviewElRef.current;
    if (!el) {
      return;
    }
    setDragLockMinHeight(el.offsetHeight);
  }, []);

  const mobileLayout = useMemo(() => {
    if (!widgets || widgets.length === 0) {
      return [];
    }

    const sortedDesktopItems = [...widgets];

    // Sort to ensure that items are ordered top-to-bottom, and for items on the same row, left-to-right
    sortedDesktopItems.sort((a, b) => {
      if (a.y < b.y) return -1;
      if (a.y > b.y) return 1;
      if (a.x < b.x) return -1;
      if (a.x > b.x) return 1;
      return 0;
    });

    let currentY = 0;
    return sortedDesktopItems.map(widget => {
      const itemY = currentY;
      currentY += widget.height;

      return {
        i: widget.id,
        x: 0,
        y: itemY, // Calculate correct y co-ordinate to prevent react-grid-layout's auto-compacting behaviour
        w: 1,
        h: widget.height,
      };
    });
  }, [widgets]);

  const desktopLayout = useMemo(() => {
    if (!widgets) return [];
    return widgets.map(widget => ({
      i: widget.id,
      x: widget.x,
      y: widget.y,
      w: widget.width,
      h: widget.height,
      minW: getWidgetMinWidth(widget),
      minH: getWidgetMinHeight(widget),
    }));
  }, [widgets]);

  const currentLayout = useMemo(
    () => (currentBreakpoint === 'desktop' ? desktopLayout : mobileLayout),
    [currentBreakpoint, desktopLayout, mobileLayout],
  );

  const widgetMap = useMemo(
    () => new Map((widgets ?? []).map(widget => [widget.id, widget])),
    [widgets],
  );

  const closeNotifications = () => {
    dispatch(removeNotification({ id: 'import' }));
  };

  // Close import notifications when doing "undo" operation
  useHotkeys(
    'ctrl+z, cmd+z, meta+z',
    closeNotifications,
    {
      scopes: ['app'],
    },
    [closeNotifications],
  );

  const { undo } = useUndo();

  const onDispatchSucessNotification = (message: string) => {
    dispatch(
      addNotification({
        notification: {
          id: 'import',
          type: 'message',
          sticky: true,
          timeout: 30_000, // 30s
          message,
          messageActions: {
            undo: () => {
              closeNotifications();
              undo();
            },
          },
        },
      }),
    );
  };

  const resetDashboardPageMutation = useResetDashboardPageMutation();

  const onResetDashboard = async () => {
    setIsImporting(true);

    resetDashboardPageMutation.mutate(
      {
        id: dashboard.id,
      },
      {
        onSettled: () => {
          setIsImporting(false);
        },
        onSuccess: () => {
          onDispatchSucessNotification(
            t(
              "Dashboard has been successfully reset to default state. Don't like what you see? You can always press [ctrl+z](#undo) to undo.",
            ),
          );
        },
      },
    );
  };

  const updateDashboardWidgetsMutation = useUpdateDashboardWidgetsMutation();

  const onLayoutChange = (newLayout: Layout) => {
    if (!isEditing) {
      return;
    }

    updateDashboardWidgetsMutation.mutate({
      widgets: newLayout.map(item => ({
        id: item.i,
        width: item.w,
        height: item.h,
        x: item.x,
        y: item.y,
      })),
    });
  };

  const addDashboardWidgetMutation = useAddDashboardWidgetMutation();

  const onAddWidget = <T extends DashboardWidgetEntity>(
    type: T['type'],
    meta: T['meta'] = null,
  ) => {
    addDashboardWidgetMutation.mutate({
      widget: {
        type,
        width: 4,
        height: type === 'sankey-card' || type === 'formula-report' ? 3 : 2,
        meta,
        dashboard_page_id: dashboard.id,
      },
    });
  };

  const onExport = async () => {
    const data = {
      version: 1,
      widgets: desktopLayout.map(item => {
        const widget = widgetMap.get(item.i);

        if (!widget) {
          throw new Error(`Unable to query widget: ${item.i}`);
        }

        if (widget.type === 'custom-report') {
          const customReport = customReportMap.get(widget.meta.id);

          if (!customReport) {
            throw new Error(`Custom report not found for widget: ${item.i}`);
          }

          return {
            ...widget,
            meta: customReport,
            id: undefined,
            tombstone: undefined,
          };
        }

        return { ...widget, id: undefined, tombstone: undefined };
      }),
    } satisfies ExportImportDashboard;

    try {
      await window.Actual.saveFile(
        JSON.stringify(data, null, 2),
        'dashboard.json',
        t('Export Dashboard'),
      );
    } catch {
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t('Failed to export the dashboard file.'),
          },
        }),
      );
    }
  };

  const importDashboardPageMutation = useImportDashboardPageMutation();

  const onImport = async () => {
    const openFileDialog = window.Actual.openFileDialog;

    if (!openFileDialog) {
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t(
              'Fatal error occurred: unable to open import file dialog.',
            ),
          },
        }),
      );
      return;
    }

    const [filePath] = await openFileDialog({
      properties: ['openFile'],
      filters: [
        {
          name: 'JSON files',
          extensions: ['json'],
        },
      ],
    });

    closeNotifications();
    setIsImporting(true);

    importDashboardPageMutation.mutate(
      {
        filePath,
        dashboardPageId: dashboard.id,
      },
      {
        onSettled: () => {
          setIsImporting(false);
        },
        onSuccess: () => {
          onDispatchSucessNotification(
            t(
              "Dashboard has been successfully imported. Don't like what you see? You can always press [ctrl+z](#undo) to undo.",
            ),
          );
        },
        onError: error => {
          const originalError = error.cause;
          if (originalError instanceof Error) {
            switch (originalError.cause) {
              case 'json-parse-error':
                dispatch(
                  addNotification({
                    notification: {
                      id: 'import',
                      type: 'error',
                      message: t('Failed parsing the imported JSON.'),
                    },
                  }),
                );
                break;

              case 'validation-error':
                dispatch(
                  addNotification({
                    notification: {
                      id: 'import',
                      type: 'error',
                      message: error.message,
                    },
                  }),
                );
                break;

              default:
                dispatch(
                  addNotification({
                    notification: {
                      id: 'import',
                      type: 'error',
                      message: t('Failed importing the dashboard file.'),
                    },
                  }),
                );
                break;
            }
          }
        },
      },
    );
  };

  const updateDashboardWidgetMutation = useUpdateDashboardWidgetMutation();

  const onMetaChange = (
    widget: { i: string },
    newMeta: DashboardWidgetEntity['meta'],
  ) => {
    updateDashboardWidgetMutation.mutate({
      widget: {
        id: widget.i,
        meta: newMeta,
      },
    });
  };

  const deleteDashboardPageMutation = useDeleteDashboardPageMutation();

  const onDeleteDashboard = async (id: string) => {
    deleteDashboardPageMutation.mutate(
      { id },
      {
        onSuccess: () => {
          const nextDashboard = dashboardPages.find(d => d.id !== id);
          // NOTE: This should hold since invariant dashboard_pages > 1
          if (nextDashboard) {
            void navigate(`/reports/${nextDashboard.id}`);
          }
        },
      },
    );
  };

  const { data: accounts = [] } = useAccounts();

  if (isLoading) {
    return <LoadingIndicator message={t('Loading reports...')} />;
  }

  return (
    <Page
      header={
        isNarrowWidth ? (
          <View>
            <MobilePageHeader
              title={
                <View
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Trans>Reports</Trans>: {dashboard.name}
                </View>
              }
            />
            <View
              style={{
                padding: '5px',
                borderBottom: '1px solid ' + theme.pillBorder,
                backgroundColor: theme.mobilePageBackground,
              }}
            >
              <DashboardSelector
                dashboards={dashboardPages}
                currentDashboard={dashboard}
              />
            </View>
          </View>
        ) : (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginRight: 15,
              alignItems: 'center',
            }}
          >
            <DashboardHeader dashboard={dashboard} />

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: 5,
                alignItems: 'stretch',
              }}
            >
              {currentBreakpoint === 'desktop' && (
                <>
                  {/* Dashboard Selector */}
                  <DashboardSelector
                    dashboards={dashboardPages}
                    currentDashboard={dashboard}
                  />

                  <View
                    style={{
                      height: 'auto',
                      borderLeft: `1.5px solid ${theme.pillBorderDark}`,
                      borderRadius: 0.75,
                      marginLeft: 7,
                      marginRight: 7,
                    }}
                  />

                  <DialogTrigger>
                    <Button variant="primary" isDisabled={isImporting}>
                      <Trans>Add new widget</Trans>
                    </Button>

                    <Popover>
                      <Dialog>
                        <Menu
                          slot="close"
                          onMenuSelect={item => {
                            if (item === 'custom-report') {
                              void navigate('/reports/custom');
                              return;
                            }

                            function isExistingCustomReport(
                              name: string,
                            ): name is `custom-report-${string}` {
                              return name.startsWith('custom-report-');
                            }
                            if (isExistingCustomReport(item)) {
                              const [, reportId] = item.split('custom-report-');
                              onAddWidget<CustomReportWidget>('custom-report', {
                                id: reportId,
                              });
                              return;
                            }

                            if (item === 'formula-report') {
                              onAddWidget(item, defaultFormulaReport(t));
                              return;
                            }
                            if (item === 'markdown-card') {
                              onAddWidget<MarkdownWidget>(item, {
                                content: `### ${t('Text Widget')}\n\n${t('Edit this widget to change the **markdown** content.')}`,
                              });
                              return;
                            }

                            if (item === 'summary-card') {
                              // New summary cards share one number size with
                              // each other. Cards that predate this choice
                              // have no mode saved and keep fitting their own
                              // card.
                              onAddWidget<SummaryWidget>(item, {
                                fontSizeMode: 'matched',
                              });
                              return;
                            }

                            onAddWidget(item);
                          }}
                          items={[
                            {
                              name: 'cash-flow-card' as const,
                              text: t('Cash flow graph'),
                            },
                            {
                              name: 'net-worth-card' as const,
                              text: t('Net worth graph'),
                            },
                            {
                              name: 'crossover-card' as const,
                              text: t('Crossover point'),
                            },
                            {
                              name: 'age-of-money-card' as const,
                              text: t('Age of Money'),
                            },
                            {
                              name: 'spending-card' as const,
                              text: t('Spending analysis'),
                            },
                            ...(budgetAnalysisReportEnabled
                              ? [
                                  {
                                    name: 'budget-analysis-card' as const,
                                    text: t('Budget analysis'),
                                  },
                                ]
                              : []),
                            ...(balanceForecastReportEnabled
                              ? [
                                  {
                                    name: 'balance-forecast-card' as const,
                                    text: t('Balance forecast'),
                                  },
                                ]
                              : []),
                            {
                              name: 'monte-carlo-card' as const,
                              text: t('Monte Carlo analysis'),
                            },
                            {
                              name: 'markdown-card' as const,
                              text: t('Text widget'),
                            },
                            {
                              name: 'summary-card' as const,
                              text: t('Summary card'),
                            },
                            {
                              name: 'calendar-card' as const,
                              text: t('Calendar card'),
                            },
                            ...(formulaMode && formulaReports
                              ? [
                                  {
                                    name: 'formula-report' as const,
                                    text: t('Formula report'),
                                  },
                                ]
                              : []),
                            ...(formulaMode
                              ? [
                                  {
                                    name: 'formula-card' as const,
                                    text: t('Formula card'),
                                  },
                                ]
                              : []),
                            {
                              name: 'sankey-card' as const,
                              text: t('Sankey card'),
                            },
                            {
                              name: 'custom-report' as const,
                              text: t('New custom report'),
                            },
                            ...(customReports.length
                              ? ([Menu.line] satisfies Array<typeof Menu.line>)
                              : []),
                            ...customReports.map(report => ({
                              name: `custom-report-${report.id}` as const,
                              text: report.name,
                            })),
                          ]}
                        />
                      </Dialog>
                    </Popover>
                  </DialogTrigger>

                  {/* The Editing Button */}
                  {isEditing ? (
                    <Button
                      isDisabled={isImporting}
                      onPress={() => setIsEditing(false)}
                    >
                      <Trans>Finish editing dashboard</Trans>
                    </Button>
                  ) : (
                    <Button
                      isDisabled={isImporting}
                      onPress={() => setIsEditing(true)}
                    >
                      <Trans>Edit dashboard</Trans>
                    </Button>
                  )}

                  {/* The Menu */}
                  <DialogTrigger>
                    <Button variant="bare" aria-label={t('Menu')}>
                      <SvgDotsHorizontalTriple
                        width={15}
                        height={15}
                        style={{ transform: 'rotateZ(90deg)' }}
                      />
                    </Button>
                    <Popover>
                      <Dialog>
                        <Menu
                          slot="close"
                          onMenuSelect={item => {
                            switch (item) {
                              case 'reset':
                                void onResetDashboard();
                                break;
                              case 'export':
                                void onExport();
                                break;
                              case 'import':
                                void onImport();
                                break;
                              case 'delete':
                                void onDeleteDashboard(dashboard.id);
                                break;
                              default:
                                throw new Error(
                                  `Unrecognized menu option: ${String(item)}`,
                                );
                            }
                          }}
                          items={[
                            {
                              name: 'reset',
                              text: t('Reset to default'),
                              disabled: isImporting,
                            },
                            Menu.line,
                            {
                              name: 'import',
                              text: t('Import'),
                              disabled: isImporting,
                            },
                            {
                              name: 'export',
                              text: t('Export'),
                              disabled: isImporting,
                            },
                            Menu.line,
                            {
                              name: 'delete',
                              text: t('Delete dashboard'),
                              disabled:
                                isImporting || dashboardPages.length <= 1,
                            },
                          ]}
                        />
                      </Dialog>
                    </Popover>
                  </DialogTrigger>
                </>
              )}
            </View>
          </View>
        )
      }
      padding={10}
    >
      {isImporting ? (
        <LoadingIndicator message={t('Import is running...')} />
      ) : (
        <div>
          <View
            data-testid="reports-overview"
            innerRef={containerRef}
            style={{
              userSelect: 'none',
              paddingBottom: MOBILE_NAV_HEIGHT,
              ...(dragLockMinHeight != null
                ? { minHeight: dragLockMinHeight }
                : null),
            }}
          >
            {isMounted && (
              <ReactGridLayout
                width={containerWidth}
                layout={currentLayout}
                gridConfig={{
                  cols: currentBreakpoint === 'desktop' ? 12 : 1,
                  rowHeight: 100,
                }}
                dragConfig={{
                  enabled: currentBreakpoint === 'desktop' && isEditing,
                  cancel: `.${NON_DRAGGABLE_AREA_CLASS_NAME}`,
                }}
                resizeConfig={{
                  enabled: currentBreakpoint === 'desktop' && isEditing,
                }}
                // Starts are gated by dragConfig/resizeConfig.enabled (desktop +
                // editing). Keep stop handlers always mounted so a mid-gesture
                // breakpoint change still clears the min-height lock.
                onDragStart={lockDragMinHeight}
                onDragStop={unlockDragMinHeight}
                onResizeStart={lockDragMinHeight}
                onResizeStop={unlockDragMinHeight}
                onLayoutChange={
                  currentBreakpoint === 'desktop' ? onLayoutChange : undefined
                }
              >
                {currentLayout.map(item => {
                  const widget = widgetMap.get(item.i);

                  if (!widget) {
                    return null;
                  }

                  return (
                    <div key={item.i}>
                      <ErrorBoundary
                        fallbackRender={() => (
                          <MissingReportCard
                            widgetId={item.i}
                            isEditing={isEditing}
                          >
                            <Trans>This widget has failed to load.</Trans>
                          </MissingReportCard>
                        )}
                      >
                        {widget.type === 'net-worth-card' ? (
                          <NetWorthCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            accounts={accounts}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'crossover-card' ? (
                          <CrossoverCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            accounts={accounts}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'age-of-money-card' ? (
                          <AgeOfMoneyCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'cash-flow-card' ? (
                          <CashFlowCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'spending-card' ? (
                          <SpendingCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'budget-analysis-card' &&
                          budgetAnalysisReportEnabled ? (
                          <BudgetAnalysisCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'balance-forecast-card' &&
                          balanceForecastReportEnabled ? (
                          <BalanceForecastCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            accounts={accounts}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'markdown-card' ? (
                          <MarkdownCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'custom-report' ? (
                          <CustomReportListCards
                            widgetId={item.i}
                            isEditing={isEditing}
                            report={customReportMap.get(widget.meta.id)}
                          />
                        ) : widget.type === 'summary-card' ? (
                          <SummaryCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'calendar-card' ? (
                          <CalendarCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            firstDayOfWeekIdx={firstDayOfWeekIdx}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'formula-card' && formulaMode ? (
                          <FormulaCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'formula-report' &&
                          formulaMode &&
                          formulaReports ? (
                          <FormulaReportCard
                            widget={widget}
                            isEditing={isEditing}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'sankey-card' ? (
                          <SankeyCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : widget.type === 'monte-carlo-card' ? (
                          <MonteCarloCard
                            widgetId={item.i}
                            isEditing={isEditing}
                            meta={widget.meta}
                            onMetaChange={newMeta =>
                              onMetaChange(item, newMeta)
                            }
                          />
                        ) : null}
                      </ErrorBoundary>
                    </div>
                  );
                })}
              </ReactGridLayout>
            )}
          </View>
        </div>
      )}
    </Page>
  );
}
