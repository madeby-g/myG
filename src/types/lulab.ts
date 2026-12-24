export const ADMIN_EMAIL = 'higarretthere@gmail.com';

export type ThemePreference = 'light' | 'dark' | 'system';
export type SubscriptionPlanId = 'free' | 'plus' | 'studio' | 'family';
export type PlusStorageTier = '200gb' | '1tb';
export type BillingCycle = 'monthly' | 'annual';
export type ServiceKey = 'portal' | 'home' | 'search' | 'music' | 'mail' | 'drive' | 'studio';
export type PasskeyType = 'platform' | 'security-key' | 'synced';
export type CardBrand = 'Visa' | 'Mastercard' | 'Amex' | 'Discover';
export type InvoiceStatus = 'paid' | 'open' | 'refunded';
export type FamilyRole = 'manager' | 'adult' | 'member';
export type FamilyStatus = 'active' | 'invited';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type LinkedAccountPlanStatus = 'included' | 'individual' | 'legacy-free';
export type AccessCardStatus = 'active' | 'redeemed' | 'revoked';
export type MusicAuthSource = 'provisioned' | 'linked';
export type LegacyPlanId = 'none' | 'gnet-gpremium' | 'gpass-gpremium' | 'gnet-glabs';
export type GPassTierId = 'none' | 'tier1' | 'tier2' | 'tier3' | 'tier4';
export type LegacyMigrationStatus = 'needs-update' | 'invited' | 'migrated';

export type NavSection =
  | 'home'
  | 'profile'
  | 'security'
  | 'subscription'
  | 'services'
  | 'privacy'
  | 'family'
  | 'admin';

export const LIMITS = {
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 80,
  HANDLE_MIN: 3,
  HANDLE_MAX: 32,
  HANDLE_REGEX: /^[a-z0-9._-]+$/,
  AVATAR_URL_MAX: 65536,
  EMAIL_MAX: 160,
  PHONE_MAX: 32,
  BIRTH_DATE_MAX: 20,
  COUNTRY_MAX: 64,
  BILLING_NAME_MAX: 120,
  BILLING_ADDRESS_MAX: 240,
  LANGUAGE_MAX: 16,
  TIMEZONE_MAX: 64,
  LABEL_MAX: 80,
  SHORT_LABEL_MAX: 64,
  LIBRARY_SUMMARY_MAX: 120,
  LAST4_REGEX: /^[0-9]{4}$/,
  CARD_NUMBER_REGEX: /^[0-9]{16}$/,
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  SERVER_URL_MAX: 256,
  SERVER_HOST_MAX: 160,
  MUSIC_USERNAME_MAX: 80,
  MUSIC_PASSWORD_MAX: 200,
  LIBRARY_NAME_MAX: 80,
  LEGACY_HANDLE_MAX: 40,
  LEGACY_NOTES_MAX: 240,
  LEGACY_SERVICE_MAX: 60,
  LEGACY_SERVICES_MAX: 12,
  LEGACY_DOMAIN_MAX: 120,
  LEGACY_PASSWORD_MAX: 200,
  CREDENTIAL_ID_MAX: 512,
} as const;

export interface UserAccount {
  ownerId: string;
  accountEmail: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  theme: ThemePreference;
  language: string;
  timezone: string;
  twoFactorEnabled: boolean;
  loginAlertsEnabled: boolean;
  subscriptionPlan: SubscriptionPlanId;
  plusStorageTier?: PlusStorageTier;
  billingCycle: BillingCycle;
  approvalStatus: ApprovalStatus;
  plusGrantedByAdmin: boolean;
  canSwitchToPlus: boolean;
  accessCardUsed: string;
  recoveryCodesGeneratedAt?: string;
  onboardingCompleted?: boolean;
}

export interface UserPrivateInfo {
  ownerId: string;
  email: string;
  recoveryEmail: string;
  phone: string;
  birthDate: string;
  country: string;
  billingName: string;
  billingAddress: string;
  searchHistorySync: boolean;
  musicTasteSync: boolean;
  crossServiceRecs: boolean;
  analyticsSharing: boolean;
  securityEmails: boolean;
  productUpdates: boolean;
  marketingEmails: boolean;
}

export interface MusicAuthCredential {
  ownerId: string;
  serverUrl: string;
  serverHost: string;
  username: string;
  password: string;
  assignedLibrary: string;
  source: MusicAuthSource;
}

export interface ConnectedService {
  id: string;
  ownerId: string;
  serviceKey: ServiceKey;
  enabled: boolean;
  syncData: boolean;
  notifications: boolean;
  lastUsedLabel: string;
}

