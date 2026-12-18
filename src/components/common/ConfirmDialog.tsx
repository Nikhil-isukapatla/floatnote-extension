import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requireTypedText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = true,
  requireTypedText,
  onConfirm,
  onCancel,
}) => {
  const [typed, setTyped] = useState('');

  if (!open) return null;

  const canConfirm = !requireTypedText || typed.trim() === requireTypedText;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fn-confirm-title"
    >
      <div className="w-full max-w-sm rounded-xl border border-fn-border bg-fn-bg p-4 shadow-fn-panel text-fn-text">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {destructive && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-600 dark:text-red-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
            )}
            <h3 id="fn-confirm-title" className="text-sm font-semibold">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setTyped('');
              onCancel();
            }}
            aria-label="Close dialog"
            className="rounded-md p-1 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-fn-textSecondary">{description}</p>

        {requireTypedText && (
          <div className="mt-3">
            <label className="block text-[11px] font-medium text-fn-textSecondary">
              Type <span className="font-mono font-semibold text-fn-text">{requireTypedText}</span>{' '}
              to confirm:
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireTypedText}
              className="mt-1 w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs text-fn-text outline-none focus:border-fn-accent"
              autoFocus
            />
          </div>
        )}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setTyped('');
              onCancel();
            }}
            className="rounded-lg border border-fn-border bg-fn-bg px-3 py-1.5 text-xs font-medium text-fn-text hover:bg-fn-bgSecondary"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => {
              setTyped('');
              onConfirm();
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity disabled:opacity-40 ${
              destructive
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-fn-accent text-[#18181B] hover:bg-fn-accentHover'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
