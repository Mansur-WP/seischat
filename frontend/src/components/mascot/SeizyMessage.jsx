function SeizyMessage({ children, id, tone = 'friendly' }) {
  const toneClasses = {
    friendly: 'border-blue-400/25 bg-blue-400/10 text-blue-50',
    concerned: 'border-amber-300/25 bg-amber-300/10 text-amber-50',
    success: 'border-cyan-300/25 bg-cyan-300/10 text-cyan-50',
  }

  return (
    <p
      className={`relative rounded-2xl border px-4 py-3 text-sm leading-5 shadow-sm ${toneClasses[tone] ?? toneClasses.friendly}`}
      id={id}
    >
      <span
        aria-hidden="true"
        className="absolute -left-1.5 top-5 h-3 w-3 rotate-45 border-b border-l border-current bg-inherit opacity-20"
      />
      {children}
    </p>
  )
}

export default SeizyMessage
