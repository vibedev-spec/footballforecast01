import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, ExternalLink, FileDown, Mail, RefreshCw } from 'lucide-react';
import {
  CompetitionMeta,
  FixtureAnalysis,
  TimeframeId,
  UpcomingFixture,
} from '../types/football';
import { NEXT_UCL_FIXTURES, UPCOMING_FIXTURES } from '../data/footballData';
import { analyzeFixture, formatOdds, getTimeframeLabel } from '../utils/analytics';

interface FixturesAnalysisViewProps {
  competition: CompetitionMeta;
  timeframe: TimeframeId;
  onInspectTeam: (teamId: string) => void;
  onExportFixturesPdf: (analyses: FixtureAnalysis[]) => void;
  onOpenNewsletter?: () => void;
}

interface GroundingSource {
  title: string;
  uri: string;
}

function formatDayShort(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function formatDateHeading(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export const FixturesAnalysisView: React.FC<FixturesAnalysisViewProps> = ({
  competition,
  timeframe,
  onInspectTeam,
  onExportFixturesPdf,
  onOpenNewsletter,
}) => {
  const [dayFilter, setDayFilter] = useState<string>('all');
  const [liveFixtures, setLiveFixtures] = useState<UpcomingFixture[] | null>(null);
  const [windowDates, setWindowDates] = useState<[string, string]>([
    '2026-12-12',
    '2026-12-13',
  ]);
  const [scheduleSource, setScheduleSource] = useState<'live_search' | 'verified_schedule'>(
    'verified_schedule'
  );
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showNextUclSlate, setShowNextUclSlate] = useState(false);

  const loadFixtures = useCallback(
    async (forceRefresh: boolean) => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const res = forceRefresh
          ? await fetch('/api/fixtures/refresh', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ competitionId: competition.id }),
            })
          : await fetch(`/api/fixtures?competition=${encodeURIComponent(competition.id)}`);

        const data = (await res.json()) as {
          fixtures?: UpcomingFixture[];
          windowDates?: [string, string];
          source?: 'live_search' | 'verified_schedule';
          groundingSources?: GroundingSource[];
          error?: string;
        };

        if (!res.ok) {
          if (forceRefresh) {
            setSyncError(data.error || 'Failed to sync live fixtures.');
          }
          return;
        }
        if (Array.isArray(data.fixtures)) {
          setLiveFixtures(data.fixtures);
        }
        if (Array.isArray(data.windowDates) && data.windowDates.length === 2) {
          setWindowDates(data.windowDates);
        }
        if (data.source) {
          setScheduleSource(data.source);
        }
        setGroundingSources(Array.isArray(data.groundingSources) ? data.groundingSources : []);
      } catch {
        if (forceRefresh) {
          setSyncError('Unable to reach live schedule endpoint.');
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [competition.id]
  );

  useEffect(() => {
    setDayFilter('all');
    setShowNextUclSlate(false);
    setLiveFixtures(null);
    setGroundingSources([]);
    setSyncError(null);
    void loadFixtures(false);
  }, [competition.id, loadFixtures]);

  const baseFixtures = useMemo(() => {
    if (competition.id === 'champions-league' && showNextUclSlate) {
      return NEXT_UCL_FIXTURES;
    }
    if (liveFixtures !== null) {
      return liveFixtures;
    }
    return UPCOMING_FIXTURES.filter((f) => f.competitionId === competition.id);
  }, [competition.id, liveFixtures, showNextUclSlate]);

  const dayFilterOptions = useMemo(() => {
    const activeDates =
      competition.id === 'champions-league' && showNextUclSlate
        ? ['2027-01-19', '2027-01-20']
        : windowDates;
    return [
      {
        id: 'all',
        label:
          competition.id === 'champions-league' && showNextUclSlate
            ? 'All MD 7 (Jan 19–20)'
            : `All 2 Days (${formatDayShort(activeDates[0])}–${formatDayShort(
                activeDates[activeDates.length - 1]
              )})`,
      },
      ...activeDates.map((d) => ({
        id: d,
        label: formatDayShort(d),
      })),
    ];
  }, [competition.id, showNextUclSlate, windowDates]);

  const analyses = useMemo(() => {
    const filtered =
      dayFilter === 'all'
        ? baseFixtures
        : baseFixtures.filter((f) => f.dateISO === dayFilter);

    return filtered
      .map((f) => analyzeFixture(f, timeframe))
      .filter((a): a is FixtureAnalysis => Boolean(a));
  }, [baseFixtures, timeframe, dayFilter]);

  const [selectedFixtureId, setSelectedFixtureId] = useState<string>('');

  useEffect(() => {
    if (
      analyses.length > 0 &&
      !analyses.some((a) => a.fixture.id === selectedFixtureId)
    ) {
      setSelectedFixtureId(analyses[0].fixture.id);
    }
  }, [analyses, selectedFixtureId]);

  const activeAnalysis =
    analyses.find((a) => a.fixture.id === selectedFixtureId) ?? analyses[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {competition.name} ·{' '}
            {competition.id === 'champions-league' && showNextUclSlate
              ? 'Next Scheduled Slate (Jan 19–20, 2027)'
              : `Next 48 Hours (${formatDayShort(windowDates[0])} – ${formatDayShort(
                  windowDates[1]
                )})`}{' '}
            · Basis: {getTimeframeLabel(timeframe)} ·{' '}
            {scheduleSource === 'live_search' ? 'Live Search Grounded' : 'Verified Schedule'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
            2-Day Match Slate &amp; Outcome Probabilities
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {dayFilterOptions.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDayFilter(d.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dayFilter === d.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadFixtures(true)}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Live Schedule'}</span>
          </button>

          <button
            type="button"
            onClick={() => onExportFixturesPdf(analyses)}
            disabled={analyses.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-teal-700" />
            <span>Export PDF</span>
          </button>

          {onOpenNewsletter && (
            <button
              type="button"
              onClick={onOpenNewsletter}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <Mail className="w-4 h-4" />
              <span>Daily 07:00 CET Email</span>
            </button>
          )}
        </div>
      </div>

      {syncError && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-900">
          {syncError}
        </div>
      )}

      {groundingSources.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span>Verified sources:</span>
          {groundingSources.map((src) => (
            <a
              key={src.uri}
              href={src.uri}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-teal-700 hover:underline"
            >
              <span className="truncate max-w-[180px]">{src.title}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          ))}
        </div>
      )}

      {analyses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-3">
          <Calendar className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-900">
            No {competition.name} fixtures scheduled in this window.
          </p>
          {competition.id === 'champions-league' && !showNextUclSlate ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                UEFA Champions League Matchday 6 concluded on Dec 8–9, 2026. League Phase Matchday 7 resumes on January 19–20, 2027.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDayFilter('all');
                  setShowNextUclSlate(true);
                }}
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
              >
                Preview Matchday 7 (Jan 19–20, 2027)
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDayFilter('all')}
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              Show All 2 Days
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Fixture List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
            {analyses.map((item) => {
              const isSelected = activeAnalysis?.fixture.id === item.fixture.id;
              const { probabilities: p } = item;
              return (
                <button
                  key={item.fixture.id}
                  type="button"
                  onClick={() => setSelectedFixtureId(item.fixture.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {formatDateHeading(item.fixture.dateISO)} ·{' '}
                      <span className="font-mono tabular-nums">
                        {item.fixture.kickoffTime}
                      </span>
                    </span>
                    <span>{item.fixture.matchdayLabel}</span>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 text-sm truncate">
                      {item.homeTeam.name}{' '}
                      <span className="text-slate-400 font-normal">vs</span>{' '}
                      {item.awayTeam.name}
                    </div>
                    <span className="font-mono tabular-nums text-xs text-slate-600 shrink-0">
                      xG {item.expectedHomeGoals}–{item.expectedAwayGoals}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
                      <span>
                        1: <strong className="text-slate-900">{p.homeWin}%</strong>
                      </span>
                      <span>
                        X: <strong className="text-slate-900">{p.draw}%</strong>
                      </span>
                      <span>
                        2: <strong className="text-slate-900">{p.awayWin}%</strong>
                      </span>
                      <span>
                        BTTS: <strong className="text-teal-700">{p.bttsYes}%</strong>
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-sm overflow-hidden flex bg-slate-100">
                      <div
                        style={{ width: `${p.homeWin}%` }}
                        className="bg-teal-700 h-full"
                      />
                      <div
                        style={{ width: `${p.draw}%` }}
                        className="bg-amber-500 h-full"
                      />
                      <div
                        style={{ width: `${p.awayWin}%` }}
                        className="bg-slate-700 h-full"
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Detailed Probability Breakdown */}
          {activeAnalysis && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              <div className="border-b border-slate-100 pb-5">
                <div className="text-xs text-slate-500">
                  {formatDateHeading(activeAnalysis.fixture.dateISO)} ·{' '}
                  <span className="font-mono tabular-nums">
                    {activeAnalysis.fixture.kickoffTime}
                  </span>{' '}
                  · {activeAnalysis.fixture.venue} ·{' '}
                  {activeAnalysis.fixture.matchdayLabel}
                </div>

                <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onInspectTeam(activeAnalysis.homeTeam.id)}
                      className="text-xl font-semibold text-slate-900 hover:text-teal-700 transition-colors"
                    >
                      {activeAnalysis.homeTeam.name}
                    </button>
                    <span className="text-sm text-slate-400">vs</span>
                    <button
                      type="button"
                      onClick={() => onInspectTeam(activeAnalysis.awayTeam.id)}
                      className="text-xl font-semibold text-slate-900 hover:text-teal-700 transition-colors"
                    >
                      {activeAnalysis.awayTeam.name}
                    </button>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-600">
                    Projected xG:{' '}
                    <span className="font-semibold text-slate-900">
                      {activeAnalysis.expectedHomeGoals} –{' '}
                      {activeAnalysis.expectedAwayGoals}
                    </span>{' '}
                    (Total {activeAnalysis.expectedTotalGoals})
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Match Winner (1X2) &amp; Fair Decimal Odds
                  </h2>
                  <span className="text-xs text-slate-500">
                    Poisson + Home/Away Weighted Model
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="border border-slate-200 rounded-md p-3.5">
                    <div className="text-xs text-slate-500 truncate">
                      {activeAnalysis.homeTeam.shortName} Win (1)
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-teal-800">
                      {activeAnalysis.probabilities.homeWin}%
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs text-slate-500">
                      Fair odds {formatOdds(activeAnalysis.probabilities.homeWin)}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3.5">
                    <div className="text-xs text-slate-500">Draw (X)</div>
                    <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-amber-700">
                      {activeAnalysis.probabilities.draw}%
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs text-slate-500">
                      Fair odds {formatOdds(activeAnalysis.probabilities.draw)}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3.5">
                    <div className="text-xs text-slate-500 truncate">
                      {activeAnalysis.awayTeam.shortName} Win (2)
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">
                      {activeAnalysis.probabilities.awayWin}%
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs text-slate-500">
                      Fair odds {formatOdds(activeAnalysis.probabilities.awayWin)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Team &amp; Goal Market Probabilities
                </h2>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {[
                    {
                      label: `${activeAnalysis.homeTeam.name} Clean Sheet`,
                      prob: activeAnalysis.probabilities.homeCleanSheet,
                      sub: `Hist: ${activeAnalysis.homeStats.cleanSheetPct}% CS rate`,
                    },
                    {
                      label: `${activeAnalysis.awayTeam.name} Clean Sheet`,
                      prob: activeAnalysis.probabilities.awayCleanSheet,
                      sub: `Hist: ${activeAnalysis.awayStats.cleanSheetPct}% CS rate`,
                    },
                    {
                      label: 'Both Teams to Score (BTTS — Yes)',
                      prob: activeAnalysis.probabilities.bttsYes,
                      sub: `BTTS No: ${activeAnalysis.probabilities.bttsNo}%`,
                    },
                    {
                      label: `${activeAnalysis.homeTeam.name} to Score in Both Halves`,
                      prob: activeAnalysis.probabilities.homeScoreBothHalves,
                      sub: `Hist: ${activeAnalysis.homeStats.scoreBothHalvesPct}% SBH · Opp ${activeAnalysis.awayStats.concedeBothHalvesPct}% CBH`,
                    },
                    {
                      label: `${activeAnalysis.awayTeam.name} to Score in Both Halves`,
                      prob: activeAnalysis.probabilities.awayScoreBothHalves,
                      sub: `Hist: ${activeAnalysis.awayStats.scoreBothHalvesPct}% SBH · Opp ${activeAnalysis.homeStats.concedeBothHalvesPct}% CBH`,
                    },
                    {
                      label: 'Over 4.5 Total Match Goals',
                      prob: activeAnalysis.probabilities.over45,
                      sub: `Hist avg: ${activeAnalysis.homeStats.over45Pct}% & ${activeAnalysis.awayStats.over45Pct}%`,
                    },
                  ].map((market) => (
                    <div
                      key={market.label}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900">
                          {market.label}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {market.sub}
                        </div>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="w-28 h-2 bg-slate-100 rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-teal-700"
                            style={{ width: `${market.prob}%` }}
                          />
                        </div>
                        <div className="w-28 text-right font-mono tabular-nums text-sm">
                          <span className="font-semibold text-slate-900">
                            {market.prob}%
                          </span>{' '}
                          <span className="text-xs text-slate-400">
                            ({formatOdds(market.prob)})
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2">
                <h3 className="text-xs font-semibold text-slate-700">
                  Quantitative Matchup Signals
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {activeAnalysis.keyInsights.map((insight, idx) => (
                    <li key={idx} className="leading-relaxed">
                      • {insight}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
