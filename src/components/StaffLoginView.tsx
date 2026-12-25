import { useState, useEffect } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type { AuthUser } from '../types';

interface StaffLoginViewProps {
  onLoginSuccess: (user: AuthUser) => void;
  onBackHome: () => void;
}

interface DemoAccountItem {
  label: string;
  email: string;
  role: string;
  summary: string;
}

interface DemoAccountsResponse {
  demo_mode: boolean;
  password: string;
  accounts: DemoAccountItem[];
}

export function StaffLoginView({ onLoginSuccess, onBackHome }: StaffLoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoInfo, setDemoInfo] = useState<DemoAccountsResponse | null>(null);

  useEffect(() => {
    apiRequest<DemoAccountsResponse>('/public/demo-accounts')
      .then((res) => {
        if (res.demo_mode && Array.isArray(res.accounts) && res.accounts.length > 0) {
          setDemoInfo(res);
        }
      })
      .catch(() => setDemoInfo(null));
  }, []);

  const performLogin = async (loginEmail: string, loginPass: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser; session_mode?: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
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

      <div className={`grid gap-8 items-start ${demoInfo ? 'md:grid-cols-12' : 'max-w-lg mx-auto'}`}>
        <div className={`${demoInfo ? 'md:col-span-6' : ''} bg-white border border-slate-200 rounded-xl p-6 sm:p-8`}>
          <div className="flex items-center gap-2 text-[#1769E0] text-xs font-semibold mb-2">
            <ShieldCheck className="w-4 h-4" />
            Patients never need to sign in
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#123B66]">
            Staff &amp; Admin Sign In
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Role-based permissions and protected browser sessions are enforced by the server for every dashboard action.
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
                placeholder="Enter staff password"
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

        {demoInfo && (
          <div className="md:col-span-6 bg-[#EAF3FF]/50 border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-base font-bold text-[#123B66]">
              Demo Role Accounts
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Fictional preview accounts only (shown because Demo Mode is active). Password:{' '}
              <span className="font-mono font-semibold text-[#123B66] select-all">{demoInfo.password}</span>
            </p>

            <div className="mt-5 divide-y divide-slate-200 border-t border-slate-200">
              {demoInfo.accounts.map((acct) => (
                <div key={acct.email} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#123B66] truncate">{acct.label}</p>
                    <p className="text-xs text-[#64748B] truncate">{acct.summary}</p>
                    <p className="font-mono text-[11px] text-[#64748B] mt-0.5 truncate">{acct.email}</p>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setEmail(acct.email);
                      setPassword(demoInfo.password);
                      performLogin(acct.email, demoInfo.password);
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-[#1769E0] bg-white border border-slate-300 rounded-lg hover:border-[#1769E0] hover:bg-[#EAF3FF] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
