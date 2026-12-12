import type {
  AggregatedTeamStats,
  CompetitionId,
  FixtureAnalysis,
  SeasonId,
  StatSplit,
  TeamData,
  TimeframeId,
  UpcomingFixture,
  VenueFilter,
} from '../types/football.ts';
import { TEAMS_BY_COMPETITION } from '../data/footballData.ts';

export const TIMEFRAME_OPTIONS: { id: TimeframeId; label: string; shortLabel: string; seasons: SeasonId[] }[] = [
  { id: '2026/27', label: '2026/27 (Current)', shortLabel: '26/27', seasons: ['2026/27'] },
  { id: '2025/26', label: '2025/26 Season', shortLabel: '25/26', seasons: ['2025/26'] },
  { id: '2024/25', label: '2024/25 Season', shortLabel: '24/25', seasons: ['2024/25'] },
  { id: 'last-2-seasons', label: 'Last 2 Seasons', shortLabel: '2 Seasons', seasons: ['2026/27', '2025/26'] },
  { id: 'all-3-seasons', label: 'All 3 Seasons', shortLabel: '3 Seasons', seasons: ['2026/27', '2025/26', '2024/25'] },
];

export function getSeasonsForTimeframe(timeframe: TimeframeId): SeasonId[] {
  return TIMEFRAME_OPTIONS.find((t) => t.id === timeframe)?.seasons ?? ['2026/27'];
}

export function getTimeframeLabel(timeframe: TimeframeId): string {
  return TIMEFRAME_OPTIONS.find((t) => t.id === timeframe)?.label ?? timeframe;
}

function pct(count: number, total: number): number {
  if (total === 0) return 0;
  return Number(((count / total) * 100).toFixed(1));
}

export function aggregateTeamStats(
  team: TeamData,
  timeframe: TimeframeId,
  venue: VenueFilter = 'all'
): AggregatedTeamStats {
  const seasons = getSeasonsForTimeframe(timeframe);
  const acc: StatSplit = {
    matchesPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    cleanSheets: 0,
    btts: 0,
    over45: 0,
    scoreBothHalves: 0,
    concedeBothHalves: 0,
    goalsFor: 0,
    goalsAgainst: 0,
  };

  for (const s of seasons) {
    const rec = team.seasons[s];
    if (!rec) continue;
    const split = venue === 'home' ? rec.home : venue === 'away' ? rec.away : rec.total;
    acc.matchesPlayed += split.matchesPlayed;
    acc.wins += split.wins;
    acc.draws += split.draws;
    acc.losses += split.losses;
    acc.cleanSheets += split.cleanSheets;
    acc.btts += split.btts;
    acc.over45 += split.over45;
    acc.scoreBothHalves += split.scoreBothHalves;
    acc.concedeBothHalves += split.concedeBothHalves;
    acc.goalsFor += split.goalsFor;
    acc.goalsAgainst += split.goalsAgainst;
  }

  const mp = acc.matchesPlayed;
  return {
    teamId: team.id,
    name: team.name,
    shortName: team.shortName,
    competitionId: team.competitionId,
    matchesPlayed: mp,
    wins: acc.wins,
    draws: acc.draws,
    losses: acc.losses,
    winPct: pct(acc.wins, mp),
    drawPct: pct(acc.draws, mp),
    lossPct: pct(acc.losses, mp),
    cleanSheets: acc.cleanSheets,
    cleanSheetPct: pct(acc.cleanSheets, mp),
    btts: acc.btts,
    bttsPct: pct(acc.btts, mp),
    over45: acc.over45,
    over45Pct: pct(acc.over45, mp),
    scoreBothHalves: acc.scoreBothHalves,
    scoreBothHalvesPct: pct(acc.scoreBothHalves, mp),
    concedeBothHalves: acc.concedeBothHalves,
    concedeBothHalvesPct: pct(acc.concedeBothHalves, mp),
    goalsFor: acc.goalsFor,
    goalsAgainst: acc.goalsAgainst,
    avgGoalsFor: mp > 0 ? Number((acc.goalsFor / mp).toFixed(2)) : 0,
    avgGoalsAgainst: mp > 0 ? Number((acc.goalsAgainst / mp).toFixed(2)) : 0,
    points: acc.wins * 3 + acc.draws,
    recentForm: team.seasons['2026/27'].recentForm,
  };
}

export function getCompetitionAggregates(
  competitionId: CompetitionId,
  timeframe: TimeframeId,
  venue: VenueFilter = 'all'
): AggregatedTeamStats[] {
  const teams = TEAMS_BY_COMPETITION[competitionId] ?? [];
  return teams.map((t) => aggregateTeamStats(t, timeframe, venue));
}

