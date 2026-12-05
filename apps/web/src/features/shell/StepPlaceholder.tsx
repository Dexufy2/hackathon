import { shellWords, stepNames, type StepKey } from '@constants/copy';

// Stand-ins for the screens Tasks 17 to 22 build: the screen's name and a line saying it is coming next.

/** Fills a step's panel area until its screen is built. */
export function StepPlaceholder({ step }: { step: StepKey }) {
  return <ComingNext name={stepNames[step]} />;
}

/** Fills Home's panel area until Task 17 builds it. */
export function HomePlaceholder() {
  return <ComingNext name={shellWords.home} />;
}

/** Shows a screen's name and "This screen is coming next." in one quiet panel. */
export function ComingNext({ name }: { name: string }) {
  return (
    <section className="grid h-full place-items-center rounded-panel border border-hairline bg-panel p-6">
      <div className="text-center">
        <h2 className="text-section">{name}</h2>
        <p className="mt-2 text-ink-muted">{shellWords.comingNext}</p>
      </div>
    </section>
  );
}
