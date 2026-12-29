/*---------------------------------------------------------------------------------------------
 *  Copyright (c) SAEngine contributors. All rights reserved.
 *  Licensed under the AGPL-3.0-only license. See LICENSE in the repository root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../base/common/codicons.js';
import { joinPath } from '../../../../base/common/resources.js';
import { localize, localize2 } from '../../../../nls.js';
import { Action2, MenuId, MenuRegistry, registerAction2 } from '../../../../platform/actions/common/actions.js';
import { CommandsRegistry } from '../../../../platform/commands/common/commands.js';
import { SyncDescriptor } from '../../../../platform/instantiation/common/descriptors.js';
import { ServicesAccessor } from '../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../platform/notification/common/notification.js';
import { Registry } from '../../../../platform/registry/common/platform.js';
import { ownsPart, thisProgram } from '../../../../platform/saengine/common/program.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../browser/editor.js';
import { EditorExtensions } from '../../../common/editor.js';
import { IEditorService } from '../../../services/editor/common/editorService.js';
import { ISaengineProjectService, partById } from '../../../services/saengineProject/common/saengineProject.js';
import { BimStudies, RenderPreset } from '../../saengineOffice/browser/bimStudies.js';
import { registerRibbonItemHint, RibbonMenus, subViewWhen } from '../../saengineRibbon/browser/ribbonRegistry.js';
import { BuildingEditor } from './buildingEditor.js';
import { LibraryEditorInput } from './libraryEditorInput.js';
import { addLibraryKinds } from './libraryEditors.contribution.js';

const BIM_3D_SUB_VIEW = subViewWhen('bim.3d');

Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(BuildingEditor, LibraryEditorInput.BUILDING_EDITOR_ID, localize('buildingEditor', "SAEngine Building Model Editor")),
	[new SyncDescriptor(LibraryEditorInput)]
);

addLibraryKinds('bim');

/**
 * W4C-13: opens 6 BIM with the 4D playback of the saved programme (Office Tools > 4D Programme >
 * Play in the BIM View): elements shown as built up to the slider's day, Play steps through it.
 */
CommandsRegistry.registerCommand('saengine.bim.play4d', async (accessor: ServicesAccessor, autoplay?: unknown) => {
	const project = accessor.get(ISaengineProjectService).project;
	const part = partById('bim');
	const editorService = accessor.get(IEditorService);
	if (!project || !part?.mainFile) {
		return;
	}
	const pane = await editorService.openEditor({ resource: joinPath(project.root, part.folder, part.mainFile), options: { pinned: true } });
	if (pane instanceof BuildingEditor) {
		await pane.play4d(autoplay === true);
	}
});

/** Exports the building model as IFC (the Exports page runs it): opens 6 BIM and exports from it. */
CommandsRegistry.registerCommand('saengine.bim.exportIfc', async (accessor: ServicesAccessor) => {
	const project = accessor.get(ISaengineProjectService).project;
	const part = partById('bim');
	const editorService = accessor.get(IEditorService);
	if (!project || !part?.mainFile) {
		return;
	}
	const pane = await editorService.openEditor({ resource: joinPath(project.root, part.folder, part.mainFile) });
	if (pane instanceof BuildingEditor) {
		await pane.exportIfc();
	}
});

async function activeBuildingEditor(accessor: ServicesAccessor): Promise<BuildingEditor | undefined> {
	const editorService = accessor.get(IEditorService);
	const active = editorService.activeEditorPane;
	if (active instanceof BuildingEditor) {
		return active;
	}
	const project = accessor.get(ISaengineProjectService).project;
	const part = partById('bim');
	if (!project || !part?.mainFile) {
		return undefined;
	}
	const pane = await editorService.openEditor({ resource: joinPath(project.root, part.folder, part.mainFile), options: { pinned: true } });
	return pane instanceof BuildingEditor ? pane : undefined;
}

