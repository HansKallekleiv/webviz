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
import { formatNumber } from "@modules/_shared/utils/numberFormatting";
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
    const [well] = useSelection(selections.inspectedWellbore);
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
                well?.name,
                members.map(label).join(", "),
                time == null ? null : timestampUtcMsToCompactIsoString(time),
                hovered ? `${locked ? "Locked" : "Hover"}: ${label(hovered)}` : locked ? "Locked" : null,
            ]
                .filter(Boolean)
                .join(" · ")}
        </span>
    );
}

function WellboreDetails({ selections }: { selections: DashboardSelections }) {
    const [well] = useSelection(selections.inspectedWellbore);
    const [width, setWidth] = React.useState(30);
    const id = React.useId();
    if (!well) return null;

    function resize(percent: number) {
        setWidth(Math.max(20, Math.min(70, Math.round(percent))));
    }

    function metres(value?: number) {
        return value != null && Number.isFinite(value) ? formatNumber(value, { unit: "m" }) : undefined;
    }
    const fields = [
        ["MD at pick", metres(well.md)],
        ["TVD at pick", metres(well.tvd)],
        ["End MD", metres(well.endMd)],
        ["End TVD MSL", metres(well.endTvdMsl)],
        ["Horizontal offset", metres(well.horizontalDisplacement)],
        ["Parent bore", well.parentWellbore],
        ["Perforations", well.perforations || undefined],
        ["Screens", well.screens || undefined],
    ];
    return (
        <>
            <div
                role="separator"
                aria-label="Resize wellbore details"
                aria-controls={id}
                aria-orientation="vertical"
                aria-valuemin={20}
                aria-valuemax={70}
                aria-valuenow={width}
                tabIndex={0}
                className="bg-neutral-subtle hover:bg-accent-strong focus-visible:bg-accent-strong w-1 shrink-0 cursor-col-resize touch-none"
                onPointerDown={(event) => {
                    if (event.button === 0 && event.isPrimary) event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event) => {
                    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                    const bounds = event.currentTarget.parentElement?.getBoundingClientRect();
                    if (bounds?.width) resize(((bounds.right - event.clientX) / bounds.width) * 100);
                }}
                onKeyDown={(event) => {
                    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                    event.preventDefault();
                    resize(width + (event.key === "ArrowLeft" ? 5 : -5));
                }}
            />
            <section
                id={id}
                aria-label="Wellbore details"
                className="shrink-0 overflow-auto text-xs"
                style={{ width: `${width}%` }}
            >
                <div className="bg-neutral-canvas gap-xs px-xs sticky top-0 flex h-6 items-center">
                    <span aria-hidden className="size-2 shrink-0 rounded-full bg-[#9333ea]" />
                    <span className="text-neutral-subtle">Wellbore</span>
                    <strong className="grow truncate" title={well.name}>
                        {well.name}
                    </strong>
                    <button
                        type="button"
                        aria-label="Dismiss wellbore"
                        className="hover:bg-neutral-subtle cursor-pointer"
                        onClick={() => selections.inspectWellbore()}
                    >
                        <Close fontSize="small" />
                    </button>
                </div>
                <div className="px-xs pt-1 capitalize">{[well.purpose, well.status].filter(Boolean).join(" · ")}</div>
                <dl className="p-xs grid grid-cols-[repeat(auto-fit,minmax(min(100%,175px),1fr))] gap-x-4 gap-y-1 tabular-nums">
                    {fields.map(
                        ([label, value]) =>
                            value && (
                                <div key={label} className="flex justify-between gap-1">
                                    <dt className="text-neutral-subtle">{label}</dt>
                                    <dd className="text-right break-words">{value}</dd>
                                </div>
                            ),
                    )}
                </dl>
            </section>
        </>
    );
}

export function InspectorPanel(props: InspectorPanelProps) {
    const { state, onChange, selections, hoverService, ensembleSet } = props;
    React.useEffect(() => {
        selections.setInspectorVisible(true);
        return () => selections.setInspectorVisible(false);
    }, [selections]);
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
                    <div className="flex h-full">
                        <div className="min-w-0 flex-1">
                            <Inspector
                                selections={selections}
                                hoverService={hoverService}
                                moduleInstanceId={PANEL_ID}
                                ensembleSet={ensembleSet}
                            />
                        </div>
                        <WellboreDetails selections={selections} />
                    </div>
                )}
            </div>
        </section>
    );
}
