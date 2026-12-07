import React, { memo, useEffect, useRef, useState } from 'react';
import type { FocusEvent, ReactNode, Ref, RefObject } from 'react';
import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { css } from '@emotion/css';

import { CalculatorButtons } from '#components/common/CalculatorButtons';
import { hapticKeyPress } from '#util/haptics';

export const CALCULATOR_KEYBOARD_HEIGHT = 'min(400px, max(320px, 50dvh))';

/**
 * For a scrolling form with calculator inputs: adds room below its content
 * while a keypad is open, so the field being edited can scroll above it.
 */
export const calculatorScrollRoomClassName = css({
  // The focused input matches at once, in time for a scroll on focus; the
  // open keypad keeps the room while focus is on one of its buttons
  '&:has(input[inputmode="none"]:focus)::after, &:has([data-calculator-open])::after':
    {
      content: '""',
      display: 'block',
      flexShrink: 0,
      height: CALCULATOR_KEYBOARD_HEIGHT,
    },
});

export const CalculatorKeyboard = memo(function CalculatorAmountInput({
  keyboardRef,
  inputRef,
  header,
  isOpen,
  initialTransitionDelay,
  onToggleSign,
  onEquals,
  onClear,
  onReset,
  onDismiss,
  onApply,
  onInteractionStart,
  onBlur,
}: {
  readonly keyboardRef?: Ref<HTMLDivElement>;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly header?: ReactNode;
  readonly isOpen: boolean;
  readonly initialTransitionDelay?: number;
  readonly onEquals: () => void;
  readonly onClear: () => void;
  readonly onToggleSign: () => void;
  readonly onReset: () => void;
  readonly onDismiss: () => void;
  readonly onApply: () => void;
  readonly onInteractionStart: () => void;
  readonly onBlur?: (event: FocusEvent<HTMLDivElement>) => void;
}) {
  const initialTransitionRef = useRef(false);
  const [isOpenDebounced, setIsOpenDebounced] = useState(false);
  const nearMissRef = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (isOpen === isOpenDebounced) return;

    if (!initialTransitionRef.current && initialTransitionDelay) {
      initialTransitionRef.current = true;
      const handle = setTimeout(
        () => setIsOpenDebounced(isOpen),
        initialTransitionDelay,
      );
      return () => clearTimeout(handle);
    }
    setIsOpenDebounced(isOpen);
  }, [isOpen, isOpenDebounced, initialTransitionDelay]);

  return (
    <View
      innerRef={keyboardRef}
      // A closed keypad sits off screen; keep it out of reach of assistive tech
      inert={!isOpenDebounced}
      data-calculator-open={isOpen || undefined}
      onBlur={onBlur}
      // A tap between the keys presses the nearest one, and never closes
      // the keypad. Browsers hand some of these taps to a key that then
      // ignores them, so they are all kept from the keys and pressed here.
      onPointerDownCapture={e => {
        // Another finger's tap stays as it is
        if (nearMissRef.current?.id === e.pointerId) {
          nearMissRef.current = null;
        }
        if (!findKeyAt(e.currentTarget, e.clientX, e.clientY)) {
          e.stopPropagation();
          e.preventDefault();
          onInteractionStart();
          hapticKeyPress();
          nearMissRef.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
          };
        }
      }}
      // iOS moves focus on the mousedown that follows a tap, however long
      // the finger was down. Nothing in the keypad takes focus from a tap.
      onMouseDown={e => e.preventDefault()}
      onPointerUp={e => {
        const start = nearMissRef.current;
        // A finger that moved was scrolling or changed its mind
        if (start?.id === e.pointerId && isNear(start, e)) {
          findNearestKey(e.currentTarget, start.x, start.y)?.click();
        }
      }}
      onPointerCancel={e => {
        if (nearMissRef.current?.id === e.pointerId) {
          nearMissRef.current = null;
        }
      }}
      onClickCapture={e => {
        // The browser's own click for that tap would press a key twice
        const start = nearMissRef.current;
        if (start && e.nativeEvent.isTrusted && isNear(start, e)) {
          e.stopPropagation();
          nearMissRef.current = null;
        }
      }}
      style={{
        background: theme.modalBackground,
        borderColor: theme.tooltipBorder,
        borderTopWidth: 1,
        bottom: 0,
        display: 'flex',
        gap: 6,
        height: '50dvh',
        maxHeight: 400,
        minHeight: 320,
        left: 0,
        overflow: 'visible',
        position: 'fixed',
        padding: 8,
        paddingBottom: 'calc(20px + env(safe-area-inset-bottom))',
        right: 0,
        transform: isOpenDebounced ? 'translateY(0)' : 'translateY(100%)',
        transitionProperty: 'transform',
        transitionDuration: '100ms',
        // Above sticky table headers and the mobile nav, below modals
        zIndex: 300,
        ...styles.shadowLarge,
      }}
    >
      {header}
      <CalculatorButtons
        style={{ flex: 1 }}
        inputRef={inputRef}
        onEquals={onEquals}
        onClear={onClear}
        onInteractionStart={onInteractionStart}
      />
      <View
        style={{
          display: 'flex',
          flexDirection: 'row',
          flexShrink: 0,
          gap: 6,
        }}
      >
        <NonFocusableButton
          variant="normal"
          onPress={onToggleSign}
          onInteractionStart={onInteractionStart}
        >
          + / -
        </NonFocusableButton>
        <NonFocusableButton
          variant="normal"
          onPress={onReset}
          onInteractionStart={onInteractionStart}
        >
          <Trans>Reset</Trans>
        </NonFocusableButton>
        <NonFocusableButton
          variant="normal"
          onPress={onDismiss}
          data-testid="amount-dismiss"
        >
          <Trans>Dismiss</Trans>
        </NonFocusableButton>
        <NonFocusableButton
          variant="primary"
          onPress={onApply}
          data-testid="amount-apply"
        >
          <Trans>Apply</Trans>
        </NonFocusableButton>
      </View>
    </View>
  );
});

