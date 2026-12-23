import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { AuthScene3D } from '../components/three/AuthScene3D';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError } from '../lib/api';
import { passwordScore } from '../lib/format';

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'student' | 'faculty'>('student');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = passwordScore(password);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters long.');
      return;
    }
    if (!strength.rules.len || !strength.rules.upper || !strength.rules.lower || !strength.rules.digit) {
      setError('Password must be 8–128 characters and include uppercase, lowercase, and a digit.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password confirmation does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await register({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
      });
      notify('success', 'Account created successfully', `Sign in as ${created.email} to enter SecureNet.`);
      navigate('/login', { replace: true, state: { email: created.email } });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Registration failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col lg:flex-row overflow-hidden bg-obsidian-950">
      <div className="pointer-events-none fixed inset-0 cyber-grid opacity-30" />
      <div className="pointer-events-none fixed -top-40 -left-40 h-[500px] w-[500px] rounded-full bg-emerald-500/10 blur-[120px]" />
      <div className="pointer-events-none fixed -bottom-40 -right-40 h-[500px] w-[500px] rounded-full bg-cyan-500/10 blur-[120px]" />

      {/* Left 3D Cyber Shield Panel */}
      <div className="relative lg:w-[48%] xl:w-[52%] min-h-[260px] lg:min-h-screen flex flex-col justify-between p-6 sm:p-10 z-10">
        <div className="absolute inset-0 z-0">
          <AuthScene3D variant="register" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian-950 via-transparent to-obsidian-950/50 lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-obsidian-950/90" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 flex items-center gap-3"
        >
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-emerald-400/20 to-cyan-400/20 border border-emerald-400/40 flex items-center justify-center backdrop-blur">
            <Shield className="h-6 w-6 text-emerald-300" />
          </div>
          <div>
            <p className="font-display text-lg font-bold tracking-wide text-white leading-none">
              Secure<span className="text-emerald-300">Net</span>
            </p>
            <p className="text-[11px] font-mono text-emerald-300/75 mt-1 tracking-wider uppercase">
              Identity Enrollment
            </p>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="relative z-10 hidden lg:block max-w-md pb-4"
        >
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-gradient-cyber">
            Verified Identity. Protected Access.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300/90">
            Self-registration provisions a role-scoped Student or Faculty account monitored by automated brute-force
            guards and session auditing.
          </p>
          <div className="mt-6 space-y-2.5 text-xs text-slate-300">
            {[
              'Hierarchical RBAC guards every lab endpoint',
              'Opaque bearer sessions with instant revocation',
              'Admin accounts are strictly provisioned by administrators',
            ].map((line) => (
              <div key={line} className="flex items-center gap-2.5">
                <span className="h-5 w-5 rounded-full bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-3 w-3 text-emerald-300" />
                </span>
                <span>{line}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Right Registration Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-5 py-8 lg:px-10">
        <motion.div
          initial={{ opacity: 0, y: 22, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="w-full max-w-md glass-panel rounded-3xl p-7 sm:p-8"
        >
          <div className="mb-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">Create account</h2>
            <p className="text-sm text-slate-400 mt-1">Register for authorized remote laboratory access.</p>
          </div>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 rounded-2xl border border-rose-500/45 bg-rose-500/15 p-3 flex items-start gap-2.5 text-xs text-rose-100"
            >
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Role selection cards */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Account Role</label>
              <div className="grid grid-cols-2 gap-2.5">
                {([
                  {
                    id: 'student',
                    title: 'Student',
                    desc: 'Computer Lab A access',
                    icon: GraduationCap,
                  },
                  {
                    id: 'faculty',
                    title: 'Faculty',
                    desc: 'Student + Cyber Labs',
                    icon: Users,
                  },
                ] as const).map((item) => {
                  const Icon = item.icon;
                  const active = role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRole(item.id)}
                      className={`relative rounded-2xl border p-3 text-left transition-all duration-200 ${
                        active
                          ? 'border-emerald-400/60 bg-emerald-500/12 shadow-glow-emerald'
                          : 'border-slate-700/70 bg-obsidian-950/60 hover:border-slate-600'
                      }`}
                    >
                      <Icon className={`h-4 w-4 mb-1.5 ${active ? 'text-emerald-300' : 'text-slate-400'}`} />
                      <p className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-200'}`}>{item.title}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{item.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Full Name</label>
              <div className="relative">
                <User className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Asha Sharma"
                  className="cyber-input pl-10"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="asha@example.edu"
                  className="cyber-input pl-10"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-300">Password</label>
                <span className="text-[11px] font-mono text-slate-400">{strength.label}</span>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="cyber-input pl-10 pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 transition-colors"
                  aria-label="Toggle password visibility"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {/* Strength meter bars */}
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      strength.score >= idx ? strength.color : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-[11px]">
                {[
                  { ok: strength.rules.len, text: '8–128 characters' },
                  { ok: strength.rules.upper, text: 'Uppercase letter' },
                  { ok: strength.rules.lower, text: 'Lowercase letter' },
                  { ok: strength.rules.digit, text: 'At least one digit' },
                ].map((r) => (
                  <span key={r.text} className={`flex items-center gap-1.5 ${r.ok ? 'text-emerald-300' : 'text-slate-500'}`}>
                    <Check className={`h-3 w-3 ${r.ok ? 'opacity-100' : 'opacity-30'}`} />
                    {r.text}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Confirm Password</label>
              <input
                type={showPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className={`cyber-input ${confirmPassword && !passwordsMatch ? '!border-rose-500/70' : ''}`}
                required
              />
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full !py-3 mt-1">
              {submitting ? (
                <>
                  <span className="h-4 w-4 rounded-full border-2 border-obsidian-950/30 border-t-obsidian-950 animate-spin" />
                  Provisioning Identity…
                </>
              ) : (
                <>
                  Register Account
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-400">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-cyan-300 hover:text-cyan-200 transition-colors">
              Sign in instead
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
};
