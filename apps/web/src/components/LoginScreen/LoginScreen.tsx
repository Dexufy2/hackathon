import type { ComponentType } from 'react';
import { Archive, ArrowRight, BrainCircuit, Cpu, Database, Globe, KeyRound, LoaderCircle, Lock, Network } from 'lucide-react';
import { BrandMark } from '@components/BrandMark/BrandMark';
import { Button } from '@components/ui/button';
import { loginWords } from '@constants/copy';

// The page a signed-out visitor sees. It is presentational only: App.tsx owns the session and passes the callbacks,
// so sign-in itself stays in services/auth.ts (Cognito Hosted UI, code flow with PKCE). There is no email or
// password field here on purpose: Cognito asks for them on its own page.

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

/** What the sign-in panel holds in each state: the button, the check in progress, or the failure with a way back. */
function PanelAction({ state, onSignIn, onRetry }: LoginScreenProps) {
  if (state === 'loading') {
    return (
      <p role="status" className="flex h-10 items-center gap-2 text-body text-ink-muted">
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
        {loginWords.loading}
      </p>
    );
  }
  if (state === 'error') {
    return (
      <div role="alert" className="rounded-md border border-blocked/40 bg-blocked-tint px-4 py-3">
        <p className="text-body font-semibold text-blocked">{loginWords.errorTitle}</p>
        <p className="mt-1 text-body text-ink">{loginWords.errorBody}</p>
        <Button variant="outline" className="mt-3" onClick={onRetry}>{loginWords.retry}</Button>
      </div>
    );
  }
  return (
    <>
      <Button className="w-full" onClick={onSignIn}>
        {loginWords.signIn}
        <ArrowRight data-icon="inline-end" aria-hidden />
      </Button>
      <p className="mt-3 text-meta text-ink-muted">{loginWords.signInNote}</p>
    </>
  );
}

/** The signed-out page: what Civic Zero does, a sign-in panel for the given state, and what it is built on. */
export function LoginScreen(props: LoginScreenProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-paper font-ui text-ink">
      <header className="border-b border-hairline bg-panel">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-6">
          <BrandMark size={32} className="text-signboard" />
          <span className="text-title">{loginWords.product}</span>
          <span className="hidden text-meta text-ink-muted sm:inline">{loginWords.tagline}</span>
        </div>
      </header>

      {/* Source order is intro, sign-in, steps, so on a phone the button sits right under the headline; from lg the
          steps move up under the intro and the panel takes the right column. */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-start items-start gap-10 px-6 py-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-16 lg:py-20">
        <div className="lg:col-start-1 lg:row-start-1">
          <h1 id="login-title" className="max-w-[18ch] text-[2rem] leading-10 font-semibold lg:text-[2.5rem] lg:leading-[3rem]">
            {loginWords.title}
          </h1>
          <p className="mt-4 max-w-[56ch] text-[1.0625rem] leading-7 text-ink-muted">{loginWords.lead}</p>
        </div>

        <section aria-labelledby="login-panel-title" className="rounded-[10px] border border-hairline bg-panel p-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <h2 id="login-panel-title" className="text-section font-semibold">{loginWords.panelTitle}</h2>
          <p className="mt-1 mb-5 text-body text-ink-muted">{loginWords.panelBody}</p>
          <PanelAction {...props} />
          <p className="mt-6 flex gap-2 border-t border-hairline pt-4 text-meta text-ink-muted">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {loginWords.privacy}
          </p>
        </section>

        <section aria-labelledby="login-steps-title" className="lg:col-start-1 lg:row-start-2">
          <h2 id="login-steps-title" className="text-meta text-ink-muted">{loginWords.stepsLabel}</h2>
          <ol className="mt-3 grid max-w-2xl gap-4 sm:grid-cols-3">
            {loginWords.steps.map((step, index) => (
              <li key={step.name} className="border-t-2 border-signboard pt-3">
                <p className="text-title">
                  <span className="mr-2 font-num text-signboard">{index + 1}</span>
                  {step.name}
                </p>
                <p className="mt-1 text-table text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-hairline bg-panel">
        <div className="mx-auto max-w-6xl px-6 py-6">
          <h2 className="text-meta text-ink-muted">{loginWords.builtWith}</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {loginWords.services.map((service) => {
              const ServiceIcon = SERVICE_ICONS[service];
              return (
                <li key={service} className="flex h-8 items-center gap-1.5 rounded-md border border-hairline bg-subtle px-2.5 text-table">
                  <ServiceIcon className="size-4 text-signboard" aria-hidden />
                  {service}
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-meta text-ink-muted">{loginWords.models}</p>
          <p className="mt-1 text-meta text-ink-muted">{loginWords.data}</p>
        </div>
      </footer>
    </div>
  );
}
