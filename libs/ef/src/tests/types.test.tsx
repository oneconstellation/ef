import { renderHook } from '@testing-library/react';
import { createFormStore, email, FieldState, required, useField, useForm, useFormState } from '../index';

/**
 * Type-level tests: the assertions are checked by `tsc` (spec config), the hooks run only so the file also
 * executes under Vitest.
 */
const definition = {
  login: ['', [required(), email()]],
  age: [18],
  plan: ['free'],
  remember: [false],
  avatar: [null],
  note: [],
} satisfies Parameters<typeof useForm>[0];

type Values = { login: string; age: number; plan: string; remember: boolean; avatar: FileList | null; note: string };

describe('types', () => {
  test('values are inferred from the default values', () => {
    const { result } = renderHook(() =>
      useForm(definition, { onSubmit: (values) => expectTypeOf(values).toEqualTypeOf<Values>() })
    );
    const f = result.current;

    expectTypeOf(f.values).toEqualTypeOf<Values>();
    expectTypeOf(f.getValues()).toEqualTypeOf<Values>();
    expectTypeOf(f.value('age')).toEqualTypeOf<number>();
    expectTypeOf(f.getValue('remember')).toEqualTypeOf<boolean>();
    expectTypeOf(f.get('avatar').value).toEqualTypeOf<FileList | null>();
    expectTypeOf(f.all.fields.plan).toEqualTypeOf<FieldState<string>>();
    expectTypeOf(createFormStore(definition).getValues()).toEqualTypeOf<Values>();
  });

  test('field names come from the definition', () => {
    const { result } = renderHook(() => useForm(definition));
    const f = result.current;

    // @ts-expect-error unknown field
    f.value('nope');
    // @ts-expect-error unknown field
    f.get('nope');
    // @ts-expect-error a value of the wrong type
    f.setValue('age', '18');
    f.setValue('age', 18);
  });

  test('field() props depend on watch', () => {
    const { result } = renderHook(() => useForm(definition));
    const f = result.current;

    expectTypeOf(f.field('login', { watch: true }).value).toEqualTypeOf<string>();
    expectTypeOf(f.field('age', { watch: true }).value).toEqualTypeOf<number>();
    expectTypeOf(f.field('login').defaultValue).toEqualTypeOf<string>();
    expectTypeOf(f.field('login')).not.toHaveProperty('value');
    expectTypeOf(f.field('login', { watch: true })).not.toHaveProperty('defaultValue');

    const watch = Math.random() > 0.5;
    const props = f.field('login', { watch });
    expectTypeOf(props).toHaveProperty('name');
  });

  test('each binding accepts only fields of its type', () => {
    const { result } = renderHook(() => useForm(definition));
    const f = result.current;

    // @ts-expect-error boolean field: use checkbox()
    f.field('remember');
    // @ts-expect-error file field: use file()
    f.field('avatar');
    // @ts-expect-error text field
    f.checkbox('login');
    // @ts-expect-error number field
    f.radio('age', '1');
    // @ts-expect-error text field
    f.file('note');

    f.checkbox('remember');
    f.radio('plan', 'pro');
    f.file('avatar');
  });

  test('useField and useFormState follow the form', () => {
    const { result } = renderHook(() => {
      const f = useForm(definition);
      return {
        age: useField(f, 'age'),
        remember: useField(f.control, 'remember'),
        valid: useFormState(f, (state) => state.valid),
        state: useFormState(f),
      };
    });
    const { age, remember, valid, state } = result.current;

    expectTypeOf(age.value).toEqualTypeOf<number>();
    expectTypeOf(age.props.value).toEqualTypeOf<number>();
    expectTypeOf(age.setValue).parameter(0).toEqualTypeOf<number>();
    expectTypeOf(remember.props.value).toEqualTypeOf<''>();
    expectTypeOf(valid).toEqualTypeOf<boolean>();
    expectTypeOf(state.fields.login.value).toEqualTypeOf<string>();

    expect(age.props.value).toBe(18);
    expect(remember.props.value).toBe('');
  });
});
