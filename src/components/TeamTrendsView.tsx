import React, { useMemo, useState } from 'react';
import { FileDown } from 'lucide-react';
import {
  CompetitionMeta,
  SeasonId,
  TeamData,
  TimeframeId,
  VenueFilter,
} from '../types/football';
import { aggregateTeamStats, getTimeframeLabel } from '../utils/analytics';

interface TeamTrendsViewProps {
  competition: CompetitionMeta;
  timeframe: TimeframeId;
  venue: VenueFilter;
  teams: TeamData[];
  selectedTeamId: string;
  onSelectTeamId: (teamId: string) => void;
  onExportTeamPdf: (team: TeamData) => void;
}

type TrendMetricKey =
  | 'winPct'
  | 'cleanSheetPct'
  | 'bttsPct'
  | 'over45Pct'
  | 'scoreBothHalvesPct'
  | 'concedeBothHalvesPct';

const TREND_SERIES: {
  key: TrendMetricKey;
  label: string;
  color: string;
}[] = [
  { key: 'winPct', label: 'Win %', color: '#0f766e' },
  { key: 'cleanSheetPct', label: 'Clean Sheets %', color: '#0369a1' },
  { key: 'bttsPct', label: 'BTTS %', color: '#d97706' },
  { key: 'over45Pct', label: '4.5+ Goals %', color: '#7c3aed' },
  { key: 'scoreBothHalvesPct', label: 'Score Both Halves %', color: '#16a34a' },
  { key: 'concedeBothHalvesPct', label: 'Concede Both Halves %', color: '#dc2626' },
];

const SEASONS_CHRONOLOGICAL: SeasonId[] = ['2024/25', '2025/26', '2026/27'];

