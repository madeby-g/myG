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
        title="Personal info"
        description="Info about you and your preferences across madebyG services."
      />

      {/* Basic Identity Form */}
      <form onSubmit={handleSaveProfile} className="m3-card p-6 sm:p-8 space-y-6">
        <div className="space-y-5 pb-6 border-b border-[#E6EAF0] dark:border-white/[0.08]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar src={avatarUrl} name={displayName} size="lg" expressiveFrame />
              <div className="min-w-0">
                <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                  Profile picture &amp; basic info
                </h2>
                <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#B4BAC6]">
                  Upload a photo, choose a monogram preset, or paste an image URL.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPhotoEditor((prev) => !prev)}
              className="m3-btn-tonal self-start sm:self-auto"
            >
              {showPhotoEditor ? 'Close' : 'Change photo'}
            </button>
          </div>

          {showPhotoEditor && (
            <div className="m3-tonal-panel p-5">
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
            className="m3-btn-filled min-h-[44px] px-6 py-2 text-sm"
          >
            {savingProfile ? 'Saving...' : 'Save basic info'}
          </button>
        </div>
      </form>

      {/* Appearance Theme Selector */}
      <section className="m3-card p-6 sm:p-8">
        <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
          Appearance
        </h2>
        <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#B4BAC6]">
          Choose how myG and supported madebyG web portals look on your devices.
        </p>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {(
            [
              { id: 'light', label: 'Light', desc: 'Crisp Material tonal canvas', icon: Sun },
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
                className={`text-left p-4 rounded-[22px] transition-all duration-150 cursor-pointer flex items-start gap-3 ${
                  active
                    ? 'bg-[#D3E3FD]/65 dark:bg-[#00368F]/50 ring-2 ring-[#0066FF] dark:ring-[#7CACF8]'
                    : 'bg-[#EDF2FA] dark:bg-[#131A26] hover:bg-[#E5ECF7] dark:hover:bg-[#182131]'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-[#D3E3FD] dark:bg-[#0044B8] text-[#0052D4] dark:text-[#D3E3FD]'
                      : 'bg-white dark:bg-[#1B2333] text-[#5F6368] dark:text-[#9AA0A6]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                    {opt.label}
                  </p>
                  <p className="mt-0.5 text-xs font-light text-[#444746] dark:text-[#B4BAC6]">
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Contact & Recovery Info (PII Isolated) */}
      <form onSubmit={handleSaveContact} className="m3-card p-6 sm:p-8 space-y-6">
        <div className="pb-5 border-b border-[#E6EAF0] dark:border-white/[0.08]">
          <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
            Contact &amp; recovery info
          </h2>
          <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#B4BAC6]">
            Stored strictly in your private account record. Used only for sign-in recovery and billing notices.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <InputField
            id="primaryEmail"
            label="Primary myG email"
            value={privateInfo.email}
            disabled
            helper="Managed through your linked sign-in."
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
            className="m3-btn-filled min-h-[44px] px-6 py-2 text-sm"
          >
            {savingContact ? 'Saving...' : 'Save contact details'}
          </button>
        </div>
      </form>
    </div>
  );
}
