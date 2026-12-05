import { useId, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { OctagonAlert } from 'lucide-react';
import { Button } from '@components/ui/button';
import { confirmWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { useConfirmOpenMotion } from './useConfirmOpenMotion';

// The app's one way to ask before an action that changes the record: a panel that opens in place under its trigger,
// never a modal. It says what will happen, offers a specific verb and Cancel, takes focus to Cancel (the safe choice),
// and cancels on Escape. When it closes, focus goes back to whatever had it before it opened, usually the trigger.

const TONES = {
  default: { panel: 'border-signboard bg-selected-soft', confirm: '' },
  destructive: { panel: 'border-blocked bg-blocked-tint', confirm: 'bg-blocked text-white hover:bg-blocked/90' },
} as const;

const BUSY = 'aria-disabled:cursor-progress aria-disabled:border-hairline aria-disabled:bg-disabled aria-disabled:text-disabled-ink';

export interface InlineConfirmProps {
  open: boolean;
  /** The question, such as "Mark CZ-001 as fixed?". */
  title: string;
  /** What will happen and what evidence it rests on. */
  body?: string;
  /** The specific verb, such as "Mark CZ-001 as fixed". */
  confirmLabel: string;
  cancelLabel?: string;
  /** Destructive adds the stop-sign shape and the blocked colour, for actions that discard or remove something. */
  tone: 'default' | 'destructive';
  onConfirm: () => void;
  onCancel: () => void;
  /** While the action runs: Confirm and Escape do nothing, and the focused button keeps its focus. */
  busy?: boolean;
  /** Give the trigger aria-controls={id} and aria-expanded={open}. */
  id?: string;
  className?: string;
}

/** Shows the confirmation panel while open: the question, what will happen, the verb and Cancel. */
export function InlineConfirm(props: InlineConfirmProps) {
  const { open, title, body, confirmLabel, cancelLabel = confirmWords.cancel, tone, onConfirm, onCancel, busy = false, id, className } = props;
  const panel = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();
  useConfirmOpenMotion(panel, open);
  useFocusWhileOpen(open, panel, cancel);

  if (!open) return null;
  const look = TONES[tone];

  /** Cancels on Escape unless the action is already running. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (!busy) onCancel();
  };

  return (
    <div
      ref={panel}
      id={id}
      role="group"
      aria-labelledby={titleId}
      aria-describedby={body ? bodyId : undefined}
      aria-busy={busy || undefined}
      data-tone={tone}
      onKeyDown={onKeyDown}
      className={cn('mt-2.5 rounded-panel border px-4 py-3.5 shadow-overlay', look.panel, className)}
    >
      <p id={titleId} className="flex items-start gap-2 text-title text-ink">
        {tone === 'destructive' && <OctagonAlert data-slot="confirm-sign" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-blocked" />}
        {title}
      </p>
      {body && (
        <p id={bodyId} className="mt-1 max-w-[68ch] text-body text-ink">
          {body}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          aria-disabled={busy || undefined}
          aria-busy={busy || undefined}
          className={cn(look.confirm, BUSY)}
          onClick={() => {
            if (!busy) onConfirm();
          }}
        >
          {confirmLabel}
        </Button>
        <Button
          ref={cancel}
          variant="outline"
          aria-disabled={busy || undefined}
          className={BUSY}
          onClick={() => {
            if (!busy) onCancel();
          }}
        >
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}

/** Moves focus to Cancel when the panel opens, and back to what had focus before once it closes. */
function useFocusWhileOpen(open: boolean, panel: RefObject<HTMLElement | null>, cancel: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!open) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const shown = panel.current;
    cancel.current?.focus();
    return () => {
      const active = document.activeElement;
      const focusLeftWithPanel = !active || active === document.body || !active.isConnected || Boolean(shown?.contains(active));
      if (focusLeftWithPanel && before?.isConnected) before.focus();
    };
  }, [open, panel, cancel]);
}
