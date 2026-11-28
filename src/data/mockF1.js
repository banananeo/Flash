// Offline-fallback F1 snapshot — 2026 championship state after Round 21 (Las Vegas GP).
// Shown only when all live upstream endpoints are unreachable (e.g. offline mode).
// Driver rows: { pos, num, name, acro, team, colour, points, wins, gap }
// Team rows: { pos, team, colour, points, wins, gap }

export const MOCK_F1_SEASON = '2026'
export const MOCK_F1_ROUND = '21'

export const MOCK_F1_DRIVERS = [
  { pos: 1, num: '12', name: 'Andrea Kimi Antonelli', acro: 'ANT', team: 'Mercedes', colour: '27F4D2', points: 402, wins: 9, gap: 0 },
  { pos: 2, num: '3', name: 'Max Verstappen', acro: 'VER', team: 'Red Bull', colour: '3671C6', points: 304, wins: 4, gap: 98 },
  { pos: 3, num: '44', name: 'Lewis Hamilton', acro: 'HAM', team: 'Ferrari', colour: 'E8002D', points: 267, wins: 1, gap: 135 },
  { pos: 4, num: '63', name: 'George Russell', acro: 'RUS', team: 'Mercedes', colour: '27F4D2', points: 264, wins: 3, gap: 138 },
  { pos: 5, num: '1', name: 'Lando Norris', acro: 'NOR', team: 'McLaren', colour: 'FF8000', points: 264, wins: 3, gap: 138 },
  { pos: 6, num: '16', name: 'Charles Leclerc', acro: 'LEC', team: 'Ferrari', colour: 'E8002D', points: 250, wins: 1, gap: 152 },
  { pos: 7, num: '81', name: 'Oscar Piastri', acro: 'PIA', team: 'McLaren', colour: 'FF8000', points: 167, wins: 0, gap: 235 },
  { pos: 8, num: '6', name: 'Isack Hadjar', acro: 'HAD', team: 'Red Bull', colour: '3671C6', points: 122, wins: 0, gap: 280 },
  { pos: 9, num: '30', name: 'Liam Lawson', acro: 'LAW', team: 'Racing Bulls', colour: '6692FF', points: 89, wins: 0, gap: 313 },
  { pos: 10, num: '10', name: 'Pierre Gasly', acro: 'GAS', team: 'Alpine', colour: 'FF87BC', points: 52, wins: 0, gap: 350 },
  { pos: 11, num: '41', name: 'Arvid Lindblad', acro: 'LIN', team: 'Racing Bulls', colour: '6692FF', points: 38, wins: 0, gap: 364 },
  { pos: 12, num: '43', name: 'Franco Colapinto', acro: 'COL', team: 'Alpine', colour: 'FF87BC', points: 35, wins: 0, gap: 367 },
  { pos: 13, num: '87', name: 'Oliver Bearman', acro: 'BEA', team: 'Haas', colour: 'B6BABD', points: 23, wins: 0, gap: 379 },
  { pos: 14, num: '5', name: 'Gabriel Bortoleto', acro: 'BOR', team: 'Audi', colour: 'A6A6A6', points: 14, wins: 0, gap: 388 },
  { pos: 15, num: '27', name: 'Nico Hülkenberg', acro: 'HUL', team: 'Audi', colour: 'A6A6A6', points: 14, wins: 0, gap: 388 },
  { pos: 16, num: '55', name: 'Carlos Sainz', acro: 'SAI', team: 'Williams', colour: '64C4FF', points: 11, wins: 0, gap: 391 },
  { pos: 17, num: '31', name: 'Esteban Ocon', acro: 'OCO', team: 'Haas', colour: 'B6BABD', points: 7, wins: 0, gap: 395 },
  { pos: 18, num: '14', name: 'Fernando Alonso', acro: 'ALO', team: 'Aston Martin', colour: '229971', points: 7, wins: 0, gap: 395 },
  { pos: 19, num: '23', name: 'Alexander Albon', acro: 'ALB', team: 'Williams', colour: '64C4FF', points: 5, wins: 0, gap: 397 },
  { pos: 20, num: '22', name: 'Yuki Tsunoda', acro: 'TSU', team: 'Racing Bulls', colour: '6692FF', points: 1, wins: 0, gap: 401 },
  { pos: 21, num: '50', name: 'Ryo Hirakawa', acro: 'HIR', team: 'Haas', colour: 'B6BABD', points: 1, wins: 0, gap: 401 },
  { pos: 22, num: '18', name: 'Lance Stroll', acro: 'STR', team: 'Aston Martin', colour: '229971', points: 0, wins: 0, gap: 402 },
  { pos: 23, num: '77', name: 'Valtteri Bottas', acro: 'BOT', team: 'Cadillac', colour: 'D4AF37', points: 0, wins: 0, gap: 402 },
  { pos: 24, num: '11', name: 'Sergio Pérez', acro: 'PER', team: 'Cadillac', colour: 'D4AF37', points: 0, wins: 0, gap: 402 },
  { pos: 25, num: '51', name: 'Rafael Câmara', acro: 'CAM', team: 'Haas', colour: 'B6BABD', points: 0, wins: 0, gap: 402 },
]

