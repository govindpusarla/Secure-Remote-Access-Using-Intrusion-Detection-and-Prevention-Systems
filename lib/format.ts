export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (Math.abs(diffSec) < 45) return diffSec >= 0 ? 'just now' : 'in a moment';
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return diffMin > 0 ? `${diffMin}m ago` : `in ${Math.abs(diffMin)}m`;
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return diffHr > 0 ? `${diffHr}h ago` : `in ${Math.abs(diffHr)}h`;
  const diffDay = Math.round(diffHr / 24);
  return diffDay > 0 ? `${diffDay}d ago` : `in ${Math.abs(diffDay)}d`;
}

export function parseUserAgent(ua: string | null | undefined): string {
  if (!ua) return 'Unknown Client';
  if (ua.includes('Edg/')) return 'Edge';
  if (ua.includes('Chrome/')) return 'Chrome';
  if (ua.includes('Firefox/')) return 'Firefox';
  if (ua.includes('Safari/') && !ua.includes('Chrome')) return 'Safari';
  if (ua.toLowerCase().includes('curl')) return 'cURL CLI';
  if (ua.toLowerCase().includes('powershell')) return 'PowerShell';
  if (ua.toLowerCase().includes('python')) return 'Python Client';
  return ua.length > 26 ? `${ua.slice(0, 26)}…` : ua;
}

export function passwordScore(password: string): {
  score: number;
  label: string;
  color: string;
  rules: { len: boolean; upper: boolean; lower: boolean; digit: boolean };
} {
  const rules = {
    len: password.length >= 8 && password.length <= 128,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
  };
  let score = 0;
  if (rules.len) score += 1;
  if (rules.upper) score += 1;
  if (rules.lower) score += 1;
  if (rules.digit) score += 1;
  if (password.length >= 12 && /[^A-Za-z0-9]/.test(password)) score = Math.min(4, score);

  if (!password) return { score: 0, label: 'Enter password', color: 'bg-slate-700', rules };
  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500', rules };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500', rules };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-cyan-400', rules };
  return { score: 4, label: 'Strong', color: 'bg-emerald-400', rules };
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
