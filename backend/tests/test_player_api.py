from unittest.mock import AsyncMock, patch
import pytest
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.config import settings
from backend.app.adapters.feishin.client import feishin_client

client = TestClient(app)


@pytest.fixture
def auth_headers():
    res = client.post("/api/auth/login", json={"password": settings.WEB_PASSWORD})
    assert res.status_code == 200
    token = res.json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_player_endpoints(auth_headers):
    # Status
    res = client.get("/api/player/status", headers=auth_headers)
    assert res.status_code == 200
    assert "state" in res.json()

    with (
        patch.object(feishin_client, "play", new=AsyncMock()),
        patch.object(feishin_client, "pause", new=AsyncMock()),
        patch.object(feishin_client, "previous", new=AsyncMock()),
        patch.object(feishin_client, "next", new=AsyncMock()),
        patch.object(feishin_client, "set_volume", new=AsyncMock()),
        patch.object(feishin_client, "set_track_position", new=AsyncMock()),
        patch.object(feishin_client, "set_shuffle", new=AsyncMock()),
        patch.object(feishin_client, "set_repeat", new=AsyncMock()),
    ):
        assert client.post("/api/player/play", headers=auth_headers).status_code == 200
        assert client.post("/api/player/pause", headers=auth_headers).status_code == 200
        assert client.post("/api/player/previous", headers=auth_headers).status_code == 200
        assert client.post("/api/player/next", headers=auth_headers).status_code == 200

        res = client.post("/api/player/volume", json={"volume": 80}, headers=auth_headers)
        assert res.status_code == 200
        assert res.json()["volume"] == 80

        res = client.post("/api/player/seek", json={"position": 10}, headers=auth_headers)
        assert res.status_code == 200
        assert res.json()["position"] == 10

        assert client.post("/api/player/shuffle", json={"mode": 1}, headers=auth_headers).status_code == 200
        assert client.post("/api/player/repeat", json={"mode": 0}, headers=auth_headers).status_code == 200


def test_playlist_endpoints(auth_headers):
    with (
        patch.object(feishin_client, "get_playlists", new=AsyncMock(return_value={"items": [], "total_count": 0})),
        patch.object(feishin_client, "play_playlist", new=AsyncMock(return_value={})),
        patch.object(feishin_client, "add_to_playlist", new=AsyncMock(return_value={})),
        patch.object(feishin_client, "clear_queue", new=AsyncMock(return_value={})),
        patch.object(feishin_client, "get_radios", new=AsyncMock(return_value={"items": [], "total_count": 0})),
    ):
        res = client.get("/api/playlist/", headers=auth_headers)
        assert res.status_code == 200
        assert "items" in res.json()

        res = client.post("/api/playlist/play", json={"id": "pl-1", "play_type": "now"}, headers=auth_headers)
        assert res.status_code == 200
        assert res.json()["id"] == "pl-1"

        res = client.post(
            "/api/playlist/add_song",
            json={"playlist_id": "pl-1", "song_id": "s-1"},
            headers=auth_headers,
        )
        assert res.status_code == 200

        res = client.get("/api/queue/", headers=auth_headers)
        assert res.status_code == 200
        assert "items" in res.json()

        res = client.post("/api/queue/clear", headers=auth_headers)
        assert res.status_code == 200

        res = client.get("/api/radio/", headers=auth_headers)
        assert res.status_code == 200
        assert "items" in res.json()


def test_artwork_fallback(auth_headers):
    res = client.get("/api/artwork/current", headers=auth_headers)
    assert res.status_code == 200
    assert "image/" in res.headers["content-type"]


@pytest.mark.anyio
async def test_clementine_client_playlist_none_safety():
    """Verify that ClementineClient methods tolerate playlist_id=None without TypeError."""
    from backend.app.adapters.clementine.client import clementine_client

    await clementine_client.clear_playlist(None)
    await clementine_client.insert_urls(None, ["file:///tmp/dummy.mp3"])
    await clementine_client.remove_songs(None, [0])
    await clementine_client.change_song(None, 0)
    await clementine_client.rename_playlist(None, "Safe Rename")
    await clementine_client.close_playlist(None)
    await clementine_client.update_playlist(None, new_name="Updated")


def test_sleep_timer_api(auth_headers):
    res = client.get("/api/player/sleep-timer", headers=auth_headers)
    assert res.status_code == 200
    assert "active" in res.json()

    res = client.post("/api/player/sleep-timer", json={"duration_minutes": 15}, headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["active"] is True
    assert data["remaining_seconds"] == 15 * 60

    res = client.delete("/api/player/sleep-timer", headers=auth_headers)
    assert res.status_code == 200
    assert res.json()["active"] is False
