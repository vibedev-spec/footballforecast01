import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search, TrendingUp } from 'lucide-react';
import { AggregatedTeamStats, CompetitionMeta, TimeframeId, VenueFilter } from '../types/football';
import { computeLeagueAverages, getTimeframeLabel } from '../utils/analytics';

interface OverviewViewProps {
  competition: CompetitionMeta;
  timeframe: TimeframeId;
  venue: VenueFilter;
  teams: AggregatedTeamStats[];
  onSelectTeam: (teamId: string) => void;
  onCompareTeam: (teamId: string) => void;
}

type SortKey =
  | 'name'
  | 'matchesPlayed'
  | 'winPct'
  | 'cleanSheetPct'
  | 'bttsPct'
  | 'over45Pct'
  | 'scoreBothHalvesPct'
  | 'concedeBothHalvesPct'
  | 'goalsFor';

export const OverviewView: React.FC<OverviewViewProps> = ({
  competition,
  timeframe,
  venue,
  teams,
  onSelectTeam,
  onCompareTeam,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('winPct');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const leagueAvg = useMemo(() => computeLeagueAverages(teams), [teams]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? teams.filter(
          (t) =>
            t.name.toLowerCase().includes(q) || t.shortName.toLowerCase().includes(q)
        )
      : teams;

    return [...filtered].sort((a, b) => {
      if (sortKey === 'name') {
        return sortDir === 'asc'
          ? a.name.localeCompare(b.name)
          : b.name.localeCompare(a.name);
      }
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (valA === valB) {
        return b.points - a.points;
      }
      return sortDir === 'asc' ? valA - valB : valB - valA;
    });
  }, [teams, searchQuery, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    }
    return sortDir === 'desc' ? (
      <ArrowDown className="w-3.5 h-3.5 text-teal-700" />
    ) : (
      <ArrowUp className="w-3.5 h-3.5 text-teal-700" />
    );
  };

  const venueLabel =
    venue === 'all' ? 'All Matches' : venue === 'home' ? 'Home Only' : 'Away Only';

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {competition.name} · {getTimeframeLabel(timeframe)} · {venueLabel}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
            Team Betting Statistics Matrix
          </h1>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter teams..."
            aria-label="Filter teams"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />
        </div>
      </div>

      {/* 6-Metric League Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 bg-white border border-slate-200 rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">League W / D / L</div>
          <div className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
            {leagueAvg.winPct}% / {leagueAvg.drawPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Loss avg {leagueAvg.lossPct}%
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Clean Sheets</div>
          <div className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
            {leagueAvg.cleanSheetPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500">Shutout frequency</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Both Teams Score</div>
          <div className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
            {leagueAvg.bttsPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500">BTTS Yes average</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">4.5+ Goals</div>
          <div className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
            {leagueAvg.over45Pct}%
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {leagueAvg.avgGoalsPerMatch} goals/match
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Score Both Halves</div>
          <div className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
            {leagueAvg.scoreBothHalvesPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500">1H + 2H scoring rate</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Concede Both Halves</div>
          <div className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
            {leagueAvg.concedeBothHalvesPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500">1H + 2H conceded rate</div>
        </div>
      </div>

      {/* Main Data Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1040px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                <th className="py-3 pl-4 pr-2 w-10 text-right font-mono">#</th>
                <th className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>Team</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('matchesPlayed')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>MP</span>
                    {renderSortIcon('matchesPlayed')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('winPct')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>Win - Draw - Lose</span>
                    {renderSortIcon('winPct')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('cleanSheetPct')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>Clean Sheets</span>
                    {renderSortIcon('cleanSheetPct')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('bttsPct')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>BTTS</span>
                    {renderSortIcon('bttsPct')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('over45Pct')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>4.5+ Goals</span>
                    {renderSortIcon('over45Pct')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('scoreBothHalvesPct')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>Score Both Halves</span>
                    {renderSortIcon('scoreBothHalvesPct')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('concedeBothHalvesPct')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>Concede Both Halves</span>
                    {renderSortIcon('concedeBothHalvesPct')}
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('goalsFor')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>GF / GA</span>
                    {renderSortIcon('goalsFor')}
                  </button>
                </th>
                <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredAndSorted.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-500">
                    No teams match "{searchQuery}".{' '}
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-teal-700 font-medium hover:underline ml-1"
                    >
                      Clear search
                    </button>
                  </td>
                </tr>
              ) : (
                filteredAndSorted.map((row, idx) => (
                  <tr
                    key={row.teamId}
                    className="hover:bg-slate-50/90 transition-colors group"
                  >
                    <td className="py-2.5 pl-4 pr-2 text-right font-mono tabular-nums text-xs text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => onSelectTeam(row.teamId)}
                        className="text-left font-medium text-slate-900 hover:text-teal-700 transition-colors flex items-center gap-2"
                      >
                        <span className="font-mono text-xs text-slate-400 w-8 shrink-0">
                          {row.shortName}
                        </span>
                        <span className="truncate max-w-[180px]">{row.name}</span>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.matchesPlayed}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="flex flex-col items-end gap-1">
                        <div className="font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                          <span className="text-emerald-700 font-semibold">{row.wins}W</span>
                          {' · '}
                          <span className="text-amber-700">{row.draws}D</span>
                          {' · '}
                          <span className="text-rose-700">{row.losses}L</span>
                          <span className="text-slate-400 ml-1.5">({row.winPct}%)</span>
                        </div>
                        <div className="w-28 h-1.5 rounded-sm overflow-hidden flex bg-slate-100">
                          <div
                            style={{ width: `${row.winPct}%` }}
                            className="bg-emerald-600 h-full"
                          />
                          <div
                            style={{ width: `${row.drawPct}%` }}
                            className="bg-amber-500 h-full"
                          />
                          <div
                            style={{ width: `${row.lossPct}%` }}
                            className="bg-rose-500 h-full"
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      <span className="font-medium text-slate-900">{row.cleanSheetPct}%</span>
                      <span className="text-xs text-slate-400 ml-1.5">
                        ({row.cleanSheets})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      <span className="font-medium text-slate-900">{row.bttsPct}%</span>
                      <span className="text-xs text-slate-400 ml-1.5">({row.btts})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      <span className="font-medium text-slate-900">{row.over45Pct}%</span>
                      <span className="text-xs text-slate-400 ml-1.5">({row.over45})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      <span className="font-medium text-slate-900">
                        {row.scoreBothHalvesPct}%
                      </span>
                      <span className="text-xs text-slate-400 ml-1.5">
                        ({row.scoreBothHalves})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      <span className="font-medium text-slate-900">
                        {row.concedeBothHalvesPct}%
                      </span>
                      <span className="text-xs text-slate-400 ml-1.5">
                        ({row.concedeBothHalves})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {row.goalsFor} : {row.goalsAgainst}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectTeam(row.teamId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-700 hover:text-teal-800 hover:bg-teal-50 rounded transition-colors"
                          title="Inspect historical trends"
                        >
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>Trends</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCompareTeam(row.teamId)}
                          className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                        >
                          Compare
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
