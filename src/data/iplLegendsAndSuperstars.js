// Curated IPL Legends (24) & Marquee International Superstars / 2027 Standouts
// Sourced from the user's custom Legends & Superstars JSON + top 2027 capped standouts
// not present in the IPL 2025 Mega Auction list.
// Any superstar retained by a human OR AI franchise is automatically excluded from live lots
// via getEffectiveAuctionPool().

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

function mapRoleToCode(role = '') {
  const r = String(role).toLowerCase()
  if (r.includes('wk') || r.includes('wicketkeeper')) return 'WK'
  if (r.includes('all-rounder') || r.includes('all rounder')) return 'AR'
  if (r.includes('bowler') || r.includes('spinner')) return 'BOWL'
  return 'BAT'
}

// Tuple: [slug, setCode, name, role, country, baseLakh, category, iplMatches, iplRuns, iplWickets, aiTier, bowlingStyle]
const RAW_LEGENDS_AND_SUPERSTARS = [
  // ==================== IPL LEGENDS (24 Players · LG1–LG3) ====================
  ['ab-de-villiers', 'LG1', 'AB de Villiers', 'Batter / WK', 'South Africa', 150, 'Legend', 184, 5162, 0, 'S+', ''],
  ['chris-gayle', 'LG1', 'Chris Gayle', 'Opening Batter', 'West Indies', 150, 'Legend', 142, 4965, 18, 'S+', 'RIGHT ARM Off Spin'],
  ['suresh-raina', 'LG1', 'Suresh Raina', 'Batter', 'India', 100, 'Legend', 205, 5528, 25, 'S+', 'RIGHT ARM Off Spin'],
  ['david-warner', 'LG1', 'David Warner', 'Opening Batter', 'Australia', 150, 'Legend', 184, 6565, 0, 'S', ''],
  ['kieron-pollard', 'LG1', 'Kieron Pollard', 'All-rounder', 'West Indies', 150, 'Legend', 189, 3412, 69, 'S', 'RIGHT ARM Medium Fast'],
  ['lasith-malinga', 'LG1', 'Lasith Malinga', 'Fast Bowler', 'Sri Lanka', 100, 'Legend', 122, 170, 170, 'S+', 'RIGHT ARM Fast'],
  ['yuvraj-singh', 'LG1', 'Yuvraj Singh', 'All-rounder', 'India', 100, 'Legend', 132, 2750, 36, 'S', 'LEFT ARM Orthodox'],
  ['virender-sehwag', 'LG1', 'Virender Sehwag', 'Opening Batter', 'India', 100, 'Legend', 104, 2728, 0, 'S', 'RIGHT ARM Off Spin'],

  ['dwayne-bravo', 'LG2', 'Dwayne Bravo', 'All-rounder', 'West Indies', 100, 'Legend', 161, 1560, 183, 'S', 'RIGHT ARM Medium Fast'],
  ['shane-watson', 'LG2', 'Shane Watson', 'All-rounder', 'Australia', 100, 'Legend', 145, 3874, 92, 'S', 'RIGHT ARM Fast Medium'],
  ['faf-du-plessis', 'LG2', 'Faf du Plessis', 'Batter', 'South Africa', 100, 'Legend', 145, 4571, 0, 'A+', ''],
  ['gautam-gambhir', 'LG2', 'Gautam Gambhir', 'Opening Batter', 'India', 100, 'Legend', 154, 4217, 0, 'A+', ''],
  ['brendon-mccullum', 'LG2', 'Brendon McCullum', 'Opening Batter / WK', 'New Zealand', 100, 'Legend', 109, 2880, 0, 'A+', ''],
  ['shane-warne', 'LG2', 'Shane Warne', 'Leg-spinner', 'Australia', 100, 'Legend', 55, 198, 57, 'S', 'RIGHT ARM Leg Spin'],
  ['harbhajan-singh', 'LG2', 'Harbhajan Singh', 'Off-spinner', 'India', 75, 'Legend', 163, 833, 150, 'A+', 'RIGHT ARM Off Spin'],
  ['dinesh-karthik', 'LG2', 'Dinesh Karthik', 'Batter / WK', 'India', 75, 'Legend', 257, 4842, 0, 'A+', ''],

  ['robin-uthappa', 'LG3', 'Robin Uthappa', 'Batter / WK', 'India', 75, 'Legend', 205, 4952, 0, 'A', ''],
  ['yusuf-pathan', 'LG3', 'Yusuf Pathan', 'All-rounder', 'India', 75, 'Legend', 174, 3204, 42, 'A', 'RIGHT ARM Off Spin'],
  ['piyush-chawla', 'LG3', 'Piyush Chawla', 'Leg-spinner', 'India', 75, 'Legend', 192, 584, 192, 'A', 'RIGHT ARM Leg Spin'],
  ['amit-mishra', 'LG3', 'Amit Mishra', 'Leg-spinner', 'India', 75, 'Legend', 162, 0, 174, 'A', 'RIGHT ARM Leg Spin'],
  ['anil-kumble', 'LG3', 'Anil Kumble', 'Leg-spinner', 'India', 75, 'Legend', 42, 45, 45, 'A+', 'RIGHT ARM Leg Spin'],
  ['brett-lee', 'LG3', 'Brett Lee', 'Fast Bowler', 'Australia', 75, 'Legend', 38, 76, 25, 'A+', 'RIGHT ARM Fast'],
  ['irfan-pathan', 'LG3', 'Irfan Pathan', 'All-rounder', 'India', 75, 'Legend', 103, 1139, 80, 'A', 'LEFT ARM Fast Medium'],
  ['daniel-vettori', 'LG3', 'Daniel Vettori', 'All-rounder', 'New Zealand', 50, 'Legend', 34, 121, 28, 'A', 'LEFT ARM Orthodox'],

  // ==================== MARQUEE SUPERSTARS & 2027 STANDOUTS (MS1–MS2) ====================
  // Current IPL icons (automatically excluded if retained by human or AI franchise)
  // + marquee international free agents & top 2027 standouts not in the 2025 auction list.
  ['virat-kohli', 'MS1', 'Virat Kohli', 'Top-order Batter', 'India', 200, 'Superstar', null, null, null, 'S+', ''],
  ['jasprit-bumrah', 'MS1', 'Jasprit Bumrah', 'Fast Bowler', 'India', 200, 'Superstar', null, null, null, 'S+', 'RIGHT ARM Fast'],
  ['rohit-sharma', 'MS1', 'Rohit Sharma', 'Opening Batter', 'India', 200, 'Superstar', null, null, null, 'S', ''],
  ['suryakumar-yadav', 'MS1', 'Suryakumar Yadav', 'Middle-order Batter', 'India', 150, 'Superstar', null, null, null, 'S+', ''],
  ['hardik-pandya', 'MS1', 'Hardik Pandya', 'All-rounder', 'India', 150, 'Superstar', null, null, null, 'S+', 'RIGHT ARM Fast Medium'],
  ['shubman-gill', 'MS1', 'Shubman Gill', 'Opening Batter', 'India', 150, 'Superstar', null, null, null, 'S', ''],
  ['rashid-khan', 'MS1', 'Rashid Khan', 'Leg-spin All-rounder', 'Afghanistan', 200, 'Superstar', null, null, null, 'S+', 'RIGHT ARM Leg Spin'],
  ['pat-cummins', 'MS1', 'Pat Cummins', 'Fast Bowler', 'Australia', 200, 'Superstar', null, null, null, 'S', 'RIGHT ARM Fast'],

  ['heinrich-klaasen', 'MS2', 'Heinrich Klaasen', 'Wicketkeeper Batter', 'South Africa', 200, 'Superstar', null, null, null, 'S+', ''],
  ['travis-head', 'MS2', 'Travis Head', 'Opening Batter', 'Australia', 150, 'Superstar', null, null, null, 'S', 'RIGHT ARM Off Spin'],
  ['nicholas-pooran', 'MS2', 'Nicholas Pooran', 'Wicketkeeper Batter', 'West Indies', 200, 'Superstar', null, null, null, 'S', ''],
  ['andre-russell', 'MS2', 'Andre Russell', 'Power-hitting All-rounder', 'West Indies', 200, 'Superstar', null, null, null, 'S', 'RIGHT ARM Fast'],
  ['sunil-narine', 'MS2', 'Sunil Narine', 'Spin All-rounder', 'West Indies', 150, 'Superstar', null, null, null, 'S', 'RIGHT ARM Off Spin'],
  ['ben-stokes', 'MS2', 'Ben Stokes', 'All-rounder', 'England', 200, 'Superstar', 45, null, null, 'A+', 'RIGHT ARM Fast Medium'],
  ['babar-azam', 'MS2', 'Babar Azam', 'Top-order Batter', 'Pakistan', 150, 'Superstar', null, null, null, 'A+', ''],
  ['shaheen-afridi', 'MS2', 'Shaheen Shah Afridi', 'Fast Bowler', 'Pakistan', 150, 'Superstar', null, null, null, 'S', 'LEFT ARM Fast'],
  ['matheesha-pathirana', 'MS2', 'Matheesha Pathirana', 'Fast Bowler', 'Sri Lanka', 200, 'Superstar', 33, null, null, 'S', 'RIGHT ARM Fast'],
  ['shimron-hetmyer', 'MS2', 'Shimron Hetmyer', 'Batter', 'West Indies', 200, 'Superstar', 94, null, null, 'A', ''],
  ['cameron-green', 'MS2', 'Cameron Green', 'All-rounder', 'Australia', 200, 'Superstar', null, null, null, 'S', 'RIGHT ARM Fast Medium'],
  ['bevon-jacobs', 'MS2', 'Bevon Jacobs', 'Batter', 'New Zealand', 200, 'Superstar', 0, null, null, 'B', ''],
  ['mahmudullah', 'MS2', 'Mahmudullah', 'All-rounder', 'Bangladesh', 50, 'Superstar', null, null, null, 'B', 'RIGHT ARM Off Spin'],
]

