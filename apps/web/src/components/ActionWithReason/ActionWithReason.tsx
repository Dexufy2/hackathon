import { useId, type ComponentProps, type ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';

// A button that says why it can't be pressed yet. When it's held back, the reason shows as a visible line beside it
// and is the button's description, so a screen-reader user hears it too, as in "Answer every question first."

const VARIANTS = { primary: 'default', secondary: 'outline', ghost: 'ghost' } as const;
const GHOST = 'underline underline-offset-3 hover:bg-transparent';
const BUSY = 'aria-disabled:cursor-progress aria-disabled:border-hairline aria-disabled:bg-disabled aria-disabled:text-disabled-ink';

type NativeButtonProps = Omit<ComponentProps<'button'>, 'onClick' | 'disabled' | 'children' | 'className'>;

export interface ActionWithReasonProps extends NativeButtonProps {
  label: string;
  /** A decorative icon after the label, such as an arrow on a step's forward action. */
  trailingIcon?: ReactNode;
  onClick: () => void;
  /** Why the action is held back, such as "Wait for the reading to finish."; set, the button is disabled. */
  disabledReason?: string;
  /** primary (Signboard blue, the default), secondary (white with a control border) or ghost (an underlined word). */
  variant?: keyof typeof VARIANTS;
  /** 40 px (default) for panel actions, sm for 32 px controls. */
  size?: 'default' | 'sm';
  /** While the action runs: presses do nothing and the button keeps its focus. */
  busy?: boolean;
  /** Classes for the wrapper that holds the button and its reason. */
  className?: string;
}

/** Shows an action button and, when it's held back, the reason beside it as the button's description. */
export function ActionWithReason(props: ActionWithReasonProps) {
  const { label, trailingIcon, onClick, disabledReason, variant = 'primary', size = 'default', busy = false, className, ...native } = props;
  const reasonId = useId();
  const held = Boolean(disabledReason);
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
      <Button
        type="button"
        {...native}
        variant={VARIANTS[variant]}
        size={size}
        disabled={held}
        aria-describedby={held ? reasonId : native['aria-describedby']}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        className={cn(variant === 'ghost' && GHOST, BUSY)}
        onClick={() => {
          if (!busy) onClick();
        }}
      >
        {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
        {label}
        {!busy && trailingIcon}
      </Button>
      {held && (
        <span id={reasonId} className="text-table text-ink-muted">
          {disabledReason}
        </span>
      )}
    </span>
  );
}
