import { ChangeEvent, FocusEvent, FormEvent, createRef, useSyncExternalStore } from 'react';
import { FieldState, FieldType } from '../common/types';
import { createFormStore, FieldsDefinition, FormState, FormStore, SetValueOptions } from '../store/createFormStore';
import { elementFieldValue, pickValue, ValueElement, writeElementValue } from '../utils/pickValue';
import { useConst } from './useConst';

export interface FieldOptions {
  /** Keep the value in form state on every change (controlled input). Default: the value lives in the DOM. */
  watch?: boolean;
}

export interface Options<K extends string = string> {
  onSubmit?: (values: Record<K, FieldType>) => void;
}

type TrackedKeys = Set<keyof FieldState> | 'all';

/**
 * Stable part of a form: the store, DOM event handlers, the imperative API and the bookkeeping of which parts of
 * the state the component that owns the form reads while rendering.
 */
const createFormControl = <K extends string>(store: FormStore<K>) => {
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

  const fieldChanged = (prev: FormState<K>, next: FormState<K>, name: K, keys: TrackedKeys) => {
    const before = prev.fields[name];
    const after = next.fields[name];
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
      store.setValue(name, elementFieldValue(el), { dirty: false });
    }
  };

  const syncAll = () => store.batch(() => uncontrolled.forEach(syncField));

  const setValue = (name: K, value: FieldType, options?: SetValueOptions) => {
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
      store.setValue(event.target.name as K, files ?? value);
    },
    onUncontrolledChange: (event: ChangeEvent<ValueElement>) => store.setDirty(event.target.name as K),
    onBlur: (event: FocusEvent<ValueElement>) => store.touch(event.target.name as K),

    /** Current value; for an uncontrolled field it is read from the DOM and validated first. */
    getValue: (name: K): FieldType => {
      syncField(name);
      return store.getState().fields[name]?.value ?? '';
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

export type FormControl<K extends string = string> = ReturnType<typeof createFormControl<K>>;

/**
 * Form hook. The component re-renders only when a part of the state it read during its last render changes:
 * an uncontrolled `field()` re-renders it only on `disabled`, `get(name).errors` only on that field's errors, and
 * `values` / `all` on any change. Read state in child components with `useField` / `useFormState` to keep updates
 * local to them.
 */
export const useForm = <FormFields extends FieldsDefinition>(
  fields: FormFields,
  options?: Options<keyof FormFields & string>
) => {
  type K = keyof FormFields & string;

  const control = useConst(() => createFormControl<K>(createFormStore<K>(fields as Record<K, FormFields[K]>)));
  useSyncExternalStore(control.store.subscribe, control.getSnapshot, control.getSnapshot);
  control.beginRender();

  const { store, track } = control;
  const field = (name: K) => store.getState().fields[name] as FieldState | undefined;
  const read = <P extends keyof FieldState>(name: K, key: P) => {
    track(name, key);
    return field(name)?.[key];
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (control.validate()) {
      options?.onSubmit?.(store.getValues());
    }
  };

  return {
    control,

    /** Whole form state. Reading it re-renders on every change. */
    get all(): FormState<K> {
      control.trackEverything();
      return store.getState();
    },

    /** Values held in form state (uncontrolled fields: as of the last submit or read). */
    get values(): Record<K, FieldType> {
      (Object.keys(store.getState().fields) as K[]).forEach((name) => track(name, 'value'));
      return store.getValues();
    },

    form: {
      onSubmit,
      ref: control.formRef,
    },

    field: (name: K, fieldOptions?: FieldOptions) => {
      const watch = Boolean(fieldOptions?.watch);
      control.register(name, watch);

      return {
        name,
        onBlur: control.onBlur,
        disabled: read(name, 'disabled'),
        ...(watch
          ? {
              onChange: control.onChange,
              value: (read(name, 'value') ?? '') as any,
            }
          : {
              // The initial value: the DOM keeps the current one, and `reset()` restores this one.
              defaultValue: store.getInitialState().fields[name]?.value as any,
              onChange: control.onUncontrolledChange,
            }),
      };
    },

    file: (name: K) => ({
      type: 'file',
      name,
      onBlur: control.onBlur,
      disabled: read(name, 'disabled'),
      onChange: control.onChange,
    }),

    radio: (name: K, value: string) => ({
      type: 'radio',
      name,
      onChange: control.onChange,
      onBlur: control.onBlur,
      value,
      checked: read(name, 'value') === value,
      disabled: read(name, 'disabled'),
    }),

    checkbox: (name: K) => ({
      type: 'checkbox',
      name,
      onChange: control.onChange,
      onBlur: control.onBlur,
      value: undefined,
      checked: !!read(name, 'value'),
      disabled: read(name, 'disabled'),
    }),

    /** State of one field; only the properties read are subscribed to. */
    get: (name: K) => ({
      get name() {
        return name;
      },
      get value() {
        return read(name, 'value') as FieldType;
      },
      get touched() {
        return read(name, 'touched') as boolean;
      },
      get pristine() {
        return read(name, 'pristine') as boolean;
      },
      get dirty() {
        return read(name, 'dirty') as boolean;
      },
      get disabled() {
        return read(name, 'disabled') as boolean;
      },
      get hasError() {
        return read(name, 'hasError') as boolean;
      },
      get errors() {
        return read(name, 'errors') as FieldState['errors'];
      },
      disable: () => control.disable(name),
      enable: () => control.enable(name),
      /** @deprecated Use `getValue(name)`; this one returns the value as a string, like the DOM. */
      valueByRef: () => String(control.getValue(name)),
    }),

    value: (name: K): FieldType => read(name, 'value') ?? '',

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
export type Form<K extends string = string> = { control: FormControl<K> } | FormControl<K>;

export const toControl = <K extends string>(form: Form<K>): FormControl<K> => ('control' in form ? form.control : form);
