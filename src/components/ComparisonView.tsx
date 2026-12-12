import React, { useMemo, useState } from 'react';
import {
  AggregatedTeamStats,
  CompetitionMeta,
  TimeframeId,
  VenueFilter,
} from '../types/football';
import { computeLeagueAverages, getTimeframeLabel } from '../utils/analytics';

interface ComparisonViewProps {
  competition: CompetitionMeta;
  timeframe: TimeframeId;
  venue: VenueFilter;
  teams: AggregatedTeamStats[];
  selectedCompareIds: string[];
  onChangeCompareIds: (ids: string[]) => void;
}

type MarketMetricKey =
  | 'winPct'
  | 'cleanSheetPct'
  | 'bttsPct'
  | 'over45Pct'
  | 'scoreBothHalvesPct'
  | 'concedeBothHalvesPct';

const MARKET_METRICS: { key: MarketMetricKey; label: string; shortLabel: string; countKey: keyof AggregatedTeamStats }[] = [
  { key: 'winPct', label: 'Win Rate %', shortLabel: 'Win %', countKey: 'wins' },
  { key: 'cleanSheetPct', label: 'Clean Sheets %', shortLabel: 'Clean Sheets', countKey: 'cleanSheets' },
  { key: 'bttsPct', label: 'Both Teams to Score %', shortLabel: 'BTTS', countKey: 'btts' },
  { key: 'over45Pct', label: '4.5+ Total Goals %', shortLabel: '4.5+ Goals', countKey: 'over45' },
  { key: 'scoreBothHalvesPct', label: 'Score in Both Halves %', shortLabel: 'Score 2H', countKey: 'scoreBothHalves' },
  { key: 'concedeBothHalvesPct', label: 'Concede in Both Halves %', shortLabel: 'Concede 2H', countKey: 'concedeBothHalves' },
];

const TEAM_SERIES_COLORS = ['#0f766e', '#1d4ed8', '#d97706', '#be123c'];

