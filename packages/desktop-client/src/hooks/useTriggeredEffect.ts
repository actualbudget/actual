import { useEffect, useEffectEvent, useLayoutEffect } from 'react';

type Effect = () => void | (() => void);

/** Runs `effect` when a trigger changes, even one that `effect` doesn't read. */
export function useTriggeredEffect(
  effect: Effect,
  triggers: readonly unknown[],
) {
  const onTrigger = useEffectEvent(effect);
  // oxlint-disable-next-line react/exhaustive-deps -- the caller picks the triggers
  useEffect(() => onTrigger(), triggers);
}

/** `useTriggeredEffect`, but before the browser paints. */
export function useTriggeredLayoutEffect(
  effect: Effect,
  triggers: readonly unknown[],
) {
  const onTrigger = useEffectEvent(effect);
  // oxlint-disable-next-line react/exhaustive-deps -- the caller picks the triggers
  useLayoutEffect(() => onTrigger(), triggers);
}
