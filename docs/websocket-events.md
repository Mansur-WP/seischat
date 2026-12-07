# SeisChat WebSocket Events

## Endpoint and Connection Rules

Clients connect to:

```text
/ws/chat
```

The connection must be authenticated using the server-side session in the Secure, HttpOnly cookie. An unauthenticated, expired, or revoked session is rejected. The chatroom is shared; no room identifier is sent because V1 has exactly one room.

All application messages are JSON objects with an `event` discriminator and a `payload` object:

```json
{
  "event": "event_name",
  "payload": {}
}
```

The server is authoritative for IDs, usernames, timestamps, persistence, authorization, and online presence.

## Client-to-Server: `send_message`

**Purpose:** Request creation of a text message in the shared chatroom.

**Payload**

```json
{
  "content": "Hello, everyone!"
}
```

**Example**

```json
{
  "event": "send_message",
  "payload": {
    "content": "Hello, everyone!",
    "reply_to_id": null
  }
}
```

The client must send non-empty text. The server trims or rejects whitespace according to the agreed validation policy, persists the message, assigns its ID and timestamp, and broadcasts `new_message`. The client must not invent a successful message ID or timestamp.

Invalid input produces an `error` event to the requesting client. Message
content is trimmed and must contain 1–2000 characters. `reply_to_id` is optional;
when present, it must reference an existing message. Reply context is never
embedded in `content`.

## Server-to-Client: `new_message`

**Purpose:** Confirm a persisted message to every connected chatroom client.

**Payload**

```json
{
  "id": "uuid",
  "user": {
    "id": "uuid",
    "username": "ada"
  },
  "content": "Hello, everyone!",
  "created_at": "2026-11-09T22:57:22Z",
  "reply_to_id": null,
  "reply_to": null,
  "mentions": []
}
```

**Example**

```json
{
  "event": "new_message",
  "payload": {
    "id": "uuid",
    "user": {
      "id": "uuid",
      "username": "ada"
    },
    "content": "Hello, everyone!",
    "created_at": "2026-11-09T22:57:22Z"
  }
}
```

Clients append or reconcile this message using its server ID. The server sends it only after successful persistence.
`reply_to` contains only the directly referenced message (`id`, `user`,
`content`, and `created_at`), never a chain of parent replies. `mentions`
contains only registered usernames recognized in `content`. If the referenced
message was deleted, `reply_to_id` remains available and `reply_to` is `null`.

## Server-to-Client: `message_deleted`

**Purpose:** Inform every connected client that a message is no longer available as an active message.

**Payload**

```json
{
  "message_id": "uuid"
}
```

**Example**

```json
{
  "event": "message_deleted",
  "payload": {
    "message_id": "uuid"
  }
}
```

Clients remove the matching message. The row is hard-deleted and is not returned by later history requests.

## Server-to-Client: `online_users`

**Purpose:** Publish the current online-user snapshot after connection-state changes.

**Payload**

```json
{
  "users": [
    {
      "id": "uuid",
      "username": "ada"
    }
  ]
}
```

**Example**

```json
{
  "event": "online_users",
  "payload": {
    "users": [
      {
        "id": "uuid",
        "username": "ada"
      }
    ]
  }
}
```

The server broadcasts this event when an authenticated user joins or leaves. A user remains online while at least one active chat connection exists. The initial snapshot may also be delivered immediately after a client connects.

## Server-to-Client: `error`

**Purpose:** Report a request or connection-level failure without closing a healthy connection unnecessarily.

**Payload**

```json
{
  "code": "invalid_message",
  "message": "Message content cannot be empty."
}
```

**Example**

```json
{
  "event": "error",
  "payload": {
    "code": "invalid_message",
    "message": "Message content cannot be empty."
  }
}
```

Clients should show a safe, useful error and leave existing confirmed messages unchanged. Authentication failures may reject or close the connection rather than send an application error event.

## Ordering and Failure Rules

- A `new_message` event follows successful database persistence.
- A `message_deleted` event follows successful authorization and deletion operation.
- Presence changes are broadcast after the connection manager updates its state.
- Clients should handle duplicate events idempotently by ID where practical.
- Reconnect behavior and backoff are frontend implementation details. Missed events are not replayed; REST history retrieval is the source for recovering missed messages.
