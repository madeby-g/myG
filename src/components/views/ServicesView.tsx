import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Copy,
  Eye,
  EyeOff,
  FolderClosed,
  Home,
  LayoutGrid,
  Link2,
  Mail,
  Music2,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  AccountBundle,
  ConnectedService,
  LIMITS,
  LinkedAccountPlanStatus,
  SERVICE_CATALOG,
  ServiceKey,
} from '../../types/lulab';
import {
  addLinkedServiceAccount,
  deleteMusicAuthCredential,
  removeLinkedServiceAccount,
  saveMusicAuthCredential,
  updateLinkedServiceAccount,
  updateServicePrefs,
} from '../../lib/lulabService';
import {
  fetchNavidromePublicInfo,
  NavidromePublicInfo,
  verifyAndLinkNavidrome,
} from '../../lib/navidromeClient';
import { InputField, SectionHeader, SelectField, ToggleSwitch } from '../ui/Primitives';

interface ServicesViewProps {
  uid: string;
  bundle: AccountBundle;
  onRefresh: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

const SERVICE_ICONS: Record<ServiceKey, typeof Home> = {
  portal: LayoutGrid,
  home: Home,
  search: Compass,
  music: Music2,
  mail: Mail,
  drive: FolderClosed,
  studio: SlidersHorizontal,
};

export function ServicesView({ uid, bundle, onRefresh, onToast }: ServicesViewProps) {
  const [filter, setFilter] = useState<'all' | 'enabled' | 'paused'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Separate account linking form (real server sign-in when linking tunesbyG)
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkServiceKey, setLinkServiceKey] = useState<ServiceKey>('music');
  const [navidromeInfo, setNavidromeInfo] = useState<NavidromePublicInfo | null>(null);
  const [navServerUrl, setNavServerUrl] = useState('');
  const [navUsername, setNavUsername] = useState('');
  const [navPassword, setNavPassword] = useState('');
  const [saveMusicAutoLogin, setSaveMusicAutoLogin] = useState(true);
  const [showSavedPassword, setShowSavedPassword] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const [linkEmail, setLinkEmail] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkLibrarySummary, setLinkLibrarySummary] = useState('');
  const [linkPlanStatus, setLinkPlanStatus] = useState<LinkedAccountPlanStatus>('individual');

  useEffect(() => {
    void fetchNavidromePublicInfo()
      .then((info) => setNavidromeInfo(info))
      .catch(() => {
        // leave null
      });
  }, []);

  const merged = useMemo(() => {
    return SERVICE_CATALOG.map((meta) => {
      const record: ConnectedService = bundle.services.find(
        (s) => s.serviceKey === meta.key,
      ) || {
        id: meta.key,
        ownerId: uid,
        serviceKey: meta.key,
        enabled: true,
        syncData: false,
        notifications: false,
        lastUsedLabel: 'Linked with myG',
      };
      return { meta, record };
    }).filter(({ record }) => {
      if (filter === 'enabled') return record.enabled;
      if (filter === 'paused') return !record.enabled;
      return true;
    });
  }, [bundle.services, filter, uid]);

  const handleToggle = async (
    serviceId: string,
    field: 'enabled' | 'syncData' | 'notifications',
    value: boolean,
    label: string,
  ) => {
    setBusyId(`${serviceId}_${field}`);
    try {
      await updateServicePrefs(uid, serviceId, {
        [field]: value,
        lastUsedLabel: 'Updated today',
      });
      await onRefresh();
      onToast(
        field === 'enabled'
          ? `${label} single sign-on ${value ? 'enabled' : 'paused'}.`
          : `${label} preferences updated.`,
      );
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddLinkedAccount = async (e: FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    setBusyId('link_add');

    try {
      if (linkServiceKey === 'music') {
        const verified = await verifyAndLinkNavidrome({
          serverUrl: navServerUrl.trim() || undefined,
          username: navUsername.trim(),
          password: navPassword,
        });
        await addLinkedServiceAccount(uid, {
          serviceKey: 'music',
          externalEmail: verified.email || `${verified.username}@${verified.serverHost}`,
          displayLabel: linkLabel.trim() || `${verified.name} (tunesbyG)`,
          librarySummary: verified.librarySummary,
          planStatus: linkPlanStatus,
        });
        if (saveMusicAutoLogin) {
          await saveMusicAuthCredential(uid, {
            serverUrl: verified.serverUrl || `https://${verified.serverHost || 'music.lunalabmedia.dpdns.org'}`,
            serverHost: verified.serverHost || 'music.lunalabmedia.dpdns.org',
            username: verified.username,
            password: navPassword,
            assignedLibrary: '',
            source: 'linked',
          });
        }
        setNavUsername('');
        setNavPassword('');
        setNavServerUrl('');
        setLinkLabel('');
        setShowLinkForm(false);
        await onRefresh();
        onToast(
          saveMusicAutoLogin
            ? `Connected tunesbyG as ${verified.username} with auto-login saved.`
            : `Connected tunesbyG as ${verified.username}.`,
        );
      } else {
        await addLinkedServiceAccount(uid, {
          serviceKey: linkServiceKey,
          externalEmail: linkEmail,
          displayLabel: linkLabel,
          librarySummary: linkLibrarySummary,
          planStatus: linkPlanStatus,
        });
        setLinkEmail('');
        setLinkLabel('');
        setLinkLibrarySummary('');
        setLinkPlanStatus('individual');
        setShowLinkForm(false);
        await onRefresh();
        onToast('Standalone madebyG account linked to myG.');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not link account.';
      setLinkError(msg);
      onToast(msg, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateLinked = async (
    linkId: string,
    updates: {
      syncLibrary?: boolean;
      consolidateBilling?: boolean;
      planStatus?: LinkedAccountPlanStatus;
    },
  ) => {
    setBusyId(linkId);
    try {
      await updateLinkedServiceAccount(uid, linkId, updates);
      await onRefresh();
      onToast('Linked account settings updated.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveLinked = async (linkId: string) => {
    setBusyId(linkId);
    try {
      await removeLinkedServiceAccount(uid, linkId);
      await onRefresh();
      onToast('Account unlinked from myG.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not unlink account.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMusicAutoLogin = async () => {
    setBusyId('music_auth_delete');
    try {
      await deleteMusicAuthCredential(uid);
      setShowSavedPassword(false);
      await onRefresh();
      onToast('Saved tunesbyG auto-login removed.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not remove saved login.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`Copied ${label}.`);
    } catch {
      onToast('Copy failed — select the text manually.', 'error');
    }
  };

  const hasPlus = bundle.account.plusGrantedByAdmin || bundle.account.subscriptionPlan !== 'free';

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Connected services & linked accounts"
        description="Control your unified myG login across all madebyG apps and link your existing tunesbyG login."
        action={
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'enabled', label: 'Active' },
                { id: 'paused', label: 'Paused' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Linked Standalone Accounts (tunesbyG sign-in) */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Linked standalone accounts
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Sign in with your tunesbyG credentials to connect your library into {hasPlus ? 'plusbyG' : 'myG'}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLinkError(null);
              setShowLinkForm((prev) => !prev);
            }}
            className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Link account
          </button>
        </div>

        {bundle.musicAuth && (
          <div className="py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center shrink-0 text-blue-700 dark:text-blue-400">
                <Music2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Automatic tunesbyG sign-in
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono">{bundle.musicAuth.username}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{bundle.musicAuth.serverHost}</span>
                  {bundle.musicAuth.assignedLibrary && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{bundle.musicAuth.assignedLibrary}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">
                    {showSavedPassword ? bundle.musicAuth.password : '••••••••••••'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowSavedPassword((prev) => !prev)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {showSavedPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showSavedPassword ? 'Hide' : 'Show'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyText(bundle.musicAuth!.password, 'Music password')}
                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
              <button
                type="button"
                disabled={busyId === 'music_auth_delete'}
                onClick={() => void handleRemoveMusicAutoLogin()}
                aria-label="Remove saved tunesbyG sign-in"
                className="p-2 text-rose-700 dark:text-rose-400 hover:opacity-80 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {showLinkForm && (
          <form
            onSubmit={handleAddLinkedAccount}
            className="py-5 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <SelectField
              id="linkService"
              label="madebyG service"
              value={linkServiceKey}
              onChange={(e) => {
                setLinkError(null);
                setLinkServiceKey(e.target.value as ServiceKey);
              }}
            >
              {SERVICE_CATALOG.map((svc) => (
                <option key={svc.key} value={svc.key}>
                  {svc.key === 'music' ? 'tunesbyG (Existing login)' : svc.name}
                </option>
              ))}
            </SelectField>

            <SelectField
              id="linkPlanStatus"
              label="Subscription coverage"
              value={linkPlanStatus}
              onChange={(e) => setLinkPlanStatus(e.target.value as LinkedAccountPlanStatus)}
            >
              <option value="included">Covered by plusbyG</option>
              <option value="individual">Separate paid subscription</option>
              <option value="legacy-free">Legacy free account</option>
            </SelectField>

            {linkServiceKey === 'music' ? (
              <>
                <InputField
                  id="navUsername"
                  label="Music username"
                  required
                  autoComplete="username"
                  maxLength={80}
                  placeholder="your-music-username"
                  value={navUsername}
                  onChange={(e) => setNavUsername(e.target.value)}
                />
                <InputField
                  id="navPassword"
                  label="Music password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Your tunesbyG password"
                  value={navPassword}
                  onChange={(e) => setNavPassword(e.target.value)}
                />
                <InputField
                  id="navServerUrl"
                  label={
                    navidromeInfo?.defaultServerConfigured
                      ? `Music server URL (optional — defaults to ${navidromeInfo.defaultHost})`
                      : 'Music server URL (optional — defaults to music.lunalabmedia.dpdns.org)'
                  }
                  type="url"
                  required={false}
                  placeholder="https://music.lunalabmedia.dpdns.org"
                  value={navServerUrl}
                  onChange={(e) => setNavServerUrl(e.target.value)}
                />
                <InputField
                  id="linkLabel"
                  label="Display label (optional)"
                  maxLength={LIMITS.LABEL_MAX}
                  placeholder="My tunesbyG library"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                />
                <div className="md:col-span-2 flex items-start gap-3">
                  <ToggleSwitch
                    label="Save login in myG for automatic tunesbyG sign-in"
                    checked={saveMusicAutoLogin}
                    onChange={setSaveMusicAutoLogin}
                  />
                  <div>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      Save for automatic tunesbyG sign-in
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Stores this login strictly in your private myG record so the tunesbyG app signs you in automatically when you use your myG account.
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <InputField
                  id="linkEmail"
                  label="Existing login email"
                  type="email"
                  required
                  maxLength={LIMITS.EMAIL_MAX}
                  placeholder="account@example.com"
                  value={linkEmail}
                  onChange={(e) => setLinkEmail(e.target.value)}
                />
                <InputField
                  id="linkLabel"
                  label="Account label"
                  required
                  maxLength={LIMITS.LABEL_MAX}
                  placeholder="My personal account"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                />
                <div className="md:col-span-2">
                  <InputField
                    id="linkSummary"
                    label="Library / data note (optional)"
                    maxLength={LIMITS.LIBRARY_SUMMARY_MAX}
                    placeholder="e.g., Shared household settings"
                    value={linkLibrarySummary}
                    onChange={(e) => setLinkLibrarySummary(e.target.value)}
                  />
                </div>
              </>
            )}

            {linkError && (
              <div
                role="alert"
                className="md:col-span-2 px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-200"
              >
                {linkError}
              </div>
            )}

            <div className="md:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowLinkForm(false);
                  setLinkError(null);
                }}
                className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'link_add'}
                className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
              >
                {busyId === 'link_add'
                  ? linkServiceKey === 'music'
                    ? 'Verifying Music login...'
                    : 'Linking...'
                  : linkServiceKey === 'music'
                    ? 'Sign in & link Music'
                    : 'Link to myG'}
              </button>
            </div>
          </form>
        )}

        {bundle.linkedAccounts.length === 0 ? (
          <div className="py-8 text-center">
            <Link2 className="w-6 h-6 mx-auto text-slate-400" />
            <p className="mt-2.5 text-sm font-medium text-slate-900 dark:text-slate-100">
              No separate logins linked yet
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Click <strong>Link account</strong> to sign in with your tunesbyG login or connect another standalone account.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {bundle.linkedAccounts.map((acct) => {
              const catalog = SERVICE_CATALOG.find((s) => s.key === acct.serviceKey);
              const Icon = SERVICE_ICONS[acct.serviceKey] || Link2;
              return (
                <div
                  key={acct.id}
                  className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-300">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {acct.displayLabel}
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {catalog?.name || acct.serviceKey}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 truncate">
                        <span>{acct.externalEmail}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{acct.librarySummary}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>Linked {acct.linkedDate}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3 shrink-0">
                    <select
                      aria-label={`Billing plan for ${acct.displayLabel}`}
                      value={acct.planStatus}
                      disabled={busyId === acct.id}
                      onChange={(e) =>
                        handleUpdateLinked(acct.id, {
                          planStatus: e.target.value as LinkedAccountPlanStatus,
                        })
                      }
                      className="min-h-[36px] px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                    >
                      <option value="included">plusbyG</option>
                      <option value="individual">Individual plan</option>
                      <option value="legacy-free">Legacy free</option>
                    </select>

                    <div className="flex items-center gap-2">
                      <ToggleSwitch
                        label={`Sync library for ${acct.displayLabel}`}
                        checked={acct.syncLibrary}
                        disabled={busyId === acct.id}
                        onChange={(next) => handleUpdateLinked(acct.id, { syncLibrary: next })}
                      />
                      <span className="text-xs text-slate-600 dark:text-slate-400">Library</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <ToggleSwitch
                        label={`Manage subscription for ${acct.displayLabel}`}
                        checked={acct.consolidateBilling}
                        disabled={busyId === acct.id}
                        onChange={(next) =>
                          handleUpdateLinked(acct.id, { consolidateBilling: next })
                        }
                      />
                      <span className="text-xs text-slate-600 dark:text-slate-400">Billing</span>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === acct.id}
                      onClick={() => handleRemoveLinked(acct.id)}
                      aria-label={`Unlink ${acct.displayLabel}`}
                      className="text-rose-700 dark:text-rose-400 hover:opacity-80 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Core SSO Services */}
      {merged.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No services match the selected filter.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {merged.map(({ meta, record }) => {
            const Icon = SERVICE_ICONS[meta.key];
            return (
              <div
                key={meta.key}
                className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="flex items-start gap-4 min-w-0 max-w-xl">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-300">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {meta.name}
                      </h2>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {meta.category}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {meta.description}
                    </p>
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      <a
                        href={`https://${meta.portalUrl}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#0066FF] dark:text-[#2E8BFF] hover:underline font-medium"
                      >
                        {meta.portalUrl}
                      </a>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{meta.dataScope}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{record.lastUsedLabel}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 shrink-0 lg:border-l lg:border-slate-200 lg:dark:border-slate-800 lg:pl-6">
                  <div className="flex items-center gap-2.5">
                    <ToggleSwitch
                      label={`Allow myG sign-in for ${meta.name}`}
                      checked={record.enabled}
                      disabled={busyId === `${record.id}_enabled`}
                      onChange={(next) =>
                        handleToggle(record.id, 'enabled', next, meta.name)
                      }
                    />
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 w-16">
                      {record.enabled ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <ToggleSwitch
                      label={`Sync data for ${meta.name}`}
                      checked={record.syncData}
                      disabled={!record.enabled || busyId === `${record.id}_syncData`}
                      onChange={(next) =>
                        handleToggle(record.id, 'syncData', next, meta.name)
                      }
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-400">Sync</span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <ToggleSwitch
                      label={`Allow notifications from ${meta.name}`}
                      checked={record.notifications}
                      disabled={!record.enabled || busyId === `${record.id}_notifications`}
                      onChange={(next) =>
                        handleToggle(record.id, 'notifications', next, meta.name)
                      }
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-400">Alerts</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
