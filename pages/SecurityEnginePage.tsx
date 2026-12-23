import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  CheckCircle2,
  Cpu,
  FlaskConical,
  KeyRound,
  Network,
  Pause,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { Badge } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import type { IdsAlert, LiveNetworkSnapshot } from '../types';

interface SuricataRule {
  action?: string;
  sid: number | null;
  protocol: string;
  message: string;
  classtype: string;
  raw: string;
}

interface EngineInfo {
  config: {
    firewall_mode: string;
    firewall_mode_description?: string;
    ips_inline_enabled?: boolean;
    inline_queue?: number;
    firewall_modes?: Array<{ id: string; label: string; description: string }>;
    auto_block_enabled: boolean;
    auto_block_minutes: number;
    login_max_attempts: number;
    login_window_minutes: number;
    auto_block_on_ids: boolean;
    ids_auto_block_minutes: number;
    ip_allowlist: string[];
    ingest_configured: boolean;
  };
  risk_keywords: string[];
  severity_matrix: Array<{
    condition: string;
    severity: string;
    risk_score: number;
    auto_action: string;
  }>;
  suricata_rules: SuricataRule[];
  inline_rules?: SuricataRule[];
  scenarios: Array<{
    id: string;
    label: string;
    signature: string;
    category: string;
    severity: number;
    src_ip: string;
  }>;
}

interface AssessResult {
  severity: string;
  risk_score: number;
  matched_keywords: string[];
  would_auto_block: boolean;
  allowlisted: boolean;
  expected_action: string;
}

