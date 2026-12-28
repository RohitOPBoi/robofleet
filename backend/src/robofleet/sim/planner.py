"""A* Flow Planner for dark store directed flow graphs (CA-5).
Finds shortest paths obeying cell flow constraints and proposes MoveIntents.
Handles replanning wait thresholds, yield, and deadlock detection.
"""

from __future__ import annotations

import heapq
from collections import deque

import numpy as np

from robofleet.contracts.common import Coordinate, Heading
from robofleet.contracts.layout import Cell, Flow, Layout
from robofleet.contracts.robot import Robot, RobotState
from robofleet.registry.generic import planner_registry
from robofleet.sim.safety import MoveIntent


def _get_flow_neighbors(
    curr: Coordinate, grid: dict[tuple[int, int], Cell], blocked: set[tuple[int, int]]
) -> list[Coordinate]:
    cell = grid.get((curr.x, curr.y))
    if not cell or not cell.is_walkable:
        return []

    allowed_headings: list[Heading] = []
    match cell.flow:
        case Flow.BOTH:
            allowed_headings = [Heading.N, Heading.E, Heading.S, Heading.W]
        case Flow.N:
            allowed_headings = [Heading.N]
        case Flow.E:
            allowed_headings = [Heading.E]
        case Flow.S:
            allowed_headings = [Heading.S]
        case Flow.W:
            allowed_headings = [Heading.W]
        case Flow.NS:
            allowed_headings = [Heading.N, Heading.S]
        case Flow.EW:
            allowed_headings = [Heading.E, Heading.W]

    neighbors: list[Coordinate] = []
    for h in allowed_headings:
        dx, dy = h.delta
        nx, ny = curr.x + dx, curr.y + dy
        if (nx, ny) in blocked:
            continue
        n_cell = grid.get((nx, ny))
        if n_cell and n_cell.is_walkable:
            neighbors.append(n_cell.pos)
    return neighbors


def astar_path(
    start: Coordinate,
    goal: Coordinate,
    grid: dict[tuple[int, int], Cell],
    blocked: set[tuple[int, int]],
) -> list[Coordinate] | None:
    if start.x == goal.x and start.y == goal.y:
        return [start]

    origin, target = start.as_tuple(), goal.as_tuple()
    if origin not in grid:
        return None
    if target in blocked or target not in grid or not grid[target].is_walkable:
        return None

    # Relax on improvement, not discovery. A later parent can be cheaper even
    # with a consistent heuristic. Rebuild only the winning path.
    frontier = [(start.manhattan_distance(goal), 0, 0, origin)]
    cost = {origin: 0}
    parent: dict[tuple[int, int], tuple[int, int]] = {}
    tie = 0
    while frontier:
        _, _, g, current = heapq.heappop(frontier)
        if cost[current] != g:
            continue
        if current == target:
            path = [goal]
            while current != origin:
                current = parent[current]
                path.append(grid[current].pos)
            return path[::-1]

        for neighbor in _get_flow_neighbors(grid[current].pos, grid, blocked):
            key = neighbor.as_tuple()
            if key not in cost or g + 1 < cost[key]:
                cost[key] = g + 1
                parent[key] = current
                tie += 1
                heapq.heappush(
                    frontier, (g + 1 + neighbor.manhattan_distance(goal), tie, g + 1, key)
                )
    return None


class RouteCosts:
    """Directed distance fields shared by all assignment bids to the same goal."""

    def __init__(self, layout: Layout, blocked: set[tuple[int, int]]) -> None:
        self.layout = layout
        self.blocked = frozenset(blocked)
        self.grid = {c.pos.as_tuple(): c for c in layout.cells}
        self._incoming: dict[tuple[int, int], list[tuple[int, int]]] = {}
        self._distances: dict[tuple[int, int], dict[tuple[int, int], int]] = {}
        for key, cell in self.grid.items():
            if key in blocked or not cell.is_walkable:
                continue
            for neighbor in _get_flow_neighbors(cell.pos, self.grid, blocked):
                self._incoming.setdefault(neighbor.as_tuple(), []).append(key)

    def distance(self, start: Coordinate, end: Coordinate) -> int | None:
        target = end.as_tuple()
        if target in self.blocked or target not in self.grid or not self.grid[target].is_walkable:
            return None
        if target not in self._distances:
            distances = {target: 0}
            queue = deque([target])
            while queue:
                cell = queue.popleft()
                for parent in self._incoming.get(cell, ()):
                    if parent not in distances:
                        distances[parent] = distances[cell] + 1
                        queue.append(parent)
            self._distances[target] = distances
        return self._distances[target].get(start.as_tuple())


