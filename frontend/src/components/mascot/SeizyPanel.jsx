import { useEffect, useRef } from 'react'
import SeizyMascot from './SeizyMascot.jsx'
import { CONNECTION_COPY } from './mascot.config.js'

function SeizyPanel({ connectionStatus, onClose }) {
  const closeButtonRef = useRef(null)

  useEffect(() => {
    closeButtonRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const isConcerned = connectionStatus === 'failed'
  const state =
    connectionStatus === 'connected'
      ? 'happy'
      : connectionStatus === 'failed'
        ? 'concerned'
        : 'thinking'

  return (
    <section
      aria-label="Meet SEIZY"
      className="absolute left-0 top-[calc(100%+0.75rem)] z-30 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-zinc-700 bg-zinc-900 p-4 shadow-2xl shadow-black/40"
      role="dialog"
    >
      <div className="flex items-start justify-between gap-3">
        <SeizyMascot size="medium" state={state} />
        <button
          aria-label="Close SEIZY panel"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          onClick={onClose}
          ref={closeButtonRef}
          type="button"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <h2 className="mt-3 text-base font-semibold text-white">Hi, I’m SEIZY!</h2>
      <p className="mt-1 text-sm leading-6 text-zinc-400">
        I’m your friendly SeisChat companion. I’ll quietly let you know how the
        conversation is doing.
      </p>
      <div
        className={`mt-4 rounded-xl border px-3 py-2 text-xs ${
          isConcerned
            ? 'border-amber-400/20 bg-amber-400/10 text-amber-100'
            : 'border-blue-400/20 bg-blue-400/10 text-blue-100'
        }`}
      >
        {CONNECTION_COPY[connectionStatus] ?? 'Waiting for a connection.'}
      </div>
      <p className="mt-3 text-xs leading-5 text-zinc-500">
        Tip: press Enter to send, or Shift + Enter for a new line.
      </p>
    </section>
  )
}

export default SeizyPanel
