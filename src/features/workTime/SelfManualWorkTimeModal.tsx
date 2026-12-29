import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Clock3, History, PlusCircle, Timer, ChevronLeft, ChevronRight } from 'lucide-react';
import { Modal } from '@/components/molecules/Modal';
import { Button } from '@/components/atoms/Button';
import { Input } from '@/components/atoms/Input';
import { createSelfManualWorkSession, listMyWorkSessions } from './workTimeService';
import { Task, WorkSession } from '@/types/entities';
import axios from 'axios';
import { scrollToFirstError } from '@/utils/validation';

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) return error.response?.data?.message ?? error.message;
  return error instanceof Error ? error.message : 'Unable to update work time';
}

function formatSessionDuration(seconds?: number | null) {
  const value = Math.max(0, Math.floor(seconds ?? 0));
  const h = Math.floor(value / 3600);
  const m = Math.floor((value % 3600) / 60);
  const s = value % 60;
  return h > 0 ? `${h}h ${m}m${s ? ` ${s}s` : ''}` : m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function endReasonLabel(reason?: string) {
  const labels: Record<string, string> = {
    manual_pause: 'Paused', checkout: 'Checkout', break_start: 'Break',
    task_completed: 'Task completed', task_closed: 'Task status changed or assignment removed',
    stale_checkout: 'Missed checkout reconciled', attendance_corrected: 'Attendance corrected',
    manual_entry: 'Manual entry', logout: 'Logout (legacy)',
  };
  return reason ? labels[reason] ?? reason : 'Running';
}

function sessionDuration(session: WorkSession) {
  if (!session.endTime) return null;
  return session.durationSeconds ?? Math.max(0, Math.round((new Date(session.endTime).getTime() - new Date(session.startTime).getTime()) / 1000));
}

function SessionRow({ session, compact = false }: { session: WorkSession; compact?: boolean }) {
  const isManual = session.entryType === 'manual';
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold ${isManual ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-primary-50 text-primary-700 dark:bg-primary-500/15 dark:text-primary-200'}`}>
          {isManual ? <CalendarClock className="h-3.5 w-3.5" /> : <Timer className="h-3.5 w-3.5" />} {isManual ? 'Manual' : 'Automatic'}
        </span>
        <div className="text-right">
          <p className="text-sm font-bold tabular-nums text-heading">{session.endTime ? formatSessionDuration(sessionDuration(session)) : 'Running'}</p>
          {session.endTime && !compact && <p className="mt-0.5 text-[10px] text-subtle">{endReasonLabel(session.endReason)}</p>}
        </div>
      </div>
      <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
        <div><span className="text-subtle">Started</span><p className="font-medium text-heading">{new Date(session.startTime).toLocaleString()}</p></div>
        <div><span className="text-subtle">Ended</span><p className="font-medium text-heading">{session.endTime ? new Date(session.endTime).toLocaleString() : 'Still running'}</p></div>
      </div>
      {session.manualReason && !compact && <p className="mt-2 break-words rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-body">{session.manualReason}</p>}
    </div>
  );
}

export function SelfManualWorkTimeModal({ task, initialMode = 'manual', onClose }: {
  task: Task | null; initialMode?: 'manual' | 'history'; onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'manual' | 'history'>(initialMode);
  const [page, setPage] = useState(1);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState('');

  const taskId = task?._id;
  const history = useQuery({
    queryKey: ['my-work-sessions', taskId, mode === 'manual' ? 1 : page],
    queryFn: () => listMyWorkSessions({ task: taskId, page: mode === 'manual' ? 1 : page, limit: 10 }),
    enabled: Boolean(taskId),
    staleTime: 0,
  });

  const mutation = useMutation({
    mutationFn: () => createSelfManualWorkSession({
      taskId: taskId!, startTime: new Date(startTime).toISOString(), endTime: new Date(endTime).toISOString(), reason: reason.trim(),
    }),
    onSuccess: () => {
      for (const key of ['task-total-time','current-timer','tasks','tasks-summary','analytics-report','dashboard','projects','work-time']) queryClient.invalidateQueries({ queryKey: [key] });
      queryClient.invalidateQueries({ queryKey: ['my-work-sessions', taskId] });
      setStartTime(''); setEndTime(''); setReason(''); setLocalError('');
      onClose();
    },
  });
  const resetMutation = mutation.reset;
  useEffect(() => {
    setMode(initialMode); setPage(1); setStartTime(''); setEndTime(''); setReason(''); setLocalError(''); resetMutation();
  }, [taskId, initialMode, resetMutation]);

  const enteredSeconds = startTime && endTime ? Math.floor((new Date(endTime).getTime() - new Date(startTime).getTime()) / 1000) : 0;
  const duration = Number.isFinite(enteredSeconds) && enteredSeconds > 0 ? enteredSeconds : 0;

  function submit(e: FormEvent) {
    e.preventDefault();
    setLocalError('');
    if (!taskId || !startTime || !endTime || !Number.isFinite(new Date(startTime).getTime()) || !Number.isFinite(new Date(endTime).getTime())) { setLocalError('Start and end time are required.'); scrollToFirstError(); return; }
    if (new Date(endTime) <= new Date(startTime)) { setLocalError('End time must be after start time.'); scrollToFirstError(); return; }
    if (new Date(endTime) > new Date()) { setLocalError('End time cannot be in the future.'); scrollToFirstError(); return; }
    if (reason.trim().length < 5) { setLocalError('Please provide a reason with at least 5 characters.'); scrollToFirstError(); return; }
    mutation.mutate();
  }

  function switchMode(next: 'manual' | 'history') {
    if (mutation.isPending) return;
    setMode(next); setPage(1); setLocalError(''); resetMutation();
  }

  const sessions = history.data?.items ?? [];
  const summary = history.data?.summary;
  return (
    <Modal isOpen={Boolean(task)} onClose={onClose} size="large" title={`${mode === 'manual' ? 'Add manual time' : 'My work history'}${task ? ` — ${task.title}` : ''}`}>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="tablist" aria-label="Task work time">
        <button type="button" role="tab" aria-selected={mode === 'manual'} disabled={mutation.isPending} onClick={() => switchMode('manual')} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'manual' ? 'bg-surface text-primary-700 shadow-sm dark:text-primary-200' : 'text-subtle hover:text-heading'}`}><PlusCircle className="h-4 w-4" /> Add manual time</button>
        <button type="button" role="tab" aria-selected={mode === 'history'} disabled={mutation.isPending} onClick={() => switchMode('history')} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'history' ? 'bg-surface text-primary-700 shadow-sm dark:text-primary-200' : 'text-subtle hover:text-heading'}`}><History className="h-4 w-4" /> History</button>
      </div>
      {mode === 'manual' ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <form onSubmit={submit} className="min-w-0 space-y-4">
            <p className="text-xs leading-relaxed text-subtle">Enter a missed work period. Manual time is added to your tracked total. Overlapping sessions are rejected automatically.</p>
            <div className="space-y-3 rounded-xl border border-line bg-surface p-3">
              <label htmlFor="manual-start" className="block text-xs font-medium text-body">Start date and time *</label>
              <Input id="manual-start" type="datetime-local" required value={startTime} onChange={e => setStartTime(e.target.value)} />
              <label htmlFor="manual-end" className="block text-xs font-medium text-body">End date and time *</label>
              <Input id="manual-end" type="datetime-local" required value={endTime} onChange={e => setEndTime(e.target.value)} />
              <div className="flex items-center justify-between gap-2 rounded-lg bg-primary-50 px-3 py-3 dark:bg-primary-500/10">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-800 dark:text-primary-200"><Clock3 className="h-4 w-4" /> Time to add</span>
                <strong className="text-lg tabular-nums text-heading">{duration ? formatSessionDuration(duration) : '—'}</strong>
              </div>
              <p className="text-[11px] text-subtle">Dates use your device's local time.</p>
            </div>
            <div>
              <label htmlFor="manual-reason" className="mb-1 block text-xs font-medium text-body">Reason *</label>
              <textarea id="manual-reason" required minLength={5} className="min-h-20 w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-sm text-body outline-none focus:border-primary-500" value={reason} onChange={e => setReason(e.target.value)} placeholder="Example: Forgot to start the timer" maxLength={500} />
              <p className="mt-1 text-right text-[11px] text-subtle">{reason.length}/500</p>
            </div>
            {(localError || mutation.error) && <p role="alert" data-field-error="true" className="rounded-lg bg-red-50 p-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">{localError || errorMessage(mutation.error)}</p>}
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3"><Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>Cancel</Button><Button type="submit" isLoading={mutation.isPending}><PlusCircle className="h-4 w-4" /> Save time</Button></div>
          </form>
          <aside className="min-w-0 rounded-xl border border-line bg-muted/40 p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div><p className="text-sm font-semibold text-heading">Recent recorded time</p><p className="text-[11px] text-subtle">Check these before adding time.</p></div>
              <button type="button" onClick={() => switchMode('history')} className="text-xs font-semibold text-primary-700 hover:underline dark:text-primary-300">View all</button>
            </div>
            {history.isLoading ? <p className="text-xs text-subtle">Loading recent sessions…</p> : history.isError ? <p role="alert" className="text-xs text-red-600">Could not load recent sessions. <button type="button" onClick={() => history.refetch()} className="underline">Retry</button></p> : sessions.length ? <div className="space-y-2">{sessions.slice(0, 3).map(s => <SessionRow key={s._id} session={s} compact />)}</div> : <p className="rounded-lg border border-dashed border-line bg-surface p-4 text-center text-xs text-subtle">No previous work sessions.</p>}
          </aside>
        </div>
      ) : (
        <section className="space-y-3" aria-label="My automatic and manual work history">
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-muted/40 p-3">
            <div><p className="text-[11px] font-medium text-subtle">Total recorded</p><p className="mt-1 text-sm font-bold text-heading">{summary ? formatSessionDuration(summary.totalSeconds) : '—'}</p></div>
            <div><p className="text-[11px] font-medium text-subtle">Automatic</p><p className="mt-1 text-sm font-bold text-heading">{summary ? summary.sessionCount - summary.manualSessions : '—'}</p></div>
            <div><p className="text-[11px] font-medium text-subtle">Manual</p><p className="mt-1 text-sm font-bold text-heading">{summary ? summary.manualSessions : '—'}</p></div>
          </div>
          {Boolean(summary?.runningSessions) && <p className="text-xs text-subtle">Active timer time is shown on the task card; recorded totals here include ended sessions.</p>}
          {history.isLoading ? <p className="py-6 text-center text-sm text-subtle">Loading work history…</p> : history.isError ? <p role="alert" className="py-4 text-sm text-red-600 dark:text-red-300">Could not load history. <button type="button" className="underline" onClick={() => history.refetch()}>Retry</button></p> : sessions.length ? <div className="space-y-2">{sessions.map(s => <SessionRow key={s._id} session={s} />)}</div> : <p className="rounded-xl border border-dashed border-line py-8 text-center text-sm text-subtle">No sessions recorded for this task.</p>}
          {Boolean(history.data?.totalPages && history.data.totalPages > 1) && (
            <div className="flex items-center justify-between border-t border-line pt-3">
              <Button type="button" variant="secondary" size="sm" disabled={page <= 1 || history.isFetching} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /> Previous</Button>
              <span className="text-xs text-subtle">Page {page} of {history.data!.totalPages}</span>
              <Button type="button" variant="secondary" size="sm" disabled={page >= history.data!.totalPages || history.isFetching} onClick={() => setPage(p => p + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
            </div>
          )}
        </section>
      )}
    </Modal>
  );
}
