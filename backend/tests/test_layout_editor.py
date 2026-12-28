"""Live warehouse editor validation, lifecycle, and multi-client synchronization."""

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from robofleet.api.app import create_app
from robofleet.catalogue.generator import generate_catalogue
from robofleet.catalogue.slotting import slot_inventory
from robofleet.config.loader import load_config
from robofleet.contracts.layout import CellType
from robofleet.layout.editor import LayoutRequest, build_layout
from robofleet.layout.generator import generate_parametric_layout
from robofleet.sim.engine import SimEngine
from robofleet.sim.pacer import SimulationPacer
from starlette.testclient import TestClient

AUTH = {"Authorization": "Bearer test-layout-editor"}
ENDPOINT = "/api/control/layout"
DRAFT: dict[str, Any] = {
    "width": 24,
    "height": 18,
    "rack_rows": 2,
    "rack_length": 9,
    "aisle_width": 2,
}


@pytest.fixture
def live(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[TestClient, SimEngine]]:
    cfg, _ = load_config("live")
    monkeypatch.setenv("ROBOFLEET_TOKEN", "test-layout-editor")
    layout = generate_parametric_layout(cfg.layout)
    skus = generate_catalogue(sku_count=100, seed=cfg.seed)
    bins, _ = slot_inventory(layout=layout, skus=skus, seed=cfg.seed)
    engine = SimEngine(cfg, layout, skus, bins)
    pacer = SimulationPacer(engine, start_paused=True, speed_multiplier=2)
    with TestClient(create_app(engine, pacer)) as client:
        yield client, engine


def test_bounded_authorized_drafts(live: tuple[TestClient, SimEngine]) -> None:
    client, engine = live
    original = engine.layout
    assert client.post(ENDPOINT, json=DRAFT).status_code == 401
    for invalid in [
        {"width": 49},
        {"height": 13},
        {"aisle_width": 0},
        {"rack_rows": 9},
        {"rack_length": 99},
        {"edits": [{"x": 1, "y": 3, "cell_type": "STATION"}]},
        {"width": 23.5},
        {"ascii_file": "unknown"},
    ]:
        assert client.post(ENDPOINT, json=DRAFT | invalid, headers=AUTH).status_code == 422
    assert engine.layout is original


@pytest.mark.parametrize(
    "x,y", [(0, 1), (2, 1), (2, 16), (6, 14), (7, 16), (4, 16), (22, 2), (25, 15)]
)
def test_reject_protected_cells(live: tuple[TestClient, SimEngine], x: int, y: int) -> None:
    client, engine = live
    original = engine.layout
    invalid = DRAFT | {"edits": [{"x": x, "y": y, "cell_type": "WALL"}]}
    assert client.post(ENDPOINT, json=invalid, headers=AUTH).status_code == 422
    assert engine.layout is original


def test_disconnected_preview_is_editable_but_never_applied(
    live: tuple[TestClient, SimEngine],
) -> None:
    client, engine = live
    engine.step()
    before = (engine.clock.tick, engine.config.seed, engine.world_epoch)
    edits = [{"x": 17, "y": y, "cell_type": "WALL"} for y in range(1, 17)]
    invalid = DRAFT | {"edits": edits}
    preview = client.post(ENDPOINT, headers=AUTH, json=invalid | {"preview": True}).json()
    assert preview["status"] == "preview"
    assert preview["layout"]["width"] == 24
    assert "unreachable" in preview["errors"][0]
    assert client.post(ENDPOINT, headers=AUTH, json=invalid).status_code == 422
    assert before == (engine.clock.tick, engine.config.seed, engine.world_epoch)
    assert client.get("/api/layout").json()["width"] == 28


