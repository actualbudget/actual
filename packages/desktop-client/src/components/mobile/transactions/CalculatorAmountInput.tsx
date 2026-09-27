import React, {
  memo,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type {
  ClipboardEvent,
  CSSProperties,
  FocusEvent,
  ReactNode,
  RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgAdd, SvgSubtract } from '@actual-app/components/icons/v1';
import {
  baseInputStyle,
  defaultInputClassName,
} from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { evalArithmetic } from '@actual-app/core/shared/arithmetic';
import { isIOS } from '@actual-app/core/shared/platform';
import {
  amountToInteger,
  appendDecimals,
  currencyToAmount,
  getNumberFormat,
  integerToAmount,
  MAX_SAFE_NUMBER,
} from '@actual-app/core/shared/util';
import { css, cx } from '@emotion/css';

import { makeAmountFullStyle } from '#components/budget/util';
import { useAmountPrecision } from '#hooks/useAmountPrecision';
import {
  caretBeforeDigits,
  getInputType,
  useCaretAfterRender,
} from '#hooks/useCaretAfterRender';
import { useFormat } from '#hooks/useFormat';
import { useSyncedPref } from '#hooks/useSyncedPref';

import { CalculatorKeyboard } from './CalculatorKeyboard';

export const calculatorAmountLargeStyle = {
  ...styles.veryLargeText,
  backgroundColor: 'transparent',
  border: 0,
  borderBottom: '1px solid',
  borderBottomColor: theme.formInputBorder,
  display: 'block',
  fieldSizing: 'content',
  minWidth: '80px',
  maxWidth: '100%',
  outline: 0,
  padding: 0,
  textAlign: 'center',
};

export const calculatorAmountNormalStyle = {
  boxShadow: 'none',
  fontSize: 14,
  outline: 0,
  height: styles.mobileMinHeight,
};

export type CalculatorAmountInputProps = {
  id?: string;
  value: number;
  /**
   * `signed` looks like the regular form amount field: a +/- button in front
   * of the unsigned amount, in the standard input colors.
   */
  variant?: 'normal' | 'large' | 'signed';
  negate?: boolean;
  style?: CSSProperties;
  inputRef?: RefObject<HTMLInputElement | null>;
  keyboardHeader?: ReactNode;
  /** Called with the amount being applied, even if it did not change */
  onEnter?: (value: number) => void;
  onChange?: (value: number) => void;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
  /**
   * For amounts that are saved as soon as they change: only Apply (or Enter)
   * keeps an edit, leaving the field any other way throws it away. Only the
   * calculator has an Apply, so the regular amount input ignores this.
   */
  discardOnBlur?: boolean;
  autoFocus?: boolean;
  autoFocusDelay?: number;
  autoFocusIndirect?: boolean;
  disabled?: boolean;
};

const placeholderClassName = css({
  '&[data-focused]::placeholder': {
    color: 'transparent',
  },
  '::placeholder': { color: theme.pageTextSubdued },
});

const signedInputClassName = css({
  width: '100%',
  flex: 1,
  '&, &[data-focused]': {
    border: 0,
    backgroundColor: 'transparent',
    boxShadow: 'none',
    color: 'inherit',
  },
});

export const CalculatorAmountInput = memo(function CalculatorAmountInput({
  value,
  style,
  onChange,
  onFocus,
  onBlur,
  discardOnBlur = false,
  negate = false,
  autoFocus = false,
  autoFocusDelay,
  autoFocusIndirect = false,
  onEnter,
  variant = 'normal',
  keyboardHeader,
  ...props
}: CalculatorAmountInputProps) {
  const { t } = useTranslation();
  const isSigned = variant === 'signed';
  // The sign is tracked apart from the typed, unsigned amount
  const hasSeparateSign = negate || isSigned;
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = props.inputRef ?? internalInputRef;
  const [iosInitialInteraction, setIosInitialInteraction] = useState(
    isIOS ? !(autoFocusIndirect && value === 0) : true,
  );

  const precision = useAmountPrecision();
  const [encoding] = useSyncedPref('amountEncoding');
  // Budgets without a recorded encoding show the currency's decimals
  const format = useFormat(encoding ? precision : undefined);
  const displayPrecision = encoding ? precision : format.currency.decimalPlaces;
  const [hideFraction] = useSyncedPref('hideFraction');
  const autoDecimals =
    String(hideFraction) !== 'true' && displayPrecision !== 0;
  // Thousands are grouped with a space in some number formats, which reads as
  // a gap between two numbers in an expression
  const formatInteger = useCallback(
    (integer: number) => removeSpaces(format.forEdit(integer)),
    [format],
  );
  const formatAmount = useCallback(
    (amount: number) =>
      amount === 0 ? '' : formatInteger(amountToInteger(amount, precision)),
    [formatInteger, precision],
  );
  const setCaret = useCaretAfterRender(inputRef);

  const [liveValue, setLiveValue] = useState(() => value);
  const formatSettled = (amount: number) =>
    formatAmount(isSigned ? Math.abs(amount) : amount);
  const [expression, setExpression] = useState(() => formatSettled(liveValue));
  const valueIsNegative = () =>
    isNegativeAmount(negate && value === 0 ? -value : value);
  const [isNegative, setIsNegative] = useState(valueIsNegative);
  const revertToValue = () => {
    setLiveValue(value);
    setExpression(formatSettled(value));
    setIsNegative(valueIsNegative());
  };

  const blurRef = useRef<HTMLDivElement>(null);
  const keyboardRef = useRef<HTMLDivElement>(null);
  const signedFieldRef = useRef<HTMLDivElement>(null);
  // Keyboard focus can move between the input and the open keypad's actions
  // without ending the edit
  const isInKeyboard = (target: Element | null) =>
    !!keyboardRef.current?.contains(target);
  const [focused, setFocused] = useState(false);
  const isKeepingFocusRef = useRef(false);
  const isApplyingRef = useRef(false);
  const keepFocusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const keepFocus = useCallback(() => {
    isKeepingFocusRef.current = true;
    if (keepFocusTimeoutRef.current) {
      clearTimeout(keepFocusTimeoutRef.current);
    }
    keepFocusTimeoutRef.current = setTimeout(() => {
      inputRef.current?.focus();
      isKeepingFocusRef.current = false;
    }, 200);
  }, [inputRef]);
  const stopKeepFocus = useCallback(() => {
    isKeepingFocusRef.current = false;
    if (keepFocusTimeoutRef.current) {
      clearTimeout(keepFocusTimeoutRef.current);
    }
  }, []);

  const onInputFocus = useCallback(() => {
    if (isKeepingFocusRef.current) {
      return;
    }

    if (hasSeparateSign && isNegative) {
      setExpression(formatAmount(-value));
    }
    setTimeout(() => {
      const input = inputRef.current;
      if (!input) return;
      input.setSelectionRange(input.value.length, input.value.length);
    }, 0);

    setFocused(true);
  }, [
    inputRef,
    setExpression,
    hasSeparateSign,
    isNegative,
    value,
    setFocused,
    formatAmount,
  ]);

  // An expression can cancel out the chosen sign ("10-15" on a negative). A
  // zero has no sign of its own, so it keeps the chosen one
  const followAmountSign = () => {
    if (hasSeparateSign && liveValue !== 0) {
      setIsNegative(liveValue < 0);
    }
  };

  // The edit ends once focus has left both the input and the keypad
  const onEditBlur = (e: FocusEvent<HTMLElement>) => {
    if (e.relatedTarget === inputRef.current || isInKeyboard(e.relatedTarget)) {
      return;
    }
    if (isKeepingFocusRef.current) {
      // The sign button is part of the input
      if (
        e.relatedTarget === null ||
        signedFieldRef.current?.contains(e.relatedTarget)
      ) {
        inputRef.current?.focus();
        return;
      }
      // Focus moved to another control (a form's submit button): end the
      // edit, so that control acts on the amount shown
      stopKeepFocus();
    }

    setFocused(false);
    if (discardOnBlur && !isApplyingRef.current) {
      revertToValue();
    } else {
      const amount = integerToAmount(
        amountToInteger(liveValue, precision),
        precision,
      );
      setLiveValue(amount);
      setExpression(formatSettled(amount));
      followAmountSign();
      if (value !== amount) {
        onChange?.(amount);
      }
    }
    onBlur?.(e);
  };

  const onChangeAmount = useCallback(
    (amount: number) => {
      setLiveValue(amount);
      setExpression(formatAmount(hasSeparateSign ? Math.abs(amount) : amount));
    },
    [setExpression, setLiveValue, hasSeparateSign, formatAmount],
  );

  const onChangeExpression = useCallback(
    (text: string) => {
      setIosInitialInteraction(true);
      setExpression(text);
      // An expression ending in an operator ("1.00+") totals what comes before
      const complete = text.replace(TRAILING_OPERATORS, '');
      const amount = complete.trim() === '' ? 0 : evalArithmetic(complete);
      if (amount === null) {
        return;
      }
      const integer = amountToInteger(amount, precision);
      if (
        !Number.isSafeInteger(integer) ||
        Math.abs(integer) > MAX_SAFE_NUMBER
      ) {
        setLiveValue(value);
        return;
      }
      setLiveValue(hasSeparateSign && isNegative ? -amount : amount);
    },
    [
      setExpression,
      setLiveValue,
      setIosInitialInteraction,
      hasSeparateSign,
      isNegative,
      precision,
      value,
    ],
  );

  const onTypeExpression = (
    rawText: string,
    caret: number | null,
    inputType: string,
  ) => {
    const edit =
      autoDecimals && caret !== null && isNumberEdit(expression, rawText)
        ? formatNumberAtCaret(rawText, caret, inputType, displayPrecision)
        : null;
    if (edit) {
      setCaret(edit.caret);
    }
    onChangeExpression(edit?.text ?? rawText);
  };

  // Pasting over a whole amount enters that amount ("12.5" reads 12.50).
  // Anywhere else, including a factor, the pasted text goes in as it is.
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const input = e.currentTarget;
    const text = input.value;
    const from = input.selectionStart ?? text.length;
    const to = input.selectionEnd ?? from;
    const pasted = e.clipboardData.getData('text').trim();
    const number = findNumber(text, from, to);
    const amount =
      number.start === from &&
      number.end === to &&
      !number.isFactor &&
      SINGLE_NUMBER.test(pasted)
        ? currencyToAmount(pasted, getNumberFormat().thousandsSeparator)
        : null;
    const inserted =
      amount === null
        ? pasted
        : formatInteger(amountToInteger(amount, precision));
    setCaret(from + inserted.length);
    onChangeExpression(text.slice(0, from) + inserted + text.slice(to));
  };

  const valueRef = useRef(value);
  const precisionRef = useRef(precision);
  if (value !== valueRef.current || precision !== precisionRef.current) {
    valueRef.current = value;
    precisionRef.current = precision;
    revertToValue();
  }

  const toggleSign = () => {
    const newAmount = -liveValue;
    // An expression can leave the amount's sign differing from the chosen
    // one, so follow the amount; a zero has only the chosen sign to go by
    setIsNegative(newAmount === 0 ? !isNegative : newAmount < 0);
    onChangeAmount(newAmount);
  };

  const evaluate = () => {
    onChangeAmount(liveValue);
    followAmountSign();
  };

  const apply = () => {
    stopKeepFocus();
    // Moving focus away ends the edit, which saves the amount
    isApplyingRef.current = true;
    blurRef.current?.focus();
    isApplyingRef.current = false;
    onEnter?.(liveValue);
  };

  useLayoutEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [inputRef, autoFocus]);

  const SignIcon = isNegative ? SvgSubtract : SvgAdd;

  const input = (
    <input
      ref={inputRef}
      id={props.id}
      data-testid="amount-input"
      type="text"
      value={expression}
      placeholder={formatInteger(0)}
      onChange={e =>
        onTypeExpression(
          e.target.value,
          e.target.selectionEnd,
          getInputType(e.nativeEvent),
        )
      }
      onPaste={onPaste}
      onKeyDown={e => {
        // Leave keys that confirm an IME composition to the IME (Safari
        // reports them with keyCode 229 instead of isComposing)
        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
          return;
        }
        // Leave shortcuts such as Ctrl+= (zoom) to the browser. Shift stays
        // allowed: some layouts need it to type =
        if (e.ctrlKey || e.metaKey || e.altKey) {
          return;
        }
        // Hardware Enter and = do what the keypad's Apply and = buttons do
        if (e.key === 'Enter') {
          e.preventDefault();
          apply();
        } else if (e.key === '=') {
          e.preventDefault();
          evaluate();
        }
      }}
      onFocus={e => {
        if (isInKeyboard(e.relatedTarget)) {
          return;
        }
        onInputFocus();
        onFocus?.(e);
      }}
      onBlur={onEditBlur}
      inputMode="none"
      autoCapitalize="none"
      className={cx(
        variant !== 'large' && defaultInputClassName,
        isSigned ? signedInputClassName : placeholderClassName,
      )}
      style={
        isSigned
          ? { scrollMarginTop: 100, outline: 0, ...styles.tnum }
          : {
              ...makeAmountFullStyle(liveValue, {
                positiveColor: theme.numberPositive,
                negativeColor: theme.numberNegative,
                zeroColor: theme.pageTextSubdued,
              }),
              scrollMarginTop: 100,
              ...(variant === 'large'
                ? calculatorAmountLargeStyle
                : calculatorAmountNormalStyle),
              ...style,
            }
      }
      disabled={props.disabled}
      {...{
        ...(focused &&
          iosInitialInteraction && {
            'data-focused': true,
          }),
        ...(props.disabled && {
          'data-disabled': true,
        }),
      }}
    />
  );

  return (
    <>
      <div ref={blurRef} tabIndex={-1} />
      {isSigned ? (
        <View
          innerRef={signedFieldRef}
          style={{
            ...baseInputStyle,
            padding: 0,
            flexDirection: 'row',
            alignItems: 'stretch',
            ...(focused && {
              boxShadow: '0 0 0 1px ' + theme.formInputShadowSelected,
            }),
            ...style,
          }}
        >
          <Button
            variant="bare"
            isDisabled={props.disabled}
            aria-label={isNegative ? t('Make positive') : t('Make negative')}
            style={{ padding: '0 7px' }}
            onPointerDown={e => {
              // Keep the calculator open while the sign is switched
              e.preventDefault();
              if (focused) {
                keepFocus();
              }
            }}
            onPress={() => {
              toggleSign();
              if (!focused) {
                onChange?.(-liveValue);
              }
            }}
          >
            <SignIcon style={{ width: 8, height: 8, color: 'inherit' }} />
          </Button>
          {input}
        </View>
      ) : (
        input
      )}

      <CalculatorKeyboard
        keyboardRef={keyboardRef}
        inputRef={inputRef}
        header={keyboardHeader}
        isOpen={focused}
        initialTransitionDelay={autoFocusDelay}
        onInteractionStart={keepFocus}
        onEquals={evaluate}
        onClear={() => {
          onChangeExpression('');
        }}
        onToggleSign={toggleSign}
        onReset={() => {
          onChangeAmount(value);
          setIsNegative(valueIsNegative());
        }}
        onDismiss={() => {
          stopKeepFocus();
          revertToValue();
          setTimeout(() => {
            blurRef.current?.focus();
          }, 0);
        }}
        onApply={apply}
        onBlur={onEditBlur}
      />
    </>
  );
});

