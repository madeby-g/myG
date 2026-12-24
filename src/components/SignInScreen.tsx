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

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#FAFAFA] dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100">
      {/* Left: Email/Password + Google Sign-In Column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-6 sm:px-12 lg:px-14 py-8 min-h-screen">
        <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100">
          <LunaMark className="w-9 h-9" />
          <span className="font-display text-lg font-light tracking-tight whitespace-nowrap">
            myG
          </span>
        </div>

        <main className="my-auto py-10 max-w-sm w-full mx-auto lg:mx-0">
          <p className="text-xs font-light text-slate-500 dark:text-slate-400">
            madebyG
          </p>
          <h1 className="mt-2 text-3xl font-light tracking-tight text-slate-900 dark:text-slate-100 leading-[1.2]">
            {mode === 'signin'
              ? 'Sign in to myG'
              : mode === 'signup'
                ? 'Create your account'
                : 'Reset password'}
          </h1>
          <p className="mt-2 text-sm font-light leading-relaxed text-slate-500 dark:text-slate-400">
            {mode === 'signin'
              ? 'Continue with email or Google.'
              : mode === 'signup'
                ? 'New accounts wait for owner approval unless you enter an access card.'
                : 'Enter your email and we will send a reset link.'}
          </p>

          {/* Segmented Mode Switch */}
          {mode !== 'reset' && (
            <div className="mt-6 inline-flex w-full p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'signin'
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Create account
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-name"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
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
                  className="min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-700 dark:focus:border-blue-500"
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auth-email"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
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
                className="min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-700 dark:focus:border-blue-500"
              />
            </div>

            {mode !== 'reset' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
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
                  className="min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-700 dark:focus:border-blue-500"
                />
              </div>
            )}

            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-card"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                  <span>myG Access Card (optional)</span>
                </label>
                <input
                  id="auth-card"
                  type="text"
                  inputMode="numeric"
                  value={accessCard}
                  onChange={(e) => setAccessCard(formatAccessCard(e.target.value))}
                  placeholder="4000 0000 0000 0000"
                  className="min-h-[42px] px-3.5 py-2 font-mono text-sm tabular-nums tracking-wider rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-700 dark:focus:border-blue-500"
                />
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Have an invite card? Enter its 16 digits to skip waiting for approval.
                </span>
              </div>
            )}

            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-legacy-plan"
                  className="text-xs font-normal text-slate-600 dark:text-slate-400"
                >
                  Legacy GNet plan (optional)
                </label>
                <select
                  id="auth-legacy-plan"
                  value={legacyPlan}
                  onChange={(e) => setLegacyPlan(e.target.value as LegacyPlanId | '')}
                  className="min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-blue-500"
                >
                  <option value="">No legacy plan</option>
                  {LEGACY_PLAN_CATALOG.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Updating from GPass GPremium, GNet GPremium, GNet GLabs, or GNet services? Select it so we can migrate your account.
                </span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs leading-relaxed text-rose-800 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200"
              >
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium flex items-center justify-between hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>
                {busy
                  ? 'Please wait...'
                  : mode === 'signin'
                    ? 'Sign in with email'
                    : mode === 'signup'
                      ? accessCard.replace(/\D/g, '').length === 16
                        ? 'Create account & activate card'
                        : 'Submit account request'
                      : 'Send reset link'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="w-full text-center text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer py-1"
              >
                Back to sign in
              </button>
            )}
          </form>

          {mode !== 'reset' && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span>or</span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
              >
                Continue with Google
              </button>
            </>
          )}

          <div className="mt-8 pt-5 border-t border-slate-200/70 dark:border-slate-800/70 text-xs font-light text-slate-500 dark:text-slate-400">
            {SERVICE_CATALOG.map((s) => s.name).join(' · ')}
          </div>
        </main>

        <footer className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>madebyG</span>
          <span aria-hidden="true">·</span>
          <span>Single Sign-On Account</span>
        </footer>
      </div>

      {/* Right: Architectural Editorial Visual */}
      <div className="hidden lg:block lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-slate-200 dark:bg-slate-900">
        {!imgFailed ? (
          <img
            src={signInBackdropImg}
            alt="Minimalist architectural crescent shadow on pale plaster wall"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-100 via-slate-200 to-slate-300 dark:from-slate-900 dark:via-slate-800 dark:to-slate-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-12 max-w-xl">
          <p className="font-display text-2xl font-medium text-white leading-snug">
            Quietly manage the identity behind your portal, music, mail, search, and home.
          </p>
          <p className="mt-2.5 text-sm text-slate-200/90">
            Sign in with email and password or Google — no Google account required.
          </p>
        </div>
      </div>
    </div>
  );
}
