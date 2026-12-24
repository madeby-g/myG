import { FormEvent, useState } from 'react';
import { ArrowRight, CreditCard } from 'lucide-react';
import { LunaMark } from './LunaMark';
import { LEGACY_PLAN_CATALOG, LegacyPlanId, SERVICE_CATALOG, formatAccessCard } from '../types/lulab';
import signInBackdropImg from '../assets/images/lulab_signin_backdrop_1797961387011.jpg';

interface SignInScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (
    displayName: string,
    email: string,
    password: string,
    accessCard: string,
    legacyPlan: LegacyPlanId | '',
  ) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  error: string | null;
  notice: string | null;
  onClearError: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

export function SignInScreen({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  error,
  notice,
  onClearError,
}: SignInScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accessCard, setAccessCard] = useState('');
  const [legacyPlan, setLegacyPlan] = useState<LegacyPlanId | ''>('');
  const [busy, setBusy] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    onClearError();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'signin') {
        await onEmailSignIn(email, password);
      } else if (mode === 'signup') {
        await onEmailSignUp(displayName, email, password, accessCard, legacyPlan);
      } else {
        await onPasswordReset(email);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    try {
      await onGoogleSignIn();
    } finally {
      setBusy(false);
    }
  };

  const inputClassName =
    'min-h-[48px] px-4 py-2.5 text-sm font-light rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] placeholder:text-[#747775] hover:bg-[#E5ECF7] dark:hover:bg-[#182131] focus:bg-white dark:focus:bg-[#1B2333] focus:border-[#0066FF] dark:focus:border-[#4D9AFF] transition-colors';

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F0F4F9] dark:bg-[#0E131D] text-[#1F1F1F] dark:text-[#E3E7EF] p-4 sm:p-8 lg:p-10">
      <div className="max-w-5xl w-full mx-auto my-auto m3-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Google Account Style Form Column */}
        <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <LunaMark className="w-9 h-9" />
              <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="font-display text-xl font-normal tracking-tight text-[#1F1F1F] dark:text-[#E3E7EF]">
                  myG
                </span>
                <span className="font-display text-lg font-light text-[#444746] dark:text-[#9AA0A6]">
                  Account
                </span>
              </div>
            </div>

            <h1 className="mt-7 text-[28px] sm:text-[34px] font-light tracking-[-0.025em] text-[#1F1F1F] dark:text-[#E3E7EF] leading-[1.15]">
              {mode === 'signin'
                ? 'Sign in'
                : mode === 'signup'
                  ? 'Create your myG Account'
                  : 'Reset your password'}
            </h1>
            <p className="mt-2 text-sm font-light leading-relaxed text-[#444746] dark:text-[#B4BAC6]">
              {mode === 'signin'
                ? 'Use your unified myG Account across all madebyG services.'
                : mode === 'signup'
                  ? 'New accounts wait for owner approval unless you activate an access card.'
                  : 'Enter your email address and we will send a password reset link.'}
            </p>

            {/* M3 Expressive Segmented Mode Switch */}
            {mode !== 'reset' && (
              <div className="mt-6 m3-segmented w-full">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  data-active={mode === 'signin' ? 'true' : 'false'}
                  className="m3-segmented-item flex-1"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  data-active={mode === 'signup' ? 'true' : 'false'}
                  className="m3-segmented-item flex-1"
                >
                  Create account
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'signup' && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-name"
                    className="text-xs font-normal text-[#444746] dark:text-[#B4BAC6] pl-0.5"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Jordan Lee"
                    className={inputClassName}
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-email"
                  className="text-xs font-normal text-[#444746] dark:text-[#B4BAC6] pl-0.5"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClassName}
                />
              </div>

              {mode !== 'reset' && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 pl-0.5">
                    <label
                      htmlFor="auth-password"
                      className="text-xs font-normal text-[#444746] dark:text-[#B4BAC6]"
                    >
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-xs font-medium text-[#0066FF] dark:text-[#7CACF8] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className={inputClassName}
                  />
                </div>
              )}

              {mode === 'signup' && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-card"
                    className="text-xs font-normal text-[#444746] dark:text-[#B4BAC6] flex items-center gap-1.5 pl-0.5"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-[#0066FF] dark:text-[#7CACF8]" />
                    <span>myG Access Card (optional)</span>
                  </label>
                  <input
                    id="auth-card"
                    type="text"
                    inputMode="numeric"
                    value={accessCard}
                    onChange={(e) => setAccessCard(formatAccessCard(e.target.value))}
                    placeholder="4000 0000 0000 0000"
                    className={`${inputClassName} font-mono tabular-nums tracking-wider`}
                  />
                  <span className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] pl-0.5">
                    Have an invite card? Enter its 16 digits to skip waiting for approval.
                  </span>
                </div>
              )}

              {mode === 'signup' && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-legacy-plan"
                    className="text-xs font-normal text-[#444746] dark:text-[#B4BAC6] pl-0.5"
                  >
                    Legacy GNet plan (optional)
                  </label>
                  <select
                    id="auth-legacy-plan"
                    value={legacyPlan}
                    onChange={(e) => setLegacyPlan(e.target.value as LegacyPlanId | '')}
                    className={inputClassName}
                  >
                    <option value="">No legacy plan</option>
                    {LEGACY_PLAN_CATALOG.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] pl-0.5">
                    Updating from GPass GPremium, GNet GPremium, or GNet GLabs? Select it to migrate.
                  </span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-xs leading-relaxed text-rose-800 dark:text-rose-200"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200"
                >
                  {notice}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="m3-btn-filled w-full min-h-[48px] px-6 py-3 text-sm font-medium justify-between cursor-pointer disabled:opacity-60"
              >
                <span>
                  {busy
                    ? 'Please wait...'
                    : mode === 'signin'
                      ? 'Next'
                      : mode === 'signup'
                        ? accessCard.replace(/\D/g, '').length === 16
                          ? 'Create account & activate card'
                          : 'Create account'
                        : 'Send reset link'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              {mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="w-full text-center text-xs font-medium text-[#0052D4] dark:text-[#A8C7FA] hover:underline cursor-pointer py-1.5"
                >
                  Back to sign in
                </button>
              )}
            </form>

            {mode !== 'reset' && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-[#747775]">
                  <div className="flex-1 h-px bg-[#E1E5EC] dark:bg-white/[0.08]" />
                  <span>or</span>
                  <div className="flex-1 h-px bg-[#E1E5EC] dark:bg-white/[0.08]" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={busy}
                  className="m3-btn-outlined w-full min-h-[46px] px-5 py-2.5 text-sm cursor-pointer disabled:opacity-60"
                >
                  Continue with Google
                </button>
              </>
            )}
          </div>

          <div className="mt-8 pt-5 border-t border-[#E6EAF0] dark:border-white/[0.08] text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">
            {SERVICE_CATALOG.map((s) => s.name).join(' · ')}
          </div>
        </div>

        {/* Right: Sculptural Editorial Backdrop */}
        <div className="hidden lg:block lg:col-span-6 p-3">
          <div className="w-full h-full relative overflow-hidden rounded-[24px] bg-[#D3E3FD] dark:bg-[#131A26]">
            {!imgFailed ? (
              <img
                src={signInBackdropImg}
                alt="Minimalist architectural crescent shadow on pale plaster wall"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#F0F4F9] via-[#D3E3FD] to-[#A8C7FA] dark:from-[#0E131D] dark:via-[#142038] dark:to-[#0A0E17]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-10 max-w-lg">
              <p className="font-display text-2xl font-light text-white leading-snug">
                Quietly manage the identity behind your portal, music, mail, search, and home.
              </p>
              <p className="mt-2.5 text-sm font-light text-slate-200/90">
                Sign in with email and password or Google across every madebyG experience.
              </p>
            </div>
          </div>
        </div>
      </div>

      <footer className="max-w-5xl w-full mx-auto pt-4 px-2 text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] flex items-center justify-between gap-2">
        <span>madebyG · myG Account</span>
        <span>Single Sign-On</span>
      </footer>
    </div>
  );
}
