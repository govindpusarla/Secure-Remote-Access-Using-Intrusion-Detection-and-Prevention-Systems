import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Badge, EmptyState, Modal, PaginationBar } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, buildQuery } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { AccessRequestItem, CatalogResource, PaginatedResponse, Pagination } from '../types';

export const AccessRequestsPage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [requests, setRequests] = useState<AccessRequestItem[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [catalog, setCatalog] = useState<CatalogResource[]>([]);
  const [statusFilter, setStatusFilter] = useState(isAdmin ? 'pending' : '');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [requestTarget, setRequestTarget] = useState<CatalogResource | null>(null);
  const [justification, setJustification] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<{ item: AccessRequestItem; mode: 'approve' | 'reject' } | null>(null);
  const [durationHours, setDurationHours] = useState(24);
  const [reviewNote, setReviewNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery({ status: statusFilter, page, per_page: 20 });
      const tasks: Promise<void>[] = [
        apiRequest<PaginatedResponse<AccessRequestItem>>(`/api/v1/access-requests${qs}`).then((res) => {
          setRequests(res.data.items);
          setPagination(res.data.pagination);
        }),
      ];
      if (!isAdmin) {
        tasks.push(
          apiRequest<{ items: CatalogResource[] }>('/api/v1/access-requests/catalog').then((res) => {
            setCatalog(res.data.items);
          })
        );
      }
      await Promise.all(tasks);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Load failed', err.message);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, statusFilter, page, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestTarget) return;
    setSubmitting(true);
    try {
      await apiRequest('/api/v1/access-requests', {
        method: 'POST',
        body: { resource_id: requestTarget.id, justification: justification.trim() || 'Coursework lab access' },
      });
      notify('success', 'Request submitted', `Administrators were notified of your request for ${requestTarget.name}.`);
      setRequestTarget(null);
      setJustification('');
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Request failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmitting(true);
    const { item, mode } = reviewTarget;
    try {
      await apiRequest(`/api/v1/access-requests/${item.id}/${mode}`, {
        method: 'POST',
        body:
          mode === 'approve'
            ? { duration_hours: Number(durationHours), review_note: reviewNote.trim() || 'Approved for academic use' }
            : { review_note: reviewNote.trim() || 'Insufficient justification' },
      });
      notify(
        mode === 'approve' ? 'success' : 'warning',
        mode === 'approve' ? 'Request approved' : 'Request rejected',
        `${item.user_name} was notified automatically.`
      );
      setReviewTarget(null);
      setReviewNote('');
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Review failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const launchApprovedLab = async (resourceId: number, name: string) => {
    try {
      await apiRequest(`/api/v1/resources/${resourceId}/access`, { method: 'POST' });
      notify('success', 'Secure access granted', `Verified entry to ${name} logged in audit trail.`);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Access denied', err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85 flex items-center gap-2">
            <ClipboardCheck className="h-3.5 w-3.5" />
            Secure Access Workflow
          </p>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold text-white tracking-tight mt-1">
            {isAdmin ? 'Access Requests Approval Queue' : 'Lab Access Requests'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {isAdmin
              ? 'Approve or reject student & faculty requests for protected remote lab resources.'
              : 'Request temporary elevated access to restricted labs and track approval notifications.'}
          </p>
        </div>
        <button onClick={() => void load()} className="btn-secondary !py-2 !px-3.5 !text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Student / Faculty: Full Institutional Lab Catalog */}
      {!isAdmin && (
        <div>
          <h2 className="font-display text-base font-semibold text-white mb-3 flex items-center gap-2">
            <Server className="h-4 w-4 text-cyan-300" />
            Institutional Laboratory Catalog ({catalog.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalog.map((res) => {
              const latest = res.latest_request;
              const isPending = latest?.status === 'pending';
              const isGranted = latest?.is_grant_active;
              return (
                <div key={res.id} className="glass-card rounded-2xl p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <Badge tone={res.role_allowed ? 'emerald' : res.required_role === 'faculty' ? 'cyan' : 'rose'}>
                        {res.role_allowed ? 'Role Authorized' : `${res.required_role} tier`}
                      </Badge>
                      {isPending && <Badge tone="amber">Pending</Badge>}
                      {!res.role_allowed && isGranted && <Badge tone="emerald">Approved</Badge>}
                    </div>
                    <h3 className="font-display text-sm font-semibold text-white">{res.name}</h3>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{res.description}</p>
                    {!res.role_allowed && isGranted && latest?.expires_at && (
                      <p className="text-[10px] font-mono text-emerald-300 mt-2">
                        Access expires {formatDateTime(latest.expires_at)}
                      </p>
                    )}
                  </div>

                  {res.role_allowed || isGranted ? (
                    <button
                      onClick={() => void launchApprovedLab(res.id, res.name)}
                      className="btn-primary !py-2 !text-xs w-full"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Request Secure Access
                    </button>
                  ) : isPending ? (
                    <button disabled className="btn-secondary !py-2 !text-xs w-full opacity-75">
                      <Clock className="h-3.5 w-3.5 text-amber-300" />
                      Awaiting Admin Approval
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setRequestTarget(res);
                        setJustification('');
                      }}
                      className="btn-secondary !py-2 !text-xs w-full hover:!border-cyan-400/60"
                    >
                      <Lock className="h-3.5 w-3.5 text-cyan-300" />
                      Request Approval
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: '', label: 'All Requests' },
          { id: 'pending', label: 'Pending' },
          { id: 'approved', label: 'Approved' },
          { id: 'rejected', label: 'Rejected' },
        ].map((f) => (
          <button
            key={f.id || 'all'}
            onClick={() => {
              setStatusFilter(f.id);
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              statusFilter === f.id
                ? 'bg-[#263349] border-slate-500/70 text-white'
                : 'bg-[#131b2c] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Requests Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading access requests…</div>
        ) : requests.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6" />}
            title="No access requests found"
            description={
              isAdmin
                ? 'When students or faculty request restricted lab access, they appear here for review.'
                : 'Use the catalog above to request access to any restricted laboratory resource.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800/80">
                  {isAdmin && <th className="table-head px-5 py-3.5">Requester</th>}
                  <th className="table-head px-5 py-3.5">Lab Resource</th>
                  <th className="table-head px-5 py-3.5">Justification</th>
                  <th className="table-head px-5 py-3.5">Status</th>
                  <th className="table-head px-5 py-3.5">Requested</th>
                  <th className="table-head px-5 py-3.5">Expires / Note</th>
                  {isAdmin && <th className="table-head px-5 py-3.5 text-right">Decision</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/55 text-xs">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/25 transition-colors">
                    {isAdmin && (
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-100">{r.user_name}</p>
                        <p className="text-[11px] font-mono text-slate-400">{r.user_email} • {r.user_role}</p>
                      </td>
                    )}
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-100">{r.resource_name}</p>
                      <p className="text-[10px] font-mono text-slate-400 uppercase">{r.resource_required_role} tier</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-300 max-w-xs truncate">{r.justification}</td>
                    <td className="px-5 py-3.5">
                      <Badge tone={r.status === 'approved' ? 'emerald' : r.status === 'rejected' ? 'rose' : 'amber'}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {formatDateTime(r.requested_at)}
                    </td>
                    <td className="px-5 py-3.5 text-[11px] text-slate-400 max-w-xs truncate">
                      {r.status === 'approved' && r.expires_at
                        ? `Expires ${formatDateTime(r.expires_at)}`
                        : r.review_note || '—'}
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {r.status === 'pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setReviewTarget({ item: r, mode: 'approve' });
                                setDurationHours(24);
                                setReviewNote('');
                              }}
                              className="btn-secondary !py-1.5 !px-2.5 !text-xs hover:!text-emerald-300 hover:!border-emerald-500/50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                setReviewTarget({ item: r, mode: 'reject' });
                                setReviewNote('');
                              }}
                              className="btn-danger !py-1.5 !px-2.5 !text-xs"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-mono text-slate-500">Reviewed</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>

      {/* Student Request Modal */}
      <Modal
        open={!!requestTarget}
        onClose={() => setRequestTarget(null)}
        title={`Request Access: ${requestTarget?.name ?? ''}`}
        subtitle="Explain why you need temporary access. An administrator will review and notify you."
      >
        <form onSubmit={handleSubmitRequest} className="space-y-4">
          <textarea
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
            placeholder="e.g., Need Kubernetes lab access for final-year cybersecurity project testing."
            className="cyber-input min-h-[100px]"
            required
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRequestTarget(null)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary">
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Submitting…' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin Review Modal */}
      <Modal
        open={!!reviewTarget}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget?.mode === 'approve' ? 'Approve Access Request' : 'Reject Access Request'}
        subtitle={
          reviewTarget
            ? `${reviewTarget.item.user_name} → ${reviewTarget.item.resource_name}`
            : ''
        }
      >
        <form onSubmit={handleReview} className="space-y-4">
          {reviewTarget?.mode === 'approve' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Access Grant Duration (hours)</label>
              <input
                type="number"
                min={1}
                max={720}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="cyber-input font-mono"
                required
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Review Note (sent to user)</label>
            <textarea
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={
                reviewTarget?.mode === 'approve'
                  ? 'Approved for lab practical session.'
                  : 'Please request through your faculty advisor.'
              }
              className="cyber-input min-h-[84px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReviewTarget(null)} className="btn-secondary">Cancel</button>
            <button
              type="submit"
              disabled={submitting}
              className={reviewTarget?.mode === 'approve' ? 'btn-primary' : 'btn-danger'}
            >
              {submitting
                ? 'Saving…'
                : reviewTarget?.mode === 'approve'
                  ? 'Confirm Approval'
                  : 'Confirm Rejection'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
