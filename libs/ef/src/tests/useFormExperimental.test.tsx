import React from 'react';
import { describe, expect, test } from 'vitest';
import { render, renderHook, screen, act } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useFormExperimental } from '../lib/hooks/useFormExperimental';

const Form = () => {
  const f = useFormExperimental({ name: ['Ada'], remember: [false] });

  return (
    <>
      <input aria-label="name" {...(f.field('name') as React.InputHTMLAttributes<HTMLInputElement>)} />
      <input aria-label="remember" {...f.checkbox('remember')} />
      <button onClick={() => f.get('name').disable()}>disable</button>
      <button onClick={() => f.get('name').enable()}>enable</button>
      <output data-testid="values">{JSON.stringify(f.values)}</output>
    </>
  );
};

const values = () => JSON.parse(screen.getByTestId('values').textContent ?? '{}');

describe('useFormExperimental', () => {
  test('exposes initial values', () => {
    const { result } = renderHook(() => useFormExperimental({ a: ['x'], b: [1], c: [true] }));

    expect(result.current.values).toEqual({ a: 'x', b: 1, c: true });
    expect(result.current.value('a')).toBe('x');
  });

  test('controlled text field updates the store', async () => {
    const user = userEvent.setup();
    render(<Form />);
    const input = screen.getByLabelText('name');

    await user.clear(input);
    await user.type(input, 'Grace');

    expect(input).toHaveValue('Grace');
    expect(values().name).toBe('Grace');
  });

  test('checkbox toggles a boolean', async () => {
    const user = userEvent.setup();
    render(<Form />);

    await user.click(screen.getByLabelText('remember'));
    expect(values().remember).toBe(true);
  });

  test('disable / enable', async () => {
    const user = userEvent.setup();
    render(<Form />);

    await user.click(screen.getByText('disable'));
    expect(screen.getByLabelText('name')).toBeDisabled();
    await user.click(screen.getByText('enable'));
    expect(screen.getByLabelText('name')).toBeEnabled();
  });

  test('marks field as touched on focus', async () => {
    const { result } = renderHook(() => useFormExperimental({ a: [''] }));

    act(() => {
      result.current.field('a').onFocus({ target: { name: 'a' } } as React.FocusEvent<HTMLInputElement>);
    });

    expect(result.current.get('a').touched).toBe(true);
  });

  test('each hook instance has its own store', () => {
    const first = renderHook(() => useFormExperimental({ a: ['1'] }));
    const second = renderHook(() => useFormExperimental({ a: ['2'] }));

    expect(first.result.current.value('a')).toBe('1');
    expect(second.result.current.value('a')).toBe('2');
  });
});
