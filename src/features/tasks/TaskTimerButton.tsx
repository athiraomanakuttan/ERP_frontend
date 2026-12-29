import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { CirclePlus, Clock3, History, Info, Pause, Play } from 'lucide-react';
import { Button } from '@/components/atoms/Button';
import { getTotalTime, startTimer, pauseTimer } from './taskService';
import { CurrentTimer, TaskStatus } from '@/types/entities';

export function formatTaskSeconds(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
}

function apiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) return error.response?.data?.message ?? error.message;
  return error instanceof Error ? error.message : 'Unable to update timer';
}

export function TaskTimerButton({ taskId, employeeId, currentTimer, currentTimerError = false, status, onManualTime, onHistory }: {
  taskId: string;
  employeeId: string;
  currentTimer: CurrentTimer | null | undefined;
  currentTimerError?: boolean;
  status: TaskStatus;
  onManualTime: () => void;
  onHistory: () => void;
}) {
  const queryClient = useQueryClient();
  const isRunningHere = currentTimer?.taskId === taskId;
  const isRunningElsewhere = Boolean(currentTimer) && !isRunningHere;
  const timerClosed = ['pending_approval', 'completed', 'cancelled'].includes(status);
  const wasRunning = useRef(isRunningHere);
  const [errorMessage, setErrorMessage] = useState('');
  const [, forceTick] = useState(0);
  const timeQuery = useQuery({
    queryKey: ['task-total-time', taskId, employeeId],
    queryFn: () => getTotalTime(taskId, employeeId),
    staleTime: 15_000,
  });

  const refresh = () => {
    for (const key of ['current-timer', 'tasks', 'tasks-summary', 'analytics-report', 'dashboard', 'projects', 'work-time']) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
    queryClient.invalidateQueries({ queryKey: ['task-total-time', taskId, employeeId] });
    queryClient.invalidateQueries({ queryKey: ['my-work-sessions', taskId] });
  };
  useEffect(() => {
    if (wasRunning.current && !isRunningHere) {
      queryClient.invalidateQueries({ queryKey: ['task-total-time', taskId, employeeId] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['work-time'] });
      queryClient.invalidateQueries({ queryKey: ['my-work-sessions', taskId] });
    }
    wasRunning.current = isRunningHere;
  }, [isRunningHere, queryClient, taskId, employeeId]);
  useEffect(() => {
    if (!isRunningHere) return;
    const interval = setInterval(() => forceTick(n => n + 1), 1000);
    return () => clearInterval(interval);
  }, [isRunningHere]);

  const startMutation = useMutation({
    mutationFn: () => startTimer(taskId),
    onMutate: () => setErrorMessage(''),
    onSuccess: refresh,
    onError: error => { setErrorMessage(apiErrorMessage(error)); refresh(); },
  });
  const pauseMutation = useMutation({
    mutationFn: () => pauseTimer(taskId),
    onMutate: () => setErrorMessage(''),
    onSuccess: refresh,
    onError: error => { setErrorMessage(apiErrorMessage(error)); refresh(); },
  });
  const completedSeconds = isRunningHere ? (currentTimer?.completedSeconds ?? timeQuery.data?.totalSeconds) : timeQuery.data?.totalSeconds;
  const liveSeconds = isRunningHere && currentTimer ? Math.max(0, Math.floor((Date.now() - new Date(currentTimer.startTime).getTime()) / 1000)) : 0;
  const timeText = completedSeconds === undefined ? '—' : formatTaskSeconds(completedSeconds + liveSeconds);
  const pending = startMutation.isPending || pauseMutation.isPending;
  const checking = currentTimer === undefined && !currentTimerError;
  const label = isRunningHere ? 'Running' : timerClosed ? 'Closed' : checking ? 'Checking timer' : (completedSeconds ?? 0) > 0 ? 'Paused' : 'Ready';

  return (
    <section aria-label="My time tracking" className={`min-w-0 rounded-xl border p-3 sm:p-3.5 ${isRunningHere ? 'border-amber-200/80 bg-amber-50/60 dark:border-amber-500/25 dark:bg-amber-500/10' : 'border-line bg-muted/65'}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-[11px] font-semibold text-subtle">My work time</span>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${isRunningHere ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-surface text-subtle'}`}>
          {isRunningHere ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600 dark:bg-emerald-400" /> : <Clock3 className="h-3 w-3" />}
          {label}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p role="timer" aria-label="Combined automatic and manual task time" className="text-[25px] font-bold leading-none tracking-tight tabular-nums text-heading sm:text-[27px]">{timeText}</p>
          {completedSeconds === undefined && <p className="mt-1 text-[10px] text-subtle">{timeQuery.isError ? 'Time unavailable' : 'Loading time…'}</p>}
        </div>
        {isRunningHere ? (
          <button type="button" onClick={() => pauseMutation.mutate()} disabled={pending} aria-label="Pause task timer" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 transition hover:bg-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600 disabled:cursor-wait disabled:opacity-60">
            <Pause className="h-4 w-4 fill-current" /> {pending ? 'Pausing…' : 'Pause'}
          </button>
        ) : !timerClosed ? (
          <button type="button" onClick={() => startMutation.mutate()} disabled={pending || isRunningElsewhere || checking || currentTimerError} title={isRunningElsewhere ? 'Pause your current task first' : 'Start working on this task'} aria-label="Start task timer" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:bg-emerald-100 disabled:text-emerald-800/65 dark:disabled:bg-emerald-500/15 dark:disabled:text-emerald-300/60">
            <Play className="h-4 w-4 fill-current" /> {pending ? 'Starting…' : 'Start'}
          </button>
        ) : <span className="text-[11px] font-medium text-subtle">Timer closed</span>}
      </div>
      {isRunningElsewhere && !timerClosed && !isRunningHere && <p className="mt-2 flex items-center gap-1 text-[11px] text-subtle"><Info className="h-3.5 w-3.5" /> Another timer active</p>}
      {currentTimerError && <p className="mt-2 text-[11px] text-red-600 dark:text-red-400">Could not check current timer. <button type="button" className="underline" onClick={refresh}>Retry</button></p>}
      {timeQuery.isError && <button type="button" onClick={() => timeQuery.refetch()} className="mt-1 text-[11px] font-medium text-primary-700 underline dark:text-primary-300">Retry time total</button>}
      {errorMessage && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">{errorMessage}</p>}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 border-t border-line pt-2">
        <Button type="button" variant="ghost" size="sm" className="!justify-start !gap-1.5 !px-1.5 !text-primary-700 dark:!text-primary-300" onClick={onManualTime}><CirclePlus className="h-4 w-4 shrink-0" /> <span>Add manual time</span></Button>
        <Button type="button" variant="ghost" size="sm" className="!gap-1.5 !px-1.5 !text-primary-700 dark:!text-primary-300" onClick={onHistory}><History className="h-4 w-4 shrink-0" /> History</Button>
      </div>
    </section>
  );
}
