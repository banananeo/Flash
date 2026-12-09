// Flash All-Star Mega Auction Pool:
// 1. IPL Legends (24 · LG1–LG3) & Marquee Superstars / 2027 Standouts (21 · MS1–MS2)
// 2. Official TATA IPL 2025 Mega Auction Capped Pool (M1, M2, BA1–BA5, AL1–AL7, WK1–WK4, FA1–FA7, SP1–SP3)
// Strictly deduplicated by canonical player name; players retained by humans OR AI franchises
// are automatically excluded from live auction lots via getEffectiveAuctionPool().

import { IPL_LEGENDS_AND_SUPERSTARS } from './iplLegendsAndSuperstars.js'
import { IPL_2026_SQUADS_BY_TEAM } from './ipl2026Squads.js'

const PREV_TEAM_2026_BY_NAME = new Map()
for (const [teamCode, squad] of Object.entries(IPL_2026_SQUADS_BY_TEAM)) {
  for (const p of squad) {
    const k = String(p.name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
    if (k) PREV_TEAM_2026_BY_NAME.set(k, teamCode)
  }
}

export const SET_LABEL_BY_PREFIX = {
  LG: 'IPL Legends',
  MS: 'Marquee Superstars',
  M: 'Marquee Set',
  BA: 'Capped Batters',
  AL: 'Capped All-Rounders',
  WK: 'Capped Wicketkeepers',
  FA: 'Capped Fast Bowlers',
  SP: 'Capped Spinners',
}

export function formatSetLabel(setCode = '') {
  const m = String(setCode).match(/^([A-Z]+)(\d+)$/)
  if (!m) return String(setCode || 'Auction Pool')
  const base = SET_LABEL_BY_PREFIX[m[1]] || m[1]
  return `${base} ${m[2]}`
}

const NATION_CODE_MAP = {
  India: 'IND',
  'New Zealand': 'NZ',
  Australia: 'AUS',
  'Sri Lanka': 'SL',
  'West Indies': 'WI',
  England: 'ENG',
  'South Africa': 'SA',
  Afghanistan: 'AFG',
  Bangladesh: 'BAN',
  Pakistan: 'PAK',
  Ireland: 'IRE',
  Zimbabwe: 'ZIM',
  USA: 'USA',
}

const ROLE_CODE_MAP = {
  BATTER: 'BAT',
  'ALL-ROUNDER': 'AR',
  WICKETKEEPER: 'WK',
  BOWLER: 'BOWL',
}

const SPECIALISM_LABEL_MAP = {
  BATTER: 'Batter',
  'ALL-ROUNDER': 'All-rounder',
  WICKETKEEPER: 'Wicketkeeper',
  BOWLER: 'Bowler',
}

// Tuple format (Official TATA IPL 2025 Mega Auction Capped Pool):
// [setCode, firstName, surname, country, stateAssoc, dob, age, specialism, bat, bowl, test, odi, t20, ipl, prevTeam, prevMatches, reserveLakh]
const RAW_IPL_2025_CAPPED = [
  // ==================== MARQUEE SET 1 (M1) ====================
  ['M1', 'Jos', 'Buttler', 'England', '', '08/09/1990', 34, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Off Spin', 57, 181, 124, 107, 'RR', 11, 200],
  ['M1', 'Shreyas', 'Iyer', 'India', 'MCA', '06/12/1994', 30, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', 14, 62, 51, 116, 'KKR', 15, 200],
  ['M1', 'Rishabh', 'Pant', 'India', 'DDCA', '04/10/1997', 27, 'WICKETKEEPER', 'LHB', '', 37, 31, 76, 111, 'DC', 13, 200],
  ['M1', 'Kagiso', 'Rabada', 'South Africa', '', '25/05/1995', 29, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 66, 101, 65, 80, 'PBKS', 11, 200],
  ['M1', 'Arshdeep', 'Singh', 'India', 'PCA', '05/02/1999', 26, 'BOWLER', 'LHB', 'LEFT ARM Fast Medium', null, 8, 56, 65, 'PBKS', 14, 200],
  ['M1', 'Mitchell', 'Starc', 'Australia', '', '30/01/1990', 35, 'BOWLER', 'LHB', 'LEFT ARM Fast', 89, 125, 65, 41, 'KKR', 14, 200],

  // ==================== MARQUEE SET 2 (M2) ====================
  ['M2', 'Yuzvendra', 'Chahal', 'India', 'HCA', '23/07/1990', 34, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', null, 72, 80, 160, 'RR', 15, 200],
  ['M2', 'Liam', 'Livingstone', 'England', '', '04/08/1993', 31, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Leg Spin', 1, 31, 50, 39, 'PBKS', 7, 200],
  ['M2', 'David', 'Miller', 'South Africa', '', '10/06/1989', 35, 'BATTER', 'LHB', '', null, 173, 125, 130, 'GT', 9, 150],
  ['M2', 'KL', 'Rahul', 'India', 'KSCA', '18/04/1992', 32, 'WICKETKEEPER', 'RHB', '', 53, 77, 72, 132, 'LSG', 14, 200],
  ['M2', 'Mohammad', 'Shami', 'India', 'CAB', '03/09/1990', 34, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 64, 101, 23, 110, 'GT', 0, 200],
  ['M2', 'Mohammad', 'Siraj', 'India', 'HYCA', '13/03/1994', 31, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 30, 44, 16, 93, 'RCB', 14, 200],

  // ==================== TIER 1 CAPPED SETS (BA1, AL1, WK1, FA1, SP1) ====================
  ['BA1', 'Harry', 'Brook', 'England', '', '22/02/1999', 26, 'BATTER', 'RHB', 'RIGHT ARM Medium', 21, 20, 39, 11, 'DC', 0, 200],
  ['BA1', 'Devon', 'Conway', 'New Zealand', '', '08/07/1991', 33, 'BATTER', 'LHB', '', 24, 32, 50, 23, 'CSK', 0, 200],
  ['BA1', 'Jake', 'Fraser-McGurk', 'Australia', '', '11/04/2002', 22, 'BATTER', 'RHB', '', null, 2, 4, 9, 'DC', 9, 200],
  ['BA1', 'Aiden', 'Markram', 'South Africa', '', '04/10/1994', 30, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', 41, 71, 53, 44, 'SRH', 11, 200],
  ['BA1', 'Devdutt', 'Padikkal', 'India', 'KSCA', '07/07/2000', 24, 'BATTER', 'LHB', '', 1, null, 2, 64, 'LSG', 7, 200],
  ['BA1', 'Rahul', 'Tripathi', 'India', 'MACA', '02/03/1991', 34, 'BATTER', 'RHB', 'RIGHT ARM Medium', null, null, 5, 95, 'SRH', 6, 75],

  ['AL1', 'Ravichandran', 'Ashwin', 'India', 'TNCA', '17/09/1986', 38, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', 104, 116, 65, 212, 'RR', 15, 200],
  ['AL1', 'Venkatesh', 'Iyer', 'India', 'MPCA', '25/12/1994', 30, 'ALL-ROUNDER', 'LHB', 'RIGHT ARM Medium', null, 2, 9, 51, 'KKR', 15, 200],
  ['AL1', 'Mitchell', 'Marsh', 'Australia', '', '20/10/1991', 33, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast', 42, 93, 65, 42, 'DC', 4, 200],
  ['AL1', 'Glenn', 'Maxwell', 'Australia', '', '14/10/1988', 36, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', 7, 142, 113, 134, 'RCB', 10, 200],
  ['AL1', 'Harshal', 'Patel', 'India', 'HCA', '23/11/1990', 34, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast Medium', null, null, 25, 106, 'PBKS', 14, 200],
  ['AL1', 'Rachin', 'Ravindra', 'New Zealand', '', '18/11/1999', 25, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', 11, 25, 23, 10, 'CSK', 10, 150],
  ['AL1', 'Marcus', 'Stoinis', 'Australia', '', '16/08/1989', 35, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast', null, 70, 71, 96, 'LSG', 14, 200],

  ['WK1', 'Jonny', 'Bairstow', 'England', '', '26/09/1989', 35, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Medium', 100, 107, 80, 50, 'PBKS', 11, 200],
  ['WK1', 'Quinton', 'de Kock', 'South Africa', '', '17/12/1992', 32, 'WICKETKEEPER', 'LHB', '', 54, 155, 92, 107, 'LSG', 11, 200],
  ['WK1', 'Rahmanullah', 'Gurbaz', 'Afghanistan', '', '28/11/2001', 23, 'WICKETKEEPER', 'RHB', '', 1, 43, 63, 14, 'KKR', 3, 200],
  ['WK1', 'Ishan', 'Kishan', 'India', 'JSCA', '18/07/1998', 26, 'WICKETKEEPER', 'LHB', '', 2, 27, 32, 104, 'MI', 14, 200],
  ['WK1', 'Phil', 'Salt', 'England', '', '28/08/1996', 28, 'WICKETKEEPER', 'RHB', '', null, 25, 33, 21, 'KKR', 12, 200],
  ['WK1', 'Jitesh', 'Sharma', 'India', 'VCA', '22/10/1993', 31, 'WICKETKEEPER', 'RHB', '', null, null, 9, 40, 'PBKS', 14, 100],

  ['FA1', 'Khaleel', 'Ahmed', 'India', 'RCA', '05/12/1997', 27, 'BOWLER', 'RHB', 'LEFT ARM Fast Medium', null, 11, 18, 57, 'DC', 14, 200],
  ['FA1', 'Jofra', 'Archer', 'England', '', '01/04/1995', 30, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 13, 25, 26, 40, null, null, 200],
  ['FA1', 'Trent', 'Boult', 'New Zealand', '', '22/07/1989', 35, 'BOWLER', 'RHB', 'LEFT ARM Fast Medium', 78, 114, 61, 104, 'RR', 16, 200],
  ['FA1', 'Josh', 'Hazlewood', 'Australia', '', '08/01/1991', 34, 'BOWLER', 'LHB', 'RIGHT ARM Fast Medium', 70, 90, 52, 27, null, null, 200],
  ['FA1', 'Avesh', 'Khan', 'India', 'MPCA', '13/12/1996', 28, 'BOWLER', 'RHB', 'RIGHT ARM Fast', null, 8, 23, 63, 'RR', 16, 200],
  ['FA1', 'Prasidh', 'Krishna', 'India', 'KSCA', '19/02/1996', 29, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 2, 17, 5, 51, 'RR', 0, 200],
  ['FA1', 'T.', 'Natarajan', 'India', 'TNCA', '27/05/1991', 33, 'BOWLER', 'LHB', 'LEFT ARM Fast Medium', 1, 2, 4, 61, 'SRH', 14, 200],
  ['FA1', 'Anrich', 'Nortje', 'South Africa', '', '16/11/1993', 31, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 19, 22, 42, 46, 'DC', 6, 200],

  ['SP1', 'Noor', 'Ahmad', 'Afghanistan', '', '03/01/2005', 20, 'BOWLER', 'RHB', 'LEFT ARM Slow Unorthodox', null, 10, 14, 23, 'GT', 10, 200],
  ['SP1', 'Rahul', 'Chahar', 'India', 'RCA', '04/08/1999', 25, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', null, 1, 6, 78, 'PBKS', 9, 100],
  ['SP1', 'Wanindu', 'Hasaranga', 'Sri Lanka', '', '29/07/1997', 27, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', 4, 58, 74, 26, 'SRH', 0, 200],
  ['SP1', 'Waqar', 'Salamkheil', 'Afghanistan', '', '02/10/2001', 23, 'BOWLER', 'RHB', 'LEFT ARM Slow Unorthodox', 1, null, null, null, null, null, 75],
  ['SP1', 'Maheesh', 'Theekshana', 'Sri Lanka', '', '01/08/2000', 24, 'BOWLER', 'RHB', 'RIGHT ARM Off Spin', 2, 43, 55, 27, 'CSK', 5, 200],
  ['SP1', 'Adam', 'Zampa', 'Australia', '', '31/12/1992', 32, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', null, 103, 92, 20, 'RR', 0, 200],

  // ==================== TIER 2 CAPPED SETS (BA2, AL2, WK2, FA2, SP2) ====================
  ['BA2', 'Mayank', 'Agarwal', 'India', 'KSCA', '16/02/1991', 34, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', 21, 5, null, 127, 'SRH', 4, 100],
  ['BA2', 'Glenn', 'Phillips', 'New Zealand', '', '06/12/1996', 28, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', 11, 30, 78, 8, 'SRH', 0, 200],
  ['BA2', 'Rovman', 'Powell', 'West Indies', '', '23/07/1993', 31, 'BATTER', 'RHB', 'RIGHT ARM Fast Medium', null, 51, 83, 27, 'RR', 10, 150],
  ['BA2', 'Ajinkya', 'Rahane', 'India', 'MCA', '06/06/1988', 36, 'BATTER', 'RHB', '', 85, 90, 20, 185, 'CSK', 13, 150],
  ['BA2', 'Prithvi', 'Shaw', 'India', 'MCA', '09/11/1999', 25, 'BATTER', 'RHB', '', 5, 6, 1, 79, 'DC', 8, 75],
  ['BA2', 'Kane', 'Williamson', 'New Zealand', '', '08/08/1990', 34, 'BATTER', 'RHB', '', 102, 165, 93, 79, 'GT', 2, 200],

  ['AL2', 'Sam', 'Curran', 'England', '', '03/06/1998', 26, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Fast Medium', 24, 33, 53, 59, 'PBKS', 13, 200],
  ['AL2', 'Marco', 'Jansen', 'South Africa', '', '01/05/2000', 24, 'ALL-ROUNDER', 'RHB', 'LEFT ARM Fast', 13, 23, 13, 21, 'SRH', 3, 125],
  ['AL2', 'Daryl', 'Mitchell', 'New Zealand', '', '20/05/1991', 33, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Medium', 27, 39, 67, 15, 'CSK', 12, 200],
  ['AL2', 'Krunal', 'Pandya', 'India', 'BCA', '24/03/1991', 34, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', null, 5, 19, 127, 'LSG', 14, 200],
  ['AL2', 'Nitish', 'Rana', 'India', 'UPCA', '27/12/1993', 31, 'ALL-ROUNDER', 'LHB', 'RIGHT ARM Off Spin', null, 1, 2, 107, 'KKR', 2, 150],
  ['AL2', 'Washington', 'Sundar', 'India', 'TNCA', '05/10/1999', 25, 'ALL-ROUNDER', 'LHB', 'RIGHT ARM Off Spin', 6, 22, 52, 61, 'SRH', 2, 200],
  ['AL2', 'Shardul', 'Thakur', 'India', 'MCA', '16/10/1991', 33, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast Medium', 11, 47, 25, 95, 'CSK', 9, 200],

  ['WK2', 'K.S.', 'Bharat', 'India', 'ACA', '03/10/1993', 31, 'WICKETKEEPER', 'RHB', '', 7, null, null, 11, 'KKR', 0, 75],
  ['WK2', 'Alex', 'Carey', 'Australia', '', '27/08/1991', 33, 'WICKETKEEPER', 'LHB', '', 32, 76, 38, 3, null, null, 100],
  ['WK2', 'Donovan', 'Ferreira', 'South Africa', '', '21/07/1998', 26, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Off Spin', null, null, 4, 2, 'RR', 2, 75],
  ['WK2', 'Shai', 'Hope', 'West Indies', '', '10/11/1993', 31, 'WICKETKEEPER', 'RHB', '', 38, 128, 36, 9, 'DC', 9, 125],
  ['WK2', 'Josh', 'Inglis', 'Australia', '', '04/03/1995', 30, 'WICKETKEEPER', 'RHB', '', null, 23, 26, null, null, null, 200],
  ['WK2', 'Ryan', 'Rickelton', 'South Africa', '', '11/07/1996', 28, 'WICKETKEEPER', 'LHB', '', 7, 5, 8, null, null, null, 100],

  ['FA2', 'Deepak', 'Chahar', 'India', 'RCA', '07/08/1992', 32, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', null, 13, 25, 81, 'CSK', 8, 200],
  ['FA2', 'Gerald', 'Coetzee', 'South Africa', '', '02/10/2000', 24, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 3, 14, 6, 10, 'MI', 10, 125],
  ['FA2', 'Akash', 'Deep', 'India', 'CAB', '15/12/1996', 28, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 4, null, null, 8, 'RCB', 1, 100],
  ['FA2', 'Tushar', 'Deshpande', 'India', 'MCA', '15/05/1995', 29, 'BOWLER', 'LHB', 'RIGHT ARM Fast', null, null, 2, 36, 'CSK', 13, 100],
  ['FA2', 'Lockie', 'Ferguson', 'New Zealand', '', '13/06/1991', 33, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 1, 65, 42, 45, 'RCB', 7, 200],
  ['FA2', 'Bhuvneshwar', 'Kumar', 'India', 'UPCA', '05/02/1990', 35, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', 21, 121, 87, 176, 'SRH', 16, 200],
  ['FA2', 'Mukesh', 'Kumar', 'India', 'CAB', '12/10/1993', 31, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', 3, 6, 17, 20, 'DC', 10, 200],

  ['SP2', 'Allah', 'Ghazanfar', 'Afghanistan', '', '20/03/2006', 19, 'BOWLER', 'RHB', 'RIGHT ARM Off Spin', null, 5, 0, 0, 'KKR', 0, 75],
  ['SP2', 'Akeal', 'Hosein', 'West Indies', '', '25/04/1993', 31, 'BOWLER', 'LHB', 'LEFT ARM Slow Orthodox', null, 38, 60, 1, null, null, 150],
  ['SP2', 'Keshav', 'Maharaj', 'South Africa', '', '07/02/1990', 35, 'BOWLER', 'RHB', 'LEFT ARM Slow Orthodox', 54, 44, 35, 2, 'RR', 2, 75],
  ['SP2', 'Mujeeb', 'Ur Rahman', 'Afghanistan', '', '28/03/2001', 24, 'BOWLER', 'RHB', 'RIGHT ARM Off Spin', 1, 75, 46, 19, null, null, 200],
  ['SP2', 'Adil', 'Rashid', 'England', '', '17/02/1988', 37, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', 19, 141, 116, 3, null, null, 200],
  ['SP2', 'Vijayakanth', 'Viyaskanth', 'Sri Lanka', '', '05/12/2001', 23, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', null, null, 1, 3, 'SRH', 3, 75],

  // ==================== TIER 3 CAPPED SETS (BA3, AL3, WK3, FA3, SP3) ====================
  ['BA3', 'Finn', 'Allen', 'New Zealand', '', '22/04/1999', 25, 'BATTER', 'RHB', '', null, 22, 47, 0, null, null, 200],
  ['BA3', 'Dewald', 'Brevis', 'South Africa', '', '29/04/2003', 21, 'BATTER', 'RHB', 'RIGHT ARM Leg Spin', null, null, 2, 10, 'MI', 3, 75],
  ['BA3', 'Ben', 'Duckett', 'England', '', '17/10/1994', 30, 'BATTER', 'LHB', '', 29, 16, 12, null, null, null, 200],
  ['BA3', 'Manish', 'Pandey', 'India', 'KSCA', '10/09/1989', 35, 'BATTER', 'RHB', '', null, 29, 39, 171, 'KKR', 1, 75],
  ['BA3', 'Rilee', 'Rossouw', 'South Africa', '', '09/10/1989', 35, 'BATTER', 'LHB', '', null, 36, 29, 22, 'PBKS', 8, 200],
  ['BA3', 'Sherfane', 'Rutherford', 'West Indies', '', '15/08/1998', 26, 'BATTER', 'LHB', 'RIGHT ARM Fast Medium', null, 8, 24, 10, 'KKR', 0, 150],
  ['BA3', 'Ashton', 'Turner', 'Australia', '', '25/01/1993', 32, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', null, 9, 19, 6, 'LSG', 2, 100],
  ['BA3', 'James', 'Vince', 'England', '', '14/03/1991', 34, 'BATTER', 'RHB', '', 13, 25, 17, null, null, null, 200],

  ['AL3', 'Shahbaz', 'Ahmed', 'India', 'CAB', '11/12/1994', 30, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', null, 3, 2, 55, 'SRH', 16, 100],
  ['AL3', 'Moeen', 'Ali', 'England', '', '18/06/1987', 37, 'ALL-ROUNDER', 'LHB', 'RIGHT ARM Off Spin', 68, 138, 92, 67, 'CSK', 8, 200],
  ['AL3', 'Tim', 'David', 'Australia', '', '16/03/1996', 29, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', null, 4, 51, 38, 'MI', 13, 200],
  ['AL3', 'Deepak', 'Hooda', 'India', 'RCA', '19/04/1995', 29, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', null, 10, 21, 118, 'LSG', 11, 75],
  ['AL3', 'Will', 'Jacks', 'England', '', '21/11/1998', 26, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', 2, 13, 18, 8, 'RCB', 8, 200],
  ['AL3', 'Azmatullah', 'Omarzai', 'Afghanistan', '', '24/03/2000', 25, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast Medium', null, 30, 44, 7, 'GT', 7, 150],
  ['AL3', 'R.', 'Sai Kishore', 'India', 'TNCA', '06/11/1996', 28, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Unorthodox', null, null, 3, 10, 'GT', 5, 75],
  ['AL3', 'Romario', 'Shepherd', 'West Indies', '', '26/11/1994', 30, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast', null, 33, 46, 10, 'MI', 6, 150],

  ['WK3', 'Tom', 'Banton', 'England', '', '11/11/1998', 26, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Off Spin', null, 6, 14, 2, null, null, 200],
  ['WK3', 'Sam', 'Billings', 'England', '', '15/06/1991', 33, 'WICKETKEEPER', 'RHB', '', 3, 28, 37, 30, null, null, 150],
  ['WK3', 'Jordan', 'Cox', 'England', '', '21/10/2000', 24, 'WICKETKEEPER', 'RHB', '', null, 2, 2, null, null, null, 125],
  ['WK3', 'Ben', 'McDermott', 'Australia', '', '12/12/1994', 30, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Off Spin', null, 5, 25, null, null, null, 75],
  ['WK3', 'Kusal', 'Mendis', 'Sri Lanka', '', '02/02/1995', 30, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Leg Spin', 67, 134, 73, null, null, null, 75],
  ['WK3', 'Kusal', 'Perera', 'Sri Lanka', '', '17/08/1990', 34, 'WICKETKEEPER', 'LHB', '', 22, 116, 72, 2, null, null, 75],
  ['WK3', 'Josh', 'Philippe', 'Australia', '', '01/06/1997', 27, 'WICKETKEEPER', 'RHB', '', null, 3, 12, 5, null, null, 75],
  ['WK3', 'Tim', 'Seifert', 'New Zealand', '', '14/12/1994', 30, 'WICKETKEEPER', 'RHB', '', null, 3, 61, 3, null, null, 125],

  ['FA3', 'Nandre', 'Burger', 'South Africa', '', '11/08/1995', 29, 'BOWLER', 'LHB', 'LEFT ARM Fast', 3, 5, 2, 6, 'RR', 6, 125],
  ['FA3', 'Spencer', 'Johnson', 'Australia', '', '16/12/1995', 29, 'BOWLER', 'LHB', 'LEFT ARM Fast', null, 1, 5, 5, 'GT', 5, 200],
  ['FA3', 'Umran', 'Malik', 'India', 'JKCA', '22/11/1999', 25, 'BOWLER', 'RHB', 'RIGHT ARM Fast', null, 10, 8, 26, 'SRH', 1, 75],
  ['FA3', 'Mustafizur', 'Rahman', 'Bangladesh', '', '06/09/1995', 29, 'BOWLER', 'LHB', 'LEFT ARM Fast', 15, 104, 106, 57, 'CSK', 9, 200],
  ['FA3', 'Ishant', 'Sharma', 'India', 'DDCA', '02/09/1988', 36, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 105, 80, 14, 109, 'DC', 9, 75],
  ['FA3', 'Nuwan', 'Thushara', 'Sri Lanka', '', '06/08/1994', 30, 'BOWLER', 'RHB', 'RIGHT ARM Fast', null, null, 13, 7, 'MI', 7, 75],
  ['FA3', 'Naveen', 'Ul Haq', 'Afghanistan', '', '23/09/1999', 25, 'BOWLER', 'RHB', 'RIGHT ARM Medium', null, 14, 45, 18, 'LSG', 10, 200],
  ['FA3', 'Jaydev', 'Unadkat', 'India', 'SCA', '18/10/1991', 33, 'BOWLER', 'RHB', 'LEFT ARM Fast Medium', 4, 8, 10, 105, 'SRH', 11, 100],
  ['FA3', 'Umesh', 'Yadav', 'India', 'VCA', '25/10/1987', 37, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', 57, 75, 9, 148, 'GT', 7, 200],

  ['SP3', 'Rishad', 'Hossain', 'Bangladesh', '', '15/07/2002', 22, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', null, 3, 27, null, null, null, 75],
  ['SP3', 'Zahir Khan', 'Pakten', 'Afghanistan', '', '20/12/1998', 26, 'BOWLER', 'LHB', 'LEFT ARM Slow Unorthodox', 5, 1, 4, 0, null, null, 75],
  ['SP3', 'Nqabayomzi', 'Peter', 'South Africa', '', '09/12/2001', 23, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', null, 2, 6, null, null, null, 75],
  ['SP3', 'Tanveer', 'Sangha', 'Australia', '', '26/11/2001', 23, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', null, 2, 7, null, null, null, 75],
  ['SP3', 'Tabraiz', 'Shamsi', 'South Africa', '', '18/02/1990', 35, 'BOWLER', 'RHB', 'LEFT ARM Slow Unorthodox', 2, 51, 70, 5, null, null, 200],
  ['SP3', 'Jeffery', 'Vandersay', 'Sri Lanka', '', '05/02/1990', 35, 'BOWLER', 'RHB', 'RIGHT ARM Leg Spin', 1, 25, 14, null, null, null, 75],

  // ==================== TIER 4 CAPPED SETS (BA4, AL4, WK4, FA4) ====================
  ['BA4', 'Sediqullah', 'Atal', 'Afghanistan', '', '12/08/2001', 23, 'BATTER', 'LHB', '', null, null, 6, null, null, null, 75],
  ['BA4', 'Matthew', 'Breetzke', 'South Africa', '', '03/11/1998', 26, 'BATTER', 'RHB', '', null, null, 8, null, null, null, 75],
  ['BA4', 'Mark', 'Chapman', 'New Zealand', '', '27/06/1994', 30, 'BATTER', 'LHB', 'LEFT ARM Slow Orthodox', null, 23, 76, null, null, null, 150],
  ['BA4', 'Brandon', 'King', 'West Indies', '', '16/12/1994', 30, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', null, 37, 58, null, null, null, 75],
  ['BA4', 'Evin', 'Lewis', 'West Indies', '', '27/12/1991', 33, 'BATTER', 'LHB', '', null, 59, 56, 27, null, null, 200],
  ['BA4', 'Pathum', 'Nissanka', 'Sri Lanka', '', '18/05/1998', 26, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', 13, 58, 57, null, null, null, 75],
  ['BA4', 'Bhanuka', 'Rajapaksa', 'Sri Lanka', '', '24/10/1991', 33, 'BATTER', 'LHB', '', null, 5, 40, 13, null, null, 75],
  ['BA4', 'Steve', 'Smith', 'Australia', '', '02/06/1989', 35, 'BATTER', 'RHB', '', 109, 163, 67, 103, null, null, 200],

  ['AL4', 'Gus', 'Atkinson', 'England', '', '19/01/1998', 27, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast', 8, 9, 3, 0, 'KKR', 0, 200],
  ['AL4', 'Tom', 'Curran', 'England', '', '12/03/1995', 30, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast Medium', 2, 28, 30, 13, 'RCB', 0, 200],
  ['AL4', 'Krishnappa', 'Gowtham', 'India', 'KSCA', '20/10/1988', 36, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', null, 1, null, 36, 'LSG', 1, 100],
  ['AL4', 'Mohammad', 'Nabi', 'Afghanistan', '', '01/01/1985', 40, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', 3, 164, 129, 24, 'MI', 2, 150],
  ['AL4', 'Gulbadin', 'Naib', 'Afghanistan', '', '04/06/1991', 33, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast Medium', null, 83, 73, 2, 'DC', 2, 100],
  ['AL4', 'Sikandar', 'Raza', 'Zimbabwe', '', '24/04/1986', 38, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', 17, 142, 96, 9, 'PBKS', 2, 125],
  ['AL4', 'Mitchell', 'Santner', 'New Zealand', '', '05/02/1992', 33, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', 29, 104, 104, 18, 'CSK', 3, 200],
  ['AL4', 'Jayant', 'Yadav', 'India', 'HCA', '22/01/1990', 35, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', 6, 2, null, 20, 'GT', 0, 75],

  ['WK4', 'Johnson', 'Charles', 'West Indies', '', '14/01/1989', 36, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Off Spin', null, 58, 57, 0, null, null, 75],
  ['WK4', 'Litton', 'Das', 'Bangladesh', '', '13/10/1994', 30, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Off Spin', 46, 91, 92, 1, null, null, 75],
  ['WK4', 'Andre', 'Fletcher', 'West Indies', '', '28/11/1987', 37, 'WICKETKEEPER', 'RHB', 'RIGHT ARM Leg Spin', null, 25, 58, null, null, null, 75],
  ['WK4', 'Tom', 'Latham', 'New Zealand', '', '02/04/1992', 33, 'WICKETKEEPER', 'LHB', '', 84, 147, 26, null, null, null, 150],
  ['WK4', 'Ollie', 'Pope', 'England', '', '02/01/1998', 27, 'WICKETKEEPER', 'RHB', '', 52, null, null, null, null, null, 75],
  ['WK4', 'Kyle', 'Verreynne', 'South Africa', '', '12/05/1997', 27, 'WICKETKEEPER', 'RHB', '', 20, 17, null, null, null, null, 75],

  ['FA4', 'Fazalhaq', 'Farooqi', 'Afghanistan', '', '22/09/2000', 24, 'BOWLER', 'RHB', 'LEFT ARM Fast Medium', null, 34, 42, 7, 'SRH', 0, 200],
  ['FA4', 'Richard', 'Gleeson', 'England', '', '02/12/1987', 37, 'BOWLER', 'RHB', 'RIGHT ARM Fast', null, null, 6, 2, 'CSK', 2, 75],
  ['FA4', 'Matt', 'Henry', 'New Zealand', '', '14/12/1991', 33, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', 26, 82, 18, 6, 'LSG', 4, 200],
  ['FA4', 'Alzarri', 'Joseph', 'West Indies', '', '20/11/1996', 28, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 35, 72, 32, 22, 'RCB', 3, 200],
  ['FA4', 'Kwena', 'Maphaka', 'South Africa', '', '08/04/2006', 18, 'BOWLER', 'LHB', 'LEFT ARM Fast', null, null, 3, 2, 'MI', 2, 75],
  ['FA4', 'Kuldeep', 'Sen', 'India', 'MPCA', '22/10/1996', 28, 'BOWLER', 'RHB', 'RIGHT ARM Fast', null, 1, null, 12, 'RR', 3, 75],
  ['FA4', 'Reece', 'Topley', 'England', '', '21/02/1994', 31, 'BOWLER', 'RHB', 'LEFT ARM Fast', null, 29, 34, 5, 'RCB', 4, 75],
  ['FA4', 'Lizaad', 'Williams', 'South Africa', '', '01/10/1993', 31, 'BOWLER', 'LHB', 'RIGHT ARM Fast', 2, 7, 15, 2, 'DC', 2, 75],
  ['FA4', 'Luke', 'Wood', 'England', '', '02/08/1995', 29, 'BOWLER', 'LHB', 'LEFT ARM Fast', null, 2, 5, 2, 'MI', 2, 75],

  // ==================== TIER 5 CAPPED SETS (BA5, AL5, FA5) ====================
  ['BA5', 'Towhid', 'Hridoy', 'Bangladesh', '', '04/12/2000', 24, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', null, 30, 32, null, null, null, 75],
  ['BA5', 'Mikyle', 'Louis', 'West Indies', '', '19/08/2000', 24, 'BATTER', 'RHB', '', 5, null, null, null, null, null, 75],
  ['BA5', 'Harry', 'Tector', 'Ireland', '', '06/12/1999', 25, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', 6, 46, 81, null, null, null, 75],
  ['BA5', 'Rassie', 'van der Dussen', 'South Africa', '', '07/02/1989', 36, 'BATTER', 'RHB', 'RIGHT ARM Off Spin', 15, 65, 48, 3, null, null, 200],
  ['BA5', 'Will', 'Young', 'New Zealand', '', '22/11/1992', 32, 'BATTER', 'RHB', '', 19, 31, 20, null, null, null, 125],
  ['BA5', 'Najibullah', 'Zadran', 'Afghanistan', '', '28/02/1993', 32, 'BATTER', 'LHB', '', null, 92, 107, null, null, null, 75],
  ['BA5', 'Ibrahim', 'Zadran', 'Afghanistan', '', '12/01/2001', 24, 'BATTER', 'RHB', 'RIGHT ARM Medium', 7, 33, 44, null, null, null, 75],

  ['AL5', 'Sean', 'Abbott', 'Australia', '', '29/02/1992', 33, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast Medium', null, 24, 20, 3, null, null, 200],
  ['AL5', 'Jacob', 'Bethell', 'England', '', '23/10/2003', 21, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', null, 6, 2, null, null, null, 125],
  ['AL5', 'Brydon', 'Carse', 'England', '', '31/07/1995', 29, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast', 2, 19, 4, null, null, null, 100],
  ['AL5', 'Aaron', 'Hardie', 'Australia', '', '07/01/1999', 26, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Medium', null, 8, 10, null, null, null, 125],
  ['AL5', 'Sarfaraz', 'Khan', 'India', 'MCA', '22/10/1997', 27, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Leg Spin', 5, null, null, 50, null, null, 75],
  ['AL5', 'Kyle', 'Mayers', 'West Indies', '', '08/09/1992', 32, 'ALL-ROUNDER', 'LHB', 'RIGHT ARM Fast Medium', 18, 28, 38, 12, 'LSG', 0, 150],
  ['AL5', 'Kamindu', 'Mendis', 'Sri Lanka', '', '30/09/1998', 26, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', 8, 10, 19, null, null, null, 75],
  ['AL5', 'Matthew', 'Short', 'Australia', '', '08/11/1995', 29, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', null, 8, 11, 6, null, null, 75],

  ['FA5', 'Jason', 'Behrendorff', 'Australia', '', '20/04/1990', 34, 'BOWLER', 'RHB', 'LEFT ARM Fast', null, 12, 17, 17, 'MI', 0, 150],
  ['FA5', 'Dushmantha', 'Chameera', 'Sri Lanka', '', '11/01/1992', 33, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 12, 52, 55, 13, 'LSG', 1, 75],
  ['FA5', 'Nathan', 'Ellis', 'Australia', '', '22/09/1994', 30, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', null, 8, 17, 16, 'PBKS', 1, 125],
  ['FA5', 'Shamar', 'Joseph', 'West Indies', '', '31/08/1999', 25, 'BOWLER', 'LHB', 'RIGHT ARM Fast', 6, null, 8, 1, 'LSG', 1, 75],
  ['FA5', 'Josh', 'Little', 'Ireland', '', '01/11/1999', 25, 'BOWLER', 'RHB', 'LEFT ARM Fast Medium', null, 36, 69, 11, 'GT', 1, 75],
  ['FA5', 'Shivam', 'Mavi', 'India', 'UPCA', '26/11/1998', 26, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', null, null, 6, 32, 'LSG', 0, 75],
  ['FA5', 'Jhye', 'Richardson', 'Australia', '', '20/09/1996', 28, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 3, 15, 18, 4, 'DC', 1, 150],
  ['FA5', 'Navdeep', 'Saini', 'India', 'DDCA', '23/11/1992', 32, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 2, 8, 11, 32, 'RR', 0, 75],

  // ==================== TIER 6–7 NOTABLE CAPPED STARS (AL6, FA6, AL7, FA7) ====================
  ['AL6', 'Michael', 'Bracewell', 'New Zealand', '', '14/02/1991', 34, 'ALL-ROUNDER', 'LHB', 'RIGHT ARM Off Spin', 5, 19, 22, 5, null, null, 150],
  ['AL6', 'Charith', 'Asalanka', 'Sri Lanka', '', '29/06/1997', 27, 'ALL-ROUNDER', 'LHB', 'RIGHT ARM Off Spin', 3, 63, 53, null, null, null, 75],
  ['AL6', 'Jamie', 'Overton', 'England', '', '10/04/1994', 30, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast', 1, 1, 2, null, null, null, 150],
  ['AL6', 'Jason', 'Holder', 'West Indies', '', '05/11/1991', 33, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast', 69, 138, 63, 46, null, null, 200],
  ['AL6', 'Jimmy', 'Neesham', 'New Zealand', '', '17/09/1990', 34, 'ALL-ROUNDER', 'LHB', 'RIGHT ARM Fast Medium', 12, 76, 79, 14, null, null, 150],
  ['AL6', 'Daniel', 'Sams', 'Australia', '', '27/10/1992', 32, 'ALL-ROUNDER', 'RHB', 'LEFT ARM Fast', null, null, 10, 16, null, null, 150],
  ['AL6', 'Cooper', 'Connolly', 'Australia', '', '22/08/2003', 21, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', null, 1, 2, null, null, null, 75],
  ['AL6', 'Shakib', 'Al Hasan', 'Bangladesh', '', '24/03/1987', 38, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', 71, 247, 129, 71, null, null, 100],

  ['FA6', 'Xavier', 'Bartlett', 'Australia', '', '17/12/1998', 26, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', null, 2, 4, null, null, null, 75],
  ['FA6', 'Adam', 'Milne', 'New Zealand', '', '13/04/1992', 32, 'BOWLER', 'RHB', 'RIGHT ARM Fast', null, 49, 53, 10, null, null, 200],
  ['FA6', 'Lungisani', 'Ngidi', 'South Africa', '', '29/03/1996', 29, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', 19, 62, 43, 14, 'DC', 0, 100],
  ['FA6', 'William', "O'Rourke", 'New Zealand', '', '06/08/2001', 23, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 6, 3, 3, null, null, null, 150],
  ['FA6', 'Chetan', 'Sakariya', 'India', 'SCA', '28/02/1998', 27, 'BOWLER', 'LHB', 'LEFT ARM Medium', null, 1, 2, 19, 'KKR', 0, 75],
  ['FA6', 'Ben', 'Dwarshuis', 'Australia', '', '23/06/1994', 30, 'BOWLER', 'LHB', 'LEFT ARM Fast', null, 1, 3, 0, null, null, 75],
  ['FA6', 'Riley', 'Meredith', 'Australia', '', '21/06/1996', 28, 'BOWLER', 'RHB', 'RIGHT ARM Fast', null, 1, 6, null, null, null, 150],
  ['FA6', 'Obed', 'McCoy', 'West Indies', '', '04/01/1997', 28, 'BOWLER', 'RHB', 'LEFT ARM Fast', null, 2, 38, 8, null, null, 125],

  ['AL7', 'Mehidy Hasan', 'Miraz', 'Bangladesh', '', '25/10/1997', 27, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', 49, 97, 27, null, null, null, 100],
  ['AL7', 'Wiaan', 'Mulder', 'South Africa', '', '19/02/1998', 27, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Medium', 15, 20, 11, null, null, null, 75],
  ['AL7', 'Dwaine', 'Pretorius', 'South Africa', '', '29/03/1989', 36, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast Medium', 3, 27, 30, 7, null, null, 75],
  ['AL7', 'Dasun', 'Shanaka', 'Sri Lanka', '', '09/09/1991', 33, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Fast', 6, 71, 102, 3, null, null, 75],
  ['AL7', 'Ashton', 'Agar', 'Australia', '', '14/10/1993', 31, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', 5, 22, 49, null, null, null, 125],
  ['AL7', 'Roston', 'Chase', 'West Indies', '', '22/03/1992', 33, 'ALL-ROUNDER', 'RHB', 'RIGHT ARM Off Spin', 49, 49, 25, null, null, null, 75],
  ['AL7', 'Dunith', 'Wellalage', 'Sri Lanka', '', '09/01/2003', 22, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', 1, 25, 2, null, null, null, 75],
  ['AL7', 'Gudakesh', 'Motie', 'West Indies', '', '29/03/1995', 30, 'ALL-ROUNDER', 'LHB', 'LEFT ARM Slow Orthodox', 9, 14, 21, null, null, null, 75],

  ['FA7', 'James', 'Anderson', 'England', '', '30/07/1982', 42, 'BOWLER', 'LHB', 'RIGHT ARM Fast', 188, 194, 19, null, null, null, 125],
  ['FA7', 'Kyle', 'Jamieson', 'New Zealand', '', '30/12/1994', 30, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 19, 13, 13, 9, null, null, 150],
  ['FA7', 'Chris', 'Jordan', 'England', '', '04/10/1988', 36, 'BOWLER', 'RHB', 'RIGHT ARM Fast', 8, 35, 95, 34, null, null, 200],
  ['FA7', 'Tim', 'Southee', 'New Zealand', '', '11/12/1988', 36, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', 104, 161, 126, 54, null, null, 150],
  ['FA7', 'Taskin', 'Ahmed', 'Bangladesh', '', '03/04/1995', 30, 'BOWLER', 'LHB', 'RIGHT ARM Fast', 15, 73, 70, null, null, null, 100],
  ['FA7', 'Tymal', 'Mills', 'England', '', '12/08/1992', 32, 'BOWLER', 'RHB', 'LEFT ARM Fast', null, null, 16, 10, null, null, 200],
  ['FA7', 'Wayne', 'Parnell', 'South Africa', '', '30/07/1989', 35, 'BOWLER', 'LHB', 'LEFT ARM Fast Medium', 6, 73, 56, 33, null, null, 100],
  ['FA7', 'Andrew', 'Tye', 'Australia', '', '12/12/1986', 38, 'BOWLER', 'RHB', 'RIGHT ARM Fast Medium', null, 7, 32, 30, null, null, 75],
]

const IPL_2025_CAPPED_OBJECTS = RAW_IPL_2025_CAPPED.map(
  ([
    setCode,
    firstName,
    surname,
    country,
    stateAssociation,
    dob,
    age,
    specialism,
    battingStyle,
    bowlingStyle,
    testCaps,
    odiCaps,
    t20Caps,
    iplMatches,
    prevTeam,
    prevMatches,
    reservePriceLakh,
  ]) => {
    const name = `${firstName} ${surname}`.trim()
    const overseas = country !== 'India'
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
    return {
      id: `ipl25-${slug}`,
      setCode,
      firstName,
      surname,
      name,
      country,
      nationCode: NATION_CODE_MAP[country] || country.slice(0, 3).toUpperCase(),
      overseas,
      stateAssociation,
      dob,
      age,
      specialism,
      specialismLabel: SPECIALISM_LABEL_MAP[specialism] || specialism,
      roleCode: ROLE_CODE_MAP[specialism] || 'BAT',
      battingStyle,
      battingLabel: battingStyle === 'LHB' ? 'Left-hand bat' : 'Right-hand bat',
      bowlingStyle,
      testCaps,
      odiCaps,
      t20Caps,
      iplMatches,
      iplRuns: null,
      iplWickets: null,
      team2026: prevTeam,
      ipl2026Matches: prevMatches,
      category: 'Capped',
      reservePriceLakh,
    }
  },
)

// Combine Legends & Superstars (opening Marquee sets) + IPL 2025 Capped Mega Pool
// Strictly deduplicate by normalized name and assign sequential srNo & setNo.
const combinedRaw = [...IPL_LEGENDS_AND_SUPERSTARS, ...IPL_2025_CAPPED_OBJECTS]
const seenNames = new Set()
const setNumberByCode = new Map()
const dedupedList = []

for (const p of combinedRaw) {
  const key = p.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  if (seenNames.has(key)) continue
  seenNames.add(key)

  if (!setNumberByCode.has(p.setCode)) {
    setNumberByCode.set(p.setCode, setNumberByCode.size + 1)
  }

  // Legends are retired icons (not RTM-eligible); active players resolve previousTeam
  // from their IPL 2026 squad first, then their 2024/prev IPL franchise.
  const previousTeam =
    p.category === 'Legend' ? null : PREV_TEAM_2026_BY_NAME.get(key) || p.team2026 || null

  dedupedList.push({
    ...p,
    previousTeam,
    srNo: dedupedList.length + 1,
    setNo: setNumberByCode.get(p.setCode),
    setName: formatSetLabel(p.setCode),
  })
}

export const IPL_2027_AUCTION_PLAYERS = dedupedList

export const IPL_2027_PLAYER_BY_ID = new Map(
  IPL_2027_AUCTION_PLAYERS.map((p) => [p.id, p]),
)

export const IPL_2027_SETS = Array.from(
  new Map(
    IPL_2027_AUCTION_PLAYERS.map((p) => [
      p.setCode,
      { setNo: p.setNo, setCode: p.setCode, setName: p.setName },
    ]),
  ).values(),
)
