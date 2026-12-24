import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { apiRequest, ApiError, setStoredToken } from '../lib/api';
import type { AuthUser } from '../types';

interface StaffLoginViewProps {
  onLoginSuccess: (user: AuthUser) => void;
  onBackHome: () => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Hospital Admin', email: 'admin@hospital.demo', role: 'Full access · Analytics · Settings · Staff & Facilities' },
  { label: 'Doctor — General Medicine', email: 'dr.mehta@hospital.demo', role: 'Scoped to General Medicine (Token A-015 ready)' },
  { label: 'Doctor — Orthopaedics', email: 'dr.kulkarni@hospital.demo', role: 'Scoped to Orthopaedics (Token B-008)' },
  { label: 'Doctor — Pediatrics', email: 'dr.nair@hospital.demo', role: 'Scoped to Pediatrics queue' },
  { label: 'Receptionist', email: 'reception@hospital.demo', role: 'Walk-in registration & token issuance' },
];

export function StaffLoginView({ onLoginSuccess, onBackHome }: StaffLoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (loginEmail: string, loginPass: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      setStoredToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(email.trim(), password);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#123B66] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Homepage
      </button>

      <div className="grid md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-6 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <h1 className="font-display text-2xl font-extrabold text-[#123B66]">
            Staff & Admin Sign In
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Role-based permissions are enforced on the server for every dashboard action.
          </p>

          {error && (
            <div role="alert" className="mt-5 p-3.5 rounded-lg border border-[#DC4545]/30 bg-[#DC4545]/5 text-sm text-[#DC4545] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-[#123B66] mb-1.5">
                Staff Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@hospital.demo"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0] focus:border-[#1769E0]"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-[#123B66] mb-1.5">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0] focus:border-[#1769E0]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        </div>

        <div className="md:col-span-6 bg-[#EAF3FF]/50 border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-bold text-[#123B66]">
            Demo Role Accounts
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Fictional preview accounts (password: <span className="font-mono text-[#123B66]">demo123</span>). Select any role to sign in directly.
          </p>

          <div className="mt-5 divide-y divide-slate-200 border-t border-slate-200">
            {DEMO_ACCOUNTS.map((acct) => (
              <div key={acct.email} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#123B66] truncate">{acct.label}</p>
                  <p className="text-xs text-[#64748B] truncate">{acct.role}</p>
                  <p className="font-mono text-[11px] text-[#64748B] mt-0.5 truncate">{acct.email}</p>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail(acct.email);
                    setPassword('demo123');
                    performLogin(acct.email, 'demo123');
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-[#1769E0] bg-white border border-slate-300 rounded-lg hover:border-[#1769E0] hover:bg-[#EAF3FF] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
