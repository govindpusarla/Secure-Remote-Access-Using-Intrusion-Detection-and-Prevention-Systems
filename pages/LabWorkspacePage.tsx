import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  LogOut,
  ServerCrash,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { LabResource } from '../types';

export const LabWorkspacePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [resource, setResource] = useState<LabResource | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [remaining, setRemaining] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const res = await apiRequest<LabResource>(`/api/v1/resources/${id}/verify-launch`);
        if (active) setResource(res.data);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError) {
          setError({ status: err.status, message: err.message });
        } else {
          setError({ status: 500, message: 'Failed to verify laboratory access.' });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  // Live session expiration countdown
  useEffect(() => {
    if (!resource?.session_expires_at) return;
    const expiryMs = new Date(resource.session_expires_at).getTime();
    const tick = () => {
      const diffSec = Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
      if (diffSec === 0) {
        setRemaining('Expired');
        void logout().then(() => navigate('/login', { replace: true }));
        return;
      }
      const h = Math.floor(diffSec / 3600);
      const m = Math.floor((diffSec % 3600) / 60);
      const s = diffSec % 60;
      setRemaining(`${h}h ${m}m ${s}s`);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [resource?.session_expires_at, logout, navigate]);

  if (loading) {
    return (
      <div className="glass-panel rounded-2xl p-12 text-center space-y-3">
        <div className="h-10 w-10 mx-auto rounded-full border-2 border-cyan-400/25 border-t-cyan-400 animate-spin" />
        <p className="text-xs font-mono text-slate-400 uppercase tracking-wider">
          Verifying authentication, session expiry &amp; RBAC…
        </p>
      </div>
    );
  }

  if (error || !resource) {
    return (
      <div className="max-w-xl mx-auto glass-panel rounded-2xl p-8 text-center space-y-4">
        <div className="h-14 w-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400">
          <ShieldBan className="h-7 w-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-white">
          {error?.status === 401 ? 'Session Expired or Invalid' : 'Access Denied (HTTP 403)'}
        </h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          {error?.message || 'You are not authorized to access this laboratory resource.'}
        </p>
        <p className="text-xs font-mono text-slate-500">
          This unauthorized direct-access attempt has been recorded in the SecureNet audit trail.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link to="/dashboard" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
          <Link to="/access-requests" className="btn-primary">
            Request Approval
          </Link>
        </div>
      </div>
    );
  }

  const isOnline = resource.server_available === true;
  const safeUrl =
    resource.internal_url &&
    (resource.internal_url.startsWith('http://') || resource.internal_url.startsWith('https://'));

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link to="/resources" className="btn-secondary !py-2 !px-3.5 !text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Labs
        </Link>
        <button
          onClick={async () => {
            await logout();
            navigate('/login', { replace: true });
          }}
          className="btn-danger !py-2 !px-3.5 !text-xs"
        >
          <LogOut className="h-3.5 w-3.5" />
          End Session &amp; Logout
        </button>
      </div>

      <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                Verified Remote Lab Gateway
              </p>
              <h1 className="font-display text-2xl font-bold text-white mt-0.5">{resource.name}</h1>
              <p className="text-xs text-slate-400 mt-1">{resource.description}</p>
            </div>
          </div>

          <div className="rounded-xl bg-[#0d1424] border border-slate-800 px-3.5 py-2 text-right">
            <p className="text-[10px] font-mono text-slate-400 flex items-center gap-1 justify-end">
              <Clock className="h-3 w-3 text-cyan-300" />
              Session Expires In
            </p>
            <p className="font-mono text-sm font-bold text-cyan-300 mt-0.5">{remaining || '…'}</p>
          </div>
        </div>

        {/* Real server reachability banner */}
        {isOnline ? (
          <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-white">Laboratory Server Online</p>
              <p className="text-emerald-200/90 mt-0.5">{resource.server_message}</p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-amber-400/45 bg-amber-500/12 p-4 flex items-start gap-3">
            <ServerCrash className="h-6 w-6 text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-white">Laboratory Server Unavailable</p>
              <p className="text-amber-100/90 mt-0.5 leading-relaxed">
                Your session and role are authorized, but the backend probe could not reach{' '}
                <code className="font-mono text-amber-200">{resource.internal_url || 'configured endpoint'}</code>.
                Please contact an administrator or retry once the lab server is running.
              </p>
            </div>
          </div>
        )}

        {/* Logged Access Record */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-1">Student ID</p>
            <p className="font-mono font-semibold text-white">#{resource.student_id}</p>
          </div>
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-1">User Name</p>
            <p className="font-semibold text-white truncate">{resource.student_name}</p>
          </div>
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-1">Session ID</p>
            <p className="font-mono font-semibold text-cyan-300">SES-{resource.session_id}</p>
          </div>
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-1">Access Status</p>
            <Badge tone="emerald">Allowed</Badge>
          </div>
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-1">User Role</p>
            <Badge tone="cyan">{resource.user_role}</Badge>
          </div>
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-1">Verified At</p>
            <p className="font-mono text-slate-200">{formatDateTime(resource.accessed_at)}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <Link to="/access-history" className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1.5">
            <History className="h-3.5 w-3.5" />
            View Access History
          </Link>

          {safeUrl && isOnline ? (
            <a
              href={resource.internal_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              Open Laboratory
              <ExternalLink className="h-4 w-4" />
            </a>
          ) : (
            <button disabled className="btn-secondary opacity-60 cursor-not-allowed">
              <ServerCrash className="h-4 w-4 text-amber-300" />
              Server Currently Unavailable
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
