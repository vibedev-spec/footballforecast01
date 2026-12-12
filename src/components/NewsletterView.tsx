import React, { useCallback, useEffect, useState } from 'react';
import { Check, Lock, Mail, Send } from 'lucide-react';
import { COMPETITIONS } from '../data/footballData';
import { CompetitionId, FixtureAnalysis } from '../types/football';
import { formatOdds } from '../utils/analytics';

interface DispatchLog {
  id: string;
  timestampISO: string;
  cetLabel: string;
  trigger: 'scheduled' | 'manual' | 'signup';
  recipientCount: number;
  sentCount: number;
  status: 'sent' | 'skipped_no_smtp' | 'skipped_no_subscribers' | 'error';
  message: string;
}

interface StatusResponse {
  subscriberCount: number;
  smtpConfigured: boolean;
  senderMasked: string | null;
  schedule: string;
  currentCetTime: string;
  adminSetupMode: 'env' | 'claimed' | 'unclaimed';
  dispatchLogs: DispatchLog[];
}

interface PreviewResponse {
  generatedAtISO: string;
  cetDateLabel: string;
  totalFixtures: number;
  competitionsIncluded: CompetitionId[];
  subject: string;
  highlights: {
    label: string;
    matchup: string;
    competitionName: string;
    valueLabel: string;
  }[];
  analysesByCompetition: {
    competitionId: CompetitionId;
    competitionName: string;
    fixtures: FixtureAnalysis[];
  }[];
}

