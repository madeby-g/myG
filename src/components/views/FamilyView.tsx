import { FormEvent, useState } from 'react';
import { Plus, Trash2, Users } from 'lucide-react';
import { AccountBundle, FamilyRole, LIMITS } from '../../types/lulab';
import {
  addFamilyMember,
  removeFamilyMember,
  updateFamilyMemberRole,
} from '../../lib/lulabService';
import {
  InputField,
  SectionHeader,
  SelectField,
  UserAvatar,
} from '../ui/Primitives';

interface FamilyViewProps {
  uid: string;
  bundle: AccountBundle;
  onRefresh: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

const MAX_SEATS = 5;

export function FamilyView({ uid, bundle, onRefresh, onToast }: FamilyViewProps) {
  const { account, privateInfo, family } = bundle;
  const [showInvite, setShowInvite] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<FamilyRole>('member');
  const [busyId, setBusyId] = useState<string | null>(null);

  const usedSeats = family.length + 1;
  const canInvite = usedSeats < MAX_SEATS;

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!canInvite) {
      onToast('All 5 family seats are currently in use.', 'error');
      return;
    }
    setBusyId('invite');
    try {
      await addFamilyMember(uid, name, email, role);
      setName('');
      setEmail('');
      setRole('member');
      setShowInvite(false);
      await onRefresh();
      onToast('Family member added.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not add member.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (memberId: string, nextRole: FamilyRole) => {
    setBusyId(memberId);
    try {
      await updateFamilyMemberRole(uid, memberId, nextRole);
      await onRefresh();
      onToast('Member role updated.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not update role.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (memberId: string) => {
    setBusyId(memberId);
    try {
      await removeFamilyMember(uid, memberId);
      await onRefresh();
      onToast('Member removed from household.');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not remove member.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="fambyG"
        description="Invite up to 4 additional household members to share your myG Family storage, homebyG scenes, and subscription benefits while keeping logins private."
        action={
          <button
            type="button"
            disabled={!canInvite}
            onClick={() => setShowInvite((prev) => !prev)}
            className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Invite member
          </button>
        }
      />

      {showInvite && (
        <form
          onSubmit={handleInvite}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
        >
          <InputField
            id="memberName"
            label="Full name"
            placeholder="Alex Rivera"
            maxLength={LIMITS.LABEL_MAX}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <InputField
            id="memberEmail"
            label="Email address"
            type="email"
            placeholder="alex@example.com"
            maxLength={LIMITS.EMAIL_MAX}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <SelectField
            id="memberRole"
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value as FamilyRole)}
          >
            <option value="member">Member</option>
            <option value="adult">Adult</option>
            <option value="manager">Manager</option>
          </SelectField>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busyId === 'invite'}
              className="min-h-[42px] px-4 py-2 rounded-lg text-sm font-medium bg-blue-700 text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {busyId === 'invite' ? 'Adding...' : 'Send invite'}
            </button>
            <button
              type="button"
              onClick={() => setShowInvite(false)}
              className="min-h-[42px] px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Household members
          </h2>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {usedSeats} of {MAX_SEATS} seats used
          </span>
        </div>

        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {/* Owner Row */}
          <div className="px-6 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <UserAvatar src={account.avatarUrl} name={account.displayName} size="md" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {account.displayName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {privateInfo.email} · Owner
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Organizer
            </span>
          </div>

          {family.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <Users className="w-6 h-6 mx-auto text-slate-400" />
              <p className="mt-2.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                No family members invited yet
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Everyone keeps their own private myG login, mailbyG inbox, and searchbyG history.
              </p>
            </div>
          ) : (
            family.map((m) => (
              <div
                key={m.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar name={m.name} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {m.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {m.email} · <span className="capitalize">{m.status}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <select
                    aria-label={`Role for ${m.name}`}
                    value={m.role}
                    disabled={busyId === m.id}
                    onChange={(e) => handleRoleChange(m.id, e.target.value as FamilyRole)}
                    className="min-h-[36px] px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                  >
                    <option value="member">Member</option>
                    <option value="adult">Adult</option>
                    <option value="manager">Manager</option>
                  </select>
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => handleRemove(m.id)}
                    aria-label={`Remove ${m.name}`}
                    className="text-rose-700 dark:text-rose-400 hover:opacity-80 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
