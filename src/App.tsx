import { useMemo, useState } from 'react';
import { FileDown } from 'lucide-react';
import {
  CompetitionId,
  TimeframeId,
  VenueFilter,
} from './types/football';
import {
  COMPETITIONS,
  TEAMS_BY_COMPETITION,
  UPCOMING_FIXTURES,
} from './data/footballData';
import {
  TIMEFRAME_OPTIONS,
  analyzeFixture,
  getCompetitionAggregates,
} from './utils/analytics';
import {
  exportCompetitionPdf,
  exportFixturesPdf,
  exportTeamPdf,
} from './utils/pdfExport';
import { OverviewView } from './components/OverviewView';
import { TeamTrendsView } from './components/TeamTrendsView';
import { ComparisonView } from './components/ComparisonView';
import { FixturesAnalysisView } from './components/FixturesAnalysisView';
import { NewsletterView } from './components/NewsletterView';
import { InlineDailySignupStrip } from './components/InlineDailySignupStrip';
import { ExportModal } from './components/ExportModal';

type ActiveTab = 'overview' | 'trends' | 'comparison' | 'fixtures' | 'newsletter';

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'trends', label: 'Team Trends' },
  { id: 'comparison', label: 'Comparison' },
  { id: 'fixtures', label: 'Next 2 Days' },
  { id: 'newsletter', label: 'Daily Email' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [competitionId, setCompetitionId] =
    useState<CompetitionId>('premier-league');
  const [timeframe, setTimeframe] = useState<TimeframeId>('2026/27');
  const [venue, setVenue] = useState<VenueFilter>('all');
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const competition = useMemo(
    () => COMPETITIONS.find((c) => c.id === competitionId) ?? COMPETITIONS[0],
    [competitionId]
  );

  const rawTeams = useMemo(
    () => TEAMS_BY_COMPETITION[competitionId] ?? [],
    [competitionId]
  );

  const [selectedTeamIdByComp, setSelectedTeamIdByComp] = useState<
    Record<CompetitionId, string>
  >({
    'premier-league': 'pl-arsenal',
    'bundesliga-1': 'bl-bayern',
    'la-liga': 'll-barcelona',
    'serie-a': 'sa-lazio',
    'ligue-1': 'l1-psg',
    'hungarian-nb1': 'nb1-ferencvaros',
    'champions-league': 'ucl-liverpool',
  });

  const [compareIdsByComp, setCompareIdsByComp] = useState<
    Record<CompetitionId, string[]>
  >({
    'premier-league': ['pl-arsenal', 'pl-liverpool', 'pl-man-city'],
    'bundesliga-1': ['bl-bayern', 'bl-leverkusen', 'bl-dortmund'],
    'la-liga': ['ll-barcelona', 'll-real-madrid', 'll-atletico'],
    'serie-a': ['sa-lazio', 'sa-inter', 'sa-roma'],
    'ligue-1': ['l1-psg', 'l1-marseille', 'l1-monaco'],
    'hungarian-nb1': ['nb1-ferencvaros', 'nb1-debrecen', 'nb1-gyor'],
    'champions-league': ['ucl-liverpool', 'ucl-real-madrid', 'ucl-bayern'],
  });

  const aggregatedTeams = useMemo(
    () => getCompetitionAggregates(competitionId, timeframe, venue),
    [competitionId, timeframe, venue]
  );

  const selectedTeamId = selectedTeamIdByComp[competitionId] ?? rawTeams[0]?.id;
  const selectedTeam = useMemo(
    () => rawTeams.find((t) => t.id === selectedTeamId) ?? rawTeams[0],
    [rawTeams, selectedTeamId]
  );

  const upcomingAnalyses = useMemo(() => {
    return UPCOMING_FIXTURES.filter((f) => f.competitionId === competitionId)
      .map((f) => analyzeFixture(f, timeframe))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
  }, [competitionId, timeframe]);

  const handleSelectTeam = (teamId: string) => {
    setSelectedTeamIdByComp((prev) => ({ ...prev, [competitionId]: teamId }));
    setActiveTab('trends');
  };

  const handleAddTeamToCompare = (teamId: string) => {
    setCompareIdsByComp((prev) => {
      const current = prev[competitionId] ?? [];
      const next = current.includes(teamId)
        ? current
        : [...current, teamId].slice(-4);
      return { ...prev, [competitionId]: next };
    });
    setActiveTab('comparison');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ScoreForecast
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-teal-700 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsExportModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export PDF Report</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="flex md:hidden border-t border-slate-100 px-4 overflow-x-auto gap-5 text-xs font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-3 border-b-2 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-teal-700 text-slate-900'
                    : 'border-transparent text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Workspace Control Toolbar */}
      {activeTab !== 'newsletter' && (
        <div className="bg-white border-b border-slate-200">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Competition Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 mr-1">
                Competition
              </span>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {COMPETITIONS.map((comp) => (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => setCompetitionId(comp.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      competitionId === comp.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {comp.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Timeframe & Venue Split */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {TIMEFRAME_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTimeframe(opt.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      timeframe === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {activeTab !== 'fixtures' && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'home', label: 'Home' },
                      { id: 'away', label: 'Away' },
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVenue(v.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        venue === v.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'overview' && (
          <OverviewView
            competition={competition}
            timeframe={timeframe}
            venue={venue}
            teams={aggregatedTeams}
            onSelectTeam={handleSelectTeam}
            onCompareTeam={handleAddTeamToCompare}
          />
        )}

        {activeTab === 'trends' && selectedTeam && (
          <TeamTrendsView
            competition={competition}
            timeframe={timeframe}
            venue={venue}
            teams={rawTeams}
            selectedTeamId={selectedTeam.id}
            onSelectTeamId={(id) =>
              setSelectedTeamIdByComp((prev) => ({ ...prev, [competitionId]: id }))
            }
            onExportTeamPdf={(team) => exportTeamPdf(team, competition, venue)}
          />
        )}

        {activeTab === 'comparison' && (
          <ComparisonView
            competition={competition}
            timeframe={timeframe}
            venue={venue}
            teams={aggregatedTeams}
            selectedCompareIds={compareIdsByComp[competitionId] ?? []}
            onChangeCompareIds={(ids) =>
              setCompareIdsByComp((prev) => ({ ...prev, [competitionId]: ids }))
            }
          />
        )}

        {activeTab === 'fixtures' && (
          <FixturesAnalysisView
            competition={competition}
            timeframe={timeframe}
            onInspectTeam={handleSelectTeam}
            onExportFixturesPdf={(analyses) =>
              exportFixturesPdf(competition, timeframe, analyses)
            }
            onOpenNewsletter={() => setActiveTab('newsletter')}
          />
        )}

        {activeTab === 'newsletter' && <NewsletterView />}

        {activeTab !== 'newsletter' && (
          <InlineDailySignupStrip
            activeCompetitionId={competition.id}
            activeCompetitionName={competition.name}
            onOpenFullNewsletter={() => setActiveTab('newsletter')}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            ScoreForecast · Multi-Season Betting Statistics (2024/25 – 2026/27)
          </span>
          <span>
            For statistical research &amp; analytical modeling only.
          </span>
        </div>
      </footer>

      {/* PDF Export Modal */}
      {selectedTeam && (
        <ExportModal
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          competition={competition}
          timeframe={timeframe}
          venue={venue}
          teams={aggregatedTeams}
          selectedTeam={selectedTeam}
          fixtures={upcomingAnalyses}
          onExportCompetition={() =>
            exportCompetitionPdf(
              competition,
              timeframe,
              venue,
              aggregatedTeams,
              upcomingAnalyses
            )
          }
          onExportTeam={() => exportTeamPdf(selectedTeam, competition, venue)}
          onExportFixtures={() =>
            exportFixturesPdf(competition, timeframe, upcomingAnalyses)
          }
        />
      )}
    </div>
  );
}
