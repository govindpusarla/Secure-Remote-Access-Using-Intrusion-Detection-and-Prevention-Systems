import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '../../lib/format';
import type { Pagination } from '../../types';

export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate' | 'violet';
  className?: string;
}> = ({ children, tone = 'slate', className }) => {
  const styles = {
    cyan: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35',
    emerald: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35',
    amber: 'bg-amber-500/15 text-amber-200 border-amber-400/35',
    rose: 'bg-rose-500/15 text-rose-200 border-rose-400/40',
    slate: 'bg-slate-700/40 text-slate-200 border-slate-600/50',
    violet: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide capitalize whitespace-nowrap',
        styles[tone],
        className
      )}
    >
      {children}
    </span>
  );
};

export const AnimatedNumber: React.FC<{ value: number; className?: string }> = ({ value, className }) => {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = display;
    const diff = value - start;
    if (diff === 0) return;
    const duration = 520;
    const started = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(start + diff * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span className={className}>{display.toLocaleString()}</span>;
};

export const StatCard: React.FC<{
  label: string;
  value: number;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: 'cyan' | 'emerald' | 'amber' | 'rose';
  delay?: number;
}> = ({ label, value, sublabel, icon, accent = 'cyan', delay = 0 }) => {
  const accentMap = {
    cyan: 'text-cyan-300 bg-cyan-500/10 border-cyan-400/25',
    emerald: 'text-emerald-300 bg-emerald-500/10 border-emerald-400/25',
    amber: 'text-amber-300 bg-amber-500/10 border-amber-400/25',
    rose: 'text-rose-300 bg-rose-500/10 border-rose-400/30',
  };
  const glowMap = {
    cyan: 'hover:shadow-glow-sm',
    emerald: 'hover:shadow-glow-emerald',
    amber: 'hover:shadow-[0_0_24px_-8px_rgba(245,158,11,0.38)]',
    rose: 'hover:shadow-glow-danger',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: 'easeOut' }}
      className={cn('glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 group', glowMap[accent])}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium uppercase tracking-[0.08em] text-slate-400">{label}</span>
        <div className={cn('h-9 w-9 rounded-xl border flex items-center justify-center transition-transform duration-300 group-hover:scale-110', accentMap[accent])}>
          {icon}
        </div>
      </div>
      <div>
        <div className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
          <AnimatedNumber value={value} />
        </div>
        {sublabel && <p className="text-xs text-slate-400 mt-1">{sublabel}</p>}
      </div>
    </motion.div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className={cn('relative z-10 w-full glass-panel rounded-3xl p-6 max-h-[90vh] overflow-y-auto', maxWidth)}
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h3 className="font-display text-lg font-bold text-white">{title}</h3>
                {subtitle && <p className="text-xs text-slate-400 mt-1">{subtitle}</p>}
              </div>
              <button
                onClick={onClose}
                className="rounded-xl p-1.5 text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
    <div className="h-14 w-14 rounded-2xl bg-slate-800/70 border border-slate-700/70 flex items-center justify-center text-cyan-300 mb-4">
      {icon}
    </div>
    <h3 className="font-display text-base font-semibold text-white">{title}</h3>
    <p className="text-sm text-slate-400 mt-1 max-w-sm">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const PaginationBar: React.FC<{
  pagination: Pagination | null;
  onPageChange: (page: number) => void;
}> = ({ pagination, onPageChange }) => {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-t border-slate-800/80 text-xs text-slate-400">
      <span>
        Page <strong className="text-slate-100">{pagination.page}</strong> of{' '}
        <strong className="text-slate-100">{pagination.pages}</strong> • {pagination.total} total records
      </span>
      <div className="flex items-center gap-2">
        <button
          disabled={pagination.page <= 1}
          onClick={() => onPageChange(pagination.page - 1)}
          className="btn-secondary !px-3 !py-1.5 !text-xs"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <button
          disabled={pagination.page >= pagination.pages}
          onClick={() => onPageChange(pagination.page + 1)}
          className="btn-secondary !px-3 !py-1.5 !text-xs"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
