import { FormEvent, useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  Copy,
  Download,
  KeyRound,
  Laptop,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AccountBundle, LIMITS, PasskeyType, SecurityPasskey } from '../../types/lulab';
import {
  addPasskey,
  markPasskeyVerified,
  registerAdditionalSession,
  removePasskey,
  revokeSession,
  toggleSessionTrust,
  updateAccountSecurity,
} from '../../lib/lulabService';
import {
  isInsideIframe,
  isWebAuthnSupported,
  registerWebAuthnPasskey,
  suggestPasskeyLabel,
  verifyWebAuthnPasskey,
} from '../../lib/passkeys';
import {
  ConfirmDialog,
  InputField,
  LinearMeter,
  SectionHeader,
  SelectField,
  SettingRow,
  ToggleSwitch,
} from '../ui/Primitives';

interface SecurityViewProps {
  uid: string;
  emailVerified: boolean;
  bundle: AccountBundle;
  onRefresh: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

function generateBackupCodes(): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes: string[] = [];
  for (let i = 0; i < 8; i++) {
    let seg1 = '';
    let seg2 = '';
    for (let j = 0; j < 4; j++) {
      seg1 += chars[Math.floor(Math.random() * chars.length)];
      seg2 += chars[Math.floor(Math.random() * chars.length)];
    }
    codes.push(`${seg1}-${seg2}`);
  }
  return codes;
}

