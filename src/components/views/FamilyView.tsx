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
            className="m3-btn-filled min-h-[42px] px-5 py-2 text-sm"
          >
            <Plus className="w-4 h-4" />
            Invite member
          </button>
        }
      />

      {showInvite && (
        <form
          onSubmit={handleInvite}
          className="m3-card p-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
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
              className="m3-btn-filled min-h-[48px] px-5 py-2 text-sm"
            >
              {busyId === 'invite' ? 'Adding...' : 'Send invite'}
            </button>
            <button
              type="button"
              onClick={() => setShowInvite(false)}
              className="m3-btn-outlined min-h-[48px] px-4 py-2"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <section className="space-y-2.5">
        <div className="px-2 flex items-center justify-between gap-4">
          <h2 className="text-sm font-medium text-[#444746] dark:text-[#B4BAC6]">
            Household members
          </h2>
          <span className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
            {usedSeats} of {MAX_SEATS} seats used
          </span>
        </div>

        <div className="m3-list-group">
          {/* Owner Row */}
          <div className="m3-list-item px-6 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <UserAvatar src={account.avatarUrl} name={account.displayName} size="md" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF] truncate">
                  {account.displayName}
                </p>
                <p className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] truncate">
                  {privateInfo.email} · Owner
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#0052D4] dark:text-[#A8C7FA] whitespace-nowrap">
              Organizer
            </span>
          </div>

          {family.length === 0 ? (
            <div className="m3-list-item px-6 py-10 text-center">
              <Users className="w-6 h-6 mx-auto text-[#747775]" />
              <p className="mt-2.5 text-sm font-normal text-[#1F1F1F] dark:text-[#E3E7EF]">
                No family members invited yet
              </p>
              <p className="mt-1 text-sm font-light text-[#5F6368] dark:text-[#9AA0A6]">
                Everyone keeps their own private myG login, mailbyG inbox, and searchbyG history.
              </p>
            </div>
          ) : (
            family.map((m) => (
              <div
                key={m.id}
                className="m3-list-item px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <UserAvatar name={m.name} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E7EF] truncate">
                      {m.name}
                    </p>
                    <p className="text-xs font-light text-[#5F6368] dark:text-[#9AA0A6] truncate">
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
                    className="min-h-[38px] px-3 py-1.5 text-xs rounded-2xl bg-[#EDF2FA] dark:bg-[#131A26] text-[#1F1F1F] dark:text-[#E3E7EF] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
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
                    className="p-2 rounded-full text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 cursor-pointer"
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
