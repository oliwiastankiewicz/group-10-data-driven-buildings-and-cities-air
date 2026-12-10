import pytest
from backend.config import Settings
from fastapi.testclient import TestClient

from backend.main import create_app
from test_chatbot import FakeGroq, FakeMessage


def test_http_chat_uses_real_service_with_fake_external_transport():
    with TestClient(create_app(chat_client=FakeGroq(FakeMessage("Hello from ShadePath.")))) as client:
        response = client.post("/api/chat", json={"message": "Hello", "session_id": "browser-one", "user_role": "citizen"})
    assert response.status_code == 200
    assert response.json() == {"reply": "Hello from ShadePath.", "session_id": "browser-one", "demo_data": True}




@pytest.mark.parametrize("patch", [
    {"message": "   "}, {"message": "x" * 4001}, {"message": 123},
    {"user_role": "admin"}, {"session_id": ""}, {"session_id": "../other"},
    {"session_id": "x" * 129}, {"extra": "unexpected"},
])
def test_http_rejects_invalid_input(patch):
    body = {"message": "Hello", "session_id": "one", **patch}
    with TestClient(create_app(chat_client=FakeGroq())) as client:
        response = client.post("/api/chat", json=body)
    assert response.status_code == 422


def test_http_returns_unavailable_without_key_and_health_still_works():
    with TestClient(create_app(settings=Settings())) as client:
        assert client.get("/api/health").json() == {"status": "ok"}
        assert client.get("/api/status").json() == {"status": "ok"}
        response = client.post("/api/chat", json={"message": "Hello", "session_id": "one"})
    assert response.status_code == 503
    assert "not configured" in response.json()["detail"]


def test_http_provider_failure_is_not_a_success_or_private_error_disclosure():
    with TestClient(create_app(chat_client=FakeGroq(RuntimeError("secret provider detail")))) as client:
        response = client.post("/api/chat", json={"message": "Hello", "session_id": "one"})
    assert response.status_code == 502
    assert "secret provider detail" not in response.text


def test_http_sessions_are_isolated_through_the_real_service():
    transport = FakeGroq(FakeMessage("One"), FakeMessage("Two"), FakeMessage("Back to one"))
    with TestClient(create_app(chat_client=transport)) as client:
        for session, message in [("one", "Private one"), ("two", "Private two"), ("one", "Continue")]:
            assert client.post("/api/chat", json={"message": message, "session_id": session}).status_code == 200
    assert [m["content"] for m in transport.requests[-1]["messages"] if m["role"] == "user"] == ["Private one", "Continue"]