export const IPL_LEGENDS_AND_SUPERSTARS = RAW_LEGENDS_AND_SUPERSTARS.map(
  ([slug, setCode, name, role, country, reservePriceLakh, category, iplMatches, iplRuns, iplWickets, aiTier, bowlingStyle]) => {
    const parts = name.split(' ')
    const firstName = parts[0]
    const surname = parts.slice(1).join(' ')
    const roleCode = mapRoleToCode(role)
    const overseas = country !== 'India'
    return {
      id: `${category === 'Legend' ? 'leg' : 'star'}-${slug}`,
      setCode,
      firstName,
      surname,
      name,
      country,
      nationCode: NATION_CODE_MAP[country] || country.slice(0, 3).toUpperCase(),
      overseas,
      stateAssociation: '',
      dob: null,
      age: null,
      specialism: roleCode === 'AR' ? 'ALL-ROUNDER' : roleCode === 'WK' ? 'WICKETKEEPER' : roleCode === 'BOWL' ? 'BOWLER' : 'BATTER',
      specialismLabel: role,
      roleCode,
      aiTier,
      battingStyle: null,
      battingLabel: '',
      bowlingStyle: bowlingStyle || '',
      testCaps: null,
      odiCaps: null,
      t20Caps: null,
      iplMatches,
      iplRuns,
      iplWickets,
      team2026: null,
      ipl2026Matches: null,
      category,
      reservePriceLakh,
    }
  },
)
