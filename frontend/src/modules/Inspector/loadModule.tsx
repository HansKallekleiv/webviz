import type { ModuleInterfaceTypes } from "@framework/Module";
import { ModuleRegistry } from "@framework/ModuleRegistry";
import { useEnsembleSet } from "@framework/WorkbenchSession";

import { Inspector } from "./Inspector";
import { MODULE_NAME } from "./registerModule";

const module = ModuleRegistry.initModule<ModuleInterfaceTypes>(MODULE_NAME, {});

module.viewFC = function View({ selections, hoverService, viewContext, workbenchSession }) {
    const ensembleSet = useEnsembleSet(workbenchSession);
    return (
        <Inspector
            selections={selections}
            hoverService={hoverService}
            moduleInstanceId={viewContext.getInstanceIdString()}
            ensembleSet={ensembleSet}
        />
    );
};

module.settingsFC = function Settings() {
    return (
        <div className="p-sm text-body-base">
            Show a realization surface or grid in 2D Viewer, or hover a curve or realization point. Hold Ctrl while
            hovering to keep the realization and date in view as you move the pointer. Release Ctrl to resume live
            inspection. Hover a row label to locate its realization, a column heading to locate contributing views, or a
            value to highlight its source. Expand Sources and filters to check the comparison context. The Inspector
            reads the plotted data without making additional requests. Percentiles use ascending rank in the displayed
            distribution, with ties at their midpoint.
        </div>
    );
};
