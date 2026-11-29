// Hybrid 100% Free & Keyless Formula 1 Live + Post-Session Telemetry Aggregator:
//   1. Official Formula 1 SignalR Core HTTP Snapshot (livetiming.formula1.com/signalrcore)
//      → Real-time keyless pit-wall telemetry during LIVE sessions (and immediate post-session):
//        LapCount (CurrentLap / TotalLaps), ExtrapolatedClock (Race & Q1/Q2/Q3 countdown timers),
//        TrackStatus (Clear / Yellow / SC / VSC / Red Flag), LastLapTime, BestLapTime,
//        Intervals & Leader Gaps, DRS proximity, Pirelli Tyre Compound + Tyre Age + Stints,
//        S1/S2/S3 live sectors, Pit stops / In-Pit flags, Weather, Race Control, and playable Team Radio MP3s.
//   2. OpenF1 Free Community Tier (api.openf1.org/v1/*)
//      → Full post-session telemetry archive (sectors, speed traps, stints, weather, race control, radio)
//        for completed weekend sessions once OpenF1's 30-minute post-session window opens.
//   3. ESPN F1 Header + Core / Jolpica Archive Fallback
//      → Always-on session list, classifications, circuit lap counts, and completed Q1/Q2/Q3 splits.
//
// Leading `_` = helper module, not counted as a separate Vercel serverless function (routed via api/f1standings.js?kind=telemetry).

const ESPN_F1_HEADER_URL =
  'https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=racing&league=f1';
const ESPN_CORE_EVENT_URL = (eventId) =>
  `https://sports.core.api.espn.com/v2/sports/racing/leagues/f1/events/${eventId}?lang=en&region=us`;
const JOLPICA_LAST_QUALI_URL = 'https://api.jolpi.ca/ergast/f1/current/last/qualifying/';
const F1_SIGNALR_BASE = 'https://livetiming.formula1.com/signalrcore';
const F1_STATIC_BASE = 'https://livetiming.formula1.com/static/';
const OPENF1_BASE = 'https://api.openf1.org/v1';
const RECORD_SEP = '\x1e';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0',
  Accept: 'application/json',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const VALID_SESSION_CODES = new Set(['', 'FP1', 'FP2', 'FP3', 'SQ', 'SPR', 'QUAL', 'RACE']);
const MAX_TELEMETRY_CACHE = 12;
const POST_RACE_TTL_MS = 3 * 3600 * 1000;
const EST_RACE_DURATION_MS = 2 * 3600 * 1000;

const inflight = new Map();
function coalesce(key, fn) {
  if (inflight.has(key)) return inflight.get(key);
  const p = Promise.resolve()
    .then(fn)
    .finally(() => {
      if (inflight.get(key) === p) inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

async function fetchJsonSafe(url, timeoutMs = 4500, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctl.signal, headers: HEADERS });
      if (res.status === 429 && attempt < retries) {
        await sleep(450 * (attempt + 1));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      if (attempt < retries) await sleep(300);
    } finally {
      clearTimeout(t);
    }
  }
  return null;
}

async function fetchSignalRStep(url, options = {}, timeoutMs = 3500) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

const telemetryCache = new Map();
let meetingMetaCache = { ts: 0, openMeeting: null, openSessionList: [] };
let signalrCache = { ts: 0, snapshot: null };
let circuitLapsCache = { eventId: '', totalLaps: null };

function setBoundedCache(key, value) {
  if (telemetryCache.size >= MAX_TELEMETRY_CACHE && !telemetryCache.has(key)) {
    const oldest = telemetryCache.keys().next().value;
    if (oldest !== undefined) telemetryCache.delete(oldest);
  }
  telemetryCache.set(key, value);
}

function toOrderedArray(maybeCollection) {
  if (!maybeCollection) return [];
  if (Array.isArray(maybeCollection)) return maybeCollection;
  if (typeof maybeCollection === 'object') {
    return Object.keys(maybeCollection)
      .filter((k) => k !== '_kf')
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => maybeCollection[k]);
  }
  return [];
}

export function formatLapDuration(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return '';
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const secStr = rem < 10 ? `0${rem.toFixed(3)}` : rem.toFixed(3);
  return mins > 0 ? `${mins}:${secStr}` : `${rem.toFixed(3)}s`;
}

