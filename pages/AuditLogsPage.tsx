import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, KeyRound, RefreshCw, Search, Server } from 'lucide-react';
import { Badge, EmptyState, PaginationBar } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, buildQuery } from '../lib/api';
import { formatDateTime, parseUserAgent } from '../lib/format';
import type { AccessLog, AuditLog, LoginAttempt, PaginatedResponse, Pagination } from '../types';

type LogTab = 'audit' | 'logins' | 'access';

function actionTone(action: string): 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate' {
  if (action.includes('denied') || action.includes('suspended') || action.includes('blocked')) return 'rose';
  if (action.includes('login') || action.includes('registered') || action.includes('unblocked')) return 'emerald';
  if (action.includes('updated') || action.includes('reset') || action.includes('revoked') || action.includes('simulated')) return 'amber';
  return 'cyan';
}

export const AuditLogsPage: React.FC = () => {
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<LogTab>(
    initialTab === 'logins' || initialTab === 'access' ? initialTab : 'audit'
  );
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [auditItems, setAuditItems] = useState<AuditLog[]>([]);
  const [loginItems, setLoginItems] = useState<LoginAttempt[]>([]);
  const [accessItems, setAccessItems] = useState<AccessLog[]>([]);

  const [actionFilter, setActionFilter] = useState(searchParams.get('action') || '');
  const [entityFilter, setEntityFilter] = useState(searchParams.get('entity_type') || '');
  const [loginResult, setLoginResult] = useState('');
  const [ipSearch, setIpSearch] = useState(searchParams.get('ip') || '');
  const [accessResult, setAccessResult] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'audit') {
        const qs = buildQuery({ action: actionFilter.trim(), entity_type: entityFilter, page, per_page: 20 });
        const res = await apiRequest<PaginatedResponse<AuditLog>>(`/api/v1/audit-logs${qs}`);
        setAuditItems(res.data.items);
        setPagination(res.data.pagination);
      } else if (tab === 'logins') {
        const qs = buildQuery({ result: loginResult, ip_address: ipSearch.trim(), page, per_page: 20 });
        const res = await apiRequest<PaginatedResponse<LoginAttempt>>(`/api/v1/audit-logs/login-attempts${qs}`);
        setLoginItems(res.data.items);
        setPagination(res.data.pagination);
      } else {
        const qs = buildQuery({ result: accessResult, ip_address: ipSearch.trim(), page, per_page: 20 });
        const res = await apiRequest<PaginatedResponse<AccessLog>>(`/api/v1/audit-logs/access-logs${qs}`);
        setAccessItems(res.data.items);
        setPagination(res.data.pagination);
      }
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Failed to load logs', err.message);
    } finally {
      setLoading(false);
    }
  }, [tab, actionFilter, entityFilter, loginResult, accessResult, ipSearch, page, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const switchTab = (next: LogTab) => {
    setTab(next);
    setPage(1);
    setPagination(null);
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85">Centralized Activity Monitor</p>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold text-white tracking-tight mt-1">Activity Logs</h1>
          <p className="text-xs text-slate-400 mt-1">
            Inspect login activities, protected lab resource access attempts, and immutable administrator audit events
          </p>
        </div>
        <button onClick={() => void load()} className="btn-secondary !py-2 !px-3.5 !text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Log Category Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { id: 'audit', label: 'Audit Trail', icon: FileText },
          { id: 'logins', label: 'Login Attempts', icon: KeyRound },
          { id: 'access', label: 'Lab Access Logs', icon: Server },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => switchTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition-all ${
                active
                  ? 'bg-[#263349] border-slate-500/70 text-white'
                  : 'bg-[#131b2c] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Contextual Filters */}
      <div className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {tab === 'audit' && (
          <>
            <div className="relative">
              <Search className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={actionFilter}
                onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
                placeholder="Filter action (e.g. rbac.denied, auth.login)..."
                className="cyber-input pl-9 !py-2 text-xs font-mono"
              />
            </div>
            <select value={entityFilter} onChange={(e) => { setEntityFilter(e.target.value); setPage(1); }} className="cyber-select text-xs">
              <option value="">All entities</option>
              <option value="user">User</option>
              <option value="resource">Resource</option>
              <option value="ids_alert">IDS Alert</option>
              <option value="blocked_ip">Blocked IP</option>
              <option value="session">Session</option>
              <option value="endpoint">Endpoint</option>
            </select>
          </>
        )}

        {tab === 'logins' && (
          <>
            <input
              value={ipSearch}
              onChange={(e) => { setIpSearch(e.target.value); setPage(1); }}
              placeholder="Filter by IP address..."
              className="cyber-input !py-2 text-xs font-mono"
            />
            <select value={loginResult} onChange={(e) => { setLoginResult(e.target.value); setPage(1); }} className="cyber-select text-xs">
              <option value="">All outcomes</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
              <option value="blocked">Blocked</option>
            </select>
          </>
        )}

        {tab === 'access' && (
          <>
            <input
              value={ipSearch}
              onChange={(e) => { setIpSearch(e.target.value); setPage(1); }}
              placeholder="Filter by IP address..."
              className="cyber-input !py-2 text-xs font-mono"
            />
            <select value={accessResult} onChange={(e) => { setAccessResult(e.target.value); setPage(1); }} className="cyber-select text-xs">
              <option value="">All decisions</option>
              <option value="allowed">Allowed</option>
              <option value="denied">Denied</option>
            </select>
          </>
        )}
      </div>

      {/* Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Loading activity records…</div>
        ) : tab === 'audit' ? (
          auditItems.length === 0 ? (
            <EmptyState icon={<FileText className="h-6 w-6" />} title="No audit logs found" description="Adjust filters to view more events." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-800/80">
                    <th className="table-head px-5 py-3.5">Action</th>
                    <th className="table-head px-5 py-3.5">Actor</th>
                    <th className="table-head px-5 py-3.5">Entity</th>
                    <th className="table-head px-5 py-3.5">Details</th>
                    <th className="table-head px-5 py-3.5">IP</th>
                    <th className="table-head px-5 py-3.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/55 text-xs">
                  {auditItems.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-5 py-3 whitespace-nowrap">
                        <Badge tone={actionTone(log.action)} className="!normal-case font-mono">{log.action}</Badge>
                      </td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-200 whitespace-nowrap">{log.actor_email || 'system'}</td>
                      <td className="px-5 py-3 text-[11px] text-slate-400 font-mono whitespace-nowrap">
                        {log.entity_type ? `${log.entity_type}${log.entity_id ? `#${log.entity_id}` : ''}` : '—'}
                      </td>
                      <td className="px-5 py-3 text-[11px] font-mono text-slate-400 max-w-md truncate">{log.details || '—'}</td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">{log.ip_address || '—'}</td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'logins' ? (
          loginItems.length === 0 ? (
            <EmptyState icon={<KeyRound className="h-6 w-6" />} title="No login attempts found" description="Authentication events will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-800/80">
                    <th className="table-head px-5 py-3.5">Username / Email</th>
                    <th className="table-head px-5 py-3.5">Result</th>
                    <th className="table-head px-5 py-3.5">Reason</th>
                    <th className="table-head px-5 py-3.5">IP Address</th>
                    <th className="table-head px-5 py-3.5">Client</th>
                    <th className="table-head px-5 py-3.5">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/55 text-xs">
                  {loginItems.map((la) => (
                    <tr key={la.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-100">{la.username_attempted || la.user_email || 'unknown'}</td>
                      <td className="px-5 py-3">
                        <Badge tone={la.result === 'success' ? 'emerald' : la.result === 'blocked' ? 'rose' : 'amber'}>{la.result}</Badge>
                      </td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-400">{la.failure_reason || '—'}</td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-300">{la.ip_address}</td>
                      <td className="px-5 py-3 text-[11px] text-slate-400">{parseUserAgent(la.user_agent)}</td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">{formatDateTime(la.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : accessItems.length === 0 ? (
          <EmptyState icon={<Server className="h-6 w-6" />} title="No resource access logs found" description="Lab access checks will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800/80">
                  <th className="table-head px-5 py-3.5">Student / User</th>
                  <th className="table-head px-5 py-3.5">Lab Resource</th>
                  <th className="table-head px-5 py-3.5">Role</th>
                  <th className="table-head px-5 py-3.5">Session</th>
                  <th className="table-head px-5 py-3.5">Decision</th>
                  <th className="table-head px-5 py-3.5">Reason</th>
                  <th className="table-head px-5 py-3.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/55 text-xs">
                {accessItems.map((ac) => (
                  <tr key={ac.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-100">
                        {ac.user_name || ac.user_email || `User #${ac.user_id}`}
                        {ac.user_id && <span className="ml-1.5 font-mono text-[10px] text-slate-400">#{ac.user_id}</span>}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400">{ac.user_email || ac.ip_address}</p>
                    </td>
                    <td className="px-5 py-3 text-slate-200 font-medium">{ac.resource_name || `Resource #${ac.resource_id}`}</td>
                    <td className="px-5 py-3">
                      <Badge tone={ac.user_role === 'admin' ? 'cyan' : ac.user_role === 'faculty' ? 'emerald' : 'violet'}>
                        {ac.user_role || 'student'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-cyan-300">
                      {ac.session_id ? `SES-${ac.session_id}` : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={ac.result === 'allowed' ? 'emerald' : 'rose'}>{ac.result}</Badge>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-400">{ac.reason || 'authorized'}</td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">{formatDateTime(ac.created_at)}</td>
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
