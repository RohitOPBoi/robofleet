"""Regression checks for live robot handling, obstacle routing and coordinated turns."""

from collections import defaultdict

import numpy as np
from robofleet.catalogue.generator import generate_catalogue
from robofleet.catalogue.slotting import slot_inventory
from robofleet.config.loader import load_config
from robofleet.contracts.common import Coordinate, Heading
from robofleet.contracts.layout import Cell, CellType, Layout
from robofleet.contracts.order import Order, OrderLine, OrderStatus, TaskType
from robofleet.contracts.robot import Robot, RobotState
from robofleet.layout.generator import generate_parametric_layout
from robofleet.sim.engine import SimEngine
from robofleet.sim.planner import AStarFlowPlanner
from robofleet.sim.safety import SafetyGuard


def floor() -> Layout:
    return Layout(
        name="tiny",
        width=5,
        height=3,
        cells=[
            Cell(pos=Coordinate(x=x, y=y), cell_type=CellType.FLOOR)
            for x in range(5)
            for y in range(3)
        ],
    )


def test_edited_routes_reserve_turns_and_blocked_goals() -> None:
    layout = floor()
    planner = AStarFlowPlanner()
    rng = np.random.default_rng(4)
    guard = SafetyGuard(layout)
    first = Robot(robot_id="A", cell=Coordinate(x=0, y=1), heading=Heading.N)
    second = Robot(robot_id="B", cell=Coordinate(x=1, y=0), heading=Heading.S)
    target = Coordinate(x=4, y=1)
    goals = {"A": target, "B": Coordinate(x=1, y=1)}
    robots = [first, second]

    def step() -> None:
        intents, _ = planner.plan_intents(robots, goals, layout, guard.blocked_cells, rng)
        assert not guard.validate_and_apply_moves(
            robots, intents, travel_ticks=4, turn_cost_ticks=2
        )
        occupied = [r.cell.as_tuple() for r in robots] + [
            r.motion.to_cell.as_tuple()
            for r in robots
            if r.motion and r.motion.progress_permille < 1000
        ]
        assert len(occupied) == len(set(occupied))

    for progress in (0, 0, 250, 500, 750, 1000):
        step()
        assert first.motion and first.motion.progress_permille == progress
    assert first.cell == goals["B"]
    guard.block_cells([Coordinate(x=2, y=1)])
    for _ in range(50):
        step()
        assert first.cell.as_tuple() != (2, 1)
    assert first.cell == target
    guard.block_cells([Coordinate(x=3, y=1)])
    goals["A"] = Coordinate(x=3, y=1)
    step()
    assert first.cell == target
    assert first.state == RobotState.WAITING
    assert first.blocked_ticks == 1


def test_supervisor_pauses_at_real_shelf_dock_and_return() -> None:
    config, _ = load_config(scenario_name="live")
    config.dispatcher.params["pace_motion"] = True
    layout = generate_parametric_layout(config.layout)
    skus = generate_catalogue(sku_count=config.catalogue.sku_count, seed=config.seed)
    bins, _ = slot_inventory(
        layout=layout,
        skus=skus,
        seed=config.seed,
        empty_bin_pct=config.catalogue.empty_bin_pct,
        top_k_popular_replicas=config.catalogue.top_k_popular_replicas,
    )
    engine = SimEngine(config, layout, skus, bins)
    engine.order_source = None
    source = next(
        b
        for b in bins
        if b.sku_id and b.quantity and len(engine.task_mgr.sku_to_bins[b.sku_id]) == 1
    )
    assert source.sku_id
    initial = source.quantity
    order = Order(
        order_id="O",
        created_tick=0,
        deadline_tick=2000,
        lines=[OrderLine(sku_id=source.sku_id, quantity=1)],
    )
    engine.orders.append(order)
    approaches = engine.task_mgr.bin_approaches(source.bin_id)
    engine.safety_guard.block_cells(approaches)
    engine.step()
    assert not order.assigned_robot_ids
    engine.safety_guard.unblock_cells(approaches)
    seen: dict[str, list[int]] = defaultdict(list)
    for _ in range(900):
        engine.step()
        assert engine.task_mgr.verify_unit_conservation()[0]
        for robot in engine.robots:
            if robot.state != RobotState.PICKING:
                continue
            activity = robot.ext["activity"]
            assert activity["order_ids"] == ["O"]
            assert activity["bin_id"] == source.bin_id
            kind = activity["task_type"]
            if kind == TaskType.DELIVER_TO_STATION:
                assert robot.cell == engine.station_mgr.get_dock_cell(activity["station_id"])
            else:
                assert robot.cell in approaches
            assert bool(robot.carrying) == (kind != TaskType.FETCH_BIN)
            assert robot.motion is None
            seen[kind].append(activity["dwell_ticks"])
        if order.status == OrderStatus.HANDED_OVER and not any(
            r.current_task_id for r in engine.robots
        ):
            break
    assert order.status == OrderStatus.HANDED_OVER
    assert source.quantity == initial - 1
    assert len(order.assigned_robot_ids) == 1
    assert all(not r.carrying and "activity" not in r.ext for r in engine.robots)
    for kind, duration in engine.dispatcher.durations.items():
        assert seen[kind] == list(range(1, duration + 1))


def test_resize_preserves_active_work_and_never_reuses_cells_or_ids() -> None:
    config, _ = load_config(scenario_name="live")
    layout = generate_parametric_layout(config.layout)
    engine = SimEngine(config, layout, [], [])
    engine.order_source = None
    working = engine.robots[-1]
    working.current_task_id = "assigned"
    working.carrying = ["bin"]
    original = {r.robot_id for r in engine.robots}
    engine.scale_fleet(len(original) - 2)
    assert working in engine.robots
    assert len(engine.robots) == len(original) - 2
    engine.scale_fleet(len(original))
    assert working in engine.robots
    assert len({r.robot_id for r in engine.robots} - original) == 2
    assert len({r.cell.as_tuple() for r in engine.robots}) == len(original)
    before = list(engine.robots)
    for r in engine.robots:
        r.current_task_id = "assigned"
    engine.scale_fleet(1)
    assert engine.robots == before
    engine.scale_fleet(len(layout.parking_cells) + 1)
    assert engine.robots == before
    engine.safety_guard.block_cells(layout.parking_cells)
    engine.scale_fleet(len(original) + 1)
    assert engine.robots == before
    assert engine.events[-1].event_type == "fleet.scale_rejected"
