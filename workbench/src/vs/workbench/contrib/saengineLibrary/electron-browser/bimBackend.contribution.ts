/*---------------------------------------------------------------------------------------------
 *  Copyright (c) SAEngine contributors. All rights reserved.
 *  Licensed under the AGPL-3.0-only license. See LICENSE in the repository root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CommandsRegistry } from '../../../../platform/commands/common/commands.js';
import { IBuildingIfcRequest, IFemSolverService } from '../../../../platform/saengine/common/femSolver.js';
import { ISaengineProjectService } from '../../../services/saengineProject/common/saengineProject.js';
import { resolvePython } from '../../saengineProject/electron-browser/pythonRuntime.js';
import { projectTexts } from '../../saengineProject/electron-browser/engineRequests.js';

/**
 * Generates the building model (`bim.json` text) from the floor plan with the Python models.
 * Internal: the Building Model editor calls it by id.
 */
/**
 * The building model as IFC with the Python models (IfcOpenShell), for the 3D view and IFC export.
 * Internal: the Building Model editor calls it by id.
 */
CommandsRegistry.registerCommand('saengine.bim.ifc', async (accessor, request: IBuildingIfcRequest) => {
	const python = resolvePython(accessor);
	const solver = accessor.get(IFemSolverService);
	// The foundations are 9 Substructure's (once it is no longer the placeholder): the editors
	// ask for the building model's IFC, and get the project's foundations with it.
	const texts = projectTexts(accessor);
	const substructureText = request.substructureText ?? await texts('substructure');
	const settingsText = request.settingsText ?? await texts('settings');
	// The coordination model of 7 MEP (equipment, plinths, sleeves, shafts) is in the 3D view too.
	const mepText = request.mepText ?? await texts('mep');
	// The architecture (walls, doors, windows, rooms) of 05 Floor Plan is in the 3D view too.
	const architectureText = request.architectureText ?? await texts('architecture');
	return solver.buildingIfc(python, { ...request, substructureText, settingsText, mepText, architectureText });
});

CommandsRegistry.registerCommand('saengine.bim.generateFromStructure', async (accessor, structureText: string, bimText?: string) => {
	const python = resolvePython(accessor);
	return accessor.get(IFemSolverService).generateBuildingFromStructure(python, structureText, bimText, accessor.get(ISaengineProjectService).project?.root.fsPath);
});

CommandsRegistry.registerCommand('saengine.bim.generate', async (accessor, floorPlanText: string, bimText?: string) => {
	const python = resolvePython(accessor);
	return accessor.get(IFemSolverService).generateBuilding(python, floorPlanText, bimText, accessor.get(ISaengineProjectService).project?.root.fsPath);
});

/**
 * Integrator glue: the backend of the structural import (structuralImportFlows.ts calls it by id,
 * `saengine.import.structural` `{path, destParent, name}`): `import/structural` writes the new
 * project into `<destParent>/<name>` (saengine.importers.project) and answers `{root, name,
 * format, report, problems, files}`, or `{error, problems}` when the file cannot be imported.
 */
CommandsRegistry.registerCommand('saengine.import.structural', async (accessor, args: { readonly path: string; readonly destParent: string; readonly name?: string }) => {
	const python = resolvePython(accessor);
	return accessor.get(IFemSolverService).engine(python, 'import/structural', {
		path: args.path,
		destParent: args.destParent,
		...(args.name ? { name: args.name } : {}),
	});
});

/**
 * Integrator glue: the backend of the Revit link (revitLink.ts calls them by id). `revit/export`
 * writes `11 Exports/Revit/<project>.exchange.json` (saengine.exporters.revit_link) and answers
 * `{path, counts, notes}`; `revit/preview` lists the changes in a file written back from Revit
 * (`{changes, counts, notes, source}`); `revit/apply` applies the picked ones to the floor plan
 * (`{applied, failed, backupPath, planPath, notes}`). Each answers `{error}` when it cannot.
 */
CommandsRegistry.registerCommand('saengine.revit.export', async (accessor, args: { readonly projectRoot: string }) => {
	const python = resolvePython(accessor);
	return accessor.get(IFemSolverService).engine(python, 'revit/export', { projectRoot: args.projectRoot });
});

CommandsRegistry.registerCommand('saengine.revit.preview', async (accessor, args: { readonly projectRoot: string; readonly path: string }) => {
	const python = resolvePython(accessor);
	return accessor.get(IFemSolverService).engine(python, 'revit/preview', { projectRoot: args.projectRoot, path: args.path });
});

CommandsRegistry.registerCommand('saengine.revit.apply', async (accessor, args: { readonly projectRoot: string; readonly path: string; readonly changes: readonly string[] }) => {
	const python = resolvePython(accessor);
	return accessor.get(IFemSolverService).engine(python, 'revit/apply', { projectRoot: args.projectRoot, path: args.path, changes: [...args.changes] });
});
