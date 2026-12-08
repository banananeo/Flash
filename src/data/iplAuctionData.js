// Franchise registry, local Figma crests/portraits, and full IPL 2026 25-player squads for retention selection.

import { IPL_2026_SQUADS_BY_TEAM } from './ipl2026Squads'
import miLogo from '../assets/ipl/teams/mi.png'
import cskLogo from '../assets/ipl/teams/csk.png'
import rcbLogo from '../assets/ipl/teams/rcb.png'
import kkrLogo from '../assets/ipl/teams/kkr.png'
import srhLogo from '../assets/ipl/teams/srh.png'
import dcLogo from '../assets/ipl/teams/dc.png'
import gtLogo from '../assets/ipl/teams/gt.png'
import lsgLogo from '../assets/ipl/teams/lsg.png'
import pbksLogo from '../assets/ipl/teams/pbks.png'
import rrLogo from '../assets/ipl/teams/rr.png'

import bumrahImg from '../assets/ipl/players/bumrah.png'
import suryakumarImg from '../assets/ipl/players/suryakumar.png'
import hardikImg from '../assets/ipl/players/hardik.png'
import rohitImg from '../assets/ipl/players/rohit.png'
import tilakImg from '../assets/ipl/players/tilak.png'
import buttlerImg from '../assets/ipl/players/buttler.png'

export const AUCTION_RULES = {
  STARTING_PURSE_LAKH: 12000, // ₹120 Cr
  MAX_RETENTIONS: 6,
  MIN_SQUAD: 18,
  MAX_SQUAD: 25,
  MAX_OVERSEAS: 8,
  BID_CLOCK_SECONDS: 15,
}

export const PLAYER_PORTRAITS = {
  'jasprit-bumrah': bumrahImg,
  'suryakumar-yadav': suryakumarImg,
  'hardik-pandya': hardikImg,
  'rohit-sharma': rohitImg,
  'tilak-varma': tilakImg,
  'jos-buttler': buttlerImg,
}

export const IPL_AUCTION_FRANCHISES = [
  {
    code: 'MI',
    name: 'Mumbai Indians',
    tagline: 'Your badge. Your next chapter. Your call.',
    color: '#1D4ED8',
    logo: miLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.MI,
  },
  {
    code: 'CSK',
    name: 'Chennai Super Kings',
    tagline: 'Yellow jersey. Ice-cold chases. Your call.',
    color: '#CA8A04',
    logo: cskLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.CSK,
  },
  {
    code: 'RCB',
    name: 'Royal Challengers Bengaluru',
    tagline: 'Bold cricket. Chinnaswamy roar. Your call.',
    color: '#E11D48',
    logo: rcbLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.RCB,
  },
  {
    code: 'KKR',
    name: 'Kolkata Knight Riders',
    tagline: 'Eden nights. Fearless intent. Your call.',
    color: '#6D28D9',
    logo: kkrLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.KKR,
  },
  {
    code: 'SRH',
    name: 'Sunrisers Hyderabad',
    tagline: 'Relentless fire. Orange army. Your call.',
    color: '#EA580C',
    logo: srhLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.SRH,
  },
  {
    code: 'DC',
    name: 'Delhi Capitals',
    tagline: 'New energy. Kotla grit. Your call.',
    color: '#2563EB',
    logo: dcLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.DC,
  },
  {
    code: 'GT',
    name: 'Gujarat Titans',
    tagline: 'Built for big nights. Ahmedabad pride. Your call.',
    color: '#0F172A',
    logo: gtLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.GT,
  },
  {
    code: 'LSG',
    name: 'Lucknow Super Giants',
    tagline: 'Ekana ambition. Power hitters. Your call.',
    color: '#0284C7',
    logo: lsgLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.LSG,
  },
  {
    code: 'PBKS',
    name: 'Punjab Kings',
    tagline: 'Fresh firepower. Fearless table. Your call.',
    color: '#DC2626',
    logo: pbksLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.PBKS,
  },
  {
    code: 'RR',
    name: 'Rajasthan Royals',
    tagline: 'Royal flair. Fearless youth. Your call.',
    color: '#DB2777',
    logo: rrLogo,
    retentions: IPL_2026_SQUADS_BY_TEAM.RR,
  },
]

export const FRANCHISE_BY_CODE = new Map(
  IPL_AUCTION_FRANCHISES.map((f) => [f.code, f]),
)

export function getFranchise(code) {
  return FRANCHISE_BY_CODE.get(code) || IPL_AUCTION_FRANCHISES[0]
}

export function getPortraitForPlayer(player) {
  if (!player) return null
  if (player.portraitKey && PLAYER_PORTRAITS[player.portraitKey]) {
    return PLAYER_PORTRAITS[player.portraitKey]
  }
  const slug = String(player.name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
  return PLAYER_PORTRAITS[slug] || null
}

export function getPlayerInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'IP'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}