export interface LeagueAverages {
  totalTeams: number;
  totalMatchesEvaluated: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  cleanSheetPct: number;
  bttsPct: number;
  over45Pct: number;
  scoreBothHalvesPct: number;
  concedeBothHalvesPct: number;
  avgGoalsPerMatch: number;
}

export function computeLeagueAverages(rows: AggregatedTeamStats[]): LeagueAverages {
  if (rows.length === 0) {
    return {
      totalTeams: 0,
      totalMatchesEvaluated: 0,
      winPct: 0,
      drawPct: 0,
      lossPct: 0,
      cleanSheetPct: 0,
      bttsPct: 0,
      over45Pct: 0,
      scoreBothHalvesPct: 0,
      concedeBothHalvesPct: 0,
      avgGoalsPerMatch: 0,
    };
  }

  let mpSum = 0;
  let wSum = 0;
  let dSum = 0;
  let lSum = 0;
  let csSum = 0;
  let bttsSum = 0;
  let o45Sum = 0;
  let sbhSum = 0;
  let cbhSum = 0;
  let gfSum = 0;

  for (const r of rows) {
    mpSum += r.matchesPlayed;
    wSum += r.wins;
    dSum += r.draws;
    lSum += r.losses;
    csSum += r.cleanSheets;
    bttsSum += r.btts;
    o45Sum += r.over45;
    sbhSum += r.scoreBothHalves;
    cbhSum += r.concedeBothHalves;
    gfSum += r.goalsFor;
  }

  return {
    totalTeams: rows.length,
    totalMatchesEvaluated: Math.round(mpSum / 2),
    winPct: pct(wSum, mpSum),
    drawPct: pct(dSum, mpSum),
    lossPct: pct(lSum, mpSum),
    cleanSheetPct: pct(csSum, mpSum),
    bttsPct: pct(bttsSum, mpSum),
    over45Pct: pct(o45Sum, mpSum),
    scoreBothHalvesPct: pct(sbhSum, mpSum),
    concedeBothHalvesPct: pct(cbhSum, mpSum),
    avgGoalsPerMatch: mpSum > 0 ? Number(((gfSum * 2) / mpSum).toFixed(2)) : 0,
  };
}

