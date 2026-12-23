import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KeyRound, LogOut, Plus, Search, UserCheck, Users, UserX } from 'lucide-react';
import { Badge, EmptyState, Modal, PaginationBar } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, buildQuery } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { PaginatedResponse, Pagination, Role, User } from '../types';

export const UsersPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<User[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ full_name: '', email: '', password: '', role: 'student' as Role });
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [newPass, setNewPass] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery({ search: search.trim(), role: roleFilter, status: statusFilter, page, per_page: 15 });
      const res = await apiRequest<PaginatedResponse<User>>(`/api/v1/users${qs}`);
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Failed to load users', err.message);
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, page, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/v1/users', { method: 'POST', body: createForm });
      notify('success', 'User created', createForm.email);
      setCreateOpen(false);
      setCreateForm({ full_name: '', email: '', password: '', role: 'student' });
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Create failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (u: User, role: Role) => {
    try {
      await apiRequest(`/api/v1/users/${u.id}`, { method: 'PATCH', body: { role } });
      notify('success', 'Role updated', `${u.email} is now ${role}.`);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Update failed', err.message);
    }
  };

  const handleToggleStatus = async (u: User) => {
    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
    try {
      await apiRequest(`/api/v1/users/${u.id}`, { method: 'PATCH', body: { status: nextStatus } });
      notify('success', nextStatus === 'suspended' ? 'User suspended' : 'User reactivated', u.email);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Update failed', err.message);
    }
  };

  const handleRevoke = async (u: User) => {
    try {
      const res = await apiRequest<{ revoked_sessions: number }>(`/api/v1/users/${u.id}/revoke-sessions`, { method: 'POST' });
      notify('success', 'Sessions revoked', `${res.data.revoked_sessions} session(s) closed for ${u.email}.`);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Revoke failed', err.message);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/v1/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: { new_password: newPass },
      });
      notify('success', 'Password reset', `Active sessions revoked for ${resetTarget.email}.`);
      setResetTarget(null);
      setNewPass('');
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Reset failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85">Identity &amp; RBAC Governance</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">Users &amp; Roles</h1>
        </div>
        <button onClick={() => setCreateOpen(true)} className="btn-primary !py-2 !text-xs">
          <Plus className="h-4 w-4" />
          Provision User
        </button>
      </div>

      {/* Filters */}
      <div className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name or email..."
            className="cyber-input pl-9 !py-2 text-xs"
          />
        </div>
        <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} className="cyber-select text-xs">
          <option value="">All roles</option>
          <option value="admin">Admin</option>
          <option value="faculty">Faculty</option>
          <option value="student">Student</option>
        </select>
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="cyber-select text-xs">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      <div className="glass-panel rounded-3xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Loading directory…</div>
        ) : items.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No users found" description="Try adjusting your filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800/80">
                  <th className="table-head px-5 py-3.5">User</th>
                  <th className="table-head px-5 py-3.5">Role</th>
                  <th className="table-head px-5 py-3.5">Status</th>
                  <th className="table-head px-5 py-3.5">Last Login</th>
                  <th className="table-head px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/55 text-xs">
                {items.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-100">
                          {u.full_name} {isSelf && <span className="text-[10px] font-mono text-cyan-300 ml-1">(you)</span>}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400">{u.email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <select
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) => void handleRoleChange(u, e.target.value as Role)}
                          className="cyber-select !py-1 !px-2 text-xs disabled:opacity-60"
                        >
                          <option value="student">Student</option>
                          <option value="faculty">Faculty</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge tone={u.status === 'active' ? 'emerald' : 'rose'}>{u.status}</Badge>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {formatDateTime(u.last_login_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setResetTarget(u);
                              setNewPass('');
                            }}
                            className="btn-secondary !p-1.5"
                            title="Reset password"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => void handleRevoke(u)} className="btn-secondary !p-1.5" title="Revoke sessions">
                            <LogOut className="h-3.5 w-3.5" />
                          </button>
                          {!isSelf && (
                            <button
                              onClick={() => void handleToggleStatus(u)}
                              className={u.status === 'active' ? 'btn-danger !p-1.5' : 'btn-secondary !p-1.5 hover:!text-emerald-300'}
                              title={u.status === 'active' ? 'Suspend user' : 'Reactivate user'}
                            >
                              {u.status === 'active' ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>

      {/* Create User Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Provision New User">
        <form onSubmit={handleCreate} className="space-y-4">
          <input value={createForm.full_name} onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })} placeholder="Full Name" className="cyber-input" required />
          <input type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} placeholder="user@securenet.local" className="cyber-input" required />
          <input type="password" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} placeholder="Strong password (8+ chars, A-Z, a-z, 0-9)" className="cyber-input" required />
          <select value={createForm.role} onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as Role })} className="cyber-select w-full">
            <option value="student">Student</option>
            <option value="faculty">Faculty</option>
            <option value="admin">Admin</option>
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Creating…' : 'Create User'}</button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={!!resetTarget}
        onClose={() => setResetTarget(null)}
        title="Reset User Password"
        subtitle={resetTarget ? `Setting a new password for ${resetTarget.email}` : ''}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <input
            type="password"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            placeholder="New strong password"
            className="cyber-input"
            required
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetTarget(null)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Resetting…' : 'Reset Password'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
