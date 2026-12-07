"""Message history and ownership tests."""

from fastapi.testclient import TestClient

from tests.test_auth import csrf_headers


def authenticated_client(client: TestClient, username: str) -> TestClient:
    client.post(
        "/api/auth/register",
        json={"username": username, "password": "correct horse"},
        headers=csrf_headers(client),
    )
    client.post(
        "/api/auth/login",
        json={"username": username, "password": "correct horse"},
        headers=csrf_headers(client),
    )
    return client


def test_message_history_and_delete(client: TestClient) -> None:
    authenticated_client(client, "ada")
    history = client.get("/api/messages")
    assert history.status_code == 200
    assert history.json()["messages"] == []

    from app.database.connection import SessionLocal
    from app.models import Message, User

    with SessionLocal() as db:
        user = db.query(User).filter_by(username="ada").one()
        message = Message(user_id=user.id, content="Hello")
        db.add(message)
        db.commit()
        message_id = str(message.id)

    history = client.get("/api/messages")
    assert history.json()["messages"][0]["content"] == "Hello"
    deleted = client.delete(
        f"/api/messages/{message_id}", headers=csrf_headers(client)
    )
    assert deleted.status_code == 204
    assert client.get("/api/messages").json()["messages"] == []


def test_reply_metadata_survives_parent_deletion_and_mentions_are_verified(
    client: TestClient,
) -> None:
    authenticated_client(client, "ada")
    client.post(
        "/api/auth/register",
        json={"username": "grace", "password": "correct horse"},
        headers=csrf_headers(client),
    )

    from app.database.connection import SessionLocal
    from app.models import Message, User

    with SessionLocal() as db:
        ada = db.query(User).filter_by(username="ada").one()
        parent = Message(user_id=ada.id, content="Question for @grace and @missing")
        db.add(parent)
        db.commit()
        parent_id = parent.id
        reply = Message(
            user_id=ada.id,
            content="Thanks, @grace! @unknown",
            reply_to_id=parent_id,
        )
        db.add(reply)
        db.commit()
        reply_id = reply.id

    history = client.get("/api/messages").json()["messages"]
    reply_data = next(item for item in history if item["id"] == str(reply_id))
    assert reply_data["content"] == "Thanks, @grace! @unknown"
    assert reply_data["reply_to_id"] == str(parent_id)
    assert reply_data["reply_to"]["id"] == str(parent_id)
    assert reply_data["reply_to"]["content"] == "Question for @grace and @missing"
    assert reply_data["mentions"] == ["grace"]
    assert client.get(f"/api/messages/{parent_id}").json()["id"] == str(parent_id)

    deleted = client.delete(
        f"/api/messages/{parent_id}", headers=csrf_headers(client)
    )
    assert deleted.status_code == 204

    history = client.get("/api/messages").json()["messages"]
    reply_after_delete = next(item for item in history if item["id"] == str(reply_id))
    assert reply_after_delete["reply_to_id"] == str(parent_id)
    assert reply_after_delete["reply_to"] is None
    assert reply_after_delete["content"] == "Thanks, @grace! @unknown"
    assert client.get(f"/api/messages/{parent_id}").status_code == 404
