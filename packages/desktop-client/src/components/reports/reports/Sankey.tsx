import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import {
  SvgArrowDown,
  SvgCheveronRight,
  SvgLayers,
  SvgList,
  SvgRefresh,
} from '@actual-app/components/icons/v1';
import { Menu } from '@actual-app/components/menu';
import { ModeButton } from '@actual-app/components/mode-button';
import { Paragraph } from '@actual-app/components/paragraph';
import { Popover } from '@actual-app/components/popover';
import { SpaceBetween } from '@actual-app/components/space-between';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  RuleConditionEntity,
  SankeyWidget,
  TimeFrame,
} from '@actual-app/core/types/models';
import { debounce } from 'es-toolkit/compat';
import type { TFunction } from 'i18next';
import type { SankeyData } from 'recharts/types/chart/Sankey';

import { FormattedList } from '#components/common/FormattedList';
import { EditablePageHeaderTitle } from '#components/EditablePageHeaderTitle';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MobilePageHeader, Page, PageHeader } from '#components/Page';
import { SankeyGraph } from '#components/reports/graphs/SankeyGraph';
import { Header } from '#components/reports/Header';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import {
  boundMonthRangeFromDates,
  calculateTimeRange,
} from '#components/reports/reportRanges';
import {
  buildSankeyData,
  createBaseGraphSpreadsheet,
  GRAPH_LAYER_ORDER,
  GraphLayers,
} from '#components/reports/spreadsheets/sankey-spreadsheet';
import type {
  Graph,
  GraphLayer,
  SankeyNodeDrilldown,
  SankeyTransactionScope,
} from '#components/reports/spreadsheets/sankey-spreadsheet';
import { useReport } from '#components/reports/useReport';
import { useCategories } from '#hooks/useCategories';
import { useDashboardWidget } from '#hooks/useDashboardWidget';
import { useLocale } from '#hooks/useLocale';
import { useNavigate } from '#hooks/useNavigate';
import { usePayees } from '#hooks/usePayees';
import { useResizeObserver } from '#hooks/useResizeObserver';
import { useRuleConditionFilters } from '#hooks/useRuleConditionFilters';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import { useUpdateDashboardWidgetMutation } from '#reports/mutations';
import { mapField } from '#util/rule';

function drilldownIds(drilldown: SankeyNodeDrilldown): string[] {
  return drilldown.ids && drilldown.ids.length > 0
    ? drilldown.ids
    : [drilldown.id];
}

function buildSingleIdCondition(
  drilldown: SankeyNodeDrilldown,
): RuleConditionEntity {
  const field =
    drilldown.field === 'group' ? 'category_group' : drilldown.field;
  const ids = drilldownIds(drilldown);
  return ids.length > 1
    ? { field, op: 'oneOf', value: ids, type: 'id' }
    : { field, op: 'is', value: ids[0], type: 'id' };
}

function buildIdConditions(
  drilldowns: SankeyNodeDrilldown[],
  transferPayeeIdsByAccount: Map<string, string[]>,
): RuleConditionEntity[] {
  let conditions: RuleConditionEntity[];
  if (
    drilldowns.length === 2 &&
    drilldowns[0].field === 'account' &&
    drilldowns[1].field === 'account'
  ) {
    const [source, target] = drilldowns;
    const targetPayeeIds = drilldownIds(target).flatMap(
      id => transferPayeeIdsByAccount.get(id) ?? [],
    );
    conditions = [buildSingleIdCondition(source)];
    if (targetPayeeIds.length > 0) {
      conditions.push({
        field: 'payee',
        op: 'oneOf',
        value: targetPayeeIds,
        type: 'id',
      });
    }
  } else if (
    drilldowns.length === 2 &&
    drilldowns[0].field === drilldowns[1].field
  ) {
    const { field } = drilldowns[0];
    conditions = [
      {
        field: field === 'group' ? 'category_group' : field,
        op: 'oneOf',
        value: drilldowns.flatMap(drilldownIds),
        type: 'id',
      },
    ];
  } else {
    conditions = drilldowns.map(buildSingleIdCondition);
  }

  if (!drilldowns.some(drilldown => drilldown.field === 'category')) {
    const categoryIds = [
      ...new Set(drilldowns.flatMap(drilldown => drilldown.categoryIds ?? [])),
    ];
    if (categoryIds.length > 0) {
      conditions.push({
        field: 'category',
        op: 'oneOf',
        value: categoryIds,
        type: 'id',
      });
    }
  }
  return conditions;
}

