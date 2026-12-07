import { useFormatAmountInput } from '@/app/format';
import { Field } from '@/components/Field';
import { Input } from '@/components/ui/input';
import type { FieldOptions } from '@/components/useField';

/**
 * An amount, typed in the language's format (`useFormatAmountInput` writes a saved one) and
 * read back with core's `readAmount`.
 */
export function MoneyField(
  props: FieldOptions & {
    label: string;
    value: string;
    onChange: (text: string) => void;
    autoFocus?: boolean | undefined;
  },
) {
  const formatAmountInput = useFormatAmountInput();
  const { label, value, onChange, autoFocus, ...field } = props;
  return (
    <Field label={label} {...field}>
      {(control) => (
        <Input
          {...control}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          inputMode="decimal"
          autoComplete="off"
          placeholder={formatAmountInput(0)}
          className="tabular-nums"
          autoFocus={autoFocus}
        />
      )}
    </Field>
  );
}
