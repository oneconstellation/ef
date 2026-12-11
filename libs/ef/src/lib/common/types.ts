export type FieldType = string | number | Date | FileList | boolean | null;

export interface ErrorState {
  hasError: boolean;
  name: string;
}

export type ValidatorFn = (value: FieldType) => ErrorState;

export type Name = string;

export type FieldErrors = Record<string, boolean>;

export interface FieldState<V extends FieldType = FieldType> {
  name: string;
  value: V;
  touched: boolean;
  pristine: boolean;
  dirty: boolean;
  disabled: boolean;
  hasError: boolean;
  errors: FieldErrors | null;
}

/** Field values of a form, by field name. */
export type FormValues = Record<string, FieldType>;

/** Names of the fields whose value is assignable to `T`. */
export type FieldsOfType<V extends FormValues, T> = {
  [K in keyof V & string]: V[K] extends T ? K : never;
}[keyof V & string];
