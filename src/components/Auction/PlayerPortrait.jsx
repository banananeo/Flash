import { useState } from 'react'
import { getPlayerInitials, getPortraitMetaForPlayer } from '../../data/iplAuctionData'

// Renders verified studio cutouts (object-contain) and studio headshots (object-cover),
// falling back cleanly to a Nordic Daylight monogram when no photo is available.
export default function PlayerPortrait({
  player,
  variant = 'hero', // 'hero' | 'mobileHero' | 'row'
  className = '',
}) {
  const [failedSrc, setFailedSrc] = useState('')
  const meta = getPortraitMetaForPlayer(player)
  const src = meta?.src || null
  const isPhoto = meta?.kind === 'photo'
  const initials = getPlayerInitials(player?.name)

  const bgClass = variant === 'row' ? 'bg-sage rounded-[10px]' : 'bg-sage-leader rounded-[16px]'

  if (src && failedSrc !== src) {
    return (
      <div className={`relative overflow-hidden ${bgClass} ${className}`}>
        <img
          src={src}
          alt={player?.name || 'Player portrait'}
          loading={variant === 'row' ? 'lazy' : 'eager'}
          decoding="async"
          onError={() => setFailedSrc(src)}
          className={
            isPhoto
              ? 'h-full w-full object-cover object-top'
              : 'h-full w-full object-contain object-bottom'
          }
        />
      </div>
    )
  }

  const isHero = variant === 'hero'
  const isMobileHero = variant === 'mobileHero'

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden ${bgClass} ${className}`}
      aria-label={player?.name || 'Player avatar'}
    >
      {/* Subtle architectural concentric ring */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-full border ${
          variant === 'row'
            ? 'size-[44px] border-brand-strong/10'
            : isMobileHero
              ? 'size-[72px] border-brand-strong/15'
              : 'size-[164px] border-brand-strong/15'
        }`}
      />
      <span
        className={`relative font-display font-bold tracking-[-0.03em] text-brand-strong ${
          isHero
            ? 'text-[54px]'
            : isMobileHero
              ? 'text-[26px]'
              : 'text-[16px]'
        }`}
      >
        {initials}
      </span>
      {isHero && player?.roleCode ? (
        <span className="relative mt-2 rounded-full bg-white/80 px-3 py-1 font-display text-[10px] font-bold uppercase tracking-[0.1em] text-brand-strong">
          {player.nationCode || player.country} · {player.roleCode}
        </span>
      ) : null}
    </div>
  )
}
