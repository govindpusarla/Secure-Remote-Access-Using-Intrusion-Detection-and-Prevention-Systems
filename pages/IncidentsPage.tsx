import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList, RefreshCw, ShieldAlert } from 'lucide-react';
import { Badge, EmptyState } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { User } from '../types';

interface IncidentNote {
  author_email: string;
  text: string;
  created_at: string;
}

interface Incident {
  id: number;
  alert_id: number;
  category: string;
  source_ip: string;
  destination_ip: string;
  detected_at: string;
  risk_score: number;
  severity: string;
  signature: string;
  detection_source: string;
  prevention_action: string;
  status: 'open' | 'investigating' | 'resolved';
  assigned_to_user_id: number | null;
  assigned_to: string | null;
  notes: IncidentNote[];
  evidence: Array<{ recorded_by: string; description: string; created_at: string }>;
}

export const IncidentsPage: React.FC = () => {
  const { notify } = useToast();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [admins, setAdmins] = useState<User[]>([]);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [status, setStatus] = useState<Incident['status']>('open');
  const [assignee, setAssignee] = useState('');
  const [note, setNote] = useState('');
  const [evidence, setEvidence] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [incidentResult, usersResult] = await Promise.all([
        apiRequest<{ items: Incident[] }>(`/api/v1/incidents${statusFilter ? `?status=${statusFilter}` : ''}`),
        apiRequest<{ items: User[] }>('/api/v1/users?role=admin&status=active&per_page=100'),
      ]);
      setIncidents(incidentResult.data.items);
      setAdmins(usersResult.data.items);
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Could not load incidents', error.message);
    } finally {
      setLoading(false);
    }
  }, [notify, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refreshIncidents = () => void load();
    window.addEventListener('securenet:alert', refreshIncidents);
    return () => window.removeEventListener('securenet:alert', refreshIncidents);
  }, [load]);

  const selectIncident = (incident: Incident) => {
    setSelected(incident);
    setStatus(incident.status);
    setAssignee(incident.assigned_to_user_id ? String(incident.assigned_to_user_id) : '');
    setNote('');
    setEvidence('');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    const body: Record<string, unknown> = {
      status,
      assigned_to_user_id: assignee ? Number(assignee) : null,
    };
    if (note.trim()) body.note = note.trim();
    if (evidence.trim()) body.evidence = evidence.trim();
    try {
      const result = await apiRequest<Incident>(`/api/v1/incidents/${selected.alert_id}`, {
        method: 'PATCH',
        body,
      });
      setSelected(result.data);
      setNote('');
      setEvidence('');
      await load();
      notify('success', 'Investigation updated', `Incident #${selected.alert_id}`);
    } catch (error) {
      if (error instanceof ApiClientError) notify('error', 'Could not update incident', error.message);
    } finally {
      setSaving(false);
    }
  };

  const tone = (severity: string) => severity === 'high' ? 'rose' : severity === 'medium' ? 'amber' : 'cyan';

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl px-6 py-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-rose-300/85">Incident Response</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">Investigation Queue</h1>
          <p className="text-xs text-slate-400 mt-1">Assign alert investigations, preserve evidence notes, and record resolution.</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="cyber-select text-xs">
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="resolved">Resolved</option>
          </select>
          <button onClick={() => void load()} className="btn-secondary !py-2 !px-3"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh</button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-5 glass-panel rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-cyan-300" />
            <h2 className="font-display text-sm font-semibold text-white">Incidents ({incidents.length})</h2>
          </div>
          {incidents.length === 0 ? (
            <EmptyState icon={<ShieldAlert className="h-6 w-6" />} title="No incidents found" description="IDS and login-guard alerts will appear here for investigation." />
          ) : (
            <div className="divide-y divide-slate-800/70">
              {incidents.map((incident) => (
                <button key={incident.alert_id} onClick={() => selectIncident(incident)} className={`w-full text-left p-4 hover:bg-slate-800/30 ${selected?.alert_id === incident.alert_id ? 'bg-cyan-500/5 border-l-2 border-cyan-400' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-100 truncate">#{incident.alert_id} · {incident.signature}</p>
                    <Badge tone={tone(incident.severity)}>{incident.severity}</Badge>
                  </div>
                  <p className="font-mono text-[11px] text-slate-400 mt-2">{incident.source_ip} → {incident.destination_ip}</p>
                  <p className="text-[11px] text-slate-500 mt-1">{formatDateTime(incident.detected_at)} · Risk {incident.risk_score}/100 · {incident.status}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-7 glass-panel rounded-2xl p-5">
          {!selected ? (
            <div className="min-h-64 grid place-items-center text-center">
              <div><ShieldAlert className="h-8 w-8 text-slate-600 mx-auto" /><p className="text-sm text-slate-300 mt-3">Select an incident to investigate</p></div>
            </div>
          ) : (
            <form onSubmit={save} className="space-y-4">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-cyan-300">Incident #{selected.alert_id} · {selected.detection_source}</p>
                <h2 className="font-display text-lg font-bold text-white mt-1">{selected.signature}</h2>
                <p className="text-xs text-slate-400 mt-1">{selected.category} · Detected {formatDateTime(selected.detected_at)}</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  ['Source IP', selected.source_ip],
                  ['Destination IP', selected.destination_ip],
                  ['Risk score', `${selected.risk_score}/100`],
                  ['Severity', selected.severity],
                  ['Prevention', selected.prevention_action.replace(/_/g, ' ')],
                  ['Assignee', selected.assigned_to || 'Unassigned'],
                ].map(([label, value]) => <div key={label} className="rounded-xl bg-[#0d1424] border border-slate-800 p-3"><p className="text-slate-500">{label}</p><p className="text-slate-200 mt-1 break-words">{value}</p></div>)}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select value={status} onChange={(event) => setStatus(event.target.value as Incident['status'])} className="cyber-select text-xs">
                  <option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option>
                </select>
                <select value={assignee} onChange={(event) => setAssignee(event.target.value)} className="cyber-select text-xs">
                  <option value="">Unassigned</option>{admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.full_name} · {admin.email}</option>)}
                </select>
              </div>
              <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} className="cyber-input resize-y" placeholder="Add investigation note (optional)" />
              <textarea value={evidence} onChange={(event) => setEvidence(event.target.value)} maxLength={2000} rows={2} className="cyber-input resize-y" placeholder="Record evidence description or secure evidence reference (optional)" />
              <div className="flex justify-end"><button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save investigation'}</button></div>

              <div className="border-t border-slate-800 pt-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-200">Investigation history</h3>
                {[...selected.notes.map((item) => ({ by: item.author_email, text: item.text, at: item.created_at, type: 'Note' })), ...selected.evidence.map((item) => ({ by: item.recorded_by, text: item.description, at: item.created_at, type: 'Evidence' }))].sort((a, b) => b.at.localeCompare(a.at)).map((item, index) => (
                  <div key={`${item.type}-${index}`} className="rounded-xl bg-[#0d1424] p-3 text-xs">
                    <div className="flex justify-between gap-2 text-slate-400"><span>{item.type} · {item.by}</span><span>{formatDateTime(item.at)}</span></div>
                    <p className="text-slate-200 mt-1 whitespace-pre-wrap">{item.text}</p>
                  </div>
                ))}
                {selected.notes.length + selected.evidence.length === 0 && <p className="text-xs text-slate-500">No notes or evidence records yet.</p>}
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
};