export const MOCK_F1_TEAMS = [
  { pos: 1, team: 'Mercedes', colour: '27F4D2', points: 666, wins: 12, gap: 0 },
  { pos: 2, team: 'Ferrari', colour: 'E8002D', points: 517, wins: 2, gap: 149 },
  { pos: 3, team: 'Red Bull', colour: '3671C6', points: 440, wins: 4, gap: 226 },
  { pos: 4, team: 'McLaren', colour: 'FF8000', points: 431, wins: 3, gap: 235 },
  { pos: 5, team: 'Racing Bulls', colour: '6692FF', points: 114, wins: 0, gap: 552 },
  { pos: 6, team: 'Alpine', colour: 'FF87BC', points: 87, wins: 0, gap: 579 },
  { pos: 7, team: 'Haas', colour: 'B6BABD', points: 31, wins: 0, gap: 635 },
  { pos: 8, team: 'Audi', colour: 'A6A6A6', points: 28, wins: 0, gap: 638 },
  { pos: 9, team: 'Williams', colour: '64C4FF', points: 16, wins: 0, gap: 650 },
  { pos: 10, team: 'Aston Martin', colour: '229971', points: 7, wins: 0, gap: 659 },
  { pos: 11, team: 'Cadillac', colour: 'D4AF37', points: 0, wins: 0, gap: 666 },
]

const D = (s) => new Date(s)
export const MOCK_F1_SCHEDULE = [
  {
    round: 21, name: 'Las Vegas Grand Prix', circuit: 'Las Vegas Strip Street Circuit',
    locality: 'Las Vegas', country: 'USA', dateUTC: D('2026-11-22T04:00:00Z'),
    sessions: { fp1: D('2026-11-20T00:30:00Z'), fp2: D('2026-11-20T04:00:00Z'), fp3: D('2026-11-21T00:30:00Z'), quali: D('2026-11-21T04:00:00Z'), sprint: null, sprintQuali: null },
    hasSprint: false,
  },
  {
    round: 22, name: 'Qatar Grand Prix', circuit: 'Lusail International Circuit',
    locality: 'Lusail', country: 'Qatar', dateUTC: D('2026-11-29T16:00:00Z'),
    sessions: { fp1: D('2026-11-27T13:30:00Z'), fp2: D('2026-11-27T17:00:00Z'), fp3: D('2026-11-28T14:30:00Z'), quali: D('2026-11-28T18:00:00Z'), sprint: null, sprintQuali: null },
    hasSprint: false,
  },
  {
    round: 23, name: 'Abu Dhabi Grand Prix', circuit: 'Yas Marina Circuit',
    locality: 'Abu Dhabi', country: 'UAE', dateUTC: D('2026-12-06T13:00:00Z'),
    sessions: { fp1: D('2026-12-04T09:30:00Z'), fp2: D('2026-12-04T13:00:00Z'), fp3: D('2026-12-05T10:30:00Z'), quali: D('2026-12-05T14:00:00Z'), sprint: null, sprintQuali: null },
    hasSprint: false,
  },
]

