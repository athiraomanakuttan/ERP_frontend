import { CalendarOff } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/services/apiClient';
import { useAppSelector } from '@/store/hooks';

export interface UpcomingLeaveEntry {
  employeeId: string;
  employeeName: string;
  branchName?: string;
  date: string;
  dayOffset: 1 | 2;
}

function calendarLabel(date: string) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${date}T00:00:00.000Z`));
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0).toUpperCase()).join('');
}

export function UpcomingLeavePanel() {
  const employee = useAppSelector(state => state.auth.employee);
  const query = useQuery({
    queryKey: ['dashboard', 'upcoming-leave', employee?.id, Boolean(employee?.isAdmin)],
    queryFn: async (): Promise<UpcomingLeaveEntry[]> => {
      const { data } = await apiClient.get('/dashboard/upcoming-leave');
      return data.data;
    },
    enabled: Boolean(employee),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const entries = Array.isArray(query.data) ? query.data : [];
  const groups = ([1, 2] as const).map(offset => ({
    offset, entries: entries.filter(entry => entry.dayOffset === offset),
  })).filter(group => group.entries.length > 0);

  // Empty results are intentionally invisible; don't use a placeholder card.
  if (!groups.length) {
    return query.isError && employee?.isAdmin
      ? <button type="button" className="text-sm text-red-600" onClick={() => void query.refetch()}>Could not load upcoming leave. Retry</button>
      : null;
  }

  return (
    <section aria-labelledby="upcoming-leave-title" className="rounded-2xl border border-line bg-surface p-5 shadow-panel">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          <CalendarOff className="h-5 w-5" />
        </div>
        <div>
          <h3 id="upcoming-leave-title" className="text-base font-bold text-heading">Upcoming leave</h3>
          <p className="mt-0.5 text-xs text-subtle">Approved leave over the next two days · branch local dates</p>
        </div>
      </div>
      {query.isError && <p className="mb-3 text-xs text-red-600" role="status">Could not refresh. Showing the last available list. <button type="button" className="font-semibold underline" onClick={() => void query.refetch()}>Retry</button></p>}
      <div className={`grid gap-3 ${groups.length === 2 ? 'lg:grid-cols-2' : ''}`}>
        {groups.map(group => (
          <div key={group.offset} className="min-w-0 rounded-xl border border-line bg-muted/30 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-heading">{group.offset === 1 ? 'Tomorrow' : 'Day after tomorrow'}</h4>
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                {group.entries.length} {group.entries.length === 1 ? 'person' : 'people'} on leave
              </span>
            </div>
            <ul className="divide-y divide-line">
              {group.entries.map(entry => (
                <li key={`${entry.employeeId}-${entry.date}`} className="flex flex-wrap items-center gap-3 py-2.5 sm:flex-nowrap">
                  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">{initials(entry.employeeName)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold text-heading">{entry.employeeName}</p>
                    {entry.branchName && <p className="break-words text-xs text-subtle">{entry.branchName}</p>}
                  </div>
                  <span className="shrink-0 text-xs font-medium text-subtle">{calendarLabel(entry.date)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
