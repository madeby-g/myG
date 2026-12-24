import { FormEvent, useMemo, useState } from 'react';
import { ArrowRightLeft, Copy, Eye, EyeOff, KeyRound, Link2, Plus, Search, Trash2, X } from 'lucide-react';
import {
  GPASS_TIER_CATALOG,
  GPassTierId,
  LEGACY_GNET_SERVICES,
  LEGACY_PLAN_CATALOG,
  LIMITS,
  LegacyAuthCredential,
  LegacyGNetAccount,
  LegacyMigrationStatus,
  LegacyPlanId,
  UserAccount,
  getGPassTierLabel,
  getLegacyPlanLabel,
} from '../../types/lulab';
import {
  createLegacyAccountForAdmin,
  deleteLegacyAccountForAdmin,
  deleteLegacyAuthCredential,
  getLegacyAuthCredential,
  saveLegacyAuthCredential,
  transferLegacyAccountToUser,
  updateLegacyAccountForAdmin,
} from '../../lib/lulabService';
import { InputField, SelectField } from '../ui/Primitives';

interface AdminLegacyTabProps {
  adminUid: string;
  users: UserAccount[];
  legacyAccounts: LegacyGNetAccount[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export function AdminLegacyTab({
  adminUid,
  users,
  legacyAccounts,
  loading,
  onRefresh,
  onToast,
}: AdminLegacyTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LegacyMigrationStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add legacy GNet account form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [gnetHandle, setGnetHandle] = useState('');
  const [legacyPlan, setLegacyPlan] = useState<LegacyPlanId>('gnet-gpremium');
  const [gpassTier, setGpassTier] = useState<GPassTierId>('none');
  const [oldDomain, setOldDomain] = useState('');
  const [legacyPassword, setLegacyPassword] = useState('');
  const [selectedServices, setSelectedServices] = useState<string[]>(['GNet Portal']);
  const [customService, setCustomService] = useState('');
  const [migrationStatus, setMigrationStatus] =
    useState<LegacyMigrationStatus>('needs-update');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline custom service adder per record
  const [serviceDraftById, setServiceDraftById] = useState<Record<string, string>>({});

  // On-demand old-domain password panel
  const [openCredId, setOpenCredId] = useState<string | null>(null);
  const [credLoadingId, setCredLoadingId] = useState<string | null>(null);
  const [credDataById, setCredDataById] = useState<Record<string, LegacyAuthCredential | null>>({});
  const [credDomainDraft, setCredDomainDraft] = useState('');
  const [credPasswordDraft, setCredPasswordDraft] = useState('');
  const [showCredPassword, setShowCredPassword] = useState(false);

  const usersByEmail = useMemo(() => {
    const map = new Map<string, UserAccount>();
    for (const u of users) {
      if (u.accountEmail) map.set(u.accountEmail.toLowerCase(), u);
    }
    return map;
  }, [users]);

  const usersByUid = useMemo(() => {
    const map = new Map<string, UserAccount>();
    for (const u of users) {
      map.set(u.ownerId, u);
    }
    return map;
  }, [users]);

  const transferablePairs = useMemo(() => {
    const pairs: Array<{ record: LegacyGNetAccount; targetUser: UserAccount }> = [];
    for (const record of legacyAccounts) {
      if (record.migrationStatus === 'migrated') continue;
      const targetUser =
        (record.linkedUid ? usersByUid.get(record.linkedUid) : undefined) ||
        usersByEmail.get(record.email.toLowerCase());
      if (targetUser) {
        pairs.push({ record, targetUser });
      }
    }
    return pairs;
  }, [legacyAccounts, usersByEmail, usersByUid]);

  const [transferringAll, setTransferringAll] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return legacyAccounts.filter((item) => {
      if (statusFilter !== 'all' && item.migrationStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.gnetHandle.toLowerCase().includes(q) ||
        item.services.some((s) => s.toLowerCase().includes(q)) ||
        getLegacyPlanLabel(item.legacyPlan).toLowerCase().includes(q) ||
        getGPassTierLabel(item.gpassTier).toLowerCase().includes(q)
      );
    });
  }, [legacyAccounts, searchQuery, statusFilter]);

  const toggleNewService = (svc: string) => {
    setSelectedServices((prev) =>
      prev.includes(svc)
        ? prev.filter((item) => item !== svc)
        : prev.length < LIMITS.LEGACY_SERVICES_MAX
          ? [...prev, svc]
          : prev,
    );
  };

