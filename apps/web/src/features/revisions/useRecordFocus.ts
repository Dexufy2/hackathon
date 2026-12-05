import { useEffect, useRef } from 'react';

// Focus for a quiet record that replaces the buttons that made it, such as "Marked as intended" or "Marked CZ-001 as
// fixed". The buttons go away with the officer's choice, so focus would be lost with them; it moves to the record
// instead, once the record is drawn (it may arrive with the project's reload, after the choice).

/** Gives the record's ref and expectRecord, which moves focus to the record now or once recorded (its key) appears. */
export function useRecordFocus(recorded: string | undefined) {
  const recordRef = useRef<HTMLDivElement>(null);
  const expected = useRef(false);
  useEffect(() => {
    if (!recorded || !expected.current) return;
    expected.current = false;
    recordRef.current?.focus();
  }, [recorded]);
  /** Focuses the record if it is already drawn, or asks the effect to when it is. */
  const expectRecord = () => {
    if (recordRef.current) recordRef.current.focus();
    else expected.current = true;
  };
  return { recordRef, expectRecord };
}
