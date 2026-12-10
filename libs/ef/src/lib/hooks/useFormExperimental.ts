import { ChangeEvent, useCallback, FocusEvent, FormEvent, useRef, useState, useEffect } from 'react';
import { pickValue } from '../utils/pickValue';
import { useFormState } from './useFormState';
import { useValidators } from './useValidators';
import { FieldType, ValidatorFn, FieldState } from '../common/types';
import { useRunOnce } from './useRunOnce';
import { useConst } from './useConst';

import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { devtools } from 'zustand/middleware';
import { useShallow } from 'zustand/shallow';

type Fields = Record<string, [(string | boolean | number)?, ValidatorFn[]?]>;

type FormStore = ReturnType<typeof createFormStore>;

type State = {
  fields: Record<string, FieldState>;
};

type Actions = {
  change: ({ name, value }: { name: string; value: any }) => void;
  markAsTouched: (field: string) => void;
  enable: (field: string) => void;
  disable: (field: string) => void;
};

export const createFormStore = <FormFields extends Fields>(fields: FormFields) => {
  const normalizedFields = Object.entries(fields)
    .map(([name, [value, validators]]) => {
      return {
        name,
        value,
        errors: {},
        hasError: false,
        disabled: false,
      };
    })
    .reduce((fields, field) => ({ ...fields, [field.name]: field }), {}) as Record<string, FieldState>;

  const store = createStore<State & Actions>()(
    devtools((set) => ({
      fields: {
        ...normalizedFields,
      },
      change: ({ name, value }) =>
        set((state) => ({
          ...state,
          fields: {
            ...state.fields,
            [name]: {
              ...state.fields[name],
              value,
            },
          },
        })),
      markAsTouched: (field) =>
        set((state) => ({
          ...state,
          fields: {
            ...state.fields,
            [field]: {
              ...state.fields[field],
              touched: true,
            },
          },
        })),
      enable: (field) =>
        set((state) => ({
          ...state,
          fields: {
            ...state.fields,
            [field]: {
              ...state.fields[field],
              disabled: false,
            },
          },
        })),
      disable: (field) =>
        set((state) => ({
          ...state,
          fields: {
            ...state.fields,
            [field]: {
              ...state.fields[field],
              disabled: true,
            },
          },
        })),
    }))
  );

  return store;
};

const useFormStore = <T>(store: FormStore, selector: (state: State & Actions) => T): T => {
  return useStore(store, useShallow(selector));
};

export const useFormExperimental = (fieldDefinition: Fields) => {
  const formRef = useRef<HTMLFormElement>(null);
  const store = useConst(() => createFormStore(fieldDefinition));
  const { fields, change, markAsTouched, disable, enable } = useFormStore(store, (state) => ({
    fields: state.fields,
    change: state.change,
    markAsTouched: state.markAsTouched,
    disable: state.disable,
    enable: state.enable,
  }));

  const values = Object.entries(fields)
    .map(([key, fieldState]) => ({
      [key]: (fieldState as any).value,
    }))
    .reduce(
      (current, acc) => ({
        ...acc,
        ...current,
      }),
      {}
    );

  const onChangeCallback = (event: ChangeEvent<HTMLInputElement>) => {
    const { name } = event.target;
    const { value, files } = pickValue(event);

    change({ name, value });
  };

  const onFocusCallback = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      const field = (event.target as HTMLInputElement).name;
      if (!fields[field].touched) {
        markAsTouched(field);
      }
    },
    [fields]
  );

  return {
    values,
    form: {
      ref: formRef,
    },
    field: (field: keyof Fields & string) => ({
      name: fields[field].name,
      value: fields[field].value,
      disabled: fields[field].disabled,
      onChange: onChangeCallback,
      onFocus: onFocusCallback,
    }),
    file: (field: keyof Fields & string) => ({
      type: 'file',
      name: fields[field].name,
      disabled: fields[field].disabled,
      onFocus: onFocusCallback,
      onChange: onChangeCallback,
    }),
    radio: (field: keyof Fields & string, value: string) => ({
      type: 'radio',
      name: fields[field].name,
      value,
      checked: fields[field].value === value,
      disabled: fields[field].disabled,
      onChange: onChangeCallback,
      onFocus: onFocusCallback,
    }),
    checkbox: (field: keyof Fields & string) => ({
      type: 'checkbox',
      name: fields[field].name,
      value: undefined,
      checked: !!fields[field].value,
      disabled: fields[field].disabled,
      onChange: onChangeCallback,
      onFocus: onFocusCallback,
    }),
    get: (field: keyof Fields & string) => ({
      ...fields[field],
      disable: () => disable(field),
      enable: () => enable(field),
    }),
    value: (field: keyof Fields & string) => fields[field].value ?? null,
  };
};
