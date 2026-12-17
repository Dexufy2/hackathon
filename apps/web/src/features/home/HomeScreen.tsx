import { useState } from 'react';
import { ArrowRight, Ellipsis, FileText } from 'lucide-react';
import { AlertDialog, DropdownMenu } from 'radix-ui';
import { Link, useNavigate } from 'react-router';
import { Button } from '@components/ui/button';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { deleteProject } from '@services/projectApi';
import { stepNames, stepOrder } from '@constants/copy';
import { cn } from '@utils/cn';
import { SAMPLE_POLICIES, samplePolicyThumbnailUrl } from './samplePolicies';
import { policiesByModified } from './policyCheckSearch';
import type { TestListStatus, TestRow } from './useTestList';
import { readableName } from '@utils/readableName';

export interface HomeScreenProps {
  tests: TestRow[];
  listStatus: TestListStatus;
  onRetryList: () => void;
  onDeleted?: () => void;
}

const surface = 'rounded-[10px] border border-hairline bg-panel';
const heading = 'text-lg font-semibold text-ink';
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

function readableDay(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Unavailable';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return day.format(date);
}

function destination(row: TestRow) {
  const root = `/projects/${encodeURIComponent(row.id)}`;
  return row.facts?.dashboard ? `${root}/${row.facts.dashboard.step}` : root;
}

function metadata(row: TestRow) {
  const facts = row.facts?.dashboard;
  return [facts?.scope, facts?.version ? `Version ${facts.version}` : undefined].filter(Boolean).join(' · ');
}

