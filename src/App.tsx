import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Compass,
  CreditCard,
  Grid,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  Mail,
  Menu,
  Music2,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  isAdminUser,
  loadAccountBundle,
  loadOrCreateAccountBundle,
  redeemAccessCardForPendingUser,
  submitLegacyAccountNotice,
} from './lib/lulabService';
import {
  AccountBundle,
  LegacyPlanId,
  NavSection,
  SERVICE_CATALOG,
  ServiceKey,
  ThemePreference,
} from './types/lulab';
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
  { id: 'subscription', label: 'Payments & plan', icon: CreditCard },
  { id: 'services', label: 'Connected apps', icon: Grid },
  { id: 'privacy', label: 'Data & privacy', icon: Lock },
  { id: 'family', label: 'fambyG', icon: Users },
];

const APP_LAUNCHER_ICONS: Partial<Record<ServiceKey, typeof Home>> = {
  portal: LayoutGrid,
  home: Home,
  search: Compass,
  music: Music2,
  mail: Mail,
  studio: SlidersHorizontal,
};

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
  const [launcherOpen, setLauncherOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const launcherRef = useRef<HTMLDivElement | null>(null);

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
    if (!accountMenuOpen && !launcherOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
      if (launcherOpen && launcherRef.current && !launcherRef.current.contains(target)) {
        setLauncherOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
        setLauncherOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen, launcherOpen]);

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
      setLauncherOpen(false);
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
    setLauncherOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F0F4F9] dark:bg-[#0E131D]">
        <div className="flex items-center gap-3 text-[#444746] dark:text-[#B4BAC6]">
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
      <>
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
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const activeNav = navItems.find((item) => item.id === section) || navItems[0];
  const displayName = bundle?.account.displayName || user.displayName || 'myG Member';
  const firstName = displayName.split(/\s+/)[0] || 'there';
  const avatarSrc = bundle?.account.avatarUrl || user.photoURL || '';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-6 h-16 flex items-center gap-2.5 shrink-0">
        <LunaMark className="w-8 h-8" />
        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="font-display text-xl font-normal tracking-tight text-[#1F1F1F] dark:text-[#E3E7EF]">
            myG
          </span>
          <span className="font-display text-lg font-light text-[#444746] dark:text-[#9AA0A6]">
            Account
          </span>
        </div>
      </div>

      <nav className="flex-1 pr-3 pl-2 py-2 space-y-1 overflow-y-auto" aria-label="Account sections">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full min-h-[46px] px-4 py-2.5 rounded-full active:rounded-2xl text-sm flex items-center gap-3.5 transition-all duration-150 ease-[cubic-bezier(0.34,1.4,0.64,1)] cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#D3E3FD] text-[#001D4F] font-medium dark:bg-[#0044B8] dark:text-[#D3E3FD]'
                  : 'text-[#444746] font-light dark:text-[#B4BAC6] hover:bg-[#E1E7F0] dark:hover:bg-white/[0.06] hover:text-[#1F1F1F] dark:hover:text-[#E3E7EF]'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  active ? 'text-[#0052D4] dark:text-[#D3E3FD]' : ''
                }`}
                strokeWidth={active ? 2 : 1.65}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 shrink-0 text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] flex items-center justify-between">
        <span>madebyG</span>
        <span aria-hidden="true">·</span>
        <span className="truncate">{user.email}</span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F0F4F9] dark:bg-[#0E131D] text-[#1F1F1F] dark:text-[#E3E7EF]">
      {/* Desktop Google Workspace / M3 Expressive Navigation Drawer */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-[#F0F4F9] dark:bg-[#0E131D] z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Modal Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[84vw] bg-[#F0F4F9] dark:bg-[#131823] h-full rounded-r-[28px] flex flex-col shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-4 p-2 rounded-full text-[#444746] dark:text-[#B4BAC6] hover:bg-[#E1E7F0] dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Workspace Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 h-16 px-4 sm:px-8 bg-[#F0F4F9]/90 dark:bg-[#0E131D]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[42px] min-w-[42px] -ml-2 flex items-center justify-center rounded-full text-[#444746] dark:text-[#B4BAC6] hover:bg-[#E1E7F0] dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="font-display font-normal text-[#1F1F1F] dark:text-[#E3E7EF] whitespace-nowrap shrink-0 cursor-pointer hover:underline"
              >
                myG
              </button>
              <span className="text-[#8E918F] shrink-0" aria-hidden="true">
                /
              </span>
              <span className="text-[#444746] dark:text-[#B4BAC6] font-light truncate">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Google 9-Dot App Launcher */}
            <div className="relative" ref={launcherRef}>
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  setLauncherOpen((prev) => !prev);
                }}
                aria-haspopup="menu"
                aria-expanded={launcherOpen}
                aria-label="madebyG apps"
                className="w-10 h-10 rounded-full inline-flex items-center justify-center text-[#444746] dark:text-[#B4BAC6] hover:bg-[#E1E7F0] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                  <circle cx="5" cy="5" r="1.75" />
                  <circle cx="12" cy="5" r="1.75" />
                  <circle cx="19" cy="5" r="1.75" />
                  <circle cx="5" cy="12" r="1.75" />
                  <circle cx="12" cy="12" r="1.75" />
                  <circle cx="19" cy="12" r="1.75" />
                  <circle cx="5" cy="19" r="1.75" />
                  <circle cx="12" cy="19" r="1.75" />
                  <circle cx="19" cy="19" r="1.75" />
                </svg>
              </button>

              {launcherOpen && (
                <div
                  role="menu"
                  aria-label="madebyG apps"
                  className="m3-spring-enter absolute right-0 mt-2 w-80 rounded-[28px] bg-[#E9EEF6] dark:bg-[#1E2636] p-2.5 shadow-2xl z-50"
                >
                  <div className="rounded-[22px] bg-white dark:bg-[#161D2B] p-3 grid grid-cols-3 gap-1.5">
                    {SERVICE_CATALOG.map((svc) => {
                      const Icon = APP_LAUNCHER_ICONS[svc.key] || LayoutGrid;
                      return (
                        <a
                          key={svc.key}
                          href={`https://${svc.portalUrl}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setLauncherOpen(false)}
                          className="p-2.5 rounded-2xl hover:bg-[#EDF2FA] dark:hover:bg-[#232C3F] flex flex-col items-center gap-1.5 text-center transition-colors"
                        >
                          <div className="w-10 h-10 rounded-full bg-[#D3E3FD] dark:bg-[#0044B8] text-[#0052D4] dark:text-[#D3E3FD] flex items-center justify-center">
                            <Icon className="w-4 h-4" strokeWidth={1.8} />
                          </div>
                          <span className="text-[11px] font-normal text-[#1F1F1F] dark:text-[#E3E7EF] truncate w-full">
                            {svc.name}
                          </span>
                        </a>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('services')}
                    className="w-full mt-2 py-2 rounded-full text-xs font-medium text-[#0052D4] dark:text-[#A8C7FA] hover:bg-white/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    Manage connected apps
                  </button>
                </div>
              )}
            </div>

            {/* Google-Style Account Switcher & Popover */}
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setLauncherOpen(false);
                  setAccountMenuOpen((prev) => !prev);
                }}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                aria-label="Open myG account menu"
                className="p-1 rounded-full hover:bg-[#E1E7F0] dark:hover:bg-white/[0.08] transition-colors cursor-pointer flex items-center justify-center"
              >
                <UserAvatar src={avatarSrc} name={displayName} size="sm" />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account options"
                  className="m3-spring-enter absolute right-0 mt-2 w-80 rounded-[28px] bg-[#E9EEF6] dark:bg-[#1E2636] p-4 shadow-2xl z-50"
                >
                  <p className="text-center text-xs font-light text-[#444746] dark:text-[#B4BAC6] truncate">
                    {user.email}
                  </p>

                  <div className="mt-3 flex flex-col items-center">
                    <div className="relative">
                      <UserAvatar src={avatarSrc} name={displayName} size="lg" expressiveFrame />
                      <button
                        type="button"
                        onClick={() => handleNavigate('profile')}
                        aria-label="Change profile picture"
                        className="absolute -bottom-0.5 -right-0.5 z-20 w-7 h-7 rounded-full bg-white dark:bg-[#161D2B] text-[#1F1F1F] dark:text-[#E3E7EF] shadow-md flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="mt-3 text-lg font-light text-[#1F1F1F] dark:text-[#E3E7EF]">
                      Hi, {firstName}!
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavigate('profile')}
                      className="m3-btn-outlined mt-3 min-h-[36px] px-5 py-1.5 text-xs"
                    >
                      Manage your myG Account
                    </button>
                  </div>

                  <div className="mt-4 m3-list-group">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleNavigate('security')}
                      className="m3-list-item m3-list-item-interactive px-4 py-3 text-left text-xs font-normal text-[#1F1F1F] dark:text-[#E3E7EF] flex items-center gap-3 cursor-pointer"
                    >
                      <Shield className="w-4 h-4 text-[#0066FF] dark:text-[#7CACF8]" strokeWidth={1.7} />
                      <span>Security &amp; passkeys</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleNavigate('subscription')}
                      className="m3-list-item m3-list-item-interactive px-4 py-3 text-left text-xs font-normal text-[#1F1F1F] dark:text-[#E3E7EF] flex items-center gap-3 cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4 text-[#0066FF] dark:text-[#7CACF8]" strokeWidth={1.7} />
                      <span>Payments &amp; plusbyG</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleNavigate('family')}
                      className="m3-list-item m3-list-item-interactive px-4 py-3 text-left text-xs font-normal text-[#1F1F1F] dark:text-[#E3E7EF] flex items-center gap-3 cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-[#0066FF] dark:text-[#7CACF8]" strokeWidth={1.7} />
                      <span>fambyG household</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleSignOut()}
                    className="mt-3 w-full min-h-[42px] px-4 rounded-full bg-white dark:bg-[#161D2B] hover:bg-rose-50 dark:hover:bg-rose-950/35 text-xs font-medium text-[#1F1F1F] dark:text-[#E3E7EF] hover:text-rose-700 dark:hover:text-rose-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" strokeWidth={1.7} />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-10">
          {loadingBundle && !bundle ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-44 rounded-[28px] bg-[#E3E9F3] dark:bg-[#161D2B]" />
              <div className="h-12 max-w-xl mx-auto rounded-full bg-[#E3E9F3] dark:bg-[#161D2B]" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-44 rounded-[28px] bg-[#E3E9F3] dark:bg-[#161D2B]" />
                <div className="h-44 rounded-[28px] bg-[#E3E9F3] dark:bg-[#161D2B]" />
              </div>
            </div>
          ) : bundleError ? (
            <div className="max-w-lg m3-card p-8">
              <h1 className="text-lg font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                Could not load your account
              </h1>
              <p className="mt-2 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed break-words">
                {bundleError}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="m3-btn-filled mt-5 cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : bundle ? (
            <div key={section} className="m3-spring-enter">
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
            </div>
          ) : null}
        </main>

        <footer className="no-print px-4 sm:px-8 lg:px-10 py-6 text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
            <span>madebyG · myG Account</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => handleNavigate('privacy')}
                className="hover:text-[#1F1F1F] dark:hover:text-[#E3E7EF] cursor-pointer"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('security')}
                className="hover:text-[#1F1F1F] dark:hover:text-[#E3E7EF] cursor-pointer"
              >
                Security
              </button>
            </div>
          </div>
        </footer>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
