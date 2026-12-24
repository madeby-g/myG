import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Camera,
  CreditCard,
  Grid,
  HardDrive,
  Lock,
  Search,
  Shield,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  AccountBundle,
  NavSection,
  SERVICE_CATALOG,
  SUBSCRIPTION_PLANS,
  formatCurrency,
  getEffectiveMonthlyCents,
  getEffectiveStorageLabel,
  getGPassTierLabel,
  getLegacyPlanLabel,
} from '../../types/lulab';
import { LinearMeter, ScallopedHalo, UserAvatar } from '../ui/Primitives';

interface HomeViewProps {
  bundle: AccountBundle;
  onNavigate: (section: NavSection) => void;
}

interface QuickLink {
  label: string;
  description: string;
  section: NavSection;
  keywords: string;
}

const SEARCHABLE_SETTINGS: QuickLink[] = [
  {
    label: 'Display name & photo',
    description: 'Update your name, picture, and language across portalbyG, tunesbyG, and createbyG.',
    section: 'profile',
    keywords: 'name profile photo upload avatar language timezone theme dark light',
  },
  {
    label: 'Recovery email & phone',
    description: 'Keep your backup contact info ready for account recovery.',
    section: 'profile',
    keywords: 'recovery email phone contact birthday country',
  },
  {
    label: 'Two-step verification',
    description: 'Require an extra step and manage backup recovery codes.',
    section: 'security',
    keywords: '2fa two-step verification mfa recovery codes backup',
  },
  {
    label: 'Passkeys & hardware keys',
    description: 'Register or remove passwordless sign-in keys.',
    section: 'security',
    keywords: 'passkey yubikey hardware security key login',
  },
  {
    label: 'Active devices & sessions',
    description: 'Review signed-in browsers and revoke access remotely.',
    section: 'security',
    keywords: 'devices sessions logout browser trusted sign out',
  },
  {
    label: 'myG subscription plan',
    description: 'Switch between Core, plusbyG, Studio, and Family tiers.',
    section: 'subscription',
    keywords: 'plan upgrade billing cycle monthly annual subscription cancel plusbyg storage 1tb 200gb',
  },
  {
    label: 'Payment methods & invoices',
    description: 'Manage saved cards, billing address, and past receipts.',
    section: 'subscription',
    keywords: 'card visa invoice receipt payment billing address',
  },
  {
    label: 'Connected madebyG services',
    description: 'Toggle single sign-on access for portalbyG, homebyG, searchbyG, tunesbyG, mailbyG, and createbyG.',
    section: 'services',
    keywords: 'portal home search music mail studio sso connected apps',
  },
  {
    label: 'Privacy settings & data export',
    description: 'Manage analytics, sync preferences, and download a copy of your account data.',
    section: 'privacy',
    keywords: 'export download privacy delete account data sync analytics',
  },
  {
    label: 'fambyG family sharing',
    description: 'Invite up to 5 household members to share your subscription.',
    section: 'family',
    keywords: 'fambyg family household invite members sharing seats',
  },
];

const QUICK_JUMP_CHIPS: Array<{ label: string; section: NavSection }> = [
  { label: 'Change photo', section: 'profile' },
  { label: 'Passkeys', section: 'security' },
  { label: 'plusbyG', section: 'subscription' },
  { label: 'Connected apps', section: 'services' },
  { label: 'fambyG', section: 'family' },
];

