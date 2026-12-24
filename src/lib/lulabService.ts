import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  AccessCard,
  AccountBundle,
  ApprovalStatus,
  BillingCycle,
  BillingInvoice,
  CardBrand,
  ConnectedService,
  DeviceSession,
  FamilyMember,
  FamilyRole,
  GPassTierId,
  LIMITS,
  LegacyAuthCredential,
  LegacyGNetAccount,
  LegacyMigrationStatus,
  LegacyPlanId,
  LinkedAccountPlanStatus,
  LinkedServiceAccount,
  MusicAuthCredential,
  MusicAuthSource,
  PasskeyType,
  PaymentMethod,
  PLUS_1TB_ADDON_ANNUAL_MONTHLY_CENTS,
  PLUS_1TB_ADDON_MONTHLY_CENTS,
  PlusStorageTier,
  SecurityPasskey,
  SERVICE_CATALOG,
  ServiceKey,
  SUBSCRIPTION_PLANS,
  SubscriptionPlanId,
  ThemePreference,
  UserAccount,
  UserPrivateInfo,
  generateAccessCardNumber,
  getEffectiveMonthlyCents,
  normalizeAccessCard,
  resolveTransferredPlan,
} from '../types/lulab';
import { db, handleFirestoreError, OperationType } from './firebase';

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function isAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );
}

function buildDefaultHandle(user: User, displayNameOverride?: string): string {
  const base = (user.email?.split('@')[0] || displayNameOverride || user.displayName || 'member')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  const trimmed = base.slice(0, LIMITS.HANDLE_MAX);
  return trimmed.length >= LIMITS.HANDLE_MIN ? trimmed : `myg${user.uid.slice(0, 6).toLowerCase()}`;
}

function detectBrowserLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  if (ua.includes('Edg/')) return 'Microsoft Edge';
  if (ua.includes('Chrome/')) return 'Google Chrome';
  if (ua.includes('Firefox/')) return 'Mozilla Firefox';
  if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Apple Safari';
  return 'Modern Web Browser';
}

function detectDeviceName(): string {
  if (typeof navigator === 'undefined') return 'Current Device';
  const ua = navigator.userAgent;
  if (ua.includes('Mac OS X')) return 'Mac Workstation';
  if (ua.includes('Windows')) return 'Windows PC';
  if (ua.includes('iPhone')) return 'iPhone';
  if (ua.includes('iPad')) return 'iPad';
  if (ua.includes('Android')) return 'Android Device';
  if (ua.includes('Linux')) return 'Linux Desktop';
  return 'Current Device';
}

