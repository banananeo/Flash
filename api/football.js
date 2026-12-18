// Vercel serverless route: GET /api/football?kind=live|detail|standings
// Consolidated single-function football proxy preserving all caching & error behavior.
import {
  fetchEspnFootballDetail,
  fetchEspnFootballMatches,
  fetchEspnFootballStandings,
  sanitizeDateParam,
  sanitizeLeagueParam,
} from './_football.js';
import { applyApiSecurity, sendApiError } from './_security.js';

export default async function handler(req, res) {
  if (applyApiSecurity(req, res)) return;

  const url = new URL(req.url || '/api/football', 'http://localhost');
  const getParam = (k) => req.query?.[k] ?? url.searchParams.get(k);
  const kind = String(getParam('kind') || 'live').trim().toLowerCase();
  const noCache = req.query?.t !== undefined || url.searchParams.has('t');

  if (kind === 'detail') {
    const id = getParam('id') || getParam('fixture') || '';
    const league = getParam('league') || getParam('leagueSlug') || '';
    if (!id) {
      return sendApiError(res, 400, 'Missing ?id= football event id');
    }
    try {
      const detail = await fetchEspnFootballDetail(id, league);
      res.setHeader('Cache-Control', noCache ? 'no-store' : 's-maxage=30, stale-while-revalidate=30');
      res.setHeader('Content-Type', 'application/json');
      return res.status(200).json(detail);
    } catch (e) {
      return sendApiError(
        res,
        e?.status === 400 || e?.status === 404 ? e.status : 502,
        'Match centre unavailable.',
      );
    }
  }

  if (kind === 'standings') {
    try {
      const league =
        sanitizeLeagueParam(getParam('league') || getParam('leagueSlug')) || 'eng.1';
      const data = await fetchEspnFootballStandings(league);
      res.setHeader(
        'Cache-Control',
        noCache ? 'no-store' : 's-maxage=120, stale-while-revalidate=300',
      );
      res.setHeader('Content-Type', 'application/json');
      return res.status(200).json(data);
    } catch (e) {
      const status = e?.status === 400 || e?.status === 404 ? e.status : 502;
      return sendApiError(
        res,
        status,
        status === 400 ? e.message : 'Football standings temporarily unavailable.',
      );
    }
  }

  if (kind === 'live' || kind === 'fixtures') {
    const date = sanitizeDateParam(getParam('date'));
    const up = getParam('upcoming');
    const upcoming = up == null ? !date : up === '1' || up === 'true';

    try {
      const league = sanitizeLeagueParam(getParam('league') || getParam('leagueSlug'));
      const matches = await fetchEspnFootballMatches(date, { upcoming, league });
      res.setHeader('Cache-Control', noCache ? 'no-store' : 's-maxage=30, stale-while-revalidate=30');
      res.setHeader('Content-Type', 'application/json');
      return res.status(200).json({ date: date || 'today', ...(league ? { league } : {}), matches });
    } catch (e) {
      return sendApiError(
        res,
        e?.status === 400 ? 400 : 502,
        e?.status === 400 ? e.message : 'Football scores temporarily unavailable.',
      );
    }
  }

  return sendApiError(res, 400, 'Invalid kind parameter');
}
