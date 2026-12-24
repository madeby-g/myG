import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CreditCard,
  Grid,
  Lock,
  Search,
  Shield,
  User,
  Users,
} from 'lucide-react';
import {
  AccountBundle,
  NavSection,
  SUBSCRIPTION_PLANS,
  formatCurrency,
  getEffectiveMonthlyCents,
  getEffectiveStorageLabel,
  getGPassTierLabel,
  getLegacyPlanLabel,
} from '../../types/lulab';
import { UserAvatar } from '../ui/Primitives';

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
    keywords: 'plan upgrade billing cycle monthly annual subscription cancel plusbyg',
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

export function HomeView({ bundle, onNavigate }: HomeViewProps) {
  const [query, setQuery] = useState('');

  const { account, privateInfo, services, sessions, passkeys, family } = bundle;
  const currentPlan =
    SUBSCRIPTION_PLANS.find((p) => p.id === account.subscriptionPlan) ||
    SUBSCRIPTION_PLANS[0];
  const activePrice = getEffectiveMonthlyCents(
    currentPlan,
    account.billingCycle,
    account.plusStorageTier,
  );
  const activeStorage = getEffectiveStorageLabel(account, currentPlan);
  const enabledServices = services.filter((s) => s.enabled).length;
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

  const entryBlocks: Array<{
    section: NavSection;
    title: string;
    summary: string;
    detail: string;
    actionLabel: string;
    icon: typeof User;
  }> = [
    {
      section: 'profile',
      title: 'Personal info & preferences',
      summary: 'Your myG identity across every madebyG service.',
      detail: `${account.language} · ${account.theme === 'system' ? 'System theme' : `${account.theme} theme`}`,
      actionLabel: 'Manage profile',
      icon: User,
    },
    {
      section: 'security',
      title: 'Sign-in & security',
      summary: 'Protect your unified login with verification, passkeys, and device controls.',
      detail: `${securityChecksCompleted} of 4 checks complete · ${sessions.length} active ${sessions.length === 1 ? 'session' : 'sessions'}`,
      actionLabel: 'Review security',
      icon: Shield,
    },
    {
      section: 'subscription',
      title: 'Subscription & billing',
      summary: 'Manage your myG membership, storage, cards, and downloadable receipts.',
      detail: account.plusGrantedByAdmin
        ? `plusbyG unlocked · ${activeStorage} · 2 accounts`
        : `${currentPlan.name} · ${activeStorage} · ${activePrice === 0 ? 'Free' : `${formatCurrency(activePrice)}/mo`}`,
      actionLabel: 'Manage plan',
      icon: CreditCard,
    },
    {
      section: 'services',
      title: 'Connected madebyG services',
      summary: 'Control single sign-on access and link standalone accounts like tunesbyG.',
      detail: `${enabledServices} of ${services.length} services · ${bundle.linkedAccounts.length} linked ${bundle.linkedAccounts.length === 1 ? 'account' : 'accounts'}`,
      actionLabel: 'Manage services',
      icon: Grid,
    },
    {
      section: 'privacy',
      title: 'Privacy & data',
      summary: 'Choose personalization defaults, analytics, or export your data.',
      detail: `Analytics ${privateInfo.analyticsSharing ? 'on' : 'off'} · Search sync ${privateInfo.searchHistorySync ? 'on' : 'off'}`,
      actionLabel: 'Manage privacy',
      icon: Lock,
    },
    {
      section: 'family',
      title: 'fambyG & household sharing',
      summary: 'Share homebyG scenes, storage, and subscriptions with family.',
      detail: `${family.length + 1} of 5 seats used`,
      actionLabel: 'Manage fambyG',
      icon: Users,
    },
  ];

  return (
    <div className="space-y-10">
      {/* Minimal Identity Header */}
      <section className="pb-8 border-b border-slate-200/70 dark:border-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <UserAvatar src={account.avatarUrl} name={account.displayName} size="lg" />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-light tracking-tight text-slate-900 dark:text-slate-100 truncate">
              Welcome, {account.displayName.split(' ')[0]}
            </h1>
            <p className="mt-1 text-sm font-light text-slate-500 dark:text-slate-400 truncate">
              {privateInfo.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('security')}
          className="min-h-[38px] px-4 py-2 rounded-lg text-xs font-normal border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Security Checkup
        </button>
      </section>

      {showLegacyUpdateBanner && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141C] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-normal text-slate-900 dark:text-slate-100">
              Action needed: update your legacy GNet plan
            </h2>
            <p className="mt-0.5 text-xs font-light text-slate-500 dark:text-slate-400 leading-relaxed">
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
            className="min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-bold bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#0066FF] dark:hover:bg-[#2E8BFF] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Update legacy plan
          </button>
        </section>
      )}

      {/* Minimal Setting Finder */}
      <section className="relative max-w-xl">
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a setting"
            aria-label="Search myG settings"
            className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm font-light rounded-lg bg-white dark:bg-[#10141C] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0066FF] dark:focus:border-[#2E8BFF] transition-colors"
          />
        </div>

        {query.trim().length > 0 && (
          <div className="mt-2 rounded-lg bg-white dark:bg-[#10141C] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredSettings.length > 0 ? (
              filteredSettings.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setQuery('');
                    onNavigate(item.section);
                  }}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-normal text-slate-900 dark:text-slate-100">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs font-light text-slate-500 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" strokeWidth={1.5} />
                </button>
              ))
            ) : (
              <p className="px-4 py-4 text-sm font-light text-slate-500 dark:text-slate-400">
                No settings match &ldquo;{query}&rdquo;.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Minimal Account Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {entryBlocks.map((block) => {
          const Icon = block.icon;
          return (
            <button
              key={block.section}
              type="button"
              onClick={() => onNavigate(block.section)}
              className="group text-left bg-white dark:bg-[#10141C] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer flex flex-col justify-between gap-6"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[15px] font-normal text-slate-900 dark:text-slate-100">
                    {block.title}
                  </h2>
                  <Icon
                    className="w-4 h-4 text-slate-400 group-hover:text-[#0066FF] dark:group-hover:text-[#2E8BFF] transition-colors shrink-0"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 text-sm font-light text-slate-500 dark:text-slate-400 leading-relaxed">
                  {block.summary}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-light text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {block.detail}
                </span>
                <ArrowRight
                  className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0066FF] dark:group-hover:text-[#2E8BFF] transition-transform duration-150 group-hover:translate-x-0.5 shrink-0"
                  strokeWidth={1.5}
                />
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
