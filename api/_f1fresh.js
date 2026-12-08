// Low-latency F1 race results & championship standings aggregator (free, keyless).
// Combines real-time post-session standings/classifications with the FIA/Jolpica archive
// so updated points and race/qualifying results appear immediately after a session finishes,
// while remaining fast and complete even when Jolpica returns 502 / 429.
//
// Leading `_` = helper module, not counted as a separate Vercel serverless function.

const ARCHIVE_BASE = 'https://api.jolpi.ca/ergast/f1/current';
const ESPN_F1_SEASON_URL = (year) =>
  `https://site.api.espn.com/apis/site/v2/sports/racing/f1/scoreboard?dates=${year}0101-${year}1231&limit=100`;
const LIVE_STANDINGS_URL =
  'https://site.web.api.espn.com/apis/v2/sports/racing/f1/standings';
const LIVE_HEADER_URL =
  'https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=racing&league=f1';

const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0',
  Accept: 'application/json',
};

const FIA_GP_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

// Team colours (hex without '#') matching src/lib/f1.js
const TEAM_COLOURS = {
  mercedes: '27F4D2',
  ferrari: 'E8000D'.replace('000D', '002D'),
  mclaren: 'FF8000',
  red_bull: '3671C6',
  williams: '64C4FF',
  aston_martin: '229971',
  alpine: 'FF87BC',
  haas: 'B6BABD',
  audi: 'A6A6A6',
  rb: '6692FF',
  racing_bulls: '6692FF',
  cadillac: 'D4AF37',
};

const CANONICAL_TEAM_NAMES = {
  mercedes: 'Mercedes',
  ferrari: 'Ferrari',
  mclaren: 'McLaren',
  red_bull: 'Red Bull',
  rb: 'Racing Bulls',
  racing_bulls: 'Racing Bulls',
  williams: 'Williams',
  aston_martin: 'Aston Martin',
  alpine: 'Alpine',
  haas: 'Haas',
  audi: 'Audi',
  cadillac: 'Cadillac',
};

// Complete 2026 F1 driver & reserve registry so standings/results always have car numbers,
// 3-letter FIA codes, team names, and team colours even when Jolpica is down (502/429)
// and a driver is not entered in the current weekend's 22-car live header.
const KNOWN_DRIVERS_2026 = [
  { names: ['andrea kimi antonelli', 'kimi antonelli'], last: 'antonelli', acro: 'ANT', num: '12', constructorId: 'mercedes' },
  { names: ['max verstappen'], last: 'verstappen', acro: 'VER', num: '3', constructorId: 'red_bull' },
  { names: ['lewis hamilton'], last: 'hamilton', acro: 'HAM', num: '44', constructorId: 'ferrari' },
  { names: ['george russell'], last: 'russell', acro: 'RUS', num: '63', constructorId: 'mercedes' },
  { names: ['lando norris'], last: 'norris', acro: 'NOR', num: '1', constructorId: 'mclaren' },
  { names: ['charles leclerc'], last: 'leclerc', acro: 'LEC', num: '16', constructorId: 'ferrari' },
  { names: ['oscar piastri'], last: 'piastri', acro: 'PIA', num: '81', constructorId: 'mclaren' },
  { names: ['isack hadjar'], last: 'hadjar', acro: 'HAD', num: '6', constructorId: 'red_bull' },
  { names: ['liam lawson'], last: 'lawson', acro: 'LAW', num: '30', constructorId: 'rb' },
  { names: ['pierre gasly'], last: 'gasly', acro: 'GAS', num: '10', constructorId: 'alpine' },
  { names: ['arvid lindblad'], last: 'lindblad', acro: 'LIN', num: '41', constructorId: 'rb' },
  { names: ['franco colapinto'], last: 'colapinto', acro: 'COL', num: '43', constructorId: 'alpine' },
  { names: ['oliver bearman'], last: 'bearman', acro: 'BEA', num: '87', constructorId: 'haas' },
  { names: ['gabriel bortoleto'], last: 'bortoleto', acro: 'BOR', num: '5', constructorId: 'audi' },
  { names: ['nico hulkenberg'], last: 'hulkenberg', acro: 'HUL', num: '27', constructorId: 'audi' },
  { names: ['carlos sainz', 'carlos sainz jr'], last: 'sainz', acro: 'SAI', num: '55', constructorId: 'williams' },
  { names: ['esteban ocon'], last: 'ocon', acro: 'OCO', num: '31', constructorId: 'haas' },
  { names: ['fernando alonso'], last: 'alonso', acro: 'ALO', num: '14', constructorId: 'aston_martin' },
  { names: ['alexander albon', 'alex albon'], last: 'albon', acro: 'ALB', num: '23', constructorId: 'williams' },
  { names: ['yuki tsunoda'], last: 'tsunoda', acro: 'TSU', num: '22', constructorId: 'rb' },
  { names: ['ryo hirakawa'], last: 'hirakawa', acro: 'HIR', num: '50', constructorId: 'haas' },
  { names: ['lance stroll'], last: 'stroll', acro: 'STR', num: '18', constructorId: 'aston_martin' },
  { names: ['valtteri bottas'], last: 'bottas', acro: 'BOT', num: '77', constructorId: 'cadillac' },
  { names: ['sergio perez'], last: 'perez', acro: 'PER', num: '11', constructorId: 'cadillac' },
  { names: ['rafael camara'], last: 'camara', acro: 'CAM', num: '51', constructorId: 'haas' },
  { names: ['jack doohan'], last: 'doohan', acro: 'DOO', num: '7', constructorId: 'alpine' },
  { names: ['paul aron'], last: 'aron', acro: 'ARO', num: '17', constructorId: 'alpine' },
];

const KNOWN_BY_NAME = new Map();
const KNOWN_BY_LAST = new Map();
const KNOWN_BY_ACRO = new Map();
for (const d of KNOWN_DRIVERS_2026) {
  for (const nm of d.names) KNOWN_BY_NAME.set(nm, d);
  KNOWN_BY_LAST.set(d.last, d);
  KNOWN_BY_ACRO.set(d.acro, d);
}

function normKey(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function lastNameKey(name = '') {
  const parts = normKey(name)
    .split(' ')
    .filter((p) => p && p !== 'jr' && p !== 'sr');
  return parts.length ? parts[parts.length - 1] : '';
}

function makeAcro(rawCode = '', fullName = '', fallbackDriver = null) {
  const cleanCode = normKey(rawCode).replace(/\s+/g, '').toUpperCase();
  if (/^[A-Z]{3}$/.test(cleanCode)) return cleanCode;
  if (fallbackDriver?.acro) return fallbackDriver.acro;
  const lk = lastNameKey(fullName).replace(/\s+/g, '').toUpperCase();
  return lk.slice(0, 3) || '???';
}

function lookupKnownDriver(fullName = '', rawAcro = '') {
  const nf = normKey(fullName);
  const nl = lastNameKey(fullName);
  const ac = normKey(rawAcro).replace(/\s+/g, '').toUpperCase();
  return KNOWN_BY_NAME.get(nf) || KNOWN_BY_ACRO.get(ac) || KNOWN_BY_LAST.get(nl) || null;
}

function canonicalTeamKey(name = '', constructorId = '') {
  const id = normKey(constructorId).replace(/\s+/g, '_');
  if (CANONICAL_TEAM_NAMES[id]) return id === 'racing_bulls' ? 'rb' : id;
  const n = normKey(name);
  if (n.includes('mercedes')) return 'mercedes';
  if (n.includes('ferrari')) return 'ferrari';
  if (n.includes('mclaren')) return 'mclaren';
  if (n.includes('racing bulls') || n === 'rb' || n.includes('rb f1') || n.includes('visa cash')) return 'rb';
  if (n.includes('red bull')) return 'red_bull';
  if (n.includes('williams')) return 'williams';
  if (n.includes('aston')) return 'aston_martin';
  if (n.includes('alpine')) return 'alpine';
  if (n.includes('haas')) return 'haas';
  if (n.includes('audi') || n.includes('sauber') || n.includes('kick')) return 'audi';
  if (n.includes('cadillac') || n.includes('andretti')) return 'cadillac';
  return n;
}

function formatTeamName(constructorId = '', rawName = '') {
  const tk = canonicalTeamKey(rawName, constructorId);
  return CANONICAL_TEAM_NAMES[tk] || String(rawName || '').trim();
}

function colourForTeam(constructorId = '', teamName = '', fallbackHex = '') {
  const tk = canonicalTeamKey(teamName, constructorId);
  if (TEAM_COLOURS[tk]) return TEAM_COLOURS[tk];
  const clean = String(fallbackHex || '').replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean) && clean !== 'FFFFFF') return clean;
  return '666666';
}

