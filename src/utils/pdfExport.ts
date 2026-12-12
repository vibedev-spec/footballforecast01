import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AggregatedTeamStats,
  CompetitionMeta,
  FixtureAnalysis,
  SeasonId,
  TeamData,
  TimeframeId,
  VenueFilter,
} from '../types/football';
import {
  aggregateTeamStats,
  computeLeagueAverages,
  formatOdds,
  getTimeframeLabel,
} from './analytics';

type DocWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function addReportHeader(
  doc: jsPDF,
  title: string,
  subtitle: string
) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('ScoreForecast', 14, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated ${new Date().toISOString().slice(0, 10)}`, 196, 16, {
    align: 'right',
  });

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 20, 196, 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 14, 34);
}

export function exportCompetitionPdf(
  competition: CompetitionMeta,
  timeframe: TimeframeId,
  venue: VenueFilter,
  teams: AggregatedTeamStats[],
  fixtures: FixtureAnalysis[]
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }) as DocWithAutoTable;
  const venueLabel =
    venue === 'all' ? 'All Matches' : venue === 'home' ? 'Home Only' : 'Away Only';

  // Adjust header line for landscape width (297mm)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('ScoreForecast', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated ${new Date().toISOString().slice(0, 10)}`, 283, 15, {
    align: 'right',
  });
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 19, 283, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(`${competition.name} — Statistical Betting Report`, 14, 27);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Period: ${getTimeframeLabel(timeframe)}  |  Venue Split: ${venueLabel}  |  Clubs: ${teams.length}`,
    14,
    33
  );

  const avg = computeLeagueAverages(teams);
  doc.setFontSize(9);
  doc.setTextColor(15, 118, 110);
  doc.text(
    `League Averages — Win: ${avg.winPct}%  |  Draw: ${avg.drawPct}%  |  Clean Sheets: ${avg.cleanSheetPct}%  |  BTTS: ${avg.bttsPct}%  |  4.5+ Goals: ${avg.over45Pct}%  |  Score Both Halves: ${avg.scoreBothHalvesPct}%  |  Concede Both Halves: ${avg.concedeBothHalvesPct}%`,
    14,
    39
  );

  const sortedTeams = [...teams].sort((a, b) => b.winPct - a.winPct);

  autoTable(doc, {
    startY: 44,
    head: [
      [
        '#',
        'Team',
        'MP',
        'W-D-L',
        'Win %',
        'Clean Sheets',
        'BTTS',
        '4.5+ Goals',
        'Score Both Halves',
        'Concede Both Halves',
        'GF : GA',
      ],
    ],
    body: sortedTeams.map((t, i) => [
      i + 1,
      t.name,
      t.matchesPlayed,
      `${t.wins}-${t.draws}-${t.losses}`,
      `${t.winPct}%`,
      `${t.cleanSheetPct}% (${t.cleanSheets})`,
      `${t.bttsPct}% (${t.btts})`,
      `${t.over45Pct}% (${t.over45})`,
      `${t.scoreBothHalvesPct}% (${t.scoreBothHalves})`,
      `${t.concedeBothHalvesPct}% (${t.concedeBothHalves})`,
      `${t.goalsFor} : ${t.goalsAgainst}`,
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  if (fixtures.length > 0) {
    const sortedDates = [...fixtures].map((f) => f.fixture.dateISO).sort();
    const dateRangeLabel = `${sortedDates[0]} to ${sortedDates[sortedDates.length - 1]}`;
    doc.addPage('a4', 'landscape');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(`${competition.name} — Next 2 Days Fixture Probability Analysis`, 14, 18);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Fixtures ${dateRangeLabel}  |  Model Basis: ${getTimeframeLabel(timeframe)}`,
      14,
      24
    );

    autoTable(doc, {
      startY: 29,
      head: [
        [
          'Date & Time',
          'Matchup',
          'xG',
          'Home Win',
          'Draw',
          'Away Win',
          'Home CS',
          'Away CS',
          'BTTS Yes',
          '4.5+ Goals',
          'Home Score 2H',
          'Away Score 2H',
        ],
      ],
      body: fixtures.map((f) => [
        `${f.fixture.dateISO} ${f.fixture.kickoffTime}`,
        `${f.homeTeam.name} vs ${f.awayTeam.name}`,
        `${f.expectedHomeGoals}-${f.expectedAwayGoals}`,
        `${f.probabilities.homeWin}% (${formatOdds(f.probabilities.homeWin)})`,
        `${f.probabilities.draw}% (${formatOdds(f.probabilities.draw)})`,
        `${f.probabilities.awayWin}% (${formatOdds(f.probabilities.awayWin)})`,
        `${f.probabilities.homeCleanSheet}%`,
        `${f.probabilities.awayCleanSheet}%`,
        `${f.probabilities.bttsYes}%`,
        `${f.probabilities.over45}%`,
        `${f.probabilities.homeScoreBothHalves}%`,
        `${f.probabilities.awayScoreBothHalves}%`,
      ]),
      styles: {
        fontSize: 8,
        cellPadding: 2.4,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [15, 118, 110],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      margin: { left: 14, right: 14 },
    });
  }

  doc.save(`ScoreForecast_${competition.id}_${timeframe}.pdf`);
}

