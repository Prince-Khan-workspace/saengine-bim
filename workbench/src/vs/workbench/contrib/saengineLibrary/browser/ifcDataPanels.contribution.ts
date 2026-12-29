/*---------------------------------------------------------------------------------------------
 *  Copyright (c) SAEngine contributors. All rights reserved.
 *  Licensed under the AGPL-3.0-only license. See LICENSE in the repository root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../base/common/codicons.js';
import { localize } from '../../../../nls.js';
import { DataPanelRow } from '../../saengineProject/browser/engineDataPanelRegistry.js';
import { partById } from '../../../services/saengineProject/common/saengineProject.js';
import { openPart } from '../../saengineProject/browser/projectParts.js';
import { asArray, asBag, asStrings, formatUnknown, num, registerPanelCommand, str } from '../../saengineProject/browser/dataPanelTools.js';

registerPanelCommand({
	id: 'saengine.bim.exportIfcOptions',
	title: localize('u3.ifcOpt.title', "Export IFC Options"),
	part: 'exports',
	icon: Codicon.layers,
	help: localize('u3.ifcOpt.help', "Configure IFC schema (IFC4 / IFC2X3), structural analysis view (IfcStructuralAnalysisModel), georeferencing and CRS before writing the IFC file."),
	autoRun: false,
	runLabel: localize('u3.ifcOpt.run', "Export IFC"),
	fields: [
		{
			key: 'schema',
			label: localize('u3.ifcOpt.schema', "IFC Schema"),
			type: 'select',
			defaultValue: 'IFC4',
			options: [
				{ value: 'IFC4', label: 'IFC4 Reference / Design Transfer' },
				{ value: 'IFC2X3', label: 'IFC2X3 Coordination View 2.0' },
			],
		},
		{ key: 'includeStructuralAnalysis', label: localize('u3.ifcOpt.analysis', "Include IfcStructuralAnalysisModel"), type: 'checkbox', defaultValue: false },
		{ key: 'includeGeoreferencing', label: localize('u3.ifcOpt.geo', "Include georeferencing (IfcMapConversion)"), type: 'checkbox', defaultValue: true },
		{ key: 'crs', label: localize('u3.ifcOpt.crs', "Coordinate Reference System (CRS)"), type: 'text', defaultValue: 'BTM', placeholder: 'BTM, UTM, or EPSG:<code>' },
		{ key: 'includeConnections', label: localize('u3.ifcOpt.conn', "Include steel connection plates & bolts"), type: 'checkbox', defaultValue: true },
		{ key: 'outPath', label: localize('u3.ifcOpt.outPath', "Output .ifc file (blank = 11 Exports/IFC)"), type: 'file', defaultValue: '', saveMode: true, filters: [{ name: 'IFC', extensions: ['ifc'] }] },
	],
	secondaryActions: [{
		id: 'openBim',
		label: localize('u3.ifcOpt.openBim', "Open 3D BIM"),
		icon: Codicon.symbolNamespace,
		run: async ctx => {
			if (!ctx.project) {
				return;
			}
			const bimPart = partById('bim');
			if (bimPart) {
				await openPart(ctx.project, bimPart, {
					editorService: ctx.editorService,
					fileService: ctx.fileService,
					openerService: ctx.openerService,
					commandService: ctx.commandService,
				});
			}
		},
	}],
	run: async (ctx, values) => {
		const raw = asBag(await ctx.engineRequest('bim/exportIfcFile', {
			projectRoot: ctx.project!.root.fsPath,
			schema: String(values.schema || 'IFC4'),
			includeStructuralAnalysis: Boolean(values.includeStructuralAnalysis),
			includeGeoreferencing: Boolean(values.includeGeoreferencing),
			crs: String(values.crs || '') || undefined,
			includeConnections: Boolean(values.includeConnections),
			outPath: String(values.outPath || '') || undefined,
		}));
		const skipped = asStrings(raw.skipped);
		const problems = asStrings(raw.problems);
		const rows: DataPanelRow[] = raw.path ? [
			{ property: localize('u3.ifcOpt.file', "Written File"), value: str(raw.path), status: 'Pass' },
			{ property: localize('u3.ifcOpt.schema', "IFC Schema"), value: str(raw.schema), status: 'OK' },
			{ property: localize('u3.ifcOpt.elements', "IFC Entities"), value: num(raw.elementCount) ?? 0, status: 'OK' },
			{ property: localize('u3.ifcOpt.analysisRow', "Structural Analysis View"), value: raw.structuralAnalysis ? 'Yes' : 'No' },
			{ property: localize('u3.ifcOpt.geoRow', "Georeferencing / CRS"), value: raw.includeGeoreferencing ? str(raw.crs, 'BTM') : 'Disabled' },
			...skipped.map(s => ({ property: localize('u3.ifcOpt.skipped', "Skipped"), value: s, status: 'Warning' })),
		] : [];
		return {
			metrics: [
				{ label: localize('u3.ifcOpt.schemaMetric', "Schema"), value: str(raw.schema, String(values.schema)) },
				{ label: localize('u3.ifcOpt.entitiesMetric', "Entities"), value: String(raw.elementCount ?? 0), tone: raw.path ? 'ok' : 'fail' },
				{ label: localize('u3.ifcOpt.skippedMetric', "Skipped"), value: String(skipped.length), tone: skipped.length ? 'warn' : 'ok' },
			],
			tables: [{
				id: 'ifc',
				title: localize('u3.ifcOpt.summary', "IFC Export Summary"),
				columns: [
					{ key: 'property', title: localize('u3.col.setting', "Setting") },
					{ key: 'value', title: localize('u3.col.value', "Result") },
					{ key: 'status', title: localize('u3.col.status', "Status"), type: 'status' },
				],
				rows,
			}],
			outputFiles: typeof raw.path === 'string' && raw.path ? [{ label: localize('u3.ifcOpt.openFile', "Open IFC File"), path: raw.path }] : [],
			notes: asStrings(raw.notes),
			problems,
		};
	},
});

registerPanelCommand({
	id: 'saengine.bim.compareIfc',
	title: localize('u3.ifcDiff.title', "Compare IFC Revisions"),
	part: 'exports',
	icon: Codicon.diff,
	help: localize('u3.ifcDiff.help', "Semantic and geometric comparison of two IFC files by GlobalId (added, removed and modified type, placement, geometry, material or property sets)."),
	autoRun: false,
	runLabel: localize('u3.ifcDiff.run', "Compare Revisions"),
	fields: [
		{ key: 'beforePath', label: localize('u3.ifcDiff.before', "Before (.ifc)"), type: 'file', defaultValue: '', filters: [{ name: 'IFC', extensions: ['ifc'] }] },
		{ key: 'afterPath', label: localize('u3.ifcDiff.after', "After (.ifc)"), type: 'file', defaultValue: '', filters: [{ name: 'IFC', extensions: ['ifc'] }] },
	],
	run: async (ctx, values) => {
		const beforePath = String(values.beforePath || '').trim();
		const afterPath = String(values.afterPath || '').trim();
		if (!beforePath || !afterPath) {
			return {
				tables: [],
				problems: [localize('u3.ifcDiff.pickBoth', "Select both a Before .ifc revision and an After .ifc revision to compare.")],
			};
		}
		const raw = asBag(await ctx.engineRequest('bim/diffIfc', { beforePath, afterPath }));
		const counts = asBag(raw.counts);
		const changes = asArray(raw.changes).map(asBag);
		const rows: DataPanelRow[] = changes.map(c => ({
			change: str(c.kind),
			id: str(c.id),
			what: str(c.what),
			before: formatUnknown(c.before),
			after: formatUnknown(c.after),
			detail: str(c.path),
		}));
		return {
			metrics: [
				{ label: localize('u3.ifcDiff.added', "Added"), value: String(counts.added ?? asArray(raw.added).length), tone: 'ok' },
				{ label: localize('u3.ifcDiff.removed', "Removed"), value: String(counts.removed ?? counts.deleted ?? asArray(raw.removed).length), tone: 'fail' },
				{ label: localize('u3.ifcDiff.changed', "Changed"), value: String(counts.changed ?? asArray(raw.changed).length), tone: 'warn' },
				{ label: localize('u3.ifcDiff.unchanged', "Unchanged"), value: String(counts.unchanged ?? 0) },
			],
			tables: [{
				id: 'changes',
				title: localize('u3.ifcDiff.changesTab', "Element Differences"),
				columns: [
					{ key: 'change', title: localize('u3.col.change', "Change"), type: 'status' },
					{ key: 'id', title: localize('u3.col.globalId', "GlobalId / Element") },
					{ key: 'what', title: localize('u3.col.what', "Summary") },
					{ key: 'before', title: localize('u3.col.before', "Before") },
					{ key: 'after', title: localize('u3.col.after', "After") },
				],
				rows,
				emptyMessage: localize('u3.ifcDiff.identical', "No semantic or geometric differences found between these two IFC files."),
			}],
			problems: asStrings(raw.problems),
		};
	},
});