export interface LinkedServiceAccount {
  id: string;
  ownerId: string;
  serviceKey: ServiceKey;
  externalEmail: string;
  displayLabel: string;
  librarySummary: string;
  planStatus: LinkedAccountPlanStatus;
  syncLibrary: boolean;
  consolidateBilling: boolean;
  linkedDate: string;
}

export interface AccessCard {
  id: string;
  cardNumber: string;
  label: string;
  grantsPlus: boolean;
  status: AccessCardStatus;
  createdByUid: string;
  redeemedByUid: string;
  redeemedByEmail: string;
  redeemedAtLabel: string;
}

export interface LegacyGNetAccount {
  id: string;
  email: string;
  name: string;
  gnetHandle: string;
  legacyPlan: LegacyPlanId;
  gpassTier?: GPassTierId;
  services: string[];
  migrationStatus: LegacyMigrationStatus;
  notes: string;
  linkedUid: string;
  submittedByUid: string;
}

export interface LegacyAuthCredential {
  legacyId: string;
  email: string;
  oldDomain: string;
  legacyPassword: string;
}

export interface DeviceSession {
  id: string;
  ownerId: string;
  deviceName: string;
  browser: string;
  location: string;
  lastActiveLabel: string;
  isCurrent: boolean;
  trusted: boolean;
}

export interface SecurityPasskey {
  id: string;
  ownerId: string;
  label: string;
  keyType: PasskeyType;
  lastUsedLabel: string;
  credentialId?: string;
}

export interface PaymentMethod {
  id: string;
  ownerId: string;
  brand: CardBrand;
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string;
  isDefault: boolean;
}

export interface BillingInvoice {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  planName: string;
  amountCents: number;
  currency: 'USD';
  status: InvoiceStatus;
  issuedDate: string;
  periodLabel: string;
}

export interface FamilyMember {
  id: string;
  ownerId: string;
  name: string;
  email: string;
  role: FamilyRole;
  status: FamilyStatus;
}

export interface AccountBundle {
  account: UserAccount;
  privateInfo: UserPrivateInfo;
  musicAuth: MusicAuthCredential | null;
  services: ConnectedService[];
  linkedAccounts: LinkedServiceAccount[];
  sessions: DeviceSession[];
  passkeys: SecurityPasskey[];
  paymentMethods: PaymentMethod[];
  invoices: BillingInvoice[];
  family: FamilyMember[];
  legacyAccounts: LegacyGNetAccount[];
}

export interface ServiceCatalogItem {
  key: ServiceKey;
  name: string;
  category: string;
  description: string;
  dataScope: string;
  portalUrl: string;
}

export const SERVICE_CATALOG: ServiceCatalogItem[] = [
  {
    key: 'portal',
    name: 'portalbyG',
    category: 'Workspace',
    description: 'Your unified launcher and everyday overview for madebyG tools.',
    dataScope: 'Profile, workspace layout, and launcher pins',
    portalUrl: 'madeby-g.github.io/portal',
  },
  {
    key: 'home',
    name: 'homebyG',
    category: 'Connected Living',
    description: 'Manage household scenes, ambient displays, and shared room permissions.',
    dataScope: 'Household rooms, routines, and member roles',
    portalUrl: 'madeby-g.github.io/home',
  },
  {
    key: 'search',
    name: 'searchbyG',
    category: 'Discovery',
    description: 'Private search across the web and your connected madebyG libraries.',
    dataScope: 'Search preferences, safe filter, and saved history',
    portalUrl: 'madeby-g.github.io/search',
  },
  {
    key: 'music',
    name: 'tunesbyG',
    category: 'Audio',
    description: 'Lossless streaming, cross-device playback queues, and personal playlists.',
    dataScope: 'Listening history, playlists, and audio quality',
    portalUrl: 'madeby-g.github.io/tunes',
  },
  {
    key: 'mail',
    name: 'mailbyG',
    category: 'Communication',
    description: 'Private email with unified myG sign-in and integrated security alerts.',
    dataScope: 'Inbox identity and filter rules',
    portalUrl: 'madeby-g.github.io/mail',
  },
  {
    key: 'studio',
    name: 'createbyG',
    category: 'Publishing',
    description: 'Creator workspace for audio releases, media assets, and publishing settings.',
    dataScope: 'Channel identity, uploads, and contributor access',
    portalUrl: 'madeby-g.github.io/create',
  },
];

