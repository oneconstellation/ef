import { FieldErrors, FieldState, FieldType, FormValues, ValidatorFn } from '../common/types';
import { shallowEqual } from '../utils/shallowEqual';

/**
 * Default value of a field. Its type sets the type of the field's value: `''` a string, `0` a number, `false` a
 * boolean, `null` a `FileList | null` (file input). Without one the field is a string, starting as `''`.
 */
export type DefaultValue = string | number | boolean | null;

export type FieldDefinition = [DefaultValue?, ValidatorFn[]?];

export type FieldsDefinition = Record<string, FieldDefinition>;

type Widen<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T extends null
        ? FileList | null
        : string;

/** Type of a field's value, from the type of its default value. */
export type FieldValue<D> = D extends readonly [infer T, ...unknown[]] ? Widen<T> : string;

/** Field values of a form, from its definition: `{ name: [''], age: [0] }` gives `{ name: string; age: number }`. */
export type ValuesOf<D extends FieldsDefinition> = { [K in keyof D & string]: FieldValue<D[K]> };

/** Name of a field of a form with the values `V`. */
export type FieldName<V extends FormValues> = keyof V & string;

export type FieldStates<V extends FormValues> = { [K in FieldName<V>]: FieldState<V[K]> };

export interface FormState<V extends FormValues = FormValues> {
  fields: FieldStates<V>;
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

export type FormListener<V extends FormValues = FormValues> = (state: FormState<V>, prev: FormState<V>) => void;

export interface FormStore<V extends FormValues = FormValues> {
  getState: () => FormState<V>;
  getInitialState: () => FormState<V>;
  getValues: () => V;
  subscribe: (listener: FormListener<V>) => () => void;
  /** Runs `fn` and notifies subscribers once, after it returns. */
  batch: (fn: () => void) => void;
  setValue: <K extends FieldName<V>>(name: K, value: V[K], options?: SetValueOptions) => void;
  touch: (name: FieldName<V>) => void;
  enable: (name: FieldName<V>) => void;
  disable: (name: FieldName<V>) => void;
  setDirty: (name: FieldName<V>) => void;
  setPristine: (name: FieldName<V>) => void;
  reset: () => void;
}

export const runValidators = (validators: ValidatorFn[] | undefined, value: FieldType): FieldErrors =>
  Object.fromEntries(
    (validators ?? []).map((validate) => {
      const { name, hasError } = validate(value);
      return [name, hasError];
    })
  );

export const hasAnyError = (errors: FieldErrors | null) => Object.values(errors ?? {}).some(Boolean);

const withMeta = <V extends FormValues>(fields: FieldStates<V>): FormState<V> => {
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
export const createFormStore = <D extends FieldsDefinition>(definition: D): FormStore<ValuesOf<D>> =>
  createStore<ValuesOf<D>>(definition);

const createStore = <V extends FormValues>(definition: FieldsDefinition): FormStore<V> => {
  type K = FieldName<V>;
  type Fields = FieldStates<V>;

  const names = Object.keys(definition) as K[];
  const validators = Object.fromEntries(names.map((name) => [name, definition[name][1]])) as Record<
    K,
    ValidatorFn[] | undefined
  >;

  const createField = (name: K): FieldState => {
    const [value = ''] = definition[name];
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

  const initialState = withMeta<V>(
    Object.fromEntries(names.map((name) => [name, createField(name)])) as unknown as Fields
  );

  let state = initialState;
  let batchDepth = 0;
  let batchStart: FormState<V> | null = null;
  const listeners = new Set<FormListener<V>>();

  const notify = (next: FormState<V>, prev: FormState<V>) => {
    listeners.forEach((listener) => listener(next, prev));
  };

  const setState = (next: FormState<V>) => {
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
    const field: FieldState | undefined = state.fields[name];
    if (!field) {
      return;
    }

    const next = patchField(field, patch(field));
    if (next !== field) {
      setState(withMeta<V>({ ...state.fields, [name]: next }));
    }
  };

  return {
    getState: () => state,
    getInitialState: () => initialState,
    getValues: () => Object.fromEntries(names.map((name) => [name, state.fields[name].value])) as unknown as V,

    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    batch: (fn) => {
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

    setValue: (name, value, { dirty = true } = {}) =>
      updateField(name, (field) => {
        const errors = runValidators(validators[name], value);

        return {
          value,
          errors: shallowEqual(errors, field.errors) ? field.errors : errors,
          hasError: hasAnyError(errors),
          ...(dirty ? { dirty: true, pristine: false } : {}),
        };
      }),

    touch: (name) => updateField(name, () => ({ touched: true })),
    enable: (name) => updateField(name, () => ({ disabled: false })),
    disable: (name) => updateField(name, () => ({ disabled: true })),
    setDirty: (name) => updateField(name, () => ({ dirty: true, pristine: false })),
    setPristine: (name) => updateField(name, () => ({ dirty: false, pristine: true })),

    reset: () => setState(initialState),
  };
};
