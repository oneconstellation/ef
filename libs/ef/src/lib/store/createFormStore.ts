import { FieldErrors, FieldState, FieldType, ValidatorFn } from '../common/types';
import { shallowEqual } from '../utils/shallowEqual';

export type FieldDefinition = [(string | boolean | number)?, ValidatorFn[]?];

export type FieldsDefinition = Record<string, FieldDefinition>;

export interface FormState<K extends string = string> {
  fields: Record<K, FieldState>;
  /** No field has an error. */
  valid: boolean;
  /** At least one field is dirty. */
  dirty: boolean;
  /** At least one field is touched. */
  touched: boolean;
}

export interface SetValueOptions {
  /** Mark the field dirty. Default `true`. */
  dirty?: boolean;
}

export type FormListener<K extends string = string> = (state: FormState<K>, prev: FormState<K>) => void;

export type FormStore<K extends string = string> = ReturnType<typeof createFormStore<K>>;

export const runValidators = (validators: ValidatorFn[] | undefined, value: FieldType): FieldErrors =>
  Object.fromEntries(
    (validators ?? []).map((validate) => {
      const { name, hasError } = validate(value);
      return [name, hasError];
    })
  );

export const hasAnyError = (errors: FieldErrors | null) => Object.values(errors ?? {}).some(Boolean);

const withMeta = <K extends string>(fields: Record<K, FieldState>): FormState<K> => {
  const list = Object.values<FieldState>(fields);

  return {
    fields,
    valid: !list.some((field) => field.hasError),
    dirty: list.some((field) => field.dirty),
    touched: list.some((field) => field.touched),
  };
};

/** Returns `field` itself when the patch changes nothing, so unchanged fields keep their identity. */
const patchField = (field: FieldState, patch: Partial<FieldState>): FieldState => {
  const changed = (Object.keys(patch) as (keyof FieldState)[]).some((key) => !Object.is(field[key], patch[key]));
  return changed ? { ...field, ...patch } : field;
};

/**
 * Framework-agnostic form state. Every field state is immutable, and a field whose state did not change keeps its
 * identity, so subscribers can compare by reference. Errors always match the field's current value.
 */
export const createFormStore = <K extends string>(definition: Record<K, FieldDefinition>) => {
  const names = Object.keys(definition) as K[];
  const validators = Object.fromEntries(names.map((name) => [name, definition[name][1]])) as Record<
    K,
    ValidatorFn[] | undefined
  >;

  const createField = (name: K): FieldState => {
    const value = definition[name][0] ?? '';
    const errors = runValidators(validators[name], value);

    return {
      name,
      value,
      touched: false,
      pristine: true,
      dirty: false,
      disabled: false,
      hasError: hasAnyError(errors),
      errors,
    };
  };

  const initialState = withMeta(
    Object.fromEntries(names.map((name) => [name, createField(name)])) as Record<K, FieldState>
  );

  let state = initialState;
  let batchDepth = 0;
  let batchStart: FormState<K> | null = null;
  const listeners = new Set<FormListener<K>>();

  const notify = (next: FormState<K>, prev: FormState<K>) => {
    listeners.forEach((listener) => listener(next, prev));
  };

  const setState = (next: FormState<K>) => {
    if (next === state) {
      return;
    }

    const prev = state;
    state = next;

    if (batchDepth > 0) {
      batchStart ??= prev;
      return;
    }

    notify(next, prev);
  };

  const updateField = (name: K, patch: (field: FieldState) => Partial<FieldState>) => {
    const field = state.fields[name];
    if (!field) {
      return;
    }

    const next = patchField(field, patch(field));
    if (next !== field) {
      setState(withMeta({ ...state.fields, [name]: next }));
    }
  };

  return {
    getState: () => state,
    getInitialState: () => initialState,
    getValues: () => Object.fromEntries(names.map((name) => [name, state.fields[name].value])) as Record<K, FieldType>,

    subscribe: (listener: FormListener<K>) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Runs `fn` and notifies subscribers once, after it returns. */
    batch: (fn: () => void) => {
      batchDepth++;
      try {
        fn();
      } finally {
        batchDepth--;
        if (batchDepth === 0 && batchStart) {
          const prev = batchStart;
          batchStart = null;
          if (prev !== state) {
            notify(state, prev);
          }
        }
      }
    },

    setValue: (name: K, value: FieldType, { dirty = true }: SetValueOptions = {}) =>
      updateField(name, (field) => {
        const errors = runValidators(validators[name], value);

        return {
          value,
          errors: shallowEqual(errors, field.errors) ? field.errors : errors,
          hasError: hasAnyError(errors),
          ...(dirty ? { dirty: true, pristine: false } : {}),
        };
      }),

    touch: (name: K) => updateField(name, () => ({ touched: true })),
    enable: (name: K) => updateField(name, () => ({ disabled: false })),
    disable: (name: K) => updateField(name, () => ({ disabled: true })),
    setDirty: (name: K) => updateField(name, () => ({ dirty: true, pristine: false })),
    setPristine: (name: K) => updateField(name, () => ({ dirty: false, pristine: true })),

    reset: () => setState(initialState),
  };
};
