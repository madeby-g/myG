import { ReactNode, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';

interface SectionHeaderProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function SectionHeader({ title, description, action }: SectionHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-2">
      <div className="max-w-2xl">
        <h1 className="text-[28px] sm:text-[36px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
          {title}
        </h1>
        <p className="mt-2 text-sm font-light leading-relaxed text-[#444746] dark:text-[#B4BAC6]">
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
      className={`group relative inline-flex h-8 w-[52px] shrink-0 items-center rounded-full border-2 transition-all duration-200 ease-[cubic-bezier(0.34,1.4,0.64,1)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked
          ? 'bg-[#0066FF] dark:bg-[#4D9AFF] border-transparent'
          : 'bg-[#E3E8F0] dark:bg-[#1E2738] border-[#747775] dark:border-[#8E918F]'
      }`}
    >
      <span
        className={`inline-flex items-center justify-center rounded-full transition-all duration-200 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${
          checked
            ? 'h-6 w-6 translate-x-[22px] bg-white dark:bg-[#00225C] text-[#0066FF] dark:text-[#D3E3FD] shadow-xs group-hover:scale-105'
            : 'h-4 w-4 translate-x-1.5 bg-[#747775] dark:bg-[#8E918F] group-hover:bg-[#444746] dark:group-hover:bg-[#C4C7C5]'
        }`}
      >
        {checked && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
      </span>
    </button>
  );
}

interface SettingRowProps {
  title: string;
  description: string;
  meta?: string;
  control: ReactNode;
  segmented?: boolean;
}

export function SettingRow({
  title,
  description,
  meta,
  control,
  segmented = false,
}: SettingRowProps) {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        segmented
          ? 'm3-list-item px-6 py-5'
          : 'py-5 border-b border-[#E1E5EC] dark:border-white/[0.08] last:border-b-0'
      }`}
    >
      <div className="min-w-0 max-w-xl">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h3 className="text-[15px] font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">{title}</h3>
          {meta && (
            <span className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">{meta}</span>
          )}
        </div>
        <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
          {description}
        </p>
      </div>
      <div className="shrink-0 flex items-center">{control}</div>
    </div>
  );
}

export function LinearMeter({
  percent,
  label,
}: {
  percent: number;
  label?: string;
}) {
  const clamped = Math.max(4, Math.min(100, percent));
  return (
    <div className="w-full">
      <div className="m3-progress-track" role="progressbar" aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} aria-label={label || 'Progress'}>
        <div className="m3-progress-fill" style={{ width: `${clamped}%` }} />
      </div>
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
      className="no-print m3-spring-enter fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-[#1F1F1F] dark:bg-[#E3E7EF] text-white dark:text-[#1F1F1F] shadow-xl text-sm font-normal max-w-sm"
    >
      {toast.tone === 'success' ? (
        <Check className="w-4 h-4 shrink-0 text-[#7CACF8] dark:text-[#0052D4]" />
      ) : (
        <X className="w-4 h-4 shrink-0 text-rose-400 dark:text-rose-700" />
      )}
      <span className="leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 p-1 rounded-full opacity-75 hover:opacity-100 cursor-pointer shrink-0"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="m3-spring-enter w-full max-w-md m3-card shadow-2xl p-7">
        <h2
          id="confirm-dialog-title"
          className="text-xl font-light text-[#1F1F1F] dark:text-[#E3E7EF]"
        >
          {title}
        </h2>
        <p className="mt-2.5 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
          {description}
        </p>
        <div className="mt-7 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="m3-btn-outlined min-h-[42px] px-5 py-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[42px] px-5 py-2 text-sm font-medium rounded-full active:rounded-[14px] active:scale-[0.98] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
              destructive
                ? 'bg-rose-700 hover:bg-rose-800 text-white'
                : 'bg-[#0066FF] hover:bg-[#0052D4] text-white dark:bg-[#4D9AFF] dark:text-[#061838]'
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
        className="text-xs font-normal text-[#444746] dark:text-[#B4BAC6] pl-0.5"
      >
        {label}
      </label>
      <input
        id={id}
        {...props}
        className={`min-h-[48px] px-4 py-2.5 text-sm font-light rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] placeholder:text-[#747775] dark:placeholder:text-[#747775] hover:bg-[#E5ECF7] dark:hover:bg-[#182131] focus:bg-white dark:focus:bg-[#1B2333] focus:border-[#0066FF] dark:focus:border-[#4D9AFF] transition-colors disabled:opacity-60 disabled:bg-[#E8EDF4] dark:disabled:bg-[#101620] ${
          props.className || ''
        }`}
      />
      {helper && (
        <span className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] pl-0.5">
          {helper}
        </span>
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
        className="text-xs font-normal text-[#444746] dark:text-[#B4BAC6] pl-0.5"
      >
        {label}
      </label>
      <select
        id={id}
        {...props}
        className={`min-h-[48px] px-4 py-2.5 text-sm font-light rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] hover:bg-[#E5ECF7] dark:hover:bg-[#182131] focus:bg-white dark:focus:bg-[#1B2333] focus:border-[#0066FF] dark:focus:border-[#4D9AFF] transition-colors ${
          props.className || ''
        }`}
      >
        {children}
      </select>
    </div>
  );
}

export function ScallopedHalo({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M60.00 1.30C65.12 1.30 68.78 10.28 73.02 11.41C77.26 12.55 84.91 6.60 89.35 9.16C93.79 11.73 92.46 21.33 95.57 24.43C98.67 27.54 108.27 26.21 110.84 30.65C113.40 35.09 107.45 42.74 108.59 46.98C109.72 51.22 118.70 54.88 118.70 60.00C118.70 65.12 109.72 68.78 108.59 73.02C107.45 77.26 113.40 84.91 110.84 89.35C108.27 93.79 98.67 92.46 95.57 95.57C92.46 98.67 93.79 108.27 89.35 110.84C84.91 113.40 77.26 107.45 73.02 108.59C68.78 109.72 65.12 118.70 60.00 118.70C54.88 118.70 51.22 109.72 46.98 108.59C42.74 107.45 35.09 113.40 30.65 110.84C26.21 108.27 27.54 98.67 24.43 95.57C21.33 92.46 11.73 93.79 9.16 89.35C6.60 84.91 12.55 77.26 11.41 73.02C10.28 68.78 1.30 65.12 1.30 60.00C1.30 54.88 10.28 51.22 11.41 46.98C12.55 42.74 6.60 35.09 9.16 30.65C11.73 26.21 21.33 27.54 24.43 24.43C27.54 21.33 26.21 11.73 30.65 9.16C35.09 6.60 42.74 12.55 46.98 11.41C51.22 10.28 54.88 1.30 60.00 1.30Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function UserAvatar({
  src,
  name,
  size = 'md',
  expressiveFrame = false,
}: {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  expressiveFrame?: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const initials = (name || 'G')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 text-xs'
      : size === 'xl'
        ? 'w-20 h-20 text-2xl'
        : size === 'lg'
          ? 'w-16 h-16 text-lg'
          : 'w-11 h-11 text-sm';

  const haloSizeClass =
    size === 'xl'
      ? 'w-24 h-24'
      : size === 'lg'
        ? 'w-20 h-20'
        : size === 'sm'
          ? 'w-11 h-11'
          : 'w-14 h-14';

  const core =
    src && !imgError ? (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} relative z-10 rounded-full object-cover ring-2 ring-white dark:ring-[#1B2333] shrink-0 bg-[#D3E3FD] dark:bg-[#0044B8]`}
      />
    ) : (
      <div
        className={`${sizeClass} relative z-10 rounded-full shrink-0 flex items-center justify-center font-normal bg-[#D3E3FD] dark:bg-[#0044B8] text-[#001D4F] dark:text-[#D3E3FD] ring-2 ring-white dark:ring-[#1B2333]`}
        aria-label={name}
      >
        {initials || 'G'}
      </div>
    );

  if (!expressiveFrame) {
    return core;
  }

  return (
    <div className={`${haloSizeClass} relative inline-flex items-center justify-center shrink-0`}>
      <ScallopedHalo
        className="w-full h-full text-[#D3E3FD] dark:text-[#00368F] absolute inset-0 pointer-events-none"
      />
      {core}
    </div>
  );
}
