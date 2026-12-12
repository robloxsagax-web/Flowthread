import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Star, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { AppShell } from '../components/AppShell';
import { BLUEPRINT_LIMITS } from '../types/flowthread';

export function Feedback() {
  const { firebaseUser, profile } = useAuth();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'feedback'), {
        userId: firebaseUser.uid,
        userName: profile.displayName,
        rating,
        title: title.trim().slice(0, BLUEPRINT_LIMITS.feedbackTitleMax),
        description: description.trim().slice(0, BLUEPRINT_LIMITS.feedbackDescriptionMax),
        createdAt: serverTimestamp(),
      });
      setSubmitted(true);
      setTitle('');
      setDescription('');
      toast.success('Thank you for your feedback.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'feedback');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Send Feedback">
      <div className="max-w-xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        {submitted ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="font-display text-xl font-semibold text-slate-900">Feedback recorded</h2>
            <p className="text-sm text-slate-600">
              Your input helps improve FlowThread’s Chat-to-Task workflows and payout tools.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl"
            >
              Submit another response
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">Rate your FlowThread experience</h2>
              <p className="text-xs text-slate-500 mt-1">Share bugs, feature ideas, or workflow impressions.</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">Rating</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRating(s)}
                    className="p-1"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        rating >= s ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Summary Title (optional)</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.feedbackTitleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Milestone voting feels fast"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Details (optional)</label>
              <textarea
                rows={4}
                maxLength={BLUEPRINT_LIMITS.feedbackDescriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell us what worked well or what we should refine..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Feedback
            </button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
