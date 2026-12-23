import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Filter,
  Search,
  ShieldAlert,
  ShieldBan,
  Sparkles,
  Tag,
  Terminal,
  X,
} from 'lucide-react';
import { Badge, EmptyState, Modal, PaginationBar } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, buildQuery } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { IdsAlert, Pagination } from '../types';

interface SuricataRuleResult {
  action: string;
  sid: number | null;
  protocol: string;
  message: string;
  classtype: string;
  raw: string;
  source_file: string;
  mode: 'ids' | 'inline_ips';
}

interface SearchResponse {
  query: string;
  scope: 'all' | 'alerts' | 'rules' | 'keywords';
  parsed_tokens: Record<string, string[]>;
  parsed_terms: string[];
  ids_mode: 'live' | 'demo';
  eve_path: string;
  alerts: { items: IdsAlert[]; pagination: Pagination };
  rules: SuricataRuleResult[];
  keywords: string[];
  facets: {
    severity: { critical: number; high: number; medium: number; low: number };
    protocol: Array<{ value: string; count: number }>;
    category: Array<{ value: string; count: number }>;
    action_taken: Array<{ value: string; count: number }>;
  };
  counts: { alerts: number; rules: number; keywords: number };
}

const QUICK_QUERIES = [
  'SQL Injection',
  'severity:critical',
  'sid:1000002',
  'action:ip_blocked',
  'Nmap',
  'proto:TCP',
  'ip:203.0.113.51',
  'traversal',
];

