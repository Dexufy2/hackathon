import { ArrowRight, RotateCcw } from 'lucide-react';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';

const threshold = 2500;
const profiles = [
  { name: 'Rural farmer', income: 1270, hasDocuments: false, online: true },
  { name: 'Elderly pensioner', income: 940, hasDocuments: true, online: false },
  { name: 'Single mother', income: 1890, hasDocuments: false, online: true },
  { name: 'Factory worker', income: 2300, hasDocuments: true, online: true },
];

function assess(profile: (typeof profiles)[number], amended: boolean) {
  const eligible = profile.income <= threshold;
  const documented = profile.hasDocuments || amended;
  const reachable = profile.online || amended;
  return { eligible, accessible: eligible && documented && reachable, barrier: documented ? 'Digital access' : 'Missing income documents' };
}

export function PolicyDemo({ amended, onChange }: { amended: boolean; onChange: (amended: boolean) => void }) {
  const outcomes = profiles.map((profile) => ({ profile, before: assess(profile, false), after: assess(profile, amended) }));
  const eligible = outcomes.filter(({ after }) => after.eligible).length;
  const access = outcomes.filter(({ after }) => after.accessible).length;
  const regressions = outcomes.filter(({ before, after }) => before.accessible && !after.accessible).length;

  return (
    <section aria-label="Interactive policy stress test" className="relative flex h-full flex-col gap-4 rounded-[10px] border border-hairline bg-panel p-5 text-ink design:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-caption font-semibold text-signboard">Illustrative policy · Local rules only</p>
          <h3 className="mt-1 text-lg font-semibold">Test access to aid</h3>
        </div>
        <span className="whitespace-nowrap text-sm text-ink-muted">Income ≤ RM2,500</span>
      </div>
      <dl aria-live="polite" className="grid grid-cols-3 divide-x divide-hairline rounded-lg bg-subtle py-2">
        {[['Income-qualified', eligible], ['Can access aid', access], ['Facing barriers', eligible - access]].map(([label, value]) => (
          <div className="px-3" key={label}>
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="font-num text-2xl font-semibold text-signboard">{value}</dd>
          </div>
        ))}
      </dl>
      <table className="w-full text-left text-sm">
        <thead className="bg-subtle text-xs text-ink-muted">
          <tr>
            <th scope="col" className="px-3 py-2">Citizen profile</th>
            <th scope="col" className="px-2 py-2">Eligibility</th>
            <th scope="col" className="px-2 py-2">Access outcome</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {outcomes.map(({ profile, before, after }) => {
            const resolved = !before.accessible && after.accessible;
            return (
              <tr key={profile.name} className={cn('transition-colors duration-500 motion-reduce:transition-none', resolved && 'bg-[#eef6f3]')}>
                <th scope="row" className="px-3 py-2 font-semibold">{profile.name}</th>
                <td className="px-2 py-2">{after.eligible ? 'Qualified' : 'Ineligible'}</td>
                <td className={cn('px-2 py-2', !after.accessible && 'text-[#B42318]')}>
                  {resolved ? 'Barrier resolved' : after.accessible ? 'Can access aid' : after.barrier}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p aria-live="polite" className="text-xs leading-snug text-ink-muted">
        {amended
          ? `Access increased from 1 to ${access} of ${eligible}. ${regressions} access regressions across the same four profiles.`
          : 'Try accepting alternative income evidence and allowing in-person applications.'}
      </p>
      <div className="mt-auto flex items-center gap-3">
        {amended ? (
          <Button variant="outline" onClick={() => onChange(false)}><RotateCcw aria-hidden="true" /> Restore baseline</Button>
        ) : (
          <Button onClick={() => onChange(true)}>Apply amendment and retest <ArrowRight aria-hidden="true" /></Button>
        )}
      </div>
    </section>
  );
}
