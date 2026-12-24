import { FormEvent, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  CreditCard,
  FolderClosed,
  Home,
  KeyRound,
  LayoutGrid,
  LogOut,
  Mail,
  Music2,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AccountBundle,
  BillingCycle,
  FamilyRole,
  LIMITS,
  PLUS_1TB_ADDON_ANNUAL_MONTHLY_CENTS,
  PLUS_1TB_ADDON_MONTHLY_CENTS,
  PlusStorageTier,
  SERVICE_CATALOG,
  SUBSCRIPTION_PLANS,
  ServiceKey,
  SubscriptionPlanId,
  formatAccessCard,
  formatCurrency,
  getEffectiveMonthlyCents,
} from '../types/lulab';
import {
  addPasskey,
  completeOnboarding,
  redeemAccessCardForPendingUser,
  updateSubscriptionPlan,
} from '../lib/lulabService';
import {
  isWebAuthnSupported,
  registerWebAuthnPasskey,
  suggestPasskeyLabel,
} from '../lib/passkeys';
import { LunaMark } from './LunaMark';
import { AvatarPicker } from './AvatarPicker';
import { InputField, LinearMeter, SelectField, SettingRow, ToggleSwitch } from './ui/Primitives';

interface OnboardingExperienceProps {
  user: User;
  isAdmin: boolean;
  bundle: AccountBundle;
  onComplete: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

const COUNTRIES = [
  'United States',
  'Canada',
  'United Kingdom',
  'Germany',
  'France',
  'Australia',
  'Japan',
  'Other',
];

const SERVICE_ICONS: Record<ServiceKey, typeof Home> = {
  portal: LayoutGrid,
  home: Home,
  search: Compass,
  music: Music2,
  mail: Mail,
  drive: FolderClosed,
  studio: SlidersHorizontal,
};

const STEPS = [
  { id: 'basics', label: 'Details' },
  { id: 'photo', label: 'Picture' },
  { id: 'security', label: '2-Step' },
  { id: 'services', label: 'Services' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'plans', label: 'Plan' },
  { id: 'fambyg', label: 'fambyG' },
] as const;

export function OnboardingExperience({
  user,
  isAdmin,
  bundle,
  onComplete,
  onSignOut,
  onToast,
}: OnboardingExperienceProps) {
  const { account, privateInfo, services, passkeys, family } = bundle;

  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Step 1: Required basics (date of birth + phone number)
  const [displayName, setDisplayName] = useState(account.displayName || '');
  const [birthDate, setBirthDate] = useState(privateInfo.birthDate || '');
  const [phone, setPhone] = useState(privateInfo.phone || '');
  const [country, setCountry] = useState(privateInfo.country || 'United States');

  // Step 2: Profile picture
  const [avatarUrl, setAvatarUrl] = useState(account.avatarUrl || '');

  // Step 3: 2-step verification & passkey
  const [twoFactorEnabled, setTwoFactorEnabled] = useState<boolean>(true);
  const [loginAlertsEnabled, setLoginAlertsEnabled] = useState(
    account.loginAlertsEnabled ?? true,
  );
  const [addingPasskey, setAddingPasskey] = useState(false);
  const [passkeyAddedCount, setPasskeyAddedCount] = useState(passkeys.length);
  const webAuthnReady = isWebAuthnSupported();

  // Step 4: Active services out of the box
  const [enabledServices, setEnabledServices] = useState<Partial<Record<ServiceKey, boolean>>>(() => {
    const map: Partial<Record<ServiceKey, boolean>> = {};
    for (const item of SERVICE_CATALOG) {
      map[item.key] = true;
    }
    for (const svc of services) {
      if (SERVICE_CATALOG.some((item) => item.key === svc.serviceKey)) {
        map[svc.serviceKey] = svc.enabled;
      }
    }
    return map;
  });

  // Step 5: Analytics & privacy
  const [analyticsSharing, setAnalyticsSharing] = useState(privateInfo.analyticsSharing);
  const [searchHistorySync, setSearchHistorySync] = useState(privateInfo.searchHistorySync);
  const [musicTasteSync, setMusicTasteSync] = useState(privateInfo.musicTasteSync);
  const [crossServiceRecs, setCrossServiceRecs] = useState(privateInfo.crossServiceRecs);
  const [productUpdates, setProductUpdates] = useState(privateInfo.productUpdates);

  // Step 6: Subscriptions + optional access card
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>(
    account.subscriptionPlan || 'free',
  );
  const [selectedStorageTier, setSelectedStorageTier] = useState<PlusStorageTier>(
    account.plusStorageTier === '1tb' ? '1tb' : '200gb',
  );
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(
    account.billingCycle || 'monthly',
  );
  const [redeemCardInput, setRedeemCardInput] = useState('');
  const [redeemingCard, setRedeemingCard] = useState(false);
  const [unlockedByCard, setUnlockedByCard] = useState(false);
  const [cardActivatedPlan, setCardActivatedPlan] = useState<SubscriptionPlanId | null>(null);

  const canChoosePaid =
    isAdmin || account.canSwitchToPlus || account.plusGrantedByAdmin || unlockedByCard;

  // Step 7: fambyG setup
  const [familyInvites, setFamilyInvites] = useState<
    Array<{ name: string; email: string; role: FamilyRole }>
  >([]);
  const [famName, setFamName] = useState('');
  const [famEmail, setFamEmail] = useState('');
  const [famRole, setFamRole] = useState<FamilyRole>('member');

  const validateCurrentStep = (): boolean => {
    setStepError(null);
    if (step === 0) {
      if (!displayName.trim()) {
        setStepError('Enter your name to continue.');
        return false;
      }
      if (!birthDate.trim()) {
        setStepError('Date of birth is required to set up your myG account.');
        return false;
      }
      const birthYear = Number(birthDate.split('-')[0]);
      const currentYear = new Date().getFullYear();
      if (!Number.isFinite(birthYear) || birthYear < 1900 || birthYear > currentYear) {
        setStepError('Enter a valid date of birth.');
        return false;
      }
      if (phone.replace(/\D/g, '').length < 7) {
        setStepError('Enter a valid phone number (at least 7 digits).');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((prev) => Math.min(STEPS.length - 1, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    setStepError(null);
    setStep((prev) => Math.max(0, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickPasskey = async () => {
    setStepError(null);
    setAddingPasskey(true);
    try {
      const label = suggestPasskeyLabel('platform');
      const { credentialId } = await registerWebAuthnPasskey({
        uid: user.uid,
        email: privateInfo.email || account.accountEmail,
        displayName: displayName.trim() || account.displayName,
        keyType: 'platform',
      });
      await addPasskey(user.uid, label, 'platform', credentialId);
      setPasskeyAddedCount((c) => c + 1);
      onToast(`Passkey "${label}" added.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create passkey.';
      setStepError(msg);
      onToast(msg, 'error');
    } finally {
      setAddingPasskey(false);
    }
  };

  const handleRedeemCard = async () => {
    setStepError(null);
    setRedeemingCard(true);
    try {
      const card = await redeemAccessCardForPendingUser(user, redeemCardInput);
      setRedeemCardInput('');
      setUnlockedByCard(card.grantsPlus);
      if (card.grantsPlus) {
        setSelectedPlan('plus');
        setCardActivatedPlan('plus');
      } else {
        setCardActivatedPlan('free');
      }
      onToast(
        card.grantsPlus
          ? 'Access card activated — plusbyG unlocked.'
          : 'Access card activated.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not redeem card.';
      setStepError(msg);
      onToast(msg, 'error');
    } finally {
      setRedeemingCard(false);
    }
  };

  const handleAddFamilyInvite = (e: FormEvent) => {
    e.preventDefault();
    setStepError(null);
    const cleanName = famName.trim();
    const cleanEmail = famEmail.trim().toLowerCase();
    if (!cleanName || !cleanEmail.includes('@')) {
      setStepError('Enter a valid name and email address for your fambyG member.');
      return;
    }
    if (family.length + familyInvites.length >= 4) {
      setStepError('You can invite up to 4 additional fambyG members (5 seats total).');
      return;
    }
    setFamilyInvites((prev) => [
      ...prev,
      { name: cleanName, email: cleanEmail, role: famRole },
    ]);
    setFamName('');
    setFamEmail('');
    setFamRole('member');
  };

  const handleFinish = async () => {
    if (!validateCurrentStep()) return;
    setSubmitting(true);
    setStepError(null);
    try {
      const currentServerPlan = cardActivatedPlan ?? account.subscriptionPlan;
      if (
        canChoosePaid &&
        (selectedPlan !== currentServerPlan ||
          selectedCycle !== account.billingCycle ||
          (selectedPlan === 'plus' &&
            selectedStorageTier !== (account.plusStorageTier || '200gb')))
      ) {
        await updateSubscriptionPlan(
          user.uid,
          selectedPlan,
          selectedCycle,
          selectedPlan === 'plus' ? selectedStorageTier : '200gb',
        );
      }

      await completeOnboarding(user.uid, {
        displayName,
        avatarUrl,
        birthDate,
        phone,
        country,
        twoFactorEnabled,
        loginAlertsEnabled,
        analyticsSharing,
        searchHistorySync,
        musicTasteSync,
        crossServiceRecs,
        productUpdates,
        enabledServices,
        familyInvites,
      });

      await onComplete();
      onToast('Your myG account is ready.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not finish setup.';
      setStepError(msg);
      onToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const activeServiceCount = SERVICE_CATALOG.filter((s) => Boolean(enabledServices[s.key])).length;
  const progressPercent = ((step + 1) / STEPS.length) * 100;

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F4F9] dark:bg-[#0E131D] text-[#1F1F1F] dark:text-[#E3E7EF]">
      <header className="h-16 px-4 sm:px-10 bg-[#F0F4F9]/90 dark:bg-[#0E131D]/90 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <LunaMark className="w-8 h-8" />
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="font-display text-xl font-normal tracking-tight">myG</span>
            <span className="font-display text-lg font-light text-[#444746] dark:text-[#9AA0A6]">
              Setup
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="m3-btn-outlined min-h-[38px] px-4 py-1.5 text-xs"
        >
          <LogOut className="w-3.5 h-3.5" strokeWidth={1.7} />
          <span>Sign out</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-10">
        {/* M3 Expressive Linear Progress + Step Jumpers */}
        <nav aria-label="Setup steps" className="mb-7 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs font-normal text-[#444746] dark:text-[#B4BAC6]">
            <span>
              Step {step + 1} of {STEPS.length} · {STEPS[step].label}
            </span>
            <span className="tabular-nums font-mono">{Math.round(progressPercent)}%</span>
          </div>
          <LinearMeter percent={progressPercent} label="Account setup progress" />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {STEPS.map((s, idx) => {
              const done = idx < step;
              const current = idx === step;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={idx > step}
                  onClick={() => {
                    if (idx < step) {
                      setStepError(null);
                      setStep(idx);
                    }
                  }}
                  className={`px-3 py-1 rounded-full text-xs transition-all ${
                    current
                      ? 'bg-[#D3E3FD] text-[#001D4F] font-medium dark:bg-[#0044B8] dark:text-[#D3E3FD]'
                      : done
                        ? 'bg-white/70 dark:bg-[#1B2333] text-[#0052D4] dark:text-[#A8C7FA] cursor-pointer hover:bg-white'
                        : 'text-[#747775] cursor-default'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </nav>

        <div key={step} className="m3-spring-enter m3-card p-6 sm:p-10 space-y-8">
          {/* Step 1: Required Details */}
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[28px] sm:text-[34px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
                  Welcome to myG
                </h1>
                <p className="mt-2 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                  Add your date of birth and phone number to complete your unified madebyG Account profile and keep recovery ready.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <InputField
                  id="oobe-name"
                  label="Full name"
                  required
                  maxLength={LIMITS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Jordan Lee"
                />
                <InputField
                  id="oobe-email"
                  label="Account email"
                  value={privateInfo.email || account.accountEmail}
                  disabled
                />
                <InputField
                  id="oobe-dob"
                  label="Date of birth (required)"
                  type="date"
                  required
                  maxLength={LIMITS.BIRTH_DATE_MAX}
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="tabular-nums"
                />
                <InputField
                  id="oobe-phone"
                  label="Phone number (required)"
                  type="tel"
                  required
                  maxLength={LIMITS.PHONE_MAX}
                  placeholder="+1 (555) 014-8920"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="tabular-nums"
                />
                <SelectField
                  id="oobe-country"
                  label="Country / Region"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </SelectField>
              </div>
            </div>
          )}

          {/* Step 2: Profile Picture */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[28px] sm:text-[34px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
                  Choose a profile picture
                </h1>
                <p className="mt-2 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                  Upload a photo from your device, pick a monogram preset, or continue with your initials.
                </p>
              </div>

              <AvatarPicker
                displayName={displayName || account.displayName}
                value={avatarUrl}
                onChange={setAvatarUrl}
                onError={(msg) => setStepError(msg)}
              />
            </div>
          )}

          {/* Step 3: 2-Step Verification & Passkey */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[28px] sm:text-[34px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
                  Protect your account
                </h1>
                <p className="mt-2 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                  Turn on two-step verification and sign-in alerts across portalbyG, mailbyG, tunesbyG, and billing.
                </p>
              </div>

              <div className="m3-list-group bg-[#F0F4F9] dark:bg-[#0E131D] p-1 rounded-[26px]">
                <SettingRow
                  segmented
                  title="Two-step verification"
                  meta="Recommended"
                  description="Require an extra verification step whenever signing in from a new device."
                  control={
                    <ToggleSwitch
                      label="Enable two-step verification"
                      checked={twoFactorEnabled}
                      onChange={setTwoFactorEnabled}
                    />
                  }
                />
                <SettingRow
                  segmented
                  title="New sign-in alerts"
                  description="Receive an email notice whenever a new browser or device accesses myG."
                  control={
                    <ToggleSwitch
                      label="Enable new sign-in alerts"
                      checked={loginAlertsEnabled}
                      onChange={setLoginAlertsEnabled}
                    />
                  }
                />
                <SettingRow
                  segmented
                  title="Device passkey"
                  meta={passkeyAddedCount > 0 ? `${passkeyAddedCount} active` : 'Optional'}
                  description="Register Touch ID, Face ID, Windows Hello, or a hardware security key."
                  control={
                    <button
                      type="button"
                      disabled={!webAuthnReady || addingPasskey}
                      onClick={() => void handleQuickPasskey()}
                      className="m3-btn-tonal min-h-[40px] px-4 py-1.5 text-xs"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {addingPasskey
                        ? 'Waiting for device...'
                        : passkeyAddedCount > 0
                          ? 'Add another'
                          : 'Set up passkey'}
                    </button>
                  }
                />
              </div>
            </div>
          )}

          {/* Step 4: Choose Services */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-[28px] sm:text-[34px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
                    Choose your services
                  </h1>
                  <p className="mt-2 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                    Select which madebyG apps start active ({activeServiceCount} of {SERVICE_CATALOG.length} active). You can change these anytime under Connected apps.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const allOn = activeServiceCount === SERVICE_CATALOG.length;
                    const next: Partial<Record<ServiceKey, boolean>> = {};
                    for (const item of SERVICE_CATALOG) {
                      next[item.key] = item.key === 'portal' ? true : !allOn;
                    }
                    setEnabledServices(next);
                  }}
                  className="m3-btn-tonal min-h-[36px] px-4 py-1.5 text-xs shrink-0 self-start sm:self-auto"
                >
                  {activeServiceCount === SERVICE_CATALOG.length
                    ? 'Keep portalbyG only'
                    : 'Activate all'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {SERVICE_CATALOG.map((svc) => {
                  const Icon = SERVICE_ICONS[svc.key];
                  const active = Boolean(enabledServices[svc.key]);
                  return (
                    <div
                      key={svc.key}
                      className={`p-4 rounded-[24px] transition-colors flex items-start justify-between gap-3 ${
                        active
                          ? 'bg-[#D3E3FD]/55 dark:bg-[#00368F]/45 ring-1 ring-[#0066FF]/40 dark:ring-[#7CACF8]/40'
                          : 'bg-[#EDF2FA] dark:bg-[#131A26]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[#D3E3FD] dark:bg-[#0044B8] text-[#0052D4] dark:text-[#D3E3FD]'
                              : 'bg-white dark:bg-[#1B2333] text-[#5F6368] dark:text-[#9AA0A6]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">
                            {svc.name}
                          </p>
                          <p className="mt-0.5 text-xs font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                            {svc.description}
                          </p>
                        </div>
                      </div>
                      <ToggleSwitch
                        label={`Activate ${svc.name}`}
                        checked={active}
                        onChange={(next) =>
                          setEnabledServices((prev) => ({ ...prev, [svc.key]: next }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 5: Analytics & Privacy */}
          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[28px] sm:text-[34px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
                  Analytics &amp; privacy
                </h1>
                <p className="mt-2 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                  Decide how diagnostic analytics and cross-service syncing work for your myG account.
                </p>
              </div>

              <div className="m3-list-group bg-[#F0F4F9] dark:bg-[#0E131D] p-1 rounded-[26px]">
                <SettingRow
                  segmented
                  title="Diagnostic & usage analytics"
                  description="Share anonymous performance diagnostics to improve madebyG apps and reliability."
                  control={
                    <ToggleSwitch
                      label="Diagnostic analytics"
                      checked={analyticsSharing}
                      onChange={setAnalyticsSharing}
                    />
                  }
                />
                <SettingRow
                  segmented
                  title="searchbyG history sync"
                  description="Keep recent searches synced across devices signed into your account."
                  control={
                    <ToggleSwitch
                      label="Search history sync"
                      checked={searchHistorySync}
                      onChange={setSearchHistorySync}
                    />
                  }
                />
                <SettingRow
                  segmented
                  title="tunesbyG taste profile"
                  description="Use listening activity to tailor playlists and release shelves."
                  control={
                    <ToggleSwitch
                      label="Music taste profile"
                      checked={musicTasteSync}
                      onChange={setMusicTasteSync}
                    />
                  }
                />
                <SettingRow
                  segmented
                  title="Cross-service recommendations"
                  description="Allow portalbyG and homebyG to show personalized suggestions from active apps."
                  control={
                    <ToggleSwitch
                      label="Cross-service recommendations"
                      checked={crossServiceRecs}
                      onChange={setCrossServiceRecs}
                    />
                  }
                />
                <SettingRow
                  segmented
                  title="Product update emails"
                  description="Receive release notes for portalbyG, searchbyG, tunesbyG, and other active apps."
                  control={
                    <ToggleSwitch
                      label="Product update emails"
                      checked={productUpdates}
                      onChange={setProductUpdates}
                    />
                  }
                />
              </div>
            </div>
          )}

          {/* Step 6: Subscriptions */}
          {step === 5 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-[28px] sm:text-[34px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
                    Choose your plan
                  </h1>
                  <p className="mt-2 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                    Start with myG Core or choose plusbyG, myG Studio, or myG Family.
                  </p>
                </div>
                <div className="m3-segmented shrink-0 self-start sm:self-auto">
                  {(['monthly', 'annual'] as BillingCycle[]).map((cycleOpt) => (
                    <button
                      key={cycleOpt}
                      type="button"
                      onClick={() => setSelectedCycle(cycleOpt)}
                      data-active={selectedCycle === cycleOpt ? 'true' : 'false'}
                      className="m3-segmented-item"
                    >
                      {cycleOpt === 'monthly' ? 'Monthly' : 'Annual (Save 20%)'}
                    </button>
                  ))}
                </div>
              </div>

              {!canChoosePaid && (
                <div className="m3-tonal-panel p-5 space-y-3">
                  <p className="text-xs font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                    Paid tiers unlock once Plus switching is enabled by your admin or when you activate a 16-digit myG Access Card.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <CreditCard className="w-4 h-4 text-[#0066FF] dark:text-[#7CACF8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={redeemCardInput}
                        onChange={(e) => setRedeemCardInput(formatAccessCard(e.target.value))}
                        placeholder="4000 0000 0000 0000"
                        aria-label="myG Access Card number"
                        className="w-full min-h-[44px] pl-10 pr-4 py-2 font-mono text-xs tabular-nums rounded-2xl bg-white dark:bg-[#161D2B] text-[#1F1F1F] dark:text-[#E3E7EF] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={
                        redeemingCard || redeemCardInput.replace(/\D/g, '').length !== 16
                      }
                      onClick={() => void handleRedeemCard()}
                      className="m3-btn-filled min-h-[44px] px-5 py-2 text-xs"
                    >
                      {redeemingCard ? 'Activating...' : 'Activate card'}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {SUBSCRIPTION_PLANS.map((plan) => {
                  const isSelected = selectedPlan === plan.id;
                  const isLocked = plan.id !== 'free' && !canChoosePaid;
                  const price = getEffectiveMonthlyCents(
                    plan,
                    selectedCycle,
                    plan.id === 'plus' ? selectedStorageTier : undefined,
                  );
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      disabled={isLocked}
                      onClick={() => setSelectedPlan(plan.id)}
                      className={`text-left p-5 rounded-[24px] transition-all duration-150 flex flex-col justify-between gap-4 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-[#D3E3FD]/60 dark:bg-[#00368F]/50 ring-2 ring-[#0066FF] dark:ring-[#7CACF8]'
                          : 'bg-[#EDF2FA] dark:bg-[#131A26] hover:bg-[#E5ECF7] dark:hover:bg-[#182131]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                            {plan.name}
                          </h2>
                          {isSelected && (
                            <Check className="w-4 h-4 text-[#0066FF] dark:text-[#7CACF8] shrink-0" />
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">
                          {plan.audience}
                        </p>
                        <p className="mt-3 font-mono text-xl font-medium text-[#1F1F1F] dark:text-[#E3E7EF] tabular-nums">
                          {price === 0 ? 'Free' : `${formatCurrency(price)}/mo`}
                        </p>
                        <ul className="mt-3 space-y-1.5 text-xs font-light text-[#444746] dark:text-[#B4BAC6]">
                          {plan.highlights.map((h) => (
                            <li key={h}>{h}</li>
                          ))}
                        </ul>
                      </div>
                      <span className="text-xs font-medium text-[#0052D4] dark:text-[#A8C7FA]">
                        {isSelected
                          ? 'Selected'
                          : isLocked
                            ? 'Requires Plus access'
                            : 'Select plan'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedPlan === 'plus' && canChoosePaid && (
                <div className="m3-tonal-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                      plusbyG storage tier
                    </p>
                    <p className="text-xs font-light text-[#444746] dark:text-[#B4BAC6]">
                      Keep 200 GB included or upgrade to 1 TB while staying on plusbyG.
                    </p>
                  </div>
                  <div className="m3-segmented shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedStorageTier('200gb')}
                      data-active={selectedStorageTier === '200gb' ? 'true' : 'false'}
                      className="m3-segmented-item"
                    >
                      200 GB (Included)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStorageTier('1tb')}
                      data-active={selectedStorageTier === '1tb' ? 'true' : 'false'}
                      className="m3-segmented-item tabular-nums"
                    >
                      1 TB (+
                      {formatCurrency(
                        selectedCycle === 'annual'
                          ? PLUS_1TB_ADDON_ANNUAL_MONTHLY_CENTS
                          : PLUS_1TB_ADDON_MONTHLY_CENTS,
                      )}
                      /mo)
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 7: fambyG Setup */}
          {step === 6 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[28px] sm:text-[34px] font-light tracking-[-0.025em] leading-[1.15] text-[#1F1F1F] dark:text-[#E3E7EF]">
                  Set up fambyG
                </h1>
                <p className="mt-2 text-sm font-light text-[#444746] dark:text-[#B4BAC6] leading-relaxed">
                  Share homebyG scenes, storage, and subscriptions with up to 4 household members while keeping each login private. Invite members now or finish setup and add them later.
                </p>
              </div>

              <form
                onSubmit={handleAddFamilyInvite}
                className="m3-tonal-panel p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-4">
                  <InputField
                    id="oobe-fam-name"
                    label="Member name"
                    placeholder="Alex Rivera"
                    maxLength={LIMITS.LABEL_MAX}
                    value={famName}
                    onChange={(e) => setFamName(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-4">
                  <InputField
                    id="oobe-fam-email"
                    label="Email address"
                    type="email"
                    placeholder="alex@example.com"
                    maxLength={LIMITS.EMAIL_MAX}
                    value={famEmail}
                    onChange={(e) => setFamEmail(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <SelectField
                    id="oobe-fam-role"
                    label="Role"
                    value={famRole}
                    onChange={(e) => setFamRole(e.target.value as FamilyRole)}
                  >
                    <option value="member">Member</option>
                    <option value="adult">Adult</option>
                    <option value="manager">Manager</option>
                  </SelectField>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="m3-btn-tonal w-full min-h-[48px] px-3 py-2 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </form>

              {familyInvites.length === 0 ? (
                <div className="py-8 text-center bg-[#EDF2FA] dark:bg-[#131A26] rounded-[24px]">
                  <Users className="w-5 h-5 mx-auto text-[#5F6368]" />
                  <p className="mt-2 text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">
                    No fambyG members queued yet. You can add household members anytime in fambyG.
                  </p>
                </div>
              ) : (
                <div className="m3-list-group bg-[#F0F4F9] dark:bg-[#0E131D] p-1 rounded-[26px]">
                  {familyInvites.map((invite, idx) => (
                    <div
                      key={`${invite.email}_${idx}`}
                      className="m3-list-item px-5 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-normal text-[#1F1F1F] dark:text-[#E3E7EF] truncate">
                          {invite.name}
                        </p>
                        <p className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] truncate">
                          {invite.email} · <span className="capitalize">{invite.role}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFamilyInvites((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${invite.name}`}
                        className="p-2 rounded-full text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {stepError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200"
            >
              {stepError}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="pt-5 border-t border-[#E6EAF0] dark:border-white/[0.08] flex items-center justify-between gap-4">
            {step > 0 ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleBack}
                className="m3-btn-outlined min-h-[44px] px-5 py-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <span className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">
                Required to personalize your account
              </span>
            )}

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className="m3-btn-filled min-h-[44px] px-6 py-2 text-sm"
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinish()}
                className="m3-btn-filled min-h-[44px] px-6 py-2 text-sm"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{submitting ? 'Saving setup...' : 'Finish & open myG'}</span>
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
