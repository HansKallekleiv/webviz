import { makeDashboardPersistableFixableAtoms } from "@framework/DashboardSettings/adapters/jotai";
import { TIME_DASHBOARD_SETTING } from "@framework/DashboardSettings/definitions/time";

import { activeTimestampUtcMsAtom } from "./persistableFixableAtoms";

/**
 * The timestamp of the time annotation: the dashboard setting's time while that is active, otherwise the
 * module's own (clicked) timestamp. Read-only - the module doesn't contribute time options, as raw time
 * series would flood the dashboard time with every sample date. Persist `activeTimestampUtcMsAtom`.
 */
export const { valueAtom: effectiveActiveTimestampUtcMsAtom } = makeDashboardPersistableFixableAtoms(
    activeTimestampUtcMsAtom,
    { definition: TIME_DASHBOARD_SETTING },
);
