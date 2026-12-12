import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Loader2, Mail, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { captureInviteFromUrl, useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const {
    firebaseUser,
    authReady,
    needsVerification,
    needsRoleSelection,
    isBanned,
    signInWithGoogle,
    signInWithFacebook,
    signInWithEmail,
    signUpWithEmail,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [providerHint, setProviderHint] = useState<string | null>(null);

  useEffect(() => {
    captureInviteFromUrl();
  }, []);

  if (authReady && firebaseUser && !needsVerification && !needsRoleSelection && !isBanned) {
    return <Navigate to="/timeline" replace />;
  }
  if (authReady && firebaseUser && (needsVerification || needsRoleSelection || isBanned)) {
    return <Navigate to="/timeline" replace />;
  }

  const handleAuthError = (err: unknown, providerName?: string) => {
    const msg = err instanceof Error ? err.message : 'Authentication failed';
    if (msg.includes('auth/operation-not-allowed')) {
      setProviderHint(
        `${providerName || 'This sign-in method'} is not yet enabled in your Firebase Console. Open Firebase Console > Authentication > Sign-in method to enable it, or use Google Sign-In.`
      );
      toast.error(`${providerName || 'Provider'} sign-in is disabled in Firebase Console.`);
    } else if (msg.includes('auth/popup-closed-by-user')) {
      toast.info('Sign-in popup was closed.');
    } else {
      toast.error(msg);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProviderHint(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        if (!displayName.trim()) {
          toast.error('Please enter your full name.');
          setSubmitting(false);
          return;
        }
        await signUpWithEmail(email, password, displayName);
        toast.success('Account created. Check your inbox to verify your email.');
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      handleAuthError(err, 'Email/Password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between">
        <Link to="/" className="font-display text-xl font-bold text-slate-900">
          FlowThread
        </Link>
        <Link to="/" className="text-xs font-medium text-slate-600 hover:text-slate-900">
          Back to overview
        </Link>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {mode === 'login' ? 'Sign in to FlowThread' : 'Create your FlowThread account'}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            {mode === 'login'
              ? 'Access your active project threads, milestones, and payment ledger.'
              : 'Collaborate with clients and freelancers with zero commission fees.'}
          </p>

          {providerHint && (
            <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
              {providerHint}
            </div>
          )}

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setProviderHint(null);
                setSubmitting(true);
                try {
                  await signInWithGoogle();
                } catch (err) {
                  handleAuthError(err, 'Google');
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z" />
                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
                <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 8.9 0 10.9 0 13s.6 4.1 1.6 6l3.7-2.8z" />
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.9C3.5 21.4 7.4 24 12 24z" />
              </svg>
              Continue with Google
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setProviderHint(null);
                setSubmitting(true);
                try {
                  await signInWithFacebook();
                } catch (err) {
                  handleAuthError(err, 'Facebook');
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium border border-slate-200 bg-white text-slate-800 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center">
                f
              </span>
              Continue with Facebook
            </button>
          </div>

          <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-slate-200" />
            <span>or use email</span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Samir Patel"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-blue-700 text-white rounded-xl hover:bg-blue-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
              {mode === 'login' ? 'Sign In with Email' : 'Create Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setProviderHint(null);
              }}
              className="font-semibold text-blue-700 hover:underline"
            >
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