async function fetchJsonSafe(url, timeoutMs = 5500) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: FETCH_HEADERS });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const cache = {
  schedule: { ts: 0, data: null },
  espnSeason: {
    ts: 0,
    year: 0,
    events: [],
    winsByDriver: new Map(),
    winsByTeam: new Map(),
    roundsMeta: [],
  },
  liveStandings: { ts: 0, data: null },
  liveHeader: { ts: 0, data: null },
};

const archiveCache = new Map();
const MAX_ARCHIVE_CACHE = 32;
let jolpicaDownUntil = 0;

const roundHeaderCache = new Map();
const MAX_ROUND_HEADER_CACHE = 26;

// In-flight promise coalescing: parallel requests share a single upstream fetch.
const inflight = new Map();

function coalesce(key, fn) {
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = Promise.resolve()
    .then(fn)
    .finally(() => {
      if (inflight.get(key) === p) inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

// Coalesced + circuit-broken Jolpica fetcher so burst requests never trigger 429s or 10s timeouts
async function fetchArchiveJson(subPath, { force = false, ttlMs = 60_000, timeoutMs = 3500 } = {}) {
  const hit = archiveCache.get(subPath);
  if (!force && hit && Date.now() - hit.ts < ttlMs) {
    return hit.data;
  }
  if (!force && Date.now() < jolpicaDownUntil) {
    return hit?.data || null;
  }
  return coalesce(`jolpi:${subPath}:${force ? '1' : '0'}`, async () => {
    const json = await fetchJsonSafe(`${ARCHIVE_BASE}${subPath}`, timeoutMs);
    if (json?.MRData) {
      jolpicaDownUntil = 0;
      if (archiveCache.size >= MAX_ARCHIVE_CACHE && !archiveCache.has(subPath)) {
        const oldest = archiveCache.keys().next().value;
        if (oldest !== undefined) archiveCache.delete(oldest);
      }
      archiveCache.set(subPath, { ts: Date.now(), data: json });
      return json;
    }
    jolpicaDownUntil = Date.now() + 30_000;
    return hit?.data || null;
  });
}

async function getLiveStandings(force = false) {
  if (!force && cache.liveStandings.data && Date.now() - cache.liveStandings.ts < 45 * 1000) {
    return cache.liveStandings.data;
  }
  return coalesce(force ? 'standings-force' : 'standings', async () => {
    const json = await fetchJsonSafe(LIVE_STANDINGS_URL, 6000);
    if (json?.children?.length) {
      cache.liveStandings = { ts: Date.now(), data: json };
    }
    return json || cache.liveStandings.data;
  });
}

async function getLiveHeader(force = false) {
  if (!force && cache.liveHeader.data && Date.now() - cache.liveHeader.ts < 30 * 1000) {
    return cache.liveHeader.data;
  }
  return coalesce(force ? 'header-force' : 'header', async () => {
    const json = await fetchJsonSafe(LIVE_HEADER_URL, 6000);
    if (json?.sports?.length) {
      cache.liveHeader = { ts: Date.now(), data: json };
    }
    return json || cache.liveHeader.data;
  });
}

const SPONSOR_PREFIX_RE =
  /^(?:Formula\s*1\s+)?(?:Qatar Airways|Heineken(?:\s+Silver)?|Aramco|Gulf Air|STC|Crypto\.com|Lenovo|MSC Cruises|Pirelli|Mo[eë]t\s*&\s*Chandon|AWS|Tag Heuer|Singapore Airlines|Etihad Airways|Rolex|Louis Vuitton)\s+/i;

function stripF1TitleSponsor(name = '') {
  return String(name || '').replace(SPONSOR_PREFIX_RE, '').trim();
}

function splitIsoToErgast(isoStr, timeValid = true) {
  if (!isoStr) return null;
  const d = new Date(isoStr);
  if (!Number.isFinite(d.getTime())) return null;
  const iso = d.toISOString();
  const date = iso.slice(0, 10);
  if (timeValid === false) return { date };
  const time = `${iso.slice(11, 19)}Z`;
  return { date, time };
}

async function getEspnSeasonMeta(year = new Date().getUTCFullYear(), force = false) {
  if (
    !force &&
    cache.espnSeason.year === year &&
    cache.espnSeason.events.length &&
    cache.espnSeason.roundsMeta?.length &&
    Date.now() - cache.espnSeason.ts < 30 * 60 * 1000
  ) {
    return cache.espnSeason;
  }
  return coalesce(force ? `espn-season-${year}-force` : `espn-season-${year}`, async () => {
    const json = await fetchJsonSafe(ESPN_F1_SEASON_URL(year), 6500);
    const events = (Array.isArray(json?.events) ? json.events : []).filter(
      (ev) => String(ev?.status?.type?.name || '').toUpperCase() !== 'STATUS_CANCELED',
    );
    if (!events.length) return cache.espnSeason.events.length ? cache.espnSeason : null;

    const winsByDriver = new Map();
    const winsByTeam = new Map();
    const roundsMeta = [];

    events.forEach((ev, idx) => {
      const comps = Array.isArray(ev?.competitions) ? ev.competitions : [];
      const raceComp = comps.find(
        (c) => String(c?.type?.abbreviation || '').toUpperCase() === 'RACE',
      );
      const sprintComp = comps.find((c) => {
        const abbr = String(c?.type?.abbreviation || '').toUpperCase();
        const text = String(c?.type?.text || '').toLowerCase();
        return abbr === 'SR' || abbr === 'SPR' || text === 'sprint';
      });
      const hasSprint = Boolean(
        sprintComp && String(sprintComp?.status?.type?.name || '').toUpperCase() !== 'STATUS_CANCELED',
      );
      const isRaceDone =
        String(raceComp?.status?.type?.state || '').toLowerCase() === 'post' ||
        (String(ev?.status?.type?.name || '').toUpperCase() === 'STATUS_FINAL' &&
          (!raceComp?.date || Date.parse(raceComp.date) <= Date.now()));
      const isSprintDone = Boolean(
        sprintComp && String(sprintComp?.status?.type?.state || '').toLowerCase() === 'post',
      );

      const posByAthleteId = new Map();
      const posByName = new Map();
      const mfgByAthleteId = new Map();

      if (isRaceDone && Array.isArray(raceComp?.competitors)) {
        for (const c of raceComp.competitors) {
          const athId = String(c?.id || c?.athlete?.id || '');
          const order = Number(c?.order);
          const pos = Number.isFinite(order) && order > 0 ? order : null;
          const cName = c?.athlete?.fullName || c?.athlete?.displayName || '';
          const nFull = normKey(cName);
          const nLast = lastNameKey(cName);
          const cMfg = c?.vehicle?.manufacturer || '';
          if (athId && pos != null) posByAthleteId.set(athId, pos);
          if (athId && cMfg) mfgByAthleteId.set(athId, cMfg);
          if (nFull && pos != null) posByName.set(nFull, pos);
          if (nLast && pos != null && !posByName.has(`last:${nLast}`)) {
            posByName.set(`last:${nLast}`, pos);
          }
        }

        const winner = raceComp.competitors.find((c) => c.winner === true || Number(c.order) === 1);
        const rawName = winner?.athlete?.fullName || winner?.athlete?.displayName || '';
        const fullName = normKey(rawName);
        const lastKey = lastNameKey(rawName);
        if (fullName) winsByDriver.set(fullName, (winsByDriver.get(fullName) || 0) + 1);
        if (lastKey) winsByDriver.set(`last:${lastKey}`, (winsByDriver.get(`last:${lastKey}`) || 0) + 1);

        const mfg = winner?.vehicle?.manufacturer || '';
        const known = lookupKnownDriver(rawName, winner?.athlete?.abbreviation || '');
        const tKey = canonicalTeamKey(mfg, known?.constructorId || '');
        if (tKey) winsByTeam.set(tKey, (winsByTeam.get(tKey) || 0) + 1);
      }

      const fullRaceName = cleanSponsorPrefix(ev?.name || 'Grand Prix');
      roundsMeta.push({
        round: idx + 1,
        eventId: String(ev?.id || ''),
        raceName: shortenGpName(fullRaceName),
        fullRaceName,
        locality: ev?.circuit?.address?.city || '',
        hasSprint,
        isRaceDone,
        isSprintDone,
        posByAthleteId,
        posByName,
        mfgByAthleteId,
      });
    });

    cache.espnSeason = { ts: Date.now(), year, events, winsByDriver, winsByTeam, roundsMeta };
    return cache.espnSeason;
  });
}

async function fetchEspnScheduleAsErgast(year = new Date().getUTCFullYear(), force = false) {
  const meta = await getEspnSeasonMeta(year, force);
  const activeEvents = meta?.events || [];
  if (!activeEvents.length) return null;

  const races = activeEvents.map((ev, idx) => {
    const comps = Array.isArray(ev?.competitions) ? ev.competitions : [];
    const byKey = {};
    for (const c of comps) {
      if (String(c?.status?.type?.name || '').toUpperCase() === 'STATUS_CANCELED') continue;
      const abbr = String(c?.type?.abbreviation || '').toUpperCase();
      const text = String(c?.type?.text || '').toLowerCase();
      const dt = splitIsoToErgast(c?.date, c?.timeValid !== false);
      if (!dt) continue;
      if (abbr === 'FP1' || text.includes('practice 1')) byKey.FirstPractice = dt;
      else if (abbr === 'FP2' || text.includes('practice 2')) byKey.SecondPractice = dt;
      else if (abbr === 'FP3' || text.includes('practice 3')) byKey.ThirdPractice = dt;
      else if (abbr === 'SS' || abbr === 'SQ' || text.includes('sprint qual') || text.includes('shootout')) {
        byKey.SprintQualifying = dt;
      } else if (abbr === 'SR' || abbr === 'SPR' || text === 'sprint') {
        byKey.Sprint = dt;
      } else if (abbr === 'QUAL' || text.includes('qual')) {
        byKey.Qualifying = dt;
      } else if (abbr === 'RACE' || text === 'race') {
        byKey.Race = dt;
      }
    }

    const raceDt = byKey.Race || splitIsoToErgast(ev?.endDate || ev?.date, true) || { date: '' };
    const countryRaw = ev?.circuit?.address?.country || '';
    const country = countryRaw === 'United Arab Emirates' ? 'UAE' : countryRaw;

    return {
      season: String(ev?.season?.year || year),
      round: String(idx + 1),
      raceName: cleanSponsorPrefix(ev?.name || 'Grand Prix'),
      Circuit: {
        circuitName: ev?.circuit?.fullName || '',
        Location: {
          locality: ev?.circuit?.address?.city || '',
          country,
        },
      },
      date: raceDt.date,
      ...(raceDt.time ? { time: raceDt.time } : {}),
      ...(byKey.FirstPractice ? { FirstPractice: byKey.FirstPractice } : {}),
      ...(byKey.SecondPractice ? { SecondPractice: byKey.SecondPractice } : {}),
      ...(byKey.ThirdPractice ? { ThirdPractice: byKey.ThirdPractice } : {}),
      ...(byKey.SprintQualifying ? { SprintQualifying: byKey.SprintQualifying } : {}),
      ...(byKey.Sprint ? { Sprint: byKey.Sprint } : {}),
      ...(byKey.Qualifying ? { Qualifying: byKey.Qualifying } : {}),
    };
  });

  return {
    MRData: {
      RaceTable: {
        season: String(year),
        Races: races,
      },
    },
  };
}

export async function fetchFreshSchedule({ force = false } = {}) {
  if (!force && cache.schedule.data && Date.now() - cache.schedule.ts < 6 * 3600 * 1000) {
    return cache.schedule.data;
  }
  return coalesce(force ? 'schedule-force' : 'schedule', async () => {
    let json = await fetchArchiveJson('/', { force, ttlMs: 6 * 3600 * 1000, timeoutMs: 3500 });
    if (!json?.MRData?.RaceTable?.Races?.length) {
      json = await fetchEspnScheduleAsErgast(new Date().getUTCFullYear(), force);
    }
    if (json?.MRData?.RaceTable?.Races?.length) {
      cache.schedule = { ts: Date.now(), data: json };
    }
    return json || cache.schedule.data;
  });
}

function getScheduleRaces(scheduleJson) {
  return scheduleJson?.MRData?.RaceTable?.Races || [];
}

function latestCompletedScheduleRound(scheduleRaces, nowMs = Date.now()) {
  let bestRound = '';
  let bestNum = 0;
  for (const r of scheduleRaces || []) {
    const rMs = Date.parse(`${r.date}T${r.time || '12:00:00Z'}`);
    const rn = Number(r.round) || 0;
    if (Number.isFinite(rMs) && rMs + 90 * 60_000 <= nowMs && rn > bestNum) {
      bestNum = rn;
      bestRound = String(rn);
    }
  }
  return bestRound;
}

function matchScheduleRound(scheduleRaces, liveEvent) {
  if (!Array.isArray(scheduleRaces) || !scheduleRaces.length || !liveEvent) return null;
  const evMs = liveEvent.date ? Date.parse(liveEvent.date) : NaN;
  const evName = normKey(liveEvent.name || '');

  if (Number.isFinite(evMs)) {
    let best = null;
    let bestDiff = Infinity;
    for (const r of scheduleRaces) {
      const rMs = Date.parse(`${r.date}T${r.time || '12:00:00Z'}`);
      if (!Number.isFinite(rMs)) continue;
      const diff = Math.abs(rMs - evMs);
      if (diff < 3.5 * 86400 * 1000 && diff < bestDiff) {
        bestDiff = diff;
        best = r;
      }
    }
    if (best) return best;
  }

  if (evName) {
    for (const r of scheduleRaces) {
      const rn = normKey(r.raceName || '').replace(/\bgrand prix\b/g, '').trim();
      const loc = normKey(r.Circuit?.Location?.locality || '');
      if ((rn && evName.includes(rn)) || (loc && loc.length > 3 && evName.includes(loc))) {
        return r;
      }
    }
  }
  return null;
}

function parseLiveHeaderSummary(headerJson, targetSchedRace = null) {
  const events = headerJson?.sports?.[0]?.leagues?.[0]?.events || [];
  const driverMetaByName = new Map();
  const driverMetaByLast = new Map();
  let raceEvent = null;
  let qualEvent = null;

  const targetMs = targetSchedRace?.date
    ? Date.parse(`${targetSchedRace.date}T${targetSchedRace.time || '12:00:00Z'}`)
    : NaN;

  for (const ev of events) {
    if (Number.isFinite(targetMs) && ev?.date) {
      const evMs = Date.parse(ev.date);
      if (Number.isFinite(evMs) && Math.abs(evMs - targetMs) > 3.8 * 86400_000) {
        continue;
      }
    }

    const abbr = String(ev?.competitionType?.abbreviation || '').toUpperCase();
    const text = String(ev?.competitionType?.text || '').toLowerCase();
    if (abbr === 'RACE' || text === 'race') raceEvent = ev;
    else if (abbr === 'QUAL' || (text.includes('qual') && !text.includes('sprint'))) qualEvent = ev;

    for (const c of ev?.competitors || []) {
      const full = normKey(c.displayName || c.name || '');
      const last = lastNameKey(c.lastName || c.displayName || '');
      const meta = {
        num: String(c?.vehicle?.number || ''),
        team: c?.vehicle?.manufacturer || '',
        teamColor: String(c?.vehicle?.teamColor || '').replace(/^#/, ''),
      };
      if (full && (!driverMetaByName.has(full) || meta.team)) {
        driverMetaByName.set(full, meta);
      }
      if (last && (!driverMetaByLast.has(last) || meta.team)) {
        driverMetaByLast.set(last, meta);
      }
    }
  }

  let raceWinnerName = '';
  let raceWinnerTeam = '';
  if (raceEvent && String(raceEvent.status || '').toLowerCase() === 'post') {
    const winner = (raceEvent.competitors || []).find(
      (c) => Number(c.place) === 1 || Number(c.order) === 1 || c.winner === true,
    );
    if (winner) {
      raceWinnerName = normKey(winner.displayName || winner.name || '');
      raceWinnerTeam = canonicalTeamKey(winner.vehicle?.manufacturer || '');
    }
  }

  return {
    raceEvent,
    qualEvent,
    driverMetaByName,
    driverMetaByLast,
    raceWinnerName,
    raceWinnerTeam,
  };
}

function readStatNumber(stats = [], statName) {
  const st = (stats || []).find(
    (s) => s.name === statName || String(s.abbreviation || '').toUpperCase() === statName,
  );
  if (!st) return 0;
  const val = Number(st.value);
  if (Number.isFinite(val)) return val;
  const parsed = Number(String(st.displayValue || '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function fmtYmdUTC(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

async function fetchEspnRoundSummary(schedRace, { force = false } = {}) {
  if (!schedRace?.date) return null;
  const raceMs = Date.parse(`${schedRace.date}T${schedRace.time || '12:00:00Z'}`);
  if (!Number.isFinite(raceMs)) return null;

  const fp1Date = schedRace?.FirstPractice?.date;
  const startMs = fp1Date ? Date.parse(`${fp1Date}T00:00:00Z`) - 12 * 3600_000 : raceMs - 3.5 * 86400_000;
  const endMs = raceMs + 36 * 3600_000;
  const rangeKey = `R${schedRace.round || ''}:${fmtYmdUTC(startMs)}-${fmtYmdUTC(endMs)}`;

  const isRecent = Math.abs(Date.now() - raceMs) < 4 * 86400_000;
  const ttl = isRecent ? 45 * 1000 : 30 * 60 * 1000;
  const hit = roundHeaderCache.get(rangeKey);
  if (!force && hit && Date.now() - hit.ts < ttl) {
    return hit.summary;
  }

  return coalesce(force ? `hdr-${rangeKey}-force` : `hdr-${rangeKey}`, async () => {
    const json = await fetchJsonSafe(`${LIVE_HEADER_URL}&dates=${fmtYmdUTC(startMs)}-${fmtYmdUTC(endMs)}`, 6000);
    if (!json?.sports?.length) return hit?.summary || null;
    const summary = parseLiveHeaderSummary(json, schedRace);
    if (roundHeaderCache.size >= MAX_ROUND_HEADER_CACHE && !roundHeaderCache.has(rangeKey)) {
      const oldest = roundHeaderCache.keys().next().value;
      if (oldest !== undefined) roundHeaderCache.delete(oldest);
    }
    roundHeaderCache.set(rangeKey, { ts: Date.now(), summary });
    return summary;
  });
}

function cleanSponsorPrefix(gpName = '') {
  const stripped = stripF1TitleSponsor(gpName);
  const m = stripped.match(
    /([A-ZÀ-ÿ][\wÀ-ÿ'-]*(?:\s+[A-ZÀ-ÿ][\wÀ-ÿ'-]*){0,2}\s+Grand Prix(?:\s+in\s+[A-Z][\w\s]+)?|Grand Prix of\s+[A-Z][a-zA-Z\s]+)/,
  );
  return m ? m[1].trim() : stripped;
}

function shortenGpName(gpName = '') {
  const clean = cleanSponsorPrefix(gpName).replace(/\s+in\s+[A-Z][\w\s-]+$/i, '').trim();
  const ofMatch = clean.match(/^Grand Prix of\s+(.+)$/i);
  if (ofMatch) return `${ofMatch[1].trim()} GP`;
  return clean.replace(/\s+Grand Prix$/i, ' GP');
}

function buildSeasonBreakdowns(liveJson, espnSeason, { teamHints = new Map(), hdr = null } = {}) {
  const driverRacesByAcro = new Map();
  const driverRacesByName = new Map();
  const teamRacesByKey = new Map();

  const roundsMeta = espnSeason?.roundsMeta || [];
  if (!liveJson?.children?.length || !roundsMeta.length) {
    return { driverRacesByAcro, driverRacesByName, teamRacesByKey };
  }

  const dChild =
    (liveJson.children || []).find((c) => String(c?.name || '').toLowerCase().includes('driver')) ||
    liveJson.children[0];
  const cChild =
    (liveJson.children || []).find((c) =>
      String(c?.name || '').toLowerCase().includes('constructor'),
    ) || liveJson.children[1];

  const dEntries = dChild?.standings?.entries || [];
  const cEntries = cChild?.standings?.entries || [];

  const espnTeamPtsByKey = new Map();
  for (const ce of cEntries) {
    const rawTeam = ce?.team?.displayName || ce?.team?.name || '';
    const tKey = canonicalTeamKey(rawTeam);
    if (!tKey) continue;
    if (!teamRacesByKey.has(tKey)) teamRacesByKey.set(tKey, []);
    const byEv = new Map();
    for (const s of ce?.stats || []) {
      if (s?.id) {
        const val = Number(s.value);
        byEv.set(String(s.id), Number.isFinite(val) ? val : 0);
      }
    }
    espnTeamPtsByKey.set(tKey, byEv);
  }

  const driverInfos = dEntries.map((de) => {
    const ath = de?.athlete || {};
    const athId = String(ath.id || '');
    const rawName = ath.displayName || ath.name || 'Unknown';
    const nFull = normKey(rawName);
    const nLast = lastNameKey(rawName);
    const known = lookupKnownDriver(rawName, ath.abbreviation);
    const acro = makeAcro(ath.abbreviation, rawName, known);
    const hdrMeta = hdr?.driverMetaByName?.get(nFull) || hdr?.driverMetaByLast?.get(nLast) || null;
    const defaultTeamKey =
      (known?.constructorId ? canonicalTeamKey('', known.constructorId) : '') ||
      teamHints.get(acro) ||
      teamHints.get(nFull) ||
      teamHints.get(`last:${nLast}`) ||
      (hdrMeta?.team ? canonicalTeamKey(hdrMeta.team) : '');

    if (defaultTeamKey && !teamRacesByKey.has(defaultTeamKey)) {
      teamRacesByKey.set(defaultTeamKey, []);
    }

    const statByEventId = new Map();
    for (const s of de?.stats || []) {
      if (s?.id) statByEventId.set(String(s.id), s);
    }

    return {
      athId,
      name: rawName,
      nFull,
      nLast,
      acro,
      defaultTeamKey,
      statByEventId,
      races: [],
    };
  });

  for (const rm of roundsMeta) {
    if (!rm.isRaceDone && !rm.isSprintDone) continue;
    const evId = rm.eventId;
    if (!evId) continue;

    const byTeam = new Map();
    for (const tKey of teamRacesByKey.keys()) byTeam.set(tKey, []);

    let roundCode = '';
    let anyPlayed = false;

    for (const di of driverInfos) {
      const st = di.statByEventId.get(evId);
      if (!st || st.played !== true) continue;
      anyPlayed = true;

      const code = String(st.abbreviation || st.name || '').toUpperCase();
      if (!roundCode && code) roundCode = code;

      const rawVal = Number(st.value);
      const pts = Number.isFinite(rawVal)
        ? rawVal
        : Number(String(st.displayValue || '').trim()) || 0;

      const pos =
        (di.athId && rm.posByAthleteId.get(di.athId)) ||
        rm.posByName.get(di.nFull) ||
        rm.posByName.get(`last:${di.nLast}`) ||
        null;

      di.races.push({
        round: rm.round,
        code,
        raceName: rm.raceName,
        hasSprint: rm.hasSprint,
        pos,
        points: pts,
      });

      const roundMfgKey = di.athId && rm.mfgByAthleteId.has(di.athId)
        ? canonicalTeamKey(rm.mfgByAthleteId.get(di.athId))
        : '';
      const tKey = di.defaultTeamKey || roundMfgKey;
      if (tKey) {
        if (!byTeam.has(tKey)) {
          byTeam.set(tKey, []);
          teamRacesByKey.set(tKey, []);
        }
        byTeam.get(tKey).push({
          athId: di.athId,
          acro: di.acro,
          pos,
          points: pts,
          roundMfgKey,
        });
      }
    }

    if (!anyPlayed) continue;

    // Rebalance mid-season temporary seat swaps (e.g. 3 drivers under primary team vs 1 under partner team)
    const overTeams = [...byTeam.entries()].filter(([, list]) => list.length > 2);
    const underTeams = [...byTeam.entries()].filter(([, list]) => list.length < 2);
    for (const [, oList] of overTeams) {
      for (const [uKey, uList] of underTeams) {
        if (uList.length >= 2 || oList.length <= 2) continue;
        const targetUPts = espnTeamPtsByKey.get(uKey)?.get(evId);
        const curUPts = uList.reduce((sum, x) => sum + x.points, 0);
        let pickIdx = oList.findIndex(
          (d) => d.roundMfgKey === uKey && (targetUPts == null || curUPts + d.points === targetUPts),
        );
        if (pickIdx === -1 && targetUPts != null) {
          pickIdx = oList.findIndex((d) => curUPts + d.points === targetUPts);
        }
        if (pickIdx === -1) {
          pickIdx = oList.findIndex((d) => d.roundMfgKey === uKey);
        }
        if (pickIdx === -1) pickIdx = 0;
        const [moved] = oList.splice(pickIdx, 1);
        uList.push(moved);
      }
    }

    for (const [tKey, list] of byTeam.entries()) {
      list.sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99) || b.points - a.points);
      const combinedPts = list.reduce((sum, x) => sum + x.points, 0);
      teamRacesByKey.get(tKey)?.push({
        round: rm.round,
        code: roundCode,
        raceName: rm.raceName,
        hasSprint: rm.hasSprint,
        points: combinedPts,
        drivers: list.map((d) => ({
          acro: d.acro,
          pos: d.pos,
          points: d.points,
        })),
      });
    }
  }

  for (const di of driverInfos) {
    if (di.acro) driverRacesByAcro.set(di.acro, di.races);
    if (di.nFull) driverRacesByName.set(di.nFull, di.races);
    if (di.nLast && !driverRacesByName.has(`last:${di.nLast}`)) {
      driverRacesByName.set(`last:${di.nLast}`, di.races);
    }
  }

  return { driverRacesByAcro, driverRacesByName, teamRacesByKey };
}

// ==================== 1. DRIVER STANDINGS ====================
export async function fetchFreshDriverStandings({ force = false } = {}) {
  const [liveStRes, archiveRes, liveHdrRes, schedRes, espnSeasonRes] = await Promise.allSettled([
    getLiveStandings(force),
    fetchArchiveJson('/driverstandings/', { force, ttlMs: 45_000 }),
    getLiveHeader(force),
    fetchFreshSchedule({ force: false }),
    getEspnSeasonMeta(new Date().getUTCFullYear(), false),
  ]);

  const liveJson = liveStRes.status === 'fulfilled' ? liveStRes.value : null;
  const archiveJson = archiveRes.status === 'fulfilled' ? archiveRes.value : null;
  const hdrJson = liveHdrRes.status === 'fulfilled' ? liveHdrRes.value : null;
  const schedJson = schedRes.status === 'fulfilled' ? schedRes.value : null;
  const espnSeason = espnSeasonRes.status === 'fulfilled' ? espnSeasonRes.value : null;

  const schedRaces = getScheduleRaces(schedJson);
  const hdr = parseLiveHeaderSummary(hdrJson);

  const jLists = archiveJson?.MRData?.StandingsTable?.StandingsLists || [];
  const jFirst = jLists[0] || {};
  const jSeason = String(archiveJson?.MRData?.StandingsTable?.season || '');
  const jRound = String(jFirst.round || archiveJson?.MRData?.StandingsTable?.round || '');
  const jRows = (jFirst.DriverStandings || []).map((s) => {
    const d = s?.Driver || {};
    const cs = Array.isArray(s?.Constructors) ? s.Constructors : [];
    const c = cs[0] || {};
    const name = `${d.givenName || ''} ${d.familyName || ''}`.trim() || 'Unknown';
    const hMatch = hdr.driverMetaByName.get(normKey(name)) || hdr.driverMetaByLast.get(lastNameKey(name));
    const known = lookupKnownDriver(name, d.code);
    const effectiveConstructorId = hMatch?.team
      ? ''
      : (cs.length > 1 && known?.constructorId) || c.constructorId || known?.constructorId || '';
    const team = formatTeamName(effectiveConstructorId, hMatch?.team || c.name || '');
    return {
      pos: Number(s?.position) || 99,
      num: String(hMatch?.num || d.permanentNumber || known?.num || ''),
      name,
      acro: makeAcro(d.code, name, known),
      team,
      constructorId: canonicalTeamKey(team, effectiveConstructorId),
      colour: colourForTeam(effectiveConstructorId, team, hMatch?.teamColor),
      points: Number(s?.points) || 0,
      wins: Number(s?.wins) || 0,
      gap: 0,
    };
  });
  jRows.sort((a, b) => a.pos - b.pos);

  const jByAcro = new Map();
  const jByName = new Map();
  const jByLast = new Map();
  for (const r of jRows) {
    if (r.acro) jByAcro.set(r.acro, r);
    jByName.set(normKey(r.name), r);
    jByLast.set(lastNameKey(r.name), r);
  }

  const dChild =
    (liveJson?.children || []).find((c) => String(c?.name || '').toLowerCase().includes('driver')) ||
    liveJson?.children?.[0];
  const liveEntries = dChild?.standings?.entries || [];

  const liveRows = liveEntries.map((entry, idx) => {
    const ath = entry?.athlete || {};
    const stats = entry?.stats || [];
    const name = ath.displayName || ath.name || 'Unknown';
    const known = lookupKnownDriver(name, ath.abbreviation);
    const acro = makeAcro(ath.abbreviation, name, known);
    const pts = readStatNumber(stats, 'championshipPts') || readStatNumber(stats, 'points');
    const rank = readStatNumber(stats, 'rank') || idx + 1;

    const nFull = normKey(name);
    const nLast = lastNameKey(name);
    const jMatch = jByAcro.get(acro) || jByName.get(nFull) || jByLast.get(nLast) || null;
    const hMatch = hdr.driverMetaByName.get(nFull) || hdr.driverMetaByLast.get(nLast) || null;

    const constructorId = jMatch?.constructorId || known?.constructorId || '';
    const rawTeam = hMatch?.team || jMatch?.team || '';
    const team = formatTeamName(constructorId, rawTeam);
    const num = hMatch?.num || jMatch?.num || known?.num || '';
    const colour = colourForTeam(constructorId, team, hMatch?.teamColor);

    const wonLatest =
      Boolean(hdr.raceWinnerName) &&
      (hdr.raceWinnerName === nFull || lastNameKey(hdr.raceWinnerName) === nLast) &&
      pts > (jMatch?.points ?? -1);
    const espnWins =
      espnSeason?.winsByDriver?.get(nFull) ??
      espnSeason?.winsByDriver?.get(`last:${nLast}`) ??
      0;
    const wins = jMatch ? (jMatch.wins || 0) + (wonLatest ? 1 : 0) : espnWins;

    return {
      pos: rank,
      num,
      name: jMatch?.name || name,
      acro,
      team,
      colour,
      points: pts,
      wins,
      gap: 0,
    };
  });
  liveRows.sort((a, b) => a.pos - b.pos || b.points - a.points);

  const sumTop = (rows) => rows.slice(0, 10).reduce((acc, r) => acc + (Number(r.points) || 0), 0);
  const useLive = liveRows.length > 0 && (sumTop(liveRows) > sumTop(jRows) || !jRows.length);

  const liveRaceDone = String(hdr.raceEvent?.status || '').toLowerCase() === 'post';
  const matchedRace = liveRaceDone ? matchScheduleRound(schedRaces, hdr.raceEvent) : null;
  const fallbackRound = latestCompletedScheduleRound(schedRaces);
  const resolvedRound = String(
    useLive
      ? matchedRace?.round || jRound || fallbackRound || ''
      : jRound || matchedRace?.round || fallbackRound || '',
  );
  const resolvedSeason = String(
    jSeason || schedJson?.MRData?.RaceTable?.season || new Date().getUTCFullYear(),
  );

  const teamHints = new Map();
  for (const r of [...jRows, ...liveRows]) {
    const tk = canonicalTeamKey(r.team, r.constructorId || '');
    if (!tk) continue;
    if (r.acro) teamHints.set(r.acro, tk);
    if (r.name) {
      teamHints.set(normKey(r.name), tk);
      teamHints.set(`last:${lastNameKey(r.name)}`, tk);
    }
  }
  const breakdowns = buildSeasonBreakdowns(liveJson, espnSeason, { teamHints, hdr });

  const finalRows = (useLive ? liveRows : jRows).map((r, i) => {
    const races =
      breakdowns.driverRacesByAcro.get(r.acro) ||
      breakdowns.driverRacesByName.get(normKey(r.name)) ||
      breakdowns.driverRacesByName.get(`last:${lastNameKey(r.name)}`) ||
      [];
    return {
      pos: i + 1,
      num: r.num,
      name: r.name,
      acro: r.acro,
      team: r.team,
      colour: r.colour,
      points: r.points,
      wins: r.wins,
      gap: 0,
      races,
    };
  });

  const leaderPts = finalRows.length ? finalRows[0].points : 0;
  for (const r of finalRows) r.gap = leaderPts - r.points;

  return {
    normalized: true,
    season: resolvedSeason,
    round: resolvedRound,
    rows: finalRows,
  };
}

// ==================== 2. CONSTRUCTOR STANDINGS ====================
export async function fetchFreshConstructorStandings({ force = false } = {}) {
  const [liveStRes, archiveRes, liveHdrRes, schedRes, espnSeasonRes] = await Promise.allSettled([
    getLiveStandings(force),
    fetchArchiveJson('/constructorstandings/', { force, ttlMs: 45_000 }),
    getLiveHeader(force),
    fetchFreshSchedule({ force: false }),
    getEspnSeasonMeta(new Date().getUTCFullYear(), false),
  ]);

  const liveJson = liveStRes.status === 'fulfilled' ? liveStRes.value : null;
  const archiveJson = archiveRes.status === 'fulfilled' ? archiveRes.value : null;
  const hdrJson = liveHdrRes.status === 'fulfilled' ? liveHdrRes.value : null;
  const schedJson = schedRes.status === 'fulfilled' ? schedRes.value : null;
  const espnSeason = espnSeasonRes.status === 'fulfilled' ? espnSeasonRes.value : null;

  const schedRaces = getScheduleRaces(schedJson);
  const hdr = parseLiveHeaderSummary(hdrJson);

  const jLists = archiveJson?.MRData?.StandingsTable?.StandingsLists || [];
  const jFirst = jLists[0] || {};
  const jSeason = String(archiveJson?.MRData?.StandingsTable?.season || '');
  const jRound = String(jFirst.round || archiveJson?.MRData?.StandingsTable?.round || '');
  const jRows = (jFirst.ConstructorStandings || []).map((s) => {
    const c = s?.Constructor || {};
    const team = formatTeamName(c.constructorId, c.name || 'Unknown');
    return {
      pos: Number(s?.position) || 99,
      team,
      constructorId: c.constructorId || '',
      colour: colourForTeam(c.constructorId, team),
      points: Number(s?.points) || 0,
      wins: Number(s?.wins) || 0,
      gap: 0,
    };
  });
  jRows.sort((a, b) => a.pos - b.pos);

  const jByTeamKey = new Map();
  for (const r of jRows) jByTeamKey.set(canonicalTeamKey(r.team, r.constructorId), r);

  const cChild =
    (liveJson?.children || []).find((c) =>
      String(c?.name || '').toLowerCase().includes('constructor'),
    ) || liveJson?.children?.[1];
  const liveEntries = cChild?.standings?.entries || [];

  const liveRows = liveEntries.map((entry, idx) => {
    const tm = entry?.team || {};
    const stats = entry?.stats || [];
    const rawTeam = tm.displayName || tm.name || 'Unknown';
    const tKey = canonicalTeamKey(rawTeam);
    const team = formatTeamName(tKey, rawTeam);
    const pts = readStatNumber(stats, 'points') || readStatNumber(stats, 'championshipPts');
    const rank = readStatNumber(stats, 'rank') || idx + 1;

    const jMatch = jByTeamKey.get(tKey) || null;
    const colour = colourForTeam(jMatch?.constructorId || tKey, team, tm.color);
    const wonLatest =
      Boolean(hdr.raceWinnerTeam) &&
      hdr.raceWinnerTeam === tKey &&
      pts > (jMatch?.points ?? -1);
    const wins = jMatch
      ? (jMatch.wins || 0) + (wonLatest ? 1 : 0)
      : espnSeason?.winsByTeam?.get(tKey) || 0;

    return {
      pos: rank,
      team,
      colour,
      points: pts,
      wins,
      gap: 0,
    };
  });
  liveRows.sort((a, b) => a.pos - b.pos || b.points - a.points);

  const sumAll = (rows) => rows.reduce((acc, r) => acc + (Number(r.points) || 0), 0);
  const useLive = liveRows.length > 0 && (sumAll(liveRows) > sumAll(jRows) || !jRows.length);

  const liveRaceDone = String(hdr.raceEvent?.status || '').toLowerCase() === 'post';
  const matchedRace = liveRaceDone ? matchScheduleRound(schedRaces, hdr.raceEvent) : null;
  const fallbackRound = latestCompletedScheduleRound(schedRaces);
  const resolvedRound = String(
    useLive
      ? matchedRace?.round || jRound || fallbackRound || ''
      : jRound || matchedRace?.round || fallbackRound || '',
  );
  const resolvedSeason = String(
    jSeason || schedJson?.MRData?.RaceTable?.season || new Date().getUTCFullYear(),
  );

  const breakdowns = buildSeasonBreakdowns(liveJson, espnSeason, { hdr });

  const finalRows = (useLive ? liveRows : jRows).map((r, i) => {
    const tKey = canonicalTeamKey(r.team, r.constructorId || '');
    return {
      pos: i + 1,
      team: r.team,
      colour: r.colour,
      points: r.points,
      wins: r.wins,
      gap: 0,
      races: breakdowns.teamRacesByKey.get(tKey) || [],
    };
  });

  const leaderPts = finalRows.length ? finalRows[0].points : 0;
  for (const r of finalRows) r.gap = leaderPts - r.points;

  return {
    normalized: true,
    season: resolvedSeason,
    round: resolvedRound,
    rows: finalRows,
  };
}

// ==================== 3. RACE RESULTS ====================
function normalizeArchiveRace(json) {
  const table = json?.MRData?.RaceTable || {};
  const race = (table.Races || [])[0] || {};
  const rawResults = Array.isArray(race.Results) ? race.Results : [];
  const winnerLaps = rawResults.reduce((mx, r) => Math.max(mx, Number(r?.laps) || 0), 0);

  const rows = rawResults.map((r) => {
    const d = r?.Driver || {};
    const c = r?.Constructor || {};
    const name = `${d.givenName || ''} ${d.familyName || ''}`.trim() || 'Unknown';
    const known = lookupKnownDriver(name, d.code);
    const constructorId = c.constructorId || known?.constructorId || '';
    const team = formatTeamName(constructorId, c.name || '');

    const rawPosText = String(r?.positionText || '').trim().toUpperCase();
    const numericPos = Number(r?.position);
    const isClassified = /^\d+$/.test(rawPosText) && Number.isFinite(numericPos) && numericPos > 0;
    const laps = Number(r?.laps) || 0;
    const status = String(r?.status || '');

    let time = String(r?.Time?.time || '');
    if (isClassified && numericPos > 1 && winnerLaps > 0 && laps > 0 && laps < winnerLaps) {
      const diffLaps = winnerLaps - laps;
      const lapLabel = `+${diffLaps} ${diffLaps === 1 ? 'Lap' : 'Laps'}`;
      if (/lapped|^\+\d+\s*lap/i.test(status) || !time || /^\+\d/.test(time)) {
        time = lapLabel;
      }
    }

    return {
      num: String(d.permanentNumber || r?.number || known?.num || ''),
      name,
      acro: makeAcro(d.code, name, known),
      team,
      colour: colourForTeam(constructorId, team),
      pos: isClassified ? numericPos : null,
      posText: rawPosText || (isClassified ? String(numericPos) : 'R'),
      points: Number(r?.points) || 0,
      grid: r?.grid != null && r.grid !== '' ? Number(r.grid) : null,
      laps,
      status,
      time: isClassified ? time : '',
      fastest: String(r?.FastestLap?.Time?.time || ''),
      fastestLap: r?.FastestLap?.lap != null ? Number(r.FastestLap.lap) : null,
    };
  });

  rows.sort((a, b) => {
    if (a.pos != null && b.pos != null) return a.pos - b.pos;
    if (a.pos != null) return -1;
    if (b.pos != null) return 1;
    return b.laps - a.laps;
  });

  return {
    normalized: true,
    season: String(table.season || race.season || ''),
    round: String(table.round || race.round || ''),
    raceName: race.raceName || '',
    circuit: race.Circuit?.circuitName || '',
    dateUTC: race.date ? `${race.date}T${race.time || '00:00:00Z'}` : '',
    rows,
  };
}

function normalizeLiveRaceEvent(liveEv, matchedSched, seasonFallback) {
  const competitors = Array.isArray(liveEv?.competitors) ? liveEv.competitors : [];
  const liveState = String(liveEv?.status || '').toLowerCase();
  const winnerLaps = competitors.reduce(
    (mx, c) => Math.max(mx, Number(c?.laps) || Number(c?.status?.period) || 0),
    0,
  );
  const maxRawScore = competitors.reduce((mx, c) => Math.max(mx, Number(c?.score) || 0), 0);
  const hasSprint = Boolean(
    matchedSched?.Sprint || matchedSched?.SprintQualifying || maxRawScore > 25,
  );

  const rows = competitors.map((c, idx) => {
    const place = Number(c?.place) || Number(c?.order) || idx + 1;
    const laps = Number(c?.laps) || Number(c?.status?.period) || 0;
    const statusText = String(c?.status?.displayValue || c?.status?.type?.description || '');
    const statusName = String(c?.status?.type?.name || '').toUpperCase();

    const isDsq = statusName.includes('DSQ') || /disqualified/i.test(statusText);
    const isDns =
      statusName.includes('DNS') ||
      statusName.includes('WD') ||
      /did not start|withdrawn/i.test(statusText) ||
      ((statusName.includes('RETIRED') || /retired/i.test(statusText)) && laps === 0 && winnerLaps > 0);
    const isRawRetired =
      isDsq ||
      isDns ||
      statusName.includes('RETIRED') ||
      statusName.includes('DNF') ||
      /retired|dnf/i.test(statusText);

    // FIA 90% race distance rule: drivers completing >=90% of winner laps (e.g. 49/50) are classified
    const classifiedDespiteRetirement =
      isRawRetired && !isDsq && !isDns && winnerLaps >= 10 && laps >= Math.floor(winnerLaps * 0.9);
    const isUnclassified = isRawRetired && !classifiedDespiteRetirement;

    const fullName = c?.displayName || c?.name || 'Driver';
    const known = lookupKnownDriver(fullName, '');
    const rawTeam = c?.vehicle?.manufacturer || '';
    const constructorId = known?.constructorId || '';
    const team = formatTeamName(constructorId, rawTeam);

    const rawBehind = String(c?.behindTime || '').trim();
    const formattedBehind =
      rawBehind && /^[+-]?\d/.test(rawBehind) && !/[a-z]/i.test(rawBehind)
        ? rawBehind.replace(/s$/i, '')
        : rawBehind;
    const behindLapsNum =
      Number(c?.behindLaps) || (winnerLaps > 0 && laps > 0 && laps < winnerLaps ? winnerLaps - laps : 0);
    const lappedDisplay =
      behindLapsNum > 0 ? `+${behindLapsNum} ${behindLapsNum === 1 ? 'Lap' : 'Laps'}` : '';

    let timeDisplay = '';
    if (!isUnclassified) {
      if (classifiedDespiteRetirement) {
        timeDisplay = '';
      } else if (place === 1) {
        timeDisplay = c?.time || 'Finished';
      } else if (behindLapsNum > 0 && !formattedBehind) {
        timeDisplay = lappedDisplay;
      } else {
        timeDisplay = formattedBehind || lappedDisplay || c?.time || '';
      }
    }

    const rawScore = Number(c?.score) || 0;
    let points = 0;
    if (!isUnclassified && !isDsq && place >= 1 && place <= 10) {
      if (liveState === 'post') {
        points = !hasSprint && maxRawScore > 0 && maxRawScore <= 25 ? rawScore : FIA_GP_POINTS[place - 1];
      } else {
        points = 0;
      }
    }

    const posText = !isUnclassified
      ? String(place)
      : isDsq
        ? 'D'
        : isDns
          ? 'W'
          : 'R';

    const displayStatus = isDsq
      ? 'Disqualified'
      : isDns
        ? 'Did not start'
        : isRawRetired
          ? 'Retired'
          : statusText === 'Classified'
            ? 'Finished'
            : statusText || 'Finished';

    return {
      num: String(c?.vehicle?.number || known?.num || ''),
      name: fullName,
      acro: makeAcro('', fullName, known),
      team,
      colour: colourForTeam(constructorId, team, c?.vehicle?.teamColor),
      pos: isUnclassified ? null : place,
      posText,
      points,
      grid: c?.startOrder != null && Number(c.startOrder) > 0 ? Number(c.startOrder) : null,
      laps,
      status: displayStatus,
      time: timeDisplay,
      fastest: '',
      fastestLap: null,
    };
  });

  rows.sort((a, b) => {
    if (a.pos != null && b.pos != null) return a.pos - b.pos;
    if (a.pos != null) return -1;
    if (b.pos != null) return 1;
    return b.laps - a.laps;
  });

  return {
    normalized: true,
    season: String(matchedSched?.season || seasonFallback || new Date().getUTCFullYear()),
    round: String(matchedSched?.round || ''),
    raceName: matchedSched?.raceName || cleanSponsorPrefix(liveEv?.name || ''),
    circuit: matchedSched?.Circuit?.circuitName || liveEv?.location || '',
    rows,
  };
}

export async function fetchFreshRaceResults(round = 'last', { force = false } = {}) {
  const r = String(round || 'last');
  const archiveTtl = r === 'last' ? 45_000 : 10 * 60_000;
  const [archiveRes, liveHdrRes, schedRes] = await Promise.allSettled([
    fetchArchiveJson(`/${r}/results/`, { force, ttlMs: archiveTtl }),
    getLiveHeader(force),
    fetchFreshSchedule({ force: false }),
  ]);

  const archiveJson = archiveRes.status === 'fulfilled' ? archiveRes.value : null;
  const hdrJson = liveHdrRes.status === 'fulfilled' ? liveHdrRes.value : null;
  const schedJson = schedRes.status === 'fulfilled' ? schedRes.value : null;

  const schedRaces = getScheduleRaces(schedJson);
  const seasonFallback = schedJson?.MRData?.RaceTable?.season || '';
  const jNorm = normalizeArchiveRace(archiveJson);

  const hdr = parseLiveHeaderSummary(hdrJson);
  const liveRace = hdr.raceEvent;
  const liveState = String(liveRace?.status || '').toLowerCase();
  const liveHasData = Boolean(liveRace?.competitors?.length) && (liveState === 'post' || liveState === 'in');
  const matchedSched = liveHasData ? matchScheduleRound(schedRaces, liveRace) : null;
  const liveRoundNum = Number(matchedSched?.round || 0);
  const jRoundNum = Number(jNorm.round || 0);

  if (liveHasData) {
    if (r === 'last') {
      const liveDateMs = liveRace?.date ? Date.parse(liveRace.date) : 0;
      const jDateMs = jNorm.dateUTC ? Date.parse(jNorm.dateUTC) : 0;
      const isNewer =
        !jNorm.rows.length ||
        (liveRoundNum > 0 && liveRoundNum > jRoundNum) ||
        (liveDateMs > 0 && liveDateMs - jDateMs > 12 * 3600 * 1000);
      if (isNewer) {
        return normalizeLiveRaceEvent(liveRace, matchedSched, seasonFallback);
      }
    } else if (String(r) === String(liveRoundNum) && !jNorm.rows.length) {
      return normalizeLiveRaceEvent(liveRace, matchedSched, seasonFallback);
    }
  }

  // Multi-round ESPN fallback when Jolpica archive is unavailable (e.g. 502) or lagging
  if (!jNorm.rows.length && schedRaces.length) {
    const nowMs = Date.now();
    const candidates =
      r === 'last'
        ? [...schedRaces]
            .filter((sr) => {
              const ms = Date.parse(`${sr.date}T${sr.time || '12:00:00Z'}`);
              return Number.isFinite(ms) && ms <= nowMs;
            })
            .sort((a, b) => Number(b.round) - Number(a.round))
            .slice(0, 2)
        : schedRaces.filter((sr) => String(sr.round) === String(r));

    for (const cand of candidates) {
      const roundHdr = await fetchEspnRoundSummary(cand, { force });
      const ev = roundHdr?.raceEvent;
      const st = String(ev?.status || '').toLowerCase();
      if (ev?.competitors?.length && (st === 'post' || st === 'in')) {
        return normalizeLiveRaceEvent(ev, cand, seasonFallback);
      }
    }

    if (r !== 'last' && candidates[0]) {
      const cand = candidates[0];
      return {
        normalized: true,
        season: String(cand.season || seasonFallback || new Date().getUTCFullYear()),
        round: String(cand.round || r),
        raceName: cand.raceName || '',
        circuit: cand.Circuit?.circuitName || '',
        rows: [],
      };
    }
  }

  return {
    normalized: true,
    season: jNorm.season,
    round: jNorm.round,
    raceName: jNorm.raceName,
    circuit: jNorm.circuit,
    rows: jNorm.rows,
  };
}

// ==================== 4. QUALIFYING RESULTS ====================
function normalizeArchiveQuali(json) {
  const table = json?.MRData?.RaceTable || {};
  const race = (table.Races || [])[0] || {};
  const rows = (race.QualifyingResults || []).map((r) => {
    const d = r?.Driver || {};
    const c = r?.Constructor || {};
    const name = `${d.givenName || ''} ${d.familyName || ''}`.trim() || 'Unknown';
    const known = lookupKnownDriver(name, d.code);
    const constructorId = c.constructorId || known?.constructorId || '';
    const team = formatTeamName(constructorId, c.name || '');
    return {
      pos: Number(r?.position) || 99,
      num: String(d.permanentNumber || r?.number || known?.num || ''),
      name,
      acro: makeAcro(d.code, name, known),
      team,
      colour: colourForTeam(constructorId, team),
      q1: String(r?.Q1 || ''),
      q2: String(r?.Q2 || ''),
      q3: String(r?.Q3 || ''),
      best: String(r?.Q3 || r?.Q2 || r?.Q1 || ''),
    };
  });
  rows.sort((a, b) => a.pos - b.pos);

  return {
    normalized: true,
    season: String(table.season || race.season || ''),
    round: String(table.round || race.round || ''),
    raceName: race.raceName || '',
    circuit: race.Circuit?.circuitName || '',
    dateUTC: race.date ? `${race.date}T${race.time || '00:00:00Z'}` : '',
    rows,
  };
}

function normalizeLiveQualiEvent(liveEv, matchedSched, seasonFallback) {
  const competitors = Array.isArray(liveEv?.competitors) ? liveEv.competitors : [];
  const rows = competitors.map((c, idx) => {
    const place = Number(c?.place) || Number(c?.order) || idx + 1;
    const fullName = c?.displayName || c?.name || 'Driver';
    const known = lookupKnownDriver(fullName, '');
    const rawTeam = c?.vehicle?.manufacturer || '';
    const constructorId = known?.constructorId || '';
    const team = formatTeamName(constructorId, rawTeam);
    const rawBehind = String(c?.behindTime || '').trim();
    const fallbackBehind =
      rawBehind && /^[+-]?\d/.test(rawBehind) && !/[a-z]/i.test(rawBehind)
        ? `${rawBehind}s`
        : rawBehind;
    const best = String(c?.time || fallbackBehind || '');
    return {
      pos: place,
      num: String(c?.vehicle?.number || known?.num || ''),
      name: fullName,
      acro: makeAcro('', fullName, known),
      team,
      colour: colourForTeam(constructorId, team, c?.vehicle?.teamColor),
      q1: '',
      q2: '',
      q3: '',
      best,
    };
  });
  rows.sort((a, b) => a.pos - b.pos);

  return {
    normalized: true,
    season: String(matchedSched?.season || seasonFallback || new Date().getUTCFullYear()),
    round: String(matchedSched?.round || ''),
    raceName: matchedSched?.raceName || cleanSponsorPrefix(liveEv?.name || ''),
    circuit: matchedSched?.Circuit?.circuitName || liveEv?.location || '',
    rows,
  };
}

export async function fetchFreshQualifying(round = 'last', { force = false } = {}) {
  const r = String(round || 'last');
  const archiveTtl = r === 'last' ? 45_000 : 10 * 60_000;
  const [archiveRes, liveHdrRes, schedRes] = await Promise.allSettled([
    fetchArchiveJson(`/${r}/qualifying/`, { force, ttlMs: archiveTtl }),
    getLiveHeader(force),
    fetchFreshSchedule({ force: false }),
  ]);

  const archiveJson = archiveRes.status === 'fulfilled' ? archiveRes.value : null;
  const hdrJson = liveHdrRes.status === 'fulfilled' ? liveHdrRes.value : null;
  const schedJson = schedRes.status === 'fulfilled' ? schedRes.value : null;

  const schedRaces = getScheduleRaces(schedJson);
  const seasonFallback = schedJson?.MRData?.RaceTable?.season || '';
  const jNorm = normalizeArchiveQuali(archiveJson);

  const hdr = parseLiveHeaderSummary(hdrJson);
  const liveQual = hdr.qualEvent;
  const liveState = String(liveQual?.status || '').toLowerCase();
  const liveHasData = Boolean(liveQual?.competitors?.length) && (liveState === 'post' || liveState === 'in');
  const matchedSched = liveHasData ? matchScheduleRound(schedRaces, liveQual) : null;
  const liveRoundNum = Number(matchedSched?.round || 0);
  const jRoundNum = Number(jNorm.round || 0);

  if (liveHasData) {
    if (r === 'last') {
      const liveDateMs = liveQual?.date ? Date.parse(liveQual.date) : 0;
      const jDateMs = jNorm.dateUTC ? Date.parse(jNorm.dateUTC) : 0;
      const isNewer =
        !jNorm.rows.length ||
        (liveRoundNum > 0 && liveRoundNum > jRoundNum) ||
        (liveDateMs > 0 && liveDateMs - jDateMs > 12 * 3600 * 1000);
      if (isNewer) {
        return normalizeLiveQualiEvent(liveQual, matchedSched, seasonFallback);
      }
    } else if (String(r) === String(liveRoundNum) && !jNorm.rows.length) {
      return normalizeLiveQualiEvent(liveQual, matchedSched, seasonFallback);
    }
  }

  // Multi-round ESPN Qualifying fallback when Jolpica archive is unavailable or lagging
  if (!jNorm.rows.length && schedRaces.length) {
    const nowMs = Date.now();
    const candidates =
      r === 'last'
        ? [...schedRaces]
            .filter((sr) => {
              const rMs = Date.parse(`${sr.date}T${sr.time || '12:00:00Z'}`);
              return Number.isFinite(rMs) && rMs <= nowMs;
            })
            .sort((a, b) => Number(b.round) - Number(a.round))
            .slice(0, 2)
        : schedRaces.filter((sr) => String(sr.round) === String(r));

    for (const cand of candidates) {
      const roundHdr = await fetchEspnRoundSummary(cand, { force });
      const ev = roundHdr?.qualEvent;
      const st = String(ev?.status || '').toLowerCase();
      if (ev?.competitors?.length && (st === 'post' || st === 'in')) {
        return normalizeLiveQualiEvent(ev, cand, seasonFallback);
      }
    }

    if (r !== 'last' && candidates[0]) {
      const cand = candidates[0];
      return {
        normalized: true,
        season: String(cand.season || seasonFallback || new Date().getUTCFullYear()),
        round: String(cand.round || r),
        raceName: cand.raceName || '',
        circuit: cand.Circuit?.circuitName || '',
        rows: [],
      };
    }
  }

  return {
    normalized: true,
    season: jNorm.season,
    round: jNorm.round,
    raceName: jNorm.raceName,
    circuit: jNorm.circuit,
    rows: jNorm.rows,
  };
}