export function buildPayeeCategoryPairCondition(
  pairs: Array<{ payeeId: string; categoryId: string }>,
  customName: string,
): RuleConditionEntity {
  return {
    field: 'category',
    op: 'is',
    value: pairs[0].categoryId,
    type: 'id',
    customName,
    queryFilter: {
      $or: pairs.map(({ payeeId, categoryId }) => ({
        $and: [{ payee: { $eq: payeeId } }, { category: { $eq: categoryId } }],
      })),
    },
  };
}

export function buildTransactionScopeCondition(
  scopes: SankeyTransactionScope[],
  customName: string,
): RuleConditionEntity {
  return {
    field: 'category',
    op: 'is',
    value: scopes[0].categoryId,
    type: 'id',
    customName,
    queryFilter: {
      $or: scopes.map(({ accountId, categoryId, payeeId }) => ({
        $and: [
          { category: { $eq: categoryId } },
          { payee: { $eq: payeeId } },
          ...(accountId ? [{ account: { $eq: accountId } }] : []),
        ],
      })),
    },
  };
}

export function buildSankeySelectionConditions(
  drilldowns: SankeyNodeDrilldown[],
  transferPayeeIdsByAccount: Map<string, string[]>,
  customName: string,
): RuleConditionEntity[] {
  const transactionScopes = [
    ...new Map(
      drilldowns
        .flatMap(drilldown => drilldown.transactionScopes ?? [])
        .map(scope => [
          JSON.stringify([scope.accountId, scope.categoryId, scope.payeeId]),
          scope,
        ]),
    ).values(),
  ];
  if (transactionScopes.length > 0) {
    return [buildTransactionScopeCondition(transactionScopes, customName)];
  }

  const payeeCategoryPairs = [
    ...new Map(
      drilldowns
        .flatMap(drilldown => drilldown.payeeCategoryPairs ?? [])
        .map(pair => [JSON.stringify([pair.payeeId, pair.categoryId]), pair]),
    ).values(),
  ];
  const idConditions = buildIdConditions(drilldowns, transferPayeeIdsByAccount);
  if (payeeCategoryPairs.length > 0) {
    return [
      ...idConditions.filter(
        condition =>
          condition.field !== 'payee' && condition.field !== 'category',
      ),
      buildPayeeCategoryPairCondition(payeeCategoryPairs, customName),
    ];
  }
  return idConditions;
}

export function Sankey() {
  const params = useParams();
  const { data: widget, isLoading } = useDashboardWidget<SankeyWidget>({
    id: params.id ?? '',
    type: 'sankey-card',
  });

  if (isLoading) {
    return <LoadingIndicator />;
  }

  return <SankeyInner widget={widget} />;
}

type GraphMode = 'budgeted' | 'spent';

export function maxRenderableNodes(chartHeight: number): number | undefined {
  if (chartHeight <= 0) {
    return undefined;
  }

  return Math.max(2, Math.floor(chartHeight / 45));
}

type LayerDirection = 'from' | 'to';
type LayerRange = {
  from: GraphLayer;
  to: GraphLayer;
};

function getAvailableLayers(mode: GraphMode): GraphLayer[] {
  return GRAPH_LAYER_ORDER.filter(layer => {
    if (mode === 'budgeted') {
      return layer !== GraphLayers.IncomePayee;
    }

    return layer !== GraphLayers.Budget;
  }) as GraphLayer[];
}

export function getDefaultLayerRange(mode: GraphMode): LayerRange {
  return {
    from:
      mode === 'budgeted'
        ? GraphLayers.IncomeCategory
        : GraphLayers.IncomePayee,
    to: GraphLayers.Category,
  };
}

function normalizeLayerRange(
  mode: GraphMode,
  candidate: LayerRange,
  changedDirection?: LayerDirection,
): LayerRange {
  const availableLayers = getAvailableLayers(mode);
  const fallback = getDefaultLayerRange(mode);
  const defaultFromIndex = availableLayers.indexOf(fallback.from);
  const defaultToIndex = availableLayers.indexOf(fallback.to);

  let from = availableLayers.includes(candidate.from)
    ? candidate.from
    : fallback.from;
  let to = availableLayers.includes(candidate.to) ? candidate.to : fallback.to;

  let fromIndex = availableLayers.indexOf(from);
  let toIndex = availableLayers.indexOf(to);

  if (fromIndex >= toIndex) {
    if (changedDirection === 'from') {
      const adjustedToIndex = Math.min(
        availableLayers.length - 1,
        Math.max(fromIndex + 1, defaultToIndex),
      );
      to = availableLayers[adjustedToIndex] ?? fallback.to;
    } else if (changedDirection === 'to') {
      const adjustedFromIndex = Math.max(
        0,
        Math.min(toIndex - 1, defaultFromIndex),
      );
      from = availableLayers[adjustedFromIndex] ?? fallback.from;
    } else {
      from = fallback.from;
      to = fallback.to;
    }

    fromIndex = availableLayers.indexOf(from);
    toIndex = availableLayers.indexOf(to);
  }

  if (fromIndex >= toIndex) {
    return fallback;
  }

  return { from, to };
}