export const ComparisonView: React.FC<ComparisonViewProps> = ({
  competition,
  timeframe,
  venue,
  teams,
  selectedCompareIds,
  onChangeCompareIds,
}) => {
  const [activeRankingMetric, setActiveRankingMetric] =
    useState<MarketMetricKey>('bttsPct');
  const [hoveredTeamMetric, setHoveredTeamMetric] = useState<{
    teamName: string;
    metricLabel: string;
    value: number;
  } | null>(null);

  const leagueAvg = useMemo(() => computeLeagueAverages(teams), [teams]);

  const activeCompareTeams = useMemo(() => {
    const valid = selectedCompareIds
      .map((id) => teams.find((t) => t.teamId === id))
      .filter((t): t is AggregatedTeamStats => Boolean(t));
    if (valid.length >= 2) return valid.slice(0, 4);
    return teams.slice(0, 3);
  }, [teams, selectedCompareIds]);

  const toggleTeamInComparison = (teamId: string) => {
    const exists = activeCompareTeams.some((t) => t.teamId === teamId);
    if (exists) {
      if (activeCompareTeams.length <= 2) return;
      onChangeCompareIds(
        activeCompareTeams.filter((t) => t.teamId !== teamId).map((t) => t.teamId)
      );
    } else {
      const next = [...activeCompareTeams.map((t) => t.teamId), teamId].slice(-4);
      onChangeCompareIds(next);
    }
  };

  const rankingData = useMemo(() => {
    return [...teams].sort((a, b) => b[activeRankingMetric] - a[activeRankingMetric]);
  }, [teams, activeRankingMetric]);

  const activeMetricMeta =
    MARKET_METRICS.find((m) => m.key === activeRankingMetric) ?? MARKET_METRICS[0];

  const leagueAvgForMetric = leagueAvg[activeRankingMetric];

  const venueLabel =
    venue === 'all' ? 'All Matches' : venue === 'home' ? 'Home Only' : 'Away Only';

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-slate-500">
          {competition.name} · {getTimeframeLabel(timeframe)} · {venueLabel}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
          Multi-Team Comparison &amp; Market Rankings
        </h1>
      </div>

      {/* Section 1: Multi-Team Side-by-Side Comparison Chart */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Head-to-Head Market Comparison (Select 2–4 Teams)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare core betting market frequencies side by side across the selected period.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {activeCompareTeams.map((team, idx) => (
              <div
                key={team.teamId}
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-800"
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: TEAM_SERIES_COLORS[idx] }}
                />
                <span>{team.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Team Picker Strip */}
        <div className="flex flex-wrap gap-1.5">
          {teams.map((t) => {
            const idx = activeCompareTeams.findIndex((c) => c.teamId === t.teamId);
            const isSelected = idx !== -1;
            return (
              <button
                key={t.teamId}
                type="button"
                onClick={() => toggleTeamInComparison(t.teamId)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {t.shortName} · {t.name}
              </button>
            );
          })}
        </div>

        {/* Grouped SVG Vertical Bar Chart */}
        <div className="relative pt-2">
          {hoveredTeamMetric && (
            <div className="mb-3 text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded px-3 py-1.5 inline-block">
              {hoveredTeamMetric.teamName} — {hoveredTeamMetric.metricLabel}:{' '}
              <span className="font-semibold text-slate-900">
                {hoveredTeamMetric.value}%
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 880 300"
              className="w-full min-w-[680px] h-auto"
              role="img"
              aria-label="Multi-team betting statistics comparison chart"
            >
              {/* Y-axis gridlines (0% to 100%) */}
              {[0, 20, 40, 60, 80, 100].map((tick) => {
                const y = 240 - (tick / 100) * 210;
                return (
                  <g key={tick}>
                    <line
                      x1={52}
                      y1={y}
                      x2={860}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={tick === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={44}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[11px] font-mono"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {/* Grouped Bars per Metric */}
              {MARKET_METRICS.map((metric, mIdx) => {
                const groupWidth = 132;
                const groupStart = 64 + mIdx * groupWidth;
                const barCount = activeCompareTeams.length;
                const barWidth = Math.min(22, Math.floor(86 / barCount));
                const totalBarsWidth = barCount * barWidth + (barCount - 1) * 4;
                const offsetLeft = groupStart + (groupWidth - 20 - totalBarsWidth) / 2;

                return (
                  <g key={metric.key}>
                    {activeCompareTeams.map((team, tIdx) => {
                      const val = team[metric.key];
                      const barHeight = (val / 100) * 210;
                      const x = offsetLeft + tIdx * (barWidth + 4);
                      const y = 240 - barHeight;
                      return (
                        <g
                          key={team.teamId}
                          onMouseEnter={() =>
                            setHoveredTeamMetric({
                              teamName: team.name,
                              metricLabel: metric.label,
                              value: val,
                            })
                          }
                          onMouseLeave={() => setHoveredTeamMetric(null)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={x}
                            y={y}
                            width={barWidth}
                            height={Math.max(2, barHeight)}
                            rx={2}
                            fill={TEAM_SERIES_COLORS[tIdx]}
                            opacity={0.92}
                          />
                          <text
                            x={x + barWidth / 2}
                            y={y - 5}
                            textAnchor="middle"
                            className="fill-slate-700 text-[10px] font-mono tabular-nums"
                          >
                            {Math.round(val)}
                          </text>
                        </g>
                      );
                    })}

                    <text
                      x={groupStart + (groupWidth - 20) / 2}
                      y={264}
                      textAnchor="middle"
                      className="fill-slate-700 text-[11px] font-medium"
                    >
                      {metric.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Comparison Numeric Matrix */}
        <div className="overflow-x-auto border-t border-slate-200 pt-4">
          <table className="w-full text-left border-collapse min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2 pr-4">Statistic</th>
                {activeCompareTeams.map((team, idx) => (
                  <th key={team.teamId} className="py-2 px-3 text-right">
                    <span className="inline-flex items-center gap-1.5 text-slate-900 font-semibold">
                      <span
                        className="w-2 h-2 rounded-xs"
                        style={{ backgroundColor: TEAM_SERIES_COLORS[idx] }}
                      />
                      {team.name}
                    </span>
                  </th>
                ))}
                <th className="py-2 pl-3 text-right text-slate-500">League Avg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-xs">
              <tr>
                <td className="py-2.5 pr-4 font-sans font-medium text-slate-700">
                  Win / Draw / Lose
                </td>
                {activeCompareTeams.map((t) => (
                  <td key={t.teamId} className="py-2.5 px-3 text-right text-slate-800">
                    {t.wins}W-{t.draws}D-{t.losses}L ({t.winPct}%)
                  </td>
                ))}
                <td className="py-2.5 pl-3 text-right text-slate-500">
                  {leagueAvg.winPct}% / {leagueAvg.drawPct}% / {leagueAvg.lossPct}%
                </td>
              </tr>
              {MARKET_METRICS.map((m) => (
                <tr key={m.key}>
                  <td className="py-2.5 pr-4 font-sans font-medium text-slate-700">
                    {m.label}
                  </td>
                  {activeCompareTeams.map((t) => (
                    <td key={t.teamId} className="py-2.5 px-3 text-right text-slate-900">
                      {t[m.key]}%{' '}
                      <span className="text-slate-400">
                        ({String(t[m.countKey])}/{t.matchesPlayed})
                      </span>
                    </td>
                  ))}
                  <td className="py-2.5 pl-3 text-right text-slate-500">
                    {leagueAvg[m.key]}%
                  </td>
                </tr>
              ))}
              <tr>
                <td className="py-2.5 pr-4 font-sans font-medium text-slate-700">
                  Goals For / Against per Match
                </td>
                {activeCompareTeams.map((t) => (
                  <td key={t.teamId} className="py-2.5 px-3 text-right text-slate-800">
                    {t.avgGoalsFor.toFixed(2)} / {t.avgGoalsAgainst.toFixed(2)}
                  </td>
                ))}
                <td className="py-2.5 pl-3 text-right text-slate-500">
                  {(leagueAvg.avgGoalsPerMatch / 2).toFixed(2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Competition-Wide Market Ranking Chart */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Competition Market Leaders — {activeMetricMeta.label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              All {teams.length} clubs ranked vs. competition average ({leagueAvgForMetric}%).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {MARKET_METRICS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setActiveRankingMetric(m.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeRankingMetric === m.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {rankingData.map((team, idx) => {
            const val = team[activeRankingMetric];
            const count = team[activeMetricMeta.countKey];
            const aboveAvg = val >= leagueAvgForMetric;
            return (
              <div
                key={team.teamId}
                className="grid grid-cols-12 items-center gap-3 text-sm"
              >
                <div className="col-span-4 sm:col-span-3 flex items-center gap-2 min-w-0">
                  <span className="font-mono tabular-nums text-xs text-slate-400 w-5 text-right shrink-0">
                    {idx + 1}
                  </span>
                  <span className="font-medium text-slate-900 truncate">
                    {team.name}
                  </span>
                </div>
                <div className="col-span-5 sm:col-span-7 relative h-5 bg-slate-100 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      aboveAvg ? 'bg-teal-700' : 'bg-slate-400'
                    }`}
                    style={{ width: `${Math.min(100, val)}%` }}
                  />
                  {/* League Average Marker Line */}
                  <div
                    className="absolute top-0 bottom-0 w-px bg-slate-900/70"
                    style={{ left: `${Math.min(99, leagueAvgForMetric)}%` }}
                    title={`Competition avg: ${leagueAvgForMetric}%`}
                  />
                </div>
                <div className="col-span-3 sm:col-span-2 text-right font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                  <span className="font-semibold">{val}%</span>{' '}
                  <span className="text-slate-400">
                    ({String(count)}/{team.matchesPlayed})
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
