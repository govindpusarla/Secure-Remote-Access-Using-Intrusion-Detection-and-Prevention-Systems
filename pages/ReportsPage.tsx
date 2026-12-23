import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, FileText, ShieldAlert, ShieldBan, Users } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, downloadCsvReport, downloadPdfReport } from '../lib/api';
import { formatShortDate } from '../lib/format';
import type { DashboardStats, ReportSummary } from '../types';

const CSV_EXPORTS = [
  { id: 'alerts', label: 'IDS Alerts', desc: 'Severity, signatures, source IPs, risk scores' },
  { id: 'login_attempts', label: 'Login Attempts', desc: 'Success, failed, and blocked authentication logs' },
  { id: 'access_logs', label: 'Resource Access', desc: 'Allowed and denied lab access records' },
  { id: 'audit_logs', label: 'Audit Trail', desc: 'All admin & RBAC actions with entity metadata' },
  { id: 'blocked_ips', label: 'Blocked IPs', desc: 'Manual and automated IPS block history' },
];

export const ReportsPage: React.FC = () => {
  const { notify } = useToast();
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [dashStats, setDashStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, statsRes] = await Promise.all([
        apiRequest<ReportSummary>(`/api/v1/reports/summary?days=${days}`),
        apiRequest<DashboardStats>(`/api/v1/dashboard/stats?days=${days}`),
      ]);
      setSummary(repRes.data);
      setDashStats(statsRes.data);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Failed to load summary', err.message);
    } finally {
      setLoading(false);
    }
  }, [days, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExport = async (type: string) => {
    setExporting(type);
    try {
      const filename = await downloadCsvReport(type, days);
      notify('success', 'CSV exported', filename);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Export failed', err.message);
    } finally {
      setExporting(null);
    }
  };

  const handlePdfExport = async () => {
    setExporting('pdf');
    try {
      const filename = await downloadPdfReport(days);
      notify('success', 'PDF exported', filename);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'PDF export failed', err.message);
    } finally {
      setExporting(null);
    }
  };

  const categoryData = Object.entries(summary?.alerts.by_category ?? {}).map(([name, value]) => ({
    name: name.length > 22 ? `${name.slice(0, 22)}…` : name,
    value,
  }));

  const tierData = [
    { name: 'Critical', value: dashStats?.alerts_by_tier?.critical ?? 0, color: '#ef4444' },
    { name: 'High', value: dashStats?.alerts_by_tier?.high ?? 0, color: '#f97316' },
    { name: 'Medium', value: dashStats?.alerts_by_tier?.medium ?? 0, color: '#facc15' },
    { name: 'Low', value: dashStats?.alerts_by_tier?.low ?? 0, color: '#06b6d4' },
  ];
  const dailyIncidents = (dashStats?.daily ?? []).map((d) => ({
    date: formatShortDate(d.date),
    incidents: d.alerts + d.failed_logins + d.denied_access,
    logins: d.logins,
  }));
  const sessionSplit = [
    { name: 'Active Sessions', value: dashStats?.totals?.active_sessions ?? 0, color: '#10b981' },
    { name: 'Blocked IPs', value: dashStats?.totals?.active_blocked_ips ?? 0, color: '#ef4444' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-emerald-300/85">Compliance &amp; Analytics</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">Security Reports &amp; CSV</h1>
        </div>
        <div className="flex items-center rounded-xl border border-slate-700/70 bg-obsidian-900/70 p-1">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-all ${
                days === d ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/40' : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Alerts in Period', value: summary?.alerts.total ?? 0, icon: ShieldAlert, color: 'text-rose-300' },
          { label: 'Login Attempts', value: summary?.logins.total ?? 0, icon: Users, color: 'text-cyan-300' },
          { label: 'IP Blocks Created', value: summary?.blocked_ips.created ?? 0, icon: ShieldBan, color: 'text-amber-300' },
          { label: 'Audit Events', value: summary?.audit_events ?? 0, icon: FileSpreadsheet, color: 'text-emerald-300' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-slate-400">{card.label}</span>
                <Icon className={`h-4 w-4 ${card.color}`} />
              </div>
              <p className="font-display text-3xl font-bold text-white mt-2">{loading ? '—' : card.value.toLocaleString()}</p>
            </div>
          );
        })}
      </div>

      {/* Charts & Top Lists */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 glass-panel rounded-3xl p-5">
          <h2 className="font-display text-base font-semibold text-white mb-1">Alerts by Category</h2>
          <p className="text-xs text-slate-400 mb-4">Top Suricata &amp; login attack categories ({days}d)</p>
          <div className="h-[260px]">
            {categoryData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -12, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ color: '#e2e8f0', fontSize: 12 }} />
                  <Bar dataKey="value" name="Alerts" fill="#00e5ff" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">No alerts recorded in this period.</div>
            )}
          </div>
        </div>

        <div className="xl:col-span-5 glass-panel rounded-3xl p-5 space-y-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-3">Top Threat Source IPs</h3>
            <div className="space-y-2">
              {summary?.alerts.top_source_ips?.length ? (
                summary.alerts.top_source_ips.map((ip) => (
                  <div key={ip.source_ip} className="flex items-center justify-between rounded-xl bg-obsidian-950/60 border border-slate-800 px-3.5 py-2 text-xs font-mono">
                    <span className="text-rose-300">{ip.source_ip}</span>
                    <span className="text-slate-200 font-semibold">{ip.alerts} alerts</span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">No attacker IPs recorded.</p>
              )}
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-3">Top Triggered Signatures</h3>
            <div className="space-y-2">
              {summary?.alerts.top_signatures?.length ? (
                summary.alerts.top_signatures.map((sig) => (
                  <div key={sig.signature} className="flex items-center justify-between gap-3 rounded-xl bg-obsidian-950/60 border border-slate-800 px-3.5 py-2 text-xs">
                    <span className="text-slate-200 truncate">{sig.signature}</span>
                    <span className="font-mono text-cyan-300 shrink-0">{sig.alerts}</span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">No signatures triggered.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Extra Interactive Threat Analytics Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5">
          <h2 className="font-display text-base font-semibold text-white mb-1">Threats by Severity</h2>
          <p className="text-xs text-slate-400 mb-3">Low / Medium / High / Critical distribution</p>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={tierData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={3} stroke="none">
                  {tierData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ color: '#e2e8f0', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
            {tierData.map((t) => (
              <div key={t.name} className="flex items-center justify-between rounded-lg bg-[#0d1424] px-3 py-1.5">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                  {t.name}
                </span>
                <span className="font-mono font-semibold text-white">{t.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-4 glass-panel rounded-2xl p-5">
          <h2 className="font-display text-base font-semibold text-white mb-1">Daily Security Incidents</h2>
          <p className="text-xs text-slate-400 mb-3">Alerts + failed logins + denied access</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyIncidents} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ color: '#e2e8f0', fontSize: 12 }} />
                <Area type="monotone" dataKey="incidents" name="Incidents" stroke="#ef4444" strokeWidth={2} fill="url(#incGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-3 glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white mb-1">Active vs Blocked</h2>
            <p className="text-xs text-slate-400 mb-3">Sessions vs IPS blocked IPs</p>
            <div className="h-[190px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sessionSplit} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={44} outerRadius={68} paddingAngle={4} stroke="none">
                    {sessionSplit.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ color: '#e2e8f0', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="space-y-2 text-xs">
            {sessionSplit.map((s) => (
              <div key={s.name} className="flex items-center justify-between rounded-lg bg-[#0d1424] px-3 py-2">
                <span className="inline-flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.name}
                </span>
                <span className="font-mono font-semibold text-white">{s.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Authenticated CSV and PDF Exports */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 className="font-display text-lg font-bold text-white mb-3">Export CSV Datasets ({days} Days)</h2>
        <button onClick={() => void handlePdfExport()} disabled={exporting === 'pdf'} className="btn-primary !py-2 !text-xs">
          <FileText className="h-3.5 w-3.5" />
          {exporting === 'pdf' ? 'Generating PDF…' : 'Download PDF Summary'}
        </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CSV_EXPORTS.map((exp) => (
            <div key={exp.id} className="glass-card rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">{exp.label}</h3>
                <p className="text-xs text-slate-400 mt-1">{exp.desc}</p>
              </div>
              <button
                onClick={() => void handleExport(exp.id)}
                disabled={exporting === exp.id}
                className="btn-secondary !py-2 !text-xs w-full"
              >
                <Download className={`h-3.5 w-3.5 ${exporting === exp.id ? 'animate-bounce' : ''}`} />
                {exporting === exp.id ? 'Generating CSV…' : `Download ${exp.label}`}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
