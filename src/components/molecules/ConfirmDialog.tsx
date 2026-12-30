import { useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { Modal } from './Modal';
import { Button } from '@/components/atoms/Button';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  isLoading?: boolean;
  // Callers must return the actual request promise (mutateAsync, not mutate).
  onConfirm: () => Promise<unknown>;
  onCancel: () => void;
}

function failureMessage(error: unknown): string {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  const detail = isAxiosError(error) ? error.response?.data?.message : undefined;
  if (!status || status >= 500) {
    return 'The server did not confirm the result. The action may already have been applied. Close this dialog and refresh the list before trying again.';
  }
  if (status === 404 || status === 410) {
    return 'This record is no longer available. Close this dialog and refresh the list to check its current state.';
  }
  return (typeof detail === 'string' && detail ? detail : 'The action could not be completed.') +
    ' Close this dialog and check the updated list before trying again.';
}

export function ConfirmDialog({ isOpen, ...props }: ConfirmDialogProps) {
  // Mount a fresh operation for every open, so errors/locks cannot leak into
  // the next record's confirmation.
  return isOpen ? <OpenConfirmDialog {...props} /> : null;
}

function OpenConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  isLoading,
  onConfirm,
  onCancel,
}: Omit<ConfirmDialogProps, 'isOpen'>) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = pending || Boolean(isLoading);

  function dismiss() {
    if (!inFlight.current && !busy) onCancel();
  }

  async function confirm() {
    // Synchronous lock also covers clicks before React paints the disabled button.
    if (inFlight.current || busy || error) return;
    inFlight.current = true;
    setPending(true);
    try {
      await onConfirm();
      // Acknowledged success closes the dialog independent of list refresh.
      onCancel();
    } catch (e) {
      // Never report success or resend a destructive request when its result is
      // uncertain (including a response lost after the server committed it).
      setError(failureMessage(e));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={dismiss}
      dismissDisabled={busy}
      title={title}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={dismiss} disabled={busy}>
            {error ? 'Close' : 'Cancel'}
          </Button>
          <Button type="button" variant="danger" onClick={confirm} isLoading={busy} disabled={Boolean(error)}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-subtle">{message}</p>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
    </Modal>
  );
}
