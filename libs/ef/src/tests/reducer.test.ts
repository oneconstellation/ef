import { describe, expect, test } from 'vitest';
import { initialState, reducer } from '../lib/state/reducer';
import * as Actions from '../lib/state/actions';
import { State } from '../lib/common/types';

const setup = (): State =>
  reducer(
    initialState,
    Actions.Setup([
      { name: 'email', value: 'a@b.c', errors: { email: false }, hasError: false },
      { name: 'age', value: 3, disabled: true },
    ])
  );

describe('reducer', () => {
  test('SETUP creates field state with defaults', () => {
    const state = setup();

    expect(state.fields['email']).toEqual({
      name: 'email',
      value: 'a@b.c',
      touched: false,
      pristine: true,
      dirty: false,
      disabled: false,
      hasError: false,
      errors: { email: false },
    });
    expect(state.fields['age'].disabled).toBe(true);
    expect(state.fields['age'].errors).toBeNull();
  });

  test('SETUP replaces previous fields', () => {
    const state = reducer(setup(), Actions.Setup([{ name: 'only', value: '' }]));

    expect(Object.keys(state.fields)).toEqual(['only']);
  });

  test('CHANGE updates only the value of the given field', () => {
    const before = setup();
    const after = reducer(before, Actions.Change({ field: 'email', value: 'x@y.z' }));

    expect(after.fields['email'].value).toBe('x@y.z');
    expect(after.fields['age']).toBe(before.fields['age']);
    expect(before.fields['email'].value).toBe('a@b.c');
  });

  test('TOUCH marks field as touched', () => {
    expect(reducer(setup(), Actions.Touch({ field: 'email' })).fields['email'].touched).toBe(true);
  });

  test('DISABLE / ENABLE toggle disabled', () => {
    const disabled = reducer(setup(), Actions.Disable({ field: 'email' }));
    expect(disabled.fields['email'].disabled).toBe(true);

    const enabled = reducer(disabled, Actions.Enable({ field: 'email' }));
    expect(enabled.fields['email'].disabled).toBe(false);
  });

  test('SET_ERRORS stores errors and derives hasError', () => {
    const withError = reducer(setup(), Actions.SetErrors({ field: 'email', errors: { email: true, required: false } }));
    expect(withError.fields['email'].errors).toEqual({ email: true, required: false });
    expect(withError.fields['email'].hasError).toBe(true);

    const cleared = reducer(withError, Actions.SetErrors({ field: 'email', errors: { email: false } }));
    expect(cleared.fields['email'].hasError).toBe(false);
  });

  test('WATCH stores watch flag', () => {
    expect(reducer(setup(), Actions.SetWatch({ field: 'email', watch: true })).fields['email'].watch).toBe(true);
  });

  test('MAKE_IT_DIRTY / MAKE_IT_PRISTINE are mutually exclusive', () => {
    const dirty = reducer(setup(), Actions.SetDirty({ field: 'email' }));
    expect(dirty.fields['email']).toMatchObject({ dirty: true, pristine: false });

    const pristine = reducer(dirty, Actions.SetPristine({ field: 'email' }));
    expect(pristine.fields['email']).toMatchObject({ dirty: false, pristine: true });
  });

  test('unknown action returns the same state', () => {
    const state = setup();

    expect(reducer(state, { type: 'NOPE', payload: null })).toBe(state);
  });
});