export function parseLapStringSec(str) {
  if (!str) return null;
  const clean = String(str).trim().replace(/s$/i, '');
  if (!clean) return null;
  const parts = clean.split(':');
  if (parts.length === 2) {
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    return Number.isFinite(m) && Number.isFinite(s) ? m * 60 + s : null;
  }
  const n = Number(clean);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatSectorTime(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return '';
  return s.toFixed(3);
}

function formatGapToken(raw = '') {
  const s = String(raw || '').trim();
  if (!s || /^LAP\s+\d+/i.test(s)) return '';
  const lapMatch = s.match(/^\+?(\d+)\s*L(?:AP(?:S)?)?$/i);
  if (lapMatch) {
    const n = Number(lapMatch[1]);
    return `+${n} ${n === 1 ? 'Lap' : 'Laps'}`;
  }
  if (/^[+-]?\d+(\.\d+)?$/.test(s)) {
    const withSign = s.startsWith('+') || s.startsWith('-') ? s : `+${s}`;
    return `${withSign}s`;
  }
  if (/^\d+:\d+/.test(s) && !s.startsWith('+')) {
    return `+${s}`;
  }
  return s;
}

function parseGapSeconds(raw = '') {
  const s = String(raw || '').trim().replace(/^\+/, '').replace(/s$/i, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

function shortSessionCode(name = '', abbr = '') {
  const a = String(abbr || '').toUpperCase();
  if (a === 'FP1' || a === 'FP2' || a === 'FP3') return a;
  const n = String(name || '').toLowerCase();
  if (n.includes('practice 1') || n === 'fp1') return 'FP1';
  if (n.includes('practice 2') || n === 'fp2') return 'FP2';
  if (n.includes('practice 3') || n === 'fp3') return 'FP3';
  if (n.includes('sprint qualifying') || n.includes('sprint shootout') || a === 'SQ' || a === 'SS') {
    return 'SQ';
  }
  if (n === 'sprint' || n.includes('sprint') || a === 'SPR' || a === 'SR') return 'SPR';
  if (n.includes('qual') || a === 'QUAL') return 'QUAL';
  if (n.includes('race') || a === 'RACE') return 'RACE';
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

const CANONICAL_TEAMS = {
  mercedes: 'Mercedes',
  ferrari: 'Ferrari',
  mclaren: 'McLaren',
  red_bull: 'Red Bull',
  williams: 'Williams',
  aston_martin: 'Aston Martin',
  alpine: 'Alpine',
  haas: 'Haas',
  audi: 'Audi',
  rb: 'Racing Bulls',
  cadillac: 'Cadillac',
};

const SPONSOR_PREFIX_RE =
  /^(?:Formula\s*1\s+)?(?:Qatar Airways|Heineken(?:\s+Silver)?|Aramco|Gulf Air|STC|Crypto\.com|Lenovo|MSC Cruises|Pirelli|Mo[eë]t\s*&\s*Chandon|AWS|Tag Heuer|Singapore Airlines|Etihad Airways|Rolex|Louis Vuitton)\s+/i;

function resolveTeamKey(teamName = '') {
  const n = String(teamName || '').toLowerCase();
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
  return '';
}

function canonicalTeamLabel(teamName = '') {
  const k = resolveTeamKey(teamName);
  return CANONICAL_TEAMS[k] || String(teamName || '').trim();
}

function colourForManufacturer(teamName = '', fallbackHex = '') {
  const k = resolveTeamKey(teamName);
  if (TEAM_COLOURS[k]) return TEAM_COLOURS[k];
  const clean = String(fallbackHex || '').replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(clean) && clean !== 'FFFFFF') return clean;
  return '64748B';
}

function cleanAcro(rawAcro = '', fallbackName = '') {
  const clean = String(rawAcro || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase();
  if (clean.length === 3) return clean;
  const parts = String(fallbackName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((p) => p && !/^(jr|sr)$/i.test(p));
  const last = parts[parts.length - 1] || '';
  return last.slice(0, 3).toUpperCase() || '???';
}

function formatDriverFullName(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return 'Driver';
  // SignalR FullName often capitalizes last name ("George RUSSELL") → Title Case cleanly
  return s
    .split(/\s+/)
    .map((part) => {
      if (part.length <= 1) return part.toUpperCase();
      if (part === part.toUpperCase()) {
        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
      }
      return part;
    })
    .join(' ');
}

function fmtFiniteFixed(val, digits = 1) {
  if (val == null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(digits) : null;
}

function mapTrackStatus(rawTrackStatus, sessionFinished = false) {
  if (sessionFinished) {
    return { code: 'FIN', label: 'Chequered Flag', short: 'FINAL', tone: 'finished' };
  }
  const st = String(rawTrackStatus?.Status || '1').trim();
  const msg = String(rawTrackStatus?.Message || '').toLowerCase();
  if (st === '5' || msg.includes('red')) {
    return { code: '5', label: 'Red Flag · Session Suspended', short: 'RED FLAG', tone: 'red' };
  }
  if (st === '4' || (msg.includes('safety') && !msg.includes('virtual'))) {
    return { code: '4', label: 'Safety Car Deployed', short: 'SAFETY CAR', tone: 'sc' };
  }
  if (st === '6' || msg.includes('vscdeployed') || msg.includes('virtual')) {
    return { code: '6', label: 'Virtual Safety Car', short: 'VSC', tone: 'vsc' };
  }
  if (st === '7' || msg.includes('vscending')) {
    return { code: '7', label: 'VSC Ending', short: 'VSC END', tone: 'vsc' };
  }
  if (st === '2' || msg.includes('yellow')) {
    return { code: '2', label: 'Yellow Flag Sector', short: 'YELLOW', tone: 'yellow' };
  }
  return { code: '1', label: 'Track Clear', short: 'GREEN', tone: 'clear' };
}

function buildQualifyingParts(sessionCode, sessionStatus, activePartNum, clock, drivers = []) {
  if (sessionCode !== 'QUAL' && sessionCode !== 'SQ') return [];
  const isSprintQual = sessionCode === 'SQ';
  const defs = isSprintQual
    ? [
        { part: 1, id: 'SQ1', duration: '12:00', cutoffPos: 16, note: 'Top 16 advance' },
        { part: 2, id: 'SQ2', duration: '10:00', cutoffPos: 10, note: 'Top 10 advance' },
        { part: 3, id: 'SQ3', duration: '08:00', cutoffPos: null, note: 'Pole shootout' },
      ]
    : [
        { part: 1, id: 'Q1', duration: '18:00', cutoffPos: 16, note: 'Top 16 advance' },
        { part: 2, id: 'Q2', duration: '15:00', cutoffPos: 10, note: 'Top 10 advance' },
        { part: 3, id: 'Q3', duration: '12:00', cutoffPos: null, note: 'Pole shootout' },
      ];

  const curPart = Number(activePartNum) || (sessionStatus === 'finished' ? 3 : 1);

  return defs.map((def) => {
    const key = `q${def.part}`;
    let bestSec = Infinity;
    let bestDisplay = '';
    let bestAcro = '';
    for (const d of drivers) {
      const val = d[key] || (def.part === 3 && d.pos === 1 ? d.bestLapDisplay : '');
      const sec = parseLapStringSec(val);
      if (sec != null && sec < bestSec) {
        bestSec = sec;
        bestDisplay = val;
        bestAcro = d.acro;
      }
    }

    let status = 'upcoming';
    let remaining = def.duration;
    let clockUtc = null;
    let extrapolating = false;

    if (sessionStatus === 'finished') {
      status = 'completed';
      remaining = '00:00';
    } else if (sessionStatus === 'upcoming') {
      status = 'upcoming';
      remaining = def.duration;
    } else if (def.part < curPart) {
      status = 'completed';
      remaining = '00:00';
    } else if (def.part === curPart) {
      const rawRem = String(clock?.remaining || '').trim();
      const shortRem = rawRem.startsWith('00:') ? rawRem.slice(3) : rawRem || def.duration;
      if ((rawRem === '00:00:00' || shortRem === '00:00') && !clock?.extrapolating) {
        status = 'completed';
        remaining = '00:00';
      } else if (clock?.extrapolating) {
        status = 'live';
        remaining = shortRem;
        clockUtc = clock.utc || null;
        extrapolating = true;
      } else {
        status = 'paused';
        remaining = shortRem;
        clockUtc = clock?.utc || null;
        extrapolating = false;
      }
    }

    return {
      part: def.part,
      id: def.id,
      status,
      duration: def.duration,
      remaining,
      clockUtc,
      extrapolating,
      cutoffPos: def.cutoffPos,
      note: def.note,
      fastestLap: bestDisplay,
      fastestAcro: bestAcro,
    };
  });
}

// Fetch live keyframe snapshot from Formula 1's keyless SignalR Core endpoint over HTTP LongPolling
async function fetchF1SignalRSnapshot({ force = false } = {}) {
  const now = Date.now();
  if (signalrCache.snapshot && now - signalrCache.ts < (force ? 4000 : 11_000)) {
    return signalrCache.snapshot;
  }
  return coalesce('f1-signalr-snapshot', async () => {
    let baseUrl = '';
    let cookieHdr = '';
    try {
      const negRes = await fetchSignalRStep(
        `${F1_SIGNALR_BASE}/negotiate?negotiateVersion=1`,
        {
          method: 'POST',
          headers: { 'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json' },
        },
        3200,
      );
      if (!negRes.ok) return signalrCache.snapshot;

      const setCookies = negRes.headers.getSetCookie?.() || [negRes.headers.get('set-cookie')];
      cookieHdr = setCookies
        .filter(Boolean)
        .map((c) => c.split(';')[0])
        .join('; ');

      const neg = await negRes.json();
      const token = encodeURIComponent(neg.connectionToken || neg.connectionId || '');
      if (!token) return signalrCache.snapshot;

      baseUrl = `${F1_SIGNALR_BASE}?id=${token}`;
      const baseHeaders = {
        'User-Agent': 'Mozilla/5.0',
        ...(cookieHdr ? { Cookie: cookieHdr } : {}),
      };
      const postHeaders = {
        ...baseHeaders,
        'Content-Type': 'text/plain;charset=UTF-8',
      };

      const initPoll = fetchSignalRStep(`${baseUrl}&_=${Date.now()}`, { headers: baseHeaders }, 3200).then((r) =>
        r.text(),
      );
      await fetchSignalRStep(
        baseUrl,
        {
          method: 'POST',
          headers: postHeaders,
          body: JSON.stringify({ protocol: 'json', version: 1 }) + RECORD_SEP,
        },
        2800,
      );
      await initPoll;

      const subPoll = fetchSignalRStep(
        `${baseUrl}&_=${Date.now() + 1}`,
        { headers: baseHeaders },
        3800,
      ).then((r) => r.text());

      await fetchSignalRStep(
        baseUrl,
        {
          method: 'POST',
          headers: postHeaders,
          body:
            JSON.stringify({
              type: 1,
              invocationId: '1',
              target: 'Subscribe',
              arguments: [
                [
                  'SessionInfo',
                  'SessionStatus',
                  'TrackStatus',
                  'LapCount',
                  'ExtrapolatedClock',
                  'TimingData',
                  'TimingAppData',
                  'TimingStats',
                  'WeatherData',
                  'DriverList',
                  'RaceControlMessages',
                  'TeamRadio',
                ],
              ],
            }) + RECORD_SEP,
        },
        2800,
      );

      let snapshot = null;
      for (let i = 0; i < 3 && !snapshot; i++) {
        const txt =
          i === 0
            ? await subPoll
            : await fetchSignalRStep(
                `${baseUrl}&_=${Date.now() + 2 + i}`,
                { headers: baseHeaders },
                2500,
              ).then((r) => r.text());

        for (const frame of String(txt || '').split(RECORD_SEP)) {
          if (!frame.trim()) continue;
          const msg = JSON.parse(frame);
          if (msg.type === 3 && msg.invocationId === '1' && msg.result) {
            snapshot = msg.result;
            break;
          }
        }
      }

      if (snapshot?.SessionInfo) {
        signalrCache = { ts: Date.now(), snapshot };
        return snapshot;
      }
      return signalrCache.snapshot;
    } catch {
      return signalrCache.snapshot;
    } finally {
      if (baseUrl) {
        fetch(baseUrl, {
          method: 'DELETE',
          headers: {
            'User-Agent': 'Mozilla/5.0',
            ...(cookieHdr ? { Cookie: cookieHdr } : {}),
          },
        }).catch(() => {});
      }
    }
  });
}

async function fetchEspnCircuitLaps(eventId) {
  if (!eventId) return null;
  if (circuitLapsCache.eventId === eventId && circuitLapsCache.totalLaps != null) {
    return circuitLapsCache.totalLaps;
  }
  return coalesce(`espn-circuit-${eventId}`, async () => {
    const evJson = await fetchJsonSafe(ESPN_CORE_EVENT_URL(eventId), 3000, 0);
    const circuitRef = evJson?.circuit?.$ref
      ? String(evJson.circuit.$ref).replace(/^http:/, 'https:')
      : '';
    if (!circuitRef) return null;
    const cJson = await fetchJsonSafe(circuitRef, 3000, 0);
    const laps = Number(cJson?.laps) || null;
    if (laps) circuitLapsCache = { eventId, totalLaps: laps };
    return laps;
  });
}

function parseSignalRTelemetry(snapshot, espnActive, fallbackStatus) {
  const sInfo = snapshot?.SessionInfo || {};
  const code = shortSessionCode(sInfo.Name || sInfo.Type || '', '');
  const rawSesStatus = String(snapshot?.SessionStatus?.Status || sInfo.SessionStatus || '').toLowerCase();
  const isFinished =
    fallbackStatus === 'finished' ||
    rawSesStatus === 'finalised' ||
    rawSesStatus === 'ends' ||
    String(sInfo?.ArchiveStatus?.Status || '').toLowerCase() === 'complete';
  const status = isFinished ? 'finished' : 'live';
  const isRaceOrSprint = code === 'RACE' || code === 'SPR';
  const isQuali = code === 'QUAL' || code === 'SQ';

  const tdLines = snapshot?.TimingData?.Lines || {};
  const appLines = snapshot?.TimingAppData?.Lines || {};
  const statLines = snapshot?.TimingStats?.Lines || {};
  const drvList = snapshot?.DriverList || {};
  const espnByNum = new Map();
  for (const ed of espnActive?.drivers || []) {
    if (ed.num) espnByNum.set(ed.num, ed);
  }

  const allNums = new Set([...Object.keys(tdLines), ...Object.keys(drvList)].filter((k) => k !== '_kf'));
  const rawDrivers = [];

  for (const num of allNums) {
    const td = tdLines[num] || {};
    const app = appLines[num] || {};
    const tst = statLines[num] || {};
    const dl = drvList[num] || {};
    const ed = espnByNum.get(String(num)) || {};

    const pos = Number(td.Position) || Number(td.Line) || Number(ed.pos) || 99;
    const rawTeam = dl.TeamName || ed.team || '';
    const team = canonicalTeamLabel(rawTeam);
    const name = ed.name || formatDriverFullName(dl.FullName || dl.BroadcastName || `Driver #${num}`);
    const acro = cleanAcro(dl.Tla || ed.acro, name);
    const colour = colourForManufacturer(team, dl.TeamColour || ed.colour);

    // Stints & current tyre compound + age
    const rawStints = toOrderedArray(app.Stints);
    let runningLapCursor = 1;
    const stints = rawStints.map((st, idx) => {
      const count = Number(st?.TotalLaps) || 0;
      const startLaps = Number(st?.StartLaps) || 0;
      const stintLaps = Math.max(0, count - startLaps) || count;
      const lapStart = runningLapCursor;
      const lapEnd = Math.max(lapStart, lapStart + Math.max(stintLaps, 1) - 1);
      runningLapCursor = lapEnd + 1;
      return {
        stintNumber: idx + 1,
        compound: String(st?.Compound || 'UNKNOWN').toUpperCase(),
        lapStart,
        lapEnd,
        laps: count,
        tyreAge: count,
        isNew: st?.New === true || st?.New === 'true',
      };
    });
    const lastStint = stints[stints.length - 1] || null;

    // Qualifying segment bests (Q1 / Q2 / Q3)
    const bestTimesArr = toOrderedArray(td.BestLapTimes);
    const q1 = String(bestTimesArr[0]?.Value || '').trim();
    const q2 = String(bestTimesArr[1]?.Value || '').trim();
    const q3 = String(bestTimesArr[2]?.Value || '').trim();

    const bestLapDisplay = String(td.BestLapTime?.Value || q3 || q2 || q1 || ed.bestLapDisplay || '').trim();
    const bestLapSec = parseLapStringSec(bestLapDisplay);
    const bestLapNum = Number(td.BestLapTime?.Lap) || Number(tst?.PersonalBestLapTime?.Lap) || null;
    const isOverallFastestLap = Number(tst?.PersonalBestLapTime?.Position) === 1 && Boolean(bestLapDisplay);

    const lastLapDisplay = String(td.LastLapTime?.Value || '').trim();
    const lastLapOverallBest = Boolean(td.LastLapTime?.OverallFastest);
    const lastLapPersonalBest = Boolean(td.LastLapTime?.PersonalFastest);

    // Sectors (live Value, falling back to PreviousValue so sectors remain readable throughout the lap)
    const secArr = toOrderedArray(td.Sectors);
    const bestSecArr = toOrderedArray(tst.BestSectors);
    const s1 = String(secArr[0]?.Value || secArr[0]?.PreviousValue || bestSecArr[0]?.Value || '').trim();
    const s2 = String(secArr[1]?.Value || secArr[1]?.PreviousValue || bestSecArr[1]?.Value || '').trim();
    const s3 = String(secArr[2]?.Value || secArr[2]?.PreviousValue || bestSecArr[2]?.Value || '').trim();
    const purpleS1 = Boolean(secArr[0]?.OverallFastest || Number(bestSecArr[0]?.Position) === 1);
    const purpleS2 = Boolean(secArr[1]?.OverallFastest || Number(bestSecArr[1]?.Position) === 1);
    const purpleS3 = Boolean(secArr[2]?.OverallFastest || Number(bestSecArr[2]?.Position) === 1);
    const greenS1 = !purpleS1 && Boolean(secArr[0]?.PersonalFastest);
    const greenS2 = !purpleS2 && Boolean(secArr[1]?.PersonalFastest);
    const greenS3 = !purpleS3 && Boolean(secArr[2]?.PersonalFastest);

    // Speed trap
    const topSpeed =
      Math.max(
        Number(td.Speeds?.ST?.Value) || 0,
        Number(tst.BestSpeeds?.ST?.Value) || 0,
        Number(td.Speeds?.FL?.Value) || 0,
        Number(td.Speeds?.I2?.Value) || 0,
      ) || null;

    // Intervals & Leader Gaps
    const sessionPartIdx = Math.max(0, (Number(snapshot?.TimingData?.SessionPart) || 1) - 1);
    const partStats = toOrderedArray(td.Stats)[sessionPartIdx] || {};
    let rawInt = '';
    let rawGap = '';
    if (isRaceOrSprint) {
      rawInt = pos === 1 ? '' : String(td.IntervalToPositionAhead?.Value || '');
      rawGap = pos === 1 ? '' : String(td.GapToLeader || '');
    } else {
      rawGap =
        pos === 1
          ? ''
          : String(
              partStats?.TimeDiffToFastest ||
                td.TimeDiffToFastest ||
                td.GapToLeader ||
                '',
            );
      rawInt =
        pos === 1
          ? ''
          : String(
              partStats?.TimeDifftoPositionAhead ||
                td.TimeDiffToPositionAhead ||
                rawGap ||
                '',
            );
    }

    const intervalDisplay = pos === 1 ? '' : formatGapToken(rawInt);
    const gapToLeaderDisplay = pos === 1 ? '' : formatGapToken(rawGap);
    const intSec = parseGapSeconds(rawInt);

    const inPit = Boolean(td.InPit);
    const pitOut = Boolean(td.PitOut);
    const retired = Boolean(td.Retired);
    const stopped = Boolean(td.Stopped);
    const knockedOut = Boolean(td.KnockedOut);
    const inDrs = Boolean(isRaceOrSprint && pos > 1 && intSec != null && intSec > 0 && intSec < 1.0 && !inPit && !retired);
    const catching = Boolean(td.IntervalToPositionAhead?.Catching);

    const gridPos = Number(app.GridPos) || null;
    const posDelta = isRaceOrSprint && gridPos && pos < 90 ? gridPos - pos : 0;
    const parsedTdLaps = td.NumberOfLaps != null && td.NumberOfLaps !== '' ? Number(td.NumberOfLaps) : NaN;
    const laps = Number.isFinite(parsedTdLaps) ? parsedTdLaps : Number(ed.laps) || 0;
    const pitStops = Number(td.NumberOfPitStops) || (isRaceOrSprint && stints.length > 1 ? stints.length - 1 : 0);

    let statusText = '';
    if (retired) statusText = 'DNF';
    else if (stopped) statusText = 'Stopped';
    else if (inPit) statusText = 'In Pit';
    else if (pitOut) statusText = 'Out Lap';
    else if (isQuali && knockedOut) statusText = 'Out';

    rawDrivers.push({
      pos,
      num: String(num),
      name,
      acro,
      team,
      colour,
      headshot: ed.headshot || dl.HeadshotUrl || '',
      flag: ed.flag || '',
      lastLapDisplay,
      lastLapOverallBest,
      lastLapPersonalBest,
      bestLapDisplay,
      bestLapSec,
      bestLapNum,
      isOverallFastestLap,
      intervalDisplay,
      gapToLeaderDisplay,
      gapDisplay: isRaceOrSprint ? intervalDisplay || gapToLeaderDisplay : gapToLeaderDisplay || intervalDisplay,
      catching,
      inDrs,
      q1,
      q2,
      q3,
      gridPos,
      posDelta,
      laps,
      pitStops,
      inPit,
      pitOut,
      retired,
      stopped,
      knockedOut,
      statusText,
      s1,
      s2,
      s3,
      purpleS1,
      purpleS2,
      purpleS3,
      greenS1,
      greenS2,
      greenS3,
      topSpeed,
      currentCompound: lastStint?.compound || '',
      tyreAge: lastStint?.laps ?? null,
      stints,
    });
  }

  rawDrivers.sort((a, b) => a.pos - b.pos);

  // Fill single-lap gaps for Practice /Quali if SignalR TimeDiffToFastest was blank
  if (!isRaceOrSprint) {
    const validSecs = rawDrivers.map((d) => d.bestLapSec).filter((v) => v != null && Number.isFinite(v));
    const fastest = validSecs.length ? Math.min(...validSecs) : null;
    if (fastest != null) {
      for (let i = 0; i < rawDrivers.length; i++) {
        const d = rawDrivers[i];
        if (d.pos > 1 && !d.gapToLeaderDisplay && d.bestLapSec != null) {
          const diff = d.bestLapSec - fastest;
          if (diff > 0.0005) {
            d.gapToLeaderDisplay = `+${diff.toFixed(3)}s`;
            d.gapDisplay = d.gapToLeaderDisplay;
          }
        }
      }
    }
  }

  // Weather
  const wRaw = snapshot?.WeatherData;
  const weather = wRaw
    ? {
        airTemp: fmtFiniteFixed(wRaw.AirTemp, 1),
        trackTemp: fmtFiniteFixed(wRaw.TrackTemp, 1),
        humidity: Number.isFinite(Number(wRaw.Humidity)) ? Math.round(Number(wRaw.Humidity)) : null,
        windSpeed: fmtFiniteFixed(wRaw.WindSpeed, 1),
        rainfall: Number(wRaw.Rainfall) > 0,
      }
    : null;

  // Race Control messages (newest first, up to 30)
  const rawMsgs = toOrderedArray(snapshot?.RaceControlMessages?.Messages);
  const raceControl = rawMsgs
    .slice(-30)
    .reverse()
    .map((rc, idx) => {
      const utcRaw = String(rc?.Utc || '').trim();
      const isoDate = utcRaw && !utcRaw.endsWith('Z') ? `${utcRaw}Z` : utcRaw;
      return {
        id: `rc-${idx}-${isoDate}`,
        date: isoDate,
        lap: rc?.Lap || null,
        category: rc?.Category || 'Track',
        flag: rc?.Flag || '',
        scope: rc?.Scope || '',
        message: rc?.Message || '',
      };
    })
    .filter((rc) => rc.message);

  // Playable Live Team Radio MP3s (newest first, up to 14)
  const staticPath = String(sInfo.Path || '');
  const rawCaptures = toOrderedArray(snapshot?.TeamRadio?.Captures);
  const byNum = new Map(rawDrivers.map((d) => [d.num, d]));
  const teamRadio = staticPath
    ? rawCaptures
        .slice(-14)
        .reverse()
        .map((tr, idx) => {
          const num = String(tr?.RacingNumber || '');
          const d = byNum.get(num) || {};
          const utcRaw = String(tr?.Utc || '').trim();
          const isoDate = utcRaw && !utcRaw.endsWith('Z') ? `${utcRaw}Z` : utcRaw;
          const relPath = String(tr?.Path || '').replace(/^\//, '');
          return {
            id: `tr-${idx}-${num}-${isoDate}`,
            num,
            name: d.name || `Driver #${num}`,
            acro: d.acro || `#${num}`,
            team: d.team || '',
            colour: d.colour || '0D9488',
            date: isoDate,
            url: relPath ? `${F1_STATIC_BASE}${staticPath}${relPath}` : '',
          };
        })
        .filter((tr) => tr.url)
    : [];

  // Session Metadata (LapCount, Clock, TrackStatus, Qualifying Parts)
  const lapCurrent =
    Number(snapshot?.LapCount?.CurrentLap) ||
    rawDrivers.reduce((mx, d) => Math.max(mx, d.laps || 0), 0) ||
    null;
  const lapTotal = Number(snapshot?.LapCount?.TotalLaps) || null;
  const rawClock = snapshot?.ExtrapolatedClock || null;
  const clock = rawClock?.Remaining
    ? {
        remaining: String(rawClock.Remaining),
        utc: rawClock.Utc || new Date().toISOString(),
        extrapolating: Boolean(rawClock.Extrapolating),
      }
    : null;

  const trackStatus = mapTrackStatus(snapshot?.TrackStatus, status === 'finished');
  const sessionPart = Number(snapshot?.TimingData?.SessionPart) || null;
  const qualifyingParts = buildQualifyingParts(code, status, sessionPart, clock, rawDrivers);

  const flHolder =
    rawDrivers.find((d) => d.isOverallFastestLap) ||
    [...rawDrivers]
      .filter((d) => d.bestLapSec != null)
      .sort((a, b) => a.bestLapSec - b.bestLapSec)[0] ||
    null;

  return {
    code,
    status,
    meetingName: sInfo?.Meeting?.Name || espnActive?.meetingName || 'Grand Prix',
    officialName: sInfo?.Meeting?.OfficialName || sInfo?.Meeting?.Name || 'Grand Prix',
    location: sInfo?.Meeting?.Location || espnActive?.location || '',
    country:
      sInfo?.Meeting?.Country?.Name === 'United Arab Emirates'
        ? 'UAE'
        : sInfo?.Meeting?.Country?.Name || '',
    weather,
    drivers: rawDrivers,
    raceControl,
    teamRadio,
    sessionMeta: {
      lapCount: isRaceOrSprint ? { current: lapCurrent, total: lapTotal } : null,
      clock,
      trackStatus,
      sessionPart,
      qualifyingParts,
      fastestLap: flHolder?.bestLapDisplay
        ? {
            acro: flHolder.acro,
            name: flHolder.name,
            time: flHolder.bestLapDisplay,
            lap: flHolder.bestLapNum,
          }
        : null,
    },
  };
}

function normalizeEspnEvent(ev) {
  const abbr = ev?.competitionType?.abbreviation || ev?.competitionTypeAbbreviation || '';
  const text = ev?.competitionType?.text || '';
  const code = shortSessionCode(text, abbr);
  const rawState = String(ev?.status || ev?.fullStatus?.type?.state || 'pre').toLowerCase();
  const status = rawState === 'in' ? 'live' : rawState === 'post' ? 'finished' : 'upcoming';

  const competitors =
    status === 'upcoming' ? [] : Array.isArray(ev?.competitors) ? ev.competitors : [];
  const drivers = competitors
    .map((c, idx) => {
      const place = Number(c?.place) || Number(c?.order) || idx + 1;
      const num = String(c?.vehicle?.number || '');
      const fullName = c?.displayName || c?.name || 'Driver';
      const acro = cleanAcro('', fullName);
      const team = canonicalTeamLabel(c?.vehicle?.manufacturer || '');
      const rawBehind = String(c?.behindTime || '').trim();
      const gapDisplay =
        rawBehind && /^[+-]?\d/.test(rawBehind) && !/[a-z]/i.test(rawBehind)
          ? `${rawBehind}s`
          : rawBehind ||
            (Number(c?.behindLaps) > 0
              ? `+${c.behindLaps} ${Number(c.behindLaps) === 1 ? 'Lap' : 'Laps'}`
              : '');
      const rawStatusText = String(c?.status?.displayValue || '').trim();
      const bestLapDisplay = c?.time || '';
      return {
        pos: place,
        num,
        name: fullName,
        acro,
        team,
        colour: colourForManufacturer(team, c?.vehicle?.teamColor),
        headshot: c?.headshot || '',
        flag: c?.logo || '',
        lastLapDisplay: '',
        lastLapOverallBest: false,
        lastLapPersonalBest: false,
        bestLapDisplay,
        bestLapSec: parseLapStringSec(bestLapDisplay),
        bestLapNum: null,
        isOverallFastestLap: false,
        intervalDisplay: place === 1 ? '' : gapDisplay,
        gapToLeaderDisplay: place === 1 ? '' : gapDisplay,
        gapDisplay,
        catching: false,
        inDrs: false,
        q1: '',
        q2: '',
        q3: '',
        gridPos: c?.startOrder != null && Number(c.startOrder) > 0 ? Number(c.startOrder) : null,
        posDelta:
          c?.startOrder != null && Number(c.startOrder) > 0 ? Number(c.startOrder) - place : 0,
        laps: Number(c?.laps) || Number(c?.status?.period) || 0,
        pitStops: 0,
        inPit: false,
        pitOut: false,
        retired: /retired|dnf|did not start/i.test(rawStatusText),
        stopped: false,
        knockedOut: false,
        statusText: rawStatusText === 'Classified' || rawStatusText === 'On Track' ? '' : rawStatusText,
        s1: '',
        s2: '',
        s3: '',
        purpleS1: false,
        purpleS2: false,
        purpleS3: false,
        greenS1: false,
        greenS2: false,
        greenS3: false,
        topSpeed: null,
        currentCompound: '',
        tyreAge: null,
        stints: [],
      };
    })
    .sort((a, b) => a.pos - b.pos);

  return {
    eventId: String(ev?.id || ''),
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
  const cachedTtl = cached?.data?.activeSession?.status === 'live' ? 10 * 1000 : 40 * 1000;
  if (!force && cached && Date.now() - cached.ts < cachedTtl) {
    return cached.data;
  }

  // 1) Fetch ESPN header + OpenF1 meeting metadata
  const needMeetingMeta =
    Date.now() - meetingMetaCache.ts > 5 * 60 * 1000 || !meetingMetaCache.openSessionList.length;
  const [espnJson, openMeetings, openSessions] = await Promise.all([
    fetchJsonSafe(ESPN_F1_HEADER_URL, 4500, 1),
    needMeetingMeta
      ? fetchJsonSafe(`${OPENF1_BASE}/meetings?meeting_key=latest`, 3500, 0)
      : Promise.resolve([meetingMetaCache.openMeeting]),
    needMeetingMeta
      ? fetchJsonSafe(`${OPENF1_BASE}/sessions?meeting_key=latest`, 3500, 0)
      : Promise.resolve(meetingMetaCache.openSessionList),
  ]);

  const now = Date.now();
  const espnEvents = (espnJson?.sports?.[0]?.leagues?.[0]?.events || []).map(normalizeEspnEvent);
  const rawOpenMeeting =
    Array.isArray(openMeetings) && openMeetings[0] ? openMeetings[0] : meetingMetaCache.openMeeting;
  const rawOpenSessions =
    Array.isArray(openSessions) && openSessions.length ? openSessions : meetingMetaCache.openSessionList;
  if (rawOpenMeeting && rawOpenSessions.length && needMeetingMeta) {
    meetingMetaCache = { ts: now, openMeeting: rawOpenMeeting, openSessionList: rawOpenSessions };
  }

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

  const openByCode = new Map();
  for (const s of openSessionList) {
    const code = shortSessionCode(s.session_name || s.session_type, '');
    openByCode.set(code, s);
  }

  const codesOrder = ['FP1', 'FP2', 'FP3', 'SQ', 'SPR', 'QUAL', 'RACE'];
  const allCodes = new Set([...activeEspnEvents.map((e) => e.code), ...openByCode.keys()]);

  const sessions = [...allCodes]
    .sort((a, b) => {
      const ia = codesOrder.indexOf(a);
      const ib = codesOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map((code) => {
      const espnEv = activeEspnEvents.find((e) => e.code === code);
      const openEv = openByCode.get(code);
      const startMs = openEv?.date_start
        ? Date.parse(openEv.date_start)
        : espnEv?.date
          ? Date.parse(espnEv.date)
          : NaN;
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
      sessionMeta: null,
      weather: null,
      drivers: [],
      raceControl: [],
      teamRadio: [],
    };
    setBoundedCache(cacheKey, { ts: now, data: closedResult });
    return closedResult;
  }

  const requestedCode = safeCode;
  const explicitHit = requestedCode ? sessions.find((s) => s.code === requestedCode) || null : null;

  if ((requestedCode && !explicitHit) || explicitHit?.status === 'upcoming') {
    const upCode = explicitHit?.code || requestedCode;
    const rawCountry = openMeeting?.country_name || '';
    const upcomingResult = {
      telemetryClosed: false,
      raceEndTime: Number.isFinite(resolvedRaceEndMs) ? new Date(resolvedRaceEndMs).toISOString() : null,
      meetingName:
        openMeeting?.meeting_name || activeEspnEvents[0]?.meetingName || 'Grand Prix Weekend',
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
      sessionMeta: {
        lapCount: null,
        clock: null,
        trackStatus: null,
        sessionPart: null,
        qualifyingParts: buildQualifyingParts(upCode, 'upcoming', 1, null, []),
        fastestLap: null,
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
  const anyLiveOnWeekend = sessions.some((s) => s.status === 'live');

  // 2) Tier 1: Try Official F1 SignalR Core Live Snapshot whenever session is live or latest session
  const latestStartedSession = [...sessions]
    .reverse()
    .find((s) => s.status === 'live' || s.status === 'finished');
  const shouldTrySignalR =
    activeSessionMeta?.status === 'live' || latestStartedSession?.code === activeCode;

  if (shouldTrySignalR) {
    const snap = await fetchF1SignalRSnapshot({ force });
    const snapCode = snap?.SessionInfo
      ? shortSessionCode(snap.SessionInfo.Name || snap.SessionInfo.Type || '', '')
      : '';
    if (snap && snapCode === activeCode && Object.keys(snap?.TimingData?.Lines || {}).length > 0) {
      const parsed = parseSignalRTelemetry(snap, espnActive, activeSessionMeta?.status);
      if (parsed.drivers.length > 0) {
        // Ensure totalLaps is filled if SignalR LapCount omitted TotalLaps
        if (
          (activeCode === 'RACE' || activeCode === 'SPR') &&
          parsed.sessionMeta?.lapCount &&
          !parsed.sessionMeta.lapCount.total &&
          espnActive?.eventId
        ) {
          const totalLaps = await fetchEspnCircuitLaps(espnActive.eventId);
          if (totalLaps) parsed.sessionMeta.lapCount.total = totalLaps;
        }

        const liveResult = {
          telemetryClosed: false,
          raceEndTime: Number.isFinite(resolvedRaceEndMs)
            ? new Date(resolvedRaceEndMs).toISOString()
            : null,
          meetingName: parsed.meetingName,
          officialName: parsed.officialName,
          location: parsed.location,
          country: parsed.country,
          sessions: sessions.map((s) =>
            s.code === activeCode ? { ...s, status: parsed.status } : s,
          ),
          activeSession: {
            code: activeCode,
            name: activeSessionMeta?.name || fullSessionLabel(activeCode, ''),
            status: parsed.status,
            date: activeSessionMeta?.date || '',
            sessionKey: openActive?.session_key || null,
            hasOpenTelemetry: true,
            source: 'f1-live',
          },
          sessionMeta: parsed.sessionMeta,
          weather: parsed.weather,
          drivers: parsed.drivers,
          raceControl: parsed.raceControl,
          teamRadio: parsed.teamRadio,
        };
        setBoundedCache(cacheKey, { ts: Date.now(), data: liveResult });
        setBoundedCache(activeCode, { ts: Date.now(), data: liveResult });
        return liveResult;
      }
    }
  }

  // 3) Tier 2: OpenF1 Archive (skip during live weekend sessions because OpenF1 returns 401 while any session is live)
  const targetSessionKey = !anyLiveOnWeekend ? openActive?.session_key || null : null;
  let openDrivers = null;
  let openLaps = null;
  let openStints = null;
  let openWeather = null;
  let openRaceControl = null;
  let openRadio = null;

  if (targetSessionKey != null) {
    if (needMeetingMeta) await sleep(250);
    [openDrivers, openLaps, openStints] = await Promise.all([
      fetchJsonSafe(`${OPENF1_BASE}/drivers?session_key=${targetSessionKey}`, 3500, 0),
      fetchJsonSafe(`${OPENF1_BASE}/laps?session_key=${targetSessionKey}`, 4000, 0),
      fetchJsonSafe(`${OPENF1_BASE}/stints?session_key=${targetSessionKey}`, 3500, 0),
    ]);
    await sleep(250);
    [openWeather, openRaceControl, openRadio] = await Promise.all([
      fetchJsonSafe(`${OPENF1_BASE}/weather?session_key=${targetSessionKey}`, 3000, 0),
      fetchJsonSafe(`${OPENF1_BASE}/race_control?session_key=${targetSessionKey}`, 3500, 0),
      fetchJsonSafe(`${OPENF1_BASE}/team_radio?session_key=${targetSessionKey}`, 3000, 0),
    ]);
  }

  // Optional Qualifying Q1/Q2/Q3 enrichment when viewing completed Qualifying
  const archiveQualiByNum = new Map();
  const archiveQualiByAcro = new Map();
  if (activeCode === 'QUAL' && activeSessionMeta?.status === 'finished') {
    const jQuali = await fetchJsonSafe(JOLPICA_LAST_QUALI_URL, 2800, 0);
    const jRace = jQuali?.MRData?.RaceTable?.Races?.[0] || null;
    const activeLocNorm = String(espnActive?.location || openMeeting?.location || '').toLowerCase();
    const activeNameNorm = String(espnActive?.meetingName || openMeeting?.meeting_name || '').toLowerCase();
    const jLocNorm = String(jRace?.Circuit?.Location?.locality || '').toLowerCase();
    const jNameNorm = String(jRace?.raceName || '').toLowerCase();
    const isSameMeeting =
      Boolean(jRace) &&
      ((activeLocNorm && jLocNorm && (activeLocNorm.includes(jLocNorm) || jLocNorm.includes(activeLocNorm))) ||
        (activeNameNorm && jNameNorm && (activeNameNorm.includes(jNameNorm) || jNameNorm.includes(activeNameNorm))));

    if (isSameMeeting) {
      for (const qr of jRace?.QualifyingResults || []) {
        const qEntry = {
          q1: String(qr?.Q1 || ''),
          q2: String(qr?.Q2 || ''),
          q3: String(qr?.Q3 || ''),
        };
        const pNum = String(qr?.Driver?.permanentNumber || qr?.number || '');
        const code = String(qr?.Driver?.code || '').toUpperCase();
        if (pNum) archiveQualiByNum.set(pNum, qEntry);
        if (code) archiveQualiByAcro.set(code, qEntry);
      }
    } else if (espnActive?.eventId) {
      // Jolpica hasn't indexed this weekend's Qualifying yet — pull Q1/Q2/Q3 directly from ESPN Core!
      const coreEv = await fetchJsonSafe(ESPN_CORE_EVENT_URL(espnActive.eventId), 3000, 0);
      const qualComp = (coreEv?.competitions || []).find(
        (c) => String(c?.type?.abbreviation || '').toUpperCase() === 'QUAL',
      );
      const compList = Array.isArray(qualComp?.competitors) ? qualComp.competitors : [];
      await Promise.all(
        compList.map(async (comp) => {
          const num = String(comp?.vehicle?.number || '');
          const statUrl = comp?.statistics?.$ref
            ? String(comp.statistics.$ref).replace(/^http:/, 'https:')
            : '';
          if (!num || !statUrl) return;
          const stJson = await fetchJsonSafe(statUrl, 2800, 0);
          const stats = stJson?.splits?.categories?.[0]?.stats || [];
          const pickQ = (sName) => {
            const hit = stats.find((x) => x.name === sName);
            const dv = String(hit?.displayValue || '').trim();
            return dv && dv !== '0.000' && dv !== '0' && dv !== '-' ? dv : '';
          };
          const qEntry = {
            q1: pickQ('qual1TimeMS'),
            q2: pickQ('qual2TimeMS'),
            q3: pickQ('qual3TimeMS'),
          };
          if (qEntry.q1 || qEntry.q2 || qEntry.q3) {
            archiveQualiByNum.set(num, qEntry);
          }
        }),
      );
    }
  }

  const driverMetaByNum = new Map();
  for (const d of Array.isArray(openDrivers) ? openDrivers : []) {
    const num = String(d.driver_number || '');
    if (!num) continue;
    const team = canonicalTeamLabel(d.team_name || '');
    driverMetaByNum.set(num, {
      num,
      name: d.full_name || d.broadcast_name || `Driver #${num}`,
      acro: cleanAcro(d.name_acronym, d.full_name),
      team,
      colour: colourForManufacturer(team, d.team_colour),
      headshot: d.headshot_url || '',
    });
  }

  const stintsByNum = new Map();
  for (const st of Array.isArray(openStints) ? openStints : []) {
    const num = String(st.driver_number || '');
    if (!num) continue;
    if (!stintsByNum.has(num)) stintsByNum.set(num, []);
    const lapStart = Number(st.lap_start) || 1;
    const lapEnd = Number(st.lap_end) || lapStart;
    stintsByNum.get(num).push({
      stintNumber: Number(st.stint_number) || 1,
      compound: String(st.compound || 'UNKNOWN').toUpperCase(),
      lapStart,
      lapEnd,
      laps: Math.max(1, lapEnd - lapStart + 1),
      tyreAge: Number(st.tyre_age_at_start || 0) + Math.max(1, lapEnd - lapStart + 1),
    });
  }
  for (const list of stintsByNum.values()) {
    list.sort((a, b) => a.stintNumber - b.stintNumber);
  }

  const lapStatsByNum = new Map();
  let overallBestLap = Infinity;
  let overallBestLapNum = null;
  let overallBestDriverNum = '';
  let overallBestS1 = Infinity;
  let overallBestS2 = Infinity;
  let overallBestS3 = Infinity;

  for (const lap of Array.isArray(openLaps) ? openLaps : []) {
    const num = String(lap.driver_number || '');
    if (!num) continue;
    if (!lapStatsByNum.has(num)) {
      lapStatsByNum.set(num, {
        bestLapSec: Infinity,
        bestLapNum: null,
        lastLapSec: null,
        lastLapNo: -1,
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
    if (Number.isFinite(dur) && dur > 20) {
      if (dur < st.bestLapSec) {
        st.bestLapSec = dur;
        st.bestLapNum = lapNo || null;
      }
      if (dur < overallBestLap) {
        overallBestLap = dur;
        overallBestLapNum = lapNo || null;
        overallBestDriverNum = num;
      }
      if (lapNo >= st.lastLapNo) {
        st.lastLapNo = lapNo;
        st.lastLapSec = dur;
      }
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

  let drivers = [];
  const hasOpenTelemetry = lapStatsByNum.size > 0;
  const isRaceOrSprint = activeCode === 'RACE' || activeCode === 'SPR';

  if (espnActive?.drivers?.length) {
    drivers = espnActive.drivers.map((ed) => {
      const oMeta = driverMetaByNum.get(ed.num);
      const oLap = lapStatsByNum.get(ed.num);
      const stints = stintsByNum.get(ed.num) || [];
      const lastStint = stints[stints.length - 1] || null;
      const bestLapSec =
        oLap && Number.isFinite(oLap.bestLapSec) ? oLap.bestLapSec : ed.bestLapSec;
      const lastLapDisplay =
        oLap && Number.isFinite(oLap.lastLapSec) ? formatLapDuration(oLap.lastLapSec) : '';
      const qSplits =
        archiveQualiByNum.get(ed.num) || archiveQualiByAcro.get(oMeta?.acro || ed.acro) || null;
      const bestLapDisplay =
        (isRaceOrSprint && bestLapSec ? formatLapDuration(bestLapSec) : '') ||
        qSplits?.q3 ||
        qSplits?.q2 ||
        qSplits?.q1 ||
        ed.bestLapDisplay ||
        (bestLapSec ? formatLapDuration(bestLapSec) : '');

      return {
        ...ed,
        name: ed.name || oMeta?.name || 'Driver',
        acro: oMeta?.acro || ed.acro,
        team: canonicalTeamLabel(ed.team || oMeta?.team || ''),
        colour: oMeta?.colour || ed.colour,
        headshot: ed.headshot || oMeta?.headshot || '',
        lastLapDisplay,
        lastLapOverallBest: Boolean(
          oLap && Number.isFinite(oLap.lastLapSec) && Math.abs(oLap.lastLapSec - overallBestLap) < 0.0005,
        ),
        lastLapPersonalBest: Boolean(
          oLap &&
            Number.isFinite(oLap.lastLapSec) &&
            Number.isFinite(oLap.bestLapSec) &&
            Math.abs(oLap.lastLapSec - oLap.bestLapSec) < 0.0005,
        ),
        bestLapSec,
        bestLapNum: oLap?.bestLapNum || null,
        bestLapDisplay,
        isOverallFastestLap: ed.num === overallBestDriverNum && Boolean(overallBestDriverNum),
        q1: qSplits?.q1 || '',
        q2: qSplits?.q2 || '',
        q3: qSplits?.q3 || '',
        laps: Math.max(ed.laps || 0, oLap?.laps || 0),
        pitStops: isRaceOrSprint && stints.length > 1 ? stints.length - 1 : ed.pitStops || 0,
        s1: oLap && Number.isFinite(oLap.bestS1) ? formatSectorTime(oLap.bestS1) : '',
        s2: oLap && Number.isFinite(oLap.bestS2) ? formatSectorTime(oLap.bestS2) : '',
        s3: oLap && Number.isFinite(oLap.bestS3) ? formatSectorTime(oLap.bestS3) : '',
        purpleS1: Boolean(oLap && Number.isFinite(oLap.bestS1) && Math.abs(oLap.bestS1 - overallBestS1) < 0.0005),
        purpleS2: Boolean(oLap && Number.isFinite(oLap.bestS2) && Math.abs(oLap.bestS2 - overallBestS2) < 0.0005),
        purpleS3: Boolean(oLap && Number.isFinite(oLap.bestS3) && Math.abs(oLap.bestS3 - overallBestS3) < 0.0005),
        topSpeed: oLap?.topSpeed || null,
        currentCompound: lastStint?.compound || '',
        tyreAge: lastStint?.tyreAge ?? null,
        stints,
      };
    });
  } else if (driverMetaByNum.size > 0) {
    const raw = [];
    for (const [num, meta] of driverMetaByNum.entries()) {
      const oLap = lapStatsByNum.get(num);
      const stints = stintsByNum.get(num) || [];
      const lastStint = stints[stints.length - 1] || null;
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
        lastLapDisplay:
          oLap && Number.isFinite(oLap.lastLapSec) ? formatLapDuration(oLap.lastLapSec) : '',
        lastLapOverallBest: false,
        lastLapPersonalBest: false,
        bestLapSec,
        bestLapNum: oLap?.bestLapNum || null,
        bestLapDisplay: bestLapSec ? formatLapDuration(bestLapSec) : '',
        isOverallFastestLap: num === overallBestDriverNum,
        intervalDisplay: '',
        gapToLeaderDisplay: '',
        gapDisplay: '',
        catching: false,
        inDrs: false,
        q1: '',
        q2: '',
        q3: '',
        gridPos: null,
        posDelta: 0,
        laps: oLap?.laps || 0,
        pitStops: isRaceOrSprint && stints.length > 1 ? stints.length - 1 : 0,
        inPit: false,
        pitOut: false,
        retired: false,
        stopped: false,
        knockedOut: false,
        statusText: '',
        s1: oLap && Number.isFinite(oLap.bestS1) ? formatSectorTime(oLap.bestS1) : '',
        s2: oLap && Number.isFinite(oLap.bestS2) ? formatSectorTime(oLap.bestS2) : '',
        s3: oLap && Number.isFinite(oLap.bestS3) ? formatSectorTime(oLap.bestS3) : '',
        purpleS1: Boolean(oLap && Number.isFinite(oLap.bestS1) && Math.abs(oLap.bestS1 - overallBestS1) < 0.0005),
        purpleS2: Boolean(oLap && Number.isFinite(oLap.bestS2) && Math.abs(oLap.bestS2 - overallBestS2) < 0.0005),
        purpleS3: Boolean(oLap && Number.isFinite(oLap.bestS3) && Math.abs(oLap.bestS3 - overallBestS3) < 0.0005),
        greenS1: false,
        greenS2: false,
        greenS3: false,
        topSpeed: oLap?.topSpeed || null,
        currentCompound: lastStint?.compound || '',
        tyreAge: lastStint?.tyreAge ?? null,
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

  const validBestSecs = drivers
    .map((d) => d.bestLapSec)
    .filter((v) => v != null && Number.isFinite(v));
  const sessionFastestSec = validBestSecs.length ? Math.min(...validBestSecs) : null;

  if (!isRaceOrSprint && sessionFastestSec != null) {
    drivers = drivers.map((d) => {
      if (d.bestLapSec == null || d.pos === 1) return d;
      const diff = d.bestLapSec - sessionFastestSec;
      const deltaStr = diff > 0.0005 ? `+${diff.toFixed(3)}s` : d.gapDisplay;
      return {
        ...d,
        gapToLeaderDisplay: deltaStr,
        gapDisplay: deltaStr,
      };
    });
  }

  // Compute lap count for Race / Sprint fallback
  let fallbackLapCount = null;
  if (isRaceOrSprint) {
    const maxLaps = drivers.reduce((mx, d) => Math.max(mx, d.laps || 0), 0);
    const circuitTotal =
      activeSessionMeta?.status === 'finished' && maxLaps > 0
        ? maxLaps
        : espnActive?.eventId
          ? await fetchEspnCircuitLaps(espnActive.eventId)
          : null;
    fallbackLapCount = { current: maxLaps || null, total: circuitTotal };
  }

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

  const teamRadio = (Array.isArray(openRadio) ? openRadio : [])
    .slice(-14)
    .reverse()
    .map((tr, idx) => {
      const num = String(tr.driver_number || '');
      const meta = driverMetaByNum.get(num) || drivers.find((d) => d.num === num) || {};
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
    openMeeting?.location || openActive?.location || espnActive?.location || '';

  const sessStatus = activeSessionMeta?.status || 'finished';
  const flDriver =
    drivers.find((d) => d.isOverallFastestLap) ||
    [...drivers].filter((d) => d.bestLapSec != null).sort((a, b) => a.bestLapSec - b.bestLapSec)[0] ||
    null;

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
      status: sessStatus,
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
    sessionMeta: {
      lapCount: fallbackLapCount,
      clock: null,
      trackStatus: mapTrackStatus(null, sessStatus === 'finished'),
      sessionPart: sessStatus === 'finished' ? 3 : 1,
      qualifyingParts: buildQualifyingParts(activeCode, sessStatus, 3, null, drivers),
      fastestLap:
        flDriver?.bestLapDisplay && (!isRaceOrSprint || hasOpenTelemetry)
          ? {
              acro: flDriver.acro,
              name: flDriver.name,
              time: flDriver.bestLapDisplay,
              lap: flDriver.bestLapNum || overallBestLapNum,
            }
          : null,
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