export function SecurityView({
  uid,
  emailVerified,
  bundle,
  onRefresh,
  onToast,
}: SecurityViewProps) {
  const { account, privateInfo, passkeys, sessions } = bundle;

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [showPasskeyForm, setShowPasskeyForm] = useState(false);
  const [passkeyLabel, setPasskeyLabel] = useState('');
  const [passkeyType, setPasskeyType] = useState<PasskeyType>('platform');
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  const webAuthnReady = isWebAuthnSupported();
  const inIframe = isInsideIframe();

  const [showSessionForm, setShowSessionForm] = useState(false);
  const [deviceName, setDeviceName] = useState('');
  const [deviceBrowser, setDeviceBrowser] = useState('madebyG Mobile');
  const [deviceLocation, setDeviceLocation] = useState('');

  const [confirmSignOutOthers, setConfirmSignOutOthers] = useState(false);

  const otherSessions = sessions.filter((s) => !s.isCurrent);

  const checklist = [
    {
      label: 'Primary sign-in verified',
      done: emailVerified,
      note: emailVerified ? 'Email verified by provider' : 'Verification pending',
    },
    {
      label: 'Recovery email added',
      done: Boolean(privateInfo.recoveryEmail),
      note: privateInfo.recoveryEmail || 'Add a backup address in Personal info',
    },
    {
      label: 'Two-step verification enabled',
      done: account.twoFactorEnabled,
      note: account.twoFactorEnabled ? 'Active across all services' : 'Recommended for mailbyG',
    },
    {
      label: 'At least one passkey registered',
      done: passkeys.length > 0,
      note: passkeys.length > 0 ? `${passkeys.length} registered` : 'Faster passwordless sign-in',
    },
  ];

  const completedCount = checklist.filter((c) => c.done).length;

  const handleToggle2FA = async (next: boolean) => {
    setBusyKey('2fa');
    try {
      await updateAccountSecurity(uid, { twoFactorEnabled: next });
      await onRefresh();
      onToast(next ? 'Two-step verification turned on.' : 'Two-step verification turned off.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Update failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAlerts = async (next: boolean) => {
    setBusyKey('alerts');
    try {
      await updateAccountSecurity(uid, { loginAlertsEnabled: next });
      await onRefresh();
      onToast(next ? 'New sign-in alerts enabled.' : 'New sign-in alerts paused.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Update failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleGenerateCodes = async () => {
    const codes = generateBackupCodes();
    const label = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    setBusyKey('codes');
    try {
      await updateAccountSecurity(uid, { recoveryCodesGeneratedAt: label });
      setBackupCodes(codes);
      await onRefresh();
      onToast('New recovery backup codes generated.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not generate codes.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCopyCodes = async () => {
    if (!backupCodes) return;
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      onToast('Backup codes copied to clipboard.');
    } catch {
      onToast('Select and copy codes manually.', 'error');
    }
  };

  const handleDownloadCodes = () => {
    if (!backupCodes) return;
    const blob = new Blob(
      [
        `myG Recovery Codes\nAccount: ${privateInfo.email}\nGenerated: ${new Date().toISOString()}\n\n${backupCodes.join('\n')}\n`,
      ],
      { type: 'text/plain;charset=utf-8' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'myg-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTogglePasskeyForm = () => {
    setPasskeyError(null);
    setShowPasskeyForm((prev) => {
      const next = !prev;
      if (next && !passkeyLabel.trim()) {
        setPasskeyLabel(suggestPasskeyLabel(passkeyType));
      }
      return next;
    });
  };

  const handleAddPasskey = async (e: FormEvent) => {
    e.preventDefault();
    const label = passkeyLabel.trim();
    if (!label) {
      setPasskeyError('Please enter a name for this passkey.');
      return;
    }
    setPasskeyError(null);
    setBusyKey('passkey');
    try {
      const { credentialId } = await registerWebAuthnPasskey({
        uid,
        email: privateInfo.email || account.accountEmail,
        displayName: account.displayName,
        keyType: passkeyType,
      });
      await addPasskey(uid, label, passkeyType, credentialId);
      setPasskeyLabel('');
      setShowPasskeyForm(false);
      await onRefresh();
      onToast('Passkey registered and verified on your device.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not register passkey.';
      setPasskeyError(msg);
      onToast(msg, 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyPasskey = async (pk: SecurityPasskey) => {
    setPasskeyError(null);
    setBusyKey(`verify_${pk.id}`);
    try {
      await verifyWebAuthnPasskey(pk.credentialId);
      await markPasskeyVerified(uid, pk.id);
      await onRefresh();
      onToast(`Verified passkey "${pk.label}".`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Passkey verification failed.';
      setPasskeyError(msg);
      onToast(msg, 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemovePasskey = async (id: string) => {
    setBusyKey(id);
    try {
      await removePasskey(uid, id);
      await onRefresh();
      onToast('Passkey removed.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not remove passkey.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddSession = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('session_add');
    try {
      await registerAdditionalSession(uid, deviceName, deviceBrowser, deviceLocation);
      setDeviceName('');
      setDeviceLocation('');
      setShowSessionForm(false);
      await onRefresh();
      onToast('Device session recorded.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not add device.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleTrust = async (id: string, next: boolean) => {
    setBusyKey(id);
    try {
      await toggleSessionTrust(uid, id, next);
      await onRefresh();
      onToast(next ? 'Device marked as trusted.' : 'Device trust removed.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Update failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRevokeSession = async (id: string) => {
    setBusyKey(id);
    try {
      await revokeSession(uid, id);
      await onRefresh();
      onToast('Device session revoked.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not revoke session.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRevokeAllOthers = async () => {
    setBusyKey('revoke_all');
    try {
      await Promise.all(otherSessions.map((s) => revokeSession(uid, s.id)));
      setConfirmSignOutOthers(false);
      await onRefresh();
      onToast('Signed out of all other devices.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not revoke sessions.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Security"
        description="Settings and recommendations to help you keep your unified myG Account secure across all madebyG services."
      />

      {/* Security Checkup Summary with M3 Progress Bar */}
      <section className="m3-card p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
            Security Checkup
          </h2>
          <span className="text-xs font-medium text-[#0052D4] dark:text-[#A8C7FA] tabular-nums">
            {completedCount} of {checklist.length} recommended actions complete
          </span>
        </div>

        <LinearMeter percent={(completedCount / checklist.length) * 100} label="Security recommendations completed" />

        <div className="divide-y divide-[#E6EAF0] dark:divide-white/[0.07]">
          {checklist.map((item) => (
            <div key={item.label} className="py-4 flex items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <CircleAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                <div>
                  <p className="text-sm font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">
                    {item.label}
                  </p>
                  <p className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] mt-0.5">
                    {item.note}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-medium shrink-0 ${
                  item.done
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {item.done ? 'Complete' : 'Recommended'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Sign-in Controls as M3 Expressive Segmented List */}
      <section className="space-y-2.5">
        <h2 className="px-2 text-sm font-medium text-[#444746] dark:text-[#B4BAC6]">
          How you sign in to myG
        </h2>
        <div className="m3-list-group">
          <SettingRow
            segmented
            title="Linked sign-in provider"
            meta={emailVerified ? 'Verified' : 'Unverified'}
            description={`Authenticated via (${privateInfo.email}). Password management is handled by your sign-in provider.`}
            control={
              <span className="text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6] whitespace-nowrap">
                Single Sign-On
              </span>
            }
          />
          <SettingRow
            segmented
            title="Two-step verification"
            meta={account.twoFactorEnabled ? 'On' : 'Off'}
            description="Add a second verification check whenever signing into sensitive madebyG services like mailbyG and billing."
            control={
              <ToggleSwitch
                label="Toggle two-step verification"
                checked={account.twoFactorEnabled}
                disabled={busyKey === '2fa'}
                onChange={handleToggle2FA}
              />
            }
          />
          <SettingRow
            segmented
            title="New sign-in alerts"
            meta={account.loginAlertsEnabled ? 'On' : 'Off'}
            description="Send a security notice when your myG account signs in from a new browser or device."
            control={
              <ToggleSwitch
                label="Toggle new sign-in alerts"
                checked={account.loginAlertsEnabled}
                disabled={busyKey === 'alerts'}
                onChange={handleToggleAlerts}
              />
            }
          />
          <SettingRow
            segmented
            title="Backup recovery codes"
            meta={
              account.recoveryCodesGeneratedAt
                ? `Last generated ${account.recoveryCodesGeneratedAt}`
                : 'Not generated'
            }
            description="One-time emergency codes in case you lose access to your primary verification device."
            control={
              <button
                type="button"
                disabled={busyKey === 'codes'}
                onClick={handleGenerateCodes}
                className="m3-btn-tonal"
              >
                {busyKey === 'codes' ? 'Generating...' : 'Generate codes'}
              </button>
            }
          />
        </div>
      </section>

      {backupCodes && (
        <section className="m3-card p-6 sm:p-8 ring-2 ring-[#0066FF]/35 dark:ring-[#7CACF8]/35">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E6EAF0] dark:border-white/[0.08]">
            <div>
              <h3 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                Save your recovery codes
              </h3>
              <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#B4BAC6]">
                These are displayed once in your browser and not stored in plaintext in the database.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyCodes}
                className="m3-btn-outlined min-h-[38px] px-4 py-1.5 text-xs"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
              <button
                type="button"
                onClick={handleDownloadCodes}
                className="m3-btn-filled min-h-[38px] px-4 py-1.5 text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {backupCodes.map((code) => (
              <div
                key={code}
                className="px-3 py-3 rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] font-mono text-sm text-center text-[#1F1F1F] dark:text-[#E3E7EF] tabular-nums"
              >
                {code}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Passkeys & Security Keys */}
      <section className="m3-card p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E6EAF0] dark:border-white/[0.08]">
          <div>
            <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
              Passkeys &amp; security keys
            </h2>
            <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#B4BAC6]">
              Register Touch ID, Face ID, Windows Hello, or a hardware key for your myG login.
            </p>
          </div>
          <button
            type="button"
            disabled={!webAuthnReady}
            onClick={handleTogglePasskeyForm}
            className="m3-btn-filled min-h-[42px] px-5 py-2 text-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add passkey
          </button>
        </div>

        {!webAuthnReady && (
          <p className="mt-4 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200">
            This browser does not support WebAuthn passkeys. Try Chrome, Safari, Edge, or Firefox over HTTPS.
          </p>
        )}

        {webAuthnReady && inIframe && (
          <p className="mt-4 px-4 py-3 rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] text-xs font-light text-[#444746] dark:text-[#B4BAC6]">
            Note: Embedded preview frames often restrict device biometric prompts. If your browser blocks the prompt, open myG directly in a standalone tab.
          </p>
        )}

        {passkeyError && (
          <div
            role="alert"
            className="mt-4 px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-xs leading-relaxed text-rose-800 dark:text-rose-200"
          >
            {passkeyError}
          </div>
        )}

        {showPasskeyForm && (
          <form
            onSubmit={handleAddPasskey}
            className="py-5 border-b border-[#E6EAF0] dark:border-white/[0.08] grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
          >
            <InputField
              id="passkeyLabel"
              label="Key label"
              placeholder="Mac Touch ID"
              maxLength={LIMITS.LABEL_MAX}
              required
              value={passkeyLabel}
              onChange={(e) => setPasskeyLabel(e.target.value)}
            />
            <SelectField
              id="passkeyType"
              label="Key type"
              value={passkeyType}
              onChange={(e) => {
                const nextType = e.target.value as PasskeyType;
                setPasskeyType(nextType);
                if (!passkeyLabel.trim() || passkeyLabel === suggestPasskeyLabel(passkeyType)) {
                  setPasskeyLabel(suggestPasskeyLabel(nextType));
                }
              }}
            >
              <option value="platform">Built-in device passkey</option>
              <option value="synced">Synced cloud passkey</option>
              <option value="security-key">Hardware security key</option>
            </SelectField>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busyKey === 'passkey' || !webAuthnReady}
                className="m3-btn-filled min-h-[48px] px-5 py-2 text-sm"
              >
                {busyKey === 'passkey' ? 'Waiting for device...' : 'Create passkey'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPasskeyForm(false);
                  setPasskeyError(null);
                }}
                className="m3-btn-outlined min-h-[48px] px-4 py-2"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {passkeys.length === 0 ? (
          <div className="py-8 text-center">
            <KeyRound className="w-6 h-6 mx-auto text-[#747775]" />
            <p className="mt-2.5 text-sm font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">
              No passkeys added yet
            </p>
            <p className="mt-1 text-sm font-light text-[#5F6368] dark:text-[#9AA0A6]">
              Create a real device passkey or hardware key with biometrics for fast verification.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E6EAF0] dark:divide-white/[0.07]">
            {passkeys.map((pk) => (
              <div key={pk.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF] truncate">
                      {pk.label}
                    </p>
                    {pk.credentialId && (
                      <span className="text-xs font-medium text-[#0052D4] dark:text-[#A8C7FA]">
                        WebAuthn active
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">
                    {pk.keyType === 'security-key'
                      ? 'Hardware key'
                      : pk.keyType === 'synced'
                        ? 'Synced passkey'
                        : 'Platform passkey'}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {pk.lastUsedLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {pk.credentialId && (
                    <button
                      type="button"
                      disabled={!webAuthnReady || busyKey === `verify_${pk.id}`}
                      onClick={() => void handleVerifyPasskey(pk)}
                      className="m3-btn-tonal min-h-[38px] px-4 py-1.5 text-xs"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {busyKey === `verify_${pk.id}` ? 'Verifying...' : 'Verify'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyKey === pk.id}
                    onClick={() => handleRemovePasskey(pk.id)}
                    aria-label={`Remove ${pk.label}`}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Devices & Sessions */}
      <section className="m3-card p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E6EAF0] dark:border-white/[0.08]">
          <div>
            <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
              Your devices
            </h2>
            <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#B4BAC6]">
              Review browsers and devices authorized with your myG login.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSessionForm((prev) => !prev)}
              className="m3-btn-tonal"
            >
              Add device
            </button>
            {otherSessions.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmSignOutOthers(true)}
                className="min-h-[40px] px-4 py-2 rounded-full active:rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer whitespace-nowrap transition-all"
              >
                Sign out others
              </button>
            )}
          </div>
        </div>

        {showSessionForm && (
          <form
            onSubmit={handleAddSession}
            className="py-5 border-b border-[#E6EAF0] dark:border-white/[0.08] grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
          >
            <InputField
              id="deviceName"
              label="Device name"
              placeholder="iPad Air"
              maxLength={LIMITS.LABEL_MAX}
              required
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
            />
            <InputField
              id="deviceBrowser"
              label="App or browser"
              maxLength={LIMITS.LABEL_MAX}
              value={deviceBrowser}
              onChange={(e) => setDeviceBrowser(e.target.value)}
            />
            <InputField
              id="deviceLocation"
              label="Location"
              placeholder="Portland, OR"
              maxLength={LIMITS.LABEL_MAX}
              value={deviceLocation}
              onChange={(e) => setDeviceLocation(e.target.value)}
            />
            <button
              type="submit"
              disabled={busyKey === 'session_add'}
              className="m3-btn-filled min-h-[48px] px-5 py-2 text-sm"
            >
              {busyKey === 'session_add' ? 'Saving...' : 'Save device'}
            </button>
          </form>
        )}

        <div className="divide-y divide-[#E6EAF0] dark:divide-white/[0.07]">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#EDF2FA] dark:bg-[#232C3F] text-[#444746] dark:text-[#D3E3FD] flex items-center justify-center shrink-0">
                  <Laptop className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                      {s.deviceName}
                    </p>
                    {s.isCurrent && (
                      <span className="text-xs font-medium text-[#0052D4] dark:text-[#A8C7FA]">
                        This session
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs font-light text-[#5F6368] dark:text-[#9AA0A6]">
                    {s.browser}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {s.location}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {s.lastActiveLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyKey === s.id}
                  onClick={() => handleToggleTrust(s.id, !s.trusted)}
                  className="m3-btn-outlined min-h-[34px] px-3.5 py-1 text-xs"
                >
                  {s.trusted ? 'Trusted' : 'Mark trusted'}
                </button>
                {!s.isCurrent && (
                  <button
                    type="button"
                    disabled={busyKey === s.id}
                    onClick={() => handleRevokeSession(s.id)}
                    className="min-h-[34px] px-3 py-1 rounded-full text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 cursor-pointer whitespace-nowrap"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <ConfirmDialog
        open={confirmSignOutOthers}
        title="Sign out of all other devices?"
        description="This removes every other saved device session from your myG account. Your current session will remain active."
        confirmLabel="Sign out others"
        destructive
        busy={busyKey === 'revoke_all'}
        onConfirm={handleRevokeAllOthers}
        onCancel={() => setConfirmSignOutOthers(false)}
      />
    </div>
  );
}
