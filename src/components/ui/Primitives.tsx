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
        d="M52.9 6.6C56.8 2.4 63.2 2.4 67.1 6.6L71.2 11C73.9 13.9 78 15.1 81.9 14L87.8 12.4C93.2 11 98.7 14.2 100.1 19.6L101.7 25.5C102.8 29.4 105.8 32.4 109.7 33.5L115.6 35.1C121 36.5 124.2 42 122.8 47.4L121.2 53.3C120.1 57.2 121.3 61.3 124.2 64L128.6 68.1C132.8 72 132.8 78.4 128.6 82.3L124.2 86.4C121.3 89.1 120.1 93.2 121.2 97.1L122.8 103C124.2 108.4 121 113.9 115.6 115.3L109.7 116.9C105.8 118 102.8 121 101.7 124.9L100.1 130.8C98.7 136.2 93.2 139.4 87.8 138L81.9 136.4C78 135.3 73.9 136.5 71.2 139.4L67.1 143.8C63.2 148 56.8 148 52.9 143.8L48.8 139.4C46.1 136.5 42 135.3 38.1 136.4L32.2 138C26.8 139.4 21.3 136.2 19.9 130.8L18.3 124.9C17.2 121 14.2 118 10.3 116.9L4.4 115.3C-1 113.9 -4.2 108.4 -2.8 103L-1.2 97.1C-0.1 93.2 -1.3 89.1 -4.2 86.4L-8.6 82.3C-12.8 78.4 -12.8 72 -8.6 68.1L-4.2 64C-1.3 61.3 -0.1 57.2 -1.2 53.3L-2.8 47.4C-4.2 42 -1 36.5 4.4 35.1L10.3 33.5C14.2 32.4 17.2 29.4 18.3 25.5L19.9 19.6C21.3 14.2 26.8 11 32.2 12.4L38.1 14C42 15.1 46.1 13.9 48.8 11L52.9 6.6Z"
        transform="translate(0 -15) scale(0.99)"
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
    size === 'xl' ? 'w-24 h-24' : size === 'lg' ? 'w-20 h-20' : 'w-13 h-13';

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
    <div className="relative inline-flex items-center justify-center shrink-0">
      <ScallopedHalo
        className={`${haloSizeClass} text-[#D3E3FD] dark:text-[#00368F] absolute pointer-events-none`}
      />
      {core}
    </div>
  );
}