export function HomeView({ bundle, onNavigate }: HomeViewProps) {
  const [query, setQuery] = useState('');

  const { account, privateInfo, services, sessions, passkeys, family } = bundle;
  const currentPlan =
    SUBSCRIPTION_PLANS.find((p) => p.id === account.subscriptionPlan) ||
    SUBSCRIPTION_PLANS[0];
  const isOnPlus =
    account.subscriptionPlan === 'plus' ||
    (account.plusGrantedByAdmin && account.subscriptionPlan === 'free');
  const activePrice = getEffectiveMonthlyCents(
    currentPlan,
    account.billingCycle,
    account.plusStorageTier,
  );
  const activeStorage = getEffectiveStorageLabel(account, currentPlan);
  const storageFillPercent =
    activeStorage === '2 TB' || activeStorage === '2 TB shared'
      ? 92
      : activeStorage === '1 TB'
        ? 68
        : activeStorage === '200 GB'
          ? 38
          : 16;

  const enabledServices = SERVICE_CATALOG.filter((meta) => {
    const rec = services.find((s) => s.serviceKey === meta.key);
    return rec ? rec.enabled : true;
  }).length;
  const legacyPending = bundle.legacyAccounts.filter((l) => l.migrationStatus !== 'migrated');
  const hasLegacyLinkedService = bundle.linkedAccounts.some((l) => l.planStatus === 'legacy-free');
  const showLegacyUpdateBanner = legacyPending.length > 0 || hasLegacyLinkedService;

  const filteredSettings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return SEARCHABLE_SETTINGS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [query]);

  const securityChecksCompleted = [
    Boolean(privateInfo.recoveryEmail),
    account.twoFactorEnabled,
    passkeys.length > 0,
    account.loginAlertsEnabled,
  ].filter(Boolean).length;
  const securityPercent = (securityChecksCompleted / 4) * 100;

  const firstName = account.displayName.split(/\s+/)[0] || 'there';

  const entryBlocks: Array<{
    section: NavSection;
    title: string;
    summary: string;
    detail: string;
    icon: typeof User;
  }> = [
    {
      section: 'profile',
      title: 'Personal info & preferences',
      summary: 'Your myG identity across every madebyG service.',
      detail: `${account.language} · ${account.theme === 'system' ? 'System theme' : `${account.theme} theme`}`,
      icon: User,
    },
    {
      section: 'security',
      title: 'Security & sign-in',
      summary: 'Protect your unified login with two-step verification, passkeys, and device controls.',
      detail: `${securityChecksCompleted} of 4 checks complete · ${sessions.length} active ${sessions.length === 1 ? 'session' : 'sessions'}`,
      icon: Shield,
    },
    {
      section: 'subscription',
      title: 'Payments & subscriptions',
      summary: 'Manage your myG membership, storage capacity, saved cards, and receipts.',
      detail: account.plusGrantedByAdmin
        ? `plusbyG unlocked · ${activeStorage} · 2 accounts`
        : `${currentPlan.name} · ${activeStorage} · ${activePrice === 0 ? 'Free' : `${formatCurrency(activePrice)}/mo`}`,
      icon: CreditCard,
    },
    {
      section: 'services',
      title: 'Connected madebyG apps',
      summary: 'Control single sign-on access and link standalone accounts like tunesbyG.',
      detail: `${enabledServices} of ${SERVICE_CATALOG.length} apps · ${bundle.linkedAccounts.length} linked ${bundle.linkedAccounts.length === 1 ? 'account' : 'accounts'}`,
      icon: Grid,
    },
    {
      section: 'privacy',
      title: 'Data & privacy',
      summary: 'Choose personalization defaults, diagnostic analytics, or export your data.',
      detail: `Analytics ${privateInfo.analyticsSharing ? 'on' : 'off'} · Search sync ${privateInfo.searchHistorySync ? 'on' : 'off'}`,
      icon: Lock,
    },
    {
      section: 'family',
      title: 'fambyG household sharing',
      summary: 'Share homebyG scenes, storage, and subscriptions with up to 5 members.',
      detail: `${family.length + 1} of 5 seats used`,
      icon: Users,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Authentic Google Account M3 Expressive Centered Hero */}
      <section className="pt-2 pb-2 flex flex-col items-center text-center">
        <div className="relative inline-flex items-center justify-center">
          <UserAvatar src={account.avatarUrl} name={account.displayName} size="xl" expressiveFrame />
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            aria-label="Change profile picture"
            className="absolute -bottom-0.5 -right-0.5 z-20 w-8 h-8 rounded-full bg-white dark:bg-[#1B2333] text-[#1F1F1F] dark:text-[#E3E7EF] shadow-md flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          >
            <Camera className="w-4 h-4" strokeWidth={1.7} />
          </button>
        </div>

        <h1 className="mt-5 text-[30px] sm:text-[38px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
          Welcome, {firstName}
        </h1>
        <p className="mt-1.5 text-sm font-light text-[#444746] dark:text-[#B4BAC6]">
          {privateInfo.email}
        </p>

        {/* Centered Google M3 Expressive Search Bar */}
        <div className="mt-6 w-full max-w-xl relative">
          <div className="relative">
            <Search
              className="w-[18px] h-[18px] text-[#0066FF] dark:text-[#7CACF8] absolute left-5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.85}
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search myG Account"
              aria-label="Search myG Account"
              className="w-full min-h-[52px] pl-12 pr-11 py-3 text-sm font-light rounded-full bg-white dark:bg-[#1B2333] text-[#1F1F1F] dark:text-[#E3E7EF] placeholder:text-[#5F6368] dark:placeholder:text-[#9AA0A6] shadow-[0_1px_4px_rgba(0,29,79,0.08)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)] border border-transparent focus:border-[#0066FF] dark:focus:border-[#4D9AFF] transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#5F6368] hover:bg-[#EDF2FA] dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {query.trim().length > 0 ? (
            <div className="m3-spring-enter mt-2.5 text-left rounded-[24px] bg-white dark:bg-[#1B2333] shadow-xl p-1.5 m3-list-group z-30">
              {filteredSettings.length > 0 ? (
                filteredSettings.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setQuery('');
                      onNavigate(item.section);
                    }}
                    className="m3-list-item m3-list-item-interactive w-full text-left px-4 py-3 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">
                        {item.description}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#0066FF] dark:text-[#7CACF8] shrink-0" strokeWidth={1.7} />
                  </button>
                ))
              ) : (
                <p className="px-5 py-4 text-sm font-light text-[#5F6368] dark:text-[#9AA0A6]">
                  No settings match &ldquo;{query}&rdquo;.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              {QUICK_JUMP_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => onNavigate(chip.section)}
                  className="px-3.5 py-1.5 rounded-full active:rounded-xl bg-white/80 dark:bg-[#1B2333]/90 hover:bg-[#D3E3FD] dark:hover:bg-[#0044B8]/70 text-xs font-normal text-[#444746] dark:text-[#D3E3FD] hover:text-[#001D4F] dark:hover:text-white transition-all duration-150 ease-[cubic-bezier(0.34,1.4,0.64,1)] cursor-pointer whitespace-nowrap"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Legacy Plan Notice */}
      {showLegacyUpdateBanner && (
        <section className="rounded-[28px] bg-[#D3E3FD]/70 dark:bg-[#00368F]/45 px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-[#001D4F] dark:text-[#D3E3FD]">
              Action needed: update your legacy GNet plan
            </h2>
            <p className="mt-0.5 text-xs font-light text-[#1B2D4B] dark:text-[#B8D6FF] leading-relaxed">
              {legacyPending.length > 0
                ? `Your legacy ${legacyPending
                    .map((l) => {
                      const tier = getGPassTierLabel(l.gpassTier);
                      return `${getLegacyPlanLabel(l.legacyPlan)}${tier ? ` (${tier})` : ''}`;
                    })
                    .join(', ')} record is ready to move to myG.`
                : 'You have a legacy GNet service linked to your account. Review and update it to myG.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('subscription')}
            className="m3-btn-filled min-h-[40px] px-5 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Update legacy plan
          </button>
        </section>
      )}

      {/* Primary Two-Card Google Account Highlight Row */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {/* Security Summary Highlight */}
        <div className="m3-card p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">
                We keep your account protected
              </h2>
              <p className="mt-1.5 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                {securityChecksCompleted === 4
                  ? 'All 4 core security recommendations are turned on across madebyG.'
                  : `${4 - securityChecksCompleted} recommended security ${4 - securityChecksCompleted === 1 ? 'action' : 'actions'} ready to review.`}
              </p>
            </div>
            <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
              <ScallopedHalo className="w-12 h-12 text-[#D3E3FD] dark:text-[#0044B8] absolute" />
              <ShieldCheck className="w-5 h-5 text-[#0052D4] dark:text-[#D3E3FD] relative z-10" strokeWidth={1.8} />
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
                <span>Security Checkup</span>
                <span className="font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                  {securityChecksCompleted} of 4 complete
                </span>
              </div>
              <LinearMeter percent={securityPercent} label="Security checkup completion" />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('security')}
              className="m3-btn-tonal"
            >
              Review security
            </button>
          </div>
        </div>

        {/* Storage & plusbyG Summary Highlight */}
        <div className="m3-card p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">
                {account.plusGrantedByAdmin ? 'plusbyG' : currentPlan.name}
              </h2>
              <p className="mt-1.5 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed tabular-nums">
                {activeStorage} of madebyG storage · {isOnPlus ? 'Lossless (24-bit)' : currentPlan.musicQuality} · {isOnPlus ? '2 accounts' : currentPlan.familySeats}
              </p>
            </div>
            <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
              <ScallopedHalo className="w-12 h-12 text-[#C2E7FF] dark:text-[#004A77] absolute" />
              <HardDrive className="w-5 h-5 text-[#0052D4] dark:text-[#C2E7FF] relative z-10" strokeWidth={1.8} />
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
                <span>Account storage allocation</span>
                <span className="font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                  {activeStorage}
                </span>
              </div>
              <LinearMeter percent={storageFillPercent} label="Storage capacity tier" />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('subscription')}
              className="m3-btn-tonal"
            >
              {isOnPlus ? 'Manage storage & plan' : 'Explore plusbyG'}
            </button>
          </div>
        </div>
      </section>

      {/* Account Controls Grid */}
      <section className="space-y-3">
        <h2 className="px-1 text-sm font-medium text-[#444746] dark:text-[#B4BAC6]">
          Manage your myG Account
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {entryBlocks.map((block) => {
            const Icon = block.icon;
            return (
              <button
                key={block.section}
                type="button"
                onClick={() => onNavigate(block.section)}
                className="group text-left m3-card-compact p-6 hover:bg-[#F8FAFD] dark:hover:bg-[#20293C] active:scale-[0.99] transition-all duration-150 cursor-pointer flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-full bg-[#EDF2FA] dark:bg-[#232C3F] text-[#0052D4] dark:text-[#A8C7FA] flex items-center justify-center shrink-0 transition-all duration-200 ease-[cubic-bezier(0.34,1.4,0.64,1)] group-hover:bg-[#D3E3FD] dark:group-hover:bg-[#0044B8] group-hover:scale-105">
                      <Icon className="w-5 h-5" strokeWidth={1.7} aria-hidden="true" />
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-[#747775] group-hover:text-[#0066FF] dark:group-hover:text-[#7CACF8] transition-transform duration-150 group-hover:translate-x-0.5 shrink-0 mt-1"
                      strokeWidth={1.7}
                    />
                  </div>
                  <h3 className="mt-4 text-base font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">
                    {block.title}
                  </h3>
                  <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                    {block.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E6EAF0] dark:border-white/[0.07] text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] tabular-nums truncate">
                  {block.detail}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
