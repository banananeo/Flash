import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, X } from 'lucide-react'
import { useScoreStore } from '../store/useScoreStore'
import auctionNavIcon from '../assets/icons/auction.svg'

const STORAGE_KEY = 'flash_update_banner_ipl_auction_v1'

function loadDismissed() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function saveDismissed() {
  try {
    localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    /* ignore storage errors */
  }
}

export default function AuctionUpdateBanner() {
  const view = useScoreStore((s) => s.view)
  const setView = useScoreStore((s) => s.setView)
  const [dismissed, setDismissed] = useState(loadDismissed)

  const visible = !dismissed && view !== 'auction'

  const handleDismiss = () => {
    saveDismissed()
    setDismissed(true)
  }

  const handleOpenAuction = () => {
    saveDismissed()
    setDismissed(true)
    setView('auction')
  }

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="mx-auto w-full max-w-[480px] px-6 pt-3 sm:max-w-[640px] lg:max-w-[1120px] lg:px-10 lg:pt-5"
        >
          <div
            role="region"
            aria-label="New feature update"
            className="flex flex-col gap-3 rounded-[18px] border border-brand-strong/20 bg-sage-leader px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
          >
            <div className="flex min-w-0 items-start gap-3 sm:items-center">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-white/85">
                <img
                  src={auctionNavIcon}
                  alt=""
                  width={20}
                  height={20}
                  aria-hidden="true"
                  className="h-5 w-5 object-contain"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-brand-strong px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.06em] text-white">
                    New Update
                  </span>
                  <p className="font-display text-[14.5px] font-bold leading-snug text-ink">
                    IPL Auction is live
                  </p>
                </div>
                <p className="mt-0.5 text-[12.5px] font-medium leading-[1.4] text-brand-strong">
                  Host or join live multiplayer rooms with retentions and a shareable Playing XI.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleOpenAuction}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12px] font-bold text-white transition-opacity hover:opacity-90 active:scale-[0.98]"
              >
                <span>Open Auction</span>
                <ArrowRight size={13} />
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss update banner"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/70 text-brand-strong transition-colors hover:bg-white hover:text-ink"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
