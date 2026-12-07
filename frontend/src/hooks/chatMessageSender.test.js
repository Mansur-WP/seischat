import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createMessageSender,
  normalizeMessageContent,
} from './chatMessageSender.js'

function createHarness({ readyState = 1, timeoutMs = 100 } = {}) {
  const sent = []
  const socket = {
    readyState,
    send(value) {
      sent.push(JSON.parse(value))
    },
  }
  const sender = createMessageSender({
    getIdentity: () => ({ id: 'user-1', username: 'ada' }),
    getSocket: () => socket,
    timeoutMs,
  })
  return { sender, sent, socket }
}

test('normalizes whitespace and preserves pasted multiline content', () => {
  assert.equal(
    normalizeMessageContent('  first line\nsecond line  '),
    'first line\nsecond line',
  )
  assert.equal(normalizeMessageContent(' \n\t '), '')
})

test('rejects empty messages without touching the socket', async () => {
  const { sender, sent } = createHarness()
  const result = await sender.send('   ')

  assert.equal(result.ok, false)
  assert.equal(sent.length, 0)
})

test('returns failure while disconnected and preserves the caller draft', async () => {
  const { sender, sent } = createHarness({ readyState: 3 })
  const result = await sender.send('Keep this draft')

  assert.equal(result.ok, false)
  assert.match(result.message, /draft is safe/i)
  assert.equal(sent.length, 0)
})

test('resolves success only after the server broadcasts the persisted message', async () => {
  const { sender, sent } = createHarness()
  const resultPromise = sender.send('  Hello team  ')

  assert.deepEqual(sent, [
    { event: 'send_message', payload: { content: 'Hello team' } },
  ])
  assert.equal(sender.hasPending(), true)
  assert.equal(
    sender.handleNewMessage({
      id: 'message-1',
      user: { id: 'user-1', username: 'ada' },
      content: 'Hello team',
    }),
    true,
  )

  const result = await resultPromise
  assert.equal(result.ok, true)
  assert.equal(result.message.id, 'message-1')
})

test('sends reply metadata separately from the message content', async () => {
  const { sender, sent } = createHarness()
  const resultPromise = sender.send('Only my response', {
    replyToId: 'original-message',
  })

  assert.deepEqual(sent, [
    {
      event: 'send_message',
      payload: {
        content: 'Only my response',
        reply_to_id: 'original-message',
      },
    },
  ])
  sender.handleNewMessage({
    id: 'reply-message',
    user: { id: 'user-1', username: 'ada' },
    content: 'Only my response',
  })
  assert.equal((await resultPromise).ok, true)
})

test('ignores another user message with identical content', async () => {
  const { sender } = createHarness({ timeoutMs: 20 })
  const resultPromise = sender.send('Same words')

  assert.equal(
    sender.handleNewMessage({
      user: { id: 'user-2', username: 'grace' },
      content: 'Same words',
    }),
    false,
  )

  const result = await resultPromise
  assert.equal(result.ok, false)
})

test('blocks rapid duplicate submissions while acknowledgement is pending', async () => {
  const { sender, sent } = createHarness()
  const first = sender.send('One message')
  const second = await sender.send('Duplicate click')

  assert.equal(second.ok, false)
  assert.match(second.message, /still being sent/i)
  assert.equal(sent.length, 1)

  sender.handleNewMessage({
    user: { id: 'user-1', username: 'ada' },
    content: 'One message',
  })
  assert.equal((await first).ok, true)
})

test('fails the pending submission when connection drops', async () => {
  const { sender } = createHarness()
  const resultPromise = sender.send('Do not lose me')
  sender.handleDisconnect()

  const result = await resultPromise
  assert.equal(result.ok, false)
  assert.match(result.message, /draft is safe/i)
})

test('rejects content over the backend limit', async () => {
  const { sender, sent } = createHarness()
  const result = await sender.send('x'.repeat(2001))

  assert.equal(result.ok, false)
  assert.equal(sent.length, 0)
})
