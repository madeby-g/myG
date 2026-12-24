import { FormEvent, useState } from 'react';
import { Clock, CreditCard, LogOut, MailCheck, RefreshCw, ShieldX } from 'lucide-react';
import { ApprovalStatus, formatAccessCard } from '../types/lulab';
import { LunaMark } from './LunaMark';
import { ScallopedHalo } from './ui/Primitives';

interface PendingApprovalScreenProps {
  email: string;
  displayName: string;
  status: ApprovalStatus;
  emailVerified: boolean;
  onRedeemCard: (cardNumber: string) => Promise<void>;
  onCheckStatus: () => Promise<void>;
  onResendVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  notice: string | null;
  error: string | null;
}

export function PendingApprovalScreen({
  email,
  displayName,
  status,
  emailVerified,
  onRedeemCard,
  onCheckStatus,
  onResendVerification,
  onSignOut,
  notice,
  error,
}: PendingApprovalScreenProps) {
  const [cardInput, setCardInput] = useState('');
  const [busy, setBusy] = useState<'card' | 'check' | 'verify' | null>(null);

  const isRejected = status === 'rejected';

  const handleSubmitCard = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('card');
    try {
      await onRedeemCard(cardInput);
    } finally {
      setBusy(null);
    }
  };

  const handleCheck = async () => {
    setBusy('check');
    try {
      await onCheckStatus();
    } finally {
      setBusy(null);
    }
  };

  const handleResend = async () => {
    setBusy('verify');
    try {
      await onResendVerification();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F4F9] dark:bg-[#0E131D] text-[#1F1F1F] dark:text-[#E3E7EF]">
      <header className="h-16 px-6 sm:px-10 bg-[#F0F4F9]/90 dark:bg-[#0E131D]/90 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <LunaMark className="w-9 h-9" />
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="font-display text-xl font-normal tracking-tight">myG</span>
            <span className="font-display text-lg font-light text-[#444746] dark:text-[#9AA0A6]">
              Account
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="m3-btn-outlined min-h-[38px] px-4 py-1.5 text-xs"
        >
          <LogOut className="w-3.5 h-3.5" strokeWidth={1.7} />
          Sign out
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="m3-spring-enter w-full max-w-lg m3-card p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
              <ScallopedHalo
                className={`w-12 h-12 absolute ${
                  isRejected
                    ? 'text-rose-100 dark:text-rose-950/70'
                    : 'text-[#D3E3FD] dark:text-[#0044B8]'
                }`}
              />
              {isRejected ? (
                <ShieldX className="w-5 h-5 relative z-10 text-rose-700 dark:text-rose-300" strokeWidth={1.7} />
              ) : (
                <Clock className="w-5 h-5 relative z-10 text-[#0052D4] dark:text-[#D3E3FD]" strokeWidth={1.7} />
              )}
            </div>
            <div>
              <h1 className="text-2xl font-light tracking-tight text-[#1F1F1F] dark:text-[#E3E7EF]">
                {isRejected ? 'Access request declined' : 'Waiting for owner verification'}
              </h1>
              <p className="mt-1.5 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                {isRejected
                  ? `Your request for ${email} was not approved. Contact the administrator if you believe this was a mistake.`
                  : `Thanks, ${displayName}. Your request for ${email} has been sent for verification.`}
              </p>
            </div>
          </div>

          {!isRejected && (
            <>
              <form
                onSubmit={handleSubmitCard}
                className="pt-6 border-t border-[#E6EAF0] dark:border-white/[0.08] space-y-3"
              >
                <label
                  htmlFor="pending-card-input"
                  className="text-xs font-normal text-[#444746] dark:text-[#B4BAC6] flex items-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5 text-[#0066FF] dark:text-[#7CACF8]" />
                  <span>Have a myG Access Card? Skip waiting</span>
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="pending-card-input"
                    type="text"
                    inputMode="numeric"
                    required
                    value={cardInput}
                    onChange={(e) => setCardInput(formatAccessCard(e.target.value))}
                    placeholder="4000 0000 0000 0000"
                    className="flex-1 min-h-[48px] px-4 py-2.5 font-mono text-sm tabular-nums tracking-wider rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] placeholder:text-[#747775] focus:bg-white dark:focus:bg-[#1B2333] focus:border-[#0066FF] dark:focus:border-[#4D9AFF] transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null || cardInput.replace(/\D/g, '').length !== 16}
                    className="m3-btn-filled min-h-[48px] px-5 py-2 text-sm"
                  >
                    {busy === 'card' ? 'Checking...' : 'Activate card'}
                  </button>
                </div>
              </form>

              <div className="pt-5 border-t border-[#E6EAF0] dark:border-white/[0.08] flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleCheck}
                  className="m3-btn-tonal min-h-[42px] px-5 py-2 text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {busy === 'check' ? 'Checking...' : 'Check approval status'}
                </button>
                {!emailVerified && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleResend}
                    className="min-h-[42px] px-4 py-2 rounded-full text-xs font-medium text-[#0066FF] dark:text-[#7CACF8] hover:bg-[#D3E3FD]/50 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <MailCheck className="w-3.5 h-3.5" />
                    {busy === 'verify' ? 'Sending...' : 'Resend verification email'}
                  </button>
                )}
              </div>
            </>
          )}

          {error && (
            <div
              role="alert"
              className="px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200"
            >
              {notice}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
