import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { Modal } from '@/components/molecules/Modal';
import { Button } from '@/components/atoms/Button';
import { IconButton } from '@/components/atoms/IconButton';
import { EmployeeCombobox } from '@/features/employees/EmployeeCombobox';
import { addTeamMember, removeTeamMember } from './projectService';
import { Project, EmployeeRef } from '@/types/entities';
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog';
import { useState } from 'react';
import { useAppSelector } from '@/store/hooks';
import { ErrorText } from '@/components/atoms/ErrorText';

interface ProjectTeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  canAssign: boolean;
}

export function ProjectTeamModal({ isOpen, onClose, project, canAssign }: ProjectTeamModalProps) {
  const queryClient = useQueryClient();
  const currentUser = useAppSelector(state => state.auth.employee);
  const permissions = currentUser?.permissionKeys ?? [];
  const canSearchEmployees = canAssign && Boolean(currentUser?.isAdmin || permissions.some(key =>
    ['employees:view', 'employees:view_assigned', 'employees:view_all'].includes(key)));
  const refreshProjects = () => {
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
    void queryClient.invalidateQueries({ queryKey: ['projects-picker'] });
  };
  const [removing, setRemoving] = useState<EmployeeRef | null>(null);

  const addMutation = useMutation({
    mutationFn: (employeeId: string) => addTeamMember(project!._id, employeeId),
    onSuccess: refreshProjects,
  });

  const removeMutation = useMutation({
    mutationFn: (employeeId: string) => removeTeamMember(project!._id, employeeId),
    onSettled: refreshProjects,
  });

  if (!project) return null;

  const members = project.teamMembers.filter((m): m is EmployeeRef => Boolean(m) && typeof m !== 'string');
  const memberIds = project.teamMembers.filter(Boolean).map(m => typeof m === 'string' ? m : m._id);
  const selfOption = currentUser && !currentUser.isAdmin && !memberIds.includes(currentUser.id)
    ? { _id: currentUser.id, firstName: currentUser.firstName, lastName: currentUser.lastName, email: currentUser.email }
    : undefined;
  const creatorId = typeof project.createdBy === 'string' ? project.createdBy : project.createdBy?._id;
  const canJoinSelf = Boolean(selfOption && (canAssign || (creatorId === currentUser?.id && permissions.includes('tasks:create'))));

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Team — ${project.name}`} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-4">
        {(canSearchEmployees || canJoinSelf) && <EmployeeCombobox
          label="Add team member"
          value={undefined}
          selfOption={canJoinSelf ? selfOption : undefined}
          canSearchEmployees={canSearchEmployees}
          excludeAdmins
          excludedIds={currentUser?.isAdmin ? [...memberIds, currentUser.id] : memberIds}
          onChange={(id) => { if (id && !addMutation.isPending) addMutation.mutate(id); }}
        />}
        {canJoinSelf && selfOption && <Button variant="secondary" size="sm" isLoading={addMutation.isPending} onClick={() => addMutation.mutate(selfOption._id)}>
          Add myself
        </Button>}
        {addMutation.isError && <ErrorText>Failed to add team member. Please try again.</ErrorText>}

        <div>
          <p className="mb-2 text-sm font-medium text-body">Current members ({members.length})</p>
          {members.length === 0 ? (
            <p className="text-sm text-faint">No team members yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded-md border border-line">
              {members.map((m) => (
                <li key={m._id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span>
                    {m.firstName} {m.lastName ?? ''} <span className="text-faint">— {m.email}</span>
                  </span>
                  {canAssign && <IconButton onClick={() => setRemoving(m)} aria-label="Remove team member">
                    <Trash2 className="h-4 w-4" />
                  </IconButton>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <ConfirmDialog
        isOpen={Boolean(removing)}
        title="Remove team member"
        message={`Remove ${removing?.firstName ?? ''} ${removing?.lastName ?? ''} from this project? Historical task/work records will be preserved.`}
        confirmLabel="Remove"
        isLoading={removeMutation.isPending}
        onConfirm={async () => { if (removing) await removeMutation.mutateAsync(removing._id); }}
        onCancel={() => setRemoving(null)}
      />
    </Modal>
  );
}
