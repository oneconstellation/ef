import React from 'react';
import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useForm } from '../lib/hooks/useForm';
import { email, minLength, required, requiredTrue } from '../lib/validators';
import { FieldType } from '../lib/common/types';

type OnSubmit = (values: Record<string, FieldType>) => void;

const LoginForm = ({ onSubmit, watch }: { onSubmit: OnSubmit; watch: boolean }) => {
  const f = useForm(
    {
      login: ['', [required(), email()]],
      password: ['', [minLength(3)]],
    },
    { onSubmit }
  );

  return (
    <form {...f.form} data-testid="form">
      <input aria-label="login" {...f.field('login', { watch })} />
      <input aria-label="password" {...f.field('password', { watch })} />
      {f.get('login').errors?.['email'] && <span>invalid email</span>}
      {f.get('login').errors?.['required'] && <span>login required</span>}
      <output data-testid="state">{JSON.stringify(f.all.fields)}</output>
      <button type="submit">submit</button>
    </form>
  );
};

const fieldState = (name: string) => JSON.parse(screen.getByTestId('state').textContent ?? '{}')[name];

describe('useForm – watched fields', () => {
  test('updates value in state while typing', async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={vi.fn()} watch />);

    await user.type(screen.getByLabelText('login'), 'a@b.co');

    expect(fieldState('login').value).toBe('a@b.co');
    expect(screen.getByLabelText('login')).toHaveValue('a@b.co');
  });

  test('validates on every change', async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={vi.fn()} watch />);
    const login = screen.getByLabelText('login');

    await user.type(login, 'abc');
    expect(screen.getByText('invalid email')).toBeInTheDocument();

    await user.clear(login);
    expect(screen.getByText('login required')).toBeInTheDocument();

    await user.type(login, 'a@b.co');
    expect(screen.queryByText('invalid email')).not.toBeInTheDocument();
    expect(screen.queryByText('login required')).not.toBeInTheDocument();
  });

  test('submits current values when valid', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} watch />);

    await user.type(screen.getByLabelText('login'), 'a@b.co');
    await user.type(screen.getByLabelText('password'), 'secret');
    await user.click(screen.getByText('submit'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ login: 'a@b.co', password: 'secret' });
  });

  test('does not submit when a watched field is invalid', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} watch />);

    await user.type(screen.getByLabelText('login'), 'not-an-email');
    await user.click(screen.getByText('submit'));

    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('useForm – unwatched (uncontrolled) fields', () => {
  test('does not re-render state on typing, but marks field dirty', async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={vi.fn()} watch={false} />);

    await user.type(screen.getByLabelText('login'), 'abc');

    expect(screen.getByLabelText('login')).toHaveValue('abc');
    expect(fieldState('login').value).toBe('');
    expect(fieldState('login')).toMatchObject({ dirty: true, pristine: false });
  });

  test('validates on submit', async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={vi.fn()} watch={false} />);

    await user.type(screen.getByLabelText('login'), 'abc');
    expect(screen.queryByText('invalid email')).not.toBeInTheDocument();

    await user.click(screen.getByText('submit'));
    expect(screen.getByText('invalid email')).toBeInTheDocument();
  });

  test('never submits while a required field stays invalid', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} watch={false} />);

    await user.type(screen.getByLabelText('login'), 'not-an-email');
    await user.click(screen.getByText('submit'));
    await user.click(screen.getByText('submit'));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  // Regression: submit used to read `hasError` / `values` from the previous render, one submit behind.
  test('submits a valid form with the typed values on the first click', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} watch={false} />);

    await user.type(screen.getByLabelText('login'), 'a@b.co');
    await user.type(screen.getByLabelText('password'), 'secret');
    await user.click(screen.getByText('submit'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ login: 'a@b.co', password: 'secret' });
  });

  test('does not submit an invalid value when the initial value was valid', async () => {
    const OptionalEmail = ({ onSubmit }: { onSubmit: OnSubmit }) => {
      const f = useForm({ contact: ['', [email()]] }, { onSubmit });
      return (
        <form {...f.form}>
          <input aria-label="contact" {...f.field('contact')} />
          <button type="submit">submit</button>
        </form>
      );
    };
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<OptionalEmail onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('contact'), 'bad');
    await user.click(screen.getByText('submit'));

    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('useForm – field meta', () => {
  test('fields have a name on the first render', () => {
    render(<LoginForm onSubmit={vi.fn()} watch={false} />);

    expect(screen.getByLabelText('login')).toHaveAttribute('name', 'login');
    expect(fieldState('login')).toMatchObject({ value: '', hasError: true, errors: { required: true } });
  });

  test('marks field as touched on blur, not on focus', async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={vi.fn()} watch />);

    expect(fieldState('login').touched).toBe(false);
    await user.click(screen.getByLabelText('login'));
    expect(fieldState('login').touched).toBe(false);
    await user.click(screen.getByLabelText('password'));
    expect(fieldState('login').touched).toBe(true);
    expect(fieldState('password').touched).toBe(false);
  });

  test('marks watched field dirty after change', async () => {
    const user = userEvent.setup();
    render(<LoginForm onSubmit={vi.fn()} watch />);

    expect(fieldState('login')).toMatchObject({ dirty: false, pristine: true });
    await user.type(screen.getByLabelText('login'), 'a');
    expect(fieldState('login')).toMatchObject({ dirty: true, pristine: false });
  });
});

