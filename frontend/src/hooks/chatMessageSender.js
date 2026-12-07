const SOCKET_OPEN = 1

export function normalizeMessageContent(content) {
  return typeof content === 'string' ? content.trim() : ''
}

function messageBelongsToUser(message, identity) {
  const messageUser = message?.user ?? message?.author
  if (identity.id && messageUser?.id) {
    return String(messageUser.id) === String(identity.id)
  }

  const username = messageUser?.username ?? message?.username
  return Boolean(
    identity.username &&
      username &&
      username.toLowerCase() === identity.username.toLowerCase(),
  )
}

export function createMessageSender({
  getIdentity,
  getSocket,
  identity: initialIdentity = {},
  timeoutMs = 12000,
}) {
  let pending = null
  let identity = initialIdentity
  let socket = null
  const readIdentity = getIdentity ?? (() => identity)
  const readSocket = getSocket ?? (() => socket)

  function settle(result) {
    if (!pending) return false
    const current = pending
    pending = null
    clearTimeout(current.timeoutId)
    current.resolve(result)
    return true
  }

  function send(content, { replyToId } = {}) {
    const normalizedContent = normalizeMessageContent(content)
    if (!normalizedContent) {
      return Promise.resolve({
        ok: false,
        message: 'Enter a message before sending.',
      })
    }
    if (normalizedContent.length > 2000) {
      return Promise.resolve({
        ok: false,
        message: 'Messages can be up to 2,000 characters.',
      })
    }
    if (pending) {
      return Promise.resolve({
        ok: false,
        message: 'Your previous message is still being sent.',
      })
    }

    const activeSocket = readSocket()
    if (!activeSocket || activeSocket.readyState !== SOCKET_OPEN) {
      return Promise.resolve({
        ok: false,
        message: 'You are offline. Your draft is safe—try again when reconnected.',
      })
    }

    return new Promise((resolve) => {
      const timeoutId = setTimeout(() => {
        settle({
          ok: false,
          message:
            'We could not confirm that message. Your draft is still here.',
        })
      }, timeoutMs)

      pending = { content: normalizedContent, resolve, timeoutId }

      try {
        const payload = { content: normalizedContent }
        if (replyToId) payload.reply_to_id = replyToId
        activeSocket.send(
          JSON.stringify({
            event: 'send_message',
            payload,
          }),
        )
      } catch {
        settle({
          ok: false,
          message: 'Message not sent. Your draft is safe—please try again.',
        })
      }
    })
  }

  function handleNewMessage(message) {
    if (
      !pending ||
      message?.content !== pending.content ||
      !messageBelongsToUser(message, readIdentity())
    ) {
      return false
    }

    return settle({ ok: true, message })
  }

  function handleServerError() {
    return settle({
      ok: false,
      message: 'The message could not be sent. Check it and try again.',
    })
  }

  function handleDisconnect() {
    return settle({
      ok: false,
      message: 'Connection lost while sending. Your draft is safe.',
    })
  }

  return {
    send,
    handleDisconnect,
    handleNewMessage,
    handleServerError,
    hasPending: () => Boolean(pending),
    setIdentity: (nextIdentity) => {
      identity = nextIdentity
    },
    setSocket: (nextSocket) => {
      socket = nextSocket
    },
  }
}
