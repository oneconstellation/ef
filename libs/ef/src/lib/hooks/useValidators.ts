import { useCallback, useRef } from 'react';
import { ValidatorFn } from '../common/types';

export const useValidators = (initialValidators?: () => Record<string, ValidatorFn[]>) => {
  const validators = useRef<Record<string, ValidatorFn[]> | null>(null);

  if (validators.current === null) {
    validators.current = initialValidators?.() ?? {};
  }

  const registerValidator = useCallback((f: Record<string, ValidatorFn[]>) => {
    validators.current = {
      ...validators.current,
      ...f,
    };
  }, []);

  const hasValidator = useCallback((field: string) => {
    return !!validators.current?.[field];
  }, []);

  const validate = useCallback((field: string, value: any): Record<string, boolean> => {
    return (validators.current?.[field] || []).reduce((accumulator, fn) => {
      const { hasError, name } = fn(value);

      return {
        ...accumulator,
        [name]: hasError,
      };
    }, {});
  }, []);

  return { registerValidator, validate, hasValidator };
};
