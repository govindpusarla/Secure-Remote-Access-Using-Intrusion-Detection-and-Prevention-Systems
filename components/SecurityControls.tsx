import React, { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Laptop, RadioTower, ShieldAlert } from 'lucide-react';
import { Badge } from './ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatDateTime, parseUserAgent } from '../lib/format';
import type { UserSession } from '../types';

interface MfaStatus {
  enabled: boolean;
  recovery_codes_remaining: number;
}

interface Device {
  id: number;
  label: string;
  user_agent: string;
  last_ip: string;
  is_trusted: boolean;
  is_current: boolean;
  revoked_at: string | null;
  first_seen_at: string;
  last_seen_at: string;
}

interface VpnStatus {
  configured: boolean;
  available: boolean;
  status: string;
  message: string;
  peer_count?: number;
  active_peers?: number;
}

const card = 'glass-panel rounded-2xl p-5 space-y-4';

export const SecurityControls: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';
  const [mfa, setMfa] = useState<MfaStatus>({ enabled: false, recovery_codes_remaining: 0 });
  const [devices, setDevices] = useState<Device[]>([]);
  const [adminSessions, setAdminSessions] = useState<UserSession[]>([]);
  const [vpn, setVpn] = useState<VpnStatus | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDevices = useCallback(async () => {
    const result = await apiRequest<{ items: Device[] }>('/api/v1/devices');
    setDevices(result.data.items);
  }, []);

  const loadMfa = useCallback(async () => {
    const result = await apiRequest<MfaStatus>('/api/v1/auth/mfa/status');
    setMfa(result.data);
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    const [sessionsResult, vpnResult] = await Promise.all([
      apiRequest<{ items: UserSession[] }>('/api/v1/admin/sessions'),
      apiRequest<VpnStatus>('/api/v1/network/vpn-status'),
    ]);
    setAdminSessions(sessionsResult.data.items);
    setVpn(vpnResult.data);
  }, [isAdmin]);

  useEffect(() => {
    void Promise.all([loadDevices(), loadMfa(), loadAdminData()]).catch((error: unknown) => {
      if (error instanceof ApiClientError) notify('error', 'Security details unavailable', error.message);
    });
  }, [loadAdminData, loadDevices, loadMfa, notify]);

  const startMfa = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await apiRequest<{ secret: string; otpauth_uri: string }>('/api/v1/auth/mfa/setup', {
        method: 'POST',
        body: { current_password: password },
      });
      setSetup(result.data);
      setMfaCode('');
      notify('info', 'Authenticator setup started', 'Pending setup expires in 10 minutes.');
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'MFA setup failed', error.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmMfa = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await apiRequest<{ recovery_codes: string[] }>('/api/v1/auth/mfa/confirm', {
        method: 'POST',
        body: { code: mfaCode },
      });
      setRecoveryCodes(result.data.recovery_codes);
      setSetup(null);
      setPassword('');
      await loadMfa();
      notify('success', 'MFA enabled', 'Save the recovery codes somewhere secure.');
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Verification failed', error.message);
    } finally {
      setBusy(false);
    }
  };

  const disableMfa = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/v1/auth/mfa/disable', {
        method: 'POST',
        body: { current_password: password, code: mfaCode },
      });
      setMfa({ enabled: false, recovery_codes_remaining: 0 });
      setRecoveryCodes([]);
      setPassword('');
      setMfaCode('');
      notify('success', 'MFA disabled');
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Could not disable MFA', error.message);
    } finally {
      setBusy(false);
    }
  };

  const trustDevice = async (device: Device) => {
    if (!password) {
      notify('warning', 'Password required', 'Enter your current password to trust a device.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/v1/devices/${device.id}/trust`, {
        method: 'POST',
        body: { current_password: password, label: deviceLabel || device.label },
      });
      setPassword('');
      setDeviceLabel('');
      await loadDevices();
      notify('success', 'Device trusted', deviceLabel || device.label);
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Device update failed', error.message);
    } finally {
      setBusy(false);
    }
  };

  const revokeDevice = async (device: Device) => {
    setBusy(true);
    try {
      await apiRequest(`/api/v1/devices/${device.id}/revoke`, { method: 'POST' });
      await loadDevices();
      notify('success', 'Device revoked', 'Future sign-ins from this device ID will be rejected.');
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Device revocation failed', error.message);
    } finally {
      setBusy(false);
    }
  };

  const revokeSession = async (session: UserSession) => {
    setBusy(true);
    try {
      await apiRequest(`/api/v1/admin/sessions/${session.id}/revoke`, { method: 'POST' });
      await loadAdminData();
      notify('success', 'Session revoked', `${session.user?.email || session.ip_address}`);
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Session revocation failed', error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className={card}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Fingerprint className="h-4 w-4 text-cyan-300" /> Authenticator MFA
            </h2>
            <p className="text-xs text-slate-400 mt-1">Time-based codes work offline. Recovery codes are displayed once and stored as password hashes.</p>
          </div>
          <Badge tone={mfa.enabled ? 'emerald' : 'amber'}>{mfa.enabled ? 'Enabled' : 'Optional'}</Badge>
        </div>

        {mfa.enabled ? (
          <form onSubmit={disableMfa} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Current password" className="cyber-input" required />
            <input value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} placeholder="Authenticator / recovery code" className="cyber-input font-mono" required />
            <button type="submit" disabled={busy} className="btn-danger">Disable MFA</button>
            <p className="sm:col-span-3 text-[11px] text-slate-500">Unused recovery codes: {mfa.recovery_codes_remaining}</p>
          </form>
        ) : setup ? (
          <form onSubmit={confirmMfa} className="space-y-3">
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs">
              <p className="text-slate-300">Add this secret in your authenticator app:</p>
              <code className="block mt-2 break-all select-all text-cyan-200">{setup.secret}</code>
              <a className="inline-block mt-2 text-cyan-300 underline" href={setup.otpauth_uri}>Open authenticator app</a>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input inputMode="numeric" autoComplete="one-time-code" value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} placeholder="6-digit code" className="cyber-input font-mono" required />
              <button type="submit" disabled={busy} className="btn-primary shrink-0">Verify and enable</button>
            </div>
            <button type="button" className="text-xs text-slate-400 hover:text-white" onClick={() => setSetup(null)}>Cancel setup</button>
          </form>
        ) : (
          <form onSubmit={startMfa} className="flex flex-col sm:flex-row gap-3">
            <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Confirm current password" className="cyber-input" required />
            <button type="submit" disabled={busy} className="btn-primary shrink-0">Set up authenticator</button>
          </form>
        )}

        {recoveryCodes.length > 0 && (
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/5 p-4">
            <p className="text-xs font-semibold text-amber-200">Save these recovery codes now. They will not be shown again.</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
              {recoveryCodes.map((code) => <code key={code} className="rounded bg-black/20 p-2 text-center text-xs text-slate-100">{code}</code>)}
            </div>
            <button type="button" className="mt-3 text-xs text-slate-400 underline" onClick={() => setRecoveryCodes([])}>I saved them</button>
          </div>
        )}
      </section>

      <section className={card}>
        <div className="flex items-center gap-2">
          <Laptop className="h-4 w-4 text-emerald-300" />
          <h2 className="font-display text-base font-semibold text-white">Registered devices</h2>
        </div>
        <p className="text-xs text-slate-400">Device IDs are browser-generated identifiers, not hardware attestation. MFA remains the authentication factor.</p>
        <input value={deviceLabel} onChange={(event) => setDeviceLabel(event.target.value)} maxLength={100} placeholder="Trusted device label (e.g. Personal laptop)" className="cyber-input" />
        <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Current password to trust a device" className="cyber-input" />
        <div className="divide-y divide-slate-800/70">
          {devices.map((device) => (
            <div key={device.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-slate-100">{device.label} {device.is_current && <span className="text-cyan-300">(This browser)</span>}</p>
                <p className="text-slate-500 mt-1">{device.last_ip} · {parseUserAgent(device.user_agent)} · Last seen {formatDateTime(device.last_seen_at)}</p>
              </div>
              {device.revoked_at ? <Badge tone="rose">Revoked</Badge> : (
                <div className="flex gap-2">
                  {!device.is_trusted && <button disabled={busy} className="btn-secondary !py-1.5" onClick={() => void trustDevice(device)}>Trust</button>}
                  <button disabled={busy} className="btn-danger !py-1.5" onClick={() => void revokeDevice(device)}>Revoke</button>
                </div>
              )}
            </div>
          ))}
          {devices.length === 0 && <p className="py-3 text-xs text-slate-500">No device sign-ins have been recorded yet.</p>}
        </div>
      </section>

      {isAdmin && (
        <>
          <section className={card}>
            <div className="flex items-center gap-2">
              <RadioTower className="h-4 w-4 text-cyan-300" />
              <h2 className="font-display text-base font-semibold text-white">WireGuard status</h2>
              {vpn && <Badge tone={vpn.available ? 'emerald' : 'amber'}>{vpn.status}</Badge>}
            </div>
            <p className="text-xs text-slate-400">{vpn?.message || 'Checking configured VPN interface…'}</p>
            {vpn?.available && <p className="font-mono text-xs text-slate-300">Peers: {vpn.active_peers}/{vpn.peer_count} active</p>}
            <p className="text-[11px] text-slate-500">Read-only status. SecureNet does not create WireGuard tunnels or change host firewall rules.</p>
          </section>

          <section className={card}>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-300" />
              <h2 className="font-display text-base font-semibold text-white">Active user sessions ({adminSessions.length})</h2>
            </div>
            <div className="divide-y divide-slate-800/70">
              {adminSessions.map((session) => (
                <div key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <p className="text-slate-100">{session.user?.full_name || session.user?.email || `User ${session.user_id}`} · {session.ip_address}</p>
                    <p className="text-slate-500 mt-1">Started {formatDateTime(session.login_at)} · Last activity {formatDateTime(session.last_seen_at)} · Expires {formatDateTime(session.expires_at)}</p>
                  </div>
                  <button disabled={busy} className="btn-danger !py-1.5" onClick={() => void revokeSession(session)}>Revoke</button>
                </div>
              ))}
              {adminSessions.length === 0 && <p className="py-3 text-xs text-slate-500">No active sessions.</p>}
            </div>
          </section>
        </>
      )}
    </>
  );
};
