// Hybrid 100% Free F1 Live Timing & Telemetry aggregator:
//   1. ESPN F1 Header API (site.web.api.espn.com/apis/v2/scoreboard/header?sport=racing&league=f1)
//      → 100% free & keyless EVEN DURING LIVE SESSIONS (FP1/FP2/FP3/Sprint/Quali/Race),
//        providing live session status, P1–P22 order, lap times, laps completed, team colours, headshots.
//   2. OpenF1 Free Community Tier (api.openf1.org/v1/*)
//      → 100% free & keyless 30 minutes after each session finishes, enriching the session with
//        Sector 1/2/3 best splits (and purple overall-fastest flags), Speed Trap (km/h),
//        Pirelli Tyre Stint strategy (S/M/H/I/W), Track Weather, FIA Race Control feed,
//        and playable Team Radio MP3 clips.
//
// Leading `_` = not counted as a separate Vercel serverless function (routed via api/f1standings.js?kind=telemetry).

const ESPN_F1_HEADER_URL =
  'https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=racing&league=f1';
const OPENF1_BASE = 'https://api.openf1.org/v1';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0',
  Accept: 'application/json',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const VALID_SESSION_CODES = new Set(['', 'FP1', 'FP2', 'FP3', 'SQ', 'SPR', 'QUAL', 'RACE']);
const MAX_TELEMETRY_CACHE = 10;
const POST_RACE_TTL_MS = 3 * 3600 * 1000; // Remove previous race telemetry 3 hours after race ends
const EST_RACE_DURATION_MS = 2 * 3600 * 1000; // Fallback race duration when only start time is available

async function fetchJsonSafe(url, timeoutMs = 4500, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctl.signal, headers: HEADERS });
      if (res.status === 429 && attempt < retries) {
        await sleep(550 * (attempt + 1));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      if (attempt < retries) await sleep(350);
    } finally {
      clearTimeout(t);
    }
  }
  return null;
}

// Bounded in-memory cache so repeated requests respect OpenF1's rate limits without memory leaks
const telemetryCache = new Map();
let meetingMetaCache = { ts: 0, openMeeting: null, openSessionList: [] };

function setBoundedCache(key, value) {
  if (telemetryCache.size >= MAX_TELEMETRY_CACHE && !telemetryCache.has(key)) {
    const oldest = telemetryCache.keys().next().value;
    if (oldest !== undefined) telemetryCache.delete(oldest);
  }
  telemetryCache.set(key, value);
}

export function formatLapDuration(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return '';
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const secStr = rem < 10 ? `0${rem.toFixed(3)}` : rem.toFixed(3);
  return mins > 0 ? `${mins}:${secStr}` : `${rem.toFixed(3)}s`;
}

function formatSectorTime(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return '';
  return s.toFixed(3);
}

function shortSessionCode(name = '', abbr = '') {
  const a = String(abbr || '').toUpperCase();
  if (a === 'FP1' || a === 'FP2' || a === 'FP3') return a;
  const n = String(name || '').toLowerCase();
  if (n.includes('practice 1') || n === 'fp1') return 'FP1';
  if (n.includes('practice 2') || n === 'fp2') return 'FP2';
  if (n.includes('practice 3') || n === 'fp3') return 'FP3';
  if (n.includes('sprint qualifying') || n.includes('sprint shootout')) return 'SQ';
  if (n === 'sprint' || n.includes('sprint')) return 'SPR';
  if (n.includes('qual')) return 'QUAL';
  if (n.includes('race')) return 'RACE';
  return a || name.slice(0, 4).toUpperCase();
}

function fullSessionLabel(code, fallback) {
  const map = {
    FP1: 'Practice 1',
    FP2: 'Practice 2',
    FP3: 'Practice 3',
    SQ: 'Sprint Qualifying',
    SPR: 'Sprint',
    QUAL: 'Qualifying',
    RACE: 'Race',
  };
  return map[code] || fallback || code;
}

