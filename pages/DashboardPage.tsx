import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
  AlertTriangle,
  ArrowUpRight,
  Box,
  CheckCircle2,
  ExternalLink,
  Eye,
  Globe,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { ThreatGlobe3D } from '../components/three/ThreatGlobe3D';
import { SecureTunnel3D } from '../components/three/SecureTunnel3D';
import { WorldThreatMap2D } from '../components/WorldThreatMap2D';
import { LabAccessModal } from '../components/LabAccessModal';
import { AnimatedNumber, Badge } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatDateTime, formatRelativeTime, formatShortDate, parseUserAgent } from '../lib/format';
import type { DashboardStats, LabResource, UserSession } from '../types';

const SOURCE_DOT_COLORS = ['bg-rose-500', 'bg-orange-400', 'bg-amber-400', 'bg-yellow-400', 'bg-sky-400'];

const AdminDashboard: React.FC = () => {
  const { notify } = useToast();
  const [range, setRange] = useState<'24h' | 7 | 30 | 90>('24h');
  const [mapMode, setMapMode] = useState<'2d' | '3d'>('2d');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [livePoll, setLivePoll] = useState(true);

  const apiDays = range === '24h' ? 7 : range;

  const loadData = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await apiRequest<DashboardStats>(`/api/v1/dashboard/stats?days=${apiDays}`);
        setStats(res.data);
      } catch (err) {
        if (!silent && err instanceof ApiClientError) {
          notify('error', 'Failed to load dashboard', err.message);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiDays, notify]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (!livePoll) return;
    const timer = window.setInterval(() => void loadData(true), 8000);
    return () => window.clearInterval(timer);
  }, [livePoll, loadData]);

  const highCount = stats?.alerts_by_severity?.high ?? 0;
  const newAlerts = stats?.totals?.new_alerts ?? 0;
  const activeBlocks = stats?.totals?.active_blocked_ips ?? 0;
  const trends = stats?.kpi_trends;
  const threats24h = trends?.threats_24h ?? stats?.totals?.alerts ?? 0;
  const blockedDisplay = activeBlocks;
  const threatsDelta = trends?.threats_delta_pct ?? 0;
  const blockedDelta = trends?.blocked_delta_pct ?? 0;
  const systemHealth = trends?.system_health_pct ?? 98.2;

  const chartData =
    range === '24h' && stats?.hourly_24h?.length
      ? stats.hourly_24h.map((h) => ({
          label: h.hour,
          threats: h.threats,
          allowed: h.allowed,
        }))
      : (stats?.daily ?? []).map((d) => ({
          label: formatShortDate(d.date),
          threats: d.alerts + d.failed_logins + d.denied_access,
          allowed: Math.max(0, d.logins - d.failed_logins),
        }));

  const topSources = stats?.top_attack_sources ?? [];
  const analysis = stats?.analysis_summary;

  return (
    <div className="space-y-5">
      {/* Header Banner Card */}
      <div className="glass-panel rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold text-white tracking-tight">
            Security Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Real-time monitoring and automated threat analysis • {analysis?.primary_vector || 'Perimeter Active'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center rounded-xl border border-slate-700/70 bg-[#0d1424] p-0.5">
            {([
              { id: '24h', label: '24H' },
              { id: 7, label: '7D' },
              { id: 30, label: '30D' },
              { id: 90, label: '90D' },
            ] as const).map((opt) => (
              <button
                key={String(opt.id)}
                onClick={() => setRange(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium transition-all ${
                  range === opt.id ? 'bg-[#263349] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setLivePoll((v) => !v)}
            className="btn-secondary !py-1.5 !px-3 !text-xs"
            title="Toggle auto-refresh"
          >
            {livePoll ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {livePoll ? 'Live' : 'Paused'}
          </button>

          <button
            onClick={() => void loadData(true)}
            disabled={refreshing}
            className="btn-secondary !py-1.5 !px-2.5 !text-xs"
            title="Refresh now"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          <span className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            {analysis?.status === 'elevated' ? 'System Guarded' : 'System Secure'}
          </span>
        </div>
      </div>

      {/* 4 Signature KPI Cards matching reference */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Active Threats */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.02 }}
          className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-slate-300">Active Threats</span>
            <div className="h-9 w-9 rounded-full bg-amber-500/12 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-white tracking-tight">
              <AnimatedNumber value={threats24h} />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Detected in last 24h</p>
            <p className={`text-[11px] mt-1.5 font-medium ${threatsDelta <= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
              {threatsDelta <= 0 ? '↘' : '↗'} {Math.abs(threatsDelta)}% from last hour
            </p>
            <span className="mt-2.5 inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
              {highCount > 0 ? 'MEDIUM' : 'LOW'}
            </span>
          </div>
        </motion.div>

        {/* Blocked Attacks */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.06 }}
          className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-slate-300">Blocked Attacks</span>
            <div className="h-9 w-9 rounded-full bg-rose-500/12 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Shield className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-white tracking-tight">
              <AnimatedNumber value={blockedDisplay} />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Successfully prevented</p>
            <p className="text-[11px] text-rose-400 mt-1.5 font-medium">
              {blockedDelta >= 0 ? '↗' : '↘'} {Math.abs(blockedDelta)}% from last hour
            </p>
            <span className="mt-2.5 inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-300 border border-rose-500/30">
              {blockedDisplay > 0 ? 'CRITICAL' : 'LOW'}
            </span>
          </div>
        </motion.div>

        {/* Unread Alerts */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.1 }}
          className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-slate-300">Unread Alerts</span>
            <div className="h-9 w-9 rounded-full bg-yellow-500/12 border border-yellow-500/30 flex items-center justify-center text-yellow-400">
              <Eye className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-white tracking-tight">
              <AnimatedNumber value={newAlerts} />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Require attention</p>
            <p className="text-[11px] text-slate-400 mt-1.5">
              {stats?.alerts_by_status?.acknowledged ?? 0} ack • {stats?.alerts_by_status?.resolved ?? 0} resolved
            </p>
            <span className="mt-2.5 inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
              MEDIUM
            </span>
          </div>
        </motion.div>

        {/* System Health */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.14 }}
          className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-slate-300">System Health</span>
            <div className="h-9 w-9 rounded-full bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-white tracking-tight">
              {systemHealth}%
            </div>
            <p className="text-[11px] text-slate-400 mt-1">All systems operational</p>
            <p className="text-[11px] text-emerald-400 mt-1.5 font-medium">
              Mitigation rate: {analysis?.mitigation_rate ?? 100}%
            </p>
            <span className="mt-2.5 inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              LOW
            </span>
          </div>
        </motion.div>
      </div>

      {/* Institutional Overview Strip (Students, Active Users, Sessions, Pending Requests) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/users" className="glass-card rounded-2xl px-4 py-3.5 flex items-center justify-between hover:border-cyan-400/40">
          <div>
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Registered Students</p>
            <p className="font-display text-2xl font-bold text-white mt-0.5">
              <AnimatedNumber value={stats?.totals?.users_by_role?.student ?? 0} />
            </p>
          </div>
          <span className="text-[11px] font-mono text-cyan-300">{stats?.totals?.users ?? 0} total</span>
        </Link>
        <Link to="/users" className="glass-card rounded-2xl px-4 py-3.5 flex items-center justify-between hover:border-emerald-400/40">
          <div>
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Active Users</p>
            <p className="font-display text-2xl font-bold text-emerald-300 mt-0.5">
              <AnimatedNumber value={stats?.totals?.active_users ?? 0} />
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-400">{stats?.totals?.active_resources ?? 0} labs</span>
        </Link>
        <Link to="/network-map" className="glass-card rounded-2xl px-4 py-3.5 flex items-center justify-between hover:border-cyan-400/40">
          <div>
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Remote Sessions</p>
            <p className="font-display text-2xl font-bold text-cyan-300 mt-0.5">
              <AnimatedNumber value={stats?.totals?.active_sessions ?? 0} />
            </p>
          </div>
          <span className="text-[11px] font-mono text-emerald-300">Active</span>
        </Link>
        <Link to="/access-requests" className="glass-card rounded-2xl px-4 py-3.5 flex items-center justify-between hover:border-amber-400/45">
          <div>
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Pending Requests</p>
            <p className="font-display text-2xl font-bold text-amber-300 mt-0.5">
              <AnimatedNumber value={stats?.pending_access_requests ?? 0} />
            </p>
          </div>
          <span className="text-[11px] font-mono text-cyan-300 inline-flex items-center gap-0.5">
            Review <ArrowUpRight className="h-3 w-3" />
          </span>
        </Link>
      </div>

      {/* Main 2-Column Row: Threat Detection Timeline + Global Threat Map */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Dual-wave Crimson/Emerald Threat Detection Timeline */}
        <div className="xl:col-span-7 glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">Threat Detection Timeline</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {range === '24h' ? 'Hourly threat & verified-login waveform (last 24h)' : `Daily security events (${range}d window)`}
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Threats
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Allowed Logins
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-[300px]">
            {loading ? (
              <div className="h-full rounded-xl bg-slate-900/50 animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="threatWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.44} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="cleanWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={true} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    interval={range === '24h' ? 3 : 'preserveStartEnd'}
                  />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ color: '#e2e8f0', fontSize: 12 }}
                    labelStyle={{ color: '#f8fafc', fontWeight: 600, marginBottom: 4 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="threats"
                    name="Threats & Failures"
                    stroke="#ef4444"
                    strokeWidth={2.2}
                    fill="url(#threatWave)"
                  />
                  <Area
                    type="monotone"
                    dataKey="allowed"
                    name="Verified Logins"
                    stroke="#22c55e"
                    strokeWidth={2.2}
                    fill="url(#cleanWave)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right: Global Threat Map (2D Glowing Dot Map + 3D Globe Toggle) + Top Attack Sources */}
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-white">Global Threat Map</h2>
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-lg border border-slate-700/70 bg-[#0d1424] p-0.5 text-[10px]">
                <button
                  onClick={() => setMapMode('2d')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors ${
                    mapMode === '2d' ? 'bg-[#263349] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Globe className="h-3 w-3" />
                  Map
                </button>
                <button
                  onClick={() => setMapMode('3d')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors ${
                    mapMode === '3d' ? 'bg-[#263349] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Box className="h-3 w-3" />
                  3D
                </button>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-400">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                </span>
                Live Attacks
              </span>
            </div>
          </div>

          {mapMode === '2d' ? (
            <WorldThreatMap2D sources={topSources} heightClass="h-[195px]" />
          ) : (
            <ThreatGlobe3D stats={stats} compact heightClass="h-[195px]" />
          )}

          {/* Top Attack Sources matching reference */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-slate-200">Top Attack Sources</h3>
              <Link to="/network-map" className="text-[11px] text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1">
                Full 3D Map <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="space-y-1.5">
              {topSources.length > 0 ? (
                topSources.slice(0, 4).map((src, idx) => (
                  <div key={src.source_ip} className="flex items-center justify-between text-xs py-1">
                    <span className="inline-flex items-center gap-2 text-slate-200 min-w-0">
                      <span className={`h-2 w-2 rounded-full shrink-0 ${SOURCE_DOT_COLORS[idx % SOURCE_DOT_COLORS.length]}`} />
                      <span className="truncate font-medium">{src.region.replace('External • ', '')}</span>
                      <span className="hidden sm:inline text-[10px] font-mono text-slate-500">{src.source_ip}</span>
                    </span>
                    <span
                      className={`font-mono font-semibold shrink-0 ml-2 ${
                        idx === 0 ? 'text-rose-400' : idx === 1 ? 'text-orange-400' : 'text-amber-300'
                      }`}
                    >
                      {src.alerts} {src.alerts === 1 ? 'attack' : 'attacks'}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 py-2">No attack sources recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Automated Risk Analysis Insight Strip */}
      {analysis && (
        <div className="glass-panel rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="h-7 w-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <span className="text-slate-300">
              <strong className="text-white">Threat Analysis:</strong> {analysis.recommendation}
            </span>
          </div>
          <Link to="/engine" className="text-cyan-300 hover:text-cyan-200 font-semibold inline-flex items-center gap-1">
            Open Security Engine <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Bottom Live Feed Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              <h3 className="font-display text-sm font-semibold text-white">Recent Threat Detections</h3>
            </div>
            <Link to="/alerts" className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1">
              View all <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-800/60">
            {stats?.recent_alerts?.length ? (
              stats.recent_alerts.map((al) => (
                <div key={al.id} className="px-5 py-3 hover:bg-slate-800/25 transition-colors flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-100 truncate">{al.signature}</p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {al.source_ip} → {al.destination_ip} • Risk {al.risk_score}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Badge tone={al.severity === 'high' ? 'rose' : al.severity === 'medium' ? 'amber' : 'cyan'}>
                      {al.severity}
                    </Badge>
                    <span className="text-[10px] text-slate-500 font-mono">{formatRelativeTime(al.alert_time)}</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="px-5 py-8 text-center text-xs text-slate-500">No intrusion alerts yet.</p>
            )}
          </div>
        </div>

        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-400" />
              <h3 className="font-display text-sm font-semibold text-white">Recent Authentication Events</h3>
            </div>
            <Link to="/audit-logs" className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1">
              Activity logs <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-800/60">
            {stats?.recent_login_attempts?.length ? (
              stats.recent_login_attempts.map((la) => (
                <div key={la.id} className="px-5 py-3 hover:bg-slate-800/25 transition-colors flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-100 truncate font-mono">
                      {la.username_attempted || la.user_email || 'unknown'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {la.ip_address} • {parseUserAgent(la.user_agent)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Badge tone={la.result === 'success' ? 'emerald' : la.result === 'blocked' ? 'rose' : 'amber'}>
                      {la.result}
                    </Badge>
                    <span className="text-[10px] text-slate-500 font-mono">{formatRelativeTime(la.created_at)}</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="px-5 py-8 text-center text-xs text-slate-500">No login events recorded yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const UserPortal: React.FC = () => {
  const { user, session } = useAuth();
  const { notify } = useToast();
  const [resources, setResources] = useState<LabResource[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [accessingId, setAccessingId] = useState<number | null>(null);
  const [granted, setGranted] = useState<LabResource | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [rRes, sRes] = await Promise.all([
          apiRequest<{ items: LabResource[] }>('/api/v1/resources'),
          apiRequest<{ items: UserSession[] }>('/api/v1/auth/sessions'),
        ]);
        setResources(rRes.data.items);
        setSessions(sRes.data.items.slice(0, 5));
      } catch (err) {
        if (err instanceof ApiClientError) notify('error', 'Load failed', err.message);
      }
    })();
  }, [notify]);

  const launchResource = async (resItem: LabResource) => {
    setAccessingId(resItem.id);
    try {
      const res = await apiRequest<LabResource>(`/api/v1/resources/${resItem.id}/access`, { method: 'POST' });
      setGranted(res.data);
      if (res.data.server_available) {
        notify('success', 'Access granted', `Verified entry to ${resItem.name} logged (SES-${res.data.session_id}).`);
      } else {
        notify('warning', 'Authorization verified — Server unavailable', res.data.server_message || `${resItem.name} is unreachable.`);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        notify('error', 'Access denied', err.message);
      }
    } finally {
      setAccessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel hud-corners rounded-2xl relative overflow-hidden min-h-[240px] flex flex-col justify-end p-6 sm:p-8">
        <div className="absolute inset-0 z-0 opacity-85">
          <SecureTunnel3D />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b1120]/90 via-[#0b1120]/55 to-[#0b1120]/20" />
        </div>
        <div className="relative z-10 max-w-2xl">
          <Badge tone={user?.role === 'faculty' ? 'emerald' : 'cyan'} className="mb-3">
            <ShieldCheck className="h-3 w-3" />
            {user?.role} Access Clearance
          </Badge>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
            Welcome, <span className="text-gradient-cyber">{user?.full_name}</span>
          </h1>
          <p className="text-sm text-slate-300 mt-2 max-w-xl">
            Your remote session is encrypted, role-verified, and protected by SecureNet&apos;s automated intrusion
            detection &amp; prevention engine.
          </p>
          <div className="flex flex-wrap items-center gap-4 mt-4 text-xs font-mono text-slate-300">
            <span>IP: <strong className="text-cyan-300">{session?.ip_address || '127.0.0.1'}</strong></span>
            <span>Session Expires: <strong className="text-emerald-300">{formatDateTime(session?.expires_at)}</strong></span>
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Server className="h-5 w-5 text-cyan-300" />
            Authorized Lab Resources
          </h2>
          <div className="flex items-center gap-4">
            <Link to="/access-requests" className="text-xs text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1">
              Request elevated lab <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <Link to="/resources" className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1">
              Open full directory <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {resources.map((resItem, idx) => (
            <motion.div
              key={resItem.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: idx * 0.06 }}
              className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="h-10 w-10 rounded-xl bg-cyan-500/12 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                    {resItem.resource_type === 'console' ? <Terminal className="h-5 w-5" /> : <Server className="h-5 w-5" />}
                  </div>
                  <Badge tone={resItem.required_role === 'faculty' ? 'emerald' : 'cyan'}>
                    {resItem.required_role}+
                  </Badge>
                </div>
                <h3 className="font-display text-base font-semibold text-white">{resItem.name}</h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{resItem.description || 'Protected lab endpoint.'}</p>
              </div>

              <button
                onClick={() => void launchResource(resItem)}
                disabled={accessingId === resItem.id}
                className="btn-primary w-full !py-2.5 !text-xs"
              >
                {accessingId === resItem.id ? 'Authorizing…' : 'Request Secure Access'}
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-white">Your Recent Sessions</h3>
          <Link to="/settings" className="text-xs text-cyan-300 hover:text-cyan-200">Manage security</Link>
        </div>
        <div className="divide-y divide-slate-800/60">
          {sessions.map((s) => (
            <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-mono text-slate-200">
                  {s.ip_address} • {parseUserAgent(s.user_agent)}
                  {s.is_current && <span className="ml-2 text-emerald-300 font-semibold">(Current)</span>}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Signed in {formatDateTime(s.login_at)}</p>
              </div>
              <Badge tone={s.status === 'active' ? 'emerald' : s.status === 'revoked' ? 'rose' : 'slate'}>
                {s.status}
              </Badge>
            </div>
          ))}
        </div>
      </div>

      <LabAccessModal resource={granted} onClose={() => setGranted(null)} />
    </div>
  );
};

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  return user?.role === 'admin' ? <AdminDashboard /> : <UserPortal />;
};
