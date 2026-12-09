// Clean, restrained mobile-only action dock positioned cleanly above the floating BottomNav.
// Keeps primary actions immediately reachable by thumb without scrolling to the bottom.

export default function MobileActionDock({ children, tone = 'white' }) {
  const surface =
    tone === 'mint'
      ? 'border-brand-strong/20 bg-sage-leader/95 text-ink'
      : 'border-hairline bg-white/95 text-ink'

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(82px+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 lg:hidden">
      <div
        className={`pointer-events-auto flex w-full max-w-[440px] items-center justify-between gap-3 rounded-[20px] border px-4 py-2.5 shadow-[0_10px_30px_rgba(15,23,42,0.10)] backdrop-blur-md ${surface}`}
      >
        {children}
      </div>
    </div>
  )
}
