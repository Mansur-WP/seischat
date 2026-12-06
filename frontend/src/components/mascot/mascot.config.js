export const SEIZY_STATES = {
  idle: {
    label: 'resting',
    motionClass: 'seizy-idle',
  },
  greeting: {
    label: 'waving hello',
    motionClass: 'seizy-greeting',
  },
  attentive: {
    label: 'paying attention',
    motionClass: 'seizy-attentive',
  },
  thinking: {
    label: 'thinking',
    motionClass: 'seizy-thinking',
  },
  celebrating: {
    label: 'celebrating',
    motionClass: 'seizy-celebrating',
  },
  happy: {
    label: 'happy',
    motionClass: 'seizy-happy',
  },
  concerned: {
    label: 'concerned',
    motionClass: 'seizy-concerned',
  },
}

export const SEIZY_SIZES = {
  small: 'h-10 w-10',
  medium: 'h-24 w-24 sm:h-28 sm:w-28',
  large: 'h-36 w-36 sm:h-48 sm:w-48 lg:h-56 lg:w-56',
}

export const CONNECTION_COPY = {
  connected: 'Connected and ready to chat.',
  connecting: 'Connecting to the conversation…',
  reconnecting: 'Reconnecting. Your draft stays safe.',
  failed: 'Chat is unavailable right now.',
}
