import { useCallback, useEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';

import { Button } from '@actual-app/components/button';
import type { CSSProperties } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { getNumberFormat } from '@actual-app/core/shared/util';
import { css } from '@emotion/css';

import { hapticKeyPress } from '#util/haptics';

// Keys are 6px apart. A key's hit area reaches halfway into the gaps around
// it, so a tap between two keys presses the nearer one.
export const keyHitAreaClassName = css({
  position: 'relative',
  overflow: 'visible',
  '&::after': { content: '""', position: 'absolute', inset: -3 },
});

export function CalculatorButtons({
  inputRef,
  style,
  onInteractionStart,
  ...props
}: {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly onClear: () => void;
  readonly onEquals: () => void;
  readonly onInteractionStart?: () => void;
  readonly style?: CSSProperties;
}) {
  const { decimalSeparator } = getNumberFormat();

  const focusInput = () => {
    inputRef.current?.focus({ preventScroll: true });
  };

  const getSelection = () => {
    const input = inputRef.current;
    const currentExpression = input?.value ?? '';
    const start = input?.selectionStart ?? currentExpression.length;
    const end = input?.selectionEnd ?? start;

    return { currentExpression, start, end };
  };

  const updateExpression = (
    nextExpression: string,
    caretPosition: number,
    inputType: 'insertText' | 'deleteContentBackward',
  ) => {
    const input = inputRef.current;

    if (!input) {
      return;
    }

    // Focus first, so the owner's focus handler runs before the edit. The
    // caret is placed before the input event, so the owner can see where the
    // edit happened if it reformats the value.
    focusInput();
    setNativeInputValue(input, nextExpression, caretPosition, inputType);
  };

  const insertExpression = (value: string) => {
    const { currentExpression, start, end } = getSelection();

    updateExpression(
      currentExpression.slice(0, start) + value + currentExpression.slice(end),
      start + value.length,
      'insertText',
    );
  };

  const backspace = () => {
    const { currentExpression, start, end } = getSelection();
    const from = start === end ? Math.max(start - 1, 0) : start;

    updateExpression(
      currentExpression.slice(0, from) + currentExpression.slice(end),
      from,
      'deleteContentBackward',
    );
  };

  return (
    <View style={{ ...style, gap: 12 }}>
      <View
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gridTemplateRows: 'repeat(5, 1fr)',
          gap: 6,
          height: '100%',
        }}
      >
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            focusInput();
            props.onClear();
          }}
        >
          AC
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('(');
          }}
        >
          (
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression(')');
          }}
        >
          )
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('/');
          }}
        >
          {'\u00F7'}
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('7');
          }}
        >
          7
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('8');
          }}
        >
          8
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('9');
          }}
        >
          9
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('*');
          }}
        >
          {'\u00D7'}
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('4');
          }}
        >
          4
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('5');
          }}
        >
          5
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('6');
          }}
        >
          6
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('-');
          }}
        >
          -
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('1');
          }}
        >
          1
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('2');
          }}
        >
          2
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('3');
          }}
        >
          3
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('+');
          }}
        >
          +
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          repeatOnHold
          onPress={() => {
            backspace();
          }}
        >
          {'\u232B'}
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression('0');
          }}
        >
          0
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            insertExpression(decimalSeparator);
          }}
        >
          {decimalSeparator}
        </CalculatorButton>
        <CalculatorButton
          onInteractionStart={onInteractionStart}
          onPress={() => {
            focusInput();
            props.onEquals();
          }}
        >
          =
        </CalculatorButton>
      </View>
    </View>
  );
}

function CalculatorButton({
  onPress,
  onInteractionStart,
  children,
  size = 20,
  repeatOnHold = false,
}: {
  onPress: () => void;
  onInteractionStart?: () => void;
  children: ReactNode;
  size?: number;
  repeatOnHold?: boolean;
}) {
  const repeatTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasRepeated = useRef(false);

  const stopRepeating = useCallback(() => {
    if (repeatTimer.current !== null) {
      clearTimeout(repeatTimer.current);
      repeatTimer.current = null;
    }
  }, []);

  useEffect(() => {
    if (!repeatOnHold) {
      return;
    }
    window.addEventListener('blur', stopRepeating);
    return () => {
      stopRepeating();
      window.removeEventListener('blur', stopRepeating);
    };
  }, [repeatOnHold, stopRepeating]);

  return (
    <Button
      variant="normal"
      // Every key here can be typed into the input, so Tab skips them
      excludeFromTabOrder
      className={keyHitAreaClassName}
      onPointerDown={e => {
        e.preventDefault();
        onInteractionStart?.();
        if (e.pointerType === 'touch' && !e.currentTarget.disabled) {
          hapticKeyPress();
        }
      }}
      onPressStart={e => {
        stopRepeating();
        hasRepeated.current = false;
        if (
          !repeatOnHold ||
          e.pointerType === 'keyboard' ||
          e.pointerType === 'virtual'
        ) {
          return;
        }

        const repeat = () => {
          hasRepeated.current = true;
          onPress();
          repeatTimer.current = setTimeout(repeat, 100);
        };
        repeatTimer.current = setTimeout(repeat, 400);
      }}
      onPressEnd={stopRepeating}
      onPress={() => {
        if (!hasRepeated.current) {
          onPress();
        }
      }}
      onContextMenu={repeatOnHold ? e => e.preventDefault() : undefined}
      style={{
        background: theme.pillBackground,
        border: 0,
        color: theme.pillText,
        fontSize: size,
        fontWeight: 600,
        touchAction: 'manipulation',
      }}
    >
      {children}
    </Button>
  );
}

function setNativeInputValue(
  input: HTMLInputElement,
  value: string,
  caretPosition: number,
  inputType: string,
) {
  // Use the native setter so React-controlled inputs receive the change.
  // oxlint-disable-next-line typescript-eslint/unbound-method
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;

  nativeSetter?.call(input, value);
  input.setSelectionRange(caretPosition, caretPosition);
  input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }));
}
