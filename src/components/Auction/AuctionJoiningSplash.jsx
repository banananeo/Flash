import { motion } from 'framer-motion'
import flashSymbol from '../../assets/icons/flash-symbol.svg'
import { useAuctionStore } from '../../store/useAuctionStore'

export default function AuctionJoiningSplash() {
  const joiningMeta = useAuctionStore((s) => s.joiningMeta)
  const room = useAuctionStore((s) => s.room)

  const roomName = (joiningMeta?.roomName || room?.name || 'MATCHDAY CREW').toUpperCase()
  const code = joiningMeta?.code || room?.code || '••••••'
  const progress = joiningMeta?.progress || 72
  const statusLeft = joiningMeta?.statusLeft || 'Room verified'
  const statusRight = joiningMeta?.statusRight || 'Syncing teams…'
  const existingCount = joiningMeta?.existingCount ?? 0

  return (
    <div className="mx-auto flex min-h-[68vh] w-full max-w-[680px] flex-col items-center justify-center py-8 text-center lg:min-h-[72vh]">
      <div className="flex w-full flex-col items-center gap-6">
        <div className="inline-flex items-center rounded-full bg-sage-leader px-4 py-[9px]">
          <span className="text-[11px] font-bold tracking-[0.04em] text-brand-strong">
            {roomName}  /  {code}
          </span>
        </div>

        <motion.div
          animate={{ scale: [1, 1.03, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="grid size-[112px] place-items-center rounded-full bg-sage-leader lg:size-[148px]"
        >
          <img
            src={flashSymbol}
            alt="Flash"
            width={60}
            height={60}
            className="size-[45px] object-contain lg:size-[60px]"
          />
        </motion.div>

        <h1 className="font-display text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-ink lg:text-[48px]">
          Your seat is waiting.
        </h1>

        <p className="text-[14px] font-medium text-muted">
          Getting the room ready for your next big call.
        </p>

        <div className="flex w-full max-w-[338px] flex-col gap-3 px-2 lg:max-w-[480px] lg:px-0">
          <div className="h-[4px] w-full overflow-hidden rounded-full bg-hairline">
            <motion.div
              initial={{ width: '16%' }}
              animate={{ width: `${Math.min(100, Math.max(20, progress))}%` }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
              className="h-full rounded-full bg-pulse"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-brand-strong">{statusLeft}</span>
            <span className="font-medium text-muted">{statusRight}</span>
          </div>
        </div>

        <p className="text-[12px] font-medium text-muted">
          {existingCount > 0
            ? `${existingCount} ${existingCount === 1 ? 'manager is' : 'managers are'} already in the room.`
            : 'Setting up your franchise table.'}
        </p>
      </div>
    </div>
  )
}
