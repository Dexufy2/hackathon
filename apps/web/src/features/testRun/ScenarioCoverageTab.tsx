import { useId, useState } from 'react';
import { Circle, CircleCheck, CircleHelp, CircleMinus, CircleSlash, type LucideIcon } from 'lucide-react';
import type { CoverageReport, Factor, FactorKey, Outcome, PolicyModel, Situation } from '@civic/core';
import { stateNames } from '@constants/copy';
import { cn } from '@utils/cn';
import type { LevelRow, CoverageSummary, ScenarioCell, ScenarioMatrix, ScenarioStatus } from './scenarioCoverage';
import { defaultDimensions, levelTable, limitsOf, scenarioMatrix } from './scenarioCoverage';
import { EvidenceLabel, Section } from './Step3Parts';
import { OUTCOME_ORDER, coverageWords as w, factorNames, formatCount, levelWords, outcomeDefinitions } from './testRunCopy';

// The Scenario coverage tab: how much of the policy's scenario space the run reached. The summary keeps the run's
// saved coverage report as the source of truth, with the five statuses kept apart; the matrix crosses two of the run's
// own dimensions (chosen from the confirmed rules, and changeable), and a policy with fewer than two dimensions gets a
// table by circumstance instead. Untested scenarios are listed in plain words.

export interface ScenarioCoverageTabProps {
  model?: PolicyModel;
  factors: Factor[];
  cases: Parameters<typeof scenarioMatrix>[3];
  coverage: CoverageReport;
  summary: CoverageSummary;
}

const STATUS_LOOK: Record<ScenarioStatus, { Icon: LucideIcon; cell: string; ink: string; label: string }> = {
  tested: { Icon: CircleCheck, cell: 'border-can/40 bg-can-tint', ink: 'text-can', label: w.tested },
  not_tested: { Icon: Circle, cell: 'border-dashed border-control bg-panel', ink: 'text-ink-muted', label: w.notTested },
  insufficient: { Icon: CircleSlash, cell: 'border-hairline bg-disabled/60', ink: 'text-disabled-ink', label: w.insufficient },
  not_applicable: { Icon: CircleMinus, cell: 'border-hairline bg-subtle', ink: 'text-not-covered', label: w.notApplicable },
  inconclusive: { Icon: CircleHelp, cell: 'border-dashed border-unknown/50 bg-unknown-tint', ink: 'text-unknown', label: w.inconclusive },
};

const STATUS_ORDER: ScenarioStatus[] = ['tested', 'not_tested', 'insufficient', 'not_applicable', 'inconclusive'];

/** Names a state code for level words. */
function stateName(code: string): string {
  return stateNames[code as keyof typeof stateNames] ?? code;
}

/** Shows the Scenario coverage tab. */
export function ScenarioCoverageTab({ model, factors, cases, coverage, summary }: ScenarioCoverageTabProps) {
  const fallback = defaultDimensions(factors);
  const [dimensions, setDimensions] = useState<[FactorKey, FactorKey] | null>(fallback);
  const chosen = dimensions && factors.some((f) => f.key === dimensions[0]) && factors.some((f) => f.key === dimensions[1]) ? dimensions : fallback;
  const limits = model ? limitsOf(model) : {};
  const words = (factor: FactorKey, level: string) => levelWords(factor, level, limits, stateName);
  const matrix = model && chosen ? scenarioMatrix(model, factors, chosen, cases) : null;
  const levels = model && !chosen ? levelTable(model, factors, cases) : [];

  return (
    <div className="grid gap-8">
      <Section title={w.heading} aside={<EvidenceLabel kind="simulated" />}>
        <p className="max-w-[72ch] text-meta text-ink-muted">{w.lead}</p>
        <SummaryStrip summary={summary} />
        <Legend />
      </Section>

      {factors.length === 0 && <p className="text-table text-ink-muted">{w.noFactors}</p>}

      {matrix && chosen && (
        <Section title={w.matrixHeading}>
          <DimensionPicker factors={factors} chosen={chosen} onChange={setDimensions} />
          <Matrix matrix={matrix} words={words} />
        </Section>
      )}

      {levels.length > 0 && (
        <Section title={w.tableHeading}>
          <p className="text-meta text-ink-muted">{w.tableLead}</p>
          <LevelTable rows={levels} words={words} />
        </Section>
      )}

      <Section title={w.uncoveredHeading}>
        {coverage.uncovered.length === 0 ? (
          <p className="text-table text-ink-muted">{w.uncoveredNone}</p>
        ) : (
          <ul className="grid gap-1.5 text-table text-ink">
            {coverage.uncovered.map((situation) => (
              <li key={situationKey(situation)} className="flex items-start gap-2">
                <Circle aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-ink-muted" />
                {`${words(situation.a.factor, situation.a.level)} · ${words(situation.b.factor, situation.b.level)}`}
              </li>
            ))}
          </ul>
        )}
        <p className="text-meta text-ink-muted">{w.savedBasis(coverage.total, coverage.noData)}</p>
      </Section>
    </div>
  );
}

