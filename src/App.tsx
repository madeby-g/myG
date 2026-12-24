import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  ChevronDown,
  CreditCard,
  Grid,
  Home,
  Lock,
  LogOut,
  Menu,
  Shield,
  ShieldCheck,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  isAdminUser,
  loadAccountBundle,
  loadOrCreateAccountBundle,
  redeemAccessCardForPendingUser,
  submitLegacyAccountNotice,
} from './lib/lulabService';
import { AccountBundle, LegacyPlanId, NavSection, ThemePreference } from './types/lulab';
import { LunaMark } from './components/LunaMark';
import { SignInScreen } from './components/SignInScreen';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { OnboardingExperience } from './components/OnboardingExperience';
import { Toast, UserAvatar } from './components/ui/Primitives';
import { HomeView } from './components/views/HomeView';
import { ProfileView } from './components/views/ProfileView';
import { SecurityView } from './components/views/SecurityView';
import { SubscriptionView } from './components/views/SubscriptionView';
import { ServicesView } from './components/views/ServicesView';
import { PrivacyView } from './components/views/PrivacyView';
import { FamilyView } from './components/views/FamilyView';
import { AdminView } from './components/views/AdminView';

const BASE_NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'profile', label: 'Personal info', icon: UserIcon },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'subscription', label: 'Subscription', icon: CreditCard },
  { id: 'services', label: 'Connected services', icon: Grid },
  { id: 'privacy', label: 'Privacy & data', icon: Lock },
  { id: 'family', label: 'fambyG', icon: Users },
];

function applyThemeClass(theme: ThemePreference) {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldBeDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', shouldBeDark);
}