export const NewsletterView: React.FC = () => {
  const [email, setEmail] = useState('');
  const [selectedCompetitions, setSelectedCompetitions] = useState<CompetitionId[]>([
    'premier-league',
    'bundesliga-1',
    'la-liga',
    'champions-league',
  ]);
  const [sendImmediate, setSendImmediate] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [signupFeedback, setSignupFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(true);

  // Admin in-memory session state (never stored in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminPasscodeInput, setAdminPasscodeInput] = useState('');
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/newsletter/status');
      if (res.ok) {
        const data = (await res.json()) as StatusResponse;
        setStatus(data);
      }
    } catch {
      // Ignore transient network errors on initial poll
    }
  }, []);

  const fetchPreview = useCallback(async (comps: CompetitionId[]) => {
    setIsLoadingPreview(true);
    try {
      const query = encodeURIComponent(comps.join(','));
      const res = await fetch(`/api/newsletter/preview?competitions=${query}`);
      if (res.ok) {
        const data = (await res.json()) as PreviewResponse;
        setPreview(data);
      }
    } finally {
      setIsLoadingPreview(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    void fetchPreview(selectedCompetitions);
  }, [selectedCompetitions, fetchPreview]);

  const toggleCompetition = (compId: CompetitionId) => {
    setSelectedCompetitions((prev) => {
      if (prev.includes(compId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== compId);
      }
      return [...prev, compId];
    });
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          competitions: selectedCompetitions,
          sendImmediate,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        isNew?: boolean;
        subscriberCount?: number;
        immediateDelivery?: { attempted: boolean; ok: boolean; message: string };
      };
      if (!res.ok) {
        setSignupFeedback({
          type: 'error',
          text: data.error || 'Subscription failed. Please verify your email.',
        });
        return;
      }
      setSignupFeedback({
        type: 'success',
        text: `${data.isNew ? 'Subscribed' : 'Preferences updated'} for 07:00 AM CET daily reports. ${
          data.immediateDelivery?.message ?? ''
        }`,
      });
      setEmail('');
      await fetchStatus();
    } catch {
      setSignupFeedback({
        type: 'error',
        text: 'Unable to reach the newsletter server. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAuthError(null);
    const mode = status?.adminSetupMode ?? 'claimed';
    const endpoint =
      mode === 'unclaimed'
        ? '/api/newsletter/admin/claim'
        : '/api/newsletter/admin/login';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: adminPasscodeInput }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAdminAuthError(data.error || 'Authentication failed.');
        return;
      }
      setAdminToken(data.token);
      setAdminPasscodeInput('');
      await fetchStatus();
    } catch {
      setAdminAuthError('Network error during verification.');
    }
  };

  const handleBroadcastNow = async () => {
    if (!adminToken) return;
    setIsSendingBroadcast(true);
    setBroadcastFeedback(null);
    try {
      const res = await fetch('/api/newsletter/broadcast', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
      });
      if (res.status === 401) {
        setAdminToken(null);
        setBroadcastFeedback('Admin session expired. Please verify passcode again.');
        return;
      }
      const data = (await res.json()) as { ok?: boolean; log?: DispatchLog };
      setBroadcastFeedback(
        data.log?.message || 'Broadcast request completed.'
      );
      await fetchStatus();
    } catch {
      setBroadcastFeedback('Failed to trigger manual broadcast.');
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Automated Daily Forecast · {status?.schedule ?? '07:00 CET Daily'} ·{' '}
            {status ? `${status.subscriberCount} active subscriber(s)` : 'Syncing status'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
            Daily 72-Hour Email Forecast &amp; Newsletter
          </h1>
        </div>
        {status && (
          <div className="text-xs font-mono tabular-nums text-slate-600">
            CET Server Clock: <strong className="text-slate-900">{status.currentCetTime}</strong>
          </div>
        )}
      </div>

      {/* SMTP Readiness Notice (only if secrets not configured yet) */}
      {status && !status.smtpConfigured && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-900 space-y-1">
          <div className="font-semibold">
            Gmail SMTP credentials required for live email delivery
          </div>
          <p className="text-amber-800 leading-relaxed">
            Visitor signups and the 07:00 AM CET scheduler are active, but outbound Gmail delivery requires{' '}
            <code className="font-mono font-semibold">SMTP_USER</code> and{' '}
            <code className="font-mono font-semibold">SMTP_PASS</code> (a 16-character Google App Password) in{' '}
            <strong>Settings → Secrets</strong>.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Visitor Subscription Form + Schedule Status */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Subscribe for Daily 07:00 AM CET Forecasts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Receive a concise statistical report every morning covering all fixtures over the next 72 hours.
              </p>
            </div>

            <form onSubmit={handleSubscribe} className="space-y-4">
              <div>
                <label
                  htmlFor="newsletter-email"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="newsletter-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-2">
                  Competitions to Include
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {COMPETITIONS.map((comp) => {
                    const checked = selectedCompetitions.includes(comp.id);
                    return (
                      <button
                        key={comp.id}
                        type="button"
                        onClick={() => toggleCompetition(comp.id)}
                        className={`px-3 py-2 text-xs font-medium rounded-md border text-left flex items-center justify-between transition-colors ${
                          checked
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <span className="truncate">{comp.name}</span>
                        {checked && <Check className="w-3.5 h-3.5 shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={sendImmediate}
                  onChange={(e) => setSendImmediate(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>
                  Send today’s 72-hour forecast digest immediately after signup
                </span>
              </label>

              {signupFeedback && (
                <div
                  className={`p-3 rounded-md text-xs leading-relaxed border ${
                    signupFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {signupFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Saving Subscription...'
                    : 'Subscribe to Daily 07:00 CET Report'}
                </span>
              </button>
            </form>
          </section>

          {/* Automated Dispatch Schedule & Admin Manual Trigger */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Automated Scheduler &amp; Dispatch Control
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Runs daily at 07:00 AM CET · Sender:{' '}
                <span className="font-mono">
                  {status?.smtpConfigured
                    ? status.senderMasked
                    : 'Not configured'}
                </span>
              </p>
            </div>

            {!adminToken ? (
              <form onSubmit={handleAdminAuth} className="space-y-3">
                <div className="text-xs text-slate-600 leading-relaxed">
                  {status?.adminSetupMode === 'unclaimed'
                    ? 'Set an admin passcode (min 8 chars) to enable manual test broadcasts to all subscribers.'
                    : 'Enter admin passcode to trigger an immediate broadcast to all subscribers.'}
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      required
                      minLength={status?.adminSetupMode === 'unclaimed' ? 8 : 1}
                      value={adminPasscodeInput}
                      onChange={(e) => setAdminPasscodeInput(e.target.value)}
                      placeholder={
                        status?.adminSetupMode === 'unclaimed'
                          ? 'Create admin passcode'
                          : 'Admin passcode'
                      }
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                  >
                    {status?.adminSetupMode === 'unclaimed'
                      ? 'Set Passcode'
                      : 'Unlock'}
                  </button>
                </div>
                {adminAuthError && (
                  <p className="text-xs text-rose-700">{adminAuthError}</p>
                )}
              </form>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleBroadcastNow}
                  disabled={isSendingBroadcast}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isSendingBroadcast
                      ? 'Dispatching...'
                      : `Send 72h Forecast to ${status?.subscriberCount ?? 0} Subscriber(s) Now`}
                  </span>
                </button>
                {broadcastFeedback && (
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded p-2.5">
                    {broadcastFeedback}
                  </p>
                )}
              </div>
            )}

            {status && status.dispatchLogs.length > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <div className="text-xs font-medium text-slate-700">
                  Recent Dispatches
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {status.dispatchLogs.slice(0, 5).map((log) => (
                    <div
                      key={log.id}
                      className="text-[11px] text-slate-600 border-b border-slate-100 pb-1.5 last:border-b-0"
                    >
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="font-semibold text-slate-800">
                          {log.cetLabel} CET ({log.trigger})
                        </span>
                        <span>
                          {log.sentCount}/{log.recipientCount} sent
                        </span>
                      </div>
                      <div className="text-slate-500 mt-0.5">{log.message}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Live Email Digest Preview */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <div className="text-xs text-slate-500">
              Email Digest Preview · {preview?.totalFixtures ?? 0} Matches in Next 72 Hours
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-1">
              {preview?.subject ?? 'Loading 72-Hour Forecast Digest...'}
            </h2>
          </div>

          {isLoadingPreview || !preview ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Building 72-hour statistical digest...
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top Highlights */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-700">
                  Key Quantitative Signals (Next 72h)
                </h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {preview.highlights.map((h) => (
                    <div
                      key={h.label}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div>
                        <span className="text-slate-500">{h.label}: </span>
                        <span className="font-semibold text-slate-900">{h.matchup}</span>
                        <span className="text-slate-400 ml-1">({h.competitionName})</span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-teal-700">
                        {h.valueLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Per-Competition Summary Tables */}
              {preview.analysesByCompetition.map((group) => (
                <div key={group.competitionId} className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-900">
                    {group.competitionName} ({group.fixtures.length} matches)
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left border-collapse text-xs min-w-[600px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="py-2 px-2.5">Date</th>
                          <th className="py-2 px-2.5">Matchup</th>
                          <th className="py-2 px-2.5 text-right">1 / X / 2</th>
                          <th className="py-2 px-2.5 text-right">CS (H/A)</th>
                          <th className="py-2 px-2.5 text-right">BTTS</th>
                          <th className="py-2 px-2.5 text-right">Score 2H (H/A)</th>
                          <th className="py-2 px-2.5 text-right">4.5+ G</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {group.fixtures.map((f) => {
                          const p = f.probabilities;
                          return (
                            <tr key={f.fixture.id} className="hover:bg-slate-50">
                              <td className="py-2 px-2.5 text-slate-500 whitespace-nowrap">
                                {f.fixture.dateISO.slice(5)} {f.fixture.kickoffTime}
                              </td>
                              <td className="py-2 px-2.5 font-sans font-medium text-slate-900">
                                {f.homeTeam.shortName} vs {f.awayTeam.shortName}
                                <span className="block font-mono text-[11px] font-normal text-slate-400">
                                  xG {f.expectedHomeGoals}–{f.expectedAwayGoals} · 1:{' '}
                                  {formatOdds(p.homeWin)}
                                </span>
                              </td>
                              <td className="py-2 px-2.5 text-right text-slate-800 whitespace-nowrap">
                                {p.homeWin}% / {p.draw}% / {p.awayWin}%
                              </td>
                              <td className="py-2 px-2.5 text-right text-slate-800 whitespace-nowrap">
                                {p.homeCleanSheet}% / {p.awayCleanSheet}%
                              </td>
                              <td className="py-2 px-2.5 text-right font-semibold text-teal-700">
                                {p.bttsYes}%
                              </td>
                              <td className="py-2 px-2.5 text-right text-slate-800 whitespace-nowrap">
                                {p.homeScoreBothHalves}% / {p.awayScoreBothHalves}%
                              </td>
                              <td className="py-2 px-2.5 text-right text-slate-800">
                                {p.over45}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
