import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, ArrowRight, ShieldCheck, PhoneCall, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getApiError } from '../services/api';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiError(err, 'Invalid email or password.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-surface">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-navy text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center font-bold text-base">
            E
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight leading-none">EDUCALL CRM</p>
            <p className="text-[11px] text-slate-400 mt-1">Education Enquiry & Telecalling Platform</p>
          </div>
        </div>

        <div className="space-y-6 my-12">
          <h1 className="text-3xl font-semibold tracking-tight leading-tight">
            Convert more student enquiries into confirmed admissions.
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed max-w-md">
            Centralize leads, inbound & outbound calling, scheduled follow-ups, registrations, payments, and AI-assisted insights in one workspace.
          </p>

          <div className="space-y-3 pt-4">
            <div className="flex items-center gap-3 text-sm text-slate-300">
              <div className="p-2 rounded-lg bg-white/5 text-indigo-300">
                <PhoneCall className="w-4 h-4" />
              </div>
              <span>Telecaller call logging & provider-ready webhooks</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-300">
              <div className="p-2 rounded-lg bg-white/5 text-indigo-300">
                <Sparkles className="w-4 h-4" />
              </div>
              <span>Gemini AI summaries, qualification & follow-up drafts</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-300">
              <div className="p-2 rounded-lg bg-white/5 text-indigo-300">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span>Role-based access control & MySQL audit trail</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">EDUCALL CRM · Enterprise SaaS Edition</p>
      </div>

      {/* Right Login Form */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="w-8 h-8 rounded-lg bg-accent text-white flex items-center justify-center font-bold text-sm">
              E
            </div>
            <span className="text-base font-semibold text-slate-900">EDUCALL CRM</span>
          </div>

          <div className="crm-card p-8">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">Sign in to your workspace</h2>
            <p className="text-sm text-slate-500 mt-1">
              Use your Admin or Telecaller account credentials.
            </p>

            {error && (
              <div className="mt-5 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="crm-label">Email address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@educall.local"
                    className="crm-input pl-9"
                  />
                </div>
              </div>

              <div>
                <label className="crm-label">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="crm-input pl-9"
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                <span>{loading ? 'Signing in...' : 'Sign in'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
              Initial accounts are created via the backend seed script (<code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">npm run seed</code>). No production credentials are hardcoded in the client.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