def test_apply_updates_clients_and_rebuilds_fleet_inventory_and_routes(
    live: tuple[TestClient, SimEngine], monkeypatch: pytest.MonkeyPatch
) -> None:
    client, engine = live
    engine.scale_fleet(7)
    engine.step()
    seeds = iter((271, 828))
    monkeypatch.setattr("robofleet.api.app.secrets.randbelow", lambda bound: next(seeds))
    edits = [
        {"x": 15, "y": 8, "cell_type": "WALL"},
        {"x": 15, "y": 9, "cell_type": "WALL"},
        {"x": 16, "y": 9, "cell_type": "WALL"},
        {"x": 3, "y": 4, "cell_type": "FLOOR"},
        {"x": 16, "y": 5, "cell_type": "SHELF"},
    ]
    draft = DRAFT | {"edits": edits}
    with client.websocket_connect("/ws") as a, client.websocket_connect("/ws") as b:
        for ws in (a, b):
            assert [ws.receive_json()["type"] for _ in range(3)] == [
                "hello",
                "static_world",
                "snapshot",
            ]
        result = client.post(ENDPOINT, json=draft, headers=AUTH)
        assert result.status_code == 200, result.text
        assert result.json()["status"] == "applied"
        assert result.json()["robot_count"] == 7
        for ws in (a, b):
            world = ws.receive_json()
            assert world["type"] == "static_world"
            assert world["payload"]["layout"] == result.json()["layout"]
            snap = ws.receive_json()
            assert snap["type"] == "snapshot"
            assert snap["tick"] == 0 and snap["payload"]["paused"] is True
            assert snap["payload"]["speed_multiplier"] == 2
            assert len(snap["payload"]["robots"]) == 7
    reopened = client.get("/api/layout").json()
    assert all(reopened[k] == v for k, v in draft.items())
    assert engine.config.seed == 271
    assert engine.layout is engine.task_mgr.layout
    assert len({r.cell.as_tuple() for r in engine.robots}) == 7
    cells = {c.pos.as_tuple(): c for c in engine.layout.cells}
    for edit in edits:
        assert cells[(edit["x"], edit["y"])].cell_type == edit["cell_type"]
    assert engine.bins and any(b.sku_id for b in engine.bins)
    for bin_ in engine.bins:
        assert cells[bin_.cell.as_tuple()].cell_type == CellType.SHELF
        assert engine.task_mgr.get_bin_access_cell(bin_.bin_id) is not None
    for _ in range(20):
        engine.step()
    assert all(cells[r.cell.as_tuple()].is_walkable for r in engine.robots)
    assert client.post("/api/control/restart", headers=AUTH).status_code == 200
    assert engine.config.seed == 828 and engine.clock.tick == 0
    assert client.get("/api/layout").json() == reopened


def test_shelves_need_access_and_a_fleet_needs_parking() -> None:
    cfg, _ = load_config("standard")
    req = LayoutRequest(**(DRAFT | {"edits": [{"x": 6, "y": 3, "cell_type": "WALL"}]}))
    _, _, errors = build_layout(req, cfg.layout, 50, "test")
    assert any("access" in message for message in errors)
    assert any("Parking capacity" in message for message in errors)


def test_replay_cannot_mutate_live_layout(
    live: tuple[TestClient, SimEngine], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    client, engine = live
    monkeypatch.chdir(tmp_path)
    records = tmp_path / "runs" / "recordings"
    records.mkdir(parents=True)
    (records / "demo.ndjson").write_text('{"type":"snapshot","tick":0,"data":{}}', encoding="utf8")
    assert (
        client.post("/api/replay/load", headers=AUTH, json={"recording_id": "demo"}).status_code
        == 200
    )
    original = engine.layout
    assert client.post(ENDPOINT, json=DRAFT, headers=AUTH).status_code == 409
    assert client.post("/api/control/restart", headers=AUTH).status_code == 409
    assert engine.layout is original


def test_empty_floor_must_not_replace_a_working_store() -> None:
    cfg, _ = load_config("standard")
    request = LayoutRequest(**DRAFT)
    _, original, _ = build_layout(request, cfg.layout, 6, "test")
    empty = LayoutRequest(
        **DRAFT,
        edits=[
            {"x": c.pos.x, "y": c.pos.y, "cell_type": "FLOOR"}
            for c in original.cells
            if c.cell_type == CellType.SHELF
        ],
    )
    _, _, errors = build_layout(empty, cfg.layout, 6, "test")
    assert errors == ["Add at least one accessible rack to store products."]


def test_scale_rejects_beyond_parking_capacity(live: tuple[TestClient, SimEngine]) -> None:
    client, engine = live
    count = len(engine.robots)
    response = client.post(
        "/api/control/fleet/scale",
        headers=AUTH,
        json={"target_count": len(engine.layout.parking_cells) + 1},
    )
    assert response.status_code == 409
    assert "parking" in response.json()["detail"] or "parked" in response.json()["detail"]
    engine.step()
    assert len(engine.robots) == count


def test_local_console_is_scoped_to_listener_and_origin(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("ROBOFLEET_TOKEN", raising=False)
    cfg, _ = load_config("live")
    engine = SimEngine(cfg, generate_parametric_layout(cfg.layout), [], [])
    pacer = SimulationPacer(engine, start_paused=True)
    app = create_app(engine, pacer, local_port=8190)
    origin = "http://127.0.0.1:8190"
    headers = {"Origin": origin, "X-RoboFleet-Console": "1"}
    endpoint = "/api/control/pause"
    with TestClient(app, base_url=origin, client=("127.0.0.1", 5511)) as client:
        assert client.get("/api/environment").json()["local_controls"]
        assert client.post(endpoint, headers=headers).status_code == 200
        for invalid in [
            {},
            {"Origin": origin},
            headers | {"Origin": "http://localhost:3000"},
            headers | {"Host": "other.test:8190", "Origin": "http://other.test:8190"},
        ]:
            assert client.post(endpoint, headers=invalid).status_code == 401
        monkeypatch.setenv("ROBOFLEET_TOKEN", "test-explicit")
        assert client.post(endpoint, headers=headers).status_code == 401
        monkeypatch.delenv("ROBOFLEET_TOKEN")
    with TestClient(app, base_url=origin, client=("192.0.2.10", 5511)) as client:
        assert client.post(endpoint, headers=headers).status_code == 401
