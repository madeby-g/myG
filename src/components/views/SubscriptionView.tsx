import { FormEvent, useState } from 'react';
import { CreditCard, Download, Plus, Printer, Trash2, X } from 'lucide-react';
import {
  AccountBundle,
  BillingCycle,
  BillingInvoice,
  CardBrand,
  GPASS_TIER_CATALOG,
  GPassTierId,
  LEGACY_GNET_SERVICES,
  LEGACY_PLAN_CATALOG,
  LIMITS,
  LegacyPlanId,
  PLUS_1TB_ADDON_ANNUAL_MONTHLY_CENTS,
  PLUS_1TB_ADDON_MONTHLY_CENTS,
  PlusStorageTier,
  SUBSCRIPTION_PLANS,
  SubscriptionPlanId,
  formatCurrency,
  getEffectiveMonthlyCents,
  getEffectiveStorageLabel,
  getGPassTierLabel,
  getLegacyPlanLabel,
} from '../../types/lulab';
import {
  addPaymentMethod,
  markLegacyAccountMigrated,
  removePaymentMethod,
  setDefaultPaymentMethod,
  submitLegacyAccountNotice,
  updateBillingAddress,
  updatePlusStorageTier,
  updateSubscriptionPlan,
} from '../../lib/lulabService';
import { InputField, SectionHeader, SelectField } from '../ui/Primitives';

interface SubscriptionViewProps {
  uid: string;
  isAdmin: boolean;
  bundle: AccountBundle;
  onRefresh: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

export function SubscriptionView({
  uid,
  isAdmin,
  bundle,
  onRefresh,
  onToast,
}: SubscriptionViewProps) {
  const { account, privateInfo, paymentMethods, invoices } = bundle;
  const canUpgrade = isAdmin || account.canSwitchToPlus || account.plusGrantedByAdmin;

  const [cycle, setCycle] = useState<BillingCycle>(account.billingCycle);
  const [changingPlan, setChangingPlan] = useState<SubscriptionPlanId | null>(null);
  const [updatingStorage, setUpdatingStorage] = useState(false);

  const [showCardForm, setShowCardForm] = useState(false);
  const [brand, setBrand] = useState<CardBrand>('Visa');
  const [last4, setLast4] = useState('');
  const [expMonth, setExpMonth] = useState('08');
  const [expYear, setExpYear] = useState('2029');
  const [holderName, setHolderName] = useState(privateInfo.billingName || account.displayName);
  const [savingCard, setSavingCard] = useState(false);

  const [billingName, setBillingName] = useState(privateInfo.billingName);
  const [billingAddress, setBillingAddress] = useState(privateInfo.billingAddress);
  const [savingAddress, setSavingAddress] = useState(false);

  const [selectedInvoice, setSelectedInvoice] = useState<BillingInvoice | null>(null);

  // Legacy GNet migration reporting
  const [showLegacyForm, setShowLegacyForm] = useState(false);
  const [legacyPlanChoice, setLegacyPlanChoice] = useState<LegacyPlanId>('gpass-gpremium');
  const [legacyGpassTier, setLegacyGpassTier] = useState<GPassTierId>('tier1');
  const [legacyHandle, setLegacyHandle] = useState('');
  const [legacySelectedServices, setLegacySelectedServices] = useState<string[]>(['GNet Portal']);
  const [legacyNotes, setLegacyNotes] = useState('');
  const [submittingLegacy, setSubmittingLegacy] = useState(false);
  const [migratingId, setMigratingId] = useState<string | null>(null);

  const pendingLegacyRecords = bundle.legacyAccounts.filter(
    (item) => item.migrationStatus !== 'migrated',
  );
  const legacyLinkedServices = bundle.linkedAccounts.filter(
    (item) => item.planStatus === 'legacy-free',
  );

  const currentPlan =
    SUBSCRIPTION_PLANS.find((p) => p.id === account.subscriptionPlan) ||
    SUBSCRIPTION_PLANS[0];
  const isOnPlus =
    account.subscriptionPlan === 'plus' ||
    (account.plusGrantedByAdmin && account.subscriptionPlan === 'free');
  const currentStorageTier: PlusStorageTier =
    account.plusStorageTier === '1tb' ? '1tb' : '200gb';
  const addonMonthlyCents =
    cycle === 'annual'
      ? PLUS_1TB_ADDON_ANNUAL_MONTHLY_CENTS
      : PLUS_1TB_ADDON_MONTHLY_CENTS;

  const handleSelectPlan = async (planId: SubscriptionPlanId) => {
    if (planId === account.subscriptionPlan && cycle === account.billingCycle) return;
    if (planId !== 'free' && !canUpgrade) {
      onToast('Switching to plusbyG requires permission from your myG administrator.', 'error');
      return;
    }
    setChangingPlan(planId);
    try {
      await updateSubscriptionPlan(
        uid,
        planId,
        cycle,
        planId === 'plus' ? currentStorageTier : '200gb',
      );
      await onRefresh();
      const target = SUBSCRIPTION_PLANS.find((p) => p.id === planId);
      onToast(`Subscription updated to ${target?.name || planId} (${cycle}).`);
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not change plan.', 'error');
    } finally {
      setChangingPlan(null);
    }
  };

  const handleSelectPlusStorage = async (nextTier: PlusStorageTier) => {
    if (nextTier === currentStorageTier || !isOnPlus) return;
    setUpdatingStorage(true);
    try {
      await updatePlusStorageTier(
        uid,
        nextTier,
        account.billingCycle,
        account.subscriptionPlan,
        account.plusGrantedByAdmin,
      );
      await onRefresh();
      onToast(
        nextTier === '1tb'
          ? 'plusbyG storage upgraded to 1 TB.'
          : 'plusbyG storage set to 200 GB.',
      );
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not update storage.', 'error');
    } finally {
      setUpdatingStorage(false);
    }
  };

  const handleAddCard = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCard(true);
    try {
      await addPaymentMethod(
        uid,
        {
          brand,
          last4,
          expMonth: Number(expMonth),
          expYear: Number(expYear),
          holderName,
          isDefault: paymentMethods.length === 0,
        },
        paymentMethods,
      );
      setLast4('');
      setShowCardForm(false);
      await onRefresh();
      onToast('Payment method saved.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not add card.', 'error');
    } finally {
      setSavingCard(false);
    }
  };

