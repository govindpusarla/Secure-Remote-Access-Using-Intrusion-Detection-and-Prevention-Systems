import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ExternalLink, History, ShieldCheck, ServerCrash } from 'lucide-react';
import { Badge, Modal } from './ui/Primitives';
import { formatDateTime } from '../lib/format';
import type { LabResource } from '../types';

interface LabAccessModalProps {
  resource: LabResource | null;
  onClose: () => void;
}

export const LabAccessModal: React.FC<LabAccessModalProps> = ({ resource, onClose }) => {
  if (!resource) {
    return <Modal open={false} onClose={onClose} title="" children={null} />;
  }

  const isServerOnline = resource.server_available === true;
  const endpointUrl = resource.internal_url?.trim();
  const safeExternalUrl = endpointUrl && (endpointUrl.startsWith('http://') || endpointUrl.startsWith('https://'));

  const handleOpenLab = () => {
    if (safeExternalUrl && isServerOnline) {
      window.open(endpointUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={isServerOnline ? 'Secure Access Granted' : 'Authorization Verified — Server Unavailable'}
      subtitle={
        resource.access_log_id
          ? `Recorded as Access Event #${resource.access_log_id} in the SecureNet database.`
          : 'This access event has been logged to the SecureNet audit trail.'
      }
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* Status Banner */}
        {isServerOnline ? (
          <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">{resource.name}</p>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                RBAC verified ({resource.granted_via === 'approved_request' ? 'Approved Request' : 'Role Authorized'}) •{' '}
                {resource.server_message || 'Laboratory server is online.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-amber-400/45 bg-amber-500/12 p-4 flex items-start gap-3">
            <ServerCrash className="h-6 w-6 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">{resource.name}</p>
              <p className="text-xs text-amber-100/90 mt-0.5 leading-relaxed">
                <strong>Your authorization succeeded</strong>, but the remote laboratory server is currently{' '}
                <strong>{resource.server_status || 'unavailable'}</strong>. {resource.server_message}
              </p>
            </div>
          </div>
        )}

        {/* Real DB Verification Details Grid */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-0.5">Student / User</p>
            <p className="font-semibold text-slate-100 truncate">
              {resource.student_name || 'Verified User'}{' '}
              {resource.student_id && <span className="font-mono text-slate-400">(ID #{resource.student_id})</span>}
            </p>
          </div>
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-0.5">Role / Clearance</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <Badge tone="cyan">{resource.user_role || resource.required_role}</Badge>
              <span className="text-[11px] text-slate-400">→ {resource.required_role}+</span>
            </div>
          </div>
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-0.5">Session ID</p>
            <p className="font-mono font-semibold text-cyan-300">
              {resource.session_id ? `SES-${resource.session_id}` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
            <p className="text-slate-400 mb-0.5">Access Timestamp</p>
            <p className="font-mono text-slate-200">{formatDateTime(resource.accessed_at)}</p>
          </div>
        </div>

        {/* Endpoint Box */}
        <div className="rounded-xl bg-[#0b1120] border border-slate-800 p-3.5 text-xs font-mono space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Configured Endpoint URL:</span>
            <Badge tone={isServerOnline ? 'emerald' : 'amber'}>
              {isServerOnline ? 'Online' : 'Unreachable'}
            </Badge>
          </div>
          <p className="text-cyan-300 break-all">{endpointUrl || 'Not configured'}</p>
          <p className="text-slate-500 pt-1 text-[11px]">
            Type: {resource.resource_type} • Session Expires: {formatDateTime(resource.session_expires_at)}
          </p>
        </div>

        {!isServerOnline && (
          <div className="rounded-xl border border-slate-700/80 bg-[#0d1424] px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-slate-300">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              In a campus deployment, ensure the lab host is online or update its reachable URL in{' '}
              <strong>Lab Resources</strong>. You can still inspect the verified session gate below.
            </span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          {safeExternalUrl && isServerOnline ? (
            <button onClick={handleOpenLab} className="btn-primary flex-1">
              Open Laboratory
              <ExternalLink className="h-4 w-4" />
            </button>
          ) : (
            <button
              disabled
              className="btn-secondary flex-1 opacity-60 cursor-not-allowed"
              title="External laboratory server is currently unavailable"
            >
              <ServerCrash className="h-4 w-4 text-amber-300" />
              Laboratory Unavailable
            </button>
          )}

          <Link
            to={resource.launch_url || `/lab-session/${resource.id}`}
            onClick={onClose}
            className="btn-secondary justify-center"
          >
            <ShieldCheck className="h-4 w-4 text-cyan-300" />
            Verified Gate
          </Link>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
          <Link to="/access-history" onClick={onClose} className="text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1.5">
            <History className="h-3.5 w-3.5" />
            View My Access History
          </Link>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            Close Window
          </button>
        </div>
      </div>
    </Modal>
  );
};
