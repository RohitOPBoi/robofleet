"""Build bounded warehouse drafts without mutating the running simulation."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from robofleet.config.models import LayoutPresetConfig
from robofleet.contracts.layout import Cell, CellType, Layout
from robofleet.layout.generator import generate_parametric_layout
from robofleet.layout.validator import validate_layout


class TileEdit(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    x: int = Field(ge=0, lt=48)
    y: int = Field(ge=0, lt=36)
    cell_type: Literal["SHELF", "WALL", "FLOOR"]


class LayoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    width: int = Field(ge=16, le=48)
    height: int = Field(ge=14, le=36)
    aisle_width: int = Field(ge=1, le=4)
    rack_rows: int = Field(ge=1, le=8)
    rack_length: int = Field(ge=4, le=40)
    edits: list[TileEdit] = Field(default_factory=list, max_length=48 * 36)
    preview: bool = False


def _protected_cells(layout: Layout) -> set[tuple[int, int]]:
    """Service points and the exact station queues must remain usable after edits."""
    protected = {
        c.pos.as_tuple()
        for c in layout.cells
        if c.cell_type not in (CellType.FLOOR, CellType.SHELF, CellType.WALL)
        or c.pos.x in (0, layout.width - 1)
        or c.pos.y in (0, layout.height - 1)
    }
    protected.update(pos.as_tuple() for st in layout.stations for pos in st.queue_cells)
    return protected


def editor_view(layout: Layout, preset: LayoutPresetConfig, robot_count: int) -> dict[str, Any]:
    return {
        "width": layout.width,
        "height": layout.height,
        "aisle_width": preset.aisle_width,
        "rack_rows": preset.rack_rows,
        "rack_length": preset.rack_length,
        "edits": layout.ext.get("edits", []),
        "protected_cells": [{"x": x, "y": y} for x, y in sorted(_protected_cells(layout))],
        "layout": layout.model_dump(),
        "robot_count": robot_count,
    }


def build_layout(
    request: LayoutRequest,
    defaults: LayoutPresetConfig,
    robot_count: int,
    name: str,
) -> tuple[LayoutPresetConfig, Layout, list[str]]:
    """Regenerate service areas, then overlay the user's sparse paint operations."""
    preset = defaults.model_copy(
        update={
            "preset": "custom",
            "ascii_file": None,
            "width": request.width,
            "height": request.height,
            "rack_rows": request.rack_rows,
            "rack_length": min(request.rack_length, request.width - 8),
            "aisle_width": request.aisle_width,
            "parking_count": max(defaults.parking_count, robot_count),
            # A painted obstruction can turn a generated one-way lane into a trap.
            "right_hand_traffic": defaults.right_hand_traffic and not request.edits,
        }
    )
    layout = generate_parametric_layout(preset, name=name)
    protected = _protected_cells(layout)
    errors: list[str] = []
    edits: dict[tuple[int, int], TileEdit] = {}
    for edit in request.edits:
        xy = edit.x, edit.y
        if edit.x >= layout.width or edit.y >= layout.height:
            errors.append(f"Tile {xy} is outside the warehouse.")
        elif xy in protected:
            errors.append(f"Tile {xy} is reserved for the perimeter or a service area.")
        else:
            # Dragging a brush across a cell several times has last-write-wins semantics.
            edits[xy] = edit

    for i, cell in enumerate(layout.cells):
        edit = edits.get(cell.pos.as_tuple())
        if edit is None or edit.cell_type == cell.cell_type:
            continue
        kind = CellType(edit.cell_type)
        if kind == CellType.SHELF:
            layout.cells[i] = Cell(
                pos=cell.pos,
                cell_type=kind,
                level_count=preset.rack_levels,
                zone="custom_racks",
                metadata={"temperature_zone": "ambient"},
            )
        else:
            layout.cells[i] = Cell(pos=cell.pos, cell_type=kind)

    layout.ext["edits"] = [edit.model_dump() for edit in edits.values()]
    if not any(c.cell_type == CellType.SHELF for c in layout.cells):
        errors.append("Add at least one accessible rack to store products.")
    if not layout.stations or not layout.chargers or not layout.dispatch_cells:
        errors.append("Keep at least one station, charger and dispatch bay.")
    _, connectivity_errors = validate_layout(layout, required_robots=robot_count)
    errors.extend(connectivity_errors)
    return preset, layout, errors
