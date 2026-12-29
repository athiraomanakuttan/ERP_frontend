import { Clock3, UsersRound } from 'lucide-react';

export function formatTeamTime(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return '—';
  const n = Math.max(0, Math.floor(seconds));
  if (n > 0 && n < 60) return `${n}s`;
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

export function TaskTeamTimePanel({ totalSeconds, assigneeCount, onHistory }: {
  totalSeconds?: number; assigneeCount: number; onHistory: () => void;
}) {
  return (
    <section aria-label="Team work time" className="min-w-0 rounded-xl border border-primary-100 bg-primary-50/55 p-3 sm:p-3.5 dark:border-primary-500/20 dark:bg-primary-500/10">
      <p className="text-xs font-semibold text-primary-800 dark:text-primary-200">Team work time</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[24px] font-bold leading-none tracking-tight tabular-nums text-heading sm:text-[27px]" title="Combined automatic and manual time, including running sessions at last refresh">{formatTeamTime(totalSeconds)}</p>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-subtle"><UsersRound className="h-4 w-4 shrink-0" /> {assigneeCount} assigned</span>
      </div>
      <button type="button" onClick={onHistory} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-primary-300 bg-surface/60 px-2.5 py-2 text-xs font-semibold text-primary-700 hover:bg-primary-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500 dark:border-primary-500/50 dark:bg-surface/30 dark:text-primary-200 dark:hover:bg-primary-500/15">
        <Clock3 className="h-4 w-4 shrink-0" /> View work history
      </button>
    </section>
  );
}