  const handleAddCustomServiceToForm = () => {
    const clean = customService.trim().slice(0, LIMITS.LEGACY_SERVICE_MAX);
    if (!clean) return;
    if (!selectedServices.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSelectedServices((prev) => [...prev, clean].slice(0, LIMITS.LEGACY_SERVICES_MAX));
    }
    setCustomService('');
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const matched = usersByEmail.get(email.trim().toLowerCase());
      await createLegacyAccountForAdmin(adminUid, {
        email,
        name,
        gnetHandle,
        legacyPlan,
        gpassTier,
        services: selectedServices,
        migrationStatus,
        notes,
        linkedUid: matched?.ownerId || '',
        oldDomain,
        legacyPassword,
      });
      setName('');
      setEmail('');
      setGnetHandle('');
      setOldDomain('');
      setLegacyPassword('');
      setGpassTier('none');
      setNotes('');
      setSelectedServices(['GNet Portal']);
      setCustomService('');
      await onRefresh();
      onToast(
        matched
          ? `Added legacy GNet account and linked it to ${matched.displayName}.`
          : 'Added legacy GNet account to the database.',
      );
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not add legacy account.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async (
    record: LegacyGNetAccount,
    updates: Partial<
      Pick<
        LegacyGNetAccount,
        'legacyPlan' | 'gpassTier' | 'services' | 'migrationStatus' | 'linkedUid' | 'notes'
      >
    >,
    successText: string,
  ) => {
    setBusyId(record.id);
    try {
      await updateLegacyAccountForAdmin(record.id, updates);
      await onRefresh();
      onToast(successText);
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not update legacy record.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (record: LegacyGNetAccount) => {
    setBusyId(record.id);
    try {
      await deleteLegacyAccountForAdmin(record.id);
      if (openCredId === record.id) setOpenCredId(null);
      await onRefresh();
      onToast(`Removed legacy record for ${record.name}.`);
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not remove legacy record.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleTransferSingle = async (record: LegacyGNetAccount, targetUser: UserAccount) => {
    setBusyId(record.id);
    try {
      const result = await transferLegacyAccountToUser(record, targetUser);
      await onRefresh();
      onToast(
        `Transferred ${record.name} to ${targetUser.displayName} (${result.subscriptionPlan.toUpperCase()}).`,
      );
    } catch (error) {
      onToast(
        error instanceof Error ? error.message : 'Could not transfer account and membership.',
        'error',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleTransferAll = async () => {
    if (transferablePairs.length === 0) return;
    setTransferringAll(true);
    let succeeded = 0;
    let failed = 0;
    try {
      for (const { record, targetUser } of transferablePairs) {
        try {
          await transferLegacyAccountToUser(record, targetUser);
          succeeded += 1;
        } catch {
          failed += 1;
        }
      }
      await onRefresh();
      if (failed === 0) {
        onToast(
          `Transferred ${succeeded} matching account${succeeded === 1 ? '' : 's'} and membership${succeeded === 1 ? '' : 's'} to myG.`,
        );
      } else {
        onToast(`Transferred ${succeeded}, failed ${failed}. Check individual records.`, 'error');
      }
    } finally {
      setTransferringAll(false);
    }
  };

  const handleToggleCredentials = async (record: LegacyGNetAccount) => {
    if (openCredId === record.id) {
      setOpenCredId(null);
      setShowCredPassword(false);
      return;
    }
    setOpenCredId(record.id);
    setShowCredPassword(false);
    setCredLoadingId(record.id);
    try {
      const cred = await getLegacyAuthCredential(record.id);
      setCredDataById((prev) => ({ ...prev, [record.id]: cred }));
      setCredDomainDraft(cred?.oldDomain || '');
      setCredPasswordDraft(cred?.legacyPassword || '');
    } catch (error) {
      onToast(
        error instanceof Error ? error.message : 'Could not load old-domain login.',
        'error',
      );
    } finally {
      setCredLoadingId(null);
    }
  };

  const handleSaveCredentials = async (record: LegacyGNetAccount) => {
    setBusyId(`cred_${record.id}`);
    try {
      const saved = await saveLegacyAuthCredential(record.id, {
        email: record.email,
        oldDomain: credDomainDraft,
        legacyPassword: credPasswordDraft,
      });
      setCredDataById((prev) => ({ ...prev, [record.id]: saved }));
      onToast(`Saved old-domain login for ${record.name}.`);
    } catch (error) {
      onToast(
        error instanceof Error ? error.message : 'Could not save old-domain login.',
        'error',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCredentials = async (record: LegacyGNetAccount) => {
    setBusyId(`cred_${record.id}`);
    try {
      await deleteLegacyAuthCredential(record.id);
      setCredDataById((prev) => ({ ...prev, [record.id]: null }));
      setCredDomainDraft('');
      setCredPasswordDraft('');
      setShowCredPassword(false);
      onToast(`Removed stored old-domain password for ${record.name}.`);
    } catch (error) {
      onToast(
        error instanceof Error ? error.message : 'Could not remove old-domain password.',
        'error',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onToast(`Copied ${label}.`);
    } catch {
      onToast('Copy failed — select manually.', 'error');
    }
  };

  const handleAddServiceToRecord = async (record: LegacyGNetAccount) => {
    const raw = (serviceDraftById[record.id] || '').trim().slice(0, LIMITS.LEGACY_SERVICE_MAX);
    if (!raw) return;
    if (record.services.some((s) => s.toLowerCase() === raw.toLowerCase())) {
      setServiceDraftById((prev) => ({ ...prev, [record.id]: '' }));
      return;
    }
    const next = [...record.services, raw].slice(0, LIMITS.LEGACY_SERVICES_MAX);
    setServiceDraftById((prev) => ({ ...prev, [record.id]: '' }));
    await handleUpdate(record, { services: next }, `Added ${raw} to ${record.name}.`);
  };

  return (
    <div className="space-y-6">
      {/* Plan Reference Summary */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {LEGACY_PLAN_CATALOG.filter((p) => p.id !== 'none').map((plan) => (
          <div
            key={plan.id}
            className="m3-card-compact p-5"
          >
            <p className="text-xs font-medium text-[#0052D4] dark:text-[#A8C7FA]">
              {plan.umbrella}
            </p>
            <h3 className="mt-1 text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
              {plan.name}
            </h3>
            <p className="mt-1.5 text-xs font-light text-[#444746] dark:text-[#9BA5B8] leading-relaxed">
              {plan.description}
            </p>
            <p className="mt-3 text-xs font-light text-[#444746] dark:text-[#9BA5B8]">
              Recommended: <span className="font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">{plan.recommendedTarget}</span>
            </p>
          </div>
        ))}
      </section>

      {/* GPass Discount Tiers Reference */}
      <section className="m3-card p-6">
        <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
          GPass discount tiers
        </p>
        <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {GPASS_TIER_CATALOG.filter((t) => t.id !== 'none').map((tier) => (
            <div
              key={tier.id}
              className="m3-tonal-panel px-4 py-3"
            >
              <p className="font-medium text-[#1F1F1F] dark:text-[#E3E7EF] tabular-nums">
                {tier.name}
              </p>
              <p className="mt-0.5 font-light text-[#444746] dark:text-[#9BA5B8]">{tier.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Add Old GNet Account Form */}
      <form
        onSubmit={handleCreate}
        className="m3-card p-6 sm:p-8 space-y-5"
      >
        <div>
          <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
            Add legacy GNet account
          </h2>
          <p className="mt-1 text-sm font-light text-[#444746] dark:text-[#9BA5B8]">
            Record old GNet accounts, GPass GPremium tiers, GLabs access, and old-domain passwords (stored in isolated private records) so legacy accounts can migrate to myG.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <InputField
            id="legacyName"
            label="Full name / label"
            required
            maxLength={LIMITS.LABEL_MAX}
            placeholder="Alex Rivera"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <InputField
            id="legacyEmail"
            label="Account email"
            type="email"
            required
            maxLength={LIMITS.EMAIL_MAX}
            placeholder="alex@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <InputField
            id="legacyHandle"
            label="Old GNet handle (optional)"
            maxLength={LIMITS.LEGACY_HANDLE_MAX}
            placeholder="alex_gnet"
            value={gnetHandle}
            onChange={(e) => setGnetHandle(e.target.value)}
          />
          <SelectField
            id="legacyPlan"
            label="Legacy plan"
            value={legacyPlan}
            onChange={(e) => {
              const nextPlan = e.target.value as LegacyPlanId;
              setLegacyPlan(nextPlan);
              if (nextPlan === 'gpass-gpremium' && gpassTier === 'none') {
                setGpassTier('tier1');
              }
            }}
          >
            {LEGACY_PLAN_CATALOG.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SelectField
            id="legacyGpassTier"
            label="GPass discount tier"
            value={gpassTier}
            onChange={(e) => setGpassTier(e.target.value as GPassTierId)}
          >
            {GPASS_TIER_CATALOG.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </SelectField>
          <InputField
            id="legacyOldDomain"
            label="Old domain (optional)"
            maxLength={LIMITS.LEGACY_DOMAIN_MAX}
            placeholder="gnet.madebyg.net"
            value={oldDomain}
            onChange={(e) => setOldDomain(e.target.value)}
          />
          <InputField
            id="legacyPassword"
            label="Old account password (optional)"
            type="password"
            maxLength={LIMITS.LEGACY_PASSWORD_MAX}
            placeholder="Stored privately for migration"
            value={legacyPassword}
            onChange={(e) => setLegacyPassword(e.target.value)}
          />
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
            Active legacy GNet services
          </p>
          <div className="flex flex-wrap gap-2">
            {LEGACY_GNET_SERVICES.map((svc) => {
              const active = selectedServices.includes(svc);
              return (
                <button
                  key={svc}
                  type="button"
                  onClick={() => toggleNewService(svc)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.34,1.4,0.64,1)] active:rounded-xl cursor-pointer ${
                    active
                      ? 'bg-[#D3E3FD] dark:bg-[#0044B8] text-[#001D4F] dark:text-[#D3E3FD]'
                      : 'bg-[#EDF2FA] dark:bg-[#232C3F] text-[#444746] dark:text-[#9BA5B8] hover:bg-[#E1E9F7] dark:hover:bg-[#2C374F]'
                  }`}
                >
                  {svc}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2 max-w-sm pt-1">
            <input
              type="text"
              maxLength={LIMITS.LEGACY_SERVICE_MAX}
              placeholder="Add another GNet service..."
              value={customService}
              onChange={(e) => setCustomService(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomServiceToForm();
                }
              }}
              className="flex-1 min-h-[38px] px-3.5 py-1.5 text-xs rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] placeholder:text-[#747775] focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#4D9AFF]"
            />
            <button
              type="button"
              onClick={handleAddCustomServiceToForm}
              className="m3-btn-tonal min-h-[38px] px-3.5 py-1.5"
            >
              Add service
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3">
            <SelectField
              id="legacyStatus"
              label="Migration status"
              value={migrationStatus}
              onChange={(e) => setMigrationStatus(e.target.value as LegacyMigrationStatus)}
            >
              <option value="needs-update">Needs update</option>
              <option value="invited">Invited to myG</option>
              <option value="migrated">Migrated</option>
            </SelectField>
          </div>
          <div className="md:col-span-6">
            <InputField
              id="legacyNotes"
              label="Migration note (optional)"
              maxLength={LIMITS.LEGACY_NOTES_MAX}
              placeholder="e.g., grandfathered GLabs tester · legacy billing carried over"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={creating}
              className="m3-btn-filled w-full min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              {creating ? 'Saving...' : 'Add GNet account'}
            </button>
          </div>
        </div>
      </form>

      {/* Legacy GNet Accounts Directory */}
      <section className="space-y-3">
        <div className="px-1 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-base font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
            Legacy GNet accounts ({filtered.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {transferablePairs.length > 0 && (
              <button
                type="button"
                disabled={transferringAll}
                onClick={() => void handleTransferAll()}
                className="m3-btn-filled min-h-[36px] px-3.5 py-1.5"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                {transferringAll
                  ? 'Transferring...'
                  : `Transfer all matching (${transferablePairs.length})`}
              </button>
            )}
            <select
              aria-label="Filter by migration status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | LegacyMigrationStatus)
              }
              className="min-h-[36px] px-3 py-1 text-xs rounded-full bg-white dark:bg-[#1B2333] border border-[#E6EAF0] dark:border-white/[0.08] text-[#1F1F1F] dark:text-[#E3E7EF] focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#4D9AFF]"
            >
              <option value="all">All statuses</option>
              <option value="needs-update">Needs update</option>
              <option value="invited">Invited</option>
              <option value="migrated">Migrated</option>
            </select>
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#444746] dark:text-[#9BA5B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search GNet account..."
                className="w-full min-h-[36px] pl-9 pr-4 py-1.5 text-xs rounded-full bg-white dark:bg-[#1B2333] border border-[#E6EAF0] dark:border-white/[0.08] text-[#1F1F1F] dark:text-[#E3E7EF] placeholder:text-[#747775] focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#4D9AFF]"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="m3-card-compact px-6 py-8">
            <p className="text-sm font-light text-[#444746] dark:text-[#9BA5B8]">
              Loading legacy GNet records...
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="m3-card-compact px-6 py-10 text-center">
            <p className="text-sm font-light text-[#444746] dark:text-[#9BA5B8]">
              No legacy GNet accounts recorded yet.
            </p>
          </div>
        ) : (
          <div className="m3-list-group">
            {filtered.map((record) => {
              const matchedUser =
                (record.linkedUid ? usersByUid.get(record.linkedUid) : undefined) ||
                usersByEmail.get(record.email.toLowerCase());
              const canTransfer = Boolean(matchedUser && record.migrationStatus !== 'migrated');
              const canLinkMatch = Boolean(matchedUser && !record.linkedUid);
              const planMeta = LEGACY_PLAN_CATALOG.find((p) => p.id === record.legacyPlan);
              const isCredOpen = openCredId === record.id;
              const existingCred = credDataById[record.id];
              return (
                <div key={record.id} className="m3-list-item px-6 py-5 space-y-3">
                  <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                        {record.name}
                        {record.gnetHandle && (
                          <span className="ml-2 font-mono text-xs font-normal text-[#444746] dark:text-[#9BA5B8]">
                            @{record.gnetHandle}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs font-light text-[#444746] dark:text-[#9BA5B8]">
                        {record.email}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>
                          {record.linkedUid ? 'Linked to myG account' : 'Not linked yet'}
                        </span>
                        {planMeta && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>Recommended: {planMeta.recommendedTarget}</span>
                          </>
                        )}
                      </p>
                      {record.notes && (
                        <p className="mt-1 text-xs font-light text-[#444746] dark:text-[#9BA5B8]">
                          {record.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canTransfer && matchedUser && (
                        <button
                          type="button"
                          disabled={busyId === record.id || transferringAll}
                          onClick={() => void handleTransferSingle(record, matchedUser)}
                          className="m3-btn-filled min-h-[34px] px-3.5 py-1"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          Transfer plan
                        </button>
                      )}
                      {canLinkMatch && matchedUser && (
                        <button
                          type="button"
                          disabled={busyId === record.id}
                          onClick={() =>
                            void handleUpdate(
                              record,
                              { linkedUid: matchedUser.ownerId },
                              `Linked ${record.name} to ${matchedUser.displayName}'s myG account.`,
                            )
                          }
                          className="m3-btn-tonal min-h-[34px] px-3.5 py-1"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          Link only
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleToggleCredentials(record)}
                        className="m3-btn-outlined min-h-[34px] px-3.5 py-1"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {isCredOpen ? 'Hide login' : 'Old login'}
                      </button>
                      <select
                        aria-label={`Legacy plan for ${record.name}`}
                        value={record.legacyPlan}
                        disabled={busyId === record.id}
                        onChange={(e) =>
                          void handleUpdate(
                            record,
                            { legacyPlan: e.target.value as LegacyPlanId },
                            `Updated legacy plan for ${record.name}.`,
                          )
                        }
                        className="min-h-[34px] px-3 py-1 text-xs rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#4D9AFF]"
                      >
                        {LEGACY_PLAN_CATALOG.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={`GPass tier for ${record.name}`}
                        value={record.gpassTier || 'none'}
                        disabled={busyId === record.id}
                        onChange={(e) =>
                          void handleUpdate(
                            record,
                            { gpassTier: e.target.value as GPassTierId },
                            `Updated GPass tier for ${record.name}.`,
                          )
                        }
                        className="min-h-[34px] px-3 py-1 text-xs rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#4D9AFF]"
                      >
                        {GPASS_TIER_CATALOG.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={`Migration status for ${record.name}`}
                        value={record.migrationStatus}
                        disabled={busyId === record.id}
                        onChange={(e) =>
                          void handleUpdate(
                            record,
                            { migrationStatus: e.target.value as LegacyMigrationStatus },
                            `Updated migration status for ${record.name}.`,
                          )
                        }
                        className="min-h-[34px] px-3 py-1 text-xs rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] border border-transparent text-[#1F1F1F] dark:text-[#E3E7EF] focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#4D9AFF]"
                      >
                        <option value="needs-update">Needs update</option>
                        <option value="invited">Invited</option>
                        <option value="migrated">Migrated</option>
                      </select>
                      <button
                        type="button"
                        disabled={busyId === record.id}
                        onClick={() => void handleDelete(record)}
                        aria-label={`Delete legacy record for ${record.name}`}
                        className="w-9 h-9 rounded-full inline-flex items-center justify-center text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* On-demand isolated old-domain credentials editor */}
                  {isCredOpen && (
                    <div className="m3-tonal-panel p-4 space-y-3">
                      <p className="text-xs font-medium text-[#1F1F1F] dark:text-[#E3E7EF]">
                        Old domain login (stored privately at legacyAccounts/{record.id}/private/legacyAuth)
                      </p>
                      {credLoadingId === record.id ? (
                        <p className="text-xs font-light text-[#444746] dark:text-[#9BA5B8]">
                          Loading saved login...
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                          <div className="md:col-span-4">
                            <InputField
                              id={`credDomain_${record.id}`}
                              label="Old domain"
                              maxLength={LIMITS.LEGACY_DOMAIN_MAX}
                              placeholder="gnet.madebyg.net"
                              value={credDomainDraft}
                              onChange={(e) => setCredDomainDraft(e.target.value)}
                            />
                          </div>
                          <div className="md:col-span-5">
                            <InputField
                              id={`credPass_${record.id}`}
                              label="Old password"
                              type={showCredPassword ? 'text' : 'password'}
                              maxLength={LIMITS.LEGACY_PASSWORD_MAX}
                              placeholder="Enter old account password"
                              value={credPasswordDraft}
                              onChange={(e) => setCredPasswordDraft(e.target.value)}
                            />
                          </div>
                          <div className="md:col-span-3 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setShowCredPassword((prev) => !prev)}
                              aria-label={showCredPassword ? 'Hide password' : 'Show password'}
                              className="w-10 h-10 rounded-full inline-flex items-center justify-center border border-[#747775]/25 dark:border-[#8E918F]/25 text-[#444746] dark:text-[#9BA5B8] hover:bg-white dark:hover:bg-[#1B2333] cursor-pointer"
                            >
                              {showCredPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                            {credPasswordDraft && (
                              <button
                                type="button"
                                onClick={() => void handleCopy(credPasswordDraft, 'old password')}
                                aria-label="Copy old password"
                                className="w-10 h-10 rounded-full inline-flex items-center justify-center border border-[#747775]/25 dark:border-[#8E918F]/25 text-[#444746] dark:text-[#9BA5B8] hover:bg-white dark:hover:bg-[#1B2333] cursor-pointer"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === `cred_${record.id}` || !credPasswordDraft}
                              onClick={() => void handleSaveCredentials(record)}
                              className="m3-btn-filled flex-1 min-h-[42px] px-3"
                            >
                              Save
                            </button>
                            {existingCred && (
                              <button
                                type="button"
                                disabled={busyId === `cred_${record.id}`}
                                onClick={() => void handleDeleteCredentials(record)}
                                aria-label="Remove stored old password"
                                className="w-10 h-10 rounded-full inline-flex items-center justify-center text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Services list & quick add */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {record.services.map((svc) => (
                      <button
                        key={svc}
                        type="button"
                        aria-label={`Remove ${svc} from ${record.name}`}
                        disabled={busyId === record.id}
                        onClick={() =>
                          void handleUpdate(
                            record,
                            { services: record.services.filter((s) => s !== svc) },
                            `Removed ${svc} from ${record.name}.`,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-light bg-[#EDF2FA] dark:bg-[#232C3F] text-[#1F1F1F] dark:text-[#E3E7EF] hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <span>{svc}</span>
                        <X className="w-3 h-3 opacity-70" />
                      </button>
                    ))}
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        maxLength={LIMITS.LEGACY_SERVICE_MAX}
                        placeholder="+ Add service"
                        value={serviceDraftById[record.id] || ''}
                        onChange={(e) =>
                          setServiceDraftById((prev) => ({
                            ...prev,
                            [record.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddServiceToRecord(record);
                          }
                        }}
                        className="w-32 px-3 py-1 text-xs rounded-full bg-transparent border border-dashed border-[#747775]/40 dark:border-[#8E918F]/40 text-[#1F1F1F] dark:text-[#E3E7EF] placeholder:text-[#747775] focus:outline-none focus:border-[#0066FF] dark:focus:border-[#4D9AFF]"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