export const SuricataSearchPage: React.FC = () => {
  const { notify } = useToast();
  const [inputQuery, setInputQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'alerts' | 'rules' | 'keywords'>('all');
  const [severity, setSeverity] = useState('');
  const [protocol, setProtocol] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAlert, setSelectedAlert] = useState<IdsAlert | null>(null);
  const [copiedSid, setCopiedSid] = useState<string | null>(null);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery({
        q: submittedQuery,
        scope,
        severity,
        protocol,
        action_taken: actionTaken,
        date_from: dateFrom,
        date_to: dateTo,
        page,
        per_page: 12,
      });
      const res = await apiRequest<SearchResponse>(`/api/v1/ids/search${qs}`);
      setData(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        notify('error', 'Search failed', err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [submittedQuery, scope, severity, protocol, actionTaken, dateFrom, dateTo, page, notify]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSubmittedQuery(inputQuery.trim());
  };

  const applyChip = (chip: string) => {
    setInputQuery(chip);
    setSubmittedQuery(chip);
    setPage(1);
  };

  const clearAll = () => {
    setInputQuery('');
    setSubmittedQuery('');
    setSeverity('');
    setProtocol('');
    setActionTaken('');
    setDateFrom('');
    setDateTo('');
    setScope('all');
    setPage(1);
  };

  const copyRule = async (rule: SuricataRuleResult) => {
    try {
      await navigator.clipboard.writeText(rule.raw);
      const key = `${rule.source_file}-${rule.sid}`;
      setCopiedSid(key);
      notify('success', 'Rule copied', `Copied SID ${rule.sid ?? ''} from ${rule.source_file}`);
      window.setTimeout(() => setCopiedSid(null), 1800);
    } catch {
      notify('error', 'Copy failed', 'Clipboard permission unavailable.');
    }
  };

  const handleBlockSource = async (alert: IdsAlert) => {
    try {
      await apiRequest(`/api/v1/alerts/${alert.id}/block-source`, {
        method: 'POST',
        body: { duration_minutes: 30 },
      });
      notify('success', 'Source IP blocked', `${alert.source_ip} blocked for 30 minutes.`);
      await runSearch();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Block failed', err.message);
    }
  };

  const handleResolve = async (alert: IdsAlert) => {
    try {
      const res = await apiRequest<IdsAlert>(`/api/v1/alerts/${alert.id}`, {
        method: 'PATCH',
        body: { status: 'resolved' },
      });
      notify('success', `Alert #${alert.id} resolved`);
      if (selectedAlert?.id === alert.id) setSelectedAlert(res.data);
      await runSearch();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Update failed', err.message);
    }
  };

  const hasFilters = Boolean(submittedQuery || severity || protocol || actionTaken || dateFrom || dateTo || scope !== 'all');
  const activeTokens = Object.entries(data?.parsed_tokens ?? {}).flatMap(([k, vals]) =>
    vals.map((v) => ({ key: k, val: v }))
  );

  return (
    <div className="space-y-5">
      {/* Hero Search Header */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/90 flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5" />
              Suricata EVE JSON &amp; Signature Index
            </p>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold text-white tracking-tight mt-1">
              Suricata Search Engine
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Search across EVE alerts, raw JSON payloads, IDS/inline IPS rules, SIDs, IPs, ports, and risk keywords.
            </p>
          </div>
          <Badge tone={data?.ids_mode === 'live' ? 'emerald' : 'amber'}>
            {data?.ids_mode === 'live' ? 'Suricata Live Index' : 'IDS Demo Mode'}
          </Badge>
        </div>

        {/* Command Search Bar */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none h-5 w-5 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder='Try: SQL Injection, sid:1000002, ip:203.0.113.51, proto:TCP, port:443, severity:critical'
              className="cyber-input pl-11 pr-10 !py-3 text-sm font-mono"
            />
            {inputQuery && (
              <button
                type="button"
                onClick={() => {
                  setInputQuery('');
                  setSubmittedQuery('');
                  setPage(1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                aria-label="Clear query"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button type="submit" className="btn-primary !px-6 !py-3">
            <Search className="h-4 w-4" />
            Search Suricata
          </button>
        </form>

        {/* Quick Query Chips */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-slate-400 font-mono">Quick queries:</span>
          {QUICK_QUERIES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => applyChip(q)}
              className={`rounded-lg border px-2.5 py-1 font-mono transition-colors ${
                submittedQuery === q
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700/80 bg-[#0d1424] text-slate-300 hover:border-cyan-400/40 hover:text-white'
              }`}
            >
              {q}
            </button>
          ))}
          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="ml-auto text-rose-300 hover:text-rose-200 font-medium inline-flex items-center gap-1"
            >
              <X className="h-3.5 w-3.5" />
              Reset all
            </button>
          )}
        </div>

        {/* Parsed Query Tokens */}
        {(activeTokens.length > 0 || (data?.parsed_terms?.length ?? 0) > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80 text-[11px] font-mono">
            <span className="text-slate-400 mr-1">Parsed:</span>
            {activeTokens.map((t, i) => (
              <span key={`${t.key}-${t.val}-${i}`} className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/35 text-cyan-200">
                {t.key}:{t.val}
              </span>
            ))}
            {(data?.parsed_terms ?? []).map((term, i) => (
              <span key={`${term}-${i}`} className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-200">
                "{term}"
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Scope Tabs & Filters */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'all', label: 'All Matches', count: (data?.counts.alerts ?? 0) + (data?.counts.rules ?? 0) },
              { id: 'alerts', label: 'EVE Alerts', count: data?.counts.alerts ?? 0 },
              { id: 'rules', label: 'Suricata Rules', count: data?.counts.rules ?? 0 },
              { id: 'keywords', label: 'Risk Keywords', count: data?.counts.keywords ?? 0 },
            ] as const).map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setScope(tab.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-[#263349] border-cyan-400/45 text-white'
                      : 'bg-[#0d1424] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-slate-900/80 text-cyan-300">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <span className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-cyan-400" />
            Structured filters
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1); }} className="cyber-select text-xs">
            <option value="">All severities</option>
            <option value="critical">Critical ({data?.facets.severity.critical ?? 0})</option>
            <option value="high">High ({data?.facets.severity.high ?? 0})</option>
            <option value="medium">Medium ({data?.facets.severity.medium ?? 0})</option>
            <option value="low">Low ({data?.facets.severity.low ?? 0})</option>
          </select>

          <select value={protocol} onChange={(e) => { setProtocol(e.target.value); setPage(1); }} className="cyber-select text-xs">
            <option value="">All protocols</option>
            {(data?.facets.protocol ?? []).map((p) => (
              <option key={p.value} value={p.value}>
                {p.value} ({p.count})
              </option>
            ))}
          </select>

          <select value={actionTaken} onChange={(e) => { setActionTaken(e.target.value); setPage(1); }} className="cyber-select text-xs">
            <option value="">All actions</option>
            {(data?.facets.action_taken ?? []).map((a) => (
              <option key={a.value} value={a.value}>
                {a.value.replace(/_/g, ' ')} ({a.count})
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
            className="cyber-input !py-2 text-xs font-mono"
            aria-label="Date from"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
            className="cyber-input !py-2 text-xs font-mono"
            aria-label="Date to"
          />
        </div>
      </div>

      {/* Results Layout: Main Results + Facets Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-9 space-y-5">
          {/* Matched Suricata Rules */}
          {(scope === 'all' || scope === 'rules') && (data?.rules?.length ?? 0) > 0 && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-emerald-400" />
                  Matching Suricata Rules ({data!.rules.length})
                </h2>
                <span className="text-[11px] font-mono text-slate-400">local.rules &amp; inline.rules</span>
              </div>
              <div className="space-y-2.5">
                {data!.rules.map((rule) => {
                  const key = `${rule.source_file}-${rule.sid}`;
                  return (
                    <motion.div
                      key={key}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-xl bg-[#0d1424] border border-slate-800 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-semibold text-white">{rule.message}</span>
                        <div className="flex items-center gap-1.5">
                          <Badge tone={rule.mode === 'inline_ips' ? 'rose' : 'amber'}>
                            {rule.mode === 'inline_ips' ? 'DROP (INLINE)' : 'ALERT (IDS)'}
                          </Badge>
                          <Badge tone="cyan">{rule.protocol}</Badge>
                          <Badge tone="slate">SID {rule.sid ?? '—'}</Badge>
                          <button
                            onClick={() => void copyRule(rule)}
                            className="rounded-lg border border-slate-700/80 bg-slate-900/70 p-1 text-slate-400 hover:text-cyan-300 transition-colors"
                            title="Copy raw Suricata rule"
                          >
                            {copiedSid === key ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 break-all leading-relaxed">{rule.raw}</p>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Matched Risk Keywords */}
          {(scope === 'all' || scope === 'keywords') && (data?.keywords?.length ?? 0) > 0 && (
            <div className="glass-panel rounded-2xl p-5">
              <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2 mb-3">
                <Tag className="h-4 w-4 text-cyan-300" />
                Matched Risk-Scoring Keywords ({data!.keywords.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {data!.keywords.map((kw) => (
                  <button
                    key={kw}
                    onClick={() => applyChip(kw)}
                    className="px-2.5 py-1 rounded-lg bg-[#0d1424] border border-slate-700/80 hover:border-cyan-400/50 text-[11px] font-mono text-rose-200 transition-colors"
                  >
                    {kw}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched EVE Alerts */}
          {(scope === 'all' || scope === 'alerts') && (
            <div className="glass-panel rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                  Suricata Alert Records ({data?.alerts.pagination.total ?? 0})
                </h2>
                <span className="text-[11px] font-mono text-slate-400">Matches signatures, IPs &amp; raw EVE JSON</span>
              </div>

              {loading ? (
                <div className="p-12 text-center text-sm text-slate-400">Searching Suricata index…</div>
              ) : (data?.alerts.items.length ?? 0) === 0 ? (
                <EmptyState
                  icon={<Search className="h-6 w-6" />}
                  title="No matching alerts found"
                  description="Try a broader query, remove structured filters, or pick one of the quick queries above."
                  action={<button onClick={clearAll} className="btn-secondary !text-xs">Clear Search</button>}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-800/80">
                        <th className="table-head px-5 py-3">Signature / SID</th>
                        <th className="table-head px-5 py-3">Source → Dest</th>
                        <th className="table-head px-5 py-3">Severity</th>
                        <th className="table-head px-5 py-3">Action</th>
                        <th className="table-head px-5 py-3">Time</th>
                        <th className="table-head px-5 py-3 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/55 text-xs">
                      {data!.alerts.items.map((al) => {
                        const sev = al.display_severity || al.severity;
                        return (
                          <tr key={al.id} className="hover:bg-slate-800/25 transition-colors">
                            <td className="px-5 py-3.5 max-w-xs">
                              <p className="font-semibold text-slate-100 truncate">{al.signature}</p>
                              <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                                SID {al.signature_id ?? '—'} • {al.category} • {al.protocol || 'TCP'}
                              </p>
                            </td>
                            <td className="px-5 py-3.5 font-mono text-[11px] whitespace-nowrap">
                              <span className="text-rose-200">{al.source_ip}</span>
                              <span className="text-slate-600 mx-1">→</span>
                              <span className="text-slate-300">{al.destination_ip}:{al.destination_port ?? '*'}</span>
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <Badge tone={sev === 'critical' ? 'rose' : sev === 'high' || sev === 'medium' ? 'amber' : 'cyan'}>
                                {sev} • {al.risk_score}
                              </Badge>
                            </td>
                            <td className="px-5 py-3.5 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                              {al.action_taken.replace(/_/g, ' ')}
                            </td>
                            <td className="px-5 py-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                              {formatDateTime(al.alert_time)}
                            </td>
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button onClick={() => setSelectedAlert(al)} className="btn-secondary !p-1.5" title="Inspect EVE JSON">
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                {al.status !== 'resolved' && (
                                  <button onClick={() => void handleResolve(al)} className="btn-secondary !p-1.5 hover:!text-emerald-300" title="Resolve">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button onClick={() => void handleBlockSource(al)} className="btn-danger !p-1.5" title="Block source IP">
                                  <ShieldBan className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <PaginationBar pagination={data?.alerts.pagination ?? null} onPageChange={setPage} />
            </div>
          )}
        </div>

        {/* Right Facets Panel */}
        <aside className="xl:col-span-3 space-y-4">
          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
              Severity Facets
            </h3>
            <div className="space-y-1.5 text-xs">
              {([
                { key: 'critical', label: 'Critical', dot: 'bg-rose-500' },
                { key: 'high', label: 'High', dot: 'bg-orange-400' },
                { key: 'medium', label: 'Medium', dot: 'bg-amber-400' },
                { key: 'low', label: 'Low', dot: 'bg-cyan-400' },
              ] as const).map((f) => (
                <button
                  key={f.key}
                  onClick={() => {
                    setSeverity(severity === f.key ? '' : f.key);
                    setPage(1);
                  }}
                  className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 border transition-colors ${
                    severity === f.key
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-white'
                      : 'border-transparent hover:bg-slate-800/45 text-slate-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${f.dot}`} />
                    {f.label}
                  </span>
                  <span className="font-mono text-slate-400">{data?.facets.severity[f.key] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
              Top Categories
            </h3>
            <div className="space-y-1.5 text-xs">
              {(data?.facets.category ?? []).map((c) => (
                <button
                  key={c.value}
                  onClick={() => applyChip(`category:"${c.value}"`)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 hover:bg-slate-800/45 text-slate-300 text-left"
                >
                  <span className="truncate">{c.value}</span>
                  <span className="font-mono text-slate-400 shrink-0">{c.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 space-y-2 text-[11px] font-mono text-slate-400">
            <p className="font-display text-xs font-semibold uppercase tracking-wider text-slate-200 font-sans">
              Query Syntax Guide
            </p>
            <p><code className="text-cyan-300">ip:203.0.113.51</code> src or dst IP</p>
            <p><code className="text-cyan-300">sid:1000002</code> Suricata rule ID</p>
            <p><code className="text-cyan-300">proto:TCP</code> protocol filter</p>
            <p><code className="text-cyan-300">port:443</code> source/dest port</p>
            <p><code className="text-cyan-300">severity:critical</code> risk tier</p>
            <p><code className="text-cyan-300">action:ip_blocked</code> IPS action</p>
            <p className="pt-2 border-t border-slate-800 text-[10px] break-all">
              EVE Path: <span className="text-slate-300">{data?.eve_path || '/var/log/suricata/eve.json'}</span>
            </p>
          </div>
        </aside>
      </div>

      {/* Inspect Raw EVE JSON Modal */}
      <Modal
        open={!!selectedAlert}
        onClose={() => setSelectedAlert(null)}
        title={selectedAlert ? `EVE Alert #${selectedAlert.id}` : ''}
        subtitle={selectedAlert?.signature}
        maxWidth="max-w-2xl"
      >
        {selectedAlert && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
                <p className="text-slate-400 mb-0.5">Source IP</p>
                <p className="font-mono font-semibold text-rose-300">{selectedAlert.source_ip}</p>
              </div>
              <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
                <p className="text-slate-400 mb-0.5">SID</p>
                <p className="font-mono text-cyan-300">{selectedAlert.signature_id ?? '—'}</p>
              </div>
              <div className="rounded-xl bg-[#0d1424] border border-slate-800 p-3">
                <p className="text-slate-400 mb-0.5">Risk Score</p>
                <p className="font-mono font-semibold text-white">{selectedAlert.risk_score} / 100</p>
              </div>
            </div>
            <pre className="rounded-2xl bg-[#0b1120] border border-slate-800 p-4 text-[11px] font-mono text-cyan-200/90 overflow-x-auto max-h-72">
              {JSON.stringify(selectedAlert.raw_json ?? selectedAlert, null, 2)}
            </pre>
            <div className="flex justify-end gap-2">
              {selectedAlert.status !== 'resolved' && (
                <button onClick={() => void handleResolve(selectedAlert)} className="btn-primary !text-xs">
                  Resolve Alert
                </button>
              )}
              <button onClick={() => void handleBlockSource(selectedAlert)} className="btn-danger !text-xs">
                <ShieldBan className="h-3.5 w-3.5" />
                Block Source IP
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
