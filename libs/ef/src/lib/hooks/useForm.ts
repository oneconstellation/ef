import { ChangeEvent, FocusEvent, FormEvent, createRef, useSyncExternalStore } from 'react';
import { FieldsOfType, FieldState, FormValues } from '../common/types';
import {
  createFormStore,
  FieldName,
  FieldsDefinition,
  FormState,
  FormStore,
  SetValueOptions,
  ValuesOf,
} from '../store/createFormStore';
import { elementFieldValue, pickValue, ValueElement, writeElementValue } from '../utils/pickValue';
import { useConst } from './useConst';

export interface FieldOptions {
  /** Keep the value in form state on every change (controlled input). Default: the value lives in the DOM. */
  watch?: boolean;
}

export interface Options<V extends FormValues = FormValues> {
  onSubmit?: (values: V) => void;
}

/** Value types `field()` binds: they map onto the `value` of an input, select or textarea. */
export type InputValue = string | number;

interface BaseFieldProps<N extends string> {
  name: N;
  disabled: boolean;
  onChange: (event: ChangeEvent<ValueElement>) => void;
  onBlur: (event: FocusEvent<ValueElement>) => void;
}

/** `field(name, { watch: true })`: the value is kept in form state. */
export interface ControlledFieldProps<
  N extends string = string,
  T extends InputValue = InputValue,
> extends BaseFieldProps<N> {
  value: T;
}

/** `field(name)`: the DOM keeps the value; form state gets it on submit or `getValue`. */
export interface UncontrolledFieldProps<
  N extends string = string,
  T extends InputValue = InputValue,
> extends BaseFieldProps<N> {
  defaultValue: T;
}

type TrackedKeys = Set<keyof FieldState> | 'all';

/**
 * Stable part of a form: the store, DOM event handlers, the imperative API and the bookkeeping of which parts of
 * the state the component that owns the form reads while rendering.
 */
const createFormControl = <V extends FormValues>(store: FormStore<V>) => {
  type K = FieldName<V>;

  const formRef = createRef<HTMLFormElement>();
  /** Fields registered with `field()` without `watch`: their current value lives in the DOM. */
  const uncontrolled = new Set<K>();

  let trackAll = false;
  let tracked = new Map<K, TrackedKeys>();
  let snapshot = store.getState();

  const track = (name: K, key?: keyof FieldState) => {
    const keys = tracked.get(name);
    if (keys === 'all') {
      return;
    }
    if (!key) {
      tracked.set(name, 'all');
      return;
    }
    tracked.set(name, (keys ?? new Set()).add(key));
  };

  const fieldChanged = (prev: FormState<V>, next: FormState<V>, name: K, keys: TrackedKeys) => {
    const before: FieldState | undefined = prev.fields[name];
    const after: FieldState | undefined = next.fields[name];
    if (before === after) {
      return false;
    }
    return keys === 'all' || [...keys].some((key) => !Object.is(before?.[key], after?.[key]));
  };

  /**
   * Snapshot for `useSyncExternalStore`: changes only when something read in the last render changed, so the
   * owning component re-renders only for that.
   */
  const getSnapshot = () => {
    const next = store.getState();
    if (next === snapshot) {
      return snapshot;
    }

    const changed = trackAll || [...tracked].some(([name, keys]) => fieldChanged(snapshot, next, name, keys));
    if (changed) {
      snapshot = next;
    }
    return snapshot;
  };

  const element = (name: K): ValueElement | null => {
    const item = formRef.current?.elements.namedItem(name);
    return item instanceof HTMLInputElement || item instanceof HTMLTextAreaElement || item instanceof HTMLSelectElement
      ? item
      : null;
  };

  /** Copies the DOM value of an uncontrolled field into the store (and so validates it). */
  const syncField = (name: K) => {
    const el = uncontrolled.has(name) ? element(name) : null;
    if (el) {
      store.setValue(name, elementFieldValue(el) as V[K], { dirty: false });
    }
  };

  const syncAll = () => store.batch(() => uncontrolled.forEach(syncField));

  const setValue = <N extends K>(name: N, value: V[N], options?: SetValueOptions) => {
    const el = uncontrolled.has(name) ? element(name) : null;
    if (el) {
      writeElementValue(el, value);
    }
    store.setValue(name, value, options);
  };

  return {
    store,
    formRef,

    beginRender: () => {
      trackAll = false;
      tracked = new Map();
    },
    track,
    trackEverything: () => {
      trackAll = true;
    },
    getSnapshot,

    register: (name: K, watch: boolean) => {
      if (watch) {
        uncontrolled.delete(name);
      } else {
        uncontrolled.add(name);
      }
    },

    onChange: (event: ChangeEvent<ValueElement>) => {
      const { value, files } = pickValue(event as ChangeEvent<HTMLInputElement>);
      store.setValue(event.target.name as K, (files ?? value) as V[K]);
    },
    onUncontrolledChange: (event: ChangeEvent<ValueElement>) => store.setDirty(event.target.name as K),
    onBlur: (event: FocusEvent<ValueElement>) => store.touch(event.target.name as K),

    /** Current value; for an uncontrolled field it is read from the DOM and validated first. */
    getValue: <N extends K>(name: N): V[N] => {
      syncField(name);
      return (store.getState().fields[name] as FieldState<V[N]> | undefined)?.value as V[N];
    },
    /** Current values; uncontrolled fields are read from the DOM and validated first. */
    getValues: () => {
      syncAll();
      return store.getValues();
    },
    setValue,
    /** Validates every field with its current value and tells whether the form is valid. */
    validate: () => {
      syncAll();
      return store.getState().valid;
    },
    reset: () => {
      const { fields } = store.getInitialState();
      uncontrolled.forEach((name) => {
        const el = element(name);
        if (el) {
          writeElementValue(el, fields[name].value);
        }
      });
      store.reset();
    },
    subscribe: store.subscribe,
    enable: store.enable,
    disable: store.disable,
    touch: store.touch,
  };
};

