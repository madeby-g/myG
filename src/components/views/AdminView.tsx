import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  CreditCard,
  Music2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  AccessCard,
  ApprovalStatus,
  LIMITS,
  LegacyGNetAccount,
  SubscriptionPlanId,
  UserAccount,
  formatAccessCard,
} from '../../types/lulab';
import {
  createAccessCard,
  deleteAccessCard,
  listAccessCardsForAdmin,
  listAllLegacyAccountsForAdmin,
  listAllUsersForAdmin,
  revokeAccessCard,
  saveMusicAuthCredential,
  updateUserAdminControls,
} from '../../lib/lulabService';
import { AdminLegacyTab } from './AdminLegacyTab';
import {
  fetchNavidromeAdminStatus,
  NavidromeAdminStatus,
  NavidromeProvisionResult,
  provisionNavidromeUser,
} from '../../lib/navidromeClient';
import { InputField, SectionHeader, ToggleSwitch } from '../ui/Primitives';

interface AdminViewProps {
  adminUid: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
  onSelfUpdated: () => Promise<void>;
}

type AdminTab = 'requests' | 'users' | 'cards' | 'legacy';

export function AdminView({ adminUid, onToast, onSelfUpdated }: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('requests');
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [cards, setCards] = useState<AccessCard[]>([]);
  const [legacyAccounts, setLegacyAccounts] = useState<LegacyGNetAccount[]>([]);
  const [navStatus, setNavStatus] = useState<NavidromeAdminStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Create access card form
  const [cardLabel, setCardLabel] = useState('');
  const [cardGrantsPlus, setCardGrantsPlus] = useState(true);
  const [creatingCard, setCreatingCard] = useState(false);

  // One-time modal showing provisioned Navidrome credentials
  const [provisionedModal, setProvisionedModal] = useState<NavidromeProvisionResult | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [u, c, l] = await Promise.all([
        listAllUsersForAdmin(),
        listAccessCardsForAdmin(),
        listAllLegacyAccountsForAdmin(),
      ]);
      setUsers(u);
      setCards(c);
      setLegacyAccounts(l);
      void fetchNavidromeAdminStatus()
        .then((s) => setNavStatus(s))
        .catch(() => setNavStatus({ configured: false, url: null, reachable: false }));
    } catch (error) {
      onToast(
        error instanceof Error ? error.message : 'Could not load admin records.',
        'error',
      );
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const pendingUsers = useMemo(
    () => users.filter((u) => u.approvalStatus === 'pending'),
    [users],
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.accountEmail.toLowerCase().includes(q),
    );
  }, [users, searchQuery]);

  const handleUpdateUser = async (
    target: UserAccount,
    updates: {
      approvalStatus?: ApprovalStatus;
      plusGrantedByAdmin?: boolean;
      canSwitchToPlus?: boolean;
      subscriptionPlan?: SubscriptionPlanId;
    },
    successText: string,
    options?: { suppressToast?: boolean },
  ): Promise<boolean> => {
    setBusyId(target.ownerId);
    try {
      await updateUserAdminControls(target.ownerId, updates);
      await loadData();
      if (target.ownerId === adminUid) {
        await onSelfUpdated();
      }
      if (!options?.suppressToast) {
        onToast(successText);
      }
      return true;
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Update failed.', 'error');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleProvisionMusic = async (
    target: UserAccount,
    options?: { approvalPrefix?: string },
  ) => {
    setBusyId(`music_${target.ownerId}`);
    try {
      const result = await provisionNavidromeUser({
        username: target.handle,
        name: target.displayName,
        email: target.accountEmail,
      });
      const prefix = options?.approvalPrefix ? `${options.approvalPrefix} · ` : '';
      if (result.alreadyExists) {
        onToast(
          `${prefix}${result.username} already has a tunesbyG login on ${result.serverHost}.`,
        );
      } else {
        if (result.tempPassword) {
          await saveMusicAuthCredential(target.ownerId, {
            serverUrl: result.serverUrl || `https://${result.serverHost || 'music.lunalabmedia.dpdns.org'}`,
            serverHost: result.serverHost || 'music.lunalabmedia.dpdns.org',
            username: result.username,
            password: result.tempPassword,
            assignedLibrary: result.assignedLibrary || 'Music Library',
            source: 'provisioned',
          });
          if (target.ownerId === adminUid) {
            await onSelfUpdated();
          }
        }
        setProvisionedModal(result);
        onToast(
          `${prefix}Created ${result.username} (${result.assignedLibrary || 'Music Library'}) and saved auto-login to myG.`,
        );
      }
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'Could not create tunesbyG account.';
      onToast(
        options?.approvalPrefix
          ? `${options.approvalPrefix}, but Music auto-creation failed: ${detail}`
          : detail,
        'error',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveWithMusic = async (
    target: UserAccount,
    updates: {
      approvalStatus: ApprovalStatus;
      plusGrantedByAdmin?: boolean;
      canSwitchToPlus?: boolean;
      subscriptionPlan?: SubscriptionPlanId;
    },
    approvalLabel: string,
  ) => {
    const shouldProvision = Boolean(navStatus?.configured);
    const ok = await handleUpdateUser(target, updates, approvalLabel, {
      suppressToast: shouldProvision,
    });
    if (!ok) return;

    if (shouldProvision) {
      await handleProvisionMusic(target, { approvalPrefix: approvalLabel });
    } else {
      onToast(`${approvalLabel} (Configure music server secrets to auto-create Music logins.)`);
    }
  };

  const handleCreateCard = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingCard(true);
    try {
      const created = await createAccessCard(adminUid, cardLabel, cardGrantsPlus);
      setCardLabel('');
      await loadData();
      onToast(`Created access card ${formatAccessCard(created.cardNumber)}.`);
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not create card.', 'error');
    } finally {
      setCreatingCard(false);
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

  const handleRevokeCard = async (cardId: string) => {
    setBusyId(cardId);
    try {
      await revokeAccessCard(cardId);
      await loadData();
      onToast('Access card revoked.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not revoke card.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    setBusyId(cardId);
    try {
      await deleteAccessCard(cardId);
      await loadData();
      onToast('Access card deleted.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not delete card.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Admin console"
        description={`Owner-only controls for ${ADMIN_EMAIL}. Approve sign-up requests, control who can switch to plusbyG, issue access cards, and automate tunesbyG accounts.`}
        action={
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      {/* Navidrome Automation Status Strip */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Music2 className="w-4 h-4 mt-0.5 shrink-0 text-slate-500 dark:text-slate-400" />
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              tunesbyG account automation
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {navStatus === null
                ? 'Checking server secret configuration...'
                : navStatus.configured
                  ? navStatus.reachable
                    ? `Connected to ${navStatus.url} · New users get Music Library only (Cody's Music Library only for reynoldsc17@gmail.com).`
                    : navStatus.url
                      ? `Secrets set for ${navStatus.url}, but login check failed${navStatus.error ? ` (${navStatus.error})` : ''}. Verify URL and credentials in Settings → Secrets.`
                      : `Music server URL is invalid${navStatus.error ? ` (${navStatus.error})` : ''}. Update it in Settings → Secrets (for example, https://music.lunalabmedia.dpdns.org).`
                  : 'Configure your music server URL and admin credentials in Settings → Secrets to enable automated tunesbyG account creation.'}
            </p>
          </div>
        </div>
        <span
          className={`text-xs font-medium whitespace-nowrap shrink-0 ${
            navStatus?.configured && navStatus.reachable
              ? 'text-emerald-700 dark:text-emerald-400'
              : navStatus?.configured
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {navStatus?.configured && navStatus.reachable
            ? 'Ready'
            : navStatus?.configured
              ? 'Check credentials'
              : 'Secrets needed'}
        </span>
      </section>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
        {(
          [
            { id: 'requests', label: `Requests (${pendingUsers.length})` },
            { id: 'users', label: `Users & Plus (${users.length})` },
            { id: 'cards', label: `Access cards (${cards.length})` },
            { id: 'legacy', label: `Legacy GNet (${legacyAccounts.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              tab === item.id
                ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Pending Sign-Up Requests */}
      {tab === 'requests' && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Pending sign-up requests
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Accepting a request automatically creates a tunesbyG login and saves it for auto sign-in.
            </p>
          </div>

          {loading ? (
            <p className="px-6 py-8 text-sm text-slate-500 dark:text-slate-400">
              Loading requests...
            </p>
          ) : pendingUsers.length === 0 ? (
            <p className="px-6 py-10 text-sm text-slate-500 dark:text-slate-400 text-center">
              All caught up — no accounts are waiting for verification.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {pendingUsers.map((u) => (
                <div
                  key={u.ownerId}
                  className="px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {u.displayName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 truncate">
                      {u.accountEmail}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === u.ownerId || busyId === `music_${u.ownerId}`}
                      onClick={() =>
                        void handleApproveWithMusic(
                          u,
                          {
                            approvalStatus: 'approved',
                            plusGrantedByAdmin: false,
                            canSwitchToPlus: false,
                            subscriptionPlan: 'free',
                          },
                          `Approved ${u.displayName} (Core access)`,
                        )
                      }
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {busyId === `music_${u.ownerId}` ? 'Creating Music login...' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === u.ownerId || busyId === `music_${u.ownerId}`}
                      onClick={() =>
                        void handleApproveWithMusic(
                          u,
                          {
                            approvalStatus: 'approved',
                            plusGrantedByAdmin: true,
                            canSwitchToPlus: true,
                            subscriptionPlan: 'plus',
                          },
                          `Approved ${u.displayName} with Plus`,
                        )
                      }
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      Approve + Plus
                    </button>
                    <button
                      type="button"
                      disabled={busyId === u.ownerId}
                      onClick={() =>
                        handleUpdateUser(
                          u,
                          {
                            approvalStatus: 'rejected',
                            plusGrantedByAdmin: false,
                            canSwitchToPlus: false,
                          },
                          `Declined request from ${u.displayName}.`,
                        )
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Users, Plus Switch Permission, & Navidrome Provisioning */}
      {tab === 'users' && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              All accounts & permissions
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or email..."
                className="w-full min-h-[36px] pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-6 py-3">User</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Can switch to Plus</th>
                  <th className="px-4 py-3">plusbyG</th>
                  <th className="px-6 py-3 text-right">tunesbyG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredUsers.map((u) => (
                  <tr key={u.ownerId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {u.displayName}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {u.accountEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Verification status for ${u.displayName}`}
                        value={u.approvalStatus}
                        disabled={busyId === u.ownerId}
                        onChange={(e) => {
                          const nextStatus = e.target.value as ApprovalStatus;
                          if (nextStatus === 'approved' && u.approvalStatus !== 'approved') {
                            void handleApproveWithMusic(
                              u,
                              { approvalStatus: 'approved' },
                              `Approved ${u.displayName}`,
                            );
                          } else {
                            void handleUpdateUser(
                              u,
                              { approvalStatus: nextStatus },
                              `Updated verification status for ${u.displayName}.`,
                            );
                          }
                        }}
                        className="min-h-[34px] px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                      >
                        <option value="approved">Approved</option>
                        <option value="pending">Pending</option>
                        <option value="rejected">Declined</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="inline-flex items-center gap-2">
                        <ToggleSwitch
                          label={`Allow ${u.displayName} to switch to Plus`}
                          checked={u.canSwitchToPlus}
                          disabled={busyId === u.ownerId}
                          onChange={(next) =>
                            handleUpdateUser(
                              u,
                              { canSwitchToPlus: next },
                              next
                                ? `${u.displayName} can now switch to Plus.`
                                : `Locked Plus switching for ${u.displayName}.`,
                            )
                          }
                        />
                        <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {u.canSwitchToPlus ? 'Allowed' : 'Locked'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="inline-flex items-center gap-2">
                        <ToggleSwitch
                          label={`Grant plusbyG to ${u.displayName}`}
                          checked={u.plusGrantedByAdmin}
                          disabled={busyId === u.ownerId}
                          onChange={(next) =>
                            handleUpdateUser(
                              u,
                              {
                                plusGrantedByAdmin: next,
                                canSwitchToPlus: next ? true : u.canSwitchToPlus,
                                subscriptionPlan: next ? 'plus' : 'free',
                              },
                              next
                                ? `Granted plusbyG to ${u.displayName}.`
                                : `Revoked plusbyG from ${u.displayName}.`,
                            )
                          }
                        />
                        <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {u.plusGrantedByAdmin ? 'Unlocked' : 'Off'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === `music_${u.ownerId}` || !navStatus?.configured}
                        onClick={() => void handleProvisionMusic(u)}
                        className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Music2 className="w-3.5 h-3.5" />
                        {busyId === `music_${u.ownerId}` ? 'Adding...' : 'Add to Music'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 3: Visa-Style 16-Digit Access Cards */}
      {tab === 'cards' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCard}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-5"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Issue a myG Access Card
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Generates a single-use 16-digit card number (Visa-style format). Give it to someone you know so they can skip waiting for approval during sign-up.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-6">
                <InputField
                  id="newCardLabel"
                  label="Who is this card for?"
                  required
                  maxLength={LIMITS.LABEL_MAX}
                  placeholder="e.g., Sam's invite pass"
                  value={cardLabel}
                  onChange={(e) => setCardLabel(e.target.value)}
                />
              </div>
              <div className="md:col-span-3 flex items-center gap-3 min-h-[42px]">
                <ToggleSwitch
                  label="Unlock plusbyG with this card"
                  checked={cardGrantsPlus}
                  onChange={setCardGrantsPlus}
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  Includes Plus
                </span>
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={creatingCard}
                  className="w-full min-h-[42px] px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  {creatingCard ? 'Generating...' : 'Generate card'}
                </button>
              </div>
            </div>
          </form>

          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Issued access cards
              </h2>
            </div>

            {cards.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <CreditCard className="w-6 h-6 mx-auto text-slate-400" />
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400">
                  No access cards issued yet.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    className="px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="font-mono text-base font-medium tracking-wider text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatAccessCard(card.cardNumber)}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(formatAccessCard(card.cardNumber), 'card number')
                          }
                          aria-label={`Copy card ${card.label}`}
                          className="text-xs font-medium text-blue-700 dark:text-blue-400 inline-flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>{card.label}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{card.grantsPlus ? 'Unlocks plusbyG' : 'Core access only'}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span
                          className={
                            card.status === 'active'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : card.status === 'redeemed'
                                ? 'text-slate-600 dark:text-slate-300 font-medium'
                                : 'text-rose-700 dark:text-rose-400 font-medium'
                          }
                        >
                          {card.status === 'active'
                            ? 'Ready to use'
                            : card.status === 'redeemed'
                              ? `Used by ${card.redeemedByEmail || 'member'} (${card.redeemedAtLabel})`
                              : 'Revoked'}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {card.status === 'active' && (
                        <button
                          type="button"
                          disabled={busyId === card.id}
                          onClick={() => handleRevokeCard(card.id)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Revoke
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === card.id}
                        onClick={() => handleDeleteCard(card.id)}
                        aria-label={`Delete card ${card.label}`}
                        className="p-2 text-rose-700 dark:text-rose-400 hover:opacity-80 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 4: Legacy GNet Management */}
      {tab === 'legacy' && (
        <AdminLegacyTab
          adminUid={adminUid}
          users={users}
          legacyAccounts={legacyAccounts}
          loading={loading}
          onRefresh={loadData}
          onToast={onToast}
        />
      )}

      {/* One-time modal showing newly provisioned Navidrome login details */}
      {provisionedModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  tunesbyG account created
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Saved privately in this user&apos;s myG account so tunesbyG can sign them in automatically.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setProvisionedModal(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Server</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {provisionedModal.serverHost}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Username</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {provisionedModal.username}
                </span>
              </div>
              {provisionedModal.assignedLibrary && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Library</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {provisionedModal.assignedLibrary}
                  </span>
                </div>
              )}
              {provisionedModal.tempPassword && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Temp password</span>
                  <span className="font-mono font-medium text-blue-700 dark:text-blue-400">
                    {provisionedModal.tempPassword}
                  </span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              {provisionedModal.tempPassword && (
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      `Server: ${provisionedModal.serverHost}\nUsername: ${provisionedModal.username}\nPassword: ${provisionedModal.tempPassword}`,
                      'Music login details',
                    )
                  }
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy login
                </button>
              )}
              <button
                type="button"
                onClick={() => setProvisionedModal(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
