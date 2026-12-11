import { describe, expect, test } from 'vitest';
import type { ChangeEvent } from 'react';
import { elementFieldValue, pickValue, readElementValue, writeElementValue } from '../lib/utils/pickValue';
import { isEmpty, isString } from '../lib/utils/isUtils';
import { createValidator } from '../lib/utils/createValidator';

const changeEventFor = (input: HTMLInputElement) => ({ target: input }) as ChangeEvent<HTMLInputElement>;

const input = (attrs: Record<string, unknown>): HTMLInputElement => {
  const el = document.createElement('input');
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, String(value)));
  if ('checked' in attrs) el.checked = Boolean(attrs['checked']);
  if ('value' in attrs) el.value = String(attrs['value']);
  return el;
};

describe('pickValue', () => {
  test('returns the raw value for text inputs', () => {
    expect(pickValue(changeEventFor(input({ type: 'text', value: 'abc' })))).toEqual({ value: 'abc' });
  });

  test('returns valueAsNumber for number inputs', () => {
    expect(pickValue(changeEventFor(input({ type: 'number', value: '42' })))).toEqual({ value: 42 });
  });

  test('returns NaN for empty number inputs', () => {
    expect(pickValue(changeEventFor(input({ type: 'number', value: '' }))).value).toBeNaN();
  });

  test('returns checked state for checkboxes', () => {
    expect(pickValue(changeEventFor(input({ type: 'checkbox', checked: true })))).toEqual({ value: true });
    expect(pickValue(changeEventFor(input({ type: 'checkbox', checked: false })))).toEqual({ value: false });
  });

  test('returns string value and Date for date inputs', () => {
    const { value, asDate } = pickValue(changeEventFor(input({ type: 'date', value: '2024-05-17' })));

    expect(value).toBe('2024-05-17');
    // jsdom returns a Date from its own realm, so check behaviour instead of instanceof.
    expect(asDate?.toISOString()).toBe('2024-05-17T00:00:00.000Z');
  });

  test('returns files for file inputs', () => {
    const el = input({ type: 'file' });
    const result = pickValue(changeEventFor(el));

    expect(result).toHaveProperty('files');
    expect(result.files).toBe(el.files);
  });
});

describe('element values', () => {
  test('reads textarea and select values as strings', () => {
    const area = document.createElement('textarea');
    area.value = 'hello';

    expect(readElementValue(area)).toEqual({ value: 'hello' });
  });

  test('elementFieldValue returns files for file inputs, value otherwise', () => {
    const file = input({ type: 'file' });

    expect(elementFieldValue(input({ type: 'number', value: '7' }))).toBe(7);
    expect(elementFieldValue(input({ type: 'checkbox', checked: true }))).toBe(true);
    expect(elementFieldValue(file)).toBe(file.files);
  });

  test('writeElementValue sets value or checked', () => {
    const text = input({ type: 'text' });
    const box = input({ type: 'checkbox' });

    writeElementValue(text, 'abc');
    writeElementValue(box, true);

    expect(text.value).toBe('abc');
    expect(box.checked).toBe(true);
  });
});

describe('isUtils', () => {
  test.each([
    ['', true],
    [null, true],
    [undefined, true],
    [[], true],
    [0, true],
    [false, true],
    ['a', false],
    [['a'], false],
    [1, false],
  ])('isEmpty(%j) -> %s', (value, expected) => {
    expect(isEmpty(value)).toBe(expected);
  });

  test('isString', () => {
    expect(isString('a')).toBe(true);
    expect(isString(1)).toBe(false);
    expect(isString(null)).toBe(false);
  });
});

describe('createValidator', () => {
  test('creates a named validator that receives the argument', () => {
    const divisibleBy = createValidator<number>('divisibleBy', (value, arg) => Number(value) % arg === 0);

    expect(divisibleBy(3)(9)).toEqual({ name: 'divisibleBy', hasError: false });
    expect(divisibleBy(3)(10)).toEqual({ name: 'divisibleBy', hasError: true });
  });

  test('works without an argument', () => {
    const notFoo = createValidator('notFoo', (value) => value !== 'foo');

    expect(notFoo()('foo').hasError).toBe(true);
    expect(notFoo()('bar').hasError).toBe(false);
  });
});
