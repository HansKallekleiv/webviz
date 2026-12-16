import { ModuleCategory, ModuleDevState, type ModuleInterfaceTypes } from "@framework/Module";
import { ModuleRegistry } from "@framework/ModuleRegistry";

export const MODULE_NAME = "Inspector";

ModuleRegistry.registerModule<ModuleInterfaceTypes>({
    moduleName: MODULE_NAME,
    defaultTitle: "Inspector",
    // Keep existing spike layouts loadable; new dashboards use the workbench panel.
    category: ModuleCategory.DEBUG,
    devState: ModuleDevState.DEV,
    description: "Compare selected and hovered realizations across maps, volume distributions and time series.",
});
