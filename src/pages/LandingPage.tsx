import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, FileText, ShieldCheck, MessageSquare, Sparkles, Clock } from 'lucide-react';
import { captureInviteFromUrl, useAuth } from '../contexts/AuthContext';
import { PAYMENT_METHODS } from '../types/flowthread';

const DEMO_SCENARIOS = [
  {
    id: 'design',
    label: 'UI/UX Redesign',
    clientMessage: 'Can you redesign our onboarding flow and checkout screens by Dec 28 for $850 via SadaPay?',
    milestoneTitle: 'Onboarding & Checkout Redesign',
    price: '$850',
    deadline: 'Dec 28',
    method: 'SadaPay',
    status: 'Awaiting Payout Details',
  },
  {
    id: 'dev',
    label: 'API Integration',
    clientMessage: 'Need the webhook sync and React dashboard shipped before Jan 10. Budget is $1,400 via Stripe.',
    milestoneTitle: 'Webhook Sync & React Dashboard',
    price: '$1,400',
    deadline: 'Jan 10',
    method: 'Stripe',
    status: 'In Progress',
  },
];

export function LandingPage() {
  const { firebaseUser } = useAuth();
  const [activeScenarioIdx, setActiveScenarioIdx] = useState(0);

  useEffect(() => {
    captureInviteFromUrl();
  }, []);

  const scenario = DEMO_SCENARIOS[activeScenarioIdx];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur-xs sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <Link to="/" className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            FlowThread
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#proof-of-work" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Proof of Work
            </a>
            <a href="#zero-fees" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Zero Fees
            </a>
            <a href="#payouts" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Payouts
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to={firebaseUser ? '/timeline' : '/login'}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {firebaseUser ? 'Open Workspace' : 'Get Started'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-6 pt-16 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-blue-700 mb-3">
              The Chat-to-Task Engine for Independent Work
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
              Turn client conversations into verified milestones and zero-fee payouts.
            </h1>
            <p className="text-base text-slate-600 mt-5 leading-relaxed max-w-xl">
              Stop losing scope, deadlines, and agreements across scattered chat apps and spreadsheets. FlowThread combines real-time messaging, structured milestone lifecycles, Proof-of-Work timelines, and direct peer-to-peer payment verification in one workspace.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to={firebaseUser ? '/timeline' : '/login'}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap"
              >
                {firebaseUser ? 'Go to Project Feed' : 'Start a Project Thread'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#workflow"
                className="text-sm font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 whitespace-nowrap"
              >
                See how Chat-to-Task works
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col">
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 h-full min-h-72">
              <img
                src="/src/assets/images/hero_workspace_editorial_1797017334319.jpg"
                alt="Sunlit creative workspace running FlowThread"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Interactive Chat-to-Task Live Engine Showcase */}
        <div id="workflow" className="mt-16 pt-12 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
                From natural chat to structured milestone
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Flow AI detects scope, price, and deadlines inside your conversation and drafts the milestone card automatically.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
              {DEMO_SCENARIOS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveScenarioIdx(idx)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    idx === activeScenarioIdx
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-3">
                  <MessageSquare className="w-4 h-4 text-slate-700" />
                  <span>Client message in thread</span>
                  <span aria-hidden="true">·</span>
                  <span>Detected by Flow AI</span>
                </div>
                <p className="text-base text-slate-900 leading-relaxed bg-white border border-slate-200 rounded-xl p-4">
                  “{scenario.clientMessage}”
                </p>
              </div>
              <div className="mt-4 flex items-center gap-2 text-xs text-blue-700 font-medium">
                <Sparkles className="w-4 h-4" />
                Task intent captured with pricing and deadline extracted
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4 mb-2">
                  <span className="text-xs font-medium text-slate-500">Generated Milestone</span>
                  <span className="text-xs font-medium text-blue-700">{scenario.status}</span>
                </div>
                <h3 className="text-lg font-semibold text-slate-900">{scenario.milestoneTitle}</h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 mt-3 font-mono tabular-nums">
                  <span>Fee: {scenario.price}</span>
                  <span aria-hidden="true">·</span>
                  <span>Due: {scenario.deadline}</span>
                  <span aria-hidden="true">·</span>
                  <span>Method: {scenario.method}</span>
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>Platform fee: $0.00</span>
                <span>Proof-of-Work logging active</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Proof of Work & Numbered Capabilities */}
      <section id="proof-of-work" className="bg-slate-50 border-y border-slate-200 py-20">
        <div className="max-w-6xl mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col">
              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-200 h-full min-h-72">
                <img
                  src="/src/assets/images/feature_studio_collaboration_1797017333889.jpg"
                  alt="Client and freelancer reviewing project milestones"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center">
              <h2 className="font-display text-3xl font-semibold text-slate-900">
                Every agreement, payment, and delivery in one auditable timeline
              </h2>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                Replace guesswork with an 8-stage milestone state machine and chronological Proof-of-Work ledger shared between client and freelancer.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">01. AI Project Scoping & Matching</h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Draft briefs with suggested budgets in seconds, inspect 0–100% compatibility badges, and surface top-3 freelancer recommendations.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">02. Plain-English AI Contracts</h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Generate milestone agreements covering scope, deadlines, payment terms, and signature lines ready to copy or download.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">03. Delivery Readiness Checker</h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Freelancers test delivery links and notes against task requirements for a 0–100 readiness score before submitting to the client.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">04. Early Tone & Dispute Guard</h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Real-time chat sentiment monitoring spots tension early and equips admin mediators with AI conflict summaries if disputes arise.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Zero Fee Comparison + Attributable Proof */}
      <section id="zero-fees" className="max-w-6xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7">
            <h2 className="font-display text-3xl font-semibold text-slate-900">
              Keep 100% of every milestone you earn
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Traditional marketplaces take 10% to 20% from every invoice. FlowThread verifies manual peer-to-peer transfers at $0 platform commission.
            </p>

            <div className="mt-6 border border-slate-200 rounded-2xl overflow-hidden bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                    <th className="py-3.5 px-4">Milestone Value</th>
                    <th className="py-3.5 px-4">Traditional Platforms (15% avg)</th>
                    <th className="py-3.5 px-4">FlowThread ($0 Fee)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm font-mono tabular-nums">
                  <tr>
                    <td className="py-3.5 px-4 text-slate-900">$500.00</td>
                    <td className="py-3.5 px-4 text-slate-500">$425.00 net (-$75)</td>
                    <td className="py-3.5 px-4 text-emerald-700 font-semibold">$500.00 net ($0 fee)</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 text-slate-900">$1,500.00</td>
                    <td className="py-3.5 px-4 text-slate-500">$1,275.00 net (-$225)</td>
                    <td className="py-3.5 px-4 text-emerald-700 font-semibold">$1,500.00 net ($0 fee)</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 text-slate-900">$5,000.00</td>
                    <td className="py-3.5 px-4 text-slate-500">$4,250.00 net (-$750)</td>
                    <td className="py-3.5 px-4 text-emerald-700 font-semibold">$5,000.00 net ($0 fee)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <img
                  src="/src/assets/images/avatar_freelancer_portrait_1797017333790.jpg"
                  alt="Zara Siddiqui"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover shrink-0"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Zara Siddiqui</p>
                  <p className="text-xs text-slate-500">Independent Product Designer · Karachi</p>
                </div>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                “Switching client threads to FlowThread saved $640 in platform commissions across three sprint milestones while keeping SadaPay confirmation and delivery links in one timeline.”
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <img
                  src="/src/assets/images/avatar_client_portrait_1797017334247.jpg"
                  alt="Daniel Cho"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover shrink-0"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Daniel Cho</p>
                  <p className="text-xs text-slate-500">Founder, Northstar Ledger · Toronto</p>
                </div>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                “Instead of chasing screenshots in Slack and docs, we vote on the payment method inside the chat, verify delivery links, and lock in a plain-English contract in under two minutes.”
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Global & Local Payouts */}
      <section id="payouts" className="bg-slate-900 text-white py-16">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-slate-800">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold">
                12 global and local payout methods supported natively
              </h2>
              <p className="text-sm text-slate-300 mt-2 max-w-2xl">
                Both client and freelancer vote on their preferred method inside the milestone card. Once votes match, payment details and receipt confirmation follow step by step.
              </p>
            </div>
            <Link
              to={firebaseUser ? '/timeline' : '/login'}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-white text-slate-900 rounded-xl hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Create Free Account
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 mt-8">
            {PAYMENT_METHODS.map((method) => (
              <div
                key={method}
                className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-800/70 border border-slate-700/80 text-sm font-medium text-slate-100"
              >
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{method}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span className="font-display font-semibold text-slate-900 text-sm">FlowThread</span>
            <span aria-hidden="true">·</span>
            <span>Zero-fee freelance collaboration workspace</span>
          </div>
          <div className="flex items-center gap-6">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Real-time milestone state machine
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" /> AI Agreements
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> flowthread@gmail.com
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
