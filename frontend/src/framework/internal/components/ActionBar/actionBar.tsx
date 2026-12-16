import { TableChartOutlined } from "@mui/icons-material";

import { DashboardTopic } from "@framework/internal/Dashboard";
import { PrivateWorkbenchSessionTopic } from "@framework/internal/WorkbenchSession/PrivateWorkbenchSession";
import type { Workbench } from "@framework/Workbench";
import { Separator } from "@lib/components/Separator";
import { Toggle } from "@lib/components/Toggle";
import { Tooltip } from "@lib/components/Tooltip";
import { usePublishSubscribeTopicValue } from "@lib/utils/PublishSubscribeDelegate";

import { useActiveDashboard } from "../ActiveDashboardBoundary";
import { useActiveSession } from "../ActiveSessionBoundary";

import { DashboardSettingsToggle } from "./_panels/dashboardSettingsToggle";
import { StartPanel } from "./_panels/start";

export type ActionBarProps = {
    workbench: Workbench;
};

export function ActionBar(props: ActionBarProps) {
    const session = useActiveSession();
    const isSnapshot = usePublishSubscribeTopicValue(session, PrivateWorkbenchSessionTopic.IS_SNAPSHOT);

    return (
        <div className="border-b-neutral-subtle bg-surface/30 px-xs py-4xs shadow-elevation-raised flex border-b-2">
            {!isSnapshot && (
                <>
                    <StartPanel workbench={props.workbench} />
                    <Separator orientation="vertical" />
                </>
            )}
            <DashboardSettingsToggle workbench={props.workbench} />
            <InspectorToggle />
        </div>
    );
}

function InspectorToggle() {
    const dashboard = useActiveDashboard();
    const { visible } = usePublishSubscribeTopicValue(dashboard, DashboardTopic.INSPECTOR_PANEL);
    const label = visible ? "Hide Inspector" : "Show Inspector";
    return (
        <Tooltip content={label} side="bottom">
            <span>
                <Toggle.Button
                    aria-label={label}
                    pressed={visible}
                    onPressedChange={() => dashboard.updateInspectorPanel({ visible: !visible })}
                >
                    <TableChartOutlined fontSize="inherit" />
                    Inspector
                </Toggle.Button>
            </span>
        </Tooltip>
    );
}
