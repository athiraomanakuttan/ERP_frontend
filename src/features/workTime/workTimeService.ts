import { apiClient } from '@/services/apiClient';
import { WorkSession } from '@/types/entities';

export interface WorkTimeListParams {
  page?: number;
  limit?: number;
  employee?: string;
  task?: string;
  project?: string;
  from?: string;
  to?: string;
  entryType?: 'automatic' | 'manual';
  running?: boolean;
}

export interface WorkTimeSummary {
  totalSeconds: number;
  manualSessions: number;
  runningSessions: number;
  sessionCount: number;
}

export interface WorkTimePageResult {
  items: WorkSession[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: WorkTimeSummary | null;
}

const emptySummary: WorkTimeSummary = { totalSeconds: 0, manualSessions: 0, runningSessions: 0, sessionCount: 0 };

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function nonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** Distinguish a real empty list from malformed responses or request failures. */
export function normalizeWorkTimePage(payload: unknown, params: WorkTimeListParams): WorkTimePageResult {
  const envelope = record(payload);
  const meta = record(envelope?.meta);
  const items = Array.isArray(meta?.items) ? meta.items : Array.isArray(envelope?.data) ? envelope.data : null;
  if (envelope?.success === false || !items || items.some(item => typeof record(item)?._id !== 'string')) {
    throw new Error('The server returned an invalid work-time response.');
  }
  const total = nonnegativeInteger(meta?.total) ? meta.total : (items.length === 0 ? 0 : undefined);
  if (total === undefined || total < items.length) throw new Error('The server returned incomplete work-time pagination.');
  const page = nonnegativeInteger(meta?.page) && meta.page > 0 ? meta.page : (params.page ?? 1);
  const limit = nonnegativeInteger(meta?.limit) && meta.limit > 0 ? meta.limit : (params.limit ?? 15);
  const totalPages = nonnegativeInteger(meta?.totalPages) && meta.totalPages > 0 ? meta.totalPages : Math.max(1, Math.ceil(total / limit));
  const rawSummary = record(meta?.summary);
  const validSummary = rawSummary && ['totalSeconds','manualSessions','runningSessions','sessionCount'].every(key =>
    typeof rawSummary[key] === 'number' && Number.isFinite(rawSummary[key]) && Number(rawSummary[key]) >= 0);
  const summary = total === 0 ? { ...emptySummary } : validSummary ? rawSummary as unknown as WorkTimeSummary : null;
  return { items: items as WorkSession[], total, page, limit, totalPages, summary };
}

export async function listWorkSessions(params: WorkTimeListParams): Promise<WorkTimePageResult> {
  const { data } = await apiClient.get('/work-time', { params });
  return normalizeWorkTimePage(data, params);
}


export async function listMyWorkSessions(params: Omit<WorkTimeListParams, 'employee' | 'project'>): Promise<WorkTimePageResult> {
  const { data } = await apiClient.get('/work-time/me', { params });
  return normalizeWorkTimePage(data, params);
}

export async function createManualWorkSession(payload: {
  taskId: string;
  employeeId: string;
  startTime: string;
  endTime: string;
  reason: string;
}): Promise<WorkSession> {
  const { data } = await apiClient.post('/work-time/manual', payload);
  return data.data;
}

export async function createSelfManualWorkSession(payload: {
  taskId: string;
  startTime: string;
  endTime: string;
  reason: string;
}): Promise<WorkSession> {
  const { data } = await apiClient.post('/work-time/manual/me', payload);
  return data.data;
}