  const handleSetDefaultCard = async (targetId: string) => {
    try {
      await setDefaultPaymentMethod(uid, targetId, paymentMethods);
      await onRefresh();
      onToast('Default payment method updated.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not update default card.', 'error');
    }
  };

  const handleRemoveCard = async (id: string) => {
    try {
      await removePaymentMethod(uid, id);
      await onRefresh();
      onToast('Payment method removed.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not remove card.', 'error');
    }
  };

  const handleSaveAddress = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAddress(true);
    try {
      await updateBillingAddress(uid, billingName, billingAddress);
      await onRefresh();
      onToast('Billing address saved.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not save address.', 'error');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDownloadInvoice = (inv: BillingInvoice) => {
    const content = [
      'madebyG — myG Receipt',
      `Invoice: ${inv.invoiceNumber}`,
      `Date: ${inv.issuedDate}`,
      `Customer: ${privateInfo.billingName || account.displayName}`,
      `Email: ${privateInfo.email}`,
      `Address: ${privateInfo.billingAddress || 'Not provided'}`,
      '----------------------------------------',
      `Plan: ${inv.planName}`,
      `Period: ${inv.periodLabel}`,
      `Status: ${inv.status.toUpperCase()}`,
      `Amount: ${formatCurrency(inv.amountCents, inv.currency)} ${inv.currency}`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.invoiceNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Subscription & billing"
        description="One myG membership covers your storage, audio quality, and account sharing across all madebyG services."
        action={
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            {(['monthly', 'annual'] as BillingCycle[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setCycle(option)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  cycle === option
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {option === 'monthly' ? 'Monthly' : 'Annual (Save 20%)'}
              </button>
            ))}
          </div>
        }
      />

      {/* Active Plan Banner */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Current membership
          </p>
          <h2 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
            {account.plusGrantedByAdmin ? 'plusbyG (All Services Unlocked)' : currentPlan.name}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {getEffectiveStorageLabel(account, currentPlan)} · {isOnPlus ? 'Lossless (24-bit)' : currentPlan.musicQuality} · {isOnPlus ? '2 accounts' : currentPlan.familySeats}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="font-mono text-2xl font-medium text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(
              getEffectiveMonthlyCents(
                currentPlan,
                account.billingCycle,
                currentStorageTier,
              ),
            )}
            <span className="text-sm font-sans text-slate-500 dark:text-slate-400">/mo</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 capitalize">
            Billed {account.billingCycle}
          </p>
        </div>
      </section>

      {isOnPlus && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              plusbyG storage capacity
            </h2>
            <p className="mt-1 text-xs font-light text-slate-500 dark:text-slate-400 leading-relaxed">
              plusbyG includes 200 GB for up to 2 accounts with lossless tunesbyG. Upgrade to 1 TB anytime while staying on plusbyG.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 shrink-0">
            <button
              type="button"
              disabled={updatingStorage}
              onClick={() => void handleSelectPlusStorage('200gb')}
              className={`min-h-[44px] px-4 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                currentStorageTier === '200gb'
                  ? 'border-[#0066FF] dark:border-[#2E8BFF] bg-blue-50/50 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <p className="text-xs font-medium tabular-nums">200 GB</p>
              <p className="text-[11px] font-light text-slate-500 dark:text-slate-400">Included</p>
            </button>
            <button
              type="button"
              disabled={updatingStorage}
              onClick={() => void handleSelectPlusStorage('1tb')}
              className={`min-h-[44px] px-4 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                currentStorageTier === '1tb'
                  ? 'border-[#0066FF] dark:border-[#2E8BFF] bg-blue-50/50 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <p className="text-xs font-medium tabular-nums">1 TB</p>
              <p className="text-[11px] font-light text-slate-500 dark:text-slate-400 tabular-nums">
                +{formatCurrency(addonMonthlyCents)}/mo
              </p>
            </button>
          </div>
        </section>
      )}

      {!canUpgrade && (
        <section className="bg-white dark:bg-[#111827] border border-amber-200 dark:border-amber-900/60 rounded-xl px-6 py-4 text-sm text-amber-800 dark:text-amber-200 leading-relaxed">
          Switching to <strong>plusbyG</strong>, Studio, or Family is currently locked by the administrator. Ask your admin to enable Plus switching for your account, or redeem a Plus access card.
        </section>
      )}

      {/* Legacy GNet Migration Prompt */}
      <section className="bg-white dark:bg-[#10141C] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[15px] font-normal text-slate-900 dark:text-slate-100">
              {pendingLegacyRecords.length > 0 || legacyLinkedServices.length > 0
                ? 'Update your legacy GNet plan'
                : 'Coming from GNet?'}
            </h2>
            <p className="text-sm font-light text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
              {pendingLegacyRecords.length > 0 || legacyLinkedServices.length > 0
                ? 'Legacy plans—including GPass GPremium, GNet GPremium, GNet GLabs, and older GNet services—are moving to myG. Review your legacy plan below to update.'
                : 'Report an older GPass GPremium, GNet GPremium, GNet GLabs, or GNet account so we can move it to myG.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowLegacyForm((prev) => !prev)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            {showLegacyForm ? 'Close form' : 'Report legacy plan'}
          </button>
        </div>

        {pendingLegacyRecords.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
            {pendingLegacyRecords.map((item) => (
              <div
                key={item.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {getLegacyPlanLabel(item.legacyPlan)}
                    {getGPassTierLabel(item.gpassTier) && (
                      <span className="ml-2 text-xs font-medium text-blue-700 dark:text-blue-400">
                        · {getGPassTierLabel(item.gpassTier)}
                      </span>
                    )}
                    {item.gnetHandle && (
                      <span className="ml-2 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                        @{item.gnetHandle}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {item.services.length > 0 ? item.services.join(', ') : 'Legacy GNet services'}
                    {item.legacyPlan === 'gnet-gpremium' && ' · Recommended: plusbyG'}
                    {item.legacyPlan === 'gpass-gpremium' && ' · Recommended: plusbyG + GPass discount'}
                    {item.legacyPlan === 'gnet-glabs' && ' · Recommended: myG Studio / plusbyG'}
                    {item.notes ? ` · ${item.notes}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={migratingId === item.id}
                  onClick={async () => {
                    setMigratingId(item.id);
                    try {
                      await markLegacyAccountMigrated(item.id);
                      await onRefresh();
                      onToast(`Marked ${getLegacyPlanLabel(item.legacyPlan)} as updated to myG.`);
                    } catch (error) {
                      onToast(
                        error instanceof Error ? error.message : 'Could not update legacy status.',
                        'error',
                      );
                    } finally {
                      setMigratingId(null);
                    }
                  }}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {migratingId === item.id ? 'Updating...' : 'Mark as updated'}
                </button>
              </div>
            ))}
          </div>
        )}

        {legacyLinkedServices.length > 0 && (
          <div className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-lg px-4 py-3">
            You also have {legacyLinkedServices.length} linked{' '}
            {legacyLinkedServices.length === 1 ? 'service' : 'services'} marked as a legacy free plan. Update billing coverage under <strong>Connected services</strong>.
          </div>
        )}

        {showLegacyForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmittingLegacy(true);
              try {
                await submitLegacyAccountNotice(uid, {
                  email: privateInfo.email || account.accountEmail,
                  name: account.displayName,
                  gnetHandle: legacyHandle,
                  legacyPlan: legacyPlanChoice,
                  gpassTier: legacyPlanChoice === 'gpass-gpremium' ? legacyGpassTier : 'none',
                  services: legacySelectedServices,
                  notes: legacyNotes,
                });
                setLegacyHandle('');
                setLegacyNotes('');
                setShowLegacyForm(false);
                await onRefresh();
                onToast('Legacy GNet plan submitted for migration review.');
              } catch (error) {
                onToast(
                  error instanceof Error ? error.message : 'Could not submit legacy plan.',
                  'error',
                );
              } finally {
                setSubmittingLegacy(false);
              }
            }}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <SelectField
                id="userLegacyPlan"
                label="Your legacy GNet plan"
                value={legacyPlanChoice}
                onChange={(e) => setLegacyPlanChoice(e.target.value as LegacyPlanId)}
              >
                {LEGACY_PLAN_CATALOG.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                id="userLegacyGpassTier"
                label="GPass discount tier (if applicable)"
                value={legacyGpassTier}
                onChange={(e) => setLegacyGpassTier(e.target.value as GPassTierId)}
              >
                {GPASS_TIER_CATALOG.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </SelectField>
              <InputField
                id="userLegacyHandle"
                label="Old GNet username (optional)"
                maxLength={LIMITS.LEGACY_HANDLE_MAX}
                placeholder="your_gnet_handle"
                value={legacyHandle}
                onChange={(e) => setLegacyHandle(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Which legacy GNet services did you use?
              </p>
              <div className="flex flex-wrap gap-2">
                {LEGACY_GNET_SERVICES.map((svc) => {
                  const active = legacySelectedServices.includes(svc);
                  return (
                    <button
                      key={svc}
                      type="button"
                      onClick={() =>
                        setLegacySelectedServices((prev) =>
                          prev.includes(svc) ? prev.filter((item) => item !== svc) : [...prev, svc],
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        active
                          ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                          : 'bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {svc}
                    </button>
                  );
                })}
              </div>
            </div>

            <InputField
              id="userLegacyNotes"
              label="Notes (optional — e.g., GPass discounts or beta access)"
              maxLength={LIMITS.LEGACY_NOTES_MAX}
              placeholder="Any discounts or GNet account details to carry over"
              value={legacyNotes}
              onChange={(e) => setLegacyNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLegacyForm(false)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingLegacy}
                className="min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-medium bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
              >
                {submittingLegacy ? 'Submitting...' : 'Submit for migration'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Plan Selection Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent =
            plan.id === account.subscriptionPlan && cycle === account.billingCycle;
          const isLocked = plan.id !== 'free' && !canUpgrade && !isCurrent;
          const displayPrice =
            cycle === 'annual' ? plan.annualMonthlyCents : plan.monthlyPriceCents;
          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between p-6 rounded-xl border bg-white dark:bg-[#111827] ${
                isCurrent
                  ? 'border-blue-700 dark:border-blue-500'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {plan.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {plan.audience}
                </p>
                <p className="mt-5 font-mono text-2xl font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {displayPrice === 0 ? 'Free' : formatCurrency(displayPrice)}
                  {displayPrice > 0 && (
                    <span className="font-sans text-xs text-slate-500 dark:text-slate-400">/mo</span>
                  )}
                </p>
                <ul className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {plan.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent || isLocked || changingPlan !== null}
                onClick={() => handleSelectPlan(plan.id)}
                className={`mt-6 w-full min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:cursor-not-allowed ${
                  isCurrent || isLocked
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    : 'bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500'
                }`}
              >
                {changingPlan === plan.id
                  ? 'Updating...'
                  : isCurrent
                    ? 'Current plan'
                    : isLocked
                      ? 'Requires admin permission'
                      : `Switch to ${plan.name}`}
              </button>
            </div>
          );
        })}
      </section>

      {/* Plan Comparison Matrix */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Compare limits across plans
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-6 py-3">Feature</th>
                {SUBSCRIPTION_PLANS.map((p) => (
                  <th key={p.id} className="px-4 py-3 whitespace-nowrap">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100">Music audio</td>
                {SUBSCRIPTION_PLANS.map((p) => (
                  <td key={p.id} className="px-4 py-3 whitespace-nowrap">{p.musicQuality}</td>
                ))}
              </tr>
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100">Storage</td>
                {SUBSCRIPTION_PLANS.map((p) => (
                  <td key={p.id} className="px-4 py-3 whitespace-nowrap">
                    {p.id === 'plus' ? '200 GB (1 TB option)' : p.storageLabel}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100">Family seats</td>
                {SUBSCRIPTION_PLANS.map((p) => (
                  <td key={p.id} className="px-4 py-3 whitespace-nowrap">{p.familySeats}</td>
                ))}
              </tr>
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100">Studio access</td>
                {SUBSCRIPTION_PLANS.map((p) => (
                  <td key={p.id} className="px-4 py-3 whitespace-nowrap">{p.studioAccess}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Payment Methods & Billing Address */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Payment methods
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Stores only card brand, last 4 digits, and expiration for display.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCardForm((prev) => !prev)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add card
            </button>
          </div>

          {showCardForm && (
            <form
              onSubmit={handleAddCard}
              className="py-5 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <SelectField
                id="cardBrand"
                label="Brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value as CardBrand)}
              >
                <option value="Visa">Visa</option>
                <option value="Mastercard">Mastercard</option>
                <option value="Amex">Amex</option>
                <option value="Discover">Discover</option>
              </SelectField>
              <InputField
                id="cardLast4"
                label="Last 4 digits"
                placeholder="4242"
                maxLength={4}
                required
                value={last4}
                onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="font-mono tabular-nums"
              />
              <InputField
                id="cardHolder"
                label="Name on card"
                maxLength={LIMITS.LABEL_MAX}
                required
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-3">
                <InputField
                  id="expMonth"
                  label="Exp MM"
                  type="number"
                  min={1}
                  max={12}
                  required
                  value={expMonth}
                  onChange={(e) => setExpMonth(e.target.value)}
                  className="tabular-nums"
                />
                <InputField
                  id="expYear"
                  label="Exp YYYY"
                  type="number"
                  min={2024}
                  max={2060}
                  required
                  value={expYear}
                  onChange={(e) => setExpYear(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCardForm(false)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCard}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white cursor-pointer disabled:opacity-50"
                >
                  {savingCard ? 'Saving...' : 'Save card'}
                </button>
              </div>
            </form>
          )}

          {paymentMethods.length === 0 ? (
            <div className="py-8 text-center">
              <CreditCard className="w-6 h-6 mx-auto text-slate-400" />
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                No payment methods saved yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {paymentMethods.map((m) => (
                <div key={m.id} className="py-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                      {m.brand} ending in <span className="font-mono">{m.last4}</span>
                      {m.isDefault && (
                        <span className="ml-2 text-xs font-normal text-blue-700 dark:text-blue-400">
                          Default
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {m.holderName} · Expires {String(m.expMonth).padStart(2, '0')}/{m.expYear}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {!m.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultCard(m.id)}
                        className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        Set default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveCard(m.id)}
                      aria-label={`Remove ${m.brand} ending in ${m.last4}`}
                      className="text-rose-700 dark:text-rose-400 hover:opacity-80 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <form
          onSubmit={handleSaveAddress}
          className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Billing details
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Appears on future myG invoices.
            </p>
          </div>
          <InputField
            id="billingName"
            label="Full name or organization"
            maxLength={LIMITS.BILLING_NAME_MAX}
            value={billingName}
            onChange={(e) => setBillingName(e.target.value)}
          />
          <InputField
            id="billingAddress"
            label="Billing address"
            placeholder="420 Harbor Way, Seattle, WA 98101"
            maxLength={LIMITS.BILLING_ADDRESS_MAX}
            value={billingAddress}
            onChange={(e) => setBillingAddress(e.target.value)}
          />
          <button
            type="submit"
            disabled={savingAddress}
            className="w-full min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingAddress ? 'Saving...' : 'Save billing details'}
          </button>
        </form>
      </div>

      {/* Billing History */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Billing history
          </h2>
        </div>

        {invoices.length === 0 ? (
          <p className="px-6 py-8 text-sm text-slate-500 dark:text-slate-400">
            No invoices recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-6 py-3">Invoice</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-6 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm tabular-nums">
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-6 py-3 font-mono text-xs text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {inv.planName}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {inv.issuedDate}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize whitespace-nowrap">
                      <span
                        className={
                          inv.status === 'paid'
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : inv.status === 'open'
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400 font-medium'
                        }
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(inv.amountCents, inv.currency)}
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedInvoice(inv)}
                        className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Receipt Modal */}
      {selectedInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">madebyG Receipt</p>
                <h3 className="mt-1 font-mono text-lg font-medium text-slate-900 dark:text-slate-100">
                  {selectedInvoice.invoiceNumber}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close receipt"
                onClick={() => setSelectedInvoice(null)}
                className="no-print text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <dl className="py-5 space-y-3 text-sm tabular-nums">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Billed to</dt>
                <dd className="text-slate-900 dark:text-slate-100 text-right">
                  {privateInfo.billingName || account.displayName}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Plan</dt>
                <dd className="text-slate-900 dark:text-slate-100 text-right">
                  {selectedInvoice.planName}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Issued</dt>
                <dd className="text-slate-900 dark:text-slate-100">{selectedInvoice.issuedDate}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Status</dt>
                <dd className="capitalize font-medium text-emerald-700 dark:text-emerald-400">
                  {selectedInvoice.status}
                </dd>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between gap-4 font-medium">
                <dt className="text-slate-900 dark:text-slate-100">Total</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {formatCurrency(selectedInvoice.amountCents, selectedInvoice.currency)} USD
                </dd>
              </div>
            </dl>
            <div className="no-print flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={() => handleDownloadInvoice(selectedInvoice)}
                className="min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
