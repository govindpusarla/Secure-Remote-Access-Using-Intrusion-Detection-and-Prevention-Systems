import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCheck,
  ClipboardCheck,
  Database,
  Eye,
  Globe,
  History,
  LogOut,
  Menu,
  Radio,
  Search,
  Server,
  Settings,
  Shield,
  ShieldBan,
  Terminal,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, getStoredToken } from '../lib/api';
import { formatDateTime, formatRelativeTime } from '../lib/format';
import type { NotificationItem } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  badge?: number;
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
  const [newAlerts, setNewAlerts] = useState<number>(0);
  const [pendingRequests, setPendingRequests] = useState<number>(0);
  const [cpuPct, setCpuPct] = useState<number>(0);
  const [ramPct, setRamPct] = useState<number>(0);
  const [netStatus, setNetStatus] = useState<string>('Active');
  const [idsMode, setIdsMode] = useState<'live' | 'demo'>('demo');
  const [streamConnected, setStreamConnected] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState<number>(0);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const [globalQuery, setGlobalQuery] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === '/search') {
      setGlobalQuery(new URLSearchParams(location.search).get('q') || '');
    }
  }, [location.pathname, location.search]);

  // Ctrl/Cmd + K focuses the global search box.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const submitGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const term = globalQuery.trim();
    if (term.length < 2) {
      navigate('/search');
      return;
    }
    navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: NotificationItem[]; unread_count: number }>('/api/v1/notifications');
      setNotifications(res.data.items);
      setUnreadNotifs(res.data.unread_count);
    } catch {
      // ignore transient errors
    }
  }, []);

  // Poll health & initial counters
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        await apiRequest('/api/v1/health', { auth: false });
        if (active) setHealthOk(true);
      } catch {
        if (active) setHealthOk(false);
      }
      if (isAdmin) {
        try {
          const statsRes = await apiRequest<{
            ids_mode?: 'live' | 'demo';
            pending_access_requests?: number;
            totals: { new_alerts: number };
            system_metrics?: { cpu_percent: number; ram_percent: number; network_status: string };
          }>('/api/v1/dashboard/stats?days=7');
          if (active) {
            setNewAlerts(statsRes.data.totals.new_alerts);
            setPendingRequests(statsRes.data.pending_access_requests ?? 0);
            setIdsMode(statsRes.data.ids_mode === 'live' ? 'live' : 'demo');
            if (statsRes.data.system_metrics) {
              setCpuPct(Math.round(statsRes.data.system_metrics.cpu_percent));
              setRamPct(Math.round(statsRes.data.system_metrics.ram_percent));
              setNetStatus(statsRes.data.system_metrics.network_status || 'Active');
            }
          }
        } catch {
          // ignore
        }
      }
      if (active) void loadNotifications();
    };
    void poll();
    const timer = window.setInterval(poll, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isAdmin, loadNotifications]);

  // Real-time Server-Sent Events stream (live alerts, notifications, CPU/RAM)
  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    let source: EventSource | null = null;
    try {
      source = new EventSource(`/api/v1/stream/events?token=${encodeURIComponent(token)}`);
      source.onopen = () => setStreamConnected(true);
      source.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (typeof data.unread_notifications === 'number') setUnreadNotifs(data.unread_notifications);
          if (typeof data.new_alerts === 'number') setNewAlerts(data.new_alerts);
          if (typeof data.pending_requests === 'number') setPendingRequests(data.pending_requests);
          if (typeof data.cpu_percent === 'number') setCpuPct(Math.round(data.cpu_percent));
          if (typeof data.ram_percent === 'number') setRamPct(Math.round(data.ram_percent));
          if (data.ids_mode === 'live' || data.ids_mode === 'demo') setIdsMode(data.ids_mode);
          if (Array.isArray(data.alerts) && data.alerts.length > 0) {
            const latest = data.alerts[data.alerts.length - 1];
            const isCritical = latest.severity === 'high' && latest.risk_score >= 90;
            window.dispatchEvent(new CustomEvent('securenet:alert', { detail: latest }));
            notify(
              isCritical ? 'error' : 'warning',
              `${isCritical ? 'Critical' : 'New'} IDS alert · ${latest.severity}`,
              `${latest.category || 'Security event'} · ${latest.source_ip} → ${latest.destination_ip} · ${formatDateTime(latest.alert_time)}`
            );
          }
          if (Array.isArray(data.notifications) && data.notifications.length > 0) {
            const latest = data.notifications[data.notifications.length - 1];
            window.dispatchEvent(new CustomEvent('securenet:notification', { detail: latest }));
            void loadNotifications();
            if (!Array.isArray(data.alerts) || data.alerts.length === 0) {
              const type = latest.severity === 'critical' || latest.severity === 'high'
                ? 'error'
                : latest.severity === 'medium'
                  ? 'warning'
                  : 'info';
              notify(type, latest.title, latest.message);
            }
          }
        } catch {
          // ignore malformed SSE chunk
        }
      };
      source.onerror = () => setStreamConnected(false);
    } catch {
      setStreamConnected(false);
    }
    return () => {
      source?.close();
    };
  }, [user?.id, notify, loadNotifications]);

  const markRead = async (id: number) => {
    try {
      await apiRequest(`/api/v1/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      setUnreadNotifs((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/v1/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadNotifs(0);
    } catch {
      // ignore
    }
  };

  const navItems: NavItem[] = [
    { to: '/dashboard', label: 'Overview', icon: Shield },
    { to: '/notifications', label: 'Alerts & Notifications', icon: Bell, badge: unreadNotifs },
    { to: '/search', label: 'Global Search', icon: Search },
    { to: '/alerts', label: 'Threat Detection', icon: AlertTriangle, adminOnly: true, badge: newAlerts },
    { to: '/incidents', label: 'Incident Response', icon: Shield, adminOnly: true },
    { to: '/backups', label: 'Database Recovery', icon: Database, adminOnly: true },
    { to: '/suricata-search', label: 'Suricata Search', icon: Terminal, adminOnly: true },
    { to: '/engine', label: 'Real-time Monitor', icon: Activity, adminOnly: true },
    { to: '/reports', label: 'Threat Analytics', icon: TrendingUp, adminOnly: true },
    { to: '/network-map', label: 'Network Map', icon: Globe, adminOnly: true },
    { to: '/access-requests', label: 'Access Requests', icon: ClipboardCheck, badge: isAdmin ? pendingRequests : 0 },
    { to: '/access-history', label: 'Access History', icon: History },
    { to: '/users', label: 'Access Control', icon: Users, adminOnly: true },
    { to: '/blocked-ips', label: 'Blocked IPs', icon: ShieldBan, adminOnly: true },
    { to: '/resources', label: 'Lab Resources', icon: Server },
    { to: '/audit-logs', label: 'Activity Logs', icon: Eye, adminOnly: true },
    { to: '/settings', label: 'System Settings', icon: Settings },
  ].filter((i) => !i.adminOnly || isAdmin);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const severityDot = (sev: string) => {
    if (sev === 'critical') return 'bg-rose-500 shadow-[0_0_8px_#f43f5e]';
    if (sev === 'high') return 'bg-orange-400';
    if (sev === 'medium') return 'bg-amber-400';
    return 'bg-emerald-400';
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#131b2c]">
      <div className="flex items-center justify-between px-4 py-5 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center shadow-[0_0_20px_-4px_rgba(239,68,68,0.65)] shrink-0">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-display text-[15px] font-bold text-white leading-none">
              SecureNet <span className="text-cyan-400">IDS</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-1 leading-none">
              Intrusion Detection System
            </p>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1 text-slate-400 hover:text-white"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/45'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.div
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[#263349] border border-slate-600/50"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3">
                    <Icon className={`h-4 w-4 ${isActive ? 'text-cyan-300' : 'text-slate-400'}`} />
                    {item.label}
                  </span>
                  {!!item.badge && item.badge > 0 && (
                    <span className="relative z-10 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3.5 border-t border-slate-800/80 space-y-2.5">
        <div className="rounded-xl bg-[#1a2438] border border-slate-700/60 p-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-slate-200">System Status</span>
            <span
              className={`h-2 w-2 rounded-full ${
                healthOk === false
                  ? 'bg-rose-400 shadow-[0_0_8px_#f43f5e]'
                  : 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
              }`}
            />
          </div>
          <p className="text-[11px] text-slate-400">
            {healthOk === false ? 'API unreachable' : 'All systems operational'}
          </p>
          <p className="text-[10px] font-mono text-slate-300/90 mt-1.5 leading-relaxed">
            {isAdmin
              ? `CPU: ${cpuPct}% | RAM: ${ramPct}% | Network: ${netStatus}`
              : `Role: ${user?.role?.toUpperCase()} | Network: Active`}
          </p>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-slate-800/50 transition-colors"
        >
          <span className="truncate font-mono">{user?.email}</span>
          <LogOut className="h-3.5 w-3.5 shrink-0 ml-2" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#0b1120] text-slate-100">
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 border-r border-slate-800/80 z-30">
        <SidebarContent />
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 w-60 border-r border-slate-800/80 h-full"
            >
              <SidebarContent />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex-1 lg:pl-60 flex flex-col min-w-0 min-h-screen">
        {/* Top Utility Bar with Live Stream Status, Demo Mode Badge & Notifications Bell */}
        <header className="sticky top-0 z-20 h-14 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0d1424]/88 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-slate-700/80 bg-slate-900 p-1.5 text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-slate-400">
              <Radio className={`h-3.5 w-3.5 ${streamConnected ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
              {streamConnected ? 'Live Stream Active' : 'Sync Polling Active'}
            </span>
          </div>

          <form onSubmit={submitGlobalSearch} className="relative mx-2 hidden max-w-md flex-1 md:flex">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              ref={searchRef}
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search alerts, users, IPs, logs..."
              aria-label="Global search"
              className="cyber-input !py-1.5 !pl-9 !pr-16 text-xs"
            />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
              Ctrl K
            </kbd>
          </form>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate('/search')}
              className="rounded-xl border border-slate-700/75 bg-[#151f33] p-2 text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-white md:hidden"
              aria-label="Open search"
            >
              <Search className="h-4 w-4" />
            </button>
            {isAdmin && (
              <span
                title={
                  idsMode === 'live'
                    ? 'Suricata eve.json detected on host'
                    : 'Suricata log file not mounted on this host — showing ingested & simulated IDS telemetry'
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-mono font-semibold uppercase tracking-wider ${
                  idsMode === 'live'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${idsMode === 'live' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                {idsMode === 'live' ? 'Suricata Live' : 'IDS Demo Mode'}
              </span>
            )}

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) void loadNotifications();
                }}
                className="relative rounded-xl border border-slate-700/75 bg-[#151f33] p-2 text-slate-300 hover:text-white hover:border-cyan-400/40 transition-colors"
                aria-label="Open notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center shadow-[0_0_8px_#f43f5e]">
                    {unreadNotifs > 9 ? '9+' : unreadNotifs}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[#141d2f] border border-slate-700/80 shadow-2xl overflow-hidden z-50"
                  >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/80">
                      <span className="text-xs font-semibold text-white">
                        Notifications ({unreadNotifs} unread)
                      </span>
                      {unreadNotifs > 0 && (
                        <button
                          onClick={() => void markAllRead()}
                          className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/70">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-slate-500">No notifications yet.</p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              if (!n.is_read) void markRead(n.id);
                              if (n.category === 'access_request') navigate('/access-requests');
                              else if (n.category === 'security') navigate(isAdmin ? '/alerts' : '/notifications');
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-800/40 transition-colors flex items-start gap-2.5 ${
                              !n.is_read ? 'bg-cyan-500/5' : ''
                            }`}
                          >
                            <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${severityDot(n.severity)}`} />
                            <div className="min-w-0 flex-1">
                              <p className={`text-xs ${!n.is_read ? 'font-semibold text-white' : 'font-medium text-slate-300'}`}>
                                {n.title}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                              <p className="text-[10px] font-mono text-slate-500 mt-1">{formatRelativeTime(n.created_at)}</p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1560px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
};
