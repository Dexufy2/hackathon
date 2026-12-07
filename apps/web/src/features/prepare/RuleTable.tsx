import type { PolicyRule } from '@civic/core';
import { ruleFactWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { RuleSourceTag } from './RuleSourceTag';
import { ruleFacts } from './ruleFacts';

// One extracted rule as a compact key-value table: its kind and where it came from on top, then exactly the fields the
// rule carries. A field the reader left "Unknown" is set in the unknown tone, so open points stand out without colour
// alone carrying the meaning (the word itself says it).

/** Shows one rule's kind, source and fields as a definition list. */
export function RuleTable({ rule, className }: { rule: PolicyRule; className?: string }) {
  return (
    <div className={cn('rounded-control border border-hairline bg-subtle/70', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hairline px-3 py-2">
        <p className="text-table font-semibold text-ink">{ruleFactWords.kinds[rule.kind]}</p>
        <RuleSourceTag source={rule.source} />
      </div>
      <dl className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-x-4 px-3 py-1 text-table max-sm:grid-cols-1">
        {ruleFacts(rule).map((fact, index) => (
          <div key={`${fact.label}-${index}`} className="contents">
            <dt className="pt-1.5 text-ink-muted max-sm:pt-2">{fact.label}</dt>
            <dd
              className={cn(
                'pb-1.5 font-semibold text-ink sm:pt-1.5',
                fact.numeric && 'tabular-nums',
                fact.value === ruleFactWords.yesNo.unknown && 'text-unknown',
              )}
            >
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
