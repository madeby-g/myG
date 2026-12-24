import { ReactNode, useEffect } from 'react';
import { Check, X } from 'lucide-react';

interface SectionHeaderProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function SectionHeader({ title, description, action }: SectionHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-slate-200/70 dark:border-slate-800/70">
      <div className="max-w-xl">
        <h1 className="text-2xl sm:text-3xl font-light tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h1>
        <p className="mt-1.5 text-sm font-light leading-relaxed text-slate-500 dark:text-slate-400">
          {description}
        </p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}

export function ToggleSwitch({ checked, onChange, disabled = false, label }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked
          ? 'bg-blue-700 dark:bg-blue-600'
          : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-200 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

interface SettingRowProps {
  title: string;
  description: string;
  meta?: string;
  control: ReactNode;
}

export function SettingRow({ title, description, meta, control }: SettingRowProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5 border-b border-slate-200/60 dark:border-slate-800/60 last:border-b-0">
      <div className="min-w-0 max-w-xl">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h3 className="text-[15px] font-normal text-slate-900 dark:text-slate-100">{title}</h3>
          {meta && (
            <span className="text-xs text-slate-500 dark:text-slate-400">{meta}</span>
          )}
        </div>
        <p className="mt-1 text-sm font-light text-slate-500 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
      </div>
      <div className="shrink-0 flex items-center">{control}</div>
    </div>
  );
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 3600);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border border-slate-800 dark:border-slate-200 text-sm font-medium max-w-sm"
    >
      {toast.tone === 'success' ? (
        <Check className="w-4 h-4 shrink-0 text-emerald-400 dark:text-emerald-700" />
      ) : (
        <X className="w-4 h-4 shrink-0 text-rose-400 dark:text-rose-700" />
      )}
      <span className="leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h2
          id="confirm-dialog-title"
          className="text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          {title}
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-transparent border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[40px] px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
              destructive
                ? 'bg-rose-700 hover:bg-rose-800'
                : 'bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function InputField({
  label,
  id,
  helper,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  id: string;
  helper?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-xs font-normal text-slate-600 dark:text-slate-400"
      >
        {label}
      </label>
      <input
        id={id}
        {...props}
        className={`min-h-[42px] px-3.5 py-2 text-sm font-light rounded-lg bg-white dark:bg-[#10141C] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0066FF] dark:focus:border-[#2E8BFF] transition-colors disabled:opacity-60 disabled:bg-slate-100 dark:disabled:bg-slate-900 ${
          props.className || ''
        }`}
      />
      {helper && (
        <span className="text-xs font-light text-slate-500 dark:text-slate-400">{helper}</span>
      )}
    </div>
  );
}

export function SelectField({
  label,
  id,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  id: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-xs font-normal text-slate-600 dark:text-slate-400"
      >
        {label}
      </label>
      <select
        id={id}
        {...props}
        className={`min-h-[42px] px-3.5 py-2 text-sm font-light rounded-lg bg-white dark:bg-[#10141C] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:border-[#0066FF] dark:focus:border-[#2E8BFF] transition-colors ${
          props.className || ''
        }`}
      >
        {children}
      </select>
    </div>
  );
}

export function UserAvatar({
  src,
  name,
  size = 'md',
}: {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const initials = (name || 'G')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 text-xs'
      : size === 'lg'
        ? 'w-16 h-16 text-lg'
        : 'w-11 h-11 text-sm';

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-200 dark:bg-slate-800`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 flex items-center justify-center font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border border-slate-200 dark:border-slate-700`}
      aria-label={name}
    >
      {initials || 'G'}
    </div>
  );
}
