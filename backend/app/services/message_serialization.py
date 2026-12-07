"""Build message response metadata without changing persisted message content."""

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Message, User
from app.schemas import MessageReplyPreview, MessageResponse, UserResponse

MENTION_PATTERN = re.compile(r"(?<![\w@-])@([\w-]+)(?![\w-])", re.UNICODE)


def valid_mentions(db: Session, content: str) -> list[str]:
    candidates = list(
        dict.fromkeys(
            match.group(1).lower() for match in MENTION_PATTERN.finditer(content)
        )
    )
    if not candidates:
        return []

    registered = set(
        db.scalars(select(User.username).where(User.username.in_(candidates))).all()
    )
    return [username for username in candidates if username in registered]


def serialize_message(db: Session, message: Message) -> MessageResponse:
    parent = db.get(Message, message.reply_to_id) if message.reply_to_id else None
    reply_preview = (
        MessageReplyPreview(
            id=parent.id,
            user=UserResponse.model_validate(parent.user, from_attributes=True),
            content=parent.content,
            created_at=parent.created_at,
        )
        if parent
        else None
    )
    return MessageResponse(
        id=message.id,
        user=UserResponse.model_validate(message.user, from_attributes=True),
        content=message.content,
        created_at=message.created_at,
        reply_to_id=message.reply_to_id,
        reply_to=reply_preview,
        mentions=valid_mentions(db, message.content),
    )