export const TeamTrendsView: React.FC<TeamTrendsViewProps> = ({
  competition,
  timeframe,
  venue,
  teams,
  selectedTeamId,
  onSelectTeamId,
  onExportTeamPdf,
}) => {
  const [visibleSeries, setVisibleSeries] = useState<Record<TrendMetricKey, boolean>>({
    winPct: true,
    cleanSheetPct: true,
    bttsPct: true,
    over45Pct: false,
    scoreBothHalvesPct: true,
    concedeBothHalvesPct: false,
  });

  const [hoveredSeason, setHoveredSeason] = useState<SeasonId | null>(null);

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? teams[0],
    [teams, selectedTeamId]
  );

  const activeStats = useMemo(
    () => aggregateTeamStats(activeTeam, timeframe, venue),
    [activeTeam, timeframe, venue]
  );

  const homeSplit = useMemo(
    () => aggregateTeamStats(activeTeam, timeframe, 'home'),
    [activeTeam, timeframe]
  );

  const awaySplit = useMemo(
    () => aggregateTeamStats(activeTeam, timeframe, 'away'),
    [activeTeam, timeframe]
  );

  const seasonTimeline = useMemo(() => {
    return SEASONS_CHRONOLOGICAL.map((s) => ({
      season: s,
      stats: aggregateTeamStats(activeTeam, s, venue),
    }));
  }, [activeTeam, venue]);

  const combinedThreeYear = useMemo(
    () => aggregateTeamStats(activeTeam, 'all-3-seasons', venue),
    [activeTeam, venue]
  );

  const toggleSeries = (key: TrendMetricKey) => {
    setVisibleSeries((prev) => {
      const enabledCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && enabledCount <= 1) return prev;
      return { ...prev, [key]: !prev[key] };
    });
  };

  const venueLabel =
    venue === 'all' ? 'All Matches' : venue === 'home' ? 'Home Only' : 'Away Only';

  return (
    <div className="space-y-6">
      {/* Header & Team Selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {competition.name} · {activeTeam.country} · {venueLabel}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
            {activeTeam.name} — Historical Trends &amp; Profile
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="team-trends-select">
            Select team
          </label>
          <select
            id="team-trends-select"
            value={activeTeam.id}
            onChange={(e) => onSelectTeamId(e.target.value)}
            className="px-3 py-2 text-sm font-medium bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onExportTeamPdf(activeTeam)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-teal-700" />
            <span>Export Team PDF</span>
          </button>
        </div>
      </div>

      {/* Selected Timeframe Snapshot + Home/Away Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Period Snapshot ({getTimeframeLabel(timeframe)})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                {activeStats.matchesPlayed} matches evaluated · {activeStats.goalsFor} scored /{' '}
                {activeStats.goalsAgainst} conceded
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 mr-1">Last 5:</span>
              <div className="flex items-center gap-1">
                {activeStats.recentForm.map((res, i) => (
                  <span
                    key={i}
                    className={`w-6 h-6 inline-flex items-center justify-center text-xs font-mono font-semibold rounded ${
                      res === 'W'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : res === 'D'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {res}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-5">
            <div>
              <div className="text-xs text-slate-500">Win - Draw - Lose</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                {activeStats.wins}W · {activeStats.draws}D · {activeStats.losses}L
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                {activeStats.winPct}% / {activeStats.drawPct}% / {activeStats.lossPct}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Clean Sheets</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                {activeStats.cleanSheetPct}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                {activeStats.cleanSheets} of {activeStats.matchesPlayed} matches
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Both Teams to Score</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                {activeStats.bttsPct}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                {activeStats.btts} of {activeStats.matchesPlayed} matches
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">4.5+ Total Goals</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                {activeStats.over45Pct}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                {activeStats.over45} of {activeStats.matchesPlayed} matches
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Score in Both Halves</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                {activeStats.scoreBothHalvesPct}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                {activeStats.scoreBothHalves} of {activeStats.matchesPlayed} matches
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Conceded in Both Halves</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                {activeStats.concedeBothHalvesPct}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                {activeStats.concedeBothHalves} of {activeStats.matchesPlayed} matches
              </div>
            </div>
          </div>
        </div>

        {/* Home vs Away Split Card */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">Home vs. Away Split</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {homeSplit.matchesPlayed} Home · {awaySplit.matchesPlayed} Away matches
            </p>
          </div>
          <div className="space-y-3 pt-4 text-xs font-mono tabular-nums">
            <div className="grid grid-cols-3 text-slate-500 pb-1 border-b border-slate-100">
              <span className="font-sans">Metric</span>
              <span className="text-right">Home</span>
              <span className="text-right">Away</span>
            </div>
            {[
              { label: 'Win %', h: `${homeSplit.winPct}%`, a: `${awaySplit.winPct}%` },
              { label: 'Clean Sheet %', h: `${homeSplit.cleanSheetPct}%`, a: `${awaySplit.cleanSheetPct}%` },
              { label: 'BTTS %', h: `${homeSplit.bttsPct}%`, a: `${awaySplit.bttsPct}%` },
              { label: '4.5+ Goals %', h: `${homeSplit.over45Pct}%`, a: `${awaySplit.over45Pct}%` },
              { label: 'Score Both Halves', h: `${homeSplit.scoreBothHalvesPct}%`, a: `${awaySplit.scoreBothHalvesPct}%` },
              { label: 'Concede Both Halves', h: `${homeSplit.concedeBothHalvesPct}%`, a: `${awaySplit.concedeBothHalvesPct}%` },
              { label: 'Avg GF / match', h: homeSplit.avgGoalsFor.toFixed(2), a: awaySplit.avgGoalsFor.toFixed(2) },
            ].map((item) => (
              <div key={item.label} className="grid grid-cols-3 items-center">
                <span className="font-sans text-slate-700">{item.label}</span>
                <span className="text-right font-semibold text-slate-900">{item.h}</span>
                <span className="text-right font-semibold text-slate-700">{item.a}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3-Season Historical Trend Chart */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3-Season Historical Trajectory (2024/25 → 2026/27)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Toggle metrics below to inspect multi-season stability or shifts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {TREND_SERIES.map((series) => {
              const active = visibleSeries[series.key];
              return (
                <button
                  key={series.key}
                  type="button"
                  onClick={() => toggleSeries(series.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: series.color }}
                  />
                  <span>{series.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* SVG Line Chart */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 820 280"
            className="w-full min-w-[600px] h-auto"
            role="img"
            aria-label={`3-season historical trend chart for ${activeTeam.name}`}
          >
            {/* Horizontal grid lines */}
            {[0, 20, 40, 60, 80, 100].map((tick) => {
              const y = 230 - (tick / 100) * 195;
              return (
                <g key={tick}>
                  <line
                    x1={56}
                    y1={y}
                    x2={776}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={46}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[11px] font-mono"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {/* Season X-Axis Columns & Hover Guide */}
            {seasonTimeline.map((item, sIdx) => {
              const x = 140 + sIdx * 280;
              const isHovered = hoveredSeason === item.season;
              return (
                <g
                  key={item.season}
                  onMouseEnter={() => setHoveredSeason(item.season)}
                  onMouseLeave={() => setHoveredSeason(null)}
                >
                  <line
                    x1={x}
                    y1={35}
                    x2={x}
                    y2={230}
                    stroke={isHovered ? '#0f766e' : '#f1f5f9'}
                    strokeWidth={isHovered ? 1.5 : 1}
                  />
                  <text
                    x={x}
                    y={254}
                    textAnchor="middle"
                    className="fill-slate-800 text-xs font-semibold"
                  >
                    {item.season === '2026/27' ? '2026/27 (Current)' : item.season}
                  </text>
                  <text
                    x={x}
                    y={270}
                    textAnchor="middle"
                    className="fill-slate-400 text-[11px] font-mono"
                  >
                    {item.stats.matchesPlayed} MP
                  </text>
                </g>
              );
            })}

            {/* Lines and Data Points */}
            {TREND_SERIES.filter((s) => visibleSeries[s.key]).map((series) => {
              const coords = seasonTimeline.map((item, sIdx) => {
                const x = 140 + sIdx * 280;
                const val = item.stats[series.key];
                const y = 230 - (val / 100) * 195;
                return { x, y, val, season: item.season };
              });

              const pathD = coords
                .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                .join(' ');

              return (
                <g key={series.key}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {coords.map((c) => (
                    <g key={c.season}>
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={4.5}
                        fill="#ffffff"
                        stroke={series.color}
                        strokeWidth={2.5}
                      />
                      <text
                        x={c.x + 10}
                        y={c.y - 6}
                        className="fill-slate-800 text-[11px] font-mono tabular-nums font-medium"
                      >
                        {c.val}%
                      </text>
                    </g>
                  ))}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Season-by-Season Breakdown Table */}
        <div className="overflow-x-auto border-t border-slate-200 pt-4">
          <table className="w-full text-left border-collapse min-w-[780px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 pr-4">Season</th>
                <th className="py-2.5 px-3 text-right">MP</th>
                <th className="py-2.5 px-3 text-right">Win - Draw - Lose</th>
                <th className="py-2.5 px-3 text-right">Clean Sheets</th>
                <th className="py-2.5 px-3 text-right">BTTS</th>
                <th className="py-2.5 px-3 text-right">4.5+ Goals</th>
                <th className="py-2.5 px-3 text-right">Score Both Halves</th>
                <th className="py-2.5 px-3 text-right">Concede Both Halves</th>
                <th className="py-2.5 pl-3 text-right">GF / GA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-xs">
              {seasonTimeline.map(({ season, stats }) => (
                <tr key={season} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 font-sans font-semibold text-slate-900">
                    {season === '2026/27' ? '2026/27 (Current)' : season}
                  </td>
                  <td className="py-3 px-3 text-right text-slate-700">{stats.matchesPlayed}</td>
                  <td className="py-3 px-3 text-right text-slate-900">
                    {stats.wins}W-{stats.draws}D-{stats.losses}L ({stats.winPct}%)
                  </td>
                  <td className="py-3 px-3 text-right text-slate-900">
                    {stats.cleanSheetPct}%{' '}
                    <span className="text-slate-400">({stats.cleanSheets})</span>
                  </td>
                  <td className="py-3 px-3 text-right text-slate-900">
                    {stats.bttsPct}% <span className="text-slate-400">({stats.btts})</span>
                  </td>
                  <td className="py-3 px-3 text-right text-slate-900">
                    {stats.over45Pct}% <span className="text-slate-400">({stats.over45})</span>
                  </td>
                  <td className="py-3 px-3 text-right text-slate-900">
                    {stats.scoreBothHalvesPct}%{' '}
                    <span className="text-slate-400">({stats.scoreBothHalves})</span>
                  </td>
                  <td className="py-3 px-3 text-right text-slate-900">
                    {stats.concedeBothHalvesPct}%{' '}
                    <span className="text-slate-400">({stats.concedeBothHalves})</span>
                  </td>
                  <td className="py-3 pl-3 text-right text-slate-700">
                    {stats.goalsFor} : {stats.goalsAgainst}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50/80 font-semibold">
                <td className="py-3 pr-4 font-sans text-slate-900">
                  3-Season Combined
                </td>
                <td className="py-3 px-3 text-right text-slate-900">
                  {combinedThreeYear.matchesPlayed}
                </td>
                <td className="py-3 px-3 text-right text-slate-900">
                  {combinedThreeYear.wins}W-{combinedThreeYear.draws}D-
                  {combinedThreeYear.losses}L ({combinedThreeYear.winPct}%)
                </td>
                <td className="py-3 px-3 text-right text-slate-900">
                  {combinedThreeYear.cleanSheetPct}%{' '}
                  <span className="text-slate-400 font-normal">
                    ({combinedThreeYear.cleanSheets})
                  </span>
                </td>
                <td className="py-3 px-3 text-right text-slate-900">
                  {combinedThreeYear.bttsPct}%{' '}
                  <span className="text-slate-400 font-normal">
                    ({combinedThreeYear.btts})
                  </span>
                </td>
                <td className="py-3 px-3 text-right text-slate-900">
                  {combinedThreeYear.over45Pct}%{' '}
                  <span className="text-slate-400 font-normal">
                    ({combinedThreeYear.over45})
                  </span>
                </td>
                <td className="py-3 px-3 text-right text-slate-900">
                  {combinedThreeYear.scoreBothHalvesPct}%{' '}
                  <span className="text-slate-400 font-normal">
                    ({combinedThreeYear.scoreBothHalves})
                  </span>
                </td>
                <td className="py-3 px-3 text-right text-slate-900">
                  {combinedThreeYear.concedeBothHalvesPct}%{' '}
                  <span className="text-slate-400 font-normal">
                    ({combinedThreeYear.concedeBothHalves})
                  </span>
                </td>
                <td className="py-3 pl-3 text-right text-slate-900">
                  {combinedThreeYear.goalsFor} : {combinedThreeYear.goalsAgainst}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
