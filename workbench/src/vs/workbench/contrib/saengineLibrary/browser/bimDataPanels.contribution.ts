/*---------------------------------------------------------------------------------------------
 *  Copyright (c) SAEngine contributors. All rights reserved.
 *  Licensed under the AGPL-3.0-only license. See LICENSE in the repository root for license information.
 *--------------------------------------------------------------------------------------------*/

import { localize } from '../../../../nls.js';
import { registerU6ePanels } from '../../saengineRibbon/browser/u6ePanels.js';

registerU6ePanels([
	{ id: 'bim.syncStamps', method: 'bim/syncStamps', part: 'bim3d', title: localize('u6e.bim.syncStamps', "Model Sync Status") },
	{ id: 'bim.detailingModel', method: 'bim/detailingModel', part: 'bim3d', title: localize('u6e.bim.detailingModel', "Detailing Model Audit") },
	{ id: 'bim.rebarCages', method: 'bim/rebarCages', part: 'bim3d', title: localize('u6e.bim.rebarCages', "Rebar Cages") },
	{ id: 'bim.barBendingSchedule', method: 'bim/barBendingSchedule', part: 'bim3d', title: localize('u6e.bim.barBendingSchedule', "Bar Bending Schedule") },
]);
