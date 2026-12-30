import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { AlertCircle, Clock3, PlayCircle, Plus, TimerReset, Wrench } from 'lucide-react';
import { Button } from '@/components/atoms/Button';
import { Input } from '@/components/atoms/Input';
import { Select } from '@/components/atoms/Select';
import { Badge } from '@/components/atoms/Badge';
import { Modal } from '@/components/molecules/Modal';
import { Pagination } from '@/components/molecules/Pagination';
import { DataTable, Column } from '@/components/organisms/DataTable';
import { listEmployees } from '@/features/employees/employeeService';
import { listProjects } from '@/features/projects/projectService';
import { listTasks } from '@/features/tasks/taskService';
import { createManualWorkSession, listWorkSessions } from '@/features/workTime/workTimeService';
import { EmployeeRef, Task, WorkSession } from '@/types/entities';
import { useAppSelector } from '@/store/hooks';
import { scrollToFirstError } from '@/utils/validation';

const PAGE_SIZE = 15;

function formatDuration(seconds?: number | null) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '—';
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function personName(person: EmployeeRef | string | null | undefined) {
  if (!person || typeof person === 'string') return '—';
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || '—';
}

function calendarDateTime(value: string, endOfDay = false): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00'}`);
  if (!Number.isFinite(date.getTime())) return undefined;
  const localKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return localKey === value ? date.toISOString() : undefined;
}

function displayDateTime(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : '—';
}

function listItems<T extends { _id: string }>(data?: { items?: T[] }): T[] {
  return Array.isArray(data?.items) ? data.items.filter(item => item && typeof item._id === 'string') : [];
}

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) return typeof error.response?.data?.message === 'string' ? error.response.data.message : error.message;
  return error instanceof Error ? error.message : 'Something went wrong';
}

