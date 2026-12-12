import { GoogleGenAI } from '@google/genai';
import {
  COMPETITIONS,
  TEAMS_BY_COMPETITION,
  UPCOMING_FIXTURES,
} from '../data/footballData.ts';
import type { CompetitionId, UpcomingFixture } from '../types/football.ts';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface LiveFixturesResult {
  competitionId: CompetitionId;
  windowDates: [string, string];
  fixtures: UpcomingFixture[];
  source: 'live_search' | 'verified_schedule';
  syncedAtISO: string;
  groundingSources: GroundingSource[];
}

interface CacheEntry {
  expiresAt: number;
  data: LiveFixturesResult;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 3 * 60 * 60 * 1000;

export function getNext2DaysCetISO(): [string, string] {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const now = Date.now();
  const d0 = formatter.format(new Date(now));
  const d1 = formatter.format(new Date(now + 24 * 60 * 60 * 1000));
  return [d0, d1];
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|ud|cd|rcd|ca|sv|tsg|fsv|sc|vfb|vfl|rb|afc|1\.|04|05|07)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const TEAM_ALIASES: Record<string, string> = {
  'man city': 'manchester city',
  'man utd': 'manchester united',
  'man united': 'manchester united',
  'spurs': 'tottenham hotspur',
  'tottenham': 'tottenham hotspur',
  'brighton': 'brighton & hove albion',
  'bournemouth': 'afc bournemouth',
  'nottm forest': 'nottingham forest',
  'nott forest': 'nottingham forest',
  'bayern': 'bayern munich',
  'bayern munchen': 'bayern munich',
  'fc bayern': 'bayern munich',
  'dortmund': 'borussia dortmund',
  'leverkusen': 'bayer leverkusen',
  'bayer 04 leverkusen': 'bayer leverkusen',
  'gladbach': 'borussia m gladbach',
  'monchengladbach': 'borussia m gladbach',
  'borussia monchengladbach': 'borussia m gladbach',
  'koln': '1 fc koln',
  'cologne': '1 fc koln',
  'atletico': 'atletico madrid',
  'atletico de madrid': 'atletico madrid',
  'barca': 'fc barcelona',
  'barcelona': 'fc barcelona',
  'athletic bilbao': 'athletic club',
  'psg': 'paris saint germain',
  'inter': 'inter milan',
  'internazionale': 'inter milan',
  'milan': 'ac milan',
  'roma': 'as roma',
  'hellas verona': 'verona',
  'marseille': 'olympique de marseille',
  'om': 'olympique de marseille',
  'lyon': 'olympique lyonnais',
  'ol': 'olympique lyonnais',
  'monaco': 'as monaco',
  'lille': 'losc lille',
  'brest': 'stade brestois 29',
  'stade brestois': 'stade brestois 29',
  'nice': 'ogc nice',
  'rennes': 'stade rennais',
  'stade rennais': 'stade rennais',
  'lorient': 'lorient',
  'lens': 'rc lens',
  'strasbourg': 'rc strasbourg alsace',
  'auxerre': 'aj auxerre',
  'troyes': 'estac troyes',
  'angers': 'angers sco',
  'le havre': 'le havre ac',
  'ferencvaros': 'ferencvarosi tc',
  'ftc': 'ferencvarosi tc',
  'debrecen': 'debreceni vsc',
  'dvsc': 'debreceni vsc',
  'gyor': 'eto gyor',
  'gyori eto': 'eto gyor',
  'eto gyor': 'eto gyor',
  'puskas akademia': 'puskas akademia',
  'ujpest': 'ujpest',
  'paks': 'paksi',
  'honved': 'kispest honved',
  'budapest honved': 'kispest honved',
  'kisvarda': 'kisvarda',
  'zalaegerszeg': 'zalaegerszegi te',
  'zte': 'zalaegerszegi te',
  'nyiregyhaza': 'nyiregyhaza spartacus',
  'mtk': 'mtk budapest',
};

function matchTeamId(rawName: string, competitionId: CompetitionId): string | null {
  const teams = TEAMS_BY_COMPETITION[competitionId] ?? [];
  const norm = normalizeName(rawName);
  const aliased = TEAM_ALIASES[norm] ?? norm;

  for (const t of teams) {
    const tNorm = normalizeName(t.name);
    if (tNorm === aliased || t.shortName.toLowerCase() === norm) {
      return t.id;
    }
  }
  for (const t of teams) {
    const tNorm = normalizeName(t.name);
    if (tNorm.includes(aliased) || aliased.includes(tNorm)) {
      return t.id;
    }
  }
  return null;
}

function getBaselineFixturesForWindow(
  competitionId: CompetitionId,
  windowDates: [string, string]
): UpcomingFixture[] {
  const allowed = new Set(windowDates);
  return UPCOMING_FIXTURES.filter(
    (f) => f.competitionId === competitionId && allowed.has(f.dateISO)
  );
}

export async function getFixturesForNext2Days(
  competitionId: CompetitionId,
  forceRefresh = false
): Promise<LiveFixturesResult> {
  const windowDates = getNext2DaysCetISO();
  const cacheKey = `${competitionId}:${windowDates[0]}`;
  const cached = cache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const baseline = getBaselineFixturesForWindow(competitionId, windowDates);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  // If no Gemini key is configured or not forcing refresh when verified schedule matches today
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    if (forceRefresh) {
      throw new Error('GEMINI_API_KEY is not configured in Settings -> Secrets.');
    }
    return {
      competitionId,
      windowDates,
      fixtures: baseline,
      source: 'verified_schedule',
      syncedAtISO: new Date().toISOString(),
      groundingSources: [],
    };
  }