function registerBuildingStudyCommand(
	id: string,
	title: ReturnType<typeof localize2>,
	icon: typeof Codicon[keyof typeof Codicon] | undefined,
	group: string,
	order: number,
	size: 'large' | 'small',
	run: (studies: BimStudies) => Promise<void> | void,
): void {
	registerRibbonItemHint(id, { size }, RibbonMenus.Bim3D);
	registerAction2(class extends Action2 {
		constructor() {
			super({ id, title, icon, menu: { id: RibbonMenus.Bim3D, group, order, when: BIM_3D_SUB_VIEW } });
		}
		async run(accessor: ServicesAccessor): Promise<void> {
			const notificationService = accessor.get(INotificationService);
			const pane = await activeBuildingEditor(accessor);
			const studies = pane?.bimStudies;
			if (!studies) {
				notificationService.info(localize('bim.studiesUnavailable', "Open the 3D view of the building model first."));
				return;
			}
			await run(studies);
		}
	});
}

// BIM 3D View: Rebuild, Fit, Section Box/Planes, Measure, Hide/Isolate, Studies, IFC Export
registerRibbonItemHint('saengine.bim.cmd.rebuild', { size: 'large' }, RibbonMenus.Bim3D);
registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'saengine.bim.cmd.rebuild',
			title: localize2('rib.bim.rebuild', "Rebuild BIM"),
			icon: Codicon.refresh,
			menu: { id: RibbonMenus.Bim3D, group: '1_Section', order: 1, when: BIM_3D_SUB_VIEW },
		});
	}
	async run(accessor: ServicesAccessor): Promise<void> {
		await (await activeBuildingEditor(accessor))?.rebuild();
	}
});

registerRibbonItemHint('saengine.bim.cmd.fit', { size: 'small' }, RibbonMenus.Bim3D);
registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'saengine.bim.cmd.fit',
			title: localize2('rib.bim.fit', "Zoom to Fit"),
			icon: Codicon.screenFull,
			menu: { id: RibbonMenus.Bim3D, group: '1_Section', order: 2, when: BIM_3D_SUB_VIEW },
		});
	}
	async run(accessor: ServicesAccessor): Promise<void> {
		await (await activeBuildingEditor(accessor))?.fitView();
	}
});

const Bim3DSectionSubmenu = MenuId.for('saengine.ribbon.bim3d.section');
registerRibbonItemHint(Bim3DSectionSubmenu.id, { size: 'large', primaryCommandId: 'saengine.bim.section.toggle' }, RibbonMenus.Bim3D);
MenuRegistry.appendMenuItem(RibbonMenus.Bim3D, {
	submenu: Bim3DSectionSubmenu,
	title: localize2('rib.bim.sectionSub', "Section Box"),
	icon: Codicon.symbolMisc,
	group: '1_Section',
	order: 3,
	isSplitButton: true,
	when: BIM_3D_SUB_VIEW,
});
for (const [order, id, label, run] of [
	[1, 'saengine.bim.section.toggle', localize2('rib.bim.secToggle', "Toggle Section Box"), (p: BuildingEditor) => p.viewerTools?.toggleSectionBox()],
	[2, 'saengine.bim.section.fromSel', localize2('rib.bim.secFromSel', "Section Box from Selection"), (p: BuildingEditor) => p.viewerTools?.sectionBoxFromSelection()],
	[3, 'saengine.bim.section.bounds', localize2('rib.bim.secBounds', "Section Box Bounds..."), (p: BuildingEditor) => p.viewerTools?.toggleSectionBoundsPanel()],
	[4, 'saengine.bim.section.reset', localize2('rib.bim.secReset', "Reset Section Box"), (p: BuildingEditor) => p.viewerTools?.resetSectionBox()],
	[5, 'saengine.bim.section.planeX', localize2('rib.bim.secPlaneX', "Add Section Plane: X"), (p: BuildingEditor) => p.viewerTools?.addAxisPlane('x')],
	[6, 'saengine.bim.section.planeY', localize2('rib.bim.secPlaneY', "Add Section Plane: Y"), (p: BuildingEditor) => p.viewerTools?.addAxisPlane('y')],
	[7, 'saengine.bim.section.planeZ', localize2('rib.bim.secPlaneZ', "Add Section Plane: Z"), (p: BuildingEditor) => p.viewerTools?.addAxisPlane('z')],
	[8, 'saengine.bim.section.planeFace', localize2('rib.bim.secPlaneFace', "Section Plane from Face..."), (p: BuildingEditor) => p.viewerTools?.togglePlanePickMode()],
	[9, 'saengine.bim.section.clearPlanes', localize2('rib.bim.secClear', "Clear Section Planes"), (p: BuildingEditor) => p.viewerTools?.clearSectionPlanes()],
] as const) {
	registerAction2(class extends Action2 {
		constructor() {
			super({ id, title: label, icon: Codicon.symbolMisc, menu: { id: Bim3DSectionSubmenu, group: '1_section', order, when: BIM_3D_SUB_VIEW } });
		}
		async run(accessor: ServicesAccessor): Promise<void> {
			const pane = await activeBuildingEditor(accessor);
			if (pane) {
				await run(pane);
			}
		}
	});
}

