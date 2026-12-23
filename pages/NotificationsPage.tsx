import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CheckCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge, EmptyState } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { NotificationItem } from '../types';

type Filter = 'all' | 'unread';

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiRequest<{ items: NotificationItem[]; unread_count: number }>('/api/v1/notifications');
      setItems(result.data.items);
      setUnreadCount(result.data.unread_count);
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Alerts unavailable', error.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener('securenet:notification', refresh);
    return () => window.removeEventListener('securenet:notification', refresh);
  }, [load]);

  const visibleItems = useMemo(
    () => (filter === 'unread' ? items.filter((item) => !item.is_read) : items),
    [filter, items]
  );

  const markRead = async (item: NotificationItem) => {
    if (item.is_read) return;
    try {
      const result = await apiRequest<NotificationItem>(`/api/v1/notifications/${item.id}/read`, {
        method: 'POST',
      });
      setItems((current) => current.map((entry) => (entry.id === item.id ? result.data : entry)));
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Could not update alert', error.message);
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/v1/notifications/read-all', { method: 'POST' });
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      setUnreadCount(0);
      notify('success', 'Alerts cleared', 'All notifications are marked as read.');
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Could not clear alerts', error.message);
    }
  };

  const openItem = async (item: NotificationItem) => {
    await markRead(item);
    if (item.category === 'access_request') {
      navigate('/access-requests');
    } else if (item.category === 'security' && user?.role === 'admin') {
      navigate('/alerts');
    }
  };

  const severityTone = (severity: NotificationItem['severity']) => {
    if (severity === 'critical' || severity === 'high') return 'rose';
    if (severity === 'medium') return 'amber';
    if (severity === 'low') return 'emerald';
    return 'slate';
  };

  return (
    <div className="space-y-5">
      <header className="glass-panel rounded-2xl px-6 py-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85">Security Center</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">Alerts &amp; Notifications</h1>
          <p className="text-xs text-slate-400 mt-1">
            {user?.role === 'admin'
              ? 'Security alerts, access requests and administrator notifications.'
              : 'Your security notices and laboratory access updates.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={unreadCount > 0 ? 'rose' : 'slate'}>{unreadCount} unread</Badge>
          <button onClick={() => void load()} className="btn-secondary !py-2 !px-3">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          {unreadCount > 0 && (
            <button onClick={() => void markAllRead()} className="btn-primary !py-2 !px-3">
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
        </div>
      </header>

      <div className="flex gap-2">
        {(['all', 'unread'] as const).map((value) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className={`rounded-xl border px-3.5 py-1.5 text-xs capitalize ${
              filter === value
                ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                : 'border-slate-800 bg-[#131b2c] text-slate-400 hover:text-white'
            }`}
          >
            {value === 'all' ? `All (${items.length})` : `Unread (${unreadCount})`}
          </button>
        ))}
      </div>

      <section className="glass-panel rounded-2xl overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading alerts…</div>
        ) : visibleItems.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title={filter === 'unread' ? 'No unread alerts' : 'No alerts yet'}
            description={
              filter === 'unread'
                ? 'You are up to date.'
                : user?.role === 'admin'
                  ? 'Security notifications and access updates will appear here.'
                  : 'Security notices and laboratory access decisions will appear here.'
            }
          />
        ) : (
          <div className="divide-y divide-slate-800/70">
            {visibleItems.map((item) => (
              <button
                key={item.id}
                onClick={() => void openItem(item)}
                className={`w-full px-5 py-4 flex items-start gap-3 text-left hover:bg-slate-800/30 ${
                  item.is_read ? '' : 'bg-cyan-500/[0.035]'
                }`}
              >
                <span className={`mt-1 rounded-xl border p-2 ${
                  item.severity === 'critical' || item.severity === 'high'
                    ? 'border-rose-400/25 bg-rose-500/10 text-rose-300'
                    : 'border-cyan-400/20 bg-cyan-500/10 text-cyan-300'
                }`}>
                  {item.category === 'security' ? <ShieldAlert className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={`text-sm ${item.is_read ? 'font-medium text-slate-200' : 'font-semibold text-white'}`}>
                      {item.title}
                    </span>
                    <Badge tone={severityTone(item.severity)}>{item.severity}</Badge>
                    {!item.is_read && <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" aria-label="Unread" />}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-400">{item.message}</span>
                  <span className="mt-2 block text-[10px] font-mono text-slate-500">
                    {item.category.replace(/_/g, ' ')} · {formatDateTime(item.created_at)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