describe('useForm – other input types', () => {
  const Choices = () => {
    const f = useForm({ remember: [false], plan: ['free'], avatar: [] });

    return (
      <>
        <input aria-label="remember" {...f.checkbox('remember')} />
        <input aria-label="free" {...f.radio('plan', 'free')} />
        <input aria-label="pro" {...f.radio('plan', 'pro')} />
        <input aria-label="avatar" {...f.file('avatar')} />
        <output data-testid="state">{JSON.stringify(f.values)}</output>
        <output data-testid="files">{String((f.value('avatar') as FileList | '')?.length ?? 0)}</output>
      </>
    );
  };

  const values = () => JSON.parse(screen.getByTestId('state').textContent ?? '{}');

  test('checkbox toggles a boolean', async () => {
    const user = userEvent.setup();
    render(<Choices />);
    const box = screen.getByLabelText('remember');

    expect(box).not.toBeChecked();
    await user.click(box);
    expect(box).toBeChecked();
    expect(values().remember).toBe(true);
    await user.click(box);
    expect(values().remember).toBe(false);
  });

  test('radio stores the selected option', async () => {
    const user = userEvent.setup();
    render(<Choices />);

    expect(screen.getByLabelText('free')).toBeChecked();
    await user.click(screen.getByLabelText('pro'));
    expect(screen.getByLabelText('pro')).toBeChecked();
    expect(screen.getByLabelText('free')).not.toBeChecked();
    expect(values().plan).toBe('pro');
  });

  test('file input stores the FileList', async () => {
    const user = userEvent.setup();
    render(<Choices />);

    await user.upload(screen.getByLabelText('avatar'), new File(['x'], 'a.png', { type: 'image/png' }));

    expect(screen.getByTestId('files')).toHaveTextContent('1');
  });
});

describe('useForm – submit with mixed fields', () => {
  test('submits checkbox and radio values from state, text from the DOM', async () => {
    const Mixed = ({ onSubmit }: { onSubmit: OnSubmit }) => {
      const f = useForm({ name: [''], terms: [false, [requiredTrue()]], plan: ['free'] }, { onSubmit });
      return (
        <form {...f.form}>
          <input aria-label="name" {...f.field('name')} />
          <input aria-label="terms" {...f.checkbox('terms')} />
          <input aria-label="pro" {...f.radio('plan', 'pro')} />
          <button type="submit">submit</button>
        </form>
      );
    };
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Mixed onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('name'), 'Ann');
    await user.click(screen.getByText('submit'));
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText('terms'));
    await user.click(screen.getByLabelText('pro'));
    await user.click(screen.getByText('submit'));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Ann', terms: true, plan: 'pro' });
  });
});

describe('useForm – imperative API', () => {
  test('valueByRef reads the DOM value and validates it', async () => {
    const user = userEvent.setup();
    let api!: ReturnType<typeof useForm<{ login: [string, ReturnType<typeof email>[]] }>>;
    const Form = () => {
      api = useForm({ login: ['', [email()]] });
      return (
        <form {...api.form}>
          <input aria-label="login" {...api.field('login')} />
          <span data-testid="err">{String(api.get('login').hasError)}</span>
        </form>
      );
    };
    render(<Form />);

    await user.type(screen.getByLabelText('login'), 'abc');
    let read: string | undefined;
    await React.act(async () => {
      read = api.get('login').valueByRef();
    });

    expect(read).toBe('abc');
    expect(screen.getByTestId('err')).toHaveTextContent('true');
  });
});