  // Only invoke live search on explicit refresh or if baseline window has moved past Dec 12–13, 2026
  const isBaselineWindow = windowDates[0] === '2026-12-12';

  if (!forceRefresh && isBaselineWindow) {
    return {
      competitionId,
      windowDates,
      fixtures: baseline,
      source: 'verified_schedule',
      syncedAtISO: new Date().toISOString(),
      groundingSources: [],
    };
  }

  const compMeta = COMPETITIONS.find((c) => c.id === competitionId);
  const compName = compMeta?.name ?? competitionId;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = `Find the official ${compName} football matches scheduled on ${windowDates[0]} and ${windowDates[1]}.
Return ONLY a JSON array (no markdown prose outside the JSON) where each item has:
{
  "homeTeam": "exact home club name",
  "awayTeam": "exact away club name",
  "dateISO": "YYYY-MM-DD (must be one of ${windowDates.join(', ')})",
  "kickoffTime": "HH:MM (24h local/CET time)",
  "venue": "stadium name",
  "matchdayLabel": "e.g. Matchweek 15"
}
If there are NO ${compName} matches scheduled on either of those two dates, return [].`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const rawText = (response.text ?? '').trim();
  const jsonMatch = rawText.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    throw new Error('Live schedule response did not contain structured fixture JSON.');
  }

  const parsed = JSON.parse(jsonMatch[0]) as Array<{
    homeTeam?: string;
    awayTeam?: string;
    dateISO?: string;
    kickoffTime?: string;
    venue?: string;
    matchdayLabel?: string;
  }>;

  const allowedDates = new Set(windowDates);
  const mapped: UpcomingFixture[] = [];

  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i];
    if (!item?.homeTeam || !item?.awayTeam || !item?.dateISO) continue;
    if (!allowedDates.has(item.dateISO)) continue;
    const homeTeamId = matchTeamId(item.homeTeam, competitionId);
    const awayTeamId = matchTeamId(item.awayTeam, competitionId);
    if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId) continue;

    mapped.push({
      id: `live-${competitionId}-${item.dateISO}-${i}`,
      competitionId,
      homeTeamId,
      awayTeamId,
      dateISO: item.dateISO,
      kickoffTime:
        typeof item.kickoffTime === 'string' && /^\d{2}:\d{2}$/.test(item.kickoffTime)
          ? item.kickoffTime
          : '15:00',
      venue: typeof item.venue === 'string' && item.venue.trim() ? item.venue.trim() : 'TBD',
      matchdayLabel:
        typeof item.matchdayLabel === 'string' && item.matchdayLabel.trim()
          ? item.matchdayLabel.trim()
          : 'Upcoming',
    });
  }

  const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const groundingSources: GroundingSource[] = rawChunks
    .map((c) => c.web)
    .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri))
    .slice(0, 5)
    .map((w) => ({
      uri: w.uri,
      title: w.title || w.uri,
    }));

  const result: LiveFixturesResult = {
    competitionId,
    windowDates,
    fixtures: mapped,
    source: 'live_search',
    syncedAtISO: new Date().toISOString(),
    groundingSources,
  };

  cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: result });
  return result;
}