function getLayerMenuItems(
  mode: GraphMode,
  direction: LayerDirection,
  otherLayer: GraphLayer,
): GraphLayer[] {
  const availableLayers = getAvailableLayers(mode);
  const otherIndex = availableLayers.indexOf(otherLayer);

  if (otherIndex === -1) {
    return [];
  }

  if (direction === 'from') {
    return availableLayers.slice(0, otherIndex);
  }

  return availableLayers.slice(otherIndex + 1);
}

const PERCENTAGE_OPTIONS = [0.5, 1, 2.5, 5, 7.5, 10, 100] as const;

type PercentageSelectorProps = {
  value: number;
  onChange: (value: number) => void;
};

export function percentageOptionLabel(
  percentage: number,
  t: TFunction,
  locale: string,
): string {
  return percentage === 100
    ? t('No percentage grouping')
    : t('Group below {{percentage}}', {
        percentage: new Intl.NumberFormat(locale, {
          style: 'percent',
          maximumFractionDigits: 1,
        }).format(percentage / 100),
      });
}

function PercentageSelector({ value, onChange }: PercentageSelectorProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        ref={triggerRef}
        variant="bare"
        onPress={() => setIsOpen(true)}
        aria-label={t('Change grouping percentage threshold')}
      >
        <SvgList style={{ width: 12, height: 12 }} />
        <span style={{ marginLeft: 5 }}>
          {percentageOptionLabel(value, t, locale)}
        </span>
      </Button>
      <Popover
        triggerRef={triggerRef}
        placement="bottom start"
        isOpen={isOpen}
        onOpenChange={() => setIsOpen(false)}
      >
        <Menu
          onMenuSelect={item => {
            onChange(Number(item));
            setIsOpen(false);
          }}
          items={PERCENTAGE_OPTIONS.map(percentage => ({
            name: String(percentage),
            text: percentageOptionLabel(percentage, t, locale),
          }))}
        />
      </Popover>
    </>
  );
}

type CategorySortSelectorProps = {
  value: 'per-group' | 'global' | 'budget-order';
  onChange: (value: 'per-group' | 'global' | 'budget-order') => void;
};

function CategorySortSelector({ value, onChange }: CategorySortSelectorProps) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const options: Array<{
    key: 'per-group' | 'global' | 'budget-order';
    label: string;
  }> = [
    { key: 'per-group', label: t('Sort per group') },
    { key: 'global', label: t('Sort all') },
    { key: 'budget-order', label: t('Sort as budget') },
  ];

  const currentLabel =
    value === 'global'
      ? t('Sort all')
      : value === 'budget-order'
        ? t('Sort as budget')
        : t('Sort per group');

  return (
    <>
      <Button
        ref={triggerRef}
        variant="bare"
        onPress={() => setIsOpen(true)}
        aria-label={t('Change category sort order')}
      >
        <SvgArrowDown style={{ width: 12, height: 12 }} />
        <span style={{ marginLeft: 5 }}>{currentLabel}</span>
      </Button>
      <Popover
        triggerRef={triggerRef}
        placement="bottom start"
        isOpen={isOpen}
        onOpenChange={() => setIsOpen(false)}
      >
        <Menu
          onMenuSelect={item => {
            onChange(item as 'per-group' | 'global' | 'budget-order');
            setIsOpen(false);
          }}
          items={options.map(({ key, label }) => ({
            name: key,
            text: label,
          }))}
        />
      </Popover>
    </>
  );
}

type LayerSelectorProps = {
  direction: LayerDirection;
  value: GraphLayer;
  layerLabels: Record<GraphLayer, string>;
  menuItems: GraphLayer[];
  onChange: (layer: GraphLayer) => void;
};

function LayerSelector({
  direction,
  value,
  layerLabels,
  menuItems,
  onChange,
}: LayerSelectorProps) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const translatedDirection = direction === 'from' ? t('from') : t('to');

  return (
    <>
      <Button
        ref={triggerRef}
        variant="bare"
        onPress={() => setIsOpen(true)}
        aria-label={t('Change layer {{direction}}', {
          direction: translatedDirection,
        })}
      >
        <span style={{ marginLeft: 5 }}>{layerLabels[value]}</span>
      </Button>
      <Popover
        triggerRef={triggerRef}
        placement="bottom start"
        isOpen={isOpen}
        onOpenChange={() => setIsOpen(false)}
      >
        <Menu
          onMenuSelect={item => {
            onChange(item as GraphLayer);
            setIsOpen(false);
          }}
          items={menuItems.map(layer => ({
            name: layer,
            text: layerLabels[layer],
          }))}
        />
      </Popover>
    </>
  );
}

