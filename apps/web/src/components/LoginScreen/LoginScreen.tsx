import type { ComponentType } from 'react';
import { Archive, ArrowRight, BrainCircuit, Cpu, Database, Globe, KeyRound, LoaderCircle, Lock, Network } from 'lucide-react';
import { BrandMark } from '@components/BrandMark/BrandMark';
import { Button } from '@components/ui/button';
import { loginWords } from '@constants/copy';

// The page a signed-out visitor sees. It is presentational only: App.tsx owns the session and passes the callbacks,
// so sign-in itself stays in services/auth.ts (Cognito Hosted UI, code flow with PKCE). There is no email or
// password field here on purpose: Cognito asks for them, and offers sign-up, on its own page.
//
// Layout: a full Signboard-blue page. Behind it, the C of the mark repeats outward in nested bands, all opening to
// the right, and the white sign-in card sits in that opening. The headline reads on the left. Below the rail
// breakpoint the headline stacks above the card.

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

// Each band's outer edge meets the next band's inner edge (the C's inner radius is 20.5/30 of its outer), so the
// rings nest without a gap. Brighter towards the middle, as a sign reads brighter where the light falls.
const BANDS = [
  { size: 2400, opacity: 0.04 },
  { size: 1640, opacity: 0.06 },
  { size: 1120, opacity: 0.08 },
  { size: 765, opacity: 0.1 },
] as const;
// Where the mark's centre sits inside its 64-unit box: the C is centred at (34.5, 32).
const CENTRE_X = 34.5 / 64;

/** The nested C bands, centred on the anchor the parent positions; purely decorative. */
function Bands() {
  return (
    <div aria-hidden className="pointer-events-none absolute -z-10 size-0">
      {BANDS.map((band) => (
        <BrandMark
          key={band.size}
          part="ring"
          size={band.size}
          className="absolute max-w-none text-white"
          style={{ left: -band.size * CENTRE_X, top: -band.size / 2, opacity: band.opacity }}
        />
      ))}
    </div>
  );
}

/** A greeting for the visitor's own clock: morning before noon, afternoon before six, then evening. */
function greeting(hour: number): string {
  if (hour < 12) return loginWords.greetings.morning;
  if (hour < 18) return loginWords.greetings.afternoon;
  return loginWords.greetings.evening;
}

/** What the card holds in each state: the button, the check in progress, or the failure with a way back. */
function PanelAction({ state, onSignIn, onRetry }: LoginScreenProps) {
  if (state === 'loading') {
    return (
      <p role="status" className="flex h-11 items-center gap-2 text-body text-ink-muted">
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
        {loginWords.loading}
      </p>
    );
  }
  if (state === 'error') {
    return (
      <div role="alert" className="rounded-control border border-blocked/40 bg-blocked-tint px-4 py-3">
        <p className="text-body font-semibold text-blocked">{loginWords.errorTitle}</p>
        <p className="mt-1 text-body text-ink">{loginWords.errorBody}</p>
        <Button variant="outline" className="mt-3" onClick={onRetry}>{loginWords.retry}</Button>
      </div>
    );
  }
  return (
    <>
      <Button className="h-11 w-full text-body" onClick={onSignIn}>
        {loginWords.signIn}
        <ArrowRight data-icon="inline-end" aria-hidden />
      </Button>
      <p className="mt-3 text-center text-meta text-ink-muted">{loginWords.signInNote}</p>
    </>
  );
}

/** The signed-out page: the headline on blue, a sign-in card for the given state, and what it is built on. */
export function LoginScreen(props: LoginScreenProps) {
  return (
    <div data-surface="rail" className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-signboard font-ui text-white">
      <div className="absolute top-24 right-0 rail:top-1/2 rail:right-[34%]">
        <Bands />
      </div>

      <header className="mx-auto flex w-full max-w-6xl items-center gap-3 px-6 pt-6 rail:px-10 rail:pt-8">
        <BrandMark size={40} />
        <span className="text-section text-white">{loginWords.product}</span>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-10 px-6 py-10 rail:grid-cols-[minmax(0,1fr)_25rem] rail:gap-16 rail:px-10 xl:gap-24">
        <section aria-labelledby="login-title">
          <h1 id="login-title" className="max-w-[15ch] text-[2rem] leading-10 font-semibold text-balance rail:text-[2.75rem] rail:leading-[3.25rem] xl:text-[3.25rem] xl:leading-[3.75rem]">
            {loginWords.title}
          </h1>
          <p className="mt-5 text-title text-white rail:text-section">{loginWords.subtitle}</p>
          <p className="mt-3 max-w-[50ch] text-body text-rail-soft rail:text-[1.0625rem] rail:leading-7">{loginWords.lead}</p>
        </section>

        <section
          aria-labelledby="login-panel-title"
          className="w-full rounded-panel bg-panel p-7 text-ink shadow-[0_24px_48px_-16px_rgb(4_22_44/0.55)] rail:p-9"
        >
          <p className="text-body text-ink-muted">{loginWords.hello}</p>
          <p className="text-screen font-semibold text-signboard">{greeting(new Date().getHours())}</p>
          <h2 id="login-panel-title" className="mt-6 text-title">{loginWords.panelTitle}</h2>
          <p className="mt-1 mb-6 text-body text-ink-muted">{loginWords.panelBody}</p>
          <PanelAction {...props} />
          <p className="mt-6 flex gap-2 border-t border-hairline pt-4 text-meta text-ink-muted">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {loginWords.privacy}
          </p>
          <p className="mt-4 text-center text-meta text-ink">{loginWords.newHere}</p>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-6 pb-6 rail:px-10 rail:pb-8">
        <h2 className="sr-only">{loginWords.builtWith}</h2>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-meta text-rail-soft">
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
