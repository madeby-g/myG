import { useState } from 'react';
import { Download } from 'lucide-react';
import { AccountBundle, UserPrivateInfo } from '../../types/lulab';
import {
  deleteAllAccountData,
  updatePrivacyPreferences,
} from '../../lib/lulabService';
import {
  ConfirmDialog,
  SectionHeader,
  SettingRow,
  ToggleSwitch,
} from '../ui/Primitives';

interface PrivacyViewProps {
  uid: string;
  bundle: AccountBundle;
  onRefresh: () => Promise<void>;
  onDeleted: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

type PrivacyKey = keyof Pick<
  UserPrivateInfo,
  | 'searchHistorySync'
  | 'musicTasteSync'
  | 'crossServiceRecs'
  | 'analyticsSharing'
  | 'securityEmails'
  | 'productUpdates'
  | 'marketingEmails'
>;

export function PrivacyView({
  uid,
  bundle,
  onRefresh,
  onDeleted,
  onToast,
}: PrivacyViewProps) {
  const { privateInfo } = bundle;
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleTogglePref = async (key: PrivacyKey, next: boolean) => {
    setBusyKey(key);
    try {
      await updatePrivacyPreferences(uid, {
        searchHistorySync: privateInfo.searchHistorySync,
        musicTasteSync: privateInfo.musicTasteSync,
        crossServiceRecs: privateInfo.crossServiceRecs,
        analyticsSharing: privateInfo.analyticsSharing,
        securityEmails: privateInfo.securityEmails,
        productUpdates: privateInfo.productUpdates,
        marketingEmails: privateInfo.marketingEmails,
        [key]: next,
      });
      await onRefresh();
      onToast('Privacy preference saved.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Update failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: bundle.account,
      privateInfo: bundle.privateInfo,
      services: bundle.services,
      sessions: bundle.sessions,
      passkeys: bundle.passkeys,
      paymentMethods: bundle.paymentMethods,
      invoices: bundle.invoices,
      family: bundle.family,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `myg-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Account data export downloaded.');
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAllAccountData(uid, bundle);
      setConfirmDelete(false);
      await onDeleted();
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not delete data.', 'error');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Privacy & data"
        description="Decide what madebyG services sync, control your communication preferences, or download a complete copy of your data."
      />

      {/* Data Personalization */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-6 sm:px-8 py-2">
        <div className="pt-4 pb-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Data personalization
          </h2>
        </div>
        <SettingRow
          title="searchbyG history sync"
          description="Keep recent searches synced across devices signed into your myG account."
          control={
            <ToggleSwitch
              label="Search history sync"
              checked={privateInfo.searchHistorySync}
              disabled={busyKey === 'searchHistorySync'}
              onChange={(next) => handleTogglePref('searchHistorySync', next)}
            />
          }
        />
        <SettingRow
          title="tunesbyG taste profile"
          description="Use listening activity to personalize release shelves and radio queues."
          control={
            <ToggleSwitch
              label="Music taste profile"
              checked={privateInfo.musicTasteSync}
              disabled={busyKey === 'musicTasteSync'}
              onChange={(next) => handleTogglePref('musicTasteSync', next)}
            />
          }
        />
        <SettingRow
          title="Cross-service recommendations"
          description="Allow portalbyG and homebyG to suggest content based on your connected apps."
          control={
            <ToggleSwitch
              label="Cross-service recommendations"
              checked={privateInfo.crossServiceRecs}
              disabled={busyKey === 'crossServiceRecs'}
              onChange={(next) => handleTogglePref('crossServiceRecs', next)}
            />
          }
        />
        <SettingRow
          title="Diagnostic & usage analytics"
          description="Share anonymous performance diagnostics to improve madebyG services."
          control={
            <ToggleSwitch
              label="Diagnostic sharing"
              checked={privateInfo.analyticsSharing}
              disabled={busyKey === 'analyticsSharing'}
              onChange={(next) => handleTogglePref('analyticsSharing', next)}
            />
          }
        />
      </section>

      {/* Communication Preferences */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-6 sm:px-8 py-2">
        <div className="pt-4 pb-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Email preferences
          </h2>
        </div>
        <SettingRow
          title="Security & account notices"
          description="Important alerts about sign-ins, recovery updates, and billing receipts."
          control={
            <ToggleSwitch
              label="Security emails"
              checked={privateInfo.securityEmails}
              disabled={busyKey === 'securityEmails'}
              onChange={(next) => handleTogglePref('securityEmails', next)}
            />
          }
        />
        <SettingRow
          title="Product updates"
          description="Release notes for portalbyG, homebyG, searchbyG, tunesbyG, mailbyG, and createbyG."
          control={
            <ToggleSwitch
              label="Product update emails"
              checked={privateInfo.productUpdates}
              disabled={busyKey === 'productUpdates'}
              onChange={(next) => handleTogglePref('productUpdates', next)}
            />
          }
        />
        <SettingRow
          title="Promotions & offers"
          description="Occasional updates about myG plans and member perks."
          control={
            <ToggleSwitch
              label="Marketing emails"
              checked={privateInfo.marketingEmails}
              disabled={busyKey === 'marketingEmails'}
              onChange={(next) => handleTogglePref('marketingEmails', next)}
            />
          }
        />
      </section>

      {/* Data Export & Delete */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-6 sm:px-8 py-2">
        <SettingRow
          title="Download your myG data"
          description="Export a JSON archive of your profile, connected services, devices, billing records, and family list."
          control={
            <button
              type="button"
              onClick={handleExportData}
              className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export JSON
            </button>
          }
        />
        <SettingRow
          title="Delete myG account data"
          description="Permanently erase all preferences, connected service settings, sessions, and invoices stored in myG and sign out."
          control={
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer whitespace-nowrap"
            >
              Delete data
            </button>
          }
        />
      </section>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete all myG account data?"
        description="This action permanently deletes your profile settings, private contact record, connected service states, sessions, and billing records, then signs you out."
        confirmLabel="Delete permanently"
        destructive
        busy={deleting}
        onConfirm={handleDeleteAccount}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