function Progress({ row, compact = false }: { row: TestRow; compact?: boolean }) {
  const facts = row.facts?.dashboard;
  if (!facts) return <span className="text-ink-muted">{row.detail === 'loading' ? 'Loading progress…' : 'Progress unavailable'}</span>;
  const current = stepOrder.indexOf(facts.step) + 1;
  return (
    <div>
      <ol aria-label="Assessment progress" className={cn('grid grid-cols-7 gap-1.5', compact ? 'w-36' : 'gap-3')}>
        {stepOrder.map((step) => {
          const name = stepNames[step];
          const state = facts.states[step];
          const label = `${name} · ${state === 'done' ? 'Completed' : state === 'current' ? 'Current' : 'Pending'}`;
          return (
            <li key={step} aria-current={state === 'current' ? 'step' : undefined} className="group relative min-w-0">
              {compact ? (
                <>
                  <span tabIndex={0} aria-label={label} className={cn('block h-2 rounded-xs border', state === 'done' ? 'border-signboard bg-signboard' : state === 'current' ? 'border-signboard bg-[#EAF0F7]' : 'border-transparent bg-[#E4E7EC]')} />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-1 text-xs text-white group-hover:block group-focus-within:block">{label}</span>
                </>
              ) : (
                <span aria-label={label} className={cn('flex items-center gap-2 text-sm', state === 'current' ? 'font-semibold text-signboard' : 'text-ink-muted')}>
                  <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full border', state === 'done' ? 'border-signboard bg-signboard' : state === 'current' ? 'border-signboard bg-panel' : 'border-[#E4E7EC] bg-[#E4E7EC]')} />
                  {name}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {compact && <span className="mt-1.5 block text-meta text-ink-muted">Stage {current} of {stepOrder.length}</span>}
    </div>
  );
}

function FeaturedPolicy({ row }: { row: TestRow }) {
  const facts = row.facts?.dashboard;
  const sample = SAMPLE_POLICIES.find((policy) => policy.fileName === row.facts?.pdfName);
  const open = row.facts?.openIssues ?? 0;
  const critical = facts?.critical ?? 0;
  return (
    <div className={surface}>
      <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-6 px-6 py-6">
        <div className="grid h-26 place-items-center rounded-lg border border-hairline bg-subtle text-signboard" title={row.facts?.pdfName}>
          {sample ? (
            <img src={samplePolicyThumbnailUrl(sample)} alt="First-page document preview" width={61} height={86} className="h-[86px] w-[61px] rounded-sm border border-hairline object-contain" />
          ) : <FileText aria-hidden="true" className="size-8" strokeWidth={1.4} />}
        </div>
        <div className="min-w-0">
          {row.lastOpened && <p className="mb-1 text-meta text-ink-muted">Last opened <time dateTime={row.lastOpened}>{readableDay(row.lastOpened).toLowerCase()}</time></p>}
          <h3 className="text-[27px] leading-tight font-semibold text-ink">{readableName(row.name)}</h3>
          {metadata(row) && <p className="mt-1 truncate text-sm text-ink-muted" title={metadata(row)}>{metadata(row)}</p>}
          <p className="mt-2 text-sm text-ink">
            {facts?.tested
              ? `${open} unresolved ${open === 1 ? 'issue' : 'issues'}${critical ? `, including ${critical} critical` : ''}.`
              : row.facts?.status}
          </p>
        </div>
        <Button asChild><Link to={destination(row)}>{facts?.action ?? 'Continue'} <ArrowRight aria-hidden="true" /></Link></Button>
      </div>
      <div className="border-t border-hairline px-6 py-4"><Progress row={row} /></div>
    </div>
  );
}

function RecentRow({ row, onDeleted }: { row: TestRow; onDeleted?: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    setDeleting(true);
    setError('');
    const result = await deleteProject(row.id);
    setDeleting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setConfirm(false);
    onDeleted?.();
  };
  const navigate = useNavigate();
  const facts = row.facts?.dashboard;
  const modified = facts?.modified ?? row.createdAt;
  const href = destination(row);
  return (
    <tr className="h-19 cursor-pointer border-t border-hairline hover:bg-panel-hover" onClick={(event) => {
      if (!(event.target as HTMLElement).closest('a, button, [tabindex], [role="menuitem"]')) void navigate(href);
    }}>
      <td className="w-[36%] px-5 py-3">
        <div className="flex items-center gap-3">
          <FileText aria-hidden="true" className="size-[18px] shrink-0 text-signboard" />
          <div className="min-w-0">
            <Link className="font-semibold text-ink hover:underline" to={href}>{readableName(row.name)}</Link>
            {metadata(row) && <p className="mt-0.5 line-clamp-2 text-meta text-ink-muted">{metadata(row)}</p>}
          </div>
        </div>
      </td>
      <td className="px-4 py-3"><Progress row={row} compact /></td>
      <td className="px-4 py-3">
        {facts?.tested ? (
          <>
            <div className="font-semibold tabular-nums">{row.facts?.openIssues}</div>
            <div className={cn('text-meta', facts.critical ? 'text-[#B42318]' : 'text-ink-muted')}>{facts.critical ? `${facts.critical} critical` : 'No critical issues'}</div>
          </>
        ) : <span className="text-ink-muted">{facts ? 'Not tested' : row.detail === 'loading' ? 'Loading…' : 'Unavailable'}</span>}
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-ink-muted"><time dateTime={modified}>{readableDay(modified)}</time></td>
      <td className="px-5 py-3 text-right" onClick={(event) => event.stopPropagation()}>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${readableName(row.name)}`}><Ellipsis aria-hidden="true" /></Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={5} className="z-30 min-w-36 rounded-lg border border-hairline bg-panel p-1 text-sm shadow-sm">
              <DropdownMenu.Item className="cursor-pointer rounded px-3 py-2 text-[#B42318] outline-none data-highlighted:bg-subtle" onSelect={() => { setError(''); setConfirm(true); }}>Delete policy</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        <AlertDialog.Root open={confirm} onOpenChange={(open) => { if (!deleting) setConfirm(open); }}>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 z-30 bg-ink/40" />
            <AlertDialog.Content className="fixed top-1/2 left-1/2 z-40 w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-panel border border-hairline bg-panel p-6 text-left shadow-lg">
              <AlertDialog.Title className={heading}>Delete policy?</AlertDialog.Title>
              <AlertDialog.Description className="mt-2 text-sm text-ink-muted">
                {readableName(row.name)} and its assessment will be removed from your workspace.
              </AlertDialog.Description>
              {error && <p role="alert" className="mt-3 text-sm text-[#B42318]">{error}</p>}
              <div className="mt-5 flex justify-end gap-2">
                <AlertDialog.Cancel asChild><Button variant="outline" disabled={deleting}>Cancel</Button></AlertDialog.Cancel>
                <Button variant="destructive" onClick={() => void remove()} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete policy'}</Button>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </td>
    </tr>
  );
}

export function HomeScreen({ tests, listStatus, onRetryList, onDeleted }: HomeScreenProps) {
  const byModified = policiesByModified(tests);
  const unfinished = byModified.filter((row) => row.facts && !row.facts.hasReport);
  const featured = unfinished.sort((a, b) => (b.lastOpened ?? '').localeCompare(a.lastOpened ?? ''))[0];
  const recent = byModified.filter((row) => row.id !== featured?.id).slice(0, 5);
  const loading = listStatus === 'loading' || tests.some((row) => row.detail === 'loading');

  return (
    <div className="flex flex-col gap-7 md:px-3">
      <section aria-labelledby="continue-working">
        <h2 id="continue-working" className={cn(heading, 'mb-3')}>Continue working</h2>
        {listStatus === 'failed' ? (
          <div className={surface}><EmptyState title="Could not load policies" action={<Button variant="outline" onClick={onRetryList}>Try again</Button>} /></div>
        ) : loading ? <div className={surface}><LoadingRows rows={2} className="p-6" /></div>
          : featured ? <FeaturedPolicy row={featured} />
            : <p className={cn(surface, 'px-6 py-5 text-sm text-ink-muted')}>{tests.some((row) => row.detail === 'failed') ? 'Some policy details could not be loaded.' : 'No unfinished policy checks.'}</p>}
      </section>
      <section aria-labelledby="recent-policies">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="recent-policies" className={heading}>Recent policies</h2>
          {listStatus === 'ready' && <Link to="/policies" className="inline-flex items-center gap-2 text-sm font-semibold text-signboard hover:underline">View all policies ({tests.length}) <ArrowRight aria-hidden="true" className="size-4" /></Link>}
        </div>
        {loading ? <div className={surface}><LoadingRows rows={3} className="p-5" /></div> : recent.length > 0 ? (
          <PolicyTable rows={recent} onDeleted={onDeleted} />
        ) : listStatus === 'ready' && <p className={cn(surface, 'px-6 py-5 text-sm text-ink-muted')}>No other recent policies.</p>}
      </section>
    </div>
  );
}

export function PolicyTable({ rows, onDeleted }: { rows: TestRow[]; onDeleted?: () => void }) {
  return (
    <div className={surface}>
      <table className="w-full text-left text-sm text-ink">
        <thead className="bg-[#F1F3F6] text-xs font-semibold text-ink-muted">
          <tr>
            <th scope="col" className="rounded-tl-[9px] px-5 py-3">Policy</th>
            <th scope="col" className="px-4 py-3">Progress</th>
            <th scope="col" className="px-4 py-3">Unresolved issues</th>
            <th scope="col" className="px-4 py-3">Last modified</th>
            <th scope="col" className="rounded-tr-[9px] px-5 py-3 text-right">Management</th>
          </tr>
        </thead>
        <tbody>{rows.map((row) => <RecentRow key={row.id} row={row} onDeleted={onDeleted} />)}</tbody>
      </table>
    </div>
  );
}