// A number runs up to the nearest operator or parenthesis on either side
const NUMBER_BEFORE = /[^-+*/^()]*$/;
const NUMBER_END = /[-+*/^()]|$/;
const SINGLE_NUMBER = /^-?[^-+*/^()]+$/;
const TRAILING_OPERATORS = /[-+*/^(\s]+$/;
const NUMBER_CHAR = /[^-+*/^() ]/;

// Typed digits fill in from the cents, like the amount input this replaces:
// 1, 2, 3 reads 1.23. A number right after *, / or ^ is left as typed, so
// "* 2" doubles instead of multiplying by 0.02.
function formatNumberAtCaret(
  text: string,
  caret: number,
  inputType: string,
  decimalPlaces: number,
) {
  const { start, end, isFactor } = findNumber(text, caret, caret);
  if (isFactor) {
    return null;
  }

  const digits = text.slice(start, end).replace(/\D/g, '');
  const isZeroed = inputType.startsWith('delete') && Number(digits) === 0;
  // Deleting a number's last digit clears it. Inside an expression it stays
  // 0.00 instead, so the expression still adds up.
  const isLast = text.slice(end).trim() === '';
  const formatted = removeSpaces(
    isZeroed && !isLast
      ? appendDecimals('0', false, decimalPlaces)
      : digits === '' || isZeroed
        ? ''
        : appendDecimals(digits, false, decimalPlaces),
  );
  const digitsAfterCaret = text.slice(caret, end).replace(/\D/g, '').length;

  return {
    text: text.slice(0, start) + formatted + text.slice(end),
    caret: start + caretBeforeDigits(formatted, digitsAfterCaret, inputType),
  };
}

function findNumber(text: string, from: number, to: number) {
  const start = text.slice(0, from).search(NUMBER_BEFORE);
  return {
    start,
    end: to + text.slice(to).search(NUMBER_END),
    // A minus right after *, / or ^ is the operand's sign, not a subtraction
    isFactor: /[*/^]\s*-?\s*$/.test(text.slice(0, start)),
  };
}

// Operator and parenthesis edits leave the numbers around them as they are,
// unless deleting an operator joined two amounts into something that isn't a
// number ("1.00+2.00" to "1.002.00"). A valid join ("10+20" to "1020") stays.
function isNumberEdit(before: string, after: string) {
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end++;
  }
  const removed = before.slice(start, before.length - end);
  const inserted = after.slice(start, after.length - end);
  if (NUMBER_CHAR.test(removed + inserted)) {
    return true;
  }
  if (inserted !== '') {
    return false;
  }
  const joined = findNumber(after, start, start);
  const { decimalSeparator } = getNumberFormat();
  return (
    after.slice(joined.start, joined.end).split(decimalSeparator).length > 2
  );
}

function removeSpaces(text: string) {
  return text.replace(/\s/g, '');
}

function isNegativeAmount(value: number) {
  return value < 0 || Object.is(value, -0);
}
