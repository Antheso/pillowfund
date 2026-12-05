import { useState } from 'react';

/**
 * A number that changes each time `open` turns true. As a `key` on a dialog's content, it
 * starts every opening from fresh state, while the content stays mounted for the closing
 * animation.
 */
export function useOpeningKey(open: boolean): number {
  const [openings, setOpenings] = useState(open ? 1 : 0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpenings(openings + 1);
  }
  return openings;
}
