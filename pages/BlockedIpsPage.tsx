import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw, Search, ShieldBan, ShieldCheck } from 'lucide-react';
import { Badge, EmptyState, Modal, PaginationBar } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, buildQuery } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { BlockedIP, PaginatedResponse, Pagination } from '../types';

export const BlockedIpsPage: React.FC = () => {
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<BlockedIP[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('true');
  const [sourceFilter, setSourceFilter] = useState('');
  const [ipSearch, setIpSearch] = useState(searchParams.get('ip') || '');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ ip_address: '', reason: '', duration_minutes: 30 });
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery({ active: activeFilter, source: sourceFilter, ip_address: ipSearch.trim(), page, per_page: 15 });
      const res = await apiRequest<PaginatedResponse<BlockedIP>>(`/api/v1/blocked-ips${qs}`);
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Failed to load blocked IPs', err.message);
    } finally {
      setLoading(false);
    }
  }, [activeFilter, sourceFilter, ipSearch, page, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleManualBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/v1/blocked-ips', {
        method: 'POST',
        body: {
          ip_address: form.ip_address.trim(),
          reason: form.reason.trim() || 'Blocked by administrator',
          duration_minutes: Number(form.duration_minutes),
        },
      });
      notify('success', 'IP blocked', `${form.ip_address} is now blocked by the IPS.`);
      setModalOpen(false);
      setForm({ ip_address: '', reason: '', duration_minutes: 30 });
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Could not block IP', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnblock = async (block: BlockedIP) => {
    try {
      await apiRequest(`/api/v1/blocked-ips/${block.id}/unblock`, { method: 'POST' });
      notify('success', 'IP unblocked', `${block.ip_address} removed from active blocks.`);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Unblock failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-amber-300/85">Intrusion Prevention Firewall</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">Blocked IP Addresses</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => void load()} className="btn-secondary !py-2 !px-3.5 !text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button onClick={() => setModalOpen(true)} className="btn-primary !py-2 !text-xs">
            <Plus className="h-4 w-4" />
            Block IP Manually
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={ipSearch}
            onChange={(e) => {
              setIpSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by IP address..."
            className="cyber-input !py-2 pl-9 text-xs font-mono"
          />
        </div>
        <select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value);
            setPage(1);
          }}
          className="cyber-select text-xs"
        >
          <option value="true">Active Blocks Only</option>
          <option value="false">Inactive / Expired</option>
          <option value="">All Blocks</option>
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value);
            setPage(1);
          }}
          className="cyber-select text-xs"
        >
          <option value="">All Sources</option>
          <option value="auto_ids">Auto (Suricata IDS)</option>
          <option value="auto_login">Auto (Brute-Force Login)</option>
          <option value="manual">Manual (Admin)</option>
        </select>
      </div>

      {/* Table */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Loading firewall rules…</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6 text-emerald-400" />}
            title="No blocked IP entries"
            description="No IP addresses match this filter. Active intrusions are automatically blocked here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800/80">
                  <th className="table-head px-5 py-3.5">IP Address</th>
                  <th className="table-head px-5 py-3.5">Reason</th>
                  <th className="table-head px-5 py-3.5">Source</th>
                  <th className="table-head px-5 py-3.5">Status</th>
                  <th className="table-head px-5 py-3.5">Blocked At</th>
                  <th className="table-head px-5 py-3.5">Expires</th>
                  <th className="table-head px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/55 text-xs">
                {items.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-3.5 font-mono font-semibold text-rose-200 whitespace-nowrap">{b.ip_address}</td>
                    <td className="px-5 py-3.5 text-slate-300 max-w-xs truncate">{b.reason}</td>
                    <td className="px-5 py-3.5">
                      <Badge tone={b.source === 'auto_ids' ? 'rose' : b.source === 'auto_login' ? 'amber' : 'cyan'}>
                        {b.source.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={b.is_active ? 'rose' : 'slate'}>{b.is_active ? 'active' : 'released'}</Badge>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">{formatDateTime(b.blocked_at)}</td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">{formatDateTime(b.expires_at)}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {b.is_active ? (
                        <button onClick={() => void handleUnblock(b)} className="btn-secondary !py-1.5 !px-3 !text-xs hover:!text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Unblock
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-500">Released</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Manual IP Block"
        subtitle="Allowlisted addresses (such as localhost) are protected and cannot be blocked."
      >
        <form onSubmit={handleManualBlock} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">IPv4 or IPv6 Address</label>
            <input
              value={form.ip_address}
              onChange={(e) => setForm({ ...form, ip_address: e.target.value })}
              placeholder="203.0.113.25"
              className="cyber-input font-mono"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Reason</label>
            <input
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Suspicious port scanning activity"
              className="cyber-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Duration (minutes)</label>
            <input
              type="number"
              min={1}
              max={525600}
              value={form.duration_minutes}
              onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })}
              className="cyber-input font-mono"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-danger">
              <ShieldBan className="h-4 w-4" />
              {submitting ? 'Applying…' : 'Block Address'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
