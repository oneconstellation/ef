import { ChangeEvent, useCallback, FocusEvent, FormEvent, useRef } from 'react';
import { pickValue } from '../utils/pickValue';
import { useFormState } from './useFormState';
import { useValidators } from './useValidators';
import { FieldType, ValidatorFn } from '../common/types';
import { useRunOnce } from './useRunOnce';
import { initialState, reducer } from '../state/reducer';
import * as Actions from '../state/actions';

interface FieldOptions {
  watch?: boolean;
}

type Fields = Record<string, [(string | boolean | number)?, ValidatorFn[]?]>;

interface Options {
  onSubmit: (values: Record<string, FieldType>) => void;
}

const hasAnyError = (errors: Record<string, boolean>) => Object.values(errors).some(Boolean);

export const useForm = <FormFields extends Fields>(fields: FormFields, options?: Options) => {
  const formRef = useRef<HTMLFormElement>(null);
  const fieldsOptionsRef = useRef<Record<string, FieldOptions>>({});

  const { validate, hasValidator } = useValidators(() =>
    Object.fromEntries(
      Object.entries(fields)
        .filter(([, [, validators]]) => validators?.length)
        .map(([name, [, validators]]) => [name, validators as ValidatorFn[]])
    )
  );

  const { state, change, markAsTouched, disable, enable, setErrors, getFieldState, setWatchStatus, SetDirty } =
    useFormState<keyof FormFields & string>(() =>
      reducer(
        initialState,
        Actions.Setup(
          Object.entries(fields).map(([name, [value]]) => {
            const errors = validate(name, value);

            return {
              name,
              value: value ?? '',
              errors,
              hasError: hasAnyError(errors),
              disabled: false,
            };
          })
        )
      )
    );

  const values: Record<string, FieldType> = Object.fromEntries(
    Object.entries(state.fields).map(([key, fieldState]) => [key, fieldState.value])
  );

  const getFieldByFormRef = useCallback((field: string) => {
    return formRef.current?.elements.namedItem(field) as HTMLInputElement | null;
  }, []);

  /**
   * Field registered with `field()` without `watch`: its current value lives only in the DOM.
   */
  const isUncontrolled = useCallback((field: string) => {
    const fieldOptions = fieldsOptionsRef.current[field];
    return Boolean(fieldOptions) && !fieldOptions.watch;
  }, []);

  const onChangeCallback = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const { name } = event.target;
      const { value, files } = pickValue(event);

      if (hasValidator(name)) {
        setErrors(name, validate(name, value));
      }

      change(name, files ?? value);
      SetDirty(name);
    },
    [hasValidator, validate, change, setErrors, SetDirty]
  );

  const onUncontrolledChangeCallback = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      SetDirty(event.target.name);
    },
    [SetDirty]
  );

  const onBlurCallback = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      markAsTouched(event.target.name);
    },
    [markAsTouched]
  );

  const onSubmitCallback = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();

      let isValid = true;
      const submittedValues: Record<string, FieldType> = {};

      Object.entries(state.fields).forEach(([field, fieldState]) => {
        const value = isUncontrolled(field) ? (getFieldByFormRef(field)?.value ?? fieldState.value) : fieldState.value;
        const errors = validate(field, value);

        if (isUncontrolled(field)) {
          change(field, value);
        }
        setErrors(field, errors);

        submittedValues[field] = value;
        isValid = isValid && !hasAnyError(errors);
      });

      if (isValid) {
        options?.onSubmit(submittedValues);
      }
    },
    [state.fields, options, isUncontrolled, getFieldByFormRef, validate, change, setErrors]
  );

  useRunOnce(() => {
    Object.entries(fieldsOptionsRef.current).forEach(([field, fieldOptions]) => {
      setWatchStatus(field, Boolean(fieldOptions?.watch));
    });
  }, []);

  return {
    all: state,
    values,
    form: {
      onSubmit: onSubmitCallback,
      ref: formRef,
    },
    field: (field: keyof FormFields & string, options?: FieldOptions) => {
      fieldsOptionsRef.current = {
        ...fieldsOptionsRef.current,
        [field]: options ?? {},
      };
      return {
        name: getFieldState(field)?.name,
        onBlur: onBlurCallback,
        disabled: getFieldState(field)?.disabled,
        ...(options?.watch
          ? {
              onChange: onChangeCallback,
              value: (getFieldState(field)?.value ?? '') as any,
            }
          : {
              defaultValue: getFieldState(field)?.value as any,
              onChange: onUncontrolledChangeCallback,
            }),
      };
    },
    file: (field: keyof FormFields & string) => ({
      type: 'file',
      name: getFieldState(field)?.name,
      onBlur: onBlurCallback,
      disabled: getFieldState(field)?.disabled,
      onChange: onChangeCallback,
    }),
    radio: (field: keyof FormFields & string, value: string) => ({
      type: 'radio',
      name: getFieldState(field)?.name,
      onChange: onChangeCallback,
      onBlur: onBlurCallback,
      value,
      checked: getFieldState(field)?.value === value,
      disabled: getFieldState(field)?.disabled,
    }),
    checkbox: (field: keyof FormFields & string) => ({
      type: 'checkbox',
      name: getFieldState(field)?.name,
      onChange: onChangeCallback,
      onBlur: onBlurCallback,
      value: undefined,
      checked: !!getFieldState(field)?.value,
      disabled: getFieldState(field)?.disabled,
    }),
    get: (field: keyof FormFields & string) => ({
      ...getFieldState(field),
      disable: () => disable(field),
      enable: () => enable(field),
      valueByRef: () => {
        const value = getFieldByFormRef(field)?.value;
        setErrors(field, validate(field, value));
        change(field, value);

        return value;
      },
    }),
    value: (field: keyof FormFields & string) => getFieldState(field)?.value ?? '',
  };
};
