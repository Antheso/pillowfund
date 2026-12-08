import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Field } from './Field';
import { useFormErrors } from './useFormErrors';

describe('Field', () => {
  it('describes its control with the hint, and with the error once there is one', () => {
    const { rerender } = render(
      <Field label="Note" hint="Only you see it">
        {(control) => <input {...control} />}
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: 'Note' });
    expect(input).toHaveAccessibleDescription('Only you see it');
    expect(input).not.toBeInvalid();

    rerender(
      <Field label="Note" hint="Only you see it" error="Too long">
        {(control) => <input {...control} />}
      </Field>,
    );
    expect(input).toHaveAccessibleDescription('Too long');
    expect(input).toBeInvalid();
  });

  it('leaves a control without a hint or error undescribed', () => {
    render(<Field label="Name">{(control) => <input {...control} />}</Field>);
    expect(screen.getByRole('textbox', { name: 'Name' })).not.toHaveAttribute('aria-describedby');
  });
});

function Form(props: { found: Partial<Record<'name' | 'amount' | 'date', string>> }) {
  const form = useFormErrors<'name' | 'amount' | 'date'>();
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.show(props.found, ['name', 'amount', 'date']);
      }}
    >
      {/* Laid out in a different order from the one errors are shown in. */}
      <Field label="Date" {...form.field('date')}>
        {(control) => <input {...control} />}
      </Field>
      <Field label="Amount" {...form.field('amount')}>
        {(control) => <input {...control} />}
      </Field>
      <Field label="Name" {...form.field('name')}>
        {(control) => <input {...control} />}
      </Field>
      <button type="submit">Save</button>
    </form>
  );
}

describe('useFormErrors', () => {
  it('shows every error and focuses the first one in the given order', async () => {
    render(<Form found={{ date: 'Pick a date', amount: 'Enter an amount' }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const amount = screen.getByRole('textbox', { name: 'Amount' });
    expect(amount).toHaveFocus();
    expect(amount).toHaveAccessibleDescription('Enter an amount');
    expect(screen.getByRole('textbox', { name: 'Date' })).toHaveAccessibleDescription(
      'Pick a date',
    );
    expect(screen.getByRole('textbox', { name: 'Name' })).not.toBeInvalid();
  });

  it('focuses the first error again on every submit', async () => {
    render(<Form found={{ name: 'Add a name' }} />);
    const name = screen.getByRole('textbox', { name: 'Name' });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(name).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(name).toHaveFocus();
  });

  it('leaves focus alone when there are no errors', async () => {
    render(<Form found={{}} />);
    const save = screen.getByRole('button', { name: 'Save' });
    await userEvent.click(save);
    expect(save).toHaveFocus();
  });
});
