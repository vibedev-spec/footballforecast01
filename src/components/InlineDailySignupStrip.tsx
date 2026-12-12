import React, { useState } from 'react';
import { Mail, Send } from 'lucide-react';
import { COMPETITIONS } from '../data/footballData';
import type { CompetitionId } from '../types/football';

interface InlineDailySignupStripProps {
  activeCompetitionId: CompetitionId;
  activeCompetitionName: string;
  onOpenFullNewsletter: () => void;
}

export const InlineDailySignupStrip: React.FC<InlineDailySignupStripProps> = ({
  activeCompetitionId,
  activeCompetitionName,
  onOpenFullNewsletter,
}) => {
  const [email, setEmail] = useState('');
  const [scope, setScope] = useState<'all' | 'active'>('all');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleQuickSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const competitions: CompetitionId[] =
        scope === 'active'
          ? [activeCompetitionId]
          : COMPETITIONS.map((c) => c.id);

      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          competitions,
          sendImmediate: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        isNew?: boolean;
        immediateDelivery?: { message?: string };
      };
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'Please enter a valid email address.',
        });
        return;
      }
      setFeedback({
        type: 'success',
        text: `${data.isNew ? 'Subscribed' : 'Updated'} for daily 07:00 AM CET reports. ${
          data.immediateDelivery?.message ?? ''
        }`,
      });
      setEmail('');
    } catch {
      setFeedback({
        type: 'error',
        text: 'Unable to reach signup service right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Daily email forecast signup"
      className="bg-white border border-slate-200 rounded-lg p-5 mt-8"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
            <Mail className="w-3.5 h-3.5" />
            <span>Daily 07:00 AM CET Automated Dispatch</span>
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Get the 48-Hour Match Forecast on Email Every Morning
          </h2>
          <p className="text-xs text-slate-500">
            Includes Win-Draw-Lose, Clean Sheet, BTTS, Score in Both Halves, and 4.5+ Goals probabilities for upcoming matches.{' '}
            <button
              type="button"
              onClick={onOpenFullNewsletter}
              className="text-teal-700 font-medium hover:underline"
            >
              Preview digest &amp; options
            </button>
          </p>
        </div>

        <form
          onSubmit={handleQuickSubscribe}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0"
        >
          <select
            aria-label="Competitions to receive"
            value={scope}
            onChange={(e) => setScope(e.target.value as 'all' | 'active')}
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          >
            <option value="all">All {COMPETITIONS.length} Competitions</option>
            <option value="active">{activeCompetitionName} Only</option>
          </select>

          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email address"
            aria-label="Email address for daily forecast"
            className="w-full sm:w-64 px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Subscribing...' : 'Sign Up'}</span>
          </button>
        </form>
      </div>

      {feedback && (
        <div
          className={`mt-3 px-3 py-2 rounded text-xs border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </section>
  );
};
