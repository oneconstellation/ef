import React, { memo } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Form, useForm } from '../lib/hooks/useForm';
import { useField } from '../lib/hooks/useField';
import { useFormState } from '../lib/hooks/useFormState';
import { runValidators } from '../lib/store/createFormStore';
import { email, minLength, required } from '../lib/validators';

type Values = { login: string; password: string };

const counter = () => {
  const renders: Record<string, number> = {};
  return {
    renders,
    hit: (name: string) => {
      renders[name] = (renders[name] ?? 0) + 1;
    },
  };
};

describe('useForm – render tracking', () => {
  test('typing in uncontrolled fields does not re-render the form', async () => {
    const { renders, hit } = counter();
    const Login = () => {
      hit('form');
      const f = useForm({ login: ['', [required()]], password: [''] });
      return (
        <form {...f.form}>
          <input aria-label="login" {...f.field('login')} />
          <input aria-label="password" {...f.field('password')} />
        </form>
      );
    };
    const user = userEvent.setup();
    render(<Login />);

    await user.type(screen.getByLabelText('login'), 'abc');
    await user.type(screen.getByLabelText('password'), 'abc');

    expect(renders['form']).toBe(1);
  });

  test('re-renders only for watched fields that were read', async () => {
    const { renders, hit } = counter();
    const Search = () => {
      hit('form');
      const f = useForm({ query: [''], other: [''] });
      return (
        <form {...f.form}>
          <input aria-label="query" {...f.field('query', { watch: true })} />
          <input aria-label="other" {...f.field('other')} />
        </form>
      );
    };
    const user = userEvent.setup();
    render(<Search />);

    await user.type(screen.getByLabelText('other'), 'abc');
    expect(renders['form']).toBe(1);

    await user.type(screen.getByLabelText('query'), 'ab');
    expect(renders['form']).toBe(3);
    expect(screen.getByLabelText('query')).toHaveValue('ab');
  });

  test('get(name) subscribes only to the properties read', async () => {
    const { renders, hit } = counter();
    const Login = () => {
      hit('form');
      const f = useForm({ login: ['', [email()]] });
      return (
        <form {...f.form}>
          <input aria-label="login" {...f.field('login')} />
          {f.get('login').errors?.['email'] && <span>invalid email</span>}
          <button type="submit">submit</button>
        </form>
      );
    };
    const user = userEvent.setup();
    render(<Login />);

    await user.type(screen.getByLabelText('login'), 'abc');
    await user.tab();
    expect(renders['form']).toBe(1);

    await user.click(screen.getByText('submit'));
    expect(screen.getByText('invalid email')).toBeInTheDocument();
    expect(renders['form']).toBe(2);
  });

  test('values re-renders on any value change', async () => {
    const { renders, hit } = counter();
    const Choices = () => {
      hit('form');
      const f = useForm({ a: [false], b: [false] });
      return (
        <>
          <input aria-label="a" {...f.checkbox('a')} />
          <input aria-label="b" {...f.checkbox('b')} />
          <output data-testid="values">{JSON.stringify(f.values)}</output>
        </>
      );
    };
    const user = userEvent.setup();
    render(<Choices />);

    await user.click(screen.getByLabelText('b'));

    expect(renders['form']).toBe(2);
    expect(screen.getByTestId('values')).toHaveTextContent('{"a":false,"b":true}');
  });

  test('each form instance has its own store', () => {
    const first = renderHook(() => useForm({ a: ['1'] }));
    const second = renderHook(() => useForm({ a: ['2'] }));

    act(() => first.result.current.setValue('a', 'x'));

    expect(first.result.current.value('a')).toBe('x');
    expect(second.result.current.value('a')).toBe('2');
  });
});

describe('useField', () => {
  const Field = memo(({ form, name, hit }: { form: Form<Values>; name: keyof Values; hit: (name: string) => void }) => {
    hit(name);
    const field = useField(form, name);
    return (
      <>
        <input aria-label={name} {...field.props} />
        {field.touched && field.hasError && <span>{name} invalid</span>}
      </>
    );
  });

  const setup = () => {
    const { renders, hit } = counter();
    const onSubmit = vi.fn();
    const Login = () => {
      hit('form');
      const f = useForm({ login: ['', [required(), email()]], password: ['', [minLength(3)]] }, { onSubmit });
      return (
        <form {...f.form}>
          <Field form={f} name="login" hit={hit} />
          <Field form={f} name="password" hit={hit} />
          <button type="submit">submit</button>
        </form>
      );
    };
    render(<Login />);
    return { renders, onSubmit, user: userEvent.setup() };
  };

  test('re-renders only the field that changed', async () => {
    const { renders, user } = setup();

    await user.type(screen.getByLabelText('login'), 'abc');

    expect(screen.getByLabelText('login')).toHaveValue('abc');
    expect(renders).toEqual({ form: 1, login: 4, password: 1 });
  });

  test('shows errors after blur and submits values', async () => {
    const { onSubmit, user } = setup();

    await user.type(screen.getByLabelText('login'), 'abc');
    await user.tab();
    expect(screen.getByText('login invalid')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('login'));
    await user.type(screen.getByLabelText('login'), 'a@b.co');
    await user.type(screen.getByLabelText('password'), 'secret');
    await user.click(screen.getByText('submit'));

    expect(screen.queryByText('login invalid')).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ login: 'a@b.co', password: 'secret' });
  });

  test('throws for an unknown field', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Broken = () => {
      const f = useForm({ a: [''] });
      useField(f, 'b' as 'a');
      return null;
    };

    expect(() => render(<Broken />)).toThrow('useField: unknown field "b"');
    vi.restoreAllMocks();
  });
});

