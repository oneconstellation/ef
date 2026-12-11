import { useRef, useSyncExternalStore } from 'react';
import { FormValues } from '../common/types';
import { FormState } from '../store/createFormStore';
import { shallowEqual } from '../utils/shallowEqual';
import { Form, toControl } from './useForm';

const identity = <T>(value: T) => value;

/**
 * Selects from the form state. The component re-renders only when the selected value changes (compared
 * shallowly), e.g. `useFormState(form, (s) => s.valid)`. Without a selector it gets the whole state.
 */
export function useFormState<V extends FormValues>(form: Form<V>): FormState<V>;
export function useFormState<V extends FormValues, T>(form: Form<V>, selector: (state: FormState<V>) => T): T;
export function useFormState<V extends FormValues, T>(
  form: Form<V>,
  selector: (state: FormState<V>) => T = identity as (state: FormState<V>) => T
): T {
  const control = toControl(form);
  const cache = useRef<{ state: FormState<V>; selector: typeof selector; selected: T } | null>(null);

  const getSnapshot = () => {
    const state = control.store.getState();
    const cached = cache.current;
    if (cached?.state === state && cached.selector === selector) {
      return cached.selected;
    }

    const selected = selector(state);
    if (cached && shallowEqual(cached.selected, selected)) {
      cached.state = state;
      cached.selector = selector;
      return cached.selected;
    }

    cache.current = { state, selector, selected };
    return selected;
  };

  return useSyncExternalStore(control.store.subscribe, getSnapshot, getSnapshot);
}
