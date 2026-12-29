# SAEngine: Structural Analysis Engine
# Copyright (C) 2026 SAEngine contributors
# SPDX-License-Identifier: AGPL-3.0-only
"""3D BIM's JSON-RPC methods (registered by :mod:`saengine.rpc.host`).

- ``import/structural`` ``{path, destParent, name?, overwrite?}`` -> a new project from an
  ETABS (.e2k), STAAD.Pro (.std) or SAP2000 (.s2k) file (``{root, name, format, report,
  problems, files}`` or ``{error, problems}``; ``saengine.importers.project``; in a worker
  thread)
- ``bim/ifc`` also takes ``substructureText?`` and ``settingsText?``: the
  foundations of 9 Substructure (once it is no longer the placeholder) and the ground level;
  ``bim/ifcRebar`` takes what ``bim/ifc`` takes and ``projectRoot``: the same IFC with the
  reinforcement cages of the beams and columns (IfcReinforcingBar; in a worker thread)
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from saengine.bim.project_ifc import building_ifc
from saengine.codes.report_clauses import in_force
from saengine.jsonable import finite
from saengine.project.saving import like_file, write_atomic
from saengine.rpc.common import (
    _load_building,
    _load_materials,
    _load_objects,
    _messages,
    _pack_guard,
    _panel_json,
    register_components,
    register_drawing_files,
)
from saengine.rpc.shared import _first_line, _read_text


def generate_building(floor_plan_text: str, bim_text: str | None) -> dict[str, Any]:
    """The building model generated from the floor plan, keeping the model's own elements.

    Returns ``{"text": ...}``, or ``{"problems": [...]}`` when the floor plan (or the current
    building model) has errors that must be fixed first.
    """
    import json

    from pydantic import ValidationError

    from saengine.library.bim import BuildingModel, floor_plan_stamp, generate
    from saengine.library.floorplan import FloorPlan

    def messages(exc: ValidationError, where: str) -> list[str]:
        result = []
        for error in exc.errors():
            message = error["msg"].removeprefix("Value error, ")
            path = ".".join(str(p) for p in error["loc"])
            result.append(f"{where}: {path}: {message}" if path else f"{where}: {message}")
        return result

    try:
        plan = FloorPlan.model_validate_json(floor_plan_text)
    except ValidationError as exc:
        return {"problems": messages(exc, "Floor plan")}
    previous = None
    if bim_text:
        try:
            data = json.loads(bim_text)
        except json.JSONDecodeError:
            data = None
        # Older or placeholder files have nothing of their own to keep.
        if isinstance(data, dict) and data.get("schema") == "saengine.bim/2":
            try:
                previous = BuildingModel.model_validate(data)
            except ValidationError as exc:
                return {"problems": messages(exc, "Building model")}
    try:
        model = generate(plan, floor_plan_stamp(floor_plan_text), previous)
    except ValueError as exc:
        return {"problems": [str(exc)]}
    data = model.model_dump(mode="json", by_alias=True, exclude_none=True)
    return {"text": json.dumps(data, indent="\t", ensure_ascii=False) + "\n"}


def generate_building_from_structure(structure_text: str, bim_text: str | None) -> dict[str, Any]:
    """The building model of a special structure, keeping the model's own elements.

    Returns ``{"text": ...}``, or ``{"problems": [...]}`` when the structural model (or the
    current building model) has errors that must be fixed first.
    """
    import json

    from pydantic import ValidationError

    from saengine.library.bim import BuildingModel, generate_from_structure, source_stamp
    from saengine.library.structure import StructuralModel

    try:
        structure = StructuralModel.model_validate_json(structure_text)
    except ValidationError as exc:
        return {"problems": _messages(exc, "Structural model")}
    previous = None
    if bim_text:
        try:
            data = json.loads(bim_text)
        except json.JSONDecodeError:
            data = None
        if isinstance(data, dict) and data.get("schema") == "saengine.bim/2":
            try:
                previous = BuildingModel.model_validate(data)
            except ValidationError as exc:
                return {"problems": _messages(exc, "Building model")}
    model = generate_from_structure(structure, source_stamp(structure_text), previous)
    data = model.model_dump(mode="json", by_alias=True, exclude_none=True)
    return {"text": json.dumps(data, indent="\t", ensure_ascii=False) + "\n"}


def import_structural(
    path: str, dest_parent: str, name: str | None = None, overwrite: bool = False
) -> dict[str, Any]:
    """A new project from an ETABS (.e2k), STAAD.Pro (.std) or SAP2000 (.s2k) text file
    (``saengine.importers.project.import_structural``): ``{root, name, format, report,
    problems, files}``, or ``{error, problems}`` when the file cannot be imported."""
    from saengine.importers.project import StructuralImportError
    from saengine.importers.project import import_structural as run

    try:
        return run(path, dest_parent, name, overwrite)
    except StructuralImportError as error:
        return {"error": str(error), "problems": [str(error)]}


def bim_export_ifc_file(
    project_root: str,
    *,
    schema: str | None = None,
    structural_analysis: bool | None = None,
    include_georeferencing: bool | None = None,
    crs: str | None = None,
    include_connections: bool | None = None,
    out_path: str | None = None,
) -> dict[str, Any]:
    """Export the project building model to an ``.ifc`` file on disk with explicit options."""

    root = Path(project_root)
    try:
        bim_text = _read_text(root / "06 BIM/bim.json")
        obj_text = _read_text(root / "04 Objects/objects.json")
        if not bim_text or not obj_text:
            return {
                "problems": [
                    "06 BIM/bim.json and 04 Objects/objects.json are required before exporting IFC."
                ]
            }
        mat_text = _read_text(root / "03 Materials/materials.json")
        settings_text = _read_text(root / "02 Project Settings/project-settings.json")
        sub_text = _read_text(root / "09 Substructure/substructure.json")
        mep_text = _read_text(root / "07 MEP/mep.json")
        arch_text = _read_text(root / "05 Floor Plan/architecture.json")
        soil_text = _read_text(root / "01 Soil Report/soil-report.json")
        name = root.name
        for m in root.glob("*.saengine"):
            try:
                manifest = json.loads(m.read_text(encoding="utf-8"))
                name = str(manifest.get("name") or name)
            except (OSError, ValueError):
                pass
            break
        result = building_ifc(
            bim_text,
            obj_text,
            mat_text,
            name,
            substructure_text=sub_text,
            settings_text=settings_text,
            mep_text=mep_text,
            architecture_text=arch_text,
            rebar_root=str(root),
            schema=schema,
            include_structural_analysis=structural_analysis,
            soil_text=soil_text,
            include_connections=include_connections,
            include_georeferencing=include_georeferencing,
            crs=crs,
            project_root=str(root),
        )
        if not result.get("text"):
            return {
                "problems": list(result.get("problems") or ["IFC generation returned no content."])
            }
        safe_name = re.sub(r'[\\/:*?"<>|]+', "-", name) or "Project"
        target = Path(out_path) if out_path else root / "11 Exports/IFC" / f"{safe_name}.ifc"
        if target.is_dir():
            target = target / f"{safe_name}.ifc"
        write_atomic(target, like_file(target, result["text"]))
        return {
            "path": str(target),
            "schema": schema or "IFC4",
            "structuralAnalysis": bool(structural_analysis),
            "includeGeoreferencing": include_georeferencing
            if include_georeferencing is not None
            else True,
            "crs": crs or "",
            "elementCount": len(result.get("ids") or {}),
            "sizeBytes": target.stat().st_size,
            "skipped": list(result.get("skipped") or []),
            "notes": [f"Wrote {len(result.get('ids') or {})} IFC entity(ies) to {target}."],
            "problems": list(result.get("problems") or []),
        }
    except Exception as error:  # noqa: BLE001
        return {"problems": [_first_line(error)]}


def bim_diff_ifc(before_path: str, after_path: str) -> dict[str, Any]:
    """Semantic and geometric diff of two IFC revisions by ``GlobalId``."""
    from saengine.library.ifc_diff import diff_ifc

    try:
        before, after = Path(before_path), Path(after_path)
        if not before.is_file():
            return {"problems": [f"Before IFC file not found: {before_path}"]}
        if not after.is_file():
            return {"problems": [f"After IFC file not found: {after_path}"]}
        diff = diff_ifc(before, after)
        return finite({**diff, "problems": []})
    except Exception as error:  # noqa: BLE001
        return {
            "counts": {},
            "changes": [],
            "added": [],
            "removed": [],
            "changed": [],
            "problems": [_first_line(error)],
        }


@_pack_guard
def bim_sync_stamps(project_root: str) -> dict[str, Any]:
    """Compare 06 BIM source stamps against 05 Floor Plan and list element counts by kind."""
    from saengine.library import bim

    root = Path(project_root)
    notes: list[str] = []
    building = _load_building(root, notes)
    fp_text = _read_text(root / "05 Floor Plan/floor-plan.json")
    if building is None:
        return _panel_json({"summary": {"loaded": False}, "notes": notes})

    recorded_fp = getattr(getattr(building, "source", None), "floorPlan", None)
    fp_current = bim.floor_plan_current(recorded_fp, fp_text) if fp_text else False

    counts: dict[str, int] = {}
    for el in building.elements:
        kind = str(getattr(el, "kind", "other"))
        counts[kind] = counts.get(kind, 0) + 1

    return _panel_json(
        {
            "summary": {
                "loaded": True,
                "floorPlanCurrent": fp_current,
                "stories": len(building.stories),
                "totalElements": len(building.elements),
                "additions": len(building.additions.elements)
                if getattr(building, "additions", None) and hasattr(building.additions, "elements")
                else 0,
            },
            "countsByKind": counts,
            "notes": notes,
        }
    )


@_pack_guard
def bim_detailing_model(project_root: str) -> dict[str, Any]:
    """Build or inspect the concrete detailing model (bar marks, cutoffs, development lengths)."""
    from saengine.design import detailing

    root = Path(project_root)
    notes: list[str] = []
    try:
        with in_force(root):
            det = detailing.detailing_model(root)
    except Exception as exc:  # noqa: BLE001
        notes.append(f"Detailing fallback: {_first_line(exc)}")
        det = {}

    elements = list(det.get("elements") or []) if isinstance(det, dict) else []
    marks = det.get("marks") or {} if isinstance(det, dict) else {}
    return _panel_json(
        {
            "summary": {
                "detailedElements": len(elements),
                "markGroups": len(marks),
            },
            "elements": elements[:50],
            "notes": notes + list(det.get("notes") or [] if isinstance(det, dict) else []),
        }
    )


@_pack_guard
def bim_rebar_cages(project_root: str) -> dict[str, Any]:
    """Generate 3D reinforcement cages and run bar congestion / layer-spacing checks."""
    from saengine.design import detailing
    from saengine.drawings import cages

    root = Path(project_root)
    notes: list[str] = []
    objs, _ = _load_objects(root, notes)
    mats, _ = _load_materials(root, notes)
    failed: list[str] = []
    try:
        if objs is None:
            raise ValueError("The object types are needed for the bars.")
        with in_force(root):
            det = detailing.detailing_model(root)
            cage = cages.cage_model(det, objs, mats, check=True)
            total_bars = cages.bar_count(cage)
            probs = cages.congestion_problems(cage, most=25)
            members = list(cages.members_of(cage))
    except Exception as exc:  # noqa: BLE001
        failed.append(f"The rebar cages could not be made: {_first_line(exc)}")
        total_bars, probs, members = 0, [], []

    return _panel_json(
        {
            "summary": {
                "totalBars": total_bars,
                "cagedMembers": len(members),
                "congestionIssues": len(probs),
            },
            "problems": [*failed, *probs],
            "notes": notes,
        }
    )


@_pack_guard
def bim_bar_bending_schedule(project_root: str) -> dict[str, Any]:
    """Generate BS 8666 / ACI / BNBC bar bending schedule (BBS) and shape key summary."""
    from saengine.design import bbs, detailing

    root = Path(project_root)
    notes: list[str] = []
    try:
        with in_force(root):
            det = detailing.detailing_model(root)
            sched = bbs.bar_schedule(det)
            rows = [
                {
                    "member": r.member,
                    "mark": r.mark,
                    "shape": r.shape,
                    "diaMm": r.dia,
                    "count": r.members * r.per_member,
                    "cuttingLengthMm": r.cutting_length,
                }
                for r in sched.rows[:80]
            ]
            s_key = bbs.shape_key(sched)
            total_mass_kg = sum(
                bbs.bar_mass(r.dia) * (r.cutting_length / 1000.0) * r.members * r.per_member
                for r in sched.rows
            )
    except Exception as exc:  # noqa: BLE001
        notes.append(f"BBS warning: {_first_line(exc)}")
        rows, s_key, total_mass_kg = [], [], 0.0

    return _panel_json(
        {
            "summary": {
                "rowCount": len(rows),
                "shapeTypes": len(s_key),
                "totalMassKg": total_mass_kg,
            },
            "rows": rows,
            "shapeKey": s_key,
            "notes": notes,
        }
    )


def register(server: Any) -> None:
    """Adds 3D BIM's methods."""
    from saengine.rpc.host import _in_worker, _plain

    register_drawing_files(server)
    register_components(server)

    @server.feature("bim/generate")
    def _generate_building(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return generate_building(args["floorPlanText"], args.get("bimText"))

    @server.feature("bim/generateFromStructure")
    def _generate_from_structure(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return generate_building_from_structure(args["structureText"], args.get("bimText"))

    @server.feature("bim/ifc")
    def _building_ifc(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return building_ifc(
            args["bimText"],
            args["objectsText"],
            args.get("materialsText"),
            args.get("name") or "Project",
            args.get("substructureText"),
            args.get("settingsText"),
            args.get("mepText"),
            args.get("architectureText"),
            schema=args.get("schema"),
            include_structural_analysis=args.get("includeStructuralAnalysis"),
            soil_text=args.get("soilText"),
            crs=args.get("crs"),
            project_root=args.get("projectRoot"),
        )

    # With the reinforcement: the detailing of every beam and column first (seconds to tens of
    # seconds on a large building), in a worker thread.
    @server.feature("bim/ifcRebar")
    @_in_worker
    def _building_ifc_rebar(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return building_ifc(
            args["bimText"],
            args["objectsText"],
            args.get("materialsText"),
            args.get("name") or "Project",
            args.get("substructureText"),
            args.get("settingsText"),
            args.get("mepText"),
            args.get("architectureText"),
            rebar_root=args.get("projectRoot"),
            schema=args.get("schema"),
            include_structural_analysis=args.get("includeStructuralAnalysis"),
            soil_text=args.get("soilText"),
            crs=args.get("crs"),
        )

    @server.feature("import/structural")
    @_in_worker
    def _import_structural(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return import_structural(
            args["path"], args["destParent"], args.get("name"), bool(args.get("overwrite"))
        )

    @server.feature("revit/export")
    @_in_worker  # details the reinforcement cages (seconds)
    def _revit_export(params: Any) -> dict[str, Any]:
        from saengine.exporters.revit_link import rpc_export

        return rpc_export(_plain(params))

    @server.feature("revit/preview")
    @_in_worker
    def _revit_preview(params: Any) -> dict[str, Any]:
        from saengine.exporters.revit_link import rpc_preview

        return rpc_preview(_plain(params))

    @server.feature("revit/apply")
    @_in_worker
    def _revit_apply(params: Any) -> dict[str, Any]:
        from saengine.exporters.revit_link import rpc_apply

        return rpc_apply(_plain(params))

    @server.feature("bim/exportIfcFile")
    @_in_worker
    def _bim_export_ifc_file(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return bim_export_ifc_file(
            args["projectRoot"],
            schema=args.get("schema"),
            structural_analysis=args.get("includeStructuralAnalysis"),
            include_georeferencing=args.get("includeGeoreferencing"),
            crs=args.get("crs"),
            include_connections=args.get("includeConnections"),
            out_path=args.get("outPath"),
        )

    @server.feature("bim/diffIfc")
    @_in_worker
    def _bim_diff_ifc(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return bim_diff_ifc(args["beforePath"], args["afterPath"])

    @server.feature("bim/syncStamps")
    def _bim_sync_stamps(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return bim_sync_stamps(args["projectRoot"])

    @server.feature("bim/detailingModel")
    @_in_worker
    def _bim_detailing_model(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return bim_detailing_model(args["projectRoot"])

    @server.feature("bim/rebarCages")
    @_in_worker
    def _bim_rebar_cages(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return bim_rebar_cages(args["projectRoot"])

    @server.feature("bim/barBendingSchedule")
    @_in_worker
    def _bim_bar_bending_schedule(params: Any) -> dict[str, Any]:
        args = _plain(params)
        return bim_bar_bending_schedule(args["projectRoot"])
