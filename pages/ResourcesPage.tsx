import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Plus,
  Power,
  Server,
  Terminal,
} from 'lucide-react';
import { LabAccessModal } from '../components/LabAccessModal';
import { Badge, EmptyState, Modal } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { LabResource, Role } from '../types';

export const ResourcesPage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [resources, setResources] = useState<LabResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LabResource | null>(null);
  const [granted, setGranted] = useState<LabResource | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    internal_url: '',
    resource_type: 'web',
    required_role: 'student' as Role,
    is_active: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: LabResource[] }>('/api/v1/resources');
      setResources(res.data.items);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Failed to load resources', err.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', description: '', internal_url: '', resource_type: 'web', required_role: 'student', is_active: true });
    setModalOpen(true);
  };

  const openEdit = (item: LabResource) => {
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description,
      internal_url: item.internal_url,
      resource_type: item.resource_type,
      required_role: item.required_role,
      is_active: item.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/v1/resources/${editing.id}`, { method: 'PATCH', body: form });
        notify('success', 'Resource updated', form.name);
      } else {
        await apiRequest('/api/v1/resources', { method: 'POST', body: form });
        notify('success', 'Resource created', form.name);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Save failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: LabResource) => {
    try {
      await apiRequest(`/api/v1/resources/${item.id}`, {
        method: 'PATCH',
        body: { is_active: !item.is_active },
      });
      notify('success', item.is_active ? 'Resource deactivated' : 'Resource activated', item.name);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Update failed', err.message);
    }
  };

  const handleAccess = async (item: LabResource) => {
    try {
      const res = await apiRequest<LabResource>(`/api/v1/resources/${item.id}/access`, { method: 'POST' });
      setGranted(res.data);
      if (res.data.server_available) {
        notify('success', 'Access granted', `Authorized entry to ${item.name} logged.`);
      } else {
        notify('warning', 'Authorized — Server unavailable', res.data.server_message || `${item.name} is unreachable.`);
      }
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Access denied', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85">Role-Protected Infrastructure</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">Lab Resources</h1>
        </div>
        {isAdmin && (
          <button onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" />
            Add Lab Resource
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card rounded-3xl h-52 animate-pulse" />
          ))}
        </div>
      ) : resources.length === 0 ? (
        <div className="glass-panel rounded-3xl">
          <EmptyState
            icon={<Server className="h-6 w-6" />}
            title="No lab resources available"
            description="No resources are currently visible for your role clearance."
            action={isAdmin ? <button onClick={openCreate} className="btn-primary">Create First Resource</button> : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {resources.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.05 }}
              className={`glass-card rounded-3xl p-5 flex flex-col justify-between gap-4 ${
                !item.is_active ? 'opacity-65' : 'hover:shadow-glow-sm'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-cyan-500/18 to-emerald-500/12 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                    {item.resource_type === 'console' ? <Terminal className="h-5 w-5" /> : <Server className="h-5 w-5" />}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={item.required_role === 'admin' ? 'rose' : item.required_role === 'faculty' ? 'emerald' : 'cyan'}>
                      {item.required_role}
                    </Badge>
                    {!item.is_active && <Badge tone="slate">inactive</Badge>}
                  </div>
                </div>
                <h3 className="font-display text-lg font-semibold text-white">{item.name}</h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed min-h-[36px]">
                  {item.description || 'Protected institutional computing resource.'}
                </p>
                {item.internal_url && (
                  <p className="text-[11px] font-mono text-cyan-300/80 mt-3 truncate">{item.internal_url}</p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-800/70">
                <button onClick={() => void handleAccess(item)} className="btn-primary flex-1 !py-2 !text-xs">
                  Launch Lab
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                {isAdmin && (
                  <>
                    <button onClick={() => openEdit(item)} className="btn-secondary !p-2" title="Edit resource">
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => void handleToggle(item)}
                      className={`btn-secondary !p-2 ${item.is_active ? 'hover:!text-amber-300' : 'hover:!text-emerald-300'}`}
                      title={item.is_active ? 'Deactivate' : 'Activate'}
                    >
                      <Power className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Lab Resource' : 'Create Lab Resource'}
        subtitle="Configure role-based access requirements and internal gateway URL."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Resource Name</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="cyber-input"
              placeholder="AI Research Lab"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="cyber-input min-h-[80px]"
              placeholder="Describe what users can access here..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Internal URL</label>
            <input
              value={form.internal_url}
              onChange={(e) => setForm({ ...form, internal_url: e.target.value })}
              className="cyber-input font-mono text-xs"
              placeholder="https://ai-lab.securenet.local"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Resource Type</label>
              <select
                value={form.resource_type}
                onChange={(e) => setForm({ ...form, resource_type: e.target.value })}
                className="cyber-select w-full"
              >
                <option value="web">Web App</option>
                <option value="console">Console / SSH</option>
                <option value="rdp">Remote Desktop</option>
                <option value="api">API Gateway</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Required Role</label>
              <select
                value={form.required_role}
                onChange={(e) => setForm({ ...form, required_role: e.target.value as Role })}
                className="cyber-select w-full"
              >
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Resource'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Upgraded Access Verification Modal */}
      <LabAccessModal resource={granted} onClose={() => setGranted(null)} />
    </div>
  );
};
