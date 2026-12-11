import { useRef, useSyncExternalStore } from 'react';
import { FormState } from '../store/createFormStore';
import { shallowEqual } from '../utils/shallowEqual';
import { Form, toControl } from './useForm';

const identity = <T>(value: T) => value;

/**
 * Selects from the form state. The component re-renders only when the selected value changes (compared
 * shallowly), e.g. `useFormState(form, (s) => s.valid)`. Without a selector it gets the whole state.
 */
export function useFormState<K extends string>(form: Form<K>): FormState<K>;
export function useFormState<K extends string, T>(form: Form<K>, selector: (state: FormState<K>) => T): T;
export function useFormState<K extends string, T>(
  form: Form<K>,
  selector: (state: FormState<K>) => T = identity as (state: FormState<K>) => T
): T {
  const control = toControl(form);
  const cache = useRef<{ state: FormState<K>; selector: typeof selector; selected: T } | null>(null);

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
