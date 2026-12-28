import * as db from '#server/db';
import { toDateRepr } from '#server/models';
import { insertRule } from '#server/transactions/transaction-rules';
import type {
  RuleActionEntity,
  RuleConditionEntity,
  ScheduleEntity,
} from '#types/models';

// Write all three records without reading them back. This also works inside
// a batch, where neither the rule nor its projections are visible yet.
export async function insertSchedule({
  schedule,
  ruleId,
  conditions,
  actions = [],
  nextDate,
}: {
  schedule: Partial<ScheduleEntity> & Pick<ScheduleEntity, 'id'>;
  ruleId?: string;
  conditions: RuleConditionEntity[];
  actions?: RuleActionEntity[];
  nextDate: string | null;
}) {
  const nextDateRepr = nextDate ? toDateRepr(nextDate) : null;
  const rule = await insertRule({
    id: ruleId,
    stage: null,
    conditionsOp: 'and',
    conditions,
    actions: [{ op: 'link-schedule', value: schedule.id }, ...actions],
  });

  const now = Date.now();
  await db.insertWithUUID('schedules_next_date', {
    schedule_id: schedule.id,
    local_next_date: nextDateRepr,
    local_next_date_ts: now,
    base_next_date: nextDateRepr,
    base_next_date_ts: now,
  });
  await db.insertWithSchema('schedules', { ...schedule, rule });
}
