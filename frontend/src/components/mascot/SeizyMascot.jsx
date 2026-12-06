import seizyImage from '../../assets/mascot/seizy-transparent.png'
import SeizyMessage from './SeizyMessage.jsx'
import { SEIZY_SIZES, SEIZY_STATES } from './mascot.config.js'

function SeizyMascot({
  alt = 'SEIZY, the friendly SeisChat mascot',
  className = '',
  message,
  messageId,
  messageTone = 'friendly',
  size = 'medium',
  state = 'idle',
}) {
  const stateConfig = SEIZY_STATES[state] ?? SEIZY_STATES.idle
  const sizeClass = SEIZY_SIZES[size] ?? SEIZY_SIZES.medium

  return (
    <div
      className={`flex items-center gap-3 ${className}`}
      data-seizy-state={state}
    >
      <div
        className={`seizy-mascot shrink-0 drop-shadow-[0_10px_16px_rgba(14,116,244,0.18)] ${sizeClass} ${stateConfig.motionClass}`}
      >
        <img
          alt={alt}
          className="h-full w-full object-contain"
          src={seizyImage}
        />
      </div>
      {message ? (
        <div className="min-w-0 max-w-xs" role="status" aria-live="polite">
          <SeizyMessage id={messageId} tone={messageTone}>
            {message}
          </SeizyMessage>
        </div>
      ) : null}
      <span className="sr-only">SEIZY is {stateConfig.label}.</span>
    </div>
  )
}

export default SeizyMascot