type GraphModeSelectorProps = {
  mode: GraphMode;
  onChange: (mode: GraphMode) => void;
};

function GraphModeSelector({ mode, onChange }: GraphModeSelectorProps) {
  return (
    <SpaceBetween gap={5}>
      <ModeButton
        selected={mode === 'spent'}
        style={{
          backgroundColor: 'inherit',
        }}
        onSelect={() => {
          onChange('spent');
        }}
      >
        <Trans>Spent</Trans>
      </ModeButton>
      <ModeButton
        selected={mode === 'budgeted'}
        onSelect={() => {
          onChange('budgeted');
        }}
        style={{
          backgroundColor: 'inherit',
        }}
      >
        <Trans>Budgeted</Trans>
      </ModeButton>
    </SpaceBetween>
  );
}

type OptionsButtonProps = {
  showPercentages: boolean;
  onTogglePercentages: () => void;
  groupAccounts: boolean;
  onToggleGroupAccounts: () => void;
  showTransfers: boolean;
  onToggleShowTransfers: () => void;
};

function OptionsButton({
  showPercentages,
  onTogglePercentages,
  groupAccounts,
  onToggleGroupAccounts,
  showTransfers,
  onToggleShowTransfers,
}: OptionsButtonProps) {
  const { t } = useTranslation();
  const { isNarrowWidth } = useResponsive();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button ref={triggerRef} onPress={() => setIsOpen(true)}>
        <Trans>Options</Trans>
      </Button>
      <Popover
        triggerRef={triggerRef}
        placement="bottom end"
        isOpen={isOpen}
        onOpenChange={() => setIsOpen(false)}
      >
        <Menu
          onMenuSelect={item => {
            if (item === 'show-percentages') onTogglePercentages();
            if (item === 'group-accounts') onToggleGroupAccounts();
            if (item === 'show-transfers') onToggleShowTransfers();
          }}
          items={[
            // Compact charts do not display node percentages.
            ...(!isNarrowWidth
              ? [
                  {
                    name: 'show-percentages',
                    text: t('Show as percentages'),
                    toggle: showPercentages,
                  },
                ]
              : []),
            {
              name: 'group-accounts',
              text: t('Group accounts in Spent view'),
              toggle: groupAccounts,
            },
            {
              name: 'show-transfers',
              text: t('Show transfers in Spent view'),
              toggle: showTransfers,
            },
          ]}
        />
      </Popover>
    </>
  );
}

