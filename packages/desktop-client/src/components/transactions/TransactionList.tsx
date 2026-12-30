// @ts-strict-ignore
// TODO: remove strict
import { useCallback, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { ErrorBoundary } from 'react-error-boundary';

import { theme } from '@actual-app/components/theme';
import { send } from '@actual-app/core/platform/client/connection';
import {
  addSplitTransaction,
  applyTransactionDiff,
  isPreviewId,
  makeEmptySplitSubtransactions,
  realizeTempTransactions,
  splitTransaction,
  updateTransaction,
} from '@actual-app/core/shared/transactions';
import type { Diff } from '@actual-app/core/shared/util';
import type {
  AccountEntity,
  CategoryEntity,
  PayeeEntity,
  RuleConditionEntity,
  ScheduleEntity,
  TransactionEntity,
  TransactionFilterEntity,
} from '@actual-app/core/types/models';

import { FeatureErrorFallback } from '#components/FeatureErrorFallback';
import type { TableHandleRef } from '#components/table';
import { isValidBoundaryDrop } from '#hooks/useDragDrop';
import type { DropPosition } from '#hooks/useDragDrop';
import { useLinkExistingTransfer } from '#hooks/useLinkExistingTransfer';
import { useNavigate } from '#hooks/useNavigate';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { useTransactionBatchActions } from '#hooks/useTransactionBatchActions';
import { pushModal } from '#modals/modalsSlice';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

import { applyRulesToTransaction } from './applyRulesToTransaction';
import { isLastChild } from './table/utils';
import type { ClearedFieldsByTransaction } from './table/utils';
import { TransactionTable } from './TransactionsTable';
import type { TransactionTableProps } from './TransactionsTable';
// When data changes, there are two ways to update the UI:
//
// * Optimistic updates: we apply the needed updates to local data
//   and rerender immediately, and send off the changes to the
//   server. Currently, it assumes the server request is successful.
//   If it fails the user will see a generic error which isn't
//   great, but since the server is local a failure is very
//   unlikely. Still, we should notify errors better.
//
// * A full refetch and rerender: this is needed when applying
//   updates locally is too complex. Usually this happens when
//   changing a field that data is sorted on: we're not going
//   to resort the data in memory, we want to rely on the database
//   for that. So we need to do a full refresh.
//
// When writing updates, it's up to you to decide which one to do.
// Optimistic updates feel snappy, but they might show data
// differently than a full refresh. It's up to you to decide which
// one to use when doing updates.

function saveDiff(
  diff: Partial<Diff<TransactionEntity>>,
  learnCategories: boolean,
) {
  return send('transactions-batch-update', {
    ...diff,
    learnCategories,
  });
}

async function saveDiffAndApply(
  id: TransactionEntity['id'],
  diff: Diff<TransactionEntity>,
  onChange: TransactionListProps['onChange'],
  learnCategories: boolean,
) {
  const { updated } = await saveDiff(diff, learnCategories);
  onChange(id, current =>
    updated.length > 0
      ? applyTransactionDiff(current, { added: [], deleted: [], updated })
      : current,
  );
}

type TransactionListProps = Pick<
  TransactionTableProps,
  | 'accounts'
  | 'allowSplitTransaction'
  | 'ascDesc'
  | 'balances'
  | 'categoryGroups'
  | 'dateFormat'
  | 'focusedTransactionId'
  | 'hideFraction'
  | 'isAdding'
  | 'isMatched'
  | 'isNew'
  | 'loadMoreTransactions'
  | 'onBatchDelete'
  | 'onBatchDuplicate'
  | 'onBatchLinkSchedule'
  | 'onBatchUnlinkSchedule'
  | 'onCloseAddTransaction'
  | 'onCreatePayee'
  | 'onCreateRule'
  | 'onFocusedTransactionShown'
  | 'onMakeAsNonSplitTransactions'
  | 'onSort'
  | 'onScheduleAction'
  | 'payees'
  | 'renderEmpty'
  | 'showAccount'
  | 'showBalances'
  | 'showCleared'
  | 'showGroup'
  | 'showReconciled'
  | 'showSelection'
  | 'columnOrder'
  | 'sortField'
  | 'transactions'
> & {
  tableRef: RefObject<TableHandleRef<TransactionEntity> | null>;
  allTransactions: TransactionEntity[];
  account: AccountEntity | undefined;
  category: CategoryEntity | undefined;
  isFiltered?: boolean;
  allowReorder?: boolean;
  onChange: (
    id: TransactionEntity['id'],
    update: (current: TransactionEntity) => TransactionEntity,
  ) => void;
  onApplyFilter: (
    f: Partial<RuleConditionEntity> | TransactionFilterEntity,
  ) => void;
  onRefetch: () => void;
};

export function TransactionList({
  tableRef,
  transactions,
  allTransactions,
  loadMoreTransactions,
  account,
  accounts,
  category,
  categoryGroups,
  payees,
  balances,
  showBalances,
  showReconciled,
  showCleared,
  showGroup,
  showAccount,
  columnOrder,
  isAdding,
  isNew,
  isMatched,
  isFiltered,
  allowReorder = true,
  dateFormat,
  hideFraction,
  renderEmpty,
  focusedTransactionId,
  onFocusedTransactionShown,
  onSort,
  sortField,
  ascDesc,
  onChange,
  onRefetch,
  onCloseAddTransaction,
  onCreatePayee,
  onApplyFilter,
  showSelection = true,
  allowSplitTransaction = true,
  onBatchDelete,
  onBatchDuplicate,
  onBatchLinkSchedule,
  onBatchUnlinkSchedule,
  onCreateRule,
  onScheduleAction,
  onMakeAsNonSplitTransactions,
}: TransactionListProps) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [learnCategories = 'true'] = useSyncedPref('learn-categories');
  const isLearnCategoriesEnabled = String(learnCategories) === 'true';

  const linkExistingTransfer = useLinkExistingTransfer();
  const { onUnlinkTransfer } = useTransactionBatchActions();

  const transactionsLatest = useRef<readonly TransactionEntity[]>([]);
  const payeeSaveSeq = useRef(new Map<TransactionEntity['id'], number>());
  useLayoutEffect(() => {
    transactionsLatest.current = transactions;
  }, [transactions]);

  const onAdd = useCallback(
    (newTransactions: TransactionEntity[]) => {
      const realized = realizeTempTransactions(newTransactions);
      const diffOrPromise = linkExistingTransfer(
        { added: realized, updated: [], deleted: [] },
        realized,
      );
      if (diffOrPromise instanceof Promise) {
        return diffOrPromise.then(async diff => {
          if (!diff) {
            return false;
          }
          await saveDiff(diff, isLearnCategoriesEnabled);
          onRefetch();
          return true;
        });
      }
      if (diffOrPromise) {
        void saveDiff(diffOrPromise, isLearnCategoriesEnabled).then(() => {
          onRefetch();
        });
      }
    },
    [isLearnCategoriesEnabled, linkExistingTransfer, onRefetch],
  );

  const onSave = useCallback(
    async (transaction: TransactionEntity) => {
      const saveTransaction = async () => {
        const changes = updateTransaction(
          transactionsLatest.current,
          transaction,
        );
        transactionsLatest.current = changes.data;

        if (changes.diff.updated.length > 0) {
          const seqById = new Map<TransactionEntity['id'], number>();
          for (const updated of changes.diff.updated) {
            if ('payee' in updated) {
              const next = (payeeSaveSeq.current.get(updated.id) ?? 0) + 1;
              payeeSaveSeq.current.set(updated.id, next);
              seqById.set(updated.id, next);
            }
          }

          const dateChanged = !!changes.diff.updated[0].date;
          if (!dateChanged) {
            onChange(changes.newTransaction.id, () => changes.newTransaction);
          }

          const diffOrPromise = linkExistingTransfer(
            changes.diff,
            changes.data,
          );
          const isAsync = diffOrPromise instanceof Promise;
          const diff = isAsync ? await diffOrPromise : diffOrPromise;

          // A newer payee edit started while we were waiting on the match
          // lookup or dialog; do not overwrite it with this stale save.
          if (
            isAsync &&
            [...seqById].some(
              ([id, seq]) => payeeSaveSeq.current.get(id) !== seq,
            )
          ) {
            return;
          }

          if (!diff) {
            // Cancelled in the link dialog; revert optimistic row update
            onRefetch();
            return;
          }

          // Linking also updates a transaction outside this list, so
          // refetch to show both sides
          if (diff.transferMatches || dateChanged) {
            if (dateChanged) {
              diff.updated[0].sort_order = Date.now();
            }
            await saveDiff(diff, isLearnCategoriesEnabled);
            onRefetch();
          } else {
            void saveDiffAndApply(
              changes.newTransaction.id,
              changes.diff,
              onChange,
              isLearnCategoriesEnabled,
            );
          }
        }
      };

      await saveTransaction();
    },
    [isLearnCategoriesEnabled, linkExistingTransfer, onChange, onRefetch],
  );

  const onAddSplit = useCallback(
    (id: TransactionEntity['id'], onlyIfLastChildWithRemainder = false) => {
      const latest = transactionsLatest.current;
      if (onlyIfLastChildWithRemainder) {
        const index = latest.findIndex(t => t.id === id);
        if (!isLastChild(latest, index)) {
          return;
        }
        const parent = latest.find(t => t.id === latest[index].parent_id);
        if (!parent?.error) {
          return;
        }
      }

      const changes = addSplitTransaction(latest, id);
      transactionsLatest.current = changes.data;
      onChange(changes.newTransaction.id, () => changes.newTransaction);
      void saveDiffAndApply(
        changes.newTransaction.id,
        changes.diff,
        onChange,
        isLearnCategoriesEnabled,
      );
      return changes.diff.added[0].id;
    },
    [isLearnCategoriesEnabled, onChange],
  );

  const onSplit = useCallback(
    (id: TransactionEntity['id']) => {
      const changes = splitTransaction(
        transactionsLatest.current,
        id,
        makeEmptySplitSubtransactions,
      );
      transactionsLatest.current = changes.data;
      onChange(changes.newTransaction.id, () => changes.newTransaction);
      void saveDiffAndApply(
        changes.newTransaction.id,
        changes.diff,
        onChange,
        isLearnCategoriesEnabled,
      );
      return changes.diff.added[0].id;
    },
    [isLearnCategoriesEnabled, onChange],
  );

  const onApplyRules = useCallback(
    async (
      transaction: TransactionEntity,
      updatedFieldName: string | null = null,
      clearedFields?: ClearedFieldsByTransaction,
    ) => {
      const afterRules = await send('rules-run', { transaction });

      // Show formula errors if any
      if (afterRules._ruleErrors && afterRules._ruleErrors.length > 0) {
        dispatch(
          addNotification({
            notification: {
              type: 'error',
              message: `Formula errors in rules:\n${afterRules._ruleErrors.join('\n')}`,
              sticky: true,
            },
          }),
        );
      }

      return applyRulesToTransaction(
        transaction,
        afterRules,
        updatedFieldName,
        clearedFields,
      );
    },
    [dispatch],
  );

  const onManagePayees = useCallback(
    (id: PayeeEntity['id']) => {
      void navigate(
        '/settings/payees',
        id ? { state: { selectedPayee: id } } : undefined,
      );
    },
    [navigate],
  );

  const onNavigateToTransferAccount = useCallback(
    (
      accountId: AccountEntity['id'],
      transactionId?: TransactionEntity['id'],
    ) => {
      void navigate(
        `/accounts/${accountId}`,
        transactionId
          ? { state: { focusTransactionId: transactionId } }
          : undefined,
      );
    },
    [navigate],
  );

  const onNavigateToSchedule = useCallback(
    (scheduleId: ScheduleEntity['id']) => {
      dispatch(
        pushModal({
          modal: { name: 'schedule-edit', options: { id: scheduleId } },
        }),
      );
    },
    [dispatch],
  );

  const onNotesTagClick = useCallback(
    (tag: string) => {
      onApplyFilter({
        field: 'notes',
        op: 'hasTags',
        value: tag,
        type: 'string',
      });
    },
    [onApplyFilter],
  );

  const onReorder = useCallback(
    async (id: string, dropPos: DropPosition, targetId: string) => {
      // Don't support reorder while sorted by non-date field or filtered
      if ((sortField && sortField !== 'date') || isFiltered) {
        return;
      }

      if (id === targetId) {
        return;
      }

      // Find the transaction being dragged to determine if it's a child
      const draggedTrans = allTransactions.find(t => t.id === id);
      if (!draggedTrans) {
        return;
      }

      // Preview (upcoming schedule) reordering: only against other
      // previews on the same date. Never mix preview and real transactions.
      if (isPreviewId(id) !== isPreviewId(targetId)) {
        return;
      }
      if (isPreviewId(id)) {
        const targetTrans = allTransactions.find(t => t.id === targetId);
        if (
          !targetTrans ||
          targetTrans.date !== draggedTrans.date ||
          draggedTrans.is_child ||
          targetTrans.is_child
        ) {
          return;
        }

        const previews = allTransactions.filter(
          t => isPreviewId(t.id) && !t.is_child && t.date === draggedTrans.date,
        );
        const targetIdx = previews.findIndex(t => t.id === targetId);
        if (targetIdx === -1) {
          return;
        }

        // The display order is reversed for ascending dates, while
        // schedule/move anchors in the stored descending order.
        const isAscending = sortField === 'date' && ascDesc === 'asc';
        const anchorIdx =
          dropPos === 'after'
            ? targetIdx + (isAscending ? 1 : 0)
            : targetIdx - (isAscending ? 0 : 1);
        const apiTargetId = previews[anchorIdx]?.schedule ?? null;

        if (!draggedTrans.schedule || apiTargetId === draggedTrans.schedule) {
          return;
        }

        await send('schedule/move', {
          id: draggedTrans.schedule,
          targetId: apiTargetId,
        });
        onRefetch();
        return;
      }

      // Child transaction reordering: siblings only
      if (draggedTrans.is_child && draggedTrans.parent_id) {
        const siblings = allTransactions.filter(
          t => t.parent_id === draggedTrans.parent_id && !isPreviewId(t.id),
        );

        const targetTransIdx = siblings.findIndex(t => t.id === targetId);
        if (targetTransIdx === -1) {
          return; // Target is not a sibling
        }

        // Convert dropPos to API targetId for child reordering
        // API places transaction AFTER targetId; null means move to top of siblings
        let apiTargetId: string | null;
        if (dropPos === 'after') {
          apiTargetId = targetId;
        } else {
          const aboveIdx = targetTransIdx - 1;
          apiTargetId = aboveIdx >= 0 ? siblings[aboveIdx].id : null;
        }

        await send('transaction-move', {
          id,
          accountId: draggedTrans.account,
          targetId: apiTargetId,
        });
        onRefetch();
        return;
      }

      // Build a reorderable list that excludes child and preview/scheduled transactions
      const reorderable = allTransactions.filter(
        t => !t.is_child && !isPreviewId(t.id),
      );

      const transIdx = reorderable.findIndex(t => t.id === id);
      const targetTransIdx = reorderable.findIndex(t => t.id === targetId);

      if (transIdx === -1 || targetTransIdx === -1) {
        return;
      }

      const trans = reorderable[transIdx];
      const targetTrans = reorderable[targetTransIdx];
      const isAscending = sortField === 'date' && ascDesc === 'asc';

      // Validate drop position: same date or at a date boundary
      let isValidDrop = targetTrans.date === trans.date;
      if (!isValidDrop) {
        const neighborIdx =
          dropPos === 'before' ? targetTransIdx - 1 : targetTransIdx + 1;
        const neighborTrans =
          neighborIdx >= 0 && neighborIdx < reorderable.length
            ? reorderable[neighborIdx]
            : null;
        isValidDrop = isValidBoundaryDrop(
          dropPos,
          targetTrans.date,
          trans.date,
          neighborTrans?.date ?? null,
          isAscending,
        );
      }

      if (!isValidDrop) {
        return;
      }

      // Convert dropPos to API targetId
      // API places transaction AFTER targetId; null means move to top
      let apiTargetId: string | null;
      if (dropPos === 'after') {
        // Prevent inserting immediately after a split parent
        if (targetTrans.is_parent) {
          return;
        }
        apiTargetId = targetTrans.date === trans.date ? targetId : null;
      } else {
        const aboveIdx = targetTransIdx - 1;
        const aboveTrans = aboveIdx >= 0 ? reorderable[aboveIdx] : null;
        // For parent-level reordering, always anchor to parent transactions.
        // Using a child id here makes the backend miss the target and append.
        if (aboveTrans?.is_parent) {
          apiTargetId = aboveTrans.date === trans.date ? aboveTrans.id : null;
        } else {
          apiTargetId =
            aboveTrans && aboveTrans.date === trans.date ? aboveTrans.id : null;
        }
      }

      await send('transaction-move', {
        id,
        accountId: trans.account,
        targetId: apiTargetId,
      });
      onRefetch();
    },
    [sortField, ascDesc, isFiltered, allTransactions, onRefetch],
  );

  return (
    <ErrorBoundary FallbackComponent={FeatureErrorFallback}>
      <TransactionTable
        ref={tableRef}
        transactions={allTransactions}
        focusedTransactionId={focusedTransactionId}
        onFocusedTransactionShown={onFocusedTransactionShown}
        loadMoreTransactions={loadMoreTransactions}
        accounts={accounts}
        categoryGroups={categoryGroups}
        payees={payees}
        balances={balances}
        showBalances={showBalances}
        showReconciled={showReconciled}
        showCleared={showCleared}
        showAccount={showAccount}
        showCategory
        showGroup={showGroup}
        columnOrder={columnOrder}
        currentAccountId={account && account.id}
        currentCategoryId={category && category.id}
        isAdding={isAdding}
        isNew={isNew}
        isMatched={isMatched}
        dateFormat={dateFormat}
        hideFraction={hideFraction}
        renderEmpty={renderEmpty}
        onSave={onSave}
        onApplyRules={onApplyRules}
        onSplit={onSplit}
        onCloseAddTransaction={onCloseAddTransaction}
        onAdd={onAdd}
        onAddSplit={onAddSplit}
        onManagePayees={onManagePayees}
        onCreatePayee={onCreatePayee}
        style={{ backgroundColor: theme.tableBackground }}
        onNavigateToTransferAccount={onNavigateToTransferAccount}
        onNavigateToSchedule={onNavigateToSchedule}
        onNotesTagClick={onNotesTagClick}
        onSort={onSort}
        sortField={sortField}
        ascDesc={ascDesc}
        isFiltered={isFiltered}
        onReorder={allowReorder ? onReorder : undefined}
        onBatchDelete={onBatchDelete}
        onBatchDuplicate={onBatchDuplicate}
        onBatchLinkSchedule={onBatchLinkSchedule}
        onBatchUnlinkSchedule={onBatchUnlinkSchedule}
        onBatchUnlinkTransfer={id => void onUnlinkTransfer(id, onRefetch)}
        onCreateRule={onCreateRule}
        onScheduleAction={onScheduleAction}
        onMakeAsNonSplitTransactions={onMakeAsNonSplitTransactions}
        showSelection={showSelection}
        allowSplitTransaction={allowSplitTransaction}
      />
    </ErrorBoundary>
  );
}
