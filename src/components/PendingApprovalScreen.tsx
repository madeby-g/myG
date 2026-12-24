import { FormEvent, useState } from 'react';
import { Clock, CreditCard, LogOut, MailCheck, RefreshCw, ShieldX } from 'lucide-react';
import { ApprovalStatus, formatAccessCard } from '../types/lulab';
import { LunaMark } from './LunaMark';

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
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100">
      <header className="h-16 px-6 sm:px-10 border-b border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <LunaMark className="w-9 h-9" />
          <span className="font-display text-lg font-light tracking-tight">myG</span>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-normal text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" strokeWidth={1.6} />
          Sign out
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white dark:bg-[#10141C] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                isRejected
                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400'
                  : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isRejected ? <ShieldX className="w-5 h-5" strokeWidth={1.5} /> : <Clock className="w-5 h-5" strokeWidth={1.5} />}
            </div>
            <div>
              <h1 className="text-xl font-light text-slate-900 dark:text-slate-100">
                {isRejected ? 'Access request declined' : 'Waiting for owner verification'}
              </h1>
              <p className="mt-1.5 text-sm font-light text-slate-500 dark:text-slate-400 leading-relaxed">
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
                className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3"
              >
                <label
                  htmlFor="pending-card-input"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5 text-slate-500" />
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
                    className="flex-1 min-h-[42px] px-3.5 py-2 font-mono text-sm tabular-nums tracking-wider rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-700 dark:focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null || cardInput.replace(/\D/g, '').length !== 16}
                    className="min-h-[42px] px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    {busy === 'card' ? 'Checking...' : 'Activate card'}
                  </button>
                </div>
              </form>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleCheck}
                  className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {busy === 'check' ? 'Checking...' : 'Check approval status'}
                </button>
                {!emailVerified && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleResend}
                    className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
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
              className="px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-200"
            >
              {notice}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
