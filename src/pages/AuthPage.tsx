import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Gift, Info, Loader2, Lock, Mail, User, KeyRound, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';

type AuthView = 'login' | 'register' | 'confirm' | 'forgot' | 'reset';

interface AuthPageProps {
  initialView: 'login' | 'register' | 'forgot';
}

export function AuthPage({ initialView }: AuthPageProps) {
  const {
    user,
    authMode,
    login,
    register,
    confirmSignUp,
    resendConfirmationCode,
    forgotPassword,
    resetPassword,
  } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const nextPath =
    searchParams.get('next') ||
    (location.state as { from?: string } | null)?.from ||
    '/dashboard';

  const [view, setView] = useState<AuthView>(initialView);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [devResetCode, setDevResetCode] = useState('');

  useEffect(() => {
    setView(initialView);
    setError('');
    setInfoMessage('');
  }, [initialView]);

  useEffect(() => {
    if (user) {
      navigate(nextPath, { replace: true });
    }
  }, [user, navigate, nextPath]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);

    try {
      if (view === 'login') {
        await login(email, password);
        toast.success('Welcome back! Happy gifting.');
        navigate(nextPath, { replace: true });
      } else if (view === 'register') {
        const res = await register(name, email, password);
        if (res.needsConfirmation) {
          setEmail(res.email);
          setInfoMessage(
            'Account created! Enter the verification code sent to your email by Amazon Cognito.',
          );
          setView('confirm');
        } else {
          toast.success('Account created! Welcome to Secret Santa, Sorted.');
          navigate(nextPath, { replace: true });
        }
      } else if (view === 'confirm') {
        await confirmSignUp(email, code);
        toast.success('Email verified! Signing you in...');
        await login(email, password);
        navigate(nextPath, { replace: true });
      } else if (view === 'forgot') {
        const res = await forgotPassword(email);
        setInfoMessage(res.message);
        setDevResetCode(res.devResetCode || '');
        if (res.devResetCode) {
          setCode(res.devResetCode);
        }
        setView('reset');
      } else if (view === 'reset') {
        const msg = await resetPassword(email, code, password);
        toast.success(msg);
        setPassword('');
        setCode('');
        setDevResetCode('');
        setView('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError('');
    try {
      await resendConfirmationCode(email);
      toast.success('Verification code resent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code.');
    }
  };

  const titles: Record<AuthView, { heading: string; sub: string }> = {
    login: {
      heading: 'Welcome Back',
      sub: 'Sign in to view your events, wishlist, and sealed Secret Santa match.',
    },
    register: {
      heading: 'Create Your Account',
      sub: 'Join Secret Santa, Sorted in seconds and organize private gift exchanges.',
    },
    confirm: {
      heading: 'Verify Your Email',
      sub: 'Enter the confirmation code Amazon Cognito emailed to you.',
    },
    forgot: {
      heading: 'Reset Password',
      sub: 'Enter your account email to receive a password reset code.',
    },
    reset: {
      heading: 'Choose a New Password',
      sub: 'Enter your 6-digit reset code and a strong new password.',
    },
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-md flex-col justify-center px-4 py-12 sm:px-0">
      <div className="festive-card overflow-hidden rounded-3xl">
        <div className="h-1.5 bg-gradient-to-r from-[#781D2D] via-[#D6B36A] to-[#245B45]" />
        <div className="p-7 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#B91C2C] to-[#781D2D] text-[#EFE2C1] shadow-sm">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-semibold text-[#781D2D]">
                {titles[view].heading}
              </h1>
              <p className="text-xs text-[#5F5456]">{titles[view].sub}</p>
            </div>
          </div>

          {authMode === 'local' ? (
            <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#245B45]/25 bg-[#245B45]/8 p-3.5 text-xs leading-relaxed text-[#1A4332]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#245B45]" />
              <p>
                <strong>Local Development Mode:</strong> AWS Cognito is not configured yet, so
                accounts are stored locally with salted scrypt password hashes for testing. Switch{' '}
                <code>VITE_AUTH_MODE=cognito</code> for production AWS authentication.
              </p>
            </div>
          ) : (
            <div className="mb-5 flex items-center gap-2 rounded-2xl border border-[#D6B36A]/45 bg-[#F8F6F3] px-3.5 py-2.5 text-xs font-medium text-[#781D2D]">
              <CheckCircle2 className="h-4 w-4 text-[#245B45]" />
              Secured by Amazon Cognito
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 rounded-2xl border border-[#D6B36A]/55 bg-[#EFE2C1]/30 p-3.5 text-xs leading-relaxed text-[#5D4310]">
              <p>{infoMessage}</p>
              {devResetCode && (
                <p className="mt-2 font-mono text-sm font-bold tracking-widest text-[#781D2D]">
                  Dev Code: {devResetCode}
                </p>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-2xl border border-[#B91C2C]/30 bg-[#B91C2C]/8 p-3.5 text-xs text-[#781D2D]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {view === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F5456]" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Clara Claus"
                    className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 py-2.5 pl-10 pr-4 text-sm text-[#1F1A1B] transition focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F5456]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 py-2.5 pl-10 pr-4 text-sm text-[#1F1A1B] transition focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {(view === 'confirm' || view === 'reset') && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
                  Verification Code
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F5456]" />
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 py-2.5 pl-10 pr-4 font-mono text-sm tracking-widest text-[#1F1A1B] transition focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            {(view === 'login' || view === 'register' || view === 'reset') && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#1F1A1B]">
                    {view === 'reset' ? 'New Password' : 'Password'}
                  </label>
                  {view === 'login' && (
                    <Link
                      to="/forgot-password"
                      className="text-xs font-medium text-[#B91C2C] hover:underline"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F5456]" />
                  <input
                    type="password"
                    required
                    minLength={view === 'login' ? 1 : 8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={view === 'login' ? 'Enter your password' : 'At least 8 characters'}
                    className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 py-2.5 pl-10 pr-4 text-sm text-[#1F1A1B] transition focus:border-[#B91C2C] focus:bg-white focus:outline-none"
                  />
                </div>
                {(view === 'register' || view === 'reset') && authMode === 'cognito' && (
                  <p className="mt-1 text-[11px] text-[#5F5456]">
                    Minimum 8 characters with uppercase, lowercase, and a number.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B91C2C] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9F1624] disabled:cursor-not-allowed disabled:opacity-75"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {view === 'login' && 'Sign In'}
              {view === 'register' && 'Create Account'}
              {view === 'confirm' && 'Verify & Continue'}
              {view === 'forgot' && 'Send Reset Code'}
              {view === 'reset' && 'Update Password'}
            </button>
          </form>

          {view === 'confirm' && (
            <button
              type="button"
              onClick={handleResend}
              className="mt-3 w-full text-center text-xs font-medium text-[#B91C2C] hover:underline"
            >
              Resend verification code
            </button>
          )}

          <div className="mt-6 border-t border-[#EAE2D6] pt-5 text-center text-xs text-[#5F5456]">
            {view === 'login' ? (
              <>
                New to Secret Santa, Sorted?{' '}
                <Link
                  to={`/register${nextPath !== '/dashboard' ? `?next=${encodeURIComponent(nextPath)}` : ''}`}
                  className="font-semibold text-[#B91C2C] hover:underline"
                >
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <Link
                  to={`/login${nextPath !== '/dashboard' ? `?next=${encodeURIComponent(nextPath)}` : ''}`}
                  className="font-semibold text-[#B91C2C] hover:underline"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
