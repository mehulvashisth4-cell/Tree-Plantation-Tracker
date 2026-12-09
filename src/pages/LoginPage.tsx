import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  Eye,
  EyeOff,
  LogIn,
  MapPin,
  Trees,
  UserPlus,
} from 'lucide-react';
import {
  CAMPUS_HERO_PHOTO,
  DEMO_ACCOUNTS,
  loginUser,
  registerUser,
} from '../services/api.js';
import type { AuthUser, UserRole } from '../types/models';
import { TreeImage } from '../components/TreeImage';

interface LoginPageProps {
  onAuthSuccess: (user: AuthUser) => void;
}

type AuthMode = 'signin' | 'register';

const ROLE_OPTIONS: UserRole[] = ['Eco-club Volunteer', 'Campus Gardener'];

const ROLE_HINTS: Record<UserRole, string> = {
  Administrator: 'Full tree registry, health updates, care schedule & user roles',
  'Campus Gardener': 'Update tree health, upload growth photos & complete tasks',
  'Eco-club Volunteer': 'View register, analytics & QR passports, log care visits',
};

export function LoginPage({ onAuthSuccess }: LoginPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [showPassword, setShowPassword] = useState(false);

  // Sign In state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Create Account state
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('Eco-club Volunteer');
  const [department, setDepartment] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setShowPassword(false);
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Please enter your campus email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await loginUser({ email: email.trim(), password });
      onAuthSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
    setSubmitting(true);
    try {
      const user = await loginUser({ email: demoEmail, password: demoPassword });
      onAuthSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid campus email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter them.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await registerUser({
        name: fullName.trim(),
        email: email.trim(),
        password,
        role,
        department: department.trim() || 'Campus Green Initiative',
      });
      onAuthSuccess(user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create account.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#18241E] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Botanical Brand & Overview Panel */}
      <section className="lg:col-span-6 relative overflow-hidden bg-[#1B4332] text-white flex flex-col justify-between p-8 sm:p-12 min-h-[280px] lg:min-h-screen">
        <div className="absolute inset-0">
          <TreeImage
            src={CAMPUS_HERO_PHOTO}
            alt="Sunlit green tree canopy across campus grounds"
            label="Campus Tree Canopy"
            className="w-full h-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#133123]/80 via-[#133123]/70 to-[#133123]/95" />
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-[#2D6A4F] border border-white/15 flex items-center justify-center text-white shrink-0">
            <Trees className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="font-display font-semibold text-lg tracking-tight text-white">
            Tree Plantation Tracker
          </span>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-lg">
          <p className="text-xs font-medium text-[#B7E4C7]">
            GLA University, Mathura · Survival &amp; Accountability System
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white mt-2.5 leading-[1.1] [text-wrap:balance]">
            Keeping Every Campus Tree Alive
          </h1>

          <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#DCE8E0]">
            <div className="flex items-start gap-2.5">
              <Trees className="h-4 w-4 text-[#B7E4C7] shrink-0 mt-0.5" />
              <span>Scannable QR Tree Passports &amp; growth timelines</span>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="h-4 w-4 text-[#B7E4C7] shrink-0 mt-0.5" />
              <span>4-tier health alerts on GLA University Maps</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CalendarCheck2 className="h-4 w-4 text-[#B7E4C7] shrink-0 mt-0.5" />
              <span>Cohort survival analytics &amp; role-based care logs</span>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-[#B7E4C7]/80">
          Campus Tree Survival &amp; Accountability Management System
        </p>
      </section>

      {/* Right Authentication Form Panel */}
      <section className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white border border-[#E3DFD3] rounded-2xl p-6 sm:p-8">
            {/* Mode Switch */}
            <div
              className="grid grid-cols-2 gap-1 p-1 bg-[#F6F4EE] border border-[#E3DFD3] rounded-lg"
              role="tablist"
              aria-label="Authentication mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white text-[#133123] shadow-xs border border-[#DCD6C8]'
                    : 'text-[#55635B] hover:text-[#133123]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#133123] shadow-xs border border-[#DCD6C8]'
                    : 'text-[#55635B] hover:text-[#133123]'
                }`}
              >
                Create Account
              </button>
            </div>

            <div className="mt-6">
              <h2 className="font-display text-2xl font-bold text-[#133123]">
                {mode === 'signin'
                  ? 'Welcome back'
                  : 'Register campus account'}
              </h2>
              <p className="text-sm text-[#55635B] mt-1">
                {mode === 'signin'
                  ? 'Sign in with your Administrator, Gardener, or Volunteer account.'
                  : 'Create a Campus Gardener or Eco-club Volunteer account.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C] flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {mode === 'signin' ? (
              <form
                onSubmit={handleSignIn}
                noValidate
                className="mt-6 space-y-4"
              >
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-[#4C5C53]"
                  >
                    Campus Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="coordinator@campus.edu"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] placeholder:text-[#78877E] focus:outline-none focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-[#4C5C53]"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] placeholder:text-[#78877E] focus:outline-none focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64736A] hover:text-[#18241E] cursor-pointer"
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleRegister}
                noValidate
                className="mt-6 space-y-4"
              >
                <div>
                  <label
                    htmlFor="reg-name"
                    className="block text-xs font-semibold text-[#4C5C53]"
                  >
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Priya Sharma"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-semibold text-[#4C5C53]"
                  >
                    Campus Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@campus.edu"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-role"
                      className="block text-xs font-semibold text-[#4C5C53]"
                    >
                      Campus Role
                    </label>
                    <select
                      id="reg-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="mt-1.5 w-full px-3 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-dept"
                      className="block text-xs font-semibold text-[#4C5C53]"
                    >
                      Department / Club
                    </label>
                    <input
                      id="reg-dept"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g., NSS Eco-Club"
                      className="mt-1.5 w-full px-3 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-semibold text-[#4C5C53]"
                    >
                      Password
                    </label>
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="mt-1.5 w-full px-3 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-confirm"
                      className="block text-xs font-semibold text-[#4C5C53]"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="mt-1.5 w-full px-3 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting ? 'Creating Account...' : 'Create Account'}
                  </span>
                </button>
              </form>
            )}
          </div>

          {/* Quick Demo Accounts for Viva Presentation */}
          {mode === 'signin' && (
            <div className="bg-white border border-[#E3DFD3] rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#133123]">
                  Quick Demo Accounts
                </h3>
                <span className="text-[11px] text-[#64736A]">
                  Click any role to sign in
                </span>
              </div>

              <div className="mt-3 divide-y divide-[#EAE6DC]">
                {DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoLogin(acct.email, acct.password)}
                    className="w-full py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3 text-left hover:text-[#1B4332] group cursor-pointer disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#18241E] group-hover:text-[#1B4332] truncate">
                        {acct.name} · {acct.role}
                      </p>
                      <p className="text-[11px] text-[#55635B] mt-0.5 truncate">
                        {ROLE_HINTS[acct.role]}
                      </p>
                      <p className="font-mono text-[11px] text-[#64736A] mt-0.5 truncate">
                        {acct.email} / {acct.password}
                      </p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[#64736A] group-hover:text-[#1B4332] shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