/** A stable key for one untested situation. */
function situationKey({ a, b }: Situation): string {
  return `${a.factor}:${a.level}|${b.factor}:${b.level}`;
}

/** The four counts with their shared, exclusive denominators: tested of testable, then what was not. */
function SummaryStrip({ summary }: { summary: CoverageSummary }) {
  return (
    <dl aria-label={w.summaryLabel} className="grid grid-cols-2 overflow-hidden rounded-panel border border-hairline sm:grid-cols-4 sm:divide-x sm:divide-hairline max-sm:gap-px max-sm:bg-hairline">
      <SummaryFigure value={`${formatCount(summary.tested)}`} label={w.tested} note={w.testedOf(summary.testable)} status="tested" />
      <SummaryFigure value={formatCount(summary.notTested)} label={w.notTested} status="not_tested" />
      <SummaryFigure value={formatCount(summary.insufficient)} label={w.insufficient} status="insufficient" />
      <SummaryFigure value={formatCount(summary.inconclusive)} label={w.inconclusive} status="inconclusive" />
    </dl>
  );
}

/** One summary count with its status sign. */
function SummaryFigure({ value, label, note, status }: { value: string; label: string; note?: string; status: ScenarioStatus }) {
  const look = STATUS_LOOK[status];
  return (
    <div className="grid min-w-0 content-start gap-1 bg-panel px-4 py-4">
      <dt className="order-2 inline-flex items-center gap-1.5 text-meta text-ink">
        <look.Icon aria-hidden="true" className={cn('size-3.5 shrink-0', look.ink)} />
        {label}
      </dt>
      <dd className="order-1 font-num text-count tabular-nums text-ink">{value}</dd>
      {note && <dd className="order-3 text-meta text-ink-muted">{note}</dd>}
    </div>
  );
}

/** The five statuses and what each means. */
function Legend() {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
      {STATUS_ORDER.map((status) => {
        const look = STATUS_LOOK[status];
        const meaning = status === 'not_applicable' ? `${w.definitions.not_applicable} ${w.notApplicableNone}` : w.definitions[status];
        return (
          <div key={status} className="flex items-start gap-2">
            <look.Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', look.ink)} />
            <div>
              <dt className="text-table font-semibold text-ink">{look.label}</dt>
              <dd className="text-meta text-ink-muted">{meaning}</dd>
            </div>
          </div>
        );
      })}
    </dl>
  );
}

/** Two selects for the rows and columns of the matrix, from the run's own dimensions. */
function DimensionPicker({ factors, chosen, onChange }: { factors: Factor[]; chosen: [FactorKey, FactorKey]; onChange: (next: [FactorKey, FactorKey]) => void }) {
  const rowsId = useId();
  const columnsId = useId();
  const select = 'h-9 min-w-0 rounded-control border border-control bg-panel px-2.5 text-table text-ink';
  /** Picks a new dimension for one side, swapping when it is already on the other. */
  const pick = (side: 0 | 1, key: FactorKey) => {
    const other = chosen[side === 0 ? 1 : 0];
    const next: [FactorKey, FactorKey] = side === 0 ? [key, key === other ? chosen[0] : other] : [key === other ? chosen[1] : other, key];
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1">
        <label htmlFor={rowsId} className="text-meta font-semibold text-ink-muted">{w.rows}</label>
        <select id={rowsId} value={chosen[0]} onChange={(event) => pick(0, event.target.value as FactorKey)} className={select}>
          {factors.map((factor) => <option key={factor.key} value={factor.key}>{factorNames[factor.key]}</option>)}
        </select>
      </div>
      <div className="grid gap-1">
        <label htmlFor={columnsId} className="text-meta font-semibold text-ink-muted">{w.columns}</label>
        <select id={columnsId} value={chosen[1]} onChange={(event) => pick(1, event.target.value as FactorKey)} className={select}>
          {factors.map((factor) => <option key={factor.key} value={factor.key}>{factorNames[factor.key]}</option>)}
        </select>
      </div>
    </div>
  );
}

