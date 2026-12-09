// Official TATA IPL 2027 Retained Player List (184 players across all 10 franchises)
// Source: https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-announced
// & official BCCI PDF TATA_IPL_2027_-_Retained_Player_List.pdf (Nov 18, 2026).
// Tuple: [name, roleCode, overseas, salaryLakh, traded]

import { AUCTION_RULES } from './iplAuctionData'
import { IPL_2026_SQUADS_BY_TEAM } from './ipl2026Squads'

const ROLE_LOOKUP = new Map()
for (const squad of Object.values(IPL_2026_SQUADS_BY_TEAM)) {
  for (const p of squad) {
    ROLE_LOOKUP.set(
      String(p.name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim(),
      p.roleCode,
    )
  }
}

function normName(name = '') {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function makeShortName(name) {
  const parts = String(name).trim().split(/\s+/)
  if (parts.length <= 1) return name
  if (parts[0] === 'KL' || parts[0] === 'T.' || parts[0] === 'R.') return name
  if (name === 'Suryakumar Yadav') return 'Suryakumar'
  if (name === 'Hardik Pandya') return 'Hardik'
  if (name === 'Rohit Sharma') return 'Rohit'
  if (name === 'Tilak Varma') return 'Tilak'
  return parts[parts.length - 1]
}

// Sorted descending by official salary per team so top-6 fair core selection is instant & deterministic
const RAW_OFFICIAL_2027_RETENTIONS = {
  CSK: [
    ['Ruturaj Gaikwad', 'BAT', false, 1800, false],
    ['Sanju Samson', 'WK', false, 1800, false],
    ['Kartik Sharma', 'BAT', false, 1420, false],
    ['Shivam Dube', 'AR', false, 1200, false],
    ['Noor Ahmad', 'BOWL', true, 1000, false],
    ['Liam Livingstone', 'BAT', true, 600, true],
    ['Rahul Chahar', 'BOWL', false, 520, false],
    ['Anshul Kamboj', 'BOWL', false, 340, false],
    ['Jack Edwards', 'AR', true, 300, true],
    ['Dewald Brevis', 'BAT', true, 220, false],
    ['Gurjapneet Singh', 'BOWL', false, 220, false],
    ['Akeal Hosein', 'BOWL', true, 200, false],
    ['Jamie Overton', 'AR', true, 150, false],
    ['Sarfaraz Khan', 'BAT', false, 75, false],
    ['Ayush Mhatre', 'BAT', false, 30, false],
    ['Mukesh Choudhary', 'BOWL', false, 30, false],
    ['Ramakrishna Ghosh', 'BAT', false, 30, false],
    ['Shreyas Gopal', 'AR', false, 30, false],
    ['Urvil Patel', 'WK', false, 30, false],
  ],
  DC: [
    ['Axar Patel', 'AR', false, 1650, false],
    ['Rishabh Pant', 'WK', false, 1500, true],
    ['KL Rahul', 'WK', false, 1400, false],
    ['Tristan Stubbs', 'BAT', true, 1000, false],
    ['Auqib Dar', 'AR', false, 840, false],
    ['Mukesh Kumar', 'BOWL', false, 800, false],
    ['Ashutosh Sharma', 'BAT', false, 380, false],
    ['David Miller', 'BAT', true, 200, false],
    ['Kyle Jamieson', 'BOWL', true, 200, false],
    ['Lungisani Ngidi', 'BOWL', true, 200, false],
    ['Sameer Rizvi', 'BAT', false, 95, false],
    ['Prithvi Shaw', 'BAT', false, 75, false],
    ['Vipraj Nigam', 'BOWL', false, 50, false],
    ['Madhav Tiwari', 'BAT', false, 40, false],
    ['Zeeshan Ansari', 'BOWL', false, 40, true],
    ['Tripurana Vijay', 'BOWL', false, 30, false],
  ],
  GT: [
    ['Rashid Khan', 'BOWL', true, 1800, false],
    ['Shubman Gill', 'BAT', false, 1650, false],
    ['Jos Buttler', 'WK', true, 1575, false],
    ['Mohammad Siraj', 'BOWL', false, 1225, false],
    ['Kagiso Rabada', 'BOWL', true, 1075, false],
    ['Prasidh Krishna', 'BOWL', false, 950, false],
    ['Sai Sudharsan', 'BAT', false, 850, false],
    ['Jason Holder', 'AR', true, 700, false],
    ['Harshal Patel', 'BOWL', false, 400, true],
    ['Rahul Tewatia', 'AR', false, 400, false],
    ['Washington Sundar', 'AR', false, 320, false],
    ['Glenn Phillips', 'BAT', true, 200, false],
    ['R. Sai Kishore', 'BOWL', false, 200, false],
    ['Tom Banton', 'WK', true, 200, false],
    ['Gurnoor Singh Brar', 'BOWL', false, 130, false],
    ['Mohd. Arshad Khan', 'AR', false, 130, false],
    ['Ashok Sharma', 'BOWL', false, 90, false],
    ['Jayant Yadav', 'AR', false, 75, false],
    ['Kumar Kushagra', 'WK', false, 65, false],
    ['Anuj Rawat', 'WK', false, 30, false],
    ['Manav Suthar', 'BOWL', false, 30, false],
    ['Nishant Sindhu', 'AR', false, 30, false],
  ],
  KKR: [
    ['Cameron Green', 'AR', true, 2520, false],
    ['Rinku Singh', 'BAT', false, 1300, false],
    ['Sunil Narine', 'AR', true, 1200, false],
    ['Varun Chakaravarthy', 'BOWL', false, 1200, false],
    ['Harshit Rana', 'BOWL', false, 400, false],
    ['Ramandeep Singh', 'AR', false, 400, false],
    ['Angkrish Raghuvanshi', 'BAT', false, 300, false],
    ['Finn Allen', 'BAT', true, 200, false],
    ['Vaibhav Arora', 'BOWL', false, 180, false],
    ['Rovman Powell', 'BAT', true, 150, false],
    ['Tim Seifert', 'WK', true, 150, false],
    ['Manish Pandey', 'BAT', false, 75, false],
    ['Anukul Roy', 'AR', false, 40, false],
    ['Kartik Tyagi', 'BOWL', false, 30, false],
    ['Prashant Solanki', 'BOWL', false, 30, false],
    ['Sarthak Ranjan', 'BAT', false, 30, false],
    ['Saurabh Dubey', 'BOWL', false, 30, false],
  ],
  LSG: [
    ['Nicholas Pooran', 'WK', true, 2100, false],
    ['Kuldeep Yadav', 'BOWL', false, 1325, true],
    ['Mayank Yadav', 'BOWL', false, 1100, false],
    ['Josh Inglis', 'WK', true, 860, false],
    ['Abdul Samad', 'BAT', false, 420, false],
    ['Ayush Badoni', 'BAT', false, 400, false],
    ['Mohsin Khan', 'BOWL', false, 400, false],
    ['Mitchell Marsh', 'AR', true, 340, false],
    ['Mukul Choudhary', 'BAT', false, 260, false],
    ['Sam Curran', 'AR', true, 240, true],
    ['Shahbaz Ahmed', 'AR', false, 240, false],
    ['Akshat Raghuwanshi', 'BAT', false, 220, false],
    ['Aiden Markram', 'BAT', true, 200, false],
    ['Akash Singh', 'BOWL', false, 30, false],
    ['Arjun Tendulkar', 'BOWL', false, 30, false],
    ['Arshin Kulkarni', 'BAT', false, 30, false],
    ['Digvesh Rathi', 'BOWL', false, 30, false],
    ['Prince Yadav', 'BOWL', false, 30, false],
  ],
  MI: [
    ['Arshdeep Singh', 'BOWL', false, 1800, true],
    ['Jasprit Bumrah', 'BOWL', false, 1800, false],
    ['Suryakumar Yadav', 'BAT', false, 1635, false],
    ['Rohit Sharma', 'BAT', false, 1630, false],
    ['Tilak Varma', 'BAT', false, 800, false],
    ['Naman Dhir', 'BAT', false, 525, false],
    ['Will Jacks', 'AR', true, 525, false],
    ['Sherfane Rutherford', 'BAT', true, 260, false],
    ['Mitchell Santner', 'AR', true, 200, false],
    ['Shardul Thakur', 'BOWL', false, 200, false],
    ['Quinton de Kock', 'WK', true, 100, false],
    ['Ryan Rickelton', 'WK', true, 100, false],
    ['Corbin Bosch', 'AR', true, 75, false],
    ['Ashwani Kumar', 'BOWL', false, 30, false],
    ['Raghu Sharma', 'BOWL', false, 30, false],
    ['Raj Angad Bawa', 'AR', false, 30, false],
  ],
  PBKS: [
    ['Shreyas Iyer', 'BAT', false, 2675, false],
    ['Hardik Pandya', 'AR', false, 1800, true],
    ['Yuzvendra Chahal', 'BOWL', false, 1800, false],
    ['Marcus Stoinis', 'AR', true, 1100, false],
    ['Marco Jansen', 'AR', true, 700, false],
    ['Shashank Singh', 'BAT', false, 550, false],
    ['Ben Dwarshuis', 'BOWL', true, 440, false],
    ['Prabhsimran Singh', 'WK', false, 400, false],
    ['Priyansh Arya', 'BAT', false, 380, false],
    ['Cooper Connolly', 'AR', true, 300, false],
    ['Azmatullah Omarzai', 'AR', true, 240, false],
    ['Vyshak Vijaykumar', 'BOWL', false, 180, false],
    ['Yash Thakur', 'BOWL', false, 160, false],
    ['Harpreet Brar', 'BOWL', false, 150, false],
    ['Vishnu Vinod', 'WK', false, 95, false],
    ['Xavier Bartlett', 'BOWL', true, 80, false],
    ['Harnoor Pannu', 'BAT', false, 30, false],
    ['Musheer Khan', 'BAT', false, 30, false],
    ['Suryansh Shedge', 'AR', false, 30, false],
  ],
  RR: [
    ['Yashasvi Jaiswal', 'BAT', false, 1800, false],
    ['Dhruv Jurel', 'WK', false, 1400, false],
    ['Ravindra Jadeja', 'AR', false, 1400, false],
    ['Riyan Parag', 'AR', false, 1400, false],
    ['Jofra Archer', 'BOWL', true, 1250, false],
    ['Mohammed Shami', 'BOWL', false, 800, true],
    ['Ravi Bishnoi', 'BOWL', false, 720, false],
    ['Sandeep Sharma', 'BOWL', false, 400, false],
    ['Nandre Burger', 'BOWL', true, 350, false],
    ['Dasun Shanaka', 'AR', true, 200, false],
    ['Vaibhav Sooryavanshi', 'BAT', false, 110, false],
    ['Donovan Ferreira', 'WK', true, 100, false],
    ['Sushant Mishra', 'BOWL', false, 90, false],
    ['Shubham Dubey', 'BAT', false, 80, false],
    ['Manimaran Siddharth', 'BOWL', false, 75, true],
    ['Aman Rao Perala', 'BAT', false, 30, false],
    ['Brijesh Sharma', 'BOWL', false, 30, false],
    ['Lhuan-dre Pretorius', 'WK', true, 30, false],
    ['Yash Raj Punja', 'BOWL', false, 30, false],
  ],
  RCB: [
    ['Virat Kohli', 'BAT', false, 2100, false],
    ['Josh Hazlewood', 'BOWL', true, 1250, false],
    ['Phil Salt', 'WK', true, 1150, false],
    ['Jitesh Sharma', 'WK', false, 1100, false],
    ['Rajat Patidar', 'BAT', false, 1100, false],
    ['Bhuvneshwar Kumar', 'BOWL', false, 1075, false],
    ['Venkatesh Iyer', 'AR', false, 700, false],
    ['Rasikh Dar', 'BOWL', false, 600, false],
    ['Krunal Pandya', 'AR', false, 575, false],
    ['Yash Dayal', 'BOWL', false, 500, false],
    ['Tim David', 'BAT', true, 300, false],
    ['Suyash Sharma', 'BOWL', false, 260, false],
    ['Devdutt Padikkal', 'BAT', false, 200, false],
    ['Jacob Duffy', 'BOWL', true, 200, false],
    ['Nuwan Thushara', 'BOWL', true, 160, false],
    ['Romario Shepherd', 'AR', true, 150, false],
    ['Jordan Cox', 'WK', true, 75, false],
    ['Abhinandan Singh', 'BOWL', false, 30, false],
    ['Kanishk Chouhan', 'BOWL', false, 30, false],
    ['Vicky Ostwal', 'BOWL', false, 30, false],
  ],
  SRH: [
    ['Heinrich Klaasen', 'WK', true, 2300, false],
    ['Pat Cummins', 'BOWL', true, 1800, false],
    ['Abhishek Sharma', 'AR', false, 1400, false],
    ['Ishan Kishan', 'WK', false, 1125, false],
    ['Nitish Kumar Reddy', 'AR', false, 600, false],
    ['T. Natarajan', 'BOWL', false, 500, true],
    ['Khaleel Ahmed', 'BOWL', false, 480, true],
    ['Nathan Ellis', 'BOWL', true, 200, true],
    ['Salil Arora', 'WK', false, 150, false],
    ['Eshan Malinga', 'BOWL', true, 120, false],
    ['Brydon Carse', 'AR', true, 100, false],
    ['Aniket Verma', 'BAT', false, 30, false],
    ['Harsh Dubey', 'BOWL', false, 30, false],
    ['Krains Fuletra', 'BOWL', false, 30, false],
    ['Praful Hinge', 'BOWL', false, 30, false],
    ['Sakib Hussain', 'BOWL', false, 30, false],
    ['Shivang Kumar', 'BOWL', false, 30, false],
    ['Smaran Ravichandran', 'BAT', false, 30, false],
  ],
}

export const IPL_2027_OFFICIAL_RETENTIONS_BY_TEAM = Object.fromEntries(
  Object.entries(RAW_OFFICIAL_2027_RETENTIONS).map(([teamCode, rows]) => [
    teamCode,
    rows.map(([name, roleCode, overseas, salaryLakh, traded], idx) => ({
      id: `ai27-${teamCode.toLowerCase()}-${idx + 1}`,
      name,
      shortName: makeShortName(name),
      roleCode: roleCode || ROLE_LOOKUP.get(normName(name)) || 'BAT',
      country: overseas ? 'Overseas' : 'India',
      overseas: Boolean(overseas),
      feeLakh: salaryLakh,
      traded: Boolean(traded),
    })),
  ]),
)

// Normalize alternate spellings for cross-team dedup (e.g. Mohammad/Mohammed Shami, Syed Khaleel/Khaleel Ahmed)
function canonicalPlayerKey(name = '') {
  const n = normName(name)
  if (n === 'mohammed shami' || n === 'mohammad shami') return 'mohammad shami'
  if (n === 'syed khaleel ahmed' || n === 'khaleel ahmed') return 'khaleel ahmed'
  if (n === 'vaibhav sooryavanshi' || n === 'vaibhav suryavanshi') return 'vaibhav suryavanshi'
  if (n === 'digvesh rathi' || n === 'digvesh singh rathi') return 'digvesh rathi'
  if (n === 'lhuan dre pretorious' || n === 'lhuan dre pretorius') return 'lhuan dre pretorius'
  if (n === 'smaran ravichandaran' || n === 'smaran ravichandran') return 'smaran ravichandran'
  if (n === 'allah mohammad ghazanfar' || n === 'allah ghazanfar') return 'allah ghazanfar'
  if (n === 'ravichandaran ashwin' || n === 'ravichandran ashwin') return 'ravichandran ashwin'
  if (n === 'shahbaz ahamad' || n === 'shahbaz ahmed') return 'shahbaz ahmed'
  return n
}

export { canonicalPlayerKey }

// Realistic IPL 2025 mega-auction retention counts per AI franchise so every AI team
// dynamically earns 1–4 RTM cards (6 - retentions.length) alongside human managers.
export const AI_RETENTION_TARGET_BY_TEAM = {
  MI: 5, // 1 RTM
  CSK: 5, // 1 RTM
  RCB: 3, // 3 RTMs
  KKR: 5, // 1 RTM
  SRH: 5, // 1 RTM
  DC: 4, // 2 RTMs
  GT: 5, // 1 RTM
  LSG: 4, // 2 RTMs
  PBKS: 2, // 4 RTMs
  RR: 5, // 1 RTM
}

/**
 * Builds deterministic AI retentions for every unclaimed franchise from the official
 * TATA IPL 2027 Retained Player List, strictly respecting Flash's Mega-Auction cap
 * (<= 6 players, <= ₹120 Cr purse, <= 8 overseas) AND skipping any player already
 * retained by a human manager (including cross-team 2027 trades).
 */
export function buildAiRetentionsForRoom(
  existingSeats = {},
  {
    maxPerTeam = null,
    maxPurseLakh = AUCTION_RULES.STARTING_PURSE_LAKH,
    maxOverseas = AUCTION_RULES.MAX_OVERSEAS,
  } = {},
) {
  const claimedByHumans = new Set()
  const takenPlayerKeys = new Set()

  for (const [code, seat] of Object.entries(existingSeats || {})) {
    if (seat && !seat.isAi) {
      claimedByHumans.add(code)
      for (const p of seat.retentions || []) {
        const key = canonicalPlayerKey(p?.name)
        if (key) takenPlayerKeys.add(key)
      }
    }
  }

  const aiRetentions = {}
  const teamOrder = ['MI', 'CSK', 'RCB', 'KKR', 'SRH', 'DC', 'GT', 'LSG', 'PBKS', 'RR']

  for (const code of teamOrder) {
    if (claimedByHumans.has(code)) continue
    const teamLimit = Math.min(
      AUCTION_RULES.MAX_RETENTIONS,
      maxPerTeam != null ? maxPerTeam : AI_RETENTION_TARGET_BY_TEAM[code] ?? 4,
    )
    const candidates = IPL_2027_OFFICIAL_RETENTIONS_BY_TEAM[code] || []
    const picked = []
    let spent = 0
    let os = 0

    for (const p of candidates) {
      if (picked.length >= teamLimit) break
      const key = canonicalPlayerKey(p.name)
      if (takenPlayerKeys.has(key)) continue
      if (p.overseas && os >= maxOverseas) continue
      if (spent + p.feeLakh > maxPurseLakh) continue

      picked.push({
        id: p.id,
        name: p.name,
        shortName: p.shortName,
        roleCode: p.roleCode,
        country: p.country,
        overseas: p.overseas,
        feeLakh: p.feeLakh,
      })
      takenPlayerKeys.add(key)
      spent += p.feeLakh
      if (p.overseas) os += 1
    }

    aiRetentions[code] = picked
  }

  return aiRetentions
}