// Keys are 6px apart and 8px from the keypad's edge. Further out, below the
// last row, a tap is not aimed at a key.
const NEAR_MISS_DISTANCE = 12;
const TAP_MOVE_TOLERANCE = 10;

function isNear(
  start: { x: number; y: number },
  point: { clientX: number; clientY: number },
) {
  return (
    Math.hypot(point.clientX - start.x, point.clientY - start.y) <
    TAP_MOVE_TOLERANCE
  );
}

function distanceToKey(key: Element, x: number, y: number) {
  const rect = key.getBoundingClientRect();
  return Math.hypot(
    Math.max(rect.left - x, 0, x - rect.right),
    Math.max(rect.top - y, 0, y - rect.bottom),
  );
}

function findKeyAt(keyboard: HTMLElement, x: number, y: number) {
  return [...keyboard.querySelectorAll('button')].find(
    key => distanceToKey(key, x, y) === 0,
  );
}

function findNearestKey(keyboard: HTMLElement, x: number, y: number) {
  let nearest: HTMLButtonElement | null = null;
  let nearestDistance = NEAR_MISS_DISTANCE;
  for (const key of keyboard.querySelectorAll('button')) {
    const distance = distanceToKey(key, x, y);
    if (!key.disabled && distance <= nearestDistance) {
      nearest = key;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function NonFocusableButton({
  variant,
  onPress,
  onInteractionStart,
  children,
}: {
  variant: 'primary' | 'normal';
  onPress: () => void;
  onInteractionStart?: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      variant={variant}
      style={{
        flex: 1,
        height: styles.mobileMinHeight,
      }}
      onPointerDown={e => {
        e.preventDefault();
        onInteractionStart?.();
        if (e.pointerType === 'touch' && !e.currentTarget.disabled) {
          hapticKeyPress();
        }
      }}
      onPress={onPress}
    >
      {children}
    </Button>
  );
}