export const MOCK_F1_RESULTS = {
  season: '2026',
  round: '21',
  raceName: 'Las Vegas Grand Prix',
  circuit: 'Las Vegas Strip Street Circuit',
  rows: [
    { pos: 1, posText: '1', num: '3', name: 'Max Verstappen', acro: 'VER', team: 'Red Bull', colour: '3671C6', points: 25, grid: 1, laps: 50, status: 'Finished', time: '1:27:39.624', fastest: '1:36.450', fastestLap: 50 },
    { pos: 2, posText: '2', num: '1', name: 'Lando Norris', acro: 'NOR', team: 'McLaren', colour: 'FF8000', points: 18, grid: 3, laps: 50, status: 'Finished', time: '+0.639', fastest: '1:36.182', fastestLap: 50 },
    { pos: 3, posText: '3', num: '81', name: 'Oscar Piastri', acro: 'PIA', team: 'McLaren', colour: 'FF8000', points: 15, grid: 17, laps: 50, status: 'Finished', time: '+1.529', fastest: '1:36.334', fastestLap: 44 },
    { pos: 4, posText: '4', num: '12', name: 'Andrea Kimi Antonelli', acro: 'ANT', team: 'Mercedes', colour: '27F4D2', points: 12, grid: 6, laps: 50, status: 'Finished', time: '+2.574', fastest: '1:36.235', fastestLap: 43 },
    { pos: 5, posText: '5', num: '10', name: 'Pierre Gasly', acro: 'GAS', team: 'Alpine', colour: 'FF87BC', points: 10, grid: 8, laps: 50, status: 'Finished', time: '+2.927', fastest: '1:36.057', fastestLap: 49 },
    { pos: 6, posText: '6', num: '43', name: 'Franco Colapinto', acro: 'COL', team: 'Alpine', colour: 'FF87BC', points: 8, grid: 9, laps: 50, status: 'Finished', time: '+7.955', fastest: '1:36.207', fastestLap: 44 },
    { pos: 7, posText: '7', num: '44', name: 'Lewis Hamilton', acro: 'HAM', team: 'Ferrari', colour: 'E8002D', points: 6, grid: 11, laps: 50, status: 'Finished', time: '+12.795', fastest: '1:36.452', fastestLap: 44 },
    { pos: 8, posText: '8', num: '55', name: 'Carlos Sainz', acro: 'SAI', team: 'Williams', colour: '64C4FF', points: 4, grid: 20, laps: 50, status: 'Finished', time: '+12.938', fastest: '1:36.716', fastestLap: 49 },
    { pos: 9, posText: '9', num: '63', name: 'George Russell', acro: 'RUS', team: 'Mercedes', colour: '27F4D2', points: 2, grid: 2, laps: 50, status: 'Finished', time: '+13.192', fastest: '1:36.331', fastestLap: 47 },
    { pos: 10, posText: '10', num: '16', name: 'Charles Leclerc', acro: 'LEC', team: 'Ferrari', colour: 'E8002D', points: 1, grid: 10, laps: 50, status: 'Finished', time: '+17.554', fastest: '1:36.601', fastestLap: 44 },
    { pos: 11, posText: '11', num: '27', name: 'Nico Hülkenberg', acro: 'HUL', team: 'Audi', colour: 'A6A6A6', points: 0, grid: 12, laps: 50, status: 'Finished', time: '+22.720', fastest: '1:37.038', fastestLap: 48 },
    { pos: 12, posText: '12', num: '5', name: 'Gabriel Bortoleto', acro: 'BOR', team: 'Audi', colour: 'A6A6A6', points: 0, grid: 13, laps: 50, status: 'Finished', time: '+28.602', fastest: '1:37.087', fastestLap: 44 },
    { pos: 13, posText: '13', num: '87', name: 'Oliver Bearman', acro: 'BEA', team: 'Haas', colour: 'B6BABD', points: 0, grid: 22, laps: 50, status: 'Finished', time: '+28.843', fastest: '1:37.312', fastestLap: 43 },
    { pos: 14, posText: '14', num: '30', name: 'Liam Lawson', acro: 'LAW', team: 'Racing Bulls', colour: '6692FF', points: 0, grid: 7, laps: 50, status: 'Finished', time: '+36.588', fastest: '1:35.591', fastestLap: 50 },
    { pos: 15, posText: '15', num: '6', name: 'Isack Hadjar', acro: 'HAD', team: 'Red Bull', colour: '3671C6', points: 0, grid: 4, laps: 50, status: 'Finished', time: '+46.488', fastest: '1:35.944', fastestLap: 37 },
    { pos: 16, posText: '16', num: '51', name: 'Rafael Câmara', acro: 'CAM', team: 'Haas', colour: 'B6BABD', points: 0, grid: 15, laps: 50, status: 'Finished', time: '+47.814', fastest: '1:37.900', fastestLap: 49 },
    { pos: 17, posText: '17', num: '18', name: 'Lance Stroll', acro: 'STR', team: 'Aston Martin', colour: '229971', points: 0, grid: 21, laps: 50, status: 'Finished', time: '+1:08.353', fastest: '1:38.805', fastestLap: 43 },
    { pos: 18, posText: '18', num: '77', name: 'Valtteri Bottas', acro: 'BOT', team: 'Cadillac', colour: 'D4AF37', points: 0, grid: 19, laps: 50, status: 'Finished', time: '+1:11.673', fastest: '1:38.443', fastestLap: 42 },
    { pos: 19, posText: '19', num: '14', name: 'Fernando Alonso', acro: 'ALO', team: 'Aston Martin', colour: '229971', points: 0, grid: 18, laps: 49, status: 'Retired', time: '', fastest: '1:38.560', fastestLap: 28 },
    { pos: null, posText: 'R', num: '41', name: 'Arvid Lindblad', acro: 'LIN', team: 'Racing Bulls', colour: '6692FF', points: 0, grid: 5, laps: 19, status: 'Retired', time: '', fastest: '1:37.883', fastestLap: 15 },
    { pos: null, posText: 'R', num: '11', name: 'Sergio Pérez', acro: 'PER', team: 'Cadillac', colour: 'D4AF37', points: 0, grid: 16, laps: 17, status: 'Retired', time: '', fastest: '1:39.296', fastestLap: 10 },
    { pos: null, posText: 'W', num: '23', name: 'Alexander Albon', acro: 'ALB', team: 'Williams', colour: '64C4FF', points: 0, grid: 14, laps: 0, status: 'Did not start', time: '', fastest: '', fastestLap: null },
  ],
}