export const SecurityEnginePage: React.FC = () => {
  const { notify } = useToast();
  const [engine, setEngine] = useState<EngineInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [simulatingId, setSimulatingId] = useState<string | null>(null);
  const [bfBusy, setBfBusy] = useState(false);
  const [livePoll, setLivePoll] = useState(true);
  const [ruleTab, setRuleTab] = useState<'ids' | 'inline'>('ids');
  const [lastResults, setLastResults] = useState<IdsAlert[]>([]);
  const [netSnap, setNetSnap] = useState<LiveNetworkSnapshot | null>(null);
  const [trafficSeries, setTrafficSeries] = useState<Array<{ t: string; rx: number; tx: number }>>([]);

  const [testSig, setTestSig] = useState('SecureNet - SQL Injection Attempt');
  const [testCat, setTestCat] = useState('Web Application Attack');
  const [testSev, setTestSev] = useState(2);
  const [testIp, setTestIp] = useState('203.0.113.200');
  const [assessment, setAssessment] = useState<AssessResult | null>(null);
  const [assessing, setAssessing] = useState(false);

  const loadEngine = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [engRes, alertsRes, netRes] = await Promise.all([
          apiRequest<EngineInfo>('/api/v1/ids/engine'),
          apiRequest<{ items: IdsAlert[] }>('/api/v1/alerts?per_page=8'),
          apiRequest<LiveNetworkSnapshot>('/api/v1/network/live'),
        ]);
        setEngine(engRes.data);
        setLastResults(alertsRes.data.items);
        setNetSnap(netRes.data);
        const label = new Date().toLocaleTimeString(undefined, { hour12: false, minute: '2-digit', second: '2-digit' });
        setTrafficSeries((prev) => [
          ...prev.slice(-17),
          { t: label, rx: netRes.data.rx_kbps, tx: netRes.data.tx_kbps },
        ]);
      } catch (err) {
        if (!silent && err instanceof ApiClientError) notify('error', 'Failed to load engine', err.message);
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    void loadEngine(false);
  }, [loadEngine]);

  useEffect(() => {
    if (!livePoll) return;
    const timer = window.setInterval(() => void loadEngine(true), 3500);
    return () => window.clearInterval(timer);
  }, [livePoll, loadEngine]);

  const runSimulation = async (scenarioId: string) => {
    setSimulatingId(scenarioId);
    try {
      const res = await apiRequest<{ alert: IdsAlert; scenario: string }>('/api/v1/ids/simulate', {
        method: 'POST',
        body: { scenario: scenarioId },
      });
      const al = res.data.alert;
      notify(
        al.action_taken === 'ip_blocked' ? 'warning' : 'success',
        res.message || 'Simulation processed',
        `Score ${al.risk_score} (${al.severity.toUpperCase()}) • Action: ${al.action_taken.replace(/_/g, ' ')}`
      );
      setLastResults((prev) => [al, ...prev.slice(0, 7)]);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Simulation failed', err.message);
    } finally {
      setSimulatingId(null);
    }
  };

  const runBruteForceSim = async () => {
    setBfBusy(true);
    try {
      const res = await apiRequest<{
        source_ip: string;
        attempts: number;
        blocked: boolean;
        alert: IdsAlert | null;
      }>('/api/v1/ids/simulate-brute-force', {
        method: 'POST',
        body: {},
      });
      notify(
        res.data.blocked ? 'warning' : 'info',
        res.message || 'Brute-force simulation complete',
        `Source IP: ${res.data.source_ip} • ${res.data.attempts} failed attempts logged`
      );
      if (res.data.alert) {
        setLastResults((prev) => [res.data.alert!, ...prev.slice(0, 7)]);
      }
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Simulation failed', err.message);
    } finally {
      setBfBusy(false);
    }
  };

  const runAssess = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssessing(true);
    try {
      const res = await apiRequest<AssessResult>('/api/v1/ids/assess', {
        method: 'POST',
        body: {
          signature: testSig,
          category: testCat,
          severity: Number(testSev),
          source_ip: testIp,
        },
      });
      setAssessment(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Risk check failed', err.message);
    } finally {
      setAssessing(false);
    }
  };

  const cfg = engine?.config;
  const activeRules = ruleTab === 'inline' ? engine?.inline_rules ?? [] : engine?.suricata_rules ?? [];

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div className="glass-panel rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.12em] text-cyan-300 mb-1">
            <Cpu className="h-3.5 w-3.5" />
            Real-time Monitor &amp; Security Engine
          </div>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold text-white tracking-tight">
            IDS/IPS Engine Control Center
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Monitor Suricata signatures, inline NFQUEUE prevention mode, risk-scoring rules, and test live threat defense
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setLivePoll((v) => !v)}
            className={`btn-secondary !py-2 !px-3.5 !text-xs ${livePoll ? '!border-emerald-500/40 !text-emerald-300' : ''}`}
          >
            {livePoll ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {livePoll ? 'Live Stream' : 'Paused'}
          </button>
          <button onClick={() => void loadEngine(false)} className="btn-secondary !py-2 !px-3.5 !text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </div>
      </div>

      {/* Engine Guard Status Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 uppercase tracking-wider">Firewall Mode</p>
          <p className="font-display text-xl font-bold text-emerald-400 uppercase mt-1">
            {cfg?.firewall_mode ?? '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {cfg?.ips_inline_enabled ? `NFQUEUE ${cfg.inline_queue ?? 0} active` : 'App-level IPS middleware active'}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 uppercase tracking-wider">Brute-Force Guard</p>
          <p className="font-display text-xl font-bold text-amber-300 mt-1">
            {cfg?.login_max_attempts ?? 5} fails / {cfg?.login_window_minutes ?? 5}m
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Auto-blocks for {cfg?.auto_block_minutes ?? 15} min</p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 uppercase tracking-wider">IDS Auto-Block</p>
          <p className="font-display text-xl font-bold text-rose-400 mt-1">
            {cfg?.auto_block_on_ids ? 'ENABLED' : 'ALERT ONLY'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Duration: {cfg?.ids_auto_block_minutes ?? 30} min</p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 uppercase tracking-wider">Allowlist Shield</p>
          <p className="font-mono text-sm font-semibold text-cyan-300 mt-2 truncate">
            {cfg?.ip_allowlist?.join(', ') || 'None'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Protected from auto/manual blocks</p>
        </div>
      </div>

      {/* Live Host Network Traffic & Active Connections (Real OS NIC Counters) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Network className="h-4 w-4 text-cyan-300" />
                Live Network Traffic (Incoming / Outgoing)
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                RX: <strong className="text-emerald-300">{netSnap?.rx_kbps ?? 0} kbps</strong> • TX:{' '}
                <strong className="text-cyan-300">{netSnap?.tx_kbps ?? 0} kbps</strong> • Established:{' '}
                <strong className="text-white">{netSnap?.active_connections_count ?? 0}</strong>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge tone={netSnap?.source === 'os_live' ? 'emerald' : 'amber'}>
                {netSnap?.source === 'os_live' ? 'OS Live NIC' : 'Unavailable'}
              </Badge>
              <Badge tone={netSnap?.ids_mode === 'live' ? 'emerald' : 'amber'}>
                {netSnap?.ids_mode === 'live' ? 'Suricata Live' : 'IDS Demo Mode'}
              </Badge>
            </div>
          </div>

          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trafficSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="rxGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="txGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="t" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ color: '#e2e8f0', fontSize: 12 }} />
                <Area type="monotone" dataKey="rx" name="Incoming (kbps)" stroke="#10b981" strokeWidth={2} fill="url(#rxGrad)" />
                <Area type="monotone" dataKey="tx" name="Outgoing (kbps)" stroke="#06b6d4" strokeWidth={2} fill="url(#txGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 glass-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Active TCP Connections</h3>
            <span className="text-[11px] font-mono text-slate-400">
              {netSnap?.total_sockets_sampled ?? 0} sampled
            </span>
          </div>
          <div className="overflow-y-auto max-h-[248px] divide-y divide-slate-800/55 text-[11px] font-mono">
            {netSnap?.connections?.length ? (
              netSnap.connections.slice(0, 14).map((c, idx) => (
                <div key={`${c.local_address}-${c.remote_address}-${idx}`} className="px-4 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 truncate text-slate-300">
                    <span>{c.local_address}</span>
                    <span className="text-slate-600 mx-1">→</span>
                    <span className="text-cyan-300">{c.remote_address}</span>
                  </div>
                  <Badge tone={c.state === 'ESTABLISHED' ? 'emerald' : 'slate'} className="!text-[9px] !px-1.5">
                    {c.state}
                  </Badge>
                </div>
              ))
            ) : (
              <p className="px-4 py-10 text-center text-slate-500">No active TCP sockets reported.</p>
            )}
          </div>
        </div>
      </div>

      {/* Prevention Modes Overview (Simulation / iptables / Inline IPS NFQUEUE) */}
      {(cfg?.firewall_modes?.length ?? 0) > 0 && (
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
              <Shield className="h-4 w-4 text-cyan-300" />
              Prevention Engine Modes
            </h2>
            <span className="text-[11px] font-mono text-slate-400">
              Configure <code className="text-cyan-300">FIREWALL_MODE</code> in <code className="text-cyan-300">backend/.env</code>
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {cfg!.firewall_modes!.map((m) => {
              const isActive = m.id === cfg?.firewall_mode;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isActive
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-slate-800 bg-[#0d1424]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-semibold text-white">{m.label}</span>
                    {isActive && <Badge tone="emerald">Active</Badge>}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{m.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Threat Simulator + Live Risk Scorer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Zap className="h-4 w-4 text-rose-400" />
              Live IDS/IPS Attack Simulator
            </h2>
            <Badge tone="cyan">Safe TEST-NET IPs</Badge>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Send real alerts through <code className="text-cyan-300 font-mono">ingest_suricata_alert()</code> or trigger the Login Guard to verify detection, scoring, and auto-blocking live.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(engine?.scenarios ?? []).map((sc) => {
              const busy = simulatingId === sc.id;
              return (
                <button
                  key={sc.id}
                  disabled={busy}
                  onClick={() => void runSimulation(sc.id)}
                  className="text-left rounded-xl border border-slate-700/75 bg-[#0e1627] hover:border-rose-500/50 hover:bg-[#1a2236] p-3.5 transition-all group flex items-center justify-between gap-3 disabled:opacity-60"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-100 group-hover:text-white truncate">{sc.label}</p>
                    <p className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
                      {sc.src_ip} • {sc.category}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 h-8 w-8 rounded-lg flex items-center justify-center border transition-colors ${
                      sc.severity === 1
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : sc.severity === 2
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                    }`}
                  >
                    {busy ? (
                      <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
              );
            })}

            {/* Brute-force burst simulator */}
            <button
              disabled={bfBusy}
              onClick={() => void runBruteForceSim()}
              className="text-left rounded-xl border border-amber-500/40 bg-amber-500/10 hover:border-amber-400/70 hover:bg-amber-500/15 p-3.5 transition-all group flex items-center justify-between gap-3 disabled:opacity-60"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-200 truncate">Brute-Force Login Burst</p>
                <p className="text-[10px] font-mono text-amber-200/70 mt-0.5 truncate">
                  Triggers Login Guard auto-block
                </p>
              </div>
              <span className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center border bg-amber-500/20 border-amber-400/45 text-amber-200">
                {bfBusy ? (
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
              </span>
            </button>
          </div>
        </div>

        {/* Dry-Run Risk Scoring Engine Tester */}
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 flex flex-col">
          <h2 className="font-display text-base font-semibold text-white flex items-center gap-2 mb-1">
            <FlaskConical className="h-4 w-4 text-emerald-400" />
            Risk Engine Dry-Run Tester
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Preview how <code className="text-emerald-300 font-mono">assess_suricata_alert()</code> scores any signature without altering the database.
          </p>

          <form onSubmit={runAssess} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Signature Text</label>
              <input value={testSig} onChange={(e) => setTestSig(e.target.value)} className="cyber-input !py-2 text-xs" required />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Category</label>
              <input value={testCat} onChange={(e) => setTestCat(e.target.value)} className="cyber-input !py-2 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Suricata Severity</label>
                <select value={testSev} onChange={(e) => setTestSev(Number(e.target.value))} className="cyber-select w-full !py-2 text-xs">
                  <option value={1}>1 (High)</option>
                  <option value={2}>2 (Medium)</option>
                  <option value={3}>3 (Low)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Source IP</label>
                <input value={testIp} onChange={(e) => setTestIp(e.target.value)} className="cyber-input !py-2 font-mono text-xs" />
              </div>
            </div>
            <button type="submit" disabled={assessing} className="btn-primary w-full !py-2 !text-xs">
              {assessing ? 'Scoring…' : 'Evaluate Risk Score'}
            </button>
          </form>

          {assessment && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 rounded-xl bg-[#0d1424] border border-slate-700/80 p-3.5 text-xs space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Resulting Severity / Score</span>
                <Badge tone={assessment.severity === 'high' ? 'rose' : assessment.severity === 'medium' ? 'amber' : 'cyan'}>
                  {assessment.severity} • {assessment.risk_score}/100
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Auto-Prevention Action</span>
                <span className="font-mono font-semibold text-white">
                  {assessment.expected_action.replace(/_/g, ' ')}
                </span>
              </div>
              {assessment.matched_keywords.length > 0 && (
                <div>
                  <span className="text-slate-400 block mb-1">Matched Risk Keywords:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {assessment.matched_keywords.map((kw) => (
                      <span key={kw} className="px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/35 text-[10px] font-mono text-rose-300">
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>

      {/* Live Output Stream */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" />
            Recent Security Engine Decisions
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            {livePoll ? 'Auto-polling 6s' : 'Paused'} • Latest {lastResults.length} events
          </span>
        </div>
        <div className="divide-y divide-slate-800/60">
          {lastResults.map((al) => (
            <div key={al.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-800/20">
              <div className="min-w-0 flex items-center gap-3">
                {al.action_taken === 'ip_blocked' ? (
                  <ShieldBan className="h-4 w-4 text-rose-400 shrink-0" />
                ) : al.severity === 'high' ? (
                  <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-slate-100 truncate">{al.signature}</p>
                  <p className="text-[11px] font-mono text-slate-400">
                    {al.source_ip} → {al.destination_ip}:{al.destination_port ?? '*'} • {formatRelativeTime(al.alert_time)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={al.severity === 'high' ? 'rose' : al.severity === 'medium' ? 'amber' : 'cyan'}>
                  Score {al.risk_score}
                </Badge>
                <Badge tone={al.action_taken === 'ip_blocked' ? 'rose' : 'slate'}>
                  {al.action_taken.replace(/_/g, ' ')}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Keywords + Severity Matrix + Suricata IDS/Inline Rules */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-2.5 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              Severity Scoring Matrix
            </h3>
            <div className="space-y-2">
              {(engine?.severity_matrix ?? []).map((row) => (
                <div key={row.condition} className="rounded-xl bg-[#0d1424] border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="text-slate-200 font-medium">{row.condition}</p>
                    <p className="text-[11px] text-slate-400">{row.auto_action}</p>
                  </div>
                  <Badge tone={row.severity === 'high' ? 'rose' : row.severity === 'medium' ? 'amber' : 'cyan'}>
                    {row.severity} ({row.risk_score})
                  </Badge>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-2.5">
              High-Risk Keywords ({engine?.risk_keywords?.length ?? 0})
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {(engine?.risk_keywords ?? []).map((kw) => (
                <span
                  key={kw}
                  className="px-2.5 py-1 rounded-lg bg-[#0d1424] border border-slate-700/80 text-[11px] font-mono text-rose-200/90"
                >
                  {kw}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
              <Terminal className="h-4 w-4 text-emerald-400" />
              Suricata Signatures
            </h3>
            <div className="flex items-center rounded-xl border border-slate-700/70 bg-[#0d1424] p-0.5 text-xs">
              <button
                onClick={() => setRuleTab('ids')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                  ruleTab === 'ids' ? 'bg-[#263349] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                IDS (`local.rules`)
              </button>
              <button
                onClick={() => setRuleTab('inline')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                  ruleTab === 'inline' ? 'bg-rose-500/25 text-rose-200 border border-rose-500/35' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Inline IPS (`inline.rules`)
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {activeRules.length ? (
              activeRules.map((rule) => (
                <div key={`${ruleTab}-${rule.sid ?? rule.message}`} className="rounded-xl bg-[#0d1424] border border-slate-800 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-semibold text-slate-100">{rule.message}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={rule.action === 'drop' ? 'rose' : 'amber'}>
                        {(rule.action || 'alert').toUpperCase()}
                      </Badge>
                      <Badge tone="cyan">{rule.protocol}</Badge>
                      <Badge tone="slate">SID {rule.sid}</Badge>
                    </div>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 break-all leading-relaxed">{rule.raw}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 py-6 text-center">No rules found in this ruleset file.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
