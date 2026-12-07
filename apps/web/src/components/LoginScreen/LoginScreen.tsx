import type { ComponentType } from 'react';
import { Archive, BrainCircuit, Cpu, Database, Globe, KeyRound, LoaderCircle, Network } from 'lucide-react';
import { BrandMark, RING_CENTRE_X, RING_CENTRE_Y, RING_INNER_RATIO } from '@components/BrandMark/BrandMark';
import { Button } from '@components/ui/button';
import { loginWords } from '@constants/copy';

// The screen a visitor sees on the way in. Sign-in and sign-up both live on the Amazon Cognito page, and App.tsx
// sends a signed-out visitor there at once, so this is a short stop: the mark while the session is checked, the
// mark while the browser moves on to Cognito (with a button in case it does not), or the failure with a way back.
// It is presentational only; App.tsx owns the session, and services/auth.ts the Cognito flow.

export type LoginState = 'signed-out' | 'loading' | 'error';

interface LoginScreenProps {
  state: LoginState;
  onSignIn: () => void;
  onRetry: () => void;
}

type Icon = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

// One plain icon per service; the names carry the meaning, the icons only help the eye find them.
const SERVICE_ICONS: Record<(typeof loginWords.services)[number], Icon> = {
  'Amazon Bedrock': BrainCircuit,
  'Amazon Cognito': KeyRound,
  'AWS Lambda': Cpu,
  'Amazon API Gateway': Network,
  'Amazon DynamoDB': Database,
  'Amazon S3': Archive,
  'Amazon CloudFront': Globe,
};

const MARK_SIZE = 104;
// The C of the mark repeats outward from the mark itself. Each band fits exactly inside the next; the first band
// is left out so the mark has clear space, and the bands fade as they spread.
const BANDS = [0.13, 0.1, 0.08, 0.065, 0.05, 0.04, 0.03].map((opacity, index) => ({
  size: Math.round(MARK_SIZE / RING_INNER_RATIO ** (index + 2)),
  opacity,
}));

/** The nested C bands, centred on the C of the mark beside them; purely decorative. */
function Bands() {
  return (
    <div aria-hidden className="pointer-events-none absolute -z-10" style={{ left: MARK_SIZE * RING_CENTRE_X, top: MARK_SIZE * RING_CENTRE_Y }}>
      {BANDS.map((band) => (
        <BrandMark
          key={band.size}
          part="ring"
          size={band.size}
          className="absolute max-w-none text-white"
          style={{ left: -band.size * RING_CENTRE_X, top: -band.size * RING_CENTRE_Y, opacity: band.opacity }}
        />
      ))}
    </div>
  );
}

/** The line under the mark: the check in progress, the move to Cognito, or the failure with a way back. */
function Status({ state, onSignIn, onRetry }: LoginScreenProps) {
  if (state === 'error') {
    return (
      <div role="alert" className="mt-10 w-full max-w-sm rounded-panel bg-panel p-5 text-left text-ink shadow-[0_24px_48px_-16px_rgb(4_22_44/0.55)]">
        <p className="text-body font-semibold text-blocked">{loginWords.errorTitle}</p>
        <p className="mt-1 text-body text-ink">{loginWords.errorBody}</p>
        <Button variant="outline" className="mt-4" onClick={onRetry}>{loginWords.retry}</Button>
      </div>
    );
  }
  return (
    <div className="mt-10 flex flex-col items-center gap-4">
      <p role="status" className="flex items-center gap-2 text-body text-white">
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
        {state === 'loading' ? loginWords.loading : loginWords.redirecting}
      </p>
      {state === 'signed-out' && (
        <button type="button" onClick={onSignIn} className="text-table text-white underline underline-offset-3 hover:text-rail-soft">
          {loginWords.fallback}
        </button>
      )}
    </div>
  );
}

/** The way in: the mark at the centre of its own bands, what Civic Zero does, the state, and what it is built on. */
export function LoginScreen(props: LoginScreenProps) {
  return (
    <div data-surface="rail" className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-signboard font-ui text-white">
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <div className="relative">
          <Bands />
          <BrandMark size={MARK_SIZE} />
        </div>
        <h1 className="mt-8 text-[2rem] leading-10 font-semibold">{loginWords.product}</h1>
        <p className="mt-2 text-title text-balance text-rail-soft">{loginWords.subtitle}</p>
        <Status {...props} />
      </main>

      <footer className="px-6 pb-6">
        <h2 className="sr-only">{loginWords.builtWith}</h2>
        <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-meta text-rail-soft">
          <li aria-hidden className="text-white">{loginWords.builtWith}</li>
          {loginWords.services.map((service) => {
            const ServiceIcon = SERVICE_ICONS[service];
            return (
              <li key={service} className="flex items-center gap-1.5">
                <ServiceIcon className="size-3.5 text-white" aria-hidden />
                {service}
              </li>
            );
          })}
        </ul>
      </footer>
    </div>
  );
}
