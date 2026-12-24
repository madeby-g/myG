import { FormEvent, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { AccountBundle, LIMITS, ThemePreference } from '../../types/lulab';
import { updateAccountProfile, updatePrivateContact } from '../../lib/lulabService';
import { AvatarPicker } from '../AvatarPicker';
import { InputField, SectionHeader, SelectField, UserAvatar } from '../ui/Primitives';

interface ProfileViewProps {
  uid: string;
  bundle: AccountBundle;
  onRefresh: () => Promise<void>;
  onThemePreview: (theme: ThemePreference) => void;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

const LANGUAGES = [
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'es-ES', label: 'Español' },
  { value: 'fr-FR', label: 'Français' },
  { value: 'de-DE', label: 'Deutsch' },
  { value: 'ja-JP', label: '日本語' },
];

const TIMEZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Tokyo',
  'UTC',
];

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

export function ProfileView({
  uid,
  bundle,
  onRefresh,
  onThemePreview,
  onToast,
}: ProfileViewProps) {
  const { account, privateInfo } = bundle;

  const [displayName, setDisplayName] = useState(account.displayName);
  const [avatarUrl, setAvatarUrl] = useState(account.avatarUrl);
  const [showPhotoEditor, setShowPhotoEditor] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [language, setLanguage] = useState(account.language);
  const [timezone, setTimezone] = useState(account.timezone);
  const [theme, setTheme] = useState<ThemePreference>(account.theme);
  const [savingProfile, setSavingProfile] = useState(false);

  const [recoveryEmail, setRecoveryEmail] = useState(privateInfo.recoveryEmail);
  const [phone, setPhone] = useState(privateInfo.phone);
  const [birthDate, setBirthDate] = useState(privateInfo.birthDate);
  const [country, setCountry] = useState(privateInfo.country);
  const [savingContact, setSavingContact] = useState(false);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateAccountProfile(uid, {
        displayName,
        language,
        timezone,
        theme,
      });
      await onRefresh();
      onToast('Identity and preferences saved.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not save profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePhoto = async (nextUrl: string) => {
    setSavingPhoto(true);
    try {
      await updateAccountProfile(uid, { avatarUrl: nextUrl });
      setAvatarUrl(nextUrl);
      setShowPhotoEditor(false);
      await onRefresh();
      onToast(nextUrl ? 'Profile picture updated.' : 'Profile picture reset to initials.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not update profile picture.', 'error');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleSelectTheme = async (next: ThemePreference) => {
    setTheme(next);
    onThemePreview(next);
    try {
      await updateAccountProfile(uid, { theme: next });
      await onRefresh();
      onToast(`Appearance switched to ${next}.`);
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not update theme.', 'error');
    }
  };

  const handleSaveContact = async (e: FormEvent) => {
    e.preventDefault();
    setSavingContact(true);
    try {
      await updatePrivateContact(uid, { recoveryEmail, phone, birthDate, country });
      await onRefresh();
      onToast('Contact details updated.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not save contact info.', 'error');
    } finally {
      setSavingContact(false);
    }
  };

  const timezoneOptions = TIMEZONES.includes(timezone)
    ? TIMEZONES
    : [timezone, ...TIMEZONES];

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Personal info & preferences"
        description="Update your name, photo, regional defaults, and private recovery contact linked to your myG account."
      />

      {/* Basic Identity Form */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="space-y-4 pb-6 border-b border-slate-200/70 dark:border-slate-800/70">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar src={avatarUrl} name={displayName} size="lg" />
              <div className="min-w-0">
                <h2 className="text-[15px] font-normal text-slate-900 dark:text-slate-100">
                  Profile picture &amp; basic info
                </h2>
                <p className="mt-1 text-sm font-light text-slate-500 dark:text-slate-400">
                  Upload a photo, choose a monogram preset, or paste an image URL.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPhotoEditor((prev) => !prev)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-normal border border-slate-200 dark:border-slate-700 text-[#0066FF] dark:text-[#2E8BFF] hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              {showPhotoEditor ? 'Close' : 'Change photo'}
            </button>
          </div>

          {showPhotoEditor && (
            <div className="rounded-lg bg-slate-50/80 dark:bg-[#0B0E14] border border-slate-200/80 dark:border-slate-800/80 p-4">
              <AvatarPicker
                displayName={displayName}
                value={avatarUrl}
                busy={savingPhoto}
                onChange={handleSavePhoto}
                onError={(msg) => onToast(msg, 'error')}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <InputField
            id="displayName"
            label="Display name"
            value={displayName}
            maxLength={LIMITS.DISPLAY_NAME_MAX}
            required
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <SelectField
            id="language"
            label="Language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.value} value={lang.value}>
                {lang.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="timezone"
            label="Time zone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          >
            {timezoneOptions.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace(/_/g, ' ')}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[42px] px-5 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {savingProfile ? 'Saving...' : 'Save basic info'}
          </button>
        </div>
      </form>

      {/* Appearance Theme Selector */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Appearance
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Choose how myG and supported madebyG web portals look on your devices.
        </p>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { id: 'light', label: 'Light', desc: 'Crisp alabaster canvas', icon: Sun },
              { id: 'dark', label: 'Dark', desc: 'Low-glare nocturnal slate', icon: Moon },
              { id: 'system', label: 'System', desc: 'Match device setting', icon: Monitor },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectTheme(opt.id)}
                className={`text-left p-4 rounded-lg border transition-colors cursor-pointer flex items-start gap-3 ${
                  active
                    ? 'border-blue-700 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <Icon
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    active ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {opt.label}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Contact & Recovery Info (PII Isolated) */}
      <form
        onSubmit={handleSaveContact}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Private contact & recovery
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stored strictly in your private account record. Used only for sign-in recovery and billing notices.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <InputField
            id="primaryEmail"
            label="Primary myG email"
            value={privateInfo.email}
            disabled
            helper="Managed through your linked Google sign-in."
          />
          <InputField
            id="recoveryEmail"
            label="Recovery email"
            type="email"
            value={recoveryEmail}
            maxLength={LIMITS.EMAIL_MAX}
            placeholder="backup@example.com"
            onChange={(e) => setRecoveryEmail(e.target.value)}
          />
          <InputField
            id="phone"
            label="Phone number"
            type="tel"
            value={phone}
            maxLength={LIMITS.PHONE_MAX}
            placeholder="+1 (555) 014-8920"
            onChange={(e) => setPhone(e.target.value)}
            className="tabular-nums"
          />
          <InputField
            id="birthDate"
            label="Date of birth"
            type="date"
            value={birthDate}
            maxLength={LIMITS.BIRTH_DATE_MAX}
            onChange={(e) => setBirthDate(e.target.value)}
            className="tabular-nums"
          />
          <SelectField
            id="country"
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

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={savingContact}
            className="min-h-[42px] px-5 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {savingContact ? 'Saving...' : 'Save contact details'}
          </button>
        </div>
      </form>
    </div>
  );
}