const Bim3DMeasureSubmenu = MenuId.for('saengine.ribbon.bim3d.measure');
registerRibbonItemHint(Bim3DMeasureSubmenu.id, { size: 'large', primaryCommandId: 'saengine.bim.measure.toggle' }, RibbonMenus.Bim3D);
MenuRegistry.appendMenuItem(RibbonMenus.Bim3D, {
	submenu: Bim3DMeasureSubmenu,
	title: localize2('rib.bim.measureSub', "Measure"),
	icon: Codicon.symbolRuler,
	group: '2_Measure',
	order: 1,
	isSplitButton: true,
	when: BIM_3D_SUB_VIEW,
});
for (const [order, id, label, run] of [
	[1, 'saengine.bim.measure.toggle', localize2('rib.bim.measToggle', "Measure Tool"), (p: BuildingEditor) => p.viewerTools?.toggleMeasurePanel()],
	[2, 'saengine.bim.measure.distance', localize2('rib.bim.measDist', "Point-to-Point Distance"), (p: BuildingEditor) => p.viewerTools?.selectMeasureMode('distance')],
	[3, 'saengine.bim.measure.chain', localize2('rib.bim.measChain', "Chain Distance"), (p: BuildingEditor) => p.viewerTools?.selectMeasureMode('chain')],
	[4, 'saengine.bim.measure.pointToFace', localize2('rib.bim.measP2F', "Point to Face (Perpendicular)"), (p: BuildingEditor) => p.viewerTools?.selectMeasureMode('pointToFace')],
	[5, 'saengine.bim.measure.edgeAngle', localize2('rib.bim.measAngle', "Angle Between Two Edges"), (p: BuildingEditor) => p.viewerTools?.selectMeasureMode('edgeAngle')],
	[6, 'saengine.bim.measure.clear', localize2('rib.bim.measClear', "Clear Measurements"), (p: BuildingEditor) => p.viewerTools?.clearMeasurements()],
] as const) {
	registerAction2(class extends Action2 {
		constructor() {
			super({ id, title: label, icon: Codicon.symbolRuler, menu: { id: Bim3DMeasureSubmenu, group: '1_measure', order, when: BIM_3D_SUB_VIEW } });
		}
		async run(accessor: ServicesAccessor): Promise<void> {
			const pane = await activeBuildingEditor(accessor);
			if (pane) {
				await run(pane);
			}
		}
	});
}

