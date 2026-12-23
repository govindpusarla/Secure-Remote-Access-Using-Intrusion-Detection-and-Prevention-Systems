import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Database, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { Badge, EmptyState } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, getStoredToken } from '../lib/api';
import { formatDateTime } from '../lib/format';

interface BackupRecord {
  id: string;
  database_type: 'SQLite' | 'MySQL';
  created_at: string;
  filename: string;
  size_bytes: number;
  sha256: string;
}

export const BackupsPage: React.FC = () => {
  const { notify } = useToast();
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiRequest<{ items: BackupRecord[] }>('/api/v1/backups');
      setBackups(result.data.items);
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Backup history unavailable', error.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { void load(); }, [load]);

  const createBackup = async () => {
    setBusy(true);
    try {
      const result = await apiRequest<BackupRecord>('/api/v1/backups', { method: 'POST' });
      notify('success', 'Backup created', `${result.data.filename} · ${formatBytes(result.data.size_bytes)}`);
      await load();
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Backup failed', error.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadBackup = async (backup: BackupRecord) => {
    try {
      const token = getStoredToken();
      const response = await fetch(`/api/v1/backups/${encodeURIComponent(backup.id)}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new ApiClientError(response.status, body?.error?.code || 'download_failed', body?.error?.message || 'Backup download failed.');
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = backup.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Download failed', error.message);
      else notify('error', 'Download failed', 'Unable to reach the SecureNet server.');
    }
  };

  const restoreBackup = async (backup: BackupRecord) => {
    const confirmed = window.confirm(
      `Restore ${backup.filename}? This replaces the configured database with this backup and may discard newer data.`
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiRequest(`/api/v1/backups/${encodeURIComponent(backup.id)}/restore`, { method: 'POST' });
      notify('success', 'Database restored', 'Sign in again if the restored session is no longer valid.');
      await load();
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Restore failed', error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl px-6 py-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85">Disaster Recovery</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">Database Backups</h1>
          <p className="text-xs text-slate-400 mt-1">Admin-only, integrity-checked backup and recovery operations.</p>
        </div>
        <button onClick={() => void createBackup()} disabled={busy} className="btn-primary">
          <Database className="h-4 w-4" />{busy ? 'Working…' : 'Create backup'}
        </button>
      </div>

      <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4 flex gap-3 text-xs text-amber-100/90">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
        <p>Restoring replaces the active database. Only restore trusted backups during a maintenance window. MySQL backups require the MySQL command-line tools on the server.</p>
      </div>

      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-white">Backup history</h2>
          <button onClick={() => void load()} className="btn-secondary !py-1.5"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh</button>
        </div>
        {backups.length === 0 ? (
          <EmptyState icon={<Database className="h-6 w-6" />} title={loading ? 'Loading backups…' : 'No backups yet'} description="Create a backup to store an integrity-checked recovery point." />
        ) : (
          <div className="divide-y divide-slate-800/70">
            {backups.map((backup) => (
              <div key={backup.id} className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><p className="font-mono text-xs text-slate-100 truncate">{backup.filename}</p><Badge tone={backup.database_type === 'SQLite' ? 'cyan' : 'emerald'}>{backup.database_type}</Badge></div>
                  <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(backup.created_at)} · {formatBytes(backup.size_bytes)}</p>
                  <p className="font-mono text-[10px] text-slate-600 mt-1 truncate">SHA-256 {backup.sha256}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => void downloadBackup(backup)} className="btn-secondary !py-1.5"><Download className="h-3.5 w-3.5" />Download</button>
                  <button onClick={() => void restoreBackup(backup)} disabled={busy} className="btn-danger !py-1.5"><RotateCcw className="h-3.5 w-3.5" />Restore</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