type SankeyInnerProps = {
  widget?: SankeyWidget;
};
function SankeyInner({ widget }: SankeyInnerProps) {
  const locale = useLocale();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isNarrowWidth } = useResponsive();

  const {
    conditions,
    conditionsOp,
    onApply: onApplyFilter,
    onDelete: onDeleteFilter,
    onUpdate: onUpdateFilter,
    onConditionsOpChange,
  } = useRuleConditionFilters<RuleConditionEntity>(
    widget?.meta?.conditions,
    widget?.meta?.conditionsOp,
  );

  const currentMonth = monthUtils.currentMonth();
  const [allMonths, setAllMonths] = useState([
    {
      name: currentMonth,
      pretty: monthUtils.format(currentMonth, 'MMMM yyyy', locale),
    },
  ]);

  const [start, setStart] = useState(monthUtils.currentMonth());
  const [end, setEnd] = useState(monthUtils.currentMonth());
  const [timeFrameMode, setTimeFrameMode] = useState<TimeFrame['mode']>(
    widget?.meta?.timeFrame?.mode ?? 'sliding-window',
  );
  const [datesInitialized, setDatesInitialized] = useState(false);

  const [earliestTransaction, setEarliestTransaction] = useState('');
  const [latestTransaction, setLatestTransaction] = useState('');

  const [graphMode, setGraphMode] = useState<GraphMode>(
    widget?.meta?.mode ?? 'spent',
  );

  const [categoryPercentage, setCategoryPercentage] = useState<number>(
    widget?.meta?.categoryPercentage ?? 1,
  );

  const [chartHeight, setChartHeight] = useState(0);
  const chartFocusContainerRef = useRef<HTMLDivElement | null>(null);
  const chartHadFocusRef = useRef(false);
  const previousChartVisibleRef = useRef(false);
  const throttledSetChartHeight = useMemo(
    () =>
      debounce(
        (height: number) => {
          setChartHeight(prev => (prev === height ? prev : height));
        },
        200,
        { leading: true, trailing: true, maxWait: 200 },
      ),
    [],
  );

  useEffect(() => {
    return () => {
      throttledSetChartHeight.cancel();
    };
  }, [throttledSetChartHeight]);

  const containerRef = useResizeObserver<HTMLDivElement>(rect => {
    throttledSetChartHeight(rect.height);
  });

  const maxNodesPerLayer = maxRenderableNodes(chartHeight);

  const [categorySort, setCategorySort] = useState<
    'per-group' | 'global' | 'budget-order'
  >(widget?.meta?.categorySort ?? 'per-group');

  const [showPercentages, setShowPercentages] = useState(
    widget?.meta?.showPercentages ?? false,
  );
  const [groupAccounts, setGroupAccounts] = useState(
    widget?.meta?.groupAccounts ?? false,
  );
  const [showTransfers, setShowTransfers] = useState(
    widget?.meta?.showTransfers ?? false,
  );

  const [layerRange, setLayerRange] = useState<LayerRange>(() =>
    normalizeLayerRange(widget?.meta?.mode ?? 'spent', {
      from:
        (widget?.meta?.layerFrom as GraphLayer) ??
        getDefaultLayerRange(widget?.meta?.mode ?? 'spent').from,
      to:
        (widget?.meta?.layerTo as GraphLayer) ??
        getDefaultLayerRange(widget?.meta?.mode ?? 'spent').to,
    }),
  );

  const layerFrom = layerRange.from;
  const layerTo = layerRange.to;

  useEffect(() => {
    setLayerRange(prev => normalizeLayerRange(graphMode, prev));
  }, [graphMode]);

  const layerLabels = useMemo<Record<GraphLayer, string>>(
    () => ({
      [GraphLayers.IncomePayee]: t('Payee'),
      [GraphLayers.IncomeCategory]: t('Income category'),
      [GraphLayers.Account]: t('Account'),
      [GraphLayers.Budget]: t('Budget'),
      [GraphLayers.CategoryGroup]: t('Category group'),
      [GraphLayers.Category]: t('Category'),
    }),
    [t],
  );

  const fromLayerMenuItems = useMemo(
    () => getLayerMenuItems(graphMode, 'from', layerTo),
    [graphMode, layerTo],
  );
  const toLayerMenuItems = useMemo(
    () => getLayerMenuItems(graphMode, 'to', layerFrom),
    [graphMode, layerFrom],
  );

  function onChangeLayer(direction: LayerDirection, layer: GraphLayer) {
    setLayerRange(prev => {
      const next =
        direction === 'from'
          ? { ...prev, from: layer }
          : { ...prev, to: layer };

      return normalizeLayerRange(graphMode, next, direction);
    });
  }

  function onResetLayers() {
    setLayerRange(getDefaultLayerRange(graphMode));
  }

  const { data: { grouped: groupedCategories = [] } = { grouped: [] } } =
    useCategories();

  const {
    data: payees = [],
    isSuccess: isPayeesSuccess,
    isPlaceholderData: isPayeesPlaceholder,
  } = usePayees();
  const hasLoadedPayees = isPayeesSuccess && !isPayeesPlaceholder;
  // Every account has an auto-created "transfer payee" whose transfer_acct
  // points back to it; a transfer transaction on one account uses the other
  // account's transfer payee. Used below to restrict an account -> account
  // link's drilldown to just the transfer transactions between those two
  // accounts.
  const transferPayeeIdsByAccount = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const payee of payees) {
      if (payee.transfer_acct) {
        const existing = map.get(payee.transfer_acct);
        if (existing) {
          existing.push(payee.id);
        } else {
          map.set(payee.transfer_acct, [payee.id]);
        }
      }
    }
    return map;
  }, [payees]);

  const baseGraphParams = useMemo(() => {
    if (!datesInitialized) {
      return null;
    }

    const [boundedStart, boundedEnd] = boundMonthRangeFromDates(
      earliestTransaction,
      latestTransaction,
      start,
      end,
    );

    return createBaseGraphSpreadsheet(
      boundedStart,
      boundedEnd,
      groupedCategories,
      conditions,
      conditionsOp,
      graphMode,
      groupAccounts,
      showTransfers,
    );
  }, [
    earliestTransaction,
    latestTransaction,
    datesInitialized,
    start,
    end,
    groupedCategories,
    conditions,
    conditionsOp,
    graphMode,
    groupAccounts,
    showTransfers,
  ]);

  const defaultGetBaseGraph = async (
    _spreadsheet: unknown,
    setData: (data: Graph) => void,
  ) => setData(new Map());

  const baseGraph = useReport('sankey', baseGraphParams ?? defaultGetBaseGraph);
  const baseGraphRef = useRef(baseGraph);

  useEffect(() => {
    if (baseGraph) {
      baseGraphRef.current = baseGraph;
    }
  }, [baseGraph]);

  const displayBaseGraph = baseGraph || baseGraphRef.current;
  const displayData: SankeyData | null = useMemo(() => {
    if (!displayBaseGraph) {
      return null;
    }

    return buildSankeyData(
      displayBaseGraph,
      categoryPercentage,
      groupedCategories,
      categorySort,
      layerFrom,
      layerTo,
      maxNodesPerLayer,
    );
  }, [
    displayBaseGraph,
    categoryPercentage,
    maxNodesPerLayer,
    groupedCategories,
    categorySort,
    layerFrom,
    layerTo,
  ]);
  const hasChart = Boolean(displayData?.links.length);

  useLayoutEffect(() => {
    const wasChartVisible = previousChartVisibleRef.current;
    previousChartVisibleRef.current = hasChart;

    if (wasChartVisible && !hasChart && chartHadFocusRef.current) {
      chartFocusContainerRef.current?.focus();
      chartHadFocusRef.current = false;
    }
  }, [hasChart]);

  useEffect(() => {
    async function run() {
      const earliestTransaction = await send('get-earliest-transaction');
      const earliestTransactionDate = earliestTransaction
        ? earliestTransaction.date
        : monthUtils.currentDay();
      setEarliestTransaction(earliestTransactionDate);

      const latestTransaction = await send('get-latest-transaction');
      const latestTransactionDate = latestTransaction
        ? latestTransaction.date
        : monthUtils.currentDay();
      setLatestTransaction(latestTransactionDate);

      const [initialStart, initialEnd, initialMode] = calculateTimeRange(
        widget?.meta?.timeFrame,
        undefined,
        latestTransactionDate,
      );
      setStart(initialStart);
      setEnd(initialEnd);
      setTimeFrameMode(initialMode);
      setDatesInitialized(true);

      const currentMonth = monthUtils.currentMonth();
      const earliestMonth = monthUtils.getMonth(earliestTransactionDate);
      const latestTransactionMonth = monthUtils.getMonth(latestTransactionDate);

      const latestMonth =
        latestTransactionMonth > currentMonth
          ? latestTransactionMonth
          : currentMonth;

      const allMonths = monthUtils
        .rangeInclusive(earliestMonth, latestMonth)
        .map(month => ({
          name: month,
          pretty: monthUtils.format(month, 'MMMM yyyy', locale),
        }))
        .reverse();

      setAllMonths(allMonths);
    }
    void run();
  }, [locale, widget?.meta?.timeFrame]);
  function onChangeDates(start: string, end: string, mode: TimeFrame['mode']) {
    setStart(start);
    setEnd(end);
    setTimeFrameMode(mode);
  }

  // Filters the accounts page down to the transactions behind a clicked
  // node or link.
  async function onDrilldownClick(drilldowns: SankeyNodeDrilldown[]) {
    const [boundedStart, boundedEnd] = boundMonthRangeFromDates(
      earliestTransaction,
      latestTransaction,
      start,
      end,
    );

    const drilldownConditions = [
      ...buildSankeySelectionConditions(
        drilldowns,
        transferPayeeIdsByAccount,
        t('Selected transactions'),
      ),
      {
        field: 'date',
        op: 'gte',
        value: monthUtils.firstDayOfMonth(boundedStart),
        type: 'date',
      } satisfies RuleConditionEntity,
      {
        field: 'date',
        op: 'lte',
        value: monthUtils.lastDayOfMonth(boundedEnd),
        type: 'date',
      } satisfies RuleConditionEntity,
      // The chart's own totals only count on-budget accounts (see
      // fetchCategoryData/fetchTransferData), so every drilldown needs the
      // same restriction or it'll show more than the node/link it came from.
      {
        field: 'account',
        op: 'onBudget',
        value: '',
        type: 'id',
      } satisfies RuleConditionEntity,
    ];

    // The report's own conditions are "or"'d together as a single group.
    // Flattening them into one list alongside the drilldown/date
    // conditions - which always have to hold - and applying a single
    // top-level "or" to everything would incorrectly let a drilldown match
    // outside the clicked date range. Fold the report conditions into one
    // composite condition first so the rest can always be "and"'d.
    if (conditionsOp === 'or' && conditions.length > 1) {
      const { filters: reportQueryFilters } = await send(
        'make-filters-from-conditions',
        { conditions },
      );

      const combinedReportCondition = {
        field: 'date',
        op: 'gte',
        value: monthUtils.firstDayOfMonth(boundedStart),
        type: 'date',
        customName: t('Report filters'),
        queryFilter: { $or: reportQueryFilters },
      } satisfies RuleConditionEntity;

      void navigate('/accounts', {
        state: {
          goBack: true,
          filterConditions: [combinedReportCondition, ...drilldownConditions],
          filterConditionsOp: 'and',
        },
      });
      return;
    }

    // Even with zero or one report condition, the drilldown's own id/amount/
    // date conditions are always multiple and must be "and"'d together, so
    // "or" can never be passed through as the top-level op here.
    void navigate('/accounts', {
      state: {
        goBack: true,
        filterConditions: [...conditions, ...drilldownConditions],
        filterConditionsOp: conditionsOp === 'or' ? 'and' : conditionsOp,
      },
    });
  }

  const updateDashboardWidgetMutation = useUpdateDashboardWidgetMutation();
  async function onSaveWidget() {
    if (!widget) {
      throw new Error('No widget that could be saved.');
    }

    updateDashboardWidgetMutation.mutate(
      {
        widget: {
          id: widget.id,
          meta: {
            ...(widget.meta ?? {}),
            conditions,
            conditionsOp,
            mode: graphMode,
            categoryPercentage,
            categorySort,
            showPercentages,
            showTransfers,
            layerFrom,
            layerTo,
            timeFrame: {
              start,
              end,
              mode: timeFrameMode,
            },
            groupAccounts,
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

  const onSaveWidgetName = (newName: string) => {
    if (!widget) {
      throw new Error('No widget that could be saved.');
    }

    const name = newName || t('Sankey');
    updateDashboardWidgetMutation.mutate({
      widget: {
        id: widget.id,
        meta: {
          ...(widget.meta ?? {}),
          name,
        },
      },
    });
  };

  const title = widget?.meta?.name || t('Sankey');

  const ignoredFilterFields =
    graphMode === 'budgeted'
      ? [
          ...new Set(
            conditions
              .filter(
                c => c.field !== 'category' && c.field !== 'category_group',
              )
              .map(c => mapField(c.field)),
          ),
        ]
      : [];

  if (!datesInitialized || !displayData) {
    return <LoadingIndicator />;
  }

  const headerActions = (
    <>
      <View style={{ marginRight: 4 }}>
        <OptionsButton
          showPercentages={showPercentages}
          onTogglePercentages={() => setShowPercentages(v => !v)}
          groupAccounts={groupAccounts}
          onToggleGroupAccounts={() => setGroupAccounts(v => !v)}
          showTransfers={showTransfers}
          onToggleShowTransfers={() => setShowTransfers(v => !v)}
        />
      </View>
      {widget && (
        <Button variant="primary" onPress={onSaveWidget}>
          <Trans>Save widget</Trans>
        </Button>
      )}
    </>
  );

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
      <Header
        allMonths={allMonths}
        start={start}
        end={end}
        mode={timeFrameMode}
        show1Month
        earliestTransaction={earliestTransaction}
        latestTransaction={latestTransaction}
        onChangeDates={onChangeDates}
        filters={conditions}
        onApply={onApplyFilter}
        onUpdateFilter={onUpdateFilter}
        onDeleteFilter={onDeleteFilter}
        conditionsOp={conditionsOp}
        onConditionsOpChange={onConditionsOpChange}
        filterExclude={['date']}
        inlineContent={
          <>
            {!isNarrowWidth && (
              <View
                style={{
                  width: 1,
                  height: 28,
                  backgroundColor: theme.pillBorderDark,
                }}
              />
            )}
            <GraphModeSelector mode={graphMode} onChange={setGraphMode} />
            {!isNarrowWidth && (
              <View
                style={{
                  width: 1,
                  height: 28,
                  backgroundColor: theme.pillBorderDark,
                }}
              />
            )}
            <PercentageSelector
              value={categoryPercentage}
              onChange={setCategoryPercentage}
            />
            <CategorySortSelector
              value={categorySort}
              onChange={setCategorySort}
            />
            {!isNarrowWidth && (
              <View
                style={{
                  width: 1,
                  height: 28,
                  backgroundColor: theme.pillBorderDark,
                  marginRight: 10,
                  marginLeft: 10,
                }}
              />
            )}
            <SvgLayers style={{ width: 12, height: 12 }} />
            <LayerSelector
              direction="from"
              value={layerFrom}
              layerLabels={layerLabels}
              menuItems={fromLayerMenuItems}
              onChange={layer => onChangeLayer('from', layer)}
            />
            <SvgCheveronRight style={{ width: 12, height: 12 }} />
            <LayerSelector
              direction="to"
              value={layerTo}
              layerLabels={layerLabels}
              menuItems={toLayerMenuItems}
              onChange={layer => onChangeLayer('to', layer)}
            />
            <Button
              variant="bare"
              onPress={onResetLayers}
              aria-label={t('Reset layers')}
            >
              <SvgRefresh style={{ width: 12, height: 12 }} />
            </Button>
          </>
        }
      >
        {isNarrowWidth ? (
          <SpaceBetween direction="vertical" gap={5} align="stretch">
            {headerActions}
          </SpaceBetween>
        ) : (
          headerActions
        )}
      </Header>
      <View
        style={{
          backgroundColor: theme.tableBackground,
          padding: isNarrowWidth ? 4 : 20,
          paddingTop: 0,
          flex: '1 0 auto',
          overflowY: 'visible',
        }}
      >
        <View
          style={{
            display: 'flex',
            flexDirection: 'row',
            paddingTop: 0,
            flexGrow: 1,
          }}
        >
          <View
            style={{
              flexGrow: 1,
            }}
          >
            <View
              style={{
                backgroundColor: theme.tableBackground,
                padding: isNarrowWidth ? 0 : 20,
                paddingTop: 0,
                flex: '1 0 auto',
                overflowY: 'auto',
              }}
            >
              <View
                ref={chartFocusContainerRef}
                tabIndex={-1}
                onFocusCapture={() => {
                  chartHadFocusRef.current = hasChart;
                }}
                onBlurCapture={event => {
                  const nextTarget = event.relatedTarget;
                  if (
                    hasChart &&
                    nextTarget instanceof Node &&
                    !event.currentTarget.contains(nextTarget)
                  ) {
                    chartHadFocusRef.current = false;
                  }
                }}
                onKeyDownCapture={event => {
                  if (event.key === 'Tab') {
                    chartHadFocusRef.current = false;
                  }
                }}
                style={{
                  flexDirection: 'column',
                  flexGrow: 1,
                  padding: isNarrowWidth ? 4 : 10,
                  paddingTop: 10,
                }}
              >
                {displayData &&
                displayData.links &&
                displayData.links.length > 0 ? (
                  <View
                    ref={containerRef}
                    style={{
                      flexDirection: 'column',
                      flexGrow: 1,
                    }}
                  >
                    <SankeyGraph
                      style={{ flexGrow: 1, minHeight: 500 }}
                      data={displayData}
                      maxNodesPerLayer={maxNodesPerLayer}
                      showPercentages={showPercentages}
                      enableMobileInspection
                      onDrilldownClick={
                        graphMode === 'spent' &&
                        baseGraph != null &&
                        hasLoadedPayees
                          ? onDrilldownClick
                          : undefined
                      }
                    />
                  </View>
                ) : (
                  <View
                    style={{
                      flexGrow: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: theme.pageTextSubdued,
                    }}
                  >
                    <Text style={{ fontSize: 16, textAlign: 'center' }}>
                      {graphMode === 'budgeted' && (
                        <Trans>
                          No data available for this period. Try budgeting
                          categories or selecting a different period.
                        </Trans>
                      )}
                      {graphMode === 'spent' && (
                        <Trans>
                          No data available for this period. Try adding
                          transactions or selecting a different period.
                        </Trans>
                      )}
                    </Text>
                  </View>
                )}

                {ignoredFilterFields.length > 0 && (
                  <View
                    style={{
                      marginTop: 10,
                      padding: '8px 12px',
                      backgroundColor: theme.warningBackground,
                      borderRadius: 4,
                      color: theme.warningText,
                    }}
                  >
                    <Text size="medium">
                      <Trans>
                        Filters on{' '}
                        <strong>
                          <FormattedList items={ignoredFilterFields} />
                        </strong>{' '}
                        are ignored in <strong>Budgeted</strong> mode.
                      </Trans>
                    </Text>
                  </View>
                )}

                {!isNarrowWidth && (
                  <View style={{ marginTop: 30 }}>
                    <Trans>
                      <Paragraph>
                        <strong>What is a Sankey plot?</strong>
                      </Paragraph>
                      <Paragraph>
                        A Sankey plot visualizes the flow of quantities between
                        multiple categories, emphasizing the distribution and
                        proportional relationships of data streams.
                      </Paragraph>
                      <Paragraph>
                        <strong>View options:</strong>
                      </Paragraph>
                      <Paragraph>
                        <ul style={{ marginTop: 0, paddingLeft: 20 }}>
                          <li style={{ marginBottom: 5 }}>
                            <strong>Spent:</strong> Displays actual spending by
                            category from transactions.
                          </li>
                          <li style={{ marginBottom: 5 }}>
                            <strong>Budgeted:</strong> Shows how your budget is
                            allocated across categories.
                          </li>
                        </ul>
                        <strong>Disclaimer:</strong> A Sankey chart cannot
                        directly represent negative numbers. In some cases, such
                        as when funds are reallocated from categories with
                        negative budgeting (e.g. using savings to cover
                        overspending), the chart structure may differ from the
                        main budget overview. As a result, some category totals
                        and flows in this diagram may not exactly match the
                        summary figures elsewhere in the app.
                      </Paragraph>
                    </Trans>
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
      </View>
    </Page>
  );
}