export function WorkTimePage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const currentUser = useAppSelector((s) => s.auth.employee);
  const permissions = currentUser?.permissionKeys ?? [];
  const canFilterEmployees = Boolean(currentUser?.isAdmin || permissions.includes('employees:view_all'));
  const canViewAllWorkTime = Boolean(currentUser?.isAdmin || (permissions.includes('projects:view_all') && permissions.includes('tasks:view_all')));
  const [page, setPage] = useState(1);
  const [employee, setEmployee] = useState(() => searchParams.get('employee') ?? '');
  const [project, setProject] = useState(() => searchParams.get('project') ?? '');
  const [task, setTask] = useState(() => searchParams.get('task') ?? '');
  const [entryType, setEntryType] = useState(() => searchParams.get('entryType') ?? '');
  const [from, setFrom] = useState(() => searchParams.get('from') ?? '');
  const [to, setTo] = useState(() => searchParams.get('to') ?? '');
  const [manualOpen, setManualOpen] = useState(false);

  const fromIso = calendarDateTime(from);
  const toIso = calendarDateTime(to, true);
  const invalidDates = Boolean((from && !fromIso) || (to && !toIso) || (fromIso && toIso && fromIso > toIso));
  const requiresProject = !canViewAllWorkTime && !project;
  const hasFilters = Boolean(employee || (canViewAllWorkTime && project) || task || entryType || from || to);
  const params = {
    page,
    limit: PAGE_SIZE,
    employee: employee || undefined,
    project: project || undefined,
    task: task || undefined,
    entryType: entryType === 'manual' || entryType === 'automatic' ? entryType : undefined,
    from: fromIso,
    to: toIso,
  } as const;

  const workTimeQuery = useQuery({
    queryKey: ['work-time', params],
    queryFn: () => listWorkSessions(params),
    enabled: !invalidDates && !requiresProject,
  });
  const { data, isLoading } = workTimeQuery;

  const employeesQuery = useQuery({
    queryKey: ['work-time-employees'],
    queryFn: () => listEmployees({ page: 1, limit: 100 }),
    staleTime: 120_000,
    enabled: canFilterEmployees,
  });
  const projectsQuery = useQuery({
    queryKey: ['work-time-projects'],
    queryFn: () => listProjects({ page: 1, limit: 100 }),
    staleTime: 120_000,
  });
  const tasksQuery = useQuery({
    queryKey: ['work-time-tasks'],
    queryFn: () => listTasks({ page: 1, limit: 100 }),
    staleTime: 60_000,
  });

  const employees = listItems(employeesQuery.data);
  const projects = listItems(projectsQuery.data);
  const tasks = listItems(tasksQuery.data);
  const filterErrors = [employeesQuery, projectsQuery, tasksQuery].filter(query => query.isError);

  useEffect(() => {
    if (data && page > data.totalPages) setPage(data.totalPages);
  }, [data, page]);

  const columns: Column<WorkSession>[] = [
    { header: 'Employee', render: (s) => <div><p className="font-medium text-heading">{s.employee ? personName(s.employee) : 'Unavailable employee'}</p>{s.employee && typeof s.employee !== 'string' && <p className="text-xs text-faint">{s.employee.email}</p>}</div> },
    { header: 'Project / Task', render: (s) => {
      if (!s.task) return <span className="text-subtle">Unavailable task</span>;
      if (typeof s.task === 'string') return <span>{s.task}</span>;
      const projectName = typeof s.task.project === 'string' ? s.task.project : s.task.project?.name;
      return <div><p className="font-medium text-heading">{s.task.title || 'Unavailable task'}</p><p className="text-xs text-faint">{projectName ?? '—'}</p></div>;
    } },
    { header: 'Started', render: (s) => displayDateTime(s.startTime) },
    { header: 'Ended', render: (s) => s.endTime ? displayDateTime(s.endTime) : <Badge tone="info">Running</Badge> },
    { header: 'Duration', render: (s) => <span className="font-mono text-xs">{s.endTime ? formatDuration(s.durationSeconds ?? Math.round((new Date(s.endTime).getTime() - new Date(s.startTime).getTime()) / 1000)) : 'Running'}</span> },
    { header: 'Source', render: (s) => <div><Badge tone={s.entryType === 'manual' ? 'warning' : 'neutral'}>{s.entryType === 'manual' ? 'Manual' : 'Timer'}</Badge>{s.manualReason && <p className="mt-1 max-w-[220px] text-xs text-faint">{s.manualReason}</p>}</div> },
    { header: 'Recorded by', render: (s) => <span className="text-xs">{s.entryType === 'manual' ? personName(s.createdBy) : 'Employee timer'}</span> },
    { header: 'Ended by', render: (s) => <span className="text-xs capitalize">{typeof s.endReason === 'string' ? s.endReason.replace(/_/g, ' ') : '—'}</span> },
  ];

  const summary = invalidDates || requiresProject || (workTimeQuery.isError && !data) ? null : data?.summary;

  const resetFilters = () => {
    setEmployee(''); setProject(canViewAllWorkTime ? '' : (project || searchParams.get('project') || '')); setTask(''); setEntryType(''); setFrom(''); setTo(''); setPage(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-heading">Work Time</h1>
          <p className="mt-1 text-sm text-faint">Detailed task sessions, timer history and manual corrections.</p>
        </div>
        {currentUser?.isAdmin && <Button onClick={() => setManualOpen(true)}><Plus className="h-4 w-4" /> Add Manual Work Time</Button>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard icon={Clock3} label="Recorded Time" value={formatDuration(summary?.totalSeconds)} />
        <SummaryCard icon={TimerReset} label="Sessions" value={summary ? String(summary.sessionCount) : '—'} />
        <SummaryCard icon={Wrench} label="Manual Entries" value={summary ? String(summary.manualSessions) : '—'} />
        <SummaryCard icon={PlayCircle} label="Running Now" value={summary ? String(summary.runningSessions) : '—'} />
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4 shadow-panel">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          {canFilterEmployees ? (
            <Select value={employee} onChange={(e) => { setEmployee(e.target.value); setPage(1); }}>
              <option value="">All employees</option>
              {employees.map((e) => <option key={e._id} value={e._id}>{e.firstName} {e.lastName ?? ''}</option>)}
            </Select>
          ) : <div className="hidden xl:block" />}
          <Select value={project} onChange={(e) => { setProject(e.target.value); setPage(1); }}>
            <option value="" disabled={!canViewAllWorkTime}>{canViewAllWorkTime ? 'All projects' : 'Select project'}</option>
            {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </Select>
          <Select value={task} onChange={(e) => { setTask(e.target.value); setPage(1); }}>
            <option value="">All tasks</option>
            {tasks.map((t) => <option key={t._id} value={t._id}>{t.title}</option>)}
          </Select>
          <Select value={entryType} onChange={(e) => { setEntryType(e.target.value); setPage(1); }}>
            <option value="">All sources</option><option value="automatic">Timer</option><option value="manual">Manual</option>
          </Select>
          <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="From date" />
          <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="To date" />
        </div>
        {filterErrors.length > 0 && <p role="status" className="mt-3 text-xs text-red-600">Some filter options could not be loaded. <button type="button" className="underline" onClick={() => filterErrors.forEach(query => void query.refetch())}>Retry filters</button></p>}
        {invalidDates && <p role="alert" className="mt-3 text-sm text-red-600">Enter valid dates, with From on or before To.</p>}
        <div className="mt-3 flex justify-end"><Button variant="ghost" size="sm" onClick={resetFilters}>Clear filters</Button></div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
        {invalidDates || requiresProject ? (
          <div className="px-6 py-10 text-center text-sm text-subtle">{requiresProject ? 'Select an accessible project to view work time.' : 'Correct the date range or clear the filters to see work time.'}</div>
        ) : workTimeQuery.isError && !data ? (
          <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <AlertCircle className="h-9 w-9 text-red-500" />
            <h2 className="font-semibold text-heading">Could not load work time</h2>
            <p className="max-w-md text-sm text-subtle">{errorMessage(workTimeQuery.error)}</p>
            <Button variant="secondary" onClick={() => void workTimeQuery.refetch()}>Retry</Button>
          </div>
        ) : (
          <>
            {workTimeQuery.isError && <p role="status" className="border-b border-line px-4 py-3 text-sm text-red-600">Could not refresh work time. Showing the last available results. <button type="button" className="underline" onClick={() => void workTimeQuery.refetch()}>Retry</button></p>}
            {data && !data.items.length && !workTimeQuery.isError ? (
              <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-950/30"><Clock3 className="h-7 w-7" /></div>
                <h2 className="font-semibold text-heading">{hasFilters ? 'No work sessions match the selected filters' : 'No work time recorded yet'}</h2>
                <p className="max-w-md text-sm text-subtle">{hasFilters ? 'Try changing or clearing the filters.' : 'Automatic timer sessions and manual work entries will appear here once recorded.'}</p>
                {hasFilters && <Button variant="secondary" onClick={resetFilters}>Clear filters</Button>}
              </div>
            ) : <DataTable columns={columns} rows={data?.items ?? []} isLoading={isLoading} rowKey={(s) => s._id} emptyLabel="No work sessions match the selected filters" />}
            {data && <Pagination page={Math.min(page, data.totalPages)} totalPages={data.totalPages} total={data.total} limit={PAGE_SIZE} onPageChange={setPage} />}
          </>
        )}
      </div>

      {currentUser?.isAdmin && <ManualWorkTimeModal
        isOpen={manualOpen}
        onClose={() => setManualOpen(false)}
        tasks={tasks}
        onSaved={() => {
          queryClient.invalidateQueries({ queryKey: ['work-time'] });
      queryClient.invalidateQueries({ queryKey: ['tasks-summary'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-report'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['task-total-time'] });
          setManualOpen(false);
        }}
      />}
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value }: { icon: typeof Clock3; label: string; value: string }) {
  return <div className="rounded-2xl border border-line bg-surface p-4 shadow-panel"><div className="flex items-center gap-3"><div className="rounded-xl bg-primary-50 p-2 text-primary-600 dark:bg-primary-950/30"><Icon className="h-5 w-5" /></div><div><p className="text-xs text-faint">{label}</p><p className="mt-0.5 text-xl font-bold text-heading">{value}</p></div></div></div>;
}

function ManualWorkTimeModal({ isOpen, onClose, tasks, onSaved }: { isOpen: boolean; onClose: () => void; tasks: Task[]; onSaved: () => void }) {
  const [taskId, setTaskId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState('');

  const selectedTask = useMemo(() => tasks.find((t) => t._id === taskId), [tasks, taskId]);
  const assignees = (Array.isArray(selectedTask?.assignees) ? selectedTask.assignees : []).filter((a): a is EmployeeRef => Boolean(a) && typeof a === 'object' && typeof a._id === 'string');

  const mutation = useMutation({
    mutationFn: () => createManualWorkSession({ taskId, employeeId, startTime: new Date(startTime).toISOString(), endTime: new Date(endTime).toISOString(), reason }),
    onSuccess: () => {
      setTaskId(''); setEmployeeId(''); setStartTime(''); setEndTime(''); setReason(''); setLocalError('');
      onSaved();
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setLocalError('');
    if (!taskId || !employeeId) { setLocalError('Select a task and employee.'); scrollToFirstError(); return; }
    if (!startTime || !endTime || !Number.isFinite(new Date(startTime).getTime()) || !Number.isFinite(new Date(endTime).getTime())) { setLocalError('Start and end time are required.'); scrollToFirstError(); return; }
    if (new Date(endTime) <= new Date(startTime)) { setLocalError('End time must be after start time.'); scrollToFirstError(); return; }
    if (reason.trim().length < 5) { setLocalError('Reason must contain at least 5 characters.'); scrollToFirstError(); return; }
    mutation.mutate();
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Manual Work Time">
      <form className="space-y-4" onSubmit={submit}>
        {!tasks.length && <p className="rounded-lg border border-dashed border-line p-3 text-sm text-subtle">No tasks are available. Create and assign a task before adding manual work time.</p>}
        <div><label className="mb-1 block text-sm font-medium text-body">Task <span className="text-red-500">*</span></label><Select value={taskId} onChange={(e) => { setTaskId(e.target.value); setEmployeeId(''); }}><option value="">Select task</option>{tasks.map((t) => <option key={t._id} value={t._id}>{t.title}</option>)}</Select></div>
        <div><label className="mb-1 block text-sm font-medium text-body">Employee <span className="text-red-500">*</span></label><Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} disabled={!taskId}><option value="">Select assigned employee</option>{assignees.map((e) => <option key={e._id} value={e._id}>{e.firstName} {e.lastName ?? ''}</option>)}</Select>{taskId && assignees.length === 0 && <p className="mt-1 text-xs text-faint">No populated assignees were returned for this task.</p>}</div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="mb-1 block text-sm font-medium text-body">Start time <span className="text-red-500">*</span></label><Input type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} /></div><div><label className="mb-1 block text-sm font-medium text-body">End time <span className="text-red-500">*</span></label><Input type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} /></div></div>
        <div><label className="mb-1 block text-sm font-medium text-body">Reason for manual entry <span className="text-red-500">*</span></label><textarea className="min-h-24 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-body outline-none focus:border-primary-500" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Example: Employee forgot to start the timer" maxLength={500} /></div>
        {(localError || mutation.error) && <p data-field-error="true" className="text-sm text-red-600">{localError || errorMessage(mutation.error)}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={mutation.isPending} disabled={!tasks.length || !taskId || !employeeId}>Save Work Time</Button></div>
      </form>
    </Modal>
  );
}