const TEAM_COLOURS = {
  mercedes: '27F4D2',
  ferrari: 'E8002D',
  mclaren: 'FF8000',
  red_bull: '3671C6',
  williams: '64C4FF',
  aston_martin: '229971',
  alpine: 'FF87BC',
  haas: 'B6BABD',
  audi: 'A6A6A6',
  rb: '6692FF',
  cadillac: 'D4AF37',
};

const SPONSOR_PREFIX_RE =
  /^(?:Formula\s*1\s+)?(?:Qatar Airways|Heineken(?:\s+Silver)?|Aramco|Gulf Air|STC|Crypto\.com|Lenovo|MSC Cruises|Pirelli|Mo[eë]t\s*&\s*Chandon|AWS|Tag Heuer|Singapore Airlines|Etihad Airways|Rolex|Louis Vuitton)\s+/i;

function colourForManufacturer(teamName = '', fallbackHex = '') {
  const n = String(teamName || '').toLowerCase();
  if (n.includes('mercedes')) return TEAM_COLOURS.mercedes;
  if (n.includes('ferrari')) return TEAM_COLOURS.ferrari;
  if (n.includes('mclaren')) return TEAM_COLOURS.mclaren;
  if (n.includes('racing bulls') || n === 'rb' || n.includes('rb f1') || n.includes('visa cash')) {
    return TEAM_COLOURS.rb;
  }
  if (n.includes('red bull')) return TEAM_COLOURS.red_bull;
  if (n.includes('williams')) return TEAM_COLOURS.williams;
  if (n.includes('aston')) return TEAM_COLOURS.aston_martin;
  if (n.includes('alpine')) return TEAM_COLOURS.alpine;
  if (n.includes('haas')) return TEAM_COLOURS.haas;
  if (n.includes('audi') || n.includes('sauber') || n.includes('kick')) return TEAM_COLOURS.audi;
  if (n.includes('cadillac') || n.includes('andretti')) return TEAM_COLOURS.cadillac;
  const clean = String(fallbackHex || '').replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean) && clean !== 'FFFFFF') return clean;
  return '64748B';
}

