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
            className="m3-btn-outlined shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      {/* Navidrome Automation Status Strip */}
      <section className="m3-card-compact px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-full bg-[#D3E3FD] dark:bg-[#0044B8] text-[#001D4F] dark:text-[#D3E3FD] flex items-center justify-center shrink-0">
            <Music2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
              tunesbyG account automation
            </p>
            <p className="mt-0.5 text-xs font-light text-[#444746] dark:text-[#9BA5B8] leading-relaxed">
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
                : 'text-[#444746] dark:text-[#9BA5B8]'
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
      <div className="m3-segmented flex-wrap">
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
            className="m3-segmented-item tabular-nums"
            data-active={tab === item.id ? 'true' : 'false'}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Pending Sign-Up Requests */}
      {tab === 'requests' && (
        <section className="space-y-3">
          <div className="px-1">
            <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
              Pending sign-up requests
            </h2>
            <p className="mt-0.5 text-xs font-light text-[#444746] dark:text-[#9BA5B8]">
              Accepting a request automatically creates a tunesbyG login and saves it for auto sign-in.
            </p>
          </div>

          {loading ? (
            <div className="m3-card-compact px-6 py-8">
              <p className="text-sm font-light text-[#444746] dark:text-[#9BA5B8]">
                Loading requests...
              </p>
            </div>
          ) : pendingUsers.length === 0 ? (
            <div className="m3-card-compact px-6 py-10 text-center">
              <p className="text-sm font-light text-[#444746] dark:text-[#9BA5B8]">
                All caught up — no accounts are waiting for verification.
              </p>
            </div>
          ) : (
            <div className="m3-list-group">
              {pendingUsers.map((u) => (
                <div
                  key={u.ownerId}
                  className="m3-list-item px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF] truncate">
                      {u.displayName}
                    </p>
                    <p className="mt-0.5 text-xs font-light text-[#444746] dark:text-[#9BA5B8] truncate">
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
                      className="m3-btn-tonal min-h-[38px] px-4 py-1.5"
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
                      className="m3-btn-filled min-h-[38px] px-4 py-1.5"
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
                      className="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50 transition-all duration-150 ease-[cubic-bezier(0.34,1.4,0.64,1)] active:rounded-xl"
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
        <section className="m3-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6EAF0] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
              All accounts &amp; permissions
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#444746] dark:text-[#9BA5B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or email..."
                className="w-full min-h-[38px] pl-9 pr-4 py-1.5 text-xs rounded-full bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] placeholder:text-[#747775] focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#4D9AFF]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E6EAF0] dark:border-white/[0.08] text-xs font-medium text-[#444746] dark:text-[#9BA5B8]">
                  <th className="px-6 py-3">User</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Can switch to Plus</th>
                  <th className="px-4 py-3">plusbyG</th>
                  <th className="px-6 py-3 text-right">tunesbyG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0] dark:divide-white/[0.06] text-xs">
                {filteredUsers.map((u) => (
                  <tr key={u.ownerId} className="hover:bg-[#F0F4F9]/75 dark:hover:bg-[#232C3F]/45 transition-colors">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                        {u.displayName}
                      </p>
                      <p className="font-light text-[#444746] dark:text-[#9BA5B8] mt-0.5">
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
                        className="min-h-[34px] px-3 py-1 text-xs rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#4D9AFF]"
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
                        <span className="font-light text-[#444746] dark:text-[#9BA5B8] whitespace-nowrap">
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
                        <span className="font-light text-[#444746] dark:text-[#9BA5B8] whitespace-nowrap">
                          {u.plusGrantedByAdmin ? 'Unlocked' : 'Off'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === `music_${u.ownerId}` || !navStatus?.configured}
                        onClick={() => void handleProvisionMusic(u)}
                        className="m3-btn-tonal min-h-[34px] px-3.5 py-1"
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
            className="m3-card p-6 sm:p-8 space-y-5"
          >
            <div>
              <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                Issue a myG Access Card
              </h2>
              <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#9BA5B8]">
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
              <div className="md:col-span-3 flex items-center gap-3 min-h-[44px]">
                <ToggleSwitch
                  label="Unlock plusbyG with this card"
                  checked={cardGrantsPlus}
                  onChange={setCardGrantsPlus}
                />
                <span className="text-xs font-medium text-[#1F1F1F] dark:text-[#E3E7EF] whitespace-nowrap">
                  Includes Plus
                </span>
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={creatingCard}
                  className="m3-btn-filled w-full min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  {creatingCard ? 'Generating...' : 'Generate card'}
                </button>
              </div>
            </div>
          </form>

          <section className="space-y-3">
            <h2 className="px-1 text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
              Issued access cards
            </h2>

            {cards.length === 0 ? (
              <div className="m3-card-compact px-6 py-10 text-center">
                <div className="w-11 h-11 rounded-full mx-auto bg-[#D3E3FD] dark:bg-[#0044B8] text-[#001D4F] dark:text-[#D3E3FD] flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
                <p className="mt-3 text-sm font-light text-[#444746] dark:text-[#9BA5B8]">
                  No access cards issued yet.
                </p>
              </div>
            ) : (
              <div className="m3-list-group">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    className="m3-list-item px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="font-mono text-base font-medium tracking-wider text-[#1F1F1F] dark:text-[#E3E7EF] tabular-nums">
                          {formatAccessCard(card.cardNumber)}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(formatAccessCard(card.cardNumber), 'card number')
                          }
                          aria-label={`Copy card ${card.label}`}
                          className="text-xs font-medium text-[#0066FF] dark:text-[#4D9AFF] inline-flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </button>
                      </div>
                      <p className="mt-1 text-xs font-light text-[#444746] dark:text-[#9BA5B8]">
                        <span>{card.label}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{card.grantsPlus ? 'Unlocks plusbyG' : 'Core access only'}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span
                          className={
                            card.status === 'active'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : card.status === 'redeemed'
                                ? 'text-[#1F1F1F] dark:text-[#E3E7EF] font-medium'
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
                          className="m3-btn-outlined min-h-[36px] px-3.5 py-1.5"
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
                        className="w-9 h-9 rounded-full inline-flex items-center justify-center text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md m3-card m3-spring-enter p-6 sm:p-7 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                  tunesbyG account created
                </h3>
                <p className="mt-1 text-xs font-light text-[#444746] dark:text-[#9BA5B8]">
                  Saved privately in this user&apos;s myG account so tunesbyG can sign them in automatically.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setProvisionedModal(null)}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#444746] dark:text-[#9BA5B8] hover:text-[#1F1F1F] dark:hover:text-[#E3E7EF] hover:bg-[#E9EEF6] dark:hover:bg-[#232C3F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm m3-tonal-panel p-4">
              <div className="flex justify-between gap-4">
                <span className="font-light text-[#444746] dark:text-[#9BA5B8]">Server</span>
                <span className="font-mono text-[#1F1F1F] dark:text-[#E3E7EF]">
                  {provisionedModal.serverHost}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="font-light text-[#444746] dark:text-[#9BA5B8]">Username</span>
                <span className="font-mono text-[#1F1F1F] dark:text-[#E3E7EF]">
                  {provisionedModal.username}
                </span>
              </div>
              {provisionedModal.assignedLibrary && (
                <div className="flex justify-between gap-4">
                  <span className="font-light text-[#444746] dark:text-[#9BA5B8]">Library</span>
                  <span className="font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                    {provisionedModal.assignedLibrary}
                  </span>
                </div>
              )}
              {provisionedModal.tempPassword && (
                <div className="flex justify-between gap-4">
                  <span className="font-light text-[#444746] dark:text-[#9BA5B8]">Temp password</span>
                  <span className="font-mono font-medium text-[#0066FF] dark:text-[#4D9AFF]">
                    {provisionedModal.tempPassword}
                  </span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2.5">
              {provisionedModal.tempPassword && (
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      `Server: ${provisionedModal.serverHost}\nUsername: ${provisionedModal.username}\nPassword: ${provisionedModal.tempPassword}`,
                      'Music login details',
                    )
                  }
                  className="m3-btn-outlined"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy login
                </button>
              )}
              <button
                type="button"
                onClick={() => setProvisionedModal(null)}
                className="m3-btn-filled"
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
