import { describe, expect, test, vi } from 'vitest';
import { createFormStore } from '../lib/store/createFormStore';
import { email, minLength, required } from '../lib/validators';
import { shallowEqual } from '../lib/utils/shallowEqual';

const setup = () =>
  createFormStore({
    email: ['a@b.c', [required(), email()]],
    password: ['', [minLength(3)]],
    age: [3],
  });

describe('createFormStore', () => {
  test('creates field state with defaults and initial errors', () => {
    const store = setup();
    const { fields } = store.getState();

    expect(fields.email).toEqual({
      name: 'email',
      value: 'a@b.c',
      touched: false,
      pristine: true,
      dirty: false,
      disabled: false,
      hasError: false,
      errors: { required: false, email: false },
    });
    expect(fields.password).toMatchObject({ value: '', hasError: true, errors: { minLength: true } });
    expect(fields.age.errors).toEqual({});
  });

  test('missing initial value becomes an empty string', () => {
    expect(createFormStore({ x: [] }).getState().fields.x.value).toBe('');
  });

  test('derives form meta', () => {
    const store = setup();
    expect(store.getState()).toMatchObject({ valid: false, dirty: false, touched: false });

    store.setValue('password', 'secret');
    store.touch('age');
    expect(store.getState()).toMatchObject({ valid: true, dirty: true, touched: true });
  });

  test('setValue revalidates, marks dirty and keeps other fields', () => {
    const store = setup();
    const before = store.getState();

    store.setValue('email', 'nope');
    const after = store.getState();

    expect(after.fields.email).toMatchObject({
      value: 'nope',
      hasError: true,
      errors: { required: false, email: true },
      dirty: true,
      pristine: false,
    });
    expect(after.fields.password).toBe(before.fields.password);
    expect(before.fields.email.value).toBe('a@b.c');
  });

  test('setValue with dirty: false leaves dirty flags alone', () => {
    const store = setup();
    store.setValue('email', 'x@y.z', { dirty: false });

    expect(store.getState().fields.email).toMatchObject({ value: 'x@y.z', dirty: false, pristine: true });
  });

  test('keeps the errors object when errors did not change', () => {
    const store = setup();
    const { errors } = store.getState().fields.email;

    store.setValue('email', 'x@y.z');

    expect(store.getState().fields.email.errors).toBe(errors);
  });

  test('touch / enable / disable / setDirty / setPristine', () => {
    const store = setup();

    store.touch('email');
    store.disable('email');
    expect(store.getState().fields.email).toMatchObject({ touched: true, disabled: true });

    store.enable('email');
    expect(store.getState().fields.email.disabled).toBe(false);

    store.setDirty('email');
    expect(store.getState().fields.email).toMatchObject({ dirty: true, pristine: false });

    store.setPristine('email');
    expect(store.getState().fields.email).toMatchObject({ dirty: false, pristine: true });
  });

  test('a no-op update keeps the state and does not notify', () => {
    const store = setup();
    const listener = vi.fn();
    store.touch('email');
    const state = store.getState();
    store.subscribe(listener);

    store.touch('email');
    store.setValue('email', 'a@b.c', { dirty: false });

    expect(store.getState()).toBe(state);
    expect(listener).not.toHaveBeenCalled();
  });

  test('ignores unknown fields', () => {
    const store = setup();
    const state = store.getState();

    store.setValue('nope' as 'email', 'x');

    expect(store.getState()).toBe(state);
  });

  test('subscribe gets next and previous state, and can unsubscribe', () => {
    const store = setup();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const prev = store.getState();

    store.touch('email');
    expect(listener).toHaveBeenCalledExactlyOnceWith(store.getState(), prev);

    unsubscribe();
    store.touch('age');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test('batch notifies once with the state from before the batch', () => {
    const store = setup();
    const listener = vi.fn();
    store.subscribe(listener);
    const prev = store.getState();

    store.batch(() => {
      store.setValue('email', 'x@y.z');
      store.setValue('password', 'secret');
      store.batch(() => store.touch('age'));
    });

    expect(listener).toHaveBeenCalledExactlyOnceWith(store.getState(), prev);
  });

  test('getValues returns current values', () => {
    const store = setup();
    store.setValue('age', 4);

    expect(store.getValues()).toEqual({ email: 'a@b.c', password: '', age: 4 });
  });

  test('reset restores the initial state', () => {
    const store = setup();
    store.setValue('email', 'x');
    store.touch('email');

    store.reset();

    expect(store.getState()).toBe(store.getInitialState());
  });
});

describe('shallowEqual', () => {
  test.each([
    [1, 1, true],
    [NaN, NaN, true],
    [{ a: 1 }, { a: 1 }, true],
    [[1, 2], [1, 2], true],
    [{ a: 1 }, { a: 1, b: 2 }, false],
    [{ a: {} }, { a: {} }, false],
    [{ a: 1 }, null, false],
    ['a', 'b', false],
  ])('%j vs %j -> %s', (a, b, expected) => {
    expect(shallowEqual(a, b)).toBe(expected);
  });
});
