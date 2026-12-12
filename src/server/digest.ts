import { COMPETITIONS, UPCOMING_FIXTURES } from '../data/footballData.ts';
import type { CompetitionId, FixtureAnalysis, UpcomingFixture } from '../types/football.ts';
import { analyzeFixture, formatOdds } from '../utils/analytics.ts';
import { getFixturesForNext2Days } from './liveFixtures.ts';

export interface DigestHighlight {
  label: string;
  matchup: string;
  competitionName: string;
  valueLabel: string;
}

export interface DigestPayload {
  generatedAtISO: string;
  cetDateLabel: string;
  totalFixtures: number;
  competitionsIncluded: CompetitionId[];
  highlights: DigestHighlight[];
  analysesByCompetition: {
    competitionId: CompetitionId;
    competitionName: string;
    fixtures: FixtureAnalysis[];
  }[];
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCetNow(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

export async function build48HourDigestAsync(
  competitions: CompetitionId[],
  unsubscribeUrl?: string
): Promise<DigestPayload> {
  const fixturesMap: Partial<Record<CompetitionId, UpcomingFixture[]>> = {};
  await Promise.all(
    competitions.map(async (compId) => {
      try {
        const res = await getFixturesForNext2Days(compId, false);
        fixturesMap[compId] = res.fixtures;
      } catch {
        fixturesMap[compId] = UPCOMING_FIXTURES.filter((f) => f.competitionId === compId);
      }
    })
  );
  return build48HourDigest(competitions, unsubscribeUrl, fixturesMap);
}

export function build48HourDigest(
  competitions: CompetitionId[],
  unsubscribeUrl?: string,
  fixturesOverride?: Partial<Record<CompetitionId, UpcomingFixture[]>>
): DigestPayload {
  const allowedSet = new Set(competitions);
  const allAnalyses: FixtureAnalysis[] = [];
  const analysesByCompetition: DigestPayload['analysesByCompetition'] = [];

  for (const comp of COMPETITIONS) {
    if (!allowedSet.has(comp.id)) continue;
    const rawFixtures =
      fixturesOverride?.[comp.id] ??
      UPCOMING_FIXTURES.filter((f) => f.competitionId === comp.id);
    const fixtures = rawFixtures
      .map((f) => analyzeFixture(f, 'all-3-seasons'))
      .filter((a): a is FixtureAnalysis => Boolean(a));

    if (fixtures.length > 0) {
      analysesByCompetition.push({
        competitionId: comp.id,
        competitionName: comp.name,
        fixtures,
      });
      allAnalyses.push(...fixtures);
    }
  }

  const highlights: DigestHighlight[] = [];
  if (allAnalyses.length > 0) {
    const topWinner = [...allAnalyses].sort(
      (a, b) =>
        Math.max(b.probabilities.homeWin, b.probabilities.awayWin) -
        Math.max(a.probabilities.homeWin, a.probabilities.awayWin)
    )[0];
    const isHomeTop = topWinner.probabilities.homeWin >= topWinner.probabilities.awayWin;
    const winnerTeam = isHomeTop ? topWinner.homeTeam.name : topWinner.awayTeam.name;
    const winnerProb = Math.max(
      topWinner.probabilities.homeWin,
      topWinner.probabilities.awayWin
    );
    highlights.push({
      label: 'Strongest Win Edge',
      matchup: `${topWinner.homeTeam.name} vs ${topWinner.awayTeam.name}`,
      competitionName:
        COMPETITIONS.find((c) => c.id === topWinner.fixture.competitionId)?.name ?? '',
      valueLabel: `${winnerTeam} ${winnerProb}% (${formatOdds(winnerProb)})`,
    });

    const topBtts = [...allAnalyses].sort(
      (a, b) => b.probabilities.bttsYes - a.probabilities.bttsYes
    )[0];
    highlights.push({
      label: 'Highest BTTS Signal',
      matchup: `${topBtts.homeTeam.name} vs ${topBtts.awayTeam.name}`,
      competitionName:
        COMPETITIONS.find((c) => c.id === topBtts.fixture.competitionId)?.name ?? '',
      valueLabel: `BTTS Yes ${topBtts.probabilities.bttsYes}%`,
    });

    const topCleanSheet = [...allAnalyses].sort(
      (a, b) =>
        Math.max(b.probabilities.homeCleanSheet, b.probabilities.awayCleanSheet) -
        Math.max(a.probabilities.homeCleanSheet, a.probabilities.awayCleanSheet)
    )[0];
    const csHome =
      topCleanSheet.probabilities.homeCleanSheet >=
      topCleanSheet.probabilities.awayCleanSheet;
    const csTeam = csHome ? topCleanSheet.homeTeam.name : topCleanSheet.awayTeam.name;
    const csVal = Math.max(
      topCleanSheet.probabilities.homeCleanSheet,
      topCleanSheet.probabilities.awayCleanSheet
    );
    highlights.push({
      label: 'Top Clean Sheet Projection',
      matchup: `${topCleanSheet.homeTeam.name} vs ${topCleanSheet.awayTeam.name}`,
      competitionName:
        COMPETITIONS.find((c) => c.id === topCleanSheet.fixture.competitionId)?.name ?? '',
      valueLabel: `${csTeam} ${csVal}%`,
    });

    const topSbh = [...allAnalyses].sort(
      (a, b) =>
        Math.max(
          b.probabilities.homeScoreBothHalves,
          b.probabilities.awayScoreBothHalves
        ) -
        Math.max(
          a.probabilities.homeScoreBothHalves,
          a.probabilities.awayScoreBothHalves
        )
    )[0];
    const sbhHome =
      topSbh.probabilities.homeScoreBothHalves >= topSbh.probabilities.awayScoreBothHalves;
    const sbhTeam = sbhHome ? topSbh.homeTeam.name : topSbh.awayTeam.name;
    const sbhVal = Math.max(
      topSbh.probabilities.homeScoreBothHalves,
      topSbh.probabilities.awayScoreBothHalves
    );
    highlights.push({
      label: 'Score in Both Halves Peak',
      matchup: `${topSbh.homeTeam.name} vs ${topSbh.awayTeam.name}`,
      competitionName:
        COMPETITIONS.find((c) => c.id === topSbh.fixture.competitionId)?.name ?? '',
      valueLabel: `${sbhTeam} ${sbhVal}%`,
    });
  }

  const cetDateLabel = formatCetNow();
  const subject = `ScoreForecast 48-Hour Forecast Report (${allAnalyses.length} Fixtures) — ${cetDateLabel} CET`;

  const highlightRowsHtml = highlights
    .map(
      (h) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#475569;">${escapeHtml(h.label)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:600;color:#0f172a;">${escapeHtml(h.matchup)} <span style="font-weight:400;color:#64748b;">(${escapeHtml(h.competitionName)})</span></td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;font-family:monospace;font-weight:600;color:#0f766e;text-align:right;">${escapeHtml(h.valueLabel)}</td>
      </tr>`
    )
    .join('');

  const competitionTablesHtml = analysesByCompetition
    .map((group) => {
      const rows = group.fixtures
        .map((f) => {
          const p = f.probabilities;
          return `
            <tr>
              <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:12px;color:#475569;white-space:nowrap;">${escapeHtml(f.fixture.dateISO)} ${escapeHtml(f.fixture.kickoffTime)}</td>
              <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:12px;font-weight:600;color:#0f172a;">${escapeHtml(f.homeTeam.name)} vs ${escapeHtml(f.awayTeam.name)}<br/><span style="font-weight:400;color:#64748b;font-size:11px;">xG ${f.expectedHomeGoals} – ${f.expectedAwayGoals}</span></td>
              <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:12px;font-family:monospace;color:#0f172a;text-align:right;">${p.homeWin}% / ${p.draw}% / ${p.awayWin}%</td>
              <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:12px;font-family:monospace;color:#0f172a;text-align:right;">${p.homeCleanSheet}% / ${p.awayCleanSheet}%</td>
              <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:12px;font-family:monospace;color:#0f766e;font-weight:600;text-align:right;">${p.bttsYes}%</td>
              <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:12px;font-family:monospace;color:#0f172a;text-align:right;">${p.homeScoreBothHalves}% / ${p.awayScoreBothHalves}%</td>
              <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:12px;font-family:monospace;color:#0f172a;text-align:right;">${p.over45}%</td>
            </tr>`;
        })
        .join('');

      return `
        <h3 style="margin:24px 0 8px 0;font-size:14px;color:#0f172a;">${escapeHtml(group.competitionName)} (${group.fixtures.length} matches)</h3>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e2e8f0;background:#ffffff;">
          <thead>
            <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
              <th style="padding:8px 10px;text-align:left;font-size:11px;color:#475569;">Date</th>
              <th style="padding:8px 10px;text-align:left;font-size:11px;color:#475569;">Matchup</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;color:#475569;">1 / X / 2</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;color:#475569;">CS (H/A)</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;color:#475569;">BTTS</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;color:#475569;">Score 2H (H/A)</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;color:#475569;">4.5+ G</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    })
    .join('');

  const unsubFooterHtml = unsubscribeUrl
    ? `<p style="margin:12px 0 0 0;font-size:11px;color:#64748b;">To stop receiving daily 07:00 CET digests, <a href="${escapeHtml(unsubscribeUrl)}" style="color:#0f766e;">unsubscribe here</a>.</p>`
    : '';

  const html = `
  <!doctype html>
  <html>
    <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
      <div style="max-width:780px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:24px;">
        <div style="border-bottom:1px solid #e2e8f0;padding-bottom:16px;margin-bottom:20px;">
          <div style="font-size:18px;font-weight:700;color:#0f172a;">ScoreForecast Daily 48-Hour Forecast</div>
          <div style="font-size:12px;color:#64748b;margin-top:4px;">Dispatch Time: ${escapeHtml(cetDateLabel)} CET · ${allAnalyses.length} Upcoming Fixtures Analyzed (3-Season Weighted Poisson Model)</div>
        </div>

        <h3 style="margin:0 0 8px 0;font-size:14px;color:#0f172a;">Key 48-Hour Highlights</h3>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e2e8f0;margin-bottom:20px;">
          <tbody>${highlightRowsHtml}</tbody>
        </table>

        ${competitionTablesHtml}

        <div style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
          <div>Statistical probabilities are derived from 2024/25, 2025/26, and 2026/27 match records for analytical research only.</div>
          ${unsubFooterHtml}
        </div>
      </div>
    </body>
  </html>`;

  const textLines: string[] = [
    `ScoreForecast Daily 48-Hour Forecast (${cetDateLabel} CET)`,
    `Fixtures analyzed: ${allAnalyses.length}`,
    '',
    'KEY HIGHLIGHTS:',
    ...highlights.map(
      (h) => `- ${h.label}: ${h.matchup} (${h.competitionName}) -> ${h.valueLabel}`
    ),
    '',
  ];

  for (const group of analysesByCompetition) {
    textLines.push(`=== ${group.competitionName} ===`);
    for (const f of group.fixtures) {
      const p = f.probabilities;
      textLines.push(
        `${f.fixture.dateISO} ${f.fixture.kickoffTime} | ${f.homeTeam.name} vs ${f.awayTeam.name} (xG ${f.expectedHomeGoals}-${f.expectedAwayGoals}) | 1X2: ${p.homeWin}%/${p.draw}%/${p.awayWin}% | CS: ${p.homeCleanSheet}%/${p.awayCleanSheet}% | BTTS: ${p.bttsYes}% | Score2H: ${p.homeScoreBothHalves}%/${p.awayScoreBothHalves}% | O4.5: ${p.over45}%`
      );
    }
    textLines.push('');
  }

  if (unsubscribeUrl) {
    textLines.push(`Unsubscribe: ${unsubscribeUrl}`);
  }

  return {
    generatedAtISO: new Date().toISOString(),
    cetDateLabel,
    totalFixtures: allAnalyses.length,
    competitionsIncluded: analysesByCompetition.map((c) => c.competitionId),
    highlights,
    analysesByCompetition,
    subject,
    html,
    text: textLines.join('\n'),
  };
}
