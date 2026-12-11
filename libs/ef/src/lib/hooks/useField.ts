import { useSyncExternalStore } from 'react';
import { FieldState, FieldType } from '../common/types';
import { SetValueOptions } from '../store/createFormStore';
import { Form, toControl } from './useForm';

/**
 * State of one field and props for a controlled input bound to it. The component re-renders only when this
 * field changes, so it is the way to keep updates local in large forms.
 */
export const useField = <K extends string>(form: Form<K>, name: NoInfer<K>) => {
  const control = toControl(form);
  const getSnapshot = () => control.store.getState().fields[name] as FieldState | undefined;
  const field = useSyncExternalStore(control.store.subscribe, getSnapshot, getSnapshot);

  if (!field) {
    throw new Error(`useField: unknown field "${name}"`);
  }

  return {
    ...field,
    props: {
      name,
      value: (field.value ?? '') as any,
      disabled: field.disabled,
      onChange: control.onChange,
      onBlur: control.onBlur,
    },
    setValue: (value: FieldType, options?: SetValueOptions) => control.setValue(name, value, options),
    enable: () => control.enable(name),
    disable: () => control.disable(name),
    touch: () => control.touch(name),
  };
};
