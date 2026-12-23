import React, { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { Badge, EmptyState, PaginationBar } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, buildQuery } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { AccessLog, PaginatedResponse, Pagination } from '../types';

export const AccessHistoryPage: React.FC = () => {
  const { notify } = useToast();
  const [items, setItems] = useState<AccessLog[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [resultFilter, setResultFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery({ result: resultFilter, page, per_page: 20 });
      const res = await apiRequest<PaginatedResponse<AccessLog>>(`/api/v1/resources/my-access-history${qs}`);
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Load failed', err.message);
    } finally {
      setLoading(false);
    }
  }, [resultFilter, page, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85 flex items-center gap-2">
            <History className="h-3.5 w-3.5" />
            Personal Audit Trail
          </p>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold text-white tracking-tight mt-1">
            My Laboratory Access History
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Every authorized and denied remote laboratory verification recorded in the database.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={resultFilter}
            onChange={(e) => {
              setResultFilter(e.target.value);
              setPage(1);
            }}
            className="cyber-select text-xs"
          >
            <option value="">All decisions</option>
            <option value="allowed">Allowed</option>
            <option value="denied">Denied</option>
          </select>
          <button onClick={() => void load()} className="btn-secondary !py-2 !px-3.5 !text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading your access history…</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" />}
            title="No access events recorded yet"
            description="Click 'Request Secure Access' on any laboratory resource to log and verify access."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800/80">
                  <th className="table-head px-5 py-3.5">Student ID</th>
                  <th className="table-head px-5 py-3.5">Laboratory</th>
                  <th className="table-head px-5 py-3.5">Role</th>
                  <th className="table-head px-5 py-3.5">Session ID</th>
                  <th className="table-head px-5 py-3.5">Status</th>
                  <th className="table-head px-5 py-3.5">Details</th>
                  <th className="table-head px-5 py-3.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/55 text-xs">
                {items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/25 transition-colors">
                    <td className="px-5 py-3 font-mono text-slate-300">#{log.user_id ?? '—'}</td>
                    <td className="px-5 py-3 font-medium text-slate-100">{log.resource_name || `Lab #${log.resource_id}`}</td>
                    <td className="px-5 py-3">
                      <Badge tone="cyan">{log.user_role || 'student'}</Badge>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-cyan-300">
                      {log.session_id ? `SES-${log.session_id}` : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={log.result === 'allowed' ? 'emerald' : 'rose'}>{log.result}</Badge>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-400">
                      {log.reason ? log.reason.replace(/_/g, ' ') : log.action}
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>
    </div>
  );
};
