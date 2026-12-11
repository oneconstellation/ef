export type FieldType = string | number | Date | FileList | boolean;

export interface ErrorState {
  hasError: boolean;
  name: string;
}

export type ValidatorFn = (value: FieldType) => ErrorState;

export type Name = string;

export type FieldErrors = Record<string, boolean>;

export interface FieldState {
  name: string;
  value: FieldType;
  touched: boolean;
  pristine: boolean;
  dirty: boolean;
  disabled: boolean;
  hasError: boolean;
  errors: FieldErrors | null;
}
