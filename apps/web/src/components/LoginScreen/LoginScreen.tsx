import type { ComponentType } from 'react';
import { Archive, ArrowRight, BrainCircuit, Cpu, Database, Globe, KeyRound, LoaderCircle, Lock, Network } from 'lucide-react';
import { BrandMark } from '@components/BrandMark/BrandMark';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import { loginWords } from '@constants/copy';

// The page a signed-out visitor sees. It is presentational only: App.tsx owns the session and passes the callbacks,
// so sign-in itself stays in services/auth.ts (Cognito Hosted UI, code flow with PKCE). There is no email or
// password field here on purpose: Cognito asks for them on its own page.
//
// Layout: from the rail breakpoint the page is the app's own shape, a Signboard-blue column on the left (the same
// surface as the step rail the officer lands on after sign-in) and the sign-in panel on paper to the right. Below
// it the blue becomes a top band, and the steps move under the sign-in panel so the button stays near the top.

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
      <div role="alert" className="rounded-control border border-blocked/40 bg-blocked-tint px-4 py-3">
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

/**
 * Read, test, fix as a joined sequence. Each number sits in a small pill, the zero of the mark, and a line joins the
 * stops the way the step rail joins them inside the app. `tone` paints it for the blue column or for paper.
 */
function Steps({ tone, className }: { tone: 'rail' | 'paper'; className?: string }) {
  const onRail = tone === 'rail';
  return (
    <section aria-labelledby={`login-steps-${tone}`} className={className}>
      <h2 id={`login-steps-${tone}`} className="sr-only">{loginWords.stepsLabel}</h2>
      <ol>
        {loginWords.steps.map((step, index) => {
          const last = index === loginWords.steps.length - 1;
          return (
            <li key={step.name} className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 pb-6 last:pb-0">
              {!last && (
                <span aria-hidden className={cn('absolute top-9 bottom-1 left-3 w-0.5 -translate-x-1/2', onRail ? 'bg-rail-line' : 'bg-hairline')} />
              )}
              <span
                aria-hidden
                className={cn(
                  'flex h-8 w-[1.375rem] items-center justify-center rounded-full border-2 font-num text-meta',
                  onRail ? 'border-rail-soft text-white' : 'border-signboard text-signboard',
                )}
              >
                {index + 1}
              </span>
              <div className="pt-1">
                <h3 className={cn('text-title', onRail ? 'text-white' : 'text-ink')}>{step.name}</h3>
                <p className={cn('mt-1 max-w-[46ch] text-table', onRail ? 'text-rail-soft' : 'text-ink-muted')}>{step.body}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The signed-out page: what Civic Zero does, a sign-in panel for the given state, and what it is built on. */
export function LoginScreen(props: LoginScreenProps) {
  return (
    <main className="min-h-dvh bg-paper font-ui text-ink rail:grid rail:grid-cols-[minmax(0,1fr)_minmax(26rem,42%)]">
      <section
        data-surface="rail"
        aria-labelledby="login-title"
        className="relative isolate flex flex-col overflow-hidden bg-signboard px-6 pt-6 pb-8 text-white rail:min-h-dvh rail:px-12 rail:pt-10 rail:pb-10 xl:px-16 xl:pt-12"
      >
        {/* The C of the mark, very large and cropped by the corner: the one piece of decoration on the page. */}
        <BrandMark
          part="ring"
          size={720}
          className="pointer-events-none absolute -right-72 -bottom-80 -z-10 hidden text-white opacity-[0.07] rail:block"
        />
        <BrandMark
          part="ring"
          size={280}
          className="pointer-events-none absolute -top-16 -right-28 -z-10 text-white opacity-[0.07] rail:hidden"
        />

        <div className="flex items-center gap-3">
          <BrandMark size={44} className="shrink-0 rail:size-14" />
          <div>
            <p className="text-section text-white">{loginWords.product}</p>
            <p className="text-meta text-rail-soft">{loginWords.tagline}</p>
          </div>
        </div>

        <div className="mt-8 rail:my-auto rail:pt-16 rail:pb-12">
          <h1 id="login-title" className="max-w-[16ch] text-[1.75rem] leading-9 font-semibold text-balance rail:text-[2.25rem] rail:leading-[2.75rem] xl:text-[2.75rem] xl:leading-[3.25rem]">
            {loginWords.title}
          </h1>
          <p className="mt-4 max-w-[52ch] text-body text-rail-soft rail:text-[1.0625rem] rail:leading-7">{loginWords.lead}</p>
          <Steps tone="rail" className="mt-10 hidden rail:block" />
        </div>

        <p className="mt-6 hidden text-meta text-rail-soft rail:block">{loginWords.data}</p>
      </section>

      <div className="flex flex-col rail:min-h-dvh">
        <div className="flex flex-1 items-center justify-center px-6 py-8 rail:px-10 rail:py-12">
          <section aria-labelledby="login-panel-title" className="w-full max-w-[25rem] rounded-panel border border-hairline bg-panel p-6 rail:p-8">
            <h2 id="login-panel-title" className="text-screen font-semibold">{loginWords.panelTitle}</h2>
            <p className="mt-2 mb-6 text-body text-ink-muted">{loginWords.panelBody}</p>
            <PanelAction {...props} />
            <p className="mt-6 flex gap-2 border-t border-hairline pt-4 text-meta text-ink-muted">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {loginWords.privacy}
            </p>
          </section>
        </div>

        <Steps tone="paper" className="px-6 pb-10 rail:hidden" />

        <footer className="border-t border-hairline px-6 py-6 rail:px-10 rail:pb-10">
          <h2 className="text-meta text-ink-muted">{loginWords.builtWith}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 xl:grid-cols-3">
            {loginWords.services.map((service) => {
              const ServiceIcon = SERVICE_ICONS[service];
              return (
                <li key={service} className="flex items-center gap-2 text-table text-ink">
                  <ServiceIcon className="size-4 text-signboard" aria-hidden />
                  {service}
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-meta text-ink-muted">{loginWords.models}</p>
          <p className="mt-1 text-meta text-ink-muted rail:hidden">{loginWords.data}</p>
        </footer>
      </div>
    </main>
  );
}
