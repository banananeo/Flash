// Lightweight widget & live-tracker endpoint (<2KB JSON).
// Purpose: feed Native Android Jetpack Glance Home-Screen Widgets & Live Activities
// (plus PWA shortcuts) using keyless public feeds.
//
// GET /api/widget-scores?sport=auto|football|cricket&limit=4&teams=Arsenal,India&includeF1=1
// GET /api/widget-scores?kind=f1
import { fetchEspnLiveMatches } from './_cricket.js';
import { buildF1WidgetSummary } from './_f1_widget.js';
import { fetchEspnFootballMatches } from './_football.js';
import { applyApiSecurity } from './_security.js';

function normTeam(s) {
  return String(s || '').trim().toLowerCase();
}

function matchesFavTeams(matchObj, favList) {
  if (!favList.length || !matchObj) return false;
  const candidates = [
    normTeam(matchObj.teamAObj?.name),
    normTeam(matchObj.teamAObj?.short),
    normTeam(matchObj.teamBObj?.name),
    normTeam(matchObj.teamBObj?.short),
  ].filter(Boolean);
  return favList.some((fav) =>
    candidates.some((c) => c === fav || (fav.length >= 3 && (c.includes(fav) || fav.includes(c)))),
  );
}

function formatCompactMatch(m, sport) {
  if (!m) return null;
  const isCricket = sport === 'cricket';
  const shortA = String(m.teamA?.short || (isCricket ? 'T1' : 'HOM')).trim();
  const shortB = String(m.teamB?.short || (isCricket ? 'T2' : 'AWY')).trim();
  const scoreA = isCricket
    ? String(m.teamA?.score || '').trim()
    : String(m.teamA?.score ?? (m.status === 'scheduled' ? '' : '0')).trim();
  const scoreB = isCricket
    ? String(m.teamB?.score || '').trim()
    : String(m.teamB?.score ?? (m.status === 'scheduled' ? '' : '0')).trim();

  const minuteOrNote = isCricket
    ? m.status === 'live'
      ? String(m.meta?.need || 'LIVE').slice(0, 44)
      : String(m.meta?.need || m.minute || '').slice(0, 44)
    : String(m.minute || m.kickoffLabel || '').slice(0, 32);

  return {
    id: String(m.id || ''),
    rawId: String(m.rawId || m.id || '').replace(/^(fb|cr)-/, ''),
    sport,
    league: String(m.leagueName || m.league || (isCricket ? 'Cricket' : 'Football')).slice(0, 42),
    leagueSlug: String(m.leagueSlug || ''),
    seriesId: String(m.seriesId || ''),
    teamA: `${shortA} ${scoreA}`.trim(),
    teamB: `${shortB} ${scoreB}`.trim(),
    teamAObj: {
      short: shortA,
      name: String(m.teamA?.name || shortA).slice(0, 32),
      score: scoreA || (m.status === 'scheduled' ? '–' : '0'),
    },
    teamBObj: {
      short: shortB,
      name: String(m.teamB?.name || shortB).slice(0, 32),
      score: scoreB || (m.status === 'scheduled' ? '–' : '0'),
    },
    minute: minuteOrNote,
    status: String(m.status || 'scheduled'),
    deepLink: `/?view=scores&sport=${sport}&match=${encodeURIComponent(m.id)}`,
    nativeDeepLink: `flash://open?view=scores&sport=${sport}&match=${encodeURIComponent(m.id)}`,
  };
}

async function listFootballCompact() {
  try {
    const matches = await fetchEspnFootballMatches();
    return (Array.isArray(matches) ? matches : [])
      .map((m) => formatCompactMatch(m, 'football'))
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function listCricketCompact() {
  try {
    const matches = await fetchEspnLiveMatches();
    return (Array.isArray(matches) ? matches : [])
      .map((m) => formatCompactMatch(m, 'cricket'))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export default async function handler(req, res) {
  if (applyApiSecurity(req, res, { allowCrossOrigin: true })) return;

  const url = new URL(req.url || '/api/widget-scores', 'http://localhost');
  const getParam = (k) => req.query?.[k] ?? url.searchParams.get(k);

  const kind = String(getParam('kind') || '').toLowerCase();
  if (kind === 'f1') {
    const f1 = await buildF1WidgetSummary();
    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=30');
    res.setHeader('Content-Type', 'application/json');
    return res.status(200).json({
      live: Boolean(f1?.isLive),
      source: 'f1',
      f1,
      updatedAt: new Date().toISOString(),
    });
  }

  const rawWant = String(getParam('sport') || 'auto').toLowerCase();
  const want = ['auto', 'football', 'cricket'].includes(rawWant) ? rawWant : 'auto';
  const limit = Math.max(1, Math.min(6, Number(getParam('limit')) || 4));
  const includeF1 = getParam('includeF1') === '1' || getParam('includeF1') === 'true';

  const rawTeams = String(getParam('teams') || '');
  const favTeams = rawTeams
    .split(',')
    .map(normTeam)
    .filter((x) => x.length >= 2)
    .slice(0, 20);

  const [fbList, crList, f1Summary] = await Promise.all([
    want === 'auto' || want === 'football' ? listFootballCompact() : Promise.resolve([]),
    want === 'auto' || want === 'cricket' ? listCricketCompact() : Promise.resolve([]),
    includeF1 ? buildF1WidgetSummary() : Promise.resolve(null),
  ]);

  // Interleave football & cricket fairly, then rank by (followed + live) > live > (followed + scheduled) > scheduled > finished
  const combined = [];
  const maxLen = Math.max(fbList.length, crList.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i < fbList.length) combined.push(fbList[i]);
    if (i < crList.length) combined.push(crList[i]);
  }

  const rankOf = (m) => {
    const fav = matchesFavTeams(m, favTeams);
    if (m.status === 'live' && fav) return 0;
    if (m.status === 'live') return 1;
    if (m.status === 'scheduled' && fav) return 2;
    if (fav) return 3;
    if (m.status === 'scheduled') return 4;
    return 5;
  };

  combined.sort((a, b) => rankOf(a) - rankOf(b));
  const matches = combined.slice(0, limit);
  const pick = matches[0] || null;

  res.setHeader('Cache-Control', 's-maxage=45, stale-while-revalidate=30');
  res.setHeader('Content-Type', 'application/json');
  return res.status(200).json({
    live: Boolean(pick && pick.status === 'live'),
    source: pick ? pick.sport : 'none',
    match: pick,
    matches,
    ...(includeF1 ? { f1: f1Summary } : {}),
    updatedAt: new Date().toISOString(),
  });
}
