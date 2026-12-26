import { evalArithmetic } from './arithmetic';
import { setNumberFormat } from './util';

describe('arithmetic', () => {
  test('handles negative numbers', () => {
    expect(evalArithmetic('-4')).toBe(-4);
    expect(evalArithmetic('10 + -4')).toBe(6);
  });

  test('handles simple addition', () => {
    expect(evalArithmetic('10 + 10')).toEqual(20);
    expect(evalArithmetic('1.5 + 1.5')).toEqual(3);
    expect(evalArithmetic('(12 + 3) + (10)')).toEqual(25);
    expect(evalArithmetic('10 + 20 + 30 + 40')).toEqual(100);
  });

  test('handles simple subtraction', () => {
    expect(evalArithmetic('10 - 10')).toEqual(0);
    expect(evalArithmetic('4.5 - 1.5')).toEqual(3);
    expect(evalArithmetic('(12 - 3) - (10)')).toEqual(-1);
    expect(evalArithmetic('10 - 20 - 30 - 40')).toEqual(-80);
  });

  test('handles multiplication', () => {
    expect(evalArithmetic('10 * 10')).toEqual(100);
    expect(evalArithmetic('1.5 * 1.5')).toEqual(2.25);
    expect(evalArithmetic('10 * 20 * 30 * 40')).toEqual(240000);
  });

  test('handles division', () => {
    expect(evalArithmetic('10 / 10')).toEqual(1);
    expect(evalArithmetic('1.5 / .5')).toEqual(3);
    expect(evalArithmetic('2400 / 2 / 5')).toEqual(240);
  });

  test.each(['1/0', '-1/0', '0/0', '2^1024', '(-1)^.5'])(
    'returns the default for a non-finite result from %s',
    expression => {
      expect(evalArithmetic(expression)).toBeNull();
      expect(evalArithmetic(expression, 42)).toBe(42);
      expect(evalArithmetic(expression, 0)).toBe(0);
    },
  );

  test('keeps valid arithmetic results instead of the default', () => {
    expect(evalArithmetic('12/2', 42)).toBe(6);
    expect(evalArithmetic('-12/2', 42)).toBe(-6);
    expect(evalArithmetic('0/2', 42)).toBe(0);
  });

  test('handles order of operations', () => {
    expect(evalArithmetic('(5 + 3) * 10')).toEqual(80);
    expect(evalArithmetic('5 + 3 * 10')).toEqual(35);
    expect(evalArithmetic('20^3 - 5 * (10 / 2)')).toEqual(7975);
  });

  test('handles exponent as right-associative', () => {
    expect(evalArithmetic('2^3^2')).toEqual(512);
  });

  test('handles same-precedence operators left-to-right', () => {
    expect(evalArithmetic('24 / 3 * 2')).toEqual(16);
    expect(evalArithmetic('24 * 3 / 2')).toEqual(36);
    expect(evalArithmetic('10 - 2 + 1')).toEqual(9);
    expect(evalArithmetic('10 + 2 - 1')).toEqual(11);
  });

  test('accepts a leading equals sign like a spreadsheet', () => {
    expect(evalArithmetic('=50+25')).toBe(75);
    expect(evalArithmetic(' = 50 + 25')).toBe(75);
    // Some fields add the sign in front of what was typed
    expect(evalArithmetic('-=50')).toBe(-50);
    expect(evalArithmetic('-=50+25')).toBe(-75);
    expect(evalArithmetic('-=0+25')).toBe(-25);
    expect(evalArithmetic('-=')).toBeNull();
    expect(evalArithmetic('=')).toBeNull();
  });

  test('negates an expression in parentheses', () => {
    expect(evalArithmetic('-(10+5)')).toBe(-15);
    expect(evalArithmetic('20*-(2+1)')).toBe(-60);
    expect(evalArithmetic('20--(5)')).toBe(25);
    expect(evalArithmetic('-(-(5))')).toBe(5);
    expect(evalArithmetic('-(10+5')).toBeNull();
  });

  test('accepts a minus in front of another minus', () => {
    // Some fields add the sign in front of what was typed
    expect(evalArithmetic('--50')).toBe(50);
    expect(evalArithmetic('--(10+5)')).toBe(15);
    expect(evalArithmetic('-=-(10+5)')).toBe(15);
    expect(evalArithmetic('--')).toBeNull();
  });

  test('accepts typographic operators', () => {
    expect(evalArithmetic('3\u00D715')).toBe(45);
    expect(evalArithmetic('30\u00F72')).toBe(15);
    expect(evalArithmetic('50\u221220')).toBe(30);
    expect(evalArithmetic('\u221250')).toBe(-50);
  });

  test('respects current number format', () => {
    expect(evalArithmetic('1,222.45')).toEqual(1222.45);

    setNumberFormat({ format: 'space-comma', hideFraction: false });
    expect(evalArithmetic('1\u202F222,45')).toEqual(1222.45);

    setNumberFormat({ format: 'apostrophe-dot', hideFraction: false });
    expect(evalArithmetic(`1\u2019222.45`)).toEqual(1222.45);
  });

  test('ignores leftover characters', () => {
    expect(evalArithmetic('1+2)')).toBe(3);
    expect(evalArithmetic('1+2)foo')).toBe(3);
    expect(evalArithmetic('(1+2)x')).toBe(3);
    expect(evalArithmetic('10+20 trailing')).toBe(30);
    expect(evalArithmetic('1+2(3')).toBe(3);
  });

  test('handles apostrophe-dot format with keyboard apostrophe (U+0027)', () => {
    setNumberFormat({ format: 'apostrophe-dot', hideFraction: false });

    // Test with keyboard apostrophe (U+0027) - what users type
    const keyboardApostrophe = '12\u0027345.67';
    expect(keyboardApostrophe.charCodeAt(2)).toBe(0x0027); // Verify it's U+0027
    expect(evalArithmetic(keyboardApostrophe)).toBe(12345.67);

    // More test cases with keyboard apostrophe
    expect(evalArithmetic('1\u0027234.56')).toBe(1234.56);
    expect(evalArithmetic('1\u0027000.33')).toBe(1000.33);
    expect(evalArithmetic('100\u0027000.99')).toBe(100000.99);
    expect(evalArithmetic('1\u0027000\u0027000.50')).toBe(1000000.5);
  });

  test('handles apostrophe-dot format with typographic apostrophe (U+2019)', () => {
    setNumberFormat({ format: 'apostrophe-dot', hideFraction: false });

    // Test with right single quotation mark (U+2019) - what Intl.NumberFormat outputs
    const intlApostrophe = '12\u2019345.67';
    expect(intlApostrophe.charCodeAt(2)).toBe(0x2019); // Verify it's U+2019
    expect(evalArithmetic(intlApostrophe)).toBe(12345.67);

    // More test cases with typographic apostrophe
    expect(evalArithmetic('1\u2019234.56')).toBe(1234.56);
    expect(evalArithmetic('1\u2019000.33')).toBe(1000.33);
  });

  test('handles apostrophe-dot format in arithmetic expressions', () => {
    setNumberFormat({ format: 'apostrophe-dot', hideFraction: false });

    // Test arithmetic operations with keyboard apostrophe
    expect(evalArithmetic('1\u0027000 + 2\u0027000')).toBe(3000);
    expect(evalArithmetic('10\u0027000 - 2\u0027500')).toBe(7500);
    expect(evalArithmetic('1\u0027000 * 2')).toBe(2000);
    expect(evalArithmetic('4\u0027000 / 2')).toBe(2000);

    // Test arithmetic operations with typographic apostrophe
    expect(evalArithmetic('1\u2019000 + 2\u2019000')).toBe(3000);
    expect(evalArithmetic('10\u2019000 - 2\u2019500')).toBe(7500);
  });
});
