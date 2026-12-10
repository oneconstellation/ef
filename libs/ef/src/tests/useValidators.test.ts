import { describe, expect, test } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useValidators } from '../lib/hooks/useValidators';
import { email, minLength, required } from '../lib/validators';

describe('useValidators', () => {
  test('validate returns a map of validator name -> hasError', () => {
    const { result } = renderHook(() => useValidators());
    result.current.registerValidator({ login: [required(), email()] });

    expect(result.current.validate('login', '')).toEqual({ required: true, email: false });
    expect(result.current.validate('login', 'nope')).toEqual({ required: false, email: true });
    expect(result.current.validate('login', 'a@b.co')).toEqual({ required: false, email: false });
  });

  test('fields without validators validate to an empty map', () => {
    const { result } = renderHook(() => useValidators());

    expect(result.current.hasValidator('missing')).toBe(false);
    expect(result.current.validate('missing', 'x')).toEqual({});
  });

  test('registering keeps validators of other fields and survives re-render', () => {
    const { result, rerender } = renderHook(() => useValidators());
    result.current.registerValidator({ a: [required()] });
    result.current.registerValidator({ b: [minLength(2)] });
    rerender();

    expect(result.current.hasValidator('a')).toBe(true);
    expect(result.current.hasValidator('b')).toBe(true);
    expect(result.current.validate('b', 'x')).toEqual({ minLength: true });
  });
});