export type FormControl<V extends FormValues = FormValues> = ReturnType<typeof createFormControl<V>>;

/**
 * Form hook. The component re-renders only when a part of the state it read during its last render changes:
 * an uncontrolled `field()` re-renders it only on `disabled`, `get(name).errors` only on that field's errors, and
 * `values` / `all` on any change. Read state in child components with `useField` / `useFormState` to keep updates
 * local to them.
 */
export const useForm = <D extends FieldsDefinition>(fields: D, options?: Options<ValuesOf<D>>) => {
  type V = ValuesOf<D>;
  type K = FieldName<V>;

  const control = useConst(() => createFormControl<V>(createFormStore(fields)));
  useSyncExternalStore(control.store.subscribe, control.getSnapshot, control.getSnapshot);
  control.beginRender();

  const { store, track } = control;
  const read = <N extends K, P extends keyof FieldState>(name: N, key: P): FieldState<V[N]>[P] => {
    track(name, key);
    // Unknown names (untyped callers) read as `undefined`, as before.
    return (store.getState().fields[name] as FieldState<V[N]> | undefined)?.[key] as FieldState<V[N]>[P];
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (control.validate()) {
      options?.onSubmit?.(store.getValues());
    }
  };

  function field<N extends FieldsOfType<V, InputValue>>(
    name: N,
    options: FieldOptions & { watch: true }
  ): ControlledFieldProps<N, V[N] & InputValue>;
  function field<N extends FieldsOfType<V, InputValue>>(
    name: N,
    options?: FieldOptions & { watch?: false }
  ): UncontrolledFieldProps<N, V[N] & InputValue>;
  function field<N extends FieldsOfType<V, InputValue>>(
    name: N,
    options?: FieldOptions
  ): ControlledFieldProps<N, V[N] & InputValue> | UncontrolledFieldProps<N, V[N] & InputValue>;
  function field<N extends FieldsOfType<V, InputValue>>(name: N, fieldOptions?: FieldOptions) {
    const watch = Boolean(fieldOptions?.watch);
    control.register(name, watch);

    const props = {
      name,
      onBlur: control.onBlur,
      disabled: read(name, 'disabled'),
    };

    return watch
      ? { ...props, onChange: control.onChange, value: read(name, 'value') }
      : {
          ...props,
          // The initial value: the DOM keeps the current one, and `reset()` restores this one.
          defaultValue: (store.getInitialState().fields[name] as FieldState<V[N]> | undefined)?.value,
          onChange: control.onUncontrolledChange,
        };
  }

  return {
    control,

    /** Whole form state. Reading it re-renders on every change. */
    get all(): FormState<V> {
      control.trackEverything();
      return store.getState();
    },

    /** Values held in form state (uncontrolled fields: as of the last submit or read). */
    get values(): V {
      (Object.keys(store.getState().fields) as K[]).forEach((name) => track(name, 'value'));
      return store.getValues();
    },

    form: {
      onSubmit,
      ref: control.formRef,
    },

    /** Props for an input, select or textarea of a string or number field. */
    field,

    /** Props for a file input; the field holds the `FileList` (define it with `null`). */
    file: <N extends FieldsOfType<V, FileList | null>>(name: N) => ({
      type: 'file' as const,
      name,
      onBlur: control.onBlur,
      disabled: read(name, 'disabled'),
      onChange: control.onChange,
    }),

    /** Props for one radio button of a string field; it is checked when the field holds `value`. */
    radio: <N extends FieldsOfType<V, string>>(name: N, value: string) => ({
      type: 'radio' as const,
      name,
      onChange: control.onChange,
      onBlur: control.onBlur,
      value,
      checked: read(name, 'value') === value,
      disabled: read(name, 'disabled'),
    }),

    /** Props for a checkbox of a boolean field. */
    checkbox: <N extends FieldsOfType<V, boolean>>(name: N) => ({
      type: 'checkbox' as const,
      name,
      onChange: control.onChange,
      onBlur: control.onBlur,
      value: undefined,
      checked: !!read(name, 'value'),
      disabled: read(name, 'disabled'),
    }),

    /** State of one field; only the properties read are subscribed to. */
    get: <N extends K>(name: N) => ({
      get name() {
        return name;
      },
      get value() {
        return read(name, 'value');
      },
      get touched() {
        return read(name, 'touched');
      },
      get pristine() {
        return read(name, 'pristine');
      },
      get dirty() {
        return read(name, 'dirty');
      },
      get disabled() {
        return read(name, 'disabled');
      },
      get hasError() {
        return read(name, 'hasError');
      },
      get errors() {
        return read(name, 'errors');
      },
      disable: () => control.disable(name),
      enable: () => control.enable(name),
      /** @deprecated Use `getValue(name)`; this one returns the value as a string, like the DOM. */
      valueByRef: () => String(control.getValue(name)),
    }),

    value: <N extends K>(name: N): V[N] => read(name, 'value'),

    getValue: control.getValue,
    getValues: control.getValues,
    setValue: control.setValue,
    validate: control.validate,
    reset: control.reset,
    subscribe: control.subscribe,
  };
};

/** What `useField` / `useFormState` accept: the `useForm()` result, or its `control`, which is stable between
 * renders and so does not break `memo()` of the child it is passed to. */
export type Form<V extends FormValues = FormValues> = { control: FormControl<V> } | FormControl<V>;

export const toControl = <V extends FormValues>(form: Form<V>): FormControl<V> =>
  'control' in form ? form.control : form;