describe('useFormState', () => {
  test('re-renders only when the selected value changes', async () => {
    const { renders, hit } = counter();
    const Status = memo(({ form }: { form: Form<{ name: string }> }) => {
      hit('status');
      const valid = useFormState(form, (state) => state.valid);
      return <span>{valid ? 'valid' : 'invalid'}</span>;
    });
    const Name = () => {
      const f = useForm({ name: ['', [minLength(2)]] });
      return (
        <>
          <input aria-label="name" {...f.field('name', { watch: true })} />
          <Status form={f.control} />
        </>
      );
    };
    const user = userEvent.setup();
    render(<Name />);
    const status = () => renders['status'];

    expect(screen.getByText('invalid')).toBeInTheDocument();

    await user.type(screen.getByLabelText('name'), 'abc');

    // The parent re-renders on every keystroke; Status only when `valid` flips.
    expect(screen.getByText('valid')).toBeInTheDocument();
    expect(status()).toBe(2);
  });

  test('without a selector returns the whole state', () => {
    const { result } = renderHook(() => {
      const f = useForm({ a: ['x'] });
      return useFormState(f);
    });

    expect(result.current).toMatchObject({ valid: true, dirty: false, fields: { a: { value: 'x' } } });
  });
});

describe('useForm – imperative API', () => {
  const setup = () => {
    let api!: ReturnType<typeof useForm<{ login: [string, ReturnType<typeof email>[]]; remember: [boolean] }>>;
    const Login = () => {
      api = useForm({ login: ['', [email()]], remember: [false] });
      return (
        <form {...api.form}>
          <input aria-label="login" {...api.field('login')} />
          <input aria-label="remember" {...api.checkbox('remember')} />
          <span data-testid="err">{String(api.get('login').hasError)}</span>
        </form>
      );
    };
    render(<Login />);
    return { api: () => api, user: userEvent.setup() };
  };

  test('getValue / getValues read uncontrolled fields from the DOM and validate', async () => {
    const { api, user } = setup();
    await user.type(screen.getByLabelText('login'), 'abc');

    let values: unknown;
    act(() => {
      expect(api().getValue('login')).toBe('abc');
      values = api().getValues();
    });

    expect(values).toEqual({ login: 'abc', remember: false });
    expect(screen.getByTestId('err')).toHaveTextContent('true');
  });

  test('setValue writes uncontrolled fields to the DOM', () => {
    const { api } = setup();

    act(() => api().setValue('login', 'a@b.co'));
    expect(screen.getByLabelText('login')).toHaveValue('a@b.co');

    act(() => api().setValue('remember', true));
    expect(screen.getByLabelText('remember')).toBeChecked();
  });

  test('validate syncs the DOM and returns validity', async () => {
    const { api, user } = setup();
    await user.type(screen.getByLabelText('login'), 'abc');

    let valid: boolean | undefined;
    act(() => {
      valid = api().validate();
    });

    expect(valid).toBe(false);
    expect(screen.getByTestId('err')).toHaveTextContent('true');
  });

  test('reset restores initial values in state and in the DOM', async () => {
    const { api, user } = setup();
    await user.type(screen.getByLabelText('login'), 'abc');
    await user.click(screen.getByLabelText('remember'));
    act(() => api().validate());

    act(() => api().reset());

    expect(screen.getByLabelText('login')).toHaveValue('');
    expect(screen.getByLabelText('remember')).not.toBeChecked();
    expect(screen.getByTestId('err')).toHaveTextContent('false');
    expect(api().all.dirty).toBe(false);
  });

  test('subscribe is called on changes', () => {
    const { api } = setup();
    const listener = vi.fn();
    const unsubscribe = api().subscribe(listener);

    act(() => api().setValue('remember', true));
    unsubscribe();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].fields.remember.value).toBe(true);
  });
});

describe('runValidators', () => {
  test('returns a map of validator name -> hasError', () => {
    expect(runValidators([required(), email()], '')).toEqual({ required: true, email: false });
    expect(runValidators([required(), email()], 'nope')).toEqual({ required: false, email: true });
    expect(runValidators(undefined, 'x')).toEqual({});
  });
});
