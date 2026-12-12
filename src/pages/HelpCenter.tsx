import React, { useState } from 'react';
import { ChevronDown, Mail } from 'lucide-react';
import { AppShell } from '../components/AppShell';

const FAQS = [
  {
    q: 'How do clients post a project?',
    a: 'Open the Project Feed and click "Post Project". You can enter details manually or type a 1-sentence brief into the AI Project Details Assistant to auto-draft a title, scope, budget, and deadline.',
  },
  {
    q: 'How do freelancers accept work and start chatting?',
    a: 'Browse open briefs in the Work Feed, check your AI Match Score if desired, and click "Accept". FlowThread immediately links the brief and opens a real-time workspace thread with the client.',
  },
  {
    q: 'How does the Chat-to-Task Engine create milestones?',
    a: 'Type "@flow ai" followed by your task scope, price, and deadline inside any chat thread, or let Flow AI automatically detect task intent in client messages and click "Create Milestone" on the suggestion banner.',
  },
  {
    q: 'How do zero-fee peer-to-peer payments work?',
    a: 'Both client and freelancer vote on one of 12 supported payment methods (JazzCash, Easypaisa, NayaPay, SadaPay, Stripe, PayPal, Apple Pay, Google Pay, Venmo, Cash App, Credit Card, Other). Once votes match, the freelancer submits payout details, the client sends funds externally and confirms, and the freelancer verifies receipt to unlock In Progress.',
  },
  {
    q: 'How does work delivery and AI Readiness checking work?',
    a: 'When a milestone is In Progress, the freelancer clicks "Deliver Work", pastes a delivery URL and notes, and can run "Check with AI" to receive a 0–100 readiness score before submitting to the client.',
  },
  {
    q: 'Where do I track my earnings?',
    a: 'Every confirmed milestone automatically creates a completed transaction record with $0.00 platform fees in your Earnings Wallet.',
  },
];

export function HelpCenter() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <AppShell title="Help Center">
      <div className="max-w-3xl space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className="p-5">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left"
                >
                  <span className="text-sm font-semibold text-slate-900">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="text-xs text-slate-600 mt-3 leading-relaxed">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Need direct support?</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Reach our moderation and engineering support desk anytime.
            </p>
          </div>
          <a
            href="mailto:flowthread@gmail.com"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 whitespace-nowrap w-fit"
          >
            <Mail className="w-3.5 h-3.5" />
            flowthread@gmail.com
          </a>
        </div>
      </div>
    </AppShell>
  );
}
