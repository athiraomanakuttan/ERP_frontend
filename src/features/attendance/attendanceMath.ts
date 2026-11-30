import { AttendanceSession } from '@/types/entities';

/** Worked seconds for one session = (checkout - checkin) minus any break time, per spec section 10. */
export function sessionWorkedSeconds(session: AttendanceSession, now = Date.now()): number {
  const checkIn = new Date(session.checkInTime).getTime();
  const checkOut = session.checkOutTime ? new Date(session.checkOutTime).getTime() : now;
  const breakSeconds = session.breaks.reduce((total, b) => {
    const start = new Date(b.breakStart).getTime();
    const end = Math.min(b.breakEnd ? new Date(b.breakEnd).getTime() : checkOut, checkOut);
    return total + Math.max(0, (end - Math.max(start, checkIn)) / 1000);
  }, 0);
  return Math.max(0, (checkOut - checkIn) / 1000 - breakSeconds);
}

export function totalWorkedSeconds(sessions: AttendanceSession[], now = Date.now()): number {
  return sessions.reduce((sum, s) => sum + sessionWorkedSeconds(s, now), 0);
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m${s ? ` ${s}s` : ""}`;
  return seconds === 0 && totalSeconds > 0 ? "<1s" : `${s}s`;
}

export function isOnBreak(session: AttendanceSession): boolean {
  return session.breaks.some((b) => !b.breakEnd);
}
