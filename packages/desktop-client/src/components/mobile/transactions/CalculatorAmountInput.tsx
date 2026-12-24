import React, {
  memo,
  useCallback,
  useId,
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
  currencyToInteger,
  getNumberFormat,
} from '@actual-app/core/shared/util';
import { css, cx } from '@emotion/css';

import { makeAmountFullStyle } from '#components/budget/util';
import {
  caretAtPoint,
  caretBeforeDigits,
  getInputType,
  useCaretAfterRender,
} from '#hooks/useCaretAfterRender';
import { useFormat } from '#hooks/useFormat';
import { useSyncedPref } from '#hooks/useSyncedPref';

import { CalculatorKeyboard } from './CalculatorKeyboard';

const largeAmountBoxStyle = {
  ...styles.veryLargeText,
  borderBottom: '1px solid',
  borderBottomColor: theme.formInputBorder,
  minWidth: '80px',
  maxWidth: '100%',
};

export const calculatorAmountLargeStyle = {
  border: 0,
  ...largeAmountBoxStyle,
  backgroundColor: 'transparent',
  display: 'block',
  fieldSizing: 'content',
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

// An input inside a box that draws the border, background and color for it
const bareInputStyle = {
  border: 0,
  backgroundColor: 'transparent',
  boxShadow: 'none',
  color: 'inherit',
};

// The sign in front of the amount sits in a box that looks like the input
const prefixedInputClassName = css({
  flex: '0 1 auto',
  fieldSizing: 'content',
  minWidth: 1,
  padding: 0,
  font: 'inherit',
  // The input is as wide as its text. An empty one is as wide as its
  // placeholder, which fills in from the right like the amount does.
  textAlign: 'right',
  outline: 0,
  ...bareInputStyle,
  '::placeholder': { color: theme.pageTextSubdued },
});

const signedInputClassName = css({
  width: '100%',
  flex: 1,
  '&, &[data-focused]': bareInputStyle,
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
  const signId = useId();
  const isSigned = variant === 'signed';
  // The sign is tracked apart from the typed, unsigned amount
  const hasSeparateSign = negate || isSigned;
  // The sign button shows the sign of a signed amount; other amounts with a
  // separate sign show it as text in front of the input
  const hasSignPrefix = negate && !isSigned;
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = props.inputRef ?? internalInputRef;
  const [iosInitialInteraction, setIosInitialInteraction] = useState(
    isIOS ? !(autoFocusIndirect && value === 0) : true,
  );

  const format = useFormat();
  const [hideFraction] = useSyncedPref('hideFraction');
  const autoDecimals =
    String(hideFraction) !== 'true' && format.currency.decimalPlaces !== 0;
  // Thousands are grouped with a space in some number formats, which reads as
  // a gap between two numbers in an expression
  const formatInteger = useCallback(
    (integer: number) => removeSpaces(format.forEdit(integer)),
    [format],
  );
  const formatAmount = useCallback(
    (amount: number) =>
      amount === 0 ? '' : formatInteger(amountToInteger(amount)),
    [formatInteger],
  );
  const setCaret = useCaretAfterRender(inputRef);

  const [liveValue, setLiveValue] = useState(() => value);
  const formatSettled = (amount: number) =>
    formatAmount(hasSeparateSign ? Math.abs(amount) : amount);
  const [expression, setExpression] = useState(() => formatSettled(liveValue));
  const valueIsNegative = () =>
    isNegativeAmount(negate && value === 0 ? -value : value);
  const [isNegative, setIsNegative] = useState(valueIsNegative);
  // The start of the number whose decimals are being typed after the decimal
  // key, instead of filling in from the cents
  const decimalEntryRef = useRef<number | null>(null);
  const revertToValue = () => {
    decimalEntryRef.current = null;
    setLiveValue(value);
    setExpression(formatSettled(value));
    setIsNegative(valueIsNegative());
  };

  const isTapFocusRef = useRef(false);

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

    // A tap puts the caret where it landed; any other focus starts at the end
    if (isTapFocusRef.current) {
      isTapFocusRef.current = false;
    } else {
      setTimeout(() => {
        const input = inputRef.current;
        if (!input) return;
        input.setSelectionRange(input.value.length, input.value.length);
      }, 0);
    }

    setFocused(true);
  }, [inputRef, setFocused]);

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
      evaluate();
      if (value !== liveValue) {
        onChange?.(liveValue);
      }
    }
    onBlur?.(e);
  };

  const onChangeAmount = (amount: number) => {
    decimalEntryRef.current = null;
    setLiveValue(amount);
    setExpression(formatSettled(amount));
  };

  const onChangeExpression = useCallback(
    (
      text: string,
      decimalEntry: number | null = null,
      negative: boolean = isNegative,
    ) => {
      decimalEntryRef.current = decimalEntry;
      setIosInitialInteraction(true);
      setExpression(text);
      const amount = evaluateExpression(text);
      if (amount === null) {
        return;
      }
      setLiveValue(hasSeparateSign && negative ? -amount : amount);
    },
    [
      setExpression,
      setLiveValue,
      setIosInitialInteraction,
      hasSeparateSign,
      isNegative,
    ],
  );

  const setSign = (negative: boolean) => {
    setIsNegative(negative);
    const amount = evaluateExpression(expression);
    if (amount !== null) {
      setLiveValue(negative ? -amount : amount);
    }
  };

  const onTypeExpression = (
    rawText: string,
    caret: number | null,
    inputType: string,
  ) => {
    if (caret === null) {
      onChangeExpression(rawText);
      return;
    }
    const edit = findEdit(expression, rawText, caret);
    // The sign is not part of the expression, so a leading - or + picks the
    // sign instead of negating an amount that is already negative
    if (
      hasSeparateSign &&
      edit.removed === '' &&
      (edit.inserted === '-' || edit.inserted === '+') &&
      expression.slice(0, edit.at).trim() === ''
    ) {
      setCaret(edit.at);
      setSign(edit.inserted === '-');
      return;
    }
    const formatted = autoDecimals
      ? editAmount(
          expression,
          rawText,
          edit,
          inputType,
          decimalEntryRef.current,
        )
      : null;
    if (formatted) {
      setCaret(formatted.caret);
    }
    onChangeExpression(formatted?.text ?? rawText, formatted?.decimalEntry);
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
        ? currencyToInteger(pasted)
        : null;
    // Like a typed one, a leading minus picks the sign of the whole amount
    if (
      hasSeparateSign &&
      amount !== null &&
      pasted.startsWith('-') &&
      from === 0 &&
      to === text.length
    ) {
      const unsigned = formatInteger(Math.abs(amount));
      setIsNegative(true);
      setCaret(unsigned.length);
      onChangeExpression(unsigned, null, true);
      return;
    }
    const inserted = amount === null ? pasted : formatInteger(amount);
    setCaret(from + inserted.length);
    onChangeExpression(text.slice(0, from) + inserted + text.slice(to));
  };

  const valueRef = useRef(value);
  if (value !== valueRef.current) {
    valueRef.current = value;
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
  const amountColorStyle = makeAmountFullStyle(liveValue, {
    positiveColor: theme.numberPositive,
    negativeColor: theme.numberNegative,
    zeroColor: theme.pageTextSubdued,
  });
  const { textAlign, ...boxStyle } = style ?? {};

  const stateAttributes = {
    ...(focused && iosInitialInteraction && { 'data-focused': true }),
    ...(props.disabled && { 'data-disabled': true }),
  };
  // A signed amount's input sits in a box with the sign button, and one with
  // a sign prefix in a box with the sign; both boxes are styled as the input
  let inputClassName = prefixedInputClassName;
  let inputStyle = {};
  if (isSigned) {
    inputClassName = cx(defaultInputClassName, signedInputClassName);
    inputStyle = { outline: 0, ...styles.tnum };
  } else if (!hasSignPrefix) {
    inputClassName = cx(
      variant !== 'large' && defaultInputClassName,
      placeholderClassName,
    );
    inputStyle = {
      ...amountColorStyle,
      ...(variant === 'large'
        ? calculatorAmountLargeStyle
        : calculatorAmountNormalStyle),
      ...style,
    };
  }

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
      onPointerDown={() => {
        isTapFocusRef.current = !focused;
      }}
      onPointerCancel={() => {
        isTapFocusRef.current = false;
      }}
      onClick={e => {
        // iOS only puts the caret at the start or end of a word, which is
        // the whole amount here. Put it at the digit that was tapped.
        const target = e.currentTarget;
        if (isIOS && target.selectionStart === target.selectionEnd) {
          const caret = caretAtPoint(target, e.clientX);
          target.setSelectionRange(caret, caret);
        }
      }}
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
      // The sign in front of the amount is not part of the input's value
      aria-describedby={hasSignPrefix && isNegative ? signId : undefined}
      autoCapitalize="none"
      // Sizes the input to its text where field-sizing is not supported
      size={hasSignPrefix ? (expression || formatInteger(0)).length : undefined}
      className={inputClassName}
      style={{ scrollMarginTop: 100, ...inputStyle }}
      disabled={props.disabled}
      {...stateAttributes}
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
      ) : hasSignPrefix ? (
        <View
          className={variant === 'large' ? undefined : defaultInputClassName}
          style={{
            ...amountColorStyle,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent:
              variant === 'large' || textAlign === 'center'
                ? 'center'
                : textAlign === 'right'
                  ? 'flex-end'
                  : 'flex-start',
            ...(variant === 'large'
              ? largeAmountBoxStyle
              : calculatorAmountNormalStyle),
            ...boxStyle,
          }}
          {...stateAttributes}
          // A tap beside the amount edits it, and does not end an edit. iOS
          // moves focus on the mousedown that follows a tap, whatever was
          // done on pointerdown, so this is handled on mousedown.
          onMouseDown={e => {
            if (e.target !== inputRef.current) {
              e.preventDefault();
              inputRef.current?.focus();
            }
          }}
        >
          {isNegative && (expression !== '' || focused) && (
            <span
              id={signId}
              aria-label={t('Negative amount')}
              data-testid="amount-sign"
            >
              -
            </span>
          )}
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
        onReset={revertToValue}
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

// An expression ending in an operator ("1.00+") totals what comes before
function evaluateExpression(text: string) {
  const complete = text.replace(TRAILING_OPERATORS, '');
  return complete.trim() === '' ? 0 : evalArithmetic(complete);
}

// A number runs up to the nearest operator or parenthesis on either side
const NUMBER_BEFORE = /[^-+*/^()]*$/;
const NUMBER_END = /[-+*/^()]|$/;
const SINGLE_NUMBER = /^-?[^-+*/^()]+$/;
const TRAILING_OPERATORS = /[-+*/^(\s]+$/;
const NUMBER_CHAR = /[^-+*/^() ]/;

// Typed digits fill in from the cents, like the amount input this replaces:
// 1, 2, 3 reads 1.23. A number right after *, / or ^ is left as typed, so
// "* 2" doubles instead of multiplying by 0.02.
function formatNumberAtCaret(text: string, caret: number, inputType: string) {
  const { start, end, isFactor } = findNumber(text, caret, caret);
  if (isFactor) {
    return null;
  }

  const digits = onlyDigits(text.slice(start, end));
  const isZeroed = inputType.startsWith('delete') && Number(digits) === 0;
  // Deleting a number's last digit clears it. Inside an expression it stays
  // 0.00 instead, so the expression still adds up.
  const isLast = text.slice(end).trim() === '';
  const formatted = removeSpaces(
    isZeroed && !isLast
      ? appendDecimals('0')
      : digits === '' || isZeroed
        ? ''
        : appendDecimals(digits),
  );
  const digitsAfterCaret = onlyDigits(text.slice(caret, end)).length;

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

type Edit = { at: number; removed: string; inserted: string };

// What an edit took out and put in. Everything after the caret is untouched,
// which tells apart edits that the text alone leaves open: a 0 typed in
// front of "00" from one typed after it.
function findEdit(before: string, after: string, caret: number): Edit {
  const end = Math.max(before.length - (after.length - caret), 0);
  let at = 0;
  while (at < end && at < caret && before[at] === after[at]) at++;
  return {
    at,
    removed: before.slice(at, end),
    inserted: after.slice(at, caret),
  };
}

// Digits typed at the end of an amount fill in from the cents. The decimal
// key instead turns the digits so far into whole units ("0.12" to "12.00")
// and moves on to the decimals, which are then typed over one by one, as is
// any decimal the caret is put in front of.
function editAmount(
  before: string,
  after: string,
  edit: Edit,
  inputType: string,
  decimalEntry: number | null,
): { text: string; caret: number; decimalEntry?: number | null } | null {
  const { at, removed, inserted } = edit;
  const { decimalSeparator } = getNumberFormat();
  const number = findNumber(before, at, at + removed.length);
  const separator = before
    .slice(number.start, number.end)
    .lastIndexOf(decimalSeparator);
  const separatorAt = separator === -1 ? -1 : number.start + separator;
  const isInDecimals = separatorAt !== -1 && at > separatorAt;
  const isDecimalEntry = decimalEntry === number.start && isInDecimals;
  const replaceAt = (digit: string, caret: number) => ({
    text: before.slice(0, at) + digit + before.slice(at + 1),
    caret,
    decimalEntry: number.start,
  });
  const unchanged = { text: before, caret: at, decimalEntry };
  const formatAsTyped = () =>
    isNumberEdit(after, edit)
      ? formatNumberAtCaret(after, at + inserted.length, inputType)
      : null;
  if (number.isFactor) {
    return formatAsTyped();
  }

  if (removed === '') {
    // An operator ends the amount whose decimals are being typed, and one
    // typed in front of the decimal separator ("1|.00") goes after the amount
    // instead of splitting it
    if (
      (isDecimalEntry || (at === separatorAt && at > number.start)) &&
      inserted !== '' &&
      !NUMBER_CHAR.test(inserted)
    ) {
      return {
        text: before.slice(0, number.end) + inserted + before.slice(number.end),
        caret: number.end + inserted.length,
      };
    }
    if (inserted === decimalSeparator) {
      if (isInDecimals && (at < number.end || isDecimalEntry)) {
        return unchanged;
      }
      const whole =
        onlyDigits(before.slice(number.start, at)).replace(/^0+/, '') || '0';
      const decimals = onlyDigits(before.slice(at, number.end))
        .slice(0, 2)
        .padEnd(2, '0');
      const formatted = removeSpaces(appendDecimals(whole + decimals));
      return {
        text:
          before.slice(0, number.start) + formatted + before.slice(number.end),
        caret: number.start + formatted.lastIndexOf(decimalSeparator) + 1,
        decimalEntry: number.start,
      };
    }
    if (/^\d$/.test(inserted) && isInDecimals) {
      if (at < number.end && /\d/.test(before[at])) {
        return replaceAt(inserted, at + 1);
      }
      if (isDecimalEntry) {
        return unchanged;
      }
    }
  }

  if (inserted === '' && inputType === 'deleteContentBackward') {
    // Backspace steps over the decimal separator, and zeroes a decimal
    if (removed === decimalSeparator && at === separatorAt) {
      return { text: before, caret: at };
    }
    if (
      /^\d$/.test(removed) &&
      isInDecimals &&
      (at + 1 < number.end || isDecimalEntry)
    ) {
      return replaceAt('0', at);
    }
  }

  return formatAsTyped();
}

// Operator and parenthesis edits leave the numbers around them as they are,
// unless deleting an operator joined two amounts into something that isn't a
// number ("1.00+2.00" to "1.002.00"). A valid join ("10+20" to "1020") stays.
function isNumberEdit(after: string, { at, removed, inserted }: Edit) {
  if (NUMBER_CHAR.test(removed + inserted)) {
    return true;
  }
  if (inserted !== '') {
    return false;
  }
  const joined = findNumber(after, at, at);
  const { decimalSeparator } = getNumberFormat();
  return (
    after.slice(joined.start, joined.end).split(decimalSeparator).length > 2
  );
}

function onlyDigits(text: string) {
  return text.replace(/\D/g, '');
}

function removeSpaces(text: string) {
  return text.replace(/\s/g, '');
}

function isNegativeAmount(value: number) {
  return value < 0 || Object.is(value, -0);
}