const Bim3DVisibilitySubmenu = MenuId.for('saengine.ribbon.bim3d.visibility');
registerRibbonItemHint(Bim3DVisibilitySubmenu.id, { size: 'large' }, RibbonMenus.Bim3D);
MenuRegistry.appendMenuItem(RibbonMenus.Bim3D, {
	submenu: Bim3DVisibilitySubmenu,
	title: localize2('rib.bim.visSub', "Hide / Isolate"),
	icon: Codicon.eyeClosed,
	group: '3_Visibility',
	order: 1,
	when: BIM_3D_SUB_VIEW,
});
for (const [order, id, label, run] of [
	[1, 'saengine.bim.vis.hh', localize2('rib.bim.visHh', "Hide Element (HH)"), (p: BuildingEditor) => p.viewerTools?.hideTemp()],
	[2, 'saengine.bim.vis.hi', localize2('rib.bim.visHi', "Isolate Element (HI)"), (p: BuildingEditor) => p.viewerTools?.isolateTemp()],
	[3, 'saengine.bim.vis.hc', localize2('rib.bim.vis.hc', "Hide Category (HC)"), (p: BuildingEditor) => p.viewerTools?.hideCategoryTemp()],
	[4, 'saengine.bim.vis.ic', localize2('rib.bim.visIc', "Isolate Category (IC)"), (p: BuildingEditor) => p.viewerTools?.isolateCategoryTemp()],
	[5, 'saengine.bim.vis.hr', localize2('rib.bim.visHr', "Reset Temporary Hide/Isolate (HR)"), (p: BuildingEditor) => p.viewerTools?.resetTemp()],
	[6, 'saengine.bim.vis.hidePerm', localize2('rib.bim.visHidePerm', "Hide Permanently"), (p: BuildingEditor) => p.viewerTools?.hidePermanent()],
	[7, 'saengine.bim.vis.unhideSel', localize2('rib.bim.visUnhideSel', "Unhide Selected"), (p: BuildingEditor) => p.viewerTools?.unhideSelected()],
	[8, 'saengine.bim.vis.unhideAll', localize2('rib.bim.visUnhideAll', "Unhide All"), (p: BuildingEditor) => p.viewerTools?.unhideAll()],
	[9, 'saengine.bim.vis.applyPerm', localize2('rib.bim.visApplyPerm', "Apply Temporary Hide Permanently"), (p: BuildingEditor) => p.viewerTools?.applyTempPermanent()],
] as const) {
	registerAction2(class extends Action2 {
		constructor() {
			super({ id, title: label, icon: Codicon.eyeClosed, menu: { id: Bim3DVisibilitySubmenu, group: '1_vis', order, when: BIM_3D_SUB_VIEW } });
		}
		async run(accessor: ServicesAccessor): Promise<void> {
			const pane = await activeBuildingEditor(accessor);
			if (pane) {
				await run(pane);
			}
		}
	});
}

registerRibbonItemHint('saengine.bim.vis.reveal', { size: 'small' }, RibbonMenus.Bim3D);
registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'saengine.bim.vis.reveal',
			title: localize2('rib.bim.reveal', "Reveal Hidden"),
			icon: Codicon.lightbulb,
			menu: { id: RibbonMenus.Bim3D, group: '3_Visibility', order: 2, when: BIM_3D_SUB_VIEW },
		});
	}
	async run(accessor: ServicesAccessor): Promise<void> {
		await (await activeBuildingEditor(accessor))?.viewerTools?.toggleRevealHidden();
	}
});

