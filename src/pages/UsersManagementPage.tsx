import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Shield,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import {
  USER_ROLES,
  getRolePermissions,
  getUsers,
  updateUserRole,
} from '../services/api.js';
import type { AuthUser, UserRole } from '../types/models';
import { ErrorStateCard, PageSkeleton } from '../components/StateFeedback';

interface UsersManagementPageProps {
  currentUser: AuthUser;
}

const PERMISSION_ROWS: {
  label: string;
  key: keyof ReturnType<typeof getRolePermissions>;
}[] = [
  { label: 'Register new trees & edit metadata', key: 'canCreateTree' },
  { label: 'Delete tree records', key: 'canDeleteTree' },
  { label: 'Update verified health status & upload growth photos', key: 'canUpdateTreeHealth' },
  { label: 'Log maintenance & care visits', key: 'canLogCareVisit' },
  { label: 'Mark scheduled / overdue tasks completed', key: 'canCompleteCareVisit' },
  { label: 'Manage campus user accounts & roles', key: 'canManageUsers' },
];

export function UsersManagementPage({ currentUser }: UsersManagementPageProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await getUsers();
      setUsers(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load campus users.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (userId: number, nextRole: UserRole) => {
    setSavingId(userId);
    setError(null);
    try {
      const updated = await updateUserRole(userId, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(`Updated ${updated.name}'s role to ${updated.role}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update user role.'
      );
    } finally {
      setSavingId(null);
    }
  };

  if (currentUser.role !== 'Administrator') {
    return (
      <div className="bg-white border border-[#FECACA] rounded-xl p-8 text-center max-w-xl mx-auto">
        <ShieldAlert className="h-8 w-8 text-[#B91C1C] mx-auto" />
        <h1 className="font-display text-xl font-bold text-[#133123] mt-3">
          Administrator Access Required
        </h1>
        <p className="text-sm text-[#55635B] mt-1.5">
          Only Campus Administrators can view and manage user accounts and role
          permissions.
        </p>
      </div>
    );
  }

  if (loading) {
    return <PageSkeleton rows={5} />;
  }

  if (error && users.length === 0) {
    return (
      <ErrorStateCard
        title="Unable to load campus users"
        message={error}
        onRetry={loadUsers}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#133123] tracking-tight">
          Users &amp; Role Permissions
        </h1>
        <p className="text-sm text-[#55635B] mt-1">
          Assign accountability roles across Administrators, Campus Gardeners,
          and Eco-club Volunteers. Permissions are enforced on both the backend
          API and frontend interface.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="bg-[#E9F3EC] border border-[#B7E4C7] rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#133123]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#1E6B43] shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 text-[#1B4332] hover:opacity-75 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 text-sm text-[#B91C1C]"
        >
          {error}
        </div>
      )}

      {/* Registered Users Table */}
      <section className="bg-white border border-[#E3DFD3] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAE6DC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Campus Accounts
            </h2>
          </div>
          <span className="font-mono text-xs text-[#55635B] tabular-nums">
            {users.length} {users.length === 1 ? 'account' : 'accounts'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAE6DC] bg-[#FAF8F4] text-xs font-semibold text-[#55635B]">
                <th className="py-3 px-6">Name</th>
                <th className="py-3 px-4">Campus Email</th>
                <th className="py-3 px-4">Department / Unit</th>
                <th className="py-3 px-6 text-right">Assigned Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE6DC] text-sm">
              {users.map((acct) => {
                const isSelf = acct.id === currentUser.id;
                return (
                  <tr
                    key={acct.id}
                    className="hover:bg-[#FAF8F4] transition-colors"
                  >
                    <td className="py-3.5 px-6 font-medium text-[#133123] whitespace-nowrap">
                      <span>{acct.name}</span>
                      {isSelf && (
                        <span className="ml-2 text-[11px] font-medium text-[#2D6A4F]">
                          (You)
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#4C5C53] whitespace-nowrap">
                      {acct.email}
                    </td>
                    <td className="py-3.5 px-4 text-[#55635B] whitespace-nowrap">
                      {acct.department}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <select
                        aria-label={`Role for ${acct.name}`}
                        disabled={savingId === acct.id || isSelf}
                        value={acct.role}
                        onChange={(e) =>
                          handleRoleChange(acct.id, e.target.value as UserRole)
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#133123] focus:outline-none focus:border-[#2D6A4F] disabled:opacity-60"
                      >
                        {USER_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Role Permissions Matrix */}
      <section className="bg-white border border-[#E3DFD3] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAE6DC] flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Role-Based Access Matrix
            </h2>
            <p className="text-xs text-[#55635B]">
              Verified server-side middleware rules for each campus role.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAE6DC] bg-[#FAF8F4] text-xs font-semibold text-[#55635B]">
                <th className="py-3 px-6">Capability</th>
                {USER_ROLES.map((role) => (
                  <th key={role} className="py-3 px-4 text-center whitespace-nowrap">
                    {role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE6DC] text-sm">
              {PERMISSION_ROWS.map((row) => (
                <tr key={row.key}>
                  <td className="py-3 px-6 text-[#18241E]">{row.label}</td>
                  {USER_ROLES.map((role) => {
                    const allowed = getRolePermissions(role)[row.key];
                    return (
                      <td key={role} className="py-3 px-4 text-center">
                        {allowed ? (
                          <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-[#E9F3EC] text-[#1E6B43]">
                            <Check className="h-3.5 w-3.5" aria-label="Allowed" />
                          </span>
                        ) : (
                          <span className="text-xs text-[#9AA69F]" aria-label="Not permitted">
                            —
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
