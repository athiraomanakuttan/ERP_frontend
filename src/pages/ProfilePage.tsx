import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, KeyRound, Trash2, UserRound } from 'lucide-react';
import { Button } from '@/components/atoms/Button';
import { FormField } from '@/components/molecules/FormField';
import { ErrorText } from '@/components/atoms/ErrorText';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { changePasswordRequest, updateProfilePhotoRequest } from '@/features/auth/authService';
import { logout, setEmployee } from '@/features/auth/authSlice';
import { passwordField, scrollToFirstError } from '@/utils/validation';
import { useNavigate } from 'react-router-dom';

const MAX_PHOTO_BYTES = 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg','image/png','image/webp']);

export function ProfilePage() {
  const employee = useAppSelector((s) => s.auth.employee);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const photoMutation = useMutation({
    mutationFn: updateProfilePhotoRequest,
    onSuccess: (data) => {
      if (employee) dispatch(setEmployee({ ...employee, profilePhotoUrl: data.profilePhotoUrl }));
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['session'] });
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () => changePasswordRequest(currentPassword, newPassword),
    onSuccess: () => {
      dispatch(logout());
      queryClient.clear();
      navigate('/login', { replace: true });
    },
  });

  function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoError('');
    if (!ALLOWED_TYPES.has(file.type)) return setPhotoError('Use a JPG, PNG or WebP image.');
    if (file.size > MAX_PHOTO_BYTES) return setPhotoError('Profile photo must be 1 MB or smaller.');
    const reader = new FileReader();
    reader.onload = () => photoMutation.mutate(String(reader.result));
    reader.readAsDataURL(file);
  }

  function submitPassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError('');
    if (!currentPassword) { setPasswordError('Current password is required.'); scrollToFirstError(); return; }
    const parsed = passwordField.safeParse(newPassword);
    if (!parsed.success) { setPasswordError(parsed.error.issues[0]?.message || 'Enter a valid new password.'); scrollToFirstError(); return; }
    if (newPassword !== confirmPassword) { setPasswordError('New password and confirmation do not match.'); scrollToFirstError(); return; }
    passwordMutation.mutate();
  }

  return <div className="mx-auto max-w-3xl space-y-6">
    <div><h1 className="text-2xl font-bold text-heading">My Profile</h1><p className="text-sm text-subtle">Manage your profile photo and account password.</p></div>
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-panel">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        {employee?.profilePhotoUrl ? <img src={employee.profilePhotoUrl} alt="Profile" className="h-24 w-24 rounded-full border border-line object-cover" /> : <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"><UserRound className="h-10 w-10" /></div>}
        <div className="min-w-0 flex-1"><h2 className="text-lg font-semibold text-heading">{employee?.firstName} {employee?.lastName ?? ''}</h2><p className="text-sm text-subtle">{employee?.email}</p><p className="mt-1 text-xs text-faint">JPG, PNG or WebP · maximum 1 MB</p><div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={() => inputRef.current?.click()} isLoading={photoMutation.isPending}><Camera className="h-4 w-4"/>Upload photo</Button>{employee?.profilePhotoUrl && <Button type="button" variant="ghost" onClick={() => photoMutation.mutate('')}><Trash2 className="h-4 w-4"/>Remove</Button>}</div><input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handlePhoto}/>{photoError && <div className="mt-2"><ErrorText>{photoError}</ErrorText></div>}{photoMutation.isError && <div className="mt-2"><ErrorText>Unable to update profile photo.</ErrorText></div>}</div>
      </div>
    </section>
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-panel">
      <div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-primary-50 p-2 text-primary-600 dark:bg-primary-950/30"><KeyRound className="h-5 w-5"/></div><div><h2 className="font-semibold text-heading">Change password</h2><p className="text-xs text-subtle">You will be signed out after changing your password.</p></div></div>
      <form onSubmit={submitPassword} className="space-y-4"><FormField id="currentPassword" label="Current password" required type="password" autoComplete="current-password" value={currentPassword} onChange={(e)=>setCurrentPassword(e.target.value)}/><FormField id="newPassword" label="New password" required type="password" autoComplete="new-password" value={newPassword} onChange={(e)=>setNewPassword(e.target.value)} error={passwordError || undefined}/><FormField id="confirmPassword" label="Confirm new password" required type="password" autoComplete="new-password" value={confirmPassword} onChange={(e)=>setConfirmPassword(e.target.value)}/>{passwordMutation.isError && <ErrorText>{(passwordMutation.error as any)?.response?.data?.message || 'Unable to change password.'}</ErrorText>}<Button type="submit" isLoading={passwordMutation.isPending}>Change password</Button></form>
    </section>
  </div>;
}
