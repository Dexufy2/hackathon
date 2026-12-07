import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@components/ui/button';
import { homeWords } from '@constants/copy';

// The workspace's one primary action, on the Dashboard header and in its empty state.

/** The workspace's one primary action: open Policy Selection to start a new policy check. */
export function NewCheckButton() {
  return (
    <Button asChild className="shrink-0 no-underline">
      <Link to="/new">
        <Plus aria-hidden="true" data-icon="inline-start" strokeWidth={2.5} />
        {homeWords.newCheck}
      </Link>
    </Button>
  );
}
