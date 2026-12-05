import type { ReactNode } from 'react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';

// One panel holding a single message, used by Refine and Retest for their quiet states: the locked line ("Find an
// issue to unlock."), an issue that couldn't be opened, or a version still waiting for its retest.

interface MessagePaneProps {
  /** The panel's h2, such as the step's name. */
  heading: string;
  title: string;
  body?: string;
  action?: ReactNode;
  /** A second line under the heading, such as the change it is for. */
  meta?: string;
}

/** Shows a panel with its heading and one message, with an optional line of help and an action. */
export function MessagePane({ heading, title, body, action, meta }: MessagePaneProps) {
  return (
    <Pane
      header={
        <>
          <h2 className="text-title text-ink">{heading}</h2>
          {meta && <p className="text-meta text-ink-muted">{meta}</p>}
        </>
      }
    >
      <EmptyState title={title} body={body} action={action} />
    </Pane>
  );
}
