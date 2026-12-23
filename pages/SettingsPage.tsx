import React, { useEffect, useState } from 'react';
import { KeyRound, Laptop, Shield, ShieldCheck } from 'lucide-react';
import { Badge } from '../components/ui/Primitives';
import { SecurityControls } from '../components/SecurityControls';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatDateTime, parseUserAgent, passwordScore } from '../lib/format';
import type { UserSession } from '../types';

interface EngineConfigSnapshot {
  config: {
    firewall_mode: string;
    firewall_mode_description?: string;
    ips_inline_enabled?: boolean;
    inline_queue?: number;
    auto_block_enabled: boolean;
    auto_block_minutes: number;
    login_max_attempts: number;
    login_window_minutes: number;
    auto_block_on_ids: boolean;
    ids_auto_block_minutes: number;
    ip_allowlist: string[];
    ingest_configured: boolean;
  };
}

export const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [engineCfg, setEngineCfg] = useState<EngineConfigSnapshot['config'] | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  const strength = passwordScore(newPassword);

  const loadSessions = async () => {
    try {
      const res = await apiRequest<{ items: UserSession[] }>('/api/v1/auth/sessions');
      setSessions(res.data.items);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadSessions();
    if (isAdmin) {
      void apiRequest<EngineConfigSnapshot>('/api/v1/ids/engine')
        .then((res) => setEngineCfg(res.data.config))
        .catch(() => {});
    }
  }, [isAdmin]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirm) {
      notify('error', 'Mismatch', 'New password confirmation does not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ other_sessions_revoked: number }>('/api/v1/auth/change-password', {
        method: 'POST',
        body: { current_password: currentPassword, new_password: newPassword },
      });
      notify(
        'success',
        'Password updated',
        `Revoked ${res.data.other_sessions_revoked} other active session(s).`
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirm('');
      await loadSessions();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Password change failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl px-6 py-5">
        <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85">Personal &amp; System Security</p>
        <h1 className="font-display text-2xl sm:text-[28px] font-bold text-white tracking-tight mt-1">System Settings</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Profile Card */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-cyan-500/25 to-emerald-500/25 border border-cyan-400/35 flex items-center justify-center">
              <ShieldCheck className="h-6 w-6 text-cyan-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">{user?.full_name}</h2>
              <p className="text-xs font-mono text-slate-400">{user?.email}</p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-[#0d1424] border border-slate-800 px-3.5 py-2.5">
              <span className="text-slate-400">Assigned Role</span>
              <Badge tone={user?.role === 'admin' ? 'cyan' : user?.role === 'faculty' ? 'emerald' : 'violet'}>{user?.role}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#0d1424] border border-slate-800 px-3.5 py-2.5">
              <span className="text-slate-400">Account Status</span>
              <Badge tone="emerald">{user?.status}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#0d1424] border border-slate-800 px-3.5 py-2.5">
              <span className="text-slate-400">Last Login</span>
              <span className="font-mono text-slate-200">{formatDateTime(user?.last_login_at)}</span>
            </div>
          </div>
        </div>

        {/* Change Password */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6">
          <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2 mb-1">
            <KeyRound className="h-5 w-5 text-cyan-300" />
            Change Password
          </h2>
          <p className="text-xs text-slate-400 mb-5">Updating your password immediately revokes all other active sessions.</p>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="cyber-input"
              required
            />
            <div>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New strong password (8+ chars, A-Z, a-z, 0-9)"
                className="cyber-input"
                required
              />
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 rounded-full transition-all duration-300 ${strength.score >= idx ? strength.color : 'bg-slate-800'}`}
                  />
                ))}
              </div>
            </div>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm new password"
              className="cyber-input"
              required
            />
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Updating…' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      <SecurityControls />

      {/* Admin: IDS/IPS Policy Snapshot */}
      {isAdmin && engineCfg && (
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Shield className="h-4 w-4 text-rose-400" />
                Active IDS/IPS Security Policy
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{engineCfg.firewall_mode_description}</p>
            </div>
            <Badge tone={engineCfg.ips_inline_enabled ? 'rose' : 'emerald'}>
              Mode: {engineCfg.firewall_mode.toUpperCase()}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3.5">
              <p className="text-slate-400 mb-1">Brute-Force Threshold</p>
              <p className="font-mono font-semibold text-white">
                {engineCfg.login_max_attempts} attempts / {engineCfg.login_window_minutes}m
              </p>
            </div>
            <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3.5">
              <p className="text-slate-400 mb-1">Auto-Block Durations</p>
              <p className="font-mono font-semibold text-white">
                Login {engineCfg.auto_block_minutes}m • IDS {engineCfg.ids_auto_block_minutes}m
              </p>
            </div>
            <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3.5">
              <p className="text-slate-400 mb-1">Suricata HTTP Ingest</p>
              <p className={`font-mono font-semibold ${engineCfg.ingest_configured ? 'text-emerald-300' : 'text-amber-300'}`}>
                {engineCfg.ingest_configured ? 'Configured (X-IDS-API-Key)' : 'Disabled (Key Empty)'}
              </p>
            </div>
            <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3.5">
              <p className="text-slate-400 mb-1">Protected Allowlist</p>
              <p className="font-mono text-cyan-300 truncate">{engineCfg.ip_allowlist.join(', ') || 'None'}</p>
            </div>
          </div>

          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3.5 text-[11px] font-mono text-slate-300">
            <p className="text-slate-400 mb-1">Suricata Ingestion Endpoint:</p>
            <p className="text-cyan-300">POST /api/v1/ids/ingest  •  Header: X-IDS-API-Key: &lt;IDS_API_KEY&gt;</p>
          </div>
        </div>
      )}

      {/* Session History */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center gap-2">
          <Laptop className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-sm font-semibold text-white">Your Sessions ({sessions.length})</h3>
        </div>
        <div className="divide-y divide-slate-800/60">
          {sessions.map((s) => (
            <div key={s.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-mono text-slate-200">
                  {s.ip_address} • {parseUserAgent(s.user_agent)}
                  {s.is_current && <span className="ml-2 text-emerald-300 font-semibold">(Current Session)</span>}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Login {formatDateTime(s.login_at)} • Expires {formatDateTime(s.expires_at)}
                </p>
              </div>
              <Badge tone={s.status === 'active' ? 'emerald' : s.status === 'revoked' ? 'rose' : 'slate'}>{s.status}</Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