/** The worst outcome present in a cell, for its one-word summary. */
function worstOf(outcomes: Record<Outcome, number>): Outcome | undefined {
  return (['blocked', 'unknown', 'excluded', 'route_open'] as Outcome[]).find((outcome) => outcomes[outcome] > 0);
}

/** The matrix itself: a real table, row headers down the side, each cell its count, status and outcome mix. */
function Matrix({ matrix, words }: { matrix: ScenarioMatrix; words: (factor: FactorKey, level: string) => string }) {
  const cellAt = (row: string, column: string) => matrix.cells.find((cell) => cell.row === row && cell.column === column);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] border-separate border-spacing-1.5 text-left text-table">
        <caption className="sr-only">{`${factorNames[matrix.rowKey]} by ${factorNames[matrix.columnKey]}`}</caption>
        <thead>
          <tr>
            <th scope="col" className="w-[22%] px-1 py-1 align-bottom text-meta font-semibold text-ink-muted">{factorNames[matrix.rowKey]}</th>
            {matrix.columns.map((column) => (
              <th key={column} scope="col" className="px-1 py-1 align-bottom text-meta font-semibold text-ink">{words(matrix.columnKey, column)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((row) => (
            <tr key={row}>
              <th scope="row" className="px-1 py-1 text-meta font-semibold text-ink">{words(matrix.rowKey, row)}</th>
              {matrix.columns.map((column) => {
                const cell = cellAt(row, column);
                return <td key={column} className="p-0">{cell && <MatrixCell cell={cell} />}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One scenario: its citizens, its status in words and its worst outcome. */
function MatrixCell({ cell }: { cell: ScenarioCell }) {
  const look = STATUS_LOOK[cell.status];
  const worst = worstOf(cell.outcomes);
  return (
    <div className={cn('grid min-h-[4.5rem] content-start gap-0.5 rounded-control border px-2.5 py-2', look.cell)}>
      <span className="font-num text-title tabular-nums text-ink">{formatCount(cell.count)}</span>
      <span className={cn('inline-flex items-center gap-1 text-caption font-semibold', look.ink)}>
        <look.Icon aria-hidden="true" className="size-3 shrink-0" />
        {look.label}
      </span>
      {worst && cell.status === 'tested' && (
        <span className="text-caption text-ink-muted">{`Worst: ${outcomeDefinitions[worst].label}`}</span>
      )}
    </div>
  );
}

/** Scenarios by circumstance, for a policy with one dimension. */
function LevelTable({ rows, words }: { rows: LevelRow[]; words: (factor: FactorKey, level: string) => string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[30rem] border-collapse text-left text-table">
        <thead>
          <tr className="border-b border-hairline text-meta text-ink-muted">
            <th scope="col" className="py-2 pr-3 font-semibold">{w.dimensionColumn}</th>
            <th scope="col" className="py-2 pr-3 font-semibold">{w.levelColumn}</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">{w.citizensColumn}</th>
            <th scope="col" className="py-2 font-semibold">{w.statusColumn}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const look = STATUS_LOOK[row.status];
            return (
              <tr key={`${row.factor}:${row.level}`} className="border-b border-hairline/70 last:border-b-0">
                <td className="py-2 pr-3 text-ink-muted">{factorNames[row.factor]}</td>
                <th scope="row" className="py-2 pr-3 text-left font-normal text-ink">{words(row.factor, row.level)}</th>
                <td className="py-2 pr-3 text-right font-num tabular-nums text-ink">{formatCount(row.count)}</td>
                <td className="py-2">
                  <span className={cn('inline-flex items-center gap-1.5 text-meta font-semibold', look.ink)}>
                    <look.Icon aria-hidden="true" className="size-3.5" />
                    {look.label}
                  </span>
                  {row.count > 0 && (
                    <span className="ml-2 text-meta text-ink-muted">
                      {OUTCOME_ORDER.filter((outcome) => row.outcomes[outcome] > 0).map((outcome) => `${outcomeDefinitions[outcome].label} ${row.outcomes[outcome]}`).join(' · ')}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
