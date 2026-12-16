import React from "react";

import { HoverTopic, useHover, useHoverValue, type HoverService } from "@framework/HoverService";
import {
    type DashboardSelections,
    type MemberReadout,
    useInspectorFocus,
    usePublishSelection,
    useSelection,
} from "@framework/LinkedSelection";

import { usePlotOverlay } from "../hooks/usePlotOverlay";
import { indicateMembers, memberAtPoint } from "../utils/plotly/linkedMembers";

import { Plot } from "./Plot";
import { TimeSeriesHoverOverlay } from "./TimeSeriesHoverOverlay";

export type MemberLinks = {
    selections: DashboardSelections;
    hoverService: HoverService;
    moduleInstanceId: string;
    activeTime?: number | null;
    timeSeries?: { showTimestampMarker: boolean };
};

type LinkedPlotProps = React.ComponentProps<typeof Plot> & {
    links: MemberLinks;
    data: Plotly.Data[];
    readoutHeading: string | ((item: Omit<MemberReadout, "heading">) => string);
};

export function LinkedMemberPlot(props: LinkedPlotProps) {
    if (props.links.timeSeries) return <TimeSeriesPlot {...props} />;
    return <MemberPlot {...props} />;
}

function TimeSeriesPlot(props: LinkedPlotProps) {
    const { hoverService, moduleInstanceId } = props.links;
    const hoverTime = useHoverValue(HoverTopic.TIMESTAMP, hoverService, moduleInstanceId);
    // Readouts from every plot share the throttled dashboard date, even on the originating plot.
    const readoutTime = useHoverValue(HoverTopic.TIMESTAMP, hoverService, "dashboard-inspector");
    const overlay = usePlotOverlay();
    return (
        <div className="relative h-full w-full">
            <MemberPlot
                {...props}
                hoverTime={hoverTime}
                readoutTime={readoutTime}
                graphDiv={overlay.graphDiv}
                onInitialized={overlay.handlePlotRendered}
                onUpdate={overlay.handlePlotRendered}
            />
        </div>
    );
}

function MemberPlot({
    links,
    readoutHeading,
    data,
    layout,
    onHover,
    onUnhover,
    hoverTime,
    readoutTime,
    graphDiv,
    ...props
}: LinkedPlotProps & { hoverTime?: number | null; readoutTime?: number | null; graphDiv?: HTMLElement | null }) {
    const selected = useSelection(links.selections.members);
    const { hoverService, moduleInstanceId } = links;
    const [hovered, publish] = useHover(HoverTopic.ENSEMBLE_MEMBER, hoverService, moduleInstanceId);
    React.useEffect(
        () => () => {
            if (hoverService.getLastHoveredModule() === moduleInstanceId) publish(null);
        },
        [hoverService, moduleInstanceId, publish],
    );
    const focus = useInspectorFocus(links.selections, moduleInstanceId);
    const plot = React.useMemo(
        () => indicateMembers(data, selected, hovered, moduleInstanceId, links.activeTime, readoutTime, focus),
        [data, selected, hovered, moduleInstanceId, links.activeTime, readoutTime, focus],
    );
    const readouts = React.useMemo(
        () =>
            plot.readouts.map((item) => ({
                ...item,
                heading: typeof readoutHeading === "string" ? readoutHeading : readoutHeading(item),
            })),
        [plot.readouts, readoutHeading],
    );
    usePublishSelection(links.selections.readouts, moduleInstanceId, props.plotUpdateReady === false ? [] : readouts);
    // Plot recreates its layout when callbacks change, which queues another Plotly.react.
    const handleHover = React.useCallback<NonNullable<LinkedPlotProps["onHover"]>>(
        (event) => {
            publish(event.points.length === 1 ? memberAtPoint(event.points[0]) : null);
            onHover?.(event);
        },
        [publish, onHover],
    );
    const handleUnhover = React.useCallback<NonNullable<LinkedPlotProps["onUnhover"]>>(
        (event) => {
            publish(null);
            onUnhover?.(event);
        },
        [publish, onUnhover],
    );
    return (
        <>
            <Plot {...props} layout={layout} data={plot.data} onHover={handleHover} onUnhover={handleUnhover} />
            {graphDiv && props.plotUpdateReady !== false && (
                <TimeSeriesHoverOverlay
                    graphDiv={graphDiv}
                    curves={plot.hoverCurves}
                    time={hoverTime}
                    external={hoverService.getLastHoveredModule() !== moduleInstanceId}
                    showBadge={!links.timeSeries?.showTimestampMarker || hoverTime !== links.activeTime}
                />
            )}
        </>
    );
}
