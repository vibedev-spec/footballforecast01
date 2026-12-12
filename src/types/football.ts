export type CompetitionId =
  | 'premier-league'
  | 'bundesliga-1'
  | 'la-liga'
  | 'serie-a'
  | 'ligue-1'
  | 'hungarian-nb1'
  | 'champions-league';

export type SeasonId = '2026/27' | '2025/26' | '2024/25';

export type TimeframeId =
  | '2026/27'
  | '2025/26'
  | '2024/25'
  | 'last-2-seasons'
  | 'all-3-seasons';

export type VenueFilter = 'all' | 'home' | 'away';

export type MatchResult = 'W' | 'D' | 'L';

export interface StatSplit {
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  cleanSheets: number;
  btts: number;
  over45: number;
  scoreBothHalves: number;
  concedeBothHalves: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface TeamSeasonRecord {
  season: SeasonId;
  total: StatSplit;
  home: StatSplit;
  away: StatSplit;
  recentForm: MatchResult[];
}

export interface TeamData {
  id: string;
  name: string;
  shortName: string;
  competitionId: CompetitionId;
  country: string;
  seasons: Record<SeasonId, TeamSeasonRecord>;
}

export interface AggregatedTeamStats {
  teamId: string;
  name: string;
  shortName: string;
  competitionId: CompetitionId;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  cleanSheets: number;
  cleanSheetPct: number;
  btts: number;
  bttsPct: number;
  over45: number;
  over45Pct: number;
  scoreBothHalves: number;
  scoreBothHalvesPct: number;
  concedeBothHalves: number;
  concedeBothHalvesPct: number;
  goalsFor: number;
  goalsAgainst: number;
  avgGoalsFor: number;
  avgGoalsAgainst: number;
  points: number;
  recentForm: MatchResult[];
}

export interface CompetitionMeta {
  id: CompetitionId;
  name: string;
  region: string;
  matchdaysCurrent: number;
  matchdaysFull: number;
}

export interface UpcomingFixture {
  id: string;
  competitionId: CompetitionId;
  homeTeamId: string;
  awayTeamId: string;
  dateISO: string; // e.g. '2026-12-12'
  kickoffTime: string; // e.g. '15:00'
  venue: string;
  matchdayLabel: string;
}

export interface FixtureAnalysis {
  fixture: UpcomingFixture;
  homeTeam: TeamData;
  awayTeam: TeamData;
  homeStats: AggregatedTeamStats;
  awayStats: AggregatedTeamStats;
  expectedHomeGoals: number;
  expectedAwayGoals: number;
  expectedTotalGoals: number;
  probabilities: {
    homeWin: number;
    draw: number;
    awayWin: number;
    homeCleanSheet: number;
    awayCleanSheet: number;
    bttsYes: number;
    bttsNo: number;
    over45: number;
    homeScoreBothHalves: number;
    awayScoreBothHalves: number;
    homeConcedeBothHalves: number;
    awayConcedeBothHalves: number;
  };
  keyInsights: string[];
}