export const PLUS_1TB_ADDON_MONTHLY_CENTS = 299;
export const PLUS_1TB_ADDON_ANNUAL_MONTHLY_CENTS = 249;

export interface SubscriptionPlanDef {
  id: SubscriptionPlanId;
  name: string;
  audience: string;
  monthlyPriceCents: number;
  annualMonthlyCents: number;
  storageLabel: string;
  musicQuality: string;
  familySeats: string;
  studioAccess: string;
  highlights: string[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanDef[] = [
  {
    id: 'free',
    name: 'myG Core',
    audience: 'For personal everyday access',
    monthlyPriceCents: 0,
    annualMonthlyCents: 0,
    storageLabel: '15 GB',
    musicQuality: 'Standard (256 kbps)',
    familySeats: '1 account',
    studioAccess: 'Viewer only',
    highlights: [
      'Single myG login across portalbyG, searchbyG, mailbyG, and homebyG',
      'Core account security with passkeys and login alerts',
      '15 GB of madebyG storage',
    ],
  },
  {
    id: 'plus',
    name: 'plusbyG',
    audience: 'Unlocks all madebyG services',
    monthlyPriceCents: 999,
    annualMonthlyCents: 799,
    storageLabel: '200 GB',
    musicQuality: 'Lossless (24-bit)',
    familySeats: '2 accounts',
    studioAccess: 'Full access',
    highlights: [
      'Unlocks every madebyG service for 2 accounts',
      'Ad-free tunesbyG with lossless audio',
      '200 GB of storage (upgradeable to 1 TB) and AI search tools',
    ],
  },
  {
    id: 'studio',
    name: 'myG Studio',
    audience: 'For creators and independent teams',
    monthlyPriceCents: 1999,
    annualMonthlyCents: 1599,
    storageLabel: '2 TB',
    musicQuality: 'Studio Master',
    familySeats: '2 accounts',
    studioAccess: 'Full publishing',
    highlights: [
      'Full createbyG publishing and asset rights tools',
      '2 TB of storage and extended session audit logs',
      'Early access to experimental search and creator tools',
    ],
  },
  {
    id: 'family',
    name: 'myG Family',
    audience: 'For households up to 5 members',
    monthlyPriceCents: 2499,
    annualMonthlyCents: 1999,
    storageLabel: '2 TB shared',
    musicQuality: 'Lossless (24-bit)',
    familySeats: 'Up to 5 accounts',
    studioAccess: 'Basic uploads',
    highlights: [
      'Separate myG logins for up to 5 family members',
      '2 TB of shared storage, homebyG scenes, and family controls',
      'Individual mailbyG inboxes, searchbyG history, and tunesbyG queues',
    ],
  },
];

export function getEffectiveStorageLabel(
  account: Pick<UserAccount, 'subscriptionPlan' | 'plusGrantedByAdmin' | 'plusStorageTier'>,
  plan: SubscriptionPlanDef,
): string {
  if (account.subscriptionPlan === 'plus' || (account.plusGrantedByAdmin && account.subscriptionPlan === 'free')) {
    return account.plusStorageTier === '1tb' ? '1 TB' : '200 GB';
  }
  return plan.storageLabel;
}

export function getEffectiveMonthlyCents(
  plan: SubscriptionPlanDef,
  cycle: BillingCycle,
  plusStorageTier?: PlusStorageTier,
): number {
  const base = cycle === 'annual' ? plan.annualMonthlyCents : plan.monthlyPriceCents;
  if (plan.id === 'plus' && plusStorageTier === '1tb') {
    return base + (cycle === 'annual' ? PLUS_1TB_ADDON_ANNUAL_MONTHLY_CENTS : PLUS_1TB_ADDON_MONTHLY_CENTS);
  }
  return base;
}

export interface LegacyPlanDef {
  id: LegacyPlanId;
  name: string;
  umbrella: string;
  description: string;
  recommendedTarget: string;
}

export interface GPassTierDef {
  id: GPassTierId;
  name: string;
  discountPercent: number;
  summary: string;
}

export const GPASS_TIER_CATALOG: GPassTierDef[] = [
  {
    id: 'none',
    name: 'No GPass tier',
    discountPercent: 0,
    summary: 'No GPass discount tier assigned.',
  },
  {
    id: 'tier1',
    name: 'GPass Tier 1 (5% off)',
    discountPercent: 5,
    summary: '5% off products.',
  },
  {
    id: 'tier2',
    name: 'GPass Tier 2 (20% off)',
    discountPercent: 20,
    summary: '20% off products.',
  },
  {
    id: 'tier3',
    name: 'GPass Tier 3 (45% off)',
    discountPercent: 45,
    summary: '45% off products.',
  },
  {
    id: 'tier4',
    name: 'GPass Tier 4 (50% off)',
    discountPercent: 50,
    summary: '50% off products.',
  },
];

export function getGPassTierLabel(tierId?: GPassTierId): string {
  if (!tierId || tierId === 'none') return '';
  return GPASS_TIER_CATALOG.find((t) => t.id === tierId)?.name || '';
}

export const LEGACY_PLAN_CATALOG: LegacyPlanDef[] = [
  {
    id: 'gnet-gpremium',
    name: 'GNet GPremium',
    umbrella: 'Legacy GNet',
    description: 'Standard legacy GPremium plan covering core GNet services.',
    recommendedTarget: 'plusbyG',
  },
  {
    id: 'gpass-gpremium',
    name: 'GPass GPremium',
    umbrella: 'Legacy GNet',
    description: 'All GNet GPremium benefits plus tiered product discounts (5% / 20% / 45% / 50% off).',
    recommendedTarget: 'plusbyG + matching GPass tier discount',
  },
  {
    id: 'gnet-glabs',
    name: 'GNet GLabs',
    umbrella: 'Legacy GNet',
    description: 'Early beta access and experimental features across GNet.',
    recommendedTarget: 'myG Studio / plusbyG (beta access)',
  },
  {
    id: 'none',
    name: 'GNet Free / Standard',
    umbrella: 'Legacy GNet',
    description: 'Legacy GNet account without an active GPremium or GLabs tier.',
    recommendedTarget: 'myG Core',
  },
];

export const LEGACY_GNET_SERVICES: string[] = [
  'GNet Portal',
  'GNet Music',
  'GNet Mail',
  'GNet Cloud',
  'GNet Search',
  'GNet Home',
  'GNet GLabs Beta',
  'GPass Discounts',
  'GNet ID',
];

export function getLegacyPlanLabel(planId: LegacyPlanId): string {
  return LEGACY_PLAN_CATALOG.find((p) => p.id === planId)?.name || 'Legacy GNet';
}

const PLAN_RANK: Record<SubscriptionPlanId, number> = {
  free: 0,
  plus: 1,
  studio: 2,
  family: 3,
};

export function getRecommendedPlanForLegacy(planId: LegacyPlanId): {
  subscriptionPlan: SubscriptionPlanId;
  grantsPlus: boolean;
} {
  if (planId === 'gnet-glabs') {
    return { subscriptionPlan: 'studio', grantsPlus: true };
  }
  if (planId === 'gnet-gpremium' || planId === 'gpass-gpremium') {
    return { subscriptionPlan: 'plus', grantsPlus: true };
  }
  return { subscriptionPlan: 'free', grantsPlus: false };
}

export function resolveTransferredPlan(
  currentPlan: SubscriptionPlanId,
  currentPlusGranted: boolean,
  currentCanSwitch: boolean,
  legacyPlan: LegacyPlanId,
): {
  subscriptionPlan: SubscriptionPlanId;
  plusGrantedByAdmin: boolean;
  canSwitchToPlus: boolean;
} {
  const rec = getRecommendedPlanForLegacy(legacyPlan);
  const keepCurrent = PLAN_RANK[currentPlan] >= PLAN_RANK[rec.subscriptionPlan];
  return {
    subscriptionPlan: keepCurrent ? currentPlan : rec.subscriptionPlan,
    plusGrantedByAdmin: currentPlusGranted || rec.grantsPlus,
    canSwitchToPlus: currentCanSwitch || rec.grantsPlus,
  };
}

export function formatCurrency(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function normalizeAccessCard(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 16);
}

export function formatAccessCard(raw: string): string {
  const digits = normalizeAccessCard(raw);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function generateAccessCardNumber(): string {
  // Generates a Visa-style 16-digit myG Access Card number starting with 4 and passing Luhn check.
  const digits: number[] = [4];
  const cryptoBytes = new Uint8Array(14);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(cryptoBytes);
  } else {
    for (let i = 0; i < 14; i++) cryptoBytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < 14; i++) {
    digits.push(cryptoBytes[i] % 10);
  }
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let val = digits[14 - i];
    if (i % 2 === 0) {
      val *= 2;
      if (val > 9) val -= 9;
    }
    sum += val;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  digits.push(checkDigit);
  return digits.join('');
}
