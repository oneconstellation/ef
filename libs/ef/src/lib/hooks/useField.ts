import { useSyncExternalStore } from 'react';
import { FieldState, FormValues } from '../common/types';
import { FieldName, SetValueOptions } from '../store/createFormStore';
import { Form, toControl } from './useForm';

/** `value` for an input: strings and numbers as they are, anything else (boolean, `FileList`, `null`) as `''`. */
type InputValueOf<T> = T extends string | number ? T : '';

const toInputValue = <T>(value: T) =>
  (typeof value === 'string' || typeof value === 'number' ? value : '') as InputValueOf<T>;

/**
 * State of one field and props for a controlled input bound to it. The component re-renders only when this
 * field changes, so it is the way to keep updates local in large forms.
 */
export const useField = <V extends FormValues, N extends FieldName<V>>(form: Form<V>, name: N) => {
  const control = toControl(form);
  const getSnapshot = () => control.store.getState().fields[name] as FieldState<V[N]> | undefined;
  const field = useSyncExternalStore(control.store.subscribe, getSnapshot, getSnapshot);

  if (!field) {
    throw new Error(`useField: unknown field "${name}"`);
  }

  return {
    ...field,
    props: {
      name,
      value: toInputValue(field.value),
      disabled: field.disabled,
      onChange: control.onChange,
      onBlur: control.onBlur,
    },
    setValue: (value: V[N], options?: SetValueOptions) => control.setValue(name, value, options),
    enable: () => control.enable(name),
    disable: () => control.disable(name),
    touch: () => control.touch(name),
  };
};
