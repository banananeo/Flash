// Helper module for compact F1 Home-Screen Widget & Live Activity summaries.
// Leading `_` = helper module, NOT counted as a separate Vercel serverless function.
import { fetchFreshDriverStandings, fetchFreshSchedule } from './_f1fresh.js';
import { fetchF1Telemetry } from './_f1telemetry.js';

function pickNextRaceFromErgast(scheduleJson) {
  const races = scheduleJson?.MRData?.RaceTable?.Races;
  if (!Array.isArray(races) || !races.length) return null;
  const nowMs = Date.now();
  const sorted = [...races].sort((a, b) => Number(a.round || 0) - Number(b.round || 0));

  for (const r of sorted) {
    const raceMs = Date.parse(`${r.date}T${r.time || '14:00:00Z'}`);
    // Keep active race weekend visible for 4 hours after lights out
    if (Number.isFinite(raceMs) && raceMs + 4 * 3600 * 1000 >= nowMs) {
      const sessions = [
        r.FirstPractice && { code: 'FP1', name: 'Practice 1', ...r.FirstPractice },
        r.SecondPractice && { code: 'FP2', name: 'Practice 2', ...r.SecondPractice },
        r.ThirdPractice && { code: 'FP3', name: 'Practice 3', ...r.ThirdPractice },
        r.SprintQualifying && { code: 'SQ', name: 'Sprint Qualifying', ...r.SprintQualifying },
        r.SprintShootout && { code: 'SQ', name: 'Sprint Qualifying', ...r.SprintShootout },
        r.Sprint && { code: 'SPR', name: 'Sprint', ...r.Sprint },
        r.Qualifying && { code: 'QUAL', name: 'Qualifying', ...r.Qualifying },
        { code: 'RACE', name: 'Grand Prix', date: r.date, time: r.time || '14:00:00Z' },
      ].filter(Boolean);

      const nextSess =
        sessions.find((s) => {
          const ms = Date.parse(`${s.date}T${s.time || '12:00:00Z'}`);
          return Number.isFinite(ms) && ms + 2 * 3600 * 1000 >= nowMs;
        }) || sessions[sessions.length - 1];

      const sessIso = nextSess?.date
        ? `${nextSess.date}T${String(nextSess.time || '14:00:00Z').replace(/Z?$/, 'Z')}`
        : '';

      return {
        season: String(r.season || scheduleJson?.MRData?.RaceTable?.season || ''),
        round: String(r.round || ''),
        raceName: r.raceName || 'Grand Prix',
        circuit: r.Circuit?.circuitName || '',
        country: r.Circuit?.Location?.country || '',
        sessionCode: nextSess?.code || 'RACE',
        sessionName: nextSess?.name || 'Grand Prix',
        sessionStartISO: sessIso,
      };
    }
  }

  const last = sorted[sorted.length - 1];
  return last
    ? {
        season: String(last.season || ''),
        round: String(last.round || ''),
        raceName: last.raceName || 'Season Finale',
        circuit: last.Circuit?.circuitName || '',
        country: last.Circuit?.Location?.country || '',
        sessionCode: 'RACE',
        sessionName: 'Season Complete',
        sessionStartISO: '',
      }
    : null;
}

export async function buildF1WidgetSummary() {
  try {
    const [telemRes, schedRes] = await Promise.allSettled([
      fetchF1Telemetry({ sessionCode: '', force: false }),
      fetchFreshSchedule({ force: false }),
    ]);

    const telem = telemRes.status === 'fulfilled' ? telemRes.value : null;
    const sched = schedRes.status === 'fulfilled' ? schedRes.value : null;
    const nextRace = pickNextRaceFromErgast(sched);

    if (telem && !telem.telemetryClosed && Array.isArray(telem.drivers) && telem.drivers.length > 0) {
      const active = telem.activeSession || {};
      const isLive = active.status === 'live';
      const lapCount = telem.sessionMeta?.lapCount;
      const lapSummary =
        lapCount?.current && lapCount?.total
          ? `Lap ${lapCount.current}/${lapCount.total}`
          : lapCount?.current
            ? `Lap ${lapCount.current}`
            : isLive
              ? `LIVE · ${active.name || active.code || 'Session'}`
              : `FINAL · ${active.name || active.code || 'Session'}`;

      const top3 = telem.drivers.slice(0, 3).map((d, idx) => ({
        pos: Number(d.pos || idx + 1),
        code: String(d.acro || '---').slice(0, 3).toUpperCase(),
        name: String(d.name || ''),
        teamColor: String(d.colour || '0D9488').replace(/^#/, ''),
        gap:
          idx === 0
            ? d.bestLapDisplay || 'Leader'
            : String(d.gapToLeader || d.interval || d.bestLapDisplay || ''),
        tyre: d.tyreCompound ? String(d.tyreCompound).slice(0, 1).toUpperCase() : '',
      }));

      return {
        season: nextRace?.season || String(new Date().getUTCFullYear()),
        round: nextRace?.round || '',
        raceName: telem.meetingName || nextRace?.raceName || 'Formula 1',
        circuit: telem.location || nextRace?.circuit || '',
        country: telem.country || nextRace?.country || '',
        isLive,
        mode: 'telemetry',
        sessionCode: String(active.code || 'RACE'),
        sessionName: String(active.name || 'Session'),
        sessionStartISO: active.date || nextRace?.sessionStartISO || '',
        lapSummary,
        top3,
        deepLink: 'flash://open?view=f1',
      };
    }

    // Between race weekends -> show next Grand Prix countdown + top-3 championship leaders!
    const driversRes = await fetchFreshDriverStandings({ force: false }).catch(() => null);
    const champRows = Array.isArray(driversRes?.rows) ? driversRes.rows.slice(0, 3) : [];
    const top3 = champRows.map((r, idx) => ({
      pos: Number(r.pos || idx + 1),
      code: String(r.acro || '---').slice(0, 3).toUpperCase(),
      name: String(r.name || ''),
      teamColor: String(r.colour || '0D9488').replace(/^#/, ''),
      gap: `${r.points ?? 0} pts`,
      tyre: '',
    }));

    return {
      season: nextRace?.season || String(driversRes?.season || new Date().getUTCFullYear()),
      round: nextRace?.round || String(driversRes?.round || ''),
      raceName: nextRace?.raceName || 'Formula 1 Championship',
      circuit: nextRace?.circuit || '',
      country: nextRace?.country || '',
      isLive: false,
      mode: 'countdown',
      sessionCode: nextRace?.sessionCode || 'RACE',
      sessionName: nextRace?.sessionName || 'Next Session',
      sessionStartISO: nextRace?.sessionStartISO || '',
      lapSummary: nextRace?.sessionName ? `Next · ${nextRace.sessionName}` : 'Championship Standings',
      top3,
      deepLink: 'flash://open?view=f1',
    };
  } catch {
    return null;
  }
}
