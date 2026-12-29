import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/atoms/Button';
import { Badge } from '@/components/atoms/Badge';
import { Select } from '@/components/atoms/Select';
import { FormField } from '@/components/molecules/FormField';
import { Spinner } from '@/components/atoms/Spinner';
import { ErrorText } from '@/components/atoms/ErrorText';
import { checkIn, checkOut, startBreak, endBreak, myToday, myHistory, teamHistory, teamEmployees } from '@/features/attendance/attendanceService';
import { totalWorkedSeconds, sessionWorkedSeconds, formatDuration, isOnBreak } from '@/features/attendance/attendanceMath';
import { useAppSelector } from '@/store/hooks';
import { AttendanceSession } from '@/types/entities';

function localDateString(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function todayStr() {
  return localDateString(new Date());
}
function daysAgoStr(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return localDateString(d);
}
function employeeName(session: AttendanceSession) {
  if (typeof session.employee === 'string') return session.employee;
  return `${session.employee.firstName} ${session.employee.lastName ?? ''}`.trim();
}
function employeeId(session: AttendanceSession) {
  return typeof session.employee === 'string' ? session.employee : session.employee._id;
}
function timeLabel(value?: string | null, timezone?: string) {
  if (!value) return '—';
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', ...(timezone ? { timeZone: timezone } : {}) });
}
function mutationErrorMessage(error: unknown) {
  const e = error as { response?: { data?: { message?: string } }; message?: string } | null;
  return e?.response?.data?.message || e?.message || 'Something went wrong. Please try again.';
}

interface DailyAttendanceSummary {
  key: string;
  employeeId: string;
  employeeName: string;
  workDate: string;
  sessions: AttendanceSession[];
  firstCheckIn: string;
  lastCheckOut?: string | null;
  timezone?: string;
  isWorking: boolean;
  breakCount: number;
  workedSeconds: number;
  checkInCount: number;
  checkOutCount: number;
}

export function AttendancePage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const currentUser = useAppSelector((s) => s.auth.employee);
  const permissions = currentUser?.permissionKeys ?? [];
  const hasEmployeeScope = permissions.some((key) => ['employees:view', 'employees:view_assigned', 'employees:view_all'].includes(key));
  const canViewTeam = Boolean(currentUser?.isAdmin || (permissions.includes('attendance:view') && hasEmployeeScope));
  const requestedTab = searchParams.get('tab');
  const [tab, setTab] = useState<'mine' | 'team'>(() => requestedTab === 'team' && canViewTeam ? 'team' : 'mine');
  const [from, setFrom] = useState(searchParams.get('from') ?? daysAgoStr(6));
  const [to, setTo] = useState(searchParams.get('to') ?? todayStr());
  const [teamEmployee, setTeamEmployee] = useState('');
  const [expandedDay, setExpandedDay] = useState<string | null>(null);

  const todayQuery = useQuery({ queryKey: ['attendance-today'], queryFn: myToday, refetchInterval: 15_000, refetchOnWindowFocus: true, staleTime: 0 });
  const todaySessions = todayQuery.data?.sessions ?? [];
  const isLoading = todayQuery.isPending;
  const workDate = todayQuery.data?.workDate ?? todayStr();
  const [customRange, setCustomRange] = useState(Boolean(searchParams.get("from") || searchParams.get("to")));
  useEffect(() => {
    if (!todayQuery.data || customRange) return;
    const day = new Date(`${workDate}T12:00:00`);
    day.setDate(day.getDate() - 6);
    setFrom(localDateString(day));
    setTo(workDate);
  }, [workDate, customRange, todayQuery.data]);
  const historyQuery = useQuery({ queryKey: ['attendance-history', from, to], queryFn: () => myHistory(from, to), refetchInterval: 15_000, enabled: !!todayQuery.data });
  const historyLoading = historyQuery.isPending;
  const historySessions = useMemo(() => {
    const historical = historyQuery.data ?? [];
    if (!todayQuery.data) return historical;
    return [...historical.filter(s => s.workDate !== workDate), ...(workDate >= from && workDate <= to ? todayQuery.data.sessions : [])];
  }, [historyQuery.data, todayQuery.data, workDate, from, to]);

  const { data: employeeOptions = [] } = useQuery({
    queryKey: ['attendance-employee-options'],
    queryFn: teamEmployees,
    enabled: canViewTeam,
    staleTime: 60_000,
  });

  const teamQuery = useQuery({
    queryKey: ['attendance-team-history', from, to, teamEmployee],
    queryFn: () => teamHistory(from, to, teamEmployee || undefined),
    enabled: canViewTeam && tab === 'team',
    refetchInterval: 15_000,
  });

  const { data: teamSessions = [], isLoading: teamLoading } = teamQuery;
  const openSession = todaySessions.find((s) => !s.checkOutTime);
  const onBreak = openSession ? isOnBreak(openSession) : false;
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (!openSession || onBreak) return;
    const interval = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(interval);
  }, [openSession, onBreak]);

  const todayTotalSeconds = totalWorkedSeconds(todaySessions);
  const todaySorted = useMemo(() => [...todaySessions].sort((a,b) => new Date(a.checkInTime).getTime() - new Date(b.checkInTime).getTime()), [todaySessions]);
  const todayFirstCheckIn = todaySorted[0]?.checkInTime;
  const todayLastCheckOut = [...todaySorted].reverse().find((s) => s.checkOutTime)?.checkOutTime;

  async function invalidateToday(session: AttendanceSession) {
    await queryClient.cancelQueries({ queryKey: ['attendance-today'] });
    // Update the same source used by the top card and today's history immediately.
    queryClient.setQueryData<Awaited<ReturnType<typeof myToday>>>(['attendance-today'], old => old && old.workDate === session.workDate ? { ...old, sessions: [...old.sessions.filter(s => s._id !== session._id), session] } : old);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] }),
      queryClient.invalidateQueries({ queryKey: ['attendance-history'] }),
    ]);
    queryClient.invalidateQueries({ queryKey: ['attendance-team-history'] });
    queryClient.invalidateQueries({ queryKey: ['current-timer'] });
    queryClient.invalidateQueries({ queryKey: ['task-total-time'] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['work-time'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-report'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }

  const refreshAfterConflict = () => Promise.all(['attendance-today','attendance-history','attendance-team-history','current-timer','task-total-time','tasks','projects','work-time','analytics-report','dashboard'].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
  const checkInMutation = useMutation({ mutationFn: checkIn, onSuccess: invalidateToday, onError: refreshAfterConflict });
  const checkOutMutation = useMutation({ mutationFn: checkOut, onSuccess: invalidateToday, onError: refreshAfterConflict });
  const startBreakMutation = useMutation({ mutationFn: startBreak, onSuccess: invalidateToday, onError: refreshAfterConflict });
  const endBreakMutation = useMutation({ mutationFn: endBreak, onSuccess: invalidateToday, onError: refreshAfterConflict });
  const mutationPending = checkInMutation.isPending || checkOutMutation.isPending || startBreakMutation.isPending || endBreakMutation.isPending;
  const mutationError = checkInMutation.error || checkOutMutation.error || startBreakMutation.error || endBreakMutation.error;

  const historyByDay = useMemo(() => {
    const groups = new Map<string, typeof historySessions>();
    for (const s of historySessions) {
      const list = groups.get(s.workDate) ?? [];
      list.push(s);
      groups.set(s.workDate, list);
    }
    return Array.from(groups.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [historySessions]);

  const teamDailyRows = useMemo<DailyAttendanceSummary[]>(() => {
    const groups = new Map<string, AttendanceSession[]>();
    for (const session of teamSessions) {
      const key = `${employeeId(session)}:${session.workDate}`;
      const list = groups.get(key) ?? [];
      list.push(session);
      groups.set(key, list);
    }

    return Array.from(groups.entries())
      .map(([key, sessions]) => {
        const sorted = [...sessions].sort((a, b) => new Date(a.checkInTime).getTime() - new Date(b.checkInTime).getTime());
        const closed = sorted.filter((s) => Boolean(s.checkOutTime));
        const isWorking = sorted.some((s) => !s.checkOutTime);
        const lastClosed = closed.length ? closed.reduce((latest, s) => {
          if (!latest.checkOutTime) return s;
          return new Date(s.checkOutTime!).getTime() > new Date(latest.checkOutTime).getTime() ? s : latest;
        }) : undefined;
        return {
          key,
          employeeId: employeeId(sorted[0]),
          employeeName: employeeName(sorted[0]),
          workDate: sorted[0].workDate,
          sessions: sorted,
          firstCheckIn: sorted[0].checkInTime,
          lastCheckOut: lastClosed?.checkOutTime,
          timezone: typeof sorted[0].employee !== "string" && typeof sorted[0].employee.branch === "object" ? sorted[0].employee.branch?.timezone : undefined,
          isWorking,
          breakCount: sorted.reduce((count, s) => count + s.breaks.length, 0),
          workedSeconds: totalWorkedSeconds(sorted),
          checkInCount: sorted.length,
          checkOutCount: closed.length,
        };
      })
      .sort((a, b) => {
        if (a.workDate !== b.workDate) return a.workDate < b.workDate ? 1 : -1;
        return a.employeeName.localeCompare(b.employeeName);
      });
  }, [teamSessions]);

  return (
    <div className="space-y-6">
      {canViewTeam && (
        <div className="inline-flex rounded-md bg-muted p-1">
          <button className={`rounded px-3 py-1.5 text-sm font-medium ${tab === 'mine' ? 'bg-surface text-heading shadow-sm' : 'text-subtle'}`} onClick={() => setTab('mine')}>My Attendance</button>
          <button className={`rounded px-3 py-1.5 text-sm font-medium ${tab === 'team' ? 'bg-surface text-heading shadow-sm' : 'text-subtle'}`} onClick={() => setTab('team')}>{currentUser?.isAdmin ? 'All Employees' : 'Assigned Employees'}</button>
        </div>
      )}

      {tab === 'mine' ? (
        <>
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm text-subtle">Today's status {todayQuery.data && <span className="text-xs text-faint">· {todayQuery.data.workDate} · {todayQuery.data.timezone}</span>}</p>
                <div className="mt-1 flex items-center gap-2">
                  {isLoading ? <Spinner className="h-5 w-5" /> : openSession ? <Badge tone={onBreak ? 'warning' : 'success'}>{onBreak ? 'On Break' : 'Checked In'}</Badge> : <Badge tone="neutral">{todayQuery.isError ? 'Unavailable' : todaySessions.length ? 'Checked Out' : 'Not checked in'}</Badge>}
                  <span className="text-2xl font-semibold tabular-nums text-heading">{todayQuery.data ? formatDuration(todayTotalSeconds) : "—"}</span>
                  <span className="text-sm text-faint">worked today</span>
                </div>
              </div>
              <div className="flex gap-2">
                {!isLoading && !todayQuery.isError && !openSession && <Button disabled={mutationPending} onClick={() => checkInMutation.mutate()} isLoading={checkInMutation.isPending}>Check In</Button>}
                {!todayQuery.isError && openSession && !onBreak && <><Button variant="secondary" disabled={mutationPending} onClick={() => startBreakMutation.mutate()} isLoading={startBreakMutation.isPending}>Start Break</Button><Button variant="danger" disabled={mutationPending} onClick={() => checkOutMutation.mutate()} isLoading={checkOutMutation.isPending}>Check Out</Button></>}
                {!todayQuery.isError && openSession && onBreak && <Button disabled={mutationPending} onClick={() => endBreakMutation.mutate()} isLoading={endBreakMutation.isPending}>End Break</Button>}
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-muted/60 px-4 py-3"><p className="text-xs text-faint">Check in time</p><p className="mt-1 font-semibold text-heading">{timeLabel(todayFirstCheckIn, todayQuery.data?.timezone)}</p></div><div className="rounded-xl bg-muted/60 px-4 py-3"><p className="text-xs text-faint">Check out time</p><p className="mt-1 font-semibold text-heading">{openSession ? 'Working' : timeLabel(todayLastCheckOut, todayQuery.data?.timezone)}</p></div></div>
            {todayQuery.isError && <button className="mt-3 text-sm text-red-500" onClick={() => void todayQuery.refetch()}>Could not load current attendance. Retry</button>}
            {mutationError && <ErrorText>{mutationErrorMessage(mutationError)}</ErrorText>}
            {openSession && onBreak && <p className="mt-2 text-xs text-faint">End the break before checking out. Any running task was paused when the break started.</p>}
          </div>

          <div className="space-y-3">
            <DateFilters from={from} to={to} onFrom={value => { setCustomRange(true); setFrom(value); }} onTo={value => { setCustomRange(true); setTo(value); }} title="History" />
            {historyQuery.isError ? <button className="text-sm text-red-500" onClick={() => void historyQuery.refetch()}>Could not load history. Retry</button> : historyLoading ? <Spinner className="mx-auto" /> : historyByDay.length === 0 ? <Empty label="No attendance records in this range." /> : (
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
                {historyByDay.map(([date, sessions]) => { const sorted = [...sessions].sort((a,b)=>new Date(a.checkInTime).getTime()-new Date(b.checkInTime).getTime()); const lastOut=[...sorted].reverse().find(s=>s.checkOutTime)?.checkOutTime; return <div key={date} className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-[1.3fr_1fr_1fr_1fr]"><span className="font-medium text-body">{new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span className="text-subtle">In: <b className="text-heading">{timeLabel(sorted[0]?.checkInTime, todayQuery.data?.timezone)}</b></span><span className="text-subtle">Out: <b className="text-heading">{(date === workDate && sorted.some(s=>!s.checkOutTime))?'Working':timeLabel(lastOut, todayQuery.data?.timezone)}</b></span><span className="font-medium text-heading">{formatDuration(totalWorkedSeconds(sessions))}</span></div>})}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4 shadow-panel">
            <div><label className="mb-1 block text-xs font-medium text-faint">Employee</label><Select className="w-56" value={teamEmployee} onChange={(e) => setTeamEmployee(e.target.value)}><option value="">{currentUser?.isAdmin ? 'All employees' : 'All assigned employees'}</option>{employeeOptions.map((employee) => <option key={employee._id} value={employee._id}>{employee.firstName} {employee.lastName ?? ''}</option>)}</Select></div>
            <div><label className="mb-1 block text-xs font-medium text-faint">From</label><FormField id="team-from" label="" type="date" value={from} onChange={(e) => { setCustomRange(true); setFrom(e.target.value); }} /></div>
            <div><label className="mb-1 block text-xs font-medium text-faint">To</label><FormField id="team-to" label="" type="date" value={to} onChange={(e) => { setCustomRange(true); setTo(e.target.value); }} /></div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-line">
                    {['Employee', 'Date', 'First check in', 'Last check out', 'Breaks', 'Working time', 'Sessions'].map((header) => (
                      <th key={header} className="px-4 py-3 text-left text-xs font-medium text-subtle">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {teamQuery.isError ? (<tr><td colSpan={7} className="p-6 text-center"><button className="text-red-500" onClick={() => void teamQuery.refetch()}>Could not load attendance. Retry</button></td></tr>) : teamLoading ? (
                    <tr><td colSpan={7} className="px-4 py-16 text-center"><Spinner className="mx-auto" /></td></tr>
                  ) : teamDailyRows.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-16 text-center text-sm text-faint">No attendance records in this range</td></tr>
                  ) : teamDailyRows.map((row) => {
                    const expanded = expandedDay === row.key;
                    return (
                      <FragmentRow key={row.key}>
                        <tr
                          className="cursor-pointer transition-colors hover:bg-surface-hover"
                          onClick={() => setExpandedDay(expanded ? null : row.key)}
                          aria-expanded={expanded}
                        >
                          <td className="px-4 py-3 font-medium text-heading">{row.employeeName}</td>
                          <td className="px-4 py-3 text-body">{new Date(`${row.workDate}T00:00:00`).toLocaleDateString()}</td>
                          <td className="px-4 py-3 text-body">{timeLabel(row.firstCheckIn, row.timezone)}</td>
                          <td className="px-4 py-3 text-body">{row.isWorking ? <Badge tone="success">Working</Badge> : timeLabel(row.lastCheckOut, row.timezone)}</td>
                          <td className="px-4 py-3 text-body">{row.breakCount}</td>
                          <td className="px-4 py-3 font-medium tabular-nums text-heading">{formatDuration(row.workedSeconds)}</td>
                          <td className="px-4 py-3 text-body"><span className="font-medium">{row.checkInCount}</span> in / <span className="font-medium">{row.checkOutCount}</span> out <span className="ml-2 text-xs text-faint">{expanded ? 'Hide details' : 'View details'}</span></td>
                        </tr>
                        {expanded && (
                          <tr className="bg-muted/40">
                            <td colSpan={7} className="px-4 py-4">
                              <div className="rounded-xl border border-line bg-surface">
                                <div className="border-b border-line px-4 py-3">
                                  <p className="font-medium text-heading">{row.employeeName} · {new Date(`${row.workDate}T00:00:00`).toLocaleDateString()}</p>
                                  <p className="text-xs text-faint">All check-in/check-out sessions recorded for this day</p>
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-[680px] text-sm">
                                    <thead><tr className="border-b border-line text-xs text-subtle"><th className="px-4 py-2 text-left">Session</th><th className="px-4 py-2 text-left">Check in</th><th className="px-4 py-2 text-left">Check out</th><th className="px-4 py-2 text-left">Breaks</th><th className="px-4 py-2 text-left">Worked</th></tr></thead>
                                    <tbody className="divide-y divide-line">
                                      {row.sessions.map((session, index) => (
                                        <tr key={session._id}>
                                          <td className="px-4 py-2 text-body">#{index + 1}</td>
                                          <td className="px-4 py-2 text-body">{timeLabel(session.checkInTime, row.timezone)}</td>
                                          <td className="px-4 py-2 text-body">{session.checkOutTime ? timeLabel(session.checkOutTime, row.timezone) : <Badge tone="success">Working</Badge>}</td>
                                          <td className="px-4 py-2 text-body">
                                            <div>{session.breaks.length} break{session.breaks.length === 1 ? '' : 's'}</div>
                                            {session.breaks.length > 0 && (
                                              <div className="mt-1 space-y-0.5 text-xs text-faint">
                                                {session.breaks.map((entry, breakIndex) => (
                                                  <div key={`${session._id}-break-${breakIndex}`}>
                                                    {timeLabel(entry.breakStart, row.timezone)} – {entry.breakEnd ? timeLabel(entry.breakEnd, row.timezone) : 'Ongoing'}
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </td>
                                          <td className="px-4 py-2 font-medium tabular-nums text-heading">{formatDuration(sessionWorkedSeconds(session))}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </FragmentRow>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs text-faint">Each row summarizes one employee's attendance for one day. Click a row to view every session from that day.</p>
        </div>
      )}
    </div>
  );
}

function FragmentRow({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function DateFilters({ from, to, onFrom, onTo, title }: { from: string; to: string; onFrom: (value: string) => void; onTo: (value: string) => void; title: string }) {
  return <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm font-medium text-body">{title}</p><div className="flex flex-col gap-2 sm:flex-row sm:items-center"><FormField id="from" label="" type="date" value={from} onChange={(e) => onFrom(e.target.value)} className="w-full sm:w-40" /><span className="hidden shrink-0 text-faint sm:inline">to</span><FormField id="to" label="" type="date" value={to} onChange={(e) => onTo(e.target.value)} className="w-full sm:w-40" /></div></div>;
}
function Empty({ label }: { label: string }) { return <p className="rounded-lg border border-dashed border-line bg-surface p-6 text-center text-sm text-faint">{label}</p>; }
