import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { MailCheck, RefreshCw, ShieldAlert, Briefcase, Code2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { OnboardingModal } from './OnboardingModal';

export function AuthGuard({
  children,
  adminOnly = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
}) {
  const {
    firebaseUser,
    profile,
    authReady,
    isAdmin,
    needsVerification,
    needsRoleSelection,
    needsOnboarding,
    isBanned,
    resendVerification,
    refreshVerification,
    selectRole,
    logout,
  } = useAuth();

  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [selectingRole, setSelectingRole] = useState<string | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-slate-600 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
          Loading workspace...
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login" replace />;
  }

  if (needsVerification) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8">
          <MailCheck className="w-8 h-8 text-blue-700 mb-4" />
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Verify your email address
          </h2>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            We sent a verification link to <span className="font-medium text-slate-900">{firebaseUser.email}</span>. Click the link in your inbox, then refresh below to enter FlowThread.
          </p>
          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                try {
                  const ok = await refreshVerification();
                  if (!ok) {
                    toast.info('Email is not verified yet. Please check your inbox.');
                  }
                } finally {
                  setChecking(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              I verified my email
            </button>
            <button
              type="button"
              disabled={resending}
              onClick={async () => {
                setResending(true);
                try {
                  await resendVerification();
                  toast.success('Verification email resent.');
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not resend email.');
                } finally {
                  setResending(false);
                }
              }}
              className="w-full px-4 py-2.5 text-sm font-medium border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50"
            >
              Resend verification email
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Sign out and switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isBanned) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl p-8">
          <ShieldAlert className="w-8 h-8 text-red-600 mb-4" />
          <h2 className="font-display text-2xl font-semibold text-slate-900">Account Suspended</h2>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Your FlowThread account has been suspended due to dispute policy violations or administrative review. Contact flowthread@gmail.com if you believe this is an error.
          </p>
          <button
            type="button"
            onClick={logout}
            className="mt-6 w-full px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-xl hover:bg-slate-800"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (needsRoleSelection || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-2xl p-8">
          <p className="text-xs font-medium text-slate-500">Welcome to FlowThread</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 mt-1">
            Choose how you want to collaborate
          </h2>
          <p className="text-sm text-slate-600 mt-2">
            Select your primary role to tailor your workspace feed, milestone controls, and payment tracking.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
            <button
              type="button"
              disabled={selectingRole !== null}
              onClick={async () => {
                setSelectingRole('client');
                try {
                  await selectRole('client');
                } finally {
                  setSelectingRole(null);
                }
              }}
              className="text-left p-6 rounded-2xl border border-slate-200 hover:border-slate-900 hover:bg-slate-50 transition-colors"
            >
              <Briefcase className="w-6 h-6 text-blue-700 mb-3" />
              <h3 className="text-lg font-semibold text-slate-900">I am a Client</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Post project briefs, discover AI-matched freelancers, fund zero-fee milestones, and verify deliveries.
              </p>
              {selectingRole === 'client' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 mt-3">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Setting up...
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={selectingRole !== null}
              onClick={async () => {
                setSelectingRole('freelancer');
                try {
                  await selectRole('freelancer');
                } finally {
                  setSelectingRole(null);
                }
              }}
              className="text-left p-6 rounded-2xl border border-slate-200 hover:border-slate-900 hover:bg-slate-50 transition-colors"
            >
              <Code2 className="w-6 h-6 text-blue-700 mb-3" />
              <h3 className="text-lg font-semibold text-slate-900">I am a Freelancer</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Browse open briefs, view AI match scores, receive peer-to-peer payouts with $0 fees, and track earnings.
              </p>
              {selectingRole === 'freelancer' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 mt-3">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Setting up...
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (adminOnly && !isAdmin) {
    return <Navigate to="/timeline" replace />;
  }

  return (
    <>
      {children}
      {needsOnboarding && <OnboardingModal />}
    </>
  );
}