function formatAuthError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/password sign-in is not enabled yet. Enable Email/Password in Firebase Console → Authentication → Sign-in method.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Incorrect email or password.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Please choose a password with at least 6 characters.';
  }
  return raw.replace(/^Firebase:\s*/i, '');
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [bundle, setBundle] = useState<AccountBundle | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(false);
  const [bundleError, setBundleError] = useState<string | null>(null);

  const [pendingNotice, setPendingNotice] = useState<string | null>(null);
  const [pendingError, setPendingError] = useState<string | null>(null);

  const pendingSignUpRef = useRef<{
    displayName: string;
    accessCard: string;
    legacyPlan: LegacyPlanId | '';
  } | null>(null);

  const [section, setSection] = useState<NavSection>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    text: string;
    tone: 'success' | 'error';
  } | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setBundle(null);
        setBundleError(null);
        setPendingNotice(null);
        setPendingError(null);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;
  const admin = isAdminUser(user);

  const navItems = admin
    ? [...BASE_NAV_ITEMS, { id: 'admin' as NavSection, label: 'Admin', icon: ShieldCheck }]
    : BASE_NAV_ITEMS;

  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    setLoadingBundle(true);
    setBundleError(null);

    const signupOpts = pendingSignUpRef.current || undefined;
    pendingSignUpRef.current = null;

    loadOrCreateAccountBundle(user, signupOpts)
      .then(async (data) => {
        if (!active) return;
        if (signupOpts?.legacyPlan) {
          await submitLegacyAccountNotice(user.uid, {
            email: data.privateInfo.email || user.email || '',
            name: data.account.displayName,
            gnetHandle: '',
            legacyPlan: signupOpts.legacyPlan,
            services:
              signupOpts.legacyPlan === 'gnet-glabs'
                ? ['GNet Portal', 'GNet GLabs Beta']
                : signupOpts.legacyPlan === 'gpass-gpremium'
                  ? ['GNet Portal', 'GPass Discounts']
                  : ['GNet Portal'],
            notes: 'Reported during myG sign-up for migration from GNet.',
          }).catch(() => {
            // non-blocking
          });
          const refreshed = await loadAccountBundle(user.uid, user);
          if (!active) return;
          setBundle(refreshed);
          applyThemeClass(refreshed.account.theme);
          return;
        }
        setBundle(data);
        applyThemeClass(data.account.theme);
      })
      .catch(async (error: unknown) => {
        if (!active) return;
        const msg =
          error instanceof Error ? error.message : 'Unable to load your myG account.';
        // If an invalid access card was supplied at signup, create the pending account instead
        if (signupOpts?.accessCard && msg.toLowerCase().includes('access card')) {
          try {
            const fallback = await loadOrCreateAccountBundle(user, {
              displayName: signupOpts.displayName,
            });
            if (!active) return;
            setBundle(fallback);
            setPendingError(msg);
            return;
          } catch (innerErr) {
            setBundleError(
              innerErr instanceof Error ? innerErr.message : 'Unable to create account request.',
            );
            return;
          }
        }
        setBundleError(msg);
      })
      .finally(() => {
        if (active) setLoadingBundle(false);
      });

    return () => {
      active = false;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!bundle) return;
    applyThemeClass(bundle.account.theme);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (bundle.account.theme === 'system') applyThemeClass('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [bundle?.account.theme]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  const refreshBundle = useCallback(async () => {
    if (!uid || !user) return;
    const next = await loadAccountBundle(uid, user);
    setBundle(next);
  }, [uid, user]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(formatAuthError(error));
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      setAuthError(formatAuthError(error));
    }
  };

  const handleEmailSignUp = async (
    displayName: string,
    email: string,
    password: string,
    accessCard: string,
    legacyPlan: LegacyPlanId | '',
  ) => {
    setAuthError(null);
    setAuthNotice(null);
    pendingSignUpRef.current = {
      displayName: displayName.trim(),
      accessCard: accessCard.trim(),
      legacyPlan,
    };
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      void sendEmailVerification(cred.user).catch(() => {
        // non-blocking
      });
    } catch (error) {
      pendingSignUpRef.current = null;
      setAuthError(formatAuthError(error));
    }
  };

  const handlePasswordReset = async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAuthNotice('Password reset link sent. Check your inbox.');
    } catch (error) {
      setAuthError(formatAuthError(error));
    }
  };

  const handleRedeemCardPending = async (cardNumber: string) => {
    if (!user) return;
    setPendingError(null);
    setPendingNotice(null);
    try {
      const card = await redeemAccessCardForPendingUser(user, cardNumber);
      await refreshBundle();
      showToast(
        card.grantsPlus
          ? 'Access card activated — plusbyG unlocked.'
          : 'Access card activated — welcome to myG.',
      );
    } catch (error) {
      setPendingError(error instanceof Error ? error.message : 'Could not activate card.');
    }
  };

  const handleCheckApproval = async () => {
    setPendingError(null);
    setPendingNotice(null);
    try {
      await user?.reload();
      await refreshBundle();
      setPendingNotice('Status refreshed.');
    } catch (error) {
      setPendingError(error instanceof Error ? error.message : 'Could not refresh status.');
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setPendingError(null);
    setPendingNotice(null);
    try {
      await sendEmailVerification(user);
      setPendingNotice('Verification email sent. Check your inbox.');
    } catch (error) {
      setPendingError(formatAuthError(error));
    }
  };

  const handleSignOut = async () => {
    try {
      setAccountMenuOpen(false);
      await signOut(auth);
      setSection('home');
      setMobileMenuOpen(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Sign-out failed.', 'error');
    }
  };

  const handleNavigate = (next: NavSection) => {
    if (next === 'admin' && !admin) return;
    setSection(next);
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#0B0E14]">
        <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
          <LunaMark className="w-8 h-8" />
          <span className="text-sm font-light">Loading myG...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <SignInScreen
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onPasswordReset={handlePasswordReset}
        error={authError}
        notice={authNotice}
        onClearError={() => {
          setAuthError(null);
          setAuthNotice(null);
        }}
      />
    );
  }

  // Out-of-Box Experience for newly created accounts
  if (bundle && bundle.account.onboardingCompleted === false) {
    return (
      <>
        <OnboardingExperience
          user={user}
          isAdmin={admin}
          bundle={bundle}
          onComplete={refreshBundle}
          onSignOut={handleSignOut}
          onToast={showToast}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Approval gate for non-admin accounts awaiting owner verification or access card
  if (bundle && !admin && bundle.account.approvalStatus !== 'approved') {
    return (
      <PendingApprovalScreen
        email={user.email || bundle.account.accountEmail}
        displayName={bundle.account.displayName}
        status={bundle.account.approvalStatus}
        emailVerified={user.emailVerified}
        onRedeemCard={handleRedeemCardPending}
        onCheckStatus={handleCheckApproval}
        onResendVerification={handleResendVerification}
        onSignOut={handleSignOut}
        notice={pendingNotice}
        error={pendingError}
      />
    );
  }

  const activeNav = navItems.find((item) => item.id === section) || navItems[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center gap-2.5 shrink-0">
        <LunaMark className="w-8 h-8" />
        <span className="font-display text-lg font-light tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
          myG
        </span>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto" aria-label="Account sections">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full min-h-[40px] px-3 py-2 rounded-lg text-sm flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-50 text-blue-700 font-normal dark:bg-blue-500/15 dark:text-blue-400'
                  : 'text-slate-500 font-light dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600 dark:text-blue-400' : ''}`} strokeWidth={1.6} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200/60 dark:border-slate-800/60 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar
            src={bundle?.account.avatarUrl || user.photoURL || ''}
            name={bundle?.account.displayName || user.displayName || 'myG Member'}
            size="sm"
          />
          <div className="min-w-0">
            <p className="text-xs font-normal text-slate-900 dark:text-slate-100 truncate">
              {bundle?.account.displayName || user.displayName || 'myG Member'}
            </p>
            <p className="text-xs font-light text-slate-500 dark:text-slate-400 truncate">
              {user.email}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAFAFA] dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 bg-white dark:bg-[#0E1219] border-r border-slate-200/70 dark:border-slate-800/70 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-60 max-w-[82vw] bg-white dark:bg-[#0E1219] h-full border-r border-slate-200/70 dark:border-slate-800/70 flex flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-4 p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 h-16 px-4 sm:px-10 bg-[#FAFAFA]/85 dark:bg-[#0B0E14]/85 backdrop-blur-md border-b border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="font-display font-normal text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer hover:underline"
              >
                myG
              </button>
              <span className="text-slate-300 dark:text-slate-700 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-light truncate">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="relative shrink-0" ref={accountMenuRef}>
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={accountMenuOpen}
              aria-label="Open account menu"
              className="min-h-[40px] pl-1 pr-2 py-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/5 transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <UserAvatar
                src={bundle?.account.avatarUrl || user.photoURL || ''}
                name={bundle?.account.displayName || user.displayName || 'myG Member'}
                size="sm"
              />
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-150 ${
                  accountMenuOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={1.6}
              />
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label="Account options"
                className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-lg py-2 z-50"
              >
                <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center gap-3">
                  <UserAvatar
                    src={bundle?.account.avatarUrl || user.photoURL || ''}
                    name={bundle?.account.displayName || user.displayName || 'myG Member'}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {bundle?.account.displayName || user.displayName || 'myG Member'}
                    </p>
                    <p className="text-xs font-light text-slate-500 dark:text-slate-400 truncate">
                      {user.email}
                    </p>
                  </div>
                </div>

                <div className="py-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate('profile')}
                    className="w-full px-4 py-2 text-left text-xs font-normal text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.6} />
                    <span>Personal info &amp; photo</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate('security')}
                    className="w-full px-4 py-2 text-left text-xs font-normal text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.6} />
                    <span>Security</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate('subscription')}
                    className="w-full px-4 py-2 text-left text-xs font-normal text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.6} />
                    <span>Subscription</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate('family')}
                    className="w-full px-4 py-2 text-left text-xs font-normal text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.6} />
                    <span>fambyG</span>
                  </button>
                </div>

                <div className="pt-1.5 mt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleSignOut()}
                    className="w-full px-4 py-2 text-left text-xs font-normal text-rose-700 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 flex items-center gap-2.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-10 py-10 sm:py-12">
          {loadingBundle && !bundle ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-44 rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-12 max-w-xl rounded-lg bg-slate-200 dark:bg-slate-800" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-40 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-40 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-40 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-40 rounded-xl bg-slate-200 dark:bg-slate-800" />
              </div>
            </div>
          ) : bundleError ? (
            <div className="max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8">
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Could not load your account
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                {bundleError}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-5 min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : bundle ? (
            <>
              {section === 'home' && (
                <HomeView bundle={bundle} onNavigate={handleNavigate} />
              )}
              {section === 'profile' && (
                <ProfileView
                  uid={user.uid}
                  bundle={bundle}
                  onRefresh={refreshBundle}
                  onThemePreview={applyThemeClass}
                  onToast={showToast}
                />
              )}
              {section === 'security' && (
                <SecurityView
                  uid={user.uid}
                  emailVerified={user.emailVerified}
                  bundle={bundle}
                  onRefresh={refreshBundle}
                  onToast={showToast}
                />
              )}
              {section === 'subscription' && (
                <SubscriptionView
                  uid={user.uid}
                  isAdmin={admin}
                  bundle={bundle}
                  onRefresh={refreshBundle}
                  onToast={showToast}
                />
              )}
              {section === 'services' && (
                <ServicesView
                  uid={user.uid}
                  bundle={bundle}
                  onRefresh={refreshBundle}
                  onToast={showToast}
                />
              )}
              {section === 'privacy' && (
                <PrivacyView
                  uid={user.uid}
                  bundle={bundle}
                  onRefresh={refreshBundle}
                  onDeleted={handleSignOut}
                  onToast={showToast}
                />
              )}
              {section === 'family' && (
                <FamilyView
                  uid={user.uid}
                  bundle={bundle}
                  onRefresh={refreshBundle}
                  onToast={showToast}
                />
              )}
              {section === 'admin' && admin && (
                <AdminView
                  adminUid={user.uid}
                  onToast={showToast}
                  onSelfUpdated={refreshBundle}
                />
              )}
            </>
          ) : null}
        </main>

        <footer className="no-print px-4 sm:px-10 py-6 border-t border-slate-200/60 dark:border-slate-800/60 text-xs font-light text-slate-400 dark:text-slate-500">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <span>myG · madebyG</span>
          </div>
        </footer>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