export function exportTeamPdf(
  team: TeamData,
  competition: CompetitionMeta,
  venue: VenueFilter
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as DocWithAutoTable;
  const venueLabel =
    venue === 'all' ? 'All Matches' : venue === 'home' ? 'Home Only' : 'Away Only';

  addReportHeader(
    doc,
    `${team.name} — Multi-Season Statistical Dossier`,
    `${competition.name} (${team.country})  |  Venue Split: ${venueLabel}`
  );

  const seasons: SeasonId[] = ['2026/27', '2025/26', '2024/25'];
  const rows = seasons.map((s) => ({
    label: s === '2026/27' ? '2026/27 (Current)' : s,
    stats: aggregateTeamStats(team, s, venue),
  }));
  const combined = aggregateTeamStats(team, 'all-3-seasons', venue);

  autoTable(doc, {
    startY: 42,
    head: [
      [
        'Season',
        'MP',
        'W-D-L (Win%)',
        'Clean Sheets',
        'BTTS',
        '4.5+ Goals',
        'Score 2H',
        'Concede 2H',
        'GF:GA',
      ],
    ],
    body: [
      ...rows.map((r) => [
        r.label,
        r.stats.matchesPlayed,
        `${r.stats.wins}-${r.stats.draws}-${r.stats.losses} (${r.stats.winPct}%)`,
        `${r.stats.cleanSheetPct}% (${r.stats.cleanSheets})`,
        `${r.stats.bttsPct}% (${r.stats.btts})`,
        `${r.stats.over45Pct}% (${r.stats.over45})`,
        `${r.stats.scoreBothHalvesPct}% (${r.stats.scoreBothHalves})`,
        `${r.stats.concedeBothHalvesPct}% (${r.stats.concedeBothHalves})`,
        `${r.stats.goalsFor}:${r.stats.goalsAgainst}`,
      ]),
      [
        '3-Season Total',
        combined.matchesPlayed,
        `${combined.wins}-${combined.draws}-${combined.losses} (${combined.winPct}%)`,
        `${combined.cleanSheetPct}% (${combined.cleanSheets})`,
        `${combined.bttsPct}% (${combined.btts})`,
        `${combined.over45Pct}% (${combined.over45})`,
        `${combined.scoreBothHalvesPct}% (${combined.scoreBothHalves})`,
        `${combined.concedeBothHalvesPct}% (${combined.concedeBothHalves})`,
        `${combined.goalsFor}:${combined.goalsAgainst}`,
      ],
    ],
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    margin: { left: 14, right: 14 },
  });

  const home3Y = aggregateTeamStats(team, 'all-3-seasons', 'home');
  const away3Y = aggregateTeamStats(team, 'all-3-seasons', 'away');
  const nextY = (doc.lastAutoTable?.finalY ?? 100) + 12;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('3-Season Home vs. Away Venue Comparison', 14, nextY);

  autoTable(doc, {
    startY: nextY + 4,
    head: [['Venue Split', 'MP', 'Win %', 'Clean Sheet %', 'BTTS %', '4.5+ Goals %', 'Score 2H %', 'Concede 2H %']],
    body: [
      [
        'Home Matches',
        home3Y.matchesPlayed,
        `${home3Y.winPct}%`,
        `${home3Y.cleanSheetPct}%`,
        `${home3Y.bttsPct}%`,
        `${home3Y.over45Pct}%`,
        `${home3Y.scoreBothHalvesPct}%`,
        `${home3Y.concedeBothHalvesPct}%`,
      ],
      [
        'Away Matches',
        away3Y.matchesPlayed,
        `${away3Y.winPct}%`,
        `${away3Y.cleanSheetPct}%`,
        `${away3Y.bttsPct}%`,
        `${away3Y.over45Pct}%`,
        `${away3Y.scoreBothHalvesPct}%`,
        `${away3Y.concedeBothHalvesPct}%`,
      ],
    ],
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    margin: { left: 14, right: 14 },
  });

  doc.save(`ScoreForecast_${team.id}_3Season_Report.pdf`);
}

export function exportFixturesPdf(
  competition: CompetitionMeta,
  timeframe: TimeframeId,
  fixtures: FixtureAnalysis[]
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('ScoreForecast', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated ${new Date().toISOString().slice(0, 10)}`, 283, 15, {
    align: 'right',
  });
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 19, 283, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(`${competition.name} — 2-Day Fixture Probability Report`, 14, 27);

  const sortedDates = [...fixtures].map((f) => f.fixture.dateISO).sort();
  const dateRangeLabel =
    sortedDates.length > 0
      ? `${sortedDates[0]} to ${sortedDates[sortedDates.length - 1]}`
      : 'Next 48 Hours';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Schedule Window: ${dateRangeLabel}  |  Statistical Basis: ${getTimeframeLabel(timeframe)}`,
    14,
    33
  );

  autoTable(doc, {
    startY: 39,
    head: [
      [
        'Date & Kickoff',
        'Fixture',
        'xG',
        '1 (Home Win)',
        'X (Draw)',
        '2 (Away Win)',
        'Home CS',
        'Away CS',
        'BTTS Yes',
        '4.5+ Goals',
        'Home Score 2H',
        'Away Score 2H',
      ],
    ],
    body: fixtures.map((f) => [
      `${f.fixture.dateISO} ${f.fixture.kickoffTime}`,
      `${f.homeTeam.name} vs ${f.awayTeam.name}`,
      `${f.expectedHomeGoals} - ${f.expectedAwayGoals}`,
      `${f.probabilities.homeWin}% (${formatOdds(f.probabilities.homeWin)})`,
      `${f.probabilities.draw}% (${formatOdds(f.probabilities.draw)})`,
      `${f.probabilities.awayWin}% (${formatOdds(f.probabilities.awayWin)})`,
      `${f.probabilities.homeCleanSheet}%`,
      `${f.probabilities.awayCleanSheet}%`,
      `${f.probabilities.bttsYes}%`,
      `${f.probabilities.over45}%`,
      `${f.probabilities.homeScoreBothHalves}%`,
      `${f.probabilities.awayScoreBothHalves}%`,
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  doc.save(`ScoreForecast_${competition.id}_2Day_Fixtures.pdf`);
}