const Bim3DRenderSubmenu = MenuId.for('saengine.ribbon.bim3d.render');
registerRibbonItemHint(Bim3DRenderSubmenu.id, { size: 'large' }, RibbonMenus.Bim3D);
MenuRegistry.appendMenuItem(RibbonMenus.Bim3D, {
	submenu: Bim3DRenderSubmenu,
	title: localize2('rib.bim.renderSub', "Render Preset"),
	icon: Codicon.colorMode,
	group: '4_RenderAndStudies',
	order: 1,
	when: BIM_3D_SUB_VIEW,
});
for (const [order, preset, label] of [
	[1, 'standard', localize2('rib.bim.presetStd', "Standard")],
	[2, 'daylight', localize2('rib.bim.presetDaylight', "Daylight (Sun & Shadows)")],
	[3, 'overcast', localize2('rib.bim.presetOvercast', "Overcast")],
	[4, 'dusk', localize2('rib.bim.presetDusk', "Dusk")],
	[5, 'clay', localize2('rib.bim.presetClay', "Clay Model")],
] as readonly [number, RenderPreset, ReturnType<typeof localize2>][]) {
	registerAction2(class extends Action2 {
		constructor() {
			super({ id: `saengine.bim.study.render.${preset}`, title: label, icon: Codicon.colorMode, menu: { id: Bim3DRenderSubmenu, group: '1_presets', order, when: BIM_3D_SUB_VIEW } });
		}
		async run(accessor: ServicesAccessor): Promise<void> {
			await (await activeBuildingEditor(accessor))?.bimStudies?.setRenderPreset(preset);
		}
	});
}

registerBuildingStudyCommand('saengine.bim.study.walk', localize2('rib.bim.walk', "Walk Mode"), Codicon.compass, '4_RenderAndStudies', 2, 'small', s => s.toggleWalkMode());
registerBuildingStudyCommand('saengine.bim.study.still', localize2('rib.bim.still', "Export Still..."), Codicon.deviceCamera, '4_RenderAndStudies', 3, 'small', s => s.exportStill());
// As in the view's own menu: the sun is HVAC's to work out, and the survey the ground's.
if (ownsPart(thisProgram, 'mep')) {
	registerBuildingStudyCommand('saengine.bim.study.sun', localize2('rib.bim.sun', "Sun at Noon"), Codicon.lightbulb, '4_RenderAndStudies', 4, 'small', s => s.sunAtNoon());
}
registerBuildingStudyCommand('saengine.bim.study.4d', localize2('rib.bim.4d', "4D Playback"), Codicon.calendar, '4_RenderAndStudies', 5, 'large', s => s.toggle4d());
if (ownsPart(thisProgram, 'soil')) {
	registerBuildingStudyCommand('saengine.bim.study.terrain', localize2('rib.bim.terrain', "Show Terrain"), Codicon.globe, '4_RenderAndStudies', 6, 'small', s => s.toggleTerrain());
}
registerBuildingStudyCommand('saengine.bim.study.phases', localize2('rib.bim.phases', "Filter Phase..."), Codicon.layers, '4_RenderAndStudies', 7, 'small', s => s.pickPhase());

registerRibbonItemHint('saengine.bim.exportIfc', { size: 'large' }, RibbonMenus.Bim3D);
MenuRegistry.appendMenuItem(RibbonMenus.Bim3D, {
	command: { id: 'saengine.bim.exportIfc', title: localize2('rib.bim.exportIfc', "Export IFC"), icon: Codicon.export },
	group: '5_Export',
	order: 1,
	when: BIM_3D_SUB_VIEW,
});
registerRibbonItemHint('saengine.bim.exportIfcOptions', { size: 'small' }, RibbonMenus.Bim3D);
MenuRegistry.appendMenuItem(RibbonMenus.Bim3D, {
	command: { id: 'saengine.bim.exportIfcOptions', title: localize2('rib.bim.exportIfcOpts', "Export IFC Options..."), icon: Codicon.layers },
	group: '5_Export',
	order: 2,
	when: BIM_3D_SUB_VIEW,
});
registerRibbonItemHint('saengine.bim.compareIfc', { size: 'small' }, RibbonMenus.Bim3D);
MenuRegistry.appendMenuItem(RibbonMenus.Bim3D, {
	command: { id: 'saengine.bim.compareIfc', title: localize2('rib.bim.compareIfc', "Compare IFC..."), icon: Codicon.diff },
	group: '5_Export',
	order: 3,
	when: BIM_3D_SUB_VIEW,
});
