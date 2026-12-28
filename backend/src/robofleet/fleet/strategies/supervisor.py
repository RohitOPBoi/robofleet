"""Route-aware supervisor for goods-to-person work and idle fleet parking."""

from __future__ import annotations

from collections import Counter
from typing import Any

import numpy as np

from robofleet.contracts.catalogue import Bin, Sku
from robofleet.contracts.common import Coordinate, Heading
from robofleet.contracts.layout import Layout
from robofleet.contracts.order import Order, OrderStatus, Task, TaskState, TaskType
from robofleet.contracts.robot import Robot, RobotState
from robofleet.fleet.station import PickingStationManager
from robofleet.fleet.task_manager import TaskManager
from robofleet.sim.planner import RouteCosts

_ACTIVE = {
    OrderStatus.RECEIVED,
    OrderStatus.QUEUED,
    OrderStatus.PLANNED,
    OrderStatus.RETRIEVING,
    OrderStatus.AT_STATION,
    OrderStatus.PICKING,
}


class RobotSupervisorStrategy:
    """Choose complete, reachable bin cycles and park unassigned robots."""

    name = "robot_supervisor"

    def __init__(
        self,
        low_battery_threshold: float = 20.0,
        recharge_target_pct: float = 90.0,
        pickup_ticks: int = 8,
        handoff_ticks: int = 8,
        return_ticks: int = 6,
        **kwargs: Any,
    ) -> None:
        self.low_battery_threshold = low_battery_threshold
        self.recharge_target_pct = recharge_target_pct
        self.durations = {
            TaskType.FETCH_BIN: max(1, int(pickup_ticks)),
            TaskType.DELIVER_TO_STATION: max(1, int(handoff_ticks)),
            TaskType.RETURN_BIN: max(1, int(return_ticks)),
        }
        self.routes: RouteCosts | None = None

    def _handling(self, robot: Robot, task: Task, face: Coordinate | None) -> bool:
        """Only count handling time at the physical shelf or dock."""
        total = self.durations[task.task_type]
        if task.dwell_ticks >= total:
            task.dwell_ticks = 0
            robot.state = RobotState.IDLE
            return False
        if face:
            delta = face.x - robot.cell.x, face.y - robot.cell.y
            robot.heading = next((h for h in Heading if h.delta == delta), robot.heading)
        else:
            robot.heading = Heading.S
        robot.state = RobotState.PICKING
        task.dwell_ticks += 1
        return True

    def _advance(
        self,
        r: Robot,
        task: Task,
        order: Order | None,
        tick: int,
        mgr: TaskManager,
        routes: RouteCosts,
    ) -> Coordinate:
        stations = mgr.station_mgr
        sid = task.station_id or ""
        dock = stations.get_dock_cell(sid)
        bin_id = task.bin_id or ""
        rid = r.robot_id
        if task.task_type == TaskType.FETCH_BIN:
            # A wall or closure may invalidate a bid after assignment. Release
            # the uncollected line so another source or robot can fulfil it.
            if (
                not order
                or order.status not in _ACTIVE
                or dock is None
                or routes.distance(r.cell, task.target_cell) is None
                or routes.distance(task.target_cell, dock) is None
                or routes.distance(dock, task.target_cell) is None
            ):
                task.state = TaskState.CANCELLED
                self._release(mgr, r)
                return r.cell
            if r.cell != task.target_cell:
                return task.target_cell
            if self._handling(r, task, mgr.bins[bin_id].cell):
                return r.cell
            task.task_type = TaskType.DELIVER_TO_STATION
            task.state = TaskState.EXECUTING
            r.carrying = [bin_id]
            if order.status in (OrderStatus.RECEIVED, OrderStatus.QUEUED, OrderStatus.PLANNED):
                order.status = OrderStatus.RETRIEVING
            mgr.record_stage_time(order.order_id, "RETRIEVING", tick)

        if task.task_type == TaskType.DELIVER_TO_STATION:
            if not order or order.status not in _ACTIVE:
                task.task_type = TaskType.RETURN_BIN
                task.dwell_ticks = 0
            else:
                if dock is None or routes.distance(r.cell, dock) is None:
                    # Free the blocked queue so other loads can still progress.
                    stations.remove_robot(sid, rid)
                    task.dwell_ticks = 0
                    task.task_type = TaskType.RETURN_BIN
                elif not stations.enqueue_robot(sid, rid):
                    return r.cell
                else:
                    target = stations.get_target_queue_cell(sid, rid)
                    if target != dock or r.cell != dock:
                        # Never route an overflow queue into a shelf or a wall.
                        return target if routes.distance(r.cell, target) is not None else r.cell
                    stations.dock_occupant[sid] = rid
                    mgr.record_stage_time(order.order_id, "AT_STATION", tick)
                    if self._handling(r, task, None):
                        return r.cell
                    line = next(
                        (
                            line
                            for line in order.lines
                            if line.sku_id == task.sku_id and line.status == "PENDING"
                        ),
                        None,
                    )
                    if line:
                        pick = stations.start_pick(
                            sid, order, line, mgr.skus.get(line.sku_id), tick
                        )
                        pick.bin_id = bin_id
                        order.status = OrderStatus.PICKING
                        mgr.record_stage_time(order.order_id, "PICKING", tick)
                    task.task_type = TaskType.RETURN_BIN

        if task.task_type == TaskType.RETURN_BIN:
            if r.cell != dock:
                stations.remove_robot(sid, rid)
            if routes.distance(r.cell, task.target_cell) is None:
                alternatives = [
                    pos
                    for pos in mgr.bin_approaches(bin_id)
                    if routes.distance(r.cell, pos) is not None
                ]
                if alternatives:
                    task.target_cell = alternatives[0]
            if r.cell != task.target_cell:
                return task.target_cell
            if self._handling(r, task, mgr.bins[bin_id].cell):
                return r.cell
            task.state = TaskState.COMPLETED
            stations.remove_robot(sid, rid)
            self._release(mgr, r)
        return r.cell

    @staticmethod
    def _release(mgr: TaskManager, robot: Robot) -> None:
        robot.current_task_id = None
        robot.carrying = []
        robot.state = RobotState.IDLE
        mgr.robot_active_task.pop(robot.robot_id, None)
        mgr.robot_target_cells.pop(robot.robot_id, None)

    def dispatch(
        self,
        orders: list[Order],
        robots: list[Robot],
        layout: Layout,
        bins: dict[str, Bin],
        skus: dict[str, Sku],
        task_mgr: TaskManager,
        station_mgr: PickingStationManager,
        current_tick: int,
        rng: np.random.Generator,
    ) -> dict[str, Coordinate]:
        destinations: dict[str, Coordinate] = {}
        by_id = {order.order_id: order for order in orders}
        fleet = sorted(robots, key=lambda r: r.robot_id)
        homes = sorted(layout.parking_cells, key=lambda cell: (cell.y, cell.x))
        stopped = {r.robot_id for r in robots if r.fault or r.state == RobotState.UNAVAILABLE}
        stopped.update(task_mgr.stopped_robots)
        blocked = task_mgr.blocked_cells | {
            r.cell.as_tuple() for r in robots if r.robot_id in stopped
        }
        if (
            self.routes is None
            or self.routes.layout is not layout
            or self.routes.blocked != blocked
        ):
            self.routes = RouteCosts(layout, blocked)
        routes = self.routes

        # A charger accepts one reservation at a time. Robots with a load
        # resume that same task after charging.
        chargers = [c.pos for c in layout.chargers]
        occupied = {r.cell.as_tuple() for r in robots}
        for robot in sorted(fleet, key=lambda r: r.battery_pct):
            rid = robot.robot_id
            if rid in stopped or (
                robot.cell in chargers and robot.battery_pct < self.recharge_target_pct
            ):
                destinations[rid] = robot.cell
            elif robot.battery_pct <= self.low_battery_threshold:
                free = [
                    (d, c.x, c.y, c)
                    for c in chargers
                    if c.as_tuple() not in occupied
                    and (d := routes.distance(robot.cell, c)) is not None
                ]
                destinations[rid] = min(free)[-1] if free else robot.cell
                occupied.add(destinations[rid].as_tuple())
            elif robot.current_task_id and (task := task_mgr.get_task(robot.current_task_id)):
                order = by_id.get(task.order_ids[0]) if task.order_ids else None
                target = self._advance(robot, task, order, current_tick, task_mgr, routes)
                if robot.current_task_id:
                    destinations[rid] = target
                    task_mgr.robot_target_cells[rid] = target

        # Reuse robots heading back to parking. Compare actual directed path
        # lengths for every eligible robot, stocked replica and docking point.
        idle = [
            r
            for r in fleet
            if not r.current_task_id
            and r.robot_id not in destinations
            and (not r.motion or r.motion.progress_permille == 1000)
        ]
        active = [
            task_mgr.tasks[r.current_task_id]
            for r in fleet
            if r.current_task_id and r.current_task_id in task_mgr.tasks
        ]
        reserved = {t.bin_id for t in active}
        reserved.update(p.bin_id for picks in station_mgr.active_picks.values() for p in picks)
        load = Counter(t.station_id for t in active if t.task_type != TaskType.RETURN_BIN)
        for station_id, operations in station_mgr.active_picks.items():
            load[station_id] += len(operations)
        pending = sorted(
            (o for o in orders if o.status in _ACTIVE),
            key=lambda o: (o.deadline_tick, -o.priority, o.created_tick, o.order_id),
        )
        for order in pending:
            if not idle:
                break
            line = task_mgr.get_pending_line_for_order(order)
            if not line:
                continue
            stocked = [
                bins[bid]
                for bid in task_mgr.sku_to_bins.get(line.sku_id, [])
                if bid in bins and bins[bid].quantity >= line.quantity
            ]
            if not stocked:
                line.status = "SHORT"
                order.status = OrderStatus.FAILED_PARTIAL
                continue
            best: tuple[int, Robot, Bin, Coordinate, str] | None = None
            for source in stocked:
                if source.bin_id in reserved:
                    continue
                for access in task_mgr.bin_approaches(source.bin_id):
                    for station in layout.stations:
                        sid = station.station_id
                        if not station.is_active or (
                            order.assigned_station_id and order.assigned_station_id != sid
                        ):
                            continue
                        outbound = routes.distance(access, station.pos)
                        back = routes.distance(station.pos, access)
                        if (
                            outbound is None
                            or back is None
                            or load[sid] >= station_mgr.max_queue_capacity
                        ):
                            continue
                        service = outbound + back + load[sid] * station_mgr.base_pick_time_ticks
                        for candidate in idle:
                            travel = routes.distance(candidate.cell, access)
                            if travel is not None and (best is None or travel + service < best[0]):
                                best = travel + service, candidate, source, access, sid

            if best is None:
                continue
            _, robot, source, access, sid = best
            task = task_mgr.create_fetch_task(order, line, source.bin_id, sid, current_tick)
            if task:
                task.target_cell = access
                task_mgr.assign_task_to_robot(task, robot, current_tick, order)
                order.assigned_station_id = sid
                if order.status in (OrderStatus.RECEIVED, OrderStatus.QUEUED):
                    order.status = OrderStatus.PLANNED
                    task_mgr.record_stage_time(order.order_id, "PLANNED", current_tick)
                reserved.add(source.bin_id)
                load[sid] += 1
                idle.remove(robot)
                destinations[robot.robot_id] = access

        for i, robot in enumerate(fleet):
            if robot.robot_id not in destinations:
                destinations[robot.robot_id] = homes[i] if i < len(homes) else robot.cell
        return destinations
