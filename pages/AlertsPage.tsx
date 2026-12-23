import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, RefreshCw, Search, ShieldAlert, ShieldBan } from 'lucide-react';
import { Badge, EmptyState, Modal, PaginationBar } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, buildQuery } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { IdsAlert, PaginatedResponse, Pagination } from '../types';

export const AlertsPage: React.FC = () => {
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<IdsAlert[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<IdsAlert | null>(null);
  const [blockTarget, setBlockTarget] = useState<IdsAlert | null>(null);
  const [blockMinutes, setBlockMinutes] = useState(30);
  const [blocking, setBlocking] = useState(false);

  const [filters, setFilters] = useState({
    severity: '',
    status: '',
    source_ip: searchParams.get('source_ip') || '',
    signature: searchParams.get('signature') || '',
    page: 1,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery({
        severity: filters.severity,
        status: filters.status,
        source_ip: filters.source_ip.trim(),
        signature: filters.signature.trim(),
        page: filters.page,
        per_page: 15,
      });
      const res = await apiRequest<PaginatedResponse<IdsAlert>>(`/api/v1/alerts${qs}`);
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Failed to load alerts', err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refreshAlerts = () => void load();
    window.addEventListener('securenet:alert', refreshAlerts);
    return () => window.removeEventListener('securenet:alert', refreshAlerts);
  }, [load]);

  const updateStatus = async (alert: IdsAlert, status: 'acknowledged' | 'resolved') => {
    try {
      const res = await apiRequest<IdsAlert>(`/api/v1/alerts/${alert.id}`, {
        method: 'PATCH',
        body: { status },
      });
      notify('success', `Alert #${alert.id} ${status}`);
      if (selected?.id === alert.id) setSelected(res.data);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Update failed', err.message);
    }
  };

  const handleBlockSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTarget) return;
    setBlocking(true);
    try {
      await apiRequest(`/api/v1/alerts/${blockTarget.id}/block-source`, {
        method: 'POST',
        body: { duration_minutes: Number(blockMinutes) },
      });
      notify('success', 'Source IP blocked', `${blockTarget.source_ip} blocked for ${blockMinutes} minutes.`);
      setBlockTarget(null);
      setSelected(null);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Block failed', err.message);
    } finally {
      setBlocking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-rose-300/85">Suricata &amp; Login Guard Telemetry</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">IDS Alerts Center</h1>
        </div>
        <button onClick={() => void load()} className="btn-secondary !py-2 !px-3.5 !text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={filters.signature}
            onChange={(e) => setFilters({ ...filters, signature: e.target.value, page: 1 })}
            placeholder="Search signature..."
            className="cyber-input pl-9 !py-2 text-xs"
          />
        </div>
        <input
          value={filters.source_ip}
          onChange={(e) => setFilters({ ...filters, source_ip: e.target.value, page: 1 })}
          placeholder="Filter source IP..."
          className="cyber-input !py-2 font-mono text-xs"
        />
        <select
          value={filters.severity}
          onChange={(e) => setFilters({ ...filters, severity: e.target.value, page: 1 })}
          className="cyber-select text-xs"
        >
          <option value="">All severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
          className="cyber-select text-xs"
        >
          <option value="">All statuses</option>
          <option value="new">New</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {/* Table */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Loading intrusion alerts…</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert className="h-6 w-6" />}
            title="No alerts match these filters"
            description="Adjust your search criteria or wait for Suricata / brute-force telemetry."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800/80">
                  <th className="table-head px-5 py-3.5">Alert Signature</th>
                  <th className="table-head px-5 py-3.5">Source → Dest</th>
                  <th className="table-head px-5 py-3.5">Severity / Risk</th>
                  <th className="table-head px-5 py-3.5">Status</th>
                  <th className="table-head px-5 py-3.5">Action</th>
                  <th className="table-head px-5 py-3.5">Time</th>
                  <th className="table-head px-5 py-3.5 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/55 text-xs">
                {items.map((al) => (
                  <tr key={al.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-3.5 max-w-xs">
                      <p className="font-semibold text-slate-100 truncate">{al.signature}</p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{al.category || 'IDS Event'}</p>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-slate-300 whitespace-nowrap">
                      <span className="text-rose-200">{al.source_ip}</span>
                      <span className="text-slate-600 mx-1">→</span>
                      <span>{al.destination_ip}</span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={
                            (al.display_severity || al.severity) === 'critical'
                              ? 'rose'
                              : al.severity === 'high'
                                ? 'amber'
                                : al.severity === 'medium'
                                  ? 'amber'
                                  : 'cyan'
                          }
                        >
                          {al.display_severity || al.severity}
                        </Badge>
                        <span className="font-mono text-[11px] text-slate-400">{al.risk_score}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={al.status === 'new' ? 'rose' : al.status === 'acknowledged' ? 'amber' : 'emerald'}>
                        {al.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                      {al.action_taken.replace(/_/g, ' ')}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {formatDateTime(al.alert_time)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button onClick={() => setSelected(al)} className="btn-secondary !p-1.5" title="Inspect alert">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {al.status !== 'resolved' && (
                          <button
                            onClick={() => void updateStatus(al, 'resolved')}
                            className="btn-secondary !p-1.5 hover:!text-emerald-300"
                            title="Mark resolved"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setBlockTarget(al);
                            setBlockMinutes(30);
                          }}
                          className="btn-danger !p-1.5"
                          title="Block source IP"
                        >
                          <ShieldBan className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar pagination={pagination} onPageChange={(p) => setFilters({ ...filters, page: p })} />
      </div>

      {/* Detail Modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Alert #${selected.id} Details` : ''}
        subtitle={selected?.signature}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-obsidian-950/70 border border-slate-800 p-3">
                <p className="text-slate-400 mb-1">Source IP</p>
                <p className="font-mono font-semibold text-rose-300">{selected.source_ip}</p>
              </div>
              <div className="rounded-xl bg-obsidian-950/70 border border-slate-800 p-3">
                <p className="text-slate-400 mb-1">Destination</p>
                <p className="font-mono text-slate-200">{selected.destination_ip}</p>
              </div>
              <div className="rounded-xl bg-obsidian-950/70 border border-slate-800 p-3">
                <p className="text-slate-400 mb-1">Risk Score</p>
                <p className="font-mono font-semibold text-white">{selected.risk_score} / 100</p>
              </div>
              <div className="rounded-xl bg-obsidian-950/70 border border-slate-800 p-3">
                <p className="text-slate-400 mb-1">Protocol / Ports</p>
                <p className="font-mono text-slate-200">
                  {selected.protocol || '—'} {selected.source_port ?? ''}→{selected.destination_port ?? ''}
                </p>
              </div>
              <div className="rounded-xl bg-obsidian-950/70 border border-slate-800 p-3">
                <p className="text-slate-400 mb-1">Response Taken</p>
                <p className="font-mono text-cyan-300">{selected.action_taken}</p>
              </div>
              <div className="rounded-xl bg-obsidian-950/70 border border-slate-800 p-3">
                <p className="text-slate-400 mb-1">Detected</p>
                <p className="font-mono text-slate-200">{formatDateTime(selected.alert_time)}</p>
              </div>
            </div>

            {selected.raw_json && (
              <div>
                <p className="text-xs font-medium text-slate-300 mb-1.5">Raw Suricata / Event JSON</p>
                <pre className="rounded-2xl bg-obsidian-950 border border-slate-800 p-4 text-[11px] font-mono text-cyan-200/90 overflow-x-auto max-h-60">
                  {JSON.stringify(selected.raw_json, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              {selected.status === 'new' && (
                <button onClick={() => void updateStatus(selected, 'acknowledged')} className="btn-secondary !text-xs">
                  Acknowledge
                </button>
              )}
              {selected.status !== 'resolved' && (
                <button onClick={() => void updateStatus(selected, 'resolved')} className="btn-primary !text-xs">
                  Resolve Alert
                </button>
              )}
              <button
                onClick={() => {
                  setBlockTarget(selected);
                  setBlockMinutes(30);
                }}
                className="btn-danger !text-xs"
              >
                <ShieldBan className="h-3.5 w-3.5" />
                Block Source IP
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Block Source Modal */}
      <Modal
        open={!!blockTarget}
        onClose={() => setBlockTarget(null)}
        title="Block Source IP Address"
        subtitle={blockTarget ? `Create an active IPS block for ${blockTarget.source_ip}` : ''}
      >
        <form onSubmit={handleBlockSource} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Block Duration (minutes)</label>
            <input
              type="number"
              min={1}
              max={525600}
              value={blockMinutes}
              onChange={(e) => setBlockMinutes(Number(e.target.value))}
              className="cyber-input font-mono"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBlockTarget(null)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={blocking} className="btn-danger">
              {blocking ? 'Blocking…' : 'Confirm IPS Block'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
