import { useEffect, useRef } from 'react';
import { ChevronDown, UsersRound } from 'lucide-react';
import { EmployeeRef } from '@/types/entities';

type Assignee = EmployeeRef | string | null | undefined;

export function employeeDisplayName(person: Assignee): string | null {
  if (!person || typeof person === 'string') return null;
  return [person.firstName, person.lastName].filter(Boolean).join(' ').trim() || null;
}

function avatarText(person: Assignee) {
  if (!person || typeof person === 'string') return '—';
  return [person.firstName?.[0], person.lastName?.[0]].filter(Boolean).join('').toUpperCase() || '—';
}

function Avatar({ person, className = '' }: { person: Assignee; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[10px] font-bold text-primary-700 dark:bg-primary-500/20 dark:text-primary-200 ${className}`}>
      {avatarText(person)}
    </span>
  );
}

function personKey(person: Assignee, index: number) {
  return typeof person === 'string' ? person : person?._id ?? `unavailable-${index}`;
}

export function TaskAssignees({ assignees, showNames }: { assignees: Assignee[]; showNames: boolean }) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (menuRef.current?.open && !menuRef.current.contains(event.target as Node)) menuRef.current.open = false;
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);

  if (!assignees.length) return <span className="text-xs text-faint">No assignees</span>;
  const visible = showNames ? 2 : 3;
  const hidden = Math.max(0, assignees.length - visible);
  const allNames = assignees.map(person => employeeDisplayName(person) ?? 'Employee details unavailable').join(', ');

  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-2 ${showNames ? '' : 'gap-x-2'}`}>
      {showNames && <span className="shrink-0 text-xs font-medium text-subtle">Assigned to</span>}
      {showNames ? (
        assignees.slice(0, visible).map((person, i) => (
          <span title={employeeDisplayName(person) ?? 'Employee details unavailable'} key={personKey(person, i)} className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-line bg-surface py-0.5 pl-0.5 pr-2.5">
            <Avatar person={person} />
            <span className="max-w-[180px] break-words [overflow-wrap:anywhere] text-xs font-medium text-heading">{employeeDisplayName(person) ?? 'Unknown employee'}</span>
          </span>
        ))
      ) : (
        <span className="flex -space-x-1.5" title={allNames} aria-label={`Assigned to ${allNames}`}>
          {assignees.slice(0, visible).map((person, i) => <Avatar key={personKey(person, i)} person={person} className="ring-2 ring-surface" />)}
        </span>
      )}
      {(hidden > 0 || !showNames) && (
        <details data-assignee-menu ref={menuRef} className="relative min-w-0" onKeyDown={event => {
          if (event.key === 'Escape' && menuRef.current?.open) {
            menuRef.current.open = false;
            menuRef.current.querySelector('summary')?.focus();
            event.stopPropagation();
          }
        }}>
          <summary aria-label={`View all ${assignees.length} assigned employees`} className="inline-flex list-none cursor-pointer items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500 dark:bg-primary-500/15 dark:text-primary-200 [&::-webkit-details-marker]:hidden">
            {hidden > 0 ? `+${hidden} more` : <><UsersRound className="h-3.5 w-3.5" /> {assignees.length} assigned</>}
            <ChevronDown className="h-3 w-3" />
          </summary>
          <div className="ems-assignee-popover mt-2 w-56 max-w-[calc(100vw-3rem)] rounded-xl border border-line bg-surface p-2 shadow-floating">
            <div className="border-b border-line px-2 pb-2">
              <p className="text-xs font-semibold text-heading">All assignees</p>
              <p className="text-[11px] text-subtle">{assignees.length} employee{assignees.length === 1 ? '' : 's'}</p>
            </div>
            <ul className="max-h-52 space-y-0.5 overflow-y-auto py-1">
              {assignees.map((person, i) => (
                <li key={personKey(person, i)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted">
                  <Avatar person={person} />
                  <span className="min-w-0 break-words text-xs font-medium text-heading">{employeeDisplayName(person) ?? 'Employee details unavailable'}</span>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </div>
  );
}
