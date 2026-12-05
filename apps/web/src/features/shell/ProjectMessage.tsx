import { Link } from 'react-router';
import { Button } from '@components/ui/button';
import { shellWords } from '@constants/copy';

// What the panel area shows before a project can be shown: a quiet loading line, or why it couldn't open.

interface ProjectMessageProps { error: string | null; onRetry: () => void }

/** Shows "Opening the project" while it loads, or the error with Try again and a way back to the project list. */
export function ProjectMessage({ error, onRetry }: ProjectMessageProps) {
  return (
    <section className="grid h-full place-items-center rounded-panel border border-hairline bg-panel p-6">
      {error === null ? (
        <p role="status" className="text-ink-muted">{shellWords.openingProject}</p>
      ) : (
        <div role="alert" className="max-w-md text-center">
          <h2 className="text-title">{shellWords.projectFailed}</h2>
          <p className="mt-2 text-ink-muted">{error}</p>
          <div className="mt-6 flex items-center justify-center gap-4">
            <Button onClick={onRetry}>{shellWords.tryAgain}</Button>
            <Link to="/">{shellWords.backToTests}</Link>
          </div>
        </div>
      )}
    </section>
  );
}