class AStarFlowPlanner:
    def __init__(
        self,
        replan_wait_ticks: int = 10,
        yield_wait_ticks: int = 30,
        deadlock_threshold_ticks: int = 60,
    ) -> None:
        self.replan_wait_ticks = replan_wait_ticks
        self.yield_wait_ticks = yield_wait_ticks
        self.deadlock_threshold_ticks = deadlock_threshold_ticks
        self.deadlock_incidents: int = 0
        self._cached_paths: dict[str, list[Coordinate]] = {}

    def plan_intents(
        self,
        robots: list[Robot],
        destinations: dict[str, Coordinate],
        layout: Layout,
        blocked_cells: set[tuple[int, int]],
        rng: np.random.Generator,
        current_tick: int = 0,
        per_robot_avoid: dict[str, set[tuple[int, int]]] | None = None,
        priority_robots: set[str] | None = None,
    ) -> tuple[dict[str, MoveIntent], list[str]]:
        grid = {(c.pos.x, c.pos.y): c for c in layout.cells}
        intents: dict[str, MoveIntent] = {}
        deadlocked_robot_ids: list[str] = []
        prio_set = priority_robots or set()

        # Sort robots by priority: AI priority boost first, longest blocked first, then ID
        sorted_robots = sorted(
            robots,
            key=lambda r: (0 if r.robot_id in prio_set else 1, -r.blocked_ticks, r.robot_id),
        )

        robot_cells = {(r.cell.x, r.cell.y) for r in robots}
        reserved: set[tuple[int, int]] = set()
        # Hard obstacles: blocked cells, faulted robots, and actively charging robots
        hard_obstacles = set(blocked_cells)
        for r in robots:
            if r.state in (RobotState.UNAVAILABLE, RobotState.CHARGING) or r.fault:
                hard_obstacles.add((r.cell.x, r.cell.y))

        # Reserve accepted edges until physical traversal completes, including
        # turn time. A new hard block can still cancel an in-flight edge.
        for robot in robots:
            motion = robot.motion
            if (
                motion
                and motion.progress_permille < 1000
                and motion.from_cell == robot.cell
                and motion.to_cell.as_tuple() not in hard_obstacles
                and motion.to_cell.as_tuple()
                not in (per_robot_avoid or {}).get(robot.robot_id, set())
                and not robot.fault
                and robot.state != RobotState.UNAVAILABLE
            ):
                reserved.add(motion.to_cell.as_tuple())
                intents[robot.robot_id] = MoveIntent(robot.robot_id, motion.to_cell)

        for robot in sorted_robots:
            if robot.robot_id in intents:
                continue
            if robot.fault or robot.state == RobotState.UNAVAILABLE:
                self._cached_paths.pop(robot.robot_id, None)
                intents[robot.robot_id] = MoveIntent(robot.robot_id, robot.cell)
                continue
            robot_extra_avoid = (
                per_robot_avoid.get(robot.robot_id, set()) if per_robot_avoid else set()
            )
            robot_hard_obs = hard_obstacles | robot_extra_avoid
            target = destinations.get(robot.robot_id)
            if not target or (robot.cell.x == target.x and robot.cell.y == target.y):
                # Idle or already arrived
                self._cached_paths.pop(robot.robot_id, None)
                intents[robot.robot_id] = MoveIntent(robot_id=robot.robot_id, to_cell=robot.cell)
                continue

            # Check deadlock threshold (flag once when crossing threshold)
            if robot.blocked_ticks == self.deadlock_threshold_ticks:
                self.deadlock_incidents += 1
                deadlocked_robot_ids.append(robot.robot_id)

            other_robots = robot_cells - {(robot.cell.x, robot.cell.y)}

            occupied = other_robots | reserved
            cached = self._cached_paths.pop(robot.robot_id, None)
            if (
                cached
                and len(cached) > 1
                and cached[0] == robot.cell
                and cached[-1] == target
                and cached[1].as_tuple() not in occupied
                and robot.blocked_ticks < self.replan_wait_ticks
                and all(
                    cell.as_tuple() not in robot_hard_obs and grid[cell.as_tuple()].is_walkable
                    for cell in cached[1:]
                )
            ):
                path = cached
            else:
                # The goal may clear by arrival, but physical blocks and AI avoid
                # directives remain hard constraints even at the goal.
                path = astar_path(
                    robot.cell, target, grid, robot_hard_obs | (occupied - {target.as_tuple()})
                )
                if not path:
                    path = astar_path(robot.cell, target, grid, robot_hard_obs)

            rid = robot.robot_id
            if path and len(path) > 1 and path[1].as_tuple() not in occupied:
                reserved.add(path[1].as_tuple())
                self._cached_paths[rid] = path[1:]
                intents[rid] = MoveIntent(rid, path[1])
                continue

            # Permit queues to settle. If two units meet head-on, the lower
            # priority unit can step aside but only into a lane with a way back.
            if path and robot.blocked_ticks >= self.replan_wait_ticks:
                free = _get_flow_neighbors(robot.cell, grid, robot_hard_obs | occupied)
                for cell in sorted(free, key=lambda c: c.manhattan_distance(target)):
                    if astar_path(cell, target, grid, robot_hard_obs):
                        intents[rid] = MoveIntent(rid, cell)
                        reserved.add(cell.as_tuple())
                        break
            if rid not in intents:
                intents[rid] = MoveIntent(rid, robot.cell, waiting=True)

        return intents, deadlocked_robot_ids


planner_registry.register("astar_flow", AStarFlowPlanner)
