import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ClipboardCheck,
  FileText,
  History,
  KeyRound,
  Loader2,
  Search,
  Server,
  ShieldAlert,
  ShieldBan,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { Badge, EmptyState } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest, buildQuery } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import type { SearchGroup, SearchGroupType, SearchResponse } from '../types';

const GROUP_ICONS: Record<SearchGroupType, React.ComponentType<{ className?: string }>> = {
  alerts: ShieldAlert,
  users: Users,
  resources: Server,
  blocked_ips: ShieldBan,
  login_attempts: KeyRound,
  access_logs: History,
  audit_logs: FileText,
  access_requests: ClipboardCheck,
};

const GROUP_ACCENTS: Record<SearchGroupType, string> = {
  alerts: 'text-rose-300 bg-rose-500/10 border-rose-400/30',
  users: 'text-sky-300 bg-sky-500/10 border-sky-400/30',
  resources: 'text-emerald-300 bg-emerald-500/10 border-emerald-400/30',
  blocked_ips: 'text-amber-300 bg-amber-500/10 border-amber-400/30',
  login_attempts: 'text-cyan-300 bg-cyan-500/10 border-cyan-400/30',
  access_logs: 'text-violet-300 bg-violet-500/10 border-violet-400/30',
  audit_logs: 'text-slate-300 bg-slate-500/10 border-slate-400/30',
  access_requests: 'text-orange-300 bg-orange-500/10 border-orange-400/30',
};

const SUGGESTIONS = ['SQL Injection', '203.0.113', 'blocked', 'admin', 'Lab', 'failed login'];

const Highlight: React.FC<{ text: string; term: string }> = ({ text, term }) => {
  if (!term || !text) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = term.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let index = lower.indexOf(needle, cursor);
  let key = 0;

  while (index !== -1) {
    if (index > cursor) parts.push(text.slice(cursor, index));
    parts.push(
      <mark key={`mark-${key++}`} className="rounded bg-cyan-400/20 px-0.5 text-cyan-200">
        {text.slice(index, index + term.length)}
      </mark>
    );
    cursor = index + term.length;
    index = lower.indexOf(needle, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
};

const GroupSection: React.FC<{ group: SearchGroup; term: string }> = ({ group, term }) => {
  const Icon = GROUP_ICONS[group.type] ?? Search;
  return (
    <section className="glass-panel rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border ${GROUP_ACCENTS[group.type]}`}>
            <Icon className="h-4 w-4" />
          </span>
          <h2 className="font-display text-sm font-semibold text-white">{group.label}</h2>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          {group.total} match{group.total === 1 ? '' : 'es'}
        </span>
      </div>

      <div className="divide-y divide-slate-800/70">
        {group.items.map((item) => (
          <Link
            key={`${group.type}-${item.id}`}
            to={item.url || '/dashboard'}
            className="group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-slate-800/35"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-slate-100 group-hover:text-cyan-200 transition-colors">
                  <Highlight text={item.title} term={term} />
                </p>
                {item.badge && <Badge tone={item.badge_tone}>{item.badge}</Badge>}
              </div>
              {item.subtitle && (
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  <Highlight text={item.subtitle} term={term} />
                </p>
              )}
              {item.description && (
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                  <Highlight text={item.description} term={term} />
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              {item.timestamp && (
                <span className="text-[10px] font-mono text-slate-500">{formatRelativeTime(item.timestamp)}</span>
              )}
              <ArrowRight className="h-3.5 w-3.5 text-slate-600 transition-all group-hover:translate-x-0.5 group-hover:text-cyan-300" />
            </div>
          </Link>
        ))}
      </div>

      {group.total > group.items.length && (
        <div className="px-5 py-2.5 border-t border-slate-800/70 text-[11px] text-slate-500">
          Showing {group.items.length} of {group.total} matches. Refine your search to narrow it down.
        </div>
      )}
    </section>
  );
};

export const SearchPage: React.FC = () => {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get('q') || '').trim();
  const [input, setInput] = useState(query);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInput(query);
  }, [query]);

  const load = useCallback(async () => {
    if (query.length < 2) {
      setResult(null);
      return;
    }
    setLoading(true);
    try {
      const qs = buildQuery({ q: query, limit: 8 });
      const res = await apiRequest<SearchResponse>(`/api/v1/search${qs}`);
      setResult(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) notify('error', 'Search failed', err.message);
    } finally {
      setLoading(false);
    }
  }, [query, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = (value: string) => {
    const next = value.trim();
    if (next.length < 2) {
      notify('info', 'Keep typing', 'Enter at least 2 characters to search.');
      return;
    }
    setSearchParams({ q: next });
  };

  const clear = () => {
    setInput('');
    setSearchParams({});
    setResult(null);
  };

  const groups = useMemo(() => (result?.groups ?? []).filter((group) => group.total > 0), [result]);
  const total = result?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl px-6 py-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-300/85">Cross-Dataset Search Engine</p>
            <h1 className="mt-1 font-display text-2xl sm:text-[28px] font-bold tracking-tight text-white">
              Search SecureNet
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Search alerts, users, lab resources, blocked IPs, login attempts, access logs, audit events and access requests.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-mono text-cyan-200">
            <Sparkles className="h-3.5 w-3.5" />
            Role-aware results
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
          className="relative mt-5"
        >
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search IP addresses, signatures, emails, actions, resources..."
            className="cyber-input !py-3.5 pl-12 pr-28 text-sm"
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
            {input && (
              <button
                type="button"
                onClick={clear}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button type="submit" className="btn-primary !px-3.5 !py-2 !text-xs">
              Search
            </button>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500">Try:</span>
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              onClick={() => submit(suggestion)}
              className="rounded-full border border-slate-700/70 bg-slate-800/40 px-2.5 py-1 text-[11px] text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-cyan-200"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="glass-panel flex items-center justify-center gap-3 rounded-2xl py-16 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-cyan-300" />
          Searching every dataset you have access to...
        </div>
      )}

      {!loading && query.length < 2 && (
        <div className="glass-panel rounded-2xl">
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="Start typing to search"
            description="The search engine looks across threat alerts, users, lab resources, blocked IPs, login attempts, access logs, audit events and access requests. Enter at least 2 characters."
          />
        </div>
      )}

      {!loading && query.length >= 2 && result && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs text-slate-400">
              <span className="font-semibold text-white">{total}</span> result{total === 1 ? '' : 's'} for{' '}
              <span className="font-mono text-cyan-300">“{query}”</span>
            </p>
            <span className="text-[11px] font-mono text-slate-500">
              {groups.length} categor{groups.length === 1 ? 'y' : 'ies'} • {result.took_ms} ms
            </span>
          </div>

          {groups.length === 0 ? (
            <div className="glass-panel rounded-2xl">
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="No matches found"
                description={`Nothing matched “${query}”. Try a shorter term, a partial IP address, an email address, or a signature name.`}
                action={
                  <button onClick={clear} className="btn-secondary !text-xs">
                    Clear search
                  </button>
                }
              />
            </div>
          ) : (
            <div className="space-y-4">
              {groups.map((group) => (
                <GroupSection key={group.type} group={group} term={query} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
