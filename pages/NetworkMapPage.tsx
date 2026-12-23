import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { ThreatGlobe3D } from '../components/three/ThreatGlobe3D';
import { Badge } from '../components/ui/Primitives';
import { ApiClientError, apiRequest } from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { DashboardStats, ReportSummary } from '../types';

export const NetworkMapPage: React.FC = () => {
  const { notify } = useToast();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, rRes] = await Promise.all([
        apiRequest<DashboardStats>('/api/v1/dashboard/stats?days=30'),
        apiRequest<ReportSummary>('/api/v1/reports/summary?days=30'),
      ]);
      setStats(sRes.data);
      setReport(rRes.data);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Failed to load map', err.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">3D Global Network Threat Map</h1>
          <p className="text-xs text-slate-400 mt-1">
            Interactive WebGL topology mapping live IDS threat trajectories and active encrypted lab sessions
          </p>
        </div>
        <button onClick={() => void load()} className="btn-secondary !py-2 !px-3.5 !text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Vectors
        </button>
      </div>

      <ThreatGlobe3D stats={stats} heightClass="h-[520px] sm:h-[580px]" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5">
          <h2 className="font-display text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-400" />
            Top Source IPs (30d)
          </h2>
          <div className="space-y-2">
            {(report?.alerts.top_source_ips ?? []).map((src) => (
              <div key={src.source_ip} className="flex items-center justify-between rounded-xl bg-[#0d1424] border border-slate-800 px-3.5 py-2.5 text-xs font-mono">
                <span className="text-rose-300">{src.source_ip}</span>
                <Badge tone="rose">{src.alerts} events</Badge>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h2 className="font-display text-sm font-semibold text-white mb-3">Active Remote Sessions</h2>
          <div className="space-y-2">
            {(stats?.active_sessions ?? []).map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl bg-[#0d1424] border border-slate-800 px-3.5 py-2.5 text-xs">
                <div>
                  <p className="text-slate-100 font-medium">{s.user?.full_name || `User #${s.user_id}`}</p>
                  <p className="font-mono text-[11px] text-slate-400">{s.ip_address}</p>
                </div>
                <Badge tone="emerald">active</Badge>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
