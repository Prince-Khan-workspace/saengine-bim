# SAEngine 3D BIM

The engineer builds the 3D model of the building from the floor plan here, adds what a plan does not hold (openings, stairs, inclined members, end releases) and reviews it with sections, measurements and phases. The model is exported as IFC, and structural models can be imported from text files of other analysis programs. Analysis, quantities and coordination read the building model.

> **Status: first export, 0.1.0.** This repository holds the code of SAEngine 3D BIM: its Python modules, its screens, its tests and its program definition; the history of its files comes from [saengine](https://github.com/Prince-Khan-workspace/saengine), at commit `39b838db9723`. Exported files are edited there and arrive here with the next export; this repository's own files are described in [AGENTS.md](AGENTS.md).

## Tabs

| Tab | What is on it |
| --- | --- |
| **3D Model** | The 3D view with selection, measure, hide and isolate, appearance and annotation tools, the additions form, connection, curtain wall, massing and fabrication tools, studies, interference and model quality tools, and the special structure modeller. |
| **Storeys** | The model summary: storeys with elevation and height, element counts by kind, quantities, carbon and cost summaries, compliance checks and snapshot comparison. |
| **IFC Exchange** | IFC export and property mapping, linked IFC files, IFC comparison, glTF and other model exports, the exchange file for an external BIM add-in, and import of structural model files. |
| **Sections** | Section box and section planes, crop and section depth tools. |

## What the code already does

These exist in the single app today and move here.

- Generates the building model from the floor plan storey by storey and keeps the user's additions when it is rebuilt. ([bim.py](https://github.com/Prince-Khan-workspace/saengine/blob/beta/python/src/saengine/library/bim.py))
- Edits additions such as slab and wall openings, stairs, inclined members, end releases and point springs in a form. ([buildingEditor.ts](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineLibrary/browser/buildingEditor.ts))
- Shows the model in 3D from an IFC file written by the same code as the export. ([building.ts](https://github.com/Prince-Khan-workspace/saengine/blob/beta/packages/fem-viewer/src/building.ts))
- Cuts the 3D view with a section box and single section planes. ([section.ts](https://github.com/Prince-Khan-workspace/saengine/blob/beta/packages/fem-viewer/src/section.ts))
- Exports the building model to IFC, with the foundations and the equipment and openings of the services. ([ifc.py](https://github.com/Prince-Khan-workspace/saengine/blob/beta/python/src/saengine/library/ifc.py))
- Compares two IFC files by element identifier and lists added, removed and changed elements. ([ifc_diff.py](https://github.com/Prince-Khan-workspace/saengine/blob/beta/python/src/saengine/library/ifc_diff.py))
- Creates a new project from structural model files (.e2k, .std, .s2k, .f2k or an .xlsx exchange workbook) and writes an import report. ([project.py](https://github.com/Prince-Khan-workspace/saengine/blob/beta/python/src/saengine/importers/project.py))
- Offers render presets, a walk mode, still images, a construction playback, terrain and a phase filter in the 3D view. ([bimStudies.ts](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineOffice/browser/bimStudies.ts))
- Models special structures in 3D from grids, members, areas and supports in a separate structural model file. ([structureModeler.ts](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineStructure/browser/structureModeler.ts))

## Project files

**Edits or publishes**

- 06 BIM/bim.json (building model and additions)
- 06 BIM/phasing.json (phases and design options)
- 05 Structural Model/structure.json (special structures; proposed for this program, the split plan does not assign it yet)
- 11 Exports/IFC/ (the IFC model) and 11 Exports/BIM/ (snapshots, issue files and schedules)

**Reads, never edits**

| What | From |
| --- | --- |
| Grids, storeys, members and architecture in 05 Floor Plan | [SAEngine Floor Plan](https://github.com/Prince-Khan-workspace/saengine-floorplan) |
| Object types in 04 Objects/objects.json and materials in 03 Materials/materials.json | [SAEngine Libraries](https://github.com/Prince-Khan-workspace/saengine-libraries) |
| Project type, code pack and IFC export options in 02 Project Settings/project-settings.json | [SAEngine Codes](https://github.com/Prince-Khan-workspace/saengine-codes) |
| Site location and terrain in 01 Soil Report, for the sun study and the terrain view | [SAEngine Soil](https://github.com/Prince-Khan-workspace/saengine-soil) |
| Services in 07 MEP/mep.json, for the 3D view and the interference and opening tools | [SAEngine Coordination](https://github.com/Prince-Khan-workspace/saengine-coordination) |
| Foundations in 09 Substructure/substructure.json, drawn with the model | [SAEngine Substructure](https://github.com/Prince-Khan-workspace/saengine-substructure) |
| Quantities in 10 BOQ/boq.json for the quantity and cost summaries, and 10 BOQ/construction-schedule.json for the construction playback | [SAEngine BOQ](https://github.com/Prince-Khan-workspace/saengine-boq) |

## The work, in order

1. Move the steel connection rules, the BCF writer, report.clauses and the exchange formats into the shared libraries, which clears nine of the 11 wrong-way imports. The other two become readers of results that Coordination and Drawings publish.
2. Clean library/bim.py and library/ifc.py, which stay in [SAEngine Core](https://github.com/Prince-Khan-workspace/saengine-core) because analysis, drawings and coordination use them: remove their imports of fem, design, gis and the MEP packages.
3. Move the importers here and give their shared unit and project builder code, which the exporters and the building generator also use, a place in the core.
4. Take the building model editor out of the saengineLibrary contribution, and move the viewer loader and viewer tools it borrows from the FEM contribution into [SAEngine Shell](https://github.com/Prince-Khan-workspace/saengine-shell). Take the phases and options form out of the shared Office Tools editor.
5. Move the exchange file link to the external BIM add-in here, and send its floor plan changes to Floor Plan as proposals.
6. Decide whether the special structure modeller belongs in this program or in Floor Plan, and record it in the split plan.
7. Build the program with its own ribbon and installer, and run the building model, IFC and import tests in this repository.

## Done when

- [ ] A project with a floor plan opens, builds its 3D model and exports IFC with no other SAEngine program installed.
- [ ] The import check reports no import from the importers and bim modules into another program.
- [ ] The Sample Frame project gives the same elements in bim.json and in the IFC file as the single app.
- [ ] When the floor plan changes in Floor Plan, this program marks the model as out of date and can rebuild it.

## What has to be untangled first

11 imports in this program's code reach into another program today.

| With | Imports | Repair |
| --- | ---: | --- |
| [SAEngine Drawings](https://github.com/Prince-Khan-workspace/saengine-drawings) (report.clauses, exporters.analytical, exporters.web_viewer, exporters.saf, fabrication.export) | 6 | Two are report.clauses, which moves into the core. The analytical model builder, the glTF writer of the web viewer export and the reader of the .xlsx exchange workbook move into the shared core. The fabrication tool links to the files that Drawings publishes. |
| [SAEngine Coordination](https://github.com/Prince-Khan-workspace/saengine-coordination) (mep.clash, mep.bcf) | 3 | Two are the BCF writer, which moves into [SAEngine Core](https://github.com/Prince-Khan-workspace/saengine-core). The interference tool shows the clash results Coordination publishes instead of running the clash code here. |
| [SAEngine FEM](https://github.com/Prince-Khan-workspace/saengine-fem) (design.steel_connections) | 2 | Move the steel connection rules into the structural calculations of [SAEngine Core](https://github.com/Prince-Khan-workspace/saengine-core). |

<details>
<summary>Code that moves in</summary>

| Path in the single app | What |
| --- | --- |
| [`python/src/saengine/importers`](https://github.com/Prince-Khan-workspace/saengine/tree/beta/python/src/saengine/importers) | Readers of structural model files and the project builder they share |
| [`python/src/saengine/exporters/revit_link.py`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/python/src/saengine/exporters/revit_link.py) | The exchange file for an external BIM add-in; the import check counts it under Drawings today |
| [`revit-addin`](https://github.com/Prince-Khan-workspace/saengine/tree/beta/revit-addin) | The source of the external BIM add-in that reads and writes the exchange file |
| `python/src/saengine/features/bim_*.py` | Ribbon functions for the 3D view, additions, connections, exchange, quantities, quality checks and summaries |
| [`python/src/saengine/project/phasing.py`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/python/src/saengine/project/phasing.py) | Phases and design options. The import check counts the project package as shared today; the part that splits and prices the bill goes to BOQ. |
| [`workbench/src/vs/workbench/contrib/saengineLibrary/browser/buildingEditor.ts`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineLibrary/browser/buildingEditor.ts) | Building model editor with the 3D view, additions and summary |
| [`workbench/src/vs/workbench/contrib/saengineOffice/browser/bimStudies.ts`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineOffice/browser/bimStudies.ts) | Render, playback, terrain and phase studies of the 3D view |
| [`workbench/src/vs/workbench/contrib/saengineOffice/browser/officeToolsEditor.ts`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineOffice/browser/officeToolsEditor.ts) | Only the Phases and Options tab |
| [`workbench/src/vs/workbench/contrib/saengineProject/browser/structuralImport.contribution.ts`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineProject/browser/structuralImport.contribution.ts) | Import command for structural models, with its flow, model and import report files beside it |
| [`workbench/src/vs/workbench/contrib/saengineProject/browser/revitLink.ts`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineProject/browser/revitLink.ts) | Export to and import from the external BIM add-in, with its contribution file beside it |
| [`workbench/src/vs/workbench/contrib/saengineStructure`](https://github.com/Prince-Khan-workspace/saengine/tree/beta/workbench/src/vs/workbench/contrib/saengineStructure) | 3D modeller of special structures (proposed) |
| [`workbench/src/vs/workbench/contrib/saengineLibrary/browser/structureEditor.ts`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/workbench/src/vs/workbench/contrib/saengineLibrary/browser/structureEditor.ts) | Form editor of the special structure file (proposed) |
| [`docs/manual/06-bim.md`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/docs/manual/06-bim.md) | User manual chapter |
| [`docs/manual/12-importing.md`](https://github.com/Prince-Khan-workspace/saengine/blob/beta/docs/manual/12-importing.md) | User manual chapter on importing structural models |

</details>

## Not here

- Drawing columns, beams, walls and slabs: in [SAEngine Floor Plan](https://github.com/Prince-Khan-workspace/saengine-floorplan)
- The architecture editor: in [SAEngine Floor Plan](https://github.com/Prince-Khan-workspace/saengine-floorplan)
- Clash tests between services and structure: in [SAEngine Coordination](https://github.com/Prince-Khan-workspace/saengine-coordination)
- The settings and calculations of the sun, daylight and road-noise studies: in [SAEngine HVAC](https://github.com/Prince-Khan-workspace/saengine-hvac)
- The analysis model and its results: in [SAEngine FEM](https://github.com/Prince-Khan-workspace/saengine-fem)
- The priced bill of quantities: in [SAEngine BOQ](https://github.com/Prince-Khan-workspace/saengine-boq)
- Steel shop drawings and machine files: in [SAEngine Drawings](https://github.com/Prince-Khan-workspace/saengine-drawings)

## The suite

| | |
| --- | --- |
| Shared | [Core](https://github.com/Prince-Khan-workspace/saengine-core) · [Shell](https://github.com/Prince-Khan-workspace/saengine-shell) |
| Hub | [Hub](https://github.com/Prince-Khan-workspace/saengine-hub) |
| Setup | [Soil](https://github.com/Prince-Khan-workspace/saengine-soil) · [Codes](https://github.com/Prince-Khan-workspace/saengine-codes) · [Libraries](https://github.com/Prince-Khan-workspace/saengine-libraries) |
| Modeling | [Floor Plan](https://github.com/Prince-Khan-workspace/saengine-floorplan) · **3D BIM** |
| MEP | [Plumbing](https://github.com/Prince-Khan-workspace/saengine-plumbing) · [HVAC](https://github.com/Prince-Khan-workspace/saengine-hvac) · [Electrical](https://github.com/Prince-Khan-workspace/saengine-electrical) · [Fire](https://github.com/Prince-Khan-workspace/saengine-fire) · [Coordination](https://github.com/Prince-Khan-workspace/saengine-coordination) |
| Analysis | [FEM](https://github.com/Prince-Khan-workspace/saengine-fem) · [Substructure](https://github.com/Prince-Khan-workspace/saengine-substructure) |
| Deliverables | [BOQ](https://github.com/Prince-Khan-workspace/saengine-boq) · [Drawings](https://github.com/Prince-Khan-workspace/saengine-drawings) |

The programs install and run separately. They work on the same project folder.

## Licence

AGPL-3.0. See [LICENSE](LICENSE).
