"""Add a persistent reply reference to messages.

Revision ID: 0002_message_reply_reference
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_message_reply_reference"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("messages", sa.Column("reply_to_id", sa.Uuid(), nullable=True))
    op.create_index("ix_messages_reply_to_id", "messages", ["reply_to_id"])


def downgrade() -> None:
    op.drop_index("ix_messages_reply_to_id", table_name="messages")
    op.drop_column("messages", "reply_to_id")