function factorial(n: number): number {
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function poisson(lambda: number, k: number): number {
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / factorial(k);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function formatOdds(probPct: number): string {
  if (probPct <= 0.5) return '99.00';
  return (100 / probPct).toFixed(2);
}

function getWeightedRates(team: TeamData, venue: 'home' | 'away') {
  const s26 = team.seasons['2026/27'][venue];
  const s25 = team.seasons['2025/26'][venue];
  const s24 = team.seasons['2024/25'][venue];

  const weights = [
    { split: s26, w: 0.55 },
    { split: s25, w: 0.30 },
    { split: s24, w: 0.15 },
  ];

  let gf = 0;
  let ga = 0;
  let cs = 0;
  let btts = 0;
  let o45 = 0;
  let sbh = 0;
  let cbh = 0;
  let win = 0;

  for (const { split, w } of weights) {
    const mp = Math.max(1, split.matchesPlayed);
    gf += (split.goalsFor / mp) * w;
    ga += (split.goalsAgainst / mp) * w;
    cs += (split.cleanSheets / mp) * w;
    btts += (split.btts / mp) * w;
    o45 += (split.over45 / mp) * w;
    sbh += (split.scoreBothHalves / mp) * w;
    cbh += (split.concedeBothHalves / mp) * w;
    win += (split.wins / mp) * w;
  }

  return { gf, ga, cs, btts, o45, sbh, cbh, win };
}

export function analyzeFixture(
  fixture: UpcomingFixture,
  timeframe: TimeframeId = 'all-3-seasons'
): FixtureAnalysis | null {
  const teams = TEAMS_BY_COMPETITION[fixture.competitionId] ?? [];
  const homeTeam = teams.find((t) => t.id === fixture.homeTeamId);
  const awayTeam = teams.find((t) => t.id === fixture.awayTeamId);
  if (!homeTeam || !awayTeam) return null;

  const homeStats = aggregateTeamStats(homeTeam, timeframe, 'all');
  const awayStats = aggregateTeamStats(awayTeam, timeframe, 'all');

  const leagueRows = getCompetitionAggregates(fixture.competitionId, timeframe, 'all');
  const leagueAvg = computeLeagueAverages(leagueRows);
  const leagueHomeRows = getCompetitionAggregates(fixture.competitionId, timeframe, 'home');
  const leagueAwayRows = getCompetitionAggregates(fixture.competitionId, timeframe, 'away');
  const leagueHomeAvg = computeLeagueAverages(leagueHomeRows);
  const leagueAwayAvg = computeLeagueAverages(leagueAwayRows);

  const avgTeamGoals = Math.max(1.05, leagueAvg.avgGoalsPerMatch / 2);
  const avgHomeGoals = Math.max(
    1.1,
    leagueHomeAvg.avgGoalsPerMatch > 0
      ? leagueHomeAvg.avgGoalsPerMatch / 2
      : avgTeamGoals * 1.12
  );
  const avgAwayGoals = Math.max(
    0.95,
    leagueAwayAvg.avgGoalsPerMatch > 0
      ? leagueAwayAvg.avgGoalsPerMatch / 2
      : avgTeamGoals * 0.88
  );

  // Use weighted venue splits for predictive Poisson model
  const hRates = getWeightedRates(homeTeam, 'home');
  const aRates = getWeightedRates(awayTeam, 'away');

  // If user selected a single season explicitly, use a stabilized blend of that season's venue rate and overall rate
  const singleSeasonOverride =
    timeframe === '2026/27' || timeframe === '2025/26' || timeframe === '2024/25'
      ? timeframe
      : null;

  const hHomeSplit = singleSeasonOverride ? homeTeam.seasons[singleSeasonOverride].home : null;
  const hTotalSplit = singleSeasonOverride ? homeTeam.seasons[singleSeasonOverride].total : null;
  const aAwaySplit = singleSeasonOverride ? awayTeam.seasons[singleSeasonOverride].away : null;
  const aTotalSplit = singleSeasonOverride ? awayTeam.seasons[singleSeasonOverride].total : null;

  // Regress small single-season venue samples gently (4 prior average matches) to prevent extreme early-season skew
  const priorWeight = 4;
  const hGF = singleSeasonOverride && hHomeSplit && hTotalSplit
    ? (hHomeSplit.goalsFor + priorWeight * avgHomeGoals) /
      (Math.max(1, hHomeSplit.matchesPlayed) + priorWeight)
    : hRates.gf;
  const hGA = singleSeasonOverride && hHomeSplit && hTotalSplit
    ? (hHomeSplit.goalsAgainst + priorWeight * avgAwayGoals) /
      (Math.max(1, hHomeSplit.matchesPlayed) + priorWeight)
    : hRates.ga;
  const aGF = singleSeasonOverride && aAwaySplit && aTotalSplit
    ? (aAwaySplit.goalsFor + priorWeight * avgAwayGoals) /
      (Math.max(1, aAwaySplit.matchesPlayed) + priorWeight)
    : aRates.gf;
  const aGA = singleSeasonOverride && aAwaySplit && aTotalSplit
    ? (aAwaySplit.goalsAgainst + priorWeight * avgHomeGoals) /
      (Math.max(1, aAwaySplit.matchesPlayed) + priorWeight)
    : aRates.ga;

  const lambdaHome = clamp(
    (hGF / avgHomeGoals) * (aGA / avgHomeGoals) * avgHomeGoals,
    0.45,
    3.25
  );
  const lambdaAway = clamp(
    (aGF / avgAwayGoals) * (hGA / avgAwayGoals) * avgAwayGoals,
    0.35,
    2.75
  );

  let pHomeWin = 0;
  let pDraw = 0;
  let pAwayWin = 0;
  let pOver45Poisson = 0;

  for (let h = 0; h <= 9; h++) {
    const ph = poisson(lambdaHome, h);
    for (let a = 0; a <= 9; a++) {
      const pa = poisson(lambdaAway, a);
      const joint = ph * pa;
      if (h > a) pHomeWin += joint;
      else if (h === a) pDraw += joint;
      else pAwayWin += joint;

      if (h + a >= 5) pOver45Poisson += joint;
    }
  }

  // Normalize 1X2 to exact 100.0%
  const sum1x2 = pHomeWin + pDraw + pAwayWin;
  const rawHomeWin = (pHomeWin / sum1x2) * 100;
  const rawDraw = (pDraw / sum1x2) * 100;
  const homeWin = Number(rawHomeWin.toFixed(1));
  const draw = Number(rawDraw.toFixed(1));
  const awayWin = Number((100 - homeWin - draw).toFixed(1));

  // Clean sheet probabilities (blend Poisson P(opp=0) with empirical CS rates)
  const pHomeCSPoisson = Math.exp(-lambdaAway);
  const pAwayCSPoisson = Math.exp(-lambdaHome);
  const homeCleanSheet = Number(
    clamp((pHomeCSPoisson * 0.65 + hRates.cs * 0.35) * 100, 6, 72).toFixed(1)
  );
  const awayCleanSheet = Number(
    clamp((pAwayCSPoisson * 0.65 + aRates.cs * 0.35) * 100, 5, 65).toFixed(1)
  );

  // BTTS probability (Poisson + empirical blend)
  const pBttsPoisson = (1 - Math.exp(-lambdaHome)) * (1 - Math.exp(-lambdaAway));
  const empBtts = (hRates.btts + aRates.btts) / 2;
  const bttsYes = Number(clamp((pBttsPoisson * 0.65 + empBtts * 0.35) * 100, 18, 84).toFixed(1));
  const bttsNo = Number((100 - bttsYes).toFixed(1));

  // Over 4.5 Goals probability
  const empO45 = (hRates.o45 + aRates.o45) / 2;
  const over45 = Number(clamp((pOver45Poisson * 0.6 + empO45 * 0.4) * 100, 3, 48).toFixed(1));

  // Score in Both Halves (45% 1H / 55% 2H goal split + empirical SBH & opponent CBH)
  const pHomeSbhPoisson = (1 - Math.exp(-lambdaHome * 0.45)) * (1 - Math.exp(-lambdaHome * 0.55));
  const pAwaySbhPoisson = (1 - Math.exp(-lambdaAway * 0.45)) * (1 - Math.exp(-lambdaAway * 0.55));

  const homeScoreBothHalves = Number(
    clamp((pHomeSbhPoisson * 0.55 + ((hRates.sbh + aRates.cbh) / 2) * 0.45) * 100, 6, 62).toFixed(1)
  );
  const awayScoreBothHalves = Number(
    clamp((pAwaySbhPoisson * 0.55 + ((aRates.sbh + hRates.cbh) / 2) * 0.45) * 100, 5, 54).toFixed(1)
  );

  const homeConcedeBothHalves = awayScoreBothHalves;
  const awayConcedeBothHalves = homeScoreBothHalves;

  const keyInsights: string[] = [];
  if (homeWin >= 55) {
    keyInsights.push(
      `${homeTeam.name} hold a strong home edge (${homeWin}% win probability) backed by ${hGF.toFixed(2)} goals/home match.`
    );
  } else if (awayWin >= 48) {
    keyInsights.push(
      `${awayTeam.name} enter as road favorites (${awayWin}% win probability) with ${aGF.toFixed(2)} goals/away match.`
    );
  } else {
    keyInsights.push(
      `Balanced matchup with ${draw}% draw likelihood and projected ${lambdaHome.toFixed(2)} vs ${lambdaAway.toFixed(2)} expected goals.`
    );
  }

  if (bttsYes >= 58) {
    keyInsights.push(
      `High BTTS signal (${bttsYes}%): combined historical BTTS average stands at ${(empBtts * 100).toFixed(1)}%.`
    );
  } else if (homeCleanSheet >= 42 || awayCleanSheet >= 40) {
    const csLeader = homeCleanSheet >= awayCleanSheet ? homeTeam.name : awayTeam.name;
    const csVal = Math.max(homeCleanSheet, awayCleanSheet);
    keyInsights.push(`Elevated shutout projection for ${csLeader} at ${csVal}% clean sheet probability.`);
  }

  if (over45 >= 22) {
    keyInsights.push(
      `Open tempo profile pushes 4.5+ total goals to ${over45}% (${(lambdaHome + lambdaAway).toFixed(2)} projected total goals).`
    );
  } else if (homeScoreBothHalves >= 36) {
    keyInsights.push(
      `${homeTeam.name} show ${homeScoreBothHalves}% chance to score in both halves against ${awayTeam.shortName}'s away defense.`
    );
  }

  return {
    fixture,
    homeTeam,
    awayTeam,
    homeStats,
    awayStats,
    expectedHomeGoals: Number(lambdaHome.toFixed(2)),
    expectedAwayGoals: Number(lambdaAway.toFixed(2)),
    expectedTotalGoals: Number((lambdaHome + lambdaAway).toFixed(2)),
    probabilities: {
      homeWin,
      draw,
      awayWin,
      homeCleanSheet,
      awayCleanSheet,
      bttsYes,
      bttsNo,
      over45,
      homeScoreBothHalves,
      awayScoreBothHalves,
      homeConcedeBothHalves,
      awayConcedeBothHalves,
    },
    keyInsights,
  };
}