function detectTimezone(): string {
  try {
    const raw = sanitizeString(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', LIMITS.TIMEZONE_MAX);
    return raw.length >= 2 ? raw : 'UTC';
  } catch {
    return 'UTC';
  }
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function listOwnerSubcollection<T>(
  uid: string,
  subcollectionName: string,
  maxDocs: number,
): Promise<T[]> {
  const path = `users/${uid}/${subcollectionName}`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(maxDocs));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return { ...data, id: d.id } as T;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function normalizeAccountDoc(raw: Partial<UserAccount>, user: User): UserAccount {
  const admin = isAdminUser(user);
  return {
    ownerId: raw.ownerId || user.uid,
    accountEmail: raw.accountEmail || user.email || '',
    displayName: raw.displayName || user.displayName || 'myG Member',
    handle: raw.handle || buildDefaultHandle(user),
    avatarUrl: raw.avatarUrl ?? user.photoURL ?? '',
    theme: raw.theme || 'light',
    language: raw.language || 'en-US',
    timezone: raw.timezone || detectTimezone(),
    twoFactorEnabled: Boolean(raw.twoFactorEnabled),
    loginAlertsEnabled: raw.loginAlertsEnabled ?? true,
    subscriptionPlan: raw.subscriptionPlan || (admin ? 'plus' : 'free'),
    plusStorageTier: raw.plusStorageTier === '1tb' ? '1tb' : '200gb',
    billingCycle: raw.billingCycle || 'monthly',
    approvalStatus: raw.approvalStatus || (admin ? 'approved' : 'pending'),
    plusGrantedByAdmin: raw.plusGrantedByAdmin ?? admin,
    canSwitchToPlus: raw.canSwitchToPlus ?? (admin || Boolean(raw.plusGrantedByAdmin)),
    accessCardUsed: raw.accessCardUsed || '',
    recoveryCodesGeneratedAt: raw.recoveryCodesGeneratedAt,
    onboardingCompleted: raw.onboardingCompleted ?? true,
  };
}

export async function lookupAccessCard(rawCard: string): Promise<AccessCard | null> {
  const cardId = normalizeAccessCard(rawCard);
  if (!LIMITS.CARD_NUMBER_REGEX.test(cardId)) return null;
  const path = `accessCards/${cardId}`;
  try {
    const snap = await getDoc(doc(db, 'accessCards', cardId));
    if (!snap.exists()) return null;
    return { ...(snap.data() as Omit<AccessCard, 'id'>), id: snap.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadOrCreateAccountBundle(
  user: User,
  options?: { displayName?: string; accessCard?: string },
): Promise<AccountBundle> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  let accountSnap;
  try {
    accountSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!accountSnap.exists()) {
    await initializeNewAccount(user, options);
    return loadAccountBundle(uid, user);
  }

  // One-time migration for user documents created before approval/access-card/Plus-switch fields existed.
  const existingData = accountSnap.data() as Partial<UserAccount>;
  const needsBackfill =
    typeof existingData.accountEmail !== 'string' ||
    !existingData.approvalStatus ||
    typeof existingData.plusGrantedByAdmin !== 'boolean' ||
    typeof existingData.canSwitchToPlus !== 'boolean' ||
    typeof existingData.accessCardUsed !== 'string';

  if (needsBackfill) {
    const admin = isAdminUser(user);
    const backfillPayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof existingData.accountEmail !== 'string') {
      backfillPayload.accountEmail = sanitizeString(user.email || '', LIMITS.EMAIL_MAX);
    }
    if (!existingData.approvalStatus) {
      backfillPayload.approvalStatus = admin ? 'approved' : 'pending';
    }
    if (typeof existingData.plusGrantedByAdmin !== 'boolean') {
      backfillPayload.plusGrantedByAdmin = admin;
    }
    if (typeof existingData.canSwitchToPlus !== 'boolean') {
      backfillPayload.canSwitchToPlus = admin;
    }
    if (typeof existingData.accessCardUsed !== 'string') {
      backfillPayload.accessCardUsed = '';
    }
    if (admin && !existingData.subscriptionPlan) {
      backfillPayload.subscriptionPlan = 'plus';
    }
    try {
      await updateDoc(doc(db, 'users', uid), backfillPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  let privateSnap;
  try {
    privateSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, privatePath);
  }

  if (!privateSnap.exists()) {
    const privateDoc: UserPrivateInfo = {
      ownerId: uid,
      email: sanitizeString(user.email || '', LIMITS.EMAIL_MAX),
      recoveryEmail: '',
      phone: '',
      birthDate: '',
      country: 'United States',
      billingName: sanitizeString(user.displayName || '', LIMITS.BILLING_NAME_MAX),
      billingAddress: '',
      searchHistorySync: true,
      musicTasteSync: true,
      crossServiceRecs: true,
      analyticsSharing: false,
      securityEmails: true,
      productUpdates: true,
      marketingEmails: false,
    };
    try {
      await setDoc(doc(db, 'users', uid, 'private', 'info'), {
        ...privateDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, privatePath);
    }
  }

  return loadAccountBundle(uid, user);
}

async function initializeNewAccount(
  user: User,
  options?: { displayName?: string; accessCard?: string },
): Promise<void> {
  const uid = user.uid;
  const admin = isAdminUser(user);
  const displayName = sanitizeString(
    options?.displayName || user.displayName || user.email?.split('@')[0] || 'myG Member',
    LIMITS.DISPLAY_NAME_MAX,
  );
  const handle = buildDefaultHandle(user, displayName);
  const avatarUrl = sanitizeString(user.photoURL || '', LIMITS.AVATAR_URL_MAX);
  const accountEmail = sanitizeString(user.email || '', LIMITS.EMAIL_MAX);
  const timezone = detectTimezone();
  const rawLang = sanitizeString(
    typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US',
    LIMITS.LANGUAGE_MAX,
  );
  const language = rawLang.length >= 2 ? rawLang : 'en-US';

  // Determine approval status (Admin -> approved, valid access card -> approved atomically, else -> pending)
  let cardToRedeem: AccessCard | null = null;
  if (!admin && options?.accessCard && options.accessCard.trim().length > 0) {
    const cleaned = normalizeAccessCard(options.accessCard);
    if (!LIMITS.CARD_NUMBER_REGEX.test(cleaned)) {
      throw new Error('Access card numbers must be 16 digits.');
    }
    const found = await lookupAccessCard(cleaned);
    if (!found || found.status !== 'active') {
      throw new Error('That myG Access Card is invalid or has already been used.');
    }
    cardToRedeem = found;
  }

  const approvalStatus: ApprovalStatus = admin || cardToRedeem ? 'approved' : 'pending';
  const plusGrantedByAdmin = admin ? true : cardToRedeem ? cardToRedeem.grantsPlus : false;
  const canSwitchToPlus = admin ? true : cardToRedeem ? cardToRedeem.grantsPlus : false;
  const subscriptionPlan: SubscriptionPlanId = plusGrantedByAdmin ? 'plus' : 'free';
  const accessCardUsed = cardToRedeem ? cardToRedeem.cardNumber : '';
  const nowDate = formatShortDate(new Date());

  // 1. Create parent account document (atomically redeeming the access card if provided).
  try {
    if (cardToRedeem) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'accessCards', cardToRedeem.cardNumber), {
        status: 'redeemed',
        redeemedByUid: uid,
        redeemedByEmail: accountEmail,
        redeemedAtLabel: nowDate,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid), {
        ownerId: uid,
        accountEmail,
        displayName,
        handle,
        avatarUrl,
        theme: 'light' as ThemePreference,
        language,
        timezone,
        twoFactorEnabled: false,
        loginAlertsEnabled: true,
        subscriptionPlan,
        plusStorageTier: '200gb' as PlusStorageTier,
        billingCycle: 'monthly' as BillingCycle,
        approvalStatus,
        plusGrantedByAdmin,
        canSwitchToPlus,
        accessCardUsed,
        onboardingCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await setDoc(doc(db, 'users', uid), {
        ownerId: uid,
        accountEmail,
        displayName,
        handle,
        avatarUrl,
        theme: 'light' as ThemePreference,
        language,
        timezone,
        twoFactorEnabled: false,
        loginAlertsEnabled: true,
        subscriptionPlan,
        plusStorageTier: '200gb' as PlusStorageTier,
        billingCycle: 'monthly' as BillingCycle,
        approvalStatus,
        plusGrantedByAdmin,
        canSwitchToPlus,
        accessCardUsed,
        onboardingCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }

  // 2. Initialize isolated PII, default services, and current session.
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', uid, 'private', 'info'), {
    ownerId: uid,
    email: accountEmail,
    recoveryEmail: '',
    phone: '',
    birthDate: '',
    country: 'United States',
    billingName: displayName,
    billingAddress: '',
    searchHistorySync: true,
    musicTasteSync: true,
    crossServiceRecs: true,
    analyticsSharing: false,
    securityEmails: true,
    productUpdates: true,
    marketingEmails: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const item of SERVICE_CATALOG) {
    batch.set(doc(db, 'users', uid, 'services', item.key), {
      ownerId: uid,
      serviceKey: item.key,
      enabled: true,
      syncData: item.key !== 'search',
      notifications: item.key === 'mail' || item.key === 'home' || item.key === 'portal',
      lastUsedLabel: item.key === 'portal' ? 'Active today' : 'Linked with myG',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'users', uid, 'sessions', 'session_current'), {
    ownerId: uid,
    deviceName: sanitizeString(detectDeviceName(), LIMITS.LABEL_MAX),
    browser: sanitizeString(detectBrowserLabel(), LIMITS.LABEL_MAX),
    location: timezone.replace(/_/g, ' '),
    lastActiveLabel: 'Active now',
    isCurrent: true,
    trusted: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (plusGrantedByAdmin) {
    batch.set(doc(db, 'users', uid, 'invoices', 'inv_welcome'), {
      ownerId: uid,
      invoiceNumber: `MYG-${new Date().getFullYear()}-001`,
      planName: cardToRedeem ? 'plusbyG (Access Card)' : 'plusbyG (Admin)',
      amountCents: 0,
      currency: 'USD',
      status: 'paid',
      issuedDate: nowDate,
      periodLabel: 'Unlocked membership',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/batch_init`);
  }
}

export async function redeemAccessCardForPendingUser(
  user: User,
  rawCard: string,
): Promise<AccessCard> {
  const cleaned = normalizeAccessCard(rawCard);
  if (!LIMITS.CARD_NUMBER_REGEX.test(cleaned)) {
    throw new Error('Enter a valid 16-digit myG Access Card number.');
  }
  const card = await lookupAccessCard(cleaned);
  if (!card) {
    throw new Error('Access card not found. Check the 16 digits and try again.');
  }
  if (card.status !== 'active') {
    throw new Error(
      card.status === 'redeemed'
        ? 'That access card has already been used.'
        : 'That access card has been revoked by the administrator.',
    );
  }

  const nowDate = formatShortDate(new Date());
  const batch = writeBatch(db);
  batch.update(doc(db, 'accessCards', card.cardNumber), {
    status: 'redeemed',
    redeemedByUid: user.uid,
    redeemedByEmail: sanitizeString(user.email || '', LIMITS.EMAIL_MAX),
    redeemedAtLabel: nowDate,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', user.uid), {
    approvalStatus: 'approved',
    accessCardUsed: card.cardNumber,
    plusGrantedByAdmin: card.grantsPlus,
    canSwitchToPlus: card.grantsPlus,
    subscriptionPlan: card.grantsPlus ? 'plus' : 'free',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `accessCards/${card.cardNumber}`);
  }

  return card;
}

export async function loadAccountBundle(uid: string, user?: User | null): Promise<AccountBundle> {
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  const musicAuthPath = `users/${uid}/private/musicAuth`;
  let accountSnap;
  let privateSnap;
  let musicAuthSnap;
  try {
    [accountSnap, privateSnap, musicAuthSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'users', uid, 'private', 'info')),
      getDoc(doc(db, 'users', uid, 'private', 'musicAuth')),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${userPath} | ${privatePath} | ${musicAuthPath}`);
  }

  if (!accountSnap.exists() || !privateSnap.exists()) {
    throw new Error('Account profile documents could not be found.');
  }

  const [services, linkedAccounts, sessions, passkeys, paymentMethods, invoices, family, legacyAccounts] =
    await Promise.all([
      listOwnerSubcollection<ConnectedService>(uid, 'services', 20),
      listOwnerSubcollection<LinkedServiceAccount>(uid, 'linkedAccounts', 30),
      listOwnerSubcollection<DeviceSession>(uid, 'sessions', 25),
      listOwnerSubcollection<SecurityPasskey>(uid, 'passkeys', 20),
      listOwnerSubcollection<PaymentMethod>(uid, 'paymentMethods', 10),
      listOwnerSubcollection<BillingInvoice>(uid, 'invoices', 50),
      listOwnerSubcollection<FamilyMember>(uid, 'family', 10),
      listUserLegacyAccounts(uid),
    ]);

  const rawAccount = accountSnap.data() as Partial<UserAccount>;
  const normalizedAccount = user
    ? normalizeAccountDoc(rawAccount, user)
    : (rawAccount as UserAccount);

  return {
    account: normalizedAccount,
    privateInfo: privateSnap.data() as UserPrivateInfo,
    musicAuth: musicAuthSnap.exists() ? (musicAuthSnap.data() as MusicAuthCredential) : null,
    services,
    linkedAccounts,
    sessions,
    passkeys,
    paymentMethods,
    invoices,
    family,
    legacyAccounts,
  };
}

export function validateAvatarUrlInput(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.length > LIMITS.AVATAR_URL_MAX) {
    throw new Error('Uploaded photo or image URL is too large. Choose a smaller photo.');
  }
  const allowedDataImage =
    trimmed.startsWith('data:image/svg+xml') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,') ||
    trimmed.startsWith('data:image/gif;base64,');

  if (trimmed.length > 0 && !/^https?:\/\//i.test(trimmed) && !allowedDataImage) {
    throw new Error('Profile picture must be an uploaded image or start with https:// or http://.');
  }
  return trimmed;
}

export async function updateAccountProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserAccount,
      'displayName' | 'handle' | 'avatarUrl' | 'theme' | 'language' | 'timezone' | 'onboardingCompleted'
    >
  >,
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) {
    const clean = sanitizeString(updates.displayName, LIMITS.DISPLAY_NAME_MAX);
    if (!clean) throw new Error('Display name cannot be empty.');
    payload.displayName = clean;
  }
  if (updates.handle !== undefined) {
    const clean = updates.handle.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, LIMITS.HANDLE_MAX);
    if (clean.length < LIMITS.HANDLE_MIN || !LIMITS.HANDLE_REGEX.test(clean)) {
      throw new Error('Identifier must be 3–32 characters using lowercase letters, numbers, dots, underscores, or hyphens.');
    }
    payload.handle = clean;
  }
  if (updates.avatarUrl !== undefined) {
    payload.avatarUrl = validateAvatarUrlInput(updates.avatarUrl);
  }
  if (updates.theme !== undefined) payload.theme = updates.theme;
  if (updates.language !== undefined) {
    const cleanLang = sanitizeString(updates.language, LIMITS.LANGUAGE_MAX);
    if (cleanLang.length >= 2) payload.language = cleanLang;
  }
  if (updates.timezone !== undefined) {
    const cleanTz = sanitizeString(updates.timezone, LIMITS.TIMEZONE_MAX);
    if (cleanTz.length >= 2) payload.timezone = cleanTz;
  }
  if (updates.onboardingCompleted !== undefined) payload.onboardingCompleted = updates.onboardingCompleted;

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export interface OnboardingPayload {
  displayName: string;
  avatarUrl: string;
  birthDate: string;
  phone: string;
  country: string;
  twoFactorEnabled: boolean;
  loginAlertsEnabled: boolean;
  analyticsSharing: boolean;
  searchHistorySync: boolean;
  musicTasteSync: boolean;
  crossServiceRecs: boolean;
  productUpdates: boolean;
  enabledServices: Partial<Record<ServiceKey, boolean>>;
  familyInvites: Array<{ name: string; email: string; role: FamilyRole }>;
}

export async function completeOnboarding(uid: string, input: OnboardingPayload): Promise<void> {
  const cleanName = sanitizeString(input.displayName, LIMITS.DISPLAY_NAME_MAX);
  if (!cleanName) throw new Error('Display name is required.');

  const cleanBirthDate = sanitizeString(input.birthDate, LIMITS.BIRTH_DATE_MAX);
  if (!cleanBirthDate) throw new Error('Date of birth is required to finish setup.');

  const cleanPhone = sanitizeString(input.phone, LIMITS.PHONE_MAX);
  if (cleanPhone.replace(/\D/g, '').length < 7) {
    throw new Error('Enter a valid phone number.');
  }

  const cleanAvatar = validateAvatarUrlInput(input.avatarUrl);
  const cleanCountry = sanitizeString(input.country || 'United States', LIMITS.COUNTRY_MAX);

  const existingServicesSnap = await getDocs(
    query(collection(db, 'users', uid, 'services'), where('ownerId', '==', uid), limit(25)),
  );
  const existingServiceKeys = new Set(existingServicesSnap.docs.map((d) => d.id));

  const batch = writeBatch(db);

  batch.update(doc(db, 'users', uid), {
    displayName: cleanName,
    avatarUrl: cleanAvatar,
    twoFactorEnabled: input.twoFactorEnabled,
    loginAlertsEnabled: input.loginAlertsEnabled,
    onboardingCompleted: true,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', uid, 'private', 'info'), {
    birthDate: cleanBirthDate,
    phone: cleanPhone,
    country: cleanCountry,
    analyticsSharing: input.analyticsSharing,
    searchHistorySync: input.searchHistorySync,
    musicTasteSync: input.musicTasteSync,
    crossServiceRecs: input.crossServiceRecs,
    productUpdates: input.productUpdates,
    updatedAt: serverTimestamp(),
  });

  for (const item of SERVICE_CATALOG) {
    const enabled = Boolean(input.enabledServices[item.key]);
    const serviceRef = doc(db, 'users', uid, 'services', item.key);
    if (existingServiceKeys.has(item.key)) {
      batch.update(serviceRef, {
        enabled,
        lastUsedLabel: enabled ? 'Active · Added in setup' : 'Paused in setup',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(serviceRef, {
        ownerId: uid,
        serviceKey: item.key,
        enabled,
        syncData: item.key !== 'search',
        notifications: item.key === 'mail' || item.key === 'home' || item.key === 'portal',
        lastUsedLabel: enabled ? 'Active · Added in setup' : 'Paused in setup',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const invite of input.familyInvites.slice(0, 4)) {
    const famName = sanitizeString(invite.name, LIMITS.LABEL_MAX);
    const famEmail = sanitizeString(invite.email.toLowerCase(), LIMITS.EMAIL_MAX);
    if (!famName || !famEmail.includes('@')) continue;
    const famId = makeSafeId('fam');
    batch.set(doc(db, 'users', uid, 'family', famId), {
      ownerId: uid,
      name: famName,
      email: famEmail,
      role: invite.role,
      status: 'invited',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/onboarding`);
  }
}

export async function updateAccountSecurity(
  uid: string,
  updates: Partial<Pick<UserAccount, 'twoFactorEnabled' | 'loginAlertsEnabled' | 'recoveryCodesGeneratedAt'>>,
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.twoFactorEnabled !== undefined) payload.twoFactorEnabled = updates.twoFactorEnabled;
  if (updates.loginAlertsEnabled !== undefined) payload.loginAlertsEnabled = updates.loginAlertsEnabled;
  if (updates.recoveryCodesGeneratedAt !== undefined) {
    payload.recoveryCodesGeneratedAt = sanitizeString(updates.recoveryCodesGeneratedAt, LIMITS.SHORT_LABEL_MAX);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateSubscriptionPlan(
  uid: string,
  plan: SubscriptionPlanId,
  cycle: BillingCycle,
  plusStorageTier?: PlusStorageTier,
): Promise<BillingInvoice | null> {
  const planDef = SUBSCRIPTION_PLANS.find((p) => p.id === plan);
  if (!planDef) throw new Error('Invalid subscription plan.');

  const resolvedStorageTier: PlusStorageTier =
    plan === 'plus' && plusStorageTier === '1tb' ? '1tb' : '200gb';

  try {
    await updateDoc(doc(db, 'users', uid), {
      subscriptionPlan: plan,
      billingCycle: cycle,
      plusStorageTier: resolvedStorageTier,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  const monthlyCents = getEffectiveMonthlyCents(planDef, cycle, resolvedStorageTier);
  const priceCents = cycle === 'annual' ? monthlyCents * 12 : monthlyCents;
  if (priceCents <= 0) return null;

  const invoiceId = makeSafeId('inv');
  const invoiceNumber = `MYG-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
  const issuedDate = formatShortDate(new Date());
  const storageSuffix = plan === 'plus' && resolvedStorageTier === '1tb' ? ' + 1 TB' : '';
  const invoice: BillingInvoice = {
    id: invoiceId,
    ownerId: uid,
    invoiceNumber,
    planName: sanitizeString(
      `${planDef.name}${storageSuffix} (${cycle === 'annual' ? 'Annual' : 'Monthly'})`,
      LIMITS.SHORT_LABEL_MAX,
    ),
    amountCents: priceCents,
    currency: 'USD',
    status: 'paid',
    issuedDate,
    periodLabel: cycle === 'annual' ? '12-month cycle' : 'Monthly cycle',
  };

  try {
    await setDoc(doc(db, 'users', uid, 'invoices', invoiceId), {
      ownerId: invoice.ownerId,
      invoiceNumber: invoice.invoiceNumber,
      planName: invoice.planName,
      amountCents: invoice.amountCents,
      currency: invoice.currency,
      status: invoice.status,
      issuedDate: invoice.issuedDate,
      periodLabel: invoice.periodLabel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/invoices/${invoiceId}`);
  }

  return invoice;
}

export async function updatePlusStorageTier(
  uid: string,
  tier: PlusStorageTier,
  cycle: BillingCycle,
  currentPlan: SubscriptionPlanId,
  plusGrantedByAdmin: boolean,
): Promise<BillingInvoice | null> {
  if (currentPlan !== 'plus' && !plusGrantedByAdmin) {
    throw new Error('Upgrading storage to 1 TB requires plusbyG.');
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      plusStorageTier: tier,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  if (tier !== '1tb') return null;

  const addonCents =
    cycle === 'annual'
      ? PLUS_1TB_ADDON_ANNUAL_MONTHLY_CENTS * 12
      : PLUS_1TB_ADDON_MONTHLY_CENTS;
  const invoiceId = makeSafeId('inv');
  const invoiceNumber = `MYG-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
  const issuedDate = formatShortDate(new Date());
  const invoice: BillingInvoice = {
    id: invoiceId,
    ownerId: uid,
    invoiceNumber,
    planName: sanitizeString(
      `plusbyG 1 TB Storage (${cycle === 'annual' ? 'Annual' : 'Monthly'})`,
      LIMITS.SHORT_LABEL_MAX,
    ),
    amountCents: addonCents,
    currency: 'USD',
    status: 'paid',
    issuedDate,
    periodLabel: cycle === 'annual' ? '12-month add-on' : 'Monthly add-on',
  };

  try {
    await setDoc(doc(db, 'users', uid, 'invoices', invoiceId), {
      ownerId: invoice.ownerId,
      invoiceNumber: invoice.invoiceNumber,
      planName: invoice.planName,
      amountCents: invoice.amountCents,
      currency: invoice.currency,
      status: invoice.status,
      issuedDate: invoice.issuedDate,
      periodLabel: invoice.periodLabel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/invoices/${invoiceId}`);
  }

  return invoice;
}

export async function updatePrivateContact(
  uid: string,
  updates: Pick<UserPrivateInfo, 'recoveryEmail' | 'phone' | 'birthDate' | 'country'>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      recoveryEmail: sanitizeString(updates.recoveryEmail, LIMITS.EMAIL_MAX),
      phone: sanitizeString(updates.phone, LIMITS.PHONE_MAX),
      birthDate: sanitizeString(updates.birthDate, LIMITS.BIRTH_DATE_MAX),
      country: sanitizeString(updates.country, LIMITS.COUNTRY_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function updateBillingAddress(
  uid: string,
  billingName: string,
  billingAddress: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      billingName: sanitizeString(billingName, LIMITS.BILLING_NAME_MAX),
      billingAddress: sanitizeString(billingAddress, LIMITS.BILLING_ADDRESS_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function updatePrivacyPreferences(
  uid: string,
  updates: Pick<
    UserPrivateInfo,
    | 'searchHistorySync'
    | 'musicTasteSync'
    | 'crossServiceRecs'
    | 'analyticsSharing'
    | 'securityEmails'
    | 'productUpdates'
    | 'marketingEmails'
  >,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function updateServicePrefs(
  uid: string,
  serviceId: string,
  updates: Partial<Pick<ConnectedService, 'enabled' | 'syncData' | 'notifications' | 'lastUsedLabel'>>,
): Promise<void> {
  const path = `users/${uid}/services/${serviceId}`;
  const ref = doc(db, 'users', uid, 'services', serviceId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        serviceKey: serviceId as ServiceKey,
        enabled: updates.enabled ?? true,
        syncData: updates.syncData ?? (serviceId !== 'search'),
        notifications:
          updates.notifications ??
          (serviceId === 'mail' || serviceId === 'home' || serviceId === 'portal'),
        lastUsedLabel: sanitizeString(
          updates.lastUsedLabel || 'Linked with myG',
          LIMITS.SHORT_LABEL_MAX,
        ),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Separate madebyG service account links (e.g., standalone tunesbyG login)
export async function addLinkedServiceAccount(
  uid: string,
  input: {
    serviceKey: ServiceKey;
    externalEmail: string;
    displayLabel: string;
    librarySummary: string;
    planStatus: LinkedAccountPlanStatus;
  },
): Promise<LinkedServiceAccount> {
  const cleanEmail = sanitizeString(input.externalEmail.toLowerCase(), LIMITS.EMAIL_MAX);
  const cleanLabel = sanitizeString(input.displayLabel, LIMITS.LABEL_MAX);
  if (!cleanEmail.includes('@')) throw new Error('Enter a valid email address for the account you are linking.');
  if (!cleanLabel) throw new Error('Give this linked account a short label.');

  const id = makeSafeId('link');
  const item: LinkedServiceAccount = {
    id,
    ownerId: uid,
    serviceKey: input.serviceKey,
    externalEmail: cleanEmail,
    displayLabel: cleanLabel,
    librarySummary: sanitizeString(
      input.librarySummary || 'Library & preferences synced',
      LIMITS.LIBRARY_SUMMARY_MAX,
    ),
    planStatus: input.planStatus,
    syncLibrary: true,
    consolidateBilling: input.planStatus !== 'legacy-free',
    linkedDate: formatShortDate(new Date()),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'linkedAccounts', id), {
      ownerId: item.ownerId,
      serviceKey: item.serviceKey,
      externalEmail: item.externalEmail,
      displayLabel: item.displayLabel,
      librarySummary: item.librarySummary,
      planStatus: item.planStatus,
      syncLibrary: item.syncLibrary,
      consolidateBilling: item.consolidateBilling,
      linkedDate: item.linkedDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/linkedAccounts/${id}`);
  }
  return item;
}

export async function updateLinkedServiceAccount(
  uid: string,
  linkId: string,
  updates: Partial<
    Pick<
      LinkedServiceAccount,
      'displayLabel' | 'librarySummary' | 'planStatus' | 'syncLibrary' | 'consolidateBilling'
    >
  >,
): Promise<void> {
  const payload: Record<string, unknown> = { ...updates, updatedAt: serverTimestamp() };
  try {
    await updateDoc(doc(db, 'users', uid, 'linkedAccounts', linkId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/linkedAccounts/${linkId}`);
  }
}

export async function removeLinkedServiceAccount(uid: string, linkId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'linkedAccounts', linkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/linkedAccounts/${linkId}`);
  }
}

// Isolated tunesbyG login stored in /users/{uid}/private/musicAuth
// so the Firebase-connected tunesbyG frontend can authenticate with myG.
export async function saveMusicAuthCredential(
  uid: string,
  input: {
    serverUrl: string;
    serverHost: string;
    username: string;
    password: string;
    assignedLibrary?: string;
    source: MusicAuthSource;
  },
): Promise<MusicAuthCredential> {
  const path = `users/${uid}/private/musicAuth`;
  const cleanUrl = sanitizeString(input.serverUrl.replace(/\/+$/, ''), LIMITS.SERVER_URL_MAX);
  const cleanHost = sanitizeString(input.serverHost, LIMITS.SERVER_HOST_MAX);
  const cleanUsername = sanitizeString(input.username, LIMITS.MUSIC_USERNAME_MAX);
  const cleanPassword = input.password.slice(0, LIMITS.MUSIC_PASSWORD_MAX);
  const cleanLibrary = sanitizeString(input.assignedLibrary || '', LIMITS.LIBRARY_NAME_MAX);

  if (!/^https?:\/\/.+/i.test(cleanUrl)) {
    throw new Error('Invalid tunesbyG server URL.');
  }
  if (cleanUsername.length < 2 || !cleanPassword) {
    throw new Error('Both username and password are required to save Music auto-login.');
  }

  const ref = doc(db, 'users', uid, 'private', 'musicAuth');
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        serverUrl: cleanUrl,
        serverHost: cleanHost,
        username: cleanUsername,
        password: cleanPassword,
        assignedLibrary: cleanLibrary,
        source: input.source,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        serverUrl: cleanUrl,
        serverHost: cleanHost,
        username: cleanUsername,
        password: cleanPassword,
        assignedLibrary: cleanLibrary,
        source: input.source,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return {
    ownerId: uid,
    serverUrl: cleanUrl,
    serverHost: cleanHost,
    username: cleanUsername,
    password: cleanPassword,
    assignedLibrary: cleanLibrary,
    source: input.source,
  };
}

export async function deleteMusicAuthCredential(uid: string): Promise<void> {
  const path = `users/${uid}/private/musicAuth`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'private', 'musicAuth'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addPasskey(
  uid: string,
  label: string,
  keyType: PasskeyType,
  credentialId?: string,
): Promise<SecurityPasskey> {
  const id = makeSafeId('pk');
  const cleanLabel = sanitizeString(label, LIMITS.LABEL_MAX);
  if (!cleanLabel) throw new Error('Please enter a name for this passkey.');
  const cleanCredentialId = credentialId
    ? sanitizeString(credentialId, LIMITS.CREDENTIAL_ID_MAX)
    : undefined;
  const item: SecurityPasskey = {
    id,
    ownerId: uid,
    label: cleanLabel,
    keyType,
    lastUsedLabel: cleanCredentialId ? 'Verified just now' : 'Added just now',
    ...(cleanCredentialId ? { credentialId: cleanCredentialId } : {}),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'passkeys', id), {
      ownerId: item.ownerId,
      label: item.label,
      keyType: item.keyType,
      lastUsedLabel: item.lastUsedLabel,
      ...(cleanCredentialId ? { credentialId: cleanCredentialId } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/passkeys/${id}`);
  }
  return item;
}

export async function markPasskeyVerified(uid: string, passkeyId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'passkeys', passkeyId), {
      lastUsedLabel: `Verified ${formatShortDate(new Date())}`,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/passkeys/${passkeyId}`);
  }
}

export async function removePasskey(uid: string, passkeyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'passkeys', passkeyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/passkeys/${passkeyId}`);
  }
}

export async function registerAdditionalSession(
  uid: string,
  deviceName: string,
  browser: string,
  location: string,
): Promise<DeviceSession> {
  const id = makeSafeId('sess');
  const item: DeviceSession = {
    id,
    ownerId: uid,
    deviceName: sanitizeString(deviceName, LIMITS.LABEL_MAX) || 'Trusted Device',
    browser: sanitizeString(browser, LIMITS.LABEL_MAX) || 'madebyG Mobile',
    location: sanitizeString(location, LIMITS.LABEL_MAX) || 'Local Network',
    lastActiveLabel: 'Authorized today',
    isCurrent: false,
    trusted: true,
  };
  try {
    await setDoc(doc(db, 'users', uid, 'sessions', id), {
      ownerId: item.ownerId,
      deviceName: item.deviceName,
      browser: item.browser,
      location: item.location,
      lastActiveLabel: item.lastActiveLabel,
      isCurrent: item.isCurrent,
      trusted: item.trusted,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/sessions/${id}`);
  }
  return item;
}

export async function toggleSessionTrust(
  uid: string,
  sessionId: string,
  trusted: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      trusted,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/sessions/${sessionId}`);
  }
}

export async function revokeSession(uid: string, sessionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/sessions/${sessionId}`);
  }
}

export async function addPaymentMethod(
  uid: string,
  input: {
    brand: CardBrand;
    last4: string;
    expMonth: number;
    expYear: number;
    holderName: string;
    isDefault: boolean;
  },
  existingMethods: PaymentMethod[],
): Promise<PaymentMethod> {
  const cleanLast4 = input.last4.replace(/\D/g, '').slice(-4);
  if (!LIMITS.LAST4_REGEX.test(cleanLast4)) {
    throw new Error('Enter the last 4 digits of the card.');
  }
  const cleanHolder = sanitizeString(input.holderName, LIMITS.LABEL_MAX);
  if (!cleanHolder) throw new Error('Cardholder name is required.');
  const expMonth = Math.min(12, Math.max(1, Math.round(input.expMonth)));
  const expYear = Math.min(2060, Math.max(2024, Math.round(input.expYear)));

  const id = makeSafeId('pm');
  const shouldBeDefault = input.isDefault || existingMethods.length === 0;
  const method: PaymentMethod = {
    id,
    ownerId: uid,
    brand: input.brand,
    last4: cleanLast4,
    expMonth,
    expYear,
    holderName: cleanHolder,
    isDefault: shouldBeDefault,
  };

  try {
    const batch = writeBatch(db);
    if (shouldBeDefault) {
      for (const m of existingMethods) {
        if (m.isDefault) {
          batch.update(doc(db, 'users', uid, 'paymentMethods', m.id), {
            isDefault: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    batch.set(doc(db, 'users', uid, 'paymentMethods', id), {
      ownerId: method.ownerId,
      brand: method.brand,
      last4: method.last4,
      expMonth: method.expMonth,
      expYear: method.expYear,
      holderName: method.holderName,
      isDefault: method.isDefault,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/paymentMethods`);
  }

  return method;
}

export async function setDefaultPaymentMethod(
  uid: string,
  targetId: string,
  allMethods: PaymentMethod[],
): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const m of allMethods) {
      const next = m.id === targetId;
      if (m.isDefault !== next) {
        batch.update(doc(db, 'users', uid, 'paymentMethods', m.id), {
          isDefault: next,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/paymentMethods`);
  }
}

export async function removePaymentMethod(uid: string, methodId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'paymentMethods', methodId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/paymentMethods/${methodId}`);
  }
}

export async function addFamilyMember(
  uid: string,
  name: string,
  email: string,
  role: FamilyRole,
): Promise<FamilyMember> {
  const cleanName = sanitizeString(name, LIMITS.LABEL_MAX);
  const cleanEmail = sanitizeString(email.toLowerCase(), LIMITS.EMAIL_MAX);
  if (!cleanName || !cleanEmail.includes('@')) {
    throw new Error('Enter a valid name and email address.');
  }
  const id = makeSafeId('fam');
  const member: FamilyMember = {
    id,
    ownerId: uid,
    name: cleanName,
    email: cleanEmail,
    role,
    status: 'invited',
  };
  try {
    await setDoc(doc(db, 'users', uid, 'family', id), {
      ownerId: member.ownerId,
      name: member.name,
      email: member.email,
      role: member.role,
      status: member.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/family/${id}`);
  }
  return member;
}

export async function updateFamilyMemberRole(
  uid: string,
  memberId: string,
  role: FamilyRole,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'family', memberId), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/family/${memberId}`);
  }
}

export async function removeFamilyMember(uid: string, memberId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'family', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/family/${memberId}`);
  }
}

// =====================================
// Admin-Only Management Methods
// =====================================

export async function listAllUsersForAdmin(): Promise<UserAccount[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Partial<UserAccount>;
      return {
        ownerId: data.ownerId || d.id,
        accountEmail: data.accountEmail || '',
        displayName: data.displayName || 'myG Member',
        handle: data.handle || 'member',
        avatarUrl: data.avatarUrl || '',
        theme: data.theme || 'light',
        language: data.language || 'en-US',
        timezone: data.timezone || 'UTC',
        twoFactorEnabled: Boolean(data.twoFactorEnabled),
        loginAlertsEnabled: data.loginAlertsEnabled ?? true,
        subscriptionPlan: data.subscriptionPlan || 'free',
        plusStorageTier: data.plusStorageTier === '1tb' ? '1tb' : '200gb',
        billingCycle: data.billingCycle || 'monthly',
        approvalStatus: data.approvalStatus || 'pending',
        plusGrantedByAdmin: Boolean(data.plusGrantedByAdmin),
        canSwitchToPlus: Boolean(data.canSwitchToPlus || data.plusGrantedByAdmin),
        accessCardUsed: data.accessCardUsed || '',
        recoveryCodesGeneratedAt: data.recoveryCodesGeneratedAt,
        onboardingCompleted: data.onboardingCompleted ?? true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserAdminControls(
  targetUid: string,
  updates: {
    approvalStatus?: ApprovalStatus;
    plusGrantedByAdmin?: boolean;
    canSwitchToPlus?: boolean;
    subscriptionPlan?: SubscriptionPlanId;
  },
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.approvalStatus !== undefined) payload.approvalStatus = updates.approvalStatus;
  if (updates.plusGrantedByAdmin !== undefined) payload.plusGrantedByAdmin = updates.plusGrantedByAdmin;
  if (updates.canSwitchToPlus !== undefined) payload.canSwitchToPlus = updates.canSwitchToPlus;
  if (updates.subscriptionPlan !== undefined) payload.subscriptionPlan = updates.subscriptionPlan;

  try {
    await updateDoc(doc(db, 'users', targetUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function listAccessCardsForAdmin(): Promise<AccessCard[]> {
  try {
    const q = query(collection(db, 'accessCards'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<AccessCard, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'accessCards');
  }
}

export async function createAccessCard(
  adminUid: string,
  label: string,
  grantsPlus: boolean,
): Promise<AccessCard> {
  const cleanLabel = sanitizeString(label, LIMITS.LABEL_MAX);
  if (!cleanLabel) throw new Error('Add a label so you remember who this card is for.');

  const cardNumber = generateAccessCardNumber();
  const card: AccessCard = {
    id: cardNumber,
    cardNumber,
    label: cleanLabel,
    grantsPlus,
    status: 'active',
    createdByUid: adminUid,
    redeemedByUid: '',
    redeemedByEmail: '',
    redeemedAtLabel: '',
  };

  try {
    await setDoc(doc(db, 'accessCards', cardNumber), {
      cardNumber: card.cardNumber,
      label: card.label,
      grantsPlus: card.grantsPlus,
      status: card.status,
      createdByUid: card.createdByUid,
      redeemedByUid: card.redeemedByUid,
      redeemedByEmail: card.redeemedByEmail,
      redeemedAtLabel: card.redeemedAtLabel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `accessCards/${cardNumber}`);
  }

  return card;
}

export async function revokeAccessCard(cardId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'accessCards', cardId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accessCards/${cardId}`);
  }
}

export async function deleteAccessCard(cardId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'accessCards', cardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `accessCards/${cardId}`);
  }
}

// =====================================
// Legacy GNet Account Methods
// =====================================

function sanitizeLegacyServices(services: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const s of services) {
    const trimmed = sanitizeString(s, LIMITS.LEGACY_SERVICE_MAX);
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase());
      clean.push(trimmed);
    }
    if (clean.length >= LIMITS.LEGACY_SERVICES_MAX) break;
  }
  return clean;
}

export async function listUserLegacyAccounts(uid: string): Promise<LegacyGNetAccount[]> {
  try {
    const q = query(
      collection(db, 'legacyAccounts'),
      where('linkedUid', '==', uid),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<LegacyGNetAccount, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'legacyAccounts');
  }
}

export async function submitLegacyAccountNotice(
  uid: string,
  input: {
    email: string;
    name: string;
    gnetHandle: string;
    legacyPlan: LegacyPlanId;
    gpassTier?: GPassTierId;
    services: string[];
    notes: string;
  },
): Promise<LegacyGNetAccount> {
  const cleanEmail = sanitizeString(input.email.toLowerCase(), LIMITS.EMAIL_MAX);
  const cleanName = sanitizeString(input.name, LIMITS.LABEL_MAX);
  if (!cleanEmail.includes('@')) throw new Error('Enter a valid email address.');
  if (!cleanName) throw new Error('Enter your name or account label.');

  const id = makeSafeId('gnet');
  const gpassTier: GPassTierId = input.gpassTier || 'none';
  const record: LegacyGNetAccount = {
    id,
    email: cleanEmail,
    name: cleanName,
    gnetHandle: sanitizeString(input.gnetHandle, LIMITS.LEGACY_HANDLE_MAX),
    legacyPlan: input.legacyPlan,
    gpassTier,
    services: sanitizeLegacyServices(input.services),
    migrationStatus: 'needs-update',
    notes: sanitizeString(input.notes, LIMITS.LEGACY_NOTES_MAX),
    linkedUid: uid,
    submittedByUid: uid,
  };

  try {
    await setDoc(doc(db, 'legacyAccounts', id), {
      email: record.email,
      name: record.name,
      gnetHandle: record.gnetHandle,
      legacyPlan: record.legacyPlan,
      gpassTier: record.gpassTier,
      services: record.services,
      migrationStatus: record.migrationStatus,
      notes: record.notes,
      linkedUid: record.linkedUid,
      submittedByUid: record.submittedByUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `legacyAccounts/${id}`);
  }
  return record;
}

export async function markLegacyAccountMigrated(legacyId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'legacyAccounts', legacyId), {
      migrationStatus: 'migrated',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `legacyAccounts/${legacyId}`);
  }
}

export async function listAllLegacyAccountsForAdmin(): Promise<LegacyGNetAccount[]> {
  try {
    const q = query(collection(db, 'legacyAccounts'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<LegacyGNetAccount, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'legacyAccounts');
  }
}

export async function createLegacyAccountForAdmin(
  adminUid: string,
  input: {
    email: string;
    name: string;
    gnetHandle: string;
    legacyPlan: LegacyPlanId;
    gpassTier?: GPassTierId;
    services: string[];
    migrationStatus: LegacyMigrationStatus;
    notes: string;
    linkedUid?: string;
    oldDomain?: string;
    legacyPassword?: string;
  },
): Promise<LegacyGNetAccount> {
  const cleanEmail = sanitizeString(input.email.toLowerCase(), LIMITS.EMAIL_MAX);
  const cleanName = sanitizeString(input.name, LIMITS.LABEL_MAX);
  if (!cleanEmail.includes('@')) throw new Error('Enter a valid email address for the GNet account.');
  if (!cleanName) throw new Error('Enter a display name for the GNet account.');

  const id = makeSafeId('gnet');
  const gpassTier: GPassTierId = input.gpassTier || 'none';
  const record: LegacyGNetAccount = {
    id,
    email: cleanEmail,
    name: cleanName,
    gnetHandle: sanitizeString(input.gnetHandle, LIMITS.LEGACY_HANDLE_MAX),
    legacyPlan: input.legacyPlan,
    gpassTier,
    services: sanitizeLegacyServices(input.services),
    migrationStatus: input.migrationStatus,
    notes: sanitizeString(input.notes, LIMITS.LEGACY_NOTES_MAX),
    linkedUid: sanitizeString(input.linkedUid || '', 128),
    submittedByUid: adminUid,
  };

  try {
    await setDoc(doc(db, 'legacyAccounts', id), {
      email: record.email,
      name: record.name,
      gnetHandle: record.gnetHandle,
      legacyPlan: record.legacyPlan,
      gpassTier: record.gpassTier,
      services: record.services,
      migrationStatus: record.migrationStatus,
      notes: record.notes,
      linkedUid: record.linkedUid,
      submittedByUid: record.submittedByUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `legacyAccounts/${id}`);
  }

  if (input.legacyPassword && input.legacyPassword.trim().length > 0) {
    await saveLegacyAuthCredential(id, {
      email: record.email,
      oldDomain: input.oldDomain || '',
      legacyPassword: input.legacyPassword,
    });
  }

  return record;
}

export async function updateLegacyAccountForAdmin(
  legacyId: string,
  updates: Partial<
    Pick<
      LegacyGNetAccount,
      'email' | 'name' | 'gnetHandle' | 'legacyPlan' | 'gpassTier' | 'services' | 'migrationStatus' | 'notes' | 'linkedUid'
    >
  >,
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.email !== undefined) payload.email = sanitizeString(updates.email.toLowerCase(), LIMITS.EMAIL_MAX);
  if (updates.name !== undefined) payload.name = sanitizeString(updates.name, LIMITS.LABEL_MAX);
  if (updates.gnetHandle !== undefined) payload.gnetHandle = sanitizeString(updates.gnetHandle, LIMITS.LEGACY_HANDLE_MAX);
  if (updates.legacyPlan !== undefined) payload.legacyPlan = updates.legacyPlan;
  if (updates.gpassTier !== undefined) payload.gpassTier = updates.gpassTier;
  if (updates.services !== undefined) payload.services = sanitizeLegacyServices(updates.services);
  if (updates.migrationStatus !== undefined) payload.migrationStatus = updates.migrationStatus;
  if (updates.notes !== undefined) payload.notes = sanitizeString(updates.notes, LIMITS.LEGACY_NOTES_MAX);
  if (updates.linkedUid !== undefined) payload.linkedUid = sanitizeString(updates.linkedUid, 128);

  try {
    await updateDoc(doc(db, 'legacyAccounts', legacyId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `legacyAccounts/${legacyId}`);
  }
}

export async function transferLegacyAccountToUser(
  legacy: LegacyGNetAccount,
  targetUser: UserAccount,
): Promise<{ subscriptionPlan: SubscriptionPlanId }> {
  const next = resolveTransferredPlan(
    targetUser.subscriptionPlan,
    targetUser.plusGrantedByAdmin,
    targetUser.canSwitchToPlus,
    legacy.legacyPlan,
  );

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', targetUser.ownerId), {
    approvalStatus: 'approved',
    subscriptionPlan: next.subscriptionPlan,
    plusGrantedByAdmin: next.plusGrantedByAdmin,
    canSwitchToPlus: next.canSwitchToPlus,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'legacyAccounts', legacy.id), {
    linkedUid: targetUser.ownerId,
    migrationStatus: 'migrated',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `legacyAccounts/${legacy.id}`);
  }

  return { subscriptionPlan: next.subscriptionPlan };
}

export async function getLegacyAuthCredential(
  legacyId: string,
): Promise<LegacyAuthCredential | null> {
  const path = `legacyAccounts/${legacyId}/private/legacyAuth`;
  try {
    const snap = await getDoc(doc(db, 'legacyAccounts', legacyId, 'private', 'legacyAuth'));
    if (!snap.exists()) return null;
    return snap.data() as LegacyAuthCredential;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveLegacyAuthCredential(
  legacyId: string,
  input: {
    email: string;
    oldDomain: string;
    legacyPassword: string;
  },
): Promise<LegacyAuthCredential> {
  const path = `legacyAccounts/${legacyId}/private/legacyAuth`;
  const cleanEmail = sanitizeString(input.email.toLowerCase(), LIMITS.EMAIL_MAX);
  const cleanDomain = sanitizeString(input.oldDomain, LIMITS.LEGACY_DOMAIN_MAX);
  const cleanPassword = input.legacyPassword.slice(0, LIMITS.LEGACY_PASSWORD_MAX);
  if (!cleanPassword) throw new Error('Enter a password for the old domain account.');

  const ref = doc(db, 'legacyAccounts', legacyId, 'private', 'legacyAuth');
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        email: cleanEmail,
        oldDomain: cleanDomain,
        legacyPassword: cleanPassword,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        legacyId,
        email: cleanEmail,
        oldDomain: cleanDomain,
        legacyPassword: cleanPassword,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return {
    legacyId,
    email: cleanEmail,
    oldDomain: cleanDomain,
    legacyPassword: cleanPassword,
  };
}

export async function deleteLegacyAuthCredential(legacyId: string): Promise<void> {
  const path = `legacyAccounts/${legacyId}/private/legacyAuth`;
  try {
    await deleteDoc(doc(db, 'legacyAccounts', legacyId, 'private', 'legacyAuth'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteLegacyAccountForAdmin(legacyId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'legacyAccounts', legacyId, 'private', 'legacyAuth'));
    batch.delete(doc(db, 'legacyAccounts', legacyId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `legacyAccounts/${legacyId}`);
  }
}

export async function deleteAllAccountData(uid: string, bundle: AccountBundle): Promise<void> {
  const subDeletions: Array<{ sub: string; id: string }> = [
    ...bundle.services.map((s) => ({ sub: 'services', id: s.id })),
    ...bundle.linkedAccounts.map((l) => ({ sub: 'linkedAccounts', id: l.id })),
    ...bundle.sessions.map((s) => ({ sub: 'sessions', id: s.id })),
    ...bundle.passkeys.map((p) => ({ sub: 'passkeys', id: p.id })),
    ...bundle.paymentMethods.map((m) => ({ sub: 'paymentMethods', id: m.id })),
    ...bundle.invoices.map((i) => ({ sub: 'invoices', id: i.id })),
    ...bundle.family.map((f) => ({ sub: 'family', id: f.id })),
    { sub: 'private', id: 'info' },
    { sub: 'private', id: 'musicAuth' },
  ];

  try {
    const batch = writeBatch(db);
    for (const ref of subDeletions) {
      batch.delete(doc(db, 'users', uid, ref.sub, ref.id));
    }
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
