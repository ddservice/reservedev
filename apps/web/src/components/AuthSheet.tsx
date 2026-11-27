'use client';

import { useEffect, useRef, useState } from 'react';
import { Lock, X } from 'lucide-react';

export function AuthSheet({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setError(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? 'Authentication failed');
        return;
      }
      await onSuccess();
      onClose();
    } catch {
      setError('Unable to reach local server');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Operator Sign In"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(400px,92vw)] rounded-[10px] border p-0 shadow-xl backdrop:bg-black/35"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
      }}
    >
      <form onSubmit={handleSubmit} className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-[15px] font-semibold">Operator Authentication</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="rounded-[4px] p-1 hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
          Sign in to trigger monitor runs, manage purchase intents, confirm assisted cart gates, or edit system settings.
        </p>

        <div className="space-y-3">
          <label className="block text-[12px]">
            <span className="mb-1 block font-medium">Username</span>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-[6px] border px-2.5 py-1.5 text-[13px] outline-none"
              style={{
                backgroundColor: 'var(--bg-content)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </label>
          <label className="block text-[12px]">
            <span className="mb-1 block font-medium">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Default local dev: reserve-local-2026"
              className="w-full rounded-[6px] border px-2.5 py-1.5 text-[13px] outline-none"
              style={{
                backgroundColor: 'var(--bg-content)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </label>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-[6px] px-2.5 py-1.5 text-[12px]"
            style={{ backgroundColor: 'var(--status-err-bg)', color: 'var(--status-err)' }}
          >
            {error}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[6px] border px-3 py-1.5 text-[12px] font-medium"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-[6px] px-3.5 py-1.5 text-[12px] font-medium disabled:opacity-60"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
