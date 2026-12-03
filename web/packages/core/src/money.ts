/** Money is always an integer number of minor units (cents), never a float. */
export type Cents = number;

/** True when the value can be used as an amount in cents. */
export function isCents(value: number): value is Cents {
  return Number.isSafeInteger(value);
}
