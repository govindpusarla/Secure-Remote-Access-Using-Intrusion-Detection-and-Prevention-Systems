import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Shield,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { AuthScene3D } from '../components/three/AuthScene3D';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError } from '../lib/api';

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@securenet.local', password: 'Admin@12345', tone: 'hover:border-cyan-400/50 hover:text-cyan-200' },
  { role: 'Faculty', email: 'faculty@securenet.local', password: 'Faculty@12345', tone: 'hover:border-emerald-400/50 hover:text-emerald-200' },
  { role: 'Student', email: 'student@securenet.local', password: 'Student@12345', tone: 'hover:border-sky-400/50 hover:text-sky-200' },
];

export const LoginPage: React.FC = () => {
  const { login, completeMfaLogin } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const prefillEmail = (location.state as { email?: string } | null)?.email ?? '';

  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError({ code: 'missing_field', message: 'Please enter both your email address and password.' });
      return;
    }
    setSubmitting(true);
    try {
      const result = await login(email.trim(), password);
      if (result.mfa_required && result.challenge_token) {
        setChallengeToken(result.challenge_token);
        setPassword('');
        notify('info', 'Verify your identity', 'Enter your authenticator code or an unused recovery code.');
        return;
      }
      if (!result.user) {
        setError({ code: 'invalid_response', message: 'The server did not return an authenticated user.' });
        return;
      }
      const user = result.user;
      notify('success', `Welcome back, ${user.full_name}`, `Signed in with ${user.role} privileges.`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({ code: 'unknown', message: 'Unable to sign in right now. Please try again.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken || !mfaCode.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      const user = await completeMfaLogin(challengeToken, mfaCode.trim());
      notify('success', `Welcome back, ${user.full_name}`, `Signed in with ${user.role} privileges.`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({ code: 'unknown', message: 'Verification failed. Please try again.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const cancelMfa = () => {
    setChallengeToken(null);
    setMfaCode('');
    setError(null);
  };

  const fillDemo = (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setError(null);
  };

  const isBlockedError = error?.code === 'ip_blocked' || error?.code === 'too_many_attempts';

  return (
    <div className="min-h-screen relative flex flex-col lg:flex-row overflow-hidden bg-obsidian-950">
      {/* Ambient full-screen grid & soft gradients */}
      <div className="pointer-events-none fixed inset-0 cyber-grid opacity-30" />
      <div className="pointer-events-none fixed -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-cyan-500/10 blur-[120px]" />
      <div className="pointer-events-none fixed -bottom-40 -right-40 h-[520px] w-[520px] rounded-full bg-emerald-500/10 blur-[120px]" />

      {/* Left 3D Cyber Defense Hero Panel */}
      <div className="relative lg:w-[54%] xl:w-[58%] min-h-[300px] lg:min-h-screen flex flex-col justify-between p-6 sm:p-10 z-10">
        {/* Live WebGL 3D Shield Core */}
        <div className="absolute inset-0 z-0">
          <AuthScene3D variant="login" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian-950 via-transparent to-obsidian-950/50 lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-obsidian-950/90" />
        </div>

        {/* Brand header */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 flex items-center gap-3"
        >
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-cyan-400/20 to-emerald-400/20 border border-cyan-400/40 flex items-center justify-center shadow-glow-sm backdrop-blur">
            <Shield className="h-6 w-6 text-cyan-300" />
          </div>
          <div>
            <p className="font-display text-lg font-bold tracking-wide text-white leading-none">
              Secure<span className="text-cyan-300">Net</span>
            </p>
            <p className="text-[11px] font-mono text-cyan-300/75 mt-1 tracking-wider uppercase">
              Zero-Trust IDPS Gateway
            </p>
          </div>
        </motion.div>

        {/* Bottom 3D hero caption */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="relative z-10 hidden lg:block max-w-lg pb-4"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-obsidian-950/60 backdrop-blur px-3.5 py-1.5 text-xs font-mono text-cyan-200 mb-4">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            Suricata IDS &amp; Automated IPS Active
          </div>
          <h1 className="font-display text-4xl xl:text-5xl font-bold leading-[1.08] tracking-tight text-gradient-cyber">
            Defend Every Remote Lab Connection.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300/90">
            Real-time intrusion detection, automated brute-force prevention, and hierarchical role-based access to
            institutional computing labs — unified inside one command center.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-3">
            {[
              { label: 'Brute-Force Shield', value: 'Auto-Block', icon: ShieldCheck },
              { label: 'Access Control', value: 'RBAC 3-Tier', icon: UserCheck },
              { label: 'Alert Pipeline', value: 'EVE JSON', icon: Sparkles },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-2xl border border-slate-700/60 bg-obsidian-950/55 backdrop-blur-md p-3"
                >
                  <Icon className="h-4 w-4 text-cyan-300 mb-1.5" />
                  <p className="text-xs font-semibold text-white">{item.value}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{item.label}</p>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* Right Glassmorphic Auth Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-5 py-8 lg:px-12">
        <motion.div
          initial={{ opacity: 0, y: 22, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="w-full max-w-md glass-panel rounded-3xl p-7 sm:p-9"
        >
          <div className="mb-7">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">Sign in</h2>
            <p className="text-sm text-slate-400 mt-1.5">
              Authenticate to access protected labs and live security telemetry.
            </p>
          </div>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mb-5 rounded-2xl border p-3.5 flex items-start gap-3 text-sm ${
                isBlockedError
                  ? 'bg-rose-500/15 border-rose-500/45 text-rose-100'
                  : 'bg-amber-500/12 border-amber-400/40 text-amber-100'
              }`}
            >
              {isBlockedError ? (
                <ShieldBan className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold text-xs uppercase tracking-wider opacity-90">
                  {error.code === 'ip_blocked'
                    ? 'IP Address Blocked by IPS'
                    : error.code === 'too_many_attempts'
                      ? 'Brute-Force Protection Triggered'
                      : error.code === 'account_suspended'
                        ? 'Account Suspended'
                        : 'Authentication Failed'}
                </p>
                <p className="text-xs mt-1 leading-relaxed opacity-95">{error.message}</p>
              </div>
            </motion.div>
          )}

          {challengeToken ? (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="rounded-2xl border border-cyan-400/25 bg-cyan-400/5 p-4 text-xs text-slate-300">
                Password verified. Enter a 6-digit authenticator code or one of your saved recovery codes.
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Verification code</label>
                <input
                  inputMode="text"
                  autoComplete="one-time-code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="Authenticator or recovery code"
                  className="cyber-input font-mono tracking-widest"
                  autoFocus
                  required
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-primary w-full !py-3 text-sm">
                {submitting ? 'Verifying code…' : <>Verify and continue <ArrowRight className="h-4 w-4" /></>}
              </button>
              <button type="button" onClick={cancelMfa} className="btn-secondary w-full justify-center !py-2.5 text-xs">
                Back to password
              </button>
            </form>
          ) : <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@securenet.local"
                  className="cyber-input pl-10"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="cyber-input pl-10 pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 transition-colors"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full !py-3 mt-2 text-sm">
              {submitting ? (
                <>
                  <span className="h-4 w-4 rounded-full border-2 border-obsidian-950/30 border-t-obsidian-950 animate-spin" />
                  Verifying Credentials…
                </>
              ) : (
                <>
                  Access SecureNet
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>}

          {/* One-click demo account quick-fill */}
          {!challengeToken && <div className="mt-6 pt-5 border-t border-slate-800/80">
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              Quick Demo Credentials
            </p>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => fillDemo(acc)}
                  className={`rounded-xl border border-slate-700/70 bg-obsidian-950/65 px-2.5 py-2 text-xs font-medium text-slate-300 transition-all duration-200 hover:-translate-y-0.5 ${acc.tone}`}
                >
                  {acc.role}
                </button>
              ))}
            </div>
          </div>}

          {!challengeToken && <p className="mt-6 text-center text-xs text-slate-400">
            Need a campus lab account?{' '}
            <Link to="/register" className="font-semibold text-cyan-300 hover:text-cyan-200 transition-colors">
              Create account
            </Link>
          </p>}
        </motion.div>
      </div>
    </div>
  );
};
