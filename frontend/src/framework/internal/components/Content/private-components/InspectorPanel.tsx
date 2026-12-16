import React from "react";

import { Close, ExpandLess, ExpandMore } from "@mui/icons-material";

import type { EnsembleSet } from "@framework/EnsembleSet";
import { HoverTopic, useHoverValue, type HoverService } from "@framework/HoverService";
import type { InspectorPanelState } from "@framework/internal/Dashboard";
import { useSelection, type DashboardSelections, type EnsembleMember } from "@framework/LinkedSelection";
import { getEnsembleIdentFromString } from "@framework/utils/ensembleIdentUtils";
import { timestampUtcMsToCompactIsoString } from "@framework/utils/timestampUtils";
import { useElementSize } from "@lib/hooks/useElementSize";
import { makeDistinguishableEnsembleDisplayName } from "@modules/_shared/ensembleNameUtils";
import { Inspector } from "@modules/Inspector/Inspector";

const PANEL_ID = "dashboard-inspector";
const MIN_HEIGHT = 96;

type InspectorPanelProps = {
    containerRef: React.RefObject<HTMLDivElement>;
    state: InspectorPanelState;
    onChange: (change: Partial<InspectorPanelState>) => void;
    selections: DashboardSelections;
    hoverService: HoverService;
    ensembleSet: EnsembleSet;
};

function InspectionSummary({ selections, hoverService, ensembleSet }: InspectorPanelProps) {
    const members = useSelection(selections.members);
    const hovered = useHoverValue(HoverTopic.ENSEMBLE_MEMBER, hoverService, PANEL_ID);
    const time = useHoverValue(HoverTopic.TIMESTAMP, hoverService, PANEL_ID);
    const locked = React.useSyncExternalStore(hoverService.subscribeToLock, hoverService.isInspectionLocked);
    function label(member: EnsembleMember) {
        const ident = getEnsembleIdentFromString(member.ensemble);
        const name = ident
            ? makeDistinguishableEnsembleDisplayName(ident, ensembleSet.getEnsembleArray())
            : member.ensemble;
        return `${name} R${member.realization}`;
    }
    return (
        <span className="text-neutral-subtle truncate text-xs font-normal">
            {[
                members.map(label).join(", "),
                time == null ? null : timestampUtcMsToCompactIsoString(time),
                hovered ? `${locked ? "Locked" : "Hover"}: ${label(hovered)}` : locked ? "Locked" : null,
            ]
                .filter(Boolean)
                .join(" · ")}
        </span>
    );
}

export function InspectorPanel(props: InspectorPanelProps) {
    const { state, onChange, selections, hoverService, ensembleSet } = props;
    const locked = React.useSyncExternalStore(hoverService.subscribeToLock, hoverService.isInspectionLocked);
    const { height: available } = useElementSize(props.containerRef);
    const maximum = available ? Math.floor(available / 2) : state.height;
    const minimum = Math.min(MIN_HEIGHT, maximum);
    const height = Math.min(state.height, maximum);
    const dragRef = React.useRef<number | null>(null);
    const [offset, setOffset] = React.useState(0);
    const contentId = React.useId();

    function clampHeight(next: number) {
        return Math.max(minimum, Math.min(Math.round(next), maximum));
    }

    return (
        <section
            aria-label="Inspector"
            className="bg-surface border-neutral-subtle relative flex max-h-[50%] shrink-0 flex-col border-t"
            style={{ height: state.expanded ? height : undefined }}
        >
            {state.expanded && (
                <div
                    role="separator"
                    aria-label="Resize Inspector"
                    aria-orientation="horizontal"
                    aria-valuenow={height}
                    aria-valuemin={minimum}
                    aria-valuemax={maximum}
                    aria-controls={contentId}
                    tabIndex={0}
                    className="hover:bg-accent-strong focus-visible:bg-accent-strong z-elevated absolute -top-0.5 h-1 w-full cursor-row-resize touch-none"
                    onKeyDown={(event) => {
                        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                        event.preventDefault();
                        onChange({ height: clampHeight(height + (event.key === "ArrowUp" ? 16 : -16)) });
                    }}
                    onPointerDown={(event) => {
                        if (event.button !== 0 || !event.isPrimary) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        dragRef.current = event.clientY;
                    }}
                    onPointerMove={(event) => {
                        if (dragRef.current === null) return;
                        setOffset(height - clampHeight(height + dragRef.current - event.clientY));
                    }}
                    onPointerUp={(event) => {
                        if (dragRef.current === null) return;
                        onChange({ height: clampHeight(height + dragRef.current - event.clientY) });
                    }}
                    onLostPointerCapture={() => {
                        dragRef.current = null;
                        setOffset(0);
                    }}
                />
            )}
            {offset !== 0 && (
                <div
                    className="bg-accent-strong z-overlay pointer-events-none absolute h-0.5 w-full"
                    style={{ top: offset }}
                />
            )}
            <div className="bg-neutral-canvas flex h-7 shrink-0 items-center">
                <button
                    type="button"
                    aria-expanded={state.expanded}
                    aria-controls={contentId}
                    className="gap-xs px-xs text-body-sm flex h-full min-w-0 grow cursor-pointer items-center font-semibold"
                    onClick={() => onChange({ expanded: !state.expanded })}
                >
                    {state.expanded ? <ExpandMore fontSize="small" /> : <ExpandLess fontSize="small" />}
                    Inspector
                    {state.expanded ? (
                        <span aria-hidden className="text-neutral-subtle text-xs font-normal">
                            {locked ? "Release Ctrl to resume" : "Hold Ctrl to lock"}
                        </span>
                    ) : (
                        <InspectionSummary {...props} />
                    )}
                </button>
                <button
                    type="button"
                    aria-label="Hide Inspector"
                    className="hover:bg-neutral-subtle px-xs h-full cursor-pointer"
                    onClick={() => onChange({ visible: false })}
                >
                    <Close fontSize="small" />
                </button>
            </div>
            <div id={contentId} className="min-h-0 flex-1" hidden={!state.expanded}>
                {state.expanded && (
                    <Inspector
                        selections={selections}
                        hoverService={hoverService}
                        moduleInstanceId={PANEL_ID}
                        ensembleSet={ensembleSet}
                    />
                )}
            </div>
        </section>
    );
}