export const MOCK_F1_QUALI = {
  season: '2026',
  round: '21',
  raceName: 'Las Vegas Grand Prix',
  circuit: 'Las Vegas Strip Street Circuit',
  rows: [
    { pos: 1, num: '12', name: 'Andrea Kimi Antonelli', acro: 'ANT', team: 'Mercedes', colour: '27F4D2', q1: '1:34.684', q2: '1:35.086', q3: '1:33.893', best: '1:33.893' },
    { pos: 2, num: '3', name: 'Max Verstappen', acro: 'VER', team: 'Red Bull', colour: '3671C6', q1: '1:35.264', q2: '1:34.394', q3: '1:34.151', best: '1:34.151' },
    { pos: 3, num: '63', name: 'George Russell', acro: 'RUS', team: 'Mercedes', colour: '27F4D2', q1: '1:34.664', q2: '1:34.617', q3: '1:34.224', best: '1:34.224' },
    { pos: 4, num: '1', name: 'Lando Norris', acro: 'NOR', team: 'McLaren', colour: 'FF8000', q1: '1:35.109', q2: '1:34.766', q3: '1:34.244', best: '1:34.244' },
    { pos: 5, num: '6', name: 'Isack Hadjar', acro: 'HAD', team: 'Red Bull', colour: '3671C6', q1: '1:35.413', q2: '1:35.064', q3: '1:34.592', best: '1:34.592' },
    { pos: 6, num: '41', name: 'Arvid Lindblad', acro: 'LIN', team: 'Racing Bulls', colour: '6692FF', q1: '1:35.456', q2: '1:34.963', q3: '1:34.668', best: '1:34.668' },
    { pos: 7, num: '81', name: 'Oscar Piastri', acro: 'PIA', team: 'McLaren', colour: 'FF8000', q1: '1:35.491', q2: '1:34.763', q3: '1:34.899', best: '1:34.899' },
    { pos: 8, num: '30', name: 'Liam Lawson', acro: 'LAW', team: 'Racing Bulls', colour: '6692FF', q1: '1:35.489', q2: '1:35.048', q3: '1:35.090', best: '1:35.090' },
    { pos: 9, num: '10', name: 'Pierre Gasly', acro: 'GAS', team: 'Alpine', colour: 'FF87BC', q1: '1:35.718', q2: '1:34.559', q3: '1:35.105', best: '1:35.105' },
    { pos: 10, num: '43', name: 'Franco Colapinto', acro: 'COL', team: 'Alpine', colour: 'FF87BC', q1: '1:35.930', q2: '1:34.982', q3: '1:35.314', best: '1:35.314' },
    { pos: 11, num: '16', name: 'Charles Leclerc', acro: 'LEC', team: 'Ferrari', colour: 'E8002D', q1: '1:35.040', q2: '1:35.197', q3: '', best: '1:35.197' },
    { pos: 12, num: '44', name: 'Lewis Hamilton', acro: 'HAM', team: 'Ferrari', colour: 'E8002D', q1: '1:35.743', q2: '1:35.253', q3: '', best: '1:35.253' },
    { pos: 13, num: '27', name: 'Nico Hülkenberg', acro: 'HUL', team: 'Audi', colour: 'A6A6A6', q1: '1:35.710', q2: '1:35.460', q3: '', best: '1:35.460' },
    { pos: 14, num: '55', name: 'Carlos Sainz', acro: 'SAI', team: 'Williams', colour: '64C4FF', q1: '1:35.588', q2: '1:35.641', q3: '', best: '1:35.641' },
    { pos: 15, num: '5', name: 'Gabriel Bortoleto', acro: 'BOR', team: 'Audi', colour: 'A6A6A6', q1: '1:36.149', q2: '1:35.993', q3: '', best: '1:35.993' },
    { pos: 16, num: '23', name: 'Alexander Albon', acro: 'ALB', team: 'Williams', colour: '64C4FF', q1: '1:35.856', q2: '1:36.125', q3: '', best: '1:36.125' },
    { pos: 17, num: '51', name: 'Rafael Câmara', acro: 'CAM', team: 'Haas', colour: 'B6BABD', q1: '1:36.220', q2: '', q3: '', best: '1:36.220' },
    { pos: 18, num: '11', name: 'Sergio Pérez', acro: 'PER', team: 'Cadillac', colour: 'D4AF37', q1: '1:37.383', q2: '', q3: '', best: '1:37.383' },
    { pos: 19, num: '14', name: 'Fernando Alonso', acro: 'ALO', team: 'Aston Martin', colour: '229971', q1: '1:37.400', q2: '', q3: '', best: '1:37.400' },
    { pos: 20, num: '18', name: 'Lance Stroll', acro: 'STR', team: 'Aston Martin', colour: '229971', q1: '1:37.550', q2: '', q3: '', best: '1:37.550' },
    { pos: 21, num: '77', name: 'Valtteri Bottas', acro: 'BOT', team: 'Cadillac', colour: 'D4AF37', q1: '1:37.601', q2: '', q3: '', best: '1:37.601' },
    { pos: 22, num: '87', name: 'Oliver Bearman', acro: 'BEA', team: 'Haas', colour: 'B6BABD', q1: '1:48.005', q2: '', q3: '', best: '1:48.005' },
  ],
}
