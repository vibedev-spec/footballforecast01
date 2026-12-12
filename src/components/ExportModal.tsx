import React from 'react';
import { FileDown, X } from 'lucide-react';
import {
  AggregatedTeamStats,
  CompetitionMeta,
  FixtureAnalysis,
  TeamData,
  TimeframeId,
  VenueFilter,
} from '../types/football';
import { getTimeframeLabel } from '../utils/analytics';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  competition: CompetitionMeta;
  timeframe: TimeframeId;
  venue: VenueFilter;
  teams: AggregatedTeamStats[];
  selectedTeam: TeamData;
  fixtures: FixtureAnalysis[];
  onExportCompetition: () => void;
  onExportTeam: () => void;
  onExportFixtures: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  competition,
  timeframe,
  venue,
  teams,
  selectedTeam,
  fixtures,
  onExportCompetition,
  onExportTeam,
  onExportFixtures,
}) => {
  if (!isOpen) return null;

  const venueLabel =
    venue === 'all' ? 'All Matches' : venue === 'home' ? 'Home Only' : 'Away Only';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-5 shadow-lg">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2
              id="export-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              Export PDF Analytics Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {competition.name} · {getTimeframeLabel(timeframe)} · {venueLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="border border-slate-200 rounded-md p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Full Competition &amp; Fixtures Report
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                All {teams.length} clubs across 6 betting markets plus the 3-day fixture probability sheet.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onExportCompetition();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
          </div>

          <div className="border border-slate-200 rounded-md p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {selectedTeam.name} — 3-Season Dossier
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Season-by-season breakdown (2024/25–2026/27) and Home vs. Away venue split.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onExportTeam();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-800 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5 text-teal-700" />
              <span>Download</span>
            </button>
          </div>

          <div className="border border-slate-200 rounded-md p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Next 3 Days Match Probabilities
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {fixtures.length} upcoming fixtures with 1X2, Clean Sheet, BTTS, 4.5+ Goals &amp; Both Halves odds.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onExportFixtures();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-800 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5 text-teal-700" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