function fmtFiniteFixed(val, digits = 1) {
  if (val == null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(digits) : null;
}

function normalizeEspnEvent(ev) {
  const abbr = ev?.competitionType?.abbreviation || ev?.competitionTypeAbbreviation || '';
  const text = ev?.competitionType?.text || '';
  const code = shortSessionCode(text, abbr);
  const rawState = String(ev?.status || ev?.fullStatus?.type?.state || 'pre').toLowerCase();
  const status = rawState === 'in' ? 'live' : rawState === 'post' ? 'finished' : 'upcoming';

  // Never treat pre-session entry lists as active/completed session classifications
  const competitors =
    status === 'upcoming' ? [] : Array.isArray(ev?.competitors) ? ev.competitors : [];
  const drivers = competitors
    .map((c, idx) => {
      const place = Number(c?.place) || Number(c?.order) || idx + 1;
      const num = String(c?.vehicle?.number || '');
      const fullName = c?.displayName || c?.name || 'Driver';
      const last = c?.lastName || fullName.split(' ').slice(-1)[0] || '';
      const acro = String(last).slice(0, 3).toUpperCase();
      const team = c?.vehicle?.manufacturer || '';
      const rawBehind = String(c?.behindTime || '').trim();
      const gapDisplay =
        rawBehind && /^[+-]?\d/.test(rawBehind) && !/[a-z]/i.test(rawBehind)
          ? `${rawBehind}s`
          : rawBehind ||
            (Number(c?.behindLaps) > 0
              ? `+${c.behindLaps} ${Number(c.behindLaps) === 1 ? 'Lap' : 'Laps'}`
              : '');
      const rawStatusText = String(c?.status?.displayValue || '').trim();
      return {
        pos: place,
        num,
        name: fullName,
        acro,
        team,
        colour: colourForManufacturer(team, c?.vehicle?.teamColor),
        headshot: c?.headshot || '',
        flag: c?.logo || '',
        bestLapDisplay: c?.time || '',
        bestLapSec: null,
        gapDisplay,
        laps: Number(c?.laps) || Number(c?.status?.period) || 0,
        statusText: rawStatusText === 'Classified' ? '' : rawStatusText,
        s1: '',
        s2: '',
        s3: '',
        purpleS1: false,
        purpleS2: false,
        purpleS3: false,
        topSpeed: null,
        currentCompound: '',
        stints: [],
      };
    })
    .sort((a, b) => a.pos - b.pos);

  return {
    code,
    name: fullSessionLabel(code, text),
    status,
    statusDetail: ev?.fullStatus?.type?.detail || '',
    date: ev?.date || '',
    meetingName: String(ev?.name || '').replace(SPONSOR_PREFIX_RE, '').trim(),
    location: ev?.location || '',
    drivers,
  };
}

export async function fetchF1Telemetry({ sessionCode = '', force = false } = {}) {
  const rawCode = String(sessionCode || '').trim().toUpperCase();
  const safeCode = VALID_SESSION_CODES.has(rawCode) ? rawCode : '';
  const cacheKey = safeCode || 'AUTO';
  const cached = telemetryCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.ts < 45 * 1000) {
    return cached.data;
  }

  // 1) Fetch session header + OpenF1 meeting/sessions (cached 5 min to respect rate limits)
  const needMeetingMeta = Date.now() - meetingMetaCache.ts > 5 * 60 * 1000 || !meetingMetaCache.openSessionList.length;
  const [espnJson, openMeetings, openSessions] = await Promise.all([
    fetchJsonSafe(ESPN_F1_HEADER_URL, 4500, 1),
    needMeetingMeta ? fetchJsonSafe(`${OPENF1_BASE}/meetings?meeting_key=latest`, 4000, 0) : Promise.resolve([meetingMetaCache.openMeeting]),
    needMeetingMeta ? fetchJsonSafe(`${OPENF1_BASE}/sessions?meeting_key=latest`, 4000, 0) : Promise.resolve(meetingMetaCache.openSessionList),
  ]);

  const now = Date.now();
  const espnEvents = (espnJson?.sports?.[0]?.leagues?.[0]?.events || []).map(normalizeEspnEvent);
  const rawOpenMeeting = Array.isArray(openMeetings) && openMeetings[0] ? openMeetings[0] : meetingMetaCache.openMeeting;
  const rawOpenSessions = Array.isArray(openSessions) && openSessions.length ? openSessions : meetingMetaCache.openSessionList;
  if (rawOpenMeeting && rawOpenSessions.length && needMeetingMeta) {
    meetingMetaCache = { ts: now, openMeeting: rawOpenMeeting, openSessionList: rawOpenSessions };
  }

  // Determine whether OpenF1's latest meeting has passed the 3-hour post-race cutoff
  const rawOpenRace = rawOpenSessions.find(
    (s) => shortSessionCode(s.session_name || s.session_type, '') === 'RACE',
  );
  const openRaceEndMs = rawOpenRace?.date_end
    ? Date.parse(rawOpenRace.date_end)
    : rawOpenRace?.date_start
      ? Date.parse(rawOpenRace.date_start) + EST_RACE_DURATION_MS
      : NaN;
  const lastOpenSessionEndMs = rawOpenSessions.reduce((max, s) => {
    const ms = Date.parse(s.date_end || s.date_start || '');
    return Number.isFinite(ms) && ms > max ? ms : max;
  }, 0);
  const isOpenMeetingExpired =
    (Number.isFinite(openRaceEndMs) && now > openRaceEndMs + POST_RACE_TTL_MS) ||
    (lastOpenSessionEndMs > 0 && now > lastOpenSessionEndMs + 4 * 86400000);

  const openMeeting = isOpenMeetingExpired ? null : rawOpenMeeting;
  const openSessionList = isOpenMeetingExpired ? [] : rawOpenSessions;

  // Determine whether ESPN's current header race has also passed the 3-hour post-race cutoff
  const espnRace = espnEvents.find((e) => e.code === 'RACE') || null;
  const espnRaceStartMs = espnRace?.date ? Date.parse(espnRace.date) : NaN;
  const sameWeekendOpenEnd =
    Number.isFinite(openRaceEndMs) &&
    Number.isFinite(espnRaceStartMs) &&
    Math.abs(openRaceEndMs - espnRaceStartMs) < 36 * 3600 * 1000
      ? openRaceEndMs
      : NaN;
  const resolvedRaceEndMs = Number.isFinite(sameWeekendOpenEnd)
    ? sameWeekendOpenEnd
    : espnRace?.status === 'finished' && Number.isFinite(espnRaceStartMs)
      ? espnRaceStartMs + EST_RACE_DURATION_MS
      : Number.isFinite(openRaceEndMs) && !isOpenMeetingExpired
        ? openRaceEndMs
        : NaN;
  const isEspnWeekendExpired =
    espnRace?.status === 'finished' &&
    Number.isFinite(resolvedRaceEndMs) &&
    now > resolvedRaceEndMs + POST_RACE_TTL_MS;

  const activeEspnEvents = isEspnWeekendExpired ? [] : espnEvents;

  // Map OpenF1 sessions by short code (FP1, FP2, FP3, QUAL, SPR, SQ, RACE)
  const openByCode = new Map();
  for (const s of openSessionList) {
    const code = shortSessionCode(s.session_name || s.session_type, '');
    openByCode.set(code, s);
  }

  // Merge session list for the weekend selector
  const codesOrder = ['FP1', 'FP2', 'FP3', 'SQ', 'SPR', 'QUAL', 'RACE'];
  const allCodes = new Set([
    ...activeEspnEvents.map((e) => e.code),
    ...openByCode.keys(),
  ]);

  const sessions = [...allCodes]
    .sort((a, b) => {
      const ia = codesOrder.indexOf(a);
      const ib = codesOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map((code) => {
      const espnEv = activeEspnEvents.find((e) => e.code === code);
      const openEv = openByCode.get(code);
      const startMs = openEv?.date_start ? Date.parse(openEv.date_start) : espnEv?.date ? Date.parse(espnEv.date) : NaN;
      const endMs = openEv?.date_end ? Date.parse(openEv.date_end) : NaN;
      let status = espnEv?.status || 'upcoming';
      if (!espnEv && Number.isFinite(startMs)) {
        if (Number.isFinite(endMs) && now > endMs) status = 'finished';
        else if (now >= startMs) status = 'live';
      }
      return {
        code,
        name: espnEv?.name || fullSessionLabel(code, openEv?.session_name),
        status,
        date: espnEv?.date || openEv?.date_start || '',
        sessionKey: openEv?.session_key || null,
        hasEspnDrivers: Boolean(espnEv?.drivers?.length),
      };
    });

  // If no session of an active race weekend is live or completed within the 3h post-race window,
  // close telemetry immediately instead of serving stale previous-weekend data.
  const hasStartedSession = sessions.some((s) => s.status === 'live' || s.status === 'finished');
  if (!hasStartedSession) {
    const upcomingMeetingName = activeEspnEvents[0]?.meetingName || '';
    const upcomingLocation = activeEspnEvents[0]?.location || '';
    const closedResult = {
      telemetryClosed: true,
      raceEndTime: Number.isFinite(resolvedRaceEndMs)
        ? new Date(resolvedRaceEndMs).toISOString()
        : Number.isFinite(openRaceEndMs)
          ? new Date(openRaceEndMs).toISOString()
          : null,
      meetingName: upcomingMeetingName || 'Next Grand Prix',
      officialName: upcomingMeetingName || 'Next Grand Prix',
      location: upcomingLocation,
      country: '',
      sessions,
      activeSession: null,
      weather: null,
      drivers: [],
      raceControl: [],
      teamRadio: [],
    };
    setBoundedCache(cacheKey, { ts: now, data: closedResult });
    return closedResult;
  }

  // Choose which session to inspect:
  // explicit sessionCode -> currently live session -> latest finished session with data -> first session
  const requestedCode = safeCode;
  const explicitHit = requestedCode ? sessions.find((s) => s.code === requestedCode) || null : null;

  // If user requested a non-existent session for this weekend (e.g. SQ on a standard weekend)
  // or a session that has not started yet, return an empty upcoming payload immediately
  // instead of falling back to 'latest' and leaking an earlier session's laps/drivers.
  if ((requestedCode && !explicitHit) || explicitHit?.status === 'upcoming') {
    const upCode = explicitHit?.code || requestedCode;
    const rawCountry = openMeeting?.country_name || '';
    const upcomingResult = {
      telemetryClosed: false,
      raceEndTime: Number.isFinite(resolvedRaceEndMs) ? new Date(resolvedRaceEndMs).toISOString() : null,
      meetingName:
        openMeeting?.meeting_name ||
        activeEspnEvents[0]?.meetingName ||
        'Grand Prix Weekend',
      officialName:
        openMeeting?.meeting_official_name ||
        openMeeting?.meeting_name ||
        activeEspnEvents[0]?.meetingName ||
        'Grand Prix Weekend',
      location: openMeeting?.location || activeEspnEvents[0]?.location || '',
      country: rawCountry === 'United Arab Emirates' ? 'UAE' : rawCountry,
      sessions,
      activeSession: {
        code: upCode,
        name: explicitHit?.name || fullSessionLabel(upCode, ''),
        status: 'upcoming',
        date: explicitHit?.date || '',
        sessionKey: explicitHit?.sessionKey || null,
        hasOpenTelemetry: false,
        source: 'schedule',
      },
      weather: null,
      drivers: [],
      raceControl: [],
      teamRadio: [],
    };
    setBoundedCache(cacheKey, { ts: Date.now(), data: upcomingResult });
    return upcomingResult;
  }

  const activeSessionMeta =
    explicitHit ||
    sessions.find((s) => s.status === 'live') ||
    [...sessions].reverse().find((s) => s.status === 'finished' || s.hasEspnDrivers) ||
    sessions[0] ||
    null;

  const activeCode = activeSessionMeta?.code || 'FP1';
  const espnActive = activeEspnEvents.find((e) => e.code === activeCode) || null;
  const openActive = openByCode.get(activeCode) || null;
  const targetSessionKey = openActive?.session_key || null;

  // 2) Fetch OpenF1 telemetry streams only when a matching OpenF1 session_key exists
  let openDrivers = null;
  let openLaps = null;
  let openStints = null;
  let openWeather = null;
  let openRaceControl = null;
  let openRadio = null;

  if (targetSessionKey != null) {
    if (needMeetingMeta) await sleep(350);
    [openDrivers, openLaps, openStints] = await Promise.all([
      fetchJsonSafe(`${OPENF1_BASE}/drivers?session_key=${targetSessionKey}`, 3500, 0),
      fetchJsonSafe(`${OPENF1_BASE}/laps?session_key=${targetSessionKey}`, 4000, 0),
      fetchJsonSafe(`${OPENF1_BASE}/stints?session_key=${targetSessionKey}`, 3500, 0),
    ]);
    await sleep(350);
    [openWeather, openRaceControl, openRadio] = await Promise.all([
      fetchJsonSafe(`${OPENF1_BASE}/weather?session_key=${targetSessionKey}`, 3000, 0),
      fetchJsonSafe(`${OPENF1_BASE}/race_control?session_key=${targetSessionKey}`, 3500, 0),
      fetchJsonSafe(`${OPENF1_BASE}/team_radio?session_key=${targetSessionKey}`, 3000, 0),
    ]);
  }

  const driverMetaByNum = new Map();
  for (const d of Array.isArray(openDrivers) ? openDrivers : []) {
    const num = String(d.driver_number || '');
    if (!num) continue;
    driverMetaByNum.set(num, {
      num,
      name: d.full_name || d.broadcast_name || `Driver #${num}`,
      acro: String(d.name_acronym || '').toUpperCase() || '???',
      team: d.team_name || '',
      colour: String(d.team_colour || '64748B').replace(/^#/, ''),
      headshot: d.headshot_url || '',
    });
  }

  // Group stints by driver_number
  const stintsByNum = new Map();
  for (const st of Array.isArray(openStints) ? openStints : []) {
    const num = String(st.driver_number || '');
    if (!num) continue;
    if (!stintsByNum.has(num)) stintsByNum.set(num, []);
    stintsByNum.get(num).push({
      stintNumber: Number(st.stint_number) || 1,
      compound: String(st.compound || 'UNKNOWN').toUpperCase(),
      lapStart: Number(st.lap_start) || 1,
      lapEnd: Number(st.lap_end) || Number(st.lap_start) || 1,
      tyreAge: Number(st.tyre_age_at_start) || 0,
    });
  }
  for (const list of stintsByNum.values()) {
    list.sort((a, b) => a.stintNumber - b.stintNumber);
  }

  // Aggregate laps by driver_number (best lap, best S1/S2/S3, speed trap, lap count)
  const lapStatsByNum = new Map();
  let overallBestS1 = Infinity;
  let overallBestS2 = Infinity;
  let overallBestS3 = Infinity;

  for (const lap of Array.isArray(openLaps) ? openLaps : []) {
    const num = String(lap.driver_number || '');
    if (!num) continue;
    if (!lapStatsByNum.has(num)) {
      lapStatsByNum.set(num, {
        bestLapSec: Infinity,
        bestS1: Infinity,
        bestS2: Infinity,
        bestS3: Infinity,
        topSpeed: 0,
        laps: 0,
      });
    }
    const st = lapStatsByNum.get(num);
    const lapNo = Number(lap.lap_number) || 0;
    if (lapNo > st.laps) st.laps = lapNo;

    const dur = Number(lap.lap_duration);
    if (Number.isFinite(dur) && dur > 20 && dur < st.bestLapSec) {
      st.bestLapSec = dur;
    }
    const s1 = Number(lap.duration_sector_1);
    if (Number.isFinite(s1) && s1 > 5 && s1 < st.bestS1) {
      st.bestS1 = s1;
      if (s1 < overallBestS1) overallBestS1 = s1;
    }
    const s2 = Number(lap.duration_sector_2);
    if (Number.isFinite(s2) && s2 > 5 && s2 < st.bestS2) {
      st.bestS2 = s2;
      if (s2 < overallBestS2) overallBestS2 = s2;
    }
    const s3 = Number(lap.duration_sector_3);
    if (Number.isFinite(s3) && s3 > 5 && s3 < st.bestS3) {
      st.bestS3 = s3;
      if (s3 < overallBestS3) overallBestS3 = s3;
    }
    const spd = Math.max(
      Number(lap.st_speed) || 0,
      Number(lap.i2_speed) || 0,
      Number(lap.i1_speed) || 0,
    );
    if (spd > st.topSpeed) st.topSpeed = Math.round(spd);
  }

  // Merge ESPN driver classification + OpenF1 telemetry
  let drivers = [];
  const hasOpenTelemetry = lapStatsByNum.size > 0;

  if (espnActive?.drivers?.length) {
    drivers = espnActive.drivers.map((ed) => {
      const oMeta = driverMetaByNum.get(ed.num);
      const oLap = lapStatsByNum.get(ed.num);
      const stints = stintsByNum.get(ed.num) || [];
      const lastStint = stints[stints.length - 1];
      const bestLapSec =
        oLap && Number.isFinite(oLap.bestLapSec) ? oLap.bestLapSec : null;

      return {
        ...ed,
        name: ed.name || oMeta?.name || 'Driver',
        acro: oMeta?.acro || ed.acro,
        team: ed.team || oMeta?.team || '',
        colour: oMeta?.colour || ed.colour,
        headshot: ed.headshot || oMeta?.headshot || '',
        bestLapSec,
        bestLapDisplay: ed.bestLapDisplay || (bestLapSec ? formatLapDuration(bestLapSec) : ''),
        laps: Math.max(ed.laps || 0, oLap?.laps || 0),
        s1: oLap && Number.isFinite(oLap.bestS1) ? formatSectorTime(oLap.bestS1) : '',
        s2: oLap && Number.isFinite(oLap.bestS2) ? formatSectorTime(oLap.bestS2) : '',
        s3: oLap && Number.isFinite(oLap.bestS3) ? formatSectorTime(oLap.bestS3) : '',
        purpleS1: Boolean(oLap && Number.isFinite(oLap.bestS1) && Math.abs(oLap.bestS1 - overallBestS1) < 0.0005),
        purpleS2: Boolean(oLap && Number.isFinite(oLap.bestS2) && Math.abs(oLap.bestS2 - overallBestS2) < 0.0005),
        purpleS3: Boolean(oLap && Number.isFinite(oLap.bestS3) && Math.abs(oLap.bestS3 - overallBestS3) < 0.0005),
        topSpeed: oLap?.topSpeed || null,
        currentCompound: lastStint?.compound || '',
        stints,
      };
    });
  } else if (driverMetaByNum.size > 0) {
    // Build leaderboard purely from OpenF1 laps + drivers
    const raw = [];
    for (const [num, meta] of driverMetaByNum.entries()) {
      const oLap = lapStatsByNum.get(num);
      const stints = stintsByNum.get(num) || [];
      const lastStint = stints[stints.length - 1];
      const bestLapSec = oLap && Number.isFinite(oLap.bestLapSec) ? oLap.bestLapSec : null;
      raw.push({
        pos: 99,
        num,
        name: meta.name,
        acro: meta.acro,
        team: meta.team,
        colour: meta.colour,
        headshot: meta.headshot,
        flag: '',
        bestLapSec,
        bestLapDisplay: bestLapSec ? formatLapDuration(bestLapSec) : '',
        gapDisplay: '',
        laps: oLap?.laps || 0,
        statusText: '',
        s1: oLap && Number.isFinite(oLap.bestS1) ? formatSectorTime(oLap.bestS1) : '',
        s2: oLap && Number.isFinite(oLap.bestS2) ? formatSectorTime(oLap.bestS2) : '',
        s3: oLap && Number.isFinite(oLap.bestS3) ? formatSectorTime(oLap.bestS3) : '',
        purpleS1: Boolean(oLap && Number.isFinite(oLap.bestS1) && Math.abs(oLap.bestS1 - overallBestS1) < 0.0005),
        purpleS2: Boolean(oLap && Number.isFinite(oLap.bestS2) && Math.abs(oLap.bestS2 - overallBestS2) < 0.0005),
        purpleS3: Boolean(oLap && Number.isFinite(oLap.bestS3) && Math.abs(oLap.bestS3 - overallBestS3) < 0.0005),
        topSpeed: oLap?.topSpeed || null,
        currentCompound: lastStint?.compound || '',
        stints,
      });
    }
    raw.sort((a, b) => {
      if (a.bestLapSec != null && b.bestLapSec != null) return a.bestLapSec - b.bestLapSec;
      if (a.bestLapSec != null) return -1;
      if (b.bestLapSec != null) return 1;
      return b.laps - a.laps;
    });
    drivers = raw.map((d, i) => ({ ...d, pos: i + 1 }));
  }

  // Compute single-lap deltas to session fastest lap for Practice / Qualifying
  // (For Race & Sprint, preserve ESPN's actual race interval / lapped gapDisplay!)
  const isRaceOrSprint = activeCode === 'RACE' || activeCode === 'SPR';
  const validBestSecs = drivers
    .map((d) => d.bestLapSec)
    .filter((v) => v != null && Number.isFinite(v));
  const sessionFastestSec = validBestSecs.length ? Math.min(...validBestSecs) : null;

  if (!isRaceOrSprint && sessionFastestSec != null) {
    drivers = drivers.map((d) => {
      if (d.bestLapSec == null) return d;
      const diff = d.bestLapSec - sessionFastestSec;
      return {
        ...d,
        gapDisplay: diff > 0.0005 ? `+${diff.toFixed(3)}s` : '',
      };
    });
  }

  // Weather snapshot (latest entry — guarded against NaN)
  const latestWeather =
    Array.isArray(openWeather) && openWeather.length
      ? openWeather[openWeather.length - 1]
      : null;
  const weather = latestWeather
    ? {
        airTemp: fmtFiniteFixed(latestWeather.air_temperature, 1),
        trackTemp: fmtFiniteFixed(latestWeather.track_temperature, 1),
        humidity: Number.isFinite(Number(latestWeather.humidity))
          ? Math.round(Number(latestWeather.humidity))
          : null,
        windSpeed: fmtFiniteFixed(latestWeather.wind_speed, 1),
        rainfall: Boolean(Number(latestWeather.rainfall) > 0),
      }
    : null;

  // Race Control messages (newest first, up to 25)
  const raceControl = (Array.isArray(openRaceControl) ? openRaceControl : [])
    .slice(-25)
    .reverse()
    .map((rc, idx) => ({
      id: `rc-${idx}-${rc.date || ''}`,
      date: rc.date || '',
      lap: rc.lap_number || null,
      category: rc.category || 'Track',
      flag: rc.flag || '',
      scope: rc.scope || '',
      message: rc.message || '',
    }))
    .filter((rc) => rc.message);

  // Team Radio clips (newest first, up to 14)
  const teamRadio = (Array.isArray(openRadio) ? openRadio : [])
    .slice(-14)
    .reverse()
    .map((tr, idx) => {
      const num = String(tr.driver_number || '');
      const meta =
        driverMetaByNum.get(num) ||
        drivers.find((d) => d.num === num) ||
        {};
      return {
        id: `tr-${idx}-${num}-${tr.date || ''}`,
        num,
        name: meta.name || `Driver #${num}`,
        acro: meta.acro || `#${num}`,
        team: meta.team || '',
        colour: meta.colour || '0D9488',
        date: tr.date || '',
        url: tr.recording_url || '',
      };
    })
    .filter((tr) => tr.url);

  const meetingName =
    openMeeting?.meeting_name ||
    espnActive?.meetingName ||
    activeEspnEvents[0]?.meetingName ||
    'Grand Prix Weekend';

  const location =
    openMeeting?.location ||
    openActive?.location ||
    espnActive?.location ||
    '';

  const result = {
    telemetryClosed: false,
    raceEndTime: Number.isFinite(resolvedRaceEndMs) ? new Date(resolvedRaceEndMs).toISOString() : null,
    meetingName,
    officialName: openMeeting?.meeting_official_name || meetingName,
    location,
    country:
      (openMeeting?.country_name || openActive?.country_name || '') === 'United Arab Emirates'
        ? 'UAE'
        : openMeeting?.country_name || openActive?.country_name || '',
    sessions,
    activeSession: {
      code: activeCode,
      name: activeSessionMeta?.name || fullSessionLabel(activeCode, ''),
      status: activeSessionMeta?.status || 'finished',
      date: activeSessionMeta?.date || '',
      sessionKey: openActive?.session_key || null,
      hasOpenTelemetry,
      source:
        hasOpenTelemetry && espnActive?.drivers?.length
          ? 'espn+openf1'
          : hasOpenTelemetry
            ? 'openf1'
            : 'espn',
    },
    weather,
    drivers,
    raceControl,
    teamRadio,
  };

  if (drivers.length) {
    setBoundedCache(cacheKey, { ts: Date.now(), data: result });
    setBoundedCache(activeCode, { ts: Date.now(), data: result });
  }
  return result;
}
